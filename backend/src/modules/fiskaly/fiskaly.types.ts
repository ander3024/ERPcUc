import { z } from 'zod';

// ============================================
// Fiskaly VeriFACTU API Type Definitions
// Based on Fiskaly REST API v1 (Spain signing)
// ============================================

// --- Enums ---

export const SystemType = z.enum([
  'REGULAR',
  'EQUIVALENCE_SURCHARGE',
  'EXPORT',
]);
export type SystemType = z.infer<typeof SystemType>;

export const CategoryType = z.enum(['VAT', 'NO_VAT', 'INVERSE_VAT']);
export type CategoryType = z.infer<typeof CategoryType>;

export const TaxableExempt = z.enum([
  'TAXABLE_EXEMPT_1',
  'TAXABLE_EXEMPT_2',
  'TAXABLE_EXEMPT_3',
  'TAXABLE_EXEMPT_4',
  'TAXABLE_EXEMPT_5',
  'TAXABLE_EXEMPT_6',
  'TAXABLE_EXEMPT_7',
  'TAXABLE_EXEMPT_8',
]);
export type TaxableExempt = z.infer<typeof TaxableExempt>;

export const NonTaxable = z.enum([
  'NON_TAXABLE_1',
  'NON_TAXABLE_2',
  'NON_TAXABLE_3',
  'NON_TAXABLE_4',
]);
export type NonTaxable = z.infer<typeof NonTaxable>;

export const ItemConcept = z.enum([
  'NATIONAL_OR_SIMPLIFIED',
  'INTERNATIONAL_SERVICE',
  'INTERNATIONAL_GOOD',
]);
export type ItemConcept = z.infer<typeof ItemConcept>;

export const CorrectingCode = z.enum([
  'CORRECTION_1',
  'CORRECTION_2',
  'CORRECTION_3',
  'CORRECTION_4',
]);
export type CorrectingCode = z.infer<typeof CorrectingCode>;

export const InvoiceType = z.enum([
  'SIMPLIFIED',
  'COMPLETE',
  'CORRECTING',
  'EXTERNAL',
]);
export type InvoiceType = z.infer<typeof InvoiceType>;

export const RecipientIdType = z.enum([
  'TAX_NUMBER',
  'PASSPORT',
  'DOCUMENT',
  'CERTIFICATE',
  'OTHER',
]);
export type RecipientIdType = z.infer<typeof RecipientIdType>;

export const EstadoExpedicion = z.enum([
  'BORRADOR',
  'EMITIDA',
  'POR_FIRMAR',
  'FIRMADA',
  'ERROR_FIRMA',
  'ANULADA',
  'PRE_VERIFACTU',
]);
export type EstadoExpedicion = z.infer<typeof EstadoExpedicion>;

// --- Category schemas ---

export const AdditionalVAT = z.object({
  rate: z.string(),
  amount: z.string(),
});
export type AdditionalVAT = z.infer<typeof AdditionalVAT>;

export const CategoryVAT = z.object({
  type: z.literal('VAT'),
  rate: z.string(),
  additional_vat: AdditionalVAT.optional(),
});
export type CategoryVAT = z.infer<typeof CategoryVAT>;

export const CategoryNoVAT = z.object({
  type: z.literal('NO_VAT'),
  cause: z.union([TaxableExempt, NonTaxable]),
});
export type CategoryNoVAT = z.infer<typeof CategoryNoVAT>;

export const CategoryInverseVAT = z.object({
  type: z.literal('INVERSE_VAT'),
});
export type CategoryInverseVAT = z.infer<typeof CategoryInverseVAT>;

export const Category = z.discriminatedUnion('type', [
  CategoryVAT,
  CategoryNoVAT,
  CategoryInverseVAT,
]);
export type Category = z.infer<typeof Category>;

// --- System schemas ---

export const SystemRegular = z.object({
  type: z.literal('REGULAR'),
  category: Category,
});
export type SystemRegular = z.infer<typeof SystemRegular>;

export const SystemExport = z.object({
  type: z.literal('EXPORT'),
  cause: TaxableExempt,
});
export type SystemExport = z.infer<typeof SystemExport>;

