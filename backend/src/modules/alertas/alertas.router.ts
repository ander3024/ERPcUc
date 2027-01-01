import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

// ─── PREDEFINED RULE TEMPLATES ─────────────────────────────
const REGLAS_PREDEFINIDAS = [
  {
    nombre: 'Facturas vencidas sin cobrar',
    descripcion: 'Alerta cuando hay facturas con fecha de vencimiento pasada y no cobradas',
    tipo: 'VENCIMIENTO',
    condicion: JSON.stringify({ entidad: 'factura', campo: 'vencimiento', operador: 'menor_que', valor: 0 }),
    prioridad: 'ALTA',
    accion: 'NOTIFICACION',
  },
  {
    nombre: 'Stock bajo mínimo',
    descripcion: 'Alerta cuando el stock actual de un artículo está por debajo del mínimo configurado',
    tipo: 'STOCK',
    condicion: JSON.stringify({ entidad: 'articulo', campo: 'stock', operador: 'menor_que', valor: 'minimo' }),
    prioridad: 'ALTA',
    accion: 'NOTIFICACION',
  },
  {
    nombre: 'Cobros pendientes > 60 días',
    descripcion: 'Facturas con importe pendiente de cobro durante más de 60 días',
    tipo: 'COBRO',
    condicion: JSON.stringify({ entidad: 'factura', campo: 'diasPendiente', operador: 'mayor_que', valor: 60, importeMinimo: 0 }),
    prioridad: 'CRITICA',
    accion: 'AMBAS',
  },
  {
    nombre: 'Cobros pendientes > 30 días',
    descripcion: 'Facturas con importe pendiente de cobro durante más de 30 días',
    tipo: 'COBRO',
    condicion: JSON.stringify({ entidad: 'factura', campo: 'diasPendiente', operador: 'mayor_que', valor: 30, importeMinimo: 0 }),
    prioridad: 'MEDIA',
    accion: 'NOTIFICACION',
  },
  {
    nombre: 'Presupuestos sin respuesta > 15 días',
    descripcion: 'Presupuestos en estado BORRADOR o ENVIADO con más de 15 días de antigüedad',
    tipo: 'PRESUPUESTO',
    condicion: JSON.stringify({ entidad: 'presupuesto', campo: 'diasSinRespuesta', operador: 'mayor_que', valor: 15 }),
    prioridad: 'MEDIA',
    accion: 'NOTIFICACION',
  },
  {
    nombre: 'Presupuestos sin respuesta > 30 días',
    descripcion: 'Presupuestos en estado BORRADOR o ENVIADO con más de 30 días de antigüedad',
    tipo: 'PRESUPUESTO',
    condicion: JSON.stringify({ entidad: 'presupuesto', campo: 'diasSinRespuesta', operador: 'mayor_que', valor: 30 }),
    prioridad: 'ALTA',
    accion: 'AMBAS',
  },
];

