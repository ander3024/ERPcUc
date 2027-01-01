import { Router, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

router.get('/historial', async (req: any, res: Response) => {
  try {
    const { entidad, usuarioId, accion, fechaDesde, fechaHasta, page = '1', limit = '50' } = req.query;
    const where: any = {};
    if (entidad) where.entidad = entidad as string;
    if (usuarioId) where.usuarioId = usuarioId as string;
    if (accion) where.accion = accion as string;
    if (fechaDesde || fechaHasta) {
      where.createdAt = {};
      if (fechaDesde) where.createdAt.gte = new Date(fechaDesde as string);
      if (fechaHasta) where.createdAt.lte = new Date(fechaHasta as string);
    }

    const skip = (Number(page) - 1) * Number(limit);
    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where, orderBy: { createdAt: 'desc' }, skip, take: Number(limit),
        include: { usuario: { select: { nombre: true, apellidos: true, email: true } } },
      }),
      prisma.auditLog.count({ where }),
    ]);

    res.json({ logs, total, paginas: Math.ceil(total / Number(limit)) });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/historial/:entidad/:id', async (req: any, res: Response) => {
  try {
    const logs = await prisma.auditLog.findMany({
      where: { entidad: req.params.entidad, entidadId: req.params.id },
      orderBy: { createdAt: 'desc' },
      include: { usuario: { select: { nombre: true, apellidos: true } } },
    });
    res.json(logs);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/diff/:auditId', async (req: any, res: Response) => {
  try {
    const log = await prisma.auditLog.findUnique({ where: { id: req.params.auditId } });
    if (!log) return res.status(404).json({ error: 'No encontrado' });

    const antes = (log.datosAnteriores || {}) as Record<string, any>;
    const despues = (log.datos || {}) as Record<string, any>;
    const campos = new Set([...Object.keys(antes), ...Object.keys(despues)]);
    const cambios: { campo: string; antes: any; despues: any }[] = [];

    for (const campo of campos) {
      if (JSON.stringify(antes[campo]) !== JSON.stringify(despues[campo])) {
        cambios.push({ campo, antes: antes[campo] ?? null, despues: despues[campo] ?? null });
      }
    }

    res.json({ id: log.id, entidad: log.entidad, entidadId: log.entidadId, accion: log.accion, cambios });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/actividad-usuario', async (_req: any, res: Response) => {
  try {
    const usuarios = await prisma.auditLog.groupBy({
      by: ['usuarioId'],
      _count: { id: true },
      orderBy: { _count: { id: 'desc' } },
      take: 20,
    });

    const userIds = usuarios.map(u => u.usuarioId).filter(Boolean) as string[];
    const usersData = await prisma.usuario.findMany({
      where: { id: { in: userIds } },
      select: { id: true, nombre: true, apellidos: true, email: true },
    });

    const usersMap = new Map(usersData.map(u => [u.id, u]));
    res.json(usuarios.map(u => ({
      usuario: usersMap.get(u.usuarioId || '') || { nombre: 'Sistema', apellidos: '' },
      acciones: u._count.id,
    })));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/estadisticas', async (_req: any, res: Response) => {
  try {
    const ahora = new Date();
    const inicioHoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
    const hace30 = new Date(ahora.getTime() - 30 * 86400000);

    const [totalHoy, totalMes, entidades, porDia] = await Promise.all([
      prisma.auditLog.count({ where: { createdAt: { gte: inicioHoy } } }),
      prisma.auditLog.count({ where: { createdAt: { gte: hace30 } } }),
      prisma.auditLog.groupBy({
        by: ['entidad'], _count: { id: true },
        orderBy: { _count: { id: 'desc' } }, take: 10,
      }),
      prisma.auditLog.findMany({
        where: { createdAt: { gte: hace30 } },
        select: { createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const diasMap: Record<string, number> = {};
    for (const l of porDia) {
      const key = l.createdAt.toISOString().slice(0, 10);
      diasMap[key] = (diasMap[key] || 0) + 1;
    }
    const evolucion = Object.entries(diasMap).map(([dia, count]) => ({ dia, count }));

    res.json({
      cambiosHoy: totalHoy,
      cambiosMes: totalMes,
      entidadesModificadas: entidades.map(e => ({ entidad: e.entidad, count: e._count.id })),
      evolucion,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
