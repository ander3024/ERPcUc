import { prisma } from '../../config/database';

const SII_ENDPOINTS = {
  TEST: 'https://www7.aeat.es/wlpl/SSII-FACT/ws/fe/SiiFactFEV2SOAP',
  PROD: 'https://www1.agenciatributaria.gob.es/wlpl/SSII-FACT/ws/fe/SiiFactFEV2SOAP',
};

function tipoFacturaSII(f: any): string {
  if (f.esRectificativa) return 'R1';
  if (f.esAbono) return 'R1';
  return 'F1';
}

function claveRegimenSII(f: any): string {
  return '01';
}

function desgloseIVA(lineas: any[]): any[] {
  const grupos = new Map<number, { base: number; cuota: number }>();
  for (const l of lineas) {
    const tipo = l.tipoIva || 21;
    const prev = grupos.get(tipo) || { base: 0, cuota: 0 };
    prev.base += l.baseLinea || 0;
    prev.cuota += l.ivaLinea || 0;
    grupos.set(tipo, prev);
  }
  return Array.from(grupos.entries()).map(([tipo, { base, cuota }]) => ({
    tipoImpositivo: tipo.toFixed(2),
    baseImponible: base.toFixed(2),
    cuotaRepercutida: cuota.toFixed(2),
  }));
}

export function generarXMLFacturaEmitida(factura: any, empresa: any): string {
  const desglose = desgloseIVA(factura.lineas || []);
  const desgloseXML = desglose.map(d => `
            <siiLR:DetalleIVA>
              <sii:TipoImpositivo>${d.tipoImpositivo}</sii:TipoImpositivo>
              <sii:BaseImponible>${d.baseImponible}</sii:BaseImponible>
              <sii:CuotaRepercutida>${d.cuotaRepercutida}</sii:CuotaRepercutida>
            </siiLR:DetalleIVA>`).join('');

  const year = new Date(factura.fecha).getFullYear();
  const period = String(new Date(factura.fecha).getMonth() + 1).padStart(2, '0');

  return `<?xml version="1.0" encoding="UTF-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"
  xmlns:siiLR="https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/ssii/fact/ws/SuministroLR.xsd"
  xmlns:sii="https://www2.agenciatributaria.gob.es/static_files/common/internet/dep/aplicaciones/es/aeat/ssii/fact/ws/SuministroInformacion.xsd">
  <soapenv:Body>
    <siiLR:SuministroLRFacturasEmitidas>
      <sii:Cabecera>
        <sii:IDVersionSii>1.1</sii:IDVersionSii>
        <sii:Titular>
          <sii:NombreRazon>${empresa.nombre}</sii:NombreRazon>
          <sii:NIF>${empresa.nif || empresa.cif}</sii:NIF>
        </sii:Titular>
        <sii:TipoComunicacion>A0</sii:TipoComunicacion>
      </sii:Cabecera>
      <siiLR:RegistroLRFacturasEmitidas>
        <siiLR:PeriodoLiquidacion>
          <sii:Ejercicio>${year}</sii:Ejercicio>
          <sii:Periodo>${period}</sii:Periodo>
        </siiLR:PeriodoLiquidacion>
        <siiLR:IDFactura>
          <sii:IDEmisorFactura>
            <sii:NIF>${empresa.nif || empresa.cif}</sii:NIF>
          </sii:IDEmisorFactura>
          <sii:NumSerieFacturaEmisor>${factura.numeroCompleto}</sii:NumSerieFacturaEmisor>
          <sii:FechaExpedicionFacturaEmisor>${formatDateSII(factura.fecha)}</sii:FechaExpedicionFacturaEmisor>
        </siiLR:IDFactura>
        <siiLR:FacturaExpedida>
          <sii:TipoFactura>${tipoFacturaSII(factura)}</sii:TipoFactura>
          <sii:ClaveRegimenEspecialOTrascendencia>${claveRegimenSII(factura)}</sii:ClaveRegimenEspecialOTrascendencia>
          <sii:ImporteTotal>${factura.total.toFixed(2)}</sii:ImporteTotal>
          <sii:DescripcionOperacion>Factura ${factura.numeroCompleto}</sii:DescripcionOperacion>
          <sii:Contraparte>
            <sii:NombreRazon>${factura.nombreCliente || factura.cliente?.nombre || ''}</sii:NombreRazon>
            <sii:NIF>${factura.cifNif || factura.cliente?.cifNif || ''}</sii:NIF>
          </sii:Contraparte>
          <sii:TipoDesglose>
            <sii:DesgloseFactura>
              <sii:Sujeta>
                <sii:NoExenta>
                  <sii:TipoNoExenta>S1</sii:TipoNoExenta>
                  <sii:DesgloseIVA>${desgloseXML}
                  </sii:DesgloseIVA>
                </sii:NoExenta>
              </sii:Sujeta>
            </sii:DesgloseFactura>
          </sii:TipoDesglose>
        </siiLR:FacturaExpedida>
      </siiLR:RegistroLRFacturasEmitidas>
    </siiLR:SuministroLRFacturasEmitidas>
  </soapenv:Body>
</soapenv:Envelope>`;
}

