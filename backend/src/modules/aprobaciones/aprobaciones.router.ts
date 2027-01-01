import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import * as svc from './aprobaciones.service';

const router = Router();

router.get('/reglas', async (_req: AuthRequest, res: Response) => {
  try { res.json(await svc.getReglas()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/reglas', async (req: AuthRequest, res: Response) => {
  try {
    const { nombre, tipo, umbral, aprobadorId } = req.body;
    if (!nombre || !tipo || umbral == null || !aprobadorId) return res.status(400).json({ error: 'Faltan campos obligatorios' });
    res.status(201).json(await svc.createRegla({ nombre, tipo, umbral: parseFloat(umbral), aprobadorId }));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/reglas/:id', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.updateRegla(req.params.id, req.body)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/reglas/:id', async (req: AuthRequest, res: Response) => {
  try { await svc.deleteRegla(req.params.id); res.json({ ok: true }); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/pendientes', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.getPendientes(req.user!.id)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/solicitudes', async (req: AuthRequest, res: Response) => {
  try {
    const { tipo, estado, limit } = req.query;
    res.json(await svc.getSolicitudes({
      tipo: tipo as string, estado: estado as string,
      limit: limit ? parseInt(limit as string) : undefined,
    }));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/solicitar', async (req: AuthRequest, res: Response) => {
  try {
    const { tipo, referenciaId, referenciaTipo, referenciaNumero, importe } = req.body;
    const result = await svc.solicitarAprobacion(tipo, referenciaId, referenciaTipo, referenciaNumero, parseFloat(importe), req.user!.id);
    res.json(result);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/:id/aprobar', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.aprobar(req.params.id, req.user!.id, req.body.comentario)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/:id/rechazar', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.rechazar(req.params.id, req.user!.id, req.body.comentario)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
