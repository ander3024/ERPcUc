import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

function buildTree(items: any[], parentId: string | null = null): any[] {
  return items
    .filter(i => i.parentId === parentId)
    .map(i => ({ ...i, children: buildTree(items, i.id) }));
}

router.get('/', async (req: Request, res: Response) => {
  const { tipo, activo } = req.query;
  const where: any = {};
  if (tipo) where.tipo = tipo;
  if (activo !== undefined) where.activo = activo === 'true';
  const centros = await prisma.centroCoste.findMany({
    where,
    include: { _count: { select: { imputaciones: true, children: true } } },
    orderBy: { codigo: 'asc' }
  });
  res.json(centros);
});

router.get('/arbol', async (_req: Request, res: Response) => {
  const centros = await prisma.centroCoste.findMany({
    where: { activo: true },
    include: { _count: { select: { imputaciones: true } } },
    orderBy: { codigo: 'asc' }
  });
  res.json(buildTree(centros));
});

router.get('/informe', async (req: Request, res: Response) => {
  const { desde, hasta } = req.query;
  const fechaFilter: any = {};
  if (desde) fechaFilter.gte = new Date(desde as string);
  if (hasta) fechaFilter.lte = new Date(hasta as string);

  const centros = await prisma.centroCoste.findMany({
    where: { activo: true },
    include: {
      imputaciones: {
        where: Object.keys(fechaFilter).length ? { fecha: fechaFilter } : undefined,
      }
    },
    orderBy: { codigo: 'asc' }
  });

  const informe = centros.map(c => {
    const ingresos = c.imputaciones
      .filter((i: any) => i.importe > 0)
      .reduce((s: number, i: any) => s + i.importe, 0);
    const gastos = c.imputaciones
      .filter((i: any) => i.importe < 0)
      .reduce((s: number, i: any) => s + Math.abs(i.importe), 0);
    const neto = ingresos - gastos;
    const desviacion = c.presupuesto ? ((neto - c.presupuesto) / Math.abs(c.presupuesto)) * 100 : null;

    return {
      id: c.id, codigo: c.codigo, nombre: c.nombre, tipo: c.tipo,
      presupuesto: c.presupuesto, ingresos, gastos, neto, desviacion,
      numImputaciones: c.imputaciones.length
    };
  });

  const totales = {
    presupuesto: informe.reduce((s, c) => s + (c.presupuesto || 0), 0),
    ingresos: informe.reduce((s, c) => s + c.ingresos, 0),
    gastos: informe.reduce((s, c) => s + c.gastos, 0),
    neto: informe.reduce((s, c) => s + c.neto, 0),
  };

  res.json({ centros: informe, totales });
});

router.get('/distribucion', async (req: Request, res: Response) => {
  const { desde, hasta } = req.query;
  const fechaFilter: any = {};
  if (desde) fechaFilter.gte = new Date(desde as string);
  if (hasta) fechaFilter.lte = new Date(hasta as string);

  const centros = await prisma.centroCoste.findMany({
    where: { activo: true },
    include: {
      imputaciones: {
        where: Object.keys(fechaFilter).length ? { fecha: fechaFilter } : undefined,
      }
    }
  });

  const data = centros
    .map(c => ({
      nombre: c.nombre,
      codigo: c.codigo,
      total: c.imputaciones.reduce((s: number, i: any) => s + Math.abs(i.importe), 0)
    }))
    .filter(d => d.total > 0)
    .sort((a, b) => b.total - a.total);

  res.json(data);
});

router.get('/:id', async (req: Request, res: Response) => {
  const centro = await prisma.centroCoste.findUnique({
    where: { id: req.params.id },
    include: { parent: true, children: true, _count: { select: { imputaciones: true } } }
  });
  if (!centro) return res.status(404).json({ error: 'Centro no encontrado' });
  res.json(centro);
});

