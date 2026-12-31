import { Router, Response } from 'express';
import { prisma } from '../../config/database';
import { AuthRequest } from '../../middleware/auth';

const router = Router();

router.get('/kpis', async (req: AuthRequest, res: Response) => {
  try {
    const ejercicio = req.query.ejercicio ? parseInt(req.query.ejercicio as string) : undefined;
    const hoy = new Date();
    const baseYear = ejercicio || hoy.getFullYear();
    const inicioMes = ejercicio ? new Date(baseYear, 0, 1) : new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    const inicioMesAnterior = ejercicio ? new Date(baseYear - 1, 0, 1) : new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
    const finMesAnterior = ejercicio ? new Date(baseYear, 0, 0) : new Date(hoy.getFullYear(), hoy.getMonth(), 0);
    const ejercicioFilter = ejercicio ? { fecha: { gte: new Date(baseYear, 0, 1), lt: new Date(baseYear + 1, 0, 1) } } : {};

    const [
      ventasMes,
      ventasMesAnterior,
      facturasPendientes,
      nuevosClientes,
      totalClientes,
      pagosProveedoresAgg,
      facturasVencidasAgg,
    ] = await Promise.all([
      prisma.factura.aggregate({
        where: { fecha: { gte: inicioMes }, estado: { not: 'ANULADA' } },
        _sum: { total: true },
      }),
      prisma.factura.aggregate({
        where: { fecha: { gte: inicioMesAnterior, lte: finMesAnterior }, estado: { not: 'ANULADA' } },
        _sum: { total: true },
      }),
      prisma.factura.aggregate({
        where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
        _sum: { total: true, totalPagado: true },
        _count: true,
      }),
      prisma.cliente.count({ where: { createdAt: { gte: inicioMes } } }),
      prisma.cliente.count({ where: { activo: true } }),
      // Pagos a proveedores pendientes: facturas de compra no pagadas
      prisma.facturaCompra.aggregate({
        where: { estado: { notIn: ['COBRADA', 'ANULADA'] } },
        _sum: { total: true, totalPagado: true },
        _count: true,
      }),
      // Facturas de venta vencidas sin cobrar
      prisma.factura.aggregate({
        where: {
          estado: 'VENCIDA',
        },
        _sum: { total: true, totalPagado: true },
        _count: true,
      }),
    ]);

    const ventasMesVal = ventasMes._sum.total || 0;
    const ventasMesAntVal = ventasMesAnterior._sum.total || 0;
    const varVentas = ventasMesAntVal > 0 ? ((ventasMesVal - ventasMesAntVal) / ventasMesAntVal) * 100 : 0;

    res.json({
      ventasMes: { valor: ventasMesVal, variacion: varVentas, anterior: ventasMesAntVal },
      cobros: {
        pendiente: (facturasPendientes._sum.total || 0) - (facturasPendientes._sum.totalPagado || 0),
        numFacturas: facturasPendientes._count,
      },
      clientes: { total: totalClientes, nuevos: nuevosClientes },
      pagosProveedores: {
        pendiente: (pagosProveedoresAgg._sum.total || 0) - (pagosProveedoresAgg._sum.totalPagado || 0),
        numFacturas: pagosProveedoresAgg._count,
      },
      facturasVencidas: {
        count: facturasVencidasAgg._count,
        importe: (facturasVencidasAgg._sum.total || 0) - (facturasVencidasAgg._sum.totalPagado || 0),
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo KPIs' });
  }
});

router.get('/ventas-mensual', async (req: AuthRequest, res: Response) => {
  try {
    const año = parseInt(req.query.ejercicio as string) || parseInt(req.query.año as string) || new Date().getFullYear();
    const facturas = await prisma.factura.findMany({
      where: {
        fecha: { gte: new Date(año, 0, 1), lte: new Date(año, 11, 31) },
        estado: { not: 'ANULADA' },
      },
      select: { fecha: true, total: true },
    });

    const meses = Array.from({ length: 12 }, (_, i) => ({
      mes: i + 1,
      nombre: new Date(año, i, 1).toLocaleString('es-ES', { month: 'short' }),
      ventas: 0,
    }));

    facturas.forEach(f => { meses[f.fecha.getMonth()].ventas += f.total; });
    res.json(meses);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo ventas mensuales' });
  }
});

router.get('/top-clientes', async (req: AuthRequest, res: Response) => {
  try {
    const ejercicio = req.query.ejercicio ? parseInt(req.query.ejercicio as string) : new Date().getFullYear();
    const inicioAño = new Date(ejercicio, 0, 1);
    const finAño = new Date(ejercicio + 1, 0, 1);
    const resultado = await prisma.factura.groupBy({
      by: ['clienteId'],
      where: { fecha: { gte: inicioAño, lt: finAño }, estado: { not: 'ANULADA' } },
      _sum: { total: true },
      orderBy: { _sum: { total: 'desc' } },
      take: 10,
    });

    const clienteIds = resultado.map(r => r.clienteId);
    const clientes = await prisma.cliente.findMany({
      where: { id: { in: clienteIds } },
      select: { id: true, nombre: true },
    });

    res.json(resultado.map(r => ({
      clienteId: r.clienteId,
      nombre: clientes.find(c => c.id === r.clienteId)?.nombre || 'Desconocido',
      total: r._sum.total || 0,
    })));
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo top clientes' });
  }
});

router.get('/alertas', async (req: AuthRequest, res: Response) => {
  try {
    const hoy = new Date();
    const [stockBajo, facturasVencidas, pedidosPendientesEntrega] = await Promise.all([
      prisma.articulo.findMany({
        where: { controlStock: true, stockActual: { lte: 5 } },
        select: { id: true, referencia: true, nombre: true, stockActual: true, stockMinimo: true },
        take: 10,
      }),
      prisma.factura.findMany({
        where: { estado: 'VENCIDA' },
        include: { cliente: { select: { nombre: true } } },
        orderBy: { fechaVencimiento: 'asc' },
        take: 10,
      }),
      prisma.pedidoVenta.findMany({
        where: { fechaEntrega: { lt: hoy }, estado: { notIn: ['SERVIDO', 'FACTURADO', 'CANCELADO'] } },
        include: { cliente: { select: { nombre: true } } },
        take: 10,
      }),
    ]);
    res.json({ stockBajo, facturasVencidas, pedidosPendientesEntrega });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo alertas' });
  }
});

router.get('/actividad', async (_req: AuthRequest, res: Response) => {
  try {
    const logs = await prisma.auditoriaLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo actividad' });
  }
});

// ── NEW: Últimas facturas ──────────────────────────────────────────────
router.get('/ultimas-facturas', async (req: AuthRequest, res: Response) => {
  try {
    const facturas = await prisma.factura.findMany({
      where: { estado: { not: 'ANULADA' } },
      orderBy: { fecha: 'desc' },
      take: 10,
      select: {
        id: true,
        numeroCompleto: true,
        fecha: true,
        total: true,
        totalPagado: true,
        estado: true,
        fechaVencimiento: true,
        cliente: { select: { nombre: true } },
      },
    });
    res.json(facturas);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo últimas facturas' });
  }
});

// ── NEW: Resumen de tesorería del mes ──────────────────────────────────
router.get('/resumen-tesoreria', async (req: AuthRequest, res: Response) => {
  try {
    const hoy = new Date();
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);

    const [cobrosDelMes, pagosDelMes] = await Promise.all([
      // Cobros recibidos este mes
      prisma.cobro.aggregate({
        where: {
          fecha: { gte: inicioMes },
          estado: 'PAGADO',
        },
        _sum: { importe: true },
      }),
      // Pagos a proveedores este mes: diferencia en totalPagado de facturas de compra
      // Usamos las facturas de compra que tienen pagos registrados este mes
      prisma.pago.aggregate({
        where: {
          fecha: { gte: inicioMes },
        },
        _sum: { importe: true },
      }),
    ]);

    const cobros = cobrosDelMes._sum.importe || 0;
    const pagos = pagosDelMes._sum.importe || 0;

    res.json({
      cobrosDelMes: cobros,
      pagosDelMes: pagos,
      saldoMes: cobros - pagos,
    });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo resumen de tesorería' });
  }
});

// GET /tesoreria — treasury KPI
router.get('/tesoreria', async (req: any, res: any) => {
  try {
    const hoy = new Date();
    const en30dias = new Date();
    en30dias.setDate(en30dias.getDate() + 30);

    const [cobros30, pagos30] = await Promise.all([
      // Sum vencimientos pendientes in next 30 days
      prisma.vencimiento.aggregate({
        where: {
          estado: { in: ['PENDIENTE', 'VENCIDO'] },
          fechaVencimiento: { lte: en30dias }
        },
        _sum: { importe: true }
      }),
      // Sum facturas compra pendientes
      prisma.facturaCompra.aggregate({
        where: {
          estado: { notIn: ['COBRADA', 'ANULADA'] },
          fechaVencimiento: { lte: en30dias }
        },
        _sum: { total: true, totalPagado: true }
      })
    ]);

    const cobros30dias = cobros30._sum.importe || 0;
    const pagos30dias = (pagos30._sum.total || 0) - (pagos30._sum.totalPagado || 0);

    res.json({
      cobros30dias,
      pagos30dias,
      balanceNeto: cobros30dias - pagos30dias
    });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo tesorería' });
  }
});

// GET /vencimientos-proximos — next 10 due dates
router.get('/vencimientos-proximos', async (req: any, res: any) => {
  try {
    const vencimientos = await prisma.vencimiento.findMany({
      where: { estado: { in: ['PENDIENTE', 'VENCIDO'] } },
      include: {
        factura: {
          select: {
            id: true,
            numeroCompleto: true,
            cliente: { select: { nombre: true } }
          }
        }
      },
      orderBy: { fechaVencimiento: 'asc' },
      take: 10
    });
    res.json(vencimientos);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo vencimientos próximos' });
  }
});

// GET /top-articulos — top 5 articles by units sold
router.get('/top-articulos', async (req: any, res: any) => {
  try {
    const ejercicio = req.query.ejercicio ? parseInt(req.query.ejercicio) : new Date().getFullYear();
    const inicio = new Date(ejercicio, 0, 1);
    const fin = new Date(ejercicio + 1, 0, 1);

    const resultado = await prisma.lineaFactura.groupBy({
      by: ['articuloId'],
      where: {
        articuloId: { not: null },
        factura: {
          fecha: { gte: inicio, lt: fin },
          estado: { in: ['EMITIDA', 'COBRADA', 'PARCIALMENTE_COBRADA'] }
        }
      },
      _sum: { cantidad: true, baseLinea: true },
      orderBy: { _sum: { cantidad: 'desc' } },
      take: 5
    });

    const articuloIds = resultado.filter(r => r.articuloId).map(r => r.articuloId!);
    const articulos = await prisma.articulo.findMany({
      where: { id: { in: articuloIds } },
      select: { id: true, nombre: true, referencia: true }
    });

    res.json(resultado.map(r => ({
      articuloId: r.articuloId,
      nombre: articulos.find(a => a.id === r.articuloId)?.nombre || 'Desconocido',
      referencia: articulos.find(a => a.id === r.articuloId)?.referencia || '',
      unidades: r._sum.cantidad || 0,
      importe: r._sum.baseLinea || 0
    })));
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo top artículos' });
  }
});

// GET /evolucion — sales evolution with previous year
router.get('/evolucion', async (req: any, res: any) => {
  try {
    const año = parseInt(req.query.ejercicio) || new Date().getFullYear();
    const añoAnterior = año - 1;

    const [facturas, facturasAnt] = await Promise.all([
      prisma.factura.findMany({
        where: { fecha: { gte: new Date(año, 0, 1), lte: new Date(año, 11, 31) }, estado: { not: 'ANULADA' } },
        select: { fecha: true, total: true }
      }),
      prisma.factura.findMany({
        where: { fecha: { gte: new Date(añoAnterior, 0, 1), lte: new Date(añoAnterior, 11, 31) }, estado: { not: 'ANULADA' } },
        select: { fecha: true, total: true }
      })
    ]);

    const meses = Array.from({ length: 12 }, (_, i) => ({
      mes: i + 1,
      nombre: new Date(año, i, 1).toLocaleString('es-ES', { month: 'short' }),
      ventas: 0,
      ventasAnterior: 0,
    }));

    facturas.forEach(f => { meses[f.fecha.getMonth()].ventas += f.total; });
    facturasAnt.forEach(f => { meses[f.fecha.getMonth()].ventasAnterior += f.total; });

    res.json(meses);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo evolución' });
  }
});

// ── Rentabilidad: KPIs de margen ──────────────────────────────────────
router.get('/rentabilidad', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const desde = req.query.desde ? new Date(req.query.desde) : new Date(year, 0, 1);
    const hasta = req.query.hasta ? new Date(req.query.hasta + 'T23:59:59') : new Date(year + 1, 0, 1);

    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: desde, lt: hasta }, estado: { not: 'ANULADA' } },
      include: {
        lineas: { include: { articulo: { select: { precioCoste: true } } } },
      },
    });

    let ventasTotales = 0;
    let costeTotales = 0;
    const porMes: Record<number, { ventas: number; coste: number }> = {};

    for (const f of facturas) {
      const mes = f.fecha.getMonth();
      if (!porMes[mes]) porMes[mes] = { ventas: 0, coste: 0 };

      ventasTotales += Number(f.baseImponible || 0);
      porMes[mes].ventas += Number(f.baseImponible || 0);

      for (const l of f.lineas) {
        const costeUnit = l.articulo?.precioCoste || 0;
        const costeLinea = costeUnit * Number(l.cantidad);
        costeTotales += costeLinea;
        porMes[mes].coste += costeLinea;
      }
    }

    const margenBruto = ventasTotales - costeTotales;
    const margenPorcentaje = ventasTotales > 0 ? (margenBruto / ventasTotales) * 100 : 0;

    const meses = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
    const margenPorMes = meses.map((nombre, i) => ({
      mes: nombre,
      ventas: Math.round((porMes[i]?.ventas || 0) * 100) / 100,
      coste: Math.round((porMes[i]?.coste || 0) * 100) / 100,
      margen: Math.round(((porMes[i]?.ventas || 0) - (porMes[i]?.coste || 0)) * 100) / 100,
    }));

    res.json({
      ventasTotales: Math.round(ventasTotales * 100) / 100,
      costeTotales: Math.round(costeTotales * 100) / 100,
      margenBruto: Math.round(margenBruto * 100) / 100,
      margenPorcentaje: Math.round(margenPorcentaje * 10) / 10,
      margenPorMes,
    });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo rentabilidad' });
  }
});

