import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';

interface InformeData {
  cajaId: string;
  cajaNombre: string;
  fechaApertura: Date;
  fondoInicial: number;
  totalEfectivo: number;
  totalTarjeta: number;
  totalOtros: number;
  totalVentas: number;
  numTickets: number;
  efectivoEsperado: number;
  desglose: { baseImponible21: number; iva21: number; baseImponible10: number; iva10: number; baseImponible4: number; iva4: number };
  tickets: Array<{ id: string; numero: string; total: number; formaPago: string; fecha: Date }>;
}

async function calcularDatosCaja(cajaId: string): Promise<InformeData> {
  const caja = await prisma.cajaTPV.findUnique({ where: { id: cajaId } });
  if (!caja) throw new Error('Caja no encontrada');
  if (caja.estado !== 'ABIERTA') throw new Error('La caja no está abierta');

  const ultimoCierreZ = await prisma.cierreCaja.findFirst({
    where: { cajaId, tipo: 'Z' },
    orderBy: { fechaCierre: 'desc' },
  });

  const desde = ultimoCierreZ?.fechaCierre || caja.apertura || caja.createdAt;

  const tickets = await prisma.ticketTPV.findMany({
    where: { cajaId, fecha: { gte: desde }, estado: 'COBRADO' },
    include: { lineas: true },
    orderBy: { fecha: 'asc' },
  });

  let totalEfectivo = 0, totalTarjeta = 0, totalOtros = 0;
  let base21 = 0, iva21 = 0, base10 = 0, iva10 = 0, base4 = 0, iva4 = 0;

  for (const t of tickets) {
    const total = Number(t.total);
    if (t.formaPago === 'EFECTIVO') totalEfectivo += total;
    else if (t.formaPago === 'TARJETA') totalTarjeta += total;
    else totalOtros += total;

    for (const l of t.lineas) {
      const base = Number(l.baseLinea || 0);
      const ivaL = Number(l.ivaLinea || 0);
      const tipo = l.tipoIva;
      if (tipo === 21) { base21 += base; iva21 += ivaL; }
      else if (tipo === 10) { base10 += base; iva10 += ivaL; }
      else if (tipo === 4) { base4 += base; iva4 += ivaL; }
    }
  }

  const totalVentas = totalEfectivo + totalTarjeta + totalOtros;

  return {
    cajaId,
    cajaNombre: caja.nombre,
    fechaApertura: caja.apertura || caja.createdAt,
    fondoInicial: Number(caja.fondoInicial),
    totalEfectivo: Math.round(totalEfectivo * 100) / 100,
    totalTarjeta: Math.round(totalTarjeta * 100) / 100,
    totalOtros: Math.round(totalOtros * 100) / 100,
    totalVentas: Math.round(totalVentas * 100) / 100,
    numTickets: tickets.length,
    efectivoEsperado: Math.round((Number(caja.fondoInicial) + totalEfectivo) * 100) / 100,
    desglose: {
      baseImponible21: Math.round(base21 * 100) / 100,
      iva21: Math.round(iva21 * 100) / 100,
      baseImponible10: Math.round(base10 * 100) / 100,
      iva10: Math.round(iva10 * 100) / 100,
      baseImponible4: Math.round(base4 * 100) / 100,
      iva4: Math.round(iva4 * 100) / 100,
    },
    tickets: tickets.map(t => ({ id: t.id, numero: t.numero, total: Number(t.total), formaPago: t.formaPago, fecha: t.fecha })),
  };
}

export async function generarInformeX(cajaId: string): Promise<InformeData & { tipo: 'X' }> {
  const datos = await calcularDatosCaja(cajaId);
  return { ...datos, tipo: 'X' as const };
}

export async function generarInformeZ(cajaId: string, userId: string, efectivoContado?: number) {
  const datos = await calcularDatosCaja(cajaId);
  const diferencia = efectivoContado != null ? Math.round((efectivoContado - datos.efectivoEsperado) * 100) / 100 : null;

  const cierre = await prisma.$transaction(async (tx) => {
    const c = await tx.cierreCaja.create({
      data: {
        cajaId,
        tipo: 'Z',
        fechaApertura: datos.fechaApertura,
        fondoInicial: datos.fondoInicial,
        totalEfectivo: datos.totalEfectivo,
        totalTarjeta: datos.totalTarjeta,
        totalOtros: datos.totalOtros,
        totalVentas: datos.totalVentas,
        numTickets: datos.numTickets,
        efectivoContado: efectivoContado ?? null,
        diferencia,
        baseImponible21: datos.desglose.baseImponible21,
        iva21: datos.desglose.iva21,
        baseImponible10: datos.desglose.baseImponible10,
        iva10: datos.desglose.iva10,
        baseImponible4: datos.desglose.baseImponible4,
        iva4: datos.desglose.iva4,
        cerradoPorId: userId,
      },
    });

    await tx.cajaTPV.update({
      where: { id: cajaId },
      data: { estado: 'CERRADA', cierre: new Date(), cierreReal: efectivoContado, diferencia },
    });

    return c;
  });

  logger.info(`[TPV] Cierre Z caja ${cajaId}: ${datos.numTickets} tickets, ${datos.totalVentas} EUR`);
  return { ...cierre, datos };
}

export async function getCierres(cajaId?: string, limit: number = 50) {
  const where: any = {};
  if (cajaId) where.cajaId = cajaId;
  return prisma.cierreCaja.findMany({
    where,
    orderBy: { fechaCierre: 'desc' },
    take: limit,
    include: {
      caja: { select: { nombre: true } },
      cerradoPor: { select: { nombre: true } },
    },
  });
}

export async function getCierre(id: string) {
  return prisma.cierreCaja.findUnique({
    where: { id },
    include: {
      caja: { select: { nombre: true } },
      cerradoPor: { select: { nombre: true } },
    },
  });
}
