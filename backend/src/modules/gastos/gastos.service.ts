import { prisma } from '../../config/database';
import { solicitarAprobacion } from '../aprobaciones/aprobaciones.service';

async function nextNumero(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `NG/${year}/`;
  const last = await prisma.notaGasto.findFirst({
    where: { numero: { startsWith: prefix } },
    orderBy: { numero: 'desc' },
  });
  const seq = last ? parseInt(last.numero.split('/')[2], 10) + 1 : 1;
  return `${prefix}${String(seq).padStart(4, '0')}`;
}

async function recalcTotal(notaId: string) {
  const agg = await prisma.lineaGasto.aggregate({
    where: { notaGastoId: notaId },
    _sum: { importe: true },
  });
  await prisma.notaGasto.update({
    where: { id: notaId },
    data: { totalImporte: agg._sum.importe || 0 },
  });
}

export async function getNotas(filters: {
  page?: number; limit?: number; estado?: string; empleadoId?: string; periodo?: string;
}) {
  const page = filters.page || 1;
  const limit = filters.limit || 20;
  const where: any = {};
  if (filters.estado) where.estado = filters.estado;
  if (filters.empleadoId) where.empleadoId = filters.empleadoId;
  if (filters.periodo) where.periodo = filters.periodo;

  const [data, total] = await Promise.all([
    prisma.notaGasto.findMany({
      where,
      include: {
        empleado: { select: { id: true, nombre: true, apellidos: true } },
        aprobador: { select: { id: true, nombre: true } },
        _count: { select: { lineas: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notaGasto.count({ where }),
  ]);

  return { data, pagination: { page, total, pages: Math.ceil(total / limit) } };
}

export async function getNota(id: string) {
  return prisma.notaGasto.findUnique({
    where: { id },
    include: {
      empleado: { select: { id: true, nombre: true, apellidos: true, email: true } },
      aprobador: { select: { id: true, nombre: true } },
      lineas: { orderBy: { fecha: 'asc' } },
    },
  });
}

export async function crearNota(empleadoId: string, periodo?: string) {
  const numero = await nextNumero();
  const ahora = new Date();
  const per = periodo || `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
  return prisma.notaGasto.create({
    data: { numero, empleadoId, periodo: per },
  });
}

export async function addLinea(notaId: string, data: {
  fecha: string; concepto: string; categoria: string; importe: number; tipoIva?: number; observaciones?: string;
}) {
  const nota = await prisma.notaGasto.findUnique({ where: { id: notaId } });
  if (!nota || nota.estado !== 'BORRADOR') throw new Error('Solo se pueden añadir líneas a notas en borrador');

  const tipoIva = data.tipoIva ?? 21;
  const baseImponible = Math.round((data.importe / (1 + tipoIva / 100)) * 100) / 100;
  const iva = Math.round((data.importe - baseImponible) * 100) / 100;

  const linea = await prisma.lineaGasto.create({
    data: {
      notaGastoId: notaId,
      fecha: new Date(data.fecha),
      concepto: data.concepto,
      categoria: data.categoria,
      importe: data.importe,
      tipoIva,
      baseImponible,
      iva,
      observaciones: data.observaciones,
    },
  });

  await recalcTotal(notaId);
  return linea;
}

export async function updateLinea(lineaId: string, data: {
  fecha?: string; concepto?: string; categoria?: string; importe?: number; tipoIva?: number; observaciones?: string;
}) {
  const linea = await prisma.lineaGasto.findUnique({
    where: { id: lineaId },
    include: { notaGasto: { select: { estado: true } } },
  });
  if (!linea) throw new Error('Línea no encontrada');
  if (linea.notaGasto.estado !== 'BORRADOR') throw new Error('Solo se pueden editar líneas de notas en borrador');

  const importe = data.importe ?? linea.importe;
  const tipoIva = data.tipoIva ?? linea.tipoIva;
  const baseImponible = Math.round((importe / (1 + tipoIva / 100)) * 100) / 100;
  const iva = Math.round((importe - baseImponible) * 100) / 100;

  const updated = await prisma.lineaGasto.update({
    where: { id: lineaId },
    data: {
      ...(data.fecha && { fecha: new Date(data.fecha) }),
      ...(data.concepto && { concepto: data.concepto }),
      ...(data.categoria && { categoria: data.categoria }),
      importe,
      tipoIva,
      baseImponible,
      iva,
      ...(data.observaciones !== undefined && { observaciones: data.observaciones }),
    },
  });

  await recalcTotal(linea.notaGastoId);
  return updated;
}

export async function deleteLinea(lineaId: string) {
  const linea = await prisma.lineaGasto.findUnique({
    where: { id: lineaId },
    include: { notaGasto: { select: { id: true, estado: true } } },
  });
  if (!linea) throw new Error('Línea no encontrada');
  if (linea.notaGasto.estado !== 'BORRADOR') throw new Error('Solo se pueden eliminar líneas de notas en borrador');

  await prisma.lineaGasto.delete({ where: { id: lineaId } });
  await recalcTotal(linea.notaGastoId);
}

export async function enviarAprobacion(notaId: string) {
  const nota = await prisma.notaGasto.findUnique({ where: { id: notaId }, include: { _count: { select: { lineas: true } } } });
  if (!nota) throw new Error('Nota no encontrada');
  if (nota.estado !== 'BORRADOR') throw new Error('Solo se pueden enviar notas en borrador');
  if (nota._count.lineas === 0) throw new Error('La nota no tiene líneas');

  await solicitarAprobacion('GASTO', nota.id, 'Nota de gasto', nota.numero, nota.totalImporte || 0, nota.empleadoId);

  return prisma.notaGasto.update({
    where: { id: notaId },
    data: { estado: 'PENDIENTE' },
  });
}

export async function aprobar(notaId: string, aprobadorId: string) {
  const nota = await prisma.notaGasto.findUnique({ where: { id: notaId } });
  if (!nota) throw new Error('Nota no encontrada');
  if (nota.estado !== 'PENDIENTE') throw new Error('Solo se pueden aprobar notas pendientes');

  return prisma.notaGasto.update({
    where: { id: notaId },
    data: { estado: 'APROBADA', aprobadorId, fechaAprobacion: new Date() },
  });
}

export async function rechazar(notaId: string, aprobadorId: string, motivo?: string) {
  const nota = await prisma.notaGasto.findUnique({ where: { id: notaId } });
  if (!nota) throw new Error('Nota no encontrada');
  if (nota.estado !== 'PENDIENTE') throw new Error('Solo se pueden rechazar notas pendientes');

  return prisma.notaGasto.update({
    where: { id: notaId },
    data: { estado: 'RECHAZADA', aprobadorId, fechaAprobacion: new Date(), observaciones: motivo || nota.observaciones },
  });
}

export async function marcarPagada(notaId: string) {
  const nota = await prisma.notaGasto.findUnique({ where: { id: notaId } });
  if (!nota) throw new Error('Nota no encontrada');
  if (nota.estado !== 'APROBADA') throw new Error('Solo se pueden pagar notas aprobadas');

  return prisma.notaGasto.update({
    where: { id: notaId },
    data: { estado: 'PAGADA', fechaPago: new Date() },
  });
}

export async function deleteNota(notaId: string) {
  const nota = await prisma.notaGasto.findUnique({ where: { id: notaId } });
  if (!nota) throw new Error('Nota no encontrada');
  if (nota.estado !== 'BORRADOR') throw new Error('Solo se pueden eliminar notas en borrador');

  await prisma.lineaGasto.deleteMany({ where: { notaGastoId: notaId } });
  await prisma.notaGasto.delete({ where: { id: notaId } });
}

export async function getStats(empleadoId?: string) {
  const where: any = empleadoId ? { empleadoId } : {};
  const ahora = new Date();
  const mesActual = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;

  const [total, pendientes, aprobadas, pagadas, totalMes, totalAnio] = await Promise.all([
    prisma.notaGasto.count({ where }),
    prisma.notaGasto.count({ where: { ...where, estado: 'PENDIENTE' } }),
    prisma.notaGasto.count({ where: { ...where, estado: 'APROBADA' } }),
    prisma.notaGasto.count({ where: { ...where, estado: 'PAGADA' } }),
    prisma.notaGasto.aggregate({
      where: { ...where, periodo: mesActual },
      _sum: { totalImporte: true },
    }),
    prisma.notaGasto.aggregate({
      where: { ...where, periodo: { startsWith: String(ahora.getFullYear()) } },
      _sum: { totalImporte: true },
    }),
  ]);

  return {
    total, pendientes, aprobadas, pagadas,
    totalMes: totalMes._sum.totalImporte || 0,
    totalAnio: totalAnio._sum.totalImporte || 0,
  };
}
