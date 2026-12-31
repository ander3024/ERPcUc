import { prisma } from '../../config/database';

interface LotesFilter {
  articuloId?: string;
  almacenId?: string;
  estado?: string;
  caducidad?: string;
  search?: string;
  page?: number;
  limit?: number;
}

export async function getLotes(filters: LotesFilter) {
  const page = filters.page || 1;
  const limit = filters.limit || 30;
  const skip = (page - 1) * limit;

  const where: any = {};

  if (filters.articuloId) where.articuloId = filters.articuloId;
  if (filters.almacenId) where.almacenId = filters.almacenId;
  if (filters.estado) where.estado = filters.estado;

  if (filters.caducidad === 'proximos') {
    const now = new Date();
    const limit30 = new Date();
    limit30.setDate(limit30.getDate() + 30);
    where.fechaCaducidad = { gte: now, lte: limit30 };
  }

  if (filters.search) {
    where.OR = [
      { numeroLote: { contains: filters.search, mode: 'insensitive' } },
      { proveedor: { contains: filters.search, mode: 'insensitive' } },
      { articulo: { nombre: { contains: filters.search, mode: 'insensitive' } } },
      { articulo: { referencia: { contains: filters.search, mode: 'insensitive' } } },
    ];
  }

  const [data, total] = await Promise.all([
    prisma.loteArticulo.findMany({
      where,
      include: {
        articulo: { select: { id: true, referencia: true, nombre: true, precioCoste: true } },
        almacen: { select: { id: true, codigo: true, nombre: true } },
        _count: { select: { movimientos: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.loteArticulo.count({ where }),
  ]);

  return { data, total, page, totalPages: Math.ceil(total / limit) };
}

export async function getLote(id: string) {
  const lote = await prisma.loteArticulo.findUnique({
    where: { id },
    include: {
      articulo: { select: { id: true, referencia: true, nombre: true, precioCoste: true, precioVenta: true } },
      almacen: { select: { id: true, codigo: true, nombre: true } },
      movimientos: { orderBy: { createdAt: 'desc' } },
    },
  });
  if (!lote) throw new Error('Lote no encontrado');
  return lote;
}

export async function createLote(data: {
  articuloId: string;
  numeroLote: string;
  fechaFabricacion?: string;
  fechaCaducidad?: string;
  proveedor?: string;
  cantidad: number;
  almacenId?: string;
  observaciones?: string;
}) {
  const lote = await prisma.loteArticulo.create({
    data: {
      articuloId: data.articuloId,
      numeroLote: data.numeroLote,
      fechaFabricacion: data.fechaFabricacion ? new Date(data.fechaFabricacion) : null,
      fechaCaducidad: data.fechaCaducidad ? new Date(data.fechaCaducidad) : null,
      proveedor: data.proveedor || null,
      cantidad: data.cantidad,
      cantidadInicial: data.cantidad,
      almacenId: data.almacenId || null,
      observaciones: data.observaciones || null,
      estado: 'ACTIVO',
      movimientos: {
        create: {
          tipo: 'ENTRADA',
          cantidad: data.cantidad,
          observaciones: 'Entrada inicial del lote',
        },
      },
    },
    include: {
      articulo: { select: { id: true, referencia: true, nombre: true } },
      almacen: { select: { id: true, codigo: true, nombre: true } },
      movimientos: true,
    },
  });
  return lote;
}

export async function updateLote(id: string, data: {
  fechaFabricacion?: string;
  fechaCaducidad?: string;
  proveedor?: string;
  almacenId?: string;
  estado?: string;
  observaciones?: string;
}) {
  const updateData: any = {};
  if (data.fechaFabricacion !== undefined) updateData.fechaFabricacion = data.fechaFabricacion ? new Date(data.fechaFabricacion) : null;
  if (data.fechaCaducidad !== undefined) updateData.fechaCaducidad = data.fechaCaducidad ? new Date(data.fechaCaducidad) : null;
  if (data.proveedor !== undefined) updateData.proveedor = data.proveedor;
  if (data.almacenId !== undefined) updateData.almacenId = data.almacenId || null;
  if (data.estado !== undefined) updateData.estado = data.estado;
  if (data.observaciones !== undefined) updateData.observaciones = data.observaciones;

  const lote = await prisma.loteArticulo.update({
    where: { id },
    data: updateData,
    include: {
      articulo: { select: { id: true, referencia: true, nombre: true } },
      almacen: { select: { id: true, codigo: true, nombre: true } },
    },
  });
  return lote;
}

export async function registrarMovimiento(
  loteId: string,
  tipo: string,
  cantidad: number,
  docInfo?: { documentoTipo?: string; documentoId?: string; documentoNumero?: string; observaciones?: string }
) {
  const lote = await prisma.loteArticulo.findUnique({ where: { id: loteId } });
  if (!lote) throw new Error('Lote no encontrado');

  let nuevaCantidad = lote.cantidad;
  if (tipo === 'ENTRADA') {
    nuevaCantidad += cantidad;
  } else if (tipo === 'SALIDA') {
    if (cantidad > lote.cantidad) throw new Error('Cantidad insuficiente en el lote');
    nuevaCantidad -= cantidad;
  } else if (tipo === 'AJUSTE') {
    nuevaCantidad = cantidad;
  } else if (tipo === 'TRASPASO') {
    if (cantidad > lote.cantidad) throw new Error('Cantidad insuficiente para traspaso');
    nuevaCantidad -= cantidad;
  }

  const nuevoEstado = nuevaCantidad <= 0 ? 'AGOTADO' : 'ACTIVO';

  const [movimiento] = await prisma.$transaction([
    prisma.movimientoLote.create({
      data: {
        loteId,
        tipo: tipo as any,
        cantidad,
        documentoTipo: docInfo?.documentoTipo || null,
        documentoId: docInfo?.documentoId || null,
        documentoNumero: docInfo?.documentoNumero || null,
        observaciones: docInfo?.observaciones || null,
      },
    }),
    prisma.loteArticulo.update({
      where: { id: loteId },
      data: {
        cantidad: nuevaCantidad < 0 ? 0 : nuevaCantidad,
        estado: nuevoEstado as any,
      },
    }),
  ]);

  return movimiento;
}

export async function getLotesCaducidad(dias: number) {
  const ahora = new Date();
  const limite = new Date();
  limite.setDate(limite.getDate() + dias);

  const lotes = await prisma.loteArticulo.findMany({
    where: {
      estado: 'ACTIVO',
      fechaCaducidad: { lte: limite },
    },
    include: {
      articulo: { select: { id: true, referencia: true, nombre: true } },
      almacen: { select: { id: true, codigo: true, nombre: true } },
    },
    orderBy: { fechaCaducidad: 'asc' },
  });

  const expirados = lotes.filter(l => l.fechaCaducidad && l.fechaCaducidad <= ahora);
  const proximos = lotes.filter(l => l.fechaCaducidad && l.fechaCaducidad > ahora);

  return { expirados, proximos, total: lotes.length };
}

export async function getResumenLotes() {
  const [activos, agotados, totalLotes] = await Promise.all([
    prisma.loteArticulo.count({ where: { estado: 'ACTIVO' } }),
    prisma.loteArticulo.count({ where: { estado: 'AGOTADO' } }),
    prisma.loteArticulo.count(),
  ]);

  const ahora = new Date();
  const en30dias = new Date();
  en30dias.setDate(en30dias.getDate() + 30);

  const proximosCaducar = await prisma.loteArticulo.count({
    where: {
      estado: 'ACTIVO',
      fechaCaducidad: { gt: ahora, lte: en30dias },
    },
  });

  const caducados = await prisma.loteArticulo.count({
    where: {
      estado: 'ACTIVO',
      fechaCaducidad: { lte: ahora },
    },
  });

  const lotesActivos = await prisma.loteArticulo.findMany({
    where: { estado: 'ACTIVO' },
    include: { articulo: { select: { precioCoste: true } } },
  });
  const valorTotal = lotesActivos.reduce((sum, l) => sum + l.cantidad * (l.articulo.precioCoste || 0), 0);

  return { activos, agotados, totalLotes, proximosCaducar, caducados, valorTotal };
}
