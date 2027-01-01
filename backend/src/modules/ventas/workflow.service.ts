import { PrismaClient } from '@prisma/client';
import { generarVencimientos } from '../../services/vencimientos.service';

const prisma = new PrismaClient();

async function getNextNumero(prefix: string, model: 'factura' | 'pedidoVenta' | 'albaranVenta') {
  const year = new Date().getFullYear();

  if (model === 'factura') {
    const config = await prisma.configEmpresa.findFirst();
    const serie = config?.serieFactura || 'F';
    const ultimaFact = await prisma.factura.findFirst({ orderBy: { numero: 'desc' }, where: { serie } });
    const n = ultimaFact ? ultimaFact.numero + 1 : 1;
    return { serie, numero: n, numeroCompleto: `${serie}/${year}/${String(n).padStart(5, '0')}` };
  }

  if (model === 'pedidoVenta') {
    const ultimoPedido = await prisma.pedidoVenta.findFirst({
      orderBy: { numero: 'desc' },
      where: { numero: { startsWith: `PV${year}` } },
    });
    const n = ultimoPedido ? parseInt(ultimoPedido.numero.replace(/\D/g, '').slice(-5)) + 1 : 1;
    return { numero: `PV${year}-${String(n).padStart(5, '0')}` };
  }

  const ultimoAlb = await prisma.albaranVenta.findFirst({
    orderBy: { numero: 'desc' },
    where: { numero: { startsWith: `AV${year}` } },
  });
  const n = ultimoAlb ? parseInt(ultimoAlb.numero.replace(/\D/g, '').slice(-5)) + 1 : 1;
  return { numero: `AV${year}-${String(n).padStart(5, '0')}` };
}

function copyLines(lineas: any[]) {
  return lineas.map((l: any, i: number) => ({
    orden: i + 1,
    articuloId: l.articuloId,
    referencia: l.referencia,
    descripcion: l.descripcion,
    cantidad: Number(l.cantidad),
    precioUnitario: Number(l.precioUnitario),
    descuento: Number(l.descuento),
    tipoIva: Number(l.tipoIva),
    baseLinea: Number(l.baseLinea),
    ivaLinea: Number(l.ivaLinea),
    totalLinea: Number(l.totalLinea),
  }));
}

export async function convertirPresupuestoAFactura(presupuestoId: string, creadorId: string) {
  const pres = await prisma.presupuesto.findUnique({
    where: { id: presupuestoId },
    include: { lineas: true, cliente: true },
  });
  if (!pres) throw new Error('Presupuesto no encontrado');
  if (pres.estado === 'RECHAZADO' || pres.estado === 'CADUCADO')
    throw new Error('No se puede facturar un presupuesto rechazado o caducado');

  const { serie, numero, numeroCompleto } = await getNextNumero('F', 'factura') as any;
  const vencimiento = new Date();
  vencimiento.setDate(vencimiento.getDate() + 30);

  const factura = await prisma.factura.create({
    data: {
      serie, numero, numeroCompleto,
      clienteId: pres.clienteId, creadorId,
      fecha: new Date(), fechaVencimiento: vencimiento,
      estado: 'EMITIDA',
      formaPagoId: pres.formaPagoId,
      baseImponible: pres.baseImponible,
      totalIva: pres.totalIva,
      totalIrpf: pres.totalIrpf || 0,
      total: pres.total,
      observaciones: pres.observaciones,
      nombreCliente: pres.cliente?.nombre,
      cifNif: pres.cliente?.cifNif,
      agenteId: pres.agenteId,
      lineas: { create: copyLines(pres.lineas) },
    },
    include: { cliente: true, lineas: true },
  });

  await generarVencimientos(factura.id);
  await prisma.cobro.create({
    data: {
      facturaId: factura.id, clienteId: pres.clienteId,
      importe: Number(pres.total), fecha: vencimiento,
      formaPago: 'Transferencia', estado: 'PENDIENTE',
      observaciones: `Cobro generado desde presupuesto ${pres.numero}`,
    },
  });

  await prisma.presupuesto.update({ where: { id: presupuestoId }, data: { estado: 'ACEPTADO' } });

  return { factura, message: `Factura ${numeroCompleto} creada desde presupuesto ${pres.numero}` };
}

