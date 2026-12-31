import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import * as svc from './conciliacion.service';

const router = Router();

router.get('/conciliacion/resumen/:cuentaId', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.getResumenConciliacion(req.params.cuentaId)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/conciliacion/pendientes/:cuentaId', async (req: AuthRequest, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    res.json(await svc.getMovimientosPendientes(req.params.cuentaId, page));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/conciliacion/importar/:cuentaId', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.importarMovimientos(req.params.cuentaId, req.body.movimientos)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.post('/conciliacion/auto/:cuentaId', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.autoConciliar(req.params.cuentaId)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/conciliacion/:movimientoId/conciliar', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.conciliarManual(req.params.movimientoId, req.body)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.put('/conciliacion/:movimientoId/desconciliar', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.desconciliar(req.params.movimientoId)); }
  catch (e: any) { res.status(400).json({ error: e.message }); }
});

router.get('/conciliacion/:movimientoId/sugerencias', async (req: AuthRequest, res: Response) => {
  try { res.json(await svc.getSugerencias(req.params.movimientoId)); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