// ── Rentabilidad por cliente ──────────────────────────────────────────
router.get('/rentabilidad-clientes', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const inicio = new Date(year, 0, 1);
    const fin = new Date(year + 1, 0, 1);

    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: inicio, lt: fin }, estado: { not: 'ANULADA' } },
      include: {
        cliente: { select: { id: true, nombre: true } },
        lineas: { include: { articulo: { select: { precioCoste: true } } } },
      },
    });

    const map: Record<string, { id: string; nombre: string; ventas: number; coste: number; numFacturas: number }> = {};

    for (const f of facturas) {
      const cid = f.clienteId;
      if (!map[cid]) map[cid] = { id: cid, nombre: f.cliente?.nombre || 'Desconocido', ventas: 0, coste: 0, numFacturas: 0 };
      map[cid].ventas += Number(f.baseImponible || 0);
      map[cid].numFacturas++;
      for (const l of f.lineas) {
        map[cid].coste += (l.articulo?.precioCoste || 0) * Number(l.cantidad);
      }
    }

    const clientes = Object.values(map)
      .map(c => ({
        ...c,
        ventas: Math.round(c.ventas * 100) / 100,
        coste: Math.round(c.coste * 100) / 100,
        margen: Math.round((c.ventas - c.coste) * 100) / 100,
        margenPct: c.ventas > 0 ? Math.round(((c.ventas - c.coste) / c.ventas) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.margen - a.margen)
      .slice(0, 10);

    res.json({ clientes });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo rentabilidad por cliente' });
  }
});

