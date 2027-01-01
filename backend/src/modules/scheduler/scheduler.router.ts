import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { listarTareas, ejecutarTarea, toggleTarea, obtenerHistorial } from './scheduler.service';

const router = Router();

// GET / - Listar todas las tareas programadas
router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const tareas = await listarTareas();
    res.json(tareas);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /historial - Historial de ejecuciones
router.get('/historial', async (req: AuthRequest, res: Response) => {
  try {
    const { tareaId, estado, page, limit } = req.query;
    const result = await obtenerHistorial({
      tareaId: tareaId as string,
      estado: estado as string,
      page: page ? parseInt(page as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
    });
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /:id/ejecutar - Ejecutar tarea manualmente
router.post('/:id/ejecutar', async (req: AuthRequest, res: Response) => {
  try {
    const result = await ejecutarTarea(req.params.id);
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PATCH /:id - Activar/Desactivar tarea
router.patch('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { activa } = req.body;
    if (typeof activa !== 'boolean') {
      return res.status(400).json({ error: 'Campo activa (boolean) requerido' });
    }
    const tarea = await toggleTarea(req.params.id, activa);
    res.json(tarea);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
