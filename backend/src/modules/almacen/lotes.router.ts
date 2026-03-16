import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const router = Router();

// GET / - list lotes with optional articuloId filter
router.get('/', async (req: any, res: Response) => {
  try {
    const where: any = {};
    if (req.query.articuloId) {
      where.articuloId = req.query.articuloId as string;
    }

    const lotes = await prisma.loteArticulo.findMany({
      where,
      include: { articulo: { select: { nombre: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(lotes);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /traza/:numero - find lote by lote field or numeroSerie
router.get('/traza/:numero', async (req: any, res: Response) => {
  try {
    const numero = req.params.numero;
    const lote = await prisma.loteArticulo.findFirst({
      where: {
        OR: [
          { lote: numero },
          { numeroSerie: numero },
        ],
      },
      include: {
        articulo: true,
        movimientos: true,
      },
    });
    if (!lote) return res.status(404).json({ error: 'Lote no encontrado' });
    res.json(lote);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST / - create lote
router.post('/', async (req: any, res: Response) => {
  try {
    const lote = await prisma.loteArticulo.create({ data: req.body });
    res.status(201).json(lote);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /articulos/:articuloId/trazabilidad - update articulo tipoTrazabilidad
router.put('/articulos/:articuloId/trazabilidad', async (req: any, res: Response) => {
  try {
    const articulo = await prisma.articulo.update({
      where: { id: req.params.articuloId },
      data: { tipoTrazabilidad: req.body.tipo },
    });
    res.json(articulo);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
