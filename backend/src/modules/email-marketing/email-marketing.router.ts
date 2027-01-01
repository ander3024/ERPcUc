// @ts-nocheck
import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';
import nodemailer from 'nodemailer';

const router = Router();

async function getSmtpTransport() {
  const config = await prisma.configEmpresa.findFirst();
  if (!config?.smtpHost) throw new Error('SMTP no configurado. Ve a Configuración > Empresa para configurar el servidor de correo.');
  return nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort || 587,
    secure: (config.smtpPort || 587) === 465,
    auth: { user: config.smtpUser || '', pass: config.smtpPass || '' }
  });
}

async function getSmtpFrom() {
  const config = await prisma.configEmpresa.findFirst();
  return config?.smtpFrom || config?.smtpUser || 'noreply@nexo.es';
}

// GET /email-marketing — listar campañas
router.get('/', async (req: Request, res: Response) => {
  try {
    const { page = '1', limit = '20', estado, tipo } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const where: any = {};
    if (estado) where.estado = estado;
    if (tipo) where.tipo = tipo;

    const [campanias, total] = await Promise.all([
      prisma.campaniaEmail.findMany({
        where, skip, take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: { creador: { select: { id: true, nombre: true } }, _count: { select: { envios: true } } }
      }),
      prisma.campaniaEmail.count({ where })
    ]);
    res.json({ campanias, total, pages: Math.ceil(total / Number(limit)) });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// GET /email-marketing/plantillas — plantillas HTML predefinidas
router.get('/plantillas', async (_req: Request, res: Response) => {
  const plantillas = [
    {
      id: 'newsletter',
      nombre: 'Newsletter',
      descripcion: 'Boletín informativo con secciones',
      html: `<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;">
  <div style="background:#1e40af;color:white;padding:30px;text-align:center;">
    <h1 style="margin:0;font-size:24px;">{{empresa}}</h1>
    <p style="margin:8px 0 0;opacity:0.9;">Boletín Informativo</p>
  </div>
  <div style="padding:30px;background:#ffffff;">
    <h2 style="color:#1e40af;">Título Principal</h2>
    <p style="color:#374151;line-height:1.6;">Escribe aquí el contenido principal de tu newsletter. Puedes incluir noticias, actualizaciones y ofertas.</p>
    <a href="#" style="display:inline-block;background:#1e40af;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;margin:16px 0;">Ver Más</a>
  </div>
  <div style="background:#f3f4f6;padding:20px;text-align:center;color:#6b7280;font-size:12px;">
    <p>© {{anio}} {{empresa}}. Todos los derechos reservados.</p>
  </div>
</div>`
    },
    {
      id: 'promocion',
      nombre: 'Promoción',
      descripcion: 'Campaña promocional con oferta destacada',
      html: `<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;">
  <div style="background:linear-gradient(135deg,#059669,#10b981);color:white;padding:40px;text-align:center;">
    <h1 style="margin:0;font-size:32px;">¡OFERTA ESPECIAL!</h1>
    <p style="font-size:48px;font-weight:bold;margin:16px 0;">-20%</p>
    <p style="font-size:16px;opacity:0.9;">En todos nuestros productos</p>
  </div>
  <div style="padding:30px;background:#ffffff;text-align:center;">
    <p style="color:#374151;line-height:1.6;font-size:16px;">Aprovecha esta oferta exclusiva por tiempo limitado. Usa el código:</p>
    <div style="background:#f0fdf4;border:2px dashed #059669;padding:16px;margin:16px 0;border-radius:8px;">
      <span style="font-size:24px;font-weight:bold;color:#059669;">DESCUENTO20</span>
    </div>
    <a href="#" style="display:inline-block;background:#059669;color:white;padding:14px 32px;border-radius:8px;text-decoration:none;font-size:16px;font-weight:bold;">Comprar Ahora</a>
  </div>
  <div style="background:#f3f4f6;padding:20px;text-align:center;color:#6b7280;font-size:12px;">
    <p>© {{anio}} {{empresa}}</p>
  </div>
</div>`
    },
    {
      id: 'seguimiento',
      nombre: 'Seguimiento',
      descripcion: 'Email de seguimiento post-venta',
      html: `<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;">
  <div style="background:#1e40af;color:white;padding:24px 30px;">
    <h1 style="margin:0;font-size:20px;">{{empresa}}</h1>
  </div>
  <div style="padding:30px;background:#ffffff;">
    <h2 style="color:#111827;">Hola {{cliente}},</h2>
    <p style="color:#374151;line-height:1.6;">Queremos agradecerte tu reciente compra. Tu satisfacción es nuestra prioridad.</p>
    <p style="color:#374151;line-height:1.6;">¿Cómo ha sido tu experiencia? Nos encantaría conocer tu opinión.</p>
    <div style="text-align:center;margin:24px 0;">
      <a href="#" style="display:inline-block;background:#1e40af;color:white;padding:12px 24px;border-radius:6px;text-decoration:none;">Dejar Valoración</a>
    </div>
    <p style="color:#6b7280;font-size:14px;">Si tienes alguna pregunta, no dudes en contactarnos.</p>
  </div>
  <div style="background:#f3f4f6;padding:20px;text-align:center;color:#6b7280;font-size:12px;">
    <p>© {{anio}} {{empresa}}</p>
  </div>
</div>`
    },
    {
      id: 'minimal',
      nombre: 'Minimalista',
      descripcion: 'Diseño limpio y simple',
      html: `<div style="max-width:600px;margin:0 auto;font-family:Arial,sans-serif;padding:40px 30px;">
  <h1 style="color:#111827;font-size:24px;border-bottom:2px solid #e5e7eb;padding-bottom:16px;">Título del Email</h1>
  <p style="color:#374151;line-height:1.8;font-size:15px;">Contenido del mensaje. Escribe aquí lo que quieras comunicar a tus clientes.</p>
  <p style="color:#374151;line-height:1.8;font-size:15px;">Puedes añadir más párrafos según necesites.</p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0;" />
  <p style="color:#9ca3af;font-size:12px;">{{empresa}} — {{anio}}</p>
</div>`
    }
  ];
  res.json(plantillas);
});

// GET /email-marketing/:id — detalle de campaña
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const campania = await prisma.campaniaEmail.findUnique({
      where: { id: req.params.id },
      include: {
        creador: { select: { id: true, nombre: true } },
        envios: {
          include: { cliente: { select: { id: true, nombre: true, email: true } } },
          orderBy: { createdAt: 'desc' },
          take: 100
        },
        _count: { select: { envios: true } }
      }
    });
    if (!campania) return res.status(404).json({ error: 'Campaña no encontrada' });
    res.json(campania);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST /email-marketing — crear campaña
router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const { nombre, asunto, contenidoHtml, tipo, destinatarios, programadaPara } = req.body;
    if (!nombre || !asunto) return res.status(400).json({ error: 'Nombre y asunto son obligatorios' });

    const campania = await prisma.campaniaEmail.create({
      data: {
        nombre,
        asunto,
        contenidoHtml: contenidoHtml || '',
        tipo: tipo || 'MARKETING',
        destinatarios: destinatarios ? JSON.stringify(destinatarios) : null,
        programadaPara: programadaPara ? new Date(programadaPara) : null,
        creadorId: userId
      }
    });
    res.json(campania);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// PUT /email-marketing/:id — actualizar campaña
router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { nombre, asunto, contenidoHtml, tipo, destinatarios, programadaPara, estado } = req.body;
    const data: any = {};
    if (nombre !== undefined) data.nombre = nombre;
    if (asunto !== undefined) data.asunto = asunto;
    if (contenidoHtml !== undefined) data.contenidoHtml = contenidoHtml;
    if (tipo !== undefined) data.tipo = tipo;
    if (destinatarios !== undefined) data.destinatarios = destinatarios ? JSON.stringify(destinatarios) : null;
    if (programadaPara !== undefined) data.programadaPara = programadaPara ? new Date(programadaPara) : null;
    if (estado !== undefined) data.estado = estado;

    const campania = await prisma.campaniaEmail.update({ where: { id: req.params.id }, data });
    res.json(campania);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// DELETE /email-marketing/:id
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    await prisma.envioEmail.deleteMany({ where: { campaniaId: req.params.id } });
    await prisma.campaniaEmail.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST /email-marketing/:id/test — enviar test a un email
router.post('/:id/test', async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'Email requerido' });

    const campania = await prisma.campaniaEmail.findUnique({ where: { id: req.params.id } });
    if (!campania) return res.status(404).json({ error: 'Campaña no encontrada' });

    const transport = await getSmtpTransport();
    const from = await getSmtpFrom();
    await transport.sendMail({
      from,
      to: email,
      subject: `[TEST] ${campania.asunto}`,
      html: campania.contenidoHtml
    });
    res.json({ ok: true, message: `Email de prueba enviado a ${email}` });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// POST /email-marketing/:id/enviar — enviar campaña
router.post('/:id/enviar', async (req: Request, res: Response) => {
  try {
    const campania = await prisma.campaniaEmail.findUnique({ where: { id: req.params.id } });
    if (!campania) return res.status(404).json({ error: 'Campaña no encontrada' });
    if (campania.estado === 'ENVIADA') return res.status(400).json({ error: 'La campaña ya fue enviada' });
    if (campania.estado === 'ENVIANDO') return res.status(400).json({ error: 'La campaña se está enviando' });

    let clientes: any[];
    const filtros = campania.destinatarios ? JSON.parse(campania.destinatarios) : null;

    if (filtros?.clienteIds?.length > 0) {
      clientes = await prisma.cliente.findMany({
        where: { id: { in: filtros.clienteIds }, activo: true, email: { not: null } },
        select: { id: true, nombre: true, email: true }
      });
    } else if (filtros?.etiqueta) {
      clientes = await prisma.cliente.findMany({
        where: { activo: true, email: { not: null }, etiquetas: { contains: filtros.etiqueta } },
        select: { id: true, nombre: true, email: true }
      });
    } else {
      clientes = await prisma.cliente.findMany({
        where: { activo: true, email: { not: null } },
        select: { id: true, nombre: true, email: true }
      });
    }

    if (clientes.length === 0) return res.status(400).json({ error: 'No hay clientes con email para enviar' });

    await prisma.campaniaEmail.update({
      where: { id: req.params.id },
      data: { estado: 'ENVIANDO' }
    });

    const envios = await Promise.all(
      clientes.map(c =>
        prisma.envioEmail.create({
          data: {
            campaniaId: req.params.id,
            clienteId: c.id,
            email: c.email!,
            estado: 'PENDIENTE'
          }
        })
      )
    );

    res.json({ ok: true, totalDestinatarios: clientes.length, message: 'Envío iniciado' });

    // Envío asíncrono en background
    (async () => {
      try {
        const transport = await getSmtpTransport();
        const from = await getSmtpFrom();
        const config = await prisma.configEmpresa.findFirst();
        const empresaNombre = config?.nombre || 'NEXO ERP';
        let enviados = 0;
        let rebotes = 0;

        for (const envio of envios) {
          const cliente = clientes.find(c => c.id === envio.clienteId);
          try {
            let html = campania.contenidoHtml;
            html = html.replace(/\{\{cliente\}\}/g, cliente?.nombre || '');
            html = html.replace(/\{\{empresa\}\}/g, empresaNombre);
            html = html.replace(/\{\{anio\}\}/g, String(new Date().getFullYear()));
            html = html.replace(/\{\{email\}\}/g, envio.email);

            // Tracking pixel
            const trackingPixel = `<img src="${process.env.BASE_URL || 'https://erp.miempresa.com'}/api/email-marketing/tracking/open/${envio.id}" width="1" height="1" style="display:none;" />`;
            html += trackingPixel;

            await transport.sendMail({
              from,
              to: envio.email,
              subject: campania.asunto,
              html
            });

            await prisma.envioEmail.update({
              where: { id: envio.id },
              data: { estado: 'ENVIADO', enviadoAt: new Date() }
            });
            enviados++;
          } catch (err: any) {
            await prisma.envioEmail.update({
              where: { id: envio.id },
              data: { estado: 'ERROR', errorMsg: err.message?.substring(0, 200) }
            });
            rebotes++;
          }
        }

        await prisma.campaniaEmail.update({
          where: { id: campania.id },
          data: {
            estado: 'ENVIADA',
            enviadaAt: new Date(),
            totalEnviados: enviados,
            totalRebotes: rebotes
          }
        });
      } catch (err) {
        console.error('Error en envío masivo:', err);
        await prisma.campaniaEmail.update({
          where: { id: campania.id },
          data: { estado: 'BORRADOR' }
        });
      }
    })();
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// GET /email-marketing/:id/estadisticas
router.get('/:id/estadisticas', async (req: Request, res: Response) => {
  try {
    const campania = await prisma.campaniaEmail.findUnique({ where: { id: req.params.id } });
    if (!campania) return res.status(404).json({ error: 'Campaña no encontrada' });

    const [totalEnvios, enviados, abiertos, clicks, errores] = await Promise.all([
      prisma.envioEmail.count({ where: { campaniaId: req.params.id } }),
      prisma.envioEmail.count({ where: { campaniaId: req.params.id, estado: { in: ['ENVIADO', 'ABIERTO', 'CLICK'] } } }),
      prisma.envioEmail.count({ where: { campaniaId: req.params.id, estado: { in: ['ABIERTO', 'CLICK'] } } }),
      prisma.envioEmail.count({ where: { campaniaId: req.params.id, estado: 'CLICK' } }),
      prisma.envioEmail.count({ where: { campaniaId: req.params.id, estado: 'ERROR' } })
    ]);

    const tasaApertura = enviados > 0 ? Math.round(abiertos / enviados * 1000) / 10 : 0;
    const tasaClick = enviados > 0 ? Math.round(clicks / enviados * 1000) / 10 : 0;
    const tasaRebote = totalEnvios > 0 ? Math.round(errores / totalEnvios * 1000) / 10 : 0;

    const enviosPorHora: any = await prisma.$queryRaw`
      SELECT TO_CHAR("enviadoAt", 'HH24') as hora, COUNT(*) as total
      FROM envios_email
      WHERE "campaniaId" = ${req.params.id} AND "enviadoAt" IS NOT NULL
      GROUP BY TO_CHAR("enviadoAt", 'HH24')
      ORDER BY hora
    `;

    res.json({
      totalEnvios, enviados, abiertos, clicks, errores,
      tasaApertura, tasaClick, tasaRebote,
      enviosPorHora: enviosPorHora.map((e: any) => ({ hora: e.hora, total: Number(e.total) })),
      campania: { nombre: campania.nombre, estado: campania.estado, enviadaAt: campania.enviadaAt }
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// GET /email-marketing/tracking/open/:envioId — pixel de seguimiento
router.get('/tracking/open/:envioId', async (req: Request, res: Response) => {
  try {
    const envio = await prisma.envioEmail.findUnique({ where: { id: req.params.envioId } });
    if (envio && envio.estado === 'ENVIADO') {
      await prisma.envioEmail.update({
        where: { id: req.params.envioId },
        data: { estado: 'ABIERTO', abiertoAt: new Date() }
      });
      await prisma.campaniaEmail.update({
        where: { id: envio.campaniaId },
        data: { totalAbiertos: { increment: 1 } }
      });
    }
  } catch (err) { /* silently fail */ }

  const pixel = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
  res.setHeader('Content-Type', 'image/gif');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.send(pixel);
});

// GET /email-marketing/tracking/click/:envioId — tracking de clicks
router.get('/tracking/click/:envioId', async (req: Request, res: Response) => {
  try {
    const { url } = req.query;
    const envio = await prisma.envioEmail.findUnique({ where: { id: req.params.envioId } });
    if (envio && (envio.estado === 'ENVIADO' || envio.estado === 'ABIERTO')) {
      await prisma.envioEmail.update({
        where: { id: req.params.envioId },
        data: { estado: 'CLICK', clickAt: new Date() }
      });
      await prisma.campaniaEmail.update({
        where: { id: envio.campaniaId },
        data: { totalClicks: { increment: 1 } }
      });
    }
    res.redirect(String(url || '/'));
  } catch (err) {
    res.redirect(String(req.query.url || '/'));
  }
});

// GET /email-marketing/dashboard — estadísticas globales
router.get('/dashboard/global', async (_req: Request, res: Response) => {
  try {
    const [totalCampanias, enviadas, totalEnvios, totalAbiertos, totalClicks, totalRebotes] = await Promise.all([
      prisma.campaniaEmail.count(),
      prisma.campaniaEmail.count({ where: { estado: 'ENVIADA' } }),
      prisma.envioEmail.count(),
      prisma.envioEmail.count({ where: { estado: { in: ['ABIERTO', 'CLICK'] } } }),
      prisma.envioEmail.count({ where: { estado: 'CLICK' } }),
      prisma.envioEmail.count({ where: { estado: 'ERROR' } })
    ]);

    const recientes: any = await prisma.$queryRaw`
      SELECT c.id, c.nombre, c.estado, c."totalEnviados", c."totalAbiertos", c."totalClicks", c."enviadaAt"
      FROM campanias_email c
      WHERE c.estado = 'ENVIADA'
      ORDER BY c."enviadaAt" DESC
      LIMIT 10
    `;

    res.json({
      totalCampanias, enviadas, totalEnvios, totalAbiertos, totalClicks, totalRebotes,
      tasaAperturaGlobal: totalEnvios > 0 ? Math.round(totalAbiertos / totalEnvios * 1000) / 10 : 0,
      tasaClickGlobal: totalEnvios > 0 ? Math.round(totalClicks / totalEnvios * 1000) / 10 : 0,
      recientes
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