// ─── RULE EVALUATION ENGINE ────────────────────────────────
async function evaluarRegla(regla: any): Promise<{ titulo: string; mensaje: string; entidad?: string; entidadId?: string }[]> {
  const condicion = JSON.parse(regla.condicion || '{}');
  const alertas: { titulo: string; mensaje: string; entidad?: string; entidadId?: string }[] = [];

  switch (regla.tipo) {
    case 'VENCIMIENTO': {
      const facturas: any[] = await prisma.$queryRaw`
        SELECT id, "numeroCompleto", "nombreCliente", total, "totalPagado",
               "fechaVencimiento", fecha
        FROM facturas
        WHERE estado NOT IN ('COBRADA', 'ANULADA')
          AND "fechaVencimiento" IS NOT NULL
          AND "fechaVencimiento" < NOW()
          AND (total - "totalPagado") > 0
      `;
      for (const f of facturas) {
        const dias = Math.floor((Date.now() - new Date(f.fechaVencimiento).getTime()) / 86400000);
        const pendiente = Number(f.total) - Number(f.totalPagado);
        alertas.push({
          titulo: `Factura ${f.numeroCompleto} vencida hace ${dias} días`,
          mensaje: `Cliente: ${f.nombreCliente || 'N/A'}. Pendiente: ${pendiente.toFixed(2)}€. Vencida desde ${new Date(f.fechaVencimiento).toLocaleDateString('es-ES')}`,
          entidad: 'FACTURA',
          entidadId: f.id,
        });
      }
      break;
    }

    case 'STOCK': {
      const articulos: any[] = await prisma.$queryRaw`
        SELECT id, referencia, nombre, "stockActual", "stockMinimo"
        FROM articulos
        WHERE activo = true
          AND "controlStock" = true
          AND "stockMinimo" > 0
          AND "stockActual" < "stockMinimo"
      `;
      for (const a of articulos) {
        alertas.push({
          titulo: `Stock bajo: ${a.referencia} - ${a.nombre}`,
          mensaje: `Stock actual: ${a.stockActual} | Mínimo: ${a.stockMinimo}. Faltan ${a.stockMinimo - a.stockActual} unidades.`,
          entidad: 'ARTICULO',
          entidadId: a.id,
        });
      }
      break;
    }

    case 'COBRO': {
      const diasUmbral = condicion.valor || 30;
      const importeMin = condicion.importeMinimo || 0;
      const facturas: any[] = await prisma.$queryRaw`
        SELECT id, "numeroCompleto", "nombreCliente", total, "totalPagado", fecha
        FROM facturas
        WHERE estado NOT IN ('COBRADA', 'ANULADA')
          AND (total - "totalPagado") > ${importeMin}
          AND fecha < NOW() - INTERVAL '1 day' * ${diasUmbral}
      `;
      for (const f of facturas) {
        const dias = Math.floor((Date.now() - new Date(f.fecha).getTime()) / 86400000);
        const pendiente = Number(f.total) - Number(f.totalPagado);
        alertas.push({
          titulo: `Cobro pendiente ${dias}d: ${f.numeroCompleto}`,
          mensaje: `Cliente: ${f.nombreCliente || 'N/A'}. Pendiente: ${pendiente.toFixed(2)}€ desde hace ${dias} días.`,
          entidad: 'FACTURA',
          entidadId: f.id,
        });
      }
      break;
    }

    case 'PRESUPUESTO': {
      const diasUmbral = condicion.valor || 15;
      const presupuestos: any[] = await prisma.$queryRaw`
        SELECT p.id, p.numero, p.total, p.fecha, c.nombre as "clienteNombre"
        FROM presupuestos p
        LEFT JOIN clientes c ON c.id = p."clienteId"
        WHERE p.estado IN ('BORRADOR', 'ENVIADO')
          AND p.fecha < NOW() - INTERVAL '1 day' * ${diasUmbral}
      `;
      for (const p of presupuestos) {
        const dias = Math.floor((Date.now() - new Date(p.fecha).getTime()) / 86400000);
        alertas.push({
          titulo: `Presupuesto ${p.numero} sin respuesta (${dias}d)`,
          mensaje: `Cliente: ${p.clienteNombre || 'N/A'}. Total: ${Number(p.total).toFixed(2)}€. Sin respuesta desde hace ${dias} días.`,
          entidad: 'PRESUPUESTO',
          entidadId: p.id,
        });
      }
      break;
    }
  }

  return alertas;
}

// ─── ROUTES: ALERT RULES ──────────────────────────────────

router.get('/reglas/predefinidas', (_req: Request, res: Response) => {
  res.json(REGLAS_PREDEFINIDAS);
});