export const SystemEquivalenceSurcharge = z.object({
  type: z.literal('EQUIVALENCE_SURCHARGE'),
  category: Category,
});
export type SystemEquivalenceSurcharge = z.infer<typeof SystemEquivalenceSurcharge>;

export const System = z.discriminatedUnion('type', [
  SystemRegular,
  SystemExport,
  SystemEquivalenceSurcharge,
]);
export type System = z.infer<typeof System>;

// --- Item schema ---

export const FiskalyItem = z.object({
  text: z.string().max(500),
  quantity: z.string(),
  unit_amount: z.string(),
  discount: z.string(),
  full_amount: z.string(),
  system: System,
  concept: ItemConcept,
});
export type FiskalyItem = z.infer<typeof FiskalyItem>;

// --- Recipient schemas ---

export const NationalIdentification = z.object({
  legal_name: z.string(),
  tax_number: z.string(),
});
export type NationalIdentification = z.infer<typeof NationalIdentification>;

export const InternationalIdentification = z.object({
  legal_name: z.string(),
  type: RecipientIdType,
  number: z.string(),
  country_code: z.string().length(2),
});
export type InternationalIdentification = z.infer<typeof InternationalIdentification>;

export const Recipient = z.object({
  id: z.union([NationalIdentification, InternationalIdentification]),
  address_line: z.string(),
  postal_code: z.string(),
});
export type Recipient = z.infer<typeof Recipient>;

// --- Invoice schemas ---

export const FiskalySimplified = z.object({
  type: z.literal('SIMPLIFIED'),
  number: z.string(),
  series: z.string(),
  issued_at: z.string().optional(),
  text: z.string(),
  full_amount: z.string(),
  items: z.array(FiskalyItem).min(1),
});
export type FiskalySimplified = z.infer<typeof FiskalySimplified>;

export const FiskalyComplete = z.object({
  type: z.literal('COMPLETE'),
  data: FiskalySimplified,
  recipients: z.array(Recipient).min(1),
});
export type FiskalyComplete = z.infer<typeof FiskalyComplete>;

export const FiskalyCorrecting = z.object({
  type: z.literal('CORRECTING'),
  id: z.string(),
  invoice: z.union([FiskalyComplete, FiskalySimplified]),
  method: z.literal('DIFFERENCES'),
  code: CorrectingCode,
});
export type FiskalyCorrecting = z.infer<typeof FiskalyCorrecting>;

export const FiskalyExternal = z.object({
  type: z.literal('EXTERNAL'),
  data: z.union([FiskalyComplete, FiskalySimplified]),
});
export type FiskalyExternal = z.infer<typeof FiskalyExternal>;

export const FiskalyInvoiceContent = z.union([
  FiskalySimplified,
  FiskalyComplete,
  FiskalyCorrecting,
  FiskalyExternal,
]);
export type FiskalyInvoiceContent = z.infer<typeof FiskalyInvoiceContent>;

export const FiskalyInvoicePayload = z.object({
  content: FiskalyInvoiceContent,
});
export type FiskalyInvoicePayload = z.infer<typeof FiskalyInvoicePayload>;

// --- Auth schemas ---

export const FiskalyToken = z.object({
  bearer: z.string(),
  expires_at: z.number(),
});
export type FiskalyToken = z.infer<typeof FiskalyToken>;

export const FiskalyAuthResponse = z.object({
  content: z.object({
    access_token: FiskalyToken,
    refresh_token: FiskalyToken,
  }),
});
export type FiskalyAuthResponse = z.infer<typeof FiskalyAuthResponse>;

// --- Config type ---

export interface FiskalyConfig {
  apiKey: string;
  apiSecret: string;
  clientId: string;
  signerId: string;
  url: string;
  entorno: string;
  taxpayerNif: string;
  taxpayerName: string;
  tokens: FiskalyAuthResponse['content'] | null;
}

export interface FiskalySignResult {
  estadoExpedicion: EstadoExpedicion;
  statusCode: number;
  data: Record<string, unknown>;
}
