import { Router, Response } from 'express';
import { prisma } from '../config/database';

const router = Router();

const COORDS: Record<string, [number, number]> = {
  "Madrid":[40.4168,-3.7038],"Barcelona":[41.3851,2.1734],"Valencia":[39.4699,-0.3763],
  "Sevilla":[37.3891,-5.9845],"Bilbao":[43.2630,-2.9350],"Zaragoza":[41.6488,-0.8891],
  "Malaga":[36.7213,-4.4214],"Murcia":[37.9922,-1.1307],"Palma":[39.5696,2.6502],
  "Las Palmas":[28.1235,-15.4366],"Valladolid":[41.6523,-4.7245],"Cordoba":[37.8882,-4.7794],
  "Alicante":[38.3452,-0.4810],"Vitoria":[42.8467,-2.6716],"Gijon":[43.5322,-5.6611],
  "Granada":[37.1773,-3.5986],"A Coruna":[43.3623,-8.4115],"Santander":[43.4623,-3.8099],
  "Pamplona":[42.8169,-1.6432],"Toledo":[39.8628,-4.0273],"Burgos":[42.3440,-3.6969],
  "Salamanca":[40.9701,-5.6635],"Logrono":[42.4627,-2.4450],"Badajoz":[38.8794,-6.9706],
  "Cadiz":[36.5271,-6.2886],"Huelva":[37.2614,-6.9447],"Jaen":[37.7796,-3.7849],
  "Almeria":[36.8340,-2.4637],"Leon":[42.5987,-5.5671],"Oviedo":[43.3602,-5.8448],
  "Albacete":[38.9943,-1.8585],"Castellon":[39.9864,-0.0513],"Lleida":[41.6176,0.6200],
  "Girona":[41.9794,2.8214],"Tarragona":[41.1189,1.2445],"Huesca":[42.1401,-0.4097],
  "Teruel":[40.3456,-1.1065],"Cuenca":[40.0704,-2.1374],"Guadalajara":[40.6337,-3.1674],
  "Segovia":[40.9429,-4.1088],"Avila":[40.6564,-4.6814],"Zamora":[41.5028,-5.7446],
  "Palencia":[42.0097,-4.5288],"Soria":[41.7637,-2.4649],"Lugo":[43.0097,-7.5560],
  "Orense":[42.3364,-7.8628],"Pontevedra":[42.4336,-8.6477],"Caceres":[39.4757,-6.3724],
  "Merida":[38.9144,-6.3408]
};

function findCoords(ciudad?: string | null, provincia?: string | null): [number, number] | null {
  // Normalize: remove accents for matching
  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (ciudad) {
    const cn = normalize(ciudad);
    for (const [key, val] of Object.entries(COORDS)) {
      if (normalize(key).toLowerCase() === cn.toLowerCase()) return val;
    }
  }
  if (provincia) {
    const pn = normalize(provincia);
    for (const [key, val] of Object.entries(COORDS)) {
      if (normalize(key).toLowerCase() === pn.toLowerCase()) return val;
    }
  }
  return null;
}

// GET /clientes
router.get('/clientes', async (req: any, res: Response) => {
  try {
    const clientes = await prisma.cliente.findMany({
      where: { activo: true, OR: [{ ciudad: { not: null } }, { provincia: { not: null } }] },
      select: { id: true, nombre: true, ciudad: true, provincia: true },
    });
    const resultado = [];
    for (const c of clientes) {
      const coords = findCoords(c.ciudad, c.provincia);
      if (!coords) continue;
      const facturas = await prisma.factura.aggregate({
        where: { clienteId: c.id, estado: { not: 'ANULADA' } },
        _sum: { total: true }, _count: true, _max: { fecha: true }
      });
      resultado.push({
        clienteId: c.id, nombre: c.nombre, ciudad: c.ciudad, provincia: c.provincia,
        lat: coords[0], lng: coords[1],
        totalFacturas: facturas._sum.total || 0,
        numFacturas: facturas._count || 0,
        ultimaCompra: facturas._max.fecha || null
      });
    }
    res.json(resultado);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// GET /estadisticas-provincia
router.get('/estadisticas-provincia', async (req: any, res: Response) => {
  try {
    const clientes = await prisma.cliente.findMany({
      where: { activo: true, provincia: { not: null } },
      select: { id: true, provincia: true }
    });
    const porProv: Record<string, { numClientes: number; clienteIds: string[] }> = {};
    for (const c of clientes) {
      const p = c.provincia || 'Sin provincia';
      if (!porProv[p]) porProv[p] = { numClientes: 0, clienteIds: [] };
      porProv[p].numClientes++;
      porProv[p].clienteIds.push(c.id);
    }
    const resultado = await Promise.all(
      Object.entries(porProv).map(async ([provincia, data]) => {
        const ventas = await prisma.factura.aggregate({
          where: { clienteId: { in: data.clienteIds }, estado: { not: 'ANULADA' } },
          _sum: { total: true }
        });
        const totalVentas = ventas._sum.total || 0;
        return { provincia, numClientes: data.numClientes, totalVentas, ticketMedio: data.numClientes > 0 ? totalVentas / data.numClientes : 0 };
      })
    );
    resultado.sort((a, b) => b.totalVentas - a.totalVentas);
    res.json(resultado);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
