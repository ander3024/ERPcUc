import { Router, Response } from 'express';
import nodemailer from 'nodemailer';
import { prisma } from '../config/database';
import { redis } from '../config/redis';

const router = Router();

// GET /email/config
router.get('/config', async (req: any, res: Response) => {
  try {
    const raw = await redis.get('email:config');
    if (!raw) return res.json({ configurado: false });
    const config = JSON.parse(raw);
    res.json({ configurado: true, host_imap: config.host_imap, port_imap: config.port_imap, host_smtp: config.host_smtp, port_smtp: config.port_smtp, usuario: config.usuario, ssl: config.ssl });
  } catch {
    res.status(500).json({ error: 'Error obteniendo configuracion' });
  }
});

// POST /email/config
router.post('/config', async (req: any, res: Response) => {
  try {
    const { host_imap, port_imap, host_smtp, port_smtp, usuario, password, ssl } = req.body;
    await redis.set('email:config', JSON.stringify({ host_imap, port_imap, host_smtp, port_smtp, usuario, password, ssl }));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Error guardando configuracion' });
  }
});

// POST /email/test
router.post('/test', async (req: any, res: Response) => {
  try {
    const raw = await redis.get('email:config');
    if (!raw) return res.status(400).json({ error: 'No hay configuracion de email' });
    const config = JSON.parse(raw);

    const transporter = nodemailer.createTransport({
      host: config.host_smtp,
      port: parseInt(config.port_smtp) || 587,
      secure: config.ssl,
      auth: { user: config.usuario, pass: config.password },
    });

    await transporter.verify();
    res.json({ ok: true, mensaje: 'Conexion SMTP exitosa' });
  } catch (e: any) {
    res.status(400).json({ ok: false, error: e.message || 'Error de conexion' });
  }
});

// GET /email/bandeja
router.get('/bandeja', async (req: any, res: Response) => {
  try {
    const emails = await prisma.emailEnviado.findMany({
      orderBy: { fecha: 'desc' },
      take: parseInt(req.query.limite as string) || 20,
      include: { cliente: { select: { nombre: true } } },
    });
    res.json(emails);
  } catch (e: any) {
    res.status(500).json({ error: 'Error obteniendo emails' });
  }
});

// GET /email/cliente/:clienteId
router.get('/cliente/:clienteId', async (req: any, res: Response) => {
  try {
    const emails = await prisma.emailEnviado.findMany({
      where: { clienteId: req.params.clienteId },
      orderBy: { fecha: 'desc' },
      take: 10,
    });
    res.json(emails);
  } catch {
    res.status(500).json({ error: 'Error obteniendo emails del cliente' });
  }
});

// POST /email/enviar
router.post('/enviar', async (req: any, res: Response) => {
  try {
    const { para, asunto, cuerpo_html, cuerpo_texto, clienteId } = req.body;

    const raw = await redis.get('email:config');
    if (!raw) return res.status(400).json({ error: 'No hay configuracion de email' });
    const config = JSON.parse(raw);

    const transporter = nodemailer.createTransport({
      host: config.host_smtp,
      port: parseInt(config.port_smtp) || 587,
      secure: config.ssl,
      auth: { user: config.usuario, pass: config.password },
    });

    await transporter.sendMail({
      from: config.usuario,
      to: para,
      subject: asunto,
      html: cuerpo_html || undefined,
      text: cuerpo_texto || undefined,
    });

    // Save to DB
    await prisma.emailEnviado.create({
      data: {
        para,
        asunto,
        cuerpo: cuerpo_html || cuerpo_texto || '',
        clienteId: clienteId || null,
      },
    });

    res.json({ ok: true, mensaje: 'Email enviado' });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Error enviando email' });
  }
});

export default router;
