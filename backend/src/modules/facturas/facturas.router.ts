import { getIO } from '../../config/socket';
import { Router, Response } from 'express';
import { z } from 'zod';
import PDFDocument from 'pdfkit';
import { prisma } from '../../config/database';
import { AuthRequest } from '../../middleware/auth';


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
      include: {
        cliente: true,
        lineas: { orderBy: { orden: 'asc' } },
        formaPago: true,
        vencimientos: { orderBy: { numero: 'asc' } },
        firmasFiscales: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });

    const empresa = await prisma.configEmpresa.findFirst();
    const fmtDate = (d: Date) => d.toLocaleDateString('es-ES', { day: '2-digit', month: 'long', year: 'numeric' });
    const fmtMoney = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    const BLUE = '#1e40af';
    const GRAY = '#64748b';
    const LIGHT = '#f1f5f9';
    const BORDER = '#cbd5e1';
    const LEFT = 50;
    const RIGHT = 545;
    const W = RIGHT - LEFT;
    let pageNum = 0;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${factura.numeroCompleto}.pdf"`);

    const doc = new PDFDocument({ margin: 50, size: 'A4', bufferPages: true });
    doc.pipe(res);
    pageNum++;

    const checkPage = (needed: number) => {
      if (doc.y > 740 - needed) { doc.addPage(); pageNum++; doc.y = 50; }
    };

    // ── HEADER: Logo + Empresa ──
    let headerY = 45;
    let logoEndX = LEFT;
    if (empresa?.logo) {
      try {
        const match = empresa.logo.match(/^data:image\/\w+;base64,(.+)$/);
        if (match) {
          const buf = Buffer.from(match[1], 'base64');
          doc.image(buf, LEFT, headerY, { width: 100, height: 50, fit: [100, 50] });
          logoEndX = LEFT + 110;
        }
      } catch {}
    }

    const infoX = logoEndX;
    doc.fontSize(14).font('Helvetica-Bold').fillColor('#000')
      .text(empresa?.nombre || '', infoX, headerY);
    doc.fontSize(8).font('Helvetica').fillColor(GRAY);
    let ey = headerY + 18;
    if (empresa?.cif) { doc.text(`CIF: ${empresa.cif}`, infoX, ey); ey += 10; }
    if (empresa?.direccion) { doc.text(empresa.direccion, infoX, ey); ey += 10; }
    const cpCity = [empresa?.codigoPostal, empresa?.ciudad, empresa?.provincia].filter(Boolean).join(', ');
    if (cpCity) { doc.text(cpCity, infoX, ey); ey += 10; }
    if (empresa?.telefono) { doc.text(`Tel: ${empresa.telefono}`, infoX, ey); ey += 10; }
    if (empresa?.email) { doc.text(empresa.email, infoX, ey); ey += 10; }
    if (empresa?.web) { doc.text(empresa.web, infoX, ey); ey += 10; }

    // ── Invoice title (right side) ──
    const titulo = factura.esRectificativa ? 'RECTIFICATIVA' : factura.esAbono ? 'ABONO' : 'FACTURA';
    doc.fontSize(22).font('Helvetica-Bold').fillColor(BLUE)
      .text(titulo, 320, headerY, { align: 'right', width: RIGHT - 320 });
    doc.fontSize(10).font('Helvetica').fillColor('#000');
    let ry = headerY + 28;
    doc.text(`Nº ${factura.numeroCompleto}`, 320, ry, { align: 'right', width: RIGHT - 320 });
    ry += 14;
    doc.text(`Fecha: ${fmtDate(factura.fecha)}`, 320, ry, { align: 'right', width: RIGHT - 320 });
    ry += 14;
    if (factura.fechaVencimiento) {
      doc.text(`Vencimiento: ${fmtDate(factura.fechaVencimiento)}`, 320, ry, { align: 'right', width: RIGHT - 320 });
    }

    // ── Separator ──
    const sepY = Math.max(ey, ry) + 12;
    doc.moveTo(LEFT, sepY).lineTo(RIGHT, sepY).strokeColor(BORDER).lineWidth(0.5).stroke();

    // ── Client box ──
    const clientY = sepY + 10;
    const clientH = 72;
    doc.roundedRect(LEFT, clientY, 260, clientH, 4).fillAndStroke(LIGHT, BORDER);
    doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('FACTURAR A', LEFT + 10, clientY + 8);
    doc.fillColor('#000').fontSize(10).font('Helvetica-Bold')
      .text(factura.nombreCliente || factura.cliente.nombre, LEFT + 10, clientY + 20, { width: 240 });
    doc.font('Helvetica').fontSize(8).fillColor('#334155');
    let cy = clientY + 34;
    const cNif = factura.cifNif || factura.cliente.cifNif;
    if (cNif) { doc.text(`NIF/CIF: ${cNif}`, LEFT + 10, cy); cy += 11; }
    const cDir = factura.direccion || factura.cliente.direccion;
    if (cDir) { doc.text(cDir, LEFT + 10, cy, { width: 240 }); cy += 11; }
    const cCpCity = [factura.codigoPostal || factura.cliente.codigoPostal, factura.ciudad || factura.cliente.ciudad].filter(Boolean).join(' ');
    if (cCpCity) { doc.text(cCpCity, LEFT + 10, cy); cy += 11; }

    // Payment info box (right of client)
    if (factura.formaPago || factura.cliente.iban) {
      doc.roundedRect(330, clientY, 215, clientH, 4).fillAndStroke(LIGHT, BORDER);
      doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('DATOS DE PAGO', 340, clientY + 8);
      doc.font('Helvetica').fontSize(8).fillColor('#334155');
      let py = clientY + 20;
      if (factura.formaPago) { doc.text(`Forma de pago: ${factura.formaPago.nombre}`, 340, py, { width: 195 }); py += 12; }
      if (factura.cliente.iban) { doc.text(`IBAN: ${factura.cliente.iban}`, 340, py, { width: 195 }); py += 12; }
      if (factura.fechaVencimiento) { doc.text(`Vencimiento: ${fmtDate(factura.fechaVencimiento)}`, 340, py, { width: 195 }); }
    }

    // ── Lines table ──
    let y = clientY + clientH + 18;
    doc.y = y;

    // Table header
    const cols = [
      { label: 'Descripción', x: LEFT, w: 190 },
      { label: 'Cant.', x: 245, w: 35, align: 'right' as const },
      { label: 'Precio', x: 285, w: 55, align: 'right' as const },
      { label: 'Dto%', x: 345, w: 30, align: 'right' as const },
      { label: 'Base', x: 380, w: 50, align: 'right' as const },
      { label: 'IVA%', x: 435, w: 25, align: 'right' as const },
      { label: 'IVA', x: 465, w: 40, align: 'right' as const },
      { label: 'Total', x: 508, w: 37, align: 'right' as const },
    ];

    doc.fillColor(BLUE).rect(LEFT, y, W, 18).fill();
    doc.fillColor('#fff').fontSize(7).font('Helvetica-Bold');
    cols.forEach(c => doc.text(c.label, c.x + 3, y + 5, { width: c.w, align: c.align || 'left' }));
    y += 22;

    // Table rows
    factura.lineas.forEach((linea, i) => {
      checkPage(22);
      if (i % 2 === 0) {
        doc.fillColor('#f8fafc').rect(LEFT, y - 2, W, 18).fill();
      }
      doc.fillColor('#000').fontSize(7.5).font('Helvetica');
      const desc = linea.descripcion.length > 55 ? linea.descripcion.substring(0, 52) + '...' : linea.descripcion;
      doc.text(desc, cols[0].x + 3, y, { width: cols[0].w });
      doc.text(linea.cantidad.toString(), cols[1].x, y, { width: cols[1].w, align: 'right' });
      doc.text(linea.precioUnitario.toFixed(2), cols[2].x, y, { width: cols[2].w, align: 'right' });
      doc.text(linea.descuento > 0 ? `${linea.descuento}%` : '-', cols[3].x, y, { width: cols[3].w, align: 'right' });
      doc.text(linea.baseLinea.toFixed(2), cols[4].x, y, { width: cols[4].w, align: 'right' });
      doc.text(`${linea.tipoIva}%`, cols[5].x, y, { width: cols[5].w, align: 'right' });
      doc.text(linea.ivaLinea.toFixed(2), cols[6].x, y, { width: cols[6].w, align: 'right' });
      doc.text(linea.totalLinea.toFixed(2), cols[7].x, y, { width: cols[7].w, align: 'right' });
      y += 18;
      doc.y = y;
    });

    // ── Totals section ──
    checkPage(100);
    y += 8;
    doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(BORDER).lineWidth(0.5).stroke();
    y += 10;

    // IVA breakdown by rate
    const ivaGroups: Record<number, { base: number; iva: number }> = {};
    factura.lineas.forEach((l) => {
      const rate = l.tipoIva;
      if (!ivaGroups[rate]) ivaGroups[rate] = { base: 0, iva: 0 };
      ivaGroups[rate].base += l.baseLinea;
      ivaGroups[rate].iva += l.ivaLinea;
    });

    // Left: IVA breakdown table
    const breakdownX = LEFT;
    if (Object.keys(ivaGroups).length > 0) {
      doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold');
      doc.text('DESGLOSE IVA', breakdownX, y);
      y += 12;
      doc.fillColor('#475569').rect(breakdownX, y, 220, 14).fill();
      doc.fillColor('#fff').fontSize(6.5);
      doc.text('Tipo', breakdownX + 4, y + 3, { width: 40 });
      doc.text('Base imponible', breakdownX + 50, y + 3, { width: 70, align: 'right' });
      doc.text('Cuota IVA', breakdownX + 130, y + 3, { width: 70, align: 'right' });
      y += 16;
      doc.font('Helvetica').fillColor('#000');
      Object.entries(ivaGroups).sort(([a], [b]) => Number(a) - Number(b)).forEach(([rate, v]) => {
        doc.fontSize(7)
          .text(`IVA ${rate}%`, breakdownX + 4, y, { width: 40 })
          .text(fmtMoney(v.base), breakdownX + 50, y, { width: 70, align: 'right' })
          .text(fmtMoney(v.iva), breakdownX + 130, y, { width: 70, align: 'right' });
        y += 12;
      });
    }

    // Right: totals column
    const totX = 370;
    let ty = doc.y > y ? doc.y : y;
    ty = Math.max(ty - Object.keys(ivaGroups).length * 12 - 28, y - Object.keys(ivaGroups).length * 12 - 16);
    if (ty < y - 60) ty = y - 60;
    ty = y - Object.keys(ivaGroups).length * 12 - 10;
    if (ty < sepY + clientH + 40) ty = y - 30;

    // Recalculate right totals position relative to breakdown
    const totStartY = y - Object.keys(ivaGroups).length * 12 - 16;
    let tty = Math.max(totStartY, y - 50);

    doc.fillColor(GRAY).fontSize(9).font('Helvetica');
    doc.text('Base imponible:', totX, tty, { width: 100 });
    doc.text(fmtMoney(factura.baseImponible), totX + 105, tty, { width: 70, align: 'right' });
    tty += 14;
    doc.text('IVA:', totX, tty, { width: 100 });
    doc.text(fmtMoney(factura.totalIva), totX + 105, tty, { width: 70, align: 'right' });
    tty += 14;

    if (factura.totalIrpf && factura.totalIrpf > 0) {
      const irpfPct = factura.retencion || 15;
      doc.text(`Retención IRPF ${irpfPct}%:`, totX, tty, { width: 100 });
      doc.text(`-${fmtMoney(factura.totalIrpf)}`, totX + 105, tty, { width: 70, align: 'right' });
      tty += 14;
    }

    tty += 2;
    doc.moveTo(totX, tty).lineTo(RIGHT, tty).strokeColor(BLUE).lineWidth(1).stroke();
    tty += 8;
    doc.fillColor(BLUE).fontSize(13).font('Helvetica-Bold');
    doc.text('TOTAL', totX, tty, { width: 100 });
    doc.text(fmtMoney(factura.total), totX + 105, tty, { width: 70, align: 'right' });
    tty += 22;

    y = Math.max(y, tty) + 8;
    doc.y = y;

    // ── Vencimientos ──
    if (factura.vencimientos && factura.vencimientos.length > 1) {
      checkPage(60);
      y = doc.y;
      doc.fillColor(GRAY).fontSize(8).font('Helvetica-Bold').text('VENCIMIENTOS', LEFT, y);
      y += 14;
      doc.fillColor('#475569').rect(LEFT, y, W, 14).fill();
      doc.fillColor('#fff').fontSize(6.5).font('Helvetica-Bold');
      doc.text('Nº', LEFT + 4, y + 3, { width: 25 });
      doc.text('Fecha vencimiento', LEFT + 35, y + 3, { width: 120 });
      doc.text('Importe', LEFT + 200, y + 3, { width: 80, align: 'right' });
      doc.text('Estado', LEFT + 310, y + 3, { width: 80 });
      y += 16;
      const estadoLabels: Record<string, string> = { PENDIENTE: 'Pendiente', VENCIDO: 'Vencido', PAGADO: 'Pagado', PAGADO_PARCIAL: 'Parc. pagado' };
      factura.vencimientos.forEach((v: any) => {
        checkPage(16);
        doc.fillColor('#000').fontSize(7).font('Helvetica');
        doc.text(String(v.numero), LEFT + 4, y, { width: 25 });
        doc.text(fmtDate(v.fechaVencimiento), LEFT + 35, y, { width: 120 });
        doc.text(fmtMoney(v.importe), LEFT + 200, y, { width: 80, align: 'right' });
        doc.text(estadoLabels[v.estado] || v.estado, LEFT + 310, y, { width: 80 });
        y += 14;
      });
      y += 6;
      doc.y = y;
    }

    // ── Observaciones ──
    if (factura.observaciones) {
      checkPage(40);
      y = doc.y;
      doc.fillColor(GRAY).fontSize(7).font('Helvetica-Bold').text('OBSERVACIONES', LEFT, y);
      y += 10;
      doc.fillColor('#334155').fontSize(7.5).font('Helvetica')
        .text(factura.observaciones, LEFT, y, { width: W });
      y = doc.y + 10;
    }

    // ── VeriFactu / Fiskaly ──
    const firma = factura.firmasFiscales?.[0];
    if (factura.verifactuQR || firma?.qrUrl || factura.verifactuHash) {
      checkPage(40);
      y = doc.y + 4;
      doc.moveTo(LEFT, y).lineTo(RIGHT, y).strokeColor(BORDER).lineWidth(0.3).stroke();
      y += 8;
      doc.fillColor(BLUE).fontSize(7).font('Helvetica-Bold').text('VERIFICACIÓN FISCAL', LEFT, y);
      y += 10;
      doc.fillColor('#334155').fontSize(7).font('Helvetica');
      if (firma?.estado === 'FIRMADA') {
        doc.text('Firma electrónica AEAT verificable', LEFT, y); y += 10;
      }
      if (firma?.qrUrl || factura.verifactuQR) {
        doc.text(`VeriFactu: ${firma?.qrUrl || factura.verifactuQR}`, LEFT, y, { width: W }); y += 10;
      }
      if (factura.verifactuHash) {
        doc.text(`Hash: ${factura.verifactuHash}`, LEFT, y, { width: W }); y += 10;
      }
      doc.y = y;
    }

    // ── Footer on every page ──
    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i);
      doc.fillColor(BORDER).moveTo(LEFT, 785).lineTo(RIGHT, 785).lineWidth(0.3).stroke();
      doc.fillColor(GRAY).fontSize(6.5).font('Helvetica');
      doc.text(`${empresa?.nombre || ''} · CIF ${empresa?.cif || ''}`, LEFT, 790, { width: W, align: 'center' });
      doc.text('Documento generado por NEXO ERP', LEFT, 800, { width: W, align: 'center' });
      if (pages.count > 1) {
        doc.text(`Página ${i + 1} de ${pages.count}`, LEFT, 800, { width: W, align: 'right' });
      }
    }

    doc.end();
  } catch (error: any) {
    if (!res.headersSent) res.status(500).json({ error: 'Error generando PDF' });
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
