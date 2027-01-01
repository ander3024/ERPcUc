import { Router, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

router.get('/resumen', async (_req: any, res: Response) => {
  try {
    const ahora = new Date();
    const mesActual = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const mesAnterior = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
    const finMesAnterior = new Date(ahora.getFullYear(), ahora.getMonth(), 0);

    const [totalMes, totalMesAnterior, pendientes, proveedores, pedidosPendientes] = await Promise.all([
      prisma.facturaCompra.aggregate({ where: { fecha: { gte: mesActual }, estado: { not: 'ANULADA' } }, _sum: { total: true }, _count: true }),
      prisma.facturaCompra.aggregate({ where: { fecha: { gte: mesAnterior, lte: finMesAnterior }, estado: { not: 'ANULADA' } }, _sum: { total: true } }),
      prisma.facturaCompra.aggregate({ where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA'] } }, _sum: { total: true }, _count: true }),
      prisma.proveedor.count({ where: { activo: true } }),
      prisma.pedidoCompra.count({ where: { estado: { in: ['BORRADOR', 'ENVIADO', 'PARCIALMENTE_RECIBIDO'] } } }),
    ]);

    const comprasMes = totalMes._sum.total || 0;
    const comprasMesAnt = totalMesAnterior._sum.total || 0;
    const variacion = comprasMesAnt > 0 ? ((comprasMes - comprasMesAnt) / comprasMesAnt * 100) : 0;

    res.json({
      comprasMes: Math.round(comprasMes * 100) / 100,
      numFacturasMes: totalMes._count,
      variacionMensual: Math.round(variacion * 100) / 100,
      pendientePago: Math.round((pendientes._sum.total || 0) * 100) / 100,
      facturasPendientes: pendientes._count,
      proveedoresActivos: proveedores,
      pedidosPendientes,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/top-proveedores', async (_req: any, res: Response) => {
  try {
    const proveedores = await prisma.proveedor.findMany({
      where: { activo: true },
      include: {
        facturasCompra: { select: { total: true }, where: { estado: { not: 'ANULADA' } } },
        _count: { select: { facturasCompra: true } },
      },
    });

    const ranking = proveedores.map(p => ({
      id: p.id, nombre: p.nombre, cifNif: p.cifNif,
      totalComprado: Math.round(p.facturasCompra.reduce((s, f) => s + f.total, 0) * 100) / 100,
      numFacturas: p._count.facturasCompra,
    })).filter(p => p.numFacturas > 0).sort((a, b) => b.totalComprado - a.totalComprado).slice(0, 20);

    res.json(ranking);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/evolucion', async (_req: any, res: Response) => {
  try {
    const facturas = await prisma.facturaCompra.findMany({
      where: { estado: { not: 'ANULADA' } },
      select: { fecha: true, total: true },
      orderBy: { fecha: 'asc' },
    });

    const meses: Record<string, { total: number; count: number }> = {};
    const ahora = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      meses[key] = { total: 0, count: 0 };
    }

    for (const f of facturas) {
      const key = `${f.fecha.getFullYear()}-${String(f.fecha.getMonth() + 1).padStart(2, '0')}`;
      if (meses[key]) { meses[key].total += f.total; meses[key].count++; }
    }

    res.json(Object.entries(meses).map(([mes, d]) => ({ mes, ...d, total: Math.round(d.total * 100) / 100 })));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/vencimientos', async (_req: any, res: Response) => {
  try {
    const ahora = new Date();
    const facturas = await prisma.facturaCompra.findMany({
      where: {
        estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA'] },
        fechaVencimiento: { not: null },
      },
      include: { proveedor: { select: { nombre: true } } },
      orderBy: { fechaVencimiento: 'asc' },
      take: 30,
    });

    res.json(facturas.map(f => {
      const dias = f.fechaVencimiento ? Math.ceil((f.fechaVencimiento.getTime() - ahora.getTime()) / 86400000) : 0;
      return {
        id: f.id, numero: f.numeroProveedor, proveedor: f.proveedor?.nombre,
        total: f.total, fechaVencimiento: f.fechaVencimiento, diasRestantes: dias,
        vencida: dias < 0,
      };
    }));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
