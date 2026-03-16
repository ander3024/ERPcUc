import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

function calcularProximaFactura(fecha: Date, periodicidad: string): Date {
  const d = new Date(fecha);
  switch (periodicidad) {
    case 'mensual': d.setMonth(d.getMonth() + 1); break;
    case 'trimestral': d.setMonth(d.getMonth() + 3); break;
    case 'semestral': d.setMonth(d.getMonth() + 6); break;
    case 'anual': d.setFullYear(d.getFullYear() + 1); break;
  }
  return d;
}

async function generarNumeroContrato(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.contrato.count({ where: { numero: { startsWith: `CON-${year}` } } });
  return `CON-${year}-${String(count + 1).padStart(4, '0')}`;
}

// GET /
router.get('/', async (req: any, res: Response) => {
  try {
    const where: any = {};
    if (req.query.estado) where.estado = req.query.estado;
    const contratos = await prisma.contrato.findMany({
      where, include: { cliente: { select: { id: true, nombre: true } }, _count: { select: { facturas: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json(contratos);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /
router.post('/', async (req: any, res: Response) => {
  try {
    const { clienteId, nombre, descripcion, periodicidad, importeBase, iva, fechaInicio, fechaFin, diasAntelacion, autoFacturar } = req.body;
    if (!clienteId || !nombre || !periodicidad || importeBase === undefined) {
      return res.status(400).json({ error: 'clienteId, nombre, periodicidad e importeBase son obligatorios' });
    }
    const ivaNum = iva || 21;
    const total = importeBase * (1 + ivaNum / 100);
    const inicio = new Date(fechaInicio || new Date());
    const numero = await generarNumeroContrato();
    const contrato = await prisma.contrato.create({
      data: {
        numero, clienteId, nombre, descripcion, periodicidad, importeBase, iva: ivaNum, total,
        fechaInicio: inicio, fechaFin: fechaFin ? new Date(fechaFin) : null,
        proximaFactura: calcularProximaFactura(inicio, periodicidad),
        diasAntelacion: diasAntelacion || 7, autoFacturar: autoFacturar !== false
      },
      include: { cliente: { select: { id: true, nombre: true } } }
    });
    res.status(201).json(contrato);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /:id
router.get('/:id', async (req: any, res: Response) => {
  try {
    const contrato = await prisma.contrato.findUniqueOrThrow({
      where: { id: req.params.id },
      include: { cliente: { select: { id: true, nombre: true } }, facturas: { orderBy: { createdAt: 'desc' } } }
    });
    res.json(contrato);
  } catch (e: any) { res.status(404).json({ error: 'Contrato no encontrado' }); }
});

// PUT /:id
router.put('/:id', async (req: any, res: Response) => {
  try {
    const data: any = {};
    ['nombre', 'descripcion', 'estado', 'periodicidad', 'importeBase', 'iva', 'diasAntelacion', 'autoFacturar'].forEach(f => {
      if (req.body[f] !== undefined) data[f] = req.body[f];
    });
    if (req.body.fechaFin) data.fechaFin = new Date(req.body.fechaFin);
    if (data.importeBase !== undefined && data.iva !== undefined) {
      data.total = data.importeBase * (1 + (data.iva || 21) / 100);
    }
    const contrato = await prisma.contrato.update({ where: { id: req.params.id }, data });
    res.json(contrato);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /:id/pausar
router.post('/:id/pausar', async (req: any, res: Response) => {
  try {
    const c = await prisma.contrato.update({ where: { id: req.params.id }, data: { estado: 'pausado' } });
    res.json(c);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /:id/reactivar
router.post('/:id/reactivar', async (req: any, res: Response) => {
  try {
    const c = await prisma.contrato.update({ where: { id: req.params.id }, data: { estado: 'activo' } });
    res.json(c);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /:id/facturar-ahora
router.post('/:id/facturar-ahora', async (req: any, res: Response) => {
  try {
    const contrato = await prisma.contrato.findUniqueOrThrow({
      where: { id: req.params.id }, include: { cliente: true }
    });
    // Create a real Factura
    const config = await prisma.configEmpresa.findFirst();
    const contador = (config?.contadorFactura || 0) + 1;
    const serie = config?.serieFactura || 'F';
    const year = new Date().getFullYear();
    const numeroCompleto = `${serie}/${year}/${String(contador).padStart(4, '0')}`;

    const admin = await prisma.usuario.findFirst({ where: { rol: 'SUPERADMIN', activo: true } });
    const factura = await prisma.factura.create({
      data: {
        serie,
        numero: contador,
        numeroCompleto,
        clienteId: contrato.clienteId,
        creadorId: admin?.id || '',
        fecha: new Date(),
        baseImponible: contrato.importeBase,
        totalIva: contrato.importeBase * (contrato.iva / 100),
        total: contrato.total,
        estado: 'EMITIDA',
        nombreCliente: contrato.cliente.nombre,
        cifNif: contrato.cliente.cifNif,
        lineas: {
          create: [{
            orden: 1,
            descripcion: `${contrato.nombre} - ${contrato.periodicidad}`,
            cantidad: 1,
            precioUnitario: contrato.importeBase,
            tipoIva: contrato.iva,
            baseLinea: contrato.importeBase,
            ivaLinea: contrato.importeBase * (contrato.iva / 100),
            totalLinea: contrato.total
          }]
        }
      }
    });

    // Update config counter
    if (config) {
      await prisma.configEmpresa.update({ where: { id: config.id }, data: { contadorFactura: contador } });
    }

    // Create FacturaContrato record
    const ahora = new Date();
    const periodo = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
    await prisma.facturaContrato.create({
      data: { contratoId: contrato.id, facturaId: factura.id, periodo, estado: 'generada', fechaGeneracion: ahora }
    });

    // Update contrato dates
    const nuevaProxima = calcularProximaFactura(ahora, contrato.periodicidad);
    await prisma.contrato.update({
      where: { id: contrato.id },
      data: { ultimaFactura: ahora, proximaFactura: nuevaProxima }
    });

    res.json({ ok: true, facturaId: factura.id, numeroCompleto, proximaFactura: nuevaProxima });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
