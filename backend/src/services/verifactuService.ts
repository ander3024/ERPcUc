import crypto from 'crypto';
import QRCode from 'qrcode';
import { prisma } from '../config/database';

export function generarHashFactura(factura: any, hashAnterior: string): string {
  const nif = factura.clienteNif || factura.cliente?.cifNif || 'N/A';
  const serie = factura.serie || 'FAC';
  const ejercicio = new Date(factura.fecha).getFullYear();
  const num = factura.numeroCompleto || factura.numero;
  const fecha = new Date(factura.fecha).toISOString().replace('Z', '+01:00');
  const cuota = factura.totalIva?.toFixed(2) || '0.00';
  const importe = factura.total?.toFixed(2) || '0.00';

  const cadena = `NIF=${nif}&NumSerie=${serie}&Ejercicio=${ejercicio}&NumFactura=${num}&FechaHoraHuso=${fecha}&TipoFactura=F1&CuotaTotal=${cuota}&ImporteTotal=${importe}&Huella=${hashAnterior}`;

  return crypto.createHash('sha256').update(cadena).digest('hex').toUpperCase();
}

export function generarQRVerifactu(factura: any, hash: string): string {
  const nif = factura.clienteNif || factura.cliente?.cifNif || 'N/A';
  const serie = factura.serie || 'FAC';
  const fecha = new Date(factura.fecha).toISOString().slice(0, 10);
  const importe = factura.total?.toFixed(2) || '0.00';

  return `https://prewww2.aeat.es/wlpl/TIKE-CONT/ValidarQR?NIF=${encodeURIComponent(nif)}&NumSerie=${encodeURIComponent(serie)}&FechaExpedicion=${fecha}&ImporteTotal=${importe}`;
}

export async function registrarFacturaVerifactu(facturaId: string) {
  const factura = await prisma.factura.findUnique({
    where: { id: facturaId },
    include: { cliente: { select: { cifNif: true, nombre: true } } },
  });

  if (!factura) throw new Error('Factura no encontrada');

  // Get previous hash
  const anterior = await prisma.factura.findFirst({
    where: {
      verifactuHash: { not: null },
      id: { not: facturaId },
    },
    orderBy: { createdAt: 'desc' },
    select: { verifactuHash: true },
  });

  const hashAnterior = anterior?.verifactuHash || '0'.repeat(64);
  const hash = generarHashFactura(factura, hashAnterior);
  const qrUrl = generarQRVerifactu(factura, hash);

  await prisma.factura.update({
    where: { id: facturaId },
    data: {
      verifactuHash: hash,
      verifactuQR: qrUrl,
      verifactuFechaEnvio: new Date(),
      verifactuEstado: 'GENERADO',
    },
  });

  return { hash, qrUrl };
}

export async function generarQRImagen(qrUrl: string): Promise<Buffer> {
  return QRCode.toBuffer(qrUrl, { width: 300, margin: 2 });
}
