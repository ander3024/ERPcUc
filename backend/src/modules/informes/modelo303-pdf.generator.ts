import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';

interface M303Data {
  year: number;
  trimestre: number;
  empresa: any;
  ivaRepercutido: { base: number; cuota: number; tipo: number }[];
  ivaSoportado: { base: number; cuota: number; tipo: number }[];
  totalRepercutido: number;
  totalSoportado: number;
  resultado: number;
  compensar: number;
  aIngresar: number;
  numFacturasEmitidas: number;
  numFacturasRecibidas: number;
}

async function calcularDatos303(year: number, trimestre: number, compensar: number): Promise<M303Data> {
  const empresa = await prisma.configEmpresa.findFirst();
  const startMonth = (trimestre - 1) * 3;
  const desde = new Date(year, startMonth, 1);
  const hasta = new Date(year, startMonth + 3, 0, 23, 59, 59);

  const facturas = await prisma.factura.findMany({
    where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
    include: { lineas: true },
  });

  const facturasCompra = await prisma.facturaCompra.findMany({
    where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
    include: { lineas: true },
  });

  const ivaRepMap: Record<number, { base: number; cuota: number }> = {};
  const ivaSopMap: Record<number, { base: number; cuota: number }> = {};

  for (const f of facturas) {
    for (const l of f.lineas) {
      const tipo = l.tipoIva || 21;
      if (!ivaRepMap[tipo]) ivaRepMap[tipo] = { base: 0, cuota: 0 };
      const lineBase = (l.cantidad || 1) * (l.precioUnitario || 0) * (1 - (l.descuento || 0) / 100);
      ivaRepMap[tipo].base += lineBase;
      ivaRepMap[tipo].cuota += lineBase * tipo / 100;
    }
  }

  for (const f of facturasCompra) {
    for (const l of f.lineas) {
      const tipo = l.tipoIva || 21;
      if (!ivaSopMap[tipo]) ivaSopMap[tipo] = { base: 0, cuota: 0 };
      const lineBase = (l.cantidad || 1) * (l.precioUnitario || 0) * (1 - (l.descuento || 0) / 100);
      ivaSopMap[tipo].base += lineBase;
      ivaSopMap[tipo].cuota += lineBase * tipo / 100;
    }
  }

  const ivaRep = Object.entries(ivaRepMap).map(([tipo, v]) => ({ tipo: Number(tipo), base: Math.round(v.base * 100) / 100, cuota: Math.round(v.cuota * 100) / 100 }));
  const ivaSop = Object.entries(ivaSopMap).map(([tipo, v]) => ({ tipo: Number(tipo), base: Math.round(v.base * 100) / 100, cuota: Math.round(v.cuota * 100) / 100 }));

  const totalRep = Math.round(ivaRep.reduce((s, r) => s + r.cuota, 0) * 100) / 100;
  const totalSop = Math.round(ivaSop.reduce((s, r) => s + r.cuota, 0) * 100) / 100;
  const resultado = Math.round((totalRep - totalSop) * 100) / 100;
  const aIngresar = Math.round((resultado - compensar) * 100) / 100;

  return {
    year, trimestre, empresa,
    ivaRepercutido: ivaRep, ivaSoportado: ivaSop,
    totalRepercutido: totalRep, totalSoportado: totalSop,
    resultado, compensar, aIngresar,
    numFacturasEmitidas: facturas.length,
    numFacturasRecibidas: facturasCompra.length,
  };
}

