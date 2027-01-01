import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import * as pres from './presupuestos.controller';
import * as ped from './pedidos.controller';
import * as alb from './albaranes.controller';
import * as fact from './facturas.controller';
import * as cobros from './cobros.controller';
import { generarVencimientos, sincronizarVencimientosConCobros } from '../../services/vencimientos.service';
import { registrarFacturaVerifactu, generarQRImagen } from '../../services/verifactuService';
import { checkVencimientos } from '../../services/alertas-vencimientos.service';
import { generarAlbaranPDF } from './albaran-pdf.generator';
import { generarPresupuestoPDF } from './presupuesto-pdf.generator';
import { generarPedidoPDF } from './pedido-pdf.generator';
import { convertirPresupuestoAFactura, facturaMultipleDesdeAlbaranes, getWorkflowCadena } from './workflow.service';
import { generarFacturaPDF } from '../facturas/pdf.generator';
import { enviarFactura as enviarFacturaEmail } from '../email/email-sender.service';

const router = Router();
const prisma = new PrismaClient();
// authMiddleware ya aplicado en app.ts

// ── REMESAS SEPA ──
router.post('/remesas/generar', async (req: any, res: Response) => {
  try {
    const { cobroIds, nombreEmpresa, cifEmpresa, ibanEmpresa } = req.body;
    if (!cobroIds?.length || !nombreEmpresa || !cifEmpresa || !ibanEmpresa) {
      return res.status(400).json({ error: 'cobroIds, nombreEmpresa, cifEmpresa e ibanEmpresa requeridos' });
    }

    const cobrosData = await prisma.cobro.findMany({
      where: { id: { in: cobroIds } },
      include: {
        factura: { select: { numeroCompleto: true } },
        cliente: { select: { nombre: true, iban: true } },
      },
    });

    if (!cobrosData.length) return res.status(404).json({ error: 'No se encontraron cobros' });

    const totalImporte = cobrosData.reduce((sum, c) => sum + Number(c.importe), 0);
    const totalStr = totalImporte.toFixed(2);
    const numCobros = cobrosData.length;
    const msgId = randomUUID();
    const now = new Date();
    const creDtTm = now.toISOString();
    const reqdColltnDt = now.toISOString().substring(0, 10);
    const pmtInfId = `PMT-${reqdColltnDt}`;

    const txInfs = cobrosData.map(cobro => {
      const clienteNombre = cobro.cliente?.nombre || 'DESCONOCIDO';
      const clienteIban = cobro.cliente?.iban || 'ES0000000000000000000000';
      const facturaNum = cobro.factura?.numeroCompleto || cobro.id;
      const importeStr = Number(cobro.importe).toFixed(2);
      return `<DrctDbtTxInf><PmtId><EndToEndId>${cobro.id}</EndToEndId></PmtId><InstdAmt Ccy="EUR">${importeStr}</InstdAmt><DbtrAgt><FinInstnId><BIC>NOTPROVIDED</BIC></FinInstnId></DbtrAgt><Dbtr><Nm>${clienteNombre}</Nm></Dbtr><DbtrAcct><Id><IBAN>${clienteIban}</IBAN></Id></DbtrAcct><RmtInf><Ustrd>${facturaNum}</Ustrd></RmtInf></DrctDbtTxInf>`;
    }).join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.003.02">
<CstmrDrctDbtInitn>
<GrpHdr><MsgId>${msgId}</MsgId><CreDtTm>${creDtTm}</CreDtTm><NbOfTxs>${numCobros}</NbOfTxs><CtrlSum>${totalStr}</CtrlSum><InitgPty><Nm>${nombreEmpresa}</Nm></InitgPty></GrpHdr>
<PmtInf><PmtInfId>${pmtInfId}</PmtInfId><PmtMtd>DD</PmtMtd><NbOfTxs>${numCobros}</NbOfTxs><CtrlSum>${totalStr}</CtrlSum>
<PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl><LclInstrm><Cd>CORE</Cd></LclInstrm><SeqTp>RCUR</SeqTp></PmtTpInf>
<ReqdColltnDt>${reqdColltnDt}</ReqdColltnDt>
<Cdtr><Nm>${nombreEmpresa}</Nm></Cdtr><CdtrAcct><Id><IBAN>${ibanEmpresa}</IBAN></Id></CdtrAcct>
<CdtrAgt><FinInstnId><BIC>NOTPROVIDED</BIC></FinInstnId></CdtrAgt>
${txInfs}
</PmtInf></CstmrDrctDbtInitn></Document>`;

    res.json({ xml, totalImporte: Math.round(totalImporte * 100) / 100, numCobros });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── PRESUPUESTOS ──
router.get('/presupuestos/stats', pres.getStats);
router.get('/presupuestos', pres.getPresupuestos);
router.get('/presupuestos/:id', pres.getPresupuesto);
router.post('/presupuestos', pres.createPresupuesto);
router.put('/presupuestos/:id', pres.updatePresupuesto);
router.delete('/presupuestos/:id', pres.deletePresupuesto);
router.post('/presupuestos/:id/convertir-pedido', pres.convertirAPedido);
router.get('/presupuestos/:id/pdf', async (req: Request, res: Response) => {
  try {
    const buffer = await generarPresupuestoPDF(req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Presupuesto_${req.params.id}.pdf"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(err.message.includes('no encontrado') ? 404 : 500).json({ error: err.message });
  }
});

// ── PEDIDOS VENTA ──
router.get('/pedidos/stats', ped.getStats);
router.get('/pedidos', ped.getPedidos);
router.put('/pedidos/bulk/estado', async (req: Request, res: Response) => {
  try {
    const { ids, estado } = req.body;
    if (!ids?.length || !estado) return res.status(400).json({ error: 'ids y estado requeridos' });
    const result = await prisma.pedidoVenta.updateMany({ where: { id: { in: ids } }, data: { estado } });
    res.json({ updated: result.count });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.get('/pedidos/:id', ped.getPedido);
router.post('/pedidos', ped.createPedido);
router.put('/pedidos/:id', ped.updatePedido);
router.delete('/pedidos/:id', ped.deletePedido);
router.post('/pedidos/:id/convertir-albaran', ped.convertirAAlbaran);
router.post('/pedidos/:id/convertir-factura', ped.convertirAFactura);
router.get('/pedidos/:id/pdf', async (req: Request, res: Response) => {
  try {
    const buffer = await generarPedidoPDF(req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Pedido_${req.params.id}.pdf"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(err.message.includes('no encontrado') ? 404 : 500).json({ error: err.message });
  }
});

// ── ALBARANES VENTA ──
router.get('/albaranes/stats', alb.getStats);
router.get('/albaranes', alb.getAlbaranes);
router.get('/albaranes/:id', alb.getAlbaran);
router.post('/albaranes', alb.createAlbaran);
router.put('/albaranes/:id', alb.updateAlbaran);
router.delete('/albaranes/:id', alb.deleteAlbaran);
router.post('/albaranes/:id/convertir-factura', alb.convertirAFactura);
router.get('/albaranes/:id/pdf', async (req: Request, res: Response) => {
  try {
    const buffer = await generarAlbaranPDF(req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="Albaran_${req.params.id}.pdf"`);
    res.send(buffer);
  } catch (err: any) {
    res.status(err.message.includes('no encontrado') ? 404 : 500).json({ error: err.message });
  }
});

