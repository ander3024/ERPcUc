import { Router, Response } from 'express';
import { prisma } from '../../config/database';
import { AuthRequest } from '../../middleware/auth';
import { getSugerenciasReposicion, generarPedidoCompra, checkStockMinimos } from '../../services/auto-reposicion.service';

const router = Router();

// ============================================
// GET /almacen/articulos
// ============================================
router.get('/articulos', async (req: AuthRequest, res: Response) => {
  try {
    const { search, familiaId, stockBajo, activo, page = '1', limit = '50' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = {};
    if (activo !== undefined) where.activo = activo === 'true';
    if (familiaId) where.familiaId = familiaId;
    if (search) {
      where.OR = [
        { nombre: { contains: search as string, mode: 'insensitive' } },
        { referencia: { contains: search as string, mode: 'insensitive' } },
        { codigoBarras: { contains: search as string } },
      ];
    }

    const [articulos, total] = await Promise.all([
      prisma.articulo.findMany({
        where, skip, take: parseInt(limit as string),
        orderBy: { nombre: 'asc' },
        include: { familia: { select: { nombre: true } } },
      }),
      prisma.articulo.count({ where }),
    ]);

    // Filter stock bajo in JS (Prisma can't compare two fields)
    let data = articulos;
    if (stockBajo === 'true') {
      data = articulos.filter(a => a.controlStock && a.stockActual <= a.stockMinimo);
    }

    res.json({ data, total, page: parseInt(page as string), totalPages: Math.ceil(total / parseInt(limit as string)) });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo artículos' });
  }
});

// GET /almacen/stats
router.get('/stats', async (_req: AuthRequest, res: Response) => {
  try {
    const [totalArticulos, activos, articulos, familias, movimientosHoy] = await Promise.all([
      prisma.articulo.count(),
      prisma.articulo.count({ where: { activo: true } }),
      prisma.articulo.findMany({
        where: { controlStock: true, activo: true },
        select: { stockActual: true, stockMinimo: true },
      }),
      prisma.familiaArticulo.count(),
      prisma.movimientoStock.count({
        where: { createdAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
      }),
    ]);

    const stockBajo = articulos.filter(a => a.stockActual > 0 && a.stockActual <= a.stockMinimo).length;
    const sinStock = articulos.filter(a => a.stockActual <= 0).length;

    res.json({ totalArticulos, activos, stockBajo, sinStock, familias, movimientosHoy });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo stats' });
  }
});

// GET /almacen/articulos/:id
router.get('/articulos/:id', async (req: AuthRequest, res: Response) => {
  try {
    const articulo = await prisma.articulo.findUnique({
      where: { id: req.params.id },
      include: {
        familia: true,
        lotes: { where: { cantidad: { gt: 0 } } },
        tarifa: true,
        movimientos: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!articulo) return res.status(404).json({ error: 'Artículo no encontrado' });
    res.json({ ...articulo, stock: articulo.stockActual, precio: articulo.precioVenta, precioCompra: articulo.precioCoste });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo artículo' });
  }
});

// POST /almacen/articulos
router.post('/articulos', async (req: AuthRequest, res: Response) => {
  try {
    const { nombre, referencia, descripcion, familiaId, precioVenta, precio, precioCompra, precioCoste,
      tipoIva, stock, stockActual, stockMinimo, stockMaximo, controlStock, unidadMedida, codigoBarras, permitirNegativo,
      seVende, seCompra, imagen, observaciones, tipo } = req.body;

    if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });

    let ref = referencia;
    if (!ref) {
      const ultimo = await prisma.articulo.findFirst({ orderBy: { referencia: 'desc' } });
      const num = ultimo ? parseInt(ultimo.referencia.replace(/\D/g, '')) + 1 : 1;
      ref = `ART${String(num).padStart(5, '0')}`;
    }

    const existe = await prisma.articulo.findUnique({ where: { referencia: ref.trim().toUpperCase() } });
    if (existe) return res.status(400).json({ error: 'Ya existe un artículo con esa referencia' });

    const articulo = await prisma.articulo.create({
      data: {
        nombre, referencia: ref.trim().toUpperCase(),
        descripcion: descripcion || null,
        familiaId: familiaId || null,
        codigoBarras: codigoBarras || null,
        precioVenta: parseFloat(precioVenta || precio) || 0,
        precioCoste: parseFloat(precioCoste || precioCompra) || 0,
        tipoIva: parseFloat(tipoIva) || 21,
        stockActual: parseFloat(stock || stockActual) || 0,
        controlStock: tipo === 'SERVICIO' ? false : controlStock !== false,
        stockMinimo: parseFloat(stockMinimo) || 0,
        stockMaximo: stockMaximo ? parseFloat(stockMaximo) : null,
        unidadMedida: unidadMedida || 'UND',
        permitirNegativo: permitirNegativo === true,
        seVende: seVende !== false,
        seCompra: seCompra !== false,
        imagen: imagen || null,
        observaciones: observaciones || null,
      },
      include: { familia: true },
    });
    res.status(201).json({ ...articulo, precioCompra: articulo.precioCoste });
  } catch (error) {
    res.status(500).json({ error: 'Error creando artículo' });
  }
});

// GET /almacen/articulos/:id/analytics
router.get('/articulos/:id/analytics', async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    // Check article exists + get basic data
    const articulo = await prisma.articulo.findUnique({ where: { id }, select: { id: true, precioVenta: true, precioCoste: true, stockActual: true, controlStock: true } });
    if (!articulo) return res.status(404).json({ error: 'Articulo no encontrado' });

    const hace12Meses = new Date();
    hace12Meses.setMonth(hace12Meses.getMonth() - 12);
    hace12Meses.setDate(1);
    hace12Meses.setHours(0, 0, 0, 0);

    const [ventas12Meses, topClientes, ultimaVentaRows, ultimaCompraRows, totalVendido12m] = await Promise.all([
      // 1. Monthly sales last 12 months
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          EXTRACT(YEAR FROM f.fecha)::int AS anyo,
          EXTRACT(MONTH FROM f.fecha)::int AS mes,
          COALESCE(SUM(lf.cantidad), 0) AS cantidad,
          COALESCE(SUM(lf."totalLinea"), 0) AS ingresos
        FROM lineas_factura lf
        JOIN facturas f ON f.id = lf."facturaId"
        WHERE lf."articuloId" = $1
          AND f.estado != 'ANULADA'
          AND f."esAbono" = false
          AND f.fecha >= $2
        GROUP BY EXTRACT(YEAR FROM f.fecha), EXTRACT(MONTH FROM f.fecha)
        ORDER BY anyo, mes
      `, id, hace12Meses),

      // 2. Top 5 clients
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          c.id AS "clienteId",
          c.nombre,
          COALESCE(SUM(lf.cantidad), 0) AS cantidad,
          COALESCE(SUM(lf."totalLinea"), 0) AS total
        FROM lineas_factura lf
        JOIN facturas f ON f.id = lf."facturaId"
        JOIN clientes c ON c.id = f."clienteId"
        WHERE lf."articuloId" = $1
          AND f.estado != 'ANULADA'
          AND f."esAbono" = false
        GROUP BY c.id, c.nombre
        ORDER BY total DESC
        LIMIT 5
      `, id),

      // 3. Last sale
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          f.fecha,
          f."numeroCompleto" AS factura,
          lf."precioUnitario" AS precio,
          lf.cantidad,
          c.nombre AS cliente
        FROM lineas_factura lf
        JOIN facturas f ON f.id = lf."facturaId"
        JOIN clientes c ON c.id = f."clienteId"
        WHERE lf."articuloId" = $1
          AND f.estado != 'ANULADA'
          AND f."esAbono" = false
        ORDER BY f.fecha DESC
        LIMIT 1
      `, id),

      // 4. Last purchase
      prisma.$queryRawUnsafe<any[]>(`
        SELECT
          fc.fecha,
          fc."numeroProveedor" AS factura,
          lfc."precioUnitario" AS precio,
          lfc.cantidad,
          p.nombre AS proveedor
        FROM lineas_factura_compra lfc
        JOIN facturas_compra fc ON fc.id = lfc."facturaId"
        JOIN proveedores p ON p.id = fc."proveedorId"
        WHERE lfc."articuloId" = $1
          AND fc.estado != 'ANULADA'
        ORDER BY fc.fecha DESC
        LIMIT 1
      `, id),

      // 5. Total sold in last 12 months (for rotation/days)
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COALESCE(SUM(lf.cantidad), 0) AS total
        FROM lineas_factura lf
        JOIN facturas f ON f.id = lf."facturaId"
        WHERE lf."articuloId" = $1
          AND f.estado != 'ANULADA'
          AND f."esAbono" = false
          AND f.fecha >= $2
      `, id, hace12Meses),
    ]);

    // Format monthly sales into 12-month array
    const mesesNombres = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    const now = new Date();
    const ventasMapa: Record<string, { cantidad: number; ingresos: number }> = {};
    for (const r of ventas12Meses) {
      ventasMapa[`${r.anyo}-${r.mes}`] = { cantidad: Number(r.cantidad), ingresos: Number(r.ingresos) };
    }
    const ventasMensuales = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${d.getMonth() + 1}`;
      const entry = ventasMapa[key] || { cantidad: 0, ingresos: 0 };
      ventasMensuales.push({
        anyo: d.getFullYear(),
        mes: d.getMonth() + 1,
        mesNombre: mesesNombres[d.getMonth()],
        cantidad: entry.cantidad,
        ingresos: Math.round(entry.ingresos * 100) / 100,
      });
    }

    // Margin
    const margen = articulo.precioCoste > 0
      ? Math.round((articulo.precioVenta - articulo.precioCoste) / articulo.precioCoste * 10000) / 100
      : null;

    // Rotation & days of stock
    const unidadesVendidas = Number(totalVendido12m[0]?.total || 0);
    const rotacion = articulo.stockActual > 0 ? Math.round(unidadesVendidas / articulo.stockActual * 100) / 100 : null;
    const ventaDiaria = unidadesVendidas / 365;
    const diasStock = ventaDiaria > 0 && articulo.stockActual > 0
      ? Math.round(articulo.stockActual / ventaDiaria)
      : null;

    // Format top clients
    const topClientesData = topClientes.map((c: any) => ({
      clienteId: c.clienteId,
      nombre: c.nombre,
      cantidad: Number(c.cantidad),
      total: Math.round(Number(c.total) * 100) / 100,
    }));

    // Format last sale/purchase
    const ultimaVenta = ultimaVentaRows.length > 0 ? {
      fecha: ultimaVentaRows[0].fecha,
      factura: ultimaVentaRows[0].factura,
      precio: Number(ultimaVentaRows[0].precio),
      cantidad: Number(ultimaVentaRows[0].cantidad),
      cliente: ultimaVentaRows[0].cliente,
    } : null;

    const ultimaCompra = ultimaCompraRows.length > 0 ? {
      fecha: ultimaCompraRows[0].fecha,
      factura: ultimaCompraRows[0].factura,
      precio: Number(ultimaCompraRows[0].precio),
      cantidad: Number(ultimaCompraRows[0].cantidad),
      proveedor: ultimaCompraRows[0].proveedor,
    } : null;

    res.json({
      ventas12Meses: ventasMensuales,
      topClientes: topClientesData,
      margen,
      rotacion,
      diasStock,
      unidadesVendidas12m: unidadesVendidas,
      ultimaVenta,
      ultimaCompra,
    });
  } catch (error: any) {
    console.error('Analytics error:', error);
    res.status(500).json({ error: 'Error obteniendo analytics del articulo' });
  }
});

// PUT /almacen/articulos/:id
router.put('/articulos/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { nombre, referencia, descripcion, familiaId, precioVenta, precioCompra, precioCoste,
      tipoIva, stockMinimo, stockMaximo, controlStock, unidadMedida, codigoBarras, permitirNegativo,
      seVende, seCompra, activo, imagen, observaciones } = req.body;

    const data: any = {};
    if (nombre !== undefined) data.nombre = nombre;
    if (referencia !== undefined) data.referencia = referencia.trim().toUpperCase();
    if (descripcion !== undefined) data.descripcion = descripcion || null;
    if (familiaId !== undefined) data.familiaId = familiaId || null;
    if (codigoBarras !== undefined) data.codigoBarras = codigoBarras || null;
    if (precioVenta !== undefined) data.precioVenta = parseFloat(precioVenta) || 0;
    if (precioCoste !== undefined || precioCompra !== undefined) data.precioCoste = parseFloat(precioCoste || precioCompra) || 0;
    if (tipoIva !== undefined) data.tipoIva = parseFloat(tipoIva) || 21;
    if (stockMinimo !== undefined) data.stockMinimo = parseFloat(stockMinimo) || 0;
    if (stockMaximo !== undefined) data.stockMaximo = stockMaximo ? parseFloat(stockMaximo) : null;
    if (controlStock !== undefined) data.controlStock = controlStock;
    if (unidadMedida !== undefined) data.unidadMedida = unidadMedida || 'UND';
    if (permitirNegativo !== undefined) data.permitirNegativo = permitirNegativo;
    if (seVende !== undefined) data.seVende = seVende;
    if (seCompra !== undefined) data.seCompra = seCompra;
    if (activo !== undefined) data.activo = activo;
    if (imagen !== undefined) data.imagen = imagen || null;
    if (observaciones !== undefined) data.observaciones = observaciones || null;

    const articulo = await prisma.articulo.update({
      where: { id: req.params.id },
      data,
      include: { familia: true },
    });
    res.json({ ...articulo, precioCompra: articulo.precioCoste });
  } catch (error) {
    res.status(500).json({ error: 'Error actualizando artículo' });
  }
});

// DELETE /almacen/articulos/:id (soft delete)
router.delete('/articulos/:id', async (req: AuthRequest, res: Response) => {
  try {
    const tieneMovimientos = await prisma.movimientoStock.count({ where: { articuloId: req.params.id } });
    if (tieneMovimientos > 0) {
      await prisma.articulo.update({ where: { id: req.params.id }, data: { activo: false } });
      return res.json({ ok: true, message: 'Artículo desactivado (tiene movimientos)' });
    }
    await prisma.articulo.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Error eliminando artículo' });
  }
});

// ============================================
// STOCK MOVEMENTS
// ============================================

// POST /almacen/ajuste-stock
router.post('/ajuste-stock', async (req: AuthRequest, res: Response) => {
  try {
    const { articuloId, cantidad, tipo, concepto } = req.body;

    const articulo = await prisma.articulo.findUnique({ where: { id: articuloId } });
    if (!articulo) return res.status(404).json({ error: 'Artículo no encontrado' });

    const cantidadAntes = articulo.stockActual;
    const esEntrada = ['AJUSTE_POSITIVO', 'ENTRADA_COMPRA', 'ENTRADA_DEVOLUCION', 'INVENTARIO'].includes(tipo);
    const cantidadDespues = esEntrada ? cantidadAntes + cantidad : cantidadAntes - cantidad;

    if (!articulo.permitirNegativo && cantidadDespues < 0) {
      return res.status(400).json({ error: `Stock insuficiente. Actual: ${cantidadAntes}` });
    }

    await prisma.$transaction([
      prisma.articulo.update({ where: { id: articuloId }, data: { stockActual: cantidadDespues } }),
      prisma.movimientoStock.create({
        data: {
          articuloId, tipo,
          cantidad: esEntrada ? cantidad : -cantidad,
          cantidadAntes, cantidadDespues, concepto,
        },
      }),
    ]);

    res.json({ cantidadAntes, cantidadDespues });
  } catch (error) {
    res.status(500).json({ error: 'Error ajustando stock' });
  }
});

// POST /almacen/inventario
router.post('/inventario', async (req: AuthRequest, res: Response) => {
  try {
    const { items } = req.body;
    const movimientos = [];
    for (const item of items) {
      const articulo = await prisma.articulo.findUnique({ where: { id: item.articuloId } });
      if (!articulo) continue;
      const diferencia = item.cantidadReal - articulo.stockActual;
      if (diferencia === 0) continue;

      await prisma.$transaction([
        prisma.articulo.update({ where: { id: item.articuloId }, data: { stockActual: item.cantidadReal } }),
        prisma.movimientoStock.create({
          data: {
            articuloId: item.articuloId, tipo: 'INVENTARIO',
            cantidad: diferencia, cantidadAntes: articulo.stockActual,
            cantidadDespues: item.cantidadReal, concepto: 'Regularización de inventario',
          },
        }),
      ]);
      movimientos.push({ articuloId: item.articuloId, diferencia });
    }
    res.json({ movimientosCreados: movimientos.length, movimientos });
  } catch (error) {
    res.status(500).json({ error: 'Error procesando inventario' });
  }
});

// GET /almacen/movimientos
router.get('/movimientos', async (req: AuthRequest, res: Response) => {
  try {
    const { articuloId, tipo, desde, hasta, page = '1', limit = '50' } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
    const where: any = {};
    if (articuloId) where.articuloId = articuloId;
    if (tipo) where.tipo = tipo;
    if (desde || hasta) {
      where.createdAt = {};
      if (desde) where.createdAt.gte = new Date(desde as string);
      if (hasta) where.createdAt.lte = new Date(hasta as string);
    }

    const [movimientos, total] = await Promise.all([
      prisma.movimientoStock.findMany({
        where, skip, take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
        include: { articulo: { select: { referencia: true, nombre: true } } },
      }),
      prisma.movimientoStock.count({ where }),
    ]);

    res.json({ data: movimientos, total, totalPages: Math.ceil(total / parseInt(limit as string)) });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo movimientos' });
  }
});

// ============================================
// FAMILIAS CRUD
// ============================================

// GET /almacen/familias
router.get('/familias', async (_req: AuthRequest, res: Response) => {
  try {
    const familias = await prisma.familiaArticulo.findMany({
      where: { padreId: null },
      include: {
        hijos: { include: { _count: { select: { articulos: true } } } },
        _count: { select: { articulos: true } },
      },
      orderBy: { nombre: 'asc' },
    });
    res.json(familias);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo familias' });
  }
});

// GET /almacen/familias/todas (flat list for selects)
router.get('/familias/todas', async (_req: AuthRequest, res: Response) => {
  try {
    const familias = await prisma.familiaArticulo.findMany({
      orderBy: { nombre: 'asc' },
      include: { _count: { select: { articulos: true } } },
    });
    res.json(familias);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo familias' });
  }
});

// POST /almacen/familias
router.post('/familias', async (req: AuthRequest, res: Response) => {
  try {
    const { codigo, nombre, padreId } = req.body;
    if (!nombre) return res.status(400).json({ error: 'El nombre es obligatorio' });

    let cod = codigo;
    if (!cod) {
      const ultima = await prisma.familiaArticulo.findFirst({ orderBy: { codigo: 'desc' } });
      const num = ultima ? parseInt(ultima.codigo?.replace(/\D/g, '') || '0') + 1 : 1;
      cod = `FAM${String(num).padStart(3, '0')}`;
    }

    const familia = await prisma.familiaArticulo.create({
      data: { codigo: cod, nombre, padreId: padreId || null },
      include: { _count: { select: { articulos: true } } },
    });
    res.status(201).json(familia);
  } catch (error) {
    res.status(500).json({ error: 'Error creando familia' });
  }
});

// PUT /almacen/familias/:id
router.put('/familias/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { codigo, nombre, padreId } = req.body;
    const familia = await prisma.familiaArticulo.update({
      where: { id: req.params.id },
      data: {
        ...(codigo !== undefined ? { codigo } : {}),
        ...(nombre !== undefined ? { nombre } : {}),
        ...(padreId !== undefined ? { padreId: padreId || null } : {}),
      },
      include: { _count: { select: { articulos: true } } },
    });
    res.json(familia);
  } catch (error) {
    res.status(500).json({ error: 'Error actualizando familia' });
  }
});

// DELETE /almacen/familias/:id
router.delete('/familias/:id', async (req: AuthRequest, res: Response) => {
  try {
    const tieneArticulos = await prisma.articulo.count({ where: { familiaId: req.params.id } });
    if (tieneArticulos > 0) {
      return res.status(400).json({ error: `No se puede eliminar: tiene ${tieneArticulos} artículos` });
    }
    const tieneHijos = await prisma.familiaArticulo.count({ where: { padreId: req.params.id } });
    if (tieneHijos > 0) {
      return res.status(400).json({ error: `No se puede eliminar: tiene ${tieneHijos} subfamilias` });
    }
    await prisma.familiaArticulo.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Error eliminando familia' });
  }
});

// ============================================
// EXPORT CSV
// ============================================
router.get('/export-csv', async (_req: AuthRequest, res: Response) => {
  try {
    const articulos = await prisma.articulo.findMany({
      orderBy: { referencia: 'asc' },
      include: { familia: { select: { nombre: true } } },
    });
    const headers = ['Referencia', 'Nombre', 'Familia', 'Precio Venta', 'Precio Coste', 'IVA %', 'Stock', 'Stock Min', 'Unidad', 'Activo'];
    const rows = articulos.map(a => [
      a.referencia, a.nombre, a.familia?.nombre || '', a.precioVenta.toFixed(2),
      a.precioCoste.toFixed(2), `${a.tipoIva}`, a.stockActual.toString(),
      a.stockMinimo.toString(), a.unidadMedida, a.activo ? 'Si' : 'No',
    ]);
    const csv = [headers, ...rows].map(r => r.join(';')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="articulos.csv"');
    res.send('\uFEFF' + csv);
  } catch (error) {
    res.status(500).json({ error: 'Error exportando CSV' });
  }
});

// LOTES: see dedicated lotes.router.ts

// ============================================
// REPOSICIÓN
// ============================================

// GET /almacen/reposicion
router.get('/reposicion', async (req: AuthRequest, res: Response) => {
  try {
    const { filtro = 'bajo_minimo' } = req.query;

    const articulos = await prisma.articulo.findMany({
      where: { controlStock: true, activo: true },
      include: {
        familia: { select: { nombre: true } },
        proveedorHabitual: { select: { id: true, nombre: true } },
      },
      orderBy: { nombre: 'asc' },
    });

    let filtered = articulos;
    if (filtro === 'bajo_minimo') {
      filtered = articulos.filter(a => a.stockMinimo > 0 && a.stockActual <= a.stockMinimo);
    } else if (filtro === 'bajo_pedido') {
      filtered = articulos.filter(a => a.puntoPedido > 0 && a.stockActual <= a.puntoPedido);
    }

    const data = filtered.map(a => ({
      ...a,
      cantidadPedir: Math.max(0, (a.stockMaximo || a.stockMinimo * 2) - a.stockActual),
    }));

    res.json({ data, total: data.length });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo artículos para reposición' });
  }
});

// GET /almacen/reposicion/sugerencias
router.get('/reposicion/sugerencias', async (_req: AuthRequest, res: Response) => {
  try {
    const sugerencias = await getSugerenciasReposicion();
    const totalCoste = sugerencias.reduce((s, a) => s + a.importeEstimado, 0);
    const sinStock = sugerencias.filter(s => s.stockActual <= 0).length;
    res.json({
      sugerencias,
      resumen: {
        total: sugerencias.length,
        sinStock,
        bajoMinimo: sugerencias.length - sinStock,
        costeEstimado: Math.round(totalCoste * 100) / 100,
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo sugerencias de reposición' });
  }
});

// POST /almacen/reposicion/generar-pedido
router.post('/reposicion/generar-pedido', async (req: AuthRequest, res: Response) => {
  try {
    const { items, proveedorId } = req.body;
    if (!items?.length) return res.status(400).json({ error: 'Se requieren artículos' });
    if (!proveedorId) return res.status(400).json({ error: 'Se requiere proveedor' });
    const pedido = await generarPedidoCompra(items, proveedorId, req.user!.id);
    res.status(201).json(pedido);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error generando pedido de compra' });
  }
});

// POST /almacen/reposicion/check
router.post('/reposicion/check', async (_req: AuthRequest, res: Response) => {
  try {
    const result = await checkStockMinimos();
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error verificando stock' });
  }
});

// ============================================
// UNIDADES DE MEDIDA
// ============================================

// GET /almacen/unidades
router.get('/unidades', async (_req: AuthRequest, res: Response) => {
  try {
    const unidades = await prisma.unidadMedida.findMany({ orderBy: { codigo: 'asc' } });
    res.json(unidades);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo unidades' });
  }
});

// POST /almacen/unidades
router.post('/unidades', async (req: AuthRequest, res: Response) => {
  try {
    const { codigo, nombre, decimales } = req.body;
    if (!codigo || !nombre) return res.status(400).json({ error: 'Código y nombre son obligatorios' });
    const unidad = await prisma.unidadMedida.create({
      data: { codigo: codigo.toUpperCase(), nombre, decimales: decimales || 0 },
    });
    res.status(201).json(unidad);
  } catch (error: any) {
    if (error.code === 'P2002') return res.status(400).json({ error: 'Ya existe una unidad con ese código' });
    res.status(500).json({ error: 'Error creando unidad' });
  }
});

// PUT /almacen/unidades/:id
router.put('/unidades/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { codigo, nombre, decimales, activa } = req.body;
    const data: any = {};
    if (codigo !== undefined) data.codigo = codigo.toUpperCase();
    if (nombre !== undefined) data.nombre = nombre;
    if (decimales !== undefined) data.decimales = decimales;
    if (activa !== undefined) data.activa = activa;
    const unidad = await prisma.unidadMedida.update({ where: { id: req.params.id }, data });
    res.json(unidad);
  } catch (error) {
    res.status(500).json({ error: 'Error actualizando unidad' });
  }
});

// DELETE /almacen/unidades/:id
router.delete('/unidades/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.unidadMedida.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Error eliminando unidad' });
  }
});

// ============================================
// AUTO-REPOSICIÓN
// ============================================

router.get('/reposicion/sugerencias', async (_req: AuthRequest, res: Response) => {
  try {
    const sugerencias = await getSugerenciasReposicion();
    const porProveedor = new Map<string, { proveedor: string; items: number; total: number }>();
    for (const s of sugerencias) {
      const key = s.proveedorId || 'sin-proveedor';
      const entry = porProveedor.get(key) || { proveedor: s.proveedorNombre || 'Sin proveedor', items: 0, total: 0 };
      entry.items++;
      entry.total += s.importeEstimado;
      porProveedor.set(key, entry);
    }
    res.json({
      sugerencias,
      resumen: {
        totalArticulos: sugerencias.length,
        sinStock: sugerencias.filter(s => s.stockActual <= 0).length,
        importeTotal: Math.round(sugerencias.reduce((s, i) => s + i.importeEstimado, 0) * 100) / 100,
        porProveedor: Array.from(porProveedor.entries()).map(([id, v]) => ({ proveedorId: id, ...v })),
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/reposicion/generar-pedido', async (req: AuthRequest, res: Response) => {
  try {
    const { items, proveedorId } = req.body;
    if (!items?.length || !proveedorId) {
      return res.status(400).json({ error: 'Se requieren items y proveedorId' });
    }
    const pedido = await generarPedidoCompra(items, proveedorId, req.user!.id);
    res.json(pedido);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/reposicion/check', async (_req: AuthRequest, res: Response) => {
  try {
    const result = await checkStockMinimos();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ─── VARIANTES DE ARTÍCULO ───

// GET /almacen/articulos/:id/variantes
router.get('/articulos/:id/variantes', async (req: any, res) => {
  try {
    const variantes = await prisma.varianteArticulo.findMany({
      where: { articuloId: req.params.id },
      orderBy: { nombre: 'asc' },
    });
    const atributos = await prisma.atributoArticulo.findMany({
      where: { articuloId: req.params.id },
      orderBy: { orden: 'asc' },
    });
    res.json({ variantes, atributos });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// POST /almacen/articulos/:id/atributos
router.post('/articulos/:id/atributos', async (req: any, res) => {
  try {
    const { nombre, valores } = req.body;
    const atributo = await prisma.atributoArticulo.upsert({
      where: { articuloId_nombre: { articuloId: req.params.id, nombre } },
      create: { articuloId: req.params.id, nombre, valores },
      update: { valores },
    });
    res.json(atributo);
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// POST /almacen/articulos/:id/variantes
router.post('/articulos/:id/variantes', async (req: any, res) => {
  try {
    const { sku, nombre, atributos, precioExtra, precioVenta, precioCoste, stockActual, codigoBarras } = req.body;
    const variante = await prisma.varianteArticulo.create({
      data: {
        articuloId: req.params.id,
        sku,
        nombre,
        atributos: atributos || {},
        precioExtra: precioExtra || 0,
        precioVenta,
        precioCoste,
        stockActual: stockActual || 0,
        codigoBarras,
      },
    });
    await prisma.articulo.update({ where: { id: req.params.id }, data: { esProductoPadre: true } });
    res.status(201).json(variante);
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// POST /almacen/articulos/:id/generar-variantes — Auto-generate from attributes
router.post('/articulos/:id/generar-variantes', async (req: any, res) => {
  try {
    const articuloId = req.params.id;
    const articulo = await prisma.articulo.findUnique({ where: { id: articuloId } });
    if (!articulo) return res.status(404).json({ error: 'Artículo no encontrado' });

    const atributos = await prisma.atributoArticulo.findMany({
      where: { articuloId },
      orderBy: { orden: 'asc' },
    });

    if (atributos.length === 0) return res.status(400).json({ error: 'No hay atributos definidos' });

    // Generate combinations
    const combinations: Record<string, string>[][] = [[]];
    for (const attr of atributos) {
      const newCombinations: Record<string, string>[][] = [];
      for (const combo of combinations) {
        for (const value of attr.valores) {
          newCombinations.push([...combo, { [attr.nombre]: value }]);
        }
      }
      combinations.length = 0;
      combinations.push(...newCombinations);
    }

    let created = 0;
    for (const combo of combinations) {
      const attrs = Object.assign({}, ...combo);
      const suffix = Object.values(attrs).join('-');
      const sku = `${articulo.referencia}-${suffix}`.toUpperCase().replace(/\s+/g, '');
      const nombre = `${articulo.nombre} (${Object.values(attrs).join(', ')})`;

      const existing = await prisma.varianteArticulo.findUnique({ where: { sku } });
      if (existing) continue;

      await prisma.varianteArticulo.create({
        data: {
          articuloId,
          sku,
          nombre,
          atributos: attrs,
          precioVenta: articulo.precioVenta,
          precioCoste: articulo.precioCoste,
        },
      });
      created++;
    }

    await prisma.articulo.update({ where: { id: articuloId }, data: { esProductoPadre: true } });
    res.json({ generadas: created, total: combinations.length });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// PUT /almacen/variantes/:id
router.put('/variantes/:id', async (req: any, res) => {
  try {
    const variante = await prisma.varianteArticulo.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(variante);
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

// DELETE /almacen/variantes/:id
router.delete('/variantes/:id', async (req: any, res) => {
  try {
    await prisma.varianteArticulo.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(400).json({ error: e.message }); }
});

export default router;
