import { Router, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

router.get('/ranking', async (_req: any, res: Response) => {
  try {
    const clientes = await prisma.cliente.findMany({
      where: { activo: true },
      include: {
        facturas: { select: { total: true, fecha: true, estado: true }, where: { estado: { not: 'ANULADA' } } },
        cobros: { select: { importe: true, fecha: true } },
      },
    });

    const ranking = clientes.map(c => {
      const totalFacturado = c.facturas.reduce((s, f) => s + f.total, 0);
      const numFacturas = c.facturas.length;
      const totalCobrado = c.cobros.reduce((s, co) => s + co.importe, 0);
      const fechas = c.facturas.map(f => f.fecha.getTime()).sort();
      const primeraCompra = fechas.length > 0 ? new Date(fechas[0]) : null;
      const ultimaCompra = fechas.length > 0 ? new Date(fechas[fechas.length - 1]) : null;
      const mesesCliente = primeraCompra ? Math.max(1, Math.ceil((Date.now() - primeraCompra.getTime()) / (30 * 86400000))) : 0;
      const ticketMedio = numFacturas > 0 ? totalFacturado / numFacturas : 0;
      const frecuencia = mesesCliente > 0 ? numFacturas / mesesCliente : 0;
      const clv = ticketMedio * frecuencia * Math.min(mesesCliente, 36);
      const diasDesdeUltimaCompra = ultimaCompra ? Math.ceil((Date.now() - ultimaCompra.getTime()) / 86400000) : 999;

      let segmento = 'NUEVO';
      if (clv > 10000 && diasDesdeUltimaCompra < 90) segmento = 'VIP';
      else if (clv > 5000 && diasDesdeUltimaCompra < 90) segmento = 'PREMIUM';
      else if (diasDesdeUltimaCompra < 90) segmento = 'ACTIVO';
      else if (diasDesdeUltimaCompra < 180) segmento = 'EN_RIESGO';
      else if (numFacturas > 0) segmento = 'INACTIVO';

      return {
        id: c.id, nombre: c.nombre, cifNif: c.cifNif, email: c.email,
        totalFacturado: Math.round(totalFacturado * 100) / 100,
        totalCobrado: Math.round(totalCobrado * 100) / 100,
        numFacturas, ticketMedio: Math.round(ticketMedio * 100) / 100,
        frecuencia: Math.round(frecuencia * 100) / 100,
        clv: Math.round(clv * 100) / 100,
        primeraCompra, ultimaCompra, diasDesdeUltimaCompra,
        mesesCliente, segmento,
      };
    }).filter(c => c.numFacturas > 0).sort((a, b) => b.clv - a.clv);

    res.json(ranking);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/segmentos', async (_req: any, res: Response) => {
  try {
    const clientes = await prisma.cliente.findMany({
      where: { activo: true },
      include: { facturas: { select: { total: true, fecha: true }, where: { estado: { not: 'ANULADA' } } } },
    });

    const segmentos: Record<string, { count: number; valor: number }> = {
      VIP: { count: 0, valor: 0 }, PREMIUM: { count: 0, valor: 0 },
      ACTIVO: { count: 0, valor: 0 }, EN_RIESGO: { count: 0, valor: 0 },
      INACTIVO: { count: 0, valor: 0 }, NUEVO: { count: 0, valor: 0 },
    };

    for (const c of clientes) {
      const total = c.facturas.reduce((s, f) => s + f.total, 0);
      const fechas = c.facturas.map(f => f.fecha.getTime()).sort();
      const ultimaCompra = fechas.length > 0 ? new Date(fechas[fechas.length - 1]) : null;
      const diasDesde = ultimaCompra ? Math.ceil((Date.now() - ultimaCompra.getTime()) / 86400000) : 999;
      const numF = c.facturas.length;

      let seg = 'NUEVO';
      if (total > 10000 && diasDesde < 90) seg = 'VIP';
      else if (total > 5000 && diasDesde < 90) seg = 'PREMIUM';
      else if (diasDesde < 90) seg = 'ACTIVO';
      else if (diasDesde < 180) seg = 'EN_RIESGO';
      else if (numF > 0) seg = 'INACTIVO';

      if (segmentos[seg]) { segmentos[seg].count++; segmentos[seg].valor += total; }
    }

    res.json(Object.entries(segmentos).map(([nombre, data]) => ({
      nombre, ...data, valor: Math.round(data.valor * 100) / 100,
    })));
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/dashboard', async (_req: any, res: Response) => {
  try {
    const clientes = await prisma.cliente.findMany({
      where: { activo: true },
      include: {
        facturas: { select: { total: true, fecha: true }, where: { estado: { not: 'ANULADA' } } },
      },
    });

    const conFacturas = clientes.filter(c => c.facturas.length > 0);
    const totalClientes = conFacturas.length;
    const totalValor = conFacturas.reduce((s, c) => s + c.facturas.reduce((s2, f) => s2 + f.total, 0), 0);
    const clvPromedio = totalClientes > 0 ? totalValor / totalClientes : 0;

    const ahora = Date.now();
    const activosUlt90 = conFacturas.filter(c => {
      const ult = Math.max(...c.facturas.map(f => f.fecha.getTime()));
      return (ahora - ult) / 86400000 < 90;
    }).length;
    const enRiesgo = conFacturas.filter(c => {
      const ult = Math.max(...c.facturas.map(f => f.fecha.getTime()));
      const dias = (ahora - ult) / 86400000;
      return dias >= 90 && dias < 180;
    }).length;

    res.json({
      totalClientes, clvPromedio: Math.round(clvPromedio * 100) / 100,
      activosUlt90, enRiesgo,
      tasaRetencion: totalClientes > 0 ? Math.round(activosUlt90 / totalClientes * 100) : 0,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
