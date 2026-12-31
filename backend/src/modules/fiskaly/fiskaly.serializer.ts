import type {
  FiskalyItem,
  FiskalySimplified,
  FiskalyComplete,
  FiskalyCorrecting,
  FiskalyExternal,
  FiskalyInvoicePayload,
  Recipient,
  Category,
  System,
  ItemConcept,
  CorrectingCode,
} from './fiskaly.types';

// ============================================
// NEXO Factura → Fiskaly API Serializer
// Modeled after Olula's serializador.py
// ============================================

export interface NexoLinea {
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  descuento: number;
  descuento2?: number;
  descuento3?: number;
  tipoIva: number;
  baseLinea: number;
  ivaLinea: number;
  totalLinea: number;
}

export interface NexoCliente {
  nombre: string;
  cifNif: string | null;
  direccion: string | null;
  codigoPostal: string | null;
  pais: string;
  regimenIva: string | null;
  facturaSimplificada: boolean;
}

export interface NexoFactura {
  id: string;
  serie: string;
  numeroCompleto: string;
  fecha: Date;
  baseImponible: number;
  totalIva: number;
  totalIrpf: number;
  total: number;
  monedaCodigo: string;
  tasaCambio: number;
  esRectificativa: boolean;
  facturaOriginalId: string | null;
  lineas: NexoLinea[];
  cliente: NexoCliente;
}

export interface RectificadaInfo {
  invoiceUuid: string;
  correctingCode: CorrectingCode;
}

const EU_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR',
  'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'SE',
]);

function str2(n: number): string {
  return n.toFixed(2);
}

function str8(n: number): string {
  return n.toFixed(8);
}

function normalizeText(text: string): string {
  return text
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!ºª·.,:()]/g, '')
    .substring(0, 500) || 'ARTICULO';
}

function getConcept(pais: string): ItemConcept {
  return pais === 'ES' ? 'NATIONAL_OR_SIMPLIFIED' : 'INTERNATIONAL_GOOD';
}

function getCategory(tipoIva: number, regimenIva: string | null, tipoRecargo = 0): Category {
  const regimen = (regimenIva || 'General').toLowerCase();

  if (regimen.includes('isp') || regimen.includes('invers')) {
    return { type: 'INVERSE_VAT' };
  }

  if (tipoIva === 0) {
    if (regimen.includes('exent')) return { type: 'NO_VAT', cause: 'TAXABLE_EXEMPT_1' };
    return { type: 'NO_VAT', cause: 'NON_TAXABLE_1' };
  }

  const cat: Category = { type: 'VAT', rate: str2(tipoIva) };
  if (tipoRecargo > 0) {
    return { ...cat, additional_vat: { rate: str2(tipoRecargo), amount: '0.00' } };
  }
  return cat;
}

function getSystem(regimenIva: string | null, tipoIva: number, pais: string, tipoRecargo = 0): System {
  const regimen = (regimenIva || 'General').toLowerCase();

  if (regimen.includes('export') || (pais !== 'ES' && tipoIva === 0)) {
    return { type: 'EXPORT', cause: 'TAXABLE_EXEMPT_2' };
  }

  if (regimen.includes('recargo') || tipoRecargo > 0) {
    return { type: 'EQUIVALENCE_SURCHARGE', category: getCategory(tipoIva, regimenIva, tipoRecargo) };
  }

  return { type: 'REGULAR', category: getCategory(tipoIva, regimenIva) };
}

function serializeLine(
  linea: NexoLinea,
  regimenIva: string | null,
  pais: string,
  tasaCambio: number,
): FiskalyItem {
  const tc = tasaCambio !== 1 ? tasaCambio : 1;

  // base = amount without IVA (after discounts)
  const base = linea.baseLinea * tc;
  // totalConIva = base + IVA (what Fiskaly expects as full_amount)
  const totalConIva = linea.totalLinea * tc;

  const cantidad = linea.cantidad;
  // unit_amount = base price per unit (without IVA, without discount)
  const precioUnitSinIva = linea.precioUnitario * tc;
  // discount per unit
  const precioUnitConDto = cantidad !== 0 ? base / cantidad : 0;
  const dtoPorUnidad = precioUnitSinIva - precioUnitConDto;
  const dtoFinal = Math.abs(dtoPorUnidad) < 0.005 ? 0 : dtoPorUnidad;

  return {
    text: normalizeText(linea.descripcion),
    quantity: str8(cantidad),
    unit_amount: str8(precioUnitSinIva),
    discount: str8(dtoFinal),
    full_amount: str8(totalConIva),
    system: getSystem(regimenIva, linea.tipoIva, pais),
    concept: getConcept(pais),
  };
}