export async function facturaMultipleDesdeAlbaranes(albaranIds: string[], creadorId: string) {
  if (!albaranIds?.length) throw new Error('Se requiere al menos un albarán');

  const albaranes = await prisma.albaranVenta.findMany({
    where: { id: { in: albaranIds } },
    include: { lineas: true, cliente: true },
  });

  if (albaranes.length === 0) throw new Error('No se encontraron albaranes');

  const clienteId = albaranes[0].clienteId;
  const mismocliente = albaranes.every(a => a.clienteId === clienteId);
  if (!mismocliente) throw new Error('Todos los albaranes deben ser del mismo cliente');

  const yaFacturados = albaranes.filter(a => a.facturado || a.estado === 'FACTURADO');
  if (yaFacturados.length > 0)
    throw new Error(`Albaranes ya facturados: ${yaFacturados.map(a => a.numero).join(', ')}`);

  let baseImponible = 0, totalIva = 0, totalIrpf = 0;
  const todasLineas: any[] = [];

  for (const alb of albaranes) {
    baseImponible += Number(alb.baseImponible);
    totalIva += Number(alb.totalIva);
    totalIrpf += Number(alb.totalIrpf || 0);
    for (const l of alb.lineas) {
      todasLineas.push({
        articuloId: l.articuloId,
        referencia: l.referencia,
        descripcion: `[${alb.numero}] ${l.descripcion}`,
        cantidad: Number(l.cantidad),
        precioUnitario: Number(l.precioUnitario),
        descuento: Number(l.descuento),
        tipoIva: Number(l.tipoIva),
        baseLinea: Number(l.baseLinea),
        ivaLinea: Number(l.ivaLinea),
        totalLinea: Number(l.totalLinea),
      });
    }
  }

  const total = baseImponible + totalIva - totalIrpf;
  const { serie, numero, numeroCompleto } = await getNextNumero('F', 'factura') as any;

  const vencimiento = new Date();
  vencimiento.setDate(vencimiento.getDate() + 30);

  const factura = await prisma.factura.create({
    data: {
      serie, numero, numeroCompleto,
      clienteId, creadorId,
      fecha: new Date(), fechaVencimiento: vencimiento,
      estado: 'EMITIDA',
      baseImponible: +baseImponible.toFixed(2),
      totalIva: +totalIva.toFixed(2),
      totalIrpf: +totalIrpf.toFixed(2),
      total: +total.toFixed(2),
      observaciones: `Factura agrupada de albaranes: ${albaranes.map(a => a.numero).join(', ')}`,
      nombreCliente: albaranes[0].cliente?.nombre,
      cifNif: albaranes[0].cliente?.cifNif,
      lineas: { create: todasLineas.map((l, i) => ({ ...l, orden: i + 1 })) },
    },
    include: { cliente: true, lineas: true },
  });

  for (const alb of albaranes) {
    await prisma.facturaAlbaran.create({ data: { facturaId: factura.id, albaranId: alb.id } });
    await prisma.albaranVenta.update({ where: { id: alb.id }, data: { estado: 'FACTURADO', facturado: true } });
  }

  await generarVencimientos(factura.id);
  await prisma.cobro.create({
    data: {
      facturaId: factura.id, clienteId,
      importe: +total.toFixed(2), fecha: vencimiento,
      formaPago: 'Transferencia', estado: 'PENDIENTE',
      observaciones: 'Cobro generado desde factura multi-albarán',
    },
  });

  return {
    factura,
    albaranesFacturados: albaranes.map(a => a.numero),
    message: `Factura ${numeroCompleto} creada desde ${albaranes.length} albaranes`,
  };
}

