import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';
import { FiskalyClient } from './fiskaly.client';
import { serializeInvoice, validatePayload } from './fiskaly.serializer';
import type { NexoFactura } from './fiskaly.serializer';
import type { CorrectingCode, EstadoExpedicion } from './fiskaly.types';

// ============================================
// Fiskaly Service
// Orchestrates invoice signing lifecycle:
//   EMITIDA → POR_FIRMAR → FIRMADA
//                        → ERROR_FIRMA
// ============================================

interface SignResult {
  success: boolean;
  estadoExpedicion: EstadoExpedicion;
  error?: string;
  qrUrl?: string;
  qrText?: string;
  qrImage?: string;
}

function mapFactura(f: any): NexoFactura {
  return {
    id: f.id,
    serie: f.serie,
    numeroCompleto: f.numeroCompleto,
    fecha: f.fecha,
    baseImponible: f.baseImponible,
    totalIva: f.totalIva,
    totalIrpf: f.totalIrpf || 0,
    total: f.total,
    monedaCodigo: f.monedaCodigo || 'EUR',
    tasaCambio: f.tasaCambio || 1,
    esRectificativa: f.esRectificativa,
    facturaOriginalId: f.facturaOriginalId,
    lineas: f.lineas.map((l: any) => ({
      descripcion: l.descripcion,
      cantidad: l.cantidad,
      precioUnitario: l.precioUnitario,
      descuento: l.descuento || 0,
      descuento2: l.descuento2 || 0,
      descuento3: l.descuento3 || 0,
      tipoIva: l.tipoIva,
      baseLinea: l.baseLinea,
      ivaLinea: l.ivaLinea,
      totalLinea: l.totalLinea,
    })),
    cliente: {
      nombre: f.nombreCliente || f.cliente?.nombre || '',
      cifNif: f.cifNif || f.cliente?.cifNif || null,
      direccion: f.direccion || f.cliente?.direccion || null,
      codigoPostal: f.codigoPostal || f.cliente?.codigoPostal || null,
      pais: f.cliente?.pais || 'ES',
      regimenIva: f.cliente?.regimenIva || null,
      facturaSimplificada: f.cliente?.facturaSimplificada ?? false,
    },
  };
}

function extractQR(data: Record<string, unknown>): {
  url?: string; text?: string; image?: string;
} {
  try {
    const compliance = (data as any)?.content?.compliance;
    if (!compliance) return {};
    return {
      url: compliance.url || undefined,
      text: compliance.text || undefined,
      image: compliance.code?.image?.data || undefined,
    };
  } catch { return {}; }
}

export class FiskalyService {

  async isEnabled(): Promise<boolean> {
    const config = await prisma.configEmpresa.findFirst();
    return !!(config?.verifactuActivo && config?.fiskalyApiKey && config?.fiskalyClientId);
  }

