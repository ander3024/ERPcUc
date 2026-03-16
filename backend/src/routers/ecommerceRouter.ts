import { Router, Response } from 'express';
import { prisma } from '../config/database';
import axios from 'axios';

const router = Router();

// ═══════════════════════════════════════════════
// CRUD INTEGRACIONES
// ═══════════════════════════════════════════════

router.get('/integraciones', async (req: any, res: Response) => {
  try {
    const integraciones = await prisma.integracionEcommerce.findMany({
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { pedidos: true } } }
    });
    const result = integraciones.map(i => ({
      ...i,
      apiKey: i.apiKey.substring(0, 8) + '****',
      apiSecret: i.apiSecret ? i.apiSecret.substring(0, 4) + '****' : null
    }));
    res.json(result);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/integraciones', async (req: any, res: Response) => {
  try {
    const { plataforma, nombre, url, apiKey, apiSecret, syncPedidos, syncStock, config } = req.body;
    if (!plataforma || !nombre || !url || !apiKey) {
      return res.status(400).json({ error: 'plataforma, nombre, url y apiKey son obligatorios' });
    }
    const integracion = await prisma.integracionEcommerce.create({
      data: {
        plataforma,
        nombre,
        url: url.replace(/\/$/, ''),
        apiKey,
        apiSecret: apiSecret || null,
        syncPedidos: syncPedidos !== false,
        syncStock: syncStock !== false,
        config: config || null
      }
    });
    res.status(201).json(integracion);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.put('/integraciones/:id', async (req: any, res: Response) => {
  try {
    const data: any = {};
    const campos = ['nombre', 'url', 'apiKey', 'apiSecret', 'activa', 'syncPedidos', 'syncStock', 'config'];
    campos.forEach(c => { if (req.body[c] !== undefined) data[c] = req.body[c]; });
    if (data.url) data.url = data.url.replace(/\/$/, '');
    const integracion = await prisma.integracionEcommerce.update({ where: { id: req.params.id }, data });
    res.json(integracion);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.delete('/integraciones/:id', async (req: any, res: Response) => {
  try {
    await prisma.pedidoEcommerce.deleteMany({ where: { integracionId: req.params.id } });
    await prisma.integracionEcommerce.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════
// WOOCOMMERCE
// ═══════════════════════════════════════════════

router.post('/woocommerce/test', async (req: any, res: Response) => {
  try {
    const { url, apiKey, apiSecret } = req.body;
    if (!url || !apiKey || !apiSecret) return res.status(400).json({ error: 'url, apiKey y apiSecret son obligatorios' });
    const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString('base64');
    const response = await axios.get(`${url.replace(/\/$/, '')}/wp-json/wc/v3/system_status`, {
      headers: { 'Authorization': `Basic ${auth}` },
      timeout: 15000
    });
    const data = response.data;
    res.json({
      ok: true,
      version: data.environment?.version || 'desconocida',
      storeName: data.settings?.store_name || data.environment?.site_url || url
    });
  } catch (e: any) {
    res.json({ ok: false, error: e.response?.data?.message || e.message });
  }
});

router.post('/woocommerce/:integracionId/sync-pedidos', async (req: any, res: Response) => {
  try {
    const integ = await prisma.integracionEcommerce.findUniqueOrThrow({ where: { id: req.params.integracionId } });
    const auth = Buffer.from(`${integ.apiKey}:${integ.apiSecret || ''}`).toString('base64');

    const desde = integ.ultimaSync
      ? new Date(integ.ultimaSync).toISOString()
      : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

    const response = await axios.get(
      `${integ.url}/wp-json/wc/v3/orders?status=processing,pending&per_page=50&after=${desde}`,
      { headers: { 'Authorization': `Basic ${auth}` }, timeout: 30000 }
    );

    const orders = response.data || [];
    let importados = 0;
    const errores: string[] = [];

    for (const order of orders) {
      try {
        const existente = await prisma.pedidoEcommerce.findUnique({
          where: { integracionId_pedidoExternoId: { integracionId: integ.id, pedidoExternoId: String(order.id) } }
        });
        if (existente) continue;

        // Buscar/crear cliente
        let clienteId: string | null = null;
        const email = order.billing?.email;
        if (email) {
          const cliente = await prisma.cliente.findFirst({ where: { email } });
          if (cliente) {
            clienteId = cliente.id;
          } else {
            const count = await prisma.cliente.count();
            const nuevo = await prisma.cliente.create({
              data: {
                codigo: `WOO${String(count + 1).padStart(5, '0')}`,
                nombre: `${order.billing?.first_name || ''} ${order.billing?.last_name || ''}`.trim() || email,
                email,
                telefono: order.billing?.phone || null,
                direccion: order.billing?.address_1 || null,
                ciudad: order.billing?.city || null,
                codigoPostal: order.billing?.postcode || null,
                pais: order.billing?.country || 'ES'
              }
            });
            clienteId = nuevo.id;
          }
        }

        await prisma.pedidoEcommerce.create({
          data: {
            integracionId: integ.id,
            pedidoExternoId: String(order.id),
            plataforma: 'woocommerce',
            estado: order.status || 'processing',
            clienteEmail: email,
            clienteNombre: `${order.billing?.first_name || ''} ${order.billing?.last_name || ''}`.trim(),
            totalImporte: parseFloat(order.total || '0'),
            datos: order,
            sincronizado: false
          }
        });
        importados++;
      } catch (err: any) {
        errores.push(`Pedido #${order.id}: ${err.message}`);
      }
    }

    await prisma.integracionEcommerce.update({
      where: { id: integ.id },
      data: { ultimaSync: new Date() }
    });

    res.json({ importados, total: orders.length, errores });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/woocommerce/:integracionId/sync-stock', async (req: any, res: Response) => {
  try {
    const integ = await prisma.integracionEcommerce.findUniqueOrThrow({ where: { id: req.params.integracionId } });
    const auth = Buffer.from(`${integ.apiKey}:${integ.apiSecret || ''}`).toString('base64');

    const articulos = await prisma.articulo.findMany({
      where: { activo: true, referencia: { not: '' } },
      select: { id: true, referencia: true, stockActual: true }
    });

    let actualizados = 0;
    const errores: Array<{ sku: string; error: string }> = [];

    for (const art of articulos) {
      try {
        const resp = await axios.get(
          `${integ.url}/wp-json/wc/v3/products?sku=${encodeURIComponent(art.referencia)}`,
          { headers: { 'Authorization': `Basic ${auth}` }, timeout: 15000 }
        );
        const products = resp.data || [];
        if (products.length > 0) {
          await axios.put(
            `${integ.url}/wp-json/wc/v3/products/${products[0].id}`,
            { stock_quantity: Math.max(0, art.stockActual || 0), manage_stock: true },
            { headers: { 'Authorization': `Basic ${auth}`, 'Content-Type': 'application/json' }, timeout: 15000 }
          );
          actualizados++;
        }
      } catch (err: any) {
        errores.push({ sku: art.referencia, error: err.message });
      }
    }

    res.json({ actualizados, errores });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════
// SHOPIFY
// ═══════════════════════════════════════════════

router.post('/shopify/test', async (req: any, res: Response) => {
  try {
    const { url, apiKey } = req.body;
    if (!url || !apiKey) return res.status(400).json({ error: 'url y apiKey son obligatorios' });
    const cleanUrl = url.replace(/\/$/, '');
    const response = await axios.get(`https://${cleanUrl.replace(/^https?:\/\//, '')}/admin/api/2024-01/shop.json`, {
      headers: { 'X-Shopify-Access-Token': apiKey },
      timeout: 15000
    });
    res.json({ ok: true, shopName: response.data.shop?.name || cleanUrl });
  } catch (e: any) {
    res.json({ ok: false, error: e.response?.data?.errors || e.message });
  }
});

router.post('/shopify/:integracionId/sync-pedidos', async (req: any, res: Response) => {
  try {
    const integ = await prisma.integracionEcommerce.findUniqueOrThrow({ where: { id: req.params.integracionId } });
    const baseUrl = `https://${integ.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;

    const response = await axios.get(`${baseUrl}/admin/api/2024-01/orders.json?status=open&limit=50`, {
      headers: { 'X-Shopify-Access-Token': integ.apiKey },
      timeout: 30000
    });

    const orders = response.data.orders || [];
    let importados = 0;
    const errores: string[] = [];

    for (const order of orders) {
      try {
        const existente = await prisma.pedidoEcommerce.findUnique({
          where: { integracionId_pedidoExternoId: { integracionId: integ.id, pedidoExternoId: String(order.id) } }
        });
        if (existente) continue;

        let clienteId: string | null = null;
        const email = order.email || order.customer?.email;
        if (email) {
          const cliente = await prisma.cliente.findFirst({ where: { email } });
          if (cliente) {
            clienteId = cliente.id;
          } else {
            const count = await prisma.cliente.count();
            const nuevo = await prisma.cliente.create({
              data: {
                codigo: `SHO${String(count + 1).padStart(5, '0')}`,
                nombre: `${order.customer?.first_name || ''} ${order.customer?.last_name || ''}`.trim() || email,
                email,
                telefono: order.shipping_address?.phone || null,
                direccion: order.shipping_address?.address1 || null,
                ciudad: order.shipping_address?.city || null,
                codigoPostal: order.shipping_address?.zip || null,
                pais: order.shipping_address?.country_code || 'ES'
              }
            });
            clienteId = nuevo.id;
          }
        }

        await prisma.pedidoEcommerce.create({
          data: {
            integracionId: integ.id,
            pedidoExternoId: String(order.id),
            plataforma: 'shopify',
            estado: order.financial_status || 'pending',
            clienteEmail: email,
            clienteNombre: order.customer ? `${order.customer.first_name || ''} ${order.customer.last_name || ''}`.trim() : null,
            totalImporte: parseFloat(order.total_price || '0'),
            datos: order,
            sincronizado: false
          }
        });
        importados++;
      } catch (err: any) {
        errores.push(`Pedido #${order.order_number}: ${err.message}`);
      }
    }

    await prisma.integracionEcommerce.update({
      where: { id: integ.id },
      data: { ultimaSync: new Date() }
    });

    res.json({ importados, total: orders.length, errores });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.post('/shopify/:integracionId/sync-stock', async (req: any, res: Response) => {
  try {
    const integ = await prisma.integracionEcommerce.findUniqueOrThrow({ where: { id: req.params.integracionId } });
    const baseUrl = `https://${integ.url.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;

    const articulos = await prisma.articulo.findMany({
      where: { activo: true, referencia: { not: '' } },
      select: { id: true, referencia: true, stockActual: true }
    });

    let actualizados = 0;
    const errores: Array<{ sku: string; error: string }> = [];

    for (const art of articulos) {
      try {
        const resp = await axios.get(
          `${baseUrl}/admin/api/2024-01/variants.json?fields=id,sku,inventory_item_id&limit=5`,
          { headers: { 'X-Shopify-Access-Token': integ.apiKey }, timeout: 15000 }
        );
        const variant = (resp.data.variants || []).find((v: any) => v.sku === art.referencia);
        if (variant) {
          await axios.put(
            `${baseUrl}/admin/api/2024-01/variants/${variant.id}.json`,
            { variant: { id: variant.id, inventory_quantity: Math.max(0, art.stockActual || 0) } },
            { headers: { 'X-Shopify-Access-Token': integ.apiKey, 'Content-Type': 'application/json' }, timeout: 15000 }
          );
          actualizados++;
        }
      } catch (err: any) {
        errores.push({ sku: art.referencia, error: err.message });
      }
    }

    res.json({ actualizados, errores });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════
// RESUMEN UNIFICADO (TODAS LAS PLATAFORMAS)
// ═══════════════════════════════════════════════

router.get('/resumen', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    hoy.setHours(0, 0, 0, 0);

    // Magento
    const magentoConexiones = await prisma.magentoConexion.findMany({
      where: { activa: true },
      include: { _count: { select: { pedidos: true } } }
    });
    const magentoTiendas = await Promise.all(magentoConexiones.map(async (c) => {
      const pedidosHoy = await prisma.magentoPedido.count({ where: { conexionId: c.id, fechaPedido: { gte: hoy } } });
      const pendientes = await prisma.magentoPedido.count({ where: { conexionId: c.id, estadoNexo: 'pendiente' } });
      return {
        id: c.id, nombre: c.nombre, plataforma: 'magento', activa: c.activa,
        url: c.url, ultimaSync: c.ultimaSync, pedidosHoy, pendientes, tienesMSI: c.tienesMSI
      };
    }));

    // Ecommerce generico
    const integraciones = await prisma.integracionEcommerce.findMany({
      where: { activa: true },
      include: { _count: { select: { pedidos: true } } }
    });
    const ecomTiendas = await Promise.all(integraciones.map(async (i) => {
      const pedidosHoy = await prisma.pedidoEcommerce.count({ where: { integracionId: i.id, createdAt: { gte: hoy } } });
      const pendientes = await prisma.pedidoEcommerce.count({ where: { integracionId: i.id, sincronizado: false } });
      return {
        id: i.id, nombre: i.nombre, plataforma: i.plataforma, activa: i.activa,
        url: i.url, ultimaSync: i.ultimaSync, pedidosHoy, pendientes
      };
    }));

    const tiendas = [...magentoTiendas, ...ecomTiendas];
    const totalPedidosHoy = tiendas.reduce((s, t) => s + t.pedidosHoy, 0);
    const totalPendientesImportar = tiendas.reduce((s, t) => s + t.pendientes, 0);

    res.json({ tiendas, totalPedidosHoy, totalPendientesImportar });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

router.get('/pedidos-recientes', async (req: any, res: Response) => {
  try {
    const limite = parseInt(req.query.limite as string) || 20;

    const [magentoPedidos, ecomPedidos] = await Promise.all([
      prisma.magentoPedido.findMany({
        orderBy: { fechaPedido: 'desc' },
        take: limite,
        select: {
          id: true, incrementId: true, estado: true, estadoNexo: true,
          clienteEmail: true, clienteNombre: true, totalImporte: true,
          moneda: true, fechaPedido: true, pedidoNexoId: true, conexionId: true
        }
      }),
      prisma.pedidoEcommerce.findMany({
        orderBy: { createdAt: 'desc' },
        take: limite,
        select: {
          id: true, pedidoExternoId: true, plataforma: true, estado: true,
          clienteEmail: true, clienteNombre: true, totalImporte: true,
          sincronizado: true, pedidoNexoId: true, createdAt: true, integracionId: true
        }
      })
    ]);

    const unificados = [
      ...magentoPedidos.map(p => ({
        id: p.id, numero: p.incrementId, plataforma: 'magento',
        estado: p.estado, estadoNexo: p.estadoNexo || (p.pedidoNexoId ? 'con_pedido_nexo' : 'pendiente'),
        clienteEmail: p.clienteEmail, clienteNombre: p.clienteNombre,
        totalImporte: p.totalImporte, moneda: p.moneda || 'EUR',
        fecha: p.fechaPedido, pedidoNexoId: p.pedidoNexoId,
        tiendaId: p.conexionId
      })),
      ...ecomPedidos.map(p => ({
        id: p.id, numero: p.pedidoExternoId, plataforma: p.plataforma,
        estado: p.estado, estadoNexo: p.sincronizado ? 'con_pedido_nexo' : 'pendiente',
        clienteEmail: p.clienteEmail, clienteNombre: p.clienteNombre,
        totalImporte: p.totalImporte, moneda: 'EUR',
        fecha: p.createdAt, pedidoNexoId: p.pedidoNexoId,
        tiendaId: p.integracionId
      }))
    ].sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
    .slice(0, limite);

    res.json(unificados);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ═══════════════════════════════════════════════
// WEBHOOKS (publicos - exportar handler)
// ═══════════════════════════════════════════════

export async function ecommerceWebhookHandler(req: any, res: Response) {
  try {
    const { plataforma, integracionId } = req.params;
    const integ = await prisma.integracionEcommerce.findUnique({ where: { id: integracionId } });
    if (!integ) return res.status(404).json({ error: 'Integracion no encontrada' });

    const payload = req.body;
    // Crear notificacion
    const admins = await prisma.usuario.findMany({
      where: { rol: { in: ['SUPERADMIN', 'ADMIN'] }, activo: true },
      select: { id: true }
    });
    for (const admin of admins) {
      await prisma.notificacion.create({
        data: {
          usuarioId: admin.id,
          tipo: 'ecommerce',
          titulo: `Webhook ${plataforma}`,
          mensaje: `Evento recibido de ${integ.nombre}: ${JSON.stringify(payload).substring(0, 100)}`,
          enlace: '/integraciones/ecommerce'
        }
      });
    }
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
}

export default router;
