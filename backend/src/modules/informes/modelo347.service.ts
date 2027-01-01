import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const UMBRAL_347 = 3005.06;

interface Declarado347 {
  nif: string;
  nombre: string;
  provincia: string;
  tipo: 'cliente' | 'proveedor';
  importeAnual: number;
  importeT1: number;
  importeT2: number;
  importeT3: number;
  importeT4: number;
  numOperaciones: number;
}

interface Modelo347Result {
  ejercicio: number;
  declarantes: Declarado347[];
  totalDeclarados: number;
  totalImporte: number;
  umbral: number;
}

function trimestre(fecha: Date): number {
  return Math.ceil((fecha.getMonth() + 1) / 3);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export async function calcularModelo347(year: number): Promise<Modelo347Result> {
  const fechaInicio = new Date(year, 0, 1);
  const fechaFin = new Date(year, 11, 31, 23, 59, 59);

  // Facturas emitidas (ventas a clientes)
  const facturasEmitidas = await prisma.factura.findMany({
    where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
    include: { cliente: { select: { cifNif: true, nombre: true, provincia: true } } },
  });

  // Facturas recibidas (compras a proveedores)
  const facturasRecibidas = await prisma.facturaCompra.findMany({
    where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
    include: { proveedor: { select: { cifNif: true, nombre: true, provincia: true } } },
  });

  const acumulado = new Map<string, {
    nif: string;
    nombre: string;
    provincia: string;
    tipo: 'cliente' | 'proveedor';
    total: number;
    t1: number; t2: number; t3: number; t4: number;
    ops: number;
  }>();

  for (const f of facturasEmitidas) {
    const nif = f.cifNif || f.cliente?.cifNif || '';
    if (!nif) continue;
    const key = `C-${nif}`;
    const entry = acumulado.get(key) || {
      nif,
      nombre: f.nombreCliente || f.cliente?.nombre || '',
      provincia: f.provincia || f.cliente?.provincia || '',
      tipo: 'cliente' as const,
      total: 0, t1: 0, t2: 0, t3: 0, t4: 0, ops: 0,
    };
    const importe = Math.abs(f.total || 0);
    entry.total += importe;
    entry.ops++;
    const t = trimestre(f.fecha);
    if (t === 1) entry.t1 += importe;
    else if (t === 2) entry.t2 += importe;
    else if (t === 3) entry.t3 += importe;
    else entry.t4 += importe;
    acumulado.set(key, entry);
  }

  for (const f of facturasRecibidas) {
    const nif = f.proveedor?.cifNif || '';
    if (!nif) continue;
    const key = `P-${nif}`;
    const entry = acumulado.get(key) || {
      nif,
      nombre: f.proveedor?.nombre || '',
      provincia: f.proveedor?.provincia || '',
      tipo: 'proveedor' as const,
      total: 0, t1: 0, t2: 0, t3: 0, t4: 0, ops: 0,
    };
    const importe = Math.abs(f.total || 0);
    entry.total += importe;
    entry.ops++;
    const t = trimestre(f.fecha);
    if (t === 1) entry.t1 += importe;
    else if (t === 2) entry.t2 += importe;
    else if (t === 3) entry.t3 += importe;
    else entry.t4 += importe;
    acumulado.set(key, entry);
  }

  const declarantes: Declarado347[] = [];
  for (const entry of acumulado.values()) {
    if (entry.total >= UMBRAL_347) {
      declarantes.push({
        nif: entry.nif,
        nombre: entry.nombre,
        provincia: entry.provincia,
        tipo: entry.tipo,
        importeAnual: round2(entry.total),
        importeT1: round2(entry.t1),
        importeT2: round2(entry.t2),
        importeT3: round2(entry.t3),
        importeT4: round2(entry.t4),
        numOperaciones: entry.ops,
      });
    }
  }

  declarantes.sort((a, b) => b.importeAnual - a.importeAnual);

  return {
    ejercicio: year,
    declarantes,
    totalDeclarados: declarantes.length,
    totalImporte: round2(declarantes.reduce((s, d) => s + d.importeAnual, 0)),
    umbral: UMBRAL_347,
  };
}