// ── FACTURAS VENTA ──
router.get('/facturas/stats', fact.getStats);
router.get('/facturas/buscar-pendientes', async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string) || '';
    const where: any = { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } };
    if (q) {
      where.OR = [
        { numeroCompleto: { contains: q, mode: 'insensitive' } },
        { cliente: { nombre: { contains: q, mode: 'insensitive' } } },
      ];
    }
    const facturas = await prisma.factura.findMany({
      where, take: 15, orderBy: { fecha: 'desc' },
      include: {
        cliente: { select: { nombre: true } },
        cobros: { select: { importe: true, estado: true } }
      }
    });
    res.json(facturas.map(f => {
      const cobrado = f.cobros.filter(c => c.estado === 'PAGADO').reduce((s, c) => s + Number(c.importe), 0);
      return {
        id: f.id, numeroCompleto: f.numeroCompleto, fecha: f.fecha,
        clienteId: f.clienteId, clienteNombre: f.cliente?.nombre || '',
        total: f.total, cobrado, pendiente: Number(f.total) - cobrado,
        formaPagoId: f.formaPagoId, estado: f.estado
      };
    }).filter(f => f.pendiente > 0.01));
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});
router.get('/facturas', fact.getFacturas);
router.put('/facturas/bulk/estado', async (req: Request, res: Response) => {
  try {
    const { ids, estado } = req.body;
    if (!ids?.length || !estado) return res.status(400).json({ error: 'ids y estado requeridos' });
    const result = await prisma.factura.updateMany({ where: { id: { in: ids } }, data: { estado } });

    if (estado === 'COBRADA') {
      const facturas = await prisma.factura.findMany({ where: { id: { in: ids } }, include: { cobros: true } });
      for (const f of facturas) {
        const totalPagado = f.cobros.filter(c => c.estado === 'PAGADO').reduce((s, c) => s + Number(c.importe), 0);
        const pendiente = Number(f.total) - totalPagado;
        if (pendiente > 0) {
          await prisma.cobro.create({
            data: {
              facturaId: f.id, clienteId: f.clienteId,
              importe: pendiente, fecha: new Date(),
              formaPago: 'Pago directo', estado: 'PAGADO',
              observaciones: 'Cobro generado al marcar factura como cobrada'
            }
          });
        }
        await prisma.cobro.updateMany({
          where: { facturaId: f.id, estado: 'PENDIENTE' },
          data: { estado: 'PAGADO', fecha: new Date() }
        });
      }
    }

    res.json({ updated: result.count });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── BATCH OPERATIONS (facturas) ──
router.post('/facturas/batch-pdf', async (req: any, res: Response) => {
  try {
    const { ids } = req.body;
    if (!ids?.length) return res.status(400).json({ error: 'ids requeridos' });
    if (ids.length > 100) return res.status(400).json({ error: 'Maximo 100 facturas' });

    const files: { name: string; data: Buffer }[] = [];
    for (const id of ids) {
      try {
        const factura = await prisma.factura.findUnique({ where: { id }, select: { numeroCompleto: true } });
        if (!factura) continue;
        const pdfBuffer = await generarFacturaPDF(id);
        const safeName = (factura.numeroCompleto || id).replace(/[\/\\:*?"<>|]/g, '-');
        files.push({ name: `Factura_${safeName}.pdf`, data: pdfBuffer });
      } catch (e) {
        // Skip failed PDFs
      }
    }

    if (files.length === 0) return res.status(404).json({ error: 'No se generaron PDFs' });

    // If only one file, return the PDF directly
    if (files.length === 1) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${files[0].name}"`);
      return res.send(files[0].data);
    }

    // Build a simple ZIP file using raw binary format (no external deps)
    const crc32 = (buf: Buffer): number => {
      let crc = 0xFFFFFFFF;
      for (let i = 0; i < buf.length; i++) {
        crc ^= buf[i];
        for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (crc & 1 ? 0xEDB88320 : 0);
      }
      return (crc ^ 0xFFFFFFFF) >>> 0;
    };

    const centralHeaders: Buffer[] = [];
    const localParts: Buffer[] = [];
    let offset = 0;

    for (const file of files) {
      const nameBuffer = Buffer.from(file.name, 'utf8');
      const crc = crc32(file.data);

      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0);
      local.writeUInt16LE(20, 4);
      local.writeUInt16LE(0, 6);
      local.writeUInt16LE(0, 8);
      local.writeUInt16LE(0, 10);
      local.writeUInt16LE(0, 12);
      local.writeUInt32LE(crc, 14);
      local.writeUInt32LE(file.data.length, 18);
      local.writeUInt32LE(file.data.length, 22);
      local.writeUInt16LE(nameBuffer.length, 26);
      local.writeUInt16LE(0, 28);
      localParts.push(local, nameBuffer, file.data);

      const central = Buffer.alloc(46);
      central.writeUInt32LE(0x02014b50, 0);
      central.writeUInt16LE(20, 4);
      central.writeUInt16LE(20, 6);
      central.writeUInt16LE(0, 8);
      central.writeUInt16LE(0, 10);
      central.writeUInt16LE(0, 12);
      central.writeUInt16LE(0, 14);
      central.writeUInt32LE(crc, 16);
      central.writeUInt32LE(file.data.length, 20);
      central.writeUInt32LE(file.data.length, 24);
      central.writeUInt16LE(nameBuffer.length, 28);
      central.writeUInt16LE(0, 30);
      central.writeUInt16LE(0, 32);
      central.writeUInt16LE(0, 34);
      central.writeUInt16LE(0, 36);
      central.writeUInt32LE(0, 38);
      central.writeUInt32LE(offset, 42);
      centralHeaders.push(central, nameBuffer);

      offset += 30 + nameBuffer.length + file.data.length;
    }

    const centralDirOffset = offset;
    const centralDirSize = centralHeaders.reduce((s, b) => s + b.length, 0);

    const eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0);
    eocd.writeUInt16LE(0, 4);
    eocd.writeUInt16LE(0, 6);
    eocd.writeUInt16LE(files.length, 8);
    eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(centralDirSize, 12);
    eocd.writeUInt32LE(centralDirOffset, 16);
    eocd.writeUInt16LE(0, 20);

    const zipBuffer = Buffer.concat([...localParts, ...centralHeaders, eocd]);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="Facturas_${new Date().toISOString().slice(0, 10)}.zip"`);
    res.send(zipBuffer);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/facturas/batch-email', async (req: any, res: Response) => {
  try {
    const { ids } = req.body;
    if (!ids?.length) return res.status(400).json({ error: 'ids requeridos' });
    if (ids.length > 50) return res.status(400).json({ error: 'Maximo 50 facturas' });

    const detalles: any[] = [];
    let enviados = 0, fallidos = 0, omitidos = 0;

    for (const id of ids) {
      try {
        const factura = await prisma.factura.findUnique({
          where: { id },
          include: { cliente: { select: { nombre: true, email: true } } }
        });
        if (!factura) { detalles.push({ id, estado: 'error', mensaje: 'Factura no encontrada' }); fallidos++; continue; }
        if (!factura.cliente?.email) { detalles.push({ id, numero: factura.numeroCompleto, estado: 'omitido', mensaje: 'Cliente sin email' }); omitidos++; continue; }

        await enviarFacturaEmail(id);
        detalles.push({ id, numero: factura.numeroCompleto, estado: 'enviado', email: factura.cliente.email });
        enviados++;
      } catch (e: any) {
        detalles.push({ id, estado: 'error', mensaje: e.message });
        fallidos++;
      }
    }

    res.json({ enviados, fallidos, omitidos, detalles });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/facturas/batch-estado', async (req: any, res: Response) => {
  try {
    const { ids, estado } = req.body;
    if (!ids?.length || !estado) return res.status(400).json({ error: 'ids y estado requeridos' });
    const result = await prisma.factura.updateMany({ where: { id: { in: ids } }, data: { estado } });
    res.json({ actualizados: result.count });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/facturas/batch-cobrar', async (req: any, res: Response) => {
  try {
    const { ids } = req.body;
    if (!ids?.length) return res.status(400).json({ error: 'ids requeridos' });

    let procesados = 0;
    for (const id of ids) {
      try {
        const factura = await prisma.factura.findUnique({ where: { id }, include: { cobros: true } });
        if (!factura || factura.estado === 'COBRADA' || factura.estado === 'ANULADA') continue;

        const totalPagado = factura.cobros.filter(c => c.estado === 'PAGADO').reduce((s, c) => s + Number(c.importe), 0);
        const pendiente = Number(factura.total) - totalPagado;

        if (pendiente > 0) {
          await prisma.cobro.create({
            data: {
              facturaId: id,
              clienteId: factura.clienteId,
              importe: pendiente,
              fecha: new Date(),
              formaPago: 'Pago directo',
              estado: 'PAGADO',
              observaciones: 'Cobro generado al marcar factura como cobrada (lote)'
            }
          });
        }

        await prisma.cobro.updateMany({
          where: { facturaId: id, estado: 'PENDIENTE' },
          data: { estado: 'PAGADO', fecha: new Date() }
        });

        await prisma.factura.update({ where: { id }, data: { estado: 'COBRADA' } });
        procesados++;
      } catch { /* skip individual failures */ }
    }

    res.json({ procesados });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── VERIFACTU (facturas) ──
router.post('/facturas/:id/verifactu', async (req: any, res: Response) => {
  try {
    const result = await registrarFacturaVerifactu(req.params.id);
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Error generando Verifactu' });
  }
});

router.get('/facturas/:id/verifactu-qr', async (req: any, res: Response) => {
  try {
    const factura = await prisma.factura.findUnique({ where: { id: req.params.id } });
    if (!factura?.verifactuQR) return res.status(404).json({ error: 'QR no disponible' });
    const buffer = await generarQRImagen(factura.verifactuQR);
    res.set('Content-Type', 'image/png');
    res.send(buffer);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/facturas/:id', fact.getFactura);
router.post('/facturas', fact.createFactura);
router.put('/facturas/:id', fact.updateFactura);
router.delete('/facturas/:id', fact.deleteFactura);

// ── WORKFLOW: Conversiones de documentos ──
router.post('/workflow/presupuesto-a-factura/:id', async (req: any, res: Response) => {
  try {
    const creadorId = req.user?.id;
    if (!creadorId) return res.status(401).json({ error: 'Sin usuario autenticado' });
    const result = await convertirPresupuestoAFactura(req.params.id, creadorId);
    res.json(result);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/workflow/albaranes-a-factura', async (req: any, res: Response) => {
  try {
    const creadorId = req.user?.id;
    if (!creadorId) return res.status(401).json({ error: 'Sin usuario autenticado' });
    const { albaranIds } = req.body;
    if (!albaranIds?.length) return res.status(400).json({ error: 'albaranIds requeridos' });
    const result = await facturaMultipleDesdeAlbaranes(albaranIds, creadorId);
    res.json(result);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/workflow/cadena/:tipo/:id', async (req: Request, res: Response) => {
  try {
    const { tipo, id } = req.params;
    if (!['presupuesto', 'pedido', 'albaran', 'factura'].includes(tipo))
      return res.status(400).json({ error: 'Tipo inválido' });
    const cadena = await getWorkflowCadena(id, tipo as any);
    res.json({ cadena });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── DUPLICAR DOCUMENTOS ──
router.post('/facturas/:id/duplicar', async (req: Request, res: Response) => {
  try {
    const original = await prisma.factura.findUnique({
      where: { id: req.params.id },
      include: { lineas: true },
    });
    if (!original) return res.status(404).json({ error: 'Factura no encontrada' });
    // Generate new numero
    const last = await prisma.factura.findFirst({ where: { serie: original.serie }, orderBy: { numero: 'desc' } });
    const nuevoNumero = (last?.numero || 0) + 1;
    const nueva = await prisma.factura.create({
      data: {
        clienteId: original.clienteId,
        creadorId: original.creadorId,
        serie: original.serie,
        numero: nuevoNumero,
        numeroCompleto: original.serie + nuevoNumero.toString().padStart(6, '0'),
        fecha: new Date(),
        fechaVencimiento: original.fechaVencimiento ? new Date(Date.now() + (new Date(original.fechaVencimiento).getTime() - new Date(original.fecha).getTime())) : null,
        formaPagoId: original.formaPagoId,
        estado: 'BORRADOR',
        baseImponible: original.baseImponible,
        totalIva: original.totalIva,
        totalIrpf: original.totalIrpf,
        retencion: original.retencion,
        importeRetencion: original.importeRetencion,
        total: original.total,
        observaciones: original.observaciones,
        nombreCliente: original.nombreCliente,
        cifNif: original.cifNif,
        direccion: original.direccion,
        agenteId: original.agenteId,
        lineas: { create: original.lineas.map((l: any, i: number) => ({
          articuloId: l.articuloId, referencia: l.referencia, descripcion: l.descripcion,
          cantidad: l.cantidad, precioUnitario: l.precioUnitario, descuento: l.descuento,
          tipoIva: l.tipoIva, baseLinea: l.baseLinea, ivaLinea: l.ivaLinea, totalLinea: l.totalLinea,
          orden: l.orden ?? i,
        })) },
      },
      include: { lineas: true },
    });
    res.json(nueva);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/presupuestos/:id/duplicar', async (req: Request, res: Response) => {
  try {
    const original = await prisma.presupuesto.findUnique({
      where: { id: req.params.id },
      include: { lineas: true },
    });
    if (!original) return res.status(404).json({ error: 'Presupuesto no encontrado' });
    // Generate new numero
    const count = await prisma.presupuesto.count();
    const nuevoNum = 'P-' + (count + 1).toString().padStart(6, '0');
    const nuevo = await prisma.presupuesto.create({
      data: {
        clienteId: original.clienteId,
        numero: nuevoNum,
        fecha: new Date(),
        fechaValidez: original.fechaValidez ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null,
        formaPagoId: original.formaPagoId,
        estado: 'BORRADOR',
        baseImponible: original.baseImponible,
        totalIva: original.totalIva,
        totalIrpf: original.totalIrpf,
        total: original.total,
        descuento: original.descuento,
        observaciones: original.observaciones,
        nombreCliente: original.nombreCliente,
        cifNif: original.cifNif,
        agenteId: original.agenteId,
        lineas: { create: original.lineas.map((l: any, i: number) => ({
          articuloId: l.articuloId, referencia: l.referencia, descripcion: l.descripcion,
          cantidad: l.cantidad, precioUnitario: l.precioUnitario, descuento: l.descuento,
          tipoIva: l.tipoIva, baseLinea: l.baseLinea, ivaLinea: l.ivaLinea, totalLinea: l.totalLinea,
          orden: l.orden ?? i,
        })) },
      },
    });
    res.json(nuevo);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/pedidos/:id/duplicar', async (req: Request, res: Response) => {
  try {
    const original = await prisma.pedidoVenta.findUnique({
      where: { id: req.params.id },
      include: { lineas: true },
    });
    if (!original) return res.status(404).json({ error: 'Pedido no encontrado' });
    const count = await prisma.pedidoVenta.count();
    const nuevoNum = 'PV-' + (count + 1).toString().padStart(6, '0');
    const nuevo = await prisma.pedidoVenta.create({
      data: {
        clienteId: original.clienteId,
        creadorId: original.creadorId,
        numero: nuevoNum,
        fecha: new Date(),
        fechaEntrega: original.fechaEntrega ? new Date(Date.now() + (new Date(original.fechaEntrega).getTime() - new Date(original.fecha).getTime())) : null,
        formaPagoId: original.formaPagoId,
        estado: 'PENDIENTE',
        baseImponible: original.baseImponible,
        totalIva: original.totalIva,
        totalIrpf: original.totalIrpf,
        total: original.total,
        descuento: original.descuento,
        observaciones: original.observaciones,
        nombreCliente: original.nombreCliente,
        cifNif: original.cifNif,
        agenteId: original.agenteId,
        lineas: { create: original.lineas.map((l: any, i: number) => ({
          articuloId: l.articuloId, referencia: l.referencia, descripcion: l.descripcion,
          cantidad: l.cantidad, precioUnitario: l.precioUnitario, descuento: l.descuento,
          tipoIva: l.tipoIva, baseLinea: l.baseLinea, ivaLinea: l.ivaLinea, totalLinea: l.totalLinea,
          cantidadServida: 0, orden: l.orden ?? i,
        })) },
      },
    });
    res.json(nuevo);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── VENCIMIENTOS - migración datos existentes ──
router.post('/vencimientos/migrar', async (_req: Request, res: Response) => {
  try {
    const facturas = await prisma.factura.findMany({
      where: { formaPagoId: { not: null } },
      select: { id: true }
    });
    let generados = 0;
    for (const f of facturas) {
      await generarVencimientos(f.id);
      await sincronizarVencimientosConCobros(f.id);
      generados++;
    }
    res.json({ ok: true, facturasProcessadas: generados });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── COBROS ──
router.get('/cobros/stats', cobros.getCobrosStats);
router.get('/cobros/pendientes', cobros.getCobrosPendientes);
router.get('/cobros', cobros.getCobros);
router.get('/cobros/:id', cobros.getCobro);
router.post('/cobros', cobros.createCobro);
router.put('/cobros/:id', cobros.updateCobro);
router.delete('/cobros/:id', cobros.deleteCobro);

// Alertas vencimientos - trigger manual
router.post('/alertas-vencimientos', async (req: any, res: Response) => {
  try {
    const result = await checkVencimientos();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
