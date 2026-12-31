import { prisma } from '../../config/database';

export async function getObjetivos(anio: number) {
  return prisma.objetivoComercial.findMany({
    where: { anio },
    orderBy: [{ mes: 'asc' }],
    include: {
      agente: { select: { nombre: true } },
      usuario: { select: { nombre: true } },
    },
  });
}

export async function upsertObjetivo(data: { agenteId?: string; usuarioId?: string; anio: number; mes: number; ventasObjetivo: number; facturasObjetivo: number; clientesObjetivo: number; margenObjetivo: number }) {
  if (data.agenteId) {
    return prisma.objetivoComercial.upsert({
      where: { agenteId_anio_mes: { agenteId: data.agenteId, anio: data.anio, mes: data.mes } },
      create: data,
      update: { ventasObjetivo: data.ventasObjetivo, facturasObjetivo: data.facturasObjetivo, clientesObjetivo: data.clientesObjetivo, margenObjetivo: data.margenObjetivo },
    });
  }
  return prisma.objetivoComercial.create({ data });
}

export async function deleteObjetivo(id: string) {
  return prisma.objetivoComercial.delete({ where: { id } });
}

export async function getProgreso(anio: number, mes?: number) {
  const agentes = await prisma.agente.findMany({ where: { activo: true }, select: { id: true, nombre: true } });

  const results = [];
  for (const agente of agentes) {
    const objetivos = await prisma.objetivoComercial.findMany({
      where: { agenteId: agente.id, anio, ...(mes ? { mes } : {}) },
    });

    const mesesFiltro = mes ? [mes] : Array.from({ length: 12 }, (_, i) => i + 1);
    let ventasObj = 0, facturasObj = 0, clientesObj = 0, margenObj = 0;
    objetivos.forEach(o => {
      ventasObj += o.ventasObjetivo;
      facturasObj += o.facturasObjetivo;
      clientesObj += o.clientesObjetivo;
      margenObj += o.margenObjetivo;
    });

    const dateFrom = new Date(anio, (mes || 1) - 1, 1);
    const dateTo = mes ? new Date(anio, mes, 1) : new Date(anio + 1, 0, 1);

    const facturas = await prisma.factura.findMany({
      where: { agenteId: agente.id, fecha: { gte: dateFrom, lt: dateTo }, estado: { not: 'ANULADA' } },
      select: { total: true, baseImponible: true, clienteId: true },
    });

    const ventasReal = facturas.reduce((s, f) => s + f.total, 0);
    const facturasReal = facturas.length;
    const clientesUnicos = new Set(facturas.map(f => f.clienteId)).size;

    const compras = await prisma.facturaCompra.findMany({
      where: { fecha: { gte: dateFrom, lt: dateTo } },
      select: { total: true },
    });
    const margenReal = ventasReal - compras.reduce((s, c) => s + c.total, 0) / Math.max(agentes.length, 1);

    const r = (n: number) => Math.round(n * 100) / 100;
    results.push({
      agente: { id: agente.id, nombre: agente.nombre },
      objetivos: { ventas: r(ventasObj), facturas: facturasObj, clientes: clientesObj, margen: r(margenObj) },
      real: { ventas: r(ventasReal), facturas: facturasReal, clientes: clientesUnicos, margen: r(margenReal) },
      cumplimiento: {
        ventas: ventasObj > 0 ? r((ventasReal / ventasObj) * 100) : 0,
        facturas: facturasObj > 0 ? r((facturasReal / facturasObj) * 100) : 0,
        clientes: clientesObj > 0 ? r((clientesUnicos / clientesObj) * 100) : 0,
        margen: margenObj > 0 ? r((margenReal / margenObj) * 100) : 0,
      },
    });
  }

  return results;
}
