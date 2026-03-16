import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const router = Router();

// ============================================
// STATIC ROUTES (before /:id)
// ============================================

// GET / - list projects
router.get('/', async (req: any, res: Response) => {
  try {
    const proyectos = await prisma.proyecto.findMany({
      include: {
        cliente: { select: { nombre: true } },
        tareas: true,
        horas: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    const result = proyectos.map((p) => {
      const tareasTotal = p.tareas.length;
      const tareasCompletadas = p.tareas.filter((t) => t.estado === 'DONE').length;
      const porcentaje = tareasTotal > 0 ? Math.round((tareasCompletadas / tareasTotal) * 100) : 0;
      return { ...p, tareasTotal, tareasCompletadas, porcentaje };
    });

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST / - create project
router.post('/', async (req: any, res: Response) => {
  try {
    const proyecto = await prisma.proyecto.create({ data: req.body });
    res.status(201).json(proyecto);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// TAREAS - static routes
// ============================================

// PUT /tareas/:tareaId - update tarea
router.put('/tareas/:tareaId', async (req: any, res: Response) => {
  try {
    const tarea = await prisma.tareaProyecto.update({
      where: { id: req.params.tareaId },
      data: req.body,
    });
    res.json(tarea);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /tareas/:tareaId/estado - update just the estado field (for kanban)
router.put('/tareas/:tareaId/estado', async (req: any, res: Response) => {
  try {
    const tarea = await prisma.tareaProyecto.update({
      where: { id: req.params.tareaId },
      data: { estado: req.body.estado },
    });
    res.json(tarea);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /tareas/:tareaId - delete tarea
router.delete('/tareas/:tareaId', async (req: any, res: Response) => {
  try {
    await prisma.tareaProyecto.delete({ where: { id: req.params.tareaId } });
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// HORAS - static routes
// ============================================

// DELETE /horas/:horaId - delete hora
router.delete('/horas/:horaId', async (req: any, res: Response) => {
  try {
    await prisma.horaProyecto.delete({ where: { id: req.params.horaId } });
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// PROYECTOS /:id routes
// ============================================

// GET /:id - get single project
router.get('/:id', async (req: any, res: Response) => {
  try {
    const proyecto = await prisma.proyecto.findUnique({
      where: { id: req.params.id },
      include: {
        cliente: { select: { nombre: true } },
        tareas: { orderBy: { orden: 'asc' } },
        horas: { orderBy: { fecha: 'desc' } },
      },
    });
    if (!proyecto) return res.status(404).json({ error: 'Proyecto no encontrado' });
    res.json(proyecto);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /:id - update project
router.put('/:id', async (req: any, res: Response) => {
  try {
    const proyecto = await prisma.proyecto.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(proyecto);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /:id - delete project (cascade deletes tareas and horas)
router.delete('/:id', async (req: any, res: Response) => {
  try {
    await prisma.proyecto.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:id/tareas - list tareas of project
router.get('/:id/tareas', async (req: any, res: Response) => {
  try {
    const tareas = await prisma.tareaProyecto.findMany({
      where: { proyectoId: req.params.id },
      orderBy: { orden: 'asc' },
    });
    res.json(tareas);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /:id/tareas - create tarea
router.post('/:id/tareas', async (req: any, res: Response) => {
  try {
    const tarea = await prisma.tareaProyecto.create({
      data: { ...req.body, proyectoId: req.params.id },
    });
    res.status(201).json(tarea);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:id/horas - list horas of project
router.get('/:id/horas', async (req: any, res: Response) => {
  try {
    const horas = await prisma.horaProyecto.findMany({
      where: { proyectoId: req.params.id },
      orderBy: { fecha: 'desc' },
    });
    res.json(horas);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /:id/horas - create hora entry
router.post('/:id/horas', async (req: any, res: Response) => {
  try {
    const hora = await prisma.horaProyecto.create({
      data: { ...req.body, proyectoId: req.params.id },
    });
    res.status(201).json(hora);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:id/resumen - project summary
router.get('/:id/resumen', async (req: any, res: Response) => {
  try {
    const [horas, tareas] = await Promise.all([
      prisma.horaProyecto.findMany({ where: { proyectoId: req.params.id } }),
      prisma.tareaProyecto.findMany({ where: { proyectoId: req.params.id } }),
    ]);

    const horasTotal = horas.reduce((sum, h) => sum + h.horas, 0);
    const horasFacturables = horas.filter((h) => h.facturable).reduce((sum, h) => sum + h.horas, 0);
    const costEstimado = horasTotal * 50;
    const tareasTotal = tareas.length;
    const tareasCompletadas = tareas.filter((t) => t.estado === 'DONE').length;
    const porcentaje = tareasTotal > 0 ? Math.round((tareasCompletadas / tareasTotal) * 100) : 0;

    res.json({ horasTotal, horasFacturables, costEstimado, tareasTotal, tareasCompletadas, porcentaje });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
