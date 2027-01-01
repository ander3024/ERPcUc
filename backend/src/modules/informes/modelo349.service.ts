import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const EU_COUNTRIES = new Set([
  'AT', 'BE', 'BG', 'HR', 'CY', 'CZ', 'DK', 'EE', 'FI', 'FR',
  'DE', 'GR', 'HU', 'IE', 'IT', 'LV', 'LT', 'LU', 'MT', 'NL',
  'PL', 'PT', 'RO', 'SK', 'SI', 'SE',
]);

interface Operacion349 {
  nifOperador: string;
  nombre: string;
  pais: string;
  claveOperacion: string;
  claveDescripcion: string;
  baseImponible: number;
  numFacturas: number;
}

interface Modelo349Result {
  ejercicio: number;
  periodo: string;
  operaciones: Operacion349[];
  totalEntregas: number;
  totalAdquisiciones: number;
  numOperadores: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function isEUNif(nif: string): boolean {
  if (!nif || nif.length < 3) return false;
  const prefix = nif.substring(0, 2).toUpperCase();
  return EU_COUNTRIES.has(prefix);
}

const CLAVE_DESC: Record<string, string> = {
  E: 'Entregas intracomunitarias de bienes',
  A: 'Adquisiciones intracomunitarias de bienes',
  S: 'Prestaciones intracomunitarias de servicios',
  I: 'Adquisiciones intracomunitarias de servicios',
};

export async function calcularModelo349(year: number, trimestre?: number): Promise<Modelo349Result> {
  let fechaInicio: Date;
  let fechaFin: Date;
  let periodoLabel: string;

  if (trimestre && trimestre >= 1 && trimestre <= 4) {
    const mesInicio = (trimestre - 1) * 3 + 1;
    fechaInicio = new Date(year, mesInicio - 1, 1);
    fechaFin = new Date(year, mesInicio + 2, 0, 23, 59, 59);
    periodoLabel = `${trimestre}T ${year}`;
  } else {
    fechaInicio = new Date(year, 0, 1);
    fechaFin = new Date(year, 11, 31, 23, 59, 59);
    periodoLabel = `Anual ${year}`;
  }

  // Facturas emitidas: entregas/servicios intracomunitarios
  const facturasEmitidas = await prisma.factura.findMany({
    where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
    include: {
      cliente: { select: { cifNif: true, nombre: true, pais: true } },
      lineas: true,
    },
  });

  // Facturas recibidas: adquisiciones intracomunitarias
  const facturasRecibidas = await prisma.facturaCompra.findMany({
    where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
    include: {
      proveedor: { select: { cifNif: true, nombre: true, pais: true } },
      lineas: true,
    },
  });

  const acumulado = new Map<string, Operacion349 & { _numFacturas: number }>();

  // Entregas intracomunitarias: facturas emitidas a clientes UE con IVA 0%
  for (const f of facturasEmitidas) {
    const nif = f.cifNif || f.cliente?.cifNif || '';
    const pais = f.cliente?.pais || '';
    const isEU = isEUNif(nif) || (pais && EU_COUNTRIES.has(pais.toUpperCase()));
    if (!isEU) continue;

    const hasZeroIva = (f.lineas || []).some((l: any) => (l.tipoIva || 0) === 0);
    const isService = false; // Without specific field, assume goods
    const clave = isService ? 'S' : 'E';
    const base = Math.abs(f.baseImponible || 0);
    if (base === 0) continue;

    const key = `${nif}-${clave}`;
    const entry = acumulado.get(key) || {
      nifOperador: nif,
      nombre: f.nombreCliente || f.cliente?.nombre || '',
      pais: pais.toUpperCase() || nif.substring(0, 2).toUpperCase(),
      claveOperacion: clave,
      claveDescripcion: CLAVE_DESC[clave] || '',
      baseImponible: 0,
      numFacturas: 0,
      _numFacturas: 0,
    };
    entry.baseImponible += base;
    entry._numFacturas++;
    entry.numFacturas = entry._numFacturas;
    acumulado.set(key, entry);
  }

  // Adquisiciones intracomunitarias: facturas recibidas de proveedores UE
  for (const f of facturasRecibidas) {
    const nif = f.proveedor?.cifNif || '';
    const pais = f.proveedor?.pais || '';
    const isEU = isEUNif(nif) || (pais && EU_COUNTRIES.has(pais.toUpperCase()));
    if (!isEU) continue;

    const isService = false;
    const clave = isService ? 'I' : 'A';
    const base = Math.abs(f.baseImponible || 0);
    if (base === 0) continue;

    const key = `${nif}-${clave}`;
    const entry = acumulado.get(key) || {
      nifOperador: nif,
      nombre: f.proveedor?.nombre || '',
      pais: pais.toUpperCase() || nif.substring(0, 2).toUpperCase(),
      claveOperacion: clave,
      claveDescripcion: CLAVE_DESC[clave] || '',
      baseImponible: 0,
      numFacturas: 0,
      _numFacturas: 0,
    };
    entry.baseImponible += base;
    entry._numFacturas++;
    entry.numFacturas = entry._numFacturas;
    acumulado.set(key, entry);
  }

  const operaciones = Array.from(acumulado.values()).map(o => ({
    nifOperador: o.nifOperador,
    nombre: o.nombre,
    pais: o.pais,
    claveOperacion: o.claveOperacion,
    claveDescripcion: o.claveDescripcion,
    baseImponible: round2(o.baseImponible),
    numFacturas: o.numFacturas,
  }));

  operaciones.sort((a, b) => {
    if (a.claveOperacion !== b.claveOperacion) return a.claveOperacion.localeCompare(b.claveOperacion);
    return b.baseImponible - a.baseImponible;
  });

  const totalEntregas = round2(
    operaciones.filter(o => o.claveOperacion === 'E' || o.claveOperacion === 'S')
      .reduce((s, o) => s + o.baseImponible, 0)
  );
  const totalAdquisiciones = round2(
    operaciones.filter(o => o.claveOperacion === 'A' || o.claveOperacion === 'I')
      .reduce((s, o) => s + o.baseImponible, 0)
  );

  const nifs = new Set(operaciones.map(o => o.nifOperador));

  return {
    ejercicio: year,
    periodo: periodoLabel,
    operaciones,
    totalEntregas,
    totalAdquisiciones,
    numOperadores: nifs.size,
  };
}
