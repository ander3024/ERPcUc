// @ts-nocheck
import { Router, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

const TIPOS = ['ventas', 'compras', 'clientes', 'articulos', 'financiero'];

async function ejecutarInforme(tipo: string, filtros: any) {
  const f = filtros || {};

  if (tipo === 'ventas') {
    const where: any = {};
    if (f.fechaDesde) where.fecha = { ...(where.fecha || {}), gte: new Date(f.fechaDesde) };
    if (f.fechaHasta) where.fecha = { ...(where.fecha || {}), lte: new Date(f.fechaHasta) };
    if (f.clienteId) where.clienteId = f.clienteId;
    if (f.estado) where.estado = f.estado;
    if (f.importeMin) where.total = { ...(where.total || {}), gte: Number(f.importeMin) };
    if (f.importeMax) where.total = { ...(where.total || {}), lte: Number(f.importeMax) };

    return prisma.factura.findMany({
      where, take: 500, orderBy: { fecha: 'desc' },
      include: { cliente: { select: { nombre: true, cifNif: true } } },
    });
  }

  if (tipo === 'compras') {
    const where: any = {};
    if (f.fechaDesde) where.fecha = { ...(where.fecha || {}), gte: new Date(f.fechaDesde) };
    if (f.fechaHasta) where.fecha = { ...(where.fecha || {}), lte: new Date(f.fechaHasta) };
    if (f.proveedorId) where.proveedorId = f.proveedorId;
    if (f.estado) where.estado = f.estado;
    if (f.importeMin) where.total = { ...(where.total || {}), gte: Number(f.importeMin) };
    if (f.importeMax) where.total = { ...(where.total || {}), lte: Number(f.importeMax) };

    return prisma.facturaCompra.findMany({
      where, take: 500, orderBy: { fecha: 'desc' },
      include: { proveedor: { select: { nombre: true } } },
    });
  }

  if (tipo === 'clientes') {
    const where: any = {};
    if (f.provincia) where.provincia = { contains: f.provincia, mode: 'insensitive' };
    if (f.ciudad) where.ciudad = { contains: f.ciudad, mode: 'insensitive' };

    const clientes = await prisma.cliente.findMany({
      where, take: 500, orderBy: { nombre: 'asc' },
      include: {
        facturas: { select: { total: true } },
        _count: { select: { facturas: true } },
      },
    });

    return clientes.map((c: any) => ({
      id: c.id, nombre: c.nombre, cifNif: c.cifNif, email: c.email,
      telefono: c.telefono, ciudad: c.ciudad, provincia: c.provincia,
      numFacturas: c._count.facturas,
      totalFacturado: c.facturas.reduce((s: number, f: any) => s + f.total, 0),
    }));
  }

  if (tipo === 'articulos') {
    const where: any = {};
    if (f.familia) where.familiaId = f.familia;
    if (f.stockMin !== undefined) where.stockActual = { ...(where.stockActual || {}), gte: Number(f.stockMin) };
    if (f.stockMax !== undefined) where.stockActual = { ...(where.stockActual || {}), lte: Number(f.stockMax) };

    const articulos = await prisma.articulo.findMany({
      where, take: 500, orderBy: { nombre: 'asc' },
      include: {
        lineasFactura: { select: { cantidad: true, totalLinea: true } },
      },
    });

    return articulos.map((a: any) => ({
      id: a.id, referencia: a.referencia, nombre: a.nombre, familiaId: a.familiaId,
      precioVenta: a.precioVenta, precioCoste: a.precioCoste, stock: a.stockActual,
      unidadesVendidas: a.lineasFactura.reduce((s: number, l: any) => s + l.cantidad, 0),
      totalVendido: a.lineasFactura.reduce((s: number, l: any) => s + l.totalLinea, 0),
    }));
  }

  if (tipo === 'financiero') {
    const where: any = {};
    if (f.fechaDesde) where.fecha = { ...(where.fecha || {}), gte: new Date(f.fechaDesde) };
    if (f.fechaHasta) where.fecha = { ...(where.fecha || {}), lte: new Date(f.fechaHasta) };

    const facturas = await prisma.factura.findMany({ where, orderBy: { fecha: 'asc' } });
    const meses: Record<string, { ingresos: number; iva: number; total: number; count: number }> = {};
    for (const fv of facturas) {
      const key = `${fv.fecha.getFullYear()}-${String(fv.fecha.getMonth() + 1).padStart(2, '0')}`;
      if (!meses[key]) meses[key] = { ingresos: 0, iva: 0, total: 0, count: 0 };
      meses[key].ingresos += fv.baseImponible;
      meses[key].iva += fv.totalIva;
      meses[key].total += fv.total;
      meses[key].count++;
    }
    return Object.entries(meses).map(([mes, d]) => ({ mes, ...d })).sort((a, b) => b.mes.localeCompare(a.mes));
  }

  return [];
}

router.get('/tipos', async (_req: any, res: Response) => {
  res.json([
    { tipo: 'ventas', label: 'Ventas', filtros: ['fechaDesde', 'fechaHasta', 'clienteId', 'estado', 'importeMin', 'importeMax'] },
    { tipo: 'compras', label: 'Compras', filtros: ['fechaDesde', 'fechaHasta', 'proveedorId', 'estado', 'importeMin', 'importeMax'] },
    { tipo: 'clientes', label: 'Clientes', filtros: ['provincia', 'ciudad'] },
    { tipo: 'articulos', label: 'Artículos', filtros: ['familia', 'stockMin', 'stockMax'] },
    { tipo: 'financiero', label: 'Financiero', filtros: ['fechaDesde', 'fechaHasta'] },
  ]);
});

router.get('/', async (req: any, res: Response) => {
  try {
    const userId = req.user?.id;
    const informes = await prisma.informePersonalizado.findMany({
      where: { OR: [{ creadorId: userId }, { compartido: true }] },
      orderBy: { updatedAt: 'desc' },
    });
    res.json(informes);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req: any, res: Response) => {
  try {
    const { nombre, tipo, filtros, columnas, ordenPor, agrupacion, compartido } = req.body;
    if (!TIPOS.includes(tipo)) return res.status(400).json({ error: 'Tipo no válido' });
    const informe = await prisma.informePersonalizado.create({
      data: { nombre, tipo, filtros, columnas, ordenPor, agrupacion, compartido: compartido || false, creadorId: req.user.id },
    });
    res.json(informe);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/:id', async (req: any, res: Response) => {
  try {
    const informe = await prisma.informePersonalizado.findUnique({ where: { id: req.params.id } });
    if (!informe) return res.status(404).json({ error: 'No encontrado' });
    res.json(informe);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', async (req: any, res: Response) => {
  try {
    const { nombre, tipo, filtros, columnas, ordenPor, agrupacion, compartido } = req.body;
    const informe = await prisma.informePersonalizado.update({
      where: { id: req.params.id },
      data: { nombre, tipo, filtros, columnas, ordenPor, agrupacion, compartido },
    });
    res.json(informe);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async (req: any, res: Response) => {
  try {
    await prisma.informePersonalizado.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/:id/ejecutar', async (req: any, res: Response) => {
  try {
    const informe = await prisma.informePersonalizado.findUnique({ where: { id: req.params.id } });
    if (!informe) return res.status(404).json({ error: 'No encontrado' });
    const datos = await ejecutarInforme(informe.tipo, informe.filtros);
    const columnas = datos.length > 0 ? Object.keys(datos[0]) : [];
    res.json({ columnas, datos, total: datos.length });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/preview', async (req: any, res: Response) => {
  try {
    const { tipo, filtros } = req.body;
    if (!TIPOS.includes(tipo)) return res.status(400).json({ error: 'Tipo no válido' });
    const datos = await ejecutarInforme(tipo, filtros);
    const columnas = datos.length > 0 ? Object.keys(datos[0]) : [];
    res.json({ columnas, datos, total: datos.length });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
