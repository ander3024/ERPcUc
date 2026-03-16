import { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import {
  RefreshCw, Plus, Settings, Trash2, CheckCircle, XCircle, AlertTriangle,
  Eye, EyeOff, Copy, ShoppingCart, Package, ArrowUpDown, Webhook, X,
  ChevronDown, ExternalLink, FileText, Truck, Clock, Search
} from 'lucide-react';

// ═══════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════

interface Conexion {
  id: string;
  nombre: string;
  url: string;
  storeCode: string;
  adminToken: string;
  activa: boolean;
  tienesMSI: boolean;
  ultimaSync: string | null;
  syncPedidos: boolean;
  syncStock: boolean;
  syncProductos: boolean;
  syncClientes: boolean;
  intervalMinutos: number;
  _count?: { pedidos: number; sourceItems: number };
}

interface MagentoPedido {
  id: string;
  magentoOrderId: number;
  incrementId: string;
  estado: string;
  estadoNexo: string;
  clienteEmail: string;
  clienteNombre: string;
  totalImporte: number;
  moneda: string;
  fechaPedido: string;
  pedidoNexoId: string | null;
  datosCompletos: any;
  lineas?: any[];
  _count?: { lineas: number };
}

interface SourceItem {
  id: string;
  sku: string;
  sourceCode: string;
  sourceName: string | null;
  quantity: number;
  status: number;
  ultimaSync: string;
  articulo: { id: string; nombre: string; referencia: string; stockActual: number } | null;
}

// ═══════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════

function timeAgo(dateStr: string | null): string {
  if (!dateStr) return 'Nunca';
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Hace un momento';
  if (mins < 60) return `Hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Hace ${hours}h`;
  const days = Math.floor(hours / 24);
  return `Hace ${days}d`;
}

function estadoBadge(estado: string) {
  const map: Record<string, string> = {
    pending: 'bg-orange-500/20 text-orange-400',
    processing: 'bg-blue-500/20 text-blue-400',
    complete: 'bg-green-500/20 text-green-400',
    cancelled: 'bg-red-500/20 text-red-400',
    closed: 'bg-gray-500/20 text-gray-400',
    holded: 'bg-yellow-500/20 text-yellow-400',
  };
  return map[estado] || 'bg-gray-500/20 text-gray-400';
}

function estadoNexoBadge(estado: string) {
  const map: Record<string, { cls: string; label: string }> = {
    pendiente: { cls: 'bg-yellow-500/20 text-yellow-400', label: 'Pendiente' },
    importado: { cls: 'bg-blue-500/20 text-blue-400', label: 'Importado' },
    importado_sin_pedido: { cls: 'bg-orange-500/20 text-orange-400', label: 'Sin pedido NEXO' },
    con_pedido_nexo: { cls: 'bg-green-500/20 text-green-400', label: 'Con pedido NEXO' },
    error: { cls: 'bg-red-500/20 text-red-400', label: 'Error' },
  };
  const info = map[estado] || { cls: 'bg-gray-500/20 text-gray-400', label: estado };
  return info;
}

// ═══════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════

export default function MagentoPage() {
  const [tab, setTab] = useState<'conexiones' | 'msi' | 'pedidos' | 'sync' | 'webhooks'>('conexiones');
  const [conexiones, setConexiones] = useState<Conexion[]>([]);
  const [selectedConexion, setSelectedConexion] = useState<string>('');
  const [loading, setLoading] = useState(false);

  const fetchConexiones = useCallback(async () => {
    try {
      const { data } = await api.get('/magento/conexiones');
      setConexiones(data);
      if (data.length > 0 && !selectedConexion) {
        setSelectedConexion(data[0].id);
      }
    } catch {}
  }, [selectedConexion]);

  useEffect(() => { fetchConexiones(); }, []);

  const currentConexion = conexiones.find(c => c.id === selectedConexion);

  const tabs = [
    { key: 'conexiones', label: 'Conexiones', icon: Settings },
    { key: 'msi', label: 'MSI - Inventario', icon: Package },
    { key: 'pedidos', label: 'Pedidos Magento', icon: ShoppingCart },
    { key: 'sync', label: 'Sincronizacion', icon: ArrowUpDown },
    { key: 'webhooks', label: 'Webhooks', icon: Webhook },
  ] as const;

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-orange-500/20 flex items-center justify-center">
            <span className="text-orange-400 font-bold text-lg">M</span>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Magento 2</h1>
            <p className="text-sm text-slate-400">Integracion con tiendas Magento 2 + Multi-Source Inventory</p>
          </div>
        </div>
        {conexiones.length > 1 && (
          <select
            value={selectedConexion}
            onChange={e => setSelectedConexion(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white"
          >
            {conexiones.map(c => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800/50 rounded-lg p-1">
        {tabs.map(t => {
          const Icon = t.icon;
          const isActive = tab === t.key;
          if (t.key === 'msi' && currentConexion && !currentConexion.tienesMSI) return null;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                isActive ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
              }`}
            >
              <Icon size={16} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {tab === 'conexiones' && <TabConexiones conexiones={conexiones} onRefresh={fetchConexiones} />}
      {tab === 'msi' && selectedConexion && <TabMSI conexionId={selectedConexion} />}
      {tab === 'pedidos' && selectedConexion && <TabPedidos conexionId={selectedConexion} />}
      {tab === 'sync' && selectedConexion && <TabSync conexionId={selectedConexion} conexion={currentConexion} />}
      {tab === 'webhooks' && selectedConexion && <TabWebhooks conexionId={selectedConexion} />}
      {!selectedConexion && tab !== 'conexiones' && (
        <div className="text-center py-12 text-slate-400">
          Configura una conexion Magento primero en la tab "Conexiones"
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB 1: CONEXIONES
// ═══════════════════════════════════════════════════════════

function TabConexiones({ conexiones, onRefresh }: { conexiones: Conexion[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm("Eliminar esta conexion y todos sus datos asociados?")) return;
    try {
      await api.delete(`/magento/conexiones/${id}`);
      toast.success('Conexion eliminada');
      onRefresh();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error al eliminar');
    }
  };

  const handleSync = async (id: string) => {
    try {
      toast.loading('Sincronizando...', { id: 'sync' });
      const { data } = await api.post(`/magento/sync/${id}/todo`);
      toast.success(
        `Pedidos: ${data.pedidos?.importados || 0} importados. Stock: ${data.stockHaciaMagento?.actualizados || 0} actualizados.`,
        { id: 'sync', duration: 5000 }
      );
      onRefresh();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error en sync', { id: 'sync' });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          onClick={() => { setEditId(null); setShowModal(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-medium"
        >
          <Plus size={16} /> Conectar tienda Magento
        </button>
      </div>

      {conexiones.length === 0 ? (
        <div className="text-center py-16 bg-slate-800/50 rounded-xl border border-slate-700">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-orange-500/20 flex items-center justify-center">
            <span className="text-orange-400 font-bold text-2xl">M</span>
          </div>
          <h3 className="text-lg font-semibold text-white mb-2">Sin conexiones Magento</h3>
          <p className="text-slate-400 mb-4">Conecta tu primera tienda Magento 2 para empezar a sincronizar</p>
          <button
            onClick={() => { setEditId(null); setShowModal(true); }}
            className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-medium"
          >
            Conectar tienda
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          {conexiones.map(con => (
            <div key={con.id} className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-orange-500/20 flex items-center justify-center">
                    <span className="text-orange-400 font-bold">M</span>
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">{con.nombre}</h3>
                    <p className="text-sm text-slate-400">{con.url}</p>
                  </div>
                  <div className="flex gap-2 ml-4">
                    {con.tienesMSI && (
                      <span className="px-2 py-0.5 text-xs rounded-full bg-green-500/20 text-green-400">MSI</span>
                    )}
                    {!con.tienesMSI && (
                      <span className="px-2 py-0.5 text-xs rounded-full bg-gray-500/20 text-gray-400">Sin MSI</span>
                    )}
                    <span className={`px-2 py-0.5 text-xs rounded-full ${con.activa ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                      {con.activa ? 'Activa' : 'Pausada'}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 mr-2">
                    <Clock size={12} className="inline mr-1" />
                    {timeAgo(con.ultimaSync)}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleSync(con.id); }}
                    className="p-2 text-slate-400 hover:text-blue-400 hover:bg-slate-700 rounded-lg"
                    title="Sync ahora"
                  >
                    <RefreshCw size={16} />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setEditId(con.id); setShowModal(true); }}
                    className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg"
                    title="Configurar"
                  >
                    <Settings size={16} />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleDelete(con.id); }}
                    className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded-lg"
                    title="Eliminar"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              <div className="mt-3 flex gap-4 text-xs text-slate-500">
                <span>Store: {con.storeCode}</span>
                <span>Pedidos: {con._count?.pedidos || 0}</span>
                <span>Source Items: {con._count?.sourceItems || 0}</span>
                <span>Intervalo: {con.intervalMinutos} min</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <ModalConexion
          editId={editId}
          onClose={() => setShowModal(false)}
          onSaved={() => { setShowModal(false); onRefresh(); }}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// Modal Conexion
// ═══════════════════════════════════════════════════════════

function ModalConexion({ editId, onClose, onSaved }: { editId: string | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    nombre: '', url: '', storeCode: 'default', adminToken: '',
    tienesMSI: true, syncPedidos: true, syncStock: true, syncClientes: true, intervalMinutos: 30, activa: true
  });
  const [authMode, setAuthMode] = useState<'token' | 'userpass'>('token');
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editId) {
      api.get(`/magento/conexiones/${editId}`).then(({ data }) => {
        setForm({
          nombre: data.nombre, url: data.url, storeCode: data.storeCode,
          adminToken: '', tienesMSI: data.tienesMSI, syncPedidos: data.syncPedidos,
          syncStock: data.syncStock, syncClientes: data.syncClientes,
          intervalMinutos: data.intervalMinutos, activa: data.activa
        });
      });
    }
  }, [editId]);

  const handleObtenerToken = async () => {
    if (!form.url || !usuario || !password) {
      toast.error('Completa URL, usuario y password');
      return;
    }
    setTesting(true);
    try {
      const { data } = await api.post('/magento/conexiones/test', {
        url: form.url, usuario, password, storeCode: form.storeCode
      });
      if (data.ok) {
        setForm(prev => ({ ...prev, adminToken: data.token }));
        setTestResult({ ok: true, message: 'Token obtenido correctamente' });
        toast.success('Token generado');
      } else {
        setTestResult({ ok: false, message: data.error });
      }
    } catch (e: any) {
      setTestResult({ ok: false, message: e.response?.data?.error || e.message });
    }
    setTesting(false);
  };

  const handleSave = async () => {
    if (!form.nombre || !form.url) {
      toast.error('Nombre y URL son obligatorios');
      return;
    }
    if (!editId && !form.adminToken) {
      toast.error('Token de admin es obligatorio');
      return;
    }
    setSaving(true);
    try {
      const payload: any = { ...form };
      if (editId && !payload.adminToken) delete payload.adminToken;

      if (editId) {
        await api.put(`/magento/conexiones/${editId}`, payload);
      } else {
        const { data } = await api.post('/magento/conexiones', payload);
        // Test token
        try {
          const test = await api.post(`/magento/conexiones/${data.id}/test-token`);
          if (test.data.ok) {
            setTestResult({ ok: true, message: 'Conexion exitosa' });
          } else {
            setTestResult({ ok: false, message: test.data.error });
          }
        } catch {}
      }
      toast.success(editId ? 'Conexion actualizada' : 'Conexion creada');
      onSaved();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error al guardar');
    }
    setSaving(false);
  };

  const handleTestToken = async () => {
    if (!editId) return;
    setTesting(true);
    try {
      const { data } = await api.post(`/magento/conexiones/${editId}/test-token`);
      if (data.ok) {
        setTestResult({ ok: true, message: 'Conexion exitosa' });
        toast.success('Conexion verificada');
      } else {
        setTestResult({ ok: false, message: data.error });
        toast.error('Error de conexion');
      }
    } catch (e: any) {
      setTestResult({ ok: false, message: e.message });
    }
    setTesting(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-slate-700">
          <h2 className="text-lg font-semibold text-white">{editId ? 'Editar conexion' : 'Nueva conexion Magento'}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={20} /></button>
        </div>

        <div className="p-5 space-y-6">
          {/* Datos de conexion */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Datos de conexion</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Nombre descriptivo</label>
                <input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))}
                  placeholder="Tienda principal" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Store Code</label>
                <input value={form.storeCode} onChange={e => setForm(p => ({ ...p, storeCode: e.target.value }))}
                  placeholder="default" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
                <p className="text-xs text-slate-500 mt-1">Codigo de tienda: default, es, en, etc.</p>
              </div>
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">URL de Magento</label>
              <input value={form.url} onChange={e => setForm(p => ({ ...p, url: e.target.value }))}
                placeholder="https://mitienda.com" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
            </div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={form.tienesMSI} onChange={e => setForm(p => ({ ...p, tienesMSI: e.target.checked }))}
                className="rounded border-slate-600" />
              <span className="text-sm text-slate-300">Usa MSI (Multi-Source Inventory)</span>
            </label>
          </div>

          {/* Autenticacion */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Autenticacion</h3>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="authMode" checked={authMode === 'token'} onChange={() => setAuthMode('token')} />
                <span className="text-sm text-slate-300">Token existente</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="radio" name="authMode" checked={authMode === 'userpass'} onChange={() => setAuthMode('userpass')} />
                <span className="text-sm text-slate-300">Usuario / Password</span>
              </label>
            </div>

            {authMode === 'userpass' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm text-slate-400 mb-1">Usuario admin</label>
                    <input value={usuario} onChange={e => setUsuario(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm text-slate-400 mb-1">Password</label>
                    <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
                  </div>
                </div>
                <button onClick={handleObtenerToken} disabled={testing}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm">
                  {testing ? 'Obteniendo...' : 'Obtener token'}
                </button>
              </div>
            )}

            <div className="relative">
              <label className="block text-sm text-slate-400 mb-1">Admin Token</label>
              <div className="relative">
                <input
                  type={showToken ? 'text' : 'password'}
                  value={form.adminToken}
                  onChange={e => setForm(p => ({ ...p, adminToken: e.target.value }))}
                  placeholder={editId ? 'Dejar vacio para mantener el actual' : 'Token de admin'}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 pr-10 text-white text-sm"
                />
                <button onClick={() => setShowToken(!showToken)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">
                  {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          </div>

          {/* Sincronizacion */}
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Sincronizacion automatica</h3>
            <div className="grid grid-cols-2 gap-3">
              {[
                { key: 'syncPedidos', label: 'Sincronizar pedidos' },
                { key: 'syncStock', label: 'Sincronizar stock' },
                { key: 'syncClientes', label: 'Sincronizar clientes' },
                { key: 'activa', label: 'Conexion activa' },
              ].map(item => (
                <label key={item.key} className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={(form as any)[item.key]}
                    onChange={e => setForm(p => ({ ...p, [item.key]: e.target.checked }))}
                    className="rounded border-slate-600" />
                  <span className="text-sm text-slate-300">{item.label}</span>
                </label>
              ))}
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Intervalo (minutos)</label>
              <select value={form.intervalMinutos} onChange={e => setForm(p => ({ ...p, intervalMinutos: parseInt(e.target.value) }))}
                className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                {[15, 30, 60, 120, 360].map(v => (
                  <option key={v} value={v}>{v} minutos</option>
                ))}
              </select>
            </div>
          </div>

          {/* Test result */}
          {testResult && (
            <div className={`flex items-center gap-2 p-3 rounded-lg ${testResult.ok ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
              {testResult.ok ? <CheckCircle size={16} /> : <XCircle size={16} />}
              <span className="text-sm">{testResult.message}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between p-5 border-t border-slate-700">
          <div>
            {editId && (
              <button onClick={handleTestToken} disabled={testing}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
                {testing ? 'Probando...' : 'Probar conexion'}
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">Cancelar</button>
            <button onClick={handleSave} disabled={saving}
              className="px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB 2: MSI
// ═══════════════════════════════════════════════════════════

function TabMSI({ conexionId }: { conexionId: string }) {
  const [sources, setSources] = useState<any[]>([]);
  const [sourceItems, setSourceItems] = useState<SourceItem[]>([]);
  const [loadingSources, setLoadingSources] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [filterSource, setFilterSource] = useState('');
  const [filterSku, setFilterSku] = useState('');
  const [manualSku, setManualSku] = useState('');
  const [manualSource, setManualSource] = useState('');
  const [manualQty, setManualQty] = useState('');

  const fetchSources = async () => {
    setLoadingSources(true);
    try {
      const { data } = await api.get(`/magento/${conexionId}/msi/sources`);
      setSources(data);
    } catch (e: any) {
      toast.error('Error cargando sources: ' + (e.response?.data?.error || e.message));
    }
    setLoadingSources(false);
  };

  const fetchLocalItems = async () => {
    setLoadingItems(true);
    try {
      const params = new URLSearchParams();
      if (filterSource) params.set('sourceCode', filterSource);
      if (filterSku) params.set('sku', filterSku);
      const { data } = await api.get(`/magento/${conexionId}/msi/source-items-local?${params}`);
      setSourceItems(data);
    } catch (e: any) {
      toast.error('Error cargando items');
    }
    setLoadingItems(false);
  };

  useEffect(() => { fetchSources(); fetchLocalItems(); }, [conexionId]);

  const handleImportStock = async () => {
    try {
      toast.loading('Importando stock desde Magento...', { id: 'import-stock' });
      const { data } = await api.post(`/magento/sync/${conexionId}/stock-desde-magento`);
      toast.success(`${data.importados} items importados. ${data.errores.length} errores.`, { id: 'import-stock', duration: 5000 });
      fetchLocalItems();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error', { id: 'import-stock' });
    }
  };

  const handlePushStock = async () => {
    try {
      toast.loading('Enviando stock NEXO a Magento...', { id: 'push-stock' });
      const { data } = await api.post(`/magento/sync/${conexionId}/stock-a-magento`);
      toast.success(`${data.actualizados} actualizados. ${data.errores.length} errores.`, { id: 'push-stock', duration: 5000 });
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error', { id: 'push-stock' });
    }
  };

  const handleManualUpdate = async () => {
    if (!manualSku || !manualSource || manualQty === '') {
      toast.error('Completa SKU, source y cantidad'); return;
    }
    try {
      const { data } = await api.post(`/magento/${conexionId}/msi/actualizar-stock`, {
        items: [{ sku: manualSku, sourceCode: manualSource, qty: parseFloat(manualQty) }]
      });
      if (data.ok > 0) toast.success('Stock actualizado en Magento');
      else toast.error('Error: ' + (data.errores?.[0]?.error || 'desconocido'));
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Sources */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Fuentes MSI (Sources)</h3>
          <button onClick={fetchSources} disabled={loadingSources}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <RefreshCw size={14} className={loadingSources ? 'animate-spin' : ''} /> Recargar
          </button>
        </div>
        {sources.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700">
                  <th className="text-left py-2 px-3">Codigo</th>
                  <th className="text-left py-2 px-3">Nombre</th>
                  <th className="text-left py-2 px-3">Activo</th>
                  <th className="text-left py-2 px-3">Pais</th>
                </tr>
              </thead>
              <tbody>
                {sources.map((s: any, i: number) => (
                  <tr key={i} className="border-b border-slate-700/50 text-white">
                    <td className="py-2 px-3 flex items-center gap-2">
                      {s.source_code}
                      {s.source_code === 'default' && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-blue-500/20 text-blue-400">DEFAULT</span>
                      )}
                    </td>
                    <td className="py-2 px-3">{s.name}</td>
                    <td className="py-2 px-3">
                      {s.enabled ? <CheckCircle size={14} className="text-green-400" /> : <XCircle size={14} className="text-red-400" />}
                    </td>
                    <td className="py-2 px-3">{s.country_id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-slate-400 text-sm">{loadingSources ? 'Cargando...' : 'No hay sources. Pulsa Recargar.'}</p>
        )}
      </div>

      {/* Stock por fuente */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Stock por fuente (local)</h3>
          <div className="flex gap-2">
            <button onClick={handleImportStock}
              className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
              Importar desde Magento
            </button>
            <button onClick={handlePushStock}
              className="flex items-center gap-2 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">
              Enviar NEXO a Magento
            </button>
          </div>
        </div>

        <div className="flex gap-3 mb-4">
          <div className="relative flex-1">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={filterSku} onChange={e => setFilterSku(e.target.value)} onBlur={fetchLocalItems}
              onKeyDown={e => e.key === 'Enter' && fetchLocalItems()}
              placeholder="Filtrar por SKU..." className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-white text-sm" />
          </div>
          <select value={filterSource} onChange={e => { setFilterSource(e.target.value); }}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
            <option value="">Todas las fuentes</option>
            {sources.map((s: any, i: number) => (
              <option key={i} value={s.source_code}>{s.source_code} - {s.name}</option>
            ))}
          </select>
          <button onClick={fetchLocalItems} className="px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <Search size={14} />
          </button>
        </div>

        {sourceItems.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700">
                  <th className="text-left py-2 px-3">SKU</th>
                  <th className="text-left py-2 px-3">Articulo NEXO</th>
                  <th className="text-left py-2 px-3">Source</th>
                  <th className="text-right py-2 px-3">Qty Magento</th>
                  <th className="text-right py-2 px-3">Qty NEXO</th>
                  <th className="text-right py-2 px-3">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                {sourceItems.map(item => {
                  const qtyNexo = item.articulo?.stockActual || 0;
                  const diff = qtyNexo - item.quantity;
                  return (
                    <tr key={item.id} className="border-b border-slate-700/50 text-white">
                      <td className="py-2 px-3 font-mono text-xs">{item.sku}</td>
                      <td className="py-2 px-3 text-slate-300">{item.articulo?.nombre || <span className="text-slate-500">No vinculado</span>}</td>
                      <td className="py-2 px-3">{item.sourceCode}</td>
                      <td className="py-2 px-3 text-right">{item.quantity}</td>
                      <td className="py-2 px-3 text-right">{qtyNexo}</td>
                      <td className={`py-2 px-3 text-right font-medium ${diff !== 0 ? 'text-red-400' : 'text-green-400'}`}>
                        {diff > 0 ? '+' : ''}{diff}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-slate-400 text-sm">{loadingItems ? 'Cargando...' : 'Sin datos. Importa stock desde Magento.'}</p>
        )}
      </div>

      {/* Actualizacion manual */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-white mb-4">Actualizacion manual de stock</h3>
        <div className="flex gap-3 items-end">
          <div className="flex-1">
            <label className="block text-sm text-slate-400 mb-1">SKU</label>
            <input value={manualSku} onChange={e => setManualSku(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
          <div className="flex-1">
            <label className="block text-sm text-slate-400 mb-1">Source</label>
            <select value={manualSource} onChange={e => setManualSource(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
              <option value="">Seleccionar...</option>
              {sources.map((s: any, i: number) => (
                <option key={i} value={s.source_code}>{s.source_code}</option>
              ))}
            </select>
          </div>
          <div className="w-32">
            <label className="block text-sm text-slate-400 mb-1">Cantidad</label>
            <input type="number" value={manualQty} onChange={e => setManualQty(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
          <button onClick={handleManualUpdate}
            className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-medium whitespace-nowrap">
            Actualizar
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB 3: PEDIDOS
// ═══════════════════════════════════════════════════════════

function TabPedidos({ conexionId }: { conexionId: string }) {
  const [pedidos, setPedidos] = useState<MagentoPedido[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [loading, setLoading] = useState(false);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [filtroNexo, setFiltroNexo] = useState('');
  const [detalle, setDetalle] = useState<MagentoPedido | null>(null);
  const [stats, setStats] = useState({ total: 0, pendientes: 0, conPedido: 0, errores: 0 });

  const fetchPedidos = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ pagina: String(pagina), limite: '50' });
      if (filtroEstado) params.set('estado', filtroEstado);
      if (filtroNexo) params.set('estadoNexo', filtroNexo);
      const { data } = await api.get(`/magento/${conexionId}/pedidos?${params}`);
      setPedidos(data.pedidos);
      setTotal(data.total);
    } catch {}
    setLoading(false);
  }, [conexionId, pagina, filtroEstado, filtroNexo]);

  const fetchStats = useCallback(async () => {
    try {
      const [all, pend, conP, err] = await Promise.all([
        api.get(`/magento/${conexionId}/pedidos?limite=1`),
        api.get(`/magento/${conexionId}/pedidos?estadoNexo=pendiente&limite=1`),
        api.get(`/magento/${conexionId}/pedidos?estadoNexo=con_pedido_nexo&limite=1`),
        api.get(`/magento/${conexionId}/pedidos?estadoNexo=error&limite=1`),
      ]);
      setStats({
        total: all.data.total,
        pendientes: pend.data.total,
        conPedido: conP.data.total,
        errores: err.data.total,
      });
    } catch {}
  }, [conexionId]);

  useEffect(() => { fetchPedidos(); fetchStats(); }, [fetchPedidos, fetchStats]);

  const handleSyncPedidos = async () => {
    try {
      toast.loading('Sincronizando pedidos...', { id: 'sync-ped' });
      const { data } = await api.post(`/magento/sync/${conexionId}/pedidos`);
      toast.success(
        `Importados: ${data.importados}, Actualizados: ${data.actualizados}, Errores: ${data.errores.length}`,
        { id: 'sync-ped', duration: 5000 }
      );
      fetchPedidos();
      fetchStats();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error', { id: 'sync-ped' });
    }
  };

  const handleCrearNexo = async (pedidoId: string) => {
    try {
      await api.post(`/magento/${conexionId}/pedidos/${pedidoId}/crear-nexo`);
      toast.success('Pedido NEXO creado');
      fetchPedidos();
      fetchStats();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error al crear pedido NEXO');
    }
  };

  const handleVerDetalle = async (pedidoId: string) => {
    try {
      const { data } = await api.get(`/magento/${conexionId}/pedidos/${pedidoId}`);
      setDetalle(data);
    } catch {}
  };

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Total importados', value: stats.total, color: 'text-white' },
          { label: 'Pendientes NEXO', value: stats.pendientes, color: 'text-yellow-400' },
          { label: 'Con pedido NEXO', value: stats.conPedido, color: 'text-green-400' },
          { label: 'Con errores', value: stats.errores, color: 'text-red-400' },
        ].map((kpi, i) => (
          <div key={i} className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 text-center">
            <div className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</div>
            <div className="text-xs text-slate-400 mt-1">{kpi.label}</div>
          </div>
        ))}
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between">
        <div className="flex gap-3">
          <select value={filtroEstado} onChange={e => { setFiltroEstado(e.target.value); setPagina(1); }}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
            <option value="">Estado Magento</option>
            {['pending', 'processing', 'complete', 'cancelled', 'holded', 'closed'].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <select value={filtroNexo} onChange={e => { setFiltroNexo(e.target.value); setPagina(1); }}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
            <option value="">Estado NEXO</option>
            {['pendiente', 'importado', 'importado_sin_pedido', 'con_pedido_nexo', 'error'].map(s => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>
        <button onClick={handleSyncPedidos}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
          <RefreshCw size={14} /> Sincronizar pedidos
        </button>
      </div>

      {/* Table */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-400 border-b border-slate-700 bg-slate-800/80">
                <th className="text-left py-3 px-4">Fecha</th>
                <th className="text-left py-3 px-4">#Magento</th>
                <th className="text-left py-3 px-4">Cliente</th>
                <th className="text-right py-3 px-4">Importe</th>
                <th className="text-left py-3 px-4">Estado Magento</th>
                <th className="text-left py-3 px-4">Estado NEXO</th>
                <th className="text-right py-3 px-4">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {pedidos.map(p => {
                const nexoInfo = estadoNexoBadge(p.estadoNexo);
                return (
                  <tr key={p.id} className="border-b border-slate-700/50 text-white hover:bg-slate-700/30">
                    <td className="py-3 px-4 text-slate-300 text-xs">
                      {new Date(p.fechaPedido).toLocaleDateString('es-ES')}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs">#{p.incrementId}</td>
                    <td className="py-3 px-4">
                      <div className="text-sm">{p.clienteNombre}</div>
                      <div className="text-xs text-slate-400">{p.clienteEmail}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-medium">
                      {p.totalImporte.toFixed(2)} {p.moneda}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 text-xs rounded-full ${estadoBadge(p.estado)}`}>{p.estado}</span>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 text-xs rounded-full ${nexoInfo.cls}`}>{nexoInfo.label}</span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex justify-end gap-1">
                        <button onClick={(e) => { e.stopPropagation(); handleVerDetalle(p.id); }}
                          className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded" title="Ver detalles">
                          <Eye size={14} />
                        </button>
                        {!p.pedidoNexoId && (
                          <button onClick={(e) => { e.stopPropagation(); handleCrearNexo(p.id); }}
                            className="p-1.5 text-slate-400 hover:text-green-400 hover:bg-slate-700 rounded" title="Crear pedido NEXO">
                            <FileText size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {pedidos.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    {loading ? 'Cargando...' : 'Sin pedidos importados'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {total > 50 && (
          <div className="flex items-center justify-between p-3 border-t border-slate-700">
            <span className="text-xs text-slate-400">{total} pedidos total</span>
            <div className="flex gap-2">
              <button onClick={() => setPagina(p => Math.max(1, p - 1))} disabled={pagina === 1}
                className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white rounded text-sm">Anterior</button>
              <span className="px-3 py-1 text-white text-sm">Pag. {pagina}</span>
              <button onClick={() => setPagina(p => p + 1)} disabled={pagina * 50 >= total}
                className="px-3 py-1 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white rounded text-sm">Siguiente</button>
            </div>
          </div>
        )}
      </div>

      {/* Detalle Modal */}
      {detalle && (
        <ModalDetallePedido
          pedido={detalle}
          conexionId={conexionId}
          onClose={() => setDetalle(null)}
          onCrearNexo={() => { handleCrearNexo(detalle.id); setDetalle(null); }}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// Modal Detalle Pedido
// ═══════════════════════════════════════════════════════════

function ModalDetallePedido({ pedido, conexionId, onClose, onCrearNexo }: {
  pedido: MagentoPedido; conexionId: string; onClose: () => void; onCrearNexo: () => void;
}) {
  const datos = pedido.datosCompletos || {};
  const billing = datos.billing_address || {};
  const shipping = datos.extension_attributes?.shipping_assignments?.[0]?.shipping?.address || {};

  const handleFacturar = async () => {
    try {
      await api.post(`/magento/${conexionId}/pedidos/magento/${pedido.magentoOrderId}/facturar`);
      toast.success('Factura creada en Magento');
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error al facturar');
    }
  };

  const handleEnviar = async () => {
    try {
      await api.post(`/magento/${conexionId}/pedidos/magento/${pedido.magentoOrderId}/enviar`);
      toast.success('Envio creado en Magento');
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error al crear envio');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-slate-700">
          <div>
            <h2 className="text-lg font-semibold text-white">Pedido #{pedido.incrementId}</h2>
            <p className="text-sm text-slate-400">
              {new Date(pedido.fechaPedido).toLocaleString('es-ES')} - {pedido.clienteNombre}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={20} /></button>
        </div>

        <div className="p-5 space-y-5">
          {/* Info */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <h4 className="text-xs text-slate-500 uppercase mb-2">Facturacion</h4>
              <p className="text-sm text-white">{billing.firstname} {billing.lastname}</p>
              <p className="text-xs text-slate-400">{billing.street?.join(', ')}</p>
              <p className="text-xs text-slate-400">{billing.city} {billing.postcode} {billing.country_id}</p>
              <p className="text-xs text-slate-400">{billing.telephone}</p>
            </div>
            <div>
              <h4 className="text-xs text-slate-500 uppercase mb-2">Envio</h4>
              <p className="text-sm text-white">{shipping.firstname} {shipping.lastname}</p>
              <p className="text-xs text-slate-400">{shipping.street?.join(', ')}</p>
              <p className="text-xs text-slate-400">{shipping.city} {shipping.postcode} {shipping.country_id}</p>
            </div>
          </div>

          {/* Lineas */}
          <div>
            <h4 className="text-xs text-slate-500 uppercase mb-2">Lineas del pedido</h4>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700">
                  <th className="text-left py-2">SKU</th>
                  <th className="text-left py-2">Nombre</th>
                  <th className="text-left py-2">Tipo</th>
                  <th className="text-left py-2">Source MSI</th>
                  <th className="text-right py-2">Cant.</th>
                  <th className="text-right py-2">Precio</th>
                  <th className="text-right py-2">Total</th>
                </tr>
              </thead>
              <tbody>
                {(pedido.lineas || []).map((l: any, i: number) => (
                  <tr key={i} className="border-b border-slate-700/50 text-white">
                    <td className="py-2 font-mono text-xs">{l.sku}</td>
                    <td className="py-2">{l.nombre}</td>
                    <td className="py-2 text-xs text-slate-400">{l.tipo}</td>
                    <td className="py-2">
                      {l.sourceCode && (
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-purple-500/20 text-purple-400">
                          MSI: {l.sourceCode}
                        </span>
                      )}
                    </td>
                    <td className="py-2 text-right">{l.cantidad}</td>
                    <td className="py-2 text-right">{l.precioUnitario?.toFixed(2)}</td>
                    <td className="py-2 text-right font-medium">{l.precioTotal?.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="text-white font-medium">
                  <td colSpan={6} className="py-2 text-right">Total:</td>
                  <td className="py-2 text-right">{pedido.totalImporte.toFixed(2)} {pedido.moneda}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="flex items-center justify-between p-5 border-t border-slate-700">
          <div className="flex gap-2">
            {pedido.pedidoNexoId && (
              <span className="px-3 py-1.5 bg-green-500/10 text-green-400 rounded-lg text-sm">Pedido NEXO vinculado</span>
            )}
          </div>
          <div className="flex gap-2">
            {!pedido.pedidoNexoId && (
              <button onClick={onCrearNexo}
                className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">
                Crear pedido NEXO
              </button>
            )}
            <button onClick={(e) => { e.stopPropagation(); handleFacturar(); }}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">
              Facturar en Magento
            </button>
            <button onClick={(e) => { e.stopPropagation(); handleEnviar(); }}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-sm">
              Crear envio
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB 4: SYNC
// ═══════════════════════════════════════════════════════════

function TabSync({ conexionId, conexion }: { conexionId: string; conexion?: Conexion }) {
  const [syncing, setSyncing] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleFullSync = async () => {
    setSyncing(true);
    setResult(null);
    try {
      toast.loading('Ejecutando sync completa...', { id: 'full-sync' });
      const { data } = await api.post(`/magento/sync/${conexionId}/todo`);
      setResult(data);
      toast.success('Sync completa finalizada', { id: 'full-sync' });
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error', { id: 'full-sync' });
    }
    setSyncing(false);
  };

  return (
    <div className="space-y-6">
      {/* Programacion */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-white mb-4">Programacion automatica</h3>
        {conexion && (
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
              <span className="text-sm text-slate-300">Sync pedidos</span>
              <span className={`px-2 py-0.5 text-xs rounded-full ${conexion.syncPedidos ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                {conexion.syncPedidos ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
              <span className="text-sm text-slate-300">Sync stock</span>
              <span className={`px-2 py-0.5 text-xs rounded-full ${conexion.syncStock ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                {conexion.syncStock ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
              <span className="text-sm text-slate-300">Intervalo</span>
              <span className="text-sm text-white">{conexion.intervalMinutos} minutos</span>
            </div>
            <div className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
              <span className="text-sm text-slate-300">Ultima sincronizacion</span>
              <span className="text-sm text-white">{timeAgo(conexion.ultimaSync)}</span>
            </div>
            <p className="text-xs text-slate-500">
              El cron del sistema ejecuta la sincronizacion automatica cada 15 minutos para conexiones activas.
            </p>
          </div>
        )}
      </div>

      {/* Sync manual */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Sync completa manual</h3>
          <button onClick={handleFullSync} disabled={syncing}
            className="flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Sincronizando...' : 'Sync completa ahora'}
          </button>
        </div>
        <p className="text-sm text-slate-400 mb-4">
          Ejecuta los 3 pasos: importar pedidos, importar stock MSI, enviar stock NEXO a Magento.
        </p>

        {result && (
          <div className="space-y-3">
            <div className="p-3 bg-slate-900/50 rounded-lg">
              <h4 className="text-sm font-medium text-white mb-1">Pedidos</h4>
              <p className="text-xs text-slate-400">
                Procesados: {result.pedidos?.procesados || 0} | Importados: {result.pedidos?.importados || 0} | Errores: {result.pedidos?.errores?.length || 0}
              </p>
            </div>
            <div className="p-3 bg-slate-900/50 rounded-lg">
              <h4 className="text-sm font-medium text-white mb-1">Stock desde Magento</h4>
              <p className="text-xs text-slate-400">
                Importados: {result.stockDesdeMagento?.importados || 0} | Errores: {result.stockDesdeMagento?.errores?.length || 0}
              </p>
            </div>
            <div className="p-3 bg-slate-900/50 rounded-lg">
              <h4 className="text-sm font-medium text-white mb-1">Stock hacia Magento</h4>
              <p className="text-xs text-slate-400">
                Actualizados: {result.stockHaciaMagento?.actualizados || 0} | Errores: {result.stockHaciaMagento?.errores?.length || 0}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB 5: WEBHOOKS
// ═══════════════════════════════════════════════════════════

function TabWebhooks({ conexionId }: { conexionId: string }) {
  const webhookUrl = `${window.location.origin}/api/magento/webhook/${conexionId}`;

  const copyUrl = () => {
    navigator.clipboard.writeText(webhookUrl);
    toast.success('URL copiada al portapapeles');
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-white mb-4">Configurar Webhooks en Magento</h3>
        <div className="space-y-4">
          <div className="p-4 bg-slate-900/50 rounded-lg">
            <h4 className="text-sm font-medium text-white mb-3">Pasos para configurar:</h4>
            <ol className="space-y-2 text-sm text-slate-300 list-decimal list-inside">
              <li>Ve a <strong>Magento Admin</strong> &gt; <strong>System</strong> &gt; <strong>Integrations</strong></li>
              <li>Crea una nueva integracion con permisos de <strong>Ventas</strong> y <strong>Catalogo</strong></li>
              <li>Instala un modulo de webhooks en Magento (ej: Mageplaza Webhook o similar)</li>
              <li>Configura la URL del webhook que aparece abajo</li>
              <li>Selecciona los eventos que quieres recibir</li>
            </ol>
          </div>

          <div>
            <label className="block text-sm text-slate-400 mb-2">URL del Webhook</label>
            <div className="flex gap-2">
              <input readOnly value={webhookUrl}
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm font-mono" />
              <button onClick={copyUrl}
                className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
                <Copy size={14} /> Copiar
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <h3 className="text-lg font-semibold text-white mb-4">Eventos soportados</h3>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700">
              <th className="text-left py-2">Evento Magento</th>
              <th className="text-left py-2">Descripcion</th>
              <th className="text-left py-2">Accion en NEXO</th>
            </tr>
          </thead>
          <tbody>
            {[
              { event: 'sales_order_save_after', desc: 'Actualizacion de pedido', action: 'Actualiza estado del pedido importado' },
              { event: 'catalog_product_save_after', desc: 'Actualizacion de producto', action: 'Notificacion al admin' },
              { event: 'customer_save_after', desc: 'Nuevo cliente', action: 'Notificacion al admin' },
            ].map((e, i) => (
              <tr key={i} className="border-b border-slate-700/50 text-white">
                <td className="py-2 font-mono text-xs text-orange-400">{e.event}</td>
                <td className="py-2 text-slate-300">{e.desc}</td>
                <td className="py-2 text-slate-400">{e.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
