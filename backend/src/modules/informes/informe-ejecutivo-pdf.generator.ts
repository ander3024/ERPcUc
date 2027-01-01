import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';

export async function generarInformeEjecutivoPDF(anio: number, mes?: number): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Informe Ejecutivo ${mes ? `${mes}/${anio}` : anio}`, Author: 'NEXO ERP' } });
  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));

  const desde = mes ? new Date(anio, mes - 1, 1) : new Date(anio, 0, 1);
  const hasta = mes ? new Date(anio, mes, 0, 23, 59, 59) : new Date(anio, 11, 31, 23, 59, 59);
  const periodoAnteriorDesde = mes ? new Date(anio, mes - 2, 1) : new Date(anio - 1, 0, 1);
  const periodoAnteriorHasta = mes ? new Date(anio, mes - 1, 0, 23, 59, 59) : new Date(anio - 1, 11, 31, 23, 59, 59);

  const [ventas, ventasAnt, compras, comprasAnt, cobros, clientes, factsPendientes, topClientes, topArticulos] = await Promise.all([
    prisma.factura.aggregate({ where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } }, _sum: { total: true, baseImponible: true, totalIva: true, totalPagado: true }, _count: true }),
    prisma.factura.aggregate({ where: { fecha: { gte: periodoAnteriorDesde, lte: periodoAnteriorHasta }, estado: { not: 'ANULADA' } }, _sum: { total: true }, _count: true }),
    prisma.$queryRaw`SELECT COALESCE(SUM(total),0) as total, COUNT(*) as count FROM facturas_compra WHERE fecha >= ${desde} AND fecha <= ${hasta} AND estado != 'ANULADA'` as any,
    prisma.$queryRaw`SELECT COALESCE(SUM(total),0) as total FROM facturas_compra WHERE fecha >= ${periodoAnteriorDesde} AND fecha <= ${periodoAnteriorHasta} AND estado != 'ANULADA'` as any,
    prisma.cobro.aggregate({ where: { fecha: { gte: desde, lte: hasta }, estado: 'PAGADO' }, _sum: { importe: true }, _count: true }),
    prisma.cliente.count({ where: { activo: true } }),
    prisma.factura.aggregate({ where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA'] } }, _sum: { total: true, totalPagado: true }, _count: true }),
    prisma.$queryRaw`SELECT c.nombre, SUM(f.total) as total, COUNT(f.id) as facturas FROM clientes c JOIN facturas f ON f."clienteId"=c.id WHERE f.fecha>=${desde} AND f.fecha<=${hasta} AND f.estado!='ANULADA' GROUP BY c.id, c.nombre ORDER BY total DESC LIMIT 10` as any,
    prisma.$queryRaw`SELECT a.nombre, a.referencia, SUM(lf."totalLinea") as total, SUM(lf.cantidad) as unidades FROM articulos a JOIN lineas_factura lf ON lf."articuloId"=a.id JOIN facturas f ON f.id=lf."facturaId" WHERE f.fecha>=${desde} AND f.fecha<=${hasta} AND f.estado!='ANULADA' GROUP BY a.id, a.nombre, a.referencia ORDER BY total DESC LIMIT 10` as any
  ]);

  const totalVentas = ventas._sum.total || 0;
  const totalVentasAnt = ventasAnt._sum.total || 0;
  const totalCompras = Number(compras[0]?.total || 0);
  const totalComprasAnt = Number(comprasAnt[0]?.total || 0);
  const totalCobros = cobros._sum.importe || 0;
  const margen = totalVentas - totalCompras;
  const margenPct = totalVentas > 0 ? (margen / totalVentas * 100) : 0;
  const crecimiento = totalVentasAnt > 0 ? ((totalVentas - totalVentasAnt) / totalVentasAnt * 100) : 0;
  const pendienteCobro = (factsPendientes._sum.total || 0) - (factsPendientes._sum.totalPagado || 0);

  const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 }).format(n);
  const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

  const BLUE = '#1e40af';
  const GRAY = '#64748b';
  const GREEN = '#059669';
  const RED = '#dc2626';

  // Header
  doc.rect(0, 0, 595, 100).fill(BLUE);
  doc.fontSize(24).fillColor('white').text('INFORME EJECUTIVO', 50, 30);
  doc.fontSize(12).text(mes ? `${new Date(anio, mes - 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })}` : `Ejercicio ${anio}`, 50, 60);
  doc.fontSize(9).text(`Generado: ${new Date().toLocaleDateString('es-ES')} | NEXO ERP`, 50, 78);
  doc.fillColor('black');

  let y = 120;

  // KPIs
  doc.fontSize(14).fillColor(BLUE).text('RESUMEN FINANCIERO', 50, y);
  y += 25;

  const kpis = [
    ['Ventas', fmt(totalVentas), pct(crecimiento)],
    ['Compras', fmt(totalCompras), pct(totalComprasAnt > 0 ? ((totalCompras - totalComprasAnt) / totalComprasAnt * 100) : 0)],
    ['Margen Bruto', fmt(margen), `${margenPct.toFixed(1)}%`],
    ['Cobros', fmt(totalCobros), `${ventas._count} facturas`],
    ['Pendiente Cobro', fmt(pendienteCobro), `${factsPendientes._count} facturas`]
  ];

  const kpiWidth = 100;
  kpis.forEach((kpi, i) => {
    const x = 50 + i * kpiWidth;
    doc.fontSize(8).fillColor(GRAY).text(kpi[0], x, y, { width: kpiWidth - 5 });
    doc.fontSize(11).fillColor('black').text(kpi[1], x, y + 12, { width: kpiWidth - 5 });
    doc.fontSize(7).fillColor(kpi[2].startsWith('+') ? GREEN : kpi[2].startsWith('-') ? RED : GRAY).text(kpi[2], x, y + 26, { width: kpiWidth - 5 });
  });

  y += 50;
  doc.moveTo(50, y).lineTo(545, y).stroke('#e5e7eb');
  y += 15;

  // Top Clientes
  doc.fontSize(14).fillColor(BLUE).text('TOP 10 CLIENTES', 50, y);
  y += 20;

  doc.fontSize(8).fillColor(GRAY);
  doc.text('#', 50, y, { width: 20 });
  doc.text('CLIENTE', 70, y, { width: 200 });
  doc.text('FACTURAS', 300, y, { width: 60, align: 'right' });
  doc.text('TOTAL', 380, y, { width: 120, align: 'right' });
  y += 15;
  doc.moveTo(50, y - 3).lineTo(545, y - 3).stroke('#e5e7eb');

  (topClientes as any[]).forEach((c: any, i: number) => {
    if (y > 700) { doc.addPage(); y = 50; }
    doc.fontSize(9).fillColor('black');
    doc.text(`${i + 1}`, 50, y, { width: 20 });
    doc.text(String(c.nombre).substring(0, 35), 70, y, { width: 200 });
    doc.text(String(Number(c.facturas)), 300, y, { width: 60, align: 'right' });
    doc.text(fmt(Number(c.total)), 380, y, { width: 120, align: 'right' });

    const barWidth = Math.min(Number(c.total) / (Number((topClientes as any[])[0]?.total) || 1) * 100, 100);
    doc.rect(500, y + 2, barWidth * 0.4, 8).fill('#3b82f640');
    y += 16;
  });

  y += 15;
  if (y > 600) { doc.addPage(); y = 50; }

  // Top Artículos
  doc.fontSize(14).fillColor(BLUE).text('TOP 10 ARTÍCULOS', 50, y);
  y += 20;

  doc.fontSize(8).fillColor(GRAY);
  doc.text('#', 50, y, { width: 20 });
  doc.text('ARTÍCULO', 70, y, { width: 200 });
  doc.text('UNIDADES', 300, y, { width: 60, align: 'right' });
  doc.text('TOTAL', 380, y, { width: 120, align: 'right' });
  y += 15;
  doc.moveTo(50, y - 3).lineTo(545, y - 3).stroke('#e5e7eb');

  (topArticulos as any[]).forEach((a: any, i: number) => {
    if (y > 700) { doc.addPage(); y = 50; }
    doc.fontSize(9).fillColor('black');
    doc.text(`${i + 1}`, 50, y, { width: 20 });
    doc.text(`${a.referencia ? a.referencia + ' - ' : ''}${String(a.nombre).substring(0, 30)}`, 70, y, { width: 200 });
    doc.text(String(Number(a.unidades).toFixed(0)), 300, y, { width: 60, align: 'right' });
    doc.text(fmt(Number(a.total)), 380, y, { width: 120, align: 'right' });
    y += 16;
  });

  y += 15;
  if (y > 650) { doc.addPage(); y = 50; }

  // Summary stats
  doc.fontSize(14).fillColor(BLUE).text('INDICADORES CLAVE', 50, y);
  y += 20;

  const stats = [
    ['Clientes activos', String(clientes)],
    ['Facturas emitidas', String(ventas._count)],
    ['Ticket medio', fmt(ventas._count > 0 ? totalVentas / ventas._count : 0)],
    ['Tasa de cobro', `${totalVentas > 0 ? (totalCobros / totalVentas * 100).toFixed(1) : 0}%`],
    ['Crecimiento vs anterior', pct(crecimiento)]
  ];

  stats.forEach(([label, value]) => {
    doc.fontSize(9).fillColor(GRAY).text(label, 50, y, { width: 200 });
    doc.fontSize(10).fillColor('black').text(value, 260, y, { width: 200, align: 'right' });
    y += 18;
  });

  // Footer
  const pageCount = (doc as any).bufferedPageRange().count;
  for (let i = 0; i < pageCount; i++) {
    doc.switchToPage(i);
    doc.fontSize(7).fillColor(GRAY).text(`NEXO ERP - Informe Ejecutivo - Página ${i + 1} de ${pageCount}`, 50, 780, { align: 'center', width: 495 });
  }

  doc.end();
  return new Promise(resolve => doc.on('end', () => resolve(Buffer.concat(chunks))));
}
