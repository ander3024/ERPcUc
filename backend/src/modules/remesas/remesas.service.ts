import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';
import { generateSEPAXml } from './sepa.generator';

async function nextNumero(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `REM/${year}/`;
  const last = await prisma.remesaSEPA.findFirst({
    where: { numero: { startsWith: prefix } },
    orderBy: { numero: 'desc' },
  });
  const seq = last ? parseInt(last.numero.split('/')[2], 10) + 1 : 1;
  return `${prefix}${String(seq).padStart(5, '0')}`;
}

export async function getRemesas(filters: {
  page?: number; limit?: number; estado?: string; desde?: string; hasta?: string;
}) {
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const where: any = {};
  if (filters.estado) where.estado = filters.estado;
  if (filters.desde || filters.hasta) {
    where.fecha = {};
    if (filters.desde) where.fecha.gte = new Date(filters.desde);
    if (filters.hasta) where.fecha.lte = new Date(filters.hasta + 'T23:59:59');
  }

  const [data, total] = await Promise.all([
    prisma.remesaSEPA.findMany({
      where,
      include: {
        cuentaBancaria: { select: { nombre: true, iban: true } },
        creador: { select: { nombre: true } },
        _count: { select: { recibos: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.remesaSEPA.count({ where }),
  ]);

  return {
    data,
    pagination: { page, total, pages: Math.ceil(total / limit) },
  };
}

export async function getRemesa(id: string) {
  return prisma.remesaSEPA.findUnique({
    where: { id },
    include: {
      cuentaBancaria: true,
      creador: { select: { nombre: true } },
      recibos: {
        include: {
          factura: { select: { id: true, numeroCompleto: true, total: true, estado: true } },
          cliente: { select: { id: true, nombre: true, cifNif: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
}

export async function createRemesa(data: {
  fechaCobro: string;
  cuentaBancariaId: string;
  observaciones?: string;
  creadorId: string;
}) {
  const numero = await nextNumero();
  return prisma.remesaSEPA.create({
    data: {
      numero,
      fechaCobro: new Date(data.fechaCobro),
      cuentaBancariaId: data.cuentaBancariaId,
      observaciones: data.observaciones,
      creadorId: data.creadorId,
    },
  });
}

export async function addFacturas(remesaId: string, facturaIds: string[]) {
  const remesa = await prisma.remesaSEPA.findUnique({ where: { id: remesaId } });
  if (!remesa || remesa.estado !== 'BORRADOR') throw new Error('Remesa no encontrada o no es borrador');

  const facturas = await prisma.factura.findMany({
    where: {
      id: { in: facturaIds },
      estado: { notIn: ['COBRADA', 'ANULADA'] },
    },
    include: {
      cliente: true,
      formaPago: true,
      vencimientos: { where: { estado: { in: ['PENDIENTE', 'VENCIDO'] } }, orderBy: { fechaVencimiento: 'asc' } },
    },
  });

  const created: string[] = [];
  const errors: Array<{ facturaId: string; numero: string; error: string }> = [];

  for (const f of facturas) {
    const c = f.cliente;
    if (!c.iban) { errors.push({ facturaId: f.id, numero: f.numeroCompleto, error: 'Cliente sin IBAN' }); continue; }
    if (!c.mandatoSEPA) { errors.push({ facturaId: f.id, numero: f.numeroCompleto, error: 'Cliente sin mandato SEPA' }); continue; }
    if (!c.mandatoFecha) { errors.push({ facturaId: f.id, numero: f.numeroCompleto, error: 'Mandato sin fecha de firma' }); continue; }

    const pendiente = f.total - f.totalPagado;
    if (pendiente <= 0) { errors.push({ facturaId: f.id, numero: f.numeroCompleto, error: 'Sin importe pendiente' }); continue; }

    const existing = await prisma.reciboRemesa.findFirst({
      where: { remesaId, facturaId: f.id },
    });
    if (existing) { errors.push({ facturaId: f.id, numero: f.numeroCompleto, error: 'Ya incluida en esta remesa' }); continue; }

    await prisma.reciboRemesa.create({
      data: {
        remesaId,
        facturaId: f.id,
        vencimientoId: f.vencimientos[0]?.id || null,
        clienteId: c.id,
        importe: pendiente,
        concepto: `Fra. ${f.numeroCompleto}`,
        ibanDeudor: c.iban,
        bicDeudor: c.bic || null,
        nombreDeudor: c.nombre,
        mandatoRef: c.mandatoSEPA,
        mandatoFecha: c.mandatoFecha,
      },
    });
    created.push(f.id);
  }

  await recalcTotals(remesaId);
  return { added: created.length, errors };
}

export async function addVencimientos(remesaId: string, vencimientoIds: string[]) {
  const remesa = await prisma.remesaSEPA.findUnique({ where: { id: remesaId } });
  if (!remesa || remesa.estado !== 'BORRADOR') throw new Error('Remesa no encontrada o no es borrador');

  const vencimientos = await prisma.vencimiento.findMany({
    where: {
      id: { in: vencimientoIds },
      estado: { in: ['PENDIENTE', 'VENCIDO'] },
    },
    include: {
      factura: { include: { cliente: true } },
    },
  });

  const created: string[] = [];
  const errors: Array<{ vencimientoId: string; error: string }> = [];

  for (const v of vencimientos) {
    const c = v.factura.cliente;
    if (!c.iban) { errors.push({ vencimientoId: v.id, error: 'Cliente sin IBAN' }); continue; }
    if (!c.mandatoSEPA || !c.mandatoFecha) { errors.push({ vencimientoId: v.id, error: 'Cliente sin mandato SEPA' }); continue; }

    const pendiente = v.importe - v.importePagado;
    if (pendiente <= 0) { errors.push({ vencimientoId: v.id, error: 'Sin importe pendiente' }); continue; }

    const existing = await prisma.reciboRemesa.findFirst({
      where: { remesaId, vencimientoId: v.id },
    });
    if (existing) { errors.push({ vencimientoId: v.id, error: 'Ya incluido en esta remesa' }); continue; }

    await prisma.reciboRemesa.create({
      data: {
        remesaId,
        facturaId: v.facturaId,
        vencimientoId: v.id,
        clienteId: c.id,
        importe: pendiente,
        concepto: `Fra. ${v.factura.numeroCompleto} vto. ${v.numero}`,
        ibanDeudor: c.iban,
        bicDeudor: c.bic || null,
        nombreDeudor: c.nombre,
        mandatoRef: c.mandatoSEPA,
        mandatoFecha: c.mandatoFecha,
      },
    });
    created.push(v.id);
  }

  await recalcTotals(remesaId);
  return { added: created.length, errors };
}

export async function removeRecibo(reciboId: string) {
  const recibo = await prisma.reciboRemesa.findUnique({
    where: { id: reciboId },
    include: { remesa: { select: { id: true, estado: true } } },
  });
  if (!recibo) throw new Error('Recibo no encontrado');
  if (recibo.remesa.estado !== 'BORRADOR') throw new Error('Solo se pueden eliminar recibos de remesas en borrador');

  await prisma.reciboRemesa.delete({ where: { id: reciboId } });
  await recalcTotals(recibo.remesaId);
}

export async function generarXML(remesaId: string) {
  const remesa = await prisma.remesaSEPA.findUnique({
    where: { id: remesaId },
    include: {
      cuentaBancaria: true,
      recibos: true,
    },
  });
  if (!remesa) throw new Error('Remesa no encontrada');
  if (remesa.recibos.length === 0) throw new Error('La remesa no tiene recibos');

  const config = await prisma.configEmpresa.findFirst();
  if (!config) throw new Error('Configuracion de empresa no encontrada');
  if (!config.sepaCreditorId) throw new Error('Falta el identificador de acreedor SEPA en configuracion');
  if (!config.sepaCreditorIBAN && !remesa.cuentaBancaria.iban) throw new Error('Falta IBAN del acreedor');
  if (!config.sepaBIC) throw new Error('Falta BIC del banco acreedor en configuracion');

  const fechaCobro = remesa.fechaCobro.toISOString().slice(0, 10);
  const msgId = remesa.numero.replace(/\//g, '-') + '-' + Date.now();

  const sepaRecibos = remesa.recibos.map((r, i) => ({
    endToEndId: `${remesa.numero.replace(/\//g, '-')}-${String(i + 1).padStart(4, '0')}`,
    amount: r.importe,
    mandateId: r.mandatoRef,
    mandateDate: r.mandatoFecha.toISOString().slice(0, 10),
    debtorName: r.nombreDeudor,
    debtorIBAN: r.ibanDeudor,
    debtorBIC: r.bicDeudor || undefined,
    concept: r.concepto,
    sequenceType: 'RCUR' as const,
  }));

  const xml = generateSEPAXml(
    {
      messageId: msgId,
      paymentInfoId: `PMT-${remesa.numero.replace(/\//g, '-')}`,
      requestedCollectionDate: fechaCobro,
      recibos: sepaRecibos,
    },
    {
      creditorId: config.sepaCreditorId,
      creditorName: config.sepaCreditorName || config.nombre,
      creditorIBAN: config.sepaCreditorIBAN || remesa.cuentaBancaria.iban || '',
      creditorBIC: config.sepaBIC,
    },
  );

  const filename = `SEPA_${remesa.numero.replace(/\//g, '_')}_${fechaCobro}.xml`;

  await prisma.remesaSEPA.update({
    where: { id: remesaId },
    data: {
      xmlGenerado: xml,
      xmlFilename: filename,
      estado: 'GENERADA',
    },
  });

  logger.info(`SEPA XML generado: ${filename} (${remesa.recibos.length} recibos, ${remesa.totalImporte} EUR)`);
  return { xml, filename };
}

export async function marcarEnviada(remesaId: string) {
  const remesa = await prisma.remesaSEPA.findUnique({ where: { id: remesaId } });
  if (!remesa) throw new Error('Remesa no encontrada');
  if (remesa.estado !== 'GENERADA') throw new Error('La remesa debe estar generada para marcarla como enviada');

  return prisma.remesaSEPA.update({
    where: { id: remesaId },
    data: { estado: 'ENVIADA' },
  });
}

export async function registrarDevolucion(reciboId: string, motivo: string) {
  const recibo = await prisma.reciboRemesa.findUnique({
    where: { id: reciboId },
    include: { remesa: true },
  });
  if (!recibo) throw new Error('Recibo no encontrado');
  if (recibo.remesa.estado !== 'ENVIADA' && recibo.remesa.estado !== 'COBRADA' && recibo.remesa.estado !== 'COBRADA_PARCIAL') {
    throw new Error('La remesa debe estar enviada o cobrada para registrar devoluciones');
  }

  await prisma.reciboRemesa.update({
    where: { id: reciboId },
    data: { estado: 'DEVUELTO', motivoDevolucion: motivo },
  });

  const recibos = await prisma.reciboRemesa.findMany({
    where: { remesaId: recibo.remesaId },
  });
  const devueltos = recibos.filter(r => r.estado === 'DEVUELTO').length;
  const cobrados = recibos.filter(r => r.estado === 'COBRADO').length;
  let estado: string;
  if (devueltos === recibos.length) estado = 'DEVUELTA_PARCIAL';
  else if (cobrados + devueltos === recibos.length) estado = devueltos > 0 ? 'COBRADA_PARCIAL' : 'COBRADA';
  else estado = recibo.remesa.estado;

  await prisma.remesaSEPA.update({
    where: { id: recibo.remesaId },
    data: { estado: estado as any },
  });

  logger.info(`Recibo ${reciboId} devuelto: ${motivo}`);
}

export async function getStats() {
  const [total, borradores, generadas, enviadas, cobradas] = await Promise.all([
    prisma.remesaSEPA.count(),
    prisma.remesaSEPA.count({ where: { estado: 'BORRADOR' } }),
    prisma.remesaSEPA.count({ where: { estado: 'GENERADA' } }),
    prisma.remesaSEPA.count({ where: { estado: 'ENVIADA' } }),
    prisma.remesaSEPA.count({ where: { estado: { in: ['COBRADA', 'COBRADA_PARCIAL'] } } }),
  ]);

  const importeTotal = await prisma.remesaSEPA.aggregate({
    _sum: { totalImporte: true },
    where: { estado: { in: ['ENVIADA', 'COBRADA', 'COBRADA_PARCIAL'] } },
  });

  return {
    total,
    borradores,
    generadas,
    enviadas,
    cobradas,
    importeTotal: importeTotal._sum.totalImporte || 0,
  };
}

async function recalcTotals(remesaId: string) {
  const agg = await prisma.reciboRemesa.aggregate({
    where: { remesaId },
    _sum: { importe: true },
    _count: true,
  });
  await prisma.remesaSEPA.update({
    where: { id: remesaId },
    data: {
      totalImporte: agg._sum.importe || 0,
      totalRecibos: agg._count,
    },
  });
}
