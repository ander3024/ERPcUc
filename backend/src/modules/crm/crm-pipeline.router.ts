import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

const ETAPAS = [
  { key: 'NUEVA', label: 'Nueva', color: '#94a3b8', probabilidad: 10 },
  { key: 'CONTACTADO', label: 'Contactado', color: '#3b82f6', probabilidad: 25 },
  { key: 'PROPUESTA', label: 'Propuesta', color: '#8b5cf6', probabilidad: 50 },
  { key: 'NEGOCIACION', label: 'Negociación', color: '#f59e0b', probabilidad: 70 },
  { key: 'CERRADA_GANADA', label: 'Cerrada Ganada', color: '#10b981', probabilidad: 100 },
  { key: 'CERRADA_PERDIDA', label: 'Cerrada Perdida', color: '#ef4444', probabilidad: 0 }
];

router.get('/etapas', (_req: Request, res: Response) => {
  res.json(ETAPAS.map((e, i) => ({ ...e, orden: i })));
});

router.get('/oportunidades', async (req: Request, res: Response) => {
  try {
    const { etapa, responsableId, desde, hasta, prioridad } = req.query;
    const where: any = {};
    if (etapa) where.etapa = etapa;
    if (responsableId) where.responsableId = responsableId;
    if (prioridad) where.prioridad = prioridad;
    if (desde || hasta) {
      where.createdAt = {};
      if (desde) where.createdAt.gte = new Date(desde as string);
      if (hasta) where.createdAt.lte = new Date(hasta as string);
    }

    const oportunidades = await prisma.oportunidad.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        cliente: { select: { id: true, nombre: true, email: true } },
        responsable: { select: { id: true, nombre: true } },
        _count: { select: { actividades: true, historial: true } }
      }
    });
    res.json(oportunidades);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/oportunidades', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { titulo, clienteId, responsableId, importe, probabilidad, etapa, fechaCierre, observaciones, contactoNombre, contactoEmail, contactoTelefono, origen, prioridad } = req.body;
    if (!titulo) return res.status(400).json({ error: 'titulo requerido' });

    const oportunidad = await prisma.oportunidad.create({
      data: {
        titulo, clienteId: clienteId || null,
        responsableId: responsableId || userId || null,
        importe: importe || 0,
        probabilidad: probabilidad || ETAPAS.find(e => e.key === (etapa || 'NUEVA'))?.probabilidad || 10,
        etapa: etapa || 'NUEVA',
        fechaCierre: fechaCierre ? new Date(fechaCierre) : null,
        observaciones: observaciones || null,
        contactoNombre, contactoEmail, contactoTelefono,
        origen: origen || null,
        prioridad: prioridad || 'MEDIA'
      },
      include: { cliente: { select: { nombre: true } }, responsable: { select: { nombre: true } } }
    });

    await prisma.historialOportunidad.create({
      data: { oportunidadId: oportunidad.id, etapaNueva: oportunidad.etapa, usuarioId: userId }
    });

    res.json(oportunidad);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/oportunidades/:id', async (req: Request, res: Response) => {
  try {
    const { titulo, importe, probabilidad, fechaCierre, observaciones, responsableId, contactoNombre, contactoEmail, contactoTelefono, origen, prioridad } = req.body;
    const data: any = {};
    if (titulo !== undefined) data.titulo = titulo;
    if (importe !== undefined) data.importe = importe;
    if (probabilidad !== undefined) data.probabilidad = probabilidad;
    if (fechaCierre !== undefined) data.fechaCierre = fechaCierre ? new Date(fechaCierre) : null;
    if (observaciones !== undefined) data.observaciones = observaciones;
    if (responsableId !== undefined) data.responsableId = responsableId || null;
    if (contactoNombre !== undefined) data.contactoNombre = contactoNombre;
    if (contactoEmail !== undefined) data.contactoEmail = contactoEmail;
    if (contactoTelefono !== undefined) data.contactoTelefono = contactoTelefono;
    if (origen !== undefined) data.origen = origen;
    if (prioridad !== undefined) data.prioridad = prioridad;

    const oportunidad = await prisma.oportunidad.update({
      where: { id: req.params.id }, data,
      include: { cliente: { select: { nombre: true } }, responsable: { select: { nombre: true } } }
    });
    res.json(oportunidad);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/oportunidades/:id', async (req: Request, res: Response) => {
  try {
    await prisma.historialOportunidad.deleteMany({ where: { oportunidadId: req.params.id } });
    await prisma.actividadCRM.deleteMany({ where: { oportunidadId: req.params.id } });
    await prisma.oportunidad.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/oportunidades/:id/mover', async (req: Request, res: Response) => {
  try {
    const { etapa, observaciones, motivoPerdida } = req.body;
    if (!etapa) return res.status(400).json({ error: 'etapa requerida' });
    const userId = (req as any).user?.id;

    const current = await prisma.oportunidad.findUnique({ where: { id: req.params.id } });
    if (!current) return res.status(404).json({ error: 'Oportunidad no encontrada' });

    const etapaConf = ETAPAS.find(e => e.key === etapa);
    const ganada = etapa === 'CERRADA_GANADA' ? true : etapa === 'CERRADA_PERDIDA' ? false : undefined;

    const oportunidad = await prisma.oportunidad.update({
      where: { id: req.params.id },
      data: {
        etapa,
        probabilidad: etapaConf?.probabilidad ?? current.probabilidad,
        ...(ganada !== undefined && { ganada }),
        ...(motivoPerdida && { motivoPerdida }),
        ...(ganada !== undefined && { fechaCierre: new Date() })
      },
      include: { cliente: { select: { nombre: true } }, responsable: { select: { nombre: true } } }
    });

    await prisma.historialOportunidad.create({
      data: { oportunidadId: current.id, etapaAnterior: current.etapa, etapaNueva: etapa, usuarioId: userId, observaciones }
    });

    res.json(oportunidad);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/oportunidades/:id/ganar', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const current = await prisma.oportunidad.findUnique({ where: { id: req.params.id } });
    if (!current) return res.status(404).json({ error: 'No encontrada' });

    const op = await prisma.oportunidad.update({
      where: { id: req.params.id },
      data: { etapa: 'CERRADA_GANADA', ganada: true, probabilidad: 100, fechaCierre: new Date() }
    });
    await prisma.historialOportunidad.create({
      data: { oportunidadId: current.id, etapaAnterior: current.etapa, etapaNueva: 'CERRADA_GANADA', usuarioId: userId }
    });
    res.json(op);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/oportunidades/:id/perder', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { motivoPerdida } = req.body;
    const current = await prisma.oportunidad.findUnique({ where: { id: req.params.id } });
    if (!current) return res.status(404).json({ error: 'No encontrada' });

    const op = await prisma.oportunidad.update({
      where: { id: req.params.id },
      data: { etapa: 'CERRADA_PERDIDA', ganada: false, probabilidad: 0, motivoPerdida, fechaCierre: new Date() }
    });
    await prisma.historialOportunidad.create({
      data: { oportunidadId: current.id, etapaAnterior: current.etapa, etapaNueva: 'CERRADA_PERDIDA', usuarioId: userId, observaciones: motivoPerdida }
    });
    res.json(op);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/oportunidades/:id/actividades', async (req: Request, res: Response) => {
  try {
    const actividades = await prisma.actividadCRM.findMany({
      where: { oportunidadId: req.params.id },
      orderBy: { fecha: 'desc' }
    });
    res.json(actividades);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/oportunidades/:id/actividades', async (req: Request, res: Response) => {
  try {
    const { tipo, titulo, descripcion, fecha, completada } = req.body;
    const actividad = await prisma.actividadCRM.create({
      data: {
        oportunidadId: req.params.id,
        tipo: tipo || 'NOTA',
        titulo: titulo || descripcion?.substring(0, 50) || 'Actividad',
        descripcion,
        fecha: fecha ? new Date(fecha) : new Date(),
        completada: completada || false,
        clienteId: null
      }
    });
    res.json(actividad);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/oportunidades/:id/historial', async (req: Request, res: Response) => {
  try {
    const historial = await prisma.historialOportunidad.findMany({
      where: { oportunidadId: req.params.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json(historial);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/dashboard', async (_req: Request, res: Response) => {
  try {
    const oportunidades = await prisma.oportunidad.findMany({
      select: { id: true, importe: true, probabilidad: true, etapa: true, createdAt: true, updatedAt: true, ganada: true }
    });

    const porEtapa: Record<string, { count: number; valor: number; valorPonderado: number; color: string; label: string }> = {};
    for (const e of ETAPAS) porEtapa[e.key] = { count: 0, valor: 0, valorPonderado: 0, color: e.color, label: e.label };
    for (const op of oportunidades) {
      const e = porEtapa[op.etapa];
      if (e) { e.count++; e.valor += op.importe; e.valorPonderado += op.importe * (op.probabilidad / 100); }
    }

    const abiertas = oportunidades.filter(o => !['CERRADA_GANADA', 'CERRADA_PERDIDA'].includes(o.etapa));
    const cerradasGanadas = oportunidades.filter(o => o.etapa === 'CERRADA_GANADA');
    const cerradasPerdidas = oportunidades.filter(o => o.etapa === 'CERRADA_PERDIDA');
    const totalCerradas = cerradasGanadas.length + cerradasPerdidas.length;

    res.json({
      porEtapa,
      totalAbiertas: abiertas.length,
      valorAbiertas: abiertas.reduce((s, o) => s + o.importe, 0),
      forecastPonderado: abiertas.reduce((s, o) => s + o.importe * (o.probabilidad / 100), 0),
      tasaConversion: totalCerradas > 0 ? Math.round((cerradasGanadas.length / totalCerradas) * 100) : 0,
      totalGanadas: cerradasGanadas.length,
      valorGanado: cerradasGanadas.reduce((s, o) => s + o.importe, 0),
      totalPerdidas: cerradasPerdidas.length,
      ticketMedio: cerradasGanadas.length > 0 ? cerradasGanadas.reduce((s, o) => s + o.importe, 0) / cerradasGanadas.length : 0,
      totalDeals: oportunidades.length
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/embudo', async (_req: Request, res: Response) => {
  try {
    const agrupado = await prisma.oportunidad.groupBy({
      by: ['etapa'],
      _count: true,
      _sum: { importe: true }
    });

    const embudo = ETAPAS.map(e => {
      const g = agrupado.find(a => a.etapa === e.key);
      return { etapa: e.key, label: e.label, color: e.color, count: g?._count || 0, valor: g?._sum.importe || 0 };
    });
    res.json(embudo);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
