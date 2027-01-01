import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET / - Cash flow projection
router.get('/', async (req: any, res: Response) => {
  try {
    const dias = parseInt(req.query.dias as string) || 90;
    const now = new Date();
    const hasta = new Date(now.getTime() + dias * 24 * 60 * 60 * 1000);

    // Generate 3 month buckets
    const meses: { mes: string; inicio: Date; fin: Date }[] = [];
    for (let i = 0; i < 3; i++) {
      const inicio = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const fin = new Date(now.getFullYear(), now.getMonth() + i + 1, 0, 23, 59, 59, 999);
      meses.push({
        mes: `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, '0')}`,
        inicio,
        fin,
      });
    }

    // Cobros previstos: vencimientos PENDIENTE o VENCIDO
    const vencimientos = await prisma.vencimiento.findMany({
      where: {
        estado: { in: ['PENDIENTE', 'VENCIDO'] },
        fechaVencimiento: { gte: meses[0].inicio, lte: meses[2].fin },
      },
    });

    // Pagos previstos: facturas compra no pagadas
    const facturasCompra = await prisma.facturaCompra.findMany({
      where: {
        estado: { notIn: ['COBRADA', 'ANULADA'] },
        fechaVencimiento: { gte: meses[0].inicio, lte: meses[2].fin },
      },
    });

    // Saldo banco: sum cobros PAGADO - sum pagos
    const cobrosAggregate = await prisma.cobro.aggregate({
      where: { estado: 'PAGADO' },
      _sum: { importe: true },
    });
    const pagosAggregate = await prisma.pago.aggregate({
      _sum: { importe: true },
    });

    const saldo_banco = (cobrosAggregate._sum.importe || 0) - (pagosAggregate._sum.importe || 0);

    let saldo_acumulado = saldo_banco;
    const resultado = meses.map(({ mes, inicio, fin }) => {
      const cobros_previstos = vencimientos
        .filter(v => v.fechaVencimiento >= inicio && v.fechaVencimiento <= fin)
        .reduce((sum, v) => sum + (v.importe - v.importePagado), 0);

      const pagos_previstos = facturasCompra
        .filter(f => f.fechaVencimiento && f.fechaVencimiento >= inicio && f.fechaVencimiento <= fin)
        .reduce((sum, f) => sum + (Number(f.total) - Number(f.totalPagado)), 0);

      const saldo_neto = cobros_previstos - pagos_previstos;
      saldo_acumulado += saldo_neto;

      return {
        mes,
        cobros_previstos: Math.round(cobros_previstos * 100) / 100,
        pagos_previstos: Math.round(pagos_previstos * 100) / 100,
        saldo_neto: Math.round(saldo_neto * 100) / 100,
        saldo_acumulado: Math.round(saldo_acumulado * 100) / 100,
      };
    });

    res.json(resultado);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /prevision - Comprehensive cash flow forecast
router.get('/prevision', async (req: any, res: Response) => {
  try {
    const mesesParam = Math.min(Math.max(parseInt(req.query.meses as string) || 6, 1), 12);
    const now = new Date();

    const MESES_ES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

    const buckets: { periodo: string; mes: string; inicio: Date; fin: Date }[] = [];
    for (let i = 0; i < mesesParam; i++) {
      const inicio = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const fin = new Date(now.getFullYear(), now.getMonth() + i + 1, 0, 23, 59, 59, 999);
      buckets.push({
        periodo: `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, '0')}`,
        mes: `${MESES_ES[inicio.getMonth()]} ${inicio.getFullYear()}`,
        inicio,
        fin,
      });
    }

    const rangeStart = buckets[0].inicio;
    const rangeEnd = buckets[buckets.length - 1].fin;

    // Current bank balance
    const cuentas = await prisma.cuentaBancaria.findMany({ where: { activa: true } });
    const saldoActual = cuentas.reduce((s, c) => s + Number(c.saldoActual), 0);

    // Cobros: pending vencimientos with client info
    const vencimientos = await prisma.vencimiento.findMany({
      where: {
        estado: { in: ['PENDIENTE', 'VENCIDO'] },
        fechaVencimiento: { gte: rangeStart, lte: rangeEnd },
      },
      include: { factura: { select: { cliente: { select: { id: true, nombre: true } } } } },
    });

    // Pagos: unpaid purchase invoices with provider info
    const facturasCompra = await prisma.facturaCompra.findMany({
      where: {
        estado: { notIn: ['COBRADA', 'ANULADA'] },
        OR: [
          { fechaVencimiento: { gte: rangeStart, lte: rangeEnd } },
          { fechaVencimiento: null, fecha: { gte: rangeStart, lte: rangeEnd } },
        ],
      },
      include: { proveedor: { select: { id: true, nombre: true } } },
    });

    // Contratos recurrentes activos
    const contratos = await prisma.contrato.findMany({
      where: { estado: 'activo', autoFacturar: true },
      include: { cliente: { select: { nombre: true } } },
    });

    let saldoAcumulado = Math.round(saldoActual * 100) / 100;
    let totalCobros = 0, totalPagos = 0;
    let mesesNegativo = 0;

    const prevision = buckets.map(({ periodo, mes, inicio, fin }) => {
      // Cobros from vencimientos
      const cobrosDelMes = vencimientos.filter(v => v.fechaVencimiento >= inicio && v.fechaVencimiento <= fin);
      const cobrosPrevistos = cobrosDelMes.reduce((s, v) => s + (Number(v.importe) - Number(v.importePagado)), 0);

      // Group cobros by client
      const cobrosPorCliente: Record<string, { nombre: string; importe: number }> = {};
      for (const v of cobrosDelMes) {
        const nombre = v.factura?.cliente?.nombre || 'Sin cliente';
        if (!cobrosPorCliente[nombre]) cobrosPorCliente[nombre] = { nombre, importe: 0 };
        cobrosPorCliente[nombre].importe += Number(v.importe) - Number(v.importePagado);
      }

      // Pagos from purchase invoices
      const pagosDelMes = facturasCompra.filter(f => {
        const fv = f.fechaVencimiento || f.fecha;
        return fv >= inicio && fv <= fin;
      });
      const pagosPrevistos = pagosDelMes.reduce((s, f) => s + (Number(f.total) - Number(f.totalPagado)), 0);

      // Group pagos by provider
      const pagosPorProveedor: Record<string, { nombre: string; importe: number }> = {};
      for (const f of pagosDelMes) {
        const nombre = f.proveedor?.nombre || 'Sin proveedor';
        if (!pagosPorProveedor[nombre]) pagosPorProveedor[nombre] = { nombre, importe: 0 };
        pagosPorProveedor[nombre].importe += Number(f.total) - Number(f.totalPagado);
      }

      // Contratos recurrentes amount for this month
      let contratosRecurrentes = 0;
      for (const c of contratos) {
        let mensual = Number(c.total);
        if (c.periodicidad === 'trimestral') mensual /= 3;
        else if (c.periodicidad === 'semestral') mensual /= 6;
        else if (c.periodicidad === 'anual') mensual /= 12;
        contratosRecurrentes += mensual;
      }

      const r = (n: number) => Math.round(n * 100) / 100;
      const cobros = r(cobrosPrevistos + contratosRecurrentes);
      const pagos = r(pagosPrevistos);
      saldoAcumulado = r(saldoAcumulado + cobros - pagos);
      totalCobros += cobros;
      totalPagos += pagos;
      if (saldoAcumulado < 0) mesesNegativo++;

      return {
        periodo,
        mes,
        cobrosPrevistos: r(cobrosPrevistos),
        pagosPrevistos: pagos,
        contratosRecurrentes: r(contratosRecurrentes),
        saldoPrevisto: saldoAcumulado,
        desglose: {
          cobrosPorCliente: Object.values(cobrosPorCliente)
            .sort((a, b) => b.importe - a.importe).slice(0, 5)
            .map(c => ({ nombre: c.nombre, importe: r(c.importe) })),
          pagosPorProveedor: Object.values(pagosPorProveedor)
            .sort((a, b) => b.importe - a.importe).slice(0, 5)
            .map(p => ({ nombre: p.nombre, importe: r(p.importe) })),
        },
      };
    });

    res.json({
      saldoActual: Math.round(saldoActual * 100) / 100,
      prevision,
      resumen: {
        totalCobros: Math.round(totalCobros * 100) / 100,
        totalPagos: Math.round(totalPagos * 100) / 100,
        saldoFinal: prevision[prevision.length - 1]?.saldoPrevisto || saldoActual,
        mesesNegativo,
      },
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /impagados - Facturas con cobros vencidos
router.get('/impagados', async (req: any, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const diasMin = parseInt(req.query.diasMin as string) || 0;

    const hoy = new Date();
    const fechaLimite = new Date(hoy.getTime() - diasMin * 24 * 60 * 60 * 1000);

    const where: any = {
      estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] },
      fechaVencimiento: { lt: fechaLimite },
    };

    const [facturas, total] = await Promise.all([
      prisma.factura.findMany({
        where,
        include: {
          cliente: { select: { id: true, nombre: true, cifNif: true, email: true, telefono: true } },
        },
        orderBy: { fechaVencimiento: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.factura.count({ where }),
    ]);

    const impagados = facturas.map(f => {
      const pendiente = Number(f.total) - Number(f.totalPagado);
      const diasVencido = Math.floor((hoy.getTime() - new Date(f.fechaVencimiento!).getTime()) / (1000 * 60 * 60 * 24));
      return {
        id: f.id,
        numeroCompleto: f.numeroCompleto,
        fecha: f.fecha,
        fechaVencimiento: f.fechaVencimiento,
        total: Number(f.total),
        totalPagado: Number(f.totalPagado),
        pendiente,
        diasVencido,
        cliente: f.cliente,
        estado: f.estado,
        tramo: diasVencido <= 30 ? '0-30' : diasVencido <= 60 ? '31-60' : diasVencido <= 90 ? '61-90' : '90+',
      };
    });

    const totalPendiente = impagados.reduce((s, i) => s + i.pendiente, 0);
    const porTramo = {
      '0-30': impagados.filter(i => i.tramo === '0-30').reduce((s, i) => s + i.pendiente, 0),
      '31-60': impagados.filter(i => i.tramo === '31-60').reduce((s, i) => s + i.pendiente, 0),
      '61-90': impagados.filter(i => i.tramo === '61-90').reduce((s, i) => s + i.pendiente, 0),
      '90+': impagados.filter(i => i.tramo === '90+').reduce((s, i) => s + i.pendiente, 0),
    };

    res.json({ impagados, total, totalPendiente, porTramo, page, totalPages: Math.ceil(total / limit) });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /remesas - Remesas SEPA
router.get('/remesas', async (req: any, res: Response) => {
  try {
    const remesas = await prisma.remesaSEPA.findMany({
      include: { _count: { select: { recibos: true } } },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json(remesas);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /remesas/:id - Detalle remesa
router.get('/remesas/:id', async (req: any, res: Response) => {
  try {
    const remesa = await prisma.remesaSEPA.findUnique({
      where: { id: req.params.id },
      include: { recibos: { include: { factura: { select: { numeroCompleto: true } }, cliente: { select: { nombre: true } } } } },
    });
    if (!remesa) return res.status(404).json({ error: 'No encontrada' });
    res.json(remesa);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
