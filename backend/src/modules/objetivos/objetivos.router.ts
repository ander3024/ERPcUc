import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { getObjetivos, upsertObjetivo, deleteObjetivo, getProgreso } from './objetivos.service';

const router = Router();

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const anio = parseInt(req.query.anio as string) || new Date().getFullYear();
    res.json(await getObjetivos(anio));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/progreso', async (req: AuthRequest, res: Response) => {
  try {
    const anio = parseInt(req.query.anio as string) || new Date().getFullYear();
    const mes = req.query.mes ? parseInt(req.query.mes as string) : undefined;
    res.json(await getProgreso(anio, mes));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    res.json(await upsertObjetivo(req.body));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await deleteObjetivo(req.params.id);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