// ── Rentabilidad por artículo ─────────────────────────────────────────
router.get('/rentabilidad-articulos', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year) || new Date().getFullYear();
    const inicio = new Date(year, 0, 1);
    const fin = new Date(year + 1, 0, 1);

    const lineas = await prisma.lineaFactura.findMany({
      where: {
        articuloId: { not: null },
        factura: { fecha: { gte: inicio, lt: fin }, estado: { not: 'ANULADA' } },
      },
      include: {
        articulo: { select: { id: true, referencia: true, nombre: true, precioCoste: true } },
      },
    });

    const map: Record<string, { id: string; referencia: string; nombre: string; unidadesVendidas: number; ingresos: number; coste: number }> = {};

    for (const l of lineas) {
      if (!l.articulo) continue;
      const aid = l.articulo.id;
      if (!map[aid]) map[aid] = { id: aid, referencia: l.articulo.referencia, nombre: l.articulo.nombre, unidadesVendidas: 0, ingresos: 0, coste: 0 };
      map[aid].unidadesVendidas += Number(l.cantidad);
      map[aid].ingresos += Number(l.baseLinea || 0);
      map[aid].coste += (l.articulo.precioCoste || 0) * Number(l.cantidad);
    }

    const articulos = Object.values(map)
      .map(a => ({
        ...a,
        unidadesVendidas: Math.round(a.unidadesVendidas * 100) / 100,
        ingresos: Math.round(a.ingresos * 100) / 100,
        coste: Math.round(a.coste * 100) / 100,
        margen: Math.round((a.ingresos - a.coste) * 100) / 100,
        margenPct: a.ingresos > 0 ? Math.round(((a.ingresos - a.coste) / a.ingresos) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.margen - a.margen)
      .slice(0, 20);

    res.json({ articulos });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo rentabilidad por artículo' });
  }
});

export default router;
