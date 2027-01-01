import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { estado, prioridad, asignadoA, proyecto } = req.query;
    const where: any = {};
    if (estado) where.estado = estado;
    if (prioridad) where.prioridad = prioridad;
    if (proyecto) where.proyecto = proyecto;
    if (asignadoA) where.asignadoAId = asignadoA;
    else where.OR = [{ asignadoAId: userId }, { creadorId: userId }];

    const tareas = await prisma.tareaInterna.findMany({
      where,
      include: {
        asignadoA: { select: { id: true, nombre: true, email: true } },
        creador: { select: { id: true, nombre: true } }
      },
      orderBy: [{ orden: 'asc' }, { createdAt: 'desc' }]
    });
    res.json(tareas);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { titulo, descripcion, prioridad, estado, asignadoAId, fechaLimite, proyecto, etiquetas } = req.body;

    const maxOrden = await prisma.tareaInterna.aggregate({
      where: { estado: estado || 'PENDIENTE' },
      _max: { orden: true }
    });

    const tarea = await prisma.tareaInterna.create({
      data: {
        titulo, descripcion,
        prioridad: prioridad || 'MEDIA',
        estado: estado || 'PENDIENTE',
        creadorId: userId,
        asignadoAId: asignadoAId || userId,
        fechaLimite: fechaLimite ? new Date(fechaLimite) : null,
        proyecto: proyecto || null,
        etiquetas: etiquetas || null,
        orden: (maxOrden._max.orden || 0) + 1
      },
      include: {
        asignadoA: { select: { id: true, nombre: true, email: true } },
        creador: { select: { id: true, nombre: true } }
      }
    });
    res.json(tarea);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { titulo, descripcion, prioridad, estado, asignadoAId, fechaLimite, proyecto, etiquetas, orden } = req.body;
    const data: any = {};
    if (titulo !== undefined) data.titulo = titulo;
    if (descripcion !== undefined) data.descripcion = descripcion;
    if (prioridad !== undefined) data.prioridad = prioridad;
    if (estado !== undefined) data.estado = estado;
    if (asignadoAId !== undefined) data.asignadoAId = asignadoAId;
    if (fechaLimite !== undefined) data.fechaLimite = fechaLimite ? new Date(fechaLimite) : null;
    if (proyecto !== undefined) data.proyecto = proyecto;
    if (etiquetas !== undefined) data.etiquetas = etiquetas;
    if (orden !== undefined) data.orden = orden;
    if (estado === 'COMPLETADA') data.completadaAt = new Date();

    const tarea = await prisma.tareaInterna.update({
      where: { id: req.params.id },
      data,
      include: {
        asignadoA: { select: { id: true, nombre: true, email: true } },
        creador: { select: { id: true, nombre: true } }
      }
    });
    res.json(tarea);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/:id/mover', async (req: Request, res: Response) => {
  try {
    const { estado, orden } = req.body;
    const tarea = await prisma.tareaInterna.update({
      where: { id: req.params.id },
      data: {
        estado,
        orden,
        ...(estado === 'COMPLETADA' ? { completadaAt: new Date() } : {})
      }
    });
    res.json(tarea);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    await prisma.tareaInterna.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/estadisticas', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const [total, completadas, enProgreso, pendientes, vencidas] = await Promise.all([
      prisma.tareaInterna.count({ where: { asignadoAId: userId } }),
      prisma.tareaInterna.count({ where: { asignadoAId: userId, estado: 'COMPLETADA' } }),
      prisma.tareaInterna.count({ where: { asignadoAId: userId, estado: 'EN_PROGRESO' } }),
      prisma.tareaInterna.count({ where: { asignadoAId: userId, estado: 'PENDIENTE' } }),
      prisma.tareaInterna.count({ where: { asignadoAId: userId, estado: { not: 'COMPLETADA' }, fechaLimite: { lt: new Date() } } })
    ]);
    res.json({ total, completadas, enProgreso, pendientes, vencidas, tasaCompletado: total > 0 ? Math.round(completadas / total * 100) : 0 });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
