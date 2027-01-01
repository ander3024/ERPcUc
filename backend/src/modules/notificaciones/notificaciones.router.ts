import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { generarDigest, enviarDigest } from './digest.service';

const prisma = new PrismaClient();
const router = Router();

// ============================================
// NOTIFICACIONES PERSISTENTES (nuevas rutas)
// ============================================

// GET /persistentes - list Notificacion model entries for the user
router.get('/persistentes', async (req: any, res: Response) => {
  try {
    const where: any = { usuarioId: req.user.id };
    if (req.query.leida !== undefined) {
      where.leida = req.query.leida === 'true';
    }
    const notificaciones = await prisma.notificacion.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    res.json(notificaciones);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /no-leidas - count of unread Notificacion for user
router.get('/no-leidas', async (req: any, res: Response) => {
  try {
    const count = await prisma.notificacion.count({
      where: { usuarioId: req.user.id, leida: false },
    });
    res.json({ count });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /leer-todas - mark all Notificacion for user as leida=true
router.put('/leer-todas', async (req: any, res: Response) => {
  try {
    await prisma.notificacion.updateMany({
      where: { usuarioId: req.user.id, leida: false },
      data: { leida: true },
    });
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST / - create new Notificacion
router.post('/', async (req: any, res: Response) => {
  try {
    const { tipo, titulo, mensaje, enlace, usuarioId } = req.body;
    const notificacion = await prisma.notificacion.create({
      data: { tipo, titulo, mensaje, enlace, usuarioId },
    });
    res.status(201).json(notificacion);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /:id/leer - mark Notificacion as leida=true
router.put('/:id/leer', async (req: any, res: Response) => {
  try {
    const notificacion = await prisma.notificacion.update({
      where: { id: req.params.id },
      data: { leida: true },
    });
    res.json(notificacion);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ============================================
// GET /notificaciones/busqueda - Busqueda global
// ============================================
router.get('/busqueda', async (req: any, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();

    if (q.length < 2) {
      return res.json({ clientes: [], articulos: [], facturas: [], proveedores: [], presupuestos: [], empleados: [], total: 0 });
    }

    const [clientes, articulos, facturas, proveedores, presupuestos, empleados] = await Promise.all([
      // Clientes
      prisma.cliente.findMany({
        where: {
          activo: true,
          OR: [
            { nombre: { contains: q, mode: 'insensitive' } },
            { cifNif: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, nombre: true, cifNif: true },
        take: 5,
      }),

      // Articulos
      prisma.articulo.findMany({
        where: {
          activo: true,
          OR: [
            { nombre: { contains: q, mode: 'insensitive' } },
            { referencia: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, nombre: true, referencia: true },
        take: 5,
      }),

      // Facturas
      prisma.factura.findMany({
        where: {
          OR: [
            { numeroCompleto: { contains: q, mode: 'insensitive' } },
            { cliente: { nombre: { contains: q, mode: 'insensitive' } } },
          ],
        },
        include: { cliente: { select: { nombre: true } } },
        take: 5,
      }).catch(() => []),

      // Proveedores
      prisma.proveedor.findMany({
        where: {
          activo: true,
          nombre: { contains: q, mode: 'insensitive' },
        },
        select: { id: true, nombre: true },
        take: 5,
      }),

      // Presupuestos
      prisma.presupuesto.findMany({
        where: {
          OR: [
            { numero: { contains: q, mode: 'insensitive' } },
            { cliente: { nombre: { contains: q, mode: 'insensitive' } } },
          ],
        },
        include: { cliente: { select: { nombre: true } } },
        take: 5,
      }).catch(() => []),

      // Empleados
      prisma.empleado.findMany({
        where: {
          OR: [
            { nombre: { contains: q, mode: 'insensitive' } },
            { apellidos: { contains: q, mode: 'insensitive' } },
            { nif: { contains: q, mode: 'insensitive' } },
          ],
        },
        select: { id: true, nombre: true, apellidos: true, nif: true },
        take: 5,
      }).catch(() => []),
    ]);

    const clientesResult = clientes.map(c => ({
      id: c.id,
      nombre: c.nombre,
      cifNif: c.cifNif,
      tipo: 'cliente' as const,
      link: `/clientes/${c.id}`,
    }));

    const articulosResult = articulos.map(a => ({
      id: a.id,
      nombre: a.nombre,
      referencia: a.referencia,
      tipo: 'articulo' as const,
      link: `/almacen/articulos/${a.id}`,
    }));

    const facturasResult = (facturas as any[]).map(f => ({
      id: f.id,
      numero: f.numeroCompleto,
      clienteNombre: f.cliente?.nombre,
      total: f.total,
      tipo: 'factura' as const,
      link: `/facturas/${f.id}`,
    }));

    const proveedoresResult = proveedores.map(p => ({
      id: p.id,
      nombre: p.nombre,
      tipo: 'proveedor' as const,
      link: '/compras/proveedores',
    }));

    const presupuestosResult = (presupuestos as any[]).map(p => ({
      id: p.id,
      numero: p.numero,
      clienteNombre: p.cliente?.nombre,
      total: p.total,
      tipo: 'presupuesto' as const,
      link: `/ventas/presupuestos`,
    }));

    const empleadosResult = (empleados as any[]).map(e => ({
      id: e.id,
      nombre: `${e.nombre} ${e.apellidos}`,
      nif: e.nif,
      tipo: 'empleado' as const,
      link: `/rrhh`,
    }));

    const total =
      clientesResult.length +
      articulosResult.length +
      facturasResult.length +
      proveedoresResult.length +
      presupuestosResult.length +
      empleadosResult.length;

    res.json({
      clientes: clientesResult,
      articulos: articulosResult,
      facturas: facturasResult,
      proveedores: proveedoresResult,
      presupuestos: presupuestosResult,
      empleados: empleadosResult,
      total,
    });
  } catch (error) {
    console.error('Error en busqueda global:', error);
    res.status(500).json({ error: 'Error en busqueda' });
  }
});

// ============================================
// GET /notificaciones - Notificaciones dinamicas
// ============================================
router.get('/', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);
    const finHoy = new Date(hoy);
    finHoy.setHours(23, 59, 59, 999);

    const en5dias = new Date(hoy);
    en5dias.setDate(en5dias.getDate() + 5);

    const [facturasVencidas, facturasCompraPorVencer, stockBajo, recurrentesPendientes, cobrosDelDia] =
      await Promise.all([
        // 1. Facturas vencidas
        prisma.factura.findMany({
          where: {
            OR: [
              { estado: 'VENCIDA' },
              {
                estado: 'EMITIDA',
                fechaVencimiento: { lt: hoy },
              },
            ],
          },
          include: { cliente: { select: { nombre: true } } },
          orderBy: { fechaVencimiento: 'asc' },
          take: 50,
        }),

        // 2. Facturas compra proximas a vencer (5 dias)
        prisma.facturaCompra.findMany({
          where: {
            estado: { not: 'COBRADA' },
            fechaVencimiento: { gte: hoy, lte: en5dias },
          },
          include: { proveedor: { select: { nombre: true } } },
          orderBy: { fechaVencimiento: 'asc' },
          take: 50,
        }),

        // 3. Stock bajo minimos
        prisma.articulo.findMany({
          where: {
            controlStock: true,
            activo: true,
            stockActual: { lt: prisma.articulo.fields.stockMinimo } as any,
          },
          select: {
            id: true,
            referencia: true,
            nombre: true,
            stockActual: true,
            stockMinimo: true,
          },
          take: 50,
        }).catch(async () => {
          // Fallback: fetch all and filter in JS if raw field comparison not supported
          const articulos = await prisma.articulo.findMany({
            where: { controlStock: true, activo: true },
            select: {
              id: true,
              referencia: true,
              nombre: true,
              stockActual: true,
              stockMinimo: true,
            },
          });
          return articulos.filter(a => a.stockActual < a.stockMinimo).slice(0, 50);
        }),

        // 4. Recurrentes pendientes
        prisma.facturaRecurrente.findMany({
          where: { activa: true, proximaEmision: { lte: hoy } },
          include: { cliente: { select: { nombre: true } } },
          take: 50,
        }).catch(() => []),

        // 5. Cobros del dia
        prisma.cobro.findMany({
          where: {
            fecha: { gte: hoy, lte: finHoy },
          },
          include: {
            factura: { select: { numeroCompleto: true } },
            cliente: { select: { nombre: true } },
          },
          take: 50,
        }),
      ]);

    type NotificacionDinamica = {
      id: string;
      tipo: string;
      severity: 'alta' | 'media' | 'info';
      mensaje: string;
      link: string;
    };

    const notificaciones: NotificacionDinamica[] = [];

    // Facturas vencidas -> severity alta
    for (const f of facturasVencidas) {
      const pendiente = f.total - f.totalPagado;
      notificaciones.push({
        id: f.id,
        tipo: 'factura_vencida',
        severity: 'alta',
        mensaje: `Factura ${f.numeroCompleto} vencida - ${f.cliente.nombre} - ${pendiente.toFixed(2)}\u20AC`,
        link: '/ventas/facturas',
      });
    }

    // Facturas compra proximas a vencer -> severity media
    for (const fc of facturasCompraPorVencer) {
      const dias = Math.ceil(
        (new Date(fc.fechaVencimiento!).getTime() - hoy.getTime()) / (1000 * 60 * 60 * 24)
      );
      notificaciones.push({
        id: fc.id,
        tipo: 'pago_proximo',
        severity: 'media',
        mensaje: `Pago a ${fc.proveedor.nombre} vence en ${dias} dias - ${fc.total.toFixed(2)}\u20AC`,
        link: '/compras/facturas',
      });
    }

    // Stock bajo minimos -> severity media
    for (const a of stockBajo) {
      notificaciones.push({
        id: a.id,
        tipo: 'stock_bajo',
        severity: 'media',
        mensaje: `Stock bajo: ${a.nombre} (${a.referencia}) - ${a.stockActual}/${a.stockMinimo} uds`,
        link: '/almacen/articulos',
      });
    }

    // Recurrentes pendientes -> severity media
    for (const r of (recurrentesPendientes as any[])) {
      notificaciones.push({
        id: r.id,
        tipo: 'recurrente_pendiente',
        severity: 'media',
        mensaje: `Factura recurrente pendiente: ${r.nombre} - ${r.cliente?.nombre}`,
        link: '/ventas/recurrentes',
      });
    }

    // Cobros del dia -> severity info
    for (const c of cobrosDelDia) {
      notificaciones.push({
        id: c.id,
        tipo: 'cobro_dia',
        severity: 'info',
        mensaje: `Cobro ${c.importe.toFixed(2)}\u20AC - Factura ${c.factura.numeroCompleto} - ${c.cliente.nombre}`,
        link: '/ventas/cobros',
      });
    }

    // Ordenar por severidad: alta > media > info
    const severityOrder = { alta: 0, media: 1, info: 2 };
    notificaciones.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

    const resumen = {
      total: notificaciones.length,
      alta: notificaciones.filter(n => n.severity === 'alta').length,
      media: notificaciones.filter(n => n.severity === 'media').length,
      info: notificaciones.filter(n => n.severity === 'info').length,
    };

    res.json({ notificaciones, resumen });
  } catch (error) {
    console.error('Error obteniendo notificaciones:', error);
    res.status(500).json({ error: 'Error obteniendo notificaciones' });
  }
});

// GET /notificaciones/digest/preview — Preview daily digest data
router.get('/digest/preview', async (_req: Request, res: Response) => {
  try {
    const data = await generarDigest();
    res.json(data);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /notificaciones/digest/enviar — Send daily digest email
router.post('/digest/enviar', async (req: Request, res: Response) => {
  try {
    const { destinatarios } = req.body;
    if (!destinatarios?.length) return res.status(400).json({ error: 'Destinatarios requeridos' });
    const result = await enviarDigest(destinatarios);
    res.json(result);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
