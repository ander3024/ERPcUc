import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

router.get('/conversaciones', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    const conversaciones = await prisma.conversacion.findMany({
      where: { participantes: { some: { usuarioId: userId } } },
      include: {
        participantes: { include: { usuario: { select: { id: true, nombre: true, email: true } } } },
        mensajes: { orderBy: { createdAt: 'desc' }, take: 1 }
      },
      orderBy: { updatedAt: 'desc' }
    });

    const result = conversaciones.map(c => {
      const otrosParticipantes = c.participantes.filter(p => p.usuarioId !== userId);
      const noLeidos = 0;
      return {
        id: c.id,
        tipo: c.tipo,
        nombre: c.nombre || otrosParticipantes.map(p => p.usuario.nombre).join(', ') || 'Conversación',
        participantes: c.participantes.map(p => p.usuario),
        ultimoMensaje: c.mensajes[0] || null,
        noLeidos,
        updatedAt: c.updatedAt
      };
    });

    res.json(result);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/conversaciones', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { participanteIds, nombre, tipo } = req.body;
    if (!participanteIds?.length) return res.status(400).json({ error: 'Se necesitan participantes' });

    const allIds = [...new Set([userId, ...participanteIds])];

    if (tipo !== 'GRUPO' && allIds.length === 2) {
      const existing = await prisma.conversacion.findFirst({
        where: {
          tipo: 'DIRECTA',
          AND: allIds.map(id => ({ participantes: { some: { usuarioId: id } } }))
        },
        include: { participantes: { include: { usuario: { select: { id: true, nombre: true, email: true } } } } }
      });
      if (existing) return res.json(existing);
    }

    const conv = await prisma.conversacion.create({
      data: {
        tipo: tipo || (allIds.length > 2 ? 'GRUPO' : 'DIRECTA'),
        nombre: nombre || null,
        participantes: { create: allIds.map(id => ({ usuarioId: id })) }
      },
      include: { participantes: { include: { usuario: { select: { id: true, nombre: true, email: true } } } } }
    });
    res.json(conv);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/conversaciones/:id/mensajes', async (req: Request, res: Response) => {
  try {
    const { page = '1', limit = '50' } = req.query;
    const mensajes = await prisma.mensajeInterno.findMany({
      where: { conversacionId: req.params.id },
      include: { autor: { select: { id: true, nombre: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit)
    });
    res.json(mensajes.reverse());
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/conversaciones/:id/mensajes', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { contenido, tipo } = req.body;
    if (!contenido?.trim()) return res.status(400).json({ error: 'Contenido vacío' });

    const mensaje = await prisma.mensajeInterno.create({
      data: {
        conversacionId: req.params.id,
        autorId: userId,
        contenido: contenido.trim(),
        tipo: tipo || 'TEXTO'
      },
      include: { autor: { select: { id: true, nombre: true, email: true } } }
    });

    await prisma.conversacion.update({ where: { id: req.params.id }, data: { updatedAt: new Date() } });
    res.json(mensaje);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/usuarios', async (_req: Request, res: Response) => {
  try {
    const usuarios = await prisma.usuario.findMany({
      where: { activo: true },
      select: { id: true, nombre: true, email: true, rol: true }
    });
    res.json(usuarios);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/conversaciones/:id', async (req: Request, res: Response) => {
  try {
    await prisma.mensajeInterno.deleteMany({ where: { conversacionId: req.params.id } });
    await prisma.participanteConversacion.deleteMany({ where: { conversacionId: req.params.id } });
    await prisma.conversacion.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
