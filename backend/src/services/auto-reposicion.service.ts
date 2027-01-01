import { prisma } from '../config/database';
import { logger } from '../utils/logger';

interface SugerenciaReposicion {
  articuloId: string;
  referencia: string;
  nombre: string;
  stockActual: number;
  stockMinimo: number;
  stockMaximo: number | null;
  cantidadSugerida: number;
  proveedorId: string | null;
  proveedorNombre: string | null;
  precioCoste: number;
  importeEstimado: number;
  familia: string | null;
  unidadMedida: string;
  tipoIva: number;
}

export async function getSugerenciasReposicion(): Promise<SugerenciaReposicion[]> {
  const articulos = await prisma.articulo.findMany({
    where: { controlStock: true, activo: true },
    include: {
      proveedorHabitual: { select: { id: true, nombre: true } },
      familia: { select: { nombre: true } },
    },
    orderBy: { stockActual: 'asc' },
  });

  const bajoMinimo = articulos.filter(a => a.stockMinimo > 0 && a.stockActual <= a.stockMinimo);

  return bajoMinimo.map(a => {
    const techo = a.stockMaximo || a.stockMinimo * 2;
    const cantidadSugerida = Math.max(Math.ceil(techo - a.stockActual), 1);
    const precioCoste = Number(a.precioCoste || 0);
    return {
      articuloId: a.id,
      referencia: a.referencia || '',
      nombre: a.nombre,
      stockActual: a.stockActual,
      stockMinimo: a.stockMinimo,
      stockMaximo: a.stockMaximo,
      cantidadSugerida,
      proveedorId: a.proveedorHabitualId,
      proveedorNombre: a.proveedorHabitual?.nombre || null,
      precioCoste,
      importeEstimado: Math.round(cantidadSugerida * precioCoste * 100) / 100,
      familia: a.familia?.nombre || null,
      unidadMedida: a.unidadMedida || 'ud',
      tipoIva: Number(a.tipoIva || 21),
    };
  });
}

export async function generarPedidoCompra(
  items: Array<{ articuloId: string; cantidad: number }>,
  proveedorId: string,
  userId: string
): Promise<any> {
  const year = new Date().getFullYear();
  const ultimo = await prisma.pedidoCompra.findFirst({
    orderBy: { numero: 'desc' },
    where: { numero: { startsWith: `PC${year}` } },
  });
  const n = ultimo ? parseInt(ultimo.numero.replace(/\D/g, '').slice(-5)) + 1 : 1;
  const numero = `PC${year}-${String(n).padStart(5, '0')}`;

  const articulos = await prisma.articulo.findMany({
    where: { id: { in: items.map(i => i.articuloId) } },
  });
  const artMap = new Map(articulos.map(a => [a.id, a]));

  let baseImponible = 0;
  let totalIva = 0;
  const lineas: any[] = [];

  items.forEach((item, idx) => {
    const art = artMap.get(item.articuloId);
    if (!art) return;
    const precio = Number(art.precioCoste || 0);
    const base = Math.round(item.cantidad * precio * 100) / 100;
    const tipoIva = Number(art.tipoIva || 21);
    const iva = Math.round(base * tipoIva / 100 * 100) / 100;
    baseImponible += base;
    totalIva += iva;
    lineas.push({
      orden: idx + 1,
      articuloId: art.id,
      referencia: art.referencia || '',
      descripcion: art.nombre,
      cantidad: item.cantidad,
      precioUnitario: precio,
      tipoIva,
      baseLinea: base,
      ivaLinea: iva,
      totalLinea: Math.round((base + iva) * 100) / 100,
      descuento: 0,
      descuento2: 0,
      descuento3: 0,
    });
  });

  const pedido = await prisma.pedidoCompra.create({
    data: {
      numero,
      proveedorId,
      creadorId: userId,
      baseImponible: Math.round(baseImponible * 100) / 100,
      totalIva: Math.round(totalIva * 100) / 100,
      total: Math.round((baseImponible + totalIva) * 100) / 100,
      observaciones: 'Generado automáticamente por reposición de stock',
      lineas: { create: lineas },
    },
    include: { lineas: true, proveedor: { select: { nombre: true } } },
  });

  logger.info(`[Auto-reposición] Pedido compra ${numero} creado: ${lineas.length} líneas, ${pedido.total} €`);
  return pedido;
}

export async function checkStockMinimos(): Promise<{ alertas: number; articulos: string[] }> {
  const sugerencias = await getSugerenciasReposicion();
  if (sugerencias.length === 0) return { alertas: 0, articulos: [] };

  const criticos = sugerencias.filter(s => s.stockActual <= 0);
  const bajos = sugerencias.filter(s => s.stockActual > 0);

  const admins = await prisma.usuario.findMany({
    where: { rol: { in: ['SUPERADMIN', 'ADMIN', 'ALMACEN'] }, activo: true },
    select: { id: true },
  });

  for (const admin of admins) {
    if (criticos.length > 0) {
      await prisma.notificacion.create({
        data: {
          usuarioId: admin.id,
          tipo: 'alerta',
          titulo: `⚠️ ${criticos.length} artículos sin stock`,
          mensaje: criticos.slice(0, 5).map(s => s.nombre).join(', ') + (criticos.length > 5 ? `... y ${criticos.length - 5} más` : ''),
          enlace: '/almacen/reposicion',
        },
      }).catch(() => {});
    }
    if (bajos.length > 0) {
      await prisma.notificacion.create({
        data: {
          usuarioId: admin.id,
          tipo: 'info',
          titulo: `📦 ${bajos.length} artículos bajo mínimo`,
          mensaje: bajos.slice(0, 5).map(s => `${s.nombre} (${s.stockActual}/${s.stockMinimo})`).join(', '),
          enlace: '/almacen/reposicion',
        },
      }).catch(() => {});
    }
  }

  logger.info(`[Auto-reposición] Check: ${criticos.length} sin stock, ${bajos.length} bajo mínimo`);
  return {
    alertas: sugerencias.length,
    articulos: sugerencias.map(s => s.nombre),
  };
}
