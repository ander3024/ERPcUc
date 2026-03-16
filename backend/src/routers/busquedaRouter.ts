import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

router.get('/', async (req: any, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);

    if (!q || q.length < 2) {
      return res.json({ resultados: [], acciones: getDefaultActions() });
    }

    const contains = { contains: q, mode: 'insensitive' as const };

    const [clientes, facturas, articulos, presupuestos, pedidos, proyectos] = await Promise.all([
      prisma.cliente.findMany({
        where: { OR: [{ nombre: contains }, { email: contains }, { cifNif: contains }] },
        take: 5,
        select: { id: true, nombre: true, cifNif: true, email: true },
      }),
      prisma.factura.findMany({
        where: { numeroCompleto: contains },
        take: 5,
        include: { cliente: { select: { nombre: true } } },
      }),
      prisma.articulo.findMany({
        where: { OR: [{ nombre: contains }, { referencia: contains }] },
        take: 5,
        select: { id: true, nombre: true, referencia: true, precioVenta: true },
      }),
      prisma.presupuesto.findMany({
        where: { numero: contains },
        take: 5,
        include: { cliente: { select: { nombre: true } } },
      }),
      prisma.pedidoVenta.findMany({
        where: { numero: contains },
        take: 3,
        include: { cliente: { select: { nombre: true } } },
      }),
      prisma.proyecto.findMany({
        where: { nombre: contains },
        take: 3,
        select: { id: true, nombre: true, estado: true },
      }),
    ]);

    const resultados: any[] = [];

    clientes.forEach(c => resultados.push({
      tipo: 'cliente', id: c.id, titulo: c.nombre, subtitulo: c.cifNif || c.email || '', url: `/clientes/${c.id}`, icono: 'users'
    }));
    facturas.forEach(f => resultados.push({
      tipo: 'factura', id: f.id, titulo: f.numeroCompleto, subtitulo: `${f.cliente?.nombre || ''} - ${f.total.toFixed(2)}\u20AC`, url: `/ventas/facturas`, icono: 'file-text'
    }));
    articulos.forEach(a => resultados.push({
      tipo: 'articulo', id: a.id, titulo: a.nombre, subtitulo: a.referencia ? `Ref: ${a.referencia}` : `${a.precioVenta?.toFixed(2) || 0}\u20AC`, url: `/almacen`, icono: 'package'
    }));
    presupuestos.forEach(p => resultados.push({
      tipo: 'presupuesto', id: p.id, titulo: p.numero, subtitulo: `${p.cliente?.nombre || ''} - ${p.total.toFixed(2)}\u20AC`, url: `/ventas/presupuestos`, icono: 'file-bar-chart'
    }));
    pedidos.forEach(p => resultados.push({
      tipo: 'pedido', id: p.id, titulo: p.numero, subtitulo: `${p.cliente?.nombre || ''} - ${p.total.toFixed(2)}\u20AC`, url: `/ventas/pedidos`, icono: 'shopping-cart'
    }));
    proyectos.forEach(p => resultados.push({
      tipo: 'proyecto', id: p.id, titulo: p.nombre, subtitulo: p.estado, url: `/proyectos`, icono: 'folder-kanban'
    }));

    const acciones = getSmartActions(q);

    res.json({ resultados, acciones });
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
    acciones.push({ label: `Buscar en clientes`, url: '/clientes', icono: 'search' });
  }
  acciones.push({ label: 'Crear factura', url: '/ventas/nuevo/factura', icono: 'file-text' });
  acciones.push({ label: 'Nuevo presupuesto', url: '/ventas/nuevo/presupuesto', icono: 'file-bar-chart' });

  return acciones;
}

function getDefaultActions() {
  return [
    { label: 'Crear factura', url: '/ventas/nuevo/factura', icono: 'file-text' },
    { label: 'Nuevo presupuesto', url: '/ventas/nuevo/presupuesto', icono: 'file-bar-chart' },
    { label: 'Nuevo cliente', url: '/clientes', icono: 'user-plus' },
  ];
}

export default router;
