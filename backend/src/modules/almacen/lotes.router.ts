import { Router, Request, Response } from 'express';
import {
  getLotes,
  getLote,
  createLote,
  updateLote,
  registrarMovimiento,
  getLotesCaducidad,
  getResumenLotes,
} from './lotes.service';

const router = Router();

router.get('/resumen', async (_req: Request, res: Response) => {
  try {
    const resumen = await getResumenLotes();
    res.json(resumen);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/caducidad', async (req: Request, res: Response) => {
  try {
    const dias = parseInt(req.query.dias as string) || 30;
    const data = await getLotesCaducidad(dias);
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const lote = await getLote(req.params.id);
    res.json(lote);
  } catch (error: any) {
    res.status(404).json({ error: error.message });
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const filters = {
      articuloId: req.query.articuloId as string,
      almacenId: req.query.almacenId as string,
      estado: req.query.estado as string,
      caducidad: req.query.caducidad as string,
      search: req.query.search as string,
      page: parseInt(req.query.page as string) || 1,
      limit: parseInt(req.query.limit as string) || 30,
    };
    const data = await getLotes(filters);
    res.json(data);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const lote = await createLote(req.body);
    res.status(201).json(lote);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const lote = await updateLote(req.params.id, req.body);
    res.json(lote);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/:id/movimiento', async (req: Request, res: Response) => {
  try {
    const { tipo, cantidad, documentoTipo, documentoId, documentoNumero, observaciones } = req.body;
    if (!tipo || cantidad === undefined) {
      return res.status(400).json({ error: 'tipo y cantidad son requeridos' });
    }
    const mov = await registrarMovimiento(req.params.id, tipo, cantidad, {
      documentoTipo,
      documentoId,
      documentoNumero,
      observaciones,
    });
    res.status(201).json(mov);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
