import { prisma } from '../../config/database';

export async function getAlmacenes() {
  return prisma.almacen.findMany({
    where: { activo: true },
    include: { responsable: { select: { nombre: true, apellidos: true } } },
    orderBy: { nombre: 'asc' },
  });
}

export async function createAlmacen(data: { codigo: string; nombre: string; direccion?: string; responsableId?: string; principal?: boolean }) {
  if (data.principal) {
    await prisma.almacen.updateMany({ where: { principal: true }, data: { principal: false } });
  }
  return prisma.almacen.create({ data });
}

export async function getTraspasos(filtros?: { estado?: string; search?: string }) {
  const where: any = {};
  if (filtros?.estado) where.estado = filtros.estado;
  if (filtros?.search) {
    where.OR = [
      { numero: { contains: filtros.search, mode: 'insensitive' } },
      { almacenOrigen: { nombre: { contains: filtros.search, mode: 'insensitive' } } },
      { almacenDestino: { nombre: { contains: filtros.search, mode: 'insensitive' } } },
    ];
  }
  return prisma.traspasoStock.findMany({
    where,
    include: {
      almacenOrigen: { select: { codigo: true, nombre: true } },
      almacenDestino: { select: { codigo: true, nombre: true } },
      creadoPor: { select: { nombre: true } },
      lineas: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
}

export async function getTraspaso(id: string) {
  return prisma.traspasoStock.findUnique({
    where: { id },
    include: {
      almacenOrigen: true,
      almacenDestino: true,
      creadoPor: { select: { nombre: true, apellidos: true } },
      lineas: true,
    },
  });
}

async function generarNumero(): Promise<string> {
  const hoy = new Date();
  const prefix = `TR-${hoy.getFullYear()}${String(hoy.getMonth() + 1).padStart(2, '0')}${String(hoy.getDate()).padStart(2, '0')}`;
  const count = await prisma.traspasoStock.count({
    where: { numero: { startsWith: prefix } },
  });
  return `${prefix}-${String(count + 1).padStart(3, '0')}`;
}

export async function createTraspaso(
  data: { almacenOrigenId: string; almacenDestinoId: string; observaciones?: string; lineas: { articuloId: string; cantidad: number }[] },
  userId: string
) {
  if (data.almacenOrigenId === data.almacenDestinoId) throw new Error('Origen y destino deben ser diferentes');
  if (!data.lineas.length) throw new Error('Debe incluir al menos una línea');

  const numero = await generarNumero();
  return prisma.traspasoStock.create({
    data: {
      numero,
      almacenOrigenId: data.almacenOrigenId,
      almacenDestinoId: data.almacenDestinoId,
      observaciones: data.observaciones,
      creadoPorId: userId,
      lineas: { create: data.lineas.map(l => ({ articuloId: l.articuloId, cantidad: l.cantidad })) },
    },
    include: { lineas: true, almacenOrigen: true, almacenDestino: true },
  });
}

export async function enviarTraspaso(id: string) {
  const traspaso = await prisma.traspasoStock.findUnique({ where: { id }, include: { lineas: true } });
  if (!traspaso) throw new Error('Traspaso no encontrado');
  if (traspaso.estado !== 'PENDIENTE') throw new Error('Solo se pueden enviar traspasos pendientes');

  return prisma.traspasoStock.update({
    where: { id },
    data: { estado: 'EN_TRANSITO', fecha: new Date() },
    include: { lineas: true, almacenOrigen: true, almacenDestino: true },
  });
}

export async function recibirTraspaso(id: string, lineasRecibidas: { lineaId: string; cantidadRecibida: number }[]) {
  const traspaso = await prisma.traspasoStock.findUnique({ where: { id }, include: { lineas: true } });
  if (!traspaso) throw new Error('Traspaso no encontrado');
  if (!['EN_TRANSITO', 'RECIBIDO_PARCIAL'].includes(traspaso.estado)) throw new Error('El traspaso no está en tránsito');

  return prisma.$transaction(async (tx) => {
    for (const lr of lineasRecibidas) {
      const linea = traspaso.lineas.find(l => l.id === lr.lineaId);
      if (!linea) continue;

      const recibida = Math.min(lr.cantidadRecibida, linea.cantidad);
      await tx.lineaTraspaso.update({
        where: { id: lr.lineaId },
        data: { cantidadRecibida: recibida },
      });

      if (recibida > 0) {
        const articulo = await tx.articulo.findUnique({ where: { id: linea.articuloId } });
        if (!articulo) continue;

        const nuevoStock = articulo.stockActual + recibida;
        await tx.articulo.update({
          where: { id: linea.articuloId },
          data: { stockActual: nuevoStock },
        });

        await tx.movimientoStock.create({
          data: {
            articuloId: linea.articuloId,
            tipo: 'TRASPASO',
            cantidad: recibida,
            cantidadAntes: articulo.stockActual,
            cantidadDespues: nuevoStock,
            concepto: `Traspaso ${traspaso.numero}`,
            referencia: traspaso.numero,
          },
        });
      }
    }

    const lineasActualizadas = await tx.lineaTraspaso.findMany({ where: { traspasoId: id } });
    const todasCompletas = lineasActualizadas.every(l => l.cantidadRecibida >= l.cantidad);
    const algunaRecibida = lineasActualizadas.some(l => l.cantidadRecibida > 0);

    const nuevoEstado = todasCompletas ? 'COMPLETADO' : algunaRecibida ? 'RECIBIDO_PARCIAL' : 'EN_TRANSITO';

    return tx.traspasoStock.update({
      where: { id },
      data: { estado: nuevoEstado },
      include: { lineas: true, almacenOrigen: true, almacenDestino: true },
    });
  });
}
