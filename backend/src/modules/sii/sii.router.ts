import { Router, Request, Response } from 'express';
import {
  obtenerEstadoSII,
  obtenerHistorialSII,
  obtenerFacturasPendientesSII,
  enviarFacturasSII,
  reenviarSII,
} from './sii.service';

const router = Router();

router.get('/estado', async (_req: Request, res: Response) => {
  try {
    const estado = await obtenerEstadoSII();
    res.json(estado);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/pendientes', async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const data = await obtenerFacturasPendientesSII(page, limit);
    res.json(data);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/historial', async (req: Request, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const estado = req.query.estado as string | undefined;
    const data = await obtenerHistorialSII(page, limit, estado);
    res.json(data);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/enviar', async (req: Request, res: Response) => {
  try {
    const { facturaIds } = req.body;
    if (!facturaIds?.length) return res.status(400).json({ error: 'Selecciona al menos una factura' });
    const resultado = await enviarFacturasSII(facturaIds);
    res.json(resultado);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/reenviar/:id', async (req: Request, res: Response) => {
  try {
    const resultado = await reenviarSII(req.params.id);
    res.json(resultado);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
