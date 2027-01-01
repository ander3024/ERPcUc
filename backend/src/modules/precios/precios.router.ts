import { Router, Response } from 'express';
import { prisma } from '../../config/database';
import { calcularPrecio, validarPromocion, calcularRappelCliente } from './precios.service';

const router = Router();

router.get('/reglas', async (req: any, res: Response) => {
  try {
    const { clienteId, familiaId, articuloId, activa } = req.query;
    const where: any = {};
    if (clienteId) where.clienteId = clienteId;
    if (familiaId) where.familiaId = familiaId;
    if (articuloId) where.articuloId = articuloId;
    if (activa !== undefined) where.activa = activa === 'true';
    const reglas = await prisma.reglaPrecio.findMany({
      where,
      include: { cliente: { select: { id: true, nombre: true, codigo: true } }, articulo: { select: { id: true, referencia: true, nombre: true } } },
      orderBy: { prioridad: 'desc' },
    });
    res.json(reglas);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/reglas', async (req: any, res: Response) => {
  try {
    const regla = await prisma.reglaPrecio.create({ data: req.body });
    res.status(201).json(regla);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/reglas/:id', async (req: any, res: Response) => {
  try {
    const regla = await prisma.reglaPrecio.update({ where: { id: req.params.id }, data: req.body });
    res.json(regla);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/reglas/:id', async (req: any, res: Response) => {
  try {
    await prisma.reglaPrecio.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/promociones', async (req: any, res: Response) => {
  try {
    const { activa } = req.query;
    const where: any = {};
    if (activa !== undefined) where.activa = activa === 'true';
    const promos = await prisma.promocion.findMany({ where, orderBy: { createdAt: 'desc' } });
    res.json(promos);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/promociones', async (req: any, res: Response) => {
  try {
    const promo = await prisma.promocion.create({ data: req.body });
    res.status(201).json(promo);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/promociones/:id', async (req: any, res: Response) => {
  try {
    const promo = await prisma.promocion.update({ where: { id: req.params.id }, data: req.body });
    res.json(promo);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/promociones/:id', async (req: any, res: Response) => {
  try {
    await prisma.promocion.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/promociones/validar/:codigo', async (req: any, res: Response) => {
  try {
    const result = await validarPromocion(req.params.codigo);
    res.json(result);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/simular', async (req: any, res: Response) => {
  try {
    const { articuloId, clienteId, cantidad } = req.query;
    if (!articuloId) return res.status(400).json({ error: 'articuloId requerido' });
    const result = await calcularPrecio(articuloId as string, clienteId as string || null, parseFloat(cantidad as string) || 1);
    if (!result) return res.status(404).json({ error: 'Artículo no encontrado' });
    res.json(result);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/cliente/:id', async (req: any, res: Response) => {
  try {
    const reglas = await prisma.reglaPrecio.findMany({
      where: { activa: true, clienteId: req.params.id },
      include: { articulo: { select: { id: true, referencia: true, nombre: true } } },
      orderBy: { prioridad: 'desc' },
    });
    res.json(reglas);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/rappels', async (req: any, res: Response) => {
  try {
    const configs = await prisma.rappelConfig.findMany({
      include: {
        tramos: { orderBy: { importeDesde: 'asc' } },
        cliente: { select: { id: true, nombre: true, codigo: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(configs);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/rappels', async (req: any, res: Response) => {
  try {
    const { tramos, ...data } = req.body;
    const config = await prisma.rappelConfig.create({
      data: { ...data, tramos: { create: tramos || [] } },
      include: { tramos: true },
    });
    res.status(201).json(config);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/rappels/:id', async (req: any, res: Response) => {
  try {
    const { tramos, ...data } = req.body;
    await prisma.rappelTramo.deleteMany({ where: { rappelId: req.params.id } });
    const config = await prisma.rappelConfig.update({
      where: { id: req.params.id },
      data: { ...data, tramos: { create: tramos || [] } },
      include: { tramos: true },
    });
    res.json(config);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/rappels/:id', async (req: any, res: Response) => {
  try {
    await prisma.rappelConfig.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/rappels/cliente/:clienteId', async (req: any, res: Response) => {
  try {
    const result = await calcularRappelCliente(req.params.clienteId, req.query.periodo as string);
    res.json(result);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/rappels/resumen', async (req: any, res: Response) => {
  try {
    const configs = await prisma.rappelConfig.findMany({
      where: { activo: true, clienteId: { not: null } },
      include: { cliente: { select: { id: true, nombre: true, codigo: true } }, tramos: { orderBy: { importeDesde: 'asc' } } },
    });

    const resumen = await Promise.all(configs.map(async (config) => {
      if (!config.clienteId) return null;
      const rappels = await calcularRappelCliente(config.clienteId, config.periodo);
      return { ...config, calculo: rappels[0] || null };
    }));

    res.json(resumen.filter(Boolean));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
