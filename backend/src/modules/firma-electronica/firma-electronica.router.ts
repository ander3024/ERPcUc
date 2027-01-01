import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';
import crypto from 'crypto';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const { page = '1', limit = '20', estado } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const where: any = {};
    if (estado) where.estado = estado;

    const [documentos, total] = await Promise.all([
      prisma.documentoFirma.findMany({
        where, skip, take: Number(limit),
        include: {
          creador: { select: { id: true, nombre: true } },
          firmantes: { include: { usuario: { select: { id: true, nombre: true, email: true } } } }
        },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.documentoFirma.count({ where })
    ]);
    res.json({ documentos, total, pages: Math.ceil(total / Number(limit)) });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { titulo, descripcion, contenido, tipo, firmanteIds, fechaExpiracion } = req.body;
    if (!titulo || !firmanteIds?.length) return res.status(400).json({ error: 'Faltan campos requeridos' });

    const hash = crypto.createHash('sha256').update(contenido || titulo).digest('hex');

    const doc = await prisma.documentoFirma.create({
      data: {
        titulo, descripcion, contenido,
        tipo: tipo || 'CONTRATO',
        hashDocumento: hash,
        creadorId: userId,
        fechaExpiracion: fechaExpiracion ? new Date(fechaExpiracion) : null,
        firmantes: {
          create: (firmanteIds as string[]).map((uid, idx) => ({
            usuarioId: uid,
            orden: idx + 1,
            token: crypto.randomBytes(32).toString('hex')
          }))
        }
      },
      include: {
        firmantes: { include: { usuario: { select: { id: true, nombre: true, email: true } } } }
      }
    });
    res.json(doc);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const doc = await prisma.documentoFirma.findUnique({
      where: { id: req.params.id },
      include: {
        creador: { select: { id: true, nombre: true, email: true } },
        firmantes: {
          include: { usuario: { select: { id: true, nombre: true, email: true } } },
          orderBy: { orden: 'asc' }
        }
      }
    });
    if (!doc) return res.status(404).json({ error: 'Documento no encontrado' });
    res.json(doc);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/:id/firmar', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { ip, userAgent } = req.body;

    const firmante = await prisma.firmanteDocumento.findFirst({
      where: { documentoId: req.params.id, usuarioId: userId, estado: { not: 'FIRMADO' } }
    });
    if (!firmante) return res.status(400).json({ error: 'No eres firmante o ya firmaste' });

    const doc = await prisma.documentoFirma.findUnique({ where: { id: req.params.id } });
    if (!doc || doc.estado === 'COMPLETADO' || doc.estado === 'CANCELADO') {
      return res.status(400).json({ error: 'Documento no disponible para firma' });
    }

    const firmaHash = crypto.createHash('sha256')
      .update(`${userId}-${doc.hashDocumento}-${new Date().toISOString()}-${firmante.token}`)
      .digest('hex');

    await prisma.firmanteDocumento.update({
      where: { id: firmante.id },
      data: {
        estado: 'FIRMADO',
        firmadoAt: new Date(),
        firmaHash,
        ipFirma: ip || null,
        userAgentFirma: userAgent || null
      }
    });

    const pendientes = await prisma.firmanteDocumento.count({
      where: { documentoId: req.params.id, estado: { not: 'FIRMADO' } }
    });

    if (pendientes === 0) {
      await prisma.documentoFirma.update({
        where: { id: req.params.id },
        data: { estado: 'COMPLETADO', completadoAt: new Date() }
      });
    } else {
      await prisma.documentoFirma.update({
        where: { id: req.params.id },
        data: { estado: 'EN_PROCESO' }
      });
    }

    res.json({ ok: true, firmado: true, documentoCompleto: pendientes === 0 });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/:id/rechazar', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { motivo } = req.body;

    const firmante = await prisma.firmanteDocumento.findFirst({
      where: { documentoId: req.params.id, usuarioId: userId }
    });
    if (!firmante) return res.status(400).json({ error: 'No eres firmante' });

    await prisma.firmanteDocumento.update({
      where: { id: firmante.id },
      data: { estado: 'RECHAZADO', motivoRechazo: motivo }
    });

    await prisma.documentoFirma.update({
      where: { id: req.params.id },
      data: { estado: 'RECHAZADO' }
    });

    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/:id/cancelar', async (req: Request, res: Response) => {
  try {
    await prisma.documentoFirma.update({
      where: { id: req.params.id },
      data: { estado: 'CANCELADO' }
    });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/:id/auditoria', async (req: Request, res: Response) => {
  try {
    const doc = await prisma.documentoFirma.findUnique({
      where: { id: req.params.id },
      include: {
        creador: { select: { nombre: true, email: true } },
        firmantes: {
          include: { usuario: { select: { nombre: true, email: true } } },
          orderBy: { orden: 'asc' }
        }
      }
    });
    if (!doc) return res.status(404).json({ error: 'No encontrado' });

    const trail = [
      { accion: 'Documento creado', fecha: doc.createdAt, usuario: doc.creador.nombre, detalle: `Hash: ${doc.hashDocumento.substring(0, 16)}...` },
      ...doc.firmantes.map(f => ({
        accion: f.estado === 'FIRMADO' ? 'Firmado' : f.estado === 'RECHAZADO' ? 'Rechazado' : 'Pendiente',
        fecha: f.firmadoAt || null,
        usuario: f.usuario.nombre,
        detalle: f.estado === 'FIRMADO' ? `Firma: ${f.firmaHash?.substring(0, 16)}... | IP: ${f.ipFirma || 'N/A'}` :
                 f.estado === 'RECHAZADO' ? `Motivo: ${f.motivoRechazo || 'Sin especificar'}` : 'Esperando firma'
      })),
      ...(doc.completadoAt ? [{ accion: 'Documento completado', fecha: doc.completadoAt, usuario: 'Sistema', detalle: 'Todas las firmas recibidas' }] : [])
    ];
    res.json(trail);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/pendientes/mias', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const pendientes = await prisma.firmanteDocumento.findMany({
      where: { usuarioId: userId, estado: 'PENDIENTE' },
      include: {
        documento: {
          select: { id: true, titulo: true, tipo: true, createdAt: true, creador: { select: { nombre: true } } }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json(pendientes);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
