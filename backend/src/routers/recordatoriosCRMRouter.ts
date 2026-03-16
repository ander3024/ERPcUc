import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

// GET /proximos (BEFORE /:id)
router.get('/proximos', async (req: any, res: Response) => {
  try {
    const en7dias = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const records = await prisma.recordatorioCRM.findMany({
      where: { completado: false, fechaVence: { lte: en7dias } },
      include: { cliente: { select: { id: true, nombre: true } } },
      orderBy: { fechaVence: 'asc' }
    });
    res.json(records);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /cliente/:clienteId (BEFORE /:id)
router.get('/cliente/:clienteId', async (req: any, res: Response) => {
  try {
    const records = await prisma.recordatorioCRM.findMany({
      where: { clienteId: req.params.clienteId },
      orderBy: { fechaVence: 'asc' }
    });
    res.json(records);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET / - list with filters
router.get('/', async (req: any, res: Response) => {
  try {
    const where: any = {};
    if (req.query.completado !== undefined) where.completado = req.query.completado === 'true';
    if (req.query.prioridad) where.prioridad = req.query.prioridad;
    if (req.query.tipo) where.tipo = req.query.tipo;
    if (req.query.clienteId) where.clienteId = req.query.clienteId;
    const records = await prisma.recordatorioCRM.findMany({
      where,
      include: { cliente: { select: { id: true, nombre: true } } },
      orderBy: [{ completado: 'asc' }, { fechaVence: 'asc' }],
      take: 200
    });
    res.json(records);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /
router.post('/', async (req: any, res: Response) => {
  try {
    const { titulo, descripcion, fechaVence, prioridad, tipo, clienteId, presupuestoId, asignadoAId } = req.body;
    if (!titulo || !fechaVence) return res.status(400).json({ error: 'titulo y fechaVence son obligatorios' });
    const record = await prisma.recordatorioCRM.create({
      data: { titulo, descripcion, fechaVence: new Date(fechaVence), prioridad: prioridad || 'media', tipo: tipo || 'llamada', clienteId: clienteId || null, presupuestoId: presupuestoId || null, asignadoAId: asignadoAId || null },
      include: { cliente: { select: { id: true, nombre: true } } }
    });
    // Create notification if due today or tomorrow
    const vence = new Date(fechaVence);
    const manana = new Date(Date.now() + 24 * 60 * 60 * 1000);
    if (vence <= manana) {
      const admins = await prisma.usuario.findMany({ where: { activo: true }, select: { id: true } });
      for (const a of admins) {
        await prisma.notificacion.create({
          data: { usuarioId: a.id, tipo: 'recordatorio', titulo: 'Recordatorio proximo', mensaje: titulo, enlace: '/crm/recordatorios' }
        });
      }
    }
    res.status(201).json(record);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// PUT /:id/completar
router.put('/:id/completar', async (req: any, res: Response) => {
  try {
    const record = await prisma.recordatorioCRM.update({ where: { id: req.params.id }, data: { completado: true } });
    res.json(record);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// PUT /:id
router.put('/:id', async (req: any, res: Response) => {
  try {
    const data: any = {};
    ['titulo', 'descripcion', 'prioridad', 'tipo', 'clienteId', 'presupuestoId', 'asignadoAId', 'completado'].forEach(f => {
      if (req.body[f] !== undefined) data[f] = req.body[f];
    });
    if (req.body.fechaVence) data.fechaVence = new Date(req.body.fechaVence);
    const record = await prisma.recordatorioCRM.update({ where: { id: req.params.id }, data, include: { cliente: { select: { id: true, nombre: true } } } });
    res.json(record);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// DELETE /:id
router.delete('/:id', async (req: any, res: Response) => {
  try {
    await prisma.recordatorioCRM.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
