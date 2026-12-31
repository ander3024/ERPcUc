import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';

export async function generarAlbaranPDF(albaranId: string): Promise<Buffer> {
  const albaran = await prisma.albaranVenta.findUnique({
    where: { id: albaranId },
    include: {
      cliente: true,
      lineas: { orderBy: { orden: 'asc' } },
      pedido: { select: { numero: true } },
    },
  });

  if (!albaran) throw new Error('Albarán no encontrado');

  const empresa = await prisma.configEmpresa.findFirst();
  const fmtDate = (d: Date) => d.toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });
  const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  const GREEN = '#047857';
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

    // ── Title ──
    doc.fontSize(22).font('Helvetica-Bold').fillColor(GREEN)
      .text('ALBARÁN', 320, headerY, { align: 'right', width: RIGHT - 320 });
    doc.fontSize(10).font('Helvetica').fillColor('#000');
    let ry = headerY + 28;
    doc.text(`Nº ${albaran.numero}`, 320, ry, { align: 'right', width: RIGHT - 320 });
    ry += 14;
    doc.text(`Fecha: ${fmtDate(albaran.fecha)}`, 320, ry, { align: 'right', width: RIGHT - 320 });
    ry += 14;
    if (albaran.pedido) {
      doc.text(`Pedido: ${albaran.pedido.numero}`, 320, ry, { align: 'right', width: RIGHT - 320 });
      ry += 14;
    }

    // ── Separator ──
    const sepY = Math.max(ey, ry) + 12;
    doc.moveTo(LEFT, sepY).lineTo(RIGHT, sepY).strokeColor(BORDER).lineWidth(0.5).stroke();

    // ── Client box ──
    const clientY = sepY + 10;
    const clientH = 72;
    doc.roundedRect(LEFT, clientY, 260, clientH, 4).fillAndStroke(LIGHT, BORDER);
    doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('ENTREGAR A', LEFT + 10, clientY + 8);
    doc.fillColor('#000').fontSize(10).font('Helvetica-Bold')
      .text(albaran.nombreCliente || albaran.cliente.nombre, LEFT + 10, clientY + 20, { width: 240 });
    doc.font('Helvetica').fontSize(8).fillColor('#334155');
    let cy = clientY + 34;
    const cNif = albaran.cifNif || albaran.cliente.cifNif;
    if (cNif) { doc.text(`NIF/CIF: ${cNif}`, LEFT + 10, cy); cy += 11; }
    const cDir = albaran.cliente.direccion;
    if (cDir) { doc.text(cDir, LEFT + 10, cy, { width: 240 }); cy += 11; }
    const cCpCity = [albaran.cliente.codigoPostal, albaran.cliente.ciudad].filter(Boolean).join(' ');
    if (cCpCity) { doc.text(cCpCity, LEFT + 10, cy); }

    // ── Status box ──
    const estadoLabel = albaran.facturado ? 'FACTURADO' : albaran.estado;
    doc.roundedRect(330, clientY, 215, clientH, 4).fillAndStroke(LIGHT, BORDER);
    doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('INFORMACIÓN', 340, clientY + 8);
    doc.font('Helvetica').fontSize(8).fillColor('#334155');
    let py = clientY + 20;
    doc.text(`Estado: ${estadoLabel}`, 340, py, { width: 195 }); py += 12;
    if (albaran.pedido) { doc.text(`Pedido origen: ${albaran.pedido.numero}`, 340, py, { width: 195 }); py += 12; }

    // ── Lines table ──
    let y = clientY + clientH + 18;
    doc.y = y;

    const cols = [
      { label: 'Ref.', x: LEFT, w: 55 },
      { label: 'Descripción', x: 110, w: 175 },
      { label: 'Cant.', x: 290, w: 35, align: 'right' as const },
      { label: 'Precio', x: 330, w: 55, align: 'right' as const },
      { label: 'Dto%', x: 390, w: 30, align: 'right' as const },
      { label: 'IVA%', x: 425, w: 30, align: 'right' as const },
      { label: 'Total', x: 460, w: 85, align: 'right' as const },
    ];

    doc.fillColor(GREEN).rect(LEFT, y, W, 18).fill();
    doc.fillColor('#fff').fontSize(7).font('Helvetica-Bold');
    cols.forEach(c => doc.text(c.label, c.x + 3, y + 5, { width: c.w, align: c.align || 'left' }));
    y += 22;

    albaran.lineas.forEach((linea, i) => {
      checkPage(22);
      if (i % 2 === 0) {
        doc.fillColor('#f8fafc').rect(LEFT, y - 2, W, 18).fill();
      }
      doc.fillColor('#000').fontSize(7.5).font('Helvetica');
      doc.text(linea.referencia || '', cols[0].x + 3, y, { width: cols[0].w });
      const desc = linea.descripcion.length > 50 ? linea.descripcion.substring(0, 47) + '...' : linea.descripcion;
      doc.text(desc, cols[1].x + 3, y, { width: cols[1].w });
      doc.text(linea.cantidad.toString(), cols[2].x, y, { width: cols[2].w, align: 'right' });
      doc.text(linea.precioUnitario.toFixed(2), cols[3].x, y, { width: cols[3].w, align: 'right' });
      doc.text(linea.descuento > 0 ? `${linea.descuento}%` : '-', cols[4].x, y, { width: cols[4].w, align: 'right' });
      doc.text(`${linea.tipoIva}%`, cols[5].x, y, { width: cols[5].w, align: 'right' });
      doc.text(linea.totalLinea.toFixed(2), cols[6].x, y, { width: cols[6].w, align: 'right' });
      y += 18;
      doc.y = y;
    });

    // ── Totals ──
    checkPage(80);
    y += 8;
    doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(BORDER).lineWidth(0.5).stroke();
    y += 10;

    const totX = 370;
    doc.fillColor(GRAY).fontSize(9).font('Helvetica');
    doc.text('Base imponible:', totX, y, { width: 100 });
    doc.text(fmtMoney(albaran.baseImponible), totX + 105, y, { width: 70, align: 'right' });
    y += 14;
    doc.text('IVA:', totX, y, { width: 100 });
    doc.text(fmtMoney(albaran.totalIva), totX + 105, y, { width: 70, align: 'right' });
    y += 14;

    if (albaran.totalIrpf && albaran.totalIrpf > 0) {
      doc.text('Retención IRPF:', totX, y, { width: 100 });
      doc.text(`-${fmtMoney(albaran.totalIrpf)}`, totX + 105, y, { width: 70, align: 'right' });
      y += 14;
    }

    y += 2;
    doc.moveTo(totX, y).lineTo(RIGHT, y).strokeColor(GREEN).lineWidth(1).stroke();
    y += 8;
    doc.fillColor(GREEN).fontSize(13).font('Helvetica-Bold');
    doc.text('TOTAL', totX, y, { width: 100 });
    doc.text(fmtMoney(albaran.total), totX + 105, y, { width: 70, align: 'right' });
    y += 22;
    doc.y = y;

    // ── Observaciones ──
    if (albaran.observaciones) {
      checkPage(40);
      y = doc.y;
      doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('OBSERVACIONES', LEFT, y);
      y += 10;
      doc.fillColor('#334155').fontSize(7.5).font('Helvetica')
        .text(albaran.observaciones, LEFT, y, { width: W });
      y = doc.y + 10;
    }

    // ── Firma ──
    checkPage(60);
    y = Math.max(doc.y + 20, 650);
    doc.moveTo(LEFT, y).lineTo(LEFT + 180, y).strokeColor(BORDER).lineWidth(0.5).stroke();
    doc.fillColor(GRAY).fontSize(7).font('Helvetica').text('Firma del receptor', LEFT, y + 5);

    doc.moveTo(RIGHT - 180, y).lineTo(RIGHT, y).strokeColor(BORDER).lineWidth(0.5).stroke();
    doc.fillColor(GRAY).fontSize(7).font('Helvetica').text('Firma de la empresa', RIGHT - 180, y + 5);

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
