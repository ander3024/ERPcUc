import { prisma } from '../../config/database';

const INCLUDE = {
  cliente: { select: { nombre: true } },
  creadoPor: { select: { nombre: true } },
  asignado: { select: { nombre: true } },
  _count: { select: { notas: true } },
};

export async function getIncidencias(filtros: { estado?: string; tipo?: string; prioridad?: string; clienteId?: string }) {
  const where: any = {};
  if (filtros.estado) where.estado = filtros.estado;
  if (filtros.tipo) where.tipo = filtros.tipo;
  if (filtros.prioridad) where.prioridad = filtros.prioridad;
  if (filtros.clienteId) where.clienteId = filtros.clienteId;
  return prisma.incidencia.findMany({ where, orderBy: { createdAt: 'desc' }, include: INCLUDE, take: 200 });
}

export async function getIncidencia(id: string) {
  return prisma.incidencia.findUnique({
    where: { id },
    include: { ...INCLUDE, notas: { include: { autor: { select: { nombre: true } } }, orderBy: { createdAt: 'asc' } } },
  });
}

async function nextNumero() {
  const year = new Date().getFullYear();
  const last = await prisma.incidencia.findFirst({ where: { numero: { startsWith: `INC-${year}` } }, orderBy: { numero: 'desc' } });
  const seq = last ? parseInt(last.numero.split('-')[2]) + 1 : 1;
  return `INC-${year}-${String(seq).padStart(4, '0')}`;
}

export async function createIncidencia(data: any, userId: string) {
  const numero = await nextNumero();
  return prisma.incidencia.create({
    data: {
      numero,
      clienteId: data.clienteId || null,
      facturaId: data.facturaId || null,
      pedidoId: data.pedidoId || null,
      tipo: data.tipo || 'RECLAMACION',
      prioridad: data.prioridad || 'MEDIA',
      asunto: data.asunto,
      descripcion: data.descripcion,
      asignadoId: data.asignadoId || null,
      creadoPorId: userId,
    },
    include: INCLUDE,
  });
}

export async function updateIncidencia(id: string, data: any) {
  const updateData: any = {};
  if (data.tipo) updateData.tipo = data.tipo;
  if (data.prioridad) updateData.prioridad = data.prioridad;
  if (data.estado) {
    updateData.estado = data.estado;
    if (['RESUELTA', 'CERRADA'].includes(data.estado)) updateData.fechaCierre = new Date();
    else updateData.fechaCierre = null;
  }
  if (data.asunto) updateData.asunto = data.asunto;
  if (data.descripcion !== undefined) updateData.descripcion = data.descripcion;
  if (data.solucion !== undefined) updateData.solucion = data.solucion;
  if (data.asignadoId !== undefined) updateData.asignadoId = data.asignadoId || null;
  return prisma.incidencia.update({ where: { id }, data: updateData, include: INCLUDE });
}

export async function addNota(incidenciaId: string, userId: string, texto: string, esInterna: boolean = false) {
  return prisma.notaIncidencia.create({
    data: { incidenciaId, autorId: userId, texto, esInterna },
    include: { autor: { select: { nombre: true } } },
  });
}

export async function getStats() {
  const [abiertas, enProceso, resueltas, porTipo, porPrioridad] = await Promise.all([
    prisma.incidencia.count({ where: { estado: 'ABIERTA' } }),
    prisma.incidencia.count({ where: { estado: 'EN_PROCESO' } }),
    prisma.incidencia.count({ where: { estado: { in: ['RESUELTA', 'CERRADA'] }, fechaCierre: { gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) } } }),
    prisma.incidencia.groupBy({ by: ['tipo'], _count: true, where: { estado: { notIn: ['CERRADA'] } } }),
    prisma.incidencia.groupBy({ by: ['prioridad'], _count: true, where: { estado: { notIn: ['CERRADA', 'RESUELTA'] } } }),
  ]);
  return { abiertas, enProceso, resueltasMes: resueltas, porTipo, porPrioridad };
}
