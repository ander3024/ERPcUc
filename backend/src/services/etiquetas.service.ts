import PDFDocument from 'pdfkit';
import { prisma } from '../config/database';

type FormatoEtiqueta = 'grande' | 'mediana' | 'pequena';

interface OpcionesEtiqueta {
  formato: FormatoEtiqueta;
  cantidad: number;
  mostrarPrecio: boolean;
  mostrarReferencia: boolean;
  mostrarCodigoBarras: boolean;
}

const MM = 2.835;

const FORMATOS = {
  grande:  { w: 100 * MM, h: 70 * MM, cols: 2, rows: 4 },
  mediana: { w: 70 * MM, h: 40 * MM, cols: 3, rows: 7 },
  pequena: { w: 40 * MM, h: 25 * MM, cols: 5, rows: 10 },
} as const;

function drawBarcode(doc: PDFKit.PDFDocument, text: string, x: number, y: number, width: number, height: number) {
  if (!text) return;
  const chars = text.split('');
  const totalUnits = chars.length * 7 + 11;
  const unit = width / totalUnits;
  let cx = x;

  doc.save();
  doc.rect(cx, y, unit * 2, height).fill('#000'); cx += unit * 3;
  doc.rect(cx, y, unit, height).fill('#000'); cx += unit * 2;

  for (const char of chars) {
    const code = char.charCodeAt(0);
    const bits = [
      (code >> 0) & 1, (code >> 1) & 1,
      (code >> 2) & 1, (code >> 3) & 1,
    ];
    for (let i = 0; i < 4; i++) {
      const bw = bits[i] ? unit * 1.5 : unit * 0.8;
      doc.rect(cx, y, bw, height).fill('#000');
      cx += bw + unit * 0.5;
    }
    cx += unit * 0.3;
  }

  doc.rect(cx, y, unit, height).fill('#000'); cx += unit * 2;
  doc.rect(cx, y, unit * 2, height).fill('#000');
  doc.restore();

  doc.fontSize(6).fillColor('#000')
    .text(text, x, y + height + 1, { width, align: 'center' });
}

export async function generarEtiquetasPDF(
  articuloIds: string[],
  opciones: OpcionesEtiqueta
): Promise<Buffer> {
  const articulos = await prisma.articulo.findMany({
    where: { id: { in: articuloIds } },
    include: { familia: { select: { nombre: true } } },
  });

  if (articulos.length === 0) throw new Error('No se encontraron artículos');

  const empresa = await prisma.configEmpresa.findFirst();
  const fmt = FORMATOS[opciones.formato];
  const margin = 15 * MM;
  const pageW = 595.28;
  const pageH = 841.89;
  const gapX = (pageW - 2 * margin - fmt.cols * fmt.w) / Math.max(fmt.cols - 1, 1);
  const gapY = (pageH - 2 * margin - fmt.rows * fmt.h) / Math.max(fmt.rows - 1, 1);

  const labels: typeof articulos[0][] = [];
  for (const art of articulos) {
    for (let i = 0; i < opciones.cantidad; i++) labels.push(art);
  }

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 0 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const perPage = fmt.cols * fmt.rows;
    const totalPages = Math.ceil(labels.length / perPage);

    for (let p = 0; p < totalPages; p++) {
      if (p > 0) doc.addPage({ size: 'A4', margin: 0 });

      for (let i = 0; i < perPage; i++) {
        const idx = p * perPage + i;
        if (idx >= labels.length) break;

        const art = labels[idx];
        const col = i % fmt.cols;
        const row = Math.floor(i / fmt.cols);
        const lx = margin + col * (fmt.w + gapX);
        const ly = margin + row * (fmt.h + gapY);

        doc.save();
        doc.rect(lx, ly, fmt.w, fmt.h).lineWidth(0.3).strokeColor('#ccc').stroke();

        const pad = 4 * MM;
        const cx = lx + pad;
        const cw = fmt.w - 2 * pad;

        if (opciones.formato === 'grande') {
          drawLabelGrande(doc, art, cx, ly + pad, cw, fmt.h - 2 * pad, opciones, empresa?.nombre || '');
        } else if (opciones.formato === 'mediana') {
          drawLabelMediana(doc, art, cx, ly + pad, cw, fmt.h - 2 * pad, opciones);
        } else {
          drawLabelPequena(doc, art, cx, ly + pad / 2, cw, fmt.h - pad, opciones);
        }

        doc.restore();
      }
    }

    doc.end();
  });
}

