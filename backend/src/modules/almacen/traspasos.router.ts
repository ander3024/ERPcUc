import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import * as svc from './traspasos.service';

const router = Router();

router.get('/almacenes', async (_req: AuthRequest, res: Response) => {
  try { res.json(await svc.getAlmacenes()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/almacenes', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.createAlmacen(req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.get('/traspasos', async (req: AuthRequest, res: Response) => {
  try {
    const { estado, search } = req.query;
    res.json(await svc.getTraspasos({ estado: estado as string, search: search as string }));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/traspasos/:id', async (req: AuthRequest, res: Response) => {
  try {
    const t = await svc.getTraspaso(req.params.id);
    if (!t) return res.status(404).json({ error: 'Traspaso no encontrado' });
    res.json(t);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/traspasos', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.createTraspaso(req.body, req.user!.id)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.put('/traspasos/:id/enviar', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.enviarTraspaso(req.params.id)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.put('/traspasos/:id/recibir', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.recibirTraspaso(req.params.id, req.body.lineas)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

export default router;
