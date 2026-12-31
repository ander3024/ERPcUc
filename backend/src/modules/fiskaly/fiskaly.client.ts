import axios, { AxiosError } from 'axios';
import { v4 as uuidv4 } from 'uuid';
import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';
import type {
  FiskalyConfig,
  FiskalySignResult,
  FiskalyInvoicePayload,
  FiskalyAuthResponse,
} from './fiskaly.types';

// ============================================
// Fiskaly HTTP Client
// Handles: auth (api_key + refresh), taxpayer/signer/client setup,
// invoice PUT (submit), invoice GET (query status)
// ============================================

export class FiskalyClient {
  private config: FiskalyConfig;

  constructor(config: FiskalyConfig) {
    this.config = config;
  }

  static async fromDB(): Promise<FiskalyClient> {
    const empresa = await prisma.configEmpresa.findFirst();
    if (!empresa) throw new Error('Configuración de empresa no encontrada');
    if (!empresa.fiskalyApiKey || !empresa.fiskalyApiSecret) {
      throw new Error('Fiskaly no configurado: faltan api_key o api_secret');
    }
    if (!empresa.fiskalyClientId) {
      throw new Error('Fiskaly no configurado: falta client_id. Ejecute el setup primero.');
    }

    return new FiskalyClient({
      apiKey: empresa.fiskalyApiKey,
      apiSecret: empresa.fiskalyApiSecret,
      clientId: empresa.fiskalyClientId,
      signerId: empresa.fiskalySignerId || '',
      url: empresa.fiskalyUrl || 'https://test.es.sign.fiskaly.com/api/v1',
      entorno: empresa.fiskalyEntorno || 'TEST',
      taxpayerNif: empresa.verifactuNIF || empresa.cif,
      taxpayerName: empresa.verifactuNombreRazon || empresa.nombre,
      tokens: empresa.fiskalyTokens as FiskalyAuthResponse['content'] | null,
    });
  }

  static async createForSetup(apiKey: string, apiSecret: string, entorno: string): Promise<FiskalyClient> {
    const empresa = await prisma.configEmpresa.findFirst();
    if (!empresa) throw new Error('Configuración de empresa no encontrada');

    const url = entorno === 'LIVE'
      ? 'https://live.es.sign.fiskaly.com/api/v1'
      : 'https://test.es.sign.fiskaly.com/api/v1';

    return new FiskalyClient({
      apiKey,
      apiSecret,
      clientId: '',
      signerId: '',
      url,
      entorno,
      taxpayerNif: empresa.verifactuNIF || empresa.cif,
      taxpayerName: empresa.verifactuNombreRazon || empresa.nombre,
      tokens: null,
    });
  }

  // --- Auth ---

  private isTokenValid(token: { bearer: string; expires_at: number }): boolean {
    const now = Math.floor(Date.now() / 1000);
    return now < token.expires_at - 60;
  }

  private async authenticate(): Promise<string> {
    const tokens = this.config.tokens;
    const at = tokens?.access_token;
    const rt = tokens?.refresh_token;

    if (at?.bearer && at.expires_at && this.isTokenValid(at as { bearer: string; expires_at: number })) {
      return at.bearer;
    }

    let payload: Record<string, unknown>;
    if (rt?.bearer && rt.expires_at && this.isTokenValid(rt as { bearer: string; expires_at: number })) {
      logger.info('Fiskaly: refresh token');
      payload = { content: { refresh_token: rt.bearer } };
    } else {
      logger.info('Fiskaly: auth con api_key');
      payload = {
        content: {
          api_key: this.config.apiKey,
          api_secret: this.config.apiSecret,
        },
      };
    }

    const resp = await axios.post(`${this.config.url}/auth`, payload, {
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    });

    if (resp.status !== 200) {
      throw new Error(`Fiskaly auth error: ${resp.status} ${JSON.stringify(resp.data)}`);
    }

    const newTokens = resp.data.content as FiskalyAuthResponse['content'];
    this.config.tokens = newTokens;

    await prisma.configEmpresa.updateMany({
      data: { fiskalyTokens: resp.data.content },
    });

    return newTokens.access_token.bearer;
  }

