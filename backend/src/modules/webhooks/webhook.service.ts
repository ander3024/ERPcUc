import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';

const EVENTOS_DISPONIBLES = [
  { id: 'FACTURA_CREADA', nombre: 'Factura creada', descripcion: 'Se dispara al crear una factura de venta' },
  { id: 'FACTURA_COBRADA', nombre: 'Factura cobrada', descripcion: 'Se dispara al marcar una factura como cobrada' },
  { id: 'CLIENTE_CREADO', nombre: 'Cliente creado', descripcion: 'Se dispara al crear un nuevo cliente' },
  { id: 'PEDIDO_CREADO', nombre: 'Pedido creado', descripcion: 'Se dispara al crear un pedido de venta' },
  { id: 'ALBARAN_CREADO', nombre: 'Albarán creado', descripcion: 'Se dispara al crear un albarán' },
  { id: 'COBRO_REGISTRADO', nombre: 'Cobro registrado', descripcion: 'Se dispara al registrar un cobro' },
  { id: 'STOCK_BAJO', nombre: 'Stock bajo mínimos', descripcion: 'Se dispara cuando un artículo baja del stock mínimo' },
  { id: 'PRESUPUESTO_ACEPTADO', nombre: 'Presupuesto aceptado', descripcion: 'Se dispara al aceptar un presupuesto' },
];

export function getEventosDisponibles() {
  return EVENTOS_DISPONIBLES;
}

export async function dispatchEvent(evento: string, payload: object) {
  try {
    const webhooks = await prisma.webhook.findMany({
      where: { activo: true, eventos: { has: evento } },
    });
    for (const wh of webhooks) {
      sendWebhook(wh, evento, payload).catch(err =>
        logger.error(`[Webhook] Error enviando a ${wh.url}: ${err.message}`)
      );
    }
  } catch (err: any) {
    logger.error(`[Webhook] Error dispatch ${evento}: ${err.message}`);
  }
}

async function sendWebhook(
  wh: { id: string; url: string; secreto?: string | null },
  evento: string,
  payload: object,
) {
  const body = JSON.stringify({ evento, timestamp: new Date().toISOString(), data: payload });
  const start = Date.now();

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Webhook-Event': evento,
      'User-Agent': 'NEXO-ERP/2.0',
    };
    if (wh.secreto) headers['X-Webhook-Secret'] = wh.secreto;

    const res = await fetch(wh.url, { method: 'POST', headers, body, signal: controller.signal });
    clearTimeout(timeout);

    const respText = await res.text().catch(() => '');
    await prisma.webhookLog.create({
      data: { webhookId: wh.id, evento, payload: payload as any, statusCode: res.status, respuesta: respText.slice(0, 1000), duracionMs: Date.now() - start },
    });
    await prisma.webhook.update({
      where: { id: wh.id },
      data: { ultimoEnvio: new Date(), ultimoEstado: res.status, fallosConsecutivos: res.ok ? 0 : { increment: 1 } },
    });
  } catch (err: any) {
    await prisma.webhookLog.create({
      data: { webhookId: wh.id, evento, payload: payload as any, statusCode: 0, respuesta: err.message, error: err.message, duracionMs: Date.now() - start },
    }).catch(() => {});
    await prisma.webhook.update({
      where: { id: wh.id },
      data: { ultimoEnvio: new Date(), ultimoEstado: 0, fallosConsecutivos: { increment: 1 } },
    }).catch(() => {});
  }
}

export async function testWebhook(webhookId: string) {
  const wh = await prisma.webhook.findUnique({ where: { id: webhookId } });
  if (!wh) throw new Error('Webhook no encontrado');
  await sendWebhook(wh, 'TEST', { mensaje: 'Test desde NEXO ERP', timestamp: new Date().toISOString() });
  return { ok: true };
}