function drawLabelGrande(
  doc: PDFKit.PDFDocument, art: any,
  x: number, y: number, w: number, h: number,
  opts: OpcionesEtiqueta, empresaNombre: string
) {
  let cy = y;

  if (empresaNombre) {
    doc.fontSize(6).fillColor('#888').text(empresaNombre, x, cy, { width: w, align: 'center' });
    cy += 10;
  }

  doc.fontSize(10).fillColor('#000').text(art.nombre, x, cy, {
    width: w, align: 'center', lineBreak: true, height: 26, ellipsis: true,
  });
  cy += 28;

  if (opts.mostrarReferencia && art.referencia) {
    doc.fontSize(7).fillColor('#666').text(`Ref: ${art.referencia}`, x, cy, { width: w, align: 'center' });
    cy += 12;
  }

  if (art.familia?.nombre) {
    doc.fontSize(6).fillColor('#999').text(art.familia.nombre, x, cy, { width: w, align: 'center' });
    cy += 10;
  }

  if (opts.mostrarCodigoBarras && art.codigoBarras) {
    const barcodeH = 30;
    drawBarcode(doc, art.codigoBarras, x + w * 0.1, cy, w * 0.8, barcodeH);
    cy += barcodeH + 12;
  }

  if (opts.mostrarPrecio) {
    const precio = Number(art.precioVenta || 0).toFixed(2) + ' €';
    doc.fontSize(16).fillColor('#000').text(precio, x, cy, { width: w, align: 'center' });
  }
}

function drawLabelMediana(
  doc: PDFKit.PDFDocument, art: any,
  x: number, y: number, w: number, h: number,
  opts: OpcionesEtiqueta
) {
  let cy = y;

  doc.fontSize(8).fillColor('#000').text(art.nombre, x, cy, {
    width: w, align: 'center', lineBreak: true, height: 18, ellipsis: true,
  });
  cy += 18;

  if (opts.mostrarReferencia && art.referencia) {
    doc.fontSize(6).fillColor('#666').text(`Ref: ${art.referencia}`, x, cy, { width: w, align: 'center' });
    cy += 9;
  }

  if (opts.mostrarCodigoBarras && art.codigoBarras) {
    const barcodeH = 20;
    drawBarcode(doc, art.codigoBarras, x + w * 0.05, cy, w * 0.9, barcodeH);
    cy += barcodeH + 10;
  }

  if (opts.mostrarPrecio) {
    const precio = Number(art.precioVenta || 0).toFixed(2) + ' €';
    doc.fontSize(12).fillColor('#000').text(precio, x, cy, { width: w, align: 'center' });
  }
}

function drawLabelPequena(
  doc: PDFKit.PDFDocument, art: any,
  x: number, y: number, w: number, h: number,
  opts: OpcionesEtiqueta
) {
  let cy = y;

  if (opts.mostrarReferencia && art.referencia) {
    doc.fontSize(6).fillColor('#000').text(art.referencia, x, cy, { width: w, align: 'center' });
    cy += 8;
  } else {
    doc.fontSize(5).fillColor('#000').text(art.nombre, x, cy, {
      width: w, align: 'center', lineBreak: false, ellipsis: true,
    });
    cy += 7;
  }

  if (opts.mostrarCodigoBarras && art.codigoBarras) {
    const barcodeH = 16;
    drawBarcode(doc, art.codigoBarras, x, cy, w, barcodeH);
    cy += barcodeH + 8;
  }

  if (opts.mostrarPrecio) {
    const precio = Number(art.precioVenta || 0).toFixed(2) + ' €';
    doc.fontSize(8).fillColor('#000').text(precio, x, cy, { width: w, align: 'center' });
  }
}
