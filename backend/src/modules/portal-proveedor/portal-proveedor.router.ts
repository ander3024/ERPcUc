import { Router, Request, Response, NextFunction } from 'express';
import { prisma } from '../../config/database';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';

const router = Router();

// ─── PUBLIC: Login ───────────────────────────────────────────
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email y contraseña requeridos' });

    const acceso = await prisma.portalProveedor.findFirst({
      where: { email: email.toLowerCase().trim(), activo: true },
      include: { proveedor: { select: { id: true, nombre: true, cifNif: true } } },
    });
    if (!acceso) return res.status(401).json({ error: 'Credenciales incorrectas' });

    const valid = await bcrypt.compare(password, acceso.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Credenciales incorrectas' });

    const token = acceso.token || crypto.randomBytes(32).toString('hex');
    await prisma.portalProveedor.update({
      where: { id: acceso.id },
      data: { token, ultimoAcceso: new Date() },
    });

    res.json({ token, nombre: acceso.proveedor.nombre, proveedorId: acceso.proveedor.id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Middleware: resolver proveedor desde token ──────────────
async function resolveProveedor(req: Request, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return res.status(401).json({ error: 'Token requerido' });
  const token = auth.slice(7);

  const acceso = await prisma.portalProveedor.findUnique({
    where: { token },
    include: { proveedor: true },
  });
  if (!acceso || !acceso.activo) return res.status(401).json({ error: 'Token inválido' });

  (req as any).proveedor = acceso.proveedor;
  (req as any).portalAcceso = acceso;
  next();
}

// ─── SUPPLIER: Dashboard ─────────────────────────────────────
router.get('/dashboard', resolveProveedor, async (req: Request, res: Response) => {
  try {
    const prov = (req as any).proveedor;

    const [pedidosPendientes, facturasTotal, facturasPendientes, ultimoPago] = await Promise.all([
      prisma.pedidoCompra.count({ where: { proveedorId: prov.id, estado: { in: ['BORRADOR', 'ENVIADO', 'PARCIALMENTE_RECIBIDO'] as any } } }),
      prisma.facturaCompra.aggregate({ where: { proveedorId: prov.id, estado: { not: 'ANULADA' as any } }, _sum: { total: true }, _count: true }),
      prisma.facturaCompra.aggregate({ where: { proveedorId: prov.id, estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA'] as any } }, _sum: { total: true }, _count: true }),
      prisma.pago.findFirst({ where: { proveedorId: prov.id }, orderBy: { fecha: 'desc' }, select: { importe: true, fecha: true } }),
    ]);

    res.json({
      proveedor: { nombre: prov.nombre, cifNif: prov.cifNif, email: prov.email },
      pedidosPendientes,
      totalFacturado: facturasTotal._sum.total || 0,
      numFacturas: facturasTotal._count,
      pendientePago: facturasPendientes._sum.total || 0,
      numFacturasPendientes: facturasPendientes._count,
      ultimoPago: ultimoPago ? { importe: ultimoPago.importe, fecha: ultimoPago.fecha } : null,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── SUPPLIER: Pedidos de compra ─────────────────────────────
router.get('/pedidos', resolveProveedor, async (req: Request, res: Response) => {
  try {
    const prov = (req as any).proveedor;
    const pedidos = await prisma.pedidoCompra.findMany({
      where: { proveedorId: prov.id },
      orderBy: { fecha: 'desc' },
      take: 50,
      select: { id: true, numero: true, fecha: true, total: true, estado: true, observaciones: true },
    });
    res.json(pedidos);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── SUPPLIER: Facturas de compra ────────────────────────────
router.get('/facturas', resolveProveedor, async (req: Request, res: Response) => {
  try {
    const prov = (req as any).proveedor;
    const facturas = await prisma.facturaCompra.findMany({
      where: { proveedorId: prov.id },
      orderBy: { fecha: 'desc' },
      take: 50,
      select: {
        id: true, numeroProveedor: true, fecha: true, fechaVencimiento: true,
        baseImponible: true, totalIva: true, total: true, estado: true,
      },
    });
    res.json(facturas);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── SUPPLIER: Pagos ─────────────────────────────────────────
router.get('/pagos', resolveProveedor, async (req: Request, res: Response) => {
  try {
    const prov = (req as any).proveedor;
    const pagos = await prisma.pago.findMany({
      where: { proveedorId: prov.id },
      orderBy: { fecha: 'desc' },
      take: 50,
      select: {
        id: true, importe: true, fecha: true, formaPago: true, referencia: true,
        factura: { select: { numeroProveedor: true } },
      },
    });
    res.json(pagos);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── SUPPLIER: Perfil ────────────────────────────────────────
router.get('/perfil', resolveProveedor, async (req: Request, res: Response) => {
  try {
    const prov = (req as any).proveedor;
    res.json({
      nombre: prov.nombre,
      cifNif: prov.cifNif,
      email: prov.email,
      telefono: prov.telefono,
      direccion: prov.direccion,
      ciudad: prov.ciudad,
      provincia: prov.provincia,
      codigoPostal: prov.codigoPostal,
      pais: prov.pais,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── ADMIN: Crear acceso para proveedor ──────────────────────
router.post('/crear-acceso', async (req: Request, res: Response) => {
  try {
    const { proveedorId, email, password } = req.body;
    if (!proveedorId || !email || !password) {
      return res.status(400).json({ error: 'proveedorId, email y password requeridos' });
    }

    const proveedor = await prisma.proveedor.findUnique({ where: { id: proveedorId } });
    if (!proveedor) return res.status(404).json({ error: 'Proveedor no encontrado' });

    const existing = await prisma.portalProveedor.findUnique({ where: { proveedorId } });
    if (existing) return res.status(400).json({ error: 'Este proveedor ya tiene acceso al portal' });

    const passwordHash = await bcrypt.hash(password, 10);
    const acceso = await prisma.portalProveedor.create({
      data: { proveedorId, email: email.toLowerCase().trim(), passwordHash },
      include: { proveedor: { select: { nombre: true } } },
    });
    res.json({ id: acceso.id, email: acceso.email, proveedor: acceso.proveedor.nombre });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── ADMIN: Listar accesos ───────────────────────────────────
router.get('/accesos', async (req: Request, res: Response) => {
  try {
    const accesos = await prisma.portalProveedor.findMany({
      orderBy: { createdAt: 'desc' },
      include: { proveedor: { select: { id: true, nombre: true, cifNif: true } } },
    });
    res.json(accesos.map(a => ({
      id: a.id, email: a.email, activo: a.activo, ultimoAcceso: a.ultimoAcceso,
      proveedor: a.proveedor, createdAt: a.createdAt,
    })));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── ADMIN: Toggle activo ────────────────────────────────────
router.patch('/accesos/:id/toggle', async (req: Request, res: Response) => {
  try {
    const acceso = await prisma.portalProveedor.findUnique({ where: { id: req.params.id } });
    if (!acceso) return res.status(404).json({ error: 'Acceso no encontrado' });
    const updated = await prisma.portalProveedor.update({
      where: { id: req.params.id },
      data: { activo: !acceso.activo },
    });
    res.json({ id: updated.id, activo: updated.activo });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── ADMIN: Eliminar acceso ──────────────────────────────────
router.delete('/accesos/:id', async (req: Request, res: Response) => {
  try {
    await prisma.portalProveedor.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
