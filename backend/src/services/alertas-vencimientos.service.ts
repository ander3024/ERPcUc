import { prisma } from '../config/database';
import { logger } from '../utils/logger';
import { redis } from '../config/redis';
import nodemailer from 'nodemailer';

interface AlertResult {
  proximosNotificados: number;
  vencidosNotificados: number;
  emailsEnviados: number;
}

async function getSmtpTransporter(): Promise<nodemailer.Transporter | null> {
  try {
    const raw = await redis.get('erp:smtp:config');
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    if (!cfg.host || !cfg.user) return null;
    return nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port || 587,
      secure: cfg.secure || false,
      auth: { user: cfg.user, pass: cfg.password },
    });
  } catch {
    return null;
  }
}

async function getSmtpFrom(): Promise<{ name: string; address: string } | null> {
  try {
    const raw = await redis.get('erp:smtp:config');
    if (!raw) return null;
    const cfg = JSON.parse(raw);
    return { name: cfg.fromName || 'NEXO ERP', address: cfg.fromEmail || cfg.user };
  } catch {
    return null;
  }
}

async function yaNofificado(usuarioId: string, enlace: string, horasAtras: number = 24): Promise<boolean> {
  const desde = new Date(Date.now() - horasAtras * 3600 * 1000);
  const existing = await prisma.notificacion.findFirst({
    where: { usuarioId, enlace, createdAt: { gte: desde } },
  });
  return !!existing;
}

async function enviarEmail(
  transporter: nodemailer.Transporter | null,
  from: { name: string; address: string } | null,
  to: string,
  subject: string,
  html: string,
): Promise<boolean> {
  if (!transporter || !from || !to) return false;
  try {
    await transporter.sendMail({ from, to, subject, html });
    return true;
  } catch (err: any) {
    logger.error(`[Alertas] Email error: ${err.message}`);
    return false;
  }
}

export async function actualizarEstadosVencimiento(): Promise<number> {
  const ahora = new Date();
  const result = await prisma.vencimiento.updateMany({
    where: {
      estado: 'PENDIENTE',
      fechaVencimiento: { lt: ahora },
      importePagado: 0,
    },
    data: { estado: 'VENCIDO' },
  });
  return result.count;
}

export async function checkVencimientos(): Promise<AlertResult> {
  const stats: AlertResult = { proximosNotificados: 0, vencidosNotificados: 0, emailsEnviados: 0 };

  await actualizarEstadosVencimiento();

  const ahora = new Date();
  const en3Dias = new Date(ahora.getTime() + 3 * 24 * 3600 * 1000);
  const hace7Dias = new Date(ahora.getTime() - 7 * 24 * 3600 * 1000);

  const proximos = await prisma.vencimiento.findMany({
    where: {
      estado: 'PENDIENTE',
      fechaVencimiento: { gte: ahora, lte: en3Dias },
    },
    include: { factura: { include: { cliente: true } } },
  });

  const vencidosHoy = await prisma.vencimiento.findMany({
    where: {
      estado: 'VENCIDO',
      fechaVencimiento: {
        gte: new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate()),
        lt: new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 1),
      },
    },
    include: { factura: { include: { cliente: true } } },
  });

  const muyVencidos = await prisma.vencimiento.findMany({
    where: {
      estado: 'VENCIDO',
      fechaVencimiento: { lt: hace7Dias },
      importePagado: 0,
    },
    include: { factura: { include: { cliente: true } } },
  });

  const transporter = await getSmtpTransporter();
  const from = await getSmtpFrom();

  for (const v of proximos) {
    const enlace = `/ventas/facturas?id=${v.facturaId}`;
    if (await yaNofificado(v.factura.creadorId, enlace)) continue;

    const fechaStr = v.fechaVencimiento.toLocaleDateString('es-ES');
    const importe = Number(v.importe).toFixed(2);
    await prisma.notificacion.create({
      data: {
        usuarioId: v.factura.creadorId,
        tipo: 'alerta_vencimiento',
        titulo: `Vencimiento próximo: ${v.factura.numeroCompleto}`,
        mensaje: `${v.factura.cliente?.nombre || 'Cliente'} - ${importe} € vence el ${fechaStr}`,
        enlace,
      },
    });
    stats.proximosNotificados++;

    const usuario = await prisma.usuario.findUnique({ where: { id: v.factura.creadorId }, select: { email: true } });
    if (usuario?.email) {
      const sent = await enviarEmail(transporter, from, usuario.email,
        `Alerta: Vencimiento próximo - Factura ${v.factura.numeroCompleto}`,
        `<h3>Vencimiento próximo</h3>
         <p><b>Factura:</b> ${v.factura.numeroCompleto}</p>
         <p><b>Cliente:</b> ${v.factura.cliente?.nombre || '-'}</p>
         <p><b>Importe:</b> ${importe} €</p>
         <p><b>Vence:</b> ${fechaStr}</p>`);
      if (sent) stats.emailsEnviados++;
    }
  }

  for (const v of vencidosHoy) {
    const enlace = `/ventas/facturas?id=${v.facturaId}&vencido=hoy`;
    if (await yaNofificado(v.factura.creadorId, enlace)) continue;

    const importe = Number(v.importe).toFixed(2);
    await prisma.notificacion.create({
      data: {
        usuarioId: v.factura.creadorId,
        tipo: 'alerta_vencimiento',
        titulo: `Vencimiento HOY: ${v.factura.numeroCompleto}`,
        mensaje: `${v.factura.cliente?.nombre || 'Cliente'} - ${importe} € vence hoy`,
        enlace,
      },
    });
    stats.vencidosNotificados++;
  }

  for (const v of muyVencidos) {
    const enlace = `/ventas/facturas?id=${v.facturaId}&vencido=urgente`;
    if (await yaNofificado(v.factura.creadorId, enlace, 72)) continue;

    const fechaStr = v.fechaVencimiento.toLocaleDateString('es-ES');
    const importe = Number(v.importe).toFixed(2);
    await prisma.notificacion.create({
      data: {
        usuarioId: v.factura.creadorId,
        tipo: 'alerta_vencimiento',
        titulo: `URGENTE: Factura ${v.factura.numeroCompleto} vencida`,
        mensaje: `${v.factura.cliente?.nombre || 'Cliente'} - ${importe} € venció el ${fechaStr}`,
        enlace,
      },
    });
    stats.vencidosNotificados++;

    const usuario = await prisma.usuario.findUnique({ where: { id: v.factura.creadorId }, select: { email: true } });
    if (usuario?.email) {
      const sent = await enviarEmail(transporter, from, usuario.email,
        `URGENTE: Factura ${v.factura.numeroCompleto} vencida`,
        `<h3 style="color:red">Factura vencida</h3>
         <p><b>Factura:</b> ${v.factura.numeroCompleto}</p>
         <p><b>Cliente:</b> ${v.factura.cliente?.nombre || '-'}</p>
         <p><b>Importe:</b> ${importe} €</p>
         <p><b>Venció:</b> ${fechaStr}</p>
         <p style="color:red">Este vencimiento lleva más de 7 días sin cobrar.</p>`);
      if (sent) stats.emailsEnviados++;
    }
  }

  return stats;
}
