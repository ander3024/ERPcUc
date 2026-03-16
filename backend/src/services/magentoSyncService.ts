import { MagentoApiService } from './magentoApiService';
import { prisma } from '../config/database';

export class MagentoSyncService {

  // ═══════════════════════════════════════════════
  // IMPORTAR PEDIDOS MAGENTO -> NEXO
  // ═══════════════════════════════════════════════
  async importarPedidos(conexionId: string, options?: {
    soloNuevos?: boolean;
    estado?: string;
    desde?: Date;
  }): Promise<{
    procesados: number; importados: number; actualizados: number;
    errores: Array<{ orderId: string; error: string }>;
  }> {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({ where: { id: conexionId } });
    const api = new MagentoApiService(conexion);
    const resultado = { procesados: 0, importados: 0, actualizados: 0, errores: [] as any[] };

    const desde = options?.desde || conexion.ultimaSync ||
      new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const desdeStr = desde.toISOString().replace('T', ' ').substring(0, 19);

    let pagina = 1;
    let hayMas = true;

    while (hayMas) {
      const { orders, total } = await api.getPedidos({
        desde: desdeStr,
        estado: options?.estado,
        pagina,
        limite: 50
      });

      if (orders.length === 0) break;
      hayMas = pagina * 50 < total;
      pagina++;
      resultado.procesados += orders.length;

      for (const order of orders) {
        try {
          const res = await this.procesarPedidoMagento(conexion.id, order);
          if (res === 'nuevo') resultado.importados++;
          else if (res === 'actualizado') resultado.actualizados++;
        } catch (error: any) {
          resultado.errores.push({
            orderId: order.increment_id,
            error: error.message
          });
        }
      }
    }

    await prisma.magentoConexion.update({
      where: { id: conexionId },
      data: { ultimaSync: new Date() }
    });

    return resultado;
  }

  private async procesarPedidoMagento(conexionId: string, magentoOrder: any): Promise<string> {
    const orderId = magentoOrder.entity_id;
    const existente = await prisma.magentoPedido.findUnique({
      where: { conexionId_magentoOrderId: { conexionId, magentoOrderId: orderId } }
    });

    const datosPedido = {
      estado: magentoOrder.status,
      clienteEmail: magentoOrder.customer_email || 'sin-email@magento.com',
      clienteNombre: `${magentoOrder.customer_firstname || ''} ${magentoOrder.customer_lastname || ''}`.trim(),
      totalImporte: parseFloat(magentoOrder.grand_total || '0'),
      moneda: magentoOrder.order_currency_code || 'EUR',
      fechaPedido: new Date(magentoOrder.created_at),
      datosCompletos: magentoOrder
    };

    const lineas = (magentoOrder.items || [])
      .filter((item: any) => item.product_type !== 'configurable')
      .map((item: any) => ({
        sku: item.sku,
        nombre: item.name,
        cantidad: parseFloat(item.qty_ordered || '1'),
        precioUnitario: parseFloat(item.price || '0'),
        precioTotal: parseFloat(item.row_total || '0'),
        tipo: item.product_type || 'simple',
        opciones: item.product_option || null,
        sourceCode: item.extension_attributes?.source_code || null
      }));

    if (existente) {
      if (existente.estado !== magentoOrder.status) {
        await prisma.magentoPedido.update({
          where: { id: existente.id },
          data: { estado: magentoOrder.status, datosCompletos: magentoOrder }
        });
        return 'actualizado';
      }
      return 'sin_cambios';
    }

    // Buscar o crear cliente en NEXO
    let clienteNexoId: string | null = null;
    if (datosPedido.clienteEmail && datosPedido.clienteEmail !== 'sin-email@magento.com') {
      const clienteExistente = await prisma.cliente.findFirst({
        where: { email: datosPedido.clienteEmail }
      });
      if (clienteExistente) {
        clienteNexoId = clienteExistente.id;
      } else {
        const billingAddr = magentoOrder.billing_address;
        // Generar codigo unico para el cliente
        const count = await prisma.cliente.count();
        const codigo = `MAG${String(count + 1).padStart(5, '0')}`;
        const nuevoCliente = await prisma.cliente.create({
          data: {
            codigo,
            nombre: datosPedido.clienteNombre || datosPedido.clienteEmail,
            email: datosPedido.clienteEmail,
            telefono: billingAddr?.telephone || null,
            direccion: billingAddr?.street?.[0] || null,
            ciudad: billingAddr?.city || null,
            codigoPostal: billingAddr?.postcode || null,
            provincia: billingAddr?.region || null,
            pais: billingAddr?.country_id || 'ES'
          }
        });
        clienteNexoId = nuevoCliente.id;
      }
    }

    const magentoPedido = await prisma.magentoPedido.create({
      data: {
        conexionId,
        magentoOrderId: orderId,
        incrementId: magentoOrder.increment_id,
        clienteNexoId,
        estadoNexo: 'importado',
        lineas: {
          create: lineas
        },
        ...datosPedido
      }
    });

    if (['processing', 'complete', 'pending'].includes(magentoOrder.status)) {
      try {
        await this.crearPedidoNexo(magentoPedido.id, clienteNexoId, lineas, datosPedido);
      } catch {
        await prisma.magentoPedido.update({
          where: { id: magentoPedido.id },
          data: { estadoNexo: 'importado_sin_pedido' }
        });
      }
    }

    return 'nuevo';
  }

