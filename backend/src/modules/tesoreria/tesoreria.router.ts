import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// GET / - Cash flow projection
router.get('/', async (req: any, res: Response) => {
  try {
    const dias = parseInt(req.query.dias as string) || 90;
    const now = new Date();
    const hasta = new Date(now.getTime() + dias * 24 * 60 * 60 * 1000);

    // Generate 3 month buckets
    const meses: { mes: string; inicio: Date; fin: Date }[] = [];
    for (let i = 0; i < 3; i++) {
      const inicio = new Date(now.getFullYear(), now.getMonth() + i, 1);
      const fin = new Date(now.getFullYear(), now.getMonth() + i + 1, 0, 23, 59, 59, 999);
      meses.push({
        mes: `${inicio.getFullYear()}-${String(inicio.getMonth() + 1).padStart(2, '0')}`,
        inicio,
        fin,
      });
    }

    // Cobros previstos: vencimientos PENDIENTE o VENCIDO
    const vencimientos = await prisma.vencimiento.findMany({
      where: {
        estado: { in: ['PENDIENTE', 'VENCIDO'] },
        fechaVencimiento: { gte: meses[0].inicio, lte: meses[2].fin },
      },
    });

    // Pagos previstos: facturas compra no pagadas
    const facturasCompra = await prisma.facturaCompra.findMany({
      where: {
        estado: { notIn: ['COBRADA', 'ANULADA'] },
        fechaVencimiento: { gte: meses[0].inicio, lte: meses[2].fin },
      },
    });

    // Saldo banco: sum cobros PAGADO - sum pagos
    const cobrosAggregate = await prisma.cobro.aggregate({
      where: { estado: 'PAGADO' },
      _sum: { importe: true },
    });
    const pagosAggregate = await prisma.pago.aggregate({
      _sum: { importe: true },
    });

    const saldo_banco = (cobrosAggregate._sum.importe || 0) - (pagosAggregate._sum.importe || 0);

    let saldo_acumulado = saldo_banco;
    const resultado = meses.map(({ mes, inicio, fin }) => {
      const cobros_previstos = vencimientos
        .filter(v => v.fechaVencimiento >= inicio && v.fechaVencimiento <= fin)
        .reduce((sum, v) => sum + (v.importe - v.importePagado), 0);

      const pagos_previstos = facturasCompra
        .filter(f => f.fechaVencimiento && f.fechaVencimiento >= inicio && f.fechaVencimiento <= fin)
        .reduce((sum, f) => sum + (Number(f.total) - Number(f.totalPagado)), 0);

      const saldo_neto = cobros_previstos - pagos_previstos;
      saldo_acumulado += saldo_neto;

      return {
        mes,
        cobros_previstos: Math.round(cobros_previstos * 100) / 100,
        pagos_previstos: Math.round(pagos_previstos * 100) / 100,
        saldo_neto: Math.round(saldo_neto * 100) / 100,
        saldo_acumulado: Math.round(saldo_acumulado * 100) / 100,
      };
    });

    res.json(resultado);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
