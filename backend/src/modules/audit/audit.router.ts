import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/database';

const router = Router();

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { entidad, entidadId, usuarioId, accion, desde, hasta, page, limit, search } = req.query;
    const where: any = {};
    if (entidad) where.entidad = entidad;
    if (entidadId) where.entidadId = entidadId;
    if (usuarioId) where.usuarioId = usuarioId;
    if (accion) where.accion = accion;
    if (search) {
      where.OR = [
        { entidad: { contains: search as string, mode: 'insensitive' } },
        { entidadId: { contains: search as string, mode: 'insensitive' } },
      ];
    }
    if (desde || hasta) {
      where.createdAt = {};
      if (desde) where.createdAt.gte = new Date(desde as string);
      if (hasta) where.createdAt.lte = new Date(hasta as string);
    }

    const p = parseInt(page as string) || 1;
    const l = Math.min(parseInt(limit as string) || 50, 200);

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { usuario: { select: { id: true, nombre: true, apellidos: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: l,
        skip: (p - 1) * l,
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ logs, total, paginas: Math.ceil(total / l), pagina: p });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/actividad/:entidad/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { entidad, id } = req.params;
    const logs = await prisma.auditLog.findMany({
      where: { entidad, entidadId: id },
      include: { usuario: { select: { id: true, nombre: true, apellidos: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json(logs);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/resumen', async (_req: AuthRequest, res: Response) => {
  try {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const semana = new Date(hoy.getTime() - 7 * 86400000);

    const [totalHoy, totalSemana, porAccion, porEntidad, porUsuario, heatmapData] = await Promise.all([
      prisma.auditLog.count({ where: { createdAt: { gte: hoy } } }),
      prisma.auditLog.count({ where: { createdAt: { gte: semana } } }),
      prisma.auditLog.groupBy({ by: ['accion'], _count: true, where: { createdAt: { gte: semana } } }),
      prisma.auditLog.groupBy({ by: ['entidad'], _count: true, where: { createdAt: { gte: semana } }, orderBy: { _count: { entidad: 'desc' } }, take: 10 }),
      prisma.$queryRaw`
        SELECT al."usuarioId", u.nombre, u.apellidos, u.email, COUNT(*)::int as total
        FROM audit_log al
        LEFT JOIN usuarios u ON u.id = al."usuarioId"
        WHERE al."createdAt" >= ${semana}
        GROUP BY al."usuarioId", u.nombre, u.apellidos, u.email
        ORDER BY total DESC
        LIMIT 10
      ` as any,
      prisma.$queryRaw`
        SELECT
          EXTRACT(DOW FROM "createdAt")::int as dia,
          EXTRACT(HOUR FROM "createdAt")::int as hora,
          COUNT(*)::int as total
        FROM audit_log
        WHERE "createdAt" >= ${semana}
        GROUP BY dia, hora
        ORDER BY dia, hora
      ` as any,
    ]);

    res.json({
      totalHoy,
      totalSemana,
      porAccion: porAccion.map(a => ({ accion: a.accion, count: a._count })),
      porEntidad: porEntidad.map(e => ({ entidad: e.entidad, count: e._count })),
      porUsuario: (porUsuario as any[]).map(u => ({
        usuarioId: u.usuarioId,
        nombre: [u.nombre, u.apellidos].filter(Boolean).join(' ') || u.email || 'Sistema',
        total: u.total,
      })),
      heatmap: heatmapData,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/usuarios-activos', async (_req: AuthRequest, res: Response) => {
  try {
    const hace30min = new Date(Date.now() - 30 * 60 * 1000);
    const activos: any = await prisma.$queryRaw`
      SELECT DISTINCT ON (al."usuarioId")
        al."usuarioId", u.nombre, u.apellidos, u.email,
        al."createdAt" as "ultimaActividad", al.accion, al.entidad
      FROM audit_log al
      LEFT JOIN usuarios u ON u.id = al."usuarioId"
      WHERE al."createdAt" >= ${hace30min} AND al."usuarioId" IS NOT NULL
      ORDER BY al."usuarioId", al."createdAt" DESC
    `;
    res.json(activos);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/stats', async (_req: AuthRequest, res: Response) => {
  try {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const semana = new Date(hoy.getTime() - 7 * 86400000);

    const [totalHoy, totalSemana, porAccion, porEntidad] = await Promise.all([
      prisma.auditLog.count({ where: { createdAt: { gte: hoy } } }),
      prisma.auditLog.count({ where: { createdAt: { gte: semana } } }),
      prisma.auditLog.groupBy({ by: ['accion'], _count: true, where: { createdAt: { gte: semana } } }),
      prisma.auditLog.groupBy({ by: ['entidad'], _count: true, where: { createdAt: { gte: semana } }, orderBy: { _count: { entidad: 'desc' } }, take: 10 }),
    ]);

    res.json({
      totalHoy,
      totalSemana,
      porAccion: porAccion.map(a => ({ accion: a.accion, count: a._count })),
      porEntidad: porEntidad.map(e => ({ entidad: e.entidad, count: e._count })),
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
