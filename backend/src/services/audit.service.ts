import { prisma } from '../config/database';

type AccionAudit = 'CREAR' | 'MODIFICAR' | 'ELIMINAR' | 'LOGIN' | 'LOGOUT' | 'EXPORTAR' | 'IMPRIMIR' | 'APROBAR' | 'RECHAZAR' | 'VER';

interface AuditParams {
  usuarioId?: string;
  accion: AccionAudit;
  entidad: string;
  entidadId?: string;
  datos?: any;
  datosAnteriores?: any;
  ip?: string;
  userAgent?: string;
}

export async function registrarAudit(params: AuditParams) {
  try {
    await prisma.auditLog.create({ data: params });
  } catch {}
}

export function registrarActividad(req: any, accion: AccionAudit, entidad: string, entidadId?: string, descripcion?: string, detalles?: any) {
  registrarAudit({
    usuarioId: req.user?.id,
    accion,
    entidad,
    entidadId,
    datos: detalles ? (typeof detalles === 'string' ? { descripcion: detalles } : detalles) : (descripcion ? { descripcion } : undefined),
    ip: req.ip,
    userAgent: req.headers?.['user-agent'],
  });
}

export async function getAuditLogs(filtros: {
  entidad?: string;
  entidadId?: string;
  usuarioId?: string;
  accion?: string;
  desde?: string;
  hasta?: string;
  page?: number;
  limit?: number;
}) {
  const where: any = {};
  if (filtros.entidad) where.entidad = filtros.entidad;
  if (filtros.entidadId) where.entidadId = filtros.entidadId;
  if (filtros.usuarioId) where.usuarioId = filtros.usuarioId;
  if (filtros.accion) where.accion = filtros.accion;
  if (filtros.desde || filtros.hasta) {
    where.createdAt = {};
    if (filtros.desde) where.createdAt.gte = new Date(filtros.desde);
    if (filtros.hasta) where.createdAt.lte = new Date(filtros.hasta);
  }

  const page = filtros.page || 1;
  const limit = Math.min(filtros.limit || 50, 200);

  const [logs, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: { usuario: { select: { id: true, nombre: true, apellidos: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return { logs, total, paginas: Math.ceil(total / limit), pagina: page };
}

export async function getAuditStats() {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);
  const semana = new Date(hoy.getTime() - 7 * 86400000);

  const [totalHoy, totalSemana, porAccion, porEntidad] = await Promise.all([
    prisma.auditLog.count({ where: { createdAt: { gte: hoy } } }),
    prisma.auditLog.count({ where: { createdAt: { gte: semana } } }),
    prisma.auditLog.groupBy({ by: ['accion'], _count: true, where: { createdAt: { gte: semana } } }),
    prisma.auditLog.groupBy({ by: ['entidad'], _count: true, where: { createdAt: { gte: semana } }, orderBy: { _count: { entidad: 'desc' } }, take: 10 }),
  ]);

  return {
    totalHoy,
    totalSemana,
    porAccion: porAccion.map(a => ({ accion: a.accion, count: a._count })),
    porEntidad: porEntidad.map(e => ({ entidad: e.entidad, count: e._count })),
  };
}
