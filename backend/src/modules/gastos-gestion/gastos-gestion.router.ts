import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/database';

const router = Router();

const CATEGORIAS = ['MATERIAL', 'SERVICIO', 'VIAJE', 'ALOJAMIENTO', 'COMIDA', 'TRANSPORTE', 'TELEFONIA', 'SOFTWARE', 'OTRO'];

router.get('/categorias', async (_req: AuthRequest, res: Response) => {
  try {
    const totals = await (prisma as any).gasto.groupBy({
      by: ['categoria'],
      _sum: { total: true },
      _count: true,
    });
    const result = CATEGORIAS.map(c => {
      const found = totals.find((t: any) => t.categoria === c);
      return { categoria: c, total: found?._sum?.total || 0, count: found?._count || 0 };
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/resumen', async (req: AuthRequest, res: Response) => {
  try {
    const now = new Date();
    const inicioMes = new Date(now.getFullYear(), now.getMonth(), 1);
    const finMes = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

    const [totalMes, pendientes, deducibles, porCategoria, porMes] = await Promise.all([
      (prisma as any).gasto.aggregate({
        where: { fecha: { gte: inicioMes, lte: finMes } },
        _sum: { total: true },
      }),
      (prisma as any).gasto.count({ where: { estado: 'PENDIENTE' } }),
      (prisma as any).gasto.aggregate({
        where: { deducible: true, fecha: { gte: inicioMes, lte: finMes } },
        _sum: { total: true },
      }),
      (prisma as any).gasto.groupBy({
        by: ['categoria'],
        _sum: { total: true },
        _count: true,
        where: { fecha: { gte: inicioMes, lte: finMes } },
      }),
      (prisma as any).$queryRaw`
        SELECT TO_CHAR(fecha, 'YYYY-MM') as mes, SUM(total) as total, COUNT(*)::int as count
        FROM gastos
        WHERE fecha >= ${new Date(now.getFullYear(), 0, 1)}
        GROUP BY TO_CHAR(fecha, 'YYYY-MM')
        ORDER BY mes
      `,
    ]);

    const presupuestos = await (prisma as any).presupuestoGasto.findMany({ where: { activo: true } });
    const totalPresupuesto = presupuestos.reduce((s: number, p: any) => s + p.importe, 0);
    const totalGastado = presupuestos.reduce((s: number, p: any) => s + p.gastado, 0);

    res.json({
      totalMes: totalMes._sum?.total || 0,
      pendientes,
      deduciblesMes: deducibles._sum?.total || 0,
      presupuestoRestante: totalPresupuesto - totalGastado,
      porCategoria: porCategoria.map((c: any) => ({ categoria: c.categoria, total: c._sum?.total || 0, count: c._count })),
      porMes: (porMes as any[]).map((m: any) => ({ mes: m.mes, total: Number(m.total), count: m.count })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/presupuestos/estado', async (_req: AuthRequest, res: Response) => {
  try {
    const presupuestos = await (prisma as any).presupuestoGasto.findMany({
      where: { activo: true },
      orderBy: { periodo: 'desc' },
    });

    const result = await Promise.all(presupuestos.map(async (p: any) => {
      let whereDate: any = {};
      if (p.periodo.match(/^\d{4}$/)) {
        const y = parseInt(p.periodo);
        whereDate = { fecha: { gte: new Date(y, 0, 1), lt: new Date(y + 1, 0, 1) } };
      } else if (p.periodo.match(/^\d{4}-Q\d$/)) {
        const [y, q] = [parseInt(p.periodo.slice(0, 4)), parseInt(p.periodo.slice(6))];
        whereDate = { fecha: { gte: new Date(y, (q - 1) * 3, 1), lt: new Date(y, q * 3, 1) } };
      } else if (p.periodo.match(/^\d{4}-\d{2}$/)) {
        const [y, m] = p.periodo.split('-').map(Number);
        whereDate = { fecha: { gte: new Date(y, m - 1, 1), lt: new Date(y, m, 1) } };
      }

      const real = await (prisma as any).gasto.aggregate({
        where: { categoria: p.categoria, ...whereDate },
        _sum: { total: true },
      });
      const gastado = real._sum?.total || 0;

      await (prisma as any).presupuestoGasto.update({
        where: { id: p.id },
        data: { gastado },
      });

      return {
        ...p,
        gastado,
        porcentaje: p.importe > 0 ? (gastado / p.importe) * 100 : 0,
        alerta: p.importe > 0 && (gastado / p.importe) * 100 >= p.alerta,
      };
    }));

    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/presupuestos', async (_req: AuthRequest, res: Response) => {
  try {
    const data = await (prisma as any).presupuestoGasto.findMany({ orderBy: { periodo: 'desc' } });
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/presupuestos', async (req: AuthRequest, res: Response) => {
  try {
    const { nombre, periodo, categoria, importe, alerta } = req.body;
    const p = await (prisma as any).presupuestoGasto.create({
      data: { nombre, periodo, categoria, importe: parseFloat(importe) || 0, alerta: parseFloat(alerta) || 80 },
    });
    res.status(201).json(p);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/presupuestos/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { nombre, periodo, categoria, importe, alerta, activo } = req.body;
    const p = await (prisma as any).presupuestoGasto.update({
      where: { id: req.params.id },
      data: { nombre, periodo, categoria, importe: importe !== undefined ? parseFloat(importe) : undefined, alerta: alerta !== undefined ? parseFloat(alerta) : undefined, activo },
    });
    res.json(p);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/presupuestos/:id', async (req: AuthRequest, res: Response) => {
  try {
    await (prisma as any).presupuestoGasto.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { page = '1', limit = '25', estado, categoria, desde, hasta, proveedorId, q } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
    const take = parseInt(limit as string);

    const where: any = {};
    if (estado) where.estado = estado;
    if (categoria) where.categoria = categoria;
    if (proveedorId) where.proveedorId = proveedorId;
    if (desde || hasta) {
      where.fecha = {};
      if (desde) where.fecha.gte = new Date(desde as string);
      if (hasta) where.fecha.lte = new Date(hasta as string);
    }
    if (q) {
      where.OR = [
        { concepto: { contains: q as string, mode: 'insensitive' } },
        { numero: { contains: q as string, mode: 'insensitive' } },
      ];
    }

    const [data, total] = await Promise.all([
      (prisma as any).gasto.findMany({
        where,
        skip,
        take,
        orderBy: { fecha: 'desc' },
        include: { proveedor: { select: { id: true, nombre: true } } },
      }),
      (prisma as any).gasto.count({ where }),
    ]);

    res.json({ data, total, page: parseInt(page as string), pages: Math.ceil(total / take) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const gasto = await (prisma as any).gasto.findUnique({
      where: { id: req.params.id },
      include: { proveedor: { select: { id: true, nombre: true } } },
    });
    if (!gasto) return res.status(404).json({ error: 'Gasto no encontrado' });
    res.json(gasto);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { fecha, proveedorId, categoria, subcategoria, concepto, baseImponible, tipoIva, formaPago, notas, deducible, proyectoId } = req.body;
    const base = parseFloat(baseImponible) || 0;
    const iva = parseFloat(tipoIva) || 21;
    const totalIva = base * (iva / 100);
    const total = base + totalIva;

    const count = await (prisma as any).gasto.count();
    const numero = `G-${new Date().getFullYear()}-${String(count + 1).padStart(5, '0')}`;

    const gasto = await (prisma as any).gasto.create({
      data: {
        numero,
        fecha: new Date(fecha || Date.now()),
        proveedorId: proveedorId || null,
        categoria: categoria || 'OTRO',
        subcategoria,
        concepto,
        baseImponible: base,
        tipoIva: iva,
        totalIva,
        total,
        formaPago,
        notas,
        deducible: deducible !== false,
        proyectoId: proyectoId || null,
        creadorId: req.user!.id,
      },
      include: { proveedor: { select: { id: true, nombre: true } } },
    });
    res.status(201).json(gasto);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { fecha, proveedorId, categoria, subcategoria, concepto, baseImponible, tipoIva, formaPago, notas, deducible } = req.body;
    const updates: any = {};
    if (fecha) updates.fecha = new Date(fecha);
    if (proveedorId !== undefined) updates.proveedorId = proveedorId || null;
    if (categoria) updates.categoria = categoria;
    if (subcategoria !== undefined) updates.subcategoria = subcategoria;
    if (concepto) updates.concepto = concepto;
    if (baseImponible !== undefined) {
      const base = parseFloat(baseImponible) || 0;
      const iva = parseFloat(tipoIva) || 21;
      updates.baseImponible = base;
      updates.tipoIva = iva;
      updates.totalIva = base * (iva / 100);
      updates.total = base + base * (iva / 100);
    }
    if (formaPago !== undefined) updates.formaPago = formaPago;
    if (notas !== undefined) updates.notas = notas;
    if (deducible !== undefined) updates.deducible = deducible;

    const gasto = await (prisma as any).gasto.update({
      where: { id: req.params.id },
      data: updates,
      include: { proveedor: { select: { id: true, nombre: true } } },
    });
    res.json(gasto);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/aprobar', async (req: AuthRequest, res: Response) => {
  try {
    const gasto = await (prisma as any).gasto.update({
      where: { id: req.params.id },
      data: { estado: 'APROBADO', aprobadoPor: req.user!.id, fechaAprobacion: new Date() },
    });
    res.json(gasto);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/rechazar', async (req: AuthRequest, res: Response) => {
  try {
    const gasto = await (prisma as any).gasto.update({
      where: { id: req.params.id },
      data: { estado: 'RECHAZADO', aprobadoPor: req.user!.id, fechaAprobacion: new Date(), notas: req.body.motivo || undefined },
    });
    res.json(gasto);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await (prisma as any).gasto.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