router.get('/reglas', async (_req: Request, res: Response) => {
  try {
    const reglas = await prisma.reglaAlerta.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { alertasGeneradas: true } } },
    });
    res.json(reglas);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/reglas', async (req: Request, res: Response) => {
  try {
    const { nombre, descripcion, tipo, condicion, accion, destinatarios, prioridad } = req.body;
    const regla = await prisma.reglaAlerta.create({
      data: {
        nombre,
        descripcion,
        tipo,
        condicion: typeof condicion === 'string' ? condicion : JSON.stringify(condicion),
        accion: accion || 'NOTIFICACION',
        destinatarios: destinatarios ? JSON.stringify(destinatarios) : null,
        prioridad: prioridad || 'MEDIA',
      },
    });
    res.json(regla);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/reglas/:id', async (req: Request, res: Response) => {
  try {
    const { nombre, descripcion, tipo, condicion, accion, destinatarios, prioridad, activa } = req.body;
    const data: any = {};
    if (nombre !== undefined) data.nombre = nombre;
    if (descripcion !== undefined) data.descripcion = descripcion;
    if (tipo !== undefined) data.tipo = tipo;
    if (condicion !== undefined) data.condicion = typeof condicion === 'string' ? condicion : JSON.stringify(condicion);
    if (accion !== undefined) data.accion = accion;
    if (destinatarios !== undefined) data.destinatarios = destinatarios ? JSON.stringify(destinatarios) : null;
    if (prioridad !== undefined) data.prioridad = prioridad;
    if (activa !== undefined) data.activa = activa;

    const regla = await prisma.reglaAlerta.update({ where: { id: req.params.id }, data });
    res.json(regla);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/reglas/:id', async (req: Request, res: Response) => {
  try {
    await prisma.alertaGenerada.deleteMany({ where: { reglaId: req.params.id } });
    await prisma.reglaAlerta.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/reglas/:id/ejecutar', async (req: Request, res: Response) => {
  try {
    const regla = await prisma.reglaAlerta.findUnique({ where: { id: req.params.id } });
    if (!regla) return res.status(404).json({ error: 'Regla no encontrada' });

    const resultados = await evaluarRegla(regla);

    const creadas = await Promise.all(
      resultados.map((r) =>
        prisma.alertaGenerada.create({
          data: {
            reglaId: regla.id,
            titulo: r.titulo,
            mensaje: r.mensaje,
            prioridad: regla.prioridad,
            entidad: r.entidad,
            entidadId: r.entidadId,
          },
        })
      )
    );

    await prisma.reglaAlerta.update({
      where: { id: regla.id },
      data: { ultimaEjecucion: new Date(), vecesDisparada: { increment: 1 } },
    });

    res.json({ regla: regla.nombre, alertasGeneradas: creadas.length });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ROUTES: GENERATED ALERTS ─────────────────────────────

router.get('/resumen', async (_req: Request, res: Response) => {
  try {
    const [totalAlertas, noLeidas, criticas, porPrioridad, porTipo, reglasActivas] = await Promise.all([
      prisma.alertaGenerada.count(),
      prisma.alertaGenerada.count({ where: { leida: false } }),
      prisma.alertaGenerada.count({ where: { prioridad: 'CRITICA', resuelta: false } }),
      prisma.$queryRaw`
        SELECT prioridad, COUNT(*) as total, COUNT(CASE WHEN resuelta = false THEN 1 END) as sin_resolver
        FROM alertas_generadas GROUP BY prioridad
      ` as any,
      prisma.$queryRaw`
        SELECT r.tipo, COUNT(a.id) as total
        FROM alertas_generadas a JOIN reglas_alerta r ON r.id = a."reglaId"
        GROUP BY r.tipo
      ` as any,
      prisma.reglaAlerta.count({ where: { activa: true } }),
    ]);

    res.json({
      totalAlertas,
      noLeidas,
      criticasSinResolver: criticas,
      reglasActivas,
      porPrioridad: porPrioridad.map((p: any) => ({ prioridad: p.prioridad, total: Number(p.total), sinResolver: Number(p.sin_resolver) })),
      porTipo: porTipo.map((t: any) => ({ tipo: t.tipo, total: Number(t.total) })),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const { page = '1', limit = '25', prioridad, leida, resuelta, desde, hasta } = req.query;
    const skip = (Number(page) - 1) * Number(limit);
    const where: any = {};
    if (prioridad) where.prioridad = prioridad;
    if (leida !== undefined) where.leida = leida === 'true';
    if (resuelta !== undefined) where.resuelta = resuelta === 'true';
    if (desde || hasta) {
      where.createdAt = {};
      if (desde) where.createdAt.gte = new Date(desde as string);
      if (hasta) where.createdAt.lte = new Date(hasta as string);
    }

    const [alertas, total] = await Promise.all([
      prisma.alertaGenerada.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: { createdAt: 'desc' },
        include: { regla: { select: { nombre: true, tipo: true } } },
      }),
      prisma.alertaGenerada.count({ where }),
    ]);

    res.json({ alertas, total, pages: Math.ceil(total / Number(limit)) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/leer', async (req: Request, res: Response) => {
  try {
    await prisma.alertaGenerada.update({ where: { id: req.params.id }, data: { leida: true } });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/resolver', async (req: Request, res: Response) => {
  try {
    await prisma.alertaGenerada.update({ where: { id: req.params.id }, data: { resuelta: true, leida: true } });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/leer-todas', async (_req: Request, res: Response) => {
  try {
    const result = await prisma.alertaGenerada.updateMany({ where: { leida: false }, data: { leida: true } });
    res.json({ marcadas: result.count });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/evaluar-todas', async (_req: Request, res: Response) => {
  try {
    const reglas = await prisma.reglaAlerta.findMany({ where: { activa: true } });
    let totalGeneradas = 0;

    for (const regla of reglas) {
      const resultados = await evaluarRegla(regla);
      if (resultados.length > 0) {
        await prisma.alertaGenerada.createMany({
          data: resultados.map((r) => ({
            reglaId: regla.id,
            titulo: r.titulo,
            mensaje: r.mensaje,
            prioridad: regla.prioridad,
            entidad: r.entidad,
            entidadId: r.entidadId,
          })),
        });
        totalGeneradas += resultados.length;
      }
      await prisma.reglaAlerta.update({
        where: { id: regla.id },
        data: { ultimaEjecucion: new Date(), vecesDisparada: { increment: 1 } },
      });
    }

    res.json({ reglasEvaluadas: reglas.length, alertasGeneradas: totalGeneradas });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
