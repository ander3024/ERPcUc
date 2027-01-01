import { useState, useEffect } from 'react';
import {
  Globe, Plus, Trash2, Play, Copy, Check, X, Save, Eye, EyeOff,
  Zap, Code2, BookOpen, Shield, RefreshCw, ChevronDown, ChevronRight,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const H = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const METHOD_BADGE: Record<string, string> = {
  GET: 'bg-green-500/20 text-green-400 border-green-500/30',
  POST: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  PUT: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  DELETE: 'bg-red-500/20 text-red-400 border-red-500/30',
  PATCH: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
};

const API_ENDPOINTS = [
  {
    modulo: 'Autenticación', endpoints: [
      { method: 'POST', path: '/auth/login', desc: 'Iniciar sesión (devuelve accessToken y refreshToken)' },
      { method: 'POST', path: '/auth/refresh', desc: 'Renovar token de acceso' },
      { method: 'POST', path: '/auth/logout', desc: 'Cerrar sesión' },
    ],
  },
  {
    modulo: 'Clientes', endpoints: [
      { method: 'GET', path: '/clientes', desc: 'Listar clientes (soporta ?q=busqueda&page=1&limit=25)' },
      { method: 'GET', path: '/clientes/:id', desc: 'Detalle de un cliente' },
      { method: 'POST', path: '/clientes', desc: 'Crear cliente' },
      { method: 'PUT', path: '/clientes/:id', desc: 'Actualizar cliente' },
      { method: 'DELETE', path: '/clientes/:id', desc: 'Eliminar cliente' },
    ],
  },
  {
    modulo: 'Artículos', endpoints: [
      { method: 'GET', path: '/articulos', desc: 'Listar artículos con filtros' },
      { method: 'GET', path: '/articulos/:id', desc: 'Detalle de un artículo' },
      { method: 'POST', path: '/articulos', desc: 'Crear artículo' },
      { method: 'PUT', path: '/articulos/:id', desc: 'Actualizar artículo' },
      { method: 'DELETE', path: '/articulos/:id', desc: 'Eliminar artículo' },
    ],
  },
  {
    modulo: 'Facturas de venta', endpoints: [
      { method: 'GET', path: '/ventas/facturas', desc: 'Listar facturas de venta' },
      { method: 'GET', path: '/ventas/facturas/:id', desc: 'Detalle de factura con líneas' },
      { method: 'POST', path: '/ventas/facturas', desc: 'Crear factura' },
      { method: 'PUT', path: '/ventas/facturas/:id', desc: 'Actualizar factura' },
      { method: 'DELETE', path: '/ventas/facturas/:id', desc: 'Eliminar factura (solo borradores)' },
    ],
  },
  {
    modulo: 'Presupuestos', endpoints: [
      { method: 'GET', path: '/ventas/presupuestos', desc: 'Listar presupuestos' },
      { method: 'POST', path: '/ventas/presupuestos', desc: 'Crear presupuesto' },
      { method: 'PUT', path: '/ventas/presupuestos/:id', desc: 'Actualizar presupuesto' },
      { method: 'POST', path: '/ventas/presupuestos/:id/convertir', desc: 'Convertir a pedido/factura' },
    ],
  },
  {
    modulo: 'Pedidos de venta', endpoints: [
      { method: 'GET', path: '/ventas/pedidos', desc: 'Listar pedidos' },
      { method: 'POST', path: '/ventas/pedidos', desc: 'Crear pedido' },
      { method: 'PUT', path: '/ventas/pedidos/:id', desc: 'Actualizar pedido' },
    ],
  },
  {
    modulo: 'Albaranes', endpoints: [
      { method: 'GET', path: '/ventas/albaranes', desc: 'Listar albaranes de venta' },
      { method: 'POST', path: '/ventas/albaranes', desc: 'Crear albarán' },
    ],
  },
  {
    modulo: 'Cobros', endpoints: [
      { method: 'GET', path: '/ventas/cobros', desc: 'Listar cobros' },
      { method: 'POST', path: '/ventas/cobros', desc: 'Registrar cobro' },
    ],
  },
  {
    modulo: 'Compras', endpoints: [
      { method: 'GET', path: '/compras/proveedores', desc: 'Listar proveedores' },
      { method: 'GET', path: '/compras/pedidos', desc: 'Listar pedidos de compra' },
      { method: 'GET', path: '/compras/facturas', desc: 'Listar facturas de compra' },
      { method: 'POST', path: '/compras/facturas', desc: 'Crear factura de compra' },
    ],
  },
  {
    modulo: 'Almacén', endpoints: [
      { method: 'GET', path: '/almacen/stock', desc: 'Consultar stock de artículos' },
      { method: 'POST', path: '/almacen/movimiento', desc: 'Registrar movimiento de stock' },
    ],
  },
  {
    modulo: 'Dashboard', endpoints: [
      { method: 'GET', path: '/dashboard/kpis', desc: 'KPIs principales (ventas, cobros, clientes)' },
      { method: 'GET', path: '/dashboard/top-clientes', desc: 'Top 10 clientes por facturación' },
      { method: 'GET', path: '/dashboard/alertas', desc: 'Alertas activas (stock, vencidas, entregas)' },
      { method: 'GET', path: '/dashboard/rentabilidad', desc: 'Rentabilidad y márgenes' },
    ],
  },
  {
    modulo: 'Contabilidad', endpoints: [
      { method: 'GET', path: '/contabilidad/pgc/arbol', desc: 'Plan General Contable en árbol' },
      { method: 'GET', path: '/contabilidad/asientos', desc: 'Listar asientos contables' },
      { method: 'GET', path: '/contabilidad/libro-iva', desc: 'Libro de IVA por ejercicio' },
    ],
  },
  {
    modulo: 'Webhooks', endpoints: [
      { method: 'GET', path: '/webhooks', desc: 'Listar webhooks configurados' },
      { method: 'POST', path: '/webhooks', desc: 'Crear webhook' },
      { method: 'PUT', path: '/webhooks/:id', desc: 'Actualizar webhook' },
      { method: 'DELETE', path: '/webhooks/:id', desc: 'Eliminar webhook' },
      { method: 'POST', path: '/webhooks/:id/test', desc: 'Enviar test al webhook' },
      { method: 'GET', path: '/webhooks/eventos', desc: 'Eventos disponibles' },
    ],
  },
  {
    modulo: 'Email', endpoints: [
      { method: 'POST', path: '/email-sender/enviar-factura', desc: 'Enviar factura por email al cliente' },
      { method: 'POST', path: '/email-sender/enviar-presupuesto', desc: 'Enviar presupuesto por email' },
      { method: 'POST', path: '/email-sender/recordatorio-cobro', desc: 'Enviar recordatorio de pago' },
      { method: 'POST', path: '/email-sender/enviar-masivo', desc: 'Envío masivo (max 50)' },
      { method: 'GET', path: '/email-sender/historial', desc: 'Historial de emails enviados' },
    ],
  },
  {
    modulo: 'Búsqueda', endpoints: [
      { method: 'GET', path: '/search?q=texto', desc: 'Búsqueda global (clientes, artículos, facturas, etc.)' },
    ],
  },
];

type Tab = 'docs' | 'webhooks';

export default function APIPage() {
  const [tab, setTab] = useState<Tab>('docs');
  const [webhooks, setWebhooks] = useState<any[]>([]);
  const [eventos, setEventos] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ nombre: '', url: '', eventos: [] as string[] });
  const [logs, setLogs] = useState<any[]>([]);
  const [logWebhookId, setLogWebhookId] = useState<string | null>(null);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set(API_ENDPOINTS.map(e => e.modulo)));
  const [copiedText, setCopiedText] = useState('');

  useEffect(() => {
    if (tab === 'webhooks') {
      loadWebhooks();
      loadEventos();
    }
  }, [tab]);

  const loadWebhooks = () => apiFetch(`${API}/webhooks`, { headers: H() }).then(r => r.json()).then(setWebhooks).catch(() => {});
  const loadEventos = () => apiFetch(`${API}/webhooks/eventos`, { headers: H() }).then(r => r.json()).then(setEventos).catch(() => {});

  const createWebhook = async () => {
    if (!form.nombre || !form.url || !form.eventos.length) { toast.error('Completa todos los campos'); return; }
    const res = await apiFetch(`${API}/webhooks`, { method: 'POST', headers: H(), body: JSON.stringify(form) });
    if (res.ok) { toast.success('Webhook creado'); setShowModal(false); setForm({ nombre: '', url: '', eventos: [] }); loadWebhooks(); }
    else toast.error('Error creando webhook');
  };

  const deleteWebhook = async (id: string) => {
    await apiFetch(`${API}/webhooks/${id}`, { method: 'DELETE', headers: H() });
    toast.success('Webhook eliminado');
    loadWebhooks();
  };

  const testWebhook = async (id: string) => {
    const res = await apiFetch(`${API}/webhooks/${id}/test`, { method: 'POST', headers: H() });
    if (res.ok) toast.success('Test enviado');
    else toast.error('Error enviando test');
  };

  const toggleWebhook = async (id: string, activo: boolean) => {
    await apiFetch(`${API}/webhooks/${id}`, { method: 'PUT', headers: H(), body: JSON.stringify({ activo: !activo }) });
    loadWebhooks();
  };

  const loadLogs = async (id: string) => {
    setLogWebhookId(id);
    const res = await apiFetch(`${API}/webhooks/${id}/logs`, { headers: H() });
    setLogs(await res.json());
  };

  const copyText = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(''), 2000);
  };

  const toggleModule = (mod: string) => {
    setExpandedModules(prev => {
      const next = new Set(prev);
      if (next.has(mod)) next.delete(mod); else next.add(mod);
      return next;
    });
  };

  const tabs: { id: Tab; label: string; icon: any }[] = [
    { id: 'docs', label: 'Documentación API', icon: BookOpen },
    { id: 'webhooks', label: 'Webhooks', icon: Zap },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">API y Webhooks</h1>
          <p className="text-sm text-slate-400 mt-1">Documentación de la API REST e integración mediante webhooks</p>
        </div>
        <div className="flex items-center gap-2">
          <Globe size={20} className="text-blue-400" />
          <span className="text-sm text-slate-400">v2.0</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-900 p-1 rounded-lg border border-slate-800 w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`flex items-center gap-2 px-4 py-2 text-sm rounded-md transition-colors ${tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'docs' && (
        <div className="space-y-4">
          {/* Auth section */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Shield size={16} className="text-blue-400" />
              <h2 className="text-base font-semibold text-white">Autenticación</h2>
            </div>
            <p className="text-sm text-slate-400 mb-4">
              Todas las rutas protegidas requieren un header <code className="bg-slate-800 px-1.5 py-0.5 rounded text-blue-300 text-xs">Authorization: Bearer &lt;token&gt;</code>.
              Obtén el token mediante <code className="bg-slate-800 px-1.5 py-0.5 rounded text-blue-300 text-xs">POST /api/auth/login</code>.
            </p>
            <div className="bg-slate-950 rounded-lg p-4 text-sm font-mono">
              <div className="text-slate-500 mb-1"># Ejemplo: obtener token</div>
              <div className="text-green-400">curl -X POST {window.location.origin}/api/auth/login \</div>
              <div className="text-slate-300 pl-4">-H "Content-Type: application/json" \</div>
              <div className="text-slate-300 pl-4">-d '{`{"email":"tu@email.com","password":"xxx"}`}'</div>
            </div>
          </div>

          {/* Endpoints */}
          {API_ENDPOINTS.map(group => (
            <div key={group.modulo} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
              <button onClick={() => toggleModule(group.modulo)}
                className="w-full flex items-center justify-between px-5 py-3 hover:bg-slate-800/50 transition-colors">
                <div className="flex items-center gap-2">
                  <Code2 size={14} className="text-slate-500" />
                  <span className="text-sm font-semibold text-white">{group.modulo}</span>
                  <span className="text-xs text-slate-600 bg-slate-800 px-2 py-0.5 rounded-full">{group.endpoints.length}</span>
                </div>
                {expandedModules.has(group.modulo) ? <ChevronDown size={14} className="text-slate-500" /> : <ChevronRight size={14} className="text-slate-500" />}
              </button>
              {expandedModules.has(group.modulo) && (
                <div className="border-t border-slate-800 divide-y divide-slate-800/50">
                  {group.endpoints.map((ep, i) => (
                    <div key={i} className="flex items-center gap-3 px-5 py-2.5 hover:bg-slate-800/30 transition-colors group">
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded border ${METHOD_BADGE[ep.method]}`}>
                        {ep.method}
                      </span>
                      <code className="text-sm text-slate-300 font-mono flex-1">{ep.path}</code>
                      <span className="text-xs text-slate-500 hidden lg:block max-w-[300px] truncate">{ep.desc}</span>
                      <button onClick={() => copyText(`${window.location.origin}/api${ep.path}`)}
                        className="p-1 text-slate-600 hover:text-slate-300 opacity-0 group-hover:opacity-100 transition-all">
                        {copiedText === `${window.location.origin}/api${ep.path}` ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}

          {/* Code examples */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <h2 className="text-base font-semibold text-white mb-4">Ejemplos de código</h2>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wide mb-2">JavaScript / Node.js</p>
                <pre className="bg-slate-950 rounded-lg p-4 text-sm font-mono text-slate-300 overflow-x-auto">
{`const res = await apiFetch('${window.location.origin}/api/clientes', {
  headers: { 'Authorization': 'Bearer ' + token }
});
const clientes = await res.json();`}
                </pre>
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wide mb-2">Python</p>
                <pre className="bg-slate-950 rounded-lg p-4 text-sm font-mono text-slate-300 overflow-x-auto">
{`import requests

headers = {"Authorization": f"Bearer {token}"}
clientes = requests.get("${window.location.origin}/api/clientes", headers=headers).json()`}
                </pre>
              </div>
              <div>
                <p className="text-xs text-slate-500 font-medium uppercase tracking-wide mb-2">cURL</p>
                <pre className="bg-slate-950 rounded-lg p-4 text-sm font-mono text-slate-300 overflow-x-auto">
{`curl -s ${window.location.origin}/api/dashboard/kpis \\
  -H "Authorization: Bearer $TOKEN"`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'webhooks' && (
        <div className="space-y-4">
          <div className="flex justify-between items-center">
            <p className="text-sm text-slate-400">Recibe notificaciones en tiempo real cuando ocurren eventos en tu ERP</p>
            <button onClick={() => setShowModal(true)}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg transition-colors">
              <Plus size={14} /> Nuevo webhook
            </button>
          </div>

          {/* Webhooks list */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500 border-b border-slate-800">
                  <th className="px-4 py-3 font-medium">Nombre</th>
                  <th className="px-4 py-3 font-medium">URL</th>
                  <th className="px-4 py-3 font-medium">Eventos</th>
                  <th className="px-4 py-3 font-medium">Estado</th>
                  <th className="px-4 py-3 font-medium">Último envío</th>
                  <th className="px-4 py-3 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {webhooks.map((wh: any) => (
                  <tr key={wh.id} className="hover:bg-slate-800/50 transition-colors">
                    <td className="px-4 py-3 text-white font-medium">{wh.nombre}</td>
                    <td className="px-4 py-3 text-slate-400 font-mono text-xs max-w-[200px] truncate">{wh.url}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 flex-wrap">
                        {(wh.eventos || []).slice(0, 3).map((e: string) => (
                          <span key={e} className="text-[10px] bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded">{e}</span>
                        ))}
                        {(wh.eventos || []).length > 3 && <span className="text-[10px] text-slate-500">+{wh.eventos.length - 3}</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <button onClick={() => toggleWebhook(wh.id, wh.activo)}
                        className={`text-xs px-2 py-1 rounded-full font-medium ${wh.activo ? 'bg-green-500/10 text-green-400' : 'bg-slate-500/10 text-slate-400'}`}>
                        {wh.activo ? 'Activo' : 'Inactivo'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {wh.ultimoEnvio ? new Date(wh.ultimoEnvio).toLocaleString('es-ES') : 'Nunca'}
                      {wh.ultimoEstado && <div className={`text-[10px] ${wh.ultimoEstado === 'OK' ? 'text-green-400' : 'text-red-400'}`}>{wh.ultimoEstado}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1 justify-end">
                        <button onClick={() => testWebhook(wh.id)} className="p-1.5 text-slate-500 hover:text-blue-400 rounded transition-colors" title="Test"><Play size={13} /></button>
                        <button onClick={() => loadLogs(wh.id)} className="p-1.5 text-slate-500 hover:text-slate-300 rounded transition-colors" title="Logs"><Eye size={13} /></button>
                        <button onClick={() => deleteWebhook(wh.id)} className="p-1.5 text-slate-500 hover:text-red-400 rounded transition-colors" title="Eliminar"><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {webhooks.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-600">No hay webhooks configurados</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Logs panel */}
          {logWebhookId && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white">Delivery logs</h3>
                <div className="flex gap-2">
                  <button onClick={() => loadLogs(logWebhookId)} className="p-1 text-slate-500 hover:text-white"><RefreshCw size={13} /></button>
                  <button onClick={() => { setLogWebhookId(null); setLogs([]); }} className="p-1 text-slate-500 hover:text-white"><X size={13} /></button>
                </div>
              </div>
              <div className="space-y-1 max-h-[300px] overflow-y-auto">
                {logs.map((log: any) => (
                  <div key={log.id} className="flex items-center gap-3 px-3 py-2 rounded-lg bg-slate-800/50 text-xs">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${log.exitoso ? 'bg-green-400' : 'bg-red-400'}`} />
                    <span className="text-slate-400 w-28 shrink-0">{new Date(log.createdAt).toLocaleString('es-ES')}</span>
                    <span className="text-blue-400 w-36 shrink-0">{log.evento}</span>
                    <span className="text-slate-300">{log.statusCode || '—'}</span>
                    {!log.exitoso && <span className="text-red-400 truncate">{log.respuesta}</span>}
                  </div>
                ))}
                {logs.length === 0 && <p className="text-sm text-slate-600 text-center py-4">Sin logs</p>}
              </div>
            </div>
          )}

          {/* Events reference */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-3">Eventos disponibles</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {eventos.map((ev: any) => (
                <div key={ev.id} className="flex items-start gap-3 p-3 bg-slate-800/50 rounded-lg">
                  <Zap size={14} className="text-yellow-400 shrink-0 mt-0.5" />
                  <div>
                    <code className="text-xs text-blue-300 font-mono">{ev.id}</code>
                    <p className="text-xs text-slate-400 mt-0.5">{ev.descripcion}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create webhook modal */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative w-full max-w-lg mx-4 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/50">
              <span className="text-sm font-semibold text-white">Nuevo Webhook</span>
              <button onClick={() => setShowModal(false)} className="p-1 text-slate-500 hover:text-white"><X size={14} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Nombre</label>
                <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                  placeholder="Mi integración" />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">URL del endpoint</label>
                <input value={form.url} onChange={e => setForm(f => ({ ...f, url: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                  placeholder="https://mi-servidor.com/webhook" />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-2">Eventos</label>
                <div className="grid grid-cols-2 gap-2">
                  {eventos.map((ev: any) => (
                    <label key={ev.id} className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={form.eventos.includes(ev.id)}
                        onChange={e => {
                          if (e.target.checked) setForm(f => ({ ...f, eventos: [...f.eventos, ev.id] }));
                          else setForm(f => ({ ...f, eventos: f.eventos.filter(x => x !== ev.id) }));
                        }}
                        className="rounded bg-slate-800 border-slate-600" />
                      {ev.nombre}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-700/50 flex justify-end gap-2">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white">Cancelar</button>
              <button onClick={createWebhook} className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 flex items-center gap-2">
                <Save size={14} /> Crear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
