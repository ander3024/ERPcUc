import { Router, Response } from 'express';
import * as XLSX from 'xlsx';
import { prisma } from '../config/database';
import { AuthRequest } from '../middleware/auth';

const router = Router();

const fmtDate = (d: Date | string | null) =>
  d ? new Date(d as string).toLocaleDateString('es-ES') : '';

// GET /exportar/facturas?estado=EMITIDA&desde=2026-01-01&hasta=2026-12-31
router.get('/facturas', async (req: AuthRequest, res: Response) => {
  try {
    const { estado, desde, hasta, year, trimestre } = req.query;
    const where: any = {};

    if (estado) where.estado = estado;
    if (desde || hasta) {
      where.fecha = {};
      if (desde) where.fecha.gte = new Date(desde as string);
      if (hasta) where.fecha.lte = new Date(hasta as string + 'T23:59:59');
    } else if (year) {
      const y = parseInt(year as string);
      const startMonth = trimestre ? (parseInt(trimestre as string) - 1) * 3 : 0;
      const endMonth = trimestre ? startMonth + 3 : 12;
      where.fecha = {
        gte: new Date(y, startMonth, 1),
        lt: new Date(y, endMonth, 1),
      };
    }

    const facturas = await prisma.factura.findMany({
      where,
      include: {
        cliente: { select: { nombre: true, cifNif: true } },
        lineas: { orderBy: { orden: 'asc' } },
        formaPago: { select: { nombre: true } },
      },
      orderBy: { fecha: 'desc' },
    });

    const facturasData = facturas.map(f => ({
      Numero: f.numeroCompleto || `${f.serie}/${f.numero}`,
      Fecha: fmtDate(f.fecha),
      Cliente: f.cliente?.nombre || f.nombreCliente || '',
      CIF: f.cliente?.cifNif || f.cifNif || '',
      'Base Imponible': Number(f.baseImponible || 0),
      IVA: Number(f.totalIva || 0),
      IRPF: Number(f.totalIrpf || 0),
      Total: Number(f.total || 0),
      Pagado: Number(f.totalPagado || 0),
      Pendiente: Number((f.total || 0) - (f.totalPagado || 0)),
      Estado: f.estado,
      'Forma Pago': f.formaPago?.nombre || '',
      Vencimiento: fmtDate(f.fechaVencimiento),
    }));

    const lineasData: any[] = [];
    for (const f of facturas) {
      for (const l of f.lineas) {
        lineasData.push({
          Factura: f.numeroCompleto || `${f.serie}/${f.numero}`,
          Descripcion: l.descripcion || '',
          Cantidad: l.cantidad,
          'Precio Unit.': Number(l.precioUnitario || 0),
          'Dto %': Number(l.descuento || 0),
          Base: Number(l.baseLinea || 0),
          'IVA %': l.tipoIva,
          IVA: Number(l.ivaLinea || 0),
          Total: Number(l.totalLinea || 0),
        });
      }
    }

    const wb = XLSX.utils.book_new();

    const wsFacturas = XLSX.utils.json_to_sheet(facturasData);
    wsFacturas['!cols'] = [
      { wch: 18 }, { wch: 12 }, { wch: 30 }, { wch: 14 },
      { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 14 },
      { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsFacturas, 'Facturas');

    const wsLineas = XLSX.utils.json_to_sheet(lineasData);
    wsLineas['!cols'] = [
      { wch: 18 }, { wch: 40 }, { wch: 10 }, { wch: 12 },
      { wch: 8 }, { wch: 12 }, { wch: 8 }, { wch: 12 }, { wch: 12 },
    ];
    XLSX.utils.book_append_sheet(wb, wsLineas, 'Lineas');

    const filename = `facturas_${year || new Date().getFullYear()}${trimestre ? '_T' + trimestre : ''}.xlsx`;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.end(buf);
  } catch (err: any) {
    res.status(500).json({ error: 'Error exportando facturas: ' + err.message });
  }
});

// GET /exportar/clientes
router.get('/clientes', async (req: AuthRequest, res: Response) => {
  try {
    const clientes = await prisma.cliente.findMany({
      where: { activo: true },
      include: {
        _count: { select: { facturas: true } },
        facturas: { select: { total: true }, where: { estado: { notIn: ['ANULADA'] } } },
        formaPago: { select: { nombre: true } },
      },
      orderBy: { nombre: 'asc' },
    });

    const data = clientes.map(c => ({
      Nombre: c.nombre,
      CIF: c.cifNif || '',
      Email: c.email || '',
      Telefono: c.telefono || '',
      Direccion: c.direccion || '',
      CP: c.codigoPostal || '',
      Ciudad: c.ciudad || '',
      Provincia: c.provincia || '',
      Pais: c.pais || 'España',
      IBAN: c.iban || '',
      'Total Facturado': c.facturas.reduce((s, f) => s + Number(f.total || 0), 0),
      'Num. Facturas': c._count.facturas,
      Tipo: c.tipoCliente || '',
      'Forma Pago': c.formaPago?.nombre || '',
    }));

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    ws['!cols'] = [
      { wch: 30 }, { wch: 14 }, { wch: 25 }, { wch: 14 },
      { wch: 30 }, { wch: 8 }, { wch: 16 }, { wch: 14 },
      { wch: 12 }, { wch: 26 }, { wch: 14 }, { wch: 12 },
      { wch: 12 }, { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Clientes');

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="clientes_${new Date().toISOString().slice(0, 10)}.xlsx"`);
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.end(buf);
  } catch (err: any) {
    res.status(500).json({ error: 'Error exportando clientes: ' + err.message });
  }
});

// GET /exportar/articulos?familia=X&stockBajo=true
router.get('/articulos', async (req: AuthRequest, res: Response) => {
  try {
    const { familia, stockBajo } = req.query;
    const where: any = { activo: true };
    if (familia) where.familiaId = familia;

    let articulos = await prisma.articulo.findMany({
      where,
      include: { familia: { select: { nombre: true } } },
      orderBy: { nombre: 'asc' },
    });

    if (stockBajo === 'true') {
      articulos = articulos.filter(a => a.controlStock && a.stockActual <= a.stockMinimo);
    }

    const data = articulos.map(a => {
      const pv = Number(a.precioVenta || 0);
      const pc = Number(a.precioCoste || 0);
      const margen = pv > 0 ? ((pv - pc) / pv) * 100 : 0;
      return {
        Referencia: a.referencia || '',
        Nombre: a.nombre,
        Familia: a.familia?.nombre || '',
        'Precio Venta': pv,
        'Precio Coste': pc,
        'Margen %': Math.round(margen * 100) / 100,
        'IVA %': a.tipoIva,
        'Stock Actual': a.stockActual,
        'Stock Minimo': a.stockMinimo,
        Unidad: a.unidadMedida || 'UDS',
        'Cod. Barras': a.codigoBarras || '',
      };
    });

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    ws['!cols'] = [
      { wch: 16 }, { wch: 35 }, { wch: 16 }, { wch: 12 },
      { wch: 12 }, { wch: 10 }, { wch: 8 }, { wch: 12 },
      { wch: 12 }, { wch: 8 }, { wch: 16 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Articulos');

    const label = stockBajo === 'true' ? 'stock_bajo' : 'catalogo';
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="articulos_${label}_${new Date().toISOString().slice(0, 10)}.xlsx"`);
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.end(buf);
  } catch (err: any) {
    res.status(500).json({ error: 'Error exportando articulos: ' + err.message });
  }
});

export default router;
