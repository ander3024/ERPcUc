import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const router = Router();

// ============================================
// BOM (Lista de Materiales)
// ============================================

// GET /bom - list BOMs
router.get('/bom', async (req: any, res: Response) => {
  try {
    const boms = await prisma.listaMateriales.findMany({
      include: {
        articulo: { select: { nombre: true } },
        componentes: {
          include: { componente: { select: { nombre: true } } },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(boms);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /bom/:articuloId - get BOM for specific articulo
router.get('/bom/:articuloId', async (req: any, res: Response) => {
  try {
    const bom = await prisma.listaMateriales.findUnique({
      where: { articuloId: req.params.articuloId },
      include: {
        articulo: { select: { nombre: true } },
        componentes: {
          include: { componente: { select: { nombre: true } } },
        },
      },
    });
    if (!bom) return res.status(404).json({ error: 'BOM no encontrada' });
    res.json(bom);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /bom - create/update BOM (upsert)
router.post('/bom', async (req: any, res: Response) => {
  try {
    const { articuloId, componentes } = req.body;

    const existing = await prisma.listaMateriales.findUnique({
      where: { articuloId },
    });

    if (existing) {
      // Delete old componentes and recreate
      await prisma.componenteBOM.deleteMany({ where: { bomId: existing.id } });
      const bom = await prisma.listaMateriales.update({
        where: { id: existing.id },
        data: {
          componentes: {
            create: componentes.map((c: any) => ({
              componenteId: c.componenteId,
              cantidad: c.cantidad,
              unidad: c.unidad || 'ud',
            })),
          },
        },
        include: {
          articulo: { select: { nombre: true } },
          componentes: { include: { componente: { select: { nombre: true } } } },
        },
      });
      res.json(bom);
    } else {
      const bom = await prisma.listaMateriales.create({
        data: {
          articuloId,
          componentes: {
            create: componentes.map((c: any) => ({
              componenteId: c.componenteId,
              cantidad: c.cantidad,
              unidad: c.unidad || 'ud',
            })),
          },
        },
        include: {
          articulo: { select: { nombre: true } },
          componentes: { include: { componente: { select: { nombre: true } } } },
        },
      });
      res.status(201).json(bom);
    }
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /bom/:id - delete BOM
router.delete('/bom/:id', async (req: any, res: Response) => {
  try {
    await prisma.listaMateriales.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// ORDENES DE FABRICACION
// ============================================

// GET /ordenes - list ordenes
router.get('/ordenes', async (req: any, res: Response) => {
  try {
    const ordenes = await prisma.ordenFabricacion.findMany({
      include: { articulo: { select: { nombre: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(ordenes);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /ordenes - create orden
router.post('/ordenes', async (req: any, res: Response) => {
  try {
    const orden = await prisma.ordenFabricacion.create({ data: req.body });
    res.status(201).json(orden);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /ordenes/:id - update orden
router.put('/ordenes/:id', async (req: any, res: Response) => {
  try {
    const orden = await prisma.ordenFabricacion.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(orden);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /ordenes/:id/iniciar - start production
router.post('/ordenes/:id/iniciar', async (req: any, res: Response) => {
  try {
    const orden = await prisma.ordenFabricacion.findUnique({
      where: { id: req.params.id },
    });
    if (!orden) return res.status(404).json({ error: 'Orden no encontrada' });

    const bom = await prisma.listaMateriales.findUnique({
      where: { articuloId: orden.articuloId },
      include: { componentes: true },
    });

    if (bom) {
      for (const comp of bom.componentes) {
        await prisma.articulo.update({
          where: { id: comp.componenteId },
          data: {
            stockActual: { decrement: comp.cantidad * orden.cantidad },
          },
        });
      }
    }

    const updated = await prisma.ordenFabricacion.update({
      where: { id: req.params.id },
      data: { estado: 'EN_PROCESO' },
    });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /ordenes/:id/completar - complete production
router.post('/ordenes/:id/completar', async (req: any, res: Response) => {
  try {
    const orden = await prisma.ordenFabricacion.findUnique({
      where: { id: req.params.id },
    });
    if (!orden) return res.status(404).json({ error: 'Orden no encontrada' });

    await prisma.articulo.update({
      where: { id: orden.articuloId },
      data: {
        stockActual: { increment: orden.cantidad },
      },
    });

    const updated = await prisma.ordenFabricacion.update({
      where: { id: req.params.id },
      data: { estado: 'COMPLETADA', fechaFin: new Date() },
    });
    res.json(updated);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// NECESIDADES DE MATERIALES
// ============================================

// GET /necesidades - calculate material needs
router.get('/necesidades', async (req: any, res: Response) => {
  try {
    const ordenes = await prisma.ordenFabricacion.findMany({
      where: { estado: 'PLANIFICADA' },
    });

    const necesidades: Record<string, { articuloId: string; nombre: string; necesario: number; disponible: number }> = {};

    for (const orden of ordenes) {
      const bom = await prisma.listaMateriales.findUnique({
        where: { articuloId: orden.articuloId },
        include: {
          componentes: {
            include: { componente: { select: { id: true, nombre: true, stockActual: true } } },
          },
        },
      });

      if (!bom) continue;

      for (const comp of bom.componentes) {
        const key = comp.componenteId;
        if (!necesidades[key]) {
          necesidades[key] = {
            articuloId: comp.componente.id,
            nombre: comp.componente.nombre,
            necesario: 0,
            disponible: comp.componente.stockActual,
          };
        }
        necesidades[key].necesario += comp.cantidad * orden.cantidad;
      }
    }

    const result = Object.values(necesidades).map((n) => ({
      ...n,
      falta: Math.max(0, n.necesario - n.disponible),
    }));

    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
