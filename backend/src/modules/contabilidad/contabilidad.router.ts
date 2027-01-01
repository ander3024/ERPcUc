import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';

const router = Router();
const prisma = new PrismaClient();

// Resumen contable
router.get('/resumen', async (req: any, res: Response) => {
  try {
    const ejercicio = parseInt(req.query.ejercicio as string) || new Date().getFullYear();
    const inicio = new Date(ejercicio, 0, 1);
    const fin = new Date(ejercicio, 11, 31, 23, 59, 59);

    const [asientos, cuentas, ventas, compras] = await Promise.all([
      prisma.asientoContable.count({ where: { ejercicio } }),
      prisma.cuentaContable.count({ where: { activa: true } }),
      prisma.factura.aggregate({ _sum: { total: true }, where: { fecha: { gte: inicio, lte: fin }, estado: { not: 'ANULADA' } } }),
      prisma.facturaCompra.aggregate({ _sum: { total: true }, where: { fecha: { gte: inicio, lte: fin } } }).catch(() => ({ _sum: { total: 0 } })),
    ]);

    const totalVentas = ventas._sum.total || 0;
    const totalCompras = compras._sum.total || 0;

    res.json({
      ejercicio,
      numAsientos: asientos,
      numCuentas: cuentas,
      totalVentas,
      totalCompras,
      resultado: totalVentas - totalCompras,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Balance de sumas y saldos
router.get('/balance-sumas-saldos', async (req: any, res: Response) => {
  try {
    const ejercicio = parseInt(req.query.ejercicio as string) || new Date().getFullYear();
    const inicio = new Date(ejercicio, 0, 1);
    const fin = new Date(ejercicio, 11, 31, 23, 59, 59);

    const cuentas = await prisma.cuentaContable.findMany({
      where: { activa: true, nivel: { lte: 3 } },
      orderBy: { codigo: 'asc' },
    });

    const lineas = await prisma.asientoLinea.findMany({
      where: { asiento: { ejercicio, fecha: { gte: inicio, lte: fin } } },
      include: { cuentaDebe: true, cuentaHaber: true },
    });

    const movimientos: Record<string, { debe: number; haber: number }> = {};
    lineas.forEach(l => {
      if (l.cuentaDebeId) {
        if (!movimientos[l.cuentaDebeId]) movimientos[l.cuentaDebeId] = { debe: 0, haber: 0 };
        movimientos[l.cuentaDebeId].debe += Number(l.debe || 0);
      }
      if (l.cuentaHaberId) {
        if (!movimientos[l.cuentaHaberId]) movimientos[l.cuentaHaberId] = { debe: 0, haber: 0 };
        movimientos[l.cuentaHaberId].haber += Number(l.haber || 0);
      }
    });

    const resultado = cuentas.map(c => {
      const mov = movimientos[c.id] || { debe: 0, haber: 0 };
      const saldo = mov.debe - mov.haber;
      return { codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, nivel: c.nivel, debe: mov.debe, haber: mov.haber, saldoDebe: saldo > 0 ? saldo : 0, saldoHaber: saldo < 0 ? -saldo : 0 };
    }).filter(c => c.debe > 0 || c.haber > 0);

    res.json({ ejercicio, cuentas: resultado });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Cuenta de resultados
router.get('/cuenta-resultados', async (req: any, res: Response) => {
  try {
    const ejercicio = parseInt(req.query.ejercicio as string) || new Date().getFullYear();
    const inicio = new Date(ejercicio, 0, 1);
    const fin = new Date(ejercicio, 11, 31, 23, 59, 59);

    // Ingresos por mes (facturas de venta)
    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: inicio, lte: fin }, estado: { not: 'ANULADA' } },
      select: { fecha: true, baseImponible: true, total: true },
    });

    const compras = await prisma.facturaCompra.findMany({
      where: { fecha: { gte: inicio, lte: fin } },
      select: { fecha: true, baseImponible: true, total: true },
    }).catch(() => [] as any[]);

    const porMes: Record<number, { ingresos: number; gastos: number }> = {};
    for (let i = 0; i < 12; i++) porMes[i] = { ingresos: 0, gastos: 0 };

    facturas.forEach(f => { const m = new Date(f.fecha).getMonth(); porMes[m].ingresos += Number(f.baseImponible || 0); });
    compras.forEach(c => { const m = new Date(c.fecha).getMonth(); porMes[m].gastos += Number(c.baseImponible || 0); });

    const meses = Object.entries(porMes).map(([mes, v]) => ({ mes: parseInt(mes), ...v, resultado: v.ingresos - v.gastos }));
    const totalIngresos = meses.reduce((s, m) => s + m.ingresos, 0);
    const totalGastos = meses.reduce((s, m) => s + m.gastos, 0);

    res.json({ ejercicio, meses, totalIngresos, totalGastos, resultado: totalIngresos - totalGastos });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Asientos - listado
router.get('/asientos', async (req: any, res: Response) => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const ejercicio = parseInt(req.query.ejercicio as string) || new Date().getFullYear();
    const search = (req.query.search as string) || '';

    const where: any = { ejercicio };
    if (search) where.concepto = { contains: search, mode: 'insensitive' };

    const [total, data] = await Promise.all([
      prisma.asientoContable.count({ where }),
      prisma.asientoContable.findMany({
        where, orderBy: [{ fecha: 'desc' }, { numero: 'desc' }],
        skip: (page - 1) * limit, take: limit,
        include: { lineas: { include: { cuentaDebe: true, cuentaHaber: true } }, creador: { select: { nombre: true } } },
      }),
    ]);

    res.json({ data, pagination: { page, total, pages: Math.ceil(total / limit), limit } });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Asiento - detalle
router.get('/asientos/:id', async (req: any, res: Response) => {
  try {
    const asiento = await prisma.asientoContable.findUnique({
      where: { id: req.params.id },
      include: { lineas: { include: { cuentaDebe: true, cuentaHaber: true }, orderBy: { orden: 'asc' } }, creador: { select: { nombre: true } } },
    });
    if (!asiento) return res.status(404).json({ error: 'No encontrado' });
    res.json(asiento);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Cuentas contables
router.get('/cuentas', async (req: any, res: Response) => {
  try {
    const search = (req.query.search as string) || '';
    const tipo = (req.query.tipo as string) || '';
    const where: any = { activa: true };
    if (search) where.OR = [{ codigo: { contains: search } }, { nombre: { contains: search, mode: 'insensitive' } }];
    if (tipo) where.tipo = tipo;
    const cuentas = await prisma.cuentaContable.findMany({ where, orderBy: { codigo: 'asc' }, take: 200 });
    res.json(cuentas);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Crear cuenta contable
router.post('/cuentas', async (req: any, res: Response) => {
  try {
    const { codigo, nombre, tipo, nivel, padre } = req.body;
    const cuenta = await prisma.cuentaContable.create({ data: { codigo, nombre, tipo, nivel: nivel || 1, padre } });
    res.json(cuenta);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Editar cuenta
router.put('/cuentas/:id', async (req: any, res: Response) => {
  try {
    const cuenta = await prisma.cuentaContable.update({ where: { id: req.params.id }, data: req.body });
    res.json(cuenta);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Crear asiento
router.post('/asientos', async (req: any, res: Response) => {
  try {
    const { fecha, concepto, diario, ejercicio, lineas } = req.body;
    const ej = ejercicio || new Date(fecha).getFullYear();
    const lastAsiento = await prisma.asientoContable.findFirst({ where: { ejercicio: ej }, orderBy: { numero: 'desc' } });
    const numero = (lastAsiento?.numero || 0) + 1;

    const asiento = await prisma.asientoContable.create({
      data: {
        numero, ejercicio: ej, fecha: new Date(fecha), concepto, diario: diario || 'DIARIO', creadorId: req.user?.id || req.userId,
        lineas: { create: lineas.map((l: any, i: number) => ({ orden: i + 1, concepto: l.concepto || concepto, cuentaDebeId: l.cuentaDebeId || null, cuentaHaberId: l.cuentaHaberId || null, debe: l.debe || 0, haber: l.haber || 0 })) },
      },
      include: { lineas: { include: { cuentaDebe: true, cuentaHaber: true } } },
    });
    res.json(asiento);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Editar asiento
router.put('/asientos/:id', async (req: any, res: Response) => {
  try {
    const { concepto, fecha, diario, lineas } = req.body;
    const data: any = {};
    if (concepto) data.concepto = concepto;
    if (fecha) data.fecha = new Date(fecha);
    if (diario) data.diario = diario;
    if (lineas) {
      await prisma.asientoLinea.deleteMany({ where: { asientoId: req.params.id } });
      data.lineas = { create: lineas.map((l: any, i: number) => ({ orden: i + 1, concepto: l.concepto || concepto, cuentaDebeId: l.cuentaDebeId || null, cuentaHaberId: l.cuentaHaberId || null, debe: l.debe || 0, haber: l.haber || 0 })) };
    }
    const asiento = await prisma.asientoContable.update({ where: { id: req.params.id }, data, include: { lineas: { include: { cuentaDebe: true, cuentaHaber: true } } } });
    res.json(asiento);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Eliminar asiento
router.delete('/asientos/:id', async (req: any, res: Response) => {
  try {
    await prisma.asientoContable.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Extracto de cuenta
router.get('/cuentas/:id/extracto', async (req: any, res: Response) => {
  try {
    const ejercicio = parseInt(req.query.ejercicio as string) || new Date().getFullYear();
    const lineas = await prisma.asientoLinea.findMany({
      where: { OR: [{ cuentaDebeId: req.params.id }, { cuentaHaberId: req.params.id }], asiento: { ejercicio } },
      include: { asiento: true },
      orderBy: { asiento: { fecha: 'asc' } },
    });
    const cuenta = await prisma.cuentaContable.findUnique({ where: { id: req.params.id } });
    let saldo = 0;
    const movimientos = lineas.map(l => {
      const debe = l.cuentaDebeId === req.params.id ? Number(l.debe || 0) : 0;
      const haber = l.cuentaHaberId === req.params.id ? Number(l.haber || 0) : 0;
      saldo += debe - haber;
      return { fecha: l.asiento.fecha, numero: l.asiento.numero, concepto: l.concepto || l.asiento.concepto, debe, haber, saldo };
    });
    res.json({ cuenta, movimientos, totalDebe: movimientos.reduce((s, m) => s + m.debe, 0), totalHaber: movimientos.reduce((s, m) => s + m.haber, 0), saldoFinal: saldo });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// 11. CONCILIACIÓN BANCARIA
// ============================================

// Cuentas bancarias - CRUD
router.get('/banco/cuentas', async (req: any, res: Response) => {
  try {
    const cuentas = await prisma.cuentaBancaria.findMany({
      orderBy: { nombre: 'asc' },
      include: { _count: { select: { movimientos: true } } },
    });
    res.json(cuentas);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/banco/cuentas', async (req: any, res: Response) => {
  try {
    const cuenta = await prisma.cuentaBancaria.create({ data: req.body });
    res.json(cuenta);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/banco/cuentas/:id', async (req: any, res: Response) => {
  try {
    const cuenta = await prisma.cuentaBancaria.update({ where: { id: req.params.id }, data: req.body });
    res.json(cuenta);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/banco/cuentas/:id', async (req: any, res: Response) => {
  try {
    await prisma.cuentaBancaria.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Movimientos bancarios
router.get('/banco/movimientos', async (req: any, res: Response) => {
  try {
    const cuentaId = req.query.cuentaId as string;
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 30;
    const conciliado = req.query.conciliado as string;

    const where: any = {};
    if (cuentaId) where.cuentaBancariaId = cuentaId;
    if (conciliado === 'true') where.conciliado = true;
    if (conciliado === 'false') where.conciliado = false;

    const [total, data] = await Promise.all([
      prisma.movimientoBancario.count({ where }),
      prisma.movimientoBancario.findMany({
        where, orderBy: { fecha: 'desc' },
        skip: (page - 1) * limit, take: limit,
        include: { cuentaBancaria: { select: { nombre: true } } },
      }),
    ]);
    res.json({ data, total, totalPages: Math.ceil(total / limit), page });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/banco/movimientos', async (req: any, res: Response) => {
  try {
    const mov = await prisma.movimientoBancario.create({ data: { ...req.body, fecha: new Date(req.body.fecha) } });
    // Actualizar saldo cuenta
    await prisma.cuentaBancaria.update({
      where: { id: mov.cuentaBancariaId },
      data: { saldoActual: { increment: mov.importe } },
    });
    res.json(mov);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/banco/movimientos/:id/conciliar', async (req: any, res: Response) => {
  try {
    const mov = await prisma.movimientoBancario.update({
      where: { id: req.params.id },
      data: { conciliado: true, facturaId: req.body.facturaId || null, facturaCompraId: req.body.facturaCompraId || null, cobroId: req.body.cobroId || null, pagoId: req.body.pagoId || null },
    });
    res.json(mov);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/banco/movimientos/:id/desconciliar', async (req: any, res: Response) => {
  try {
    const mov = await prisma.movimientoBancario.update({
      where: { id: req.params.id },
      data: { conciliado: false, facturaId: null, facturaCompraId: null, cobroId: null, pagoId: null },
    });
    res.json(mov);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/banco/movimientos/:id', async (req: any, res: Response) => {
  try {
    const mov = await prisma.movimientoBancario.findUnique({ where: { id: req.params.id } });
    if (mov) {
      await prisma.cuentaBancaria.update({
        where: { id: mov.cuentaBancariaId },
        data: { saldoActual: { decrement: mov.importe } },
      });
      await prisma.movimientoBancario.delete({ where: { id: req.params.id } });
    }
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Resumen conciliación
router.get('/banco/resumen', async (req: any, res: Response) => {
  try {
    const cuentas = await prisma.cuentaBancaria.findMany({ where: { activa: true }, include: { _count: { select: { movimientos: true } } } });
    const pendientes = await prisma.movimientoBancario.count({ where: { conciliado: false } });
    const totalSaldo = cuentas.reduce((s, c) => s + c.saldoActual, 0);
    res.json({ cuentas, pendientes, totalSaldo });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// 12. PRESUPUESTO CONTABLE
// ============================================

router.get('/presupuestos-contables', async (req: any, res: Response) => {
  try {
    const ejercicio = parseInt(req.query.ejercicio as string) || new Date().getFullYear();
    const presupuestos = await prisma.presupuestoContable.findMany({
      where: { ejercicio },
      include: { partidas: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json(presupuestos);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/presupuestos-contables', async (req: any, res: Response) => {
  try {
    const { nombre, ejercicio, observaciones, partidas } = req.body;
    const pres = await prisma.presupuestoContable.create({
      data: {
        nombre, ejercicio, observaciones,
        partidas: partidas ? { create: partidas } : undefined,
      },
      include: { partidas: true },
    });
    res.json(pres);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/presupuestos-contables/:id', async (req: any, res: Response) => {
  try {
    const { partidas, ...data } = req.body;
    if (partidas) {
      await prisma.partidaPresupuesto.deleteMany({ where: { presupuestoId: req.params.id } });
      data.partidas = { create: partidas };
    }
    const pres = await prisma.presupuestoContable.update({
      where: { id: req.params.id }, data,
      include: { partidas: true },
    });
    res.json(pres);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/presupuestos-contables/:id', async (req: any, res: Response) => {
  try {
    await prisma.presupuestoContable.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Ejecución presupuestaria - compara previsto vs real
router.get('/presupuestos-contables/:id/ejecucion', async (req: any, res: Response) => {
  try {
    const pres = await prisma.presupuestoContable.findUnique({
      where: { id: req.params.id },
      include: { partidas: true },
    });
    if (!pres) return res.status(404).json({ error: 'No encontrado' });

    const inicio = new Date(pres.ejercicio, 0, 1);
    const fin = new Date(pres.ejercicio, 11, 31, 23, 59, 59);

    // Get real amounts from asientos
    const lineas = await prisma.asientoLinea.findMany({
      where: { asiento: { ejercicio: pres.ejercicio, fecha: { gte: inicio, lte: fin } } },
    });

    const realesPorCuenta: Record<string, number> = {};
    lineas.forEach(l => {
      if (l.cuentaDebeId) realesPorCuenta[l.cuentaDebeId] = (realesPorCuenta[l.cuentaDebeId] || 0) + Number(l.debe || 0);
      if (l.cuentaHaberId) realesPorCuenta[l.cuentaHaberId] = (realesPorCuenta[l.cuentaHaberId] || 0) + Number(l.haber || 0);
    });

    const partidasConReal = pres.partidas.map(p => ({
      ...p,
      importeReal: realesPorCuenta[p.cuentaContableId] || 0,
      desviacion: (realesPorCuenta[p.cuentaContableId] || 0) - p.importePrevisto,
    }));

    res.json({ ...pres, partidas: partidasConReal });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// 13. MODELOS FISCALES (303/390)
// ============================================

router.get('/modelos-fiscales', async (req: any, res: Response) => {
  try {
    const ejercicio = parseInt(req.query.ejercicio as string) || new Date().getFullYear();
    const modelos = await prisma.modeloFiscal.findMany({
      where: { ejercicio },
      orderBy: [{ tipo: 'asc' }, { periodo: 'asc' }],
    });
    res.json(modelos);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Calcular modelo 303 (IVA trimestral)
router.post('/modelos-fiscales/calcular-303', async (req: any, res: Response) => {
  try {
    const { ejercicio, trimestre } = req.body;
    const mesInicio = (trimestre - 1) * 3;
    const inicio = new Date(ejercicio, mesInicio, 1);
    const fin = new Date(ejercicio, mesInicio + 3, 0, 23, 59, 59);

    // IVA repercutido (ventas)
    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: inicio, lte: fin }, estado: { not: 'ANULADA' } },
      select: { baseImponible: true, totalIva: true },
    });

    // IVA soportado (compras)
    let comprasData: any[] = [];
    try { comprasData = await prisma.facturaCompra.findMany({ where: { fecha: { gte: inicio, lte: fin } }, select: { baseImponible: true, totalIva: true } }); } catch {}

    const baseRepercutido = facturas.reduce((s, f) => s + Number(f.baseImponible || 0), 0);
    const cuotaRepercutida = facturas.reduce((s, f) => s + Number(f.totalIva || 0), 0);
    const baseSoportado = comprasData.reduce((s: number, f: any) => s + Number(f.baseImponible || 0), 0);
    const cuotaSoportada = comprasData.reduce((s: number, f: any) => s + Number(f.totalIva || 0), 0);
    const resultado = cuotaRepercutida - cuotaSoportada;

    const periodo = `${trimestre}T`;
    // Upsert
    const existing = await prisma.modeloFiscal.findFirst({ where: { tipo: '303', ejercicio, periodo } });
    const data = {
      tipo: '303', ejercicio, periodo,
      baseImponibleRepercutido: baseRepercutido, cuotaRepercutida,
      baseImponibleSoportado: baseSoportado, cuotaSoportada, resultado,
      datosJson: { numFacturasVenta: facturas.length, numFacturasCompra: comprasData.length, trimestre },
    };

    const modelo = existing
      ? await prisma.modeloFiscal.update({ where: { id: existing.id }, data })
      : await prisma.modeloFiscal.create({ data });

    res.json(modelo);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// Calcular modelo 390 (resumen anual IVA)
router.post('/modelos-fiscales/calcular-390', async (req: any, res: Response) => {
  try {
    const { ejercicio } = req.body;
    const inicio = new Date(ejercicio, 0, 1);
    const fin = new Date(ejercicio, 11, 31, 23, 59, 59);

    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: inicio, lte: fin }, estado: { not: 'ANULADA' } },
      select: { baseImponible: true, totalIva: true },
    });

    let compras390: any[] = [];
    try { compras390 = await prisma.facturaCompra.findMany({ where: { fecha: { gte: inicio, lte: fin } }, select: { baseImponible: true, totalIva: true } }); } catch {}

    const baseRepercutido = facturas.reduce((s, f) => s + Number(f.baseImponible || 0), 0);
    const cuotaRepercutida = facturas.reduce((s, f) => s + Number(f.totalIva || 0), 0);
    const baseSoportado = compras390.reduce((s: number, f: any) => s + Number(f.baseImponible || 0), 0);
    const cuotaSoportada = compras390.reduce((s: number, f: any) => s + Number(f.totalIva || 0), 0);
    const resultado = cuotaRepercutida - cuotaSoportada;

    const existing = await prisma.modeloFiscal.findFirst({ where: { tipo: '390', ejercicio, periodo: 'ANUAL' } });
    const data = {
      tipo: '390', ejercicio, periodo: 'ANUAL',
      baseImponibleRepercutido: baseRepercutido, cuotaRepercutida,
      baseImponibleSoportado: baseSoportado, cuotaSoportada, resultado,
      datosJson: { numFacturasVenta: facturas.length, numFacturasCompra: compras390.length },
    };

    const modelo = existing
      ? await prisma.modeloFiscal.update({ where: { id: existing.id }, data })
      : await prisma.modeloFiscal.create({ data });

    res.json(modelo);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/modelos-fiscales/:id', async (req: any, res: Response) => {
  try {
    const modelo = await prisma.modeloFiscal.update({ where: { id: req.params.id }, data: req.body });
    res.json(modelo);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/modelos-fiscales/:id', async (req: any, res: Response) => {
  try {
    await prisma.modeloFiscal.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ============================================
// 14. CIERRE DE EJERCICIO
// ============================================

router.get('/cierres', async (req: any, res: Response) => {
  try {
    const cierres = await prisma.cierreEjercicio.findMany({ orderBy: { ejercicio: 'desc' } });
    res.json(cierres);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/cierres', async (req: any, res: Response) => {
  try {
    const { ejercicio } = req.body;
    const userId = req.user?.id || req.userId;

    // Check not already closed
    const existing = await prisma.cierreEjercicio.findUnique({ where: { ejercicio } });
    if (existing) return res.status(400).json({ error: `Ejercicio ${ejercicio} ya está cerrado` });

    const inicio = new Date(ejercicio, 0, 1);
    const fin = new Date(ejercicio, 11, 31, 23, 59, 59);

    // Calculate P&L
    const facturas = await prisma.factura.findMany({
      where: { fecha: { gte: inicio, lte: fin }, estado: { not: 'ANULADA' } },
      select: { baseImponible: true },
    });
    let comprasCierre: any[] = [];
    try { comprasCierre = await prisma.facturaCompra.findMany({ where: { fecha: { gte: inicio, lte: fin } }, select: { baseImponible: true } }); } catch {}

    const totalIngresos = facturas.reduce((s, f) => s + Number(f.baseImponible || 0), 0);
    const totalGastos = comprasCierre.reduce((s: number, f: any) => s + Number(f.baseImponible || 0), 0);
    const resultado = totalIngresos - totalGastos;

    // Create closing entry
    const lastAsiento = await prisma.asientoContable.findFirst({ where: { ejercicio }, orderBy: { numero: 'desc' } });
    const numeroCierre = (lastAsiento?.numero || 0) + 1;

    const asientoCierre = await prisma.asientoContable.create({
      data: {
        numero: numeroCierre, ejercicio, fecha: new Date(ejercicio, 11, 31),
        concepto: `Asiento de cierre ejercicio ${ejercicio}`, diario: 'CIERRE',
        creadorId: userId,
        lineas: { create: [] },
      },
    });

    // Create opening entry for next year
    const asientoApertura = await prisma.asientoContable.create({
      data: {
        numero: 1, ejercicio: ejercicio + 1, fecha: new Date(ejercicio + 1, 0, 1),
        concepto: `Asiento de apertura ejercicio ${ejercicio + 1}`, diario: 'APERTURA',
        creadorId: userId,
        lineas: { create: [] },
      },
    });

    const cierre = await prisma.cierreEjercicio.create({
      data: {
        ejercicio, totalIngresos, totalGastos, resultado,
        asientoCierreId: asientoCierre.id, asientoAperturaId: asientoApertura.id,
        usuarioId: userId,
      },
    });

    res.json(cierre);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/cierres/:id', async (req: any, res: Response) => {
  try {
    const cierre = await prisma.cierreEjercicio.findUnique({ where: { id: req.params.id } });
    if (cierre) {
      // Remove associated entries
      if (cierre.asientoCierreId) await prisma.asientoContable.delete({ where: { id: cierre.asientoCierreId } }).catch(() => {});
      if (cierre.asientoAperturaId) await prisma.asientoContable.delete({ where: { id: cierre.asientoAperturaId } }).catch(() => {});
      await prisma.cierreEjercicio.delete({ where: { id: req.params.id } });
    }
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ========== PLAN GENERAL CONTABLE (PGC) SEED ==========
const PGC_CUENTAS = [
  // Grupo 1 - Financiación básica
  { codigo: '1', nombre: 'Financiación básica', tipo: 'PASIVO', nivel: 1 },
  { codigo: '10', nombre: 'Capital', tipo: 'PATRIMONIO', nivel: 2 },
  { codigo: '100', nombre: 'Capital social', tipo: 'PATRIMONIO', nivel: 3 },
  { codigo: '11', nombre: 'Reservas y otros instrumentos de patrimonio', tipo: 'PATRIMONIO', nivel: 2 },
  { codigo: '112', nombre: 'Reserva legal', tipo: 'PATRIMONIO', nivel: 3 },
  { codigo: '113', nombre: 'Reservas voluntarias', tipo: 'PATRIMONIO', nivel: 3 },
  { codigo: '118', nombre: 'Aportaciones de socios', tipo: 'PATRIMONIO', nivel: 3 },
  { codigo: '12', nombre: 'Resultados pendientes de aplicación', tipo: 'PATRIMONIO', nivel: 2 },
  { codigo: '120', nombre: 'Remanente', tipo: 'PATRIMONIO', nivel: 3 },
  { codigo: '121', nombre: 'Resultados negativos ejercicios anteriores', tipo: 'PATRIMONIO', nivel: 3 },
  { codigo: '129', nombre: 'Resultado del ejercicio', tipo: 'PATRIMONIO', nivel: 3 },
  { codigo: '13', nombre: 'Subvenciones, donaciones y ajustes', tipo: 'PATRIMONIO', nivel: 2 },
  { codigo: '130', nombre: 'Subvenciones oficiales de capital', tipo: 'PATRIMONIO', nivel: 3 },
  { codigo: '17', nombre: 'Deudas a largo plazo', tipo: 'PASIVO', nivel: 2 },
  { codigo: '170', nombre: 'Deudas a l/p con entidades de crédito', tipo: 'PASIVO', nivel: 3 },
  { codigo: '171', nombre: 'Deudas a l/p', tipo: 'PASIVO', nivel: 3 },
  { codigo: '175', nombre: 'Efectos a pagar a l/p', tipo: 'PASIVO', nivel: 3 },
  // Grupo 2 - Activo no corriente
  { codigo: '2', nombre: 'Activo no corriente', tipo: 'ACTIVO', nivel: 1 },
  { codigo: '20', nombre: 'Inmovilizaciones intangibles', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '200', nombre: 'Investigación', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '201', nombre: 'Desarrollo', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '203', nombre: 'Propiedad industrial', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '206', nombre: 'Aplicaciones informáticas', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '21', nombre: 'Inmovilizaciones materiales', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '210', nombre: 'Terrenos y bienes naturales', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '211', nombre: 'Construcciones', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '212', nombre: 'Instalaciones técnicas', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '213', nombre: 'Maquinaria', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '214', nombre: 'Utillaje', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '216', nombre: 'Mobiliario', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '217', nombre: 'Equipos para procesos de información', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '218', nombre: 'Elementos de transporte', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '28', nombre: 'Amortización acumulada del inmovilizado', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '280', nombre: 'Amortización acumulada inmovilizado intangible', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '281', nombre: 'Amortización acumulada inmovilizado material', tipo: 'ACTIVO', nivel: 3 },
  // Grupo 3 - Existencias
  { codigo: '3', nombre: 'Existencias', tipo: 'ACTIVO', nivel: 1 },
  { codigo: '30', nombre: 'Comerciales', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '300', nombre: 'Mercaderías A', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '31', nombre: 'Materias primas', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '310', nombre: 'Materias primas A', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '35', nombre: 'Productos terminados', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '350', nombre: 'Productos terminados A', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '39', nombre: 'Deterioro de valor de existencias', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '390', nombre: 'Deterioro de valor de mercaderías', tipo: 'ACTIVO', nivel: 3 },
  // Grupo 4 - Acreedores y deudores
  { codigo: '4', nombre: 'Acreedores y deudores por operaciones comerciales', tipo: 'ACTIVO', nivel: 1 },
  { codigo: '40', nombre: 'Proveedores', tipo: 'PASIVO', nivel: 2 },
  { codigo: '400', nombre: 'Proveedores', tipo: 'PASIVO', nivel: 3 },
  { codigo: '401', nombre: 'Proveedores, efectos comerciales a pagar', tipo: 'PASIVO', nivel: 3 },
  { codigo: '407', nombre: 'Anticipos a proveedores', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '41', nombre: 'Acreedores varios', tipo: 'PASIVO', nivel: 2 },
  { codigo: '410', nombre: 'Acreedores por prestaciones de servicios', tipo: 'PASIVO', nivel: 3 },
  { codigo: '43', nombre: 'Clientes', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '430', nombre: 'Clientes', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '431', nombre: 'Clientes, efectos comerciales a cobrar', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '435', nombre: 'Clientes de dudoso cobro', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '437', nombre: 'Envases y embalajes a devolver por clientes', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '438', nombre: 'Anticipos de clientes', tipo: 'PASIVO', nivel: 3 },
  { codigo: '44', nombre: 'Deudores varios', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '440', nombre: 'Deudores', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '47', nombre: 'Administraciones Públicas', tipo: 'PASIVO', nivel: 2 },
  { codigo: '470', nombre: 'Hacienda Pública, deudora por IVA', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '471', nombre: 'Organismos de la Seguridad Social, deudores', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '472', nombre: 'Hacienda Pública, IVA soportado', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '473', nombre: 'Hacienda Pública, retenciones y pagos a cuenta', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '475', nombre: 'Hacienda Pública, acreedora por IVA', tipo: 'PASIVO', nivel: 3 },
  { codigo: '476', nombre: 'Organismos de la Seguridad Social, acreedores', tipo: 'PASIVO', nivel: 3 },
  { codigo: '477', nombre: 'Hacienda Pública, IVA repercutido', tipo: 'PASIVO', nivel: 3 },
  { codigo: '4750', nombre: 'Hacienda Pública, acreedora por retenciones', tipo: 'PASIVO', nivel: 4 },
  { codigo: '4751', nombre: 'Hacienda Pública, acreedora por IRPF', tipo: 'PASIVO', nivel: 4 },
  { codigo: '48', nombre: 'Ajustes por periodificación', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '480', nombre: 'Gastos anticipados', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '485', nombre: 'Ingresos anticipados', tipo: 'PASIVO', nivel: 3 },
  { codigo: '49', nombre: 'Deterioro de valor de créditos comerciales', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '490', nombre: 'Deterioro de valor de créditos por operaciones comerciales', tipo: 'ACTIVO', nivel: 3 },
  // Grupo 5 - Cuentas financieras
  { codigo: '5', nombre: 'Cuentas financieras', tipo: 'ACTIVO', nivel: 1 },
  { codigo: '52', nombre: 'Deudas a corto plazo', tipo: 'PASIVO', nivel: 2 },
  { codigo: '520', nombre: 'Deudas a c/p con entidades de crédito', tipo: 'PASIVO', nivel: 3 },
  { codigo: '521', nombre: 'Deudas a c/p', tipo: 'PASIVO', nivel: 3 },
  { codigo: '523', nombre: 'Proveedores de inmovilizado a c/p', tipo: 'PASIVO', nivel: 3 },
  { codigo: '525', nombre: 'Efectos a pagar a c/p', tipo: 'PASIVO', nivel: 3 },
  { codigo: '55', nombre: 'Otras cuentas no bancarias', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '551', nombre: 'Cuenta corriente con socios y administradores', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '555', nombre: 'Partidas pendientes de aplicación', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '57', nombre: 'Tesorería', tipo: 'ACTIVO', nivel: 2 },
  { codigo: '570', nombre: 'Caja, euros', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '572', nombre: 'Bancos e instituciones de crédito c/c vista, euros', tipo: 'ACTIVO', nivel: 3 },
  { codigo: '573', nombre: 'Bancos e instituciones de crédito c/ahorro, euros', tipo: 'ACTIVO', nivel: 3 },
  // Grupo 6 - Compras y gastos
  { codigo: '6', nombre: 'Compras y gastos', tipo: 'GASTO', nivel: 1 },
  { codigo: '60', nombre: 'Compras', tipo: 'GASTO', nivel: 2 },
  { codigo: '600', nombre: 'Compras de mercaderías', tipo: 'GASTO', nivel: 3 },
  { codigo: '601', nombre: 'Compras de materias primas', tipo: 'GASTO', nivel: 3 },
  { codigo: '602', nombre: 'Compras de otros aprovisionamientos', tipo: 'GASTO', nivel: 3 },
  { codigo: '606', nombre: 'Descuentos sobre compras por pronto pago', tipo: 'GASTO', nivel: 3 },
  { codigo: '608', nombre: 'Devoluciones de compras', tipo: 'GASTO', nivel: 3 },
  { codigo: '609', nombre: 'Rappels por compras', tipo: 'GASTO', nivel: 3 },
  { codigo: '61', nombre: 'Variación de existencias', tipo: 'GASTO', nivel: 2 },
  { codigo: '610', nombre: 'Variación de existencias de mercaderías', tipo: 'GASTO', nivel: 3 },
  { codigo: '62', nombre: 'Servicios exteriores', tipo: 'GASTO', nivel: 2 },
  { codigo: '620', nombre: 'Gastos en investigación y desarrollo', tipo: 'GASTO', nivel: 3 },
  { codigo: '621', nombre: 'Arrendamientos y cánones', tipo: 'GASTO', nivel: 3 },
  { codigo: '622', nombre: 'Reparaciones y conservación', tipo: 'GASTO', nivel: 3 },
  { codigo: '623', nombre: 'Servicios de profesionales independientes', tipo: 'GASTO', nivel: 3 },
  { codigo: '624', nombre: 'Transportes', tipo: 'GASTO', nivel: 3 },
  { codigo: '625', nombre: 'Primas de seguros', tipo: 'GASTO', nivel: 3 },
  { codigo: '626', nombre: 'Servicios bancarios y similares', tipo: 'GASTO', nivel: 3 },
  { codigo: '627', nombre: 'Publicidad, propaganda y relaciones públicas', tipo: 'GASTO', nivel: 3 },
  { codigo: '628', nombre: 'Suministros', tipo: 'GASTO', nivel: 3 },
  { codigo: '629', nombre: 'Otros servicios', tipo: 'GASTO', nivel: 3 },
  { codigo: '63', nombre: 'Tributos', tipo: 'GASTO', nivel: 2 },
  { codigo: '630', nombre: 'Impuesto sobre beneficios', tipo: 'GASTO', nivel: 3 },
  { codigo: '631', nombre: 'Otros tributos', tipo: 'GASTO', nivel: 3 },
  { codigo: '64', nombre: 'Gastos de personal', tipo: 'GASTO', nivel: 2 },
  { codigo: '640', nombre: 'Sueldos y salarios', tipo: 'GASTO', nivel: 3 },
  { codigo: '641', nombre: 'Indemnizaciones', tipo: 'GASTO', nivel: 3 },
  { codigo: '642', nombre: 'Seguridad Social a cargo de la empresa', tipo: 'GASTO', nivel: 3 },
  { codigo: '649', nombre: 'Otros gastos sociales', tipo: 'GASTO', nivel: 3 },
  { codigo: '65', nombre: 'Otros gastos de gestión', tipo: 'GASTO', nivel: 2 },
  { codigo: '650', nombre: 'Pérdidas de créditos comerciales incobrables', tipo: 'GASTO', nivel: 3 },
  { codigo: '659', nombre: 'Otras pérdidas en gestión corriente', tipo: 'GASTO', nivel: 3 },
  { codigo: '66', nombre: 'Gastos financieros', tipo: 'GASTO', nivel: 2 },
  { codigo: '662', nombre: 'Intereses de deudas', tipo: 'GASTO', nivel: 3 },
  { codigo: '665', nombre: 'Intereses por descuento de efectos', tipo: 'GASTO', nivel: 3 },
  { codigo: '669', nombre: 'Otros gastos financieros', tipo: 'GASTO', nivel: 3 },
  { codigo: '67', nombre: 'Pérdidas de inmovilizado y gastos excepcionales', tipo: 'GASTO', nivel: 2 },
  { codigo: '671', nombre: 'Pérdidas procedentes del inmovilizado material', tipo: 'GASTO', nivel: 3 },
  { codigo: '678', nombre: 'Gastos excepcionales', tipo: 'GASTO', nivel: 3 },
  { codigo: '68', nombre: 'Dotaciones para amortizaciones', tipo: 'GASTO', nivel: 2 },
  { codigo: '680', nombre: 'Amortización del inmovilizado intangible', tipo: 'GASTO', nivel: 3 },
  { codigo: '681', nombre: 'Amortización del inmovilizado material', tipo: 'GASTO', nivel: 3 },
  { codigo: '69', nombre: 'Pérdidas por deterioro', tipo: 'GASTO', nivel: 2 },
  { codigo: '694', nombre: 'Pérdidas por deterioro de créditos comerciales', tipo: 'GASTO', nivel: 3 },
  // Grupo 7 - Ventas e ingresos
  { codigo: '7', nombre: 'Ventas e ingresos', tipo: 'INGRESO', nivel: 1 },
  { codigo: '70', nombre: 'Ventas', tipo: 'INGRESO', nivel: 2 },
  { codigo: '700', nombre: 'Ventas de mercaderías', tipo: 'INGRESO', nivel: 3 },
  { codigo: '701', nombre: 'Ventas de productos terminados', tipo: 'INGRESO', nivel: 3 },
  { codigo: '705', nombre: 'Prestaciones de servicios', tipo: 'INGRESO', nivel: 3 },
  { codigo: '706', nombre: 'Descuentos sobre ventas por pronto pago', tipo: 'INGRESO', nivel: 3 },
  { codigo: '708', nombre: 'Devoluciones de ventas', tipo: 'INGRESO', nivel: 3 },
  { codigo: '709', nombre: 'Rappels sobre ventas', tipo: 'INGRESO', nivel: 3 },
  { codigo: '71', nombre: 'Variación de existencias', tipo: 'INGRESO', nivel: 2 },
  { codigo: '710', nombre: 'Variación de existencias de productos terminados', tipo: 'INGRESO', nivel: 3 },
  { codigo: '73', nombre: 'Trabajos realizados para la empresa', tipo: 'INGRESO', nivel: 2 },
  { codigo: '730', nombre: 'Trabajos realizados para el inmovilizado intangible', tipo: 'INGRESO', nivel: 3 },
  { codigo: '731', nombre: 'Trabajos realizados para el inmovilizado material', tipo: 'INGRESO', nivel: 3 },
  { codigo: '74', nombre: 'Subvenciones, donaciones y legados', tipo: 'INGRESO', nivel: 2 },
  { codigo: '740', nombre: 'Subvenciones, donaciones y legados a la explotación', tipo: 'INGRESO', nivel: 3 },
  { codigo: '75', nombre: 'Otros ingresos de gestión', tipo: 'INGRESO', nivel: 2 },
  { codigo: '752', nombre: 'Ingresos por arrendamientos', tipo: 'INGRESO', nivel: 3 },
  { codigo: '759', nombre: 'Ingresos por servicios diversos', tipo: 'INGRESO', nivel: 3 },
  { codigo: '76', nombre: 'Ingresos financieros', tipo: 'INGRESO', nivel: 2 },
  { codigo: '762', nombre: 'Ingresos de créditos', tipo: 'INGRESO', nivel: 3 },
  { codigo: '769', nombre: 'Otros ingresos financieros', tipo: 'INGRESO', nivel: 3 },
  { codigo: '77', nombre: 'Beneficios de inmovilizado y ingresos excepcionales', tipo: 'INGRESO', nivel: 2 },
  { codigo: '771', nombre: 'Beneficios procedentes del inmovilizado material', tipo: 'INGRESO', nivel: 3 },
  { codigo: '778', nombre: 'Ingresos excepcionales', tipo: 'INGRESO', nivel: 3 },
  { codigo: '79', nombre: 'Excesos y aplicaciones de provisiones', tipo: 'INGRESO', nivel: 2 },
  { codigo: '794', nombre: 'Reversión del deterioro de créditos comerciales', tipo: 'INGRESO', nivel: 3 },
];

router.post('/pgc/seed', async (req: any, res: Response) => {
  try {
    let creadas = 0;
    let existentes = 0;
    for (const c of PGC_CUENTAS) {
      const existing = await prisma.cuentaContable.findUnique({ where: { codigo: c.codigo } });
      if (existing) { existentes++; continue; }
      const parentCode = c.codigo.length > 1 ? c.codigo.slice(0, -1) : null;
      const parent = parentCode ? await prisma.cuentaContable.findUnique({ where: { codigo: parentCode } }) : null;
      await prisma.cuentaContable.create({
        data: { codigo: c.codigo, nombre: c.nombre, tipo: c.tipo as any, nivel: c.nivel, padre: parentCode, parentId: parent?.id || null },
      });
      creadas++;
    }
    res.json({ creadas, existentes, total: PGC_CUENTAS.length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/pgc/arbol', async (_req: any, res: Response) => {
  try {
    const cuentas = await prisma.cuentaContable.findMany({ orderBy: { codigo: 'asc' }, where: { activa: true } });
    const byCode = new Map(cuentas.map(c => [c.codigo, c]));
    const roots: any[] = [];
    const childMap = new Map<string, any[]>();

    for (const c of cuentas) {
      const parentCode = c.padre || (c.codigo.length > 1 ? c.codigo.slice(0, -1) : null);
      if (parentCode && byCode.has(parentCode)) {
        if (!childMap.has(parentCode)) childMap.set(parentCode, []);
        childMap.get(parentCode)!.push(c);
      } else {
        roots.push(c);
      }
    }

    function buildTree(node: any): any {
      const children = childMap.get(node.codigo) || [];
      return { ...node, hijas: children.map(buildTree) };
    }
    res.json(roots.map(buildTree));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ========== AUTO-GENERATE ASIENTOS FROM FACTURAS ==========
async function getOrCreateCuenta(codigo: string, nombre: string, tipo: string) {
  let cuenta = await prisma.cuentaContable.findUnique({ where: { codigo } });
  if (!cuenta) {
    const parentCode = codigo.length > 1 ? codigo.slice(0, -1) : null;
    const parent = parentCode ? await prisma.cuentaContable.findUnique({ where: { codigo: parentCode } }) : null;
    cuenta = await prisma.cuentaContable.create({
      data: { codigo, nombre, tipo: tipo as any, nivel: codigo.length, padre: parentCode, parentId: parent?.id || null },
    });
  }
  return cuenta;
}

async function nextNumeroAsiento(ejercicio: number): Promise<number> {
  const last = await prisma.asientoContable.findFirst({ where: { ejercicio }, orderBy: { numero: 'desc' } });
  return (last?.numero || 0) + 1;
}

router.post('/auto-asiento/factura-venta/:id', async (req: any, res: Response) => {
  try {
    const factura = await prisma.factura.findUnique({
      where: { id: req.params.id },
      include: { cliente: true, lineas: true },
    });
    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });

    const existente = await prisma.asientoContable.findFirst({
      where: { documentoTipo: 'FACTURA_VENTA', documentoId: factura.id },
    });
    if (existente) return res.status(409).json({ error: 'Ya existe asiento para esta factura', asientoId: existente.id });

    const ejercicio = factura.fecha.getFullYear();
    const numero = await nextNumeroAsiento(ejercicio);

    const cta430 = await getOrCreateCuenta('430', 'Clientes', 'ACTIVO');
    const cta700 = await getOrCreateCuenta('700', 'Ventas de mercaderías', 'INGRESO');
    const cta477 = await getOrCreateCuenta('477', 'Hacienda Pública, IVA repercutido', 'PASIVO');

    const lineas: any[] = [];
    let orden = 1;

    lineas.push({
      orden: orden++,
      cuentaDebeId: cta430.id,
      debe: factura.total,
      haber: 0,
      concepto: `Cliente: ${factura.cliente?.nombre || 'N/A'}`,
    });

    lineas.push({
      orden: orden++,
      cuentaHaberId: cta700.id,
      debe: 0,
      haber: factura.baseImponible,
      concepto: 'Venta mercaderías',
    });

    if (factura.totalIva > 0) {
      lineas.push({
        orden: orden++,
        cuentaHaberId: cta477.id,
        debe: 0,
        haber: factura.totalIva,
        concepto: 'IVA repercutido',
      });
    }

    if (factura.importeRetencion > 0) {
      const cta4751 = await getOrCreateCuenta('4751', 'Hacienda Pública, acreedora por IRPF', 'PASIVO');
      lineas.push({
        orden: orden++,
        cuentaDebeId: cta4751.id,
        debe: factura.importeRetencion,
        haber: 0,
        concepto: 'Retención IRPF',
      });
    }

    const asiento = await prisma.asientoContable.create({
      data: {
        numero, ejercicio,
        fecha: factura.fecha,
        concepto: `Fra. venta ${factura.numeroCompleto}`,
        diario: 'VENTAS',
        documentoTipo: 'FACTURA_VENTA',
        documentoId: factura.id,
        creadorId: req.user.id,
        lineas: { create: lineas },
      },
      include: { lineas: true },
    });

    res.json(asiento);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/auto-asiento/factura-compra/:id', async (req: any, res: Response) => {
  try {
    const factura = await prisma.facturaCompra.findUnique({
      where: { id: req.params.id },
      include: { proveedor: true, lineas: true },
    });
    if (!factura) return res.status(404).json({ error: 'Factura de compra no encontrada' });

    const existente = await prisma.asientoContable.findFirst({
      where: { documentoTipo: 'FACTURA_COMPRA', documentoId: factura.id },
    });
    if (existente) return res.status(409).json({ error: 'Ya existe asiento para esta factura', asientoId: existente.id });

    const ejercicio = factura.fecha.getFullYear();
    const numero = await nextNumeroAsiento(ejercicio);

    const cta400 = await getOrCreateCuenta('400', 'Proveedores', 'PASIVO');
    const cta600 = await getOrCreateCuenta('600', 'Compras de mercaderías', 'GASTO');
    const cta472 = await getOrCreateCuenta('472', 'Hacienda Pública, IVA soportado', 'ACTIVO');

    const lineas: any[] = [];
    let orden = 1;

    lineas.push({
      orden: orden++,
      cuentaDebeId: cta600.id,
      debe: factura.baseImponible,
      haber: 0,
      concepto: 'Compra mercaderías',
    });

    if (factura.totalIva > 0) {
      lineas.push({
        orden: orden++,
        cuentaDebeId: cta472.id,
        debe: factura.totalIva,
        haber: 0,
        concepto: 'IVA soportado',
      });
    }

    lineas.push({
      orden: orden++,
      cuentaHaberId: cta400.id,
      debe: 0,
      haber: factura.total,
      concepto: `Proveedor: ${factura.proveedor?.nombre || 'N/A'}`,
    });

    const asiento = await prisma.asientoContable.create({
      data: {
        numero, ejercicio,
        fecha: factura.fecha,
        concepto: `Fra. compra ${factura.numeroProveedor}`,
        diario: 'COMPRAS',
        documentoTipo: 'FACTURA_COMPRA',
        documentoId: factura.id,
        creadorId: req.user.id,
        lineas: { create: lineas },
      },
      include: { lineas: true },
    });

    res.json(asiento);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/auto-asiento/cobro/:id', async (req: any, res: Response) => {
  try {
    const cobro = await prisma.cobro.findUnique({
      where: { id: req.params.id },
      include: { factura: { include: { cliente: true } } },
    });
    if (!cobro) return res.status(404).json({ error: 'Cobro no encontrado' });

    const existente = await prisma.asientoContable.findFirst({
      where: { documentoTipo: 'COBRO', documentoId: cobro.id },
    });
    if (existente) return res.status(409).json({ error: 'Ya existe asiento para este cobro', asientoId: existente.id });

    const ejercicio = cobro.fecha.getFullYear();
    const numero = await nextNumeroAsiento(ejercicio);

    const cta572 = await getOrCreateCuenta('572', 'Bancos c/c vista', 'ACTIVO');
    const cta430 = await getOrCreateCuenta('430', 'Clientes', 'ACTIVO');

    const asiento = await prisma.asientoContable.create({
      data: {
        numero, ejercicio,
        fecha: cobro.fecha,
        concepto: `Cobro fra. ${cobro.factura?.numeroCompleto || cobro.id}`,
        diario: 'COBROS',
        documentoTipo: 'COBRO',
        documentoId: cobro.id,
        creadorId: req.user.id,
        lineas: {
          create: [
            { orden: 1, cuentaDebeId: cta572.id, debe: cobro.importe, haber: 0, concepto: 'Cobro en banco' },
            { orden: 2, cuentaHaberId: cta430.id, debe: 0, haber: cobro.importe, concepto: `Cliente: ${cobro.factura?.cliente?.nombre || 'N/A'}` },
          ],
        },
      },
      include: { lineas: true },
    });

    res.json(asiento);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/auto-asiento/generar-masivo', async (req: any, res: Response) => {
  try {
    const { ejercicio, tipo } = req.body;
    const ej = ejercicio || new Date().getFullYear();
    const inicio = new Date(ej, 0, 1);
    const fin = new Date(ej, 11, 31, 23, 59, 59);
    let generados = 0;
    let existentes = 0;

    if (!tipo || tipo === 'ventas') {
      const facturas = await prisma.factura.findMany({
        where: { fecha: { gte: inicio, lte: fin }, estado: { not: 'ANULADA' } },
        include: { cliente: true, lineas: true },
      });
      for (const f of facturas) {
        const ya = await prisma.asientoContable.findFirst({ where: { documentoTipo: 'FACTURA_VENTA', documentoId: f.id } });
        if (ya) { existentes++; continue; }
        const numero = await nextNumeroAsiento(ej);
        const cta430 = await getOrCreateCuenta('430', 'Clientes', 'ACTIVO');
        const cta700 = await getOrCreateCuenta('700', 'Ventas de mercaderías', 'INGRESO');
        const cta477 = await getOrCreateCuenta('477', 'Hacienda Pública, IVA repercutido', 'PASIVO');
        const lineas: any[] = [
          { orden: 1, cuentaDebeId: cta430.id, debe: f.total, haber: 0, concepto: `Cliente: ${f.cliente?.nombre || ''}` },
          { orden: 2, cuentaHaberId: cta700.id, debe: 0, haber: f.baseImponible, concepto: 'Venta' },
        ];
        if (f.totalIva > 0) lineas.push({ orden: 3, cuentaHaberId: cta477.id, debe: 0, haber: f.totalIva, concepto: 'IVA repercutido' });
        await prisma.asientoContable.create({
          data: { numero, ejercicio: ej, fecha: f.fecha, concepto: `Fra. ${f.numeroCompleto}`, diario: 'VENTAS', documentoTipo: 'FACTURA_VENTA', documentoId: f.id, creadorId: req.user.id, lineas: { create: lineas } },
        });
        generados++;
      }
    }

    if (!tipo || tipo === 'compras') {
      const facturas = await prisma.facturaCompra.findMany({
        where: { fecha: { gte: inicio, lte: fin } },
        include: { proveedor: true, lineas: true },
      });
      for (const f of facturas) {
        const ya = await prisma.asientoContable.findFirst({ where: { documentoTipo: 'FACTURA_COMPRA', documentoId: f.id } });
        if (ya) { existentes++; continue; }
        const numero = await nextNumeroAsiento(ej);
        const cta400 = await getOrCreateCuenta('400', 'Proveedores', 'PASIVO');
        const cta600 = await getOrCreateCuenta('600', 'Compras de mercaderías', 'GASTO');
        const cta472 = await getOrCreateCuenta('472', 'Hacienda Pública, IVA soportado', 'ACTIVO');
        const lineas: any[] = [
          { orden: 1, cuentaDebeId: cta600.id, debe: f.baseImponible, haber: 0, concepto: 'Compra' },
        ];
        if (f.totalIva > 0) lineas.push({ orden: 2, cuentaDebeId: cta472.id, debe: f.totalIva, haber: 0, concepto: 'IVA soportado' });
        lineas.push({ orden: lineas.length + 1, cuentaHaberId: cta400.id, debe: 0, haber: f.total, concepto: `Proveedor: ${f.proveedor?.nombre || ''}` });
        await prisma.asientoContable.create({
          data: { numero, ejercicio: ej, fecha: f.fecha, concepto: `Fra. compra ${f.numeroProveedor}`, diario: 'COMPRAS', documentoTipo: 'FACTURA_COMPRA', documentoId: f.id, creadorId: req.user.id, lineas: { create: lineas } },
        });
        generados++;
      }
    }

    if (!tipo || tipo === 'cobros') {
      const cobros = await prisma.cobro.findMany({
        where: { fecha: { gte: inicio, lte: fin } },
        include: { factura: { include: { cliente: true } } },
      });
      for (const c of cobros) {
        const ya = await prisma.asientoContable.findFirst({ where: { documentoTipo: 'COBRO', documentoId: c.id } });
        if (ya) { existentes++; continue; }
        const numero = await nextNumeroAsiento(ej);
        const cta572 = await getOrCreateCuenta('572', 'Bancos c/c vista', 'ACTIVO');
        const cta430 = await getOrCreateCuenta('430', 'Clientes', 'ACTIVO');
        await prisma.asientoContable.create({
          data: { numero, ejercicio: ej, fecha: c.fecha, concepto: `Cobro fra. ${c.factura?.numeroCompleto || c.id}`, diario: 'COBROS', documentoTipo: 'COBRO', documentoId: c.id, creadorId: req.user.id, lineas: { create: [
            { orden: 1, cuentaDebeId: cta572.id, debe: c.importe, haber: 0, concepto: 'Cobro en banco' },
            { orden: 2, cuentaHaberId: cta430.id, debe: 0, haber: c.importe, concepto: `Cliente: ${c.factura?.cliente?.nombre || ''}` },
          ] } },
        });
        generados++;
      }
    }

    res.json({ generados, existentes });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ========== LIBRO DE IVA ==========
router.get('/libro-iva', async (req: any, res: Response) => {
  try {
    const ejercicio = parseInt(req.query.ejercicio as string) || new Date().getFullYear();
    const trimestre = parseInt(req.query.trimestre as string) || 0;

    let inicio: Date, fin: Date;
    if (trimestre >= 1 && trimestre <= 4) {
      inicio = new Date(ejercicio, (trimestre - 1) * 3, 1);
      fin = new Date(ejercicio, trimestre * 3, 0, 23, 59, 59);
    } else {
      inicio = new Date(ejercicio, 0, 1);
      fin = new Date(ejercicio, 11, 31, 23, 59, 59);
    }

    const [facturasVenta, facturasCompra] = await Promise.all([
      prisma.factura.findMany({
        where: { fecha: { gte: inicio, lte: fin }, estado: { not: 'ANULADA' } },
        include: { cliente: true },
        orderBy: { fecha: 'asc' },
      }),
      prisma.facturaCompra.findMany({
        where: { fecha: { gte: inicio, lte: fin } },
        include: { proveedor: true },
        orderBy: { fecha: 'asc' },
      }),
    ]);

    const repercutido = facturasVenta.map(f => ({
      id: f.id,
      fecha: f.fecha,
      numero: f.numeroCompleto,
      tercero: f.cliente?.nombre || '',
      cif: f.cliente?.cifNif || '',
      base: f.baseImponible,
      tipoIva: f.baseImponible > 0 ? Math.round((f.totalIva / f.baseImponible) * 100) : 0,
      cuotaIva: f.totalIva,
      retencion: f.importeRetencion || 0,
      total: f.total,
    }));

    const soportado = facturasCompra.map(f => ({
      id: f.id,
      fecha: f.fecha,
      numero: f.numeroProveedor,
      tercero: f.proveedor?.nombre || '',
      cif: f.proveedor?.cifNif || '',
      base: f.baseImponible,
      tipoIva: f.baseImponible > 0 ? Math.round((f.totalIva / f.baseImponible) * 100) : 0,
      cuotaIva: f.totalIva,
      retencion: 0,
      total: f.total,
    }));

    const totalRepBase = repercutido.reduce((s, r) => s + r.base, 0);
    const totalRepIva = repercutido.reduce((s, r) => s + r.cuotaIva, 0);
    const totalSopBase = soportado.reduce((s, r) => s + r.base, 0);
    const totalSopIva = soportado.reduce((s, r) => s + r.cuotaIva, 0);

    res.json({
      ejercicio,
      trimestre: trimestre || 'anual',
      repercutido: { registros: repercutido, totalBase: totalRepBase, totalIva: totalRepIva, total: repercutido.reduce((s, r) => s + r.total, 0) },
      soportado: { registros: soportado, totalBase: totalSopBase, totalIva: totalSopIva, total: soportado.reduce((s, r) => s + r.total, 0) },
      liquidacion: totalRepIva - totalSopIva,
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;