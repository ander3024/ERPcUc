import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';

export async function getReglas() {
  return prisma.reglasAprobacion.findMany({
    orderBy: { createdAt: 'desc' },
    include: { aprobador: { select: { id: true, nombre: true, apellidos: true, email: true } } },
  });
}

export async function createRegla(data: { nombre: string; tipo: string; umbral: number; aprobadorId: string }) {
  return prisma.reglasAprobacion.create({
    data: { nombre: data.nombre, tipo: data.tipo as any, umbral: data.umbral, aprobadorId: data.aprobadorId },
    include: { aprobador: { select: { id: true, nombre: true, apellidos: true } } },
  });
}

export async function updateRegla(id: string, data: any) {
  const update: any = {};
  if (data.nombre !== undefined) update.nombre = data.nombre;
  if (data.tipo !== undefined) update.tipo = data.tipo;
  if (data.umbral !== undefined) update.umbral = data.umbral;
  if (data.aprobadorId !== undefined) update.aprobadorId = data.aprobadorId;
  if (data.activa !== undefined) update.activa = data.activa;
  return prisma.reglasAprobacion.update({
    where: { id },
    data: update,
    include: { aprobador: { select: { id: true, nombre: true, apellidos: true } } },
  });
}

export async function deleteRegla(id: string) {
  return prisma.reglasAprobacion.delete({ where: { id } });
}

export async function solicitarAprobacion(
  tipo: string, referenciaId: string, referenciaTipo: string,
  referenciaNumero: string, importe: number, solicitanteId: string
) {
  const reglas = await prisma.reglasAprobacion.findMany({
    where: { tipo: tipo as any, activa: true, umbral: { lte: importe } },
    orderBy: { umbral: 'desc' },
  });

  if (reglas.length === 0) return { aprobacionRequerida: false, solicitudes: [] };

  const solicitudes = [];
  for (const regla of reglas) {
    const existente = await prisma.solicitudAprobacion.findFirst({
      where: { referenciaId, aprobadorId: regla.aprobadorId, estado: 'PENDIENTE' },
    });
    if (existente) continue;

    const sol = await prisma.solicitudAprobacion.create({
      data: {
        tipo: tipo as any, referenciaId, referenciaTipo, referenciaNumero,
        importe, solicitanteId, aprobadorId: regla.aprobadorId,
      },
    });
    solicitudes.push(sol);

    await prisma.notificacion.create({
      data: {
        usuarioId: regla.aprobadorId,
        tipo: 'alerta',
        titulo: `Aprobación requerida: ${referenciaTipo} ${referenciaNumero}`,
        mensaje: `${referenciaTipo} por ${importe.toFixed(2)} € requiere su aprobación`,
        enlace: '/config/aprobaciones',
      },
    }).catch(() => {});
  }

  logger.info(`[Aprobaciones] ${solicitudes.length} solicitudes creadas para ${referenciaTipo} ${referenciaNumero}`);
  return { aprobacionRequerida: true, solicitudes };
}

export async function aprobar(solicitudId: string, userId: string, comentario?: string) {
  const sol = await prisma.solicitudAprobacion.update({
    where: { id: solicitudId },
    data: { estado: 'APROBADA', fechaRespuesta: new Date(), comentario },
    include: { solicitante: { select: { id: true, nombre: true } } },
  });

  await prisma.notificacion.create({
    data: {
      usuarioId: sol.solicitanteId,
      tipo: 'info',
      titulo: `Aprobado: ${sol.referenciaTipo} ${sol.referenciaNumero}`,
      mensaje: comentario || 'Su solicitud ha sido aprobada',
      enlace: '/config/aprobaciones',
    },
  }).catch(() => {});

  logger.info(`[Aprobaciones] ${sol.referenciaTipo} ${sol.referenciaNumero} aprobada por ${userId}`);
  return sol;
}

export async function rechazar(solicitudId: string, userId: string, comentario?: string) {
  const sol = await prisma.solicitudAprobacion.update({
    where: { id: solicitudId },
    data: { estado: 'RECHAZADA', fechaRespuesta: new Date(), comentario },
  });

  await prisma.notificacion.create({
    data: {
      usuarioId: sol.solicitanteId,
      tipo: 'alerta',
      titulo: `Rechazado: ${sol.referenciaTipo} ${sol.referenciaNumero}`,
      mensaje: comentario || 'Su solicitud ha sido rechazada',
      enlace: '/config/aprobaciones',
    },
  }).catch(() => {});

  logger.info(`[Aprobaciones] ${sol.referenciaTipo} ${sol.referenciaNumero} rechazada por ${userId}`);
  return sol;
}

export async function getPendientes(userId: string) {
  return prisma.solicitudAprobacion.findMany({
    where: { aprobadorId: userId, estado: 'PENDIENTE' },
    orderBy: { createdAt: 'desc' },
    include: { solicitante: { select: { nombre: true, apellidos: true } } },
  });
}

export async function getSolicitudes(filters: { tipo?: string; estado?: string; limit?: number }) {
  const where: any = {};
  if (filters.tipo) where.tipo = filters.tipo;
  if (filters.estado) where.estado = filters.estado;
  return prisma.solicitudAprobacion.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: filters.limit || 100,
    include: {
      solicitante: { select: { nombre: true, apellidos: true } },
      aprobador: { select: { nombre: true, apellidos: true } },
    },
  });
}
