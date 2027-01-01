import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';

export async function generarLibroFacturasEmitidasPDF(year: number, trimestre?: number): Promise<Buffer> {
  const empresa = await prisma.configEmpresa.findFirst();
  const desde = trimestre ? new Date(year, (trimestre - 1) * 3, 1) : new Date(year, 0, 1);
  const hasta = trimestre ? new Date(year, trimestre * 3, 0, 23, 59, 59) : new Date(year, 11, 31, 23, 59, 59);

  const facturas = await prisma.factura.findMany({
    where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
    include: { cliente: { select: { nombre: true, cifNif: true } }, lineas: true },
    orderBy: { fecha: 'asc' },
  });

  const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtDate = (d: Date) => d.toLocaleDateString('es-ES');
  const LEFT = 30;
  const RIGHT = 565;
  const W = RIGHT - LEFT;
  const BLUE = '#1e3a5f';

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape', bufferPages: true });

    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const PW = 841 - 60;

    const drawHeader = () => {
      doc.rect(LEFT, 25, PW, 30).fill(BLUE);
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#fff')
        .text('LIBRO REGISTRO DE FACTURAS EMITIDAS', LEFT + 10, 32, { width: PW - 20 });
      doc.fontSize(8).font('Helvetica').fillColor('#ddd')
        .text(`${empresa?.nombre || ''} — CIF: ${empresa?.cif || ''} — Ejercicio ${year}${trimestre ? ` (${trimestre}T)` : ''}`, LEFT + 400, 34, { width: 300, align: 'right' });

      doc.y = 65;
      const cols = [35, 65, 95, 200, 80, 70, 70, 50, 70, 50, 70];
      const headers = ['Nº', 'Fecha', 'Nº Factura', 'Cliente', 'CIF/NIF', 'Base 21%', 'IVA 21%', 'Base 10%', 'IVA 10%', 'Base 4%', 'Total'];

      doc.rect(LEFT, 58, PW, 16).fill('#f1f5f9');
      doc.fontSize(6).font('Helvetica-Bold').fillColor('#334155');

      let cx = LEFT + 3;
      headers.forEach((h, i) => {
        doc.text(h, cx, 62, { width: cols[i], align: i >= 5 ? 'right' : 'left' });
        cx += cols[i];
      });

      return 78;
    };

    let y = drawHeader();
    let num = 0;
    let totBase21 = 0, totIva21 = 0, totBase10 = 0, totIva10 = 0, totBase4 = 0, totTotal = 0;

    for (const f of facturas) {
      if (y > 520) {
        doc.addPage({ layout: 'landscape' });
        y = drawHeader();
      }
      num++;

      let base21 = 0, iva21 = 0, base10 = 0, iva10 = 0, base4 = 0;
      for (const l of f.lineas) {
        const base = (l.cantidad || 1) * (l.precioUnitario || 0) * (1 - (l.descuento || 0) / 100);
        const tipo = l.tipoIva || 21;
        if (tipo >= 20) { base21 += base; iva21 += base * tipo / 100; }
        else if (tipo >= 9) { base10 += base; iva10 += base * tipo / 100; }
        else { base4 += base; }
      }

      totBase21 += base21; totIva21 += iva21;
      totBase10 += base10; totIva10 += iva10;
      totBase4 += base4; totTotal += f.total;

      const bg = num % 2 === 0 ? '#f8fafc' : '#fff';
      doc.rect(LEFT, y - 2, PW, 14).fill(bg);
      doc.fontSize(6).font('Helvetica').fillColor('#1e293b');

      const cols = [35, 65, 95, 200, 80, 70, 70, 50, 70, 50, 70];
      const vals = [
        String(num),
        fmtDate(f.fecha),
        f.numeroCompleto,
        (f.cliente?.nombre || '').substring(0, 35),
        f.cliente?.cifNif || '',
        fmtMoney(base21),
        fmtMoney(iva21),
        fmtMoney(base10),
        fmtMoney(iva10),
        fmtMoney(base4),
        fmtMoney(f.total),
      ];

      let cx = LEFT + 3;
      vals.forEach((v, i) => {
        doc.text(v, cx, y, { width: cols[i], align: i >= 5 ? 'right' : 'left' });
        cx += cols[i];
      });

      y += 14;
    }

    // Totals row
    y += 4;
    doc.rect(LEFT, y - 2, PW, 16).fill('#1e3a5f');
    doc.fontSize(7).font('Helvetica-Bold').fillColor('#fff');

    const cols = [35, 65, 95, 200, 80, 70, 70, 50, 70, 50, 70];
    const totals = [
      '', '', '', `TOTAL (${facturas.length} facturas)`, '',
      fmtMoney(totBase21), fmtMoney(totIva21),
      fmtMoney(totBase10), fmtMoney(totIva10),
      fmtMoney(totBase4), fmtMoney(totTotal),
    ];

    let cx = LEFT + 3;
    totals.forEach((v, i) => {
      doc.text(v, cx, y + 1, { width: cols[i], align: i >= 5 ? 'right' : 'left' });
      cx += cols[i];
    });

    // Footer
    y += 25;
    doc.fontSize(6).font('Helvetica').fillColor('#94a3b8');
    doc.text(`Generado por NEXO ERP el ${new Date().toLocaleDateString('es-ES')}`, LEFT, y, { width: PW, align: 'center' });

    doc.end();
  });
}

