import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';

export async function generarTicketPDF(ticketId: string): Promise<Buffer> {
  const ticket: any = await prisma.ticketTPV.findUnique({
    where: { id: ticketId },
    include: {
      lineas: { include: { articulo: { select: { nombre: true, codigoBarras: true } } } },
      cajero: { select: { nombre: true } },
    },
  });

  if (!ticket) throw new Error('Ticket no encontrado');

  const empresa = await prisma.configEmpresa.findFirst();
  const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const fmtDate = (d: Date) => d.toLocaleDateString('es-ES') + ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });

  // 80mm receipt width = ~226 points
  const W = 226;
  const M = 10;
  const CW = W - M * 2;

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ margin: M, size: [W, 800], bufferPages: true });

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = M;

    // Company header
    doc.fontSize(11).font('Helvetica-Bold').fillColor('#000');
    doc.text(empresa?.nombre || 'NEXO ERP', M, y, { width: CW, align: 'center' });
    y = doc.y + 2;

    doc.fontSize(7).font('Helvetica').fillColor('#333');
    if (empresa?.cif) {
      doc.text(`CIF: ${empresa.cif}`, M, y, { width: CW, align: 'center' });
      y = doc.y + 1;
    }
    if (empresa?.direccion) {
      doc.text(empresa.direccion, M, y, { width: CW, align: 'center' });
      y = doc.y + 1;
    }
    if (empresa?.telefono) {
      doc.text(`Tel: ${empresa.telefono}`, M, y, { width: CW, align: 'center' });
      y = doc.y + 1;
    }

    // Separator
    y += 4;
    doc.moveTo(M, y).lineTo(W - M, y).dash(2, { space: 2 }).stroke('#999');
    doc.undash();
    y += 6;

    // Ticket info
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#000');
    doc.text(`TICKET ${(ticket as any).numero || ticketId.slice(-6).toUpperCase()}`, M, y, { width: CW, align: 'center' });
    y = doc.y + 3;

    doc.fontSize(7).font('Helvetica').fillColor('#333');
    doc.text(fmtDate(ticket.fecha), M, y, { width: CW, align: 'center' });
    y = doc.y + 1;
    doc.text(`Atendido por: ${ticket.cajero?.nombre || '-'}`, M, y, { width: CW, align: 'center' });
    y = doc.y + 4;

    // Separator
    doc.moveTo(M, y).lineTo(W - M, y).stroke('#ccc');
    y += 5;

    // Column headers
    doc.fontSize(7).font('Helvetica-Bold').fillColor('#000');
    doc.text('Uds', M, y, { width: 25 });
    doc.text('Artículo', M + 25, y, { width: CW - 85 });
    doc.text('Precio', M + CW - 60, y, { width: 30, align: 'right' });
    doc.text('Total', M + CW - 30, y, { width: 30, align: 'right' });
    y = doc.y + 3;
    doc.moveTo(M, y).lineTo(W - M, y).stroke('#ddd');
    y += 4;

    // Lines
    doc.font('Helvetica').fontSize(7).fillColor('#000');
    for (const l of ticket.lineas) {
      const nombre = l.articulo?.nombre || l.descripcion || '-';
      const qty = l.cantidad || 1;
      const precio = l.precioUnitario || 0;
      const total = qty * precio;

      doc.text(String(qty), M, y, { width: 25 });
      doc.text(nombre.substring(0, 28), M + 25, y, { width: CW - 85 });
      doc.text(fmtMoney(precio), M + CW - 60, y, { width: 30, align: 'right' });
      doc.text(fmtMoney(total), M + CW - 30, y, { width: 30, align: 'right' });
      y = doc.y + 3;
    }

    // Separator
    y += 2;
    doc.moveTo(M, y).lineTo(W - M, y).stroke('#999');
    y += 6;

    // Totals
    const base = (ticket as any).baseImponible || (ticket as any).subtotal || 0;
    const iva = (ticket as any).totalIVA || 0;
    const total = ticket.total || 0;

    doc.fontSize(7).font('Helvetica').fillColor('#333');
    doc.text('Base imponible:', M, y, { width: CW - 50 });
    doc.text(fmtMoney(base), M + CW - 50, y, { width: 50, align: 'right' });
    y = doc.y + 2;

    doc.text('IVA:', M, y, { width: CW - 50 });
    doc.text(fmtMoney(iva), M + CW - 50, y, { width: 50, align: 'right' });
    y = doc.y + 4;

    doc.fontSize(11).font('Helvetica-Bold').fillColor('#000');
    doc.text('TOTAL', M, y, { width: CW - 60 });
    doc.text(fmtMoney(total), M + CW - 60, y, { width: 60, align: 'right' });
    y = doc.y + 4;

    // Payment method
    const metodo = (ticket as any).metodoPago || (ticket as any).formaPago || '';
    if (metodo) {
      doc.fontSize(7).font('Helvetica').fillColor('#666');
      doc.text(`Pago: ${metodo}`, M, y, { width: CW, align: 'center' });
      y = doc.y + 2;
    }

    // Separator
    y += 4;
    doc.moveTo(M, y).lineTo(W - M, y).dash(2, { space: 2 }).stroke('#999');
    doc.undash();
    y += 8;

    // Footer
    doc.fontSize(7).font('Helvetica').fillColor('#666');
    doc.text('Gracias por su compra', M, y, { width: CW, align: 'center' });
    y = doc.y + 2;
    doc.text('IVA incluido', M, y, { width: CW, align: 'center' });
    y = doc.y + 10;

    // Trim page height
    const finalH = y + M;
    (doc as any).page.dictionary.data.MediaBox = [0, 0, W, finalH];

    doc.end();
  });
}
