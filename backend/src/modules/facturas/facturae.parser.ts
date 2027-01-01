interface FacturaeImportResult {
  proveedor: {
    nombre: string;
    cifNif: string;
    direccion?: string;
    codigoPostal?: string;
    ciudad?: string;
    provincia?: string;
  };
  factura: {
    numero: string;
    fecha: string;
    fechaVencimiento?: string;
    moneda: string;
    formaPago?: string;
    observaciones?: string;
  };
  lineas: {
    descripcion: string;
    cantidad: number;
    precioUnitario: number;
    descuento: number;
    tipoIva: number;
    total: number;
  }[];
  totales: {
    baseImponible: number;
    totalIVA: number;
    total: number;
  };
}

function getTag(xml: string, tag: string): string {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i');
  const match = xml.match(regex);
  return match ? match[1].trim() : '';
}

function getAllTags(xml: string, tag: string): string[] {
  const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'gi');
  const results: string[] = [];
  let match;
  while ((match = regex.exec(xml)) !== null) {
    results.push(match[1].trim());
  }
  return results;
}

function getTagNum(xml: string, tag: string): number {
  const val = getTag(xml, tag);
  return val ? parseFloat(val) || 0 : 0;
}

export function parseFacturaeXML(xmlContent: string): FacturaeImportResult {
  const sellerParty = getTag(xmlContent, 'SellerParty');
  const buyerParty = getTag(xmlContent, 'BuyerParty');

  const legalEntity = getTag(sellerParty, 'LegalEntity');
  const individual = getTag(sellerParty, 'Individual');

  let nombre = '';
  let cifNif = '';

  if (legalEntity) {
    nombre = getTag(legalEntity, 'CorporateName');
    const taxId = getTag(sellerParty, 'TaxIdentification');
    cifNif = getTag(taxId, 'TaxIdentificationNumber');
  } else if (individual) {
    const name = getTag(individual, 'Name');
    const firstName = getTag(individual, 'FirstSurname');
    nombre = `${name} ${firstName}`.trim();
    const taxId = getTag(sellerParty, 'TaxIdentification');
    cifNif = getTag(taxId, 'TaxIdentificationNumber');
  }

  const address = getTag(legalEntity || individual || sellerParty, 'AddressInSpain') ||
                  getTag(legalEntity || individual || sellerParty, 'OverseasAddress');

  const invoices = getAllTags(xmlContent, 'Invoice');
  const invoiceXml = invoices[0] || xmlContent;

  const invoiceHeader = getTag(invoiceXml, 'InvoiceHeader');
  const numero = getTag(invoiceHeader, 'InvoiceNumber') ||
                 getTag(invoiceHeader, 'InvoiceSeriesCode') + getTag(invoiceHeader, 'InvoiceNumber');

  const issueData = getTag(invoiceXml, 'InvoiceIssueData');
  const fecha = getTag(issueData, 'IssueDate');
  const moneda = getTag(issueData, 'InvoiceCurrencyCode') || 'EUR';

  const paymentDetails = getTag(invoiceXml, 'PaymentDetails');
  const installment = getTag(paymentDetails, 'Installment');
  const fechaVencimiento = getTag(installment, 'InstallmentDueDate');
  const paymentCode = getTag(installment, 'PaymentMeans');

  const paymentMethods: Record<string, string> = {
    '01': 'EFECTIVO', '02': 'DOMICILIACION', '04': 'TRANSFERENCIA', '05': 'TARJETA',
  };

  const invoiceLines = getAllTags(invoiceXml, 'InvoiceLine');
  const lineas = invoiceLines.map(line => {
    const descripcion = getTag(line, 'ItemDescription');
    const cantidad = getTagNum(line, 'Quantity');
    const precioUnitario = getTagNum(line, 'UnitPriceWithoutTax');
    const descuento = getTagNum(line, 'DiscountRate');
    const totalCost = getTagNum(line, 'TotalCost');

    const tax = getTag(line, 'Tax');
    const tipoIva = getTagNum(tax, 'TaxRate');
    const taxAmount = getTagNum(tax, 'TaxAmount') || getTagNum(line, 'TaxAmount');

    return {
      descripcion,
      cantidad: cantidad || 1,
      precioUnitario,
      descuento,
      tipoIva: tipoIva || 21,
      total: totalCost || (cantidad || 1) * precioUnitario * (1 - descuento / 100),
    };
  });

  const totalsTag = getTag(invoiceXml, 'InvoiceTotals');
  const baseImponible = getTagNum(totalsTag, 'TotalGrossAmountBeforeTaxes') || getTagNum(totalsTag, 'TotalGrossAmount');
  const totalIVA = getTagNum(totalsTag, 'TotalTaxOutputs');
  const total = getTagNum(totalsTag, 'InvoiceTotal') || getTagNum(totalsTag, 'TotalOutstandingAmount');

  return {
    proveedor: {
      nombre,
      cifNif,
      direccion: getTag(address, 'Address'),
      codigoPostal: getTag(address, 'PostCode'),
      ciudad: getTag(address, 'Town'),
      provincia: getTag(address, 'Province'),
    },
    factura: {
      numero,
      fecha,
      fechaVencimiento,
      moneda,
      formaPago: paymentMethods[paymentCode] || undefined,
      observaciones: getTag(invoiceXml, 'AdditionalData') || undefined,
    },
    lineas,
    totales: { baseImponible, totalIVA, total },
  };
}
