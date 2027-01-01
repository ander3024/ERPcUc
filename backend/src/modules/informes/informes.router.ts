import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { generateModelo303 } from './modelo303.service';
import { calcularModelo347 } from './modelo347.service';
import { calcularModelo349 } from './modelo349.service';
import { generarModelo303PDF } from './modelo303-pdf.generator';
import { generarLibroFacturasEmitidasPDF, generarLibroFacturasRecibidasPDF } from './libro-facturas-pdf.generator';
import { generarInformeEjecutivoPDF } from './informe-ejecutivo-pdf.generator';
import nodemailer from 'nodemailer';
// @ts-ignore
import { redis } from '../../config/redis';
const router = Router();
const prisma = new PrismaClient();

// ============================================
// GET /informes/iva-trimestral?year=2026&trimestre=1
// ============================================
router.get('/iva-trimestral', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = parseInt(req.query.trimestre as string) || Math.ceil((new Date().getMonth() + 1) / 3);
    const mesInicio = (trimestre - 1) * 3 + 1;
    const mesFin = trimestre * 3;
    const fechaInicio = new Date(year, mesInicio - 1, 1);
    const fechaFin = new Date(year, mesFin, 0, 23, 59, 59);

    // Libro de facturas emitidas
    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
      include: { cliente: true, lineas: true },
      orderBy: { fecha: 'asc' }
    });

    const totalBase = facturas.reduce((s, f) => s + (f.baseImponible || 0), 0);
    const totalIva = facturas.reduce((s, f) => s + (f.totalIva || 0), 0);
    const totalIrpf = facturas.reduce((s, f) => s + (f.totalIrpf || 0), 0);
    const totalFacturado = facturas.reduce((s, f) => s + (f.total || 0), 0);

    // Desglose por tipo de IVA de facturas emitidas
    const desglosePorIva: Record<number, { base: number; iva: number; count: number }> = {};
    facturas.forEach(f => {
      (f.lineas || []).forEach((l: any) => {
        const tipo = l.tipoIva || 0;
        if (!desglosePorIva[tipo]) desglosePorIva[tipo] = { base: 0, iva: 0, count: 0 };
        desglosePorIva[tipo].base += l.baseLinea || 0;
        desglosePorIva[tipo].iva += l.ivaLinea || 0;
        desglosePorIva[tipo].count++;
      });
    });

    // Libro de facturas recibidas (compras)
    const facturasCompra = await prisma.facturaCompra.findMany({
      where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
      include: { proveedor: true, lineas: true },
      orderBy: { fecha: 'asc' }
    });

    const totalBaseRecibidas = facturasCompra.reduce((s, f) => s + (f.baseImponible || 0), 0);
    const totalIvaRecibidas = facturasCompra.reduce((s, f) => s + (f.totalIva || 0), 0);
    const totalRecibidas = facturasCompra.reduce((s, f) => s + (f.total || 0), 0);

    const desgloseRecibidas: Record<number, { base: number; iva: number; count: number }> = {};
    facturasCompra.forEach(f => {
      (f.lineas || []).forEach((l: any) => {
        const tipo = l.tipoIva || 0;
        if (!desgloseRecibidas[tipo]) desgloseRecibidas[tipo] = { base: 0, iva: 0, count: 0 };
        desgloseRecibidas[tipo].base += l.baseLinea || 0;
        desgloseRecibidas[tipo].iva += l.ivaLinea || 0;
        desgloseRecibidas[tipo].count++;
      });
    });

    res.json({
      year, trimestre, mesInicio, mesFin,
      resumen: {
        totalBase, totalIva, totalIrpf, totalFacturado, numFacturas: facturas.length,
        totalBaseRecibidas, totalIvaRecibidas, totalRecibidas, numFacturasRecibidas: facturasCompra.length,
        liquidacion: totalIva - totalIvaRecibidas,
        desglosePorIva: Object.entries(desglosePorIva)
          .map(([tipo, v]) => ({ tipoIva: parseFloat(tipo), ...v }))
          .sort((a, b) => a.tipoIva - b.tipoIva),
        desgloseRecibidas: Object.entries(desgloseRecibidas)
          .map(([tipo, v]) => ({ tipoIva: parseFloat(tipo), ...v }))
          .sort((a, b) => a.tipoIva - b.tipoIva),
      },
      facturas: facturas.map(f => ({
        id: f.id, numeroCompleto: f.numeroCompleto, fechaEmision: f.fecha,
        cliente: (f.cliente as any)?.nombre || f.nombreCliente,
        cifNif: f.cifNif || (f.cliente as any)?.cifNif,
        baseImponible: f.baseImponible, totalIva: f.totalIva, totalIrpf: f.totalIrpf, total: f.total
      })),
      libroRecibidas: facturasCompra.map(f => ({
        id: f.id, numero: f.numeroProveedor, fechaEmision: f.fecha,
        proveedor: (f.proveedor as any)?.nombre,
        cifNif: (f.proveedor as any)?.cifNif,
        baseImponible: f.baseImponible, totalIva: f.totalIva, total: f.total
      }))
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/ventas?year=2026&mes=3
// ============================================
router.get('/ventas', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const mes = req.query.mes ? parseInt(req.query.mes as string) : 0;
    const fechaInicio = mes > 0 ? new Date(year, mes - 1, 1) : new Date(year, 0, 1);
    const fechaFin = mes > 0 ? new Date(year, mes, 0, 23, 59, 59) : new Date(year, 11, 31, 23, 59, 59);

    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
      include: { cliente: true, creador: true, lineas: { include: { articulo: { include: { familia: true } } } } },
      orderBy: { fecha: 'desc' }
    });

    // Por mes
    const porMes: Record<number, any> = {};
    facturas.forEach(f => {
      const m = new Date(f.fecha).getMonth() + 1;
      if (!porMes[m]) porMes[m] = { mes: m, total: 0, base: 0, num: 0 };
      porMes[m].total += f.total || 0;
      porMes[m].base += f.baseImponible || 0;
      porMes[m].num++;
    });

    // Por cliente
    const porCliente: Record<string, any> = {};
    facturas.forEach(f => {
      const k = f.clienteId || 'desconocido';
      const nombre = (f.cliente as any)?.nombre || f.nombreCliente || 'Desconocido';
      if (!porCliente[k]) porCliente[k] = { nombre, total: 0, num: 0 };
      porCliente[k].total += f.total || 0;
      porCliente[k].num++;
    });

    // Por vendedor
    const porVendedor: Record<string, any> = {};
    facturas.forEach(f => {
      const k = f.creadorId || 'desconocido';
      const nombre = (f.creador as any)?.nombre || 'Desconocido';
      if (!porVendedor[k]) porVendedor[k] = { vendedorId: k, nombre, total: 0, num: 0 };
      porVendedor[k].total += f.total || 0;
      porVendedor[k].num++;
    });

    // Por familia de articulo
    const porFamilia: Record<string, any> = {};
    facturas.forEach(f => {
      (f.lineas || []).forEach((l: any) => {
        const familiaId = l.articulo?.familiaId || 'sin-familia';
        const familiaNombre = l.articulo?.familia?.nombre || 'Sin familia';
        if (!porFamilia[familiaId]) porFamilia[familiaId] = { familiaId, nombre: familiaNombre, total: 0, cantidad: 0, num: 0 };
        porFamilia[familiaId].total += l.totalLinea || 0;
        porFamilia[familiaId].cantidad += l.cantidad || 0;
        porFamilia[familiaId].num++;
      });
    });

    const total = facturas.reduce((s, f) => s + (f.total || 0), 0);

    res.json({
      year, mes,
      resumen: {
        totalFacturado: total,
        totalBase: facturas.reduce((s, f) => s + (f.baseImponible || 0), 0),
        numFacturas: facturas.length,
        mediaFactura: facturas.length > 0 ? total / facturas.length : 0
      },
      porMes: Object.values(porMes).sort((a: any, b: any) => a.mes - b.mes),
      topClientes: Object.values(porCliente).sort((a: any, b: any) => b.total - a.total).slice(0, 10),
      porVendedor: Object.values(porVendedor).sort((a: any, b: any) => b.total - a.total),
      porFamilia: Object.values(porFamilia).sort((a: any, b: any) => b.total - a.total),
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/cobros-pagos?year=2026
// ============================================
router.get('/cobros-pagos', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const fechaInicio = new Date(year, 0, 1);
    const fechaFin = new Date(year, 11, 31, 23, 59, 59);
    const hoy = new Date();

    // --- Cobros realizados ---
    const cobros = await prisma.cobro.findMany({
      where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: 'PAGADO' }
    });
    const cobrosPorMes: Record<number, number> = {};
    cobros.forEach(c => {
      const m = new Date(c.fecha).getMonth() + 1;
      cobrosPorMes[m] = (cobrosPorMes[m] || 0) + (c.importe || 0);
    });
    const totalCobros = cobros.reduce((s, c) => s + (c.importe || 0), 0);

    // --- Pagos realizados ---
    const pagos = await prisma.pago.findMany({
      where: { fecha: { gte: fechaInicio, lte: fechaFin } }
    });
    const pagosPorMes: Record<number, number> = {};
    pagos.forEach(p => {
      const m = new Date(p.fecha).getMonth() + 1;
      pagosPorMes[m] = (pagosPorMes[m] || 0) + (p.importe || 0);
    });
    const totalPagos = pagos.reduce((s, p) => s + (p.importe || 0), 0);

    // --- Prevision cobros (facturas pendientes agrupadas por envejecimiento) ---
    const facturasPendientes = await prisma.factura.findMany({
      where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
      include: { cliente: true }
    });

    const aging = { '0-30': { total: 0, count: 0 }, '31-60': { total: 0, count: 0 }, '61-90': { total: 0, count: 0 }, '90+': { total: 0, count: 0 } };
    facturasPendientes.forEach(f => {
      const pendiente = (f.total || 0) - (f.totalPagado || 0);
      if (pendiente <= 0) return;
      const dias = f.fechaVencimiento
        ? Math.max(0, Math.floor((hoy.getTime() - new Date(f.fechaVencimiento).getTime()) / 86400000))
        : Math.floor((hoy.getTime() - new Date(f.fecha).getTime()) / 86400000);
      if (dias <= 30) { aging['0-30'].total += pendiente; aging['0-30'].count++; }
      else if (dias <= 60) { aging['31-60'].total += pendiente; aging['31-60'].count++; }
      else if (dias <= 90) { aging['61-90'].total += pendiente; aging['61-90'].count++; }
      else { aging['90+'].total += pendiente; aging['90+'].count++; }
    });

    // --- Prevision pagos (facturas compra pendientes) ---
    const facturasCompraPend = await prisma.facturaCompra.findMany({
      where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
      include: { proveedor: true }
    });

    const agingPagos = { '0-30': { total: 0, count: 0 }, '31-60': { total: 0, count: 0 }, '61-90': { total: 0, count: 0 }, '90+': { total: 0, count: 0 } };
    facturasCompraPend.forEach(f => {
      const pendiente = (f.total || 0) - (f.totalPagado || 0);
      if (pendiente <= 0) return;
      const dias = f.fechaVencimiento
        ? Math.max(0, Math.floor((hoy.getTime() - new Date(f.fechaVencimiento).getTime()) / 86400000))
        : Math.floor((hoy.getTime() - new Date(f.fecha).getTime()) / 86400000);
      if (dias <= 30) { agingPagos['0-30'].total += pendiente; agingPagos['0-30'].count++; }
      else if (dias <= 60) { agingPagos['31-60'].total += pendiente; agingPagos['31-60'].count++; }
      else if (dias <= 90) { agingPagos['61-90'].total += pendiente; agingPagos['61-90'].count++; }
      else { agingPagos['90+'].total += pendiente; agingPagos['90+'].count++; }
    });

    // --- Clientes morosos ---
    const morososMap: Record<string, { nombre: string; cifNif: string; numFacturas: number; importeVencido: number; diasMaxRetraso: number }> = {};
    facturasPendientes.forEach(f => {
      if (!f.fechaVencimiento || new Date(f.fechaVencimiento) >= hoy) return;
      const pendiente = (f.total || 0) - (f.totalPagado || 0);
      if (pendiente <= 0) return;
      const diasRetraso = Math.floor((hoy.getTime() - new Date(f.fechaVencimiento).getTime()) / 86400000);
      const k = f.clienteId;
      if (!morososMap[k]) {
        morososMap[k] = {
          nombre: (f.cliente as any)?.nombre || 'Desconocido',
          cifNif: (f.cliente as any)?.cifNif || '',
          numFacturas: 0, importeVencido: 0, diasMaxRetraso: 0
        };
      }
      morososMap[k].numFacturas++;
      morososMap[k].importeVencido += pendiente;
      morososMap[k].diasMaxRetraso = Math.max(morososMap[k].diasMaxRetraso, diasRetraso);
    });

    res.json({
      year,
      cobrosRealizados: {
        total: totalCobros,
        count: cobros.length,
        porMes: Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, total: cobrosPorMes[i + 1] || 0 }))
      },
      pagosRealizados: {
        total: totalPagos,
        count: pagos.length,
        porMes: Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, total: pagosPorMes[i + 1] || 0 }))
      },
      previsionCobros: aging,
      previsionPagos: agingPagos,
      clientesMorosos: Object.values(morososMap).sort((a, b) => b.importeVencido - a.importeVencido)
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/cobros-pendientes (backward compat)
// ============================================
router.get('/cobros-pendientes', async (req: any, res: any) => {
  try {
    const facturas = await prisma.factura.findMany({
      where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
      include: { cliente: true },
      orderBy: { fechaVencimiento: 'asc' }
    });
    const hoy = new Date();
    const vencidas = facturas.filter(f => f.fechaVencimiento && new Date(f.fechaVencimiento) < hoy);
    res.json({
      totalPendiente: facturas.reduce((s, f) => s + ((f.total || 0) - (f.totalPagado || 0)), 0),
      numFacturas: facturas.length,
      vencidas: vencidas.length,
      importeVencido: vencidas.reduce((s, f) => s + ((f.total || 0) - (f.totalPagado || 0)), 0),
      facturas: facturas.map(f => ({
        id: f.id, numeroCompleto: f.numeroCompleto,
        cliente: (f.cliente as any)?.nombre || f.nombreCliente,
        fechaEmision: f.fecha, fechaVencimiento: f.fechaVencimiento,
        total: f.total, totalCobrado: f.totalPagado || 0,
        pendiente: (f.total || 0) - (f.totalPagado || 0),
        vencida: !!(f.fechaVencimiento && new Date(f.fechaVencimiento) < hoy)
      }))
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/stock
// ============================================
router.get('/stock', async (req: any, res: any) => {
  try {
    // Valoracion total del stock
    const articulos = await prisma.articulo.findMany({
      where: { activo: true },
      include: { familia: true }
    });

    const valoracionTotal = articulos.reduce((s, a) => s + ((a.stockActual || 0) * (a.precioCoste || 0)), 0);
    const totalArticulos = articulos.length;

    // Articulos bajo minimos
    const articulosBajoMinimos = articulos
      .filter(a => a.controlStock && a.stockMinimo > 0 && a.stockActual < a.stockMinimo)
      .map(a => ({
        id: a.id,
        nombre: a.nombre,
        referencia: a.referencia,
        stockActual: a.stockActual,
        stockMinimo: a.stockMinimo,
        familia: { nombre: (a.familia as any)?.nombre || 'Sin familia' }
      }))
      .sort((a, b) => (a.stockActual - a.stockMinimo) - (b.stockActual - b.stockMinimo));

    // Top 20 articulos mas vendidos (por cantidad en lineas de factura)
    const lineasAgrupadas = await prisma.lineaFactura.groupBy({
      by: ['articuloId'],
      _sum: { cantidad: true, totalLinea: true },
      _count: { id: true },
      where: { articuloId: { not: null } },
      orderBy: { _sum: { cantidad: 'desc' } },
      take: 20
    });

    const articuloIds = lineasAgrupadas.map(l => l.articuloId).filter(Boolean) as string[];
    const articulosMap: Record<string, any> = {};
    if (articuloIds.length > 0) {
      const arts = await prisma.articulo.findMany({
        where: { id: { in: articuloIds } },
        include: { familia: true }
      });
      arts.forEach(a => { articulosMap[a.id] = a; });
    }

    const topArticulosVendidos = lineasAgrupadas.map(l => {
      const art = articulosMap[l.articuloId || ''];
      return {
        articuloId: l.articuloId,
        nombre: art?.nombre || 'Desconocido',
        referencia: art?.referencia || '',
        familia: art?.familia?.nombre || 'Sin familia',
        cantidadVendida: l._sum.cantidad || 0,
        totalVendido: l._sum.totalLinea || 0,
        numLineas: l._count.id || 0
      };
    });

    res.json({
      valoracionTotal,
      totalArticulos,
      articulosBajoMinimos,
      numBajoMinimos: articulosBajoMinimos.length,
      topArticulosVendidos
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/exportar-csv?tipo=ventas&year=2026&trimestre=1
// ============================================
router.get('/exportar-csv', async (req: any, res: any) => {
  try {
    const tipo = req.query.tipo as string;
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = parseInt(req.query.trimestre as string) || 1;
    const sep = ';';
    let csv = '';
    let filename = '';

    if (tipo === 'ventas') {
      const fechaInicio = new Date(year, 0, 1);
      const fechaFin = new Date(year, 11, 31, 23, 59, 59);
      const facturas = await prisma.factura.findMany({
        where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
        include: { cliente: true },
        orderBy: { fecha: 'asc' }
      });
      csv = 'Numero' + sep + 'Fecha' + sep + 'Cliente' + sep + 'CIF/NIF' + sep + 'Base Imponible' + sep + 'IVA' + sep + 'IRPF' + sep + 'Total\n';
      facturas.forEach(f => {
        csv += (f.numeroCompleto || '') + sep +
          new Date(f.fecha).toLocaleDateString('es-ES') + sep +
          ((f.cliente as any)?.nombre || f.nombreCliente || '').replace(/;/g, ',') + sep +
          (f.cifNif || (f.cliente as any)?.cifNif || '') + sep +
          (f.baseImponible || 0).toFixed(2).replace('.', ',') + sep +
          (f.totalIva || 0).toFixed(2).replace('.', ',') + sep +
          (f.totalIrpf || 0).toFixed(2).replace('.', ',') + sep +
          (f.total || 0).toFixed(2).replace('.', ',') + '\n';
      });
      filename = 'ventas_' + year + '.csv';

    } else if (tipo === 'cobros') {
      const fechaInicio = new Date(year, 0, 1);
      const fechaFin = new Date(year, 11, 31, 23, 59, 59);
      const cobros = await prisma.cobro.findMany({
        where: { fecha: { gte: fechaInicio, lte: fechaFin } },
        include: { factura: true, cliente: true }
      });
      csv = 'Fecha' + sep + 'Factura' + sep + 'Cliente' + sep + 'Importe' + sep + 'Forma Pago' + sep + 'Estado\n';
      cobros.forEach(c => {
        csv += new Date(c.fecha).toLocaleDateString('es-ES') + sep +
          ((c.factura as any)?.numeroCompleto || '') + sep +
          ((c.cliente as any)?.nombre || '').replace(/;/g, ',') + sep +
          (c.importe || 0).toFixed(2).replace('.', ',') + sep +
          (c.formaPago || '') + sep +
          (c.estado || '') + '\n';
      });
      filename = 'cobros_' + year + '.csv';

    } else if (tipo === 'stock') {
      const articulos = await prisma.articulo.findMany({
        where: { activo: true },
        include: { familia: true },
        orderBy: { nombre: 'asc' }
      });
      csv = 'Referencia' + sep + 'Nombre' + sep + 'Familia' + sep + 'Stock Actual' + sep + 'Stock Minimo' + sep + 'Precio Coste' + sep + 'Precio Venta' + sep + 'Valoracion\n';
      articulos.forEach(a => {
        csv += (a.referencia || '') + sep +
          (a.nombre || '').replace(/;/g, ',') + sep +
          ((a.familia as any)?.nombre || 'Sin familia').replace(/;/g, ',') + sep +
          (a.stockActual || 0).toString().replace('.', ',') + sep +
          (a.stockMinimo || 0).toString().replace('.', ',') + sep +
          (a.precioCoste || 0).toFixed(2).replace('.', ',') + sep +
          (a.precioVenta || 0).toFixed(2).replace('.', ',') + sep +
          ((a.stockActual || 0) * (a.precioCoste || 0)).toFixed(2).replace('.', ',') + '\n';
      });
      filename = 'stock_' + year + '.csv';

    } else if (tipo === 'iva') {
      const mesInicio = (trimestre - 1) * 3 + 1;
      const mesFin = trimestre * 3;
      const fechaInicio = new Date(year, mesInicio - 1, 1);
      const fechaFin = new Date(year, mesFin, 0, 23, 59, 59);

      // Emitidas
      const facturas = await prisma.factura.findMany({
        where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
        include: { cliente: true },
        orderBy: { fecha: 'asc' }
      });

      csv = 'LIBRO DE FACTURAS EMITIDAS - ' + year + ' T' + trimestre + '\n';
      csv += 'Numero' + sep + 'Fecha' + sep + 'Cliente' + sep + 'CIF/NIF' + sep + 'Base Imponible' + sep + 'IVA' + sep + 'IRPF' + sep + 'Total\n';
      facturas.forEach(f => {
        csv += (f.numeroCompleto || '') + sep +
          new Date(f.fecha).toLocaleDateString('es-ES') + sep +
          ((f.cliente as any)?.nombre || f.nombreCliente || '').replace(/;/g, ',') + sep +
          (f.cifNif || (f.cliente as any)?.cifNif || '') + sep +
          (f.baseImponible || 0).toFixed(2).replace('.', ',') + sep +
          (f.totalIva || 0).toFixed(2).replace('.', ',') + sep +
          (f.totalIrpf || 0).toFixed(2).replace('.', ',') + sep +
          (f.total || 0).toFixed(2).replace('.', ',') + '\n';
      });

      // Recibidas
      const facturasCompra = await prisma.facturaCompra.findMany({
        where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
        include: { proveedor: true },
        orderBy: { fecha: 'asc' }
      });

      csv += '\nLIBRO DE FACTURAS RECIBIDAS - ' + year + ' T' + trimestre + '\n';
      csv += 'Numero' + sep + 'Fecha' + sep + 'Proveedor' + sep + 'CIF/NIF' + sep + 'Base Imponible' + sep + 'IVA' + sep + 'Total\n';
      facturasCompra.forEach(f => {
        csv += (f.numeroProveedor || '') + sep +
          new Date(f.fecha).toLocaleDateString('es-ES') + sep +
          ((f.proveedor as any)?.nombre || '').replace(/;/g, ',') + sep +
          ((f.proveedor as any)?.cifNif || '') + sep +
          (f.baseImponible || 0).toFixed(2).replace('.', ',') + sep +
          (f.totalIva || 0).toFixed(2).replace('.', ',') + sep +
          (f.total || 0).toFixed(2).replace('.', ',') + '\n';
      });

      filename = 'iva_' + year + '_T' + trimestre + '.csv';

    } else {
      return res.status(400).json({ error: 'Tipo no valido. Usar: ventas, cobros, stock, iva' });
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="' + filename + '"');
    res.send('\ufeff' + csv);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /vencimientos - Vencimientos report
router.get('/vencimientos', async (req: any, res: any) => {
  try {
    const { desde, hasta, estado, clienteId } = req.query;
    const where: any = {};
    if (estado) where.estado = estado;
    if (desde || hasta) {
      where.fechaVencimiento = {};
      if (desde) where.fechaVencimiento.gte = new Date(desde);
      if (hasta) where.fechaVencimiento.lte = new Date(hasta);
    }
    if (clienteId) where.factura = { clienteId };

    const vencimientos = await prisma.vencimiento.findMany({
      where,
      include: {
        factura: {
          select: { id: true, numeroCompleto: true, clienteId: true, cliente: { select: { nombre: true } } }
        }
      },
      orderBy: { fechaVencimiento: 'asc' }
    });

    const hoy = new Date();
    const data = vencimientos.map(v => ({
      ...v,
      diasVencido: v.fechaVencimiento < hoy ? Math.floor((hoy.getTime() - new Date(v.fechaVencimiento).getTime()) / (1000 * 60 * 60 * 24)) : 0
    }));

    const totales = {
      pendiente: data.filter(v => v.estado === 'PENDIENTE').reduce((s, v) => s + v.importe, 0),
      vencido: data.filter(v => v.estado === 'VENCIDO').reduce((s, v) => s + v.importe, 0),
      pagado: data.filter(v => v.estado === 'PAGADO').reduce((s, v) => s + v.importe, 0),
    };

    res.json({ data, totales });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo informe de vencimientos' });
  }
});

// GET /cartera-cobros - Collection portfolio
router.get('/cartera-cobros', async (req: any, res: any) => {
  try {
    const facturas = await prisma.factura.findMany({
      where: {
        estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] }
      },
      include: {
        cliente: { select: { id: true, nombre: true } },
        vencimientos: { where: { estado: { in: ['PENDIENTE', 'VENCIDO', 'PAGADO_PARCIAL'] } } }
      },
      orderBy: { fecha: 'asc' }
    });

    const hoy = new Date();
    const porCliente: Record<string, { nombre: string; facturas: any[]; subtotal: number }> = {};

    for (const f of facturas) {
      const pendiente = Number(f.total) - Number(f.totalPagado);
      if (pendiente <= 0.01) continue;
      const cid = f.clienteId;
      if (!porCliente[cid]) porCliente[cid] = { nombre: f.cliente?.nombre || 'Desconocido', facturas: [], subtotal: 0 };
      const diasVencido = f.fechaVencimiento ? Math.max(0, Math.floor((hoy.getTime() - new Date(f.fechaVencimiento).getTime()) / (1000 * 60 * 60 * 24))) : 0;
      porCliente[cid].facturas.push({
        id: f.id,
        numeroCompleto: f.numeroCompleto,
        fecha: f.fecha,
        fechaVencimiento: f.fechaVencimiento,
        total: f.total,
        totalPagado: f.totalPagado,
        pendiente,
        diasVencido,
        estado: f.estado
      });
      porCliente[cid].subtotal += pendiente;
    }

    const clientes = Object.values(porCliente).sort((a, b) => b.subtotal - a.subtotal);
    const totalGeneral = clientes.reduce((s, c) => s + c.subtotal, 0);

    res.json({ clientes, totalGeneral });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo cartera de cobros' });
  }
});

// ============================================
// GET /informes/libro-facturas-emitidas?year=2026&trimestre=1
// ============================================
router.get('/libro-facturas-emitidas', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = parseInt(req.query.trimestre as string) || Math.ceil((new Date().getMonth() + 1) / 3);
    const mesInicio = (trimestre - 1) * 3 + 1;
    const mesFin = trimestre * 3;
    const fechaInicio = new Date(year, mesInicio - 1, 1);
    const fechaFin = new Date(year, mesFin, 0, 23, 59, 59);

    const empresa = await prisma.configEmpresa.findFirst();
    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
      include: {
        cliente: { select: { nombre: true, cifNif: true, pais: true } },
        lineas: true,
        facturaOriginal: { select: { numeroCompleto: true } },
      },
      orderBy: { fecha: 'asc' },
    });

    const EU_COUNTRIES = ['AT','BE','BG','CY','CZ','DE','DK','EE','FI','FR','GR','HR','HU','IE','IT','LT','LU','LV','MT','NL','PL','PT','RO','SE','SI','SK'];

    const registros = facturas.map(f => {
      const lineas = f.lineas || [];
      const desgloseIva: Record<number, { base: number; cuota: number }> = {};
      let totalRecargoEq = 0;
      let totalIrpf = 0;

      lineas.forEach((l: any) => {
        const tipo = l.tipoIva || 0;
        if (!desgloseIva[tipo]) desgloseIva[tipo] = { base: 0, cuota: 0 };
        desgloseIva[tipo].base += l.baseLinea || 0;
        desgloseIva[tipo].cuota += l.ivaLinea || 0;
        if (l.irpf) totalIrpf += (l.baseLinea || 0) * (l.irpf / 100);
      });

      const tipos = Object.keys(desgloseIva).map(Number);
      const tipoIvaPrincipal = tipos.length > 0 ? tipos.reduce((a, b) => desgloseIva[b].base > desgloseIva[a].base ? b : a, tipos[0]) : 0;
      const pais = (f.cliente as any)?.pais || 'ES';
      let claveOperacion = '01';
      if (pais !== 'ES' && EU_COUNTRIES.includes(pais)) claveOperacion = '02';
      else if (pais !== 'ES') claveOperacion = '03';

      const descripcion = lineas.length > 0 ? (lineas[0].descripcion || 'Venta de bienes/servicios') : 'Venta de bienes/servicios';

      return {
        numero: f.numeroCompleto,
        fecha: f.fecha.toISOString().slice(0, 10),
        cliente: (f.cliente as any)?.nombre || f.nombreCliente || '',
        cifCliente: f.cifNif || (f.cliente as any)?.cifNif || '',
        descripcion: descripcion.length > 80 ? descripcion.slice(0, 77) + '...' : descripcion,
        baseImponible: Math.round((f.baseImponible || 0) * 100) / 100,
        tipoIva: tipoIvaPrincipal,
        cuotaIva: Math.round((f.totalIva || 0) * 100) / 100,
        tipoRecargoEq: 0,
        cuotaRecargoEq: Math.round(totalRecargoEq * 100) / 100,
        retencionIRPF: Math.round((f.totalIrpf || totalIrpf) * 100) / 100,
        totalFactura: Math.round((f.total || 0) * 100) / 100,
        claveOperacion,
        esRectificativa: f.esRectificativa,
        facturaRectificada: f.facturaOriginal?.numeroCompleto || null,
        desglose: Object.entries(desgloseIva).map(([tipo, v]) => ({
          tipo: parseFloat(tipo), base: Math.round(v.base * 100) / 100, cuota: Math.round(v.cuota * 100) / 100,
        })),
      };
    });

    const totalBase = registros.reduce((s, r) => s + r.baseImponible, 0);
    const totalIva = registros.reduce((s, r) => s + r.cuotaIva, 0);
    const totalRecargoEq = registros.reduce((s, r) => s + r.cuotaRecargoEq, 0);
    const totalIRPF = registros.reduce((s, r) => s + r.retencionIRPF, 0);
    const totalFacturado = registros.reduce((s, r) => s + r.totalFactura, 0);

    const desglosePorTipo: Record<number, { base: number; cuota: number }> = {};
    registros.forEach(r => {
      (r.desglose || []).forEach(d => {
        if (!desglosePorTipo[d.tipo]) desglosePorTipo[d.tipo] = { base: 0, cuota: 0 };
        desglosePorTipo[d.tipo].base += d.base;
        desglosePorTipo[d.tipo].cuota += d.cuota;
      });
    });

    res.json({
      year, trimestre,
      periodo: { desde: fechaInicio.toISOString().slice(0, 10), hasta: fechaFin.toISOString().slice(0, 10) },
      empresa: { nombre: empresa?.nombre || '', cif: empresa?.cif || '', direccion: empresa?.direccion || '' },
      facturas: registros,
      totales: {
        numFacturas: registros.length,
        totalBase: Math.round(totalBase * 100) / 100,
        totalIva: Math.round(totalIva * 100) / 100,
        totalRecargoEq: Math.round(totalRecargoEq * 100) / 100,
        totalIRPF: Math.round(totalIRPF * 100) / 100,
        totalFacturado: Math.round(totalFacturado * 100) / 100,
        desglosePorTipo: Object.entries(desglosePorTipo)
          .map(([tipo, v]) => ({ tipo: parseFloat(tipo), base: Math.round(v.base * 100) / 100, cuota: Math.round(v.cuota * 100) / 100 }))
          .sort((a, b) => a.tipo - b.tipo),
      },
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/libro-facturas-recibidas?year=2026&trimestre=1
// ============================================
router.get('/libro-facturas-recibidas', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = parseInt(req.query.trimestre as string) || Math.ceil((new Date().getMonth() + 1) / 3);
    const mesInicio = (trimestre - 1) * 3 + 1;
    const mesFin = trimestre * 3;
    const fechaInicio = new Date(year, mesInicio - 1, 1);
    const fechaFin = new Date(year, mesFin, 0, 23, 59, 59);

    const empresa = await prisma.configEmpresa.findFirst();
    const facturas = await prisma.facturaCompra.findMany({
      where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
      include: {
        proveedor: { select: { nombre: true, cifNif: true, pais: true } },
        lineas: true,
      },
      orderBy: { fecha: 'asc' },
    });

    const EU_COUNTRIES = ['AT','BE','BG','CY','CZ','DE','DK','EE','FI','FR','GR','HR','HU','IE','IT','LT','LU','LV','MT','NL','PL','PT','RO','SE','SI','SK'];

    const registros = facturas.map(f => {
      const lineas = f.lineas || [];
      const desgloseIva: Record<number, { base: number; cuota: number }> = {};
      lineas.forEach((l: any) => {
        const tipo = l.tipoIva || 0;
        if (!desgloseIva[tipo]) desgloseIva[tipo] = { base: 0, cuota: 0 };
        desgloseIva[tipo].base += l.baseLinea || 0;
        desgloseIva[tipo].cuota += l.ivaLinea || 0;
      });

      const tipos = Object.keys(desgloseIva).map(Number);
      const tipoIvaPrincipal = tipos.length > 0 ? tipos.reduce((a, b) => desgloseIva[b].base > desgloseIva[a].base ? b : a, tipos[0]) : 0;
      const pais = (f.proveedor as any)?.pais || 'ES';
      let claveOperacion = '01';
      if (pais !== 'ES' && EU_COUNTRIES.includes(pais)) claveOperacion = '02';
      else if (pais !== 'ES') claveOperacion = '03';

      const descripcion = lineas.length > 0 ? (lineas[0].descripcion || 'Compra de bienes/servicios') : 'Compra de bienes/servicios';

      return {
        numero: f.numeroProveedor,
        fecha: f.fecha.toISOString().slice(0, 10),
        proveedor: (f.proveedor as any)?.nombre || '',
        cifProveedor: (f.proveedor as any)?.cifNif || '',
        descripcion: descripcion.length > 80 ? descripcion.slice(0, 77) + '...' : descripcion,
        baseImponible: Math.round((f.baseImponible || 0) * 100) / 100,
        tipoIva: tipoIvaPrincipal,
        cuotaIva: Math.round((f.totalIva || 0) * 100) / 100,
        totalFactura: Math.round((f.total || 0) * 100) / 100,
        claveOperacion,
        desglose: Object.entries(desgloseIva).map(([tipo, v]) => ({
          tipo: parseFloat(tipo), base: Math.round(v.base * 100) / 100, cuota: Math.round(v.cuota * 100) / 100,
        })),
      };
    });

    const totalBase = registros.reduce((s, r) => s + r.baseImponible, 0);
    const totalIva = registros.reduce((s, r) => s + r.cuotaIva, 0);
    const totalFacturado = registros.reduce((s, r) => s + r.totalFactura, 0);

    const desglosePorTipo: Record<number, { base: number; cuota: number }> = {};
    registros.forEach(r => {
      (r.desglose || []).forEach(d => {
        if (!desglosePorTipo[d.tipo]) desglosePorTipo[d.tipo] = { base: 0, cuota: 0 };
        desglosePorTipo[d.tipo].base += d.base;
        desglosePorTipo[d.tipo].cuota += d.cuota;
      });
    });

    res.json({
      year, trimestre,
      periodo: { desde: fechaInicio.toISOString().slice(0, 10), hasta: fechaFin.toISOString().slice(0, 10) },
      empresa: { nombre: empresa?.nombre || '', cif: empresa?.cif || '', direccion: empresa?.direccion || '' },
      facturas: registros,
      totales: {
        numFacturas: registros.length,
        totalBase: Math.round(totalBase * 100) / 100,
        totalIva: Math.round(totalIva * 100) / 100,
        totalFacturado: Math.round(totalFacturado * 100) / 100,
        desglosePorTipo: Object.entries(desglosePorTipo)
          .map(([tipo, v]) => ({ tipo: parseFloat(tipo), base: Math.round(v.base * 100) / 100, cuota: Math.round(v.cuota * 100) / 100 }))
          .sort((a, b) => a.tipo - b.tipo),
      },
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/modelo-303?year=2026&trimestre=1&compensar=0
// ============================================
router.get('/modelo-303', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = parseInt(req.query.trimestre as string) || Math.ceil((new Date().getMonth() + 1) / 3);
    const compensar = parseFloat(req.query.compensar as string) || 0;
    const data = await generateModelo303(year, trimestre, compensar);
    res.json(data);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /informes/libro-facturas-emitidas/pdf?year=2026&trimestre=1
router.get('/libro-facturas-emitidas/pdf', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = req.query.trimestre ? parseInt(req.query.trimestre as string) : undefined;
    const pdf = await generarLibroFacturasEmitidasPDF(year, trimestre);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="libro-facturas-emitidas-${year}${trimestre ? `-${trimestre}T` : ''}.pdf"`);
    res.send(pdf);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /informes/libro-facturas-recibidas/pdf?year=2026&trimestre=1
router.get('/libro-facturas-recibidas/pdf', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = req.query.trimestre ? parseInt(req.query.trimestre as string) : undefined;
    const pdf = await generarLibroFacturasRecibidasPDF(year, trimestre);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="libro-facturas-recibidas-${year}${trimestre ? `-${trimestre}T` : ''}.pdf"`);
    res.send(pdf);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /informes/modelo-303/pdf?year=2026&trimestre=1&compensar=0
router.get('/modelo-303/pdf', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = parseInt(req.query.trimestre as string) || Math.ceil((new Date().getMonth() + 1) / 3);
    const compensar = parseFloat(req.query.compensar as string) || 0;
    const pdf = await generarModelo303PDF(year, trimestre, compensar);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="modelo303-${year}-${trimestre}T.pdf"`);
    res.send(pdf);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/impagados — Panel de impagados completo
// ============================================
router.get('/impagados', async (req: any, res: any) => {
  try {
    const hoy = new Date();

    const facturas = await prisma.factura.findMany({
      where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
      include: {
        cliente: { select: { id: true, nombre: true, cifNif: true, email: true, telefono: true, movil: true } },
        vencimientos: { orderBy: { fechaVencimiento: 'asc' } },
      },
      orderBy: { fecha: 'asc' },
    });

    const aging: Record<string, { total: number; count: number }> = {
      '0-30': { total: 0, count: 0 }, '31-60': { total: 0, count: 0 },
      '61-90': { total: 0, count: 0 }, '90+': { total: 0, count: 0 },
    };

    const clientesMap: Record<string, {
      id: string; nombre: string; cifNif: string; email: string; telefono: string;
      totalPendiente: number; facturasPendientes: number; diasMaxVencido: number;
      riesgoVivo: number; ultimoPago: string | null;
      facturas: Array<{
        id: string; numero: string; fecha: string; total: number; pendiente: number;
        diasVencido: number;
        vencimientos: Array<{ id: string; fechaVencimiento: string; importe: number; importePagado: number; estado: string; diasVencido: number }>;
      }>;
    }> = {};

    for (const f of facturas) {
      const pendiente = Math.round(((f.total || 0) - (f.totalPagado || 0)) * 100) / 100;
      if (pendiente <= 0) continue;

      const fechaRef = f.fechaVencimiento || f.fecha;
      const diasVencido = Math.max(0, Math.floor((hoy.getTime() - new Date(fechaRef).getTime()) / 86400000));

      if (diasVencido <= 30) { aging['0-30'].total += pendiente; aging['0-30'].count++; }
      else if (diasVencido <= 60) { aging['31-60'].total += pendiente; aging['31-60'].count++; }
      else if (diasVencido <= 90) { aging['61-90'].total += pendiente; aging['61-90'].count++; }
      else { aging['90+'].total += pendiente; aging['90+'].count++; }

      const cId = f.clienteId;
      if (!clientesMap[cId]) {
        const c = f.cliente as any;
        clientesMap[cId] = {
          id: cId, nombre: c?.nombre || '', cifNif: c?.cifNif || '',
          email: c?.email || '', telefono: c?.telefono || c?.movil || '',
          totalPendiente: 0, facturasPendientes: 0, diasMaxVencido: 0,
          riesgoVivo: 0, ultimoPago: null, facturas: [],
        };
      }
      const cli = clientesMap[cId];
      cli.totalPendiente += pendiente;
      cli.facturasPendientes++;
      cli.riesgoVivo += pendiente;
      if (diasVencido > cli.diasMaxVencido) cli.diasMaxVencido = diasVencido;

      const vtos = f.vencimientos.map(v => {
        const vDias = Math.max(0, Math.floor((hoy.getTime() - new Date(v.fechaVencimiento).getTime()) / 86400000));
        return {
          id: v.id, fechaVencimiento: v.fechaVencimiento.toISOString().slice(0, 10),
          importe: v.importe, importePagado: v.importePagado, estado: v.estado, diasVencido: vDias,
        };
      });

      cli.facturas.push({
        id: f.id, numero: f.numeroCompleto, fecha: f.fecha.toISOString().slice(0, 10),
        total: f.total, pendiente, diasVencido, vencimientos: vtos,
      });
    }

    // DSO: average days to collect for paid invoices in last 12 months
    const hace12m = new Date(hoy.getFullYear() - 1, hoy.getMonth(), hoy.getDate());
    const cobrosRecientes = await prisma.cobro.findMany({
      where: { estado: 'PAGADO', fecha: { gte: hace12m } },
      include: { factura: { select: { fecha: true } } },
    });
    let sumDias = 0, countDias = 0;
    for (const c of cobrosRecientes) {
      if (c.factura?.fecha) {
        const d = Math.floor((new Date(c.fecha).getTime() - new Date(c.factura.fecha).getTime()) / 86400000);
        if (d >= 0) { sumDias += d; countDias++; }
      }
    }
    const mediaDiasCobro = countDias > 0 ? Math.round(sumDias / countDias) : 0;

    // Last payment per client
    for (const cId of Object.keys(clientesMap)) {
      const ultimoCobro = await prisma.cobro.findFirst({
        where: { clienteId: cId, estado: 'PAGADO' },
        orderBy: { fecha: 'desc' },
        select: { fecha: true },
      });
      if (ultimoCobro) clientesMap[cId].ultimoPago = ultimoCobro.fecha.toISOString().slice(0, 10);
    }

    const clientes = Object.values(clientesMap).sort((a, b) => b.totalPendiente - a.totalPendiente);
    const totalPendiente = clientes.reduce((s, c) => s + c.totalPendiente, 0);

    // Round aging totals
    for (const k of Object.keys(aging)) {
      aging[k].total = Math.round(aging[k].total * 100) / 100;
    }

    res.json({
      resumen: {
        totalPendiente: Math.round(totalPendiente * 100) / 100,
        totalClientes: clientes.length,
        aging,
        mediaDiasCobro,
      },
      clientes,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /informes/impagados/:facturaId/recordatorio — Send payment reminder email
router.post('/impagados/:facturaId/recordatorio', async (req: any, res: any) => {
  try {
    const factura = await prisma.factura.findUnique({
      where: { id: req.params.facturaId },
      include: { cliente: true },
    });
    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });

    const smtpRaw = await redis.get('erp:smtp:config');
    if (!smtpRaw) return res.status(400).json({ error: 'SMTP no configurado' });
    const cfg = JSON.parse(smtpRaw);
    if (!cfg.host || !cfg.user) return res.status(400).json({ error: 'Config SMTP incompleta' });

    const emailTo = factura.cliente?.email;
    if (!emailTo) return res.status(400).json({ error: 'Cliente sin email' });

    const empresa = await prisma.configEmpresa.findFirst();
    const pendiente = ((factura.total || 0) - (factura.totalPagado || 0)).toFixed(2);
    const fechaVto = factura.fechaVencimiento
      ? new Date(factura.fechaVencimiento).toLocaleDateString('es-ES')
      : new Date(factura.fecha).toLocaleDateString('es-ES');

    const transporter = nodemailer.createTransport({
      host: cfg.host, port: cfg.port || 587, secure: cfg.secure || false,
      auth: { user: cfg.user, pass: cfg.password },
    });

    await transporter.sendMail({
      from: `"${cfg.fromName || empresa?.nombre || 'ERP'}" <${cfg.fromEmail || cfg.user}>`,
      to: emailTo,
      subject: `Recordatorio de pago - Factura ${factura.numeroCompleto}`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto">
          <h2 style="color:#1e3a5f">Recordatorio de pago</h2>
          <p>Estimado/a <strong>${factura.cliente?.nombre || 'cliente'}</strong>,</p>
          <p>Le recordamos que tiene pendiente de pago la siguiente factura:</p>
          <table style="width:100%;border-collapse:collapse;margin:20px 0">
            <tr style="background:#f1f5f9"><td style="padding:10px;font-weight:bold">Factura</td><td style="padding:10px">${factura.numeroCompleto}</td></tr>
            <tr><td style="padding:10px;font-weight:bold">Fecha</td><td style="padding:10px">${new Date(factura.fecha).toLocaleDateString('es-ES')}</td></tr>
            <tr style="background:#f1f5f9"><td style="padding:10px;font-weight:bold">Vencimiento</td><td style="padding:10px">${fechaVto}</td></tr>
            <tr><td style="padding:10px;font-weight:bold">Importe pendiente</td><td style="padding:10px;font-size:18px;font-weight:bold;color:#dc2626">${pendiente} €</td></tr>
          </table>
          <p>Le rogamos proceda al pago a la mayor brevedad posible.</p>
          <p>Atentamente,<br><strong>${empresa?.nombre || ''}</strong></p>
        </div>`,
    });

    await prisma.notificacion.create({
      data: {
        usuarioId: req.user?.id || factura.creadorId,
        tipo: 'recordatorio_cobro',
        titulo: `Recordatorio enviado: ${factura.numeroCompleto}`,
        mensaje: `Email de recordatorio enviado a ${emailTo} por ${pendiente} €`,
        enlace: `/ventas/facturas?id=${factura.id}`,
      },
    });

    res.json({ ok: true, message: `Recordatorio enviado a ${emailTo}` });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// MODELO 347 - Operaciones con terceros
// ============================================
router.get('/modelo-347', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const data = await calcularModelo347(year);
    res.json(data);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// MODELO 349 - Operaciones intracomunitarias
// ============================================
router.get('/modelo-349', async (req: any, res: any) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const trimestre = req.query.trimestre ? parseInt(req.query.trimestre as string) : undefined;
    const data = await calcularModelo349(year, trimestre);
    res.json(data);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// CUENTA DE RESULTADOS (P&L)
// GET /informes/cuenta-resultados?desde=DATE&hasta=DATE
// ============================================
router.get('/cuenta-resultados', async (req: any, res: any) => {
  try {
    const desde = new Date(req.query.desde as string || new Date(new Date().getFullYear(), 0, 1).toISOString());
    const hasta = new Date(req.query.hasta as string || new Date().toISOString());
    hasta.setHours(23, 59, 59, 999);

    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
      select: { fecha: true, baseImponible: true, total: true, totalIva: true }
    });

    const facturasCompra = await prisma.facturaCompra.findMany({
      where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
      select: { fecha: true, baseImponible: true, total: true, totalIva: true }
    });

    const mesesMap: Record<string, { mes: string; ingresos: number; gastos: number; beneficio: number; margen: number }> = {};

    // Generar todos los meses en el rango
    const cur = new Date(desde.getFullYear(), desde.getMonth(), 1);
    const fin = new Date(hasta.getFullYear(), hasta.getMonth(), 1);
    while (cur <= fin) {
      const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}`;
      mesesMap[key] = { mes: key, ingresos: 0, gastos: 0, beneficio: 0, margen: 0 };
      cur.setMonth(cur.getMonth() + 1);
    }

    facturas.forEach(f => {
      const d = new Date(f.fecha);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (mesesMap[key]) mesesMap[key].ingresos += f.baseImponible || 0;
    });

    facturasCompra.forEach(f => {
      const d = new Date(f.fecha);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (mesesMap[key]) mesesMap[key].gastos += f.baseImponible || 0;
    });

    const meses = Object.values(mesesMap).sort((a, b) => a.mes.localeCompare(b.mes));
    let totalIngresos = 0, totalGastos = 0;
    meses.forEach(m => {
      m.beneficio = m.ingresos - m.gastos;
      m.margen = m.ingresos > 0 ? (m.beneficio / m.ingresos) * 100 : 0;
      totalIngresos += m.ingresos;
      totalGastos += m.gastos;
    });

    res.json({
      meses,
      resumen: {
        totalIngresos,
        totalGastos,
        beneficioBruto: totalIngresos - totalGastos,
        margen: totalIngresos > 0 ? ((totalIngresos - totalGastos) / totalIngresos) * 100 : 0
      }
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// VENTAS POR PERIODO
// GET /informes/ventas-periodo?desde=DATE&hasta=DATE&agrupar=mes|semana|dia
// ============================================
router.get('/ventas-periodo', async (req: any, res: any) => {
  try {
    const desde = new Date(req.query.desde as string || new Date(new Date().getFullYear(), 0, 1).toISOString());
    const hasta = new Date(req.query.hasta as string || new Date().toISOString());
    hasta.setHours(23, 59, 59, 999);
    const agrupar = (req.query.agrupar as string) || 'mes';
    const clienteId = req.query.clienteId as string;
    const vendedorId = req.query.vendedorId as string;

    const where: any = { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } };
    if (clienteId) where.clienteId = clienteId;
    if (vendedorId) where.creadorId = vendedorId;

    const facturas = await prisma.factura.findMany({
      where,
      select: { fecha: true, total: true, baseImponible: true }
    });

    const grupos: Record<string, { periodo: string; cantidad: number; total: number; base: number }> = {};

    facturas.forEach(f => {
      const d = new Date(f.fecha);
      let key: string;
      if (agrupar === 'dia') {
        key = d.toISOString().slice(0, 10);
      } else if (agrupar === 'semana') {
        const startOfWeek = new Date(d);
        startOfWeek.setDate(d.getDate() - d.getDay() + 1);
        key = startOfWeek.toISOString().slice(0, 10);
      } else {
        key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      }
      if (!grupos[key]) grupos[key] = { periodo: key, cantidad: 0, total: 0, base: 0 };
      grupos[key].cantidad += 1;
      grupos[key].total += f.total || 0;
      grupos[key].base += f.baseImponible || 0;
    });

    const periodos = Object.values(grupos)
      .sort((a, b) => a.periodo.localeCompare(b.periodo))
      .map(g => ({ ...g, promedio: g.cantidad > 0 ? g.total / g.cantidad : 0 }));

    const totalVentas = periodos.reduce((s, p) => s + p.total, 0);
    const totalFacturas = periodos.reduce((s, p) => s + p.cantidad, 0);

    res.json({
      periodos,
      resumen: { totalVentas, totalFacturas, promedioFactura: totalFacturas > 0 ? totalVentas / totalFacturas : 0 }
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// AGING (ANTIGÜEDAD DE DEUDA)
// GET /informes/aging?fecha=DATE
// ============================================
router.get('/aging', async (req: any, res: any) => {
  try {
    const fecha = req.query.fecha ? new Date(req.query.fecha as string) : new Date();

    const facturasPendientes = await prisma.factura.findMany({
      where: {
        estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] },
        fecha: { lte: fecha }
      },
      select: { id: true, fecha: true, total: true, totalPagado: true, clienteId: true, nombreCliente: true, numeroCompleto: true }
    });

    const brackets = [
      { label: '0-30 dias', min: 0, max: 30, total: 0, clientes: {} as Record<string, { nombre: string; total: number; facturas: number }> },
      { label: '31-60 dias', min: 31, max: 60, total: 0, clientes: {} as Record<string, { nombre: string; total: number; facturas: number }> },
      { label: '61-90 dias', min: 61, max: 90, total: 0, clientes: {} as Record<string, { nombre: string; total: number; facturas: number }> },
      { label: '90+ dias', min: 91, max: 99999, total: 0, clientes: {} as Record<string, { nombre: string; total: number; facturas: number }> },
    ];

    facturasPendientes.forEach(f => {
      const pendiente = (f.total || 0) - (f.totalPagado || 0);
      if (pendiente <= 0) return;
      const dias = Math.floor((fecha.getTime() - new Date(f.fecha).getTime()) / (1000 * 60 * 60 * 24));
      const bracket = brackets.find(b => dias >= b.min && dias <= b.max);
      if (bracket) {
        bracket.total += pendiente;
        if (!bracket.clientes[f.clienteId]) {
          bracket.clientes[f.clienteId] = { nombre: f.nombreCliente || 'Sin nombre', total: 0, facturas: 0 };
        }
        bracket.clientes[f.clienteId].total += pendiente;
        bracket.clientes[f.clienteId].facturas += 1;
      }
    });

    const totalPendiente = brackets.reduce((s, b) => s + b.total, 0);

    res.json({
      brackets: brackets.map(b => ({
        label: b.label,
        total: b.total,
        porcentaje: totalPendiente > 0 ? (b.total / totalPendiente) * 100 : 0,
        clientes: Object.values(b.clientes).sort((a, b) => b.total - a.total)
      })),
      totalPendiente
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// TOP CLIENTES
// GET /informes/top-clientes?desde=DATE&hasta=DATE&limite=10
// ============================================
router.get('/top-clientes', async (req: any, res: any) => {
  try {
    const desde = new Date(req.query.desde as string || new Date(new Date().getFullYear(), 0, 1).toISOString());
    const hasta = new Date(req.query.hasta as string || new Date().toISOString());
    hasta.setHours(23, 59, 59, 999);
    const limite = parseInt(req.query.limite as string) || 10;

    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
      select: { clienteId: true, nombreCliente: true, total: true, baseImponible: true }
    });

    const clientesMap: Record<string, { clienteId: string; nombre: string; total: number; base: number; facturas: number }> = {};
    facturas.forEach(f => {
      if (!clientesMap[f.clienteId]) {
        clientesMap[f.clienteId] = { clienteId: f.clienteId, nombre: f.nombreCliente || 'Sin nombre', total: 0, base: 0, facturas: 0 };
      }
      clientesMap[f.clienteId].total += f.total || 0;
      clientesMap[f.clienteId].base += f.baseImponible || 0;
      clientesMap[f.clienteId].facturas += 1;
    });

    const ranking = Object.values(clientesMap)
      .sort((a, b) => b.total - a.total)
      .slice(0, limite);

    const totalGeneral = facturas.reduce((s, f) => s + (f.total || 0), 0);

    res.json({
      clientes: ranking.map((c, i) => ({
        posicion: i + 1,
        ...c,
        porcentaje: totalGeneral > 0 ? (c.total / totalGeneral) * 100 : 0
      })),
      totalGeneral
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// TOP ARTICULOS
// GET /informes/top-articulos?desde=DATE&hasta=DATE&limite=10
// ============================================
router.get('/top-articulos', async (req: any, res: any) => {
  try {
    const desde = new Date(req.query.desde as string || new Date(new Date().getFullYear(), 0, 1).toISOString());
    const hasta = new Date(req.query.hasta as string || new Date().toISOString());
    hasta.setHours(23, 59, 59, 999);
    const limite = parseInt(req.query.limite as string) || 10;

    const lineas = await prisma.lineaFactura.findMany({
      where: {
        factura: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } }
      },
      select: { articuloId: true, referencia: true, descripcion: true, cantidad: true, totalLinea: true, baseLinea: true }
    });

    const artMap: Record<string, { articuloId: string; referencia: string; descripcion: string; cantidad: number; total: number; base: number; ventas: number }> = {};
    lineas.forEach(l => {
      const key = l.articuloId || l.descripcion;
      if (!artMap[key]) {
        artMap[key] = { articuloId: l.articuloId || '', referencia: l.referencia || '', descripcion: l.descripcion, cantidad: 0, total: 0, base: 0, ventas: 0 };
      }
      artMap[key].cantidad += l.cantidad || 0;
      artMap[key].total += l.totalLinea || 0;
      artMap[key].base += l.baseLinea || 0;
      artMap[key].ventas += 1;
    });

    const porCantidad = Object.values(artMap).sort((a, b) => b.cantidad - a.cantidad).slice(0, limite);
    const porIngreso = Object.values(artMap).sort((a, b) => b.total - a.total).slice(0, limite);

    res.json({
      porCantidad: porCantidad.map((a, i) => ({ posicion: i + 1, ...a })),
      porIngreso: porIngreso.map((a, i) => ({ posicion: i + 1, ...a }))
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// RESUMEN DE IMPUESTOS (IVA repercutido vs soportado)
// GET /informes/impuestos?desde=DATE&hasta=DATE
// ============================================
router.get('/impuestos', async (req: any, res: any) => {
  try {
    const desde = new Date(req.query.desde as string || new Date(new Date().getFullYear(), 0, 1).toISOString());
    const hasta = new Date(req.query.hasta as string || new Date().toISOString());
    hasta.setHours(23, 59, 59, 999);

    // IVA Repercutido (facturas emitidas)
    const lineasEmitidas = await prisma.lineaFactura.findMany({
      where: {
        factura: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } }
      },
      select: { tipoIva: true, baseLinea: true, ivaLinea: true }
    });

    const repercutido: Record<number, { tipo: number; base: number; cuota: number }> = {};
    lineasEmitidas.forEach(l => {
      const t = l.tipoIva || 0;
      if (!repercutido[t]) repercutido[t] = { tipo: t, base: 0, cuota: 0 };
      repercutido[t].base += l.baseLinea || 0;
      repercutido[t].cuota += l.ivaLinea || 0;
    });

    // IVA Soportado (facturas de compra)
    const lineasCompra = await prisma.lineaFacturaCompra.findMany({
      where: {
        factura: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } }
      },
      select: { tipoIva: true, baseLinea: true, ivaLinea: true }
    });

    const soportado: Record<number, { tipo: number; base: number; cuota: number }> = {};
    lineasCompra.forEach(l => {
      const t = l.tipoIva || 0;
      if (!soportado[t]) soportado[t] = { tipo: t, base: 0, cuota: 0 };
      soportado[t].base += l.baseLinea || 0;
      soportado[t].cuota += l.ivaLinea || 0;
    });

    const totalRepercutido = Object.values(repercutido).reduce((s, r) => s + r.cuota, 0);
    const totalSoportado = Object.values(soportado).reduce((s, r) => s + r.cuota, 0);

    res.json({
      repercutido: Object.values(repercutido).sort((a, b) => b.tipo - a.tipo),
      soportado: Object.values(soportado).sort((a, b) => b.tipo - a.tipo),
      totalRepercutido,
      totalSoportado,
      liquidacion: totalRepercutido - totalSoportado,
      baseRepercutido: Object.values(repercutido).reduce((s, r) => s + r.base, 0),
      baseSoportado: Object.values(soportado).reduce((s, r) => s + r.base, 0)
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// GET /informes/ejecutivo-pdf?anio=2027&mes=1
// ============================================
router.get('/ejecutivo-pdf', async (req: any, res: any) => {
  try {
    const anio = parseInt(req.query.anio as string) || new Date().getFullYear();
    const mes = req.query.mes ? parseInt(req.query.mes as string) : undefined;
    const buffer = await generarInformeEjecutivoPDF(anio, mes);
    const filename = mes ? `informe-ejecutivo-${anio}-${String(mes).padStart(2, '0')}.pdf` : `informe-ejecutivo-${anio}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(buffer);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