  async crearPedidoNexoDesdeId(magentoPedidoId: string): Promise<void> {
    const mp = await prisma.magentoPedido.findUniqueOrThrow({
      where: { id: magentoPedidoId },
      include: { lineas: true }
    });
    if (mp.pedidoNexoId) throw new Error('Este pedido ya tiene un PedidoVenta asociado');

    const lineas = mp.lineas.map(l => ({
      sku: l.sku,
      nombre: l.nombre,
      cantidad: l.cantidad,
      precioUnitario: l.precioUnitario,
      precioTotal: l.precioTotal,
      tipo: l.tipo,
      opciones: l.opciones,
      sourceCode: l.sourceCode
    }));

    await this.crearPedidoNexo(magentoPedidoId, mp.clienteNexoId, lineas, {
      fechaPedido: mp.fechaPedido,
      incrementId: mp.incrementId
    });
  }

  private async crearPedidoNexo(
    magentoPedidoId: string,
    clienteId: string | null,
    lineas: any[],
    datos: any
  ): Promise<void> {
    if (!clienteId) return;

    // Generar numero unico de pedido
    const count = await prisma.pedidoVenta.count();
    const numero = `MAG-${String(count + 1).padStart(6, '0')}`;

    // Buscar un usuario admin para creadorId
    const admin = await prisma.usuario.findFirst({
      where: { rol: 'SUPERADMIN', activo: true }
    });
    if (!admin) throw new Error('No se encontro usuario admin para asignar como creador');

    const lineasNexo = await Promise.all(lineas.map(async (linea: any, idx: number) => {
      const articulo = await prisma.articulo.findFirst({
        where: { referencia: linea.sku }
      });

      const precioUnitario = linea.precioUnitario || 0;
      const cantidad = linea.cantidad || 1;
      const tipoIva = articulo?.tipoIva || 21;
      const base = precioUnitario * cantidad;
      const iva = base * (tipoIva / 100);

      return {
        orden: idx + 1,
        referencia: linea.sku,
        descripcion: linea.nombre,
        cantidad,
        precioUnitario,
        tipoIva,
        baseLinea: base,
        ivaLinea: iva,
        totalLinea: base + iva,
        ...(articulo ? { articuloId: articulo.id } : {})
      };
    }));

    const baseImponible = lineasNexo.reduce((sum, l) => sum + l.baseLinea, 0);
    const totalIva = lineasNexo.reduce((sum, l) => sum + l.ivaLinea, 0);
    const total = baseImponible + totalIva;

    const pedidoVenta = await prisma.pedidoVenta.create({
      data: {
        numero,
        clienteId,
        creadorId: admin.id,
        fecha: datos.fechaPedido || new Date(),
        estado: 'PENDIENTE',
        baseImponible,
        totalIva,
        total,
        observaciones: `Importado de Magento - Pedido #${datos.incrementId || ''}`,
        lineas: {
          create: lineasNexo
        }
      }
    });

    await prisma.magentoPedido.update({
      where: { id: magentoPedidoId },
      data: { pedidoNexoId: pedidoVenta.id, estadoNexo: 'con_pedido_nexo' }
    });
  }

