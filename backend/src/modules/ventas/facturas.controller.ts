import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { asientoFacturaVenta } from '../../services/contabilidad.service';
import { generarVencimientos, calcularEstadoVencimiento } from '../../services/vencimientos.service';
import { fiskalyService } from '../fiskaly/fiskaly.service';

const prisma = new PrismaClient();

export const getFacturas = async (req: Request, res: Response) => {
  try {
    const { page = '1', limit = '20', search = '', estado = '', clienteId = '', desde = '', hasta = '', ejercicio = '' } = req.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where: any = {};
    if (search) where.OR = [
      { numeroCompleto: { contains: search, mode: 'insensitive' } },
      { cliente: { nombre: { contains: search, mode: 'insensitive' } } },
    ];
    if (estado) where.estado = estado;
    if (clienteId) where.clienteId = clienteId;
    if (ejercicio) { const y = parseInt(ejercicio); where.fecha = { gte: new Date(y, 0, 1), lt: new Date(y + 1, 0, 1) }; }
    else if (desde || hasta) {
      where.fecha = {};
      if (desde) where.fecha.gte = new Date(desde);
      if (hasta) where.fecha.lte = new Date(hasta);
    }

    const [data, total] = await Promise.all([
      prisma.factura.findMany({
        where, skip, take: parseInt(limit), orderBy: { fecha: 'desc' },
        include: {
          cliente: { select: { nombre: true, cifNif: true } },
          cobros: { select: { importe: true, estado: true } }
        }
      }),
      prisma.factura.count({ where })
    ]);

    const dataConCobrado = data.map(f => {
      const cobrado = f.cobros.filter(c => c.estado === 'PAGADO').reduce((s, c) => s + Number(c.importe), 0);
      return { ...f, numero: f.numeroCompleto, cobrado, pendiente: Number(f.total) - cobrado };
    });

    res.json({ data: dataConCobrado, pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / parseInt(limit)) } });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
};

