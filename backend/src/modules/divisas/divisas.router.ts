import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import * as svc from './divisas.service';

const router = Router();

router.get('/', async (_req: AuthRequest, res: Response) => {
  try { res.json(await svc.getDivisas()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/all', async (_req: AuthRequest, res: Response) => {
  try { res.json(await svc.getAllDivisas()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.createDivisa(req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.put('/:id/tasa', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.updateTasaCambio(req.params.id, req.body.tasaCambio)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.put('/:id/toggle', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.toggleDivisa(req.params.id)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.get('/historial/:codigo', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.getHistorialTasas(req.params.codigo, parseInt(req.query.dias as string) || 90)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/convertir', async (req: AuthRequest, res: Response) => {
  try {
    const { importe, deDivisa, aDivisa } = req.body;
    res.json(await svc.convertir(importe, deDivisa, aDivisa));
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.post('/seed', async (_req: AuthRequest, res: Response) => {
  try { await svc.seedDivisasDefault(); res.json({ ok: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
