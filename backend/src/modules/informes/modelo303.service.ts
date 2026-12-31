import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface Casilla {
  num: number;
  label: string;
  value: number;
}

interface Modelo303Data {
  year: number;
  trimestre: number;
  periodo: string;
  empresa: { nombre: string; cif: string };
  devengado: {
    regimen21: { base: number; tipo: number; cuota: number };
    regimen10: { base: number; tipo: number; cuota: number };
    regimen4: { base: number; tipo: number; cuota: number };
    recargoEquiv: { base: number; tipo: number; cuota: number };
    totalCuotasDevengadas: number;
  };
  deducible: {
    opInteriores: { base: number; cuota: number };
    bienesInversion: { base: number; cuota: number };
    importaciones: { base: number; cuota: number };
    totalDeducir: number;
  };
  resultado: {
    diferencia: number;
    resultadoLiquidacion: number;
    compensar: number;
    resultado: number;
    aIngresarDevolver: number;
  };
  casillas: Casilla[];
  numFacturasEmitidas: number;
  numFacturasRecibidas: number;
}

export async function generateModelo303(
  year: number,
  trimestre: number,
  compensar = 0
): Promise<Modelo303Data> {
  const mesInicio = (trimestre - 1) * 3 + 1;
  const mesFin = trimestre * 3;
  const fechaInicio = new Date(year, mesInicio - 1, 1);
  const fechaFin = new Date(year, mesFin, 0, 23, 59, 59);

  const empresa = await prisma.configEmpresa.findFirst();

  const facturas = await prisma.factura.findMany({
    where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
    include: { lineas: true },
  });

  const desglose: Record<number, { base: number; cuota: number }> = {};
  let recargoBase = 0;
  let recargoCuota = 0;

  for (const f of facturas) {
    for (const l of f.lineas || []) {
      const tipo = (l as any).tipoIva || 0;
      if (!desglose[tipo]) desglose[tipo] = { base: 0, cuota: 0 };
      desglose[tipo].base += (l as any).baseLinea || 0;
      desglose[tipo].cuota += (l as any).ivaLinea || 0;

      const re = (l as any).recargoEquivalencia || 0;
      if (re > 0) {
        recargoBase += (l as any).baseLinea || 0;
        recargoCuota += re;
      }
    }
  }

  const r21 = desglose[21] || { base: 0, cuota: 0 };
  const r10 = desglose[10] || { base: 0, cuota: 0 };
  const r4 = desglose[4] || { base: 0, cuota: 0 };

  const totalCuotasDevengadas =
    r21.cuota + r10.cuota + r4.cuota + recargoCuota;

  const facturasCompra = await prisma.facturaCompra.findMany({
    where: { fecha: { gte: fechaInicio, lte: fechaFin }, estado: { not: 'ANULADA' } },
    include: { lineas: true },
  });

  let dedBase = 0;
  let dedCuota = 0;
  for (const f of facturasCompra) {
    for (const l of f.lineas || []) {
      dedBase += (l as any).baseLinea || 0;
      dedCuota += (l as any).ivaLinea || 0;
    }
  }

  const totalDeducir = dedCuota;
  const diferencia = totalCuotasDevengadas - totalDeducir;
  const resultadoLiquidacion = diferencia;
  const resultado = resultadoLiquidacion - compensar;

  const casillas: Casilla[] = [
    { num: 1, label: 'Base imponible al 21%', value: round2(r21.base) },
    { num: 2, label: 'Tipo %', value: 21 },
    { num: 3, label: 'Cuota al 21%', value: round2(r21.cuota) },
    { num: 4, label: 'Base imponible al 10%', value: round2(r10.base) },
    { num: 5, label: 'Tipo %', value: 10 },
    { num: 6, label: 'Cuota al 10%', value: round2(r10.cuota) },
    { num: 7, label: 'Base imponible al 4%', value: round2(r4.base) },
    { num: 8, label: 'Tipo %', value: 4 },
    { num: 9, label: 'Cuota al 4%', value: round2(r4.cuota) },
    { num: 10, label: 'Base recargo equivalencia', value: round2(recargoBase) },
    { num: 11, label: 'Tipo recargo %', value: recargoBase > 0 ? round2((recargoCuota / recargoBase) * 100) : 0 },
    { num: 12, label: 'Cuota recargo equivalencia', value: round2(recargoCuota) },
    { num: 27, label: 'Total cuotas devengadas', value: round2(totalCuotasDevengadas) },
    { num: 28, label: 'Base op. interiores corrientes', value: round2(dedBase) },
    { num: 29, label: 'Cuota op. interiores corrientes', value: round2(dedCuota) },
    { num: 30, label: 'Base bienes de inversión', value: 0 },
    { num: 31, label: 'Cuota bienes de inversión', value: 0 },
    { num: 34, label: 'Base importaciones', value: 0 },
    { num: 35, label: 'Cuota importaciones', value: 0 },
    { num: 45, label: 'Total a deducir', value: round2(totalDeducir) },
    { num: 46, label: 'Diferencia (27-45)', value: round2(diferencia) },
    { num: 64, label: 'Resultado liquidación', value: round2(resultadoLiquidacion) },
    { num: 65, label: 'A compensar periodos anteriores', value: round2(compensar) },
    { num: 69, label: 'Resultado', value: round2(resultado) },
    { num: 71, label: 'Resultado a ingresar/devolver', value: round2(resultado) },
  ];

  const periodoLabel = `${trimestre}T ${year}`;

  return {
    year,
    trimestre,
    periodo: periodoLabel,
    empresa: {
      nombre: empresa?.nombre || '',
      cif: empresa?.cif || '',
    },
    devengado: {
      regimen21: { base: round2(r21.base), tipo: 21, cuota: round2(r21.cuota) },
      regimen10: { base: round2(r10.base), tipo: 10, cuota: round2(r10.cuota) },
      regimen4: { base: round2(r4.base), tipo: 4, cuota: round2(r4.cuota) },
      recargoEquiv: { base: round2(recargoBase), tipo: recargoBase > 0 ? round2((recargoCuota / recargoBase) * 100) : 0, cuota: round2(recargoCuota) },
      totalCuotasDevengadas: round2(totalCuotasDevengadas),
    },
    deducible: {
      opInteriores: { base: round2(dedBase), cuota: round2(dedCuota) },
      bienesInversion: { base: 0, cuota: 0 },
      importaciones: { base: 0, cuota: 0 },
      totalDeducir: round2(totalDeducir),
    },
    resultado: {
      diferencia: round2(diferencia),
      resultadoLiquidacion: round2(resultadoLiquidacion),
      compensar: round2(compensar),
      resultado: round2(resultado),
      aIngresarDevolver: round2(resultado),
    },
    casillas,
    numFacturasEmitidas: facturas.length,
    numFacturasRecibidas: facturasCompra.length,
  };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
