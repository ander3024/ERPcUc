import axios, { AxiosInstance } from 'axios';
import { MagentoConexion } from '@prisma/client';

export class MagentoApiService {
  private client: AxiosInstance;
  private conexion: MagentoConexion;

  constructor(conexion: MagentoConexion) {
    this.conexion = conexion;
    this.client = axios.create({
      baseURL: `${conexion.url}/rest/${conexion.storeCode}/V1`,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Authorization': `Bearer ${conexion.adminToken}`
      }
    });
    this.client.interceptors.response.use(
      response => response,
      error => {
        const msg = error.response?.data?.message || error.message;
        throw new Error(`Magento API Error: ${msg}`);
      }
    );
  }

  // Obtener token con usuario/password
  static async obtenerToken(url: string, usuario: string, password: string): Promise<string> {
    const response = await axios.post(
      `${url}/rest/V1/integration/admin/token`,
      { username: usuario, password: password },
      { headers: { 'Content-Type': 'application/json' } }
    );
    return response.data;
  }

  // Info de la tienda
  async getStoreInfo(): Promise<any> {
    const response = await this.client.get('/store/storeConfigs');
    return response.data;
  }

  // Pedidos
  async getPedidos(params: {
    desde?: string;
    estado?: string;
    pagina?: number;
    limite?: number;
  }): Promise<{ orders: any[]; total: number }> {
    const filters: string[] = [];
    let filterIndex = 0;

    if (params.desde) {
      filters.push(
        `searchCriteria[filterGroups][${filterIndex}][filters][0][field]=created_at`,
        `searchCriteria[filterGroups][${filterIndex}][filters][0][value]=${params.desde}`,
        `searchCriteria[filterGroups][${filterIndex}][filters][0][conditionType]=gteq`
      );
      filterIndex++;
    }

    if (params.estado) {
      filters.push(
        `searchCriteria[filterGroups][${filterIndex}][filters][0][field]=status`,
        `searchCriteria[filterGroups][${filterIndex}][filters][0][value]=${params.estado}`,
        `searchCriteria[filterGroups][${filterIndex}][filters][0][conditionType]=eq`
      );
      filterIndex++;
    }

    const pagina = params.pagina || 1;
    const limite = params.limite || 50;

    const queryString = [
      ...filters,
      `searchCriteria[currentPage]=${pagina}`,
      `searchCriteria[pageSize]=${limite}`,
      `searchCriteria[sortOrders][0][field]=created_at`,
      `searchCriteria[sortOrders][0][direction]=DESC`
    ].join('&');

    const response = await this.client.get(`/orders?${queryString}`);
    return {
      orders: response.data.items || [],
      total: response.data.total_count || 0
    };
  }

  async getPedidoPorId(orderId: number): Promise<any> {
    const response = await this.client.get(`/orders/${orderId}`);
    return response.data;
  }

  async actualizarEstadoPedido(orderId: number, status: string, comment?: string): Promise<void> {
    await this.client.post(`/orders/${orderId}/comments`, {
      statusHistory: {
        comment: comment || `Estado actualizado desde NEXO ERP a: ${status}`,
        is_customer_notified: 0,
        is_visible_on_front: 0,
        status: status
      }
    });
  }

  // Clientes
  async getClientes(pagina: number = 1, limite: number = 100): Promise<{ customers: any[]; total: number }> {
    const response = await this.client.get(
      `/customers/search?searchCriteria[currentPage]=${pagina}&searchCriteria[pageSize]=${limite}`
    );
    return {
      customers: response.data.items || [],
      total: response.data.total_count || 0
    };
  }

  async getClientePorEmail(email: string): Promise<any | null> {
    try {
      const response = await this.client.get(
        `/customers/search?searchCriteria[filterGroups][0][filters][0][field]=email&searchCriteria[filterGroups][0][filters][0][value]=${encodeURIComponent(email)}&searchCriteria[filterGroups][0][filters][0][conditionType]=eq&searchCriteria[pageSize]=1`
      );
      return response.data.items?.[0] || null;
    } catch {
      return null;
    }
  }

  // Productos
  async getProductos(pagina: number = 1, limite: number = 100): Promise<{ products: any[]; total: number }> {
    const response = await this.client.get(
      `/products?searchCriteria[currentPage]=${pagina}&searchCriteria[pageSize]=${limite}&searchCriteria[sortOrders][0][field]=sku&searchCriteria[sortOrders][0][direction]=ASC`
    );
    return {
      products: response.data.items || [],
      total: response.data.total_count || 0
    };
  }

  async getProductoPorSku(sku: string): Promise<any | null> {
    try {
      const response = await this.client.get(`/products/${encodeURIComponent(sku)}`);
      return response.data;
    } catch {
      return null;
    }
  }

  // MSI Sources
  async getMSISources(): Promise<any[]> {
    const response = await this.client.get('/inventory/sources?searchCriteria[pageSize]=100');
    return response.data.items || [];
  }

  async getMSIStocks(): Promise<any[]> {
    const response = await this.client.get('/inventory/stocks?searchCriteria[pageSize]=100');
    return response.data.items || [];
  }

  async getMSISourceItems(skus?: string[]): Promise<any[]> {
    let url = '/inventory/source-items?searchCriteria[pageSize]=500';
    if (skus && skus.length > 0) {
      const skuList = skus.join(',');
      url += `&searchCriteria[filterGroups][0][filters][0][field]=sku&searchCriteria[filterGroups][0][filters][0][value]=${encodeURIComponent(skuList)}&searchCriteria[filterGroups][0][filters][0][conditionType]=in`;
    }
    const response = await this.client.get(url);
    return response.data.items || [];
  }

  async getMSISalableQty(sku: string, stockId: number = 1): Promise<number> {
    try {
      const response = await this.client.get(`/inventory/get-product-salable-quantity/${encodeURIComponent(sku)}/${stockId}`);
      return response.data || 0;
    } catch {
      return 0;
    }
  }

  async actualizarStockMSI(sourceItems: Array<{
    sku: string;
    source_code: string;
    quantity: number;
    status: number;
  }>): Promise<void> {
    await this.client.post('/inventory/source-items', {
      sourceItems: sourceItems
    });
  }

  async actualizarStockMSIBatch(items: Array<{
    sku: string;
    sourceCode: string;
    qty: number;
  }>): Promise<{ ok: number; errores: Array<{ sku: string; error: string }> }> {
    const results = { ok: 0, errores: [] as Array<{ sku: string; error: string }> };
    const chunkSize = 50;
    for (let i = 0; i < items.length; i += chunkSize) {
      const chunk = items.slice(i, i + chunkSize);
      try {
        await this.actualizarStockMSI(chunk.map(item => ({
          sku: item.sku,
          source_code: item.sourceCode,
          quantity: item.qty,
          status: item.qty > 0 ? 1 : 0
        })));
        results.ok += chunk.length;
      } catch (error: any) {
        chunk.forEach(item => {
          results.errores.push({ sku: item.sku, error: error.message });
        });
      }
    }
    return results;
  }

  async actualizarStockLegacy(sku: string, qty: number): Promise<void> {
    const product = await this.getProductoPorSku(sku);
    if (!product) throw new Error(`Producto ${sku} no encontrado`);
    await this.client.put(`/products/${encodeURIComponent(sku)}/stockItems/1`, {
      stockItem: {
        qty: qty,
        is_in_stock: qty > 0
      }
    });
  }

  async crearFacturaMagento(orderId: number, notifyCustomer: boolean = false): Promise<number> {
    const response = await this.client.post(`/order/${orderId}/invoice`, {
      capture: true,
      notify: notifyCustomer
    });
    return response.data;
  }

  async crearEnvioMagento(orderId: number, sourceCode?: string, tracks?: any[]): Promise<number> {
    const body: any = { notify: false };
    if (sourceCode) {
      body.items = [];
      body.extensionAttributes = { sourceCode: sourceCode };
    }
    if (tracks) {
      body.tracks = tracks;
    }
    const response = await this.client.post(`/order/${orderId}/ship`, body);
    return response.data;
  }
}
