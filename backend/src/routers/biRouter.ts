import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

const METRICAS = [
  { id: 'ventas_total', nombre: 'Ventas totales', descripcion: 'Suma de facturas emitidas', categoria: 'ventas', tipo: 'moneda' },
  { id: 'ventas_count', nombre: 'Numero de facturas', categoria: 'ventas', tipo: 'numero' },
  { id: 'cobros_total', nombre: 'Cobros totales', categoria: 'tesoreria', tipo: 'moneda' },
  { id: 'clientes_nuevos', nombre: 'Clientes nuevos', categoria: 'clientes', tipo: 'numero' },
  { id: 'ticket_medio', nombre: 'Ticket medio', categoria: 'ventas', tipo: 'moneda' },
  { id: 'pedidos_count', nombre: 'Numero de pedidos', categoria: 'ventas', tipo: 'numero' },
  { id: 'gastos_total', nombre: 'Gastos totales', categoria: 'compras', tipo: 'moneda' },
];

const DIMENSIONES = [
  { id: 'mes', nombre: 'Por mes' },
  { id: 'trimestre', nombre: 'Por trimestre' },
  { id: 'cliente', nombre: 'Por cliente (top 10)' },
  { id: 'forma_pago', nombre: 'Por forma de pago' },
];

router.get('/metricas', (req: any, res: Response) => {
  res.json(METRICAS);
});

router.get('/dimensiones', (req: any, res: Response) => {
  res.json(DIMENSIONES);
});

