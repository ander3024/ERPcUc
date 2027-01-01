import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

function calcularHorasHoy(fichajes: any[]): number {
  let totalMs = 0;
  const sorted = fichajes.sort((a: any, b: any) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  let entrada: Date | null = null;
  for (const f of sorted) {
    if (f.tipo === 'entrada' || f.tipo === 'pausa_fin') {
      entrada = new Date(f.timestamp);
    } else if ((f.tipo === 'salida' || f.tipo === 'pausa_inicio') && entrada) {
      totalMs += new Date(f.timestamp).getTime() - entrada.getTime();
      entrada = null;
    }
  }
  if (entrada) totalMs += Date.now() - entrada.getTime();
  return Math.round(totalMs / 3600000 * 100) / 100;
}

// GET /estado
router.get('/estado', async (req: any, res: Response) => {
  try {
    const userId = req.user?.id;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const fichajes = await prisma.fichajeDigital.findMany({
      where: { usuarioId: userId, timestamp: { gte: hoy } },
      orderBy: { timestamp: 'desc' }
    });
    const ultimo = fichajes[0];
    const estaFichado = ultimo && (ultimo.tipo === 'entrada' || ultimo.tipo === 'pausa_fin');
    const enPausa = ultimo && ultimo.tipo === 'pausa_inicio';
    res.json({ estaFichado, enPausa, ultimoFichaje: ultimo || null, horasHoy: calcularHorasHoy(fichajes) });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /hoy - today's detailed status
router.get('/hoy', async (req: any, res: Response) => {
  try {
    const userId = req.user?.id;
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const fichajes = await prisma.fichajeDigital.findMany({
      where: { usuarioId: userId, timestamp: { gte: hoy } },
      orderBy: { timestamp: 'asc' }
    });
    const ultimo = fichajes.length > 0 ? fichajes[fichajes.length - 1] : null;
    const primerEntrada = fichajes.find(f => f.tipo === 'entrada');
    const ultimaSalida = [...fichajes].reverse().find(f => f.tipo === 'salida');
    const estaFichado = ultimo && (ultimo.tipo === 'entrada' || ultimo.tipo === 'pausa_fin');
    const enPausa = ultimo && ultimo.tipo === 'pausa_inicio';
    const horasHoy = calcularHorasHoy([...fichajes]);

    res.json({
      estaFichado: !!estaFichado,
      enPausa: !!enPausa,
      horasHoy,
      horaEntrada: primerEntrada ? primerEntrada.timestamp : null,
      horaSalida: ultimaSalida ? ultimaSalida.timestamp : null,
      fichajes,
      ultimoFichaje: ultimo
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /resumen-semanal - current week's daily hours
router.get('/resumen-semanal', async (req: any, res: Response) => {
  try {
    const userId = req.user?.id;
    const now = new Date();
    // Monday of current week
    const dayOfWeek = now.getDay();
    const diffToMon = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const lunes = new Date(now);
    lunes.setDate(now.getDate() - diffToMon);
    lunes.setHours(0, 0, 0, 0);
    const domingo = new Date(lunes);
    domingo.setDate(lunes.getDate() + 6);
    domingo.setHours(23, 59, 59, 999);

    const fichajes = await prisma.fichajeDigital.findMany({
      where: { usuarioId: userId, timestamp: { gte: lunes, lte: domingo } },
      orderBy: { timestamp: 'asc' }
    });

    const porDia: Record<string, any[]> = {};
    fichajes.forEach(f => {
      const dia = new Date(f.timestamp).toISOString().substring(0, 10);
      if (!porDia[dia]) porDia[dia] = [];
      porDia[dia].push(f);
    });

    // Build 7-day array (Mon-Sun)
    const dias = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(lunes);
      d.setDate(lunes.getDate() + i);
      const key = d.toISOString().substring(0, 10);
      const dayFichajes = porDia[key] || [];
      const entrada = dayFichajes.find((f: any) => f.tipo === 'entrada');
      const salida = [...dayFichajes].reverse().find((f: any) => f.tipo === 'salida');
      dias.push({
        fecha: key,
        diaSemana: i,
        horas: dayFichajes.length > 0 ? calcularHorasHoy([...dayFichajes]) : 0,
        fichajes: dayFichajes,
        horaEntrada: entrada ? entrada.timestamp : null,
        horaSalida: salida ? salida.timestamp : null
      });
    }

    const totalHoras = dias.reduce((s, d) => s + d.horas, 0);
    const diasTrabajados = dias.filter(d => d.horas > 0).length;

    res.json({ lunes: lunes.toISOString(), domingo: domingo.toISOString(), dias, totalHoras, diasTrabajados });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /resumen-mensual - monthly summary with overtime
router.get('/resumen-mensual', async (req: any, res: Response) => {
  try {
    const userId = req.user?.id;
    const mes = (req.query.mes as string) || new Date().toISOString().substring(0, 7);
    const [year, month] = mes.split('-').map(Number);
    const desde = new Date(year, month - 1, 1);
    const hasta = new Date(year, month, 0, 23, 59, 59);

    const fichajes = await prisma.fichajeDigital.findMany({
      where: { usuarioId: userId, timestamp: { gte: desde, lte: hasta } },
      orderBy: { timestamp: 'asc' }
    });

    // Group by day
    const porDia: Record<string, any[]> = {};
    fichajes.forEach(f => {
      const dia = new Date(f.timestamp).toISOString().substring(0, 10);
      if (!porDia[dia]) porDia[dia] = [];
      porDia[dia].push(f);
    });

    const diasData = Object.entries(porDia).map(([dia, fs]) => ({
      dia,
      horas: calcularHorasHoy([...fs])
    })).sort((a, b) => a.dia.localeCompare(b.dia));

    const totalHoras = diasData.reduce((s, d) => s + d.horas, 0);
    const diasTrabajados = diasData.length;
    const mediaHoras = diasTrabajados > 0 ? Math.round(totalHoras / diasTrabajados * 100) / 100 : 0;

    // Calculate weekly overtime (>40h/week)
    const porSemana: Record<number, number> = {};
    diasData.forEach(d => {
      const dt = new Date(d.dia);
      // ISO week number
      const onejan = new Date(dt.getFullYear(), 0, 1);
      const weekNum = Math.ceil(((dt.getTime() - onejan.getTime()) / 86400000 + onejan.getDay() + 1) / 7);
      porSemana[weekNum] = (porSemana[weekNum] || 0) + d.horas;
    });

    let horasExtra = 0;
    const semanasData = Object.entries(porSemana).map(([semana, horas]) => {
      const extra = Math.max(0, horas - 40);
      horasExtra += extra;
      return { semana: parseInt(semana), horas: Math.round(horas * 100) / 100, extra: Math.round(extra * 100) / 100 };
    });

    // Expected working hours (8h * working days)
    let diasLaborables = 0;
    const cursor = new Date(desde);
    while (cursor <= hasta) {
      const dow = cursor.getDay();
      if (dow !== 0 && dow !== 6) diasLaborables++;
      cursor.setDate(cursor.getDate() + 1);
    }
    const horasEsperadas = diasLaborables * 8;
    const balance = Math.round((totalHoras - horasEsperadas) * 100) / 100;

    res.json({
      mes,
      totalHoras: Math.round(totalHoras * 100) / 100,
      diasTrabajados,
      diasLaborables,
      mediaHoras,
      horasEsperadas,
      horasExtra: Math.round(horasExtra * 100) / 100,
      balance,
      semanas: semanasData,
      dias: diasData
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /fichar
router.post('/fichar', async (req: any, res: Response) => {
  try {
    const userId = req.user?.id;
    const { tipo, latitud, longitud, notas } = req.body;
    if (!['entrada', 'salida', 'pausa_inicio', 'pausa_fin'].includes(tipo)) {
      return res.status(400).json({ error: 'tipo invalido' });
    }
    const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    const ultimoHoy = await prisma.fichajeDigital.findFirst({
      where: { usuarioId: userId, timestamp: { gte: hoy } },
      orderBy: { timestamp: 'desc' }
    });
    // Validate no double entrada
    if (tipo === 'entrada' && ultimoHoy && (ultimoHoy.tipo === 'entrada' || ultimoHoy.tipo === 'pausa_fin')) {
      return res.status(400).json({ error: 'Ya tienes una entrada abierta' });
    }
    if ((tipo === 'salida' || tipo === 'pausa_inicio') && (!ultimoHoy || ultimoHoy.tipo === 'salida')) {
      return res.status(400).json({ error: 'No hay entrada abierta' });
    }
    const fichaje = await prisma.fichajeDigital.create({
      data: { usuarioId: userId, tipo, latitud: latitud || null, longitud: longitud || null, notas: notas || null }
    });
    const todosHoy = await prisma.fichajeDigital.findMany({ where: { usuarioId: userId, timestamp: { gte: hoy } } });
    res.json({ ok: true, tipo, timestamp: fichaje.timestamp, horasHoy: calcularHorasHoy(todosHoy) });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /mis-fichajes
router.get('/mis-fichajes', async (req: any, res: Response) => {
  try {
    const userId = req.user?.id;
    const mes = req.query.mes || new Date().toISOString().substring(0, 7);
    const [year, month] = (mes as string).split('-').map(Number);
    const desde = new Date(year, month - 1, 1);
    const hasta = new Date(year, month, 0, 23, 59, 59);
    const fichajes = await prisma.fichajeDigital.findMany({
      where: { usuarioId: userId, timestamp: { gte: desde, lte: hasta } },
      orderBy: { timestamp: 'asc' }
    });
    // Group by day
    const porDia: Record<string, any[]> = {};
    fichajes.forEach(f => {
      const dia = new Date(f.timestamp).toISOString().substring(0, 10);
      if (!porDia[dia]) porDia[dia] = [];
      porDia[dia].push(f);
    });
    const resultado = Object.entries(porDia).map(([dia, fs]) => ({
      dia, fichajes: fs, horas: calcularHorasHoy([...fs])
    })).sort((a, b) => b.dia.localeCompare(a.dia));
    res.json(resultado);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /informe/:usuarioId (admin)
router.get('/informe/:usuarioId', async (req: any, res: Response) => {
  try {
    const mes = req.query.mes || new Date().toISOString().substring(0, 7);
    const [year, month] = (mes as string).split('-').map(Number);
    const desde = new Date(year, month - 1, 1);
    const hasta = new Date(year, month, 0, 23, 59, 59);
    const fichajes = await prisma.fichajeDigital.findMany({
      where: { usuarioId: req.params.usuarioId, timestamp: { gte: desde, lte: hasta } },
      orderBy: { timestamp: 'asc' }
    });
    const porDia: Record<string, any[]> = {};
    fichajes.forEach(f => {
      const dia = new Date(f.timestamp).toISOString().substring(0, 10);
      if (!porDia[dia]) porDia[dia] = [];
      porDia[dia].push(f);
    });
    const resultado = Object.entries(porDia).map(([dia, fs]) => ({
      dia, fichajes: fs, horas: calcularHorasHoy([...fs])
    }));
    res.json(resultado);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /todos (admin)
router.get('/todos', async (req: any, res: Response) => {
  try {
    const mes = req.query.mes || new Date().toISOString().substring(0, 7);
    const [year, month] = (mes as string).split('-').map(Number);
    const desde = new Date(year, month - 1, 1);
    const hasta = new Date(year, month, 0, 23, 59, 59);
    const usuarios = await prisma.usuario.findMany({ where: { activo: true }, select: { id: true, nombre: true, apellidos: true } });
    const resultado = await Promise.all(usuarios.map(async u => {
      const fichajes = await prisma.fichajeDigital.findMany({
        where: { usuarioId: u.id, timestamp: { gte: desde, lte: hasta } },
        orderBy: { timestamp: 'asc' }
      });
      const porDia: Record<string, any[]> = {};
      fichajes.forEach(f => {
        const dia = new Date(f.timestamp).toISOString().substring(0, 10);
        if (!porDia[dia]) porDia[dia] = [];
        porDia[dia].push(f);
      });
      const dias = Object.entries(porDia).map(([dia, fs]) => ({ dia, horas: calcularHorasHoy([...fs]) }));
      const totalHoras = dias.reduce((s, d) => s + d.horas, 0);
      const ultimoFichaje = fichajes[fichajes.length - 1];
      const estaFichado = ultimoFichaje && (ultimoFichaje.tipo === 'entrada' || ultimoFichaje.tipo === 'pausa_fin');
      return { usuario: u, diasTrabajados: dias.length, totalHoras, estaFichado, dias };
    }));
    res.json(resultado);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// CRUD ausencias
router.get('/ausencias', async (req: any, res: Response) => {
  try {
    const where: any = {};
    if (req.query.estado) where.estado = req.query.estado;
    if (req.query.usuarioId) where.usuarioId = req.query.usuarioId;
    else where.usuarioId = req.user?.id;
    const ausencias = await prisma.ausenciaVacaciones.findMany({ where, orderBy: { fechaInicio: 'desc' } });
    res.json(ausencias);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/ausencias', async (req: any, res: Response) => {
  try {
    const { tipo, fechaInicio, fechaFin, diasLaborables, notas } = req.body;
    const aus = await prisma.ausenciaVacaciones.create({
      data: { usuarioId: req.user?.id, tipo, fechaInicio: new Date(fechaInicio), fechaFin: new Date(fechaFin), diasLaborables: diasLaborables || 1, notas }
    });
    res.status(201).json(aus);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/ausencias/:id/aprobar', async (req: any, res: Response) => {
  try {
    const aus = await prisma.ausenciaVacaciones.update({
      where: { id: req.params.id }, data: { estado: 'aprobada', aprobadoPor: req.user?.id }
    });
    res.json(aus);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/ausencias/:id/rechazar', async (req: any, res: Response) => {
  try {
    const aus = await prisma.ausenciaVacaciones.update({
      where: { id: req.params.id }, data: { estado: 'rechazada', aprobadoPor: req.user?.id }
    });
    res.json(aus);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