export async function getWorkflowCadena(documentoId: string, tipo: 'presupuesto' | 'pedido' | 'albaran' | 'factura') {
  const cadena: { tipo: string; id: string; numero: string; estado: string; fecha: string; total: number }[] = [];

  if (tipo === 'presupuesto') {
    const pres = await prisma.presupuesto.findUnique({ where: { id: documentoId } });
    if (!pres) throw new Error('Presupuesto no encontrado');
    cadena.push({ tipo: 'presupuesto', id: pres.id, numero: pres.numero, estado: pres.estado, fecha: pres.fecha.toISOString(), total: pres.total });

    const pedidos = await prisma.pedidoVenta.findMany({ where: { presupuestoId: documentoId } });
    for (const ped of pedidos) {
      cadena.push({ tipo: 'pedido', id: ped.id, numero: ped.numero, estado: ped.estado, fecha: ped.fecha.toISOString(), total: ped.total });
      const albs = await prisma.albaranVenta.findMany({ where: { pedidoId: ped.id } });
      for (const alb of albs) {
        cadena.push({ tipo: 'albaran', id: alb.id, numero: alb.numero, estado: alb.estado, fecha: alb.fecha.toISOString(), total: alb.total });
        const factAlbs = await prisma.facturaAlbaran.findMany({ where: { albaranId: alb.id }, include: { factura: true } });
        for (const fa of factAlbs) {
          cadena.push({ tipo: 'factura', id: fa.factura.id, numero: fa.factura.numeroCompleto, estado: fa.factura.estado, fecha: fa.factura.fecha.toISOString(), total: fa.factura.total });
        }
      }
    }
  }

  if (tipo === 'pedido') {
    const ped = await prisma.pedidoVenta.findUnique({ where: { id: documentoId }, include: { presupuesto: true } });
    if (!ped) throw new Error('Pedido no encontrado');
    if (ped.presupuesto) {
      cadena.push({ tipo: 'presupuesto', id: ped.presupuesto.id, numero: ped.presupuesto.numero, estado: ped.presupuesto.estado, fecha: ped.presupuesto.fecha.toISOString(), total: ped.presupuesto.total });
    }
    cadena.push({ tipo: 'pedido', id: ped.id, numero: ped.numero, estado: ped.estado, fecha: ped.fecha.toISOString(), total: ped.total });
    const albs = await prisma.albaranVenta.findMany({ where: { pedidoId: ped.id } });
    for (const alb of albs) {
      cadena.push({ tipo: 'albaran', id: alb.id, numero: alb.numero, estado: alb.estado, fecha: alb.fecha.toISOString(), total: alb.total });
      const factAlbs = await prisma.facturaAlbaran.findMany({ where: { albaranId: alb.id }, include: { factura: true } });
      for (const fa of factAlbs) {
        cadena.push({ tipo: 'factura', id: fa.factura.id, numero: fa.factura.numeroCompleto, estado: fa.factura.estado, fecha: fa.factura.fecha.toISOString(), total: fa.factura.total });
      }
    }
  }

  if (tipo === 'albaran') {
    const alb = await prisma.albaranVenta.findUnique({ where: { id: documentoId }, include: { pedido: { include: { presupuesto: true } } } });
    if (!alb) throw new Error('Albarán no encontrado');
    if (alb.pedido?.presupuesto) {
      cadena.push({ tipo: 'presupuesto', id: alb.pedido.presupuesto.id, numero: alb.pedido.presupuesto.numero, estado: alb.pedido.presupuesto.estado, fecha: alb.pedido.presupuesto.fecha.toISOString(), total: alb.pedido.presupuesto.total });
    }
    if (alb.pedido) {
      cadena.push({ tipo: 'pedido', id: alb.pedido.id, numero: alb.pedido.numero, estado: alb.pedido.estado, fecha: alb.pedido.fecha.toISOString(), total: alb.pedido.total });
    }
    cadena.push({ tipo: 'albaran', id: alb.id, numero: alb.numero, estado: alb.estado, fecha: alb.fecha.toISOString(), total: alb.total });
    const factAlbs = await prisma.facturaAlbaran.findMany({ where: { albaranId: alb.id }, include: { factura: true } });
    for (const fa of factAlbs) {
      cadena.push({ tipo: 'factura', id: fa.factura.id, numero: fa.factura.numeroCompleto, estado: fa.factura.estado, fecha: fa.factura.fecha.toISOString(), total: fa.factura.total });
    }
  }

  if (tipo === 'factura') {
    const factAlbs = await prisma.facturaAlbaran.findMany({
      where: { facturaId: documentoId },
      include: { albaran: { include: { pedido: { include: { presupuesto: true } } } }, factura: true },
    });
    const presIds = new Set<string>();
    const pedIds = new Set<string>();
    for (const fa of factAlbs) {
      if (fa.albaran.pedido?.presupuesto && !presIds.has(fa.albaran.pedido.presupuesto.id)) {
        presIds.add(fa.albaran.pedido.presupuesto.id);
        cadena.push({ tipo: 'presupuesto', id: fa.albaran.pedido.presupuesto.id, numero: fa.albaran.pedido.presupuesto.numero, estado: fa.albaran.pedido.presupuesto.estado, fecha: fa.albaran.pedido.presupuesto.fecha.toISOString(), total: fa.albaran.pedido.presupuesto.total });
      }
      if (fa.albaran.pedido && !pedIds.has(fa.albaran.pedido.id)) {
        pedIds.add(fa.albaran.pedido.id);
        cadena.push({ tipo: 'pedido', id: fa.albaran.pedido.id, numero: fa.albaran.pedido.numero, estado: fa.albaran.pedido.estado, fecha: fa.albaran.pedido.fecha.toISOString(), total: fa.albaran.pedido.total });
      }
      cadena.push({ tipo: 'albaran', id: fa.albaran.id, numero: fa.albaran.numero, estado: fa.albaran.estado, fecha: fa.albaran.createdAt.toISOString(), total: fa.albaran.total });
    }
    if (factAlbs.length > 0) {
      const f = factAlbs[0].factura;
      cadena.push({ tipo: 'factura', id: f.id, numero: f.numeroCompleto, estado: f.estado, fecha: f.fecha.toISOString(), total: f.total });
    } else {
      const f = await prisma.factura.findUnique({ where: { id: documentoId } });
      if (f) cadena.push({ tipo: 'factura', id: f.id, numero: f.numeroCompleto, estado: f.estado, fecha: f.fecha.toISOString(), total: f.total });
    }
  }

  return cadena;
}
