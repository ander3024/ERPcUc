// @ts-nocheck
import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

function trimestreFechas(trimestre: number, year: number) {
  const m0 = (trimestre - 1) * 3;
  const desde = new Date(year, m0, 1);
  const hasta = new Date(year, m0 + 3, 0, 23, 59, 59);
  return { desde, hasta };
}

// ─── MODELO 303 (IVA trimestral) ─────────────────────────────
router.get('/modelo-303', async (req: Request, res: Response) => {
  try {
    const trimestre = parseInt(req.query.trimestre as string) || 1;
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const { desde, hasta } = trimestreFechas(trimestre, year);

    const [facturas, facturasCompra] = await Promise.all([
      prisma.factura.findMany({
        where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
        select: { baseImponible: true, totalIva: true, total: true },
      }),
      prisma.facturaCompra.findMany({
        where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' as any } },
        select: { baseImponible: true, totalIva: true, total: true },
      }),
    ]);

    const lineasVenta = await prisma.lineaFactura.findMany({
      where: { factura: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } } },
      select: { cantidad: true, precioUnitario: true, descuento: true, tipoIva: true },
    });

    const lineasCompra = await prisma.lineaFacturaCompra.findMany({
      where: { factura: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' as any } } },
      select: { cantidad: true, precioUnitario: true, descuento: true, tipoIva: true },
    });

    const desglosePorTipo = (lineas: any[]) => {
      const tipos: Record<number, { base: number; cuota: number }> = { 21: { base: 0, cuota: 0 }, 10: { base: 0, cuota: 0 }, 4: { base: 0, cuota: 0 } };
      for (const l of lineas) {
        const base = l.cantidad * l.precioUnitario * (1 - (l.descuento || 0) / 100);
        const tipoIva = (l as any).tipoIva || 21;
        if (!tipos[tipoIva]) tipos[tipoIva] = { base: 0, cuota: 0 };
        tipos[tipoIva].base += base;
        tipos[tipoIva].cuota += base * (tipoIva / 100);
      }
      return tipos;
    };

    const repercutido = desglosePorTipo(lineasVenta);
    const soportado = desglosePorTipo(lineasCompra);

    const totalRepercutido = Object.values(repercutido).reduce((s, t) => s + t.cuota, 0);
    const totalSoportado = Object.values(soportado).reduce((s, t) => s + t.cuota, 0);
    const baseRepercutido = Object.values(repercutido).reduce((s, t) => s + t.base, 0);
    const baseSoportado = Object.values(soportado).reduce((s, t) => s + t.base, 0);

    res.json({
      trimestre, year,
      repercutido, soportado,
      totalBaseRepercutido: Math.round(baseRepercutido * 100) / 100,
      totalIvaRepercutido: Math.round(totalRepercutido * 100) / 100,
      totalBaseSoportado: Math.round(baseSoportado * 100) / 100,
      totalIvaSoportado: Math.round(totalSoportado * 100) / 100,
      cuotaDiferencial: Math.round((totalRepercutido - totalSoportado) * 100) / 100,
      numFacturasEmitidas: facturas.length,
      numFacturasRecibidas: facturasCompra.length,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ─── MODELO 347 (operaciones > 3005.06€) ─────────────────────
router.get('/modelo-347', async (req: Request, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const desde = new Date(year, 0, 1);
    const hasta = new Date(year, 11, 31, 23, 59, 59);

    const [facturas, facturasCompra] = await Promise.all([
      prisma.factura.findMany({
        where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' } },
        select: { clienteId: true, total: true, fecha: true,
          cliente: { select: { nombre: true, cifNif: true } } },
      }),
      prisma.facturaCompra.findMany({
        where: { fecha: { gte: desde, lte: hasta }, estado: { not: 'ANULADA' as any } },
        select: { proveedorId: true, total: true, fecha: true,
          proveedor: { select: { nombre: true, cifNif: true } } },
      }),
    ]);

    const getTrimestre = (f: Date) => Math.floor(new Date(f).getMonth() / 3) + 1;
    const UMBRAL = 3005.06;

    const clienteMap: Record<string, { nombre: string; cifNif: string; tipo: string; trimestres: Record<number, number>; total: number }> = {};
    for (const f of facturas) {
      if (!clienteMap[f.clienteId]) {
        clienteMap[f.clienteId] = { nombre: f.cliente.nombre, cifNif: f.cliente.cifNif || '', tipo: 'CLIENTE', trimestres: { 1: 0, 2: 0, 3: 0, 4: 0 }, total: 0 };
      }
      const t = getTrimestre(f.fecha);
      clienteMap[f.clienteId].trimestres[t] += f.total;
      clienteMap[f.clienteId].total += f.total;
    }

    const provMap: Record<string, { nombre: string; cifNif: string; tipo: string; trimestres: Record<number, number>; total: number }> = {};
    for (const f of facturasCompra) {
      if (!provMap[f.proveedorId]) {
        provMap[f.proveedorId] = { nombre: f.proveedor.nombre, cifNif: f.proveedor.cifNif || '', tipo: 'PROVEEDOR', trimestres: { 1: 0, 2: 0, 3: 0, 4: 0 }, total: 0 };
      }
      const t = getTrimestre(f.fecha);
      provMap[f.proveedorId].trimestres[t] += f.total;
      provMap[f.proveedorId].total += f.total;
    }

    const declarables = [
      ...Object.values(clienteMap).filter(c => c.total >= UMBRAL),
      ...Object.values(provMap).filter(p => p.total >= UMBRAL),
    ].sort((a, b) => b.total - a.total).map(d => ({
      ...d, total: Math.round(d.total * 100) / 100,
      trimestres: Object.fromEntries(Object.entries(d.trimestres).map(([k, v]) => [k, Math.round(v * 100) / 100])),
    }));

    res.json({
      year, umbral: UMBRAL,
      totalDeclarables: declarables.length,
      importeTotal: Math.round(declarables.reduce((s, d) => s + d.total, 0) * 100) / 100,
      declarables,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
