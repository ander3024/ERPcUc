import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';

const prisma = new PrismaClient();
const router = Router();

// POST /portal/login — login con NIF + PIN
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { cifNif, pin } = req.body;
    if (!cifNif || !pin) return res.status(400).json({ error: 'NIF/CIF y PIN requeridos' });

    const cliente = await prisma.cliente.findFirst({
      where: {
        cifNif: { equals: cifNif.toUpperCase().trim(), mode: 'insensitive' },
        portalActivo: true,
        activo: true,
      },
    });

    if (!cliente) return res.status(401).json({ error: 'Credenciales incorrectas' });
    if (!cliente.portalPin || cliente.portalPin !== pin.trim()) {
      return res.status(401).json({ error: 'Credenciales incorrectas' });
    }

    if (!cliente.portalToken) {
      const token = crypto.randomBytes(32).toString('hex');
      await prisma.cliente.update({ where: { id: cliente.id }, data: { portalToken: token } });
      return res.json({ token, nombre: cliente.nombre });
    }

    res.json({ token: cliente.portalToken, nombre: cliente.nombre });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Middleware: validar token de portal
async function resolveCliente(req: Request, res: Response, next: any) {
  const { token } = req.params;
  if (!token) return res.status(400).json({ error: 'Token requerido' });
  const cliente = await prisma.cliente.findUnique({ where: { portalToken: token } });
  if (!cliente || !cliente.activo) return res.status(404).json({ error: 'Portal no encontrado' });
  (req as any).portalCliente = cliente;
  next();
}

// GET /portal/:token — datos del cliente
router.get('/:token', resolveCliente, async (req: Request, res: Response) => {
  const cliente = (req as any).portalCliente;
  res.json({
    nombre: cliente.nombre,
    cifNif: cliente.cifNif,
    email: cliente.email,
  });
});

