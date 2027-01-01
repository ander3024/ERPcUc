import { prisma } from '../../config/database';
import { Router, Request, Response } from 'express';

const router = Router();

router.get('/cuentas', async (_req: any, res: Response) => {
  try {
    const cuentas = await prisma.cuentaBancaria.findMany({ where: { activa: true }, orderBy: { nombre: 'asc' } });
    res.json(cuentas);
  } catch (e: any) { res.status(500).json({ error: 'Error cargando cuentas bancarias' }); }
});

// POST /importar-n43 - parse and import N43 bank file
router.post('/importar-n43', async (req: any, res: Response) => {
  try {
    const { contenido } = req.body;
    if (!contenido) return res.status(400).json({ error: 'contenido requerido' });

    const lines = contenido.split('\n');
    const movimientos: { fecha: Date; importe: number; concepto: string }[] = [];

    for (const line of lines) {
      if (!line || line.length < 2) continue;
      const tipo = line.substring(0, 2);

      if (tipo === '22') {
        // Parse movement record
        const fechaStr = line.substring(10, 16); // AAMMDD
        const signo = line.substring(27, 28); // 1=debe(cargo), 2=haber(abono)
        const importeStr = line.substring(28, 42);
        const concepto = line.substring(52).trim();

        // Convert AAMMDD to Date
        const aa = parseInt(fechaStr.substring(0, 2));
        const mm = parseInt(fechaStr.substring(2, 4)) - 1;
        const dd = parseInt(fechaStr.substring(4, 6));
        const year = aa < 80 ? 2000 + aa : 1900 + aa;
        const fecha = new Date(year, mm, dd);

        let importe = parseInt(importeStr) / 100;
        if (signo === '1') importe = -importe; // cargo = negative

        movimientos.push({ fecha, importe, concepto });
      }
    }

    // Get or create default CuentaBancaria
    let cuenta = await prisma.cuentaBancaria.findFirst({ where: { nombre: 'PRINCIPAL' } });
    if (!cuenta) {
      cuenta = await prisma.cuentaBancaria.create({
        data: { nombre: 'PRINCIPAL' },
      });
    }

    // Create MovimientoBancario for each parsed movement
    const creados = [];
    for (const mov of movimientos) {
      const created = await prisma.movimientoBancario.create({
        data: {
          cuentaBancariaId: cuenta.id,
          fecha: mov.fecha,
          importe: mov.importe,
          concepto: mov.concepto,
          tipo: mov.importe >= 0 ? 'ABONO' : 'CARGO',
        },
      });
      creados.push(created);
    }

    res.json({ importados: creados.length, movimientos: creados });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /conciliar - link movimiento with cobro
router.post('/conciliar', async (req: any, res: Response) => {
  try {
    const { movimientoId, cobroId } = req.body;
    if (!movimientoId || !cobroId) return res.status(400).json({ error: 'movimientoId y cobroId requeridos' });

    const movimiento = await prisma.movimientoBancario.update({
      where: { id: movimientoId },
      data: { conciliado: true, cobroId },
    });
    res.json(movimiento);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /auto-conciliar - automatically match movimientos with cobros
router.post('/auto-conciliar', async (req: any, res: Response) => {
  try {
    const movimientos = await prisma.movimientoBancario.findMany({
      where: { conciliado: false, importe: { gt: 0 } },
    });

    let conciliados = 0;
    for (const mov of movimientos) {
      const cobro = await prisma.cobro.findFirst({
        where: {
          importe: mov.importe,
          estado: 'PAGADO',
          id: {
            notIn: (await prisma.movimientoBancario.findMany({
              where: { cobroId: { not: null } },
              select: { cobroId: true },
            })).map(m => m.cobroId!).filter(Boolean),
          },
        },
      });

      if (cobro) {
        await prisma.movimientoBancario.update({
          where: { id: mov.id },
          data: { conciliado: true, cobroId: cobro.id },
        });
        conciliados++;
      }
    }

    res.json({ conciliados });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /sugerencias/:movimientoId - find cobros with similar importe
router.get('/sugerencias/:movimientoId', async (req: any, res: Response) => {
  try {
    const movimiento = await prisma.movimientoBancario.findUnique({
      where: { id: req.params.movimientoId },
    });
    if (!movimiento) return res.status(404).json({ error: 'Movimiento no encontrado' });

    const cobros = await prisma.cobro.findMany({
      where: {
        estado: 'PAGADO',
        importe: {
          gte: movimiento.importe - 0.01,
          lte: movimiento.importe + 0.01,
        },
      },
      take: 5,
      include: {
        factura: { select: { numeroCompleto: true } },
        cliente: { select: { nombre: true } },
      },
    });

    res.json(cobros);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /movimientos - list movimientos with optional filters
router.get('/movimientos', async (req: any, res: Response) => {
  try {
    const where: any = {};
    if (req.query.desde) where.fecha = { ...where.fecha, gte: new Date(req.query.desde as string) };
    if (req.query.hasta) where.fecha = { ...where.fecha, lte: new Date(req.query.hasta as string) };
    if (req.query.conciliado !== undefined) where.conciliado = req.query.conciliado === 'true';

    const movimientos = await prisma.movimientoBancario.findMany({
      where,
      orderBy: { fecha: 'desc' },
    });
    res.json(movimientos);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /movimientos/:id - delete movimiento
router.delete('/movimientos/:id', async (req: any, res: Response) => {
  try {
    await prisma.movimientoBancario.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