export const getStats = async (_req: Request, res: Response) => {
  try {
    const hoy = new Date();
    // Marcar vencidas automáticamente
    await prisma.factura.updateMany({
      where: { estado: 'EMITIDA', fechaVencimiento: { lt: hoy } },
      data: { estado: 'VENCIDA' }
    });

    const [total, emitidas, cobradas, vencidas, parciales] = await Promise.all([
      prisma.factura.count(),
      prisma.factura.count({ where: { estado: 'EMITIDA' } }),
      prisma.factura.count({ where: { estado: 'COBRADA' } }),
      prisma.factura.count({ where: { estado: 'VENCIDA' } }),
      prisma.factura.count({ where: { estado: 'PARCIALMENTE_COBRADA' } }),
    ]);

    const pendiente = await prisma.factura.aggregate({
      _sum: { total: true },
      where: { estado: { in: ['EMITIDA', 'VENCIDA', 'PARCIALMENTE_COBRADA'] } }
    });

    const cobradoMes = await prisma.cobro.aggregate({
      _sum: { importe: true },
      where: { fecha: { gte: new Date(hoy.getFullYear(), hoy.getMonth(), 1) } }
    });

    res.json({ total, emitidas, cobradas, vencidas, parciales, pendienteTotal: pendiente._sum.total || 0, cobradoMes: cobradoMes._sum.importe || 0 });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
};

export const getFactura = async (req: Request, res: Response) => {
  try {
    const f = await prisma.factura.findUnique({
      where: { id: req.params.id },
      include: {
        cliente: true,
        lineas: { include: { articulo: { select: { nombre: true, referencia: true } } }, orderBy: { orden: 'asc' } },
        cobros: true,
        vencimientos: { orderBy: { numero: 'asc' } },
        albaranes: { include: { albaran: { select: { numero: true } } } },
        formaPago: true,
      }
    });
    if (!f) return res.status(404).json({ error: 'No encontrado' });
    const cobrado = f.cobros.filter(c => c.estado === 'PAGADO').reduce((s, c) => s + Number(c.importe), 0);
    // Recalcular estado de vencimientos on-the-fly
    const vencimientos = f.vencimientos.map(v => ({
      ...v,
      estado: calcularEstadoVencimiento(v)
    }));
    res.json({ ...f, vencimientos, numero: f.numeroCompleto, cobrado, pendiente: Number(f.total) - cobrado });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
};

export const createFactura = async (req: Request, res: Response) => {
  try {
    const { clienteId, lineas = [], observaciones, formaPagoId, albaranIds = [], retencion = 0 } = req.body;
    const creadorId = (req as any).user?.id;
    if (!creadorId) return res.status(401).json({ error: 'Sin usuario autenticado' });

    const cliente = await prisma.cliente.findUnique({ where: { id: clienteId } });
    if (!cliente) return res.status(400).json({ error: 'Cliente no encontrado' });

    const pctIva = Number(cliente.tipoIva) || 21;
    let baseImponible = 0, totalIva = 0;
    const lineasCalc = lineas.map((l: any, i: number) => {
      const base = Number(l.cantidad) * Number(l.precioUnitario) * (1 - Number(l.descuento || 0) / 100);
      const iva = base * pctIva / 100;
      baseImponible += base; totalIva += iva;
      return {
        orden: i + 1, articuloId: l.articuloId || null,
        referencia: l.referencia || null, descripcion: l.descripcion || '',
        cantidad: Number(l.cantidad), precioUnitario: Number(l.precioUnitario),
        descuento: Number(l.descuento || 0), tipoIva: pctIva,
        baseLinea: base, ivaLinea: iva, totalLinea: base + iva,
      };
    });

    // IRPF retention
    const pctRetencion = Number(retencion) || 0;
    const importeRetencion = pctRetencion > 0 ? Math.round(baseImponible * pctRetencion / 100 * 100) / 100 : 0;
    const totalFactura = Math.round((baseImponible + totalIva - importeRetencion) * 100) / 100;

    const config = await prisma.configEmpresa.findFirst();
    const serie = config?.serieFactura || 'F';
    const year = new Date().getFullYear();
    const ultimaFact = await prisma.factura.findFirst({ orderBy: { numero: 'desc' }, where: { serie } });
    const n = ultimaFact ? ultimaFact.numero + 1 : 1;
    const numeroCompleto = `${serie}/${year}/${String(n).padStart(5, '0')}`;

    // Calcular fecha vencimiento desde forma de pago
    const fpId = formaPagoId || cliente.formaPagoId || null;
    let diasVto = 0;
    if (fpId) {
      const fp = await prisma.formaPago.findUnique({ where: { id: fpId } });
      if (fp) diasVto = fp.diasVto || 0;
    }
    const vencimiento = new Date();
    vencimiento.setDate(vencimiento.getDate() + diasVto);

    const factura = await prisma.factura.create({
      data: {
        serie, numero: n, numeroCompleto,
        clienteId, creadorId,
        fecha: new Date(), fechaVencimiento: vencimiento,
        estado: 'EMITIDA',
        observaciones, formaPagoId: fpId,
        baseImponible, totalIva,
        retencion: pctRetencion, importeRetencion,
        total: totalFactura,
        lineas: { create: lineasCalc }
      },
      include: { cliente: true, lineas: true }
    });

    for (const albaranId of albaranIds) {
      await prisma.facturaAlbaran.create({ data: { facturaId: factura.id, albaranId } });
      await prisma.albaranVenta.update({ where: { id: albaranId }, data: { estado: 'FACTURADO', facturado: true } });
    }

    // Generar vencimientos automáticamente
    await generarVencimientos(factura.id);

    // Crear cobro PENDIENTE (registro de cobro esperado)
    await prisma.cobro.create({
      data: {
        facturaId: factura.id,
        clienteId: factura.clienteId,
        importe: totalFactura,
        fecha: vencimiento,
        formaPago: fpId ? (await prisma.formaPago.findUnique({ where: { id: fpId } }))?.nombre || 'Transferencia' : 'Transferencia',
        estado: 'PENDIENTE',
        observaciones: 'Cobro pendiente generado automaticamente'
      }
    });

    // Asiento contable automático
    asientoFacturaVenta(factura, creadorId).catch(() => {});

    // Firma fiscal Fiskaly (async, no bloquea la respuesta)
    fiskalyService.isEnabled().then(enabled => {
      if (enabled) {
        prisma.factura.update({
          where: { id: factura.id },
          data: { estadoExpedicion: 'EMITIDA' },
        }).then(() => {
          fiskalyService.signInvoice(factura.id).catch(err => {
            console.error(`Auto-sign failed for ${factura.id}:`, err.message);
          });
        });
      }
    });

    res.status(201).json({ ...factura, numero: numeroCompleto });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
};

export const updateFactura = async (req: Request, res: Response) => {
  try {
    const factura = await prisma.factura.findUnique({ where: { id: req.params.id }, include: { cobros: true } });
    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });

    // Bloquear edición de campos restringidos si está cobrada o tiene cobros pagados
    const cobrosPagados = factura.cobros.filter((c: any) => c.estado === 'PAGADO');
    const estaCobrada = factura.estado === 'COBRADA';
    const camposRestringidos = ['fecha', 'fechaVencimiento', 'clienteId', 'lineas'];
    const intentaEditarRestringido = camposRestringidos.some(c => req.body[c] !== undefined);
    if ((cobrosPagados.length > 0 || estaCobrada) && intentaEditarRestringido) {
      return res.status(400).json({ error: 'No se puede editar: la factura está cobrada' });
    }

    const data: any = {};
    if (req.body.estado !== undefined) data.estado = req.body.estado;
    if (req.body.observaciones !== undefined) data.observaciones = req.body.observaciones;
    if (req.body.formaPagoId !== undefined) data.formaPagoId = req.body.formaPagoId || null;
    if (req.body.fecha !== undefined) data.fecha = new Date(req.body.fecha);
    if (req.body.fechaVencimiento !== undefined) data.fechaVencimiento = req.body.fechaVencimiento ? new Date(req.body.fechaVencimiento) : null;
    if (req.body.clienteId !== undefined) data.clienteId = req.body.clienteId;
    if (req.body.numeroCompleto !== undefined) {
      const nc = String(req.body.numeroCompleto).trim();
      if (!nc) return res.status(400).json({ error: 'El número de factura no puede estar vacío' });
      const existing = await prisma.factura.findFirst({ where: { numeroCompleto: nc, id: { not: req.params.id } } });
      if (existing) return res.status(400).json({ error: `Ya existe una factura con número ${nc}` });
      data.numeroCompleto = nc;
      const parts = nc.split('/');
      if (parts.length >= 1) data.serie = parts[0];
      if (parts.length >= 3) data.numero = parseInt(parts[2]) || factura.numero;
    }

    if (req.body.retencion !== undefined) {
      data.retencion = Number(req.body.retencion);
      data.importeRetencion = data.retencion > 0 ? Math.round(factura.baseImponible * data.retencion / 100 * 100) / 100 : 0;
      data.total = Math.round((factura.baseImponible + factura.totalIva - data.importeRetencion) * 100) / 100;
    }

    // Si vienen líneas, recalcular totales y reemplazar
    if (req.body.lineas && Array.isArray(req.body.lineas)) {
      let baseImponible = 0, totalIva = 0;
      const lineasCalc = req.body.lineas.map((l: any, i: number) => {
        const cant = Number(l.cantidad);
        const precio = Number(l.precioUnitario);
        const dto = Number(l.descuento || 0);
        const dto2 = Number(l.descuento2 || 0);
        const dto3 = Number(l.descuento3 || 0);
        const iva = l.tipoIva !== undefined && l.tipoIva !== null ? Number(l.tipoIva) : (Number(l.iva) || 21);
        const base = cant * precio * (1 - dto / 100) * (1 - dto2 / 100) * (1 - dto3 / 100);
        const ivaLinea = base * iva / 100;
        baseImponible += base;
        totalIva += ivaLinea;
        return {
          orden: i + 1, articuloId: l.articuloId || null,
          referencia: l.referencia || null, descripcion: l.descripcion || '',
          cantidad: cant, precioUnitario: precio,
          descuento: dto, tipoIva: iva,
          baseLinea: +base.toFixed(2), ivaLinea: +ivaLinea.toFixed(2), totalLinea: +(base + ivaLinea).toFixed(2),
        };
      });
      data.baseImponible = +baseImponible.toFixed(2);
      data.totalIva = +totalIva.toFixed(2);
      const ret = Number(req.body.retencion || factura.retencion || 0);
      const impRet = ret > 0 ? Math.round(baseImponible * ret / 100 * 100) / 100 : 0;
      data.total = +(baseImponible + totalIva - impRet).toFixed(2);

      await prisma.lineaFactura.deleteMany({ where: { facturaId: req.params.id } });
      data.lineas = { create: lineasCalc };
    }

    const updated = await prisma.factura.update({
      where: { id: req.params.id },
      data,
      include: { cliente: true, lineas: { orderBy: { orden: 'asc' } } }
    });

    // Regenerar vencimientos si cambia forma de pago o fecha
    if (req.body.formaPagoId !== undefined || req.body.fecha !== undefined) {
      await generarVencimientos(req.params.id);
    }

    res.json(updated);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
};

export const deleteFactura = async (req: Request, res: Response) => {
  try {
    const f = await prisma.factura.findUnique({
      where: { id: req.params.id },
      include: { cobros: true, vencimientos: true, albaranes: true }
    });
    if (!f) return res.status(404).json({ error: 'No encontrado' });
    const cobrosPagados = f.cobros.filter((c: any) => c.estado === 'PAGADO');
    if (cobrosPagados.length > 0) return res.status(400).json({ error: 'No se puede eliminar: tiene cobros pagados' });

    // Bloquear si hay vencimientos vencidos o con pagos
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const tieneVencimientosBloqueantes = f.vencimientos.some(v =>
      Number(v.importePagado) > 0 || new Date(v.fechaVencimiento) < hoy
    );
    if (tieneVencimientosBloqueantes) {
      return res.status(400).json({ error: 'No se puede eliminar la factura porque tiene vencimientos vencidos o con pagos registrados' });
    }

    // Obtener albaranes vinculados ANTES de eliminar la relación
    const albaranIds = f.albaranes.map((fa: any) => fa.albaranId);

    // Eliminar cobros pendientes, vencimientos, relaciones y líneas
    await prisma.cobro.deleteMany({ where: { facturaId: req.params.id, estado: 'PENDIENTE' } });
    await prisma.vencimiento.deleteMany({ where: { facturaId: req.params.id } });
    await prisma.facturaAlbaran.deleteMany({ where: { facturaId: req.params.id } });
    await prisma.lineaFactura.deleteMany({ where: { facturaId: req.params.id } });
    await prisma.factura.delete({ where: { id: req.params.id } });

    // Resetear albaranes vinculados a PENDIENTE
    if (albaranIds.length > 0) {
      await prisma.albaranVenta.updateMany({
        where: { id: { in: albaranIds } },
        data: { estado: 'PENDIENTE', facturado: false }
      });

      // Resetear pedidos vinculados a esos albaranes
      const albaranesConPedido = await prisma.albaranVenta.findMany({
        where: { id: { in: albaranIds }, pedidoId: { not: null } },
        select: { pedidoId: true }
      });
      const pedidoIds = [...new Set(albaranesConPedido.map(a => a.pedidoId!))];
      for (const pedidoId of pedidoIds) {
        await prisma.pedidoVenta.update({
          where: { id: pedidoId },
          data: { estado: 'SERVIDO' } // vuelve a SERVIDO (tiene albarán pero ya no factura)
        });
      }
    }

    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
};
