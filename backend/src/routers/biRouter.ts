import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

const METRICAS = [
  { id: 'ventas_total', nombre: 'Ventas totales', descripcion: 'Suma de facturas emitidas', categoria: 'ventas', tipo: 'moneda' },
  { id: 'ventas_count', nombre: 'Numero de facturas', categoria: 'ventas', tipo: 'numero' },
  { id: 'cobros_total', nombre: 'Cobros totales', categoria: 'tesoreria', tipo: 'moneda' },
  { id: 'clientes_nuevos', nombre: 'Clientes nuevos', categoria: 'clientes', tipo: 'numero' },
  { id: 'ticket_medio', nombre: 'Ticket medio', categoria: 'ventas', tipo: 'moneda' },
  { id: 'pedidos_count', nombre: 'Numero de pedidos', categoria: 'ventas', tipo: 'numero' },
  { id: 'gastos_total', nombre: 'Gastos totales', categoria: 'compras', tipo: 'moneda' },
];

const DIMENSIONES = [
  { id: 'mes', nombre: 'Por mes' },
  { id: 'trimestre', nombre: 'Por trimestre' },
  { id: 'cliente', nombre: 'Por cliente (top 10)' },
  { id: 'forma_pago', nombre: 'Por forma de pago' },
];

router.get('/metricas', (req: any, res: Response) => {
  res.json(METRICAS);
});

router.get('/dimensiones', (req: any, res: Response) => {
  res.json(DIMENSIONES);
});

