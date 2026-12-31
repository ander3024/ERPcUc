interface SEPAConfig {
  creditorId: string;
  creditorName: string;
  creditorIBAN: string;
  creditorBIC: string;
}

interface SEPARecibo {
  endToEndId: string;
  amount: number;
  mandateId: string;
  mandateDate: string;
  debtorName: string;
  debtorIBAN: string;
  debtorBIC?: string;
  concept: string;
  sequenceType: 'FRST' | 'RCUR' | 'FNAL' | 'OOFF';
}

interface SEPARemesa {
  messageId: string;
  paymentInfoId: string;
  requestedCollectionDate: string;
  recibos: SEPARecibo[];
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmtAmount(n: number): string {
  return n.toFixed(2);
}

function fmtDate(d: Date | string): string {
  const dt = typeof d === 'string' ? new Date(d) : d;
  return dt.toISOString().slice(0, 10);
}

function fmtDateTime(d: Date): string {
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function cleanIBAN(iban: string): string {
  return iban.replace(/\s/g, '').toUpperCase();
}

export function generateSEPAXml(remesa: SEPARemesa, config: SEPAConfig): string {
  const nbOfTxs = remesa.recibos.length;
  const ctrlSum = fmtAmount(remesa.recibos.reduce((s, r) => s + r.amount, 0));
  const now = new Date();

  const txns = remesa.recibos.map(r => `
        <DrctDbtTxInf>
          <PmtId>
            <EndToEndId>${escapeXml(r.endToEndId)}</EndToEndId>
          </PmtId>
          <InstdAmt Ccy="EUR">${fmtAmount(r.amount)}</InstdAmt>
          <DrctDbtTx>
            <MndtRltdInf>
              <MndtId>${escapeXml(r.mandateId)}</MndtId>
              <DtOfSgntr>${r.mandateDate}</DtOfSgntr>
            </MndtRltdInf>
          </DrctDbtTx>${r.debtorBIC ? `
          <DbtrAgt>
            <FinInstnId>
              <BIC>${escapeXml(r.debtorBIC)}</BIC>
            </FinInstnId>
          </DbtrAgt>` : `
          <DbtrAgt>
            <FinInstnId>
              <Othr>
                <Id>NOTPROVIDED</Id>
              </Othr>
            </FinInstnId>
          </DbtrAgt>`}
          <Dbtr>
            <Nm>${escapeXml(r.debtorName.substring(0, 70))}</Nm>
          </Dbtr>
          <DbtrAcct>
            <Id>
              <IBAN>${cleanIBAN(r.debtorIBAN)}</IBAN>
            </Id>
          </DbtrAcct>
          <RmtInf>
            <Ustrd>${escapeXml(r.concept.substring(0, 140))}</Ustrd>
          </RmtInf>
        </DrctDbtTxInf>`).join('');

  const seqType = remesa.recibos[0]?.sequenceType || 'RCUR';

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.008.001.02" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <CstmrDrctDbtInitn>
    <GrpHdr>
      <MsgId>${escapeXml(remesa.messageId)}</MsgId>
      <CreDtTm>${fmtDateTime(now)}</CreDtTm>
      <NbOfTxs>${nbOfTxs}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <InitgPty>
        <Nm>${escapeXml(config.creditorName.substring(0, 70))}</Nm>
      </InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${escapeXml(remesa.paymentInfoId)}</PmtInfId>
      <PmtMtd>DD</PmtMtd>
      <NbOfTxs>${nbOfTxs}</NbOfTxs>
      <CtrlSum>${ctrlSum}</CtrlSum>
      <PmtTpInf>
        <SvcLvl>
          <Cd>SEPA</Cd>
        </SvcLvl>
        <LclInstrm>
          <Cd>CORE</Cd>
        </LclInstrm>
        <SeqTp>${seqType}</SeqTp>
      </PmtTpInf>
      <ReqdColltnDt>${remesa.requestedCollectionDate}</ReqdColltnDt>
      <Cdtr>
        <Nm>${escapeXml(config.creditorName.substring(0, 70))}</Nm>
      </Cdtr>
      <CdtrAcct>
        <Id>
          <IBAN>${cleanIBAN(config.creditorIBAN)}</IBAN>
        </Id>
      </CdtrAcct>
      <CdtrAgt>
        <FinInstnId>
          <BIC>${escapeXml(config.creditorBIC)}</BIC>
        </FinInstnId>
      </CdtrAgt>
      <ChrgBr>SLEV</ChrgBr>
      <CdtrSchmeId>
        <Id>
          <PrvtId>
            <Othr>
              <Id>${escapeXml(config.creditorId)}</Id>
              <SchmeNm>
                <Prtry>SEPA</Prtry>
              </SchmeNm>
            </Othr>
          </PrvtId>
        </Id>
      </CdtrSchmeId>${txns}
    </PmtInf>
  </CstmrDrctDbtInitn>
</Document>`;

  return '﻿' + xml;
}
