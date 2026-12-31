import { prisma } from '../../config/database';

interface MovBancario {
  fecha: string;
  concepto: string;
  importe: number;
  referencia?: string;
}

export async function importarMovimientos(cuentaBancariaId: string, movimientos: MovBancario[]) {
  const created = [];
  for (const m of movimientos) {
    const exists = await prisma.movimientoBancario.findFirst({
      where: { cuentaBancariaId, fecha: new Date(m.fecha), importe: m.importe, concepto: m.concepto },
    });
    if (exists) continue;
    const mov = await prisma.movimientoBancario.create({
      data: {
        cuentaBancariaId,
        fecha: new Date(m.fecha),
        concepto: m.concepto,
        importe: m.importe,
        referencia: m.referencia,
        tipo: m.importe >= 0 ? 'INGRESO' : 'GASTO',
      },
    });
    created.push(mov);
  }
  return { importados: created.length, duplicados: movimientos.length - created.length };
}

export async function getMovimientosPendientes(cuentaBancariaId: string, page = 1, limit = 50) {
  const where: any = { cuentaBancariaId, conciliado: false };
  const [movimientos, total] = await Promise.all([
    prisma.movimientoBancario.findMany({
      where,
      orderBy: { fecha: 'desc' },
      take: limit,
      skip: (page - 1) * limit,
    }),
    prisma.movimientoBancario.count({ where }),
  ]);
  return { movimientos, total, paginas: Math.ceil(total / limit) };
}

export async function getResumenConciliacion(cuentaBancariaId: string) {
  const [pendientes, conciliados, cuenta] = await Promise.all([
    prisma.movimientoBancario.count({ where: { cuentaBancariaId, conciliado: false } }),
    prisma.movimientoBancario.count({ where: { cuentaBancariaId, conciliado: true } }),
    prisma.cuentaBancaria.findUnique({ where: { id: cuentaBancariaId } }),
  ]);

  const sumPendientes = await prisma.movimientoBancario.aggregate({
    where: { cuentaBancariaId, conciliado: false },
    _sum: { importe: true },
  });

  return {
    cuenta,
    pendientes,
    conciliados,
    total: pendientes + conciliados,
    porcentaje: pendientes + conciliados > 0 ? Math.round((conciliados / (pendientes + conciliados)) * 100) : 100,
    importePendiente: sumPendientes._sum.importe || 0,
  };
}

export async function autoConciliar(cuentaBancariaId: string) {
  const pendientes = await prisma.movimientoBancario.findMany({
    where: { cuentaBancariaId, conciliado: false },
  });

  let conciliados = 0;

  for (const mov of pendientes) {
    // Try to match positive movements with cobros
    if (mov.importe > 0) {
      const cobro = await prisma.cobro.findFirst({
        where: {
          importe: { gte: mov.importe - 0.01, lte: mov.importe + 0.01 },
          fecha: { gte: new Date(mov.fecha.getTime() - 3 * 86400000), lte: new Date(mov.fecha.getTime() + 3 * 86400000) },
        },
        include: { factura: { select: { numero: true } } },
      });
      if (cobro) {
        await prisma.movimientoBancario.update({
          where: { id: mov.id },
          data: { conciliado: true, cobroId: cobro.id, referencia: cobro.factura?.numero ? String(cobro.factura.numero) : mov.referencia },
        });
        conciliados++;
        continue;
      }
    }

    // Try to match negative movements with pagos
    if (mov.importe < 0) {
      const pago = await prisma.pago.findFirst({
        where: {
          importe: { gte: Math.abs(mov.importe) - 0.01, lte: Math.abs(mov.importe) + 0.01 },
          fecha: { gte: new Date(mov.fecha.getTime() - 3 * 86400000), lte: new Date(mov.fecha.getTime() + 3 * 86400000) },
        },
      });
      if (pago) {
        await prisma.movimientoBancario.update({
          where: { id: mov.id },
          data: { conciliado: true, pagoId: pago.id },
        });
        conciliados++;
        continue;
      }
    }

    // Try to match by invoice amount with matching date range
    if (mov.importe > 0) {
      const factura = await prisma.factura.findFirst({
        where: {
          total: { gte: mov.importe - 0.01, lte: mov.importe + 0.01 },
          fecha: { gte: new Date(mov.fecha.getTime() - 7 * 86400000), lte: new Date(mov.fecha.getTime() + 7 * 86400000) },
        },
      });
      if (factura) {
        await prisma.movimientoBancario.update({
          where: { id: mov.id },
          data: { conciliado: true, facturaId: factura.id },
        });
        conciliados++;
      }
    }
  }

  return { conciliados, restantes: pendientes.length - conciliados };
}

export async function conciliarManual(movimientoId: string, data: { facturaId?: string; facturaCompraId?: string; cobroId?: string; pagoId?: string }) {
  return prisma.movimientoBancario.update({
    where: { id: movimientoId },
    data: { conciliado: true, ...data },
  });
}

export async function desconciliar(movimientoId: string) {
  return prisma.movimientoBancario.update({
    where: { id: movimientoId },
    data: { conciliado: false, facturaId: null, facturaCompraId: null, cobroId: null, pagoId: null },
  });
}

export async function getSugerencias(movimientoId: string) {
  const mov = await prisma.movimientoBancario.findUnique({ where: { id: movimientoId } });
  if (!mov) throw new Error('Movimiento no encontrado');

  const rango = 5;
  const margen = Math.abs(mov.importe) * 0.02;

  if (mov.importe > 0) {
    const facturas = await prisma.factura.findMany({
      where: {
        total: { gte: mov.importe - margen, lte: mov.importe + margen },
        fecha: { gte: new Date(mov.fecha.getTime() - rango * 86400000), lte: new Date(mov.fecha.getTime() + rango * 86400000) },
      },
      include: { cliente: { select: { nombre: true } } },
      take: 5,
    });
    return { tipo: 'cobro', facturas, pagos: [] };
  } else {
    const facturasCompra = await prisma.facturaCompra.findMany({
      where: {
        total: { gte: Math.abs(mov.importe) - margen, lte: Math.abs(mov.importe) + margen },
        fecha: { gte: new Date(mov.fecha.getTime() - rango * 86400000), lte: new Date(mov.fecha.getTime() + rango * 86400000) },
      },
      include: { proveedor: { select: { nombre: true } } },
      take: 5,
    });
    return { tipo: 'pago', facturas: [], pagos: facturasCompra };
  }
}