router.post('/ejecutar', async (req: any, res: Response) => {
  try {
    const { metrica, dimension, fechaInicio, fechaFin } = req.body;

    const where: any = {};
    if (fechaInicio) where.fecha = { ...where.fecha, gte: new Date(fechaInicio) };
    if (fechaFin) where.fecha = { ...where.fecha, lte: new Date(fechaFin) };

    let labels: string[] = [];
    let datos: number[] = [];
    let total = 0, promedio = 0, max = 0, min = 0;

    if (metrica === 'ventas_total' || metrica === 'ventas_count' || metrica === 'ticket_medio') {
      where.estado = { not: 'ANULADA' };

      if (dimension === 'mes') {
        const facturas = await prisma.factura.findMany({ where, select: { fecha: true, total: true } });
        const byMonth: Record<string, number[]> = {};
        facturas.forEach(f => {
          const key = f.fecha.toISOString().slice(0, 7);
          if (!byMonth[key]) byMonth[key] = [];
          byMonth[key].push(f.total);
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        if (metrica === 'ventas_total') datos = sorted.map(([, vals]) => vals.reduce((s, v) => s + v, 0));
        else if (metrica === 'ventas_count') datos = sorted.map(([, vals]) => vals.length);
        else datos = sorted.map(([, vals]) => vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0);
      } else if (dimension === 'cliente') {
        const facturas = await prisma.factura.findMany({
          where,
          select: { total: true, cliente: { select: { nombre: true } } },
        });
        const byClient: Record<string, number> = {};
        facturas.forEach(f => {
          const name = f.cliente?.nombre || 'N/A';
          byClient[name] = (byClient[name] || 0) + (metrica === 'ventas_count' ? 1 : f.total);
        });
        const sorted = Object.entries(byClient).sort(([, a], [, b]) => b - a).slice(0, 10);
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        // Default: all facturas
        const facturas = await prisma.factura.findMany({ where, select: { total: true } });
        labels = ['Total'];
        datos = [metrica === 'ventas_count' ? facturas.length : facturas.reduce((s, f) => s + f.total, 0)];
      }
    } else if (metrica === 'clientes_nuevos') {
      const clienteWhere: any = {};
      if (fechaInicio) clienteWhere.createdAt = { gte: new Date(fechaInicio) };
      if (fechaFin) clienteWhere.createdAt = { ...clienteWhere.createdAt, lte: new Date(fechaFin) };

      if (dimension === 'mes') {
        const clientes = await prisma.cliente.findMany({ where: clienteWhere, select: { createdAt: true } });
        const byMonth: Record<string, number> = {};
        clientes.forEach(c => {
          const key = c.createdAt.toISOString().slice(0, 7);
          byMonth[key] = (byMonth[key] || 0) + 1;
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        const count = await prisma.cliente.count({ where: clienteWhere });
        labels = ['Total'];
        datos = [count];
      }
    } else if (metrica === 'cobros_total') {
      const cobrosWhere: any = {};
      if (fechaInicio) cobrosWhere.fecha = { gte: new Date(fechaInicio) };
      if (fechaFin) cobrosWhere.fecha = { ...cobrosWhere.fecha, lte: new Date(fechaFin) };

      const cobros = await prisma.cobro.findMany({
        where: cobrosWhere,
        select: { fecha: true, importe: true },
      });
      if (dimension === 'mes') {
        const byMonth: Record<string, number> = {};
        cobros.forEach(c => {
          const key = c.fecha.toISOString().slice(0, 7);
          byMonth[key] = (byMonth[key] || 0) + c.importe;
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        labels = ['Total'];
        datos = [cobros.reduce((s, c) => s + c.importe, 0)];
      }
    } else if (metrica === 'pedidos_count') {
      if (dimension === 'mes') {
        const pedidos = await prisma.pedidoVenta.findMany({ where, select: { fecha: true } });
        const byMonth: Record<string, number> = {};
        pedidos.forEach(p => {
          const key = p.fecha.toISOString().slice(0, 7);
          byMonth[key] = (byMonth[key] || 0) + 1;
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        const count = await prisma.pedidoVenta.count({ where });
        labels = ['Total'];
        datos = [count];
      }
    } else if (metrica === 'gastos_total') {
      const comprasWhere: any = {};
      if (fechaInicio) comprasWhere.fecha = { gte: new Date(fechaInicio) };
      if (fechaFin) comprasWhere.fecha = { ...comprasWhere.fecha, lte: new Date(fechaFin) };

      const compras = await prisma.facturaCompra.findMany({
        where: comprasWhere,
        select: { fecha: true, total: true },
      });
      if (dimension === 'mes') {
        const byMonth: Record<string, number> = {};
        compras.forEach(c => {
          const key = c.fecha.toISOString().slice(0, 7);
          byMonth[key] = (byMonth[key] || 0) + c.total;
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        labels = ['Total'];
        datos = [compras.reduce((s, c) => s + c.total, 0)];
      }
    }

    // Calculate metadata
    if (datos.length > 0) {
      total = datos.reduce((s, v) => s + v, 0);
      promedio = total / datos.length;
      max = Math.max(...datos);
      min = Math.min(...datos);
    }

    // Round all values
    datos = datos.map(d => Math.round(d * 100) / 100);

    res.json({ labels, datos, metadatos: { total: Math.round(total * 100) / 100, promedio: Math.round(promedio * 100) / 100, max: Math.round(max * 100) / 100, min: Math.round(min * 100) / 100 } });
  } catch (error: any) {
    console.error('BI error:', error);
    res.status(500).json({ error: error.message || 'Error ejecutando consulta' });
  }
});

// --- ADVANCED ANALYTICS ---

router.get('/comparativa-anual', async (req: any, res: Response) => {
  try {
    const anio = parseInt(req.query.anio as string) || new Date().getFullYear();
    const anioAnterior = anio - 1;

    const [facturasActual, facturasAnterior, comprasActual, comprasAnterior] = await Promise.all([
      prisma.factura.findMany({
        where: { fecha: { gte: new Date(`${anio}-01-01`), lt: new Date(`${anio + 1}-01-01`) }, estado: { not: 'ANULADA' } },
        select: { fecha: true, total: true, baseImponible: true },
      }),
      prisma.factura.findMany({
        where: { fecha: { gte: new Date(`${anioAnterior}-01-01`), lt: new Date(`${anio}-01-01`) }, estado: { not: 'ANULADA' } },
        select: { fecha: true, total: true, baseImponible: true },
      }),
      prisma.facturaCompra.findMany({
        where: { fecha: { gte: new Date(`${anio}-01-01`), lt: new Date(`${anio + 1}-01-01`) } },
        select: { fecha: true, total: true },
      }),
      prisma.facturaCompra.findMany({
        where: { fecha: { gte: new Date(`${anioAnterior}-01-01`), lt: new Date(`${anio}-01-01`) } },
        select: { fecha: true, total: true },
      }),
    ]);

    const meses = Array.from({ length: 12 }, (_, i) => i + 1);
    const byMonth = (items: any[], year: number) => {
      const map: Record<number, number> = {};
      items.forEach(f => { const m = f.fecha.getMonth() + 1; map[m] = (map[m] || 0) + f.total; });
      return meses.map(m => map[m] || 0);
    };

    const ventasActual = byMonth(facturasActual, anio);
    const ventasAnteriorArr = byMonth(facturasAnterior, anioAnterior);
    const gastosActual = byMonth(comprasActual, anio);
    const gastosAnteriorArr = byMonth(comprasAnterior, anioAnterior);

    const totalActual = ventasActual.reduce((s, v) => s + v, 0);
    const totalAnterior = ventasAnteriorArr.reduce((s, v) => s + v, 0);
    const totalGastosActual = gastosActual.reduce((s, v) => s + v, 0);
    const totalGastosAnterior = gastosAnteriorArr.reduce((s, v) => s + v, 0);

    res.json({
      anio,
      anioAnterior,
      meses: meses.map((m, i) => ({
        mes: m,
        ventasActual: Math.round(ventasActual[i] * 100) / 100,
        ventasAnterior: Math.round(ventasAnteriorArr[i] * 100) / 100,
        gastosActual: Math.round(gastosActual[i] * 100) / 100,
        gastosAnterior: Math.round(gastosAnteriorArr[i] * 100) / 100,
        margenActual: Math.round((ventasActual[i] - gastosActual[i]) * 100) / 100,
        margenAnterior: Math.round((ventasAnteriorArr[i] - gastosAnteriorArr[i]) * 100) / 100,
      })),
      resumen: {
        ventasActual: Math.round(totalActual * 100) / 100,
        ventasAnterior: Math.round(totalAnterior * 100) / 100,
        variacionVentas: totalAnterior > 0 ? Math.round(((totalActual / totalAnterior) - 1) * 10000) / 100 : 0,
        gastosActual: Math.round(totalGastosActual * 100) / 100,
        gastosAnterior: Math.round(totalGastosAnterior * 100) / 100,
        margenActual: Math.round((totalActual - totalGastosActual) * 100) / 100,
        margenAnterior: Math.round((totalAnterior - totalGastosAnterior) * 100) / 100,
        numFacturasActual: facturasActual.length,
        numFacturasAnterior: facturasAnterior.length,
        ticketMedioActual: facturasActual.length > 0 ? Math.round((totalActual / facturasActual.length) * 100) / 100 : 0,
        ticketMedioAnterior: facturasAnterior.length > 0 ? Math.round((totalAnterior / facturasAnterior.length) * 100) / 100 : 0,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/analisis-ventas', async (req: any, res: Response) => {
  try {
    const anio = parseInt(req.query.anio as string) || new Date().getFullYear();
    const mes = req.query.mes ? parseInt(req.query.mes as string) : undefined;

    const dateFrom = mes ? new Date(`${anio}-${String(mes).padStart(2, '0')}-01`) : new Date(`${anio}-01-01`);
    const dateTo = mes
      ? new Date(anio, mes, 1)
      : new Date(`${anio + 1}-01-01`);

    const [facturas, familias] = await Promise.all([
      prisma.factura.findMany({
        where: { fecha: { gte: dateFrom, lt: dateTo }, estado: { not: 'ANULADA' } },
        select: {
          fecha: true, total: true, formaPagoId: true,
          formaPago: { select: { nombre: true } },
          lineas: { select: { articuloId: true, descripcion: true, cantidad: true, totalLinea: true, baseLinea: true, articulo: { select: { nombre: true, familiaId: true } } } },
          cliente: { select: { id: true, nombre: true } },
        },
      }),
      prisma.familiaArticulo.findMany({ select: { id: true, nombre: true } }),
    ]);
    const famMap: Record<string, string> = {};
    familias.forEach(f => { famMap[f.id] = f.nombre; });

    const porDiaSemana: Record<number, { count: number; total: number }> = {};
    const porHora: Record<number, { count: number; total: number }> = {};
    const porFormaPago: Record<string, { count: number; total: number }> = {};
    const porProducto: Record<string, { nombre: string; cantidad: number; total: number }> = {};
    const porCliente: Record<string, { nombre: string; count: number; total: number }> = {};
    const porFamilia: Record<string, { nombre: string; total: number }> = {};

    for (const f of facturas) {
      const dia = f.fecha.getDay();
      const hora = f.fecha.getHours();
      if (!porDiaSemana[dia]) porDiaSemana[dia] = { count: 0, total: 0 };
      porDiaSemana[dia].count++;
      porDiaSemana[dia].total += f.total;

      if (!porHora[hora]) porHora[hora] = { count: 0, total: 0 };
      porHora[hora].count++;
      porHora[hora].total += f.total;

      const fp = f.formaPago?.nombre || 'Sin definir';
      if (!porFormaPago[fp]) porFormaPago[fp] = { count: 0, total: 0 };
      porFormaPago[fp].count++;
      porFormaPago[fp].total += f.total;

      const cId = f.cliente?.id || 'N/A';
      if (!porCliente[cId]) porCliente[cId] = { nombre: f.cliente?.nombre || 'N/A', count: 0, total: 0 };
      porCliente[cId].count++;
      porCliente[cId].total += f.total;

      for (const l of f.lineas) {
        const pId = l.articuloId || l.descripcion;
        if (!porProducto[pId]) porProducto[pId] = { nombre: l.articulo?.nombre || l.descripcion, cantidad: 0, total: 0 };
        porProducto[pId].cantidad += l.cantidad;
        porProducto[pId].total += l.totalLinea;

        const fam = (l.articulo?.familiaId ? famMap[l.articulo.familiaId] : null) || 'Sin familia';
        if (!porFamilia[fam]) porFamilia[fam] = { nombre: fam, total: 0 };
        porFamilia[fam].total += l.totalLinea;
      }
    }

    const diasNombres = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const r = (n: number) => Math.round(n * 100) / 100;

    res.json({
      totalFacturas: facturas.length,
      totalVentas: r(facturas.reduce((s, f) => s + f.total, 0)),
      porDiaSemana: Array.from({ length: 7 }, (_, i) => ({
        dia: diasNombres[i],
        count: porDiaSemana[i]?.count || 0,
        total: r(porDiaSemana[i]?.total || 0),
      })),
      porHora: Array.from({ length: 24 }, (_, i) => ({
        hora: `${String(i).padStart(2, '0')}:00`,
        count: porHora[i]?.count || 0,
        total: r(porHora[i]?.total || 0),
      })),
      porFormaPago: Object.entries(porFormaPago)
        .map(([nombre, v]) => ({ nombre, count: v.count, total: r(v.total) }))
        .sort((a, b) => b.total - a.total),
      topProductos: Object.values(porProducto)
        .sort((a, b) => b.total - a.total)
        .slice(0, 15)
        .map(p => ({ ...p, total: r(p.total) })),
      topClientes: Object.values(porCliente)
        .sort((a, b) => b.total - a.total)
        .slice(0, 15)
        .map(c => ({ ...c, total: r(c.total) })),
      porFamilia: Object.values(porFamilia)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10)
        .map(f => ({ ...f, total: r(f.total) })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/tendencias', async (req: any, res: Response) => {
  try {
    const mesesAtras = parseInt(req.query.meses as string) || 12;
    const ahora = new Date();
    const desde = new Date(ahora.getFullYear(), ahora.getMonth() - mesesAtras + 1, 1);

    const [facturas, compras, clientes, cobros] = await Promise.all([
      prisma.factura.findMany({
        where: { fecha: { gte: desde }, estado: { not: 'ANULADA' } },
        select: { fecha: true, total: true },
      }),
      prisma.facturaCompra.findMany({
        where: { fecha: { gte: desde } },
        select: { fecha: true, total: true },
      }),
      prisma.cliente.findMany({
        where: { createdAt: { gte: desde } },
        select: { createdAt: true },
      }),
      prisma.cobro.findMany({
        where: { fecha: { gte: desde } },
        select: { fecha: true, importe: true },
      }),
    ]);

    const mesKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const mesesArr: string[] = [];
    for (let i = 0; i < mesesAtras; i++) {
      const d = new Date(ahora.getFullYear(), ahora.getMonth() - mesesAtras + 1 + i, 1);
      mesesArr.push(mesKey(d));
    }

    const ventasMap: Record<string, number> = {};
    const countMap: Record<string, number> = {};
    const comprasMap: Record<string, number> = {};
    const clientesMap: Record<string, number> = {};
    const cobrosMap: Record<string, number> = {};

    facturas.forEach(f => { const k = mesKey(f.fecha); ventasMap[k] = (ventasMap[k] || 0) + f.total; countMap[k] = (countMap[k] || 0) + 1; });
    compras.forEach(c => { const k = mesKey(c.fecha); comprasMap[k] = (comprasMap[k] || 0) + c.total; });
    clientes.forEach(c => { const k = mesKey(c.createdAt); clientesMap[k] = (clientesMap[k] || 0) + 1; });
    cobros.forEach(c => { const k = mesKey(c.fecha); cobrosMap[k] = (cobrosMap[k] || 0) + c.importe; });

    const r = (n: number) => Math.round(n * 100) / 100;

    res.json({
      meses: mesesArr.map(m => ({
        mes: m,
        ventas: r(ventasMap[m] || 0),
        numFacturas: countMap[m] || 0,
        gastos: r(comprasMap[m] || 0),
        margen: r((ventasMap[m] || 0) - (comprasMap[m] || 0)),
        clientesNuevos: clientesMap[m] || 0,
        cobros: r(cobrosMap[m] || 0),
        ticketMedio: countMap[m] ? r((ventasMap[m] || 0) / countMap[m]) : 0,
      })),
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// CRUD informes
router.get('/informes', async (req: any, res: Response) => {
  const informes = await prisma.informePersonalizado.findMany({ orderBy: { createdAt: 'desc' } });
  res.json(informes);
});

router.post('/informes', async (req: any, res: Response) => {
  const { nombre, descripcion, config } = req.body;
  const informe = await prisma.informePersonalizado.create({ data: { nombre, descripcion, config } });
  res.json(informe);
});

router.get('/informes/:id', async (req: any, res: Response) => {
  const informe = await prisma.informePersonalizado.findUnique({ where: { id: req.params.id } });
  res.json(informe);
});

router.put('/informes/:id', async (req: any, res: Response) => {
  const { nombre, descripcion, config } = req.body;
  const informe = await prisma.informePersonalizado.update({ where: { id: req.params.id }, data: { nombre, descripcion, config } });
  res.json(informe);
});

router.delete('/informes/:id', async (req: any, res: Response) => {
  await prisma.informePersonalizado.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

// ============================================
// NEW BI DASHBOARD ANALYTICS ENDPOINTS
// ============================================

// 1. GET /ventas-mensual - Monthly sales: facturado vs cobrado
router.get('/ventas-mensual', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const [facturado, cobrado] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          EXTRACT(MONTH FROM fecha)::int AS mes,
          COALESCE(SUM(total), 0) AS total,
          COUNT(*)::int AS num
        FROM facturas
        WHERE estado != 'ANULADA'
          AND "esAbono" = false
          AND EXTRACT(YEAR FROM fecha) = $1
        GROUP BY EXTRACT(MONTH FROM fecha)
        ORDER BY mes
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          EXTRACT(MONTH FROM fecha)::int AS mes,
          COALESCE(SUM(importe), 0) AS total
        FROM cobros
        WHERE estado = 'PAGADO'
          AND EXTRACT(YEAR FROM fecha) = $1
        GROUP BY EXTRACT(MONTH FROM fecha)
        ORDER BY mes
      `, year),
    ]);

    const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const facturadoMap: Record<number, number> = {};
    const cobradoMap: Record<number, number> = {};
    facturado.forEach((r: any) => { facturadoMap[r.mes] = Number(r.total); });
    cobrado.forEach((r: any) => { cobradoMap[r.mes] = Number(r.total); });

    const meses = Array.from({ length: 12 }, (_, i) => ({
      mes: i + 1,
      mesNombre: mesesNombres[i],
      facturado: Math.round((facturadoMap[i + 1] || 0) * 100) / 100,
      cobrado: Math.round((cobradoMap[i + 1] || 0) * 100) / 100,
    }));

    res.json({ year, meses });
  } catch (error: any) {
    console.error('BI ventas-mensual error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 2. GET /top-clientes - Top clients by revenue
router.get('/top-clientes', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        c.nombre,
        COALESCE(SUM(f.total), 0) AS total,
        COUNT(f.id)::int AS num_facturas
      FROM facturas f
      JOIN clientes c ON c.id = f."clienteId"
      WHERE f.estado != 'ANULADA'
        AND f."esAbono" = false
        AND EXTRACT(YEAR FROM f.fecha) = $1
      GROUP BY c.id, c.nombre
      ORDER BY total DESC
      LIMIT $2
    `, year, limit);

    res.json({
      year,
      clientes: rows.map((r: any) => ({
        nombre: r.nombre,
        total: Math.round(Number(r.total) * 100) / 100,
        numFacturas: Number(r.num_facturas),
      })),
    });
  } catch (error: any) {
    console.error('BI top-clientes error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 3. GET /top-articulos - Top products by quantity and revenue
router.get('/top-articulos', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 50);

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        COALESCE(a.nombre, lf.descripcion) AS nombre,
        COALESCE(a.referencia, '') AS referencia,
        COALESCE(SUM(lf.cantidad), 0) AS cantidad,
        COALESCE(SUM(lf."totalLinea"), 0) AS total
      FROM lineas_factura lf
      JOIN facturas f ON f.id = lf."facturaId"
      LEFT JOIN articulos a ON a.id = lf."articuloId"
      WHERE f.estado != 'ANULADA'
        AND f."esAbono" = false
        AND EXTRACT(YEAR FROM f.fecha) = $1
      GROUP BY COALESCE(a.nombre, lf.descripcion), COALESCE(a.referencia, '')
      ORDER BY total DESC
      LIMIT $2
    `, year, limit);

    res.json({
      year,
      articulos: rows.map((r: any) => ({
        nombre: r.nombre,
        referencia: r.referencia,
        cantidad: Math.round(Number(r.cantidad) * 100) / 100,
        total: Math.round(Number(r.total) * 100) / 100,
      })),
    });
  } catch (error: any) {
    console.error('BI top-articulos error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 4. GET /margen-bruto - Monthly gross margin (ventas - compras)
router.get('/margen-bruto', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const [ventas, compras] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          EXTRACT(MONTH FROM fecha)::int AS mes,
          COALESCE(SUM(total), 0) AS total
        FROM facturas
        WHERE estado != 'ANULADA'
          AND "esAbono" = false
          AND EXTRACT(YEAR FROM fecha) = $1
        GROUP BY EXTRACT(MONTH FROM fecha)
        ORDER BY mes
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          EXTRACT(MONTH FROM fecha)::int AS mes,
          COALESCE(SUM(total), 0) AS total
        FROM facturas_compra
        WHERE EXTRACT(YEAR FROM fecha) = $1
        GROUP BY EXTRACT(MONTH FROM fecha)
        ORDER BY mes
      `, year),
    ]);

    const ventasMap: Record<number, number> = {};
    const comprasMap: Record<number, number> = {};
    ventas.forEach((r: any) => { ventasMap[r.mes] = Number(r.total); });
    compras.forEach((r: any) => { comprasMap[r.mes] = Number(r.total); });

    const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    const meses = Array.from({ length: 12 }, (_, i) => {
      const v = ventasMap[i + 1] || 0;
      const c = comprasMap[i + 1] || 0;
      const margen = v - c;
      return {
        mes: i + 1,
        mesNombre: mesesNombres[i],
        ventas: Math.round(v * 100) / 100,
        compras: Math.round(c * 100) / 100,
        margen: Math.round(margen * 100) / 100,
        margenPct: v > 0 ? Math.round((margen / v) * 10000) / 100 : 0,
      };
    });

    const totalVentas = meses.reduce((s, m) => s + m.ventas, 0);
    const totalCompras = meses.reduce((s, m) => s + m.compras, 0);

    res.json({
      year,
      meses,
      resumen: {
        totalVentas: Math.round(totalVentas * 100) / 100,
        totalCompras: Math.round(totalCompras * 100) / 100,
        margenBruto: Math.round((totalVentas - totalCompras) * 100) / 100,
        margenPct: totalVentas > 0 ? Math.round(((totalVentas - totalCompras) / totalVentas) * 10000) / 100 : 0,
      },
    });
  } catch (error: any) {
    console.error('BI margen-bruto error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 5. GET /evolucion-cartera - AR aging buckets
router.get('/evolucion-cartera', async (req: any, res: Response) => {
  try {
    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        CASE
          WHEN (CURRENT_DATE - fecha::date) <= 30 THEN '0-30'
          WHEN (CURRENT_DATE - fecha::date) <= 60 THEN '31-60'
          WHEN (CURRENT_DATE - fecha::date) <= 90 THEN '61-90'
          ELSE '90+'
        END AS bucket,
        COUNT(*)::int AS cantidad,
        COALESCE(SUM(total - "totalPagado"), 0) AS pendiente
      FROM facturas
      WHERE estado NOT IN ('COBRADA', 'ANULADA')
        AND "esAbono" = false
        AND (total - "totalPagado") > 0
      GROUP BY 1
      ORDER BY MIN(
        CASE
          WHEN (CURRENT_DATE - fecha::date) <= 30 THEN 1
          WHEN (CURRENT_DATE - fecha::date) <= 60 THEN 2
          WHEN (CURRENT_DATE - fecha::date) <= 90 THEN 3
          ELSE 4
        END
      )
    `);

    // Ensure all buckets exist
    const bucketOrder = ['0-30', '31-60', '61-90', '90+'];
    const bucketLabels: Record<string, string> = {
      '0-30': '0-30 dias',
      '31-60': '31-60 dias',
      '61-90': '61-90 dias',
      '90+': 'Mas de 90 dias',
    };
    const rowMap: Record<string, any> = {};
    rows.forEach((r: any) => { rowMap[r.bucket] = r; });

    const buckets = bucketOrder.map(b => ({
      rango: bucketLabels[b],
      count: Number(rowMap[b]?.cantidad || 0),
      total: Math.round(Number(rowMap[b]?.pendiente || 0) * 100) / 100,
    }));

    const totalPendiente = buckets.reduce((s, b) => s + b.total, 0);

    res.json({
      buckets,
      totalPendiente: Math.round(totalPendiente * 100) / 100,
      totalFacturas: buckets.reduce((s, b) => s + b.count, 0),
    });
  } catch (error: any) {
    console.error('BI evolucion-cartera error:', error);
    res.status(500).json({ error: 'Error calculando evolución de cartera' });
  }
});

// 6. GET /comparativa-periodos - YoY comparison monthly
router.get('/comparativa-periodos', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const prevYear = year - 1;

    const [current, previous] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          EXTRACT(MONTH FROM fecha)::int AS mes,
          COALESCE(SUM(total), 0) AS total,
          COUNT(*)::int AS num
        FROM facturas
        WHERE estado != 'ANULADA'
          AND "esAbono" = false
          AND EXTRACT(YEAR FROM fecha) = $1
        GROUP BY EXTRACT(MONTH FROM fecha)
        ORDER BY mes
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          EXTRACT(MONTH FROM fecha)::int AS mes,
          COALESCE(SUM(total), 0) AS total,
          COUNT(*)::int AS num
        FROM facturas
        WHERE estado != 'ANULADA'
          AND "esAbono" = false
          AND EXTRACT(YEAR FROM fecha) = $1
        GROUP BY EXTRACT(MONTH FROM fecha)
        ORDER BY mes
      `, prevYear),
    ]);

    const currentMap: Record<number, { total: number; num: number }> = {};
    const previousMap: Record<number, { total: number; num: number }> = {};
    current.forEach((r: any) => { currentMap[r.mes] = { total: Number(r.total), num: Number(r.num) }; });
    previous.forEach((r: any) => { previousMap[r.mes] = { total: Number(r.total), num: Number(r.num) }; });

    const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

    const actual = Array.from({ length: 12 }, (_, i) => {
      const curr = currentMap[i + 1] || { total: 0, num: 0 };
      return {
        mes: i + 1,
        mesNombre: mesesNombres[i],
        total: Math.round(curr.total * 100) / 100,
      };
    });

    const anterior = Array.from({ length: 12 }, (_, i) => {
      const prev = previousMap[i + 1] || { total: 0, num: 0 };
      return {
        mes: i + 1,
        mesNombre: mesesNombres[i],
        total: Math.round(prev.total * 100) / 100,
      };
    });

    res.json({
      yearActual: year,
      yearAnterior: prevYear,
      actual,
      anterior,
    });
  } catch (error: any) {
    console.error('BI comparativa-periodos error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 7. GET /kpis - Key business metrics
router.get('/kpis', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const [facturaStats, cobrosStats, comprasStats, dsoData, presupuestoStats, clientesCount] = await Promise.all([
      // Total facturado + count
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          COALESCE(SUM(total), 0) AS total,
          COUNT(*)::int AS num
        FROM facturas
        WHERE estado != 'ANULADA'
          AND "esAbono" = false
          AND EXTRACT(YEAR FROM fecha) = $1
      `, year),
      // Total cobrado
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COALESCE(SUM(importe), 0) AS total
        FROM cobros
        WHERE estado = 'PAGADO'
          AND EXTRACT(YEAR FROM fecha) = $1
      `, year),
      // Total compras
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COALESCE(SUM(total), 0) AS total
        FROM facturas_compra
        WHERE EXTRACT(YEAR FROM fecha) = $1
      `, year),
      // DSO (days sales outstanding) - average days between invoice and payment
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COALESCE(AVG(co.fecha::date - f.fecha::date), 0) AS avg_days
        FROM cobros co
        JOIN facturas f ON f.id = co."facturaId"
        WHERE co.estado = 'PAGADO'
          AND EXTRACT(YEAR FROM co.fecha) = $1
          AND co.fecha >= f.fecha
      `, year),
      // Presupuesto conversion rate
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE estado = 'ACEPTADO')::int AS aceptados
        FROM presupuestos
        WHERE EXTRACT(YEAR FROM fecha) = $1
      `, year),
      // Distinct clients
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(DISTINCT "clienteId")::int AS num
        FROM facturas
        WHERE estado != 'ANULADA'
          AND "esAbono" = false
          AND EXTRACT(YEAR FROM fecha) = $1
      `, year),
    ]);

    const totalFacturado = Number(facturaStats[0]?.total || 0);
    const numFacturas = Number(facturaStats[0]?.num || 0);
    const totalCobrado = Number(cobrosStats[0]?.total || 0);
    const totalCompras = Number(comprasStats[0]?.total || 0);
    const avgDays = Number(dsoData[0]?.avg_days || 0);
    const totalPresupuestos = Number(presupuestoStats[0]?.total || 0);
    const aceptados = Number(presupuestoStats[0]?.aceptados || 0);
    const numClientes = Number(clientesCount[0]?.num || 0);

    res.json({
      year,
      totalFacturado: Math.round(totalFacturado * 100) / 100,
      totalCobrado: Math.round(totalCobrado * 100) / 100,
      numFacturas,
      ticketMedio: numFacturas > 0 ? Math.round((totalFacturado / numFacturas) * 100) / 100 : 0,
      margenPct: totalFacturado > 0 ? Math.round(((totalFacturado - totalCompras) / totalFacturado) * 10000) / 100 : 0,
      dso: Math.round(avgDays * 10) / 10,
      conversionPresupuesto: totalPresupuestos > 0 ? Math.round((aceptados / totalPresupuestos) * 10000) / 100 : 0,
      numClientes,
      totalCompras: Math.round(totalCompras * 100) / 100,
    });
  } catch (error: any) {
    console.error('BI kpis error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 8. GET /ventas-por-agente - Sales by commercial agent
router.get('/ventas-por-agente', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        COALESCE(a.nombre, 'Sin agente') AS nombre,
        COALESCE(SUM(f.total), 0) AS total,
        COUNT(f.id)::int AS num_facturas
      FROM facturas f
      LEFT JOIN agentes a ON a.id = f."agenteId"
      WHERE f.estado != 'ANULADA'
        AND f."esAbono" = false
        AND EXTRACT(YEAR FROM f.fecha) = $1
      GROUP BY a.id, a.nombre
      ORDER BY total DESC
    `, year);

    const totalGeneral = rows.reduce((s: number, r: any) => s + Number(r.total), 0);

    res.json({
      year,
      agentes: rows.map((r: any) => ({
        nombre: r.nombre,
        total: Math.round(Number(r.total) * 100) / 100,
        numFacturas: Number(r.num_facturas),
        porcentaje: totalGeneral > 0 ? Math.round((Number(r.total) / totalGeneral) * 10000) / 100 : 0,
      })),
      totalGeneral: Math.round(totalGeneral * 100) / 100,
    });
  } catch (error: any) {
    console.error('BI ventas-por-agente error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 9. GET /abc-clientes - ABC Pareto analysis
router.get('/abc-clientes', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        c.nombre,
        c."cifNif" AS cif,
        COALESCE(SUM(f.total), 0) AS total,
        COUNT(f.id)::int AS num_facturas
      FROM facturas f
      JOIN clientes c ON c.id = f."clienteId"
      WHERE f.estado != 'ANULADA'
        AND f."esAbono" = false
        AND EXTRACT(YEAR FROM f.fecha) = $1
      GROUP BY c.id, c.nombre, c."cifNif"
      ORDER BY total DESC
    `, year);

    const totalGeneral = rows.reduce((s: number, r: any) => s + Number(r.total), 0);

    let acumulado = 0;
    const clientes = rows.map((r: any) => {
      const total = Number(r.total);
      acumulado += total;
      const pctAcumulado = totalGeneral > 0 ? (acumulado / totalGeneral) * 100 : 0;
      let clasificacion: string;
      if (pctAcumulado <= 80) clasificacion = 'A';
      else if (pctAcumulado <= 95) clasificacion = 'B';
      else clasificacion = 'C';

      return {
        nombre: r.nombre,
        cif: r.cif || '',
        total: Math.round(total * 100) / 100,
        numFacturas: Number(r.num_facturas),
        porcentaje: totalGeneral > 0 ? Math.round((total / totalGeneral) * 10000) / 100 : 0,
        acumulado: Math.round(pctAcumulado * 100) / 100,
        clasificacion,
      };
    });

    const countA = clientes.filter(c => c.clasificacion === 'A').length;
    const countB = clientes.filter(c => c.clasificacion === 'B').length;
    const countC = clientes.filter(c => c.clasificacion === 'C').length;

    res.json({
      year,
      clientes,
      resumen: {
        totalGeneral: Math.round(totalGeneral * 100) / 100,
        totalClientes: clientes.length,
        A: { count: countA, pct: clientes.length > 0 ? Math.round((countA / clientes.length) * 10000) / 100 : 0 },
        B: { count: countB, pct: clientes.length > 0 ? Math.round((countB / clientes.length) * 10000) / 100 : 0 },
        C: { count: countC, pct: clientes.length > 0 ? Math.round((countC / clientes.length) * 10000) / 100 : 0 },
      },
    });
  } catch (error: any) {
    console.error('BI abc-clientes error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 10. GET /ventas-por-familia - Sales by product family
router.get('/ventas-por-familia', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        COALESCE(fa.nombre, 'Sin familia') AS nombre,
        COALESCE(SUM(lf."totalLinea"), 0) AS total,
        COALESCE(SUM(lf.cantidad), 0) AS cantidad
      FROM lineas_factura lf
      JOIN facturas f ON f.id = lf."facturaId"
      LEFT JOIN articulos a ON a.id = lf."articuloId"
      LEFT JOIN familias_articulo fa ON fa.id = a."familiaId"
      WHERE f.estado != 'ANULADA'
        AND f."esAbono" = false
        AND EXTRACT(YEAR FROM f.fecha) = $1
      GROUP BY fa.id, fa.nombre
      ORDER BY total DESC
    `, year);

    const totalGeneral = rows.reduce((s: number, r: any) => s + Number(r.total), 0);

    res.json({
      year,
      familias: rows.map((r: any) => ({
        nombre: r.nombre,
        total: Math.round(Number(r.total) * 100) / 100,
        cantidad: Math.round(Number(r.cantidad) * 100) / 100,
        porcentaje: totalGeneral > 0 ? Math.round((Number(r.total) / totalGeneral) * 10000) / 100 : 0,
      })),
      totalGeneral: Math.round(totalGeneral * 100) / 100,
    });
  } catch (error: any) {
    console.error('BI ventas-por-familia error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 11. GET /embudo-ventas - Sales funnel analysis
router.get('/embudo-ventas', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const [presStats, pedStats, albStats, facStats, convPaP, convPaF, convAaF] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS total, COALESCE(SUM(total), 0) AS importe,
          COUNT(*) FILTER (WHERE estado = 'ACEPTADO')::int AS aceptados,
          COUNT(*) FILTER (WHERE estado = 'RECHAZADO')::int AS rechazados,
          COUNT(*) FILTER (WHERE estado = 'CADUCADO')::int AS caducados
        FROM presupuestos WHERE EXTRACT(YEAR FROM fecha) = $1
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS total, COALESCE(SUM(total), 0) AS importe,
          COUNT(*) FILTER (WHERE estado = 'SERVIDO')::int AS servidos,
          COUNT(*) FILTER (WHERE estado = 'CANCELADO')::int AS cancelados
        FROM pedidos_venta WHERE EXTRACT(YEAR FROM fecha) = $1
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS total, COALESCE(SUM(total), 0) AS importe,
          COUNT(*) FILTER (WHERE estado = 'FACTURADO')::int AS facturados
        FROM albaranes_venta WHERE EXTRACT(YEAR FROM fecha) = $1
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS total, COALESCE(SUM(total), 0) AS importe,
          COUNT(*) FILTER (WHERE estado = 'COBRADA')::int AS cobradas
        FROM facturas WHERE estado != 'ANULADA' AND "esAbono" = false AND EXTRACT(YEAR FROM fecha) = $1
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS total FROM presupuestos
        WHERE estado = 'ACEPTADO' AND EXTRACT(YEAR FROM fecha) = $1
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS total FROM presupuestos
        WHERE estado = 'ACEPTADO' AND EXTRACT(YEAR FROM fecha) = $1
      `, year),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS total FROM albaranes_venta
        WHERE estado = 'FACTURADO' AND EXTRACT(YEAR FROM fecha) = $1
      `, year),
    ]);

    const p = presStats[0], pe = pedStats[0], a = albStats[0], f = facStats[0];
    const totalPres = Number(p?.total || 0);
    const totalPed = Number(pe?.total || 0);
    const totalAlb = Number(a?.total || 0);
    const totalFac = Number(f?.total || 0);

    res.json({
      year,
      etapas: [
        { nombre: 'Presupuestos', total: totalPres, importe: Math.round(Number(p?.importe || 0) * 100) / 100, aceptados: Number(p?.aceptados || 0), rechazados: Number(p?.rechazados || 0), caducados: Number(p?.caducados || 0) },
        { nombre: 'Pedidos', total: totalPed, importe: Math.round(Number(pe?.importe || 0) * 100) / 100, servidos: Number(pe?.servidos || 0), cancelados: Number(pe?.cancelados || 0) },
        { nombre: 'Albaranes', total: totalAlb, importe: Math.round(Number(a?.importe || 0) * 100) / 100, facturados: Number(a?.facturados || 0) },
        { nombre: 'Facturas', total: totalFac, importe: Math.round(Number(f?.importe || 0) * 100) / 100, cobradas: Number(f?.cobradas || 0) },
      ],
      conversiones: {
        presupuestoAPedido: totalPres > 0 ? Math.round((Number(convPaP[0]?.total || 0) / totalPres) * 10000) / 100 : 0,
        presupuestoAFactura: totalPres > 0 ? Math.round((Number(convPaF[0]?.total || 0) / totalPres) * 10000) / 100 : 0,
        albaranAFactura: totalAlb > 0 ? Math.round((Number(convAaF[0]?.total || 0) / totalAlb) * 10000) / 100 : 0,
        facturaACobrada: totalFac > 0 ? Math.round((Number(f?.cobradas || 0) / totalFac) * 10000) / 100 : 0,
      },
      valorPipeline: Math.round((Number(p?.importe || 0) + Number(pe?.importe || 0)) * 100) / 100,
    });
  } catch (error: any) {
    console.error('BI embudo-ventas error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 12. GET /rentabilidad-clientes - Profitability per client
router.get('/rentabilidad-clientes', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        c.id, c.nombre, c."cifNif",
        SUM(lf."precioUnitario" * lf.cantidad * (1 - COALESCE(lf.descuento, 0) / 100))::float AS ingresos,
        SUM(COALESCE(a."precioCoste", 0) * lf.cantidad)::float AS coste,
        COUNT(DISTINCT f.id)::int AS num_facturas,
        SUM(lf.cantidad)::float AS unidades
      FROM lineas_factura lf
      JOIN facturas f ON f.id = lf."facturaId"
      JOIN clientes c ON c.id = f."clienteId"
      LEFT JOIN articulos a ON a.id = lf."articuloId"
      WHERE f.estado != 'ANULADA'
        AND f."esAbono" = false
        AND EXTRACT(YEAR FROM f.fecha) = $1
      GROUP BY c.id, c.nombre, c."cifNif"
      ORDER BY ingresos DESC
      LIMIT $2
    `, year, limit);

    const clientes = rows.map((r: any) => {
      const ingresos = Math.round(Number(r.ingresos || 0) * 100) / 100;
      const coste = Math.round(Number(r.coste || 0) * 100) / 100;
      const margenBruto = Math.round((ingresos - coste) * 100) / 100;
      const margenPct = ingresos > 0 ? Math.round(((ingresos - coste) / ingresos) * 10000) / 100 : 0;
      return {
        id: r.id, nombre: r.nombre, cifNif: r.cifNif,
        ingresos, coste, margenBruto, margenPct,
        numFacturas: r.num_facturas,
        unidades: Math.round(Number(r.unidades || 0) * 100) / 100,
      };
    });

    const totales = clientes.reduce((acc: any, c: any) => ({
      ingresos: acc.ingresos + c.ingresos,
      coste: acc.coste + c.coste,
      margenBruto: acc.margenBruto + c.margenBruto,
    }), { ingresos: 0, coste: 0, margenBruto: 0 });

    res.json({
      year,
      clientes,
      totales: {
        ...totales,
        ingresos: Math.round(totales.ingresos * 100) / 100,
        coste: Math.round(totales.coste * 100) / 100,
        margenBruto: Math.round(totales.margenBruto * 100) / 100,
        margenPct: totales.ingresos > 0 ? Math.round(((totales.ingresos - totales.coste) / totales.ingresos) * 10000) / 100 : 0,
      },
    });
  } catch (error: any) {
    console.error('BI rentabilidad-clientes error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 13. GET /cohort-clientes - Client cohort retention analysis
router.get('/cohort-clientes', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      WITH primera_compra AS (
        SELECT "clienteId", DATE_TRUNC('month', MIN(fecha))::date AS mes_captacion
        FROM facturas WHERE estado != 'ANULADA' AND "esAbono" = false
        GROUP BY "clienteId"
      ),
      actividad AS (
        SELECT DISTINCT f."clienteId", DATE_TRUNC('month', f.fecha)::date AS mes_activo
        FROM facturas f WHERE f.estado != 'ANULADA' AND f."esAbono" = false
          AND EXTRACT(YEAR FROM f.fecha) >= $1 - 1
      )
      SELECT
        pc.mes_captacion,
        a.mes_activo,
        COUNT(DISTINCT a."clienteId")::int AS clientes_activos
      FROM primera_compra pc
      JOIN actividad a ON a."clienteId" = pc."clienteId"
      WHERE EXTRACT(YEAR FROM pc.mes_captacion) >= $1 - 2
      GROUP BY pc.mes_captacion, a.mes_activo
      ORDER BY pc.mes_captacion, a.mes_activo
    `, year);

    const cohortes: Record<string, Record<string, number>> = {};
    for (const r of rows) {
      const captacion = new Date(r.mes_captacion).toISOString().slice(0, 7);
      const activo = new Date(r.mes_activo).toISOString().slice(0, 7);
      if (!cohortes[captacion]) cohortes[captacion] = {};
      cohortes[captacion][activo] = Number(r.clientes_activos);
    }

    res.json({ year, cohortes });
  } catch (error: any) {
    console.error('BI cohort-clientes error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 14. GET /aging-proveedores - Supplier aging (accounts payable)
router.get('/aging-proveedores', async (req: any, res: Response) => {
  try {
    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        p.id, p.nombre, p."cifNif",
        SUM(CASE WHEN fc.total - COALESCE(pagado.total_pagado, 0) > 0.01 THEN fc.total - COALESCE(pagado.total_pagado, 0) ELSE 0 END)::float AS pendiente,
        SUM(CASE
          WHEN fc.total - COALESCE(pagado.total_pagado, 0) > 0.01
            AND fc."fechaVencimiento" >= CURRENT_DATE THEN fc.total - COALESCE(pagado.total_pagado, 0)
          ELSE 0 END)::float AS corriente,
        SUM(CASE
          WHEN fc.total - COALESCE(pagado.total_pagado, 0) > 0.01
            AND fc."fechaVencimiento" < CURRENT_DATE
            AND fc."fechaVencimiento" >= CURRENT_DATE - INTERVAL '30 days' THEN fc.total - COALESCE(pagado.total_pagado, 0)
          ELSE 0 END)::float AS de1a30,
        SUM(CASE
          WHEN fc.total - COALESCE(pagado.total_pagado, 0) > 0.01
            AND fc."fechaVencimiento" < CURRENT_DATE - INTERVAL '30 days'
            AND fc."fechaVencimiento" >= CURRENT_DATE - INTERVAL '60 days' THEN fc.total - COALESCE(pagado.total_pagado, 0)
          ELSE 0 END)::float AS de31a60,
        SUM(CASE
          WHEN fc.total - COALESCE(pagado.total_pagado, 0) > 0.01
            AND fc."fechaVencimiento" < CURRENT_DATE - INTERVAL '60 days' THEN fc.total - COALESCE(pagado.total_pagado, 0)
          ELSE 0 END)::float AS masde60
      FROM facturas_compra fc
      JOIN proveedores p ON p.id = fc."proveedorId"
      LEFT JOIN LATERAL (
        SELECT SUM(pg.importe) AS total_pagado
        FROM pagos pg WHERE pg."facturaId" = fc.id
      ) pagado ON true
      WHERE fc.estado != 'ANULADA'
      GROUP BY p.id, p.nombre, p."cifNif"
      HAVING SUM(CASE WHEN fc.total - COALESCE(pagado.total_pagado, 0) > 0.01 THEN 1 ELSE 0 END) > 0
      ORDER BY pendiente DESC
    `);

    const round = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
    const proveedores = rows.map((r: any) => ({
      id: r.id, nombre: r.nombre, cifNif: r.cifNif,
      pendiente: round(r.pendiente), corriente: round(r.corriente),
      de1a30: round(r.de1a30), de31a60: round(r.de31a60), masde60: round(r.masde60),
    }));

    const totales = proveedores.reduce((acc, p) => ({
      pendiente: acc.pendiente + p.pendiente,
      corriente: acc.corriente + p.corriente,
      de1a30: acc.de1a30 + p.de1a30,
      de31a60: acc.de31a60 + p.de31a60,
      masde60: acc.masde60 + p.masde60,
    }), { pendiente: 0, corriente: 0, de1a30: 0, de31a60: 0, masde60: 0 });

    res.json({
      proveedores,
      totales: {
        pendiente: round(totales.pendiente),
        corriente: round(totales.corriente),
        de1a30: round(totales.de1a30),
        de31a60: round(totales.de31a60),
        masde60: round(totales.masde60),
      },
    });
  } catch (error: any) {
    console.error('BI aging-proveedores error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 15. GET /health-check - Business health monitoring with alerts
router.get('/health-check', async (req: any, res: Response) => {
  try {
    const ahora = new Date();
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const inicioMesAnt = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
    const finMesAnt = new Date(ahora.getFullYear(), ahora.getMonth(), 0);

    const [
      ventasMes, ventasMesAnt, facturasVencidas, stockBajo,
      pedidosSinServir, presupSinResponder, cobrosHoy, ventasHoy
    ] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COALESCE(SUM(total), 0)::float AS total, COUNT(*)::int AS count
        FROM facturas WHERE estado != 'ANULADA' AND "esAbono" = false AND fecha >= $1
      `, inicioMes),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COALESCE(SUM(total), 0)::float AS total, COUNT(*)::int AS count
        FROM facturas WHERE estado != 'ANULADA' AND "esAbono" = false AND fecha >= $1 AND fecha <= $2
      `, inicioMesAnt, finMesAnt),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS count, COALESCE(SUM(importe - "importePagado"), 0)::float AS total
        FROM vencimientos WHERE estado = 'VENCIDO' AND "importePagado" < importe
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS count FROM articulos
        WHERE "controlStock" = true AND activo = true AND "stockActual" <= "stockMinimo"
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS count, COALESCE(SUM(total), 0)::float AS total
        FROM pedidos_venta WHERE estado IN ('PENDIENTE', 'EN_PROCESO', 'PARCIALMENTE_SERVIDO')
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS count, COALESCE(SUM(total), 0)::float AS total
        FROM presupuestos WHERE estado IN ('BORRADOR', 'ENVIADO')
          AND fecha >= CURRENT_DATE - INTERVAL '30 days'
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*)::int AS count, COALESCE(SUM(importe), 0)::float AS total
        FROM cobros WHERE fecha >= CURRENT_DATE AND fecha < CURRENT_DATE + INTERVAL '1 day'
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COALESCE(SUM(total), 0)::float AS total, COUNT(*)::int AS count
        FROM facturas WHERE estado != 'ANULADA' AND "esAbono" = false
          AND fecha >= CURRENT_DATE AND fecha < CURRENT_DATE + INTERVAL '1 day'
      `),
    ]);

    const round = (n: number) => Math.round((Number(n) || 0) * 100) / 100;
    const vMes = round(ventasMes[0]?.total);
    const vMesAnt = round(ventasMesAnt[0]?.total);
    const variacionVentas = vMesAnt > 0 ? round(((vMes - vMesAnt) / vMesAnt) * 100) : 0;

    const alertas: { tipo: string; nivel: 'info' | 'warning' | 'danger'; titulo: string; detalle: string; enlace?: string }[] = [];

    const nVencidas = Number(facturasVencidas[0]?.count || 0);
    const importeVencido = round(facturasVencidas[0]?.total);
    if (nVencidas > 0) {
      alertas.push({
        tipo: 'cobranza', nivel: importeVencido > 10000 ? 'danger' : 'warning',
        titulo: `${nVencidas} facturas vencidas`,
        detalle: `${importeVencido.toLocaleString('es-ES')} € pendientes de cobro`,
        enlace: '/tesoreria/impagados',
      });
    }

    const nStockBajo = Number(stockBajo[0]?.count || 0);
    if (nStockBajo > 0) {
      alertas.push({
        tipo: 'stock', nivel: nStockBajo > 10 ? 'danger' : 'warning',
        titulo: `${nStockBajo} artículos bajo stock mínimo`,
        detalle: 'Revisar reposición de inventario',
        enlace: '/almacen/reposicion',
      });
    }

    const nPedidos = Number(pedidosSinServir[0]?.count || 0);
    if (nPedidos > 0) {
      alertas.push({
        tipo: 'pedidos', nivel: nPedidos > 20 ? 'warning' : 'info',
        titulo: `${nPedidos} pedidos pendientes de servir`,
        detalle: `${round(pedidosSinServir[0]?.total).toLocaleString('es-ES')} € en pedidos abiertos`,
        enlace: '/ventas/pedidos',
      });
    }

    if (variacionVentas < -20) {
      alertas.push({
        tipo: 'ventas', nivel: 'danger',
        titulo: `Ventas cayendo ${Math.abs(variacionVentas).toFixed(0)}%`,
        detalle: `Este mes: ${vMes.toLocaleString('es-ES')} € vs anterior: ${vMesAnt.toLocaleString('es-ES')} €`,
        enlace: '/informes/bi',
      });
    }

    res.json({
      resumen: {
        ventasMes: vMes, ventasMesAnterior: vMesAnt, variacionVentas,
        ventasHoy: round(ventasHoy[0]?.total), facturasHoy: Number(ventasHoy[0]?.count || 0),
        cobrosHoy: round(cobrosHoy[0]?.total), nCobrosHoy: Number(cobrosHoy[0]?.count || 0),
        facturasVencidas: nVencidas, importeVencido,
        stockBajo: nStockBajo,
        pedidosPendientes: nPedidos, importePedidos: round(pedidosSinServir[0]?.total),
        presupuestosPendientes: Number(presupSinResponder[0]?.count || 0),
        importePresupuestos: round(presupSinResponder[0]?.total),
      },
      alertas,
      timestamp: ahora.toISOString(),
    });
  } catch (error: any) {
    console.error('BI health-check error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// 25. Project profitability analytics
// ============================================
router.get('/rentabilidad-proyectos', async (req: any, res: Response) => {
  try {
    const proyectos: any[] = await prisma.$queryRawUnsafe(`
      SELECT
        p.id, p.nombre, p.estado, p.presupuesto,
        p."fechaInicio", p."fechaFin",
        cl.nombre as "clienteNombre",
        COUNT(DISTINCT t.id) as "totalTareas",
        COUNT(DISTINCT CASE WHEN t.estado = 'DONE' THEN t.id END) as "tareasCompletadas",
        COALESCE(SUM(h.horas), 0) as "horasTotal",
        COALESCE(SUM(CASE WHEN h.facturable THEN h.horas ELSE 0 END), 0) as "horasFacturables"
      FROM proyectos p
      LEFT JOIN clientes cl ON cl.id = p."clienteId"
      LEFT JOIN tareas_proyecto t ON t."proyectoId" = p.id
      LEFT JOIN horas_proyecto h ON h."proyectoId" = p.id
      GROUP BY p.id, p.nombre, p.estado, p.presupuesto, p."fechaInicio", p."fechaFin", cl.nombre
      ORDER BY p."createdAt" DESC
    `);

    const tarifaHora = 50;
    const result = proyectos.map((p: any) => {
      const horasTotal = Number(p.horasTotal) || 0;
      const horasFacturables = Number(p.horasFacturables) || 0;
      const costeReal = horasTotal * tarifaHora;
      const ingresoEstimado = horasFacturables * tarifaHora;
      const presupuesto = Number(p.presupuesto) || 0;
      const margen = presupuesto > 0 ? ((presupuesto - costeReal) / presupuesto) * 100 : 0;
      const totalTareas = Number(p.totalTareas) || 0;
      const tareasCompletadas = Number(p.tareasCompletadas) || 0;
      const progreso = totalTareas > 0 ? Math.round((tareasCompletadas / totalTareas) * 100) : 0;

      return {
        id: p.id,
        nombre: p.nombre,
        estado: p.estado,
        cliente: p.clienteNombre,
        presupuesto,
        costeReal: Math.round(costeReal * 100) / 100,
        ingresoEstimado: Math.round(ingresoEstimado * 100) / 100,
        margen: Math.round(margen * 100) / 100,
        horasTotal,
        horasFacturables,
        progreso,
        totalTareas,
        tareasCompletadas,
        fechaInicio: p.fechaInicio,
        fechaFin: p.fechaFin,
      };
    });

    const totales = {
      proyectos: result.length,
      activos: result.filter(r => r.estado === 'ACTIVO').length,
      presupuestoTotal: result.reduce((s, r) => s + r.presupuesto, 0),
      costeTotal: result.reduce((s, r) => s + r.costeReal, 0),
      horasTotal: result.reduce((s, r) => s + r.horasTotal, 0),
      margenMedio: result.length > 0 ? result.reduce((s, r) => s + r.margen, 0) / result.length : 0,
    };

    res.json({ proyectos: result, totales });
  } catch (error: any) {
    console.error('BI rentabilidad-proyectos error:', error);
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// 26. Sales velocity and conversion timing
// ============================================
router.get('/velocidad-ventas', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();

    const presupToFactura: any[] = await prisma.$queryRawUnsafe(`
      SELECT
        EXTRACT(MONTH FROM f.fecha) as mes,
        COUNT(f.id) as facturas,
        AVG(EXTRACT(DAY FROM (f.fecha - pr.fecha))) as "diasPromedio",
        SUM(f.total) as "volumen"
      FROM facturas f
      JOIN facturas_albaranes fa ON fa."facturaId" = f.id
      JOIN albaranes_venta av ON av.id = fa."albaranId"
      JOIN pedidos_venta pv ON pv.id = av."pedidoId"
      JOIN presupuestos pr ON pr.id = pv."presupuestoId"
      WHERE EXTRACT(YEAR FROM f.fecha) = $1
      GROUP BY EXTRACT(MONTH FROM f.fecha)
      ORDER BY mes
    `, year);

    const pedidoToAlbaran: any[] = await prisma.$queryRawUnsafe(`
      SELECT
        EXTRACT(MONTH FROM av.fecha) as mes,
        COUNT(av.id) as albaranes,
        AVG(EXTRACT(DAY FROM (av.fecha - pv.fecha))) as "diasPromedio"
      FROM albaranes_venta av
      JOIN pedidos_venta pv ON pv.id = av."pedidoId"
      WHERE EXTRACT(YEAR FROM av.fecha) = $1
      GROUP BY EXTRACT(MONTH FROM av.fecha)
      ORDER BY mes
    `, year);

    const meses = Array.from({ length: 12 }, (_, i) => {
      const m = i + 1;
      const pf = presupToFactura.find((r: any) => Number(r.mes) === m);
      const pa = pedidoToAlbaran.find((r: any) => Number(r.mes) === m);
      return {
        mes: m,
        mesNombre: new Date(year, i).toLocaleDateString('es-ES', { month: 'short' }),
        diasPresupToFactura: pf ? Math.round(Number(pf.diasPromedio)) : null,
        facturas: pf ? Number(pf.facturas) : 0,
        volumen: pf ? Math.round(Number(pf.volumen) * 100) / 100 : 0,
        diasPedidoToAlbaran: pa ? Math.round(Number(pa.diasPromedio)) : null,
        albaranes: pa ? Number(pa.albaranes) : 0,
      };
    });

    res.json({ year, meses });
  } catch (error: any) {
    console.error('BI velocidad-ventas error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 27. Full comparison — YoY with compras, cobros, clientes, margen
router.get('/comparativa-completa', async (req: any, res: Response) => {
  try {
    const year1 = parseInt(req.query.year1 as string) || new Date().getFullYear() - 1;
    const year2 = parseInt(req.query.year2 as string) || new Date().getFullYear();

    const sql = `
      WITH ventas_mes AS (
        SELECT EXTRACT(YEAR FROM fecha)::int AS yr,
               EXTRACT(MONTH FROM fecha)::int AS mes,
               COUNT(*)::int AS num_facturas,
               COALESCE(SUM(total),0)::float AS total_ventas,
               COALESCE(AVG(total),0)::float AS ticket_medio
        FROM facturas
        WHERE estado NOT IN ('ANULADA')
          AND EXTRACT(YEAR FROM fecha) IN ($1, $2)
        GROUP BY yr, mes
      ),
      compras_mes AS (
        SELECT EXTRACT(YEAR FROM fecha)::int AS yr,
               EXTRACT(MONTH FROM fecha)::int AS mes,
               COALESCE(SUM(total),0)::float AS total_compras
        FROM facturas_compra
        WHERE EXTRACT(YEAR FROM fecha) IN ($1, $2)
        GROUP BY yr, mes
      ),
      cobros_mes AS (
        SELECT EXTRACT(YEAR FROM fecha)::int AS yr,
               EXTRACT(MONTH FROM fecha)::int AS mes,
               COALESCE(SUM(importe),0)::float AS total_cobros
        FROM cobros
        WHERE EXTRACT(YEAR FROM fecha) IN ($1, $2)
        GROUP BY yr, mes
      ),
      clientes_mes AS (
        SELECT EXTRACT(YEAR FROM "createdAt")::int AS yr,
               EXTRACT(MONTH FROM "createdAt")::int AS mes,
               COUNT(*)::int AS nuevos_clientes
        FROM clientes
        WHERE EXTRACT(YEAR FROM "createdAt") IN ($1, $2)
        GROUP BY yr, mes
      )
      SELECT
        COALESCE(v.yr, c.yr, co.yr, cl.yr) AS year,
        COALESCE(v.mes, c.mes, co.mes, cl.mes) AS mes,
        COALESCE(v.num_facturas, 0) AS facturas,
        ROUND(COALESCE(v.total_ventas, 0)::numeric, 2) AS ventas,
        ROUND(COALESCE(v.ticket_medio, 0)::numeric, 2) AS ticket_medio,
        ROUND(COALESCE(c.total_compras, 0)::numeric, 2) AS compras,
        ROUND(COALESCE(co.total_cobros, 0)::numeric, 2) AS cobros,
        COALESCE(cl.nuevos_clientes, 0) AS nuevos_clientes,
        ROUND((COALESCE(v.total_ventas,0) - COALESCE(c.total_compras,0))::numeric, 2) AS margen
      FROM ventas_mes v
      FULL OUTER JOIN compras_mes c ON v.yr = c.yr AND v.mes = c.mes
      FULL OUTER JOIN cobros_mes co ON COALESCE(v.yr,c.yr) = co.yr AND COALESCE(v.mes,c.mes) = co.mes
      FULL OUTER JOIN clientes_mes cl ON COALESCE(v.yr,c.yr,co.yr) = cl.yr AND COALESCE(v.mes,c.mes,co.mes) = cl.mes
      ORDER BY year, mes
    `;

    const rows: any[] = await prisma.$queryRawUnsafe(sql, year1, year2);
    const meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];

    const porMes = meses.map((nombre, i) => {
      const m = i + 1;
      const r1 = rows.find(r => Number(r.year) === year1 && Number(r.mes) === m);
      const r2 = rows.find(r => Number(r.year) === year2 && Number(r.mes) === m);
      const v1 = Number(r1?.ventas || 0);
      const v2 = Number(r2?.ventas || 0);
      const variacion = v1 > 0 ? ((v2 - v1) / v1 * 100) : (v2 > 0 ? 100 : 0);
      return {
        mes: m, nombre,
        [year1]: { ventas: v1, compras: Number(r1?.compras || 0), cobros: Number(r1?.cobros || 0), facturas: Number(r1?.facturas || 0), ticketMedio: Number(r1?.ticket_medio || 0), nuevosClientes: Number(r1?.nuevos_clientes || 0), margen: Number(r1?.margen || 0) },
        [year2]: { ventas: v2, compras: Number(r2?.compras || 0), cobros: Number(r2?.cobros || 0), facturas: Number(r2?.facturas || 0), ticketMedio: Number(r2?.ticket_medio || 0), nuevosClientes: Number(r2?.nuevos_clientes || 0), margen: Number(r2?.margen || 0) },
        variacionVentas: Math.round(variacion * 10) / 10,
      };
    });

    const totalYear = (y: number) => {
      const yRows = rows.filter(r => Number(r.year) === y);
      return {
        ventas: yRows.reduce((s, r) => s + Number(r.ventas || 0), 0),
        compras: yRows.reduce((s, r) => s + Number(r.compras || 0), 0),
        cobros: yRows.reduce((s, r) => s + Number(r.cobros || 0), 0),
        facturas: yRows.reduce((s, r) => s + Number(r.facturas || 0), 0),
        nuevosClientes: yRows.reduce((s, r) => s + Number(r.nuevos_clientes || 0), 0),
      };
    };

    const t1 = totalYear(year1);
    const t2 = totalYear(year2);
    const crecimiento = t1.ventas > 0 ? ((t2.ventas - t1.ventas) / t1.ventas * 100) : 0;

    res.json({
      year1, year2, meses: porMes,
      totales: { [year1]: t1, [year2]: t2, crecimientoVentas: Math.round(crecimiento * 10) / 10 },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
