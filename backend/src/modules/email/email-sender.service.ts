import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';
import nodemailer from 'nodemailer';

function getTransporter() {
  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587');
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  if (!host || !user) return null;
  return nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
}

function formatCurrency(n: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
}

function formatDate(d: Date | string) {
  return new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function baseTemplate(empresa: string, contenido: string) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:system-ui,sans-serif">
<div style="max-width:600px;margin:0 auto;padding:20px">
<div style="background:#0f172a;color:#fff;padding:24px 32px;border-radius:12px 12px 0 0;text-align:center">
<h1 style="margin:0;font-size:22px">${empresa}</h1></div>
<div style="background:#fff;padding:32px;border:1px solid #e2e8f0;border-top:none">${contenido}</div>
<div style="padding:16px;text-align:center;color:#94a3b8;font-size:12px">Enviado desde NEXO ERP</div>
</div></body></html>`;
}

async function getEmpresaNombre() {
  const emp = await prisma.empresa.findFirst({ where: { activa: true } });
  return emp?.nombre || 'NEXO ERP';
}

export async function enviarFactura(facturaId: string) {
  const factura = await prisma.factura.findUnique({ where: { id: facturaId }, include: { cliente: true, lineas: true } });
  if (!factura) throw new Error('Factura no encontrada');
  if (!factura.cliente?.email) throw new Error('El cliente no tiene email');

  const empresa = await getEmpresaNombre();
  const lineasHtml = factura.lineas.map(l =>
    `<tr><td style="padding:8px;border-bottom:1px solid #e2e8f0">${l.descripcion}</td>
     <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right">${l.cantidad}</td>
     <td style="padding:8px;border-bottom:1px solid #e2e8f0;text-align:right">${formatCurrency(Number(l.totalLinea))}</td></tr>`
  ).join('');

  const html = baseTemplate(empresa, `
    <h2 style="color:#1e293b;margin:0 0 8px">Factura ${factura.numeroCompleto}</h2>
    <p style="color:#64748b;margin:0 0 24px">Fecha: ${formatDate(factura.fecha)}</p>
    <table style="width:100%;border-collapse:collapse;margin-bottom:24px">
      <thead><tr style="background:#f8fafc"><th style="padding:8px;text-align:left;font-size:13px;color:#64748b">Concepto</th>
      <th style="padding:8px;text-align:right;font-size:13px;color:#64748b">Cant</th>
      <th style="padding:8px;text-align:right;font-size:13px;color:#64748b">Total</th></tr></thead>
      <tbody>${lineasHtml}</tbody></table>
    <div style="background:#f8fafc;padding:16px;border-radius:8px">
      <div><span style="color:#64748b">Base:</span> <strong>${formatCurrency(Number(factura.baseImponible))}</strong></div>
      <div><span style="color:#64748b">IVA:</span> <strong>${formatCurrency(Number(factura.totalIva))}</strong></div>
      <div style="padding-top:8px;border-top:2px solid #e2e8f0;font-size:16px"><strong>TOTAL: ${formatCurrency(Number(factura.total))}</strong></div>
    </div>`);

  return sendEmail({ to: factura.cliente.email, subject: `Factura ${factura.numeroCompleto} — ${empresa}`, html, tipo: 'factura', documentoId: facturaId });
}

export async function enviarPresupuesto(presupuestoId: string) {
  const pres = await prisma.presupuesto.findUnique({ where: { id: presupuestoId }, include: { cliente: true } });
  if (!pres) throw new Error('Presupuesto no encontrado');
  if (!pres.cliente?.email) throw new Error('El cliente no tiene email');

  const empresa = await getEmpresaNombre();
  const html = baseTemplate(empresa, `
    <h2 style="color:#1e293b;margin:0 0 8px">Presupuesto ${pres.numero}</h2>
    <p style="color:#334155">Estimado/a ${pres.cliente.nombre}, le adjuntamos el presupuesto solicitado por <strong>${formatCurrency(Number(pres.total))}</strong>.</p>
    ${pres.fechaValidez ? `<p style="color:#64748b">Válido hasta: ${pres.fechaValidez.toLocaleDateString('es-ES')}</p>` : ''}`);

  return sendEmail({ to: pres.cliente.email, subject: `Presupuesto ${pres.numero} — ${empresa}`, html, tipo: 'presupuesto', documentoId: presupuestoId });
}

export async function enviarRecordatorioCobro(facturaId: string) {
  const factura = await prisma.factura.findUnique({ where: { id: facturaId }, include: { cliente: true } });
  if (!factura) throw new Error('Factura no encontrada');
  if (!factura.cliente?.email) throw new Error('El cliente no tiene email');

  const pendiente = Number(factura.total) - Number(factura.totalPagado || 0);
  const empresa = await getEmpresaNombre();
  const html = baseTemplate(empresa, `
    <h2 style="color:#dc2626;margin:0 0 8px">Recordatorio de pago</h2>
    <p>Estimado/a ${factura.cliente.nombre}, le recordamos que la factura <strong>${factura.numeroCompleto}</strong> tiene un importe pendiente.</p>
    <div style="background:#fef2f2;border:1px solid #fecaca;padding:16px;border-radius:8px;margin:16px 0">
      <div>Factura: <strong>${factura.numeroCompleto}</strong></div>
      ${factura.fechaVencimiento ? `<div>Vencimiento: <strong style="color:#dc2626">${formatDate(factura.fechaVencimiento)}</strong></div>` : ''}
      <div>Pendiente: <strong style="color:#dc2626;font-size:18px">${formatCurrency(pendiente)}</strong></div>
    </div>`);

  return sendEmail({ to: factura.cliente.email, subject: `Recordatorio de pago — Factura ${factura.numeroCompleto}`, html, tipo: 'recordatorio', documentoId: facturaId });
}

async function sendEmail(opts: { to: string; subject: string; html: string; tipo: string; documentoId: string }) {
  const transporter = getTransporter();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'erp@nexo.es';

  if (!transporter) {
    logger.info(`[Email] SMTP no configurado. Preview: ${opts.subject} → ${opts.to}`);
    await prisma.emailLog.create({ data: { tipo: opts.tipo, documentoId: opts.documentoId, destinatario: opts.to, asunto: opts.subject, estado: 'PREVIEW', error: 'SMTP no configurado' } });
    return { ok: true, preview: true, message: 'SMTP no configurado. Email registrado en modo preview.' };
  }

  try {
    await transporter.sendMail({ from, to: opts.to, subject: opts.subject, html: opts.html });
    await prisma.emailLog.create({ data: { tipo: opts.tipo, documentoId: opts.documentoId, destinatario: opts.to, asunto: opts.subject, estado: 'ENVIADO' } });
    return { ok: true, preview: false };
  } catch (err: any) {
    await prisma.emailLog.create({ data: { tipo: opts.tipo, documentoId: opts.documentoId, destinatario: opts.to, asunto: opts.subject, estado: 'ERROR', error: err.message } });
    throw new Error(`Error enviando email: ${err.message}`);
  }
}

export async function getHistorial(tipo?: string, documentoId?: string) {
  return prisma.emailLog.findMany({
    where: { ...(tipo && { tipo }), ...(documentoId && { documentoId }) },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}