  private async headers(): Promise<Record<string, string>> {
    const bearer = await this.authenticate();
    return {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bearer}`,
    };
  }

  // --- Setup: Taxpayer + Signer + Client ---

  async setupTaxpayer(): Promise<Record<string, unknown>> {
    const h = await this.headers();
    const resp = await axios.put(`${this.config.url}/taxpayer`, {
      content: {
        issuer: {
          tax_number: this.config.taxpayerNif,
          legal_name: this.config.taxpayerName,
        },
        territory: 'SPAIN_OTHER',
      },
    }, { headers: h });
    logger.info(`Fiskaly taxpayer setup: ${resp.status}`);
    return resp.data;
  }

  async setupSigner(): Promise<string> {
    const h = await this.headers();
    const signerId = uuidv4();
    const resp = await axios.put(`${this.config.url}/signers/${signerId}`, {
      content: {},
    }, { headers: h });
    logger.info(`Fiskaly signer created: ${signerId} status=${resp.status}`);

    await prisma.configEmpresa.updateMany({
      data: { fiskalySignerId: signerId },
    });
    this.config.signerId = signerId;
    return signerId;
  }

  async setupClient(): Promise<string> {
    if (!this.config.signerId) throw new Error('Signer no configurado');
    const h = await this.headers();
    const clientId = uuidv4();
    const resp = await axios.put(`${this.config.url}/clients/${clientId}`, {
      content: { signer_id: this.config.signerId },
    }, { headers: h });
    logger.info(`Fiskaly client created: ${clientId} status=${resp.status}`);

    await prisma.configEmpresa.updateMany({
      data: { fiskalyClientId: clientId },
    });
    this.config.clientId = clientId;
    return clientId;
  }

  async fullSetup(): Promise<{ signerId: string; clientId: string }> {
    await this.setupTaxpayer();
    const signerId = await this.setupSigner();
    const clientId = await this.setupClient();
    return { signerId, clientId };
  }

  // --- Invoice operations ---

  async submitInvoice(invoiceUuid: string, payload: FiskalyInvoicePayload): Promise<FiskalySignResult> {
    const h = await this.headers();
    const url = `${this.config.url}/clients/${this.config.clientId}/invoices/${invoiceUuid}`;

    try {
      const resp = await axios.put(url, payload, { headers: h });
      logger.info(`Fiskaly PUT invoice ${invoiceUuid}: ${resp.status}`);
      return {
        estadoExpedicion: (resp.status === 200 || resp.status === 201) ? 'POR_FIRMAR' : 'ERROR_FIRMA',
        statusCode: resp.status,
        data: resp.data,
      };
    } catch (err) {
      if (err instanceof AxiosError && err.response) {
        logger.error(`Fiskaly PUT error ${invoiceUuid}: ${err.response.status} ${JSON.stringify(err.response.data)}`);
        return {
          estadoExpedicion: 'ERROR_FIRMA',
          statusCode: err.response.status,
          data: err.response.data || {},
        };
      }
      throw err;
    }
  }

  async queryInvoice(invoiceUuid: string): Promise<FiskalySignResult> {
    const h = await this.headers();
    const url = `${this.config.url}/clients/${this.config.clientId}/invoices/${invoiceUuid}`;

    try {
      const resp = await axios.get(url, { headers: h });
      logger.info(`Fiskaly GET invoice ${invoiceUuid}: ${resp.status}`);
      return {
        estadoExpedicion: resp.status === 200 ? 'FIRMADA' : 'ERROR_FIRMA',
        statusCode: resp.status,
        data: resp.data,
      };
    } catch (err) {
      if (err instanceof AxiosError && err.response) {
        logger.error(`Fiskaly GET error ${invoiceUuid}: ${err.response.status}`);
        return {
          estadoExpedicion: 'ERROR_FIRMA',
          statusCode: err.response.status,
          data: err.response.data || {},
        };
      }
      throw err;
    }
  }
}