router.get('/:id/resumen', async (req: Request, res: Response) => {
  const { desde, hasta } = req.query;
  const fechaFilter: any = {};
  if (desde) fechaFilter.gte = new Date(desde as string);
  if (hasta) fechaFilter.lte = new Date(hasta as string);

  const centro = await prisma.centroCoste.findUnique({ where: { id: req.params.id } });
  if (!centro) return res.status(404).json({ error: 'Centro no encontrado' });

  const imputaciones = await prisma.imputacionCoste.findMany({
    where: {
      centroCosteId: req.params.id,
      ...(Object.keys(fechaFilter).length ? { fecha: fechaFilter } : {})
    }
  });

  const ingresos = imputaciones.filter(i => i.importe > 0).reduce((s, i) => s + i.importe, 0);
  const gastos = imputaciones.filter(i => i.importe < 0).reduce((s, i) => s + Math.abs(i.importe), 0);
  const neto = ingresos - gastos;
  const desviacion = centro.presupuesto ? ((neto - centro.presupuesto) / Math.abs(centro.presupuesto)) * 100 : null;

  const porMes: Record<string, { ingresos: number; gastos: number }> = {};
  imputaciones.forEach(i => {
    const key = `${new Date(i.fecha).getFullYear()}-${String(new Date(i.fecha).getMonth() + 1).padStart(2, '0')}`;
    if (!porMes[key]) porMes[key] = { ingresos: 0, gastos: 0 };
    if (i.importe > 0) porMes[key].ingresos += i.importe;
    else porMes[key].gastos += Math.abs(i.importe);
  });

  const porTipo: Record<string, number> = {};
  imputaciones.forEach(i => {
    porTipo[i.tipo] = (porTipo[i.tipo] || 0) + Math.abs(i.importe);
  });

  res.json({
    centro, ingresos, gastos, neto, desviacion,
    numImputaciones: imputaciones.length,
    porMes: Object.entries(porMes).map(([mes, v]) => ({ mes, ...v })).sort((a, b) => a.mes.localeCompare(b.mes)),
    porTipo: Object.entries(porTipo).map(([tipo, total]) => ({ tipo, total }))
  });
});

router.get('/:id/imputaciones', async (req: Request, res: Response) => {
  const { tipo, desde, hasta, page = '1', limit = '50' } = req.query;
  const where: any = { centroCosteId: req.params.id };
  if (tipo) where.tipo = tipo;
  const fechaFilter: any = {};
  if (desde) fechaFilter.gte = new Date(desde as string);
  if (hasta) fechaFilter.lte = new Date(hasta as string);
  if (Object.keys(fechaFilter).length) where.fecha = fechaFilter;

  const skip = (Number(page) - 1) * Number(limit);
  const [items, total] = await Promise.all([
    prisma.imputacionCoste.findMany({ where, orderBy: { fecha: 'desc' }, skip, take: Number(limit) }),
    prisma.imputacionCoste.count({ where })
  ]);
  res.json({ items, total, page: Number(page), pages: Math.ceil(total / Number(limit)) });
});

router.post('/', async (req: Request, res: Response) => {
  const { codigo, nombre, tipo, parentId, presupuesto } = req.body;
  if (!codigo || !nombre) return res.status(400).json({ error: 'Código y nombre requeridos' });

  const centro = await prisma.centroCoste.create({
    data: { codigo, nombre, tipo: tipo || 'DEPARTAMENTO', parentId: parentId || null, presupuesto: presupuesto ? Number(presupuesto) : null }
  });
  res.status(201).json(centro);
});

router.put('/:id', async (req: Request, res: Response) => {
  const { codigo, nombre, tipo, parentId, presupuesto, activo } = req.body;
  const centro = await prisma.centroCoste.update({
    where: { id: req.params.id },
    data: {
      ...(codigo !== undefined && { codigo }),
      ...(nombre !== undefined && { nombre }),
      ...(tipo !== undefined && { tipo }),
      ...(parentId !== undefined && { parentId: parentId || null }),
      ...(presupuesto !== undefined && { presupuesto: presupuesto !== null ? Number(presupuesto) : null }),
      ...(activo !== undefined && { activo })
    }
  });
  res.json(centro);
});

router.delete('/:id', async (req: Request, res: Response) => {
  await prisma.imputacionCoste.deleteMany({ where: { centroCosteId: req.params.id } });
  await prisma.centroCoste.deleteMany({ where: { parentId: req.params.id } });
  await prisma.centroCoste.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

router.post('/:id/imputar', async (req: Request, res: Response) => {
  const { tipo, concepto, importe, fecha, referenciaId } = req.body;
  if (!concepto || importe === undefined) return res.status(400).json({ error: 'Concepto e importe requeridos' });

  const imp = await prisma.imputacionCoste.create({
    data: {
      centroCosteId: req.params.id,
      tipo: tipo || 'MANUAL',
      concepto,
      importe: Number(importe),
      fecha: fecha ? new Date(fecha) : new Date(),
      referenciaId: referenciaId || null
    }
  });
  res.status(201).json(imp);
});

export default router;
