import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { getIncidencias, getIncidencia, createIncidencia, updateIncidencia, addNota, getStats } from './incidencias.service';

const router = Router();

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { estado, tipo, prioridad, clienteId } = req.query;
    const data = await getIncidencias({ estado: estado as string, tipo: tipo as string, prioridad: prioridad as string, clienteId: clienteId as string });
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stats', async (_req: AuthRequest, res: Response) => {
  try {
    res.json(await getStats());
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const inc = await getIncidencia(req.params.id);
    if (!inc) return res.status(404).json({ error: 'No encontrada' });
    res.json(inc);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const inc = await createIncidencia(req.body, req.user!.id);
    res.status(201).json(inc);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const inc = await updateIncidencia(req.params.id, req.body);
    res.json(inc);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/notas', async (req: AuthRequest, res: Response) => {
  try {
    const { texto, esInterna } = req.body;
    const nota = await addNota(req.params.id, req.user!.id, texto, esInterna);
    res.json(nota);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
