import { prisma } from '../../config/database';

export async function calcularPrecio(articuloId: string, clienteId: string | null, cantidad: number, fecha?: Date) {
  const ahora = fecha || new Date();
  const articulo = await prisma.articulo.findUnique({ where: { id: articuloId }, include: { familia: true } });
  if (!articulo) return null;

  const cliente = clienteId ? await prisma.cliente.findUnique({ where: { id: clienteId } }) : null;

  const reglas = await prisma.reglaPrecio.findMany({
    where: {
      activa: true,
      OR: [
        { fechaInicio: null },
        { fechaInicio: { lte: ahora } },
      ],
    },
    orderBy: { prioridad: 'desc' },
  });

  const reglasValidas = reglas.filter(r => {
    if (r.fechaFin && r.fechaFin < ahora) return false;
    if (r.cantidadMinima > 0 && cantidad < r.cantidadMinima) return false;
    if (r.articuloId && r.articuloId !== articuloId) return false;
    if (r.familiaId && r.familiaId !== articulo.familiaId) return false;
    if (r.clienteId && r.clienteId !== clienteId) return false;
    if (r.grupoCliente && (!cliente || r.grupoCliente !== cliente.grupoClienteId)) return false;
    return true;
  });

  let precioBase = articulo.precioVenta;
  let descuentoTotal = 0;
  let reglasAplicadas: Array<{ nombre: string; tipo: string; valor: number; resultado: number }> = [];

  for (const regla of reglasValidas) {
    if (regla.tipo === 'PRECIO_FIJO') {
      precioBase = regla.valor;
      reglasAplicadas.push({ nombre: regla.nombre, tipo: regla.tipo, valor: regla.valor, resultado: precioBase });
      break;
    } else if (regla.tipo === 'DESCUENTO_PORCENTAJE') {
      descuentoTotal += regla.valor;
      reglasAplicadas.push({ nombre: regla.nombre, tipo: regla.tipo, valor: regla.valor, resultado: regla.valor });
    } else if (regla.tipo === 'DESCUENTO_FIJO') {
      precioBase -= regla.valor;
      reglasAplicadas.push({ nombre: regla.nombre, tipo: regla.tipo, valor: regla.valor, resultado: regla.valor });
    } else if (regla.tipo === 'RAPPEL') {
      descuentoTotal += regla.valor;
      reglasAplicadas.push({ nombre: regla.nombre, tipo: regla.tipo, valor: regla.valor, resultado: regla.valor });
    }
  }

  const precioFinal = Math.max(0, Math.round((precioBase * (1 - descuentoTotal / 100)) * 100) / 100);

  return {
    articuloId,
    referencia: articulo.referencia,
    nombre: articulo.nombre,
    precioBase: articulo.precioVenta,
    precioFinal,
    descuentoTotal,
    cantidad,
    totalLinea: Math.round(precioFinal * cantidad * 100) / 100,
    reglasAplicadas,
  };
}

export async function validarPromocion(codigo: string) {
  const promo = await prisma.promocion.findUnique({ where: { codigo } });
  if (!promo) return { valida: false, error: 'Código no encontrado' };
  if (!promo.activa) return { valida: false, error: 'Promoción inactiva' };
  const ahora = new Date();
  if (promo.fechaInicio > ahora) return { valida: false, error: 'Promoción aún no ha comenzado' };
  if (promo.fechaFin < ahora) return { valida: false, error: 'Promoción expirada' };
  if (promo.usosMaximos && promo.usosActuales >= promo.usosMaximos) return { valida: false, error: 'Usos máximos alcanzados' };
  return { valida: true, promocion: promo };
}

export async function calcularRappelCliente(clienteId: string, periodo?: string) {
  const configs = await prisma.rappelConfig.findMany({
    where: {
      activo: true,
      OR: [
        { clienteId },
        { grupoCliente: { not: null } },
      ],
    },
    include: { tramos: { orderBy: { importeDesde: 'asc' } } },
  });

  const ahora = new Date();
  let fechaInicio: Date;
  const periodoActual = periodo || 'TRIMESTRAL';

  if (periodoActual === 'MENSUAL') {
    fechaInicio = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
  } else if (periodoActual === 'TRIMESTRAL') {
    const trimestre = Math.floor(ahora.getMonth() / 3) * 3;
    fechaInicio = new Date(ahora.getFullYear(), trimestre, 1);
  } else {
    fechaInicio = new Date(ahora.getFullYear(), 0, 1);
  }

  const facturas = await prisma.factura.aggregate({
    where: { clienteId, fecha: { gte: fechaInicio }, estado: { not: 'ANULADA' } },
    _sum: { total: true },
  });

  const totalPeriodo = facturas._sum.total || 0;

  return configs.map(config => {
    let tramoAplicable = null;
    let porcentaje = 0;
    for (const tramo of config.tramos) {
      if (totalPeriodo >= tramo.importeDesde) {
        tramoAplicable = tramo;
        porcentaje = tramo.porcentaje;
      }
    }
    const importeRappel = Math.round(totalPeriodo * porcentaje / 100 * 100) / 100;
    return {
      configId: config.id,
      nombre: config.nombre,
      periodo: config.periodo,
      totalPeriodo,
      tramoActual: tramoAplicable,
      porcentaje,
      importeRappel,
      tramos: config.tramos,
    };
  });
}
