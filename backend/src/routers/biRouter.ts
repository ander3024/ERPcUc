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

export default router;
