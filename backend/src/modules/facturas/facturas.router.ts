import { getIO } from '../../config/socket';
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../config/database';
import { AuthRequest } from '../../middleware/auth';
import { generarFacturaPDF } from './pdf.generator';
import { generarFacturaeXML } from './facturae.generator';


const router = Router();

const lineaSchema = z.object({
  articuloId: z.string().optional(),
  orden: z.number(),
  referencia: z.string().optional(),
  descripcion: z.string(),
  cantidad: z.number(),
  precioUnitario: z.number(),
  descuento: z.number().default(0),
  tipoIva: z.number(),
});

const facturaSchema = z.object({
  clienteId: z.string(),
  fecha: z.string().optional(),
  fechaVencimiento: z.string().optional(),
  formaPagoId: z.string().optional(),
  observaciones: z.string().optional(),
  lineas: z.array(lineaSchema),
});

function calcularTotales(lineas: any[]) {
  let baseImponible = 0, totalIva = 0;
  const lineasCalc = lineas.map(l => {
    const base = l.cantidad * l.precioUnitario * (1 - l.descuento / 100);
    const iva = base * (l.tipoIva / 100);
    baseImponible += base;
    totalIva += iva;
    return { ...l, baseLinea: base, ivaLinea: iva, totalLinea: base + iva };
  });
  return { lineas: lineasCalc, baseImponible, totalIva, total: baseImponible + totalIva };
}

// GET /facturas
router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { search, estado, clienteId, desde, hasta, page = '1', limit = '50' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = {};
    if (estado) where.estado = estado;
    if (clienteId) where.clienteId = clienteId;
    if (desde || hasta) {
      where.fecha = {};
      if (desde) where.fecha.gte = new Date(desde as string);
      if (hasta) where.fecha.lte = new Date(hasta as string);
    }
    if (search) {
      where.OR = [
        { numeroCompleto: { contains: search as string, mode: 'insensitive' } },
        { cliente: { nombre: { contains: search as string, mode: 'insensitive' } } },
      ];
    }

    const [facturas, total] = await Promise.all([
      prisma.factura.findMany({
        where,
        skip,
        take: parseInt(limit as string),
        orderBy: { fecha: 'desc' },
        include: {
          cliente: { select: { id: true, nombre: true, cifNif: true } },
          formaPago: { select: { nombre: true } },
        },
      }),
      prisma.factura.count({ where }),
    ]);

    res.json({ data: facturas, total, page: parseInt(page as string), totalPages: Math.ceil(total / parseInt(limit as string)) });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo facturas' });
  }
});

// GET /facturas/:id
router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const factura = await prisma.factura.findUnique({
      where: { id: req.params.id },
      include: {
        cliente: true,
        creador: { select: { nombre: true, email: true } },
        lineas: { orderBy: { orden: 'asc' }, include: { articulo: { select: { referencia: true } } } },
        cobros: true,
        formaPago: true,
      },
    });
    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });
    res.json(factura);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo factura' });
  }
});

// POST /facturas
router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const body = facturaSchema.parse(req.body);

    const config = await prisma.configEmpresa.findFirst();
    if (!config) return res.status(500).json({ error: 'Configuración de empresa no encontrada' });

    const serie = config.serieFactura;
    const numero = config.contadorFactura;
    const año = new Date().getFullYear();
    const numeroCompleto = `${serie}/${año}/${String(numero).padStart(4, '0')}`;

    const { lineas, baseImponible, totalIva, total } = calcularTotales(body.lineas);

    const factura = await prisma.$transaction(async (tx) => {
      // Incrementar contador
      await tx.configEmpresa.update({
        where: { id: config.id },
        data: { contadorFactura: { increment: 1 } },
      });

      const f = await tx.factura.create({
        data: {
          serie,
          numero,
          numeroCompleto,
          clienteId: body.clienteId,
          creadorId: req.user!.id,
          fecha: body.fecha ? new Date(body.fecha) : new Date(),
          fechaVencimiento: body.fechaVencimiento ? new Date(body.fechaVencimiento) : undefined,
          formaPagoId: body.formaPagoId,
          observaciones: body.observaciones,
          baseImponible,
          totalIva,
          total,
          lineas: { create: lineas },
        },
        include: { cliente: true, lineas: true },
      });

      // Registrar en auditoría
      await tx.auditoriaLog.create({
        data: {
          usuarioId: req.user!.id,
          accion: 'CREAR_FACTURA',
          entidad: 'Factura',
          entidadId: f.id,
          datosDespues: f as any,
        },
      });

      return f;
    });

    // Notificar en tiempo real
    getIO().to('empresa').emit('factura:nueva', { id: factura.id, numero: numeroCompleto, total });

    res.status(201).json(factura);
  } catch (error) {
    if (error instanceof z.ZodError) return res.status(400).json({ error: 'Datos inválidos', detalles: error.errors });
    res.status(500).json({ error: 'Error creando factura' });
  }
});

