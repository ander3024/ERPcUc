import { prisma } from '../../config/database';

function escapeXml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

function fmtDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function fmtAmount(n: number): string {
  return n.toFixed(2);
}

function cifTipo(cif: string): string {
  if (!cif) return 'NIF';
  const first = cif.charAt(0).toUpperCase();
  if (['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'J', 'N', 'P', 'Q', 'R', 'S', 'U', 'V', 'W'].includes(first)) return 'CIF';
  return 'NIF';
}

function personType(cif: string): 'J' | 'F' {
  const tipo = cifTipo(cif);
  return tipo === 'CIF' ? 'J' : 'F';
}

export async function generarFacturaeXML(facturaId: string): Promise<string> {
  const factura = await prisma.factura.findUnique({
    where: { id: facturaId },
    include: {
      cliente: true,
      lineas: { orderBy: { orden: 'asc' } },
      formaPago: true,
    },
  });

  if (!factura) throw new Error('Factura no encontrada');

  const empresa = await prisma.configEmpresa.findFirst();
  if (!empresa) throw new Error('Configuración de empresa no encontrada');

  const ivaGroups: Record<number, { base: number; cuota: number }> = {};
  factura.lineas.forEach(l => {
    const rate = l.tipoIva;
    if (!ivaGroups[rate]) ivaGroups[rate] = { base: 0, cuota: 0 };
    ivaGroups[rate].base += l.baseLinea;
    ivaGroups[rate].cuota += l.ivaLinea;
  });

  const tipoDoc = factura.esRectificativa ? 'RA' : factura.esAbono ? 'RA' : 'FC';
  const codigoMoneda = 'EUR';

  const sellerPersonType = personType(empresa.cif || '');
  const buyerPersonType = personType(factura.cifNif || factura.cliente.cifNif || '');

  function sellerParty(): string {
    const cif = escapeXml(empresa!.cif || '');
    if (sellerPersonType === 'J') {
      return `<LegalEntity>
              <CorporateName>${escapeXml(empresa!.nombre || '')}</CorporateName>
              <AddressInSpain>
                <Address>${escapeXml(empresa!.direccion || '')}</Address>
                <PostCode>${escapeXml(empresa!.codigoPostal || '00000')}</PostCode>
                <Town>${escapeXml(empresa!.ciudad || '')}</Town>
                <Province>${escapeXml(empresa!.provincia || '')}</Province>
                <CountryCode>ESP</CountryCode>
              </AddressInSpain>
            </LegalEntity>`;
    }
    const parts = (empresa!.nombre || '').split(' ');
    return `<Individual>
              <Name>${escapeXml(parts[0] || '')}</Name>
              <FirstSurname>${escapeXml(parts.slice(1).join(' ') || '')}</FirstSurname>
              <AddressInSpain>
                <Address>${escapeXml(empresa!.direccion || '')}</Address>
                <PostCode>${escapeXml(empresa!.codigoPostal || '00000')}</PostCode>
                <Town>${escapeXml(empresa!.ciudad || '')}</Town>
                <Province>${escapeXml(empresa!.provincia || '')}</Province>
                <CountryCode>ESP</CountryCode>
              </AddressInSpain>
            </Individual>`;
  }

  function buyerParty(): string {
    const nombre = factura!.nombreCliente || factura!.cliente.nombre;
    const dir = factura!.direccion || factura!.cliente.direccion || '';
    const cp = factura!.codigoPostal || factura!.cliente.codigoPostal || '00000';
    const ciudad = factura!.ciudad || factura!.cliente.ciudad || '';
    const provincia = factura!.cliente.provincia || '';

    if (buyerPersonType === 'J') {
      return `<LegalEntity>
              <CorporateName>${escapeXml(nombre)}</CorporateName>
              <AddressInSpain>
                <Address>${escapeXml(dir)}</Address>
                <PostCode>${escapeXml(cp)}</PostCode>
                <Town>${escapeXml(ciudad)}</Town>
                <Province>${escapeXml(provincia)}</Province>
                <CountryCode>ESP</CountryCode>
              </AddressInSpain>
            </LegalEntity>`;
    }
    const parts = nombre.split(' ');
    return `<Individual>
              <Name>${escapeXml(parts[0] || '')}</Name>
              <FirstSurname>${escapeXml(parts.slice(1, 3).join(' ') || '')}</FirstSurname>
              <SecondSurname>${escapeXml(parts.slice(3).join(' ') || '')}</SecondSurname>
              <AddressInSpain>
                <Address>${escapeXml(dir)}</Address>
                <PostCode>${escapeXml(cp)}</PostCode>
                <Town>${escapeXml(ciudad)}</Town>
                <Province>${escapeXml(provincia)}</Province>
                <CountryCode>ESP</CountryCode>
              </AddressInSpain>
            </Individual>`;
  }

  const payMethodCode = factura.formaPago?.nombre?.toLowerCase().includes('transferencia') ? '04'
    : factura.formaPago?.nombre?.toLowerCase().includes('domiciliación') ? '02'
    : factura.formaPago?.nombre?.toLowerCase().includes('tarjeta') ? '05'
    : factura.formaPago?.nombre?.toLowerCase().includes('efectivo') ? '01'
    : factura.formaPago?.nombre?.toLowerCase().includes('pagaré') ? '06'
    : '04';

  const invoiceLines = factura.lineas.map((l, i) => `
        <InvoiceLine>
          <IssuerContractReference>${escapeXml(factura!.numeroCompleto)}</IssuerContractReference>
          <ItemDescription>${escapeXml(l.descripcion)}</ItemDescription>
          <Quantity>${fmtAmount(l.cantidad)}</Quantity>
          <UnitOfMeasure>01</UnitOfMeasure>
          <UnitPriceWithoutTax>${fmtAmount(l.precioUnitario)}</UnitPriceWithoutTax>
          <TotalCost>${fmtAmount(l.precioUnitario * l.cantidad)}</TotalCost>
          ${l.descuento > 0 ? `<DiscountsAndRebates>
            <Discount>
              <DiscountReason>Descuento comercial</DiscountReason>
              <DiscountRate>${fmtAmount(l.descuento)}</DiscountRate>
              <DiscountAmount>${fmtAmount(l.precioUnitario * l.cantidad * l.descuento / 100)}</DiscountAmount>
            </Discount>
          </DiscountsAndRebates>` : ''}
          <GrossAmount>${fmtAmount(l.baseLinea)}</GrossAmount>
          <TaxesOutputs>
            <Tax>
              <TaxTypeCode>01</TaxTypeCode>
              <TaxRate>${fmtAmount(l.tipoIva)}</TaxRate>
              <TaxableBase><TotalAmount>${fmtAmount(l.baseLinea)}</TotalAmount></TaxableBase>
              <TaxAmount><TotalAmount>${fmtAmount(l.ivaLinea)}</TotalAmount></TaxAmount>
            </Tax>
          </TaxesOutputs>
        </InvoiceLine>`).join('');

  const taxOutputs = Object.entries(ivaGroups).map(([rate, v]) => `
            <Tax>
              <TaxTypeCode>01</TaxTypeCode>
              <TaxRate>${fmtAmount(Number(rate))}</TaxRate>
              <TaxableBase><TotalAmount>${fmtAmount(v.base)}</TotalAmount></TaxableBase>
              <TaxAmount><TotalAmount>${fmtAmount(v.cuota)}</TotalAmount></TaxAmount>
            </Tax>`).join('');

  const irpfSection = factura.totalIrpf && factura.totalIrpf > 0 ? `
          <TaxesWithheld>
            <Tax>
              <TaxTypeCode>04</TaxTypeCode>
              <TaxRate>${fmtAmount(factura.retencion || 15)}</TaxRate>
              <TaxableBase><TotalAmount>${fmtAmount(factura.baseImponible)}</TotalAmount></TaxableBase>
              <TaxAmount><TotalAmount>${fmtAmount(factura.totalIrpf)}</TotalAmount></TaxAmount>
            </Tax>
          </TaxesWithheld>` : '';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<fe:Facturae xmlns:ds="http://www.w3.org/2000/09/xmldsig#" xmlns:fe="http://www.facturae.gob.es/formato/Versiones/Facturaev3_2_2.xml">
  <FileHeader>
    <SchemaVersion>3.2.2</SchemaVersion>
    <Modality>I</Modality>
    <InvoiceIssuerType>EM</InvoiceIssuerType>
    <Batch>
      <BatchIdentifier>${escapeXml(empresa.cif || '')}${escapeXml(factura.numeroCompleto)}</BatchIdentifier>
      <InvoicesCount>1</InvoicesCount>
      <TotalInvoicesAmount>
        <TotalAmount>${fmtAmount(factura.total)}</TotalAmount>
      </TotalInvoicesAmount>
      <TotalOutstandingAmount>
        <TotalAmount>${fmtAmount(factura.total)}</TotalAmount>
      </TotalOutstandingAmount>
      <TotalExecutableAmount>
        <TotalAmount>${fmtAmount(factura.total)}</TotalAmount>
      </TotalExecutableAmount>
      <InvoiceCurrencyCode>${codigoMoneda}</InvoiceCurrencyCode>
    </Batch>
  </FileHeader>
  <Parties>
    <SellerParty>
      <TaxIdentification>
        <PersonTypeCode>${sellerPersonType}</PersonTypeCode>
        <ResidenceTypeCode>R</ResidenceTypeCode>
        <TaxIdentificationNumber>${escapeXml(empresa.cif || '')}</TaxIdentificationNumber>
      </TaxIdentification>
      ${sellerParty()}
    </SellerParty>
    <BuyerParty>
      <TaxIdentification>
        <PersonTypeCode>${buyerPersonType}</PersonTypeCode>
        <ResidenceTypeCode>R</ResidenceTypeCode>
        <TaxIdentificationNumber>${escapeXml(factura.cifNif || factura.cliente.cifNif || '')}</TaxIdentificationNumber>
      </TaxIdentification>
      ${buyerParty()}
    </BuyerParty>
  </Parties>
  <Invoices>
    <Invoice>
      <InvoiceHeader>
        <InvoiceNumber>${escapeXml(factura.numeroCompleto)}</InvoiceNumber>
        <InvoiceSeriesCode>${escapeXml(factura.serie || '')}</InvoiceSeriesCode>
        <InvoiceDocumentType>${tipoDoc}</InvoiceDocumentType>
        <InvoiceClass>OO</InvoiceClass>
      </InvoiceHeader>
      <InvoiceIssueData>
        <IssueDate>${fmtDate(factura.fecha)}</IssueDate>
        <InvoiceCurrencyCode>${codigoMoneda}</InvoiceCurrencyCode>
        <TaxCurrencyCode>${codigoMoneda}</TaxCurrencyCode>
        <LanguageName>es</LanguageName>
      </InvoiceIssueData>
      <TaxesOutputs>${taxOutputs}
      </TaxesOutputs>${irpfSection}
      <InvoiceTotals>
        <TotalGrossAmount>${fmtAmount(factura.baseImponible)}</TotalGrossAmount>
        <TotalGrossAmountBeforeTaxes>${fmtAmount(factura.baseImponible)}</TotalGrossAmountBeforeTaxes>
        <TotalTaxOutputs>${fmtAmount(factura.totalIva)}</TotalTaxOutputs>
        <TotalTaxesWithheld>${fmtAmount(factura.totalIrpf || 0)}</TotalTaxesWithheld>
        <InvoiceTotal>${fmtAmount(factura.total)}</InvoiceTotal>
        <TotalOutstandingAmount>${fmtAmount(factura.total)}</TotalOutstandingAmount>
        <TotalExecutableAmount>${fmtAmount(factura.total)}</TotalExecutableAmount>
      </InvoiceTotals>
      <Items>${invoiceLines}
      </Items>
      <PaymentDetails>
        <Installment>
          <InstallmentDueDate>${fmtDate(factura.fechaVencimiento || factura.fecha)}</InstallmentDueDate>
          <InstallmentAmount>${fmtAmount(factura.total)}</InstallmentAmount>
          <PaymentMeans>${payMethodCode}</PaymentMeans>
          ${factura.cliente.iban ? `<AccountToBeCredited>
            <IBAN>${escapeXml(factura.cliente.iban.replace(/\s/g, ''))}</IBAN>
          </AccountToBeCredited>` : ''}
        </Installment>
      </PaymentDetails>
      ${factura.observaciones ? `<AdditionalData>
        <InvoiceAdditionalInformation>${escapeXml(factura.observaciones)}</InvoiceAdditionalInformation>
      </AdditionalData>` : ''}
    </Invoice>
  </Invoices>
</fe:Facturae>`;

  return xml;
}
