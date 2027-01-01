// @ts-nocheck
import { Router, Response } from 'express';
import { prisma } from '../config/database';
import { redis } from '../config/redis';
import axios from 'axios';

const router = Router();
const WA_CONFIG_KEY = 'whatsapp:config';

function formatPhone(tel: string): string {
  let clean = tel.replace(/[\s+\-()]/g, '');
  if (clean.length === 9 && /^[6-9]/.test(clean)) clean = '34' + clean;
  return clean;
}

// GET /config
router.get('/config', async (req: any, res: Response) => {
  try {
    const raw = await redis.get(WA_CONFIG_KEY);
    if (!raw) return res.json({ configurado: false });
    const cfg = JSON.parse(raw);
    res.json({ configurado: true, phoneNumberId: cfg.phoneNumberId, businessAccountId: cfg.businessAccountId });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /config
router.post('/config', async (req: any, res: Response) => {
  try {
    const { phoneNumberId, accessToken, businessAccountId } = req.body;
    if (!phoneNumberId || !accessToken) return res.status(400).json({ error: 'phoneNumberId y accessToken son obligatorios' });
    await redis.set(WA_CONFIG_KEY, JSON.stringify({ phoneNumberId, accessToken, businessAccountId }));
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /test
router.post('/test', async (req: any, res: Response) => {
  try {
    const raw = await redis.get(WA_CONFIG_KEY);
    if (!raw) return res.json({ ok: false, error: 'No hay configuracion WhatsApp' });
    const cfg = JSON.parse(raw);
    const response = await axios.get(`https://graph.facebook.com/v18.0/${cfg.phoneNumberId}`, {
      headers: { 'Authorization': `Bearer ${cfg.accessToken}` }
    });
    res.json({ ok: true, phone: response.data.display_phone_number || 'OK' });
  } catch (e: any) {
    res.json({ ok: false, error: e.response?.data?.error?.message || e.message });
  }
});

// POST /enviar
router.post('/enviar', async (req: any, res: Response) => {
  try {
    const { telefono, mensaje, clienteId } = req.body;
    if (!telefono || !mensaje) return res.status(400).json({ error: 'telefono y mensaje son obligatorios' });
    const raw = await redis.get(WA_CONFIG_KEY);
    if (!raw) return res.status(400).json({ error: 'WhatsApp no configurado' });
    const cfg = JSON.parse(raw);
    const tel = formatPhone(telefono);
    const response = await axios.post(
      `https://graph.facebook.com/v18.0/${cfg.phoneNumberId}/messages`,
      { messaging_product: 'whatsapp', to: tel, type: 'text', text: { body: mensaje } },
      { headers: { 'Authorization': `Bearer ${cfg.accessToken}`, 'Content-Type': 'application/json' } }
    );
    const waId = response.data.messages?.[0]?.id || null;
    await prisma.mensajeWhatsAppLegacy.create({
      data: { clienteId: clienteId || null, telefono: tel, tipo: 'enviado', contenido: mensaje, estado: 'enviado', waMessageId: waId }
    });
    res.json({ ok: true, messageId: waId });
  } catch (e: any) {
    res.status(500).json({ error: e.response?.data?.error?.message || e.message });
  }
});

// POST /enviar-factura/:facturaId
router.post('/enviar-factura/:facturaId', async (req: any, res: Response) => {
  try {
    const factura = await prisma.factura.findUniqueOrThrow({
      where: { id: req.params.facturaId }, include: { cliente: true }
    });
    const tel = factura.cliente?.telefono || factura.cliente?.movil;
    if (!tel) return res.status(400).json({ error: 'El cliente no tiene telefono' });
    const nombre = factura.cliente?.nombre || 'Cliente';
    const mensaje = `Hola ${nombre}, le enviamos la factura ${factura.numeroCompleto} por importe de ${factura.total.toFixed(2)}E. Gracias por su confianza.`;
    const raw = await redis.get(WA_CONFIG_KEY);
    if (!raw) return res.status(400).json({ error: 'WhatsApp no configurado' });
    const cfg = JSON.parse(raw);
    const telFmt = formatPhone(tel);
    const response = await axios.post(
      `https://graph.facebook.com/v18.0/${cfg.phoneNumberId}/messages`,
      { messaging_product: 'whatsapp', to: telFmt, type: 'text', text: { body: mensaje } },
      { headers: { 'Authorization': `Bearer ${cfg.accessToken}`, 'Content-Type': 'application/json' } }
    );
    const waId = response.data.messages?.[0]?.id || null;
    await prisma.mensajeWhatsAppLegacy.create({
      data: { clienteId: factura.clienteId, telefono: telFmt, tipo: 'enviado', contenido: mensaje, estado: 'enviado', waMessageId: waId, entidadTipo: 'factura', entidadId: factura.id }
    });
    res.json({ ok: true, messageId: waId, enviado_a: telFmt });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /enviar-presupuesto/:presupuestoId
router.post('/enviar-presupuesto/:presupuestoId', async (req: any, res: Response) => {
  try {
    const presup = await prisma.presupuesto.findUniqueOrThrow({
      where: { id: req.params.presupuestoId }, include: { cliente: true }
    });
    const tel = presup.cliente?.telefono || presup.cliente?.movil;
    if (!tel) return res.status(400).json({ error: 'El cliente no tiene telefono' });
    const nombre = presup.cliente?.nombre || 'Cliente';
    const mensaje = `Hola ${nombre}, le enviamos el presupuesto ${presup.numero} por importe de ${presup.total.toFixed(2)}E. Quedamos a su disposicion.`;
    const raw = await redis.get(WA_CONFIG_KEY);
    if (!raw) return res.status(400).json({ error: 'WhatsApp no configurado' });
    const cfg = JSON.parse(raw);
    const telFmt = formatPhone(tel);
    const response = await axios.post(
      `https://graph.facebook.com/v18.0/${cfg.phoneNumberId}/messages`,
      { messaging_product: 'whatsapp', to: telFmt, type: 'text', text: { body: mensaje } },
      { headers: { 'Authorization': `Bearer ${cfg.accessToken}`, 'Content-Type': 'application/json' } }
    );
    const waId = response.data.messages?.[0]?.id || null;
    await prisma.mensajeWhatsAppLegacy.create({
      data: { clienteId: presup.clienteId, telefono: telFmt, tipo: 'enviado', contenido: mensaje, estado: 'enviado', waMessageId: waId, entidadTipo: 'presupuesto', entidadId: presup.id }
    });
    res.json({ ok: true, messageId: waId, enviado_a: telFmt });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /mensajes
router.get('/mensajes', async (req: any, res: Response) => {
  try {
    const where: any = {};
    if (req.query.clienteId) where.clienteId = req.query.clienteId;
    if (req.query.telefono) where.telefono = { contains: req.query.telefono };
    const mensajes = await prisma.mensajeWhatsAppLegacy.findMany({
      where, include: { cliente: { select: { id: true, nombre: true } } },
      orderBy: { createdAt: 'desc' }, take: 100
    });
    res.json(mensajes);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;

// Webhook handler (public, no auth)
export async function whatsappWebhookHandler(req: any, res: Response) {
  // GET = verify
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    if (mode === 'subscribe' && token === 'nexo_erp_verify') {
      return res.status(200).send(challenge);
    }
    return res.status(403).send('Forbidden');
  }
  // POST = receive messages
  try {
    const body = req.body;
    const entries = body?.entry || [];
    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        const messages = change?.value?.messages || [];
        for (const msg of messages) {
          await prisma.mensajeWhatsAppLegacy.create({
            data: {
              telefono: msg.from || '', tipo: 'recibido',
              contenido: msg.text?.body || msg.type || '',
              estado: 'recibido', waMessageId: msg.id || null
            }
          });
        }
        // Status updates
        const statuses = change?.value?.statuses || [];
        for (const st of statuses) {
          if (st.id) {
            await prisma.mensajeWhatsAppLegacy.updateMany({
              where: { waMessageId: st.id },
              data: { estado: st.status || 'delivered' }
            }).catch(() => {});
          }
        }
      }
    }
    res.json({ ok: true });
  } catch (e: any) {
    res.status(200).json({ ok: true }); // Always return 200 to Meta
  }
}
