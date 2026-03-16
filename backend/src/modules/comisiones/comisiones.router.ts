import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET /agentes - list all active agentes with comision field
router.get('/agentes', async (req: any, res: Response) => {
  try {
    const agentes = await prisma.agente.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, email: true, telefono: true, comision: true, activo: true },
      orderBy: { nombre: 'asc' },
    });
    res.json(agentes);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /calcular - calculate commissions for a month/year
router.get('/calcular', async (req: any, res: Response) => {
  try {
    const mes = parseInt(req.query.mes as string);
    const anio = parseInt(req.query.anio as string);
    if (!mes || !anio) return res.status(400).json({ error: 'mes y anio requeridos' });

    const inicio = new Date(anio, mes - 1, 1);
    const fin = new Date(anio, mes, 0, 23, 59, 59, 999);

    const agentes = await prisma.agente.findMany({ where: { activo: true } });
    const resultados = [];

    for (const agente of agentes) {
      const facturas = await prisma.factura.findMany({
        where: {
          agenteId: agente.id,
          estado: 'COBRADA',
          fecha: { gte: inicio, lte: fin },
        },
        select: { total: true },
      });

      const baseCalculo = facturas.reduce((sum, f) => sum + Number(f.total), 0);
      const importe = baseCalculo * (agente.comision / 100);

      const comision = await prisma.comisionAgente.upsert({
        where: {
          id: (await prisma.comisionAgente.findFirst({
            where: { agenteId: agente.id, mes, anio },
            select: { id: true },
          }))?.id || '',
        },
        update: {
          baseCalculo,
          porcentaje: agente.comision,
          importe,
        },
        create: {
          agenteId: agente.id,
          mes,
          anio,
          baseCalculo,
          porcentaje: agente.comision,
          importe,
          estado: 'PENDIENTE',
        },
      });

      resultados.push(comision);
    }

    res.json(resultados);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET / - list comisiones with optional filters
router.get('/', async (req: any, res: Response) => {
  try {
    const where: any = {};
    if (req.query.mes) where.mes = parseInt(req.query.mes as string);
    if (req.query.anio) where.anio = parseInt(req.query.anio as string);

    const comisiones = await prisma.comisionAgente.findMany({
      where,
      include: { agente: true },
      orderBy: [{ anio: 'desc' }, { mes: 'desc' }],
    });
    res.json(comisiones);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /:id/pagar - mark comision as paid
router.post('/:id/pagar', async (req: any, res: Response) => {
  try {
    const comision = await prisma.comisionAgente.update({
      where: { id: req.params.id },
      data: { estado: 'PAGADA' },
    });
    res.json(comision);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /agentes/:id - update agente comision field
router.put('/agentes/:id', async (req: any, res: Response) => {
  try {
    const agente = await prisma.agente.update({
      where: { id: req.params.id },
      data: { comision: req.body.comision },
    });
    res.json(agente);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
