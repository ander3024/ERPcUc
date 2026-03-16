import { Router, Response } from 'express';
import { prisma } from '../config/database';
import { MagentoApiService } from '../services/magentoApiService';
import { MagentoSyncService } from '../services/magentoSyncService';

const router = Router();
const syncService = new MagentoSyncService();

// ═══════════════════════════════════════════════
// CONFIGURACION - CONEXIONES
// ═══════════════════════════════════════════════

// GET /conexiones - lista todas
router.get('/conexiones', async (req: any, res: Response) => {
  try {
    const conexiones = await prisma.magentoConexion.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { pedidos: true, sourceItems: true } } }
    });
    // Ocultar token completo
    const result = conexiones.map(c => ({
      ...c,
      adminToken: c.adminToken.substring(0, 8) + '****'
    }));
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /conexiones - crear nueva
router.post('/conexiones', async (req: any, res: Response) => {
  try {
    const { nombre, url, storeCode, adminToken, tienesMSI, syncPedidos, syncStock, syncClientes, intervalMinutos } = req.body;
    if (!nombre || !url || !adminToken) {
      return res.status(400).json({ error: 'nombre, url y adminToken son obligatorios' });
    }
    const conexion = await prisma.magentoConexion.create({
      data: {
        nombre,
        url: url.replace(/\/$/, ''),
        storeCode: storeCode || 'default',
        adminToken,
        tienesMSI: tienesMSI !== false,
        syncPedidos: syncPedidos !== false,
        syncStock: syncStock !== false,
        syncClientes: syncClientes !== false,
        intervalMinutos: intervalMinutos || 30
      }
    });
    res.status(201).json(conexion);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /conexiones/test - probar con usuario/password
router.post('/conexiones/test', async (req: any, res: Response) => {
  try {
    const { url, usuario, password, storeCode } = req.body;
    if (!url || !usuario || !password) {
      return res.status(400).json({ error: 'url, usuario y password son obligatorios' });
    }
    const token = await MagentoApiService.obtenerToken(url.replace(/\/$/, ''), usuario, password);
    res.json({ ok: true, token, storeCode: storeCode || 'default' });
  } catch (error: any) {
    res.json({ ok: false, error: error.message });
  }
});

// PUT /conexiones/:id
router.put('/conexiones/:id', async (req: any, res: Response) => {
  try {
    const { id } = req.params;
    const data: any = {};
    const campos = ['nombre', 'url', 'storeCode', 'adminToken', 'tienesMSI', 'activa',
      'syncPedidos', 'syncStock', 'syncProductos', 'syncClientes', 'intervalMinutos',
      'usarOAuth', 'oauthConsumerKey', 'oauthConsumerSecret', 'oauthAccessToken', 'oauthAccessTokenSecret'];
    campos.forEach(campo => {
      if (req.body[campo] !== undefined) {
        data[campo] = req.body[campo];
      }
    });
    if (data.url) data.url = data.url.replace(/\/$/, '');
    const conexion = await prisma.magentoConexion.update({ where: { id }, data });
    res.json(conexion);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /conexiones/:id
router.delete('/conexiones/:id', async (req: any, res: Response) => {
  try {
    const { id } = req.params;
    // Eliminar datos relacionados primero
    await prisma.magentoPedidoLinea.deleteMany({
      where: { pedido: { conexionId: id } }
    });
    await prisma.magentoPedido.deleteMany({ where: { conexionId: id } });
    await prisma.magentoSourceItem.deleteMany({ where: { conexionId: id } });
    await prisma.magentoConexion.delete({ where: { id } });
    res.json({ ok: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /conexiones/:id
router.get('/conexiones/:id', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.id },
      include: { _count: { select: { pedidos: true, sourceItems: true } } }
    });
    res.json({
      ...conexion,
      adminToken: conexion.adminToken.substring(0, 8) + '****'
    });
  } catch (error: any) {
    res.status(404).json({ error: 'Conexion no encontrada' });
  }
});

// POST /conexiones/:id/test-token
router.post('/conexiones/:id/test-token', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.id }
    });
    const api = new MagentoApiService(conexion);
    const storeInfo = await api.getStoreInfo();
    res.json({ ok: true, storeInfo });
  } catch (error: any) {
    res.json({ ok: false, error: error.message });
  }
});

// ═══════════════════════════════════════════════
// SINCRONIZACION
// ═══════════════════════════════════════════════

// POST /sync/:conexionId/pedidos
router.post('/sync/:conexionId/pedidos', async (req: any, res: Response) => {
  try {
    const { conexionId } = req.params;
    const { desde, estado, soloNuevos } = req.body || {};
    const resultado = await syncService.importarPedidos(conexionId, {
      desde: desde ? new Date(desde) : undefined,
      estado,
      soloNuevos
    });
    res.json(resultado);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /sync/:conexionId/stock-a-magento
router.post('/sync/:conexionId/stock-a-magento', async (req: any, res: Response) => {
  try {
    const { conexionId } = req.params;
    const { skus, sourceCode } = req.body || {};
    const resultado = await syncService.sincronizarStockHaciaMagento(conexionId, { skus, sourceCode });
    res.json(resultado);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /sync/:conexionId/stock-desde-magento
router.post('/sync/:conexionId/stock-desde-magento', async (req: any, res: Response) => {
  try {
    const { conexionId } = req.params;
    const { skus } = req.body || {};
    const resultado = await syncService.importarStockDesdeMagento(conexionId, skus);
    res.json(resultado);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /sync/:conexionId/todo
router.post('/sync/:conexionId/todo', async (req: any, res: Response) => {
  try {
    const { conexionId } = req.params;
    const resPedidos = await syncService.importarPedidos(conexionId, { soloNuevos: true });
    const resStockDesde = await syncService.importarStockDesdeMagento(conexionId);
    const resStockHacia = await syncService.sincronizarStockHaciaMagento(conexionId);
    res.json({
      pedidos: resPedidos,
      stockDesdeMagento: resStockDesde,
      stockHaciaMagento: resStockHacia
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════
// MSI
// ═══════════════════════════════════════════════

// GET /:conexionId/msi/sources
router.get('/:conexionId/msi/sources', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.conexionId }
    });
    const api = new MagentoApiService(conexion);
    const sources = await api.getMSISources();
    res.json(sources);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:conexionId/msi/stocks
router.get('/:conexionId/msi/stocks', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.conexionId }
    });
    const api = new MagentoApiService(conexion);
    const stocks = await api.getMSIStocks();
    res.json(stocks);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:conexionId/msi/source-items
router.get('/:conexionId/msi/source-items', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.conexionId }
    });
    const api = new MagentoApiService(conexion);
    const skusParam = req.query.skus as string;
    const skus = skusParam ? skusParam.split(',') : undefined;
    const items = await api.getMSISourceItems(skus);
    res.json(items);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:conexionId/msi/source-items-local
router.get('/:conexionId/msi/source-items-local', async (req: any, res: Response) => {
  try {
    const where: any = { conexionId: req.params.conexionId };
    if (req.query.sourceCode) where.sourceCode = req.query.sourceCode;
    if (req.query.sku) where.sku = { contains: req.query.sku, mode: 'insensitive' };
    const items = await prisma.magentoSourceItem.findMany({
      where,
      include: { articulo: { select: { id: true, nombre: true, referencia: true, stockActual: true } } },
      orderBy: { sku: 'asc' }
    });
    res.json(items);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /:conexionId/msi/actualizar-stock
router.post('/:conexionId/msi/actualizar-stock', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.conexionId }
    });
    const api = new MagentoApiService(conexion);
    const { items } = req.body;
    if (!items || !Array.isArray(items)) {
      return res.status(400).json({ error: 'items es obligatorio (array)' });
    }
    const resultado = await api.actualizarStockMSIBatch(items);
    res.json(resultado);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:conexionId/msi/salable/:sku/:stockId?
router.get('/:conexionId/msi/salable/:sku/:stockId?', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.conexionId }
    });
    const api = new MagentoApiService(conexion);
    const stockId = parseInt(req.params.stockId) || 1;
    const qty = await api.getMSISalableQty(req.params.sku, stockId);
    res.json({ sku: req.params.sku, stockId, salableQty: qty });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════
// PEDIDOS
// ═══════════════════════════════════════════════

// GET /:conexionId/pedidos
router.get('/:conexionId/pedidos', async (req: any, res: Response) => {
  try {
    const where: any = { conexionId: req.params.conexionId };
    if (req.query.estado) where.estado = req.query.estado;
    if (req.query.estadoNexo) where.estadoNexo = req.query.estadoNexo;

    const pagina = parseInt(req.query.pagina as string) || 1;
    const limite = parseInt(req.query.limite as string) || 50;

    const [pedidos, total] = await Promise.all([
      prisma.magentoPedido.findMany({
        where,
        include: { _count: { select: { lineas: true } } },
        orderBy: { fechaPedido: 'desc' },
        skip: (pagina - 1) * limite,
        take: limite
      }),
      prisma.magentoPedido.count({ where })
    ]);

    res.json({ pedidos, total, pagina, limite });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /:conexionId/pedidos/:id
router.get('/:conexionId/pedidos/:id', async (req: any, res: Response) => {
  try {
    const pedido = await prisma.magentoPedido.findUniqueOrThrow({
      where: { id: req.params.id },
      include: { lineas: true }
    });
    res.json(pedido);
  } catch (error: any) {
    res.status(404).json({ error: 'Pedido no encontrado' });
  }
});

// POST /:conexionId/pedidos/:id/crear-nexo
router.post('/:conexionId/pedidos/:id/crear-nexo', async (req: any, res: Response) => {
  try {
    await syncService.crearPedidoNexoDesdeId(req.params.id);
    const pedido = await prisma.magentoPedido.findUniqueOrThrow({
      where: { id: req.params.id }
    });
    res.json({ ok: true, pedidoNexoId: pedido.pedidoNexoId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /:conexionId/pedidos/magento/:magentoOrderId/facturar
router.post('/:conexionId/pedidos/magento/:magentoOrderId/facturar', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.conexionId }
    });
    const api = new MagentoApiService(conexion);
    const invoiceId = await api.crearFacturaMagento(parseInt(req.params.magentoOrderId));
    res.json({ ok: true, invoiceId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /:conexionId/pedidos/magento/:magentoOrderId/enviar
router.post('/:conexionId/pedidos/magento/:magentoOrderId/enviar', async (req: any, res: Response) => {
  try {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({
      where: { id: req.params.conexionId }
    });
    const api = new MagentoApiService(conexion);
    const { sourceCode, tracks } = req.body || {};
    const shipmentId = await api.crearEnvioMagento(parseInt(req.params.magentoOrderId), sourceCode, tracks);
    res.json({ ok: true, shipmentId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════
// DASHBOARD STATS
// ═══════════════════════════════════════════════

router.get('/stats', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    const [conexiones, pedidosHoy, pedidosPendientes, ultimaSync] = await Promise.all([
      prisma.magentoConexion.count({ where: { activa: true } }),
      prisma.magentoPedido.count({ where: { fechaPedido: { gte: hoy } } }),
      prisma.magentoPedido.count({ where: { estadoNexo: 'pendiente' } }),
      prisma.magentoConexion.findFirst({
        where: { activa: true, ultimaSync: { not: null } },
        orderBy: { ultimaSync: 'desc' },
        select: { ultimaSync: true }
      })
    ]);

    res.json({
      conexiones,
      pedidosHoy,
      pedidosPendientes,
      ultimaSync: ultimaSync?.ultimaSync
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// ═══════════════════════════════════════════════
// WEBHOOK (handler exportado para uso sin auth)
// ═══════════════════════════════════════════════

export async function magentoWebhookHandler(req: any, res: Response) {
  try {
    const { conexionId } = req.params;
    const conexion = await prisma.magentoConexion.findUnique({
      where: { id: conexionId }
    });
    if (!conexion) {
      return res.status(404).json({ error: 'Conexion no encontrada' });
    }

    const topic = req.headers['x-magento-webhook-topic'] || req.body?.topic || 'unknown';
    const payload = req.body;

    if (topic === 'sales_order_save_after' && payload?.entity_id) {
      const orderId = payload.entity_id;
      const existente = await prisma.magentoPedido.findUnique({
        where: { conexionId_magentoOrderId: { conexionId, magentoOrderId: orderId } }
      });
      if (existente) {
        await prisma.magentoPedido.update({
          where: { id: existente.id },
          data: {
            estado: payload.status || existente.estado,
            datosCompletos: payload
          }
        });
      }
      // Crear notificacion
      const admins = await prisma.usuario.findMany({
        where: { rol: { in: ['SUPERADMIN', 'ADMIN'] }, activo: true },
        select: { id: true }
      });
      for (const admin of admins) {
        await prisma.notificacion.create({
          data: {
            usuarioId: admin.id,
            tipo: 'magento',
            titulo: 'Pedido Magento actualizado',
            mensaje: `Pedido #${payload.increment_id || orderId} - Estado: ${payload.status || 'desconocido'}`,
            enlace: '/integraciones/magento'
          }
        });
      }
    }

    if (topic === 'catalog_product_save_after' && payload?.sku) {
      const admins = await prisma.usuario.findMany({
        where: { rol: { in: ['SUPERADMIN', 'ADMIN'] }, activo: true },
        select: { id: true }
      });
      for (const admin of admins) {
        await prisma.notificacion.create({
          data: {
            usuarioId: admin.id,
            tipo: 'magento',
            titulo: 'Producto Magento actualizado',
            mensaje: `Producto SKU: ${payload.sku} actualizado en Magento`,
            enlace: '/integraciones/magento'
          }
        });
      }
    }

    res.json({ ok: true, topic });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
}

export default router;