function getRecipient(cliente: NexoCliente): Recipient {
  const pais = cliente.pais || 'ES';
  const nombre = normalizeText(cliente.nombre || 'SIN NOMBRE');
  const cifNif = cliente.cifNif || '';
  const direccion = normalizeText(cliente.direccion || '');
  const cp = cliente.codigoPostal || '00000';

  if (pais === 'ES') {
    return {
      id: { legal_name: nombre, tax_number: cifNif },
      address_line: direccion,
      postal_code: cp,
    };
  }

  return {
    id: {
      legal_name: nombre,
      type: EU_COUNTRIES.has(pais) ? 'TAX_NUMBER' : 'OTHER',
      number: cifNif || 'N/A',
      country_code: pais,
    } as Recipient['id'],
    address_line: direccion,
    postal_code: cp,
  };
}

function buildSimplified(factura: NexoFactura): FiskalySimplified {
  const items = factura.lineas.map(l =>
    serializeLine(l, factura.cliente.regimenIva, factura.cliente.pais, factura.tasaCambio)
  );

  // total - IRPF, converted to EUR
  const tc = factura.tasaCambio !== 1 ? factura.tasaCambio : 1;
  const totalSinIrpf = (factura.total - factura.totalIrpf) * tc;

  return {
    type: 'SIMPLIFIED',
    series: factura.serie,
    number: factura.numeroCompleto,
    text: 'FACTURA DE VENTA',
    full_amount: str2(totalSinIrpf),
    items,
  };
}

function buildComplete(factura: NexoFactura): FiskalyComplete {
  return {
    type: 'COMPLETE',
    data: buildSimplified(factura),
    recipients: [getRecipient(factura.cliente)],
  };
}

function buildCorrecting(factura: NexoFactura, rect: RectificadaInfo): FiskalyCorrecting {
  const invoice = factura.cliente.facturaSimplificada
    ? buildSimplified(factura)
    : buildComplete(factura);
  return { type: 'CORRECTING', id: rect.invoiceUuid, invoice, method: 'DIFFERENCES', code: rect.correctingCode };
}

function buildExternal(factura: NexoFactura): FiskalyExternal {
  const data = factura.cliente.facturaSimplificada
    ? buildSimplified(factura)
    : buildComplete(factura);
  return { type: 'EXTERNAL', data };
}

export function serializeInvoice(
  factura: NexoFactura,
  rectificada: RectificadaInfo | null = null,
  external = false,
): FiskalyInvoicePayload {
  if (external) return { content: buildExternal(factura) };
  if (factura.esRectificativa && rectificada) return { content: buildCorrecting(factura, rectificada) };
  if (factura.cliente.facturaSimplificada) return { content: buildSimplified(factura) };
  return { content: buildComplete(factura) };
}

export function validatePayload(payload: FiskalyInvoicePayload): string[] {
  const errors: string[] = [];
  const c = payload.content;

  const body = c.type === 'COMPLETE' ? c.data
    : c.type === 'CORRECTING' ? (c.invoice.type === 'COMPLETE' ? c.invoice.data : c.invoice)
    : c.type === 'EXTERNAL' ? (c.data.type === 'COMPLETE' ? c.data.data : c.data)
    : c;

  if (!('items' in body) || !body.items.length) {
    errors.push('Factura sin líneas');
    return errors;
  }

  const totalItems = body.items.reduce((s: number, i: FiskalyItem) => s + parseFloat(i.full_amount), 0);
  const totalDeclared = parseFloat(body.full_amount);
  if (Math.abs(totalItems - totalDeclared) > 0.10) {
    errors.push(`Descuadre total: líneas=${totalItems.toFixed(2)} vs declarado=${totalDeclared.toFixed(2)}`);
  }

  if (c.type === 'COMPLETE' && !c.recipients.length) {
    errors.push('Factura completa sin destinatario');
  }
  if (c.type === 'COMPLETE') {
    for (const r of c.recipients) {
      if ('tax_number' in r.id && !r.id.tax_number) {
        errors.push('Destinatario sin NIF/CIF');
      }
    }
  }
  if (c.type === 'CORRECTING' && !c.id) {
    errors.push('Rectificativa sin UUID de factura original');
  }

  return errors;
}
