import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import toast from 'react-hot-toast';
import {
  RefreshCw, Plus, Settings, Trash2, CheckCircle, XCircle,
  Eye, EyeOff, Copy, ShoppingCart, Package, ArrowUpDown, Webhook, X,
  ChevronDown, ChevronRight, FileText, Clock, Search, ExternalLink
} from 'lucide-react';

interface Tienda {
  id: string;
  nombre: string;
  plataforma: string;
  activa: boolean;
  url: string;
  ultimaSync: string | null;
  pedidosHoy: number;
  pendientes: number;
  tienesMSI?: boolean;
}

interface PedidoUnificado {
  id: string;
  numero: string;
  plataforma: string;
  estado: string;
  estadoNexo: string;
  clienteEmail: string | null;
  clienteNombre: string | null;
  totalImporte: number;
  moneda: string;
  fecha: string;
  pedidoNexoId: string | null;
  tiendaId: string;
}

function timeAgo(d: string | null): string {
  if (!d) return 'Nunca';
  const m = Math.floor((Date.now() - new Date(d).getTime()) / 60000);
  if (m < 1) return 'Ahora';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

const PLATAFORMA_CONFIG: Record<string, { color: string; bg: string; letter: string; label: string }> = {
  magento: { color: 'text-orange-400', bg: 'bg-orange-500/20', letter: 'M', label: 'Magento 2' },
  woocommerce: { color: 'text-purple-400', bg: 'bg-purple-500/20', letter: 'W', label: 'WooCommerce' },
  shopify: { color: 'text-green-400', bg: 'bg-green-500/20', letter: 'S', label: 'Shopify' },
  prestashop: { color: 'text-pink-400', bg: 'bg-pink-500/20', letter: 'P', label: 'PrestaShop' },
};

function PlatformIcon({ plataforma, size = 'md' }: { plataforma: string; size?: 'sm' | 'md' }) {
  const cfg = PLATAFORMA_CONFIG[plataforma] || PLATAFORMA_CONFIG.magento;
  const s = size === 'sm' ? 'w-6 h-6 text-xs' : 'w-10 h-10 text-lg';
  return (
    <div className={`${s} rounded-lg ${cfg.bg} flex items-center justify-center`}>
      <span className={`${cfg.color} font-bold`}>{cfg.letter}</span>
    </div>
  );
}

export default function EcommercePage() {
  const [tab, setTab] = useState<'tiendas' | 'pedidos' | 'stock' | 'msi' | 'webhooks'>('tiendas');
  const [tiendas, setTiendas] = useState<Tienda[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchTiendas = useCallback(async () => {
    try {
      const { data } = await api.get('/ecommerce/resumen');
      setTiendas(data.tiendas || []);
    } catch {}
  }, []);

  useEffect(() => { fetchTiendas(); }, []);

  const hasMSI = tiendas.some(t => t.plataforma === 'magento' && t.tienesMSI);

  const tabs = [
    { key: 'tiendas', label: 'Mis tiendas', icon: ShoppingCart },
    { key: 'pedidos', label: 'Pedidos', icon: FileText },
    { key: 'stock', label: 'Stock', icon: Package },
    ...(hasMSI ? [{ key: 'msi', label: 'Fuentes MSI', icon: ArrowUpDown }] : []),
    { key: 'webhooks', label: 'Webhooks', icon: Webhook },
  ] as const;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">eCommerce</h1>
          <p className="text-sm text-slate-400">Gestiona todas tus tiendas online desde NEXO</p>
        </div>
      </div>

      <div className="flex gap-1 bg-slate-800/50 rounded-lg p-1">
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <button key={t.key} onClick={() => setTab(t.key as any)}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                tab === t.key ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
              }`}>
              <Icon size={16} />{t.label}
            </button>
          );
        })}
      </div>

      {tab === 'tiendas' && <TabTiendas tiendas={tiendas} onRefresh={fetchTiendas} />}
      {tab === 'pedidos' && <TabPedidos tiendas={tiendas} />}
      {tab === 'stock' && <TabStock tiendas={tiendas} />}
      {tab === 'msi' && <TabMSI tiendas={tiendas} />}
      {tab === 'webhooks' && <TabWebhooks tiendas={tiendas} />}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB: MIS TIENDAS
// ═══════════════════════════════════════════════════════════

function TabTiendas({ tiendas, onRefresh }: { tiendas: Tienda[]; onRefresh: () => void }) {
  const [showModal, setShowModal] = useState(false);

  const handleSync = async (tienda: Tienda) => {
    toast.loading('Sincronizando...', { id: 'sync-t' });
    try {
      if (tienda.plataforma === 'magento') {
        await api.post(`/magento/sync/${tienda.id}/todo`);
      } else {
        await api.post(`/ecommerce/${tienda.plataforma}/${tienda.id}/sync-pedidos`);
        await api.post(`/ecommerce/${tienda.plataforma}/${tienda.id}/sync-stock`);
      }
      toast.success('Sync completada', { id: 'sync-t' });
      onRefresh();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error', { id: 'sync-t' });
    }
  };

  const handleDelete = async (tienda: Tienda) => {
    if (!confirm('Eliminar esta tienda y todos sus datos?')) return;
    try {
      if (tienda.plataforma === 'magento') {
        await api.delete(`/magento/conexiones/${tienda.id}`);
      } else {
        await api.delete(`/ecommerce/integraciones/${tienda.id}`);
      }
      toast.success('Tienda eliminada');
      onRefresh();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
          <Plus size={16} /> Conectar nueva tienda
        </button>
      </div>

      {tiendas.length === 0 ? (
        <div className="text-center py-16 bg-slate-800/50 rounded-xl border border-slate-700">
          <ShoppingCart size={48} className="mx-auto mb-4 text-slate-600" />
          <h3 className="text-lg font-semibold text-white mb-2">Sin tiendas conectadas</h3>
          <p className="text-slate-400 mb-4">Conecta tu primera tienda online para empezar</p>
          <button onClick={() => setShowModal(true)}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
            Conectar tienda
          </button>
        </div>
      ) : (
        <div className="grid gap-4">
          {tiendas.map(t => {
            const cfg = PLATAFORMA_CONFIG[t.plataforma] || PLATAFORMA_CONFIG.magento;
            return (
              <div key={`${t.plataforma}-${t.id}`} className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <PlatformIcon plataforma={t.plataforma} />
                    <div>
                      <h3 className="font-semibold text-white">{t.nombre}</h3>
                      <p className="text-sm text-slate-400">{t.url}</p>
                    </div>
                    <div className="flex gap-2 ml-4">
                      <span className={`px-2 py-0.5 text-xs rounded-full ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>
                      {t.tienesMSI && <span className="px-2 py-0.5 text-xs rounded-full bg-green-500/20 text-green-400">MSI</span>}
                      <span className={`px-2 py-0.5 text-xs rounded-full ${t.activa ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>
                        {t.activa ? 'Activa' : 'Pausada'}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 mr-2"><Clock size={12} className="inline mr-1" />{timeAgo(t.ultimaSync)}</span>
                    <button onClick={(e) => { e.stopPropagation(); handleSync(t); }} className="p-2 text-slate-400 hover:text-blue-400 hover:bg-slate-700 rounded-lg" title="Sync"><RefreshCw size={16} /></button>
                    <button onClick={(e) => { e.stopPropagation(); handleDelete(t); }} className="p-2 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded-lg" title="Eliminar"><Trash2 size={16} /></button>
                  </div>
                </div>
                <div className="mt-3 flex gap-4 text-xs text-slate-500">
                  <span>Pedidos hoy: <strong className="text-white">{t.pedidosHoy}</strong></span>
                  <span>Pendientes: <strong className={t.pendientes > 0 ? 'text-red-400' : 'text-green-400'}>{t.pendientes}</strong></span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showModal && <ModalNuevaTienda onClose={() => setShowModal(false)} onSaved={() => { setShowModal(false); onRefresh(); }} />}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// Modal Nueva Tienda
// ═══════════════════════════════════════════════════════════

function ModalNuevaTienda({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [step, setStep] = useState<'platform' | 'config'>('platform');
  const [plataforma, setPlataforma] = useState('');
  const [form, setForm] = useState({
    nombre: '', url: '', apiKey: '', apiSecret: '', storeCode: 'default',
    tienesMSI: true, syncPedidos: true, syncStock: true, intervalMinutos: 30
  });
  const [showKey, setShowKey] = useState(false);
  const [showSecret, setShowSecret] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const platforms = [
    { id: 'magento', label: 'Magento 2', desc: 'Tienda Magento con soporte MSI', color: 'border-orange-500/50 hover:border-orange-400' },
    { id: 'woocommerce', label: 'WooCommerce', desc: 'Plugin de WordPress para ecommerce', color: 'border-purple-500/50 hover:border-purple-400' },
    { id: 'shopify', label: 'Shopify', desc: 'Plataforma de comercio SaaS', color: 'border-green-500/50 hover:border-green-400' },
    { id: 'prestashop', label: 'PrestaShop', desc: 'Solucion ecommerce open source', color: 'border-pink-500/50 hover:border-pink-400' },
  ];

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      if (plataforma === 'magento') {
        const { data } = await api.post('/magento/conexiones/test', {
          url: form.url, usuario: form.apiKey, password: form.apiSecret, storeCode: form.storeCode
        });
        if (data.ok) {
          setForm(p => ({ ...p, apiKey: data.token }));
          setTestResult({ ok: true, msg: 'Token obtenido' });
        } else {
          setTestResult({ ok: false, msg: data.error });
        }
      } else if (plataforma === 'woocommerce') {
        const { data } = await api.post('/ecommerce/woocommerce/test', {
          url: form.url, apiKey: form.apiKey, apiSecret: form.apiSecret
        });
        setTestResult({ ok: data.ok, msg: data.ok ? `Conectado: ${data.storeName} (v${data.version})` : data.error });
      } else if (plataforma === 'shopify') {
        const { data } = await api.post('/ecommerce/shopify/test', {
          url: form.url, apiKey: form.apiKey
        });
        setTestResult({ ok: data.ok, msg: data.ok ? `Conectado: ${data.shopName}` : data.error });
      }
    } catch (e: any) {
      setTestResult({ ok: false, msg: e.response?.data?.error || e.message });
    }
    setTesting(false);
  };

  const handleSave = async () => {
    if (!form.nombre || !form.url || !form.apiKey) {
      toast.error('Completa los campos obligatorios'); return;
    }
    setSaving(true);
    try {
      if (plataforma === 'magento') {
        await api.post('/magento/conexiones', {
          nombre: form.nombre, url: form.url, adminToken: form.apiKey,
          storeCode: form.storeCode, tienesMSI: form.tienesMSI,
          syncPedidos: form.syncPedidos, syncStock: form.syncStock,
          intervalMinutos: form.intervalMinutos
        });
      } else {
        await api.post('/ecommerce/integraciones', {
          plataforma, nombre: form.nombre, url: form.url,
          apiKey: form.apiKey, apiSecret: form.apiSecret,
          syncPedidos: form.syncPedidos, syncStock: form.syncStock
        });
      }
      toast.success('Tienda conectada');
      onSaved();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-slate-700">
          <h2 className="text-lg font-semibold text-white">
            {step === 'platform' ? 'Elegir plataforma' : `Configurar ${PLATAFORMA_CONFIG[plataforma]?.label || plataforma}`}
          </h2>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X size={20} /></button>
        </div>

        {step === 'platform' ? (
          <div className="p-5">
            <div className="grid grid-cols-2 gap-4">
              {platforms.map(p => (
                <button key={p.id} onClick={() => { setPlataforma(p.id); setStep('config'); }}
                  className={`p-5 rounded-xl border-2 border-slate-700 ${p.color} bg-slate-800/50 text-left transition-all hover:bg-slate-700/50`}>
                  <PlatformIcon plataforma={p.id} />
                  <h3 className="font-semibold text-white mt-3">{p.label}</h3>
                  <p className="text-xs text-slate-400 mt-1">{p.desc}</p>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Nombre de la tienda</label>
                <input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))}
                  placeholder="Mi tienda" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">URL</label>
                <input value={form.url} onChange={e => setForm(p => ({ ...p, url: e.target.value }))}
                  placeholder={plataforma === 'shopify' ? 'mitienda.myshopify.com' : 'https://mitienda.com'}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
            </div>

            {plataforma === 'magento' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-slate-400 mb-1">Store Code</label>
                  <input value={form.storeCode} onChange={e => setForm(p => ({ ...p, storeCode: e.target.value }))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
                <label className="flex items-center gap-2 cursor-pointer self-end pb-2">
                  <input type="checkbox" checked={form.tienesMSI} onChange={e => setForm(p => ({ ...p, tienesMSI: e.target.checked }))} className="rounded border-slate-600" />
                  <span className="text-sm text-slate-300">Tiene MSI activado</span>
                </label>
              </div>
            )}

            <div>
              <label className="block text-sm text-slate-400 mb-1">
                {plataforma === 'magento' ? 'Admin Token' : plataforma === 'shopify' ? 'Access Token' : 'Consumer Key'}
              </label>
              <div className="relative">
                <input type={showKey ? 'text' : 'password'} value={form.apiKey} onChange={e => setForm(p => ({ ...p, apiKey: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 pr-10 text-white text-sm" />
                <button onClick={() => setShowKey(!showKey)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {(plataforma === 'woocommerce' || plataforma === 'magento') && (
              <div>
                <label className="block text-sm text-slate-400 mb-1">
                  {plataforma === 'magento' ? 'Password (para obtener token)' : 'Consumer Secret'}
                </label>
                <div className="relative">
                  <input type={showSecret ? 'text' : 'password'} value={form.apiSecret} onChange={e => setForm(p => ({ ...p, apiSecret: e.target.value }))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 pr-10 text-white text-sm" />
                  <button onClick={() => setShowSecret(!showSecret)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">
                    {showSecret ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            )}

            {plataforma === 'woocommerce' && (
              <p className="text-xs text-slate-500">Genera las claves en WooCommerce &gt; Ajustes &gt; Avanzado &gt; REST API</p>
            )}
            {plataforma === 'shopify' && (
              <p className="text-xs text-slate-500">Ve a Shopify Admin &gt; Configuracion &gt; Apps &gt; Desarrollar apps &gt; Crear app</p>
            )}

            <div className="flex gap-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.syncPedidos} onChange={e => setForm(p => ({ ...p, syncPedidos: e.target.checked }))} className="rounded border-slate-600" />
                <span className="text-sm text-slate-300">Sync pedidos</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.syncStock} onChange={e => setForm(p => ({ ...p, syncStock: e.target.checked }))} className="rounded border-slate-600" />
                <span className="text-sm text-slate-300">Sync stock</span>
              </label>
            </div>

            {testResult && (
              <div className={`flex items-center gap-2 p-3 rounded-lg ${testResult.ok ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
                {testResult.ok ? <CheckCircle size={16} /> : <XCircle size={16} />}
                <span className="text-sm">{testResult.msg}</span>
              </div>
            )}
          </div>
        )}

        {step === 'config' && (
          <div className="flex items-center justify-between p-5 border-t border-slate-700">
            <button onClick={() => setStep('platform')} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">Atras</button>
            <div className="flex gap-2">
              <button onClick={handleTest} disabled={testing}
                className="px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white rounded-lg text-sm">
                {testing ? 'Probando...' : 'Probar conexion'}
              </button>
              <button onClick={handleSave} disabled={saving}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
                {saving ? 'Guardando...' : 'Conectar tienda'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB: PEDIDOS UNIFICADOS
// ═══════════════════════════════════════════════════════════

function TabPedidos({ tiendas }: { tiendas: Tienda[] }) {
  const [pedidos, setPedidos] = useState<PedidoUnificado[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchPedidos = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/ecommerce/pedidos-recientes?limite=50');
      setPedidos(data);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { fetchPedidos(); }, []);

  const stats = {
    hoy: pedidos.filter(p => new Date(p.fecha).toDateString() === new Date().toDateString()).length,
    pendientes: pedidos.filter(p => p.estadoNexo === 'pendiente').length,
    conPedido: pedidos.filter(p => p.estadoNexo === 'con_pedido_nexo').length,
    errores: pedidos.filter(p => p.estadoNexo === 'error').length,
  };

  const handleSyncAll = async () => {
    toast.loading('Sincronizando todas las tiendas...', { id: 'sync-all' });
    for (const t of tiendas.filter(t => t.activa)) {
      try {
        if (t.plataforma === 'magento') {
          await api.post(`/magento/sync/${t.id}/pedidos`);
        } else {
          await api.post(`/ecommerce/${t.plataforma}/${t.id}/sync-pedidos`);
        }
      } catch {}
    }
    toast.success('Sync completada', { id: 'sync-all' });
    fetchPedidos();
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Pedidos hoy', value: stats.hoy, color: 'text-white' },
          { label: 'Pendientes importar', value: stats.pendientes, color: stats.pendientes > 0 ? 'text-red-400' : 'text-green-400' },
          { label: 'Importados hoy', value: stats.conPedido, color: 'text-green-400' },
          { label: 'Con error', value: stats.errores, color: 'text-red-400' },
        ].map((k, i) => (
          <div key={i} className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 text-center">
            <div className={`text-2xl font-bold ${k.color}`}>{k.value}</div>
            <div className="text-xs text-slate-400 mt-1">{k.label}</div>
          </div>
        ))}
      </div>

      <div className="flex justify-end">
        <button onClick={handleSyncAll}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
          <RefreshCw size={14} /> Sincronizar todas las tiendas
        </button>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700 bg-slate-800/80">
              <th className="text-left py-3 px-4">Plat.</th>
              <th className="text-left py-3 px-4"># Pedido</th>
              <th className="text-left py-3 px-4">Cliente</th>
              <th className="text-right py-3 px-4">Importe</th>
              <th className="text-left py-3 px-4">Fecha</th>
              <th className="text-left py-3 px-4">Estado</th>
              <th className="text-left py-3 px-4">NEXO</th>
            </tr>
          </thead>
          <tbody>
            {pedidos.map(p => (
              <tr key={`${p.plataforma}-${p.id}`} className="border-b border-slate-700/50 text-white hover:bg-slate-700/30">
                <td className="py-3 px-4"><PlatformIcon plataforma={p.plataforma} size="sm" /></td>
                <td className="py-3 px-4 font-mono text-xs">#{p.numero}</td>
                <td className="py-3 px-4">
                  <div className="text-sm">{p.clienteNombre || '---'}</div>
                  <div className="text-xs text-slate-400">{p.clienteEmail || ''}</div>
                </td>
                <td className="py-3 px-4 text-right font-medium">{p.totalImporte.toFixed(2)} {p.moneda}</td>
                <td className="py-3 px-4 text-xs text-slate-300">{new Date(p.fecha).toLocaleDateString('es-ES')}</td>
                <td className="py-3 px-4">
                  <span className="px-2 py-0.5 text-xs rounded-full bg-blue-500/20 text-blue-400">{p.estado}</span>
                </td>
                <td className="py-3 px-4">
                  <span className={`px-2 py-0.5 text-xs rounded-full ${
                    p.estadoNexo === 'con_pedido_nexo' ? 'bg-green-500/20 text-green-400' :
                    p.estadoNexo === 'error' ? 'bg-red-500/20 text-red-400' :
                    'bg-yellow-500/20 text-yellow-400'
                  }`}>
                    {p.estadoNexo === 'con_pedido_nexo' ? 'Con pedido' : p.estadoNexo === 'error' ? 'Error' : 'Pendiente'}
                  </span>
                </td>
              </tr>
            ))}
            {pedidos.length === 0 && (
              <tr><td colSpan={7} className="py-8 text-center text-slate-400">{loading ? 'Cargando...' : 'Sin pedidos'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB: STOCK
// ═══════════════════════════════════════════════════════════

function TabStock({ tiendas }: { tiendas: Tienda[] }) {
  const [syncing, setSyncing] = useState(false);

  const handleSyncStock = async () => {
    setSyncing(true);
    toast.loading('Sincronizando stock...', { id: 'sync-stock-all' });
    for (const t of tiendas.filter(t => t.activa)) {
      try {
        if (t.plataforma === 'magento') {
          await api.post(`/magento/sync/${t.id}/stock-a-magento`);
        } else {
          await api.post(`/ecommerce/${t.plataforma}/${t.id}/sync-stock`);
        }
      } catch {}
    }
    toast.success('Stock sincronizado', { id: 'sync-stock-all' });
    setSyncing(false);
  };

  return (
    <div className="space-y-6">
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Sincronizacion de stock</h3>
          <button onClick={handleSyncStock} disabled={syncing}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
            <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
            {syncing ? 'Sincronizando...' : 'Sync stock completo'}
          </button>
        </div>
        <p className="text-sm text-slate-400 mb-4">
          Envia el stock actual de NEXO a todas las tiendas conectadas. Los articulos se emparejan por referencia/SKU.
        </p>
        <div className="grid grid-cols-1 gap-3">
          {tiendas.filter(t => t.activa).map(t => {
            const cfg = PLATAFORMA_CONFIG[t.plataforma] || PLATAFORMA_CONFIG.magento;
            return (
              <div key={`${t.plataforma}-${t.id}`} className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
                <div className="flex items-center gap-3">
                  <PlatformIcon plataforma={t.plataforma} size="sm" />
                  <span className="text-sm text-white">{t.nombre}</span>
                  <span className={`px-2 py-0.5 text-xs rounded-full ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>
                </div>
                <button onClick={async () => {
                  toast.loading(`Sync stock ${t.nombre}...`, { id: `ss-${t.id}` });
                  try {
                    if (t.plataforma === 'magento') {
                      const { data } = await api.post(`/magento/sync/${t.id}/stock-a-magento`);
                      toast.success(`${data.actualizados} actualizados`, { id: `ss-${t.id}` });
                    } else {
                      const { data } = await api.post(`/ecommerce/${t.plataforma}/${t.id}/sync-stock`);
                      toast.success(`${data.actualizados} actualizados`, { id: `ss-${t.id}` });
                    }
                  } catch (e: any) {
                    toast.error(e.response?.data?.error || 'Error', { id: `ss-${t.id}` });
                  }
                }} className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs">
                  Sync esta tienda
                </button>
              </div>
            );
          })}
          {tiendas.filter(t => t.activa).length === 0 && (
            <p className="text-sm text-slate-400 text-center py-4">No hay tiendas activas</p>
          )}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB: MSI (Magento Only)
// ═══════════════════════════════════════════════════════════

function TabMSI({ tiendas }: { tiendas: Tienda[] }) {
  const magentoMSI = tiendas.filter(t => t.plataforma === 'magento' && t.tienesMSI);
  const [selectedId, setSelectedId] = useState(magentoMSI[0]?.id || '');
  const [sources, setSources] = useState<any[]>([]);
  const [loadingSources, setLoadingSources] = useState(false);

  const fetchSources = async () => {
    if (!selectedId) return;
    setLoadingSources(true);
    try {
      const { data } = await api.get(`/magento/${selectedId}/msi/sources`);
      setSources(data);
    } catch (e: any) {
      toast.error('Error cargando sources');
    }
    setLoadingSources(false);
  };

  useEffect(() => { if (selectedId) fetchSources(); }, [selectedId]);

  return (
    <div className="space-y-6">
      {magentoMSI.length > 1 && (
        <select value={selectedId} onChange={e => setSelectedId(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
          {magentoMSI.map(t => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
      )}

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Fuentes MSI (Sources)</h3>
          <button onClick={fetchSources} disabled={loadingSources}
            className="flex items-center gap-2 px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <RefreshCw size={14} className={loadingSources ? 'animate-spin' : ''} /> Recargar
          </button>
        </div>
        {sources.length > 0 ? (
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
                    {s.source_code === 'default' && <span className="px-1.5 py-0.5 text-[10px] rounded bg-blue-500/20 text-blue-400">DEFAULT</span>}
                  </td>
                  <td className="py-2 px-3">{s.name}</td>
                  <td className="py-2 px-3">{s.enabled ? <CheckCircle size={14} className="text-green-400" /> : <XCircle size={14} className="text-red-400" />}</td>
                  <td className="py-2 px-3">{s.country_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-slate-400 text-sm">{loadingSources ? 'Cargando...' : 'Pulsa Recargar para obtener sources de Magento'}</p>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// TAB: WEBHOOKS
// ═══════════════════════════════════════════════════════════

function TabWebhooks({ tiendas }: { tiendas: Tienda[] }) {
  const copyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    toast.success('URL copiada');
  };

  const sections = [
    {
      plataforma: 'magento',
      label: 'Magento 2',
      tiendas: tiendas.filter(t => t.plataforma === 'magento'),
      urlFn: (id: string) => `${window.location.origin}/api/magento/webhook/${id}`,
      instrucciones: 'System > Integrations > Webhooks. Configura la URL para los eventos sales_order_save_after y catalog_product_save_after.'
    },
    {
      plataforma: 'woocommerce',
      label: 'WooCommerce',
      tiendas: tiendas.filter(t => t.plataforma === 'woocommerce'),
      urlFn: (id: string) => `${window.location.origin}/api/ecommerce/webhook/woocommerce/${id}`,
      instrucciones: 'WooCommerce > Ajustes > Avanzado > Webhooks > Añadir webhook. Selecciona "Pedido actualizado" como tema.'
    },
    {
      plataforma: 'shopify',
      label: 'Shopify',
      tiendas: tiendas.filter(t => t.plataforma === 'shopify'),
      urlFn: (id: string) => `${window.location.origin}/api/ecommerce/webhook/shopify/${id}`,
      instrucciones: 'Shopify Admin > Configuracion > Notificaciones > Webhooks. Añade webhooks para "Creacion de pedido" y "Actualizacion de producto".'
    },
  ];

  return (
    <div className="space-y-4">
      {sections.map(sec => (
        <div key={sec.plataforma} className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
          <div className="flex items-center gap-3 p-4 border-b border-slate-700">
            <PlatformIcon plataforma={sec.plataforma} size="sm" />
            <h3 className="font-semibold text-white">{sec.label}</h3>
          </div>
          <div className="p-4 space-y-3">
            <p className="text-sm text-slate-400">{sec.instrucciones}</p>
            {sec.tiendas.length > 0 ? sec.tiendas.map(t => {
              const url = sec.urlFn(t.id);
              return (
                <div key={t.id} className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 w-32 truncate">{t.nombre}:</span>
                  <input readOnly value={url} className="flex-1 bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white font-mono" />
                  <button onClick={() => copyUrl(url)} className="p-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded text-xs"><Copy size={12} /></button>
                </div>
              );
            }) : (
              <p className="text-xs text-slate-500">No hay tiendas {sec.label} conectadas</p>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
