import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

const fmt = (n: number) => Math.round(n * 100) / 100;

router.get('/antiguedad-cobros', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    const facturas = await prisma.factura.findMany({
      where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
      include: { cliente: { select: { id: true, nombre: true, cifNif: true } } },
    });

    const buckets = { corriente: 0, de1a30: 0, de31a60: 0, de61a90: 0, mas90: 0 };
    const clienteAging: Record<string, { cliente: any; corriente: number; de1a30: number; de31a60: number; de61a90: number; mas90: number; total: number }> = {};

    for (const f of facturas) {
      const pendiente = Number(f.total) - Number(f.totalPagado);
      if (pendiente <= 0.01) continue;

      const venc = f.fechaVencimiento || f.fecha;
      const dias = Math.floor((hoy.getTime() - venc.getTime()) / 86400000);

      let bucket: keyof typeof buckets;
      if (dias <= 0) bucket = 'corriente';
      else if (dias <= 30) bucket = 'de1a30';
      else if (dias <= 60) bucket = 'de31a60';
      else if (dias <= 90) bucket = 'de61a90';
      else bucket = 'mas90';

      buckets[bucket] += pendiente;

      const cid = f.clienteId;
      if (!clienteAging[cid]) {
        clienteAging[cid] = { cliente: f.cliente, corriente: 0, de1a30: 0, de31a60: 0, de61a90: 0, mas90: 0, total: 0 };
      }
      clienteAging[cid][bucket] += pendiente;
      clienteAging[cid].total += pendiente;
    }

    const totalPendiente = Object.values(buckets).reduce((s, v) => s + v, 0);
    const clientes = Object.values(clienteAging)
      .sort((a, b) => b.total - a.total)
      .map(c => ({
        ...c,
        corriente: fmt(c.corriente), de1a30: fmt(c.de1a30), de31a60: fmt(c.de31a60),
        de61a90: fmt(c.de61a90), mas90: fmt(c.mas90), total: fmt(c.total),
      }));

    res.json({
      resumen: {
        corriente: fmt(buckets.corriente),
        de1a30: fmt(buckets.de1a30),
        de31a60: fmt(buckets.de31a60),
        de61a90: fmt(buckets.de61a90),
        mas90: fmt(buckets.mas90),
        total: fmt(totalPendiente),
      },
      clientes,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/antiguedad-pagos', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    const facturas = await prisma.facturaCompra.findMany({
      where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
      include: { proveedor: { select: { id: true, nombre: true, cifNif: true } } },
    });

    const buckets = { corriente: 0, de1a30: 0, de31a60: 0, de61a90: 0, mas90: 0 };
    const provAging: Record<string, { proveedor: any; corriente: number; de1a30: number; de31a60: number; de61a90: number; mas90: number; total: number }> = {};

    for (const f of facturas) {
      const pendiente = Number(f.total) - Number(f.totalPagado);
      if (pendiente <= 0.01) continue;

      const venc = f.fechaVencimiento || f.fecha;
      const dias = Math.floor((hoy.getTime() - venc.getTime()) / 86400000);

      let bucket: keyof typeof buckets;
      if (dias <= 0) bucket = 'corriente';
      else if (dias <= 30) bucket = 'de1a30';
      else if (dias <= 60) bucket = 'de31a60';
      else if (dias <= 90) bucket = 'de61a90';
      else bucket = 'mas90';

      buckets[bucket] += pendiente;

      const pid = f.proveedorId;
      if (!provAging[pid]) {
        provAging[pid] = { proveedor: f.proveedor, corriente: 0, de1a30: 0, de31a60: 0, de61a90: 0, mas90: 0, total: 0 };
      }
      provAging[pid][bucket] += pendiente;
      provAging[pid].total += pendiente;
    }

    const totalPendiente = Object.values(buckets).reduce((s, v) => s + v, 0);
    const proveedores = Object.values(provAging)
      .sort((a, b) => b.total - a.total)
      .map(p => ({
        ...p,
        corriente: fmt(p.corriente), de1a30: fmt(p.de1a30), de31a60: fmt(p.de31a60),
        de61a90: fmt(p.de61a90), mas90: fmt(p.mas90), total: fmt(p.total),
      }));

    res.json({
      resumen: {
        corriente: fmt(buckets.corriente),
        de1a30: fmt(buckets.de1a30),
        de31a60: fmt(buckets.de31a60),
        de61a90: fmt(buckets.de61a90),
        mas90: fmt(buckets.mas90),
        total: fmt(totalPendiente),
      },
      proveedores,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/situacion-financiera', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    const inicioAnio = new Date(hoy.getFullYear(), 0, 1);

    const [
      factVentaPend, factCompraPend,
      cobrosHoy, pagosHoy,
      ventasMes, comprasMes,
      ventasAnio, comprasAnio,
      cobrosMes, pagosMes,
      totalClientes, totalProveedores,
      stockValor,
    ] = await Promise.all([
      prisma.factura.aggregate({ where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } }, _sum: { total: true, totalPagado: true }, _count: true }),
      prisma.facturaCompra.aggregate({ where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } }, _sum: { total: true, totalPagado: true }, _count: true }),
      prisma.cobro.aggregate({ where: { fecha: { gte: inicioMes }, estado: 'PAGADO' }, _sum: { importe: true }, _count: true }),
      prisma.pago.aggregate({ where: { fecha: { gte: inicioMes } }, _sum: { importe: true }, _count: true }),
      prisma.factura.aggregate({ where: { fecha: { gte: inicioMes } }, _sum: { total: true }, _count: true }),
      prisma.facturaCompra.aggregate({ where: { fecha: { gte: inicioMes } }, _sum: { total: true }, _count: true }),
      prisma.factura.aggregate({ where: { fecha: { gte: inicioAnio } }, _sum: { total: true }, _count: true }),
      prisma.facturaCompra.aggregate({ where: { fecha: { gte: inicioAnio } }, _sum: { total: true }, _count: true }),
      prisma.cobro.aggregate({ where: { fecha: { gte: inicioMes }, estado: 'PAGADO' }, _sum: { importe: true } }),
      prisma.pago.aggregate({ where: { fecha: { gte: inicioMes } }, _sum: { importe: true } }),
      prisma.cliente.count({ where: { activo: true } }),
      prisma.proveedor.count({ where: { activo: true } }),
      prisma.$queryRaw<[{ valor: number }]>`
        SELECT COALESCE(SUM("stockActual" * COALESCE("precioCoste", 0)), 0) as valor
        FROM articulos WHERE activo = true AND "controlStock" = true
      `.catch(() => [{ valor: 0 }]),
    ]);

    const cuentasCobrar = fmt((factVentaPend._sum.total || 0) - (factVentaPend._sum.totalPagado || 0));
    const cuentasPagar = fmt((factCompraPend._sum.total || 0) - (factCompraPend._sum.totalPagado || 0));

    const ventasMesTotal = fmt(ventasMes._sum.total || 0);
    const comprasMesTotal = fmt(comprasMes._sum.total || 0);
    const margenMes = fmt((ventasMes._sum.total || 0) - (comprasMes._sum.total || 0));

    const ventasAnioTotal = fmt(ventasAnio._sum.total || 0);
    const comprasAnioTotal = fmt(comprasAnio._sum.total || 0);
    const margenAnio = fmt((ventasAnio._sum.total || 0) - (comprasAnio._sum.total || 0));

    const cobrosEsteM = fmt(cobrosMes._sum.importe || 0);
    const pagosEsteM = fmt(pagosMes._sum.importe || 0);
    const flujoNetoMes = fmt((cobrosMes._sum.importe || 0) - (pagosMes._sum.importe || 0));

    // Evolución últimos 12 meses
    const meses = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
      const fin = new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59);
      meses.push({ inicio: d, fin, label: d.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' }) });
    }

    const evolucion = await Promise.all(meses.map(async m => {
      const [v, c] = await Promise.all([
        prisma.factura.aggregate({ where: { fecha: { gte: m.inicio, lte: m.fin } }, _sum: { total: true } }),
        prisma.facturaCompra.aggregate({ where: { fecha: { gte: m.inicio, lte: m.fin } }, _sum: { total: true } }),
      ]);
      return {
        mes: m.label,
        ventas: fmt(v._sum.total || 0),
        compras: fmt(c._sum.total || 0),
        margen: fmt((v._sum.total || 0) - (c._sum.total || 0)),
      };
    }));

    res.json({
      cuentasCobrar, facturasCobrarCount: factVentaPend._count,
      cuentasPagar, facturasPagarCount: factCompraPend._count,
      ventasMes: ventasMesTotal, comprasMes: comprasMesTotal, margenMes,
      ventasAnio: ventasAnioTotal, comprasAnio: comprasAnioTotal, margenAnio,
      cobrosEsteM, pagosEsteM, flujoNetoMes,
      totalClientes, totalProveedores,
      valorStock: fmt(Number((stockValor as any)[0]?.valor || 0)),
      evolucion,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
