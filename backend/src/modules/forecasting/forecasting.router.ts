import { Router, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

function linearRegression(data: { x: number; y: number }[]) {
  const n = data.length;
  if (n < 2) return { slope: 0, intercept: data[0]?.y || 0 };
  const sumX = data.reduce((s, d) => s + d.x, 0);
  const sumY = data.reduce((s, d) => s + d.y, 0);
  const sumXY = data.reduce((s, d) => s + d.x * d.y, 0);
  const sumX2 = data.reduce((s, d) => s + d.x * d.x, 0);
  const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX) || 0;
  const intercept = (sumY - slope * sumX) / n;
  return { slope, intercept };
}

function movingAverage(values: number[], window: number) {
  const result: number[] = [];
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - window + 1);
    const slice = values.slice(start, i + 1);
    result.push(slice.reduce((a, b) => a + b, 0) / slice.length);
  }
  return result;
}

router.get('/ventas', async (req: any, res: Response) => {
  try {
    const mesesHistorico = parseInt(req.query.meses as string) || 12;
    const mesesForecast = parseInt(req.query.forecast as string) || 3;
    const hoy = new Date();

    const desde = new Date(hoy.getFullYear(), hoy.getMonth() - mesesHistorico, 1);

    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: desde }, estado: { not: 'ANULADA' } },
      select: { fecha: true, total: true },
      orderBy: { fecha: 'asc' },
    });

    const mesesMap = new Map<string, { total: number; count: number }>();
    for (const f of facturas) {
      const key = `${f.fecha.getFullYear()}-${String(f.fecha.getMonth() + 1).padStart(2, '0')}`;
      const existing = mesesMap.get(key) || { total: 0, count: 0 };
      existing.total += Number(f.total);
      existing.count++;
      mesesMap.set(key, existing);
    }

    const historico = Array.from(mesesMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mes, data], idx) => ({ mes, ...data, index: idx }));

    const totales = historico.map(h => h.total);
    const ma3 = movingAverage(totales, 3);
    const regression = linearRegression(historico.map((h, i) => ({ x: i, y: h.total })));

    const forecast = [];
    for (let i = 1; i <= mesesForecast; i++) {
      const nextIdx = historico.length + i - 1;
      const predicted = Math.max(0, regression.slope * nextIdx + regression.intercept);
      const mesDate = new Date(hoy.getFullYear(), hoy.getMonth() + i, 1);
      const mes = `${mesDate.getFullYear()}-${String(mesDate.getMonth() + 1).padStart(2, '0')}`;
      forecast.push({
        mes,
        totalPredicho: Math.round(predicted * 100) / 100,
        confianza: Math.max(0.5, 1 - (i * 0.1)),
      });
    }

    const tendenciaMensual = regression.slope;
    const mediaHistorica = totales.length > 0 ? totales.reduce((a, b) => a + b, 0) / totales.length : 0;

    res.json({
      historico: historico.map((h, i) => ({ ...h, mediaMovil: Math.round(ma3[i] * 100) / 100 })),
      forecast,
      estadisticas: {
        tendenciaMensual: Math.round(tendenciaMensual * 100) / 100,
        mediaHistorica: Math.round(mediaHistorica * 100) / 100,
        mejorMes: historico.reduce((best, h) => h.total > (best?.total || 0) ? h : best, historico[0]),
        peorMes: historico.reduce((worst, h) => h.total < (worst?.total || Infinity) ? h : worst, historico[0]),
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/cashflow', async (req: any, res: Response) => {
  try {
    const meses = parseInt(req.query.meses as string) || 6;
    const hoy = new Date();
    const desde = new Date(hoy.getFullYear(), hoy.getMonth() - meses, 1);

    const [cobros, pagos, facturasPendientes] = await Promise.all([
      prisma.cobro.findMany({
        where: { fecha: { gte: desde } },
        select: { fecha: true, importe: true },
        orderBy: { fecha: 'asc' },
      }),
      prisma.pago.findMany({
        where: { fecha: { gte: desde } },
        select: { fecha: true, importe: true },
        orderBy: { fecha: 'asc' },
      }),
      prisma.factura.findMany({
        where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
        select: { total: true, totalPagado: true, fechaVencimiento: true },
      }),
    ]);

    const flujoMensual = new Map<string, { ingresos: number; gastos: number }>();

    for (const c of cobros) {
      const key = `${c.fecha.getFullYear()}-${String(c.fecha.getMonth() + 1).padStart(2, '0')}`;
      const existing = flujoMensual.get(key) || { ingresos: 0, gastos: 0 };
      existing.ingresos += Number(c.importe);
      flujoMensual.set(key, existing);
    }

    for (const p of pagos) {
      const key = `${p.fecha.getFullYear()}-${String(p.fecha.getMonth() + 1).padStart(2, '0')}`;
      const existing = flujoMensual.get(key) || { ingresos: 0, gastos: 0 };
      existing.gastos += Number(p.importe);
      flujoMensual.set(key, existing);
    }

    const historico = Array.from(flujoMensual.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([mes, data]) => ({
        mes,
        ingresos: Math.round(data.ingresos * 100) / 100,
        gastos: Math.round(data.gastos * 100) / 100,
        neto: Math.round((data.ingresos - data.gastos) * 100) / 100,
      }));

    let acumulado = 0;
    const conAcumulado = historico.map(h => {
      acumulado += h.neto;
      return { ...h, acumulado: Math.round(acumulado * 100) / 100 };
    });

    const cobrosPendientes = facturasPendientes.reduce((s, f) => s + Number(f.total) - Number(f.totalPagado || 0), 0);
    const vencePronto = facturasPendientes
      .filter(f => f.fechaVencimiento && f.fechaVencimiento <= new Date(hoy.getTime() + 30 * 86400000))
      .reduce((s, f) => s + Number(f.total) - Number(f.totalPagado || 0), 0);

    res.json({
      historico: conAcumulado,
      pendientes: {
        totalPorCobrar: Math.round(cobrosPendientes * 100) / 100,
        vencePronto30d: Math.round(vencePronto * 100) / 100,
      },
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/demanda', async (req: any, res: Response) => {
  try {
    const meses = parseInt(req.query.meses as string) || 6;
    const top = parseInt(req.query.top as string) || 10;
    const hoy = new Date();
    const desde = new Date(hoy.getFullYear(), hoy.getMonth() - meses, 1);

    const lineas = await prisma.lineaFactura.findMany({
      where: { factura: { fecha: { gte: desde }, estado: { not: 'ANULADA' } } },
      select: {
        articuloId: true,
        cantidad: true,
        factura: { select: { fecha: true } },
        articulo: { select: { nombre: true, referencia: true, stockActual: true, stockMinimo: true } },
      },
    });

    const articuloMap = new Map<string, { nombre: string; referencia: string; stockActual: number; stockMinimo: number; ventasMensuales: Map<string, number>; totalVendido: number }>();

    for (const l of lineas) {
      if (!l.articuloId) continue;
      const existing = articuloMap.get(l.articuloId) || {
        nombre: l.articulo?.nombre || '',
        referencia: l.articulo?.referencia || '',
        stockActual: l.articulo?.stockActual || 0,
        stockMinimo: l.articulo?.stockMinimo || 0,
        ventasMensuales: new Map(),
        totalVendido: 0,
      };
      const mesKey = `${l.factura.fecha.getFullYear()}-${String(l.factura.fecha.getMonth() + 1).padStart(2, '0')}`;
      const cant = Number(l.cantidad);
      existing.ventasMensuales.set(mesKey, (existing.ventasMensuales.get(mesKey) || 0) + cant);
      existing.totalVendido += cant;
      articuloMap.set(l.articuloId, existing);
    }

    const articulos = Array.from(articuloMap.entries())
      .map(([id, data]) => {
        const ventasArray = Array.from(data.ventasMensuales.values());
        const mediaVentasMes = ventasArray.length > 0 ? ventasArray.reduce((a, b) => a + b, 0) / ventasArray.length : 0;
        const mesesStock = mediaVentasMes > 0 ? data.stockActual / mediaVentasMes : Infinity;

        return {
          id,
          nombre: data.nombre,
          referencia: data.referencia,
          stockActual: data.stockActual,
          stockMinimo: data.stockMinimo,
          totalVendido: Math.round(data.totalVendido * 100) / 100,
          mediaVentasMes: Math.round(mediaVentasMes * 100) / 100,
          mesesStock: mesesStock === Infinity ? null : Math.round(mesesStock * 10) / 10,
          necesitaReposicion: mesesStock < 2 || data.stockActual <= data.stockMinimo,
        };
      })
      .sort((a, b) => b.totalVendido - a.totalVendido)
      .slice(0, top);

    const necesitanReposicion = articulos.filter(a => a.necesitaReposicion);

    res.json({
      topArticulos: articulos,
      alertasReposicion: necesitanReposicion,
      totalArticulosAnalizados: articuloMap.size,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/estacionalidad', async (req: any, res: Response) => {
  try {
    const facturas = await prisma.factura.findMany({
      where: { estado: { not: 'ANULADA' } },
      select: { fecha: true, total: true },
    });

    const porMes: Record<number, { total: number; count: number; años: Set<number> }> = {};
    for (let m = 1; m <= 12; m++) porMes[m] = { total: 0, count: 0, años: new Set() };

    for (const f of facturas) {
      const m = f.fecha.getMonth() + 1;
      porMes[m].total += Number(f.total);
      porMes[m].count++;
      porMes[m].años.add(f.fecha.getFullYear());
    }

    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const estacionalidad = Object.entries(porMes).map(([m, data]) => ({
      mes: parseInt(m),
      nombre: meses[parseInt(m) - 1],
      totalHistorico: Math.round(data.total * 100) / 100,
      mediaAnual: data.años.size > 0 ? Math.round((data.total / data.años.size) * 100) / 100 : 0,
      facturas: data.count,
    }));

    const maxMedia = Math.max(...estacionalidad.map(e => e.mediaAnual));
    const estacionalidadConIndice = estacionalidad.map(e => ({
      ...e,
      indiceEstacional: maxMedia > 0 ? Math.round((e.mediaAnual / maxMedia) * 100) : 0,
    }));

    res.json({ estacionalidad: estacionalidadConIndice });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/cobros', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    const en90dias = new Date(hoy.getTime() + 90 * 86400000);

    const [vencimientos, facturasTotal, facturasCobradas] = await Promise.all([
      prisma.vencimiento.findMany({
        where: {
          estado: { in: ['PENDIENTE', 'VENCIDO'] },
          fechaVencimiento: { lte: en90dias },
        },
        select: { importe: true, fechaVencimiento: true, estado: true },
        orderBy: { fechaVencimiento: 'asc' },
      }),
      prisma.factura.count({
        where: { estado: { not: 'ANULADA' }, fecha: { gte: new Date(hoy.getFullYear() - 1, hoy.getMonth(), 1) } },
      }),
      prisma.factura.count({
        where: { estado: 'COBRADA', fecha: { gte: new Date(hoy.getFullYear() - 1, hoy.getMonth(), 1) } },
      }),
    ]);

    const tasaCobro = facturasTotal > 0 ? Math.round((facturasCobradas / facturasTotal) * 1000) / 10 : 0;

    const semanas: { semana: string; desde: string; hasta: string; esperado: number; cobrable: number; numVencimientos: number }[] = [];
    for (let w = 0; w < 13; w++) {
      const desde = new Date(hoy.getTime() + w * 7 * 86400000);
      const hasta = new Date(desde.getTime() + 7 * 86400000);
      const label = `S${w + 1}`;
      let esperado = 0;
      let count = 0;
      for (const v of vencimientos) {
        const t = v.fechaVencimiento.getTime();
        if (t >= desde.getTime() && t < hasta.getTime()) {
          esperado += Number(v.importe);
          count++;
        }
      }
      const cobrable = Math.round(esperado * (tasaCobro / 100) * 100) / 100;
      semanas.push({
        semana: label,
        desde: desde.toISOString().slice(0, 10),
        hasta: hasta.toISOString().slice(0, 10),
        esperado: Math.round(esperado * 100) / 100,
        cobrable,
        numVencimientos: count,
      });
    }

    const totalEsperado = semanas.reduce((s, w) => s + w.esperado, 0);
    const totalCobrable = semanas.reduce((s, w) => s + w.cobrable, 0);

    res.json({ semanas, tasaCobro, totalEsperado, totalCobrable });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/clientes-riesgo', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    const hace3meses = new Date(hoy.getFullYear(), hoy.getMonth() - 3, 1);
    const hace6meses = new Date(hoy.getFullYear(), hoy.getMonth() - 6, 1);

    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: hace6meses }, estado: { not: 'ANULADA' } },
      select: {
        clienteId: true,
        fecha: true,
        total: true,
        estado: true,
        totalPagado: true,
        fechaVencimiento: true,
        cliente: { select: { id: true, nombre: true, cifNif: true } },
      },
    });

    const clienteMap = new Map<string, {
      nombre: string;
      cifNif: string;
      ventasRecientes: number;
      ventasAnteriores: number;
      deudaPendiente: number;
      ultimaCompra: Date | null;
      facturasVencidas: number;
    }>();

    for (const f of facturas) {
      const cid = f.clienteId;
      if (!clienteMap.has(cid)) {
        clienteMap.set(cid, {
          nombre: f.cliente?.nombre || 'Desconocido',
          cifNif: f.cliente?.cifNif || '',
          ventasRecientes: 0,
          ventasAnteriores: 0,
          deudaPendiente: 0,
          ultimaCompra: null,
          facturasVencidas: 0,
        });
      }
      const c = clienteMap.get(cid)!;

      if (f.fecha >= hace3meses) {
        c.ventasRecientes += Number(f.total);
      } else {
        c.ventasAnteriores += Number(f.total);
      }

      if (f.estado === 'VENCIDA' || (f.estado === 'EMITIDA' && f.fechaVencimiento && f.fechaVencimiento < hoy)) {
        c.deudaPendiente += Number(f.total) - Number(f.totalPagado || 0);
        c.facturasVencidas++;
      }

      if (!c.ultimaCompra || f.fecha > c.ultimaCompra) {
        c.ultimaCompra = f.fecha;
      }
    }

    const enRiesgo = Array.from(clienteMap.entries())
      .map(([clienteId, c]) => {
        const variacion = c.ventasAnteriores > 0
          ? Math.round(((c.ventasRecientes - c.ventasAnteriores) / c.ventasAnteriores) * 1000) / 10
          : 0;
        const diasSinCompra = c.ultimaCompra
          ? Math.floor((hoy.getTime() - c.ultimaCompra.getTime()) / 86400000)
          : 999;
        const enRiesgo = variacion < -50 || c.deudaPendiente > 0 || diasSinCompra > 90;
        return {
          clienteId,
          nombre: c.nombre,
          cifNif: c.cifNif,
          ventasRecientes: Math.round(c.ventasRecientes * 100) / 100,
          ventasAnteriores: Math.round(c.ventasAnteriores * 100) / 100,
          variacion,
          deudaPendiente: Math.round(c.deudaPendiente * 100) / 100,
          facturasVencidas: c.facturasVencidas,
          ultimaCompra: c.ultimaCompra?.toISOString().slice(0, 10) || null,
          diasSinCompra,
          enRiesgo,
        };
      })
      .filter(c => c.enRiesgo)
      .sort((a, b) => a.variacion - b.variacion);

    const totalDeuda = enRiesgo.reduce((s, c) => s + c.deudaPendiente, 0);

    res.json({
      enRiesgo,
      totalClientesRiesgo: enRiesgo.length,
      totalDeudaRiesgo: Math.round(totalDeuda * 100) / 100,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