// POST /facturas/:id/cobro
router.post('/:id/cobro', async (req: AuthRequest, res: Response) => {
  try {
    const { importe, formaPago, fecha, referencia } = req.body;
    const factura = await prisma.factura.findUnique({ where: { id: req.params.id } });
    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });

    const cobro = await prisma.$transaction(async (tx) => {
      const c = await tx.cobro.create({
        data: {
          facturaId: req.params.id,
          clienteId: factura.clienteId,
          importe,
          formaPago,
          fecha: fecha ? new Date(fecha) : new Date(),
          referencia,
        },
      });

      const totalPagado = factura.totalPagado + importe;
      const nuevoEstado = totalPagado >= factura.total ? 'COBRADA' : 'PARCIALMENTE_COBRADA';

      await tx.factura.update({
        where: { id: req.params.id },
        data: { totalPagado, estado: nuevoEstado as any },
      });

      return c;
    });

    res.status(201).json(cobro);
  } catch (error) {
    res.status(500).json({ error: 'Error registrando cobro' });
  }
});

// GET /facturas/:id/pdf
router.get('/:id/pdf', async (req: AuthRequest, res: Response) => {
  try {
    const factura = await prisma.factura.findUnique({
      where: { id: req.params.id },
      select: { numeroCompleto: true },
    });
    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });

    const pdfBuffer = await generarFacturaPDF(req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Factura_${factura.numeroCompleto.replace(/\//g, '-')}.pdf"`);
    res.end(pdfBuffer);
  } catch (error: any) {
    if (!res.headersSent) res.status(500).json({ error: 'Error generando PDF' });
  }
});

// GET /facturas/:id/facturae - Facturae 3.2.2 XML export
router.get('/:id/facturae', async (req: AuthRequest, res: Response) => {
  try {
    const factura = await prisma.factura.findUnique({
      where: { id: req.params.id },
      select: { numeroCompleto: true },
    });
    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });

    const xml = await generarFacturaeXML(req.params.id);
    res.setHeader('Content-Type', 'application/xml');
    res.setHeader('Content-Disposition', `attachment; filename="Facturae_${factura.numeroCompleto.replace(/\//g, '-')}.xsig"`);
    res.send(xml);
  } catch (error: any) {
    if (!res.headersSent) res.status(500).json({ error: error.message || 'Error generando Facturae' });
  }
});

// Resumen para dashboard
router.get('/resumen/stats', async (req: AuthRequest, res: Response) => {
  try {
    const hoy = new Date();
    const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);

    const [emitidas, cobradas, vencidas, totalMes] = await Promise.all([
      prisma.factura.count({ where: { estado: 'EMITIDA' } }),
      prisma.factura.count({ where: { estado: 'COBRADA' } }),
      prisma.factura.count({ where: { estado: 'VENCIDA' } }),
      prisma.factura.aggregate({
        where: { fecha: { gte: inicioMes }, estado: { not: 'ANULADA' } },
        _sum: { total: true },
      }),
    ]);

    res.json({ emitidas, cobradas, vencidas, totalMes: totalMes._sum.total || 0 });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo stats' });
  }
});

export default router;
