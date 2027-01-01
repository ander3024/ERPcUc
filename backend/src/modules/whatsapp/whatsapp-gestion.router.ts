// @ts-nocheck
import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

// ============ PLANTILLAS ============

router.get('/plantillas', async (_req: Request, res: Response) => {
  try {
    const plantillas = await prisma.plantillaWhatsApp.findMany({ orderBy: { createdAt: 'desc' } });
    res.json(plantillas);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/plantillas', async (req: Request, res: Response) => {
  try {
    const { nombre, contenido, variables, tipo, categoria } = req.body;
    if (!nombre || !contenido) return res.status(400).json({ error: 'Nombre y contenido requeridos' });
    const plantilla = await prisma.plantillaWhatsApp.create({
      data: { nombre, contenido, variables: variables ? JSON.stringify(variables) : null, tipo: tipo || 'TEXTO', categoria: categoria || 'GENERAL' }
    });
    res.json(plantilla);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/plantillas/:id', async (req: Request, res: Response) => {
  try {
    const { nombre, contenido, variables, tipo, categoria, activo } = req.body;
    const data: any = {};
    if (nombre !== undefined) data.nombre = nombre;
    if (contenido !== undefined) data.contenido = contenido;
    if (variables !== undefined) data.variables = variables ? JSON.stringify(variables) : null;
    if (tipo !== undefined) data.tipo = tipo;
    if (categoria !== undefined) data.categoria = categoria;
    if (activo !== undefined) data.activo = activo;
    const plantilla = await prisma.plantillaWhatsApp.update({ where: { id: req.params.id }, data });
    res.json(plantilla);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/plantillas/:id', async (req: Request, res: Response) => {
  try {
    await prisma.plantillaWhatsApp.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ============ CONVERSACIONES ============

router.get('/conversaciones', async (req: Request, res: Response) => {
  try {
    const { estado, search } = req.query;
    const where: any = {};
    if (estado) where.estado = estado;
    if (search) {
      where.OR = [
        { nombreContacto: { contains: search as string, mode: 'insensitive' } },
        { telefono: { contains: search as string } },
        { cliente: { nombre: { contains: search as string, mode: 'insensitive' } } }
      ];
    }

    const conversaciones = await prisma.conversacionWhatsApp.findMany({
      where,
      include: {
        cliente: { select: { id: true, nombre: true, telefono: true } },
        asignadoA: { select: { id: true, nombre: true } },
        mensajes: { orderBy: { createdAt: 'desc' }, take: 1 }
      },
      orderBy: { updatedAt: 'desc' }
    });

    res.json(conversaciones.map(c => ({
      ...c,
      ultimoMensajeObj: c.mensajes[0] || null,
      mensajes: undefined
    })));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/conversaciones/:id/mensajes', async (req: Request, res: Response) => {
  try {
    const { page = '1', limit = '50' } = req.query;
    const mensajes = await prisma.mensajeWhatsApp.findMany({
      where: { conversacionId: req.params.id },
      orderBy: { createdAt: 'desc' },
      skip: (Number(page) - 1) * Number(limit),
      take: Number(limit)
    });
    res.json(mensajes.reverse());
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/conversaciones/:id/enviar', async (req: Request, res: Response) => {
  try {
    const { contenido, tipo, plantillaId } = req.body;
    let textoFinal = contenido;

    if (plantillaId) {
      const plantilla = await prisma.plantillaWhatsApp.findUnique({ where: { id: plantillaId } });
      if (plantilla) {
        textoFinal = plantilla.contenido;
        await prisma.plantillaWhatsApp.update({ where: { id: plantillaId }, data: { usosTotal: { increment: 1 } } });
      }
    }

    if (!textoFinal?.trim()) return res.status(400).json({ error: 'Contenido vacío' });

    const mensaje = await prisma.mensajeWhatsApp.create({
      data: {
        conversacionId: req.params.id,
        direccion: 'SALIENTE',
        contenido: textoFinal.trim(),
        tipo: tipo || 'TEXTO',
        estado: 'ENVIADO'
      }
    });

    await prisma.conversacionWhatsApp.update({
      where: { id: req.params.id },
      data: { ultimoMensaje: textoFinal.trim().substring(0, 200), updatedAt: new Date() }
    });

    res.json(mensaje);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/enviar-masivo', async (req: Request, res: Response) => {
  try {
    const { plantillaId, conversacionIds } = req.body;
    if (!plantillaId || !conversacionIds?.length) return res.status(400).json({ error: 'Plantilla y conversaciones requeridas' });

    const plantilla = await prisma.plantillaWhatsApp.findUnique({ where: { id: plantillaId } });
    if (!plantilla) return res.status(404).json({ error: 'Plantilla no encontrada' });

    let enviados = 0;
    for (const convId of conversacionIds) {
      try {
        await prisma.mensajeWhatsApp.create({
          data: {
            conversacionId: convId,
            direccion: 'SALIENTE',
            contenido: plantilla.contenido,
            tipo: plantilla.tipo,
            estado: 'ENVIADO'
          }
        });
        await prisma.conversacionWhatsApp.update({
          where: { id: convId },
          data: { ultimoMensaje: plantilla.contenido.substring(0, 200), updatedAt: new Date() }
        });
        enviados++;
      } catch (_) {}
    }

    await prisma.plantillaWhatsApp.update({ where: { id: plantillaId }, data: { usosTotal: { increment: enviados } } });
    res.json({ enviados, total: conversacionIds.length });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/conversaciones/:id/asignar', async (req: Request, res: Response) => {
  try {
    const { asignadoAId } = req.body;
    const conv = await prisma.conversacionWhatsApp.update({
      where: { id: req.params.id },
      data: { asignadoAId: asignadoAId || null },
      include: { asignadoA: { select: { id: true, nombre: true } } }
    });
    res.json(conv);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/conversaciones/:id/cerrar', async (req: Request, res: Response) => {
  try {
    const conv = await prisma.conversacionWhatsApp.update({
      where: { id: req.params.id },
      data: { estado: 'CERRADA' }
    });
    res.json(conv);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/conversaciones/:id/archivar', async (req: Request, res: Response) => {
  try {
    const conv = await prisma.conversacionWhatsApp.update({
      where: { id: req.params.id },
      data: { estado: 'ARCHIVADA' }
    });
    res.json(conv);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/conversaciones', async (req: Request, res: Response) => {
  try {
    const { telefono, nombreContacto, clienteId } = req.body;
    if (!telefono) return res.status(400).json({ error: 'Teléfono requerido' });

    const existing = await prisma.conversacionWhatsApp.findFirst({ where: { telefono } });
    if (existing) return res.json(existing);

    const conv = await prisma.conversacionWhatsApp.create({
      data: { telefono, nombreContacto: nombreContacto || null, clienteId: clienteId || null }
    });
    res.json(conv);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ============ ESTADÍSTICAS ============

router.get('/estadisticas', async (_req: Request, res: Response) => {
  try {
    const [totalConv, activas, cerradas, totalMsgs, enviados, recibidos, plantillas] = await Promise.all([
      prisma.conversacionWhatsApp.count(),
      prisma.conversacionWhatsApp.count({ where: { estado: 'ACTIVA' } }),
      prisma.conversacionWhatsApp.count({ where: { estado: 'CERRADA' } }),
      prisma.mensajeWhatsApp.count(),
      prisma.mensajeWhatsApp.count({ where: { direccion: 'SALIENTE' } }),
      prisma.mensajeWhatsApp.count({ where: { direccion: 'ENTRANTE' } }),
      prisma.plantillaWhatsApp.count({ where: { activo: true } })
    ]);

    const msgsPerDay: any = await prisma.$queryRaw`
      SELECT TO_CHAR("createdAt", 'YYYY-MM-DD') as fecha,
        COUNT(*) FILTER (WHERE direccion = 'SALIENTE') as enviados,
        COUNT(*) FILTER (WHERE direccion = 'ENTRANTE') as recibidos,
        COUNT(*) as total
      FROM mensajes_whatsapp
      GROUP BY TO_CHAR("createdAt", 'YYYY-MM-DD')
      ORDER BY fecha DESC
      LIMIT 30
    `;

    const noLeidos = await prisma.conversacionWhatsApp.aggregate({
      _sum: { noLeidos: true }
    });

    res.json({
      totalConversaciones: totalConv,
      activas,
      cerradas,
      archivadas: totalConv - activas - cerradas,
      totalMensajes: totalMsgs,
      enviados,
      recibidos,
      plantillasActivas: plantillas,
      noLeidos: noLeidos._sum.noLeidos || 0,
      mensajesPorDia: (msgsPerDay as any[]).reverse().map((d: any) => ({
        fecha: d.fecha,
        enviados: Number(d.enviados),
        recibidos: Number(d.recibidos),
        total: Number(d.total)
      }))
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