  async signInvoice(facturaId: string): Promise<SignResult> {
    const factura = await prisma.factura.findUnique({
      where: { id: facturaId },
      include: {
        cliente: true,
        lineas: { orderBy: { orden: 'asc' } },
        firmasFiscales: { orderBy: { createdAt: 'desc' }, take: 1 },
        facturaOriginal: {
          include: {
            firmasFiscales: { orderBy: { createdAt: 'desc' }, take: 1 },
          },
        },
      },
    });

    if (!factura) throw new Error('Factura no encontrada');

    if (factura.estadoExpedicion !== 'EMITIDA' && factura.estadoExpedicion !== 'ERROR_FIRMA') {
      throw new Error(
        `Factura ${factura.numeroCompleto} no está en estado válido para firmar (actual: ${factura.estadoExpedicion})`
      );
    }

    if (!factura.lineas.length) {
      throw new Error(`Factura ${factura.numeroCompleto} no tiene líneas`);
    }

    // Handle rectificativas: original must be signed
    let rectificadaInfo: { invoiceUuid: string; correctingCode: CorrectingCode } | null = null;
    if (factura.esRectificativa && factura.facturaOriginal) {
      const firmaOriginal = factura.facturaOriginal.firmasFiscales?.[0];
      if (!firmaOriginal || firmaOriginal.estado !== 'FIRMADA') {
        throw new Error(
          `La factura rectificada ${factura.facturaOriginal.numeroCompleto} debe estar firmada antes de firmar la rectificativa`
        );
      }
      rectificadaInfo = {
        invoiceUuid: firmaOriginal.invoiceUuid,
        correctingCode: 'CORRECTION_4',
      };
    }

    let firma = factura.firmasFiscales[0];
    if (!firma) {
      firma = await prisma.firmaFiscalFactura.create({
        data: { facturaId: factura.id, estado: 'EMITIDA' },
      });
    }

    const nexo = mapFactura(factura);
    const payload = serializeInvoice(nexo, rectificadaInfo);

    const validationErrors = validatePayload(payload);
    if (validationErrors.length) {
      throw new Error(`Validación: ${validationErrors.join('; ')}`);
    }

    // Send to Fiskaly
    const client = await FiskalyClient.fromDB();
    const result = await client.submitInvoice(firma.invoiceUuid, payload);

    const qr = extractQR(result.data);

    await prisma.firmaFiscalFactura.update({
      where: { id: firma.id },
      data: {
        estado: result.estadoExpedicion as any,
        fiskalyState: (result.data as any)?.state || null,
        responseData: result.data as any,
        qrUrl: qr.url || null,
        qrText: qr.text || null,
        qrImage: qr.image || null,
        enviadoAt: new Date(),
        ...(result.estadoExpedicion === 'ERROR_FIRMA' ? {
          incidenciaMotivo: JSON.stringify(result.data).substring(0, 500),
          incidenciaFecha: new Date(),
        } : {}),
      },
    });

    await prisma.factura.update({
      where: { id: factura.id },
      data: {
        estadoExpedicion: result.estadoExpedicion as any,
        verifactuEstado: result.estadoExpedicion,
        verifactuQR: qr.url || undefined,
        ...(result.estadoExpedicion !== 'ERROR_FIRMA' ? {
          verifactuEnviado: true,
          verifactuFechaEnvio: new Date(),
        } : {}),
      },
    });

    logger.info(
      `Fiskaly sign ${factura.numeroCompleto}: ${result.estadoExpedicion} (HTTP ${result.statusCode})`
    );

    return {
      success: result.estadoExpedicion !== 'ERROR_FIRMA',
      estadoExpedicion: result.estadoExpedicion,
      qrUrl: qr.url,
      qrText: qr.text,
      qrImage: qr.image,
      ...(result.estadoExpedicion === 'ERROR_FIRMA'
        ? { error: JSON.stringify(result.data) }
        : {}),
    };
  }

