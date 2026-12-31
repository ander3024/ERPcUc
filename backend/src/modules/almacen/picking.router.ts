import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import * as svc from './picking.service';

const router = Router();

router.get('/picking/stats', async (_req: AuthRequest, res: Response) => {
  try {
    const stats = await svc.getStats();
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/picking', async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit, estado, asignadoAId } = req.query;
    const result = await svc.getOrdenes({
      page: page ? parseInt(page as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
      estado: estado as string,
      asignadoAId: asignadoAId as string,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/picking/:id', async (req: AuthRequest, res: Response) => {
  try {
    const orden = await svc.getOrden(req.params.id);
    if (!orden) return res.status(404).json({ error: 'Orden no encontrada' });
    res.json(orden);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/picking/desde-pedido/:pedidoId', async (req: AuthRequest, res: Response) => {
  try {
    const { asignadoAId, prioridad } = req.body;
    const orden = await svc.crearOrdenDesdeDocumento('pedido', req.params.pedidoId, asignadoAId, prioridad);
    res.status(201).json(orden);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/picking/desde-albaran/:albaranId', async (req: AuthRequest, res: Response) => {
  try {
    const { asignadoAId, prioridad } = req.body;
    const orden = await svc.crearOrdenDesdeDocumento('albaran', req.params.albaranId, asignadoAId, prioridad);
    res.status(201).json(orden);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/picking/:id/asignar', async (req: AuthRequest, res: Response) => {
  try {
    const { userId } = req.body;
    if (!userId) return res.status(400).json({ error: 'userId requerido' });
    const orden = await svc.asignar(req.params.id, userId);
    res.json(orden);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/picking/:id/iniciar', async (req: AuthRequest, res: Response) => {
  try {
    const orden = await svc.iniciarPicking(req.params.id);
    res.json(orden);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/picking/:id/lineas/:lineaId', async (req: AuthRequest, res: Response) => {
  try {
    const { cantidadRecogida } = req.body;
    if (cantidadRecogida == null) return res.status(400).json({ error: 'cantidadRecogida requerida' });
    const linea = await svc.marcarLineaRecogida(req.params.lineaId, cantidadRecogida);
    res.json(linea);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/picking/:id/completar', async (req: AuthRequest, res: Response) => {
  try {
    const orden = await svc.completarPicking(req.params.id);
    res.json(orden);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/picking/:id', async (req: AuthRequest, res: Response) => {
  try {
    const orden = await svc.cancelarOrden(req.params.id);
    res.json(orden);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
