import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const { buscar, categoria } = req.query;
    const where: any = {};
    if (buscar) where.OR = [
      { titulo: { contains: buscar as string, mode: 'insensitive' } },
      { contenido: { contains: buscar as string, mode: 'insensitive' } }
    ];
    if (categoria) where.categoria = categoria;

    const articulos = await prisma.articuloWiki.findMany({
      where, orderBy: { updatedAt: 'desc' },
      include: { autor: { select: { id: true, nombre: true } } }
    });
    res.json(articulos);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/categorias', async (_req: Request, res: Response) => {
  try {
    const cats = await prisma.articuloWiki.groupBy({
      by: ['categoria'],
      _count: true,
      orderBy: { categoria: 'asc' }
    });
    res.json(cats);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const art = await prisma.articuloWiki.findUnique({
      where: { id: req.params.id },
      include: { autor: { select: { id: true, nombre: true, email: true } } }
    });
    if (!art) return res.status(404).json({ error: 'No encontrado' });

    await prisma.articuloWiki.update({
      where: { id: req.params.id },
      data: { visitas: { increment: 1 } }
    });
    res.json(art);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { titulo, contenido, categoria, etiquetas, fijado } = req.body;
    const art = await prisma.articuloWiki.create({
      data: {
        titulo, contenido,
        categoria: categoria || 'General',
        etiquetas: etiquetas || null,
        fijado: fijado || false,
        autorId: userId
      }
    });
    res.json(art);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { titulo, contenido, categoria, etiquetas, fijado } = req.body;
    const art = await prisma.articuloWiki.update({
      where: { id: req.params.id },
      data: { titulo, contenido, categoria, etiquetas, fijado }
    });
    res.json(art);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    await prisma.articuloWiki.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