router.post('/ejecutar', async (req: any, res: Response) => {
  try {
    const { metrica, dimension, fechaInicio, fechaFin } = req.body;

    const where: any = {};
    if (fechaInicio) where.fecha = { ...where.fecha, gte: new Date(fechaInicio) };
    if (fechaFin) where.fecha = { ...where.fecha, lte: new Date(fechaFin) };

    let labels: string[] = [];
    let datos: number[] = [];
    let total = 0, promedio = 0, max = 0, min = 0;

    if (metrica === 'ventas_total' || metrica === 'ventas_count' || metrica === 'ticket_medio') {
      where.estado = { not: 'ANULADA' };

      if (dimension === 'mes') {
        const facturas = await prisma.factura.findMany({ where, select: { fecha: true, total: true } });
        const byMonth: Record<string, number[]> = {};
        facturas.forEach(f => {
          const key = f.fecha.toISOString().slice(0, 7);
          if (!byMonth[key]) byMonth[key] = [];
          byMonth[key].push(f.total);
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        if (metrica === 'ventas_total') datos = sorted.map(([, vals]) => vals.reduce((s, v) => s + v, 0));
        else if (metrica === 'ventas_count') datos = sorted.map(([, vals]) => vals.length);
        else datos = sorted.map(([, vals]) => vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : 0);
      } else if (dimension === 'cliente') {
        const facturas = await prisma.factura.findMany({
          where,
          select: { total: true, cliente: { select: { nombre: true } } },
        });
        const byClient: Record<string, number> = {};
        facturas.forEach(f => {
          const name = f.cliente?.nombre || 'N/A';
          byClient[name] = (byClient[name] || 0) + (metrica === 'ventas_count' ? 1 : f.total);
        });
        const sorted = Object.entries(byClient).sort(([, a], [, b]) => b - a).slice(0, 10);
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        // Default: all facturas
        const facturas = await prisma.factura.findMany({ where, select: { total: true } });
        labels = ['Total'];
        datos = [metrica === 'ventas_count' ? facturas.length : facturas.reduce((s, f) => s + f.total, 0)];
      }
    } else if (metrica === 'clientes_nuevos') {
      const clienteWhere: any = {};
      if (fechaInicio) clienteWhere.createdAt = { gte: new Date(fechaInicio) };
      if (fechaFin) clienteWhere.createdAt = { ...clienteWhere.createdAt, lte: new Date(fechaFin) };

      if (dimension === 'mes') {
        const clientes = await prisma.cliente.findMany({ where: clienteWhere, select: { createdAt: true } });
        const byMonth: Record<string, number> = {};
        clientes.forEach(c => {
          const key = c.createdAt.toISOString().slice(0, 7);
          byMonth[key] = (byMonth[key] || 0) + 1;
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        const count = await prisma.cliente.count({ where: clienteWhere });
        labels = ['Total'];
        datos = [count];
      }
    } else if (metrica === 'cobros_total') {
      const cobrosWhere: any = {};
      if (fechaInicio) cobrosWhere.fecha = { gte: new Date(fechaInicio) };
      if (fechaFin) cobrosWhere.fecha = { ...cobrosWhere.fecha, lte: new Date(fechaFin) };

      const cobros = await prisma.cobro.findMany({
        where: cobrosWhere,
        select: { fecha: true, importe: true },
      });
      if (dimension === 'mes') {
        const byMonth: Record<string, number> = {};
        cobros.forEach(c => {
          const key = c.fecha.toISOString().slice(0, 7);
          byMonth[key] = (byMonth[key] || 0) + c.importe;
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        labels = ['Total'];
        datos = [cobros.reduce((s, c) => s + c.importe, 0)];
      }
    } else if (metrica === 'pedidos_count') {
      if (dimension === 'mes') {
        const pedidos = await prisma.pedidoVenta.findMany({ where, select: { fecha: true } });
        const byMonth: Record<string, number> = {};
        pedidos.forEach(p => {
          const key = p.fecha.toISOString().slice(0, 7);
          byMonth[key] = (byMonth[key] || 0) + 1;
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        const count = await prisma.pedidoVenta.count({ where });
        labels = ['Total'];
        datos = [count];
      }
    } else if (metrica === 'gastos_total') {
      const comprasWhere: any = {};
      if (fechaInicio) comprasWhere.fecha = { gte: new Date(fechaInicio) };
      if (fechaFin) comprasWhere.fecha = { ...comprasWhere.fecha, lte: new Date(fechaFin) };

      const compras = await prisma.facturaCompra.findMany({
        where: comprasWhere,
        select: { fecha: true, total: true },
      });
      if (dimension === 'mes') {
        const byMonth: Record<string, number> = {};
        compras.forEach(c => {
          const key = c.fecha.toISOString().slice(0, 7);
          byMonth[key] = (byMonth[key] || 0) + c.total;
        });
        const sorted = Object.entries(byMonth).sort(([a], [b]) => a.localeCompare(b));
        labels = sorted.map(([k]) => k);
        datos = sorted.map(([, v]) => v);
      } else {
        labels = ['Total'];
        datos = [compras.reduce((s, c) => s + c.total, 0)];
      }
    }

    // Calculate metadata
    if (datos.length > 0) {
      total = datos.reduce((s, v) => s + v, 0);
      promedio = total / datos.length;
      max = Math.max(...datos);
      min = Math.min(...datos);
    }

    // Round all values
    datos = datos.map(d => Math.round(d * 100) / 100);

    res.json({ labels, datos, metadatos: { total: Math.round(total * 100) / 100, promedio: Math.round(promedio * 100) / 100, max: Math.round(max * 100) / 100, min: Math.round(min * 100) / 100 } });
  } catch (error: any) {
    console.error('BI error:', error);
    res.status(500).json({ error: error.message || 'Error ejecutando consulta' });
  }
});

// CRUD informes
router.get('/informes', async (req: any, res: Response) => {
  const informes = await prisma.informePersonalizado.findMany({ orderBy: { createdAt: 'desc' } });
  res.json(informes);
});

router.post('/informes', async (req: any, res: Response) => {
  const { nombre, descripcion, config } = req.body;
  const informe = await prisma.informePersonalizado.create({ data: { nombre, descripcion, config } });
  res.json(informe);
});

router.get('/informes/:id', async (req: any, res: Response) => {
  const informe = await prisma.informePersonalizado.findUnique({ where: { id: req.params.id } });
  res.json(informe);
});

router.put('/informes/:id', async (req: any, res: Response) => {
  const { nombre, descripcion, config } = req.body;
  const informe = await prisma.informePersonalizado.update({ where: { id: req.params.id }, data: { nombre, descripcion, config } });
  res.json(informe);
});

router.delete('/informes/:id', async (req: any, res: Response) => {
  await prisma.informePersonalizado.delete({ where: { id: req.params.id } });
  res.json({ ok: true });
});

export default router;
