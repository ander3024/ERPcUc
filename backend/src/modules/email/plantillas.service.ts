import { prisma } from '../../config/database';

export async function getPlantillas() {
  return prisma.plantillaEmail.findMany({ orderBy: { createdAt: 'desc' } });
}

export async function getPlantilla(id: string) {
  return prisma.plantillaEmail.findUnique({ where: { id } });
}

export async function createPlantilla(data: { nombre: string; asunto: string; cuerpo: string; tipo: string; variables?: string[] }) {
  return prisma.plantillaEmail.create({ data: { ...data, variables: data.variables || [] } });
}

export async function updatePlantilla(id: string, data: Partial<{ nombre: string; asunto: string; cuerpo: string; tipo: string; activa: boolean; variables: string[] }>) {
  return prisma.plantillaEmail.update({ where: { id }, data });
}

export async function deletePlantilla(id: string) {
  return prisma.plantillaEmail.delete({ where: { id } });
}

export function renderPlantilla(asunto: string, cuerpo: string, variables: Record<string, string>) {
  let s = asunto;
  let c = cuerpo;
  for (const [key, val] of Object.entries(variables)) {
    const re = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
    s = s.replace(re, val);
    c = c.replace(re, val);
  }
  return { asunto: s, cuerpo: c };
}

export async function getPlantillaDefault(tipo: string) {
  const plantilla = await prisma.plantillaEmail.findFirst({ where: { tipo, activa: true }, orderBy: { updatedAt: 'desc' } });
  if (plantilla) return plantilla;
  return DEFAULTS[tipo] || null;
}

const VARIABLES_POR_TIPO: Record<string, string[]> = {
  factura: ['numero', 'empresa', 'cliente', 'total', 'fecha', 'fechaVencimiento'],
  presupuesto: ['numero', 'empresa', 'cliente', 'total', 'fecha', 'validez'],
  albaran: ['numero', 'empresa', 'cliente', 'fecha'],
  cobro: ['numero', 'empresa', 'cliente', 'importe', 'fecha'],
  recordatorio: ['numero', 'empresa', 'cliente', 'total', 'pendiente', 'fechaVencimiento'],
  vencimiento: ['numero', 'empresa', 'cliente', 'total', 'fechaVencimiento', 'diasRestantes'],
  bienvenida: ['empresa', 'cliente', 'portalUrl'],
};

const DEFAULTS: Record<string, { asunto: string; cuerpo: string; variables: string[] }> = {
  factura: {
    asunto: 'Factura {{numero}} - {{empresa}}',
    cuerpo: 'Estimado/a {{cliente}},\n\nAdjuntamos la factura {{numero}} por importe de {{total}} EUR con fecha {{fecha}}.\n\nFecha de vencimiento: {{fechaVencimiento}}\n\nUn saludo,\n{{empresa}}',
    variables: VARIABLES_POR_TIPO.factura,
  },
  presupuesto: {
    asunto: 'Presupuesto {{numero}} - {{empresa}}',
    cuerpo: 'Estimado/a {{cliente}},\n\nAdjuntamos el presupuesto {{numero}} por importe de {{total}} EUR.\n\nValidez: {{validez}} días.\n\nQuedamos a su disposición.\n\n{{empresa}}',
    variables: VARIABLES_POR_TIPO.presupuesto,
  },
  recordatorio: {
    asunto: 'Recordatorio de pago - Factura {{numero}}',
    cuerpo: 'Estimado/a {{cliente}},\n\nLe recordamos que la factura {{numero}} tiene un saldo pendiente de {{pendiente}} EUR con vencimiento {{fechaVencimiento}}.\n\nRogamos regularice el pago a la mayor brevedad.\n\nAtentamente,\n{{empresa}}',
    variables: VARIABLES_POR_TIPO.recordatorio,
  },
  vencimiento: {
    asunto: 'Aviso de vencimiento próximo - Factura {{numero}}',
    cuerpo: 'Estimado/a {{cliente}},\n\nLe informamos que la factura {{numero}} por {{total}} EUR vence en {{diasRestantes}} días ({{fechaVencimiento}}).\n\nUn saludo,\n{{empresa}}',
    variables: VARIABLES_POR_TIPO.vencimiento,
  },
};

export async function seedDefaultPlantillas() {
  const existing = await prisma.plantillaEmail.count();
  if (existing > 0) return { created: 0, message: 'Ya existen plantillas' };

  let created = 0;
  for (const [tipo, def] of Object.entries(DEFAULTS)) {
    await prisma.plantillaEmail.create({
      data: {
        nombre: `Plantilla ${tipo} por defecto`,
        asunto: def.asunto,
        cuerpo: def.cuerpo,
        tipo,
        variables: def.variables,
      },
    });
    created++;
  }
  return { created, message: `${created} plantillas creadas` };
}

export { VARIABLES_POR_TIPO };
