import { Router, Response } from 'express';
import { prisma } from '../../config/database';
import { AuthRequest } from '../../middleware/auth';
import { getEventosDisponibles, testWebhook } from './webhook.service';

const router = Router();

router.get('/eventos', (_req: AuthRequest, res: Response) => {
  res.json(getEventosDisponibles());
});

router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const webhooks = await prisma.webhook.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(webhooks);
  } catch (error) {
    res.status(500).json({ error: 'Error listando webhooks' });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { nombre, url, eventos, empresaId } = req.body;
    if (!nombre || !url || !eventos?.length) return res.status(400).json({ error: 'nombre, url y eventos son obligatorios' });
    const webhook = await prisma.webhook.create({ data: { nombre, url, eventos, empresaId: empresaId || null } });
    res.status(201).json(webhook);
  } catch (error) {
    res.status(500).json({ error: 'Error creando webhook' });
  }
});

router.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { nombre, url, eventos, activo } = req.body;
    const webhook = await prisma.webhook.update({
      where: { id: req.params.id },
      data: { ...(nombre !== undefined && { nombre }), ...(url !== undefined && { url }), ...(eventos !== undefined && { eventos }), ...(activo !== undefined && { activo }) },
    });
    res.json(webhook);
  } catch (error) {
    res.status(500).json({ error: 'Error actualizando webhook' });
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.webhookLog.deleteMany({ where: { webhookId: req.params.id } });
    await prisma.webhook.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Error eliminando webhook' });
  }
});

router.get('/:id/logs', async (req: AuthRequest, res: Response) => {
  try {
    const logs = await prisma.webhookLog.findMany({ where: { webhookId: req.params.id }, orderBy: { createdAt: 'desc' }, take: 50 });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Error listando logs' });
  }
});

router.post('/:id/test', async (req: AuthRequest, res: Response) => {
  try {
    await testWebhook(req.params.id);
    res.json({ ok: true, message: 'Test enviado' });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error enviando test' });
  }
});

export default router;
