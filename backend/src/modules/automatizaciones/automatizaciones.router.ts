import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET / - list all rules
router.get('/', async (req: any, res: Response) => {
  try {
    const reglas = await prisma.reglaNegocio.findMany({
      orderBy: { createdAt: 'desc' },
    });
    res.json(reglas);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /evaluar/:evento - evaluate rules for an event
router.post('/evaluar/:evento', async (req: any, res: Response) => {
  try {
    const { evento } = req.params;
    const data = req.body;

    const reglas = await prisma.reglaNegocio.findMany({
      where: { evento, activa: true },
    });

    let ejecutadas = 0;

    for (const regla of reglas) {
      const condicion = regla.condicion as Record<string, any>;
      let cumple = true;

      // Evaluate conditions against data
      for (const [campo, valor] of Object.entries(condicion)) {
        if (typeof valor === 'object' && valor !== null) {
          // Support operators: gt, lt, gte, lte, eq, ne
          for (const [op, opVal] of Object.entries(valor as Record<string, any>)) {
            const dataVal = data[campo];
            switch (op) {
              case 'gt': if (!(dataVal > opVal)) cumple = false; break;
              case 'lt': if (!(dataVal < opVal)) cumple = false; break;
              case 'gte': if (!(dataVal >= opVal)) cumple = false; break;
              case 'lte': if (!(dataVal <= opVal)) cumple = false; break;
              case 'eq': if (dataVal !== opVal) cumple = false; break;
              case 'ne': if (dataVal === opVal) cumple = false; break;
            }
          }
        } else {
          if (data[campo] !== valor) cumple = false;
        }
        if (!cumple) break;
      }

      if (cumple) {
        ejecutadas++;
        await prisma.reglaNegocio.update({
          where: { id: regla.id },
          data: { ultimaEjec: new Date() },
        });
      }
    }

    res.json({ evaluadas: reglas.length, ejecutadas });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /:id - get single rule
router.get('/:id', async (req: any, res: Response) => {
  try {
    const regla = await prisma.reglaNegocio.findUnique({ where: { id: req.params.id } });
    if (!regla) return res.status(404).json({ error: 'Regla no encontrada' });
    res.json(regla);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST / - create rule
router.post('/', async (req: any, res: Response) => {
  try {
    const { nombre, evento, condicion, accion } = req.body;
    const regla = await prisma.reglaNegocio.create({
      data: { nombre, evento, condicion, accion },
    });
    res.status(201).json(regla);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /:id - update rule
router.put('/:id', async (req: any, res: Response) => {
  try {
    const { nombre, evento, condicion, accion, activa } = req.body;
    const regla = await prisma.reglaNegocio.update({
      where: { id: req.params.id },
      data: { nombre, evento, condicion, accion, activa },
    });
    res.json(regla);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /:id - delete rule
router.delete('/:id', async (req: any, res: Response) => {
  try {
    await prisma.reglaNegocio.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