  // ═══════════════════════════════════════════════
  // SINCRONIZAR STOCK NEXO -> MAGENTO MSI
  // ═══════════════════════════════════════════════
  async sincronizarStockHaciaMagento(conexionId: string, options?: {
    skus?: string[];
    sourceCode?: string;
  }): Promise<{
    actualizados: number;
    errores: Array<{ sku: string; error: string }>;
  }> {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({ where: { id: conexionId } });
    const api = new MagentoApiService(conexion);

    const whereClause: any = { activo: true };
    if (options?.skus && options.skus.length > 0) {
      whereClause.referencia = { in: options.skus };
    }

    const articulos = await prisma.articulo.findMany({
      where: whereClause,
      select: {
        id: true,
        nombre: true,
        referencia: true,
        stockActual: true
      }
    });

    const itemsParaActualizar = articulos
      .filter(a => a.referencia)
      .map(a => ({
        sku: a.referencia,
        sourceCode: options?.sourceCode || 'default',
        qty: Math.max(0, a.stockActual || 0)
      }));

    if (itemsParaActualizar.length === 0) {
      return { actualizados: 0, errores: [] };
    }

    if (conexion.tienesMSI) {
      const res = await api.actualizarStockMSIBatch(itemsParaActualizar);
      return { actualizados: res.ok, errores: res.errores };
    } else {
      const errores: any[] = [];
      let actualizados = 0;
      for (const item of itemsParaActualizar) {
        try {
          await api.actualizarStockLegacy(item.sku, item.qty);
          actualizados++;
        } catch (e: any) {
          errores.push({ sku: item.sku, error: e.message });
        }
      }
      return { actualizados, errores };
    }
  }

  // ═══════════════════════════════════════════════
  // IMPORTAR SOURCES MSI DESDE MAGENTO
  // ═══════════════════════════════════════════════
  async importarSourcesMSI(conexionId: string): Promise<any[]> {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({ where: { id: conexionId } });
    const api = new MagentoApiService(conexion);
    return await api.getMSISources();
  }

  // ═══════════════════════════════════════════════
  // IMPORTAR STOCK MSI DESDE MAGENTO -> NEXO
  // ═══════════════════════════════════════════════
  async importarStockDesdeMagento(conexionId: string, skus?: string[]): Promise<{
    importados: number; errores: string[];
  }> {
    const conexion = await prisma.magentoConexion.findUniqueOrThrow({ where: { id: conexionId } });
    const api = new MagentoApiService(conexion);

    const sourceItems = await api.getMSISourceItems(skus);
    const errores: string[] = [];
    let importados = 0;

    for (const item of sourceItems) {
      try {
        // Buscar articulo por referencia para vincular
        const articulo = await prisma.articulo.findFirst({
          where: { referencia: item.sku }
        });

        await prisma.magentoSourceItem.upsert({
          where: {
            conexionId_sku_sourceCode: {
              conexionId,
              sku: item.sku,
              sourceCode: item.source_code
            }
          },
          update: {
            quantity: item.quantity,
            status: item.status,
            ultimaSync: new Date(),
            articuloId: articulo?.id || null
          },
          create: {
            conexionId,
            sku: item.sku,
            sourceCode: item.source_code,
            quantity: item.quantity,
            status: item.status,
            articuloId: articulo?.id || null
          }
        });
        importados++;
      } catch (e: any) {
        errores.push(`${item.sku}@${item.source_code}: ${e.message}`);
      }
    }

    return { importados, errores };
  }
}