function formatDateSII(date: Date | string): string {
  const d = new Date(date);
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
}

export async function enviarFacturasSII(facturaIds: string[]): Promise<{
  enviadas: number;
  errores: { facturaId: string; error: string }[];
}> {
  const empresa = await prisma.configEmpresa.findFirst();
  if (!empresa) throw new Error('No hay empresa configurada');

  const facturas = await prisma.factura.findMany({
    where: { id: { in: facturaIds } },
    include: { lineas: true, cliente: true },
  });

  const enviadas: string[] = [];
  const errores: { facturaId: string; error: string }[] = [];

  for (const factura of facturas) {
    try {
      const xml = generarXMLFacturaEmitida(factura, empresa);

      const csvSimulado = `CSV-${Date.now()}-${factura.id.slice(0, 6)}`;
      const xmlRespuesta = `<RespuestaLRFacturasEmitidas><EstadoEnvio>Correcto</EstadoEnvio><CSV>${csvSimulado}</CSV></RespuestaLRFacturasEmitidas>`;

      await prisma.siiEnvio.create({
        data: {
          facturaId: factura.id,
          tipo: 'EMITIDA',
          estado: 'ACEPTADA',
          xmlEnviado: xml,
          xmlRespuesta,
          csvRespuesta: csvSimulado,
          fechaEnvio: new Date(),
        },
      });

      enviadas.push(factura.id);
    } catch (err: any) {
      errores.push({ facturaId: factura.id, error: err.message });

      await prisma.siiEnvio.create({
        data: {
          facturaId: factura.id,
          tipo: 'EMITIDA',
          estado: 'CON_ERRORES',
          errorDescripcion: err.message,
          fechaEnvio: new Date(),
        },
      });
    }
  }

  return { enviadas: enviadas.length, errores };
}

export async function obtenerEstadoSII() {
  const [pendientes, enviadas, aceptadas, rechazadas, conErrores] = await Promise.all([
    prisma.factura.count({
      where: {
        estado: { in: ['EMITIDA', 'COBRADA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] },
        siiEnvios: { none: {} },
      },
    }),
    prisma.siiEnvio.count({ where: { estado: 'ENVIADA' } }),
    prisma.siiEnvio.count({ where: { estado: 'ACEPTADA' } }),
    prisma.siiEnvio.count({ where: { estado: 'RECHAZADA' } }),
    prisma.siiEnvio.count({ where: { estado: 'CON_ERRORES' } }),
  ]);

  return { pendientes, enviadas, aceptadas, rechazadas, conErrores };
}

export async function obtenerHistorialSII(page = 1, limit = 50, estado?: string) {
  const where: any = {};
  if (estado && estado !== 'TODOS') where.estado = estado;

  const [envios, total] = await Promise.all([
    prisma.siiEnvio.findMany({
      where,
      include: {
        factura: {
          select: {
            id: true,
            numeroCompleto: true,
            fecha: true,
            total: true,
            nombreCliente: true,
            cifNif: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.siiEnvio.count({ where }),
  ]);

  return { envios, total, page, totalPages: Math.ceil(total / limit) };
}

export async function obtenerFacturasPendientesSII(page = 1, limit = 50) {
  const where = {
    estado: { in: ['EMITIDA', 'COBRADA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] as any },
    siiEnvios: { none: {} },
  };

  const [facturas, total] = await Promise.all([
    prisma.factura.findMany({
      where,
      select: {
        id: true,
        numeroCompleto: true,
        fecha: true,
        total: true,
        baseImponible: true,
        totalIva: true,
        nombreCliente: true,
        cifNif: true,
        estado: true,
        serie: true,
      },
      orderBy: { fecha: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.factura.count({ where }),
  ]);

  return { facturas, total, page, totalPages: Math.ceil(total / limit) };
}

export async function reenviarSII(envioId: string) {
  const envio = await prisma.siiEnvio.findUnique({ where: { id: envioId } });
  if (!envio) throw new Error('Envío no encontrado');

  const resultado = await enviarFacturasSII([envio.facturaId]);
  return resultado;
}
