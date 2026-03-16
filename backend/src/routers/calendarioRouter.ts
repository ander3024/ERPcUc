import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

// GET /calendario/eventos
router.get('/eventos', async (req: any, res: Response) => {
  try {
    const inicio = req.query.inicio ? new Date(req.query.inicio as string) : new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    const fin = req.query.fin ? new Date(req.query.fin as string) : new Date(new Date().getFullYear(), new Date().getMonth() + 2, 0);

    const [eventosDB, vencimientos, pedidos, tareas] = await Promise.all([
      // Manual events
      prisma.eventoCalendario.findMany({
        where: { inicio: { gte: inicio, lte: fin } },
      }),
      // Invoice due dates (vencimientos)
      prisma.vencimiento.findMany({
        where: { fechaVencimiento: { gte: inicio, lte: fin } },
        include: { factura: { include: { cliente: { select: { nombre: true } } } } },
      }).catch(() => []),
      // Order delivery dates
      prisma.pedidoVenta.findMany({
        where: { fechaEntrega: { gte: inicio, lte: fin } },
        include: { cliente: { select: { nombre: true } } },
      }).catch(() => []),
      // Project tasks
      prisma.tareaProyecto.findMany({
        where: { fechaFin: { gte: inicio, lte: fin } },
        include: { proyecto: { select: { nombre: true } } },
      }).catch(() => []),
    ]);

    const eventos: any[] = [];

    // Manual events
    eventosDB.forEach(e => {
      eventos.push({
        id: e.id,
        title: e.titulo,
        start: e.inicio,
        end: e.fin,
        allDay: e.todoElDia,
        color: e.color || '#22c55e',
        extendedProps: { tipo: e.tipo, descripcion: e.descripcion, url: e.url, editable: true },
      });
    });

    // Vencimientos
    vencimientos.forEach((v: any) => {
      eventos.push({
        id: `venc-${v.id}`,
        title: `Cobro: ${v.factura?.numeroCompleto || 'N/A'} - ${v.factura?.cliente?.nombre || ''}`,
        start: v.fechaVencimiento,
        allDay: true,
        color: v.estado === 'VENCIDO' ? '#ef4444' : '#f59e0b',
        extendedProps: { tipo: 'vencimiento', url: '/ventas/facturas', editable: false },
      });
    });

    // Pedidos
    pedidos.forEach(p => {
      if (!p.fechaEntrega) return;
      eventos.push({
        id: `ped-${p.id}`,
        title: `Entrega: ${p.numero} - ${p.cliente?.nombre || ''}`,
        start: p.fechaEntrega,
        allDay: true,
        color: '#3b82f6',
        extendedProps: { tipo: 'entrega', url: '/ventas/pedidos', editable: false },
      });
    });

    // Tareas
    tareas.forEach((t: any) => {
      eventos.push({
        id: `task-${t.id}`,
        title: `Tarea: ${t.titulo} (${t.proyecto?.nombre || ''})`,
        start: t.fechaFin,
        allDay: true,
        color: '#8b5cf6',
        extendedProps: { tipo: 'tarea', url: '/proyectos', editable: false },
      });
    });

    res.json(eventos);
  } catch (error: any) {
    console.error('Calendar error:', error);
    res.status(500).json({ error: 'Error obteniendo eventos' });
  }
});

// POST /calendario/eventos
router.post('/eventos', async (req: any, res: Response) => {
  try {
    const { titulo, descripcion, inicio, fin, todoElDia, tipo, color } = req.body;
    const evento = await prisma.eventoCalendario.create({
      data: {
        titulo,
        descripcion,
        inicio: new Date(inicio),
        fin: fin ? new Date(fin) : null,
        todoElDia: todoElDia || false,
        tipo: tipo || 'reunion',
        color,
      },
    });
    res.json(evento);
  } catch (error) {
    res.status(500).json({ error: 'Error creando evento' });
  }
});

// PUT /calendario/eventos/:id
router.put('/eventos/:id', async (req: any, res: Response) => {
  try {
    const { titulo, descripcion, inicio, fin, todoElDia, color } = req.body;
    const data: any = {};
    if (titulo !== undefined) data.titulo = titulo;
    if (descripcion !== undefined) data.descripcion = descripcion;
    if (inicio) data.inicio = new Date(inicio);
    if (fin) data.fin = new Date(fin);
    if (todoElDia !== undefined) data.todoElDia = todoElDia;
    if (color) data.color = color;

    const evento = await prisma.eventoCalendario.update({
      where: { id: req.params.id },
      data,
    });
    res.json(evento);
  } catch (error) {
    res.status(500).json({ error: 'Error actualizando evento' });
  }
});

// DELETE /calendario/eventos/:id
router.delete('/eventos/:id', async (req: any, res: Response) => {
  try {
    await prisma.eventoCalendario.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Error eliminando evento' });
  }
});

export default router;