export async function generarLibroFacturasRecibidasPDF(year: number, trimestre?: number): Promise<Buffer> {
  const empresa = await prisma.configEmpresa.findFirst();
  const desde = trimestre ? new Date(year, (trimestre - 1) * 3, 1) : new Date(year, 0, 1);
  const hasta = trimestre ? new Date(year, trimestre * 3, 0, 23, 59, 59) : new Date(year, 11, 31, 23, 59, 59);

  const facturas = await prisma.facturaCompra.findMany({
    where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
    include: { proveedor: { select: { nombre: true, cifNif: true } }, lineas: true },
    orderBy: { fecha: 'asc' },
  });

  const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtDate = (d: Date) => d.toLocaleDateString('es-ES');
  const LEFT = 30;
  const BLUE = '#1e3a5f';

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape', bufferPages: true });

    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const PW = 841 - 60;

    const drawHeader = () => {
      doc.rect(LEFT, 25, PW, 30).fill('#7c3aed');
      doc.fontSize(12).font('Helvetica-Bold').fillColor('#fff')
        .text('LIBRO REGISTRO DE FACTURAS RECIBIDAS', LEFT + 10, 32, { width: PW - 20 });
      doc.fontSize(8).font('Helvetica').fillColor('#ddd')
        .text(`${empresa?.nombre || ''} — CIF: ${empresa?.cif || ''} — Ejercicio ${year}${trimestre ? ` (${trimestre}T)` : ''}`, LEFT + 400, 34, { width: 300, align: 'right' });

      doc.y = 65;
      const headers = ['Nº', 'Fecha', 'Nº Factura', 'Proveedor', 'CIF/NIF', 'Base imp.', 'IVA', 'Total'];

      doc.rect(LEFT, 58, PW, 16).fill('#f5f3ff');
      doc.fontSize(6.5).font('Helvetica-Bold').fillColor('#4c1d95');

      const cols = [35, 65, 100, 230, 95, 90, 80, 90];
      let cx = LEFT + 3;
      headers.forEach((h, i) => {
        doc.text(h, cx, 62, { width: cols[i], align: i >= 5 ? 'right' : 'left' });
        cx += cols[i];
      });

      return 78;
    };

    let y = drawHeader();
    let num = 0;
    let totBase = 0, totIva = 0, totTotal = 0;

    for (const f of facturas) {
      if (y > 520) {
        doc.addPage({ layout: 'landscape' });
        y = drawHeader();
      }
      num++;

      let base = 0, iva = 0;
      for (const l of f.lineas) {
        const lb = (l.cantidad || 1) * (l.precioUnitario || 0) * (1 - (l.descuento || 0) / 100);
        base += lb;
        iva += lb * (l.tipoIva || 21) / 100;
      }
      totBase += base; totIva += iva; totTotal += f.total;

      const bg = num % 2 === 0 ? '#faf5ff' : '#fff';
      doc.rect(LEFT, y - 2, PW, 14).fill(bg);
      doc.fontSize(6.5).font('Helvetica').fillColor('#1e293b');

      const cols = [35, 65, 100, 230, 95, 90, 80, 90];
      const vals = [
        String(num),
        fmtDate(f.fecha),
        f.numeroProveedor || '',
        (f.proveedor?.nombre || '').substring(0, 40),
        f.proveedor?.cifNif || '',
        fmtMoney(base),
        fmtMoney(iva),
        fmtMoney(f.total),
      ];

      let cx = LEFT + 3;
      vals.forEach((v, i) => {
        doc.text(v, cx, y, { width: cols[i], align: i >= 5 ? 'right' : 'left' });
        cx += cols[i];
      });

      y += 14;
    }

    y += 4;
    doc.rect(LEFT, y - 2, PW, 16).fill('#7c3aed');
    doc.fontSize(7).font('Helvetica-Bold').fillColor('#fff');

    const cols = [35, 65, 100, 230, 95, 90, 80, 90];
    const totals = ['', '', '', `TOTAL (${facturas.length} facturas)`, '', fmtMoney(totBase), fmtMoney(totIva), fmtMoney(totTotal)];

    let cx = LEFT + 3;
    totals.forEach((v, i) => {
      doc.text(v, cx, y + 1, { width: cols[i], align: i >= 5 ? 'right' : 'left' });
      cx += cols[i];
    });

    y += 25;
    doc.fontSize(6).font('Helvetica').fillColor('#94a3b8');
    doc.text(`Generado por NEXO ERP el ${new Date().toLocaleDateString('es-ES')}`, LEFT, y, { width: PW, align: 'center' });

    doc.end();
  });
}
