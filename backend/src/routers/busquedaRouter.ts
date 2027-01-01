import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

router.get('/', async (req: any, res: Response) => {
  try {
    const start = Date.now();
    const q = (req.query.q as string || '').trim();
    const limit = Math.min(parseInt(req.query.limit as string) || 5, 10);

    if (!q || q.length < 2) {
      return res.json({ resultados: [], acciones: getDefaultActions(), total: 0, tiempo: 0 });
    }

    const contains = { contains: q, mode: 'insensitive' as const };

    const [clientes, articulos, facturas, presupuestos, pedidos, albaranes, proveedores, facturasCompra, proyectos] = await Promise.all([
      prisma.cliente.findMany({
        where: { OR: [{ nombre: contains }, { email: contains }, { cifNif: contains }, { telefono: contains }] },
        take: limit,
        select: { id: true, nombre: true, cifNif: true, email: true, telefono: true },
        orderBy: { nombre: 'asc' },
      }),
      prisma.articulo.findMany({
        where: { OR: [{ nombre: contains }, { referencia: contains }, { codigoBarras: contains }] },
        take: limit,
        select: { id: true, nombre: true, referencia: true, precioVenta: true, codigoBarras: true },
        orderBy: { nombre: 'asc' },
      }),
      prisma.factura.findMany({
        where: { OR: [{ numeroCompleto: contains }, { cliente: { nombre: contains } }] },
        take: limit,
        include: { cliente: { select: { nombre: true } } },
        orderBy: { fecha: 'desc' },
      }),
      prisma.presupuesto.findMany({
        where: { OR: [{ numero: contains }, { cliente: { nombre: contains } }] },
        take: limit,
        include: { cliente: { select: { nombre: true } } },
        orderBy: { fecha: 'desc' },
      }),
      prisma.pedidoVenta.findMany({
        where: { OR: [{ numero: contains }, { cliente: { nombre: contains } }] },
        take: limit,
        include: { cliente: { select: { nombre: true } } },
        orderBy: { fecha: 'desc' },
      }),
      prisma.albaranVenta.findMany({
        where: { OR: [{ numero: contains }, { cliente: { nombre: contains } }] },
        take: limit,
        include: { cliente: { select: { nombre: true } } },
        orderBy: { fecha: 'desc' },
      }),
      prisma.proveedor.findMany({
        where: { OR: [{ nombre: contains }, { cifNif: contains }] },
        take: limit,
        select: { id: true, nombre: true, cifNif: true, email: true },
        orderBy: { nombre: 'asc' },
      }),
      prisma.facturaCompra.findMany({
        where: { OR: [{ numeroProveedor: contains }] },
        take: limit,
        select: { id: true, numeroProveedor: true, total: true, estado: true, proveedorId: true },
        orderBy: { fecha: 'desc' },
      }),
      prisma.proyecto.findMany({
        where: { nombre: contains },
        take: 3,
        select: { id: true, nombre: true, estado: true },
      }),
    ]);

    const fmt = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    const resultados: any[] = [];

    clientes.forEach(c => resultados.push({
      tipo: 'cliente', id: c.id, titulo: c.nombre,
      subtitulo: [c.cifNif, c.email, c.telefono].filter(Boolean).join(' · '),
      url: `/clientes/${c.id}`, icono: 'users',
    }));
    articulos.forEach(a => resultados.push({
      tipo: 'articulo', id: a.id, titulo: a.nombre,
      subtitulo: [a.referencia && `Ref: ${a.referencia}`, a.precioVenta && `${fmt(a.precioVenta)}€`].filter(Boolean).join(' · '),
      url: `/almacen/articulos/${a.id}`, icono: 'package',
    }));
    facturas.forEach(f => resultados.push({
      tipo: 'factura', id: f.id, titulo: f.numeroCompleto,
      subtitulo: `${f.cliente?.nombre || ''} · ${fmt(f.total)}€ · ${f.estado}`,
      url: `/facturas/${f.id}`, icono: 'file-text',
    }));
    presupuestos.forEach(p => resultados.push({
      tipo: 'presupuesto', id: p.id, titulo: p.numero,
      subtitulo: `${p.cliente?.nombre || ''} · ${fmt(p.total)}€ · ${p.estado}`,
      url: `/ventas/presupuestos`, icono: 'file-bar-chart',
    }));
    pedidos.forEach(p => resultados.push({
      tipo: 'pedido', id: p.id, titulo: p.numero,
      subtitulo: `${p.cliente?.nombre || ''} · ${fmt(p.total)}€ · ${p.estado}`,
      url: `/ventas/pedidos`, icono: 'shopping-cart',
    }));
    albaranes.forEach(a => resultados.push({
      tipo: 'albaran', id: a.id, titulo: a.numero,
      subtitulo: `${a.cliente?.nombre || ''} · ${fmt(a.total)}€ · ${a.estado}`,
      url: `/ventas/albaranes`, icono: 'truck',
    }));
    proveedores.forEach(p => resultados.push({
      tipo: 'proveedor', id: p.id, titulo: p.nombre,
      subtitulo: [p.cifNif, p.email].filter(Boolean).join(' · '),
      url: `/compras/proveedores/${p.id}`, icono: 'building',
    }));
    facturasCompra.forEach(f => resultados.push({
      tipo: 'factura_compra', id: f.id, titulo: f.numeroProveedor,
      subtitulo: `${fmt(f.total)}€ · ${f.estado}`,
      url: `/compras/facturas`, icono: 'receipt',
    }));
    proyectos.forEach(p => resultados.push({
      tipo: 'proyecto', id: p.id, titulo: p.nombre,
      subtitulo: p.estado, url: `/proyectos`, icono: 'folder-kanban',
    }));

    const acciones = getSmartActions(q);
    const tiempo = Date.now() - start;

    res.json({ resultados, acciones, total: resultados.length, tiempo });
  } catch (error) {
    console.error('Error en busqueda:', error);
    res.status(500).json({ error: 'Error en la busqueda' });
  }
});

function getSmartActions(q: string) {
  const acciones: any[] = [];
  if (/^[A-Z]{1,3}[\-\/]?\d+/.test(q) || /factura/i.test(q)) {
    acciones.push({ label: `Ver factura ${q}`, url: '/ventas/facturas', icono: 'file-text' });
  }
  if (/^[A-Z]/.test(q) && q.length > 2 && !/^\d+$/.test(q)) {
    acciones.push({ label: `Crear cliente "${q}"`, url: '/clientes', icono: 'user-plus' });
  }
  acciones.push({ label: 'Crear factura', url: '/ventas/nuevo/factura', icono: 'file-plus' });
  acciones.push({ label: 'Nuevo presupuesto', url: '/ventas/nuevo/presupuesto', icono: 'file-bar-chart' });
  acciones.push({ label: 'Nuevo cliente', url: '/clientes', icono: 'user-plus' });
  return acciones;
}

function getDefaultActions() {
  return [
    { label: 'Crear factura', url: '/ventas/nuevo/factura', icono: 'file-plus' },
    { label: 'Nuevo presupuesto', url: '/ventas/nuevo/presupuesto', icono: 'file-bar-chart' },
    { label: 'Nuevo cliente', url: '/clientes', icono: 'user-plus' },
    { label: 'Ver dashboard', url: '/dashboard', icono: 'layout-dashboard' },
    { label: 'Buscar artículos', url: '/almacen', icono: 'package' },
  ];
}

export default router;