// GET /portal/:token/facturas
router.get('/:token/facturas', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const facturas = await prisma.factura.findMany({
      where: { clienteId: cliente.id },
      orderBy: { fecha: 'desc' },
      select: {
        id: true, numeroCompleto: true, fecha: true, fechaVencimiento: true,
        baseImponible: true, totalIva: true, total: true, estado: true,
        cobros: { select: { importe: true, estado: true } },
      },
    });
    res.json(facturas.map(f => {
      const cobrado = f.cobros.filter(c => c.estado === 'PAGADO').reduce((s, c) => s + Number(c.importe), 0);
      return { ...f, cobrado, pendiente: Number(f.total) - cobrado, cobros: undefined };
    }));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /portal/:token/cobros
router.get('/:token/cobros', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const cobros = await prisma.cobro.findMany({
      where: { clienteId: cliente.id },
      orderBy: { fecha: 'desc' },
      select: {
        id: true, importe: true, fecha: true, formaPago: true, estado: true,
        factura: { select: { numeroCompleto: true } },
      },
    });
    res.json(cobros);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /portal/:token/presupuestos
router.get('/:token/presupuestos', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const presupuestos = await prisma.presupuesto.findMany({
      where: { clienteId: cliente.id, estado: { in: ['ENVIADO', 'BORRADOR'] } },
      orderBy: { fecha: 'desc' },
      select: {
        id: true, numero: true, fecha: true, fechaValidez: true,
        baseImponible: true, totalIva: true, total: true, estado: true,
      },
    });
    res.json(presupuestos);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /portal/:token/presupuestos/:id/aceptar
router.post('/:token/presupuestos/:id/aceptar', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const presupuesto = await prisma.presupuesto.findUnique({ where: { id: req.params.id } });
    if (!presupuesto || presupuesto.clienteId !== cliente.id) {
      return res.status(404).json({ error: 'Presupuesto no encontrado' });
    }
    if (presupuesto.estado === 'ACEPTADO') {
      return res.status(400).json({ error: 'El presupuesto ya fue aceptado' });
    }
    await prisma.presupuesto.update({
      where: { id: req.params.id },
      data: { estado: 'ACEPTADO' },
    });
    res.json({ ok: true, message: 'Presupuesto aceptado correctamente' });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /portal/:token/facturas/:id/pdf
router.get('/:token/facturas/:id/pdf', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const factura = await prisma.factura.findUnique({ where: { id: req.params.id } });
    if (!factura || factura.clienteId !== cliente.id) return res.status(404).json({ error: 'Factura no encontrada' });
    const { generarFacturaPDF } = await import('../facturas/pdf.generator');
    const buffer = await generarFacturaPDF(req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="factura-${factura.numeroCompleto}.pdf"`);
    res.send(buffer);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /portal/:token/albaranes
router.get('/:token/albaranes', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const albaranes = await prisma.albaranVenta.findMany({
      where: { clienteId: cliente.id },
      orderBy: { fecha: 'desc' },
      select: { id: true, numero: true, fecha: true, baseImponible: true, totalIva: true, total: true, estado: true },
    });
    res.json(albaranes);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /portal/:token/cuenta — account summary
router.get('/:token/cuenta', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const facturas = await prisma.factura.findMany({
      where: { clienteId: cliente.id },
      include: { cobros: { select: { importe: true, estado: true } } },
    });
    let totalFacturado = 0, totalCobrado = 0, facturasCount = 0;
    for (const f of facturas) {
      totalFacturado += Number(f.total);
      totalCobrado += f.cobros.filter(c => c.estado === 'PAGADO').reduce((s, c) => s + Number(c.importe), 0);
      facturasCount++;
    }
    const ultimoCobro = await prisma.cobro.findFirst({
      where: { clienteId: cliente.id, estado: 'PAGADO' },
      orderBy: { fecha: 'desc' },
      select: { fecha: true, importe: true },
    });
    res.json({
      nombre: cliente.nombre, cifNif: cliente.cifNif, email: cliente.email,
      totalFacturado: Math.round(totalFacturado * 100) / 100,
      totalCobrado: Math.round(totalCobrado * 100) / 100,
      saldoPendiente: Math.round((totalFacturado - totalCobrado) * 100) / 100,
      facturasCount,
      ultimoCobro,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /portal/:token/soporte — create support ticket
router.post('/:token/soporte', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const { asunto, descripcion, prioridad } = req.body;
    if (!asunto) return res.status(400).json({ error: 'Asunto requerido' });
    const count = await prisma.incidencia.count();
    const admin = await prisma.usuario.findFirst({ where: { rol: 'SUPERADMIN', activo: true } });
    const incidencia = await prisma.incidencia.create({
      data: {
        numero: `INC-PORTAL-${String(count + 1).padStart(5, '0')}`,
        clienteId: cliente.id,
        asunto,
        descripcion: descripcion || '',
        prioridad: prioridad || 'MEDIA',
        creadoPorId: admin?.id || '',
      },
    });
    res.status(201).json(incidencia);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /portal/:token/soporte — list support tickets
router.get('/:token/soporte', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const incidencias = await prisma.incidencia.findMany({
      where: { clienteId: cliente.id },
      orderBy: { createdAt: 'desc' },
      select: { id: true, numero: true, asunto: true, estado: true, prioridad: true, createdAt: true },
    });
    res.json(incidencias);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── CATALOGO B2B ──

// GET /portal/:token/catalogo - list articulos for sale
router.get('/:token/catalogo', resolveCliente, async (req: Request, res: Response) => {
  try {
    const articulos = await prisma.articulo.findMany({
      where: { seVende: true, activo: true },
      select: {
        id: true,
        referencia: true,
        nombre: true,
        descripcion: true,
        precioVenta: true,
        stockActual: true,
        imagen: true,
      },
      orderBy: { nombre: 'asc' },
    });
    res.json(articulos);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /portal/:token/pedido - create PedidoVenta from portal
router.post('/:token/pedido', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const { lineas } = req.body;

    if (!lineas || !Array.isArray(lineas) || lineas.length === 0) {
      return res.status(400).json({ error: 'Se requieren lineas de pedido' });
    }

    // Auto-generate numero
    const count = await prisma.pedidoVenta.count();
    const numero = `PV-PORTAL-${String(count + 1).padStart(6, '0')}`;

    // Build line items and calculate totals
    let baseImponible = 0;
    let totalIva = 0;

    const lineasData = [];
    for (let i = 0; i < lineas.length; i++) {
      const { articuloId, cantidad } = lineas[i];
      const articulo = await prisma.articulo.findUnique({ where: { id: articuloId } });
      if (!articulo) return res.status(400).json({ error: `Articulo ${articuloId} no encontrado` });

      const precioUnitario = articulo.precioVenta;
      const tipoIva = articulo.tipoIva;
      const baseLinea = precioUnitario * cantidad;
      const ivaLinea = baseLinea * (tipoIva / 100);
      const totalLinea = baseLinea + ivaLinea;

      baseImponible += baseLinea;
      totalIva += ivaLinea;

      lineasData.push({
        articuloId,
        orden: i + 1,
        referencia: articulo.referencia,
        descripcion: articulo.nombre,
        cantidad,
        precioUnitario,
        tipoIva,
        baseLinea,
        ivaLinea,
        totalLinea,
      });
    }

    const total = baseImponible + totalIva;

    const pedido = await prisma.pedidoVenta.create({
      data: {
        numero,
        clienteId: cliente.id,
        creadorId: cliente.id, // portal-created
        estado: 'PENDIENTE',
        baseImponible,
        totalIva,
        total,
        nombreCliente: cliente.nombre,
        cifNif: cliente.cifNif,
        lineas: {
          create: lineasData,
        },
      },
      include: { lineas: true },
    });

    res.status(201).json(pedido);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /portal/:token/pedidos - list PedidoVenta for the client
router.get('/:token/pedidos', resolveCliente, async (req: Request, res: Response) => {
  try {
    const cliente = (req as any).portalCliente;
    const pedidos = await prisma.pedidoVenta.findMany({
      where: { clienteId: cliente.id },
      orderBy: { fecha: 'desc' },
      include: { lineas: true },
    });
    res.json(pedidos);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── FIRMA DIGITAL ──

// GET /portal/firmar/:firmaToken — datos del presupuesto para firmar
router.get('/firmar/:firmaToken', async (req: Request, res: Response) => {
  try {
    const presupuesto = await prisma.presupuesto.findUnique({
      where: { firmaToken: req.params.firmaToken },
      include: {
        cliente: { select: { nombre: true, cifNif: true } },
        lineas: { orderBy: { orden: 'asc' } },
      },
    });
    if (!presupuesto) return res.status(404).json({ error: 'Presupuesto no encontrado' });
    res.json({
      id: presupuesto.id,
      numero: presupuesto.numero,
      fecha: presupuesto.fecha,
      fechaValidez: presupuesto.fechaValidez,
      cliente: presupuesto.cliente,
      lineas: presupuesto.lineas,
      baseImponible: presupuesto.baseImponible,
      totalIva: presupuesto.totalIva,
      total: presupuesto.total,
      estado: presupuesto.estado,
      firmaNombre: presupuesto.firmaNombre,
      firmaFecha: presupuesto.firmaFecha,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /portal/firmar/:firmaToken — firmar y aceptar presupuesto
router.post('/firmar/:firmaToken', async (req: Request, res: Response) => {
  try {
    const presupuesto = await prisma.presupuesto.findUnique({
      where: { firmaToken: req.params.firmaToken },
    });
    if (!presupuesto) return res.status(404).json({ error: 'Presupuesto no encontrado' });
    if (presupuesto.estado === 'ACEPTADO') return res.status(400).json({ error: 'Ya firmado' });

    const { nombre } = req.body;
    if (!nombre) return res.status(400).json({ error: 'Nombre del firmante requerido' });

    const ip = req.headers['x-forwarded-for']?.toString().split(',')[0] || req.socket.remoteAddress || '';
    await prisma.presupuesto.update({
      where: { id: presupuesto.id },
      data: {
        estado: 'ACEPTADO',
        firmaNombre: nombre,
        firmaFecha: new Date(),
        firmaIP: ip,
      },
    });
    res.json({ ok: true, message: 'Presupuesto firmado y aceptado correctamente' });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /portal/generar-token/:clienteId — genera/regenera token (requiere auth, se monta en otro sitio)
export async function generarTokenPortal(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const { pin } = req.body || {};
    const token = crypto.randomBytes(32).toString('hex');
    const portalPin = pin || String(Math.floor(1000 + Math.random() * 9000));
    await prisma.cliente.update({
      where: { id },
      data: { portalToken: token, portalPin, portalActivo: true },
    });
    res.json({ token, pin: portalPin, url: `/portal/${token}` });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
}

// POST /portal/presupuestos/:id/generar-firma — genera firma token (requiere auth, se monta en otro sitio)
export async function generarFirmaToken(req: Request, res: Response) {
  try {
    const { id } = req.params;
    const firmaToken = crypto.randomBytes(32).toString('hex');
    await prisma.presupuesto.update({ where: { id }, data: { firmaToken } });
    const url = `/firmar/${firmaToken}`;
    res.json({ firmaToken, url });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
}

export default router;
