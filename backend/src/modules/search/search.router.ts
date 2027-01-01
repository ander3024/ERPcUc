import { Router, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

interface SearchResultItem {
  type: string;
  id: string;
  title: string;
  subtitle: string;
  link: string;
}

router.get('/', async (req: any, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
    const perCategory = Math.min(Math.ceil(limit / 7), 10);

    if (!q || q.length < 2) {
      return res.json({ results: {}, total: 0 });
    }

    const contains = { contains: q, mode: 'insensitive' as const };

    const [
      clientes,
      articulos,
      facturas,
      presupuestos,
      pedidosVenta,
      albaranesVenta,
      proveedores,
    ] = await Promise.all([
      prisma.cliente.findMany({
        where: {
          OR: [
            { nombre: contains },
            { cifNif: contains },
            { email: contains },
          ],
        },
        take: perCategory,
        select: { id: true, nombre: true, cifNif: true, email: true },
        orderBy: { nombre: 'asc' },
      }),
      prisma.articulo.findMany({
        where: {
          OR: [
            { nombre: contains },
            { referencia: contains },
            { codigoBarras: contains },
          ],
        },
        take: perCategory,
        select: { id: true, nombre: true, referencia: true, codigoBarras: true, precioVenta: true },
        orderBy: { nombre: 'asc' },
      }),
      prisma.factura.findMany({
        where: { numeroCompleto: contains },
        take: perCategory,
        select: {
          id: true,
          numeroCompleto: true,
          total: true,
          fecha: true,
          estado: true,
          cliente: { select: { nombre: true } },
        },
        orderBy: { fecha: 'desc' },
      }),
      prisma.presupuesto.findMany({
        where: { numero: contains },
        take: perCategory,
        select: {
          id: true,
          numero: true,
          total: true,
          estado: true,
          cliente: { select: { nombre: true } },
        },
        orderBy: { fecha: 'desc' },
      }),
      prisma.pedidoVenta.findMany({
        where: { numero: contains },
        take: perCategory,
        select: {
          id: true,
          numero: true,
          total: true,
          estado: true,
          cliente: { select: { nombre: true } },
        },
        orderBy: { fecha: 'desc' },
      }),
      prisma.albaranVenta.findMany({
        where: { numero: contains },
        take: perCategory,
        select: {
          id: true,
          numero: true,
          total: true,
          estado: true,
          cliente: { select: { nombre: true } },
        },
        orderBy: { fecha: 'desc' },
      }),
      prisma.proveedor.findMany({
        where: {
          OR: [
            { nombre: contains },
            { cifNif: contains },
          ],
        },
        take: perCategory,
        select: { id: true, nombre: true, cifNif: true, email: true },
        orderBy: { nombre: 'asc' },
      }),
    ]);

    const results: Record<string, SearchResultItem[]> = {};
    let total = 0;

    if (clientes.length > 0) {
      results.clientes = clientes.map(c => ({
        type: 'cliente',
        id: c.id,
        title: c.nombre,
        subtitle: c.cifNif || c.email || '',
        link: `/clientes/${c.id}`,
      }));
      total += clientes.length;
    }

    if (articulos.length > 0) {
      results.articulos = articulos.map(a => ({
        type: 'articulo',
        id: a.id,
        title: a.nombre,
        subtitle: a.referencia ? `Ref: ${a.referencia}` : (a.codigoBarras ? `EAN: ${a.codigoBarras}` : `${(a.precioVenta || 0).toFixed(2)}EUR`),
        link: `/almacen/${a.id}`,
      }));
      total += articulos.length;
    }

    if (facturas.length > 0) {
      results.facturas = facturas.map(f => ({
        type: 'factura',
        id: f.id,
        title: f.numeroCompleto,
        subtitle: `${f.cliente?.nombre || ''} - ${f.total.toFixed(2)}EUR`,
        link: `/ventas/facturas/${f.id}`,
      }));
      total += facturas.length;
    }

    if (presupuestos.length > 0) {
      results.presupuestos = presupuestos.map(p => ({
        type: 'presupuesto',
        id: p.id,
        title: p.numero,
        subtitle: `${p.cliente?.nombre || ''} - ${p.total.toFixed(2)}EUR`,
        link: `/ventas/presupuestos/${p.id}`,
      }));
      total += presupuestos.length;
    }

    if (pedidosVenta.length > 0) {
      results.pedidos_venta = pedidosVenta.map(p => ({
        type: 'pedido_venta',
        id: p.id,
        title: p.numero,
        subtitle: `${p.cliente?.nombre || ''} - ${p.total.toFixed(2)}EUR`,
        link: `/ventas/pedidos/${p.id}`,
      }));
      total += pedidosVenta.length;
    }

    if (albaranesVenta.length > 0) {
      results.albaranes_venta = albaranesVenta.map(a => ({
        type: 'albaran_venta',
        id: a.id,
        title: a.numero,
        subtitle: `${a.cliente?.nombre || ''} - ${a.total.toFixed(2)}EUR`,
        link: `/ventas/albaranes/${a.id}`,
      }));
      total += albaranesVenta.length;
    }

    if (proveedores.length > 0) {
      results.proveedores = proveedores.map(p => ({
        type: 'proveedor',
        id: p.id,
        title: p.nombre,
        subtitle: p.cifNif || p.email || '',
        link: `/compras/proveedores/${p.id}`,
      }));
      total += proveedores.length;
    }

    res.json({ results, total });
  } catch (error) {
    console.error('Error en search:', error);
    res.status(500).json({ error: 'Error en la busqueda global' });
  }
});

export default router;