  async queryInvoiceStatus(facturaId: string): Promise<SignResult> {
    const factura = await prisma.factura.findUnique({
      where: { id: facturaId },
      include: {
        firmasFiscales: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });

    if (!factura) throw new Error('Factura no encontrada');

    const firma = factura.firmasFiscales[0];
    if (!firma) {
      throw new Error(`Factura ${factura.numeroCompleto} no tiene firma fiscal`);
    }

    if (firma.estado !== 'POR_FIRMAR') {
      return {
        success: firma.estado === 'FIRMADA',
        estadoExpedicion: firma.estado as EstadoExpedicion,
      };
    }

    const client = await FiskalyClient.fromDB();
    const result = await client.queryInvoice(firma.invoiceUuid);
    const qr = extractQR(result.data);

    await prisma.firmaFiscalFactura.update({
      where: { id: firma.id },
      data: {
        estado: result.estadoExpedicion as any,
        fiskalyState: (result.data as any)?.state || null,
        responseData: result.data as any,
        qrUrl: qr.url || firma.qrUrl,
        qrText: qr.text || firma.qrText,
        qrImage: qr.image || firma.qrImage,
        ...(result.estadoExpedicion === 'FIRMADA' ? { firmadoAt: new Date() } : {}),
      },
    });

    await prisma.factura.update({
      where: { id: factura.id },
      data: {
        estadoExpedicion: result.estadoExpedicion as any,
        verifactuEstado: result.estadoExpedicion,
        verifactuQR: qr.url || undefined,
      },
    });

    logger.info(`Fiskaly query ${factura.numeroCompleto}: ${result.estadoExpedicion}`);

    return {
      success: result.estadoExpedicion === 'FIRMADA',
      estadoExpedicion: result.estadoExpedicion,
      qrUrl: qr.url || firma.qrUrl || undefined,
      qrText: qr.text || firma.qrText || undefined,
      qrImage: qr.image || firma.qrImage || undefined,
    };
  }

  async signBatch(facturaIds: string[]): Promise<{
    total: number;
    success: number;
    errors: Array<{ facturaId: string; numero: string; error: string }>;
  }> {
    let success = 0;
    const errors: Array<{ facturaId: string; numero: string; error: string }> = [];

    for (const id of facturaIds) {
      try {
        const result = await this.signInvoice(id);
        if (result.success) {
          success++;
        } else {
          const f = await prisma.factura.findUnique({ where: { id }, select: { numeroCompleto: true } });
          errors.push({ facturaId: id, numero: f?.numeroCompleto || id, error: result.error || 'Error desconocido' });
        }
      } catch (err: any) {
        const f = await prisma.factura.findUnique({ where: { id }, select: { numeroCompleto: true } });
        errors.push({ facturaId: id, numero: f?.numeroCompleto || id, error: err.message });
      }
    }

    return { total: facturaIds.length, success, errors };
  }

  async queryPending(): Promise<{
    total: number;
    firmadas: number;
    pendientes: number;
    errores: number;
  }> {
    const pendientes = await prisma.firmaFiscalFactura.findMany({
      where: { estado: 'POR_FIRMAR' },
      include: { factura: { select: { id: true, numeroCompleto: true } } },
    });

    let firmadas = 0;
    let errores = 0;

    for (const firma of pendientes) {
      try {
        const result = await this.queryInvoiceStatus(firma.facturaId);
        if (result.estadoExpedicion === 'FIRMADA') firmadas++;
        else if (result.estadoExpedicion === 'ERROR_FIRMA') errores++;
      } catch {
        errores++;
      }
    }

    return {
      total: pendientes.length,
      firmadas,
      pendientes: pendientes.length - firmadas - errores,
      errores,
    };
  }

  async getSigningStatus(facturaId: string): Promise<{
    firmada: boolean;
    estado: string;
    qrUrl?: string;
    qrImage?: string;
    responseData?: unknown;
    incidencia?: { motivo: string; fecha: Date };
  } | null> {
    const firma = await prisma.firmaFiscalFactura.findFirst({
      where: { facturaId },
      orderBy: { createdAt: 'desc' },
    });

    if (!firma) return null;

    return {
      firmada: firma.estado === 'FIRMADA',
      estado: firma.estado,
      qrUrl: firma.qrUrl || undefined,
      qrImage: firma.qrImage || undefined,
      responseData: firma.responseData,
      ...(firma.incidenciaMotivo
        ? {
            incidencia: {
              motivo: firma.incidenciaMotivo,
              fecha: firma.incidenciaFecha!,
            },
          }
        : {}),
    };
  }
  async setup(apiKey: string, apiSecret: string, entorno: string): Promise<{
    signerId: string; clientId: string;
  }> {
    const empresa = await prisma.configEmpresa.findFirst();
    if (!empresa) throw new Error('Configuración de empresa no encontrada');

    const url = entorno === 'LIVE'
      ? 'https://live.es.sign.fiskaly.com/api/v1'
      : 'https://test.es.sign.fiskaly.com/api/v1';

    await prisma.configEmpresa.update({
      where: { id: empresa.id },
      data: {
        fiskalyApiKey: apiKey,
        fiskalyApiSecret: apiSecret,
        fiskalyUrl: url,
        fiskalyEntorno: entorno,
        verifactuActivo: true,
      },
    });

    const client = await FiskalyClient.createForSetup(apiKey, apiSecret, entorno);
    const result = await client.fullSetup();

    logger.info(`Fiskaly setup: signer=${result.signerId} client=${result.clientId}`);
    return result;
  }
}

export const fiskalyService = new FiskalyService();
