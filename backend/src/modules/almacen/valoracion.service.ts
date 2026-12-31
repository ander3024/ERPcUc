import { prisma } from '../../config/database';

export async function getValoracionStock(almacenId?: string, familiaId?: string) {
  const where: any = { activo: true, controlStock: true };
  if (familiaId) where.familiaId = familiaId;

  const articulos = await prisma.articulo.findMany({
    where,
    include: { familia: { select: { id: true, nombre: true, codigo: true } } },
    orderBy: { nombre: 'asc' },
  });

  const items = articulos.map(a => ({
    id: a.id,
    referencia: a.referencia,
    nombre: a.nombre,
    familia: a.familia?.nombre || 'Sin familia',
    familiaId: a.familiaId,
    stock: a.stockActual,
    precioCoste: a.precioCoste,
    costeMedio: a.costeMedio,
    valor: Math.round(a.stockActual * a.precioCoste * 100) / 100,
  }));

  const porFamilia: Record<string, { familia: string; totalArticulos: number; totalStock: number; totalValor: number }> = {};
  for (const item of items) {
    const key = item.familia;
    if (!porFamilia[key]) {
      porFamilia[key] = { familia: key, totalArticulos: 0, totalStock: 0, totalValor: 0 };
    }
    porFamilia[key].totalArticulos++;
    porFamilia[key].totalStock += item.stock;
    porFamilia[key].totalValor += item.valor;
  }

  const familias = Object.values(porFamilia)
    .map(f => ({ ...f, totalValor: Math.round(f.totalValor * 100) / 100 }))
    .sort((a, b) => b.totalValor - a.totalValor);

  const totalArticulos = items.length;
  const totalStock = items.reduce((s, i) => s + i.stock, 0);
  const totalValor = Math.round(items.reduce((s, i) => s + i.valor, 0) * 100) / 100;
  const topFamilia = familias.length > 0 ? familias[0] : null;

  return {
    items: items.sort((a, b) => b.valor - a.valor),
    familias,
    resumen: { totalArticulos, totalStock, totalValor, topFamilia },
  };
}

export async function getRotacionInventario() {
  const hace90Dias = new Date();
  hace90Dias.setDate(hace90Dias.getDate() - 90);

  const hace30Dias = new Date();
  hace30Dias.setDate(hace30Dias.getDate() - 30);

  const articulos = await prisma.articulo.findMany({
    where: { activo: true, controlStock: true, stockActual: { gt: 0 } },
    include: { familia: { select: { nombre: true } } },
  });

  const articuloIds = articulos.map(a => a.id);

  const ventas90d = await prisma.movimientoStock.groupBy({
    by: ['articuloId'],
    where: {
      articuloId: { in: articuloIds },
      tipo: 'SALIDA_VENTA',
      createdAt: { gte: hace90Dias },
    },
    _sum: { cantidad: true },
    _count: true,
  });

  const ventasMap = new Map<string, { totalVendido: number; numMovimientos: number }>();
  for (const v of ventas90d) {
    ventasMap.set(v.articuloId, {
      totalVendido: Math.abs(v._sum.cantidad || 0),
      numMovimientos: v._count,
    });
  }

  const ultimaVentaPorArticulo = await prisma.movimientoStock.findMany({
    where: {
      articuloId: { in: articuloIds },
      tipo: 'SALIDA_VENTA',
    },
    orderBy: { createdAt: 'desc' },
    distinct: ['articuloId'],
    select: { articuloId: true, createdAt: true },
  });

  const ultimaVentaMap = new Map<string, Date>();
  for (const uv of ultimaVentaPorArticulo) {
    ultimaVentaMap.set(uv.articuloId, uv.createdAt);
  }

  const stockMuerto: any[] = [];
  const lentos: any[] = [];
  const normales: any[] = [];

  for (const a of articulos) {
    const ventas = ventasMap.get(a.id);
    const ultimaVenta = ultimaVentaMap.get(a.id);
    const totalVendido = ventas?.totalVendido || 0;
    const valorStock = Math.round(a.stockActual * a.precioCoste * 100) / 100;
    const indiceRotacion = a.stockActual > 0 ? Math.round((totalVendido / a.stockActual) * 100) / 100 : 0;

    const item = {
      id: a.id,
      referencia: a.referencia,
      nombre: a.nombre,
      familia: a.familia?.nombre || 'Sin familia',
      stock: a.stockActual,
      precioCoste: a.precioCoste,
      valorStock,
      vendido90d: totalVendido,
      movimientos90d: ventas?.numMovimientos || 0,
      ultimaVenta: ultimaVenta || null,
      indiceRotacion,
    };

    if (!ultimaVenta || ultimaVenta < hace90Dias) {
      stockMuerto.push(item);
    } else if (ultimaVenta < hace30Dias || indiceRotacion < 0.5) {
      lentos.push(item);
    } else {
      normales.push(item);
    }
  }

  const valorMuerto = Math.round(stockMuerto.reduce((s, i) => s + i.valorStock, 0) * 100) / 100;
  const valorLento = Math.round(lentos.reduce((s, i) => s + i.valorStock, 0) * 100) / 100;
  const valorTotal = Math.round(articulos.reduce((s, a) => s + a.stockActual * a.precioCoste, 0) * 100) / 100;

  return {
    stockMuerto: stockMuerto.sort((a, b) => b.valorStock - a.valorStock),
    lentos: lentos.sort((a, b) => b.valorStock - a.valorStock),
    normales: normales.sort((a, b) => b.indiceRotacion - a.indiceRotacion),
    resumen: {
      totalArticulosConStock: articulos.length,
      articulosMuertos: stockMuerto.length,
      articulosLentos: lentos.length,
      articulosNormales: normales.length,
      valorMuerto,
      valorLento,
      valorTotal,
      pctMuerto: valorTotal > 0 ? Math.round((valorMuerto / valorTotal) * 10000) / 100 : 0,
    },
  };
}

export async function getMovimientosArticulo(articuloId: string, page = 1, limit = 50) {
  const skip = (page - 1) * limit;

  const articulo = await prisma.articulo.findUnique({
    where: { id: articuloId },
    include: { familia: { select: { nombre: true } } },
  });

  if (!articulo) return null;

  const [movimientos, total] = await Promise.all([
    prisma.movimientoStock.findMany({
      where: { articuloId },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.movimientoStock.count({ where: { articuloId } }),
  ]);

  const entradas = await prisma.movimientoStock.aggregate({
    where: { articuloId, cantidad: { gt: 0 } },
    _sum: { cantidad: true },
    _count: true,
  });

  const salidas = await prisma.movimientoStock.aggregate({
    where: { articuloId, cantidad: { lt: 0 } },
    _sum: { cantidad: true },
    _count: true,
  });

  return {
    articulo: {
      id: articulo.id,
      referencia: articulo.referencia,
      nombre: articulo.nombre,
      familia: articulo.familia?.nombre || 'Sin familia',
      stockActual: articulo.stockActual,
      precioCoste: articulo.precioCoste,
      valorActual: Math.round(articulo.stockActual * articulo.precioCoste * 100) / 100,
    },
    movimientos,
    total,
    totalPages: Math.ceil(total / limit),
    resumen: {
      totalEntradas: entradas._sum.cantidad || 0,
      numEntradas: entradas._count,
      totalSalidas: Math.abs(salidas._sum.cantidad || 0),
      numSalidas: salidas._count,
    },
  };
}
