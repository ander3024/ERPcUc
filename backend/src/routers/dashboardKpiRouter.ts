import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

router.get('/perfil', async (req: any, res: Response) => {
  try {
    const rol = req.query.rol || req.user?.rol || 'ADMIN';
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    const inicioMesAnt = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
    const finMesAnt = new Date(hoy.getFullYear(), hoy.getMonth(), 0, 23, 59, 59);
    const en7dias = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    if (['SUPERADMIN', 'ADMIN'].includes(rol)) {
      const [ventasMes, ventasAnt, cobrosP, clientesN, alertas] = await Promise.all([
        prisma.factura.aggregate({ where: { fecha: { gte: inicioMes }, estado: { not: 'ANULADA' } }, _sum: { total: true } }),
        prisma.factura.aggregate({ where: { fecha: { gte: inicioMesAnt, lte: finMesAnt }, estado: { not: 'ANULADA' } }, _sum: { total: true } }),
        prisma.factura.aggregate({ where: { estado: 'EMITIDA' }, _sum: { total: true }, _count: true }),
        prisma.cliente.count({ where: { createdAt: { gte: inicioMes } } }),
        prisma.factura.count({ where: { estado: 'EMITIDA', fechaVencimiento: { lt: hoy } } })
      ]);
      res.json({
        rol, ventasMes: ventasMes._sum.total || 0, ventasAnterior: ventasAnt._sum.total || 0,
        cobrosPendientes: cobrosP._sum.total || 0, cobrosCount: cobrosP._count || 0,
        clientesNuevos: clientesN, alertas
      });
    } else if (rol === 'COMERCIAL') {
      const userId = req.user?.id;
      const [misVentas, presupP, recordatoriosHoy] = await Promise.all([
        prisma.factura.aggregate({ where: { fecha: { gte: inicioMes }, creadorId: userId, estado: { not: 'ANULADA' } }, _sum: { total: true } }),
        prisma.presupuesto.count({ where: { estado: 'ENVIADO' } }),
        prisma.recordatorioCRM.count({ where: { completado: false, fechaVence: { gte: hoy, lt: new Date(Date.now() + 86400000) } } })
      ]);
      res.json({ rol, misVentasMes: misVentas._sum.total || 0, presupuestosPendientes: presupP, recordatoriosHoy });
    } else if (rol === 'CONTABLE') {
      const [emitidas, cobrosP, pagosP, venc7d] = await Promise.all([
        prisma.factura.count({ where: { fecha: { gte: inicioMes } } }),
        prisma.factura.aggregate({ where: { estado: 'EMITIDA' }, _sum: { total: true } }),
        prisma.facturaCompra.aggregate({ where: { estado: 'EMITIDA' }, _sum: { total: true } }),
        prisma.factura.count({ where: { estado: 'EMITIDA', fechaVencimiento: { lte: en7dias } } })
      ]);
      res.json({ rol, facturasEmitidasMes: emitidas, cobrosPendientes: cobrosP._sum.total || 0, pagosPendientes: pagosP._sum.total || 0, vencimientos7dias: venc7d });
    } else if (rol === 'ALMACEN') {
      const [pedidosP, stockBajo, movHoy] = await Promise.all([
        prisma.pedidoVenta.count({ where: { estado: 'PENDIENTE' } }),
        prisma.$queryRaw`SELECT COUNT(*) as c FROM articulos WHERE activo = true AND "controlStock" = true AND "stockActual" <= "stockMinimo"`.then((r: any) => Number(r[0]?.c || 0)).catch(() => 0),
        prisma.movimientoStock.count({ where: { createdAt: { gte: hoy } } })
      ]);
      res.json({ rol, pedidosPendientes: pedidosP, stockBajo, movimientosHoy: movHoy });
    } else {
      res.json({ rol, message: 'Dashboard basico' });
    }
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
