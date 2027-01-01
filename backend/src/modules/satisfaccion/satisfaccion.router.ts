import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';
import crypto from 'crypto';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const { page = '1', limit = '20', estado, tipo } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const where: any = {};
    if (estado) where.estado = estado;
    if (tipo) where.tipo = tipo;

    const [encuestas, total] = await Promise.all([
      prisma.encuestaSatisfaccion.findMany({ where, skip, take: Number(limit), orderBy: { createdAt: 'desc' }, include: { cliente: { select: { id: true, nombre: true } } } }),
      prisma.encuestaSatisfaccion.count({ where })
    ]);
    res.json({ encuestas, total, pages: Math.ceil(total / Number(limit)) });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const { clienteId, tipo, facturaId } = req.body;
    const token = crypto.randomBytes(32).toString('hex');
    const encuesta = await prisma.encuestaSatisfaccion.create({
      data: { clienteId, tipo: tipo || 'POST_VENTA', facturaId, token, estado: 'PENDIENTE' }
    });
    res.json(encuesta);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/enviar-masivo', async (req: Request, res: Response) => {
  try {
    const { clienteIds, tipo } = req.body;
    const encuestas = await Promise.all(
      (clienteIds as string[]).map(clienteId =>
        prisma.encuestaSatisfaccion.create({
          data: { clienteId, tipo: tipo || 'NPS', token: crypto.randomBytes(32).toString('hex'), estado: 'PENDIENTE' }
        })
      )
    );
    res.json({ enviadas: encuestas.length });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/dashboard', async (_req: Request, res: Response) => {
  try {
    const respondidas = await prisma.encuestaSatisfaccion.findMany({ where: { estado: 'RESPONDIDA' } });
    const total = respondidas.length;
    if (total === 0) return res.json({ nps: 0, satisfaccion: 0, total: 0, promotores: 0, pasivos: 0, detractores: 0, porTipo: [], evolucion: [] });

    const promotores = respondidas.filter(e => (e.puntuacion || 0) >= 9).length;
    const detractores = respondidas.filter(e => (e.puntuacion || 0) <= 6).length;
    const pasivos = total - promotores - detractores;
    const nps = Math.round((promotores / total - detractores / total) * 100);
    const satisfaccion = Math.round(respondidas.reduce((s, e) => s + (e.puntuacion || 0), 0) / total * 10) / 10;

    const porTipo: any = await prisma.$queryRaw`
      SELECT tipo, COUNT(*) as total, AVG(puntuacion) as media,
        COUNT(CASE WHEN puntuacion >= 9 THEN 1 END) as promotores,
        COUNT(CASE WHEN puntuacion <= 6 THEN 1 END) as detractores
      FROM encuestas_satisfaccion WHERE estado = 'RESPONDIDA'
      GROUP BY tipo
    `;

    const evolucion: any = await prisma.$queryRaw`
      SELECT TO_CHAR("respondidaAt", 'YYYY-MM') as mes,
        COUNT(*) as total, AVG(puntuacion) as media,
        COUNT(CASE WHEN puntuacion >= 9 THEN 1 END) as promotores,
        COUNT(CASE WHEN puntuacion <= 6 THEN 1 END) as detractores
      FROM encuestas_satisfaccion WHERE estado = 'RESPONDIDA' AND "respondidaAt" IS NOT NULL
      GROUP BY TO_CHAR("respondidaAt", 'YYYY-MM')
      ORDER BY mes DESC LIMIT 12
    `;

    res.json({
      nps, satisfaccion, total, promotores, pasivos, detractores,
      tasaRespuesta: Math.round(total / Math.max(await prisma.encuestaSatisfaccion.count(), 1) * 100),
      porTipo: porTipo.map((t: any) => ({ ...t, total: Number(t.total), media: Number(t.media), promotores: Number(t.promotores), detractores: Number(t.detractores) })),
      evolucion: evolucion.map((e: any) => ({ ...e, total: Number(e.total), media: Number(e.media), promotores: Number(e.promotores), detractores: Number(e.detractores), nps: Math.round((Number(e.promotores) / Number(e.total) - Number(e.detractores) / Number(e.total)) * 100) }))
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/responder/:token', async (req: Request, res: Response) => {
  try {
    const encuesta = await prisma.encuestaSatisfaccion.findFirst({
      where: { token: req.params.token },
      include: { cliente: { select: { nombre: true } } }
    });
    if (!encuesta) return res.status(404).json({ error: 'Encuesta no encontrada' });
    if (encuesta.estado === 'RESPONDIDA') return res.json({ ...encuesta, yaRespondida: true });
    res.json(encuesta);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/responder/:token', async (req: Request, res: Response) => {
  try {
    const { puntuacion, comentario, aspectos } = req.body;
    const encuesta = await prisma.encuestaSatisfaccion.findFirst({ where: { token: req.params.token } });
    if (!encuesta) return res.status(404).json({ error: 'Encuesta no encontrada' });
    if (encuesta.estado === 'RESPONDIDA') return res.status(400).json({ error: 'Ya respondida' });

    const updated = await prisma.encuestaSatisfaccion.update({
      where: { id: encuesta.id },
      data: { puntuacion: Number(puntuacion), comentario, aspectos: aspectos ? JSON.stringify(aspectos) : null, estado: 'RESPONDIDA', respondidaAt: new Date() }
    });
    res.json(updated);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const encuesta = await prisma.encuestaSatisfaccion.findUnique({
      where: { id: req.params.id },
      include: { cliente: { select: { id: true, nombre: true, email: true } } }
    });
    if (!encuesta) return res.status(404).json({ error: 'No encontrada' });
    res.json(encuesta);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    await prisma.encuestaSatisfaccion.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
