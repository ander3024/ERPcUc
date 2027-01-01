import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

router.get('/resumen-ejecutivo', async (_req: Request, res: Response) => {
  try {
    const ahora = new Date();
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const inicioMesAnterior = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
    const finMesAnterior = new Date(ahora.getFullYear(), ahora.getMonth(), 0);
    const inicioAnio = new Date(ahora.getFullYear(), 0, 1);

    const [
      ventasMes, ventasMesAnterior, ventasAnio,
      facturasPendientes, clientesActivos, articulosActivos,
      cobrosMes, gastosMesResult, pedidosPendientes,
      presupuestosAbiertos
    ] = await Promise.all([
      prisma.factura.aggregate({ where: { fecha: { gte: inicioMes }, estado: { not: 'ANULADA' } }, _sum: { total: true }, _count: true }),
      prisma.factura.aggregate({ where: { fecha: { gte: inicioMesAnterior, lte: finMesAnterior }, estado: { not: 'ANULADA' } }, _sum: { total: true } }),
      prisma.factura.aggregate({ where: { fecha: { gte: inicioAnio }, estado: { not: 'ANULADA' } }, _sum: { total: true }, _count: true }),
      prisma.factura.aggregate({ where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA'] } }, _sum: { total: true, totalPagado: true }, _count: true }),
      prisma.cliente.count({ where: { activo: true } }),
      prisma.articulo.count({ where: { activo: true } }),
      prisma.cobro.aggregate({ where: { fecha: { gte: inicioMes }, estado: 'PAGADO' }, _sum: { importe: true } }),
      prisma.$queryRaw`SELECT COALESCE(SUM(total), 0) as total FROM facturas_compra WHERE fecha >= ${inicioMes} AND estado != 'ANULADA'` as any,
      prisma.pedidoVenta.count({ where: { estado: 'PENDIENTE' } }),
      prisma.presupuesto.count({ where: { estado: { in: ['BORRADOR', 'ENVIADO'] } } })
    ]);

    const totalVentasMes = ventasMes._sum.total || 0;
    const totalVentasMesAnt = ventasMesAnterior._sum.total || 0;
    const crecimiento = totalVentasMesAnt > 0 ? ((totalVentasMes - totalVentasMesAnt) / totalVentasMesAnt * 100) : 0;
    const pendienteCobro = (facturasPendientes._sum.total || 0) - (facturasPendientes._sum.totalPagado || 0);
    const gastosMes = gastosMesResult[0]?.total || 0;
    const margenBruto = totalVentasMes - gastosMes;

    res.json({
      financiero: {
        ventasMes: totalVentasMes,
        ventasMesAnterior: totalVentasMesAnt,
        crecimientoMensual: Math.round(crecimiento * 100) / 100,
        ventasAnio: ventasAnio._sum.total || 0,
        facturasEmitidas: ventasMes._count,
        facturasAnio: ventasAnio._count,
        pendienteCobro,
        facturasPendientes: facturasPendientes._count,
        cobrosMes: cobrosMes._sum.importe || 0,
        gastosMes,
        margenBruto,
        margenPct: totalVentasMes > 0 ? Math.round(margenBruto / totalVentasMes * 10000) / 100 : 0
      },
      comercial: {
        clientesActivos,
        articulosActivos,
        pedidosPendientes,
        presupuestosAbiertos,
        ticketMedio: ventasMes._count > 0 ? Math.round(totalVentasMes / ventasMes._count * 100) / 100 : 0
      }
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/evolucion-ventas', async (req: Request, res: Response) => {
  try {
    const meses = parseInt(req.query.meses as string) || 12;
    const ahora = new Date();
    const desde = new Date(ahora.getFullYear(), ahora.getMonth() - meses + 1, 1);

    const datos: any = await prisma.$queryRaw`
      SELECT
        TO_CHAR(fecha, 'YYYY-MM') as mes,
        COUNT(*) as cantidad,
        COALESCE(SUM(total), 0) as ventas,
        COALESCE(SUM("totalPagado"), 0) as cobrado
      FROM facturas
      WHERE fecha >= ${desde} AND estado != 'ANULADA'
      GROUP BY TO_CHAR(fecha, 'YYYY-MM')
      ORDER BY mes
    `;

    const compras: any = await prisma.$queryRaw`
      SELECT
        TO_CHAR(fecha, 'YYYY-MM') as mes,
        COALESCE(SUM(total), 0) as compras
      FROM facturas_compra
      WHERE fecha >= ${desde} AND estado != 'ANULADA'
      GROUP BY TO_CHAR(fecha, 'YYYY-MM')
      ORDER BY mes
    `;

    const comprasMap = new Map(compras.map((c: any) => [c.mes, Number(c.compras)]));

    res.json(datos.map((d: any) => ({
      mes: d.mes,
      ventas: Number(d.ventas),
      cobrado: Number(d.cobrado),
      compras: comprasMap.get(d.mes) || 0,
      cantidad: Number(d.cantidad),
      margen: Number(d.ventas) - Number(comprasMap.get(d.mes) || 0)
    })));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/ranking-clientes', async (req: Request, res: Response) => {
  try {
    const limite = parseInt(req.query.limite as string) || 15;
    const anio = parseInt(req.query.anio as string) || new Date().getFullYear();
    const desde = new Date(anio, 0, 1);
    const hasta = new Date(anio + 1, 0, 1);

    const ranking: any = await prisma.$queryRaw`
      SELECT
        c.id, c.nombre, c."cifNif",
        COUNT(f.id) as facturas,
        COALESCE(SUM(f.total), 0) as total,
        COALESCE(SUM(f."totalPagado"), 0) as pagado,
        COALESCE(AVG(f.total), 0) as ticket_medio
      FROM clientes c
      JOIN facturas f ON f."clienteId" = c.id
      WHERE f.fecha >= ${desde} AND f.fecha < ${hasta} AND f.estado != 'ANULADA'
      GROUP BY c.id, c.nombre, c."cifNif"
      ORDER BY total DESC
      LIMIT ${limite}
    `;

    res.json(ranking.map((r: any) => ({
      id: r.id, nombre: r.nombre, cifNif: r.cifNif,
      facturas: Number(r.facturas), total: Number(r.total),
      pagado: Number(r.pagado), ticketMedio: Number(r.ticket_medio),
      deuda: Number(r.total) - Number(r.pagado)
    })));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/ranking-articulos', async (req: Request, res: Response) => {
  try {
    const limite = parseInt(req.query.limite as string) || 15;
    const anio = parseInt(req.query.anio as string) || new Date().getFullYear();
    const desde = new Date(anio, 0, 1);
    const hasta = new Date(anio + 1, 0, 1);

    const ranking: any = await prisma.$queryRaw`
      SELECT
        a.id, a.referencia, a.nombre,
        COUNT(DISTINCT lf."facturaId") as facturas,
        COALESCE(SUM(lf.cantidad), 0) as unidades,
        COALESCE(SUM(lf."totalLinea"), 0) as total
      FROM articulos a
      JOIN lineas_factura lf ON lf."articuloId" = a.id
      JOIN facturas f ON f.id = lf."facturaId"
      WHERE f.fecha >= ${desde} AND f.fecha < ${hasta} AND f.estado != 'ANULADA'
      GROUP BY a.id, a.referencia, a.nombre
      ORDER BY total DESC
      LIMIT ${limite}
    `;

    res.json(ranking.map((r: any) => ({
      id: r.id, referencia: r.referencia, nombre: r.nombre,
      facturas: Number(r.facturas), unidades: Number(r.unidades),
      total: Number(r.total)
    })));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/flujo-caja', async (req: Request, res: Response) => {
  try {
    const meses = parseInt(req.query.meses as string) || 6;
    const ahora = new Date();
    const desde = new Date(ahora.getFullYear(), ahora.getMonth() - meses + 1, 1);

    const cobros: any = await prisma.$queryRaw`
      SELECT TO_CHAR(fecha, 'YYYY-MM') as mes, COALESCE(SUM(importe), 0) as total
      FROM cobros WHERE fecha >= ${desde} AND estado = 'PAGADO'
      GROUP BY TO_CHAR(fecha, 'YYYY-MM') ORDER BY mes
    `;

    const pagos: any = await prisma.$queryRaw`
      SELECT TO_CHAR(fecha, 'YYYY-MM') as mes, COALESCE(SUM(total), 0) as total
      FROM facturas_compra WHERE fecha >= ${desde} AND estado = 'PAGADA'
      GROUP BY TO_CHAR(fecha, 'YYYY-MM') ORDER BY mes
    `;

    const mesesSet = new Set<string>();
    cobros.forEach((c: any) => mesesSet.add(c.mes));
    pagos.forEach((p: any) => mesesSet.add(p.mes));

    const cobrosMap = new Map(cobros.map((c: any) => [c.mes, Number(c.total)]));
    const pagosMap = new Map(pagos.map((p: any) => [p.mes, Number(p.total)]));

    const resultado = Array.from(mesesSet).sort().map(mes => ({
      mes,
      cobros: cobrosMap.get(mes) || 0,
      pagos: pagosMap.get(mes) || 0,
      neto: Number(cobrosMap.get(mes) || 0) - Number(pagosMap.get(mes) || 0)
    }));

    res.json(resultado);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/indicadores-rendimiento', async (_req: Request, res: Response) => {
  try {
    const ahora = new Date();
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const hace30 = new Date(ahora.getTime() - 30 * 24 * 60 * 60 * 1000);

    const [cobradasUlt30, emitidasUlt30, presupuestosConvertidos, totalPresupuestos] = await Promise.all([
      prisma.factura.count({ where: { estado: 'COBRADA', updatedAt: { gte: hace30 } } }),
      prisma.factura.count({ where: { createdAt: { gte: hace30 }, estado: { not: 'ANULADA' } } }),
      prisma.presupuesto.count({ where: { estado: 'ACEPTADO' } }),
      prisma.presupuesto.count()
    ]);

    const dso: any = await prisma.$queryRaw`
      SELECT AVG(EXTRACT(EPOCH FROM (COALESCE(f."updatedAt", NOW()) - f.fecha)) / 86400) as dias
      FROM facturas f WHERE f.estado = 'COBRADA' AND f.fecha >= ${hace30}
    `;

    const tasaCobro = emitidasUlt30 > 0 ? (cobradasUlt30 / emitidasUlt30 * 100) : 0;
    const tasaConversion = totalPresupuestos > 0 ? (presupuestosConvertidos / totalPresupuestos * 100) : 0;

    res.json({
      tasaCobro: Math.round(tasaCobro * 100) / 100,
      dso: Math.round(Number(dso[0]?.dias || 0)),
      tasaConversion: Math.round(tasaConversion * 100) / 100,
      presupuestosConvertidos,
      totalPresupuestos
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/comparativa-periodos', async (req: Request, res: Response) => {
  try {
    const anio1 = parseInt(req.query.anio1 as string) || new Date().getFullYear();
    const anio2 = parseInt(req.query.anio2 as string) || anio1 - 1;

    const getData = async (anio: number) => {
      const desde = new Date(anio, 0, 1);
      const hasta = new Date(anio + 1, 0, 1);
      const result: any = await prisma.$queryRaw`
        SELECT
          TO_CHAR(fecha, 'MM') as mes,
          COALESCE(SUM(total), 0) as total,
          COUNT(*) as cantidad
        FROM facturas
        WHERE fecha >= ${desde} AND fecha < ${hasta} AND estado != 'ANULADA'
        GROUP BY TO_CHAR(fecha, 'MM')
        ORDER BY mes
      `;
      return result.map((r: any) => ({ mes: Number(r.mes), total: Number(r.total), cantidad: Number(r.cantidad) }));
    };

    const [datos1, datos2] = await Promise.all([getData(anio1), getData(anio2)]);
    const mapa1 = new Map<number, any>(datos1.map((d: any) => [d.mes, d]));
    const mapa2 = new Map<number, any>(datos2.map((d: any) => [d.mes, d]));

    const meses = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const comparativa = meses.map((nombre, i) => {
      const m = i + 1;
      const v1 = Number(mapa1.get(m)?.total || 0);
      const v2 = Number(mapa2.get(m)?.total || 0);
      return {
        mes: nombre,
        [`${anio1}`]: v1,
        [`${anio2}`]: v2,
        variacion: v2 > 0 ? Math.round((v1 - v2) / v2 * 10000) / 100 : 0
      };
    });

    res.json({ anio1, anio2, comparativa });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
