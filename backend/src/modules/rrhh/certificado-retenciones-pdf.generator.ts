import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';

export async function generarCertificadoRetencionesPDF(empleadoId: string, year: number): Promise<Buffer> {
  const empleado = await prisma.empleado.findUnique({
    where: { id: empleadoId },
    include: {
      puesto: { select: { nombre: true } },
      nominas: {
        where: { periodo: { startsWith: String(year) }, estado: { in: ['APROBADA', 'PAGADA'] } },
        orderBy: { periodo: 'asc' },
      },
    },
  });

  if (!empleado) throw new Error('Empleado no encontrado');

  const empresa = await prisma.configEmpresa.findFirst();
  const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

  const totalBruto = empleado.nominas.reduce((s, n) => s + n.salarioBruto, 0);
  const totalRetenciones = empleado.nominas.reduce((s, n) => s + n.retencionIRPF, 0);
  const totalSS = empleado.nominas.reduce((s, n) => s + n.cuotaSS, 0);
  const totalNeto = empleado.nominas.reduce((s, n) => s + n.liquido, 0);
  const porcentajeRetencion = totalBruto > 0 ? (totalRetenciones / totalBruto * 100) : 0;

  const LEFT = 50;
  const RIGHT = 545;
  const W = RIGHT - LEFT;
  const BLUE = '#1e3a5f';

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = 45;

    // Title
    doc.rect(LEFT, y, W, 35).fill(BLUE);
    doc.fontSize(12).font('Helvetica-Bold').fillColor('#fff')
      .text('CERTIFICADO DE RETENCIONES E INGRESOS A CUENTA DEL IRPF', LEFT + 10, y + 6, { width: W - 20 });
    doc.fontSize(8).fillColor('#93c5fd')
      .text(`Ejercicio fiscal ${year}`, LEFT + 10, y + 22);
    y += 45;

    // Obligado tributario (empresa)
    doc.rect(LEFT, y, W, 65).fill('#f0f9ff').stroke('#bae6fd');
    doc.fontSize(9).font('Helvetica-Bold').fillColor(BLUE).text('DATOS DEL OBLIGADO TRIBUTARIO (PAGADOR)', LEFT + 10, y + 6);
    y += 20;
    doc.fontSize(8).font('Helvetica').fillColor('#1e293b');
    doc.text(`Razón social: ${empresa?.nombre || ''}`, LEFT + 15, y);
    y += 12;
    doc.text(`NIF/CIF: ${empresa?.cif || ''}`, LEFT + 15, y);
    doc.text(`Domicilio fiscal: ${empresa?.direccion || ''}, ${empresa?.codigoPostal || ''} ${empresa?.ciudad || ''}`, LEFT + 200, y);
    y += 20;

    y += 10;

    // Perceptor (empleado)
    doc.rect(LEFT, y, W, 75).fill('#f0fdf4').stroke('#bbf7d0');
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#047857').text('DATOS DEL PERCEPTOR (TRABAJADOR)', LEFT + 10, y + 6);
    y += 20;
    doc.fontSize(8).font('Helvetica').fillColor('#1e293b');
    doc.text(`Nombre y apellidos: ${empleado.nombre} ${empleado.apellidos}`, LEFT + 15, y);
    y += 12;
    doc.text(`NIF: ${empleado.nif}`, LEFT + 15, y);
    doc.text(`Nº Seguridad Social: ${empleado.nSS || '-'}`, LEFT + 200, y);
    y += 12;
    doc.text(`Categoría: ${empleado.categoria || '-'}`, LEFT + 15, y);
    doc.text(`Tipo contrato: ${empleado.tipoContrato}`, LEFT + 200, y);
    y += 12;
    doc.text(`Fecha alta: ${empleado.fechaAlta.toLocaleDateString('es-ES')}`, LEFT + 15, y);
    if (empleado.fechaBaja) doc.text(`Fecha baja: ${empleado.fechaBaja.toLocaleDateString('es-ES')}`, LEFT + 200, y);
    y += 20;

    y += 10;

    // Rentas
    doc.rect(LEFT, y, W, 22).fill('#dc2626');
    doc.fontSize(10).font('Helvetica-Bold').fillColor('#fff')
      .text('RENDIMIENTOS DEL TRABAJO Y RETENCIONES', LEFT + 10, y + 5);
    y += 28;

    const rows = [
      ['Retribuciones dinerarias totales', fmtMoney(totalBruto)],
      ['Cotizaciones a la Seguridad Social (trabajador)', fmtMoney(totalSS)],
      ['Retenciones practicadas', fmtMoney(totalRetenciones)],
      ['Tipo de retención aplicado', `${porcentajeRetencion.toFixed(2)}%`],
      ['Líquido percibido', fmtMoney(totalNeto)],
      ['Número de nóminas', String(empleado.nominas.length)],
    ];

    for (const [label, value] of rows) {
      const bg = y % 2 === 0 ? '#fff' : '#fef2f2';
      doc.rect(LEFT, y, W, 18).fill(bg);
      doc.fontSize(8).font('Helvetica').fillColor('#475569').text(label, LEFT + 15, y + 4, { width: 350 });
      doc.font('Helvetica-Bold').fillColor('#1e293b').text(value, LEFT + W - 120, y + 4, { width: 110, align: 'right' });
      y += 18;
    }

    y += 5;
    doc.rect(LEFT, y, W, 22).fill('#fef2f2').stroke('#fca5a5');
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#dc2626');
    doc.text('TOTAL RETENCIONES IRPF', LEFT + 15, y + 5);
    doc.fontSize(11).text(fmtMoney(totalRetenciones), LEFT + W - 130, y + 4, { width: 120, align: 'right' });
    y += 35;

    // Monthly breakdown
    doc.fontSize(9).font('Helvetica-Bold').fillColor(BLUE).text('DESGLOSE MENSUAL', LEFT, y);
    y += 15;

    doc.rect(LEFT, y, W, 16).fill('#f1f5f9');
    doc.fontSize(7).font('Helvetica-Bold').fillColor('#64748b');
    const mCols = [100, 90, 80, 90, 80, 55];
    const mHeaders = ['Periodo', 'Bruto', 'SS Trabajador', 'Retención IRPF', 'Líquido', 'Estado'];
    let cx = LEFT + 5;
    mHeaders.forEach((h, i) => { doc.text(h, cx, y + 4, { width: mCols[i], align: i > 0 ? 'right' : 'left' }); cx += mCols[i]; });
    y += 18;

    doc.fontSize(7).font('Helvetica').fillColor('#1e293b');
    for (const nom of empleado.nominas) {
      if (y > 730) { doc.addPage(); y = 50; }
      const bg = y % 2 === 0 ? '#fff' : '#fafafa';
      doc.rect(LEFT, y, W, 14).fill(bg);
      cx = LEFT + 5;
      const vals = [nom.periodo, fmtMoney(nom.salarioBruto), fmtMoney(nom.cuotaSS), fmtMoney(nom.retencionIRPF), fmtMoney(nom.liquido), nom.estado];
      vals.forEach((v, i) => { doc.text(v, cx, y + 3, { width: mCols[i], align: i > 0 ? 'right' : 'left' }); cx += mCols[i]; });
      y += 14;
    }

    // Signature
    y += 30;
    doc.fontSize(8).font('Helvetica').fillColor('#475569');
    doc.text(`En ${empresa?.ciudad || '_________'}, a ${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}`, LEFT, y, { width: W, align: 'center' });
    y += 30;
    doc.moveTo(LEFT + W / 2 - 90, y).lineTo(LEFT + W / 2 + 90, y).stroke('#cbd5e1');
    y += 5;
    doc.fontSize(7).fillColor('#94a3b8').text('Firma y sello del obligado tributario', LEFT, y, { width: W, align: 'center' });
    y += 20;
    doc.fontSize(6).text(`Documento generado por NEXO ERP — Este certificado tiene carácter informativo y no sustituye al modelo oficial 190/296 de la AEAT`, LEFT, y, { width: W, align: 'center' });

    doc.end();
  });
}
