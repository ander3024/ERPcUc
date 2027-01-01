// @ts-nocheck
import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

const DEFAULTS = [
  { codigo: 'EUR', nombre: 'Euro', simbolo: '€', decimales: 2, esPrincipal: true },
  { codigo: 'USD', nombre: 'Dólar estadounidense', simbolo: '$', decimales: 2 },
  { codigo: 'GBP', nombre: 'Libra esterlina', simbolo: '£', decimales: 2 },
  { codigo: 'CHF', nombre: 'Franco suizo', simbolo: 'CHF', decimales: 2 },
  { codigo: 'JPY', nombre: 'Yen japonés', simbolo: '¥', decimales: 0 },
  { codigo: 'CNY', nombre: 'Yuan chino', simbolo: '¥', decimales: 2 },
  { codigo: 'MXN', nombre: 'Peso mexicano', simbolo: '$', decimales: 2 },
  { codigo: 'ARS', nombre: 'Peso argentino', simbolo: '$', decimales: 2 },
  { codigo: 'COP', nombre: 'Peso colombiano', simbolo: '$', decimales: 0 },
];

async function seedIfEmpty() {
  const count = await prisma.moneda.count();
  if (count === 0) {
    for (const m of DEFAULTS) {
      await prisma.moneda.create({ data: m });
    }
  }
}

router.get('/resumen', async (_req: Request, res: Response) => {
  try {
    await seedIfEmpty();
    const monedas = await prisma.moneda.findMany({
      where: { activa: true },
      include: { tasasCambio: { orderBy: { fecha: 'desc' }, take: 1 } },
      orderBy: [{ esPrincipal: 'desc' }, { codigo: 'asc' }]
    });
    const result = monedas.map(m => ({
      ...m,
      ultimaTasa: m.tasasCambio[0]?.tasa || (m.esPrincipal ? 1 : null),
      tasasCambio: undefined
    }));
    res.json(result);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/', async (_req: Request, res: Response) => {
  try {
    await seedIfEmpty();
    const monedas = await prisma.moneda.findMany({
      include: { tasasCambio: { orderBy: { fecha: 'desc' }, take: 1 } },
      orderBy: [{ esPrincipal: 'desc' }, { codigo: 'asc' }]
    });
    res.json(monedas);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const { codigo, nombre, simbolo, decimales, activa, esPrincipal } = req.body;
    if (!codigo || !nombre || !simbolo) return res.status(400).json({ error: 'Faltan campos requeridos' });

    if (esPrincipal) {
      await prisma.moneda.updateMany({ data: { esPrincipal: false } });
    }

    const moneda = await prisma.moneda.create({
      data: { codigo: codigo.toUpperCase(), nombre, simbolo, decimales: decimales || 2, activa: activa !== false, esPrincipal: esPrincipal || false }
    });
    res.json(moneda);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const { nombre, simbolo, decimales, activa, esPrincipal } = req.body;
    const data: any = {};
    if (nombre !== undefined) data.nombre = nombre;
    if (simbolo !== undefined) data.simbolo = simbolo;
    if (decimales !== undefined) data.decimales = decimales;
    if (activa !== undefined) data.activa = activa;

    if (esPrincipal) {
      await prisma.moneda.updateMany({ data: { esPrincipal: false } });
      data.esPrincipal = true;
    }

    const moneda = await prisma.moneda.update({ where: { id: req.params.id }, data });
    res.json(moneda);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const moneda = await prisma.moneda.findUnique({ where: { id: req.params.id } });
    if (moneda?.esPrincipal) return res.status(400).json({ error: 'No se puede eliminar la moneda principal' });
    await prisma.tasaCambio.deleteMany({ where: { monedaId: req.params.id } });
    await prisma.moneda.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// Tasas de cambio
router.post('/tasas', async (req: Request, res: Response) => {
  try {
    const { monedaId, tasa, fuente } = req.body;
    if (!monedaId || !tasa) return res.status(400).json({ error: 'monedaId y tasa requeridos' });
    const tc = await prisma.tasaCambio.create({
      data: { monedaId, tasa: Number(tasa), fuente: fuente || 'MANUAL' }
    });
    res.json(tc);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/historico/:monedaId', async (req: Request, res: Response) => {
  try {
    const { dias = '90' } = req.query;
    const desde = new Date();
    desde.setDate(desde.getDate() - Number(dias));
    const tasas = await prisma.tasaCambio.findMany({
      where: { monedaId: req.params.monedaId, fecha: { gte: desde } },
      orderBy: { fecha: 'asc' }
    });
    res.json(tasas);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/convertir', async (req: Request, res: Response) => {
  try {
    const { from, to, amount } = req.query;
    if (!from || !to || !amount) return res.status(400).json({ error: 'from, to y amount requeridos' });

    const monedaFrom = await prisma.moneda.findUnique({
      where: { codigo: String(from).toUpperCase() },
      include: { tasasCambio: { orderBy: { fecha: 'desc' }, take: 1 } }
    });
    const monedaTo = await prisma.moneda.findUnique({
      where: { codigo: String(to).toUpperCase() },
      include: { tasasCambio: { orderBy: { fecha: 'desc' }, take: 1 } }
    });

    if (!monedaFrom || !monedaTo) return res.status(404).json({ error: 'Moneda no encontrada' });

    const tasaFrom = monedaFrom.esPrincipal ? 1 : Number(monedaFrom.tasasCambio[0]?.tasa || 1);
    const tasaTo = monedaTo.esPrincipal ? 1 : Number(monedaTo.tasasCambio[0]?.tasa || 1);

    // Convert via principal currency: amount / tasaFrom * tasaTo
    const amountInPrincipal = Number(amount) / tasaFrom;
    const resultado = amountInPrincipal * tasaTo;
    const tasaDirecta = tasaTo / tasaFrom;

    res.json({
      from: String(from).toUpperCase(),
      to: String(to).toUpperCase(),
      amount: Number(amount),
      resultado: Math.round(resultado * 100) / 100,
      tasa: tasaDirecta,
      tasaInversa: 1 / tasaDirecta
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/actualizar-tasas', async (_req: Request, res: Response) => {
  try {
    const response = await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml');
    const xml = await response.text();

    const rateRegex = /currency='(\w+)'\s+rate='([\d.]+)'/g;
    const rates: { codigo: string; tasa: number }[] = [];
    let match;
    while ((match = rateRegex.exec(xml)) !== null) {
      rates.push({ codigo: match[1], tasa: parseFloat(match[2]) });
    }

    if (rates.length === 0) return res.status(500).json({ error: 'No se pudieron obtener tasas del BCE' });

    let actualizadas = 0;
    for (const r of rates) {
      const moneda = await prisma.moneda.findUnique({ where: { codigo: r.codigo } });
      if (moneda) {
        await prisma.tasaCambio.create({
          data: { monedaId: moneda.id, tasa: r.tasa, fuente: 'BCE' }
        });
        actualizadas++;
      }
    }

    res.json({ ok: true, tasasObtenidas: rates.length, actualizadas, fecha: new Date() });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
