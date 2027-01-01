import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';

export async function generarNominaPDF(nominaId: string): Promise<Buffer> {
  const nomina = await prisma.nomina.findUnique({
    where: { id: nominaId },
    include: {
      empleado: {
        include: {
          puesto: { select: { nombre: true } },
          departamento: { select: { nombre: true } },
        },
      },
    },
  });

  if (!nomina) throw new Error('Nómina no encontrada');

  const empresa = await prisma.configEmpresa.findFirst();
  const emp = nomina.empleado;
  const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

  const LEFT = 50;
  const RIGHT = 545;
  const W = RIGHT - LEFT;
  const GREEN = '#047857';
  const DARK = '#1e293b';

  return new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    const doc = new PDFDocument({ margin: 50, size: 'A4' });

    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    let y = 45;

    // Header bar
    doc.rect(LEFT, y, W, 35).fill(GREEN);
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#fff')
      .text('RECIBO DE SALARIOS', LEFT + 15, y + 9);
    doc.fontSize(9).font('Helvetica').fillColor('#d1fae5')
      .text(`Periodo: ${nomina.periodo}`, LEFT + W - 180, y + 12, { width: 165, align: 'right' });
    y += 45;

    // Company info box
    doc.rect(LEFT, y, W / 2 - 5, 55).fill('#f0fdf4').stroke('#bbf7d0');
    doc.fontSize(8).font('Helvetica-Bold').fillColor(GREEN).text('EMPRESA', LEFT + 8, y + 5);
    doc.fontSize(9).font('Helvetica-Bold').fillColor(DARK).text(empresa?.nombre || '', LEFT + 8, y + 17);
    doc.fontSize(7).font('Helvetica').fillColor('#475569');
    doc.text(`CIF: ${empresa?.cif || ''}`, LEFT + 8, y + 30);
    doc.text(empresa?.direccion || '', LEFT + 8, y + 40, { width: W / 2 - 25 });

    // Employee info box
    const rx = LEFT + W / 2 + 5;
    doc.rect(rx, y, W / 2 - 5, 55).fill('#f8fafc').stroke('#e2e8f0');
    doc.fontSize(8).font('Helvetica-Bold').fillColor(GREEN).text('TRABAJADOR', rx + 8, y + 5);
    doc.fontSize(9).font('Helvetica-Bold').fillColor(DARK).text(`${emp.nombre} ${emp.apellidos}`, rx + 8, y + 17);
    doc.fontSize(7).font('Helvetica').fillColor('#475569');
    doc.text(`NIF: ${emp.nif} | NSS: ${emp.nSS || '-'}`, rx + 8, y + 30);
    doc.text(`Categoría: ${emp.categoria || '-'} | Puesto: ${emp.puesto?.nombre || '-'}`, rx + 8, y + 40);
    y += 65;

    // Contract info strip
    doc.rect(LEFT, y, W, 18).fill('#f1f5f9');
    doc.fontSize(7).font('Helvetica').fillColor('#64748b');
    doc.text(`Departamento: ${emp.departamento?.nombre || '-'}`, LEFT + 8, y + 5);
    doc.text(`Contrato: ${emp.tipoContrato}`, LEFT + 180, y + 5);
    doc.text(`Jornada: ${emp.jornadaHoras}h/sem`, LEFT + 320, y + 5);
    doc.text(`Antigüedad: ${emp.fechaAlta.toLocaleDateString('es-ES')}`, LEFT + 420, y + 5);
    y += 25;

    // DEVENGOS section
    doc.rect(LEFT, y, W, 20).fill(GREEN);
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#fff')
      .text('I. DEVENGOS', LEFT + 8, y + 5);
    doc.text('Importe', LEFT + W - 80, y + 5, { width: 70, align: 'right' });
    y += 22;

    // Salary base
    doc.rect(LEFT, y, W, 16).fill('#f0fdf4');
    doc.fontSize(8).font('Helvetica').fillColor(DARK);
    doc.text('Salario base', LEFT + 12, y + 4);
    doc.text(fmtMoney(nomina.salarioBruto), LEFT + W - 80, y + 4, { width: 70, align: 'right' });
    y += 16;

    // Complementos
    const complementos = (nomina.complementos || []) as any[];
    for (const c of complementos) {
      const bg = y % 2 === 0 ? '#fff' : '#fafafa';
      doc.rect(LEFT, y, W, 14).fill(bg);
      doc.fontSize(7.5).font('Helvetica').fillColor(DARK);
      doc.text(c.concepto || c.nombre || 'Complemento', LEFT + 20, y + 3);
      doc.text(fmtMoney(c.importe || 0), LEFT + W - 80, y + 3, { width: 70, align: 'right' });
      y += 14;
    }

    // Total devengos
    y += 2;
    doc.rect(LEFT, y, W, 18).fill('#dcfce7');
    doc.fontSize(9).font('Helvetica-Bold').fillColor(GREEN);
    doc.text('A. TOTAL DEVENGADO', LEFT + 8, y + 4);
    doc.text(fmtMoney(nomina.totalDevengado || nomina.salarioBruto), LEFT + W - 90, y + 4, { width: 80, align: 'right' });
    y += 26;

    // DEDUCCIONES section
    doc.rect(LEFT, y, W, 20).fill('#dc2626');
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#fff')
      .text('II. DEDUCCIONES', LEFT + 8, y + 5);
    doc.text('Importe', LEFT + W - 80, y + 5, { width: 70, align: 'right' });
    y += 22;

    const deducciones = [
      ['Contingencias comunes (4,70%)', nomina.cuotaSS * 0.6],
      ['Desempleo (1,55%)', nomina.cuotaSS * 0.2],
      ['Formación profesional (0,10%)', nomina.cuotaSS * 0.013],
      [`IRPF (${emp.retencionIRPF}%)`, nomina.retencionIRPF],
    ];

    const dedExtra = (nomina.deducciones || []) as any[];
    for (const d of dedExtra) {
      deducciones.push([d.concepto || d.nombre || 'Deducción', d.importe || 0]);
    }

    for (const [label, amount] of deducciones) {
      const bg = y % 2 === 0 ? '#fff' : '#fef2f2';
      doc.rect(LEFT, y, W, 14).fill(bg);
      doc.fontSize(7.5).font('Helvetica').fillColor(DARK);
      doc.text(String(label), LEFT + 12, y + 3);
      doc.text(fmtMoney(Number(amount)), LEFT + W - 80, y + 3, { width: 70, align: 'right' });
      y += 14;
    }

    // Total deducciones
    y += 2;
    doc.rect(LEFT, y, W, 18).fill('#fef2f2');
    doc.fontSize(9).font('Helvetica-Bold').fillColor('#dc2626');
    doc.text('B. TOTAL DEDUCCIONES', LEFT + 8, y + 4);
    doc.text(fmtMoney(nomina.totalDeducciones), LEFT + W - 90, y + 4, { width: 80, align: 'right' });
    y += 30;

    // LÍQUIDO section
    doc.rect(LEFT, y, W, 35).fill('#047857').stroke('#047857');
    doc.fontSize(12).font('Helvetica-Bold').fillColor('#fff');
    doc.text('LÍQUIDO A PERCIBIR (A - B)', LEFT + 15, y + 10);
    doc.fontSize(14).text(fmtMoney(nomina.liquido || nomina.salarioNeto), LEFT + W - 150, y + 8, { width: 140, align: 'right' });
    y += 45;

    // Payment info
    if (emp.cuentaBancaria) {
      doc.fontSize(7).font('Helvetica').fillColor('#64748b');
      doc.text(`Transferencia a cuenta: ${emp.cuentaBancaria}`, LEFT, y);
      y += 10;
    }
    if (nomina.fechaPago) {
      doc.text(`Fecha de pago: ${nomina.fechaPago.toLocaleDateString('es-ES')}`, LEFT, y);
      y += 10;
    }

    // Signature lines
    y += 20;
    doc.moveTo(LEFT, y).lineTo(LEFT + 180, y).stroke('#cbd5e1');
    doc.moveTo(LEFT + W - 180, y).lineTo(RIGHT, y).stroke('#cbd5e1');
    y += 5;
    doc.fontSize(7).font('Helvetica').fillColor('#94a3b8');
    doc.text('Firma y sello de la empresa', LEFT, y, { width: 180, align: 'center' });
    doc.text('Recibí del trabajador', LEFT + W - 180, y, { width: 180, align: 'center' });

    // Footer
    y += 25;
    doc.fontSize(6).font('Helvetica').fillColor('#94a3b8');
    doc.text(`Generado por NEXO ERP el ${new Date().toLocaleDateString('es-ES')}`, LEFT, y, { width: W, align: 'center' });

    doc.end();
  });
}
