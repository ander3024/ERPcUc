import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

// Dashboard
router.get('/dashboard', async (_req: Request, res: Response) => {
  try {
    const ahora = new Date();
    const en30 = new Date(ahora.getTime() + 30 * 86400000);
    const en60 = new Date(ahora.getTime() + 60 * 86400000);
    const en90 = new Date(ahora.getTime() + 90 * 86400000);

    const [activos, totalContratos, porVencer30, porVencer60, porVencer90, slas, renovaciones] = await Promise.all([
      prisma.contrato.count({ where: { estado: 'activo' } }),
      prisma.contrato.count(),
      prisma.contrato.count({ where: { estado: 'activo', fechaFin: { lte: en30, gte: ahora } } }),
      prisma.contrato.count({ where: { estado: 'activo', fechaFin: { lte: en60, gte: ahora } } }),
      prisma.contrato.count({ where: { estado: 'activo', fechaFin: { lte: en90, gte: ahora } } }),
      prisma.sLAContrato.findMany(),
      prisma.renovacionContrato.findMany({ where: { estado: 'APROBADA' } }),
    ]);

    const activosData = await prisma.contrato.findMany({ where: { estado: 'activo' } });
    const mrr = activosData.reduce((sum, c) => {
      const factor = c.periodicidad === 'mensual' ? 1 : c.periodicidad === 'trimestral' ? 1/3 : c.periodicidad === 'semestral' ? 1/6 : 1/12;
      return sum + c.total * factor;
    }, 0);

    const totalRenovaciones = await prisma.renovacionContrato.count();
    const aprobadas = renovaciones.length;
    const tasaRenovacion = totalRenovaciones > 0 ? Math.round(aprobadas / totalRenovaciones * 100) : 100;

    const slasIncumplidos = slas.filter(s => !s.cumplido).length;

    res.json({
      activos, totalContratos, mrr: Math.round(mrr * 100) / 100,
      porVencer: { en30: porVencer30, en60: porVencer60, en90: porVencer90 },
      tasaRenovacion, slasIncumplidos,
      totalSlas: slas.length,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// MRR evolution
router.get('/mrr', async (_req: Request, res: Response) => {
  try {
    const contratos = await prisma.contrato.findMany({
      orderBy: { fechaInicio: 'asc' },
    });

    const meses: Record<string, number> = {};
    const ahora = new Date();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      meses[key] = 0;
    }

    for (const c of contratos) {
      const factor = c.periodicidad === 'mensual' ? 1 : c.periodicidad === 'trimestral' ? 1/3 : c.periodicidad === 'semestral' ? 1/6 : 1/12;
      const mrrContrato = c.total * factor;
      for (const mes of Object.keys(meses)) {
        const [y, m] = mes.split('-').map(Number);
        const inicioMes = new Date(y, m - 1, 1);
        const finMes = new Date(y, m, 0);
        if (c.fechaInicio <= finMes && (!c.fechaFin || c.fechaFin >= inicioMes) && c.estado !== 'cancelado') {
          meses[mes] += mrrContrato;
        }
      }
    }

    res.json(Object.entries(meses).map(([mes, mrr]) => ({ mes, mrr: Math.round(mrr * 100) / 100 })));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// Churn analysis
router.get('/churn', async (_req: Request, res: Response) => {
  try {
    const contratos = await prisma.contrato.findMany({ include: { cliente: { select: { nombre: true } } } });
    const cancelados = contratos.filter(c => c.estado === 'cancelado' || c.estado === 'finalizado');
    const activos = contratos.filter(c => c.estado === 'activo');
    const total = contratos.length;
    const churnRate = total > 0 ? Math.round(cancelados.length / total * 10000) / 100 : 0;
    const retentionRate = 100 - churnRate;

    res.json({
      total, activos: activos.length, cancelados: cancelados.length,
      churnRate, retentionRate,
      canceladosRecientes: cancelados.slice(-10).map(c => ({
        id: c.id, numero: c.numero, nombre: c.nombre,
        cliente: (c as any).cliente?.nombre, total: c.total,
        fechaFin: c.fechaFin,
      })),
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// Proximas renovaciones
router.get('/proximas-renovaciones', async (_req: Request, res: Response) => {
  try {
    const ahora = new Date();
    const en90 = new Date(ahora.getTime() + 90 * 86400000);
    const contratos = await prisma.contrato.findMany({
      where: { estado: 'activo', fechaFin: { lte: en90, gte: ahora } },
      include: { cliente: { select: { id: true, nombre: true } } },
      orderBy: { fechaFin: 'asc' },
    });

    res.json(contratos.map(c => {
      const diasRestantes = Math.ceil(((c.fechaFin as Date).getTime() - ahora.getTime()) / 86400000);
      return {
        id: c.id, numero: c.numero, nombre: c.nombre,
        cliente: c.cliente, total: c.total,
        fechaFin: c.fechaFin, diasRestantes,
        urgencia: diasRestantes <= 30 ? 'CRITICA' : diasRestantes <= 60 ? 'ALTA' : 'MEDIA',
      };
    }));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// List all contracts with SLA summary
router.get('/', async (req: Request, res: Response) => {
  try {
    const { estado, search } = req.query;
    const where: any = {};
    if (estado) where.estado = estado;
    if (search) where.nombre = { contains: search as string, mode: 'insensitive' };

    const contratos = await prisma.contrato.findMany({
      where, include: { cliente: { select: { id: true, nombre: true } } },
      orderBy: { createdAt: 'desc' },
    });

    const slas = await prisma.sLAContrato.findMany();
    const slasMap = new Map<string, any[]>();
    for (const s of slas) {
      if (!slasMap.has(s.contratoId)) slasMap.set(s.contratoId, []);
      slasMap.get(s.contratoId)!.push(s);
    }

    res.json(contratos.map(c => ({
      ...c,
      slas: slasMap.get(c.id) || [],
      slaCumplimiento: (() => {
        const cs = slasMap.get(c.id) || [];
        if (cs.length === 0) return null;
        const cumplidos = cs.filter(s => s.cumplido).length;
        return Math.round(cumplidos / cs.length * 100);
      })(),
    })));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// Contract detail
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const contrato = await prisma.contrato.findUnique({
      where: { id: req.params.id },
      include: { cliente: true, facturas: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });
    if (!contrato) return res.status(404).json({ error: 'No encontrado' });

    const [slas, renovaciones] = await Promise.all([
      prisma.sLAContrato.findMany({ where: { contratoId: req.params.id }, orderBy: { createdAt: 'desc' } }),
      prisma.renovacionContrato.findMany({ where: { contratoId: req.params.id }, orderBy: { createdAt: 'desc' } }),
    ]);

    res.json({ ...contrato, slas, renovaciones });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// SLA CRUD
router.post('/:id/sla', async (req: Request, res: Response) => {
  try {
    const { nombre, metrica, objetivo, unidad, penalizacion } = req.body;
    const sla = await prisma.sLAContrato.create({
      data: { contratoId: req.params.id, nombre, metrica, objetivo: Number(objetivo), unidad, penalizacion: penalizacion ? Number(penalizacion) : null },
    });
    res.json(sla);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/:id/sla', async (req: Request, res: Response) => {
  try {
    const slas = await prisma.sLAContrato.findMany({ where: { contratoId: req.params.id } });
    res.json(slas);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/sla/:slaId', async (req: Request, res: Response) => {
  try {
    const { nombre, metrica, objetivo, unidad, penalizacion, valorActual, cumplido } = req.body;
    const data: any = {};
    if (nombre !== undefined) data.nombre = nombre;
    if (metrica !== undefined) data.metrica = metrica;
    if (objetivo !== undefined) data.objetivo = Number(objetivo);
    if (unidad !== undefined) data.unidad = unidad;
    if (penalizacion !== undefined) data.penalizacion = penalizacion ? Number(penalizacion) : null;
    if (valorActual !== undefined) { data.valorActual = Number(valorActual); data.ultimoCheck = new Date(); }
    if (cumplido !== undefined) data.cumplido = cumplido;

    const sla = await prisma.sLAContrato.update({ where: { id: req.params.slaId }, data });
    res.json(sla);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/sla/:slaId', async (req: Request, res: Response) => {
  try {
    await prisma.sLAContrato.delete({ where: { id: req.params.slaId } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// Renewals
router.post('/:id/renovar', async (req: Request, res: Response) => {
  try {
    const contrato = await prisma.contrato.findUnique({ where: { id: req.params.id } });
    if (!contrato) return res.status(404).json({ error: 'Contrato no encontrado' });

    const { tipo, importeNuevo, condiciones, fechaRenovacion } = req.body;
    const renovacion = await prisma.renovacionContrato.create({
      data: {
        contratoId: req.params.id,
        tipo: tipo || 'MANUAL',
        importeAnterior: contrato.total,
        importeNuevo: Number(importeNuevo || contrato.total),
        condiciones,
        fechaRenovacion: fechaRenovacion ? new Date(fechaRenovacion) : new Date(),
        estado: 'PENDIENTE',
      },
    });
    res.json(renovacion);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/:id/renovaciones', async (req: Request, res: Response) => {
  try {
    const renovaciones = await prisma.renovacionContrato.findMany({
      where: { contratoId: req.params.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json(renovaciones);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/renovacion/:renId/aprobar', async (req: Request, res: Response) => {
  try {
    const ren = await prisma.renovacionContrato.findUnique({ where: { id: req.params.renId } });
    if (!ren) return res.status(404).json({ error: 'No encontrada' });

    await prisma.$transaction([
      prisma.renovacionContrato.update({ where: { id: req.params.renId }, data: { estado: 'APROBADA' } }),
      prisma.contrato.update({
        where: { id: ren.contratoId },
        data: {
          total: ren.importeNuevo,
          importeBase: ren.importeNuevo / (1 + 21 / 100),
          fechaFin: ren.fechaRenovacion ? new Date(new Date(ren.fechaRenovacion).getFullYear() + 1, new Date(ren.fechaRenovacion).getMonth(), new Date(ren.fechaRenovacion).getDate()) : undefined,
        },
      }),
    ]);
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/renovacion/:renId/rechazar', async (req: Request, res: Response) => {
  try {
    await prisma.renovacionContrato.update({ where: { id: req.params.renId }, data: { estado: 'RECHAZADA' } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
