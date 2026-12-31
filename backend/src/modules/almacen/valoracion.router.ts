import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { getValoracionStock, getRotacionInventario, getMovimientosArticulo } from './valoracion.service';

const router = Router();

router.get('/valoracion', async (req: AuthRequest, res: Response) => {
  try {
    const { almacenId, familiaId } = req.query;
    const data = await getValoracionStock(
      almacenId as string | undefined,
      familiaId as string | undefined
    );
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo valoracion de stock' });
  }
});

router.get('/valoracion/rotacion', async (_req: AuthRequest, res: Response) => {
  try {
    const data = await getRotacionInventario();
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo rotacion de inventario' });
  }
});

router.get('/valoracion/movimientos/:articuloId', async (req: AuthRequest, res: Response) => {
  try {
    const { articuloId } = req.params;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 50;
    const data = await getMovimientosArticulo(articuloId, page, limit);
    if (!data) return res.status(404).json({ error: 'Articulo no encontrado' });
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo movimientos del articulo' });
  }
});

export default router;
