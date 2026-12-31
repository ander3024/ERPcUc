import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';

async function nextNumero(): Promise<string> {
  const year = new Date().getFullYear();
  const prefix = `PK/${year}/`;
  const last = await prisma.ordenPicking.findFirst({
    where: { numero: { startsWith: prefix } },
    orderBy: { numero: 'desc' },
  });
  const seq = last ? parseInt(last.numero.split('/')[2], 10) + 1 : 1;
  return `${prefix}${String(seq).padStart(5, '0')}`;
}

export async function crearOrdenDesdeDocumento(
  tipo: 'pedido' | 'albaran',
  documentoId: string,
  asignadoAId?: string,
  prioridad?: number,
) {
  const numero = await nextNumero();

  if (tipo === 'pedido') {
    const pedido = await prisma.pedidoVenta.findUnique({
      where: { id: documentoId },
      include: { lineas: { include: { articulo: true }, orderBy: { orden: 'asc' } } },
    });
    if (!pedido) throw new Error('Pedido no encontrado');

    const lineasData = pedido.lineas
      .filter(l => l.articuloId && l.cantidad - l.cantidadServida > 0)
      .map(l => ({
        articuloId: l.articuloId!,
        descripcion: l.descripcion,
        cantidadPedida: l.cantidad - l.cantidadServida,
        ubicacion: l.articulo?.observaciones?.match(/Ubic:\s*(\S+)/)?.[1] || null,
      }));

    if (lineasData.length === 0) throw new Error('No hay líneas pendientes de servir');

    return prisma.ordenPicking.create({
      data: {
        numero,
        pedidoVentaId: documentoId,
        estado: 'PENDIENTE',
        asignadoAId: asignadoAId || null,
        prioridad: prioridad || 0,
        lineas: { create: lineasData },
      },
      include: { lineas: { include: { articulo: { select: { referencia: true, nombre: true } } } }, asignadoA: { select: { nombre: true } } },
    });
  }

  const albaran = await prisma.albaranVenta.findUnique({
    where: { id: documentoId },
    include: { lineas: { include: { articulo: true }, orderBy: { orden: 'asc' } } },
  });
  if (!albaran) throw new Error('Albarán no encontrado');

  const lineasData = albaran.lineas
    .filter(l => l.articuloId)
    .map(l => ({
      articuloId: l.articuloId!,
      descripcion: l.descripcion,
      cantidadPedida: l.cantidad,
      ubicacion: l.articulo?.observaciones?.match(/Ubic:\s*(\S+)/)?.[1] || null,
    }));

  if (lineasData.length === 0) throw new Error('No hay líneas con artículos');

  return prisma.ordenPicking.create({
    data: {
      numero,
      albaranId: documentoId,
      estado: 'PENDIENTE',
      asignadoAId: asignadoAId || null,
      prioridad: prioridad || 0,
      lineas: { create: lineasData },
    },
    include: { lineas: { include: { articulo: { select: { referencia: true, nombre: true } } } }, asignadoA: { select: { nombre: true } } },
  });
}

export async function getOrdenes(filters: {
  page?: number; limit?: number; estado?: string; asignadoAId?: string;
}) {
  const page = filters.page || 1;
  const limit = filters.limit || 25;
  const where: any = {};
  if (filters.estado) where.estado = filters.estado;
  if (filters.asignadoAId) where.asignadoAId = filters.asignadoAId;

  const [data, total] = await Promise.all([
    prisma.ordenPicking.findMany({
      where,
      include: {
        asignadoA: { select: { nombre: true } },
        _count: { select: { lineas: true } },
      },
      orderBy: [{ prioridad: 'desc' }, { createdAt: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.ordenPicking.count({ where }),
  ]);

  return { data, pagination: { page, total, pages: Math.ceil(total / limit) } };
}

export async function getOrden(id: string) {
  return prisma.ordenPicking.findUnique({
    where: { id },
    include: {
      asignadoA: { select: { id: true, nombre: true } },
      lineas: {
        include: { articulo: { select: { id: true, referencia: true, nombre: true, stockActual: true, imagen: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
}

export async function asignar(id: string, userId: string) {
  return prisma.ordenPicking.update({
    where: { id },
    data: { asignadoAId: userId },
    include: { asignadoA: { select: { nombre: true } } },
  });
}

export async function iniciarPicking(id: string) {
  const orden = await prisma.ordenPicking.findUnique({ where: { id } });
  if (!orden) throw new Error('Orden no encontrada');
  if (orden.estado !== 'PENDIENTE') throw new Error('Solo se puede iniciar una orden pendiente');

  return prisma.ordenPicking.update({
    where: { id },
    data: { estado: 'EN_PROCESO', fechaInicio: new Date() },
  });
}

export async function marcarLineaRecogida(lineaId: string, cantidadRecogida: number) {
  const linea = await prisma.lineaPicking.findUnique({ where: { id: lineaId } });
  if (!linea) throw new Error('Línea no encontrada');

  return prisma.lineaPicking.update({
    where: { id: lineaId },
    data: {
      cantidadRecogida,
      recogido: cantidadRecogida >= linea.cantidadPedida,
    },
  });
}

export async function completarPicking(id: string) {
  const orden = await prisma.ordenPicking.findUnique({
    where: { id },
    include: { lineas: true },
  });
  if (!orden) throw new Error('Orden no encontrada');
  if (orden.estado !== 'EN_PROCESO') throw new Error('Solo se puede completar una orden en proceso');

  const todasRecogidas = orden.lineas.every(l => l.recogido);
  const algunaRecogida = orden.lineas.some(l => l.recogido);

  const estado = todasRecogidas ? 'COMPLETADO' : algunaRecogida ? 'PARCIAL' : 'PENDIENTE';

  const updated = await prisma.ordenPicking.update({
    where: { id },
    data: { estado, fechaFin: new Date() },
  });

  logger.info(`[Picking] Orden ${orden.numero} completada: ${estado} (${orden.lineas.filter(l => l.recogido).length}/${orden.lineas.length} líneas)`);
  return updated;
}

export async function cancelarOrden(id: string) {
  const orden = await prisma.ordenPicking.findUnique({ where: { id } });
  if (!orden) throw new Error('Orden no encontrada');
  if (orden.estado === 'COMPLETADO') throw new Error('No se puede cancelar una orden completada');

  return prisma.ordenPicking.update({
    where: { id },
    data: { estado: 'CANCELADO' },
  });
}

export async function getStats() {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const [pendientes, enProceso, completadosHoy, totalHoy] = await Promise.all([
    prisma.ordenPicking.count({ where: { estado: 'PENDIENTE' } }),
    prisma.ordenPicking.count({ where: { estado: 'EN_PROCESO' } }),
    prisma.ordenPicking.count({ where: { estado: 'COMPLETADO', fechaFin: { gte: hoy } } }),
    prisma.ordenPicking.count({ where: { createdAt: { gte: hoy } } }),
  ]);

  return { pendientes, enProceso, completadosHoy, totalHoy };
}
