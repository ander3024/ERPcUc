import { Router, Response } from 'express';
import nodemailer from 'nodemailer';
import { prisma } from '../config/database';
import { redis } from '../config/redis';
import { generarFacturaPDF } from '../modules/facturas/pdf.generator';
import { generarPresupuestoPDF } from '../modules/ventas/presupuesto-pdf.generator';
import { generarAlbaranPDF } from '../modules/ventas/albaran-pdf.generator';
import { generarPedidoPDF } from '../modules/ventas/pedido-pdf.generator';
import { getPlantillaDefault, renderPlantilla } from '../modules/email/plantillas.service';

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

// POST /email/enviar-documento - Send document with PDF attachment
router.post('/enviar-documento', async (req: any, res: Response) => {
  try {
    const { tipo, documentoId, para, asuntoCustom, cuerpoCustom, cc, cco } = req.body;
    if (!tipo || !documentoId || !para) {
      return res.status(400).json({ error: 'tipo, documentoId y para son obligatorios' });
    }

    const raw = await redis.get('email:config');
    if (!raw) return res.status(400).json({ error: 'No hay configuracion de email. Configure SMTP en Ajustes > Email' });
    const config = JSON.parse(raw);
    const empresa = await prisma.configEmpresa.findFirst();

    let pdfBuffer: Buffer;
    let filename: string;
    let variables: Record<string, string> = { empresa: empresa?.nombre || 'NEXO ERP' };
    let clienteId: string | null = null;
    let plantillaTipo = tipo;

    const fmtDate = (d: Date) => d.toLocaleDateString('es-ES');
    const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2 }) + ' €';

    switch (tipo) {
      case 'factura': {
        const factura = await prisma.factura.findUnique({
          where: { id: documentoId },
          include: { cliente: true },
        });
        if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });
        pdfBuffer = await generarFacturaPDF(documentoId);
        filename = `Factura_${factura.numeroCompleto.replace(/\//g, '-')}.pdf`;
        clienteId = factura.clienteId;
        variables = {
          ...variables,
          numero: factura.numeroCompleto,
          cliente: factura.nombreCliente || factura.cliente.nombre,
          total: fmtMoney(factura.total),
          fecha: fmtDate(factura.fecha),
          fechaVencimiento: factura.fechaVencimiento ? fmtDate(factura.fechaVencimiento) : 'No especificada',
        };
        break;
      }
      case 'presupuesto': {
        const pres = await prisma.presupuesto.findUnique({
          where: { id: documentoId },
          include: { cliente: true },
        });
        if (!pres) return res.status(404).json({ error: 'Presupuesto no encontrado' });
        pdfBuffer = await generarPresupuestoPDF(documentoId);
        filename = `Presupuesto_${pres.numero}.pdf`;
        clienteId = pres.clienteId;
        const diasValidez = pres.fechaValidez
          ? Math.ceil((pres.fechaValidez.getTime() - Date.now()) / 86400000)
          : 30;
        variables = {
          ...variables,
          numero: String(pres.numero),
          cliente: pres.nombreCliente || pres.cliente.nombre,
          total: fmtMoney(pres.total),
          fecha: fmtDate(pres.fecha),
          validez: String(Math.max(diasValidez, 0)),
        };
        break;
      }
      case 'albaran': {
        const alb = await prisma.albaranVenta.findUnique({
          where: { id: documentoId },
          include: { cliente: true },
        });
        if (!alb) return res.status(404).json({ error: 'Albaran no encontrado' });
        pdfBuffer = await generarAlbaranPDF(documentoId);
        filename = `Albaran_${alb.numero}.pdf`;
        clienteId = alb.clienteId;
        variables = {
          ...variables,
          numero: String(alb.numero),
          cliente: alb.nombreCliente || alb.cliente.nombre,
          fecha: fmtDate(alb.fecha),
        };
        plantillaTipo = 'albaran';
        break;
      }
      case 'pedido': {
        const ped = await prisma.pedidoVenta.findUnique({
          where: { id: documentoId },
          include: { cliente: true },
        });
        if (!ped) return res.status(404).json({ error: 'Pedido no encontrado' });
        pdfBuffer = await generarPedidoPDF(documentoId);
        filename = `Pedido_${ped.numero}.pdf`;
        clienteId = ped.clienteId;
        variables = {
          ...variables,
          numero: String(ped.numero),
          cliente: ped.nombreCliente || ped.cliente.nombre,
          total: fmtMoney(ped.total),
          fecha: fmtDate(ped.fecha),
        };
        plantillaTipo = 'pedido';
        break;
      }
      default:
        return res.status(400).json({ error: `Tipo de documento no soportado: ${tipo}` });
    }

    let asunto: string;
    let cuerpo: string;

    if (asuntoCustom || cuerpoCustom) {
      asunto = asuntoCustom || `${tipo.charAt(0).toUpperCase() + tipo.slice(1)} - ${variables.numero}`;
      cuerpo = cuerpoCustom || '';
      for (const [key, val] of Object.entries(variables)) {
        const re = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
        asunto = asunto.replace(re, val);
        cuerpo = cuerpo.replace(re, val);
      }
    } else {
      const plantilla = await getPlantillaDefault(plantillaTipo);
      if (plantilla) {
        const rendered = renderPlantilla(plantilla.asunto, plantilla.cuerpo, variables);
        asunto = rendered.asunto;
        cuerpo = rendered.cuerpo;
      } else {
        asunto = `${tipo.charAt(0).toUpperCase() + tipo.slice(1)} ${variables.numero} - ${variables.empresa}`;
        cuerpo = `Estimado/a ${variables.cliente},\n\nAdjuntamos ${tipo} ${variables.numero}.\n\nUn saludo,\n${variables.empresa}`;
      }
    }

    const htmlBody = cuerpo.replace(/\n/g, '<br>');

    const transporter = nodemailer.createTransport({
      host: config.host_smtp,
      port: parseInt(config.port_smtp) || 587,
      secure: config.ssl,
      auth: { user: config.usuario, pass: config.password },
    });

    await transporter.sendMail({
      from: `"${empresa?.nombre || 'NEXO ERP'}" <${config.usuario}>`,
      to: para,
      cc: cc || undefined,
      bcc: cco || undefined,
      subject: asunto,
      html: htmlBody,
      text: cuerpo,
      attachments: [{ filename, content: pdfBuffer, contentType: 'application/pdf' }],
    });

    await prisma.emailEnviado.create({
      data: {
        para,
        asunto,
        cuerpo: htmlBody,
        clienteId,
      },
    });

    res.json({ ok: true, mensaje: `${tipo.charAt(0).toUpperCase() + tipo.slice(1)} enviada por email a ${para}` });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Error enviando documento' });
  }
});

// GET /email/plantilla-preview/:tipo - Preview template with sample variables
router.get('/plantilla-preview/:tipo', async (req: any, res: Response) => {
  try {
    const plantilla = await getPlantillaDefault(req.params.tipo);
    if (!plantilla) return res.json({ asunto: '', cuerpo: '', variables: [] });
    res.json(plantilla);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
