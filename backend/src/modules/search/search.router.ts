import { Router, Response } from 'express';
import { prisma } from '../../config/database';
import { AuthRequest } from '../../middleware/auth';

const router = Router();

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 50);
    if (!q || q.length < 2) return res.json({ resultados: [] });

    const [clientes, articulos, facturas, presupuestos, pedidos, albaranes, proveedores] = await Promise.all([
      prisma.cliente.findMany({
        where: { OR: [
          { nombre: { contains: q, mode: 'insensitive' } },
          { cifNif: { contains: q, mode: 'insensitive' } },
          { email: { contains: q, mode: 'insensitive' } },
        ]},
        select: { id: true, nombre: true, cifNif: true, email: true },
        take: limit,
      }),
      prisma.articulo.findMany({
        where: { OR: [
          { nombre: { contains: q, mode: 'insensitive' } },
          { referencia: { contains: q, mode: 'insensitive' } },
          { codigoBarras: { contains: q, mode: 'insensitive' } },
        ]},
        select: { id: true, nombre: true, referencia: true, pvp: true },
        take: limit,
      }),
      prisma.factura.findMany({
        where: { OR: [
          { numeroCompleto: { contains: q, mode: 'insensitive' } },
          { nombreCliente: { contains: q, mode: 'insensitive' } },
        ]},
        select: { id: true, numeroCompleto: true, nombreCliente: true, total: true, estado: true },
        take: limit,
      }),
      prisma.presupuesto.findMany({
        where: { OR: [
          { numeroCompleto: { contains: q, mode: 'insensitive' } },
        ]},
        select: { id: true, numeroCompleto: true, total: true, estado: true },
        take: limit,
      }),
      prisma.pedidoVenta.findMany({
        where: { OR: [
          { numero: { contains: q, mode: 'insensitive' } },
        ]},
        select: { id: true, numero: true, total: true, estado: true },
        take: limit,
      }),
      prisma.albaranVenta.findMany({
        where: { OR: [
          { numero: { contains: q, mode: 'insensitive' } },
        ]},
        select: { id: true, numero: true, total: true },
        take: limit,
      }),
      prisma.proveedor.findMany({
        where: { OR: [
          { nombre: { contains: q, mode: 'insensitive' } },
          { cifNif: { contains: q, mode: 'insensitive' } },
        ]},
        select: { id: true, nombre: true, cifNif: true },
        take: limit,
      }),
    ]);

    const resultados = [
      ...clientes.map(c => ({ tipo: 'cliente', id: c.id, titulo: c.nombre, subtitulo: c.cifNif || c.email || '', link: `/clientes/${c.id}` })),
      ...articulos.map(a => ({ tipo: 'articulo', id: a.id, titulo: a.nombre, subtitulo: `${a.referencia} — ${a.pvp}€`, link: `/almacen/articulos/${a.id}` })),
      ...facturas.map(f => ({ tipo: 'factura', id: f.id, titulo: f.numeroCompleto, subtitulo: `${f.nombreCliente} — ${f.total}€ (${f.estado})`, link: `/ventas/facturas` })),
      ...presupuestos.map(p => ({ tipo: 'presupuesto', id: p.id, titulo: p.numeroCompleto, subtitulo: `${p.total}€ (${p.estado})`, link: `/ventas/presupuestos` })),
      ...pedidos.map(p => ({ tipo: 'pedido', id: p.id, titulo: p.numero, subtitulo: `${p.total}€ (${p.estado})`, link: `/ventas/pedidos` })),
      ...albaranes.map(a => ({ tipo: 'albaran', id: a.id, titulo: a.numero, subtitulo: `${a.total}€`, link: `/ventas/albaranes` })),
      ...proveedores.map(p => ({ tipo: 'proveedor', id: p.id, titulo: p.nombre, subtitulo: p.cifNif || '', link: `/compras/proveedores` })),
    ];

    res.json({ resultados: resultados.slice(0, limit) });
  } catch (error) {
    res.status(500).json({ error: 'Error en búsqueda' });
  }
});

export default router;
