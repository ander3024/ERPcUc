import { prisma } from '../config/database';

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
const CAMPOS_MES = ['importeEnero','importeFebrero','importeMarzo','importeAbril','importeMayo','importeJunio','importeJulio','importeAgosto','importeSeptiembre','importeOctubre','importeNoviembre','importeDiciembre'] as const;

function getMensual(p: any): number[] {
  return CAMPOS_MES.map(c => Number(p[c] || 0));
}

async function calcularGastoReal(year: number): Promise<Map<string, number[]>> {
  const inicio = new Date(year, 0, 1);
  const fin = new Date(year, 11, 31, 23, 59, 59);
  const gastosPorCategoria = new Map<string, number[]>();

  const initMeses = () => new Array(12).fill(0);

  const facturasCompra = await prisma.facturaCompra.findMany({
    where: { fecha: { gte: inicio, lte: fin } },
    select: { fecha: true, total: true, observaciones: true, proveedor: { select: { nombre: true } } },
  });
  for (const f of facturasCompra) {
    const mes = new Date(f.fecha).getMonth();
    const cat = 'Compras';
    if (!gastosPorCategoria.has(cat)) gastosPorCategoria.set(cat, initMeses());
    gastosPorCategoria.get(cat)![mes] += Number(f.total || 0);
  }

  const notasGasto = await prisma.notaGasto.findMany({
    where: { estado: { in: ['APROBADA', 'PAGADA'] }, fecha: { gte: inicio, lte: fin } },
    include: { lineas: true },
  });
  for (const n of notasGasto) {
    for (const l of n.lineas) {
      const mes = new Date(l.fecha).getMonth();
      const cat = l.categoria || 'Otros gastos';
      if (!gastosPorCategoria.has(cat)) gastosPorCategoria.set(cat, initMeses());
      gastosPorCategoria.get(cat)![mes] += Number(l.importe || 0);
    }
  }

  const gastosEmpleado = await (prisma as any).gastoEmpleado?.findMany?.({
    where: { estado: 'APROBADO', fecha: { gte: inicio, lte: fin } },
  }).catch(() => []) || [];
  for (const g of gastosEmpleado) {
    const mes = new Date(g.fecha).getMonth();
    const cat = g.categoria || 'Personal';
    if (!gastosPorCategoria.has(cat)) gastosPorCategoria.set(cat, initMeses());
    gastosPorCategoria.get(cat)![mes] += Number(g.importe || 0);
  }

  return gastosPorCategoria;
}

export async function getPresupuestoAnual(year: number) {
  const pres = await prisma.presupuestoAnual.findUnique({
    where: { ejercicio: year },
    include: { partidas: { orderBy: { categoria: 'asc' } } },
  });

  if (!pres) return null;

  const gastosReales = await calcularGastoReal(year);

  const partidas = pres.partidas.map(p => {
    const mensual = getMensual(p);
    const gastadoMensual = gastosReales.get(p.categoria) || new Array(12).fill(0);
    const desviacionMensual = mensual.map((v, i) => Math.round((v - gastadoMensual[i]) * 100) / 100);
    const totalPresupuesto = mensual.reduce((s, v) => s + v, 0);
    const totalGastado = Math.round(gastadoMensual.reduce((s, v) => s + v, 0) * 100) / 100;

    return {
      id: p.id,
      nombre: p.nombre,
      categoria: p.categoria,
      presupuestoMensual: mensual,
      gastadoMensual,
      desviacionMensual,
      totalPresupuesto: Math.round(totalPresupuesto * 100) / 100,
      totalGastado,
      desviacionTotal: Math.round((totalPresupuesto - totalGastado) * 100) / 100,
      porcentajeEjecucion: totalPresupuesto > 0 ? Math.round((totalGastado / totalPresupuesto) * 10000) / 100 : 0,
    };
  });

  const totalPresupuesto = Math.round(partidas.reduce((s, p) => s + p.totalPresupuesto, 0) * 100) / 100;
  const totalGastado = Math.round(partidas.reduce((s, p) => s + p.totalGastado, 0) * 100) / 100;

  return {
    id: pres.id,
    ejercicio: pres.ejercicio,
    estado: pres.estado,
    notas: pres.notas,
    partidas,
    totalPresupuesto,
    totalGastado,
    desviacionGlobal: Math.round((totalPresupuesto - totalGastado) * 100) / 100,
    porcentajeEjecucion: totalPresupuesto > 0 ? Math.round((totalGastado / totalPresupuesto) * 10000) / 100 : 0,
    meses: MESES,
  };
}

export async function crearOActualizarPresupuesto(year: number, data: {
  notas?: string;
  partidas: Array<{
    id?: string;
    nombre: string;
    categoria: string;
    importes: number[];
  }>;
}) {
  const existing = await prisma.presupuestoAnual.findUnique({ where: { ejercicio: year } });

  if (existing) {
    await prisma.partidaPresupuestoAnual.deleteMany({ where: { presupuestoId: existing.id } });
    return prisma.presupuestoAnual.update({
      where: { id: existing.id },
      data: {
        notas: data.notas,
        partidas: { create: data.partidas.map(p => buildPartida(p)) },
      },
      include: { partidas: true },
    });
  }

  return prisma.presupuestoAnual.create({
    data: {
      ejercicio: year,
      notas: data.notas,
      partidas: { create: data.partidas.map(p => buildPartida(p)) },
    },
    include: { partidas: true },
  });
}

function buildPartida(p: { nombre: string; categoria: string; importes: number[] }) {
  const importes = p.importes.length === 12 ? p.importes : new Array(12).fill(0);
  return {
    nombre: p.nombre,
    categoria: p.categoria,
    importeEnero: importes[0],
    importeFebrero: importes[1],
    importeMarzo: importes[2],
    importeAbril: importes[3],
    importeMayo: importes[4],
    importeJunio: importes[5],
    importeJulio: importes[6],
    importeAgosto: importes[7],
    importeSeptiembre: importes[8],
    importeOctubre: importes[9],
    importeNoviembre: importes[10],
    importeDiciembre: importes[11],
    totalAnual: Math.round(importes.reduce((s, v) => s + v, 0) * 100) / 100,
  };
}

export async function aprobarPresupuesto(year: number) {
  return prisma.presupuestoAnual.update({
    where: { ejercicio: year },
    data: { estado: 'aprobado' },
  });
}

export async function getDesviaciones(year: number) {
  const pres = await getPresupuestoAnual(year);
  if (!pres) return [];
  return pres.partidas
    .filter(p => p.totalPresupuesto > 0)
    .map(p => ({
      nombre: p.nombre,
      categoria: p.categoria,
      presupuesto: p.totalPresupuesto,
      gastado: p.totalGastado,
      desviacion: p.desviacionTotal,
      porcentaje: p.porcentajeEjecucion,
      alerta: p.porcentajeEjecucion > 100 ? 'excedido' : p.porcentajeEjecucion > 80 ? 'proximo' : 'ok',
    }))
    .sort((a, b) => b.porcentaje - a.porcentaje);
}