export async function generarModelo303PDF(year: number, trimestre: number, compensar = 0): Promise<Buffer> {
  const d = await calcularDatos303(year, trimestre, compensar);
  const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const trimNames = ['Primer trimestre (1T)', 'Segundo trimestre (2T)', 'Tercer trimestre (3T)', 'Cuarto trimestre (4T)'];

  const LEFT = 50;
  const RIGHT = 545;
  const W = RIGHT - LEFT;
  const RED = '#b91c1c';
  const DARK = '#1e293b';
  const HEADER_BG = '#1e3a5f';

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = 45;

    // Title bar
    doc.rect(LEFT, y, W, 35).fill(HEADER_BG);
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#fff')
      .text('MODELO 303', LEFT + 15, y + 9);
    doc.fontSize(9).font('Helvetica').fillColor('#ddd')
      .text('Impuesto sobre el Valor Añadido - Autoliquidación', LEFT + 130, y + 12);
    y += 45;

    // Info box
    doc.rect(LEFT, y, W, 50).fill('#f1f5f9').stroke('#cbd5e1');
    doc.fontSize(9).font('Helvetica-Bold').fillColor(DARK);
    doc.text('Sujeto pasivo:', LEFT + 10, y + 8);
    doc.font('Helvetica').text(d.empresa?.nombre || '', LEFT + 90, y + 8);
    doc.font('Helvetica-Bold').text('NIF/CIF:', LEFT + 10, y + 22);
    doc.font('Helvetica').text(d.empresa?.cifNif || '', LEFT + 90, y + 22);
    doc.font('Helvetica-Bold').text('Ejercicio:', LEFT + 300, y + 8);
    doc.font('Helvetica').text(String(d.year), LEFT + 360, y + 8);
    doc.font('Helvetica-Bold').text('Periodo:', LEFT + 300, y + 22);
    doc.font('Helvetica').text(trimNames[d.trimestre - 1] || '', LEFT + 360, y + 22);
    doc.font('Helvetica-Bold').text('Dirección:', LEFT + 10, y + 36);
    doc.font('Helvetica').text(d.empresa?.direccion || '', LEFT + 90, y + 36, { width: W - 100 });
    y += 60;

    // IVA Devengado section
    y += 5;
    doc.rect(LEFT, y, W, 22).fill('#dc2626');
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#fff')
      .text('IVA DEVENGADO (Repercutido)', LEFT + 10, y + 5);
    y += 28;

    // Table header
    const colW = [200, 100, 100, 95];
    const headers = ['Régimen / Tipo', 'Base imponible', 'Tipo %', 'Cuota'];
    doc.rect(LEFT, y, W, 18).fill('#fef2f2');
    doc.fontSize(8).font('Helvetica-Bold').fillColor(RED);
    let cx = LEFT + 5;
    headers.forEach((h, i) => { doc.text(h, cx, y + 5, { width: colW[i], align: i > 0 ? 'right' : 'left' }); cx += colW[i]; });
    y += 20;

    doc.font('Helvetica').fillColor(DARK).fontSize(8);
    if (d.ivaRepercutido.length === 0) {
      doc.text('Sin operaciones en este periodo', LEFT + 5, y + 4);
      y += 18;
    } else {
      for (const r of d.ivaRepercutido) {
        doc.rect(LEFT, y, W, 16).fill(y % 2 === 0 ? '#fff' : '#fafafa');
        let tx = LEFT + 5;
        doc.fillColor(DARK);
        doc.text(`Régimen general - IVA ${r.tipo}%`, tx, y + 4, { width: colW[0] }); tx += colW[0];
        doc.text(fmtMoney(r.base), tx, y + 4, { width: colW[1], align: 'right' }); tx += colW[1];
        doc.text(`${r.tipo}%`, tx, y + 4, { width: colW[2], align: 'right' }); tx += colW[2];
        doc.text(fmtMoney(r.cuota), tx, y + 4, { width: colW[3], align: 'right' });
        y += 16;
      }
    }

    // Total repercutido
    doc.rect(LEFT, y, W, 20).fill('#fef2f2');
    doc.fontSize(9).font('Helvetica-Bold').fillColor(RED);
    doc.text('TOTAL IVA DEVENGADO', LEFT + 5, y + 5);
    doc.text(fmtMoney(d.totalRepercutido), LEFT + W - 105, y + 5, { width: 100, align: 'right' });
    doc.text(`(${d.numFacturasEmitidas} facturas emitidas)`, LEFT + 210, y + 5, { width: 200 });
    y += 28;

    // IVA Deducible section
    doc.rect(LEFT, y, W, 22).fill('#16a34a');
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#fff')
      .text('IVA DEDUCIBLE (Soportado)', LEFT + 10, y + 5);
    y += 28;

    doc.rect(LEFT, y, W, 18).fill('#f0fdf4');
    doc.fontSize(8).font('Helvetica-Bold').fillColor('#15803d');
    cx = LEFT + 5;
    headers.forEach((h, i) => { doc.text(h, cx, y + 5, { width: colW[i], align: i > 0 ? 'right' : 'left' }); cx += colW[i]; });
    y += 20;

    doc.font('Helvetica').fillColor(DARK).fontSize(8);
    if (d.ivaSoportado.length === 0) {
      doc.text('Sin operaciones en este periodo', LEFT + 5, y + 4);
      y += 18;
    } else {
      for (const r of d.ivaSoportado) {
        doc.rect(LEFT, y, W, 16).fill(y % 2 === 0 ? '#fff' : '#fafafa');
        let tx = LEFT + 5;
        doc.fillColor(DARK);
        doc.text(`Bienes y servicios - IVA ${r.tipo}%`, tx, y + 4, { width: colW[0] }); tx += colW[0];
        doc.text(fmtMoney(r.base), tx, y + 4, { width: colW[1], align: 'right' }); tx += colW[1];
        doc.text(`${r.tipo}%`, tx, y + 4, { width: colW[2], align: 'right' }); tx += colW[2];
        doc.text(fmtMoney(r.cuota), tx, y + 4, { width: colW[3], align: 'right' });
        y += 16;
      }
    }

    // Total soportado
    doc.rect(LEFT, y, W, 20).fill('#f0fdf4');
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#15803d');
    doc.text('TOTAL IVA DEDUCIBLE', LEFT + 5, y + 5);
    doc.text(fmtMoney(d.totalSoportado), LEFT + W - 105, y + 5, { width: 100, align: 'right' });
    doc.text(`(${d.numFacturasRecibidas} facturas recibidas)`, LEFT + 210, y + 5, { width: 200 });
    y += 30;

    // Resultado section
    doc.rect(LEFT, y, W, 90).fill('#f8fafc').stroke('#cbd5e1');
    doc.fontSize(10).font('Helvetica-Bold').fillColor(DARK);
    doc.text('RESULTADO', LEFT + 10, y + 8);
    y += 25;

    const rows = [
      ['[64] Cuota IVA devengado', fmtMoney(d.totalRepercutido)],
      ['[78] Cuota IVA deducible', fmtMoney(d.totalSoportado)],
      ['[87] Diferencia (64 - 78)', fmtMoney(d.resultado)],
      ['[110] Compensación periodos anteriores', fmtMoney(d.compensar)],
    ];

    doc.fontSize(8).font('Helvetica');
    for (const [label, val] of rows) {
      doc.fillColor('#475569').text(label, LEFT + 15, y, { width: 300 });
      doc.fillColor(DARK).text(val, LEFT + W - 120, y, { width: 110, align: 'right' });
      y += 15;
    }
    y += 8;

    // Final result
    const color = d.aIngresar >= 0 ? RED : '#15803d';
    doc.rect(LEFT, y, W, 35).fill(d.aIngresar >= 0 ? '#fef2f2' : '#f0fdf4').stroke(color);
    doc.fontSize(12).font('Helvetica-Bold').fillColor(color);
    doc.text(d.aIngresar >= 0 ? '[111] RESULTADO A INGRESAR' : '[111] RESULTADO A DEVOLVER', LEFT + 15, y + 10);
    doc.fontSize(14).text(fmtMoney(Math.abs(d.aIngresar)), LEFT + W - 160, y + 8, { width: 150, align: 'right' });
    y += 50;

    // Footer
    doc.fontSize(7).font('Helvetica').fillColor('#94a3b8');
    doc.text(`Documento generado por NEXO ERP el ${new Date().toLocaleDateString('es-ES')} — No sustituye al documento oficial del modelo 303 de la AEAT`, LEFT, y, { width: W, align: 'center' });
    y += 12;
    doc.text('Este documento es un borrador informativo para revisión previa a la presentación telemática', LEFT, y, { width: W, align: 'center' });

    doc.end();
  });
}
