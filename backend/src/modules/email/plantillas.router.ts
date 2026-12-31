import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import {
  getPlantillas, getPlantilla, createPlantilla, updatePlantilla,
  deletePlantilla, renderPlantilla, seedDefaultPlantillas, VARIABLES_POR_TIPO,
} from './plantillas.service';

const router = Router();

router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const plantillas = await getPlantillas();
    res.json(plantillas);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/variables', (_req: AuthRequest, res: Response) => {
  res.json(VARIABLES_POR_TIPO);
});

router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const p = await getPlantilla(req.params.id);
    if (!p) return res.status(404).json({ error: 'No encontrada' });
    res.json(p);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const p = await createPlantilla(req.body);
    res.json(p);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const p = await updatePlantilla(req.params.id, req.body);
    res.json(p);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await deletePlantilla(req.params.id);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/preview', async (req: AuthRequest, res: Response) => {
  try {
    const p = await getPlantilla(req.params.id);
    if (!p) return res.status(404).json({ error: 'No encontrada' });
    const result = renderPlantilla(p.asunto, p.cuerpo, req.body.variables || {});
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/seed', async (_req: AuthRequest, res: Response) => {
  try {
    const result = await seedDefaultPlantillas();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
