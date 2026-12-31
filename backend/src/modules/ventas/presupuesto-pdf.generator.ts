import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';

export async function generarPresupuestoPDF(presupuestoId: string): Promise<Buffer> {
  const presupuesto = await prisma.presupuesto.findUnique({
    where: { id: presupuestoId },
    include: {
      cliente: true,
      lineas: { orderBy: { orden: 'asc' } },
      formaPago: true,
    },
  });

  if (!presupuesto) throw new Error('Presupuesto no encontrado');

  const empresa = await prisma.configEmpresa.findFirst();
  const fmtDate = (d: Date) => d.toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });
  const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const PURPLE = '#7c3aed';
  const GRAY = '#64748b';
  const LIGHT = '#f1f5f9';
  const BORDER = '#cbd5e1';
  const LEFT = 50;
  const RIGHT = 545;
  const W = RIGHT - LEFT;

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true });

    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const checkPage = (needed: number) => {
      if (doc.y > 740 - needed) { doc.addPage(); doc.y = 50; }
    };

    // ── HEADER ──
    let headerY = 45;
    let logoEndX = LEFT;
    if (empresa?.logo) {
      try {
        const match = empresa.logo.match(/^data:image\/\w+;base64,(.+)$/);
        if (match) {
          const buf = Buffer.from(match[1], 'base64');
          doc.image(buf, LEFT, headerY, { width: 100, height: 50, fit: [100, 50] });
          logoEndX = LEFT + 110;
        }
      } catch {}
    }

    const infoX = logoEndX;
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#000')
      .text(empresa?.nombre || '', infoX, headerY);
    doc.fontSize(8).font('Helvetica').fillColor(GRAY);
    let ey = headerY + 18;
    if (empresa?.cif) { doc.text(`CIF: ${empresa.cif}`, infoX, ey); ey += 10; }
    if (empresa?.direccion) { doc.text(empresa.direccion, infoX, ey); ey += 10; }
    const cpCity = [empresa?.codigoPostal, empresa?.ciudad, empresa?.provincia].filter(Boolean).join(', ');
    if (cpCity) { doc.text(cpCity, infoX, ey); ey += 10; }
    if (empresa?.telefono) { doc.text(`Tel: ${empresa.telefono}`, infoX, ey); ey += 10; }
    if (empresa?.email) { doc.text(empresa.email, infoX, ey); ey += 10; }
    if (empresa?.web) { doc.text(empresa.web, infoX, ey); ey += 10; }

    // ── Title ──
    doc.fontSize(22).font('Helvetica-Bold').fillColor(PURPLE)
      .text('PRESUPUESTO', 300, headerY, { align: 'right', width: RIGHT - 300 });
    doc.fontSize(10).font('Helvetica').fillColor('#000');
    let ry = headerY + 28;
    doc.text(`Nº ${presupuesto.numero}`, 300, ry, { align: 'right', width: RIGHT - 300 });
    ry += 14;
    doc.text(`Fecha: ${fmtDate(presupuesto.fecha)}`, 300, ry, { align: 'right', width: RIGHT - 300 });
    ry += 14;
    if (presupuesto.fechaValidez) {
      doc.fillColor('#b91c1c').font('Helvetica-Bold');
      doc.text(`Válido hasta: ${fmtDate(presupuesto.fechaValidez)}`, 300, ry, { align: 'right', width: RIGHT - 300 });
      doc.fillColor('#000').font('Helvetica');
      ry += 14;
    }

    // ── Separator ──
    const sepY = Math.max(ey, ry) + 12;
    doc.moveTo(LEFT, sepY).lineTo(RIGHT, sepY).strokeColor(BORDER).lineWidth(0.5).stroke();

    // ── Client box ──
    const clientY = sepY + 10;
    const clientH = 72;
    doc.roundedRect(LEFT, clientY, 260, clientH, 4).fillAndStroke(LIGHT, BORDER);
    doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('CLIENTE', LEFT + 10, clientY + 8);
    doc.fillColor('#000').fontSize(10).font('Helvetica-Bold')
      .text(presupuesto.nombreCliente || presupuesto.cliente.nombre, LEFT + 10, clientY + 20, { width: 240 });
    doc.font('Helvetica').fontSize(8).fillColor('#334155');
    let ccy = clientY + 34;
    const cNif = presupuesto.cifNif || presupuesto.cliente.cifNif;
    if (cNif) { doc.text(`NIF/CIF: ${cNif}`, LEFT + 10, ccy); ccy += 11; }
    const cDir = presupuesto.cliente.direccion;
    if (cDir) { doc.text(cDir, LEFT + 10, ccy, { width: 240 }); ccy += 11; }
    const cCpCity = [presupuesto.cliente.codigoPostal, presupuesto.cliente.ciudad].filter(Boolean).join(' ');
    if (cCpCity) { doc.text(cCpCity, LEFT + 10, ccy); }

    // ── Payment/validity box ──
    doc.roundedRect(330, clientY, 215, clientH, 4).fillAndStroke(LIGHT, BORDER);
    doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('CONDICIONES', 340, clientY + 8);
    doc.font('Helvetica').fontSize(8).fillColor('#334155');
    let ppy = clientY + 20;
    if (presupuesto.formaPago) { doc.text(`Forma de pago: ${presupuesto.formaPago.nombre}`, 340, ppy, { width: 195 }); ppy += 12; }
    if (presupuesto.fechaValidez) { doc.text(`Validez: ${fmtDate(presupuesto.fechaValidez)}`, 340, ppy, { width: 195 }); ppy += 12; }
    const estadoLabels: Record<string, string> = { BORRADOR: 'Borrador', ENVIADO: 'Enviado', ACEPTADO: 'Aceptado', RECHAZADO: 'Rechazado', CADUCADO: 'Caducado' };
    doc.text(`Estado: ${estadoLabels[presupuesto.estado] || presupuesto.estado}`, 340, ppy, { width: 195 });

    // ── Lines table ──
    let y = clientY + clientH + 18;
    doc.y = y;

    const cols = [
      { label: 'Descripción', x: LEFT, w: 190 },
      { label: 'Cant.', x: 245, w: 35, align: 'right' as const },
      { label: 'Precio', x: 285, w: 55, align: 'right' as const },
      { label: 'Dto%', x: 345, w: 30, align: 'right' as const },
      { label: 'Base', x: 380, w: 50, align: 'right' as const },
      { label: 'IVA%', x: 435, w: 25, align: 'right' as const },
      { label: 'IVA', x: 465, w: 40, align: 'right' as const },
      { label: 'Total', x: 508, w: 37, align: 'right' as const },
    ];

    doc.fillColor(PURPLE).rect(LEFT, y, W, 18).fill();
    doc.fillColor('#fff').fontSize(7).font('Helvetica-Bold');
    cols.forEach(c => doc.text(c.label, c.x + 3, y + 5, { width: c.w, align: c.align || 'left' }));
    y += 22;

    presupuesto.lineas.forEach((linea, i) => {
      checkPage(22);
      if (i % 2 === 0) {
        doc.fillColor('#f8fafc').rect(LEFT, y - 2, W, 18).fill();
      }
      doc.fillColor('#000').fontSize(7.5).font('Helvetica');
      const desc = linea.descripcion.length > 55 ? linea.descripcion.substring(0, 52) + '...' : linea.descripcion;
      doc.text(desc, cols[0].x + 3, y, { width: cols[0].w });
      doc.text(linea.cantidad.toString(), cols[1].x, y, { width: cols[1].w, align: 'right' });
      doc.text(linea.precioUnitario.toFixed(2), cols[2].x, y, { width: cols[2].w, align: 'right' });
      doc.text(linea.descuento > 0 ? `${linea.descuento}%` : '-', cols[3].x, y, { width: cols[3].w, align: 'right' });
      doc.text(linea.baseLinea.toFixed(2), cols[4].x, y, { width: cols[4].w, align: 'right' });
      doc.text(`${linea.tipoIva}%`, cols[5].x, y, { width: cols[5].w, align: 'right' });
      doc.text(linea.ivaLinea.toFixed(2), cols[6].x, y, { width: cols[6].w, align: 'right' });
      doc.text(linea.totalLinea.toFixed(2), cols[7].x, y, { width: cols[7].w, align: 'right' });
      y += 18;
      doc.y = y;
    });

    // ── Totals ──
    checkPage(100);
    y += 8;
    doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(BORDER).lineWidth(0.5).stroke();
    y += 10;

    // IVA breakdown
    const ivaGroups: Record<number, { base: number; iva: number }> = {};
    presupuesto.lineas.forEach((l) => {
      const rate = l.tipoIva;
      if (!ivaGroups[rate]) ivaGroups[rate] = { base: 0, iva: 0 };
      ivaGroups[rate].base += l.baseLinea;
      ivaGroups[rate].iva += l.ivaLinea;
    });

    const breakdownX = LEFT;
    if (Object.keys(ivaGroups).length > 0) {
      doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold');
      doc.text('DESGLOSE IVA', breakdownX, y);
      y += 12;
      doc.fillColor('#475569').rect(breakdownX, y, 220, 14).fill();
      doc.fillColor('#fff').fontSize(6.5);
      doc.text('Tipo', breakdownX + 4, y + 3, { width: 40 });
      doc.text('Base imponible', breakdownX + 50, y + 3, { width: 70, align: 'right' });
      doc.text('Cuota IVA', breakdownX + 130, y + 3, { width: 70, align: 'right' });
      y += 16;
      doc.font('Helvetica').fillColor('#000');
      Object.entries(ivaGroups).sort(([a], [b]) => Number(a) - Number(b)).forEach(([rate, v]) => {
        doc.fontSize(7)
          .text(`IVA ${rate}%`, breakdownX + 4, y, { width: 40 })
          .text(fmtMoney(v.base), breakdownX + 50, y, { width: 70, align: 'right' })
          .text(fmtMoney(v.iva), breakdownX + 130, y, { width: 70, align: 'right' });
        y += 12;
      });
    }

    const totX = 370;
    const totStartY = y - Object.keys(ivaGroups).length * 12 - 16;
    let tty = Math.max(totStartY, y - 50);

    doc.fillColor(GRAY).fontSize(9).font('Helvetica');
    doc.text('Base imponible:', totX, tty, { width: 100 });
    doc.text(fmtMoney(presupuesto.baseImponible), totX + 105, tty, { width: 70, align: 'right' });
    tty += 14;
    doc.text('IVA:', totX, tty, { width: 100 });
    doc.text(fmtMoney(presupuesto.totalIva), totX + 105, tty, { width: 70, align: 'right' });
    tty += 14;

    if (presupuesto.totalIrpf && presupuesto.totalIrpf > 0) {
      doc.text('Retención IRPF:', totX, tty, { width: 100 });
      doc.text(`-${fmtMoney(presupuesto.totalIrpf)}`, totX + 105, tty, { width: 70, align: 'right' });
      tty += 14;
    }

    if (presupuesto.descuento && presupuesto.descuento > 0) {
      doc.text(`Descuento ${presupuesto.descuento}%:`, totX, tty, { width: 100 });
      const descAmt = presupuesto.baseImponible * presupuesto.descuento / 100;
      doc.text(`-${fmtMoney(descAmt)}`, totX + 105, tty, { width: 70, align: 'right' });
      tty += 14;
    }

    tty += 2;
    doc.moveTo(totX, tty).lineTo(RIGHT, tty).strokeColor(PURPLE).lineWidth(1).stroke();
    tty += 8;
    doc.fillColor(PURPLE).fontSize(13).font('Helvetica-Bold');
    doc.text('TOTAL', totX, tty, { width: 100 });
    doc.text(fmtMoney(presupuesto.total), totX + 105, tty, { width: 70, align: 'right' });
    tty += 22;

    y = Math.max(y, tty) + 8;
    doc.y = y;

    // ── Observaciones ──
    if (presupuesto.observaciones) {
      checkPage(40);
      y = doc.y;
      doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('OBSERVACIONES', LEFT, y);
      y += 10;
      doc.fillColor('#334155').fontSize(7.5).font('Helvetica')
        .text(presupuesto.observaciones, LEFT, y, { width: W });
      y = doc.y + 10;
    }

    // ── Acceptance section ──
    checkPage(80);
    y = Math.max(doc.y + 15, 630);
    doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(BORDER).lineWidth(0.3).stroke();
    y += 10;
    doc.fillColor(PURPLE).fontSize(8).font('Helvetica-Bold').text('ACEPTACIÓN DEL PRESUPUESTO', LEFT, y);
    y += 14;
    doc.fillColor('#334155').fontSize(7.5).font('Helvetica');
    doc.text('Para la aceptación de este presupuesto, rogamos firme y devuelva una copia de este documento.', LEFT, y, { width: W });
    y += 20;

    doc.moveTo(LEFT, y + 25).lineTo(LEFT + 180, y + 25).strokeColor(BORDER).lineWidth(0.5).stroke();
    doc.fillColor(GRAY).fontSize(7).text('Firma y sello del cliente', LEFT, y + 30);

    doc.moveTo(LEFT + 240, y + 25).lineTo(LEFT + 420, y + 25).strokeColor(BORDER).lineWidth(0.5).stroke();
    doc.fillColor(GRAY).fontSize(7).text('Fecha de aceptación', LEFT + 240, y + 30);

    // ── Footer ──
    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      doc.fillColor(BORDER).moveTo(LEFT, 785).lineTo(RIGHT, 785).lineWidth(0.3).stroke();
      doc.fillColor(GRAY).fontSize(6.5).font('Helvetica');
      doc.text(`${empresa?.nombre || ''} · CIF ${empresa?.cif || ''}`, LEFT, 790, { width: W, align: 'center' });
      doc.text('Documento generado por NEXO ERP', LEFT, 800, { width: W, align: 'center' });
      if (pages.count > 1) {
        doc.text(`Página ${i + 1} de ${pages.count}`, LEFT, 800, { width: W, align: 'right' });
      }
    }

    doc.end();
  });
}
