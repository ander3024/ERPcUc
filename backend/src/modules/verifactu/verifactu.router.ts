import { Router, Response } from 'express';
import { prisma } from '../../config/database';
import { AuthRequest } from '../../middleware/auth';
import { fiskalyService } from '../fiskaly/fiskaly.service';
import { FiskalyClient } from '../fiskaly/fiskaly.client';

const router = Router();

// ============================================
// VeriFactu / Fiskaly - Facturación electrónica
// RD 1007/2023 (España) via Fiskaly REST API
// ============================================

// GET /verifactu/estado - Estado general del sistema
router.get('/estado', async (_req: AuthRequest, res: Response) => {
  try {
    const config = await prisma.configEmpresa.findFirst();
    if (!config) return res.json({ activo: false, configurado: false });

    const fiskalyConfigurado = !!(config.fiskalyApiKey && config.fiskalyClientId);

    const [totalFacturas, pendientes, porFirmar, firmadas, errores] = await Promise.all([
      prisma.factura.count({ where: { estado: { not: 'ANULADA' } } }),
      prisma.factura.count({ where: { estadoExpedicion: 'EMITIDA', estado: { not: 'ANULADA' } } }),
      prisma.factura.count({ where: { estadoExpedicion: 'POR_FIRMAR' } }),
      prisma.factura.count({ where: { estadoExpedicion: 'FIRMADA' } }),
      prisma.factura.count({ where: { estadoExpedicion: 'ERROR_FIRMA' } }),
    ]);

    res.json({
      activo: config.verifactuActivo,
      configurado: fiskalyConfigurado,
      entornoPruebas: config.verifactuEntornoPruebas,
      fiskalyEntorno: config.fiskalyEntorno,
      sistema: config.verifactuNombreSistema,
      version: config.verifactuVersionSistema,
      stats: { totalFacturas, pendientes, porFirmar, firmadas, errores },
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error obteniendo estado VeriFactu', details: error.message });
  }
});

// POST /verifactu/firmar/:id - Firmar una factura via Fiskaly
router.post('/firmar/:id', async (req: AuthRequest, res: Response) => {
  try {
    const enabled = await fiskalyService.isEnabled();
    if (!enabled) {
      return res.status(400).json({ error: 'Fiskaly no está activado o configurado' });
    }

    const result = await fiskalyService.signInvoice(req.params.id);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// POST /verifactu/firmar-lote - Firmar múltiples facturas
router.post('/firmar-lote', async (req: AuthRequest, res: Response) => {
  try {
    const enabled = await fiskalyService.isEnabled();
    if (!enabled) {
      return res.status(400).json({ error: 'Fiskaly no está activado o configurado' });
    }

    let ids: string[] = req.body.ids;

    if (!ids || !ids.length) {
      const facturas = await prisma.factura.findMany({
        where: {
          estadoExpedicion: { in: ['EMITIDA', 'ERROR_FIRMA'] },
          estado: { notIn: ['ANULADA', 'BORRADOR'] },
        },
        orderBy: [{ fecha: 'asc' }, { createdAt: 'asc' }],
        select: { id: true },
      });
      ids = facturas.map(f => f.id);
    }

    if (!ids.length) {
      return res.json({ total: 0, success: 0, errors: [], message: 'No hay facturas pendientes de firmar' });
    }

    const result = await fiskalyService.signBatch(ids);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /verifactu/consultar/:id - Consultar estado de firma de una factura
router.get('/consultar/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await fiskalyService.queryInvoiceStatus(req.params.id);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// POST /verifactu/consultar-pendientes - Consultar todas las facturas POR_FIRMAR
router.post('/consultar-pendientes', async (req: AuthRequest, res: Response) => {
  try {
    const enabled = await fiskalyService.isEnabled();
    if (!enabled) {
      return res.status(400).json({ error: 'Fiskaly no está activado o configurado' });
    }

    const result = await fiskalyService.queryPending();
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /verifactu/factura/:id - Datos de firma fiscal de una factura
router.get('/factura/:id', async (req: AuthRequest, res: Response) => {
  try {
    const status = await fiskalyService.getSigningStatus(req.params.id);
    if (!status) {
      const factura = await prisma.factura.findUnique({
        where: { id: req.params.id },
        select: {
          id: true, numeroCompleto: true, estadoExpedicion: true,
          verifactuEstado: true, verifactuQR: true,
          verifactuEnviado: true, verifactuFechaEnvio: true,
        },
      });
      if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });
      return res.json({ ...factura, firmada: false, firma: null });
    }

    const factura = await prisma.factura.findUnique({
      where: { id: req.params.id },
      select: { id: true, numeroCompleto: true, estadoExpedicion: true },
    });

    res.json({ ...factura, firma: status });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /verifactu/errores - Facturas con error de firma
router.get('/errores', async (_req: AuthRequest, res: Response) => {
  try {
    const firmas = await prisma.firmaFiscalFactura.findMany({
      where: { estado: 'ERROR_FIRMA' },
      include: {
        factura: {
          select: { id: true, numeroCompleto: true, fecha: true, total: true, cliente: { select: { nombre: true } } },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    res.json(firmas.map(f => ({
      facturaId: f.factura.id,
      numero: f.factura.numeroCompleto,
      fecha: f.factura.fecha,
      total: f.factura.total,
      cliente: f.factura.cliente.nombre,
      error: f.incidenciaMotivo,
      fechaError: f.incidenciaFecha,
    })));
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /verifactu/reintentar/:id - Reintentar firma de factura con error
router.post('/reintentar/:id', async (req: AuthRequest, res: Response) => {
  try {
    const factura = await prisma.factura.findUnique({
      where: { id: req.params.id },
      select: { estadoExpedicion: true },
    });
    if (!factura) return res.status(404).json({ error: 'Factura no encontrada' });

    if (factura.estadoExpedicion !== 'ERROR_FIRMA') {
      return res.status(400).json({ error: 'Solo se pueden reintentar facturas con ERROR_FIRMA' });
    }

    const result = await fiskalyService.signInvoice(req.params.id);
    res.json(result);
  } catch (error: any) {
    res.status(400).json({ error: error.message });
  }
});

// GET /verifactu/config - Configuración Fiskaly/VeriFactu
router.get('/config', async (_req: AuthRequest, res: Response) => {
  try {
    const config = await prisma.configEmpresa.findFirst();
    if (!config) return res.json({});
    res.json({
      verifactuActivo: config.verifactuActivo,
      verifactuNombreSistema: config.verifactuNombreSistema,
      verifactuVersionSistema: config.verifactuVersionSistema,
      verifactuNIF: config.verifactuNIF || config.cif,
      verifactuNombreRazon: config.verifactuNombreRazon || config.nombre,
      verifactuEntornoPruebas: config.verifactuEntornoPruebas,
      fiskalyApiKey: config.fiskalyApiKey ? '***' + config.fiskalyApiKey.slice(-4) : null,
      fiskalyClientId: config.fiskalyClientId,
      fiskalyUrl: config.fiskalyUrl,
      fiskalyEntorno: config.fiskalyEntorno,
      fiskalyConfigurado: !!(config.fiskalyApiKey && config.fiskalyClientId),
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error obteniendo config' });
  }
});

// PUT /verifactu/config - Actualizar configuración
router.put('/config', async (req: AuthRequest, res: Response) => {
  try {
    const {
      verifactuActivo, verifactuNombreSistema, verifactuVersionSistema,
      verifactuNIF, verifactuNombreRazon, verifactuEntornoPruebas,
      fiskalyApiKey, fiskalyClientId, fiskalyUrl, fiskalyEntorno,
    } = req.body;

    const config = await prisma.configEmpresa.findFirst();
    if (!config) return res.status(400).json({ error: 'Configuración no encontrada' });

    const data: Record<string, unknown> = {};
    if (verifactuActivo !== undefined) data.verifactuActivo = verifactuActivo;
    if (verifactuNombreSistema) data.verifactuNombreSistema = verifactuNombreSistema;
    if (verifactuVersionSistema) data.verifactuVersionSistema = verifactuVersionSistema;
    if (verifactuNIF) data.verifactuNIF = verifactuNIF;
    if (verifactuNombreRazon) data.verifactuNombreRazon = verifactuNombreRazon;
    if (verifactuEntornoPruebas !== undefined) data.verifactuEntornoPruebas = verifactuEntornoPruebas;
    if (fiskalyApiKey) data.fiskalyApiKey = fiskalyApiKey;
    if (req.body.fiskalyApiSecret) data.fiskalyApiSecret = req.body.fiskalyApiSecret;
    if (fiskalyClientId) data.fiskalyClientId = fiskalyClientId;
    if (fiskalyUrl) data.fiskalyUrl = fiskalyUrl;
    if (fiskalyEntorno) data.fiskalyEntorno = fiskalyEntorno;

    await prisma.configEmpresa.update({
      where: { id: config.id },
      data: data as any,
    });

    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: 'Error actualizando config' });
  }
});

// POST /verifactu/setup - Full Fiskaly setup (taxpayer + signer + client)
router.post('/setup', async (req: AuthRequest, res: Response) => {
  try {
    const { apiKey, apiSecret, entorno } = req.body;
    if (!apiKey || !apiSecret) {
      return res.status(400).json({ error: 'Se requieren apiKey y apiSecret' });
    }

    const config = await prisma.configEmpresa.findFirst();
    if (!config) return res.status(400).json({ error: 'Configuración no encontrada' });

    // Save credentials first
    await prisma.configEmpresa.update({
      where: { id: config.id },
      data: {
        fiskalyApiKey: apiKey,
        fiskalyApiSecret: apiSecret,
        fiskalyEntorno: entorno || 'TEST',
        fiskalyUrl: (entorno || 'TEST') === 'LIVE'
          ? 'https://live.es.sign.fiskaly.com/api/v1'
          : 'https://test.es.sign.fiskaly.com/api/v1',
      },
    });

    const client = await FiskalyClient.createForSetup(apiKey, apiSecret, entorno || 'TEST');
    const result = await client.fullSetup();

    // Activate verifactu
    await prisma.configEmpresa.update({
      where: { id: config.id },
      data: { verifactuActivo: true },
    });

    res.json({
      ok: true,
      signerId: result.signerId,
      clientId: result.clientId,
      message: 'Fiskaly configurado correctamente. Taxpayer, signer y client creados.',
    });
  } catch (error: any) {
    res.status(500).json({ error: `Error en setup Fiskaly: ${error.message}` });
  }
});

export default router;
