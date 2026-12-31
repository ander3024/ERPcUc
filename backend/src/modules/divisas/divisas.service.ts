import { prisma } from '../../config/database';

export async function getDivisas() {
  return prisma.divisa.findMany({ where: { activa: true }, orderBy: { codigo: 'asc' } });
}

export async function getAllDivisas() {
  return prisma.divisa.findMany({ orderBy: { codigo: 'asc' } });
}

export async function createDivisa(data: { codigo: string; nombre: string; simbolo: string; tasaCambio: number }) {
  const divisa = await prisma.divisa.create({ data: { ...data, codigo: data.codigo.toUpperCase() } });
  await prisma.historialTasaCambio.create({ data: { divisaCode: divisa.codigo, tasa: data.tasaCambio } });
  return divisa;
}

export async function updateTasaCambio(id: string, tasaCambio: number) {
  const divisa = await prisma.divisa.update({ where: { id }, data: { tasaCambio } });
  await prisma.historialTasaCambio.create({ data: { divisaCode: divisa.codigo, tasa: tasaCambio } });
  return divisa;
}

export async function toggleDivisa(id: string) {
  const d = await prisma.divisa.findUnique({ where: { id } });
  if (!d) throw new Error('Divisa no encontrada');
  return prisma.divisa.update({ where: { id }, data: { activa: !d.activa } });
}

export async function getHistorialTasas(divisaCode: string, dias = 90) {
  const desde = new Date();
  desde.setDate(desde.getDate() - dias);
  return prisma.historialTasaCambio.findMany({
    where: { divisaCode: divisaCode.toUpperCase(), fecha: { gte: desde } },
    orderBy: { fecha: 'asc' },
  });
}

export async function convertir(importe: number, deDivisa: string, aDivisa: string): Promise<{ importe: number; tasa: number }> {
  if (deDivisa === aDivisa) return { importe, tasa: 1 };

  const divisas = await prisma.divisa.findMany({
    where: { codigo: { in: [deDivisa.toUpperCase(), aDivisa.toUpperCase()] } },
  });

  const origen = divisas.find(d => d.codigo === deDivisa.toUpperCase());
  const destino = divisas.find(d => d.codigo === aDivisa.toUpperCase());

  if (!origen || !destino) throw new Error('Divisa no encontrada');

  const tasaEUR_origen = origen.codigo === 'EUR' ? 1 : origen.tasaCambio;
  const tasaEUR_destino = destino.codigo === 'EUR' ? 1 : destino.tasaCambio;
  const tasa = tasaEUR_destino / tasaEUR_origen;

  return { importe: Math.round(importe * tasa * 100) / 100, tasa: Math.round(tasa * 10000) / 10000 };
}

export async function seedDivisasDefault() {
  const defaults = [
    { codigo: 'EUR', nombre: 'Euro', simbolo: '€', tasaCambio: 1 },
    { codigo: 'USD', nombre: 'Dólar estadounidense', simbolo: '$', tasaCambio: 1.08 },
    { codigo: 'GBP', nombre: 'Libra esterlina', simbolo: '£', tasaCambio: 0.86 },
    { codigo: 'CHF', nombre: 'Franco suizo', simbolo: 'CHF', tasaCambio: 0.94 },
  ];
  for (const d of defaults) {
    const exists = await prisma.divisa.findUnique({ where: { codigo: d.codigo } });
    if (!exists) await prisma.divisa.create({ data: d });
  }
}
