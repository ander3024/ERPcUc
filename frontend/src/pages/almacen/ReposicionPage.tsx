import { useState, useEffect } from 'react';
import { ShoppingCart, AlertTriangle, Package, RefreshCw, Filter, FileText, XCircle, Check } from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('accessToken') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

interface Sugerencia {
  articuloId: string;
  referencia: string;
  nombre: string;
  stockActual: number;
  stockMinimo: number;
  stockMaximo: number | null;
  cantidadSugerida: number;
  proveedorId: string | null;
  proveedorNombre: string | null;
  precioCoste: number;
  importeEstimado: number;
  familia: string | null;
  unidadMedida: string;
}

interface Proveedor { id: string; nombre: string }

export default function ReposicionPage() {
  const [sugerencias, setSugerencias] = useState<Sugerencia[]>([]);
  const [resumen, setResumen] = useState({ total: 0, sinStock: 0, bajoMinimo: 0, costeEstimado: 0 });
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<'bajo_minimo' | 'parcial' | 'todos'>('bajo_minimo');
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
  const [cantidades, setCantidades] = useState<Record<string, number>>({});
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [proveedorPedido, setProveedorPedido] = useState('');
  const [showGenerar, setShowGenerar] = useState(false);
  const [generando, setGenerando] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/almacen/reposicion/sugerencias`, { headers: headers() });
      const data = await res.json();
      setSugerencias(data.sugerencias || []);
      setResumen(data.resumen || { total: 0, sinStock: 0, bajoMinimo: 0, costeEstimado: 0 });
      const cants: Record<string, number> = {};
      (data.sugerencias || []).forEach((s: Sugerencia) => { cants[s.articuloId] = s.cantidadSugerida; });
      setCantidades(cants);
    } catch { toast.error('Error cargando sugerencias'); }
    setLoading(false);
  };

  const fetchProveedores = async () => {
    try {
      const res = await fetch(`${API}/compras/proveedores?limit=500`, { headers: headers() });
      const data = await res.json();
      setProveedores(Array.isArray(data) ? data : data.data || []);
    } catch { /* */ }
  };

  useEffect(() => { fetchData(); fetchProveedores(); }, []);

  const filtered = filtro === 'todos' ? sugerencias :
    filtro === 'parcial' ? sugerencias.filter(s => s.stockActual > 0) :
    sugerencias;

  const toggleSelect = (id: string) => {
    setSeleccionados(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    if (seleccionados.size === filtered.length) setSeleccionados(new Set());
    else setSeleccionados(new Set(filtered.map(a => a.articuloId)));
  };

  const updateCantidad = (id: string, val: number) => {
    setCantidades(prev => ({ ...prev, [id]: Math.max(1, val) }));
  };

  const selItems = filtered.filter(a => seleccionados.has(a.articuloId));
  const totalCoste = selItems.reduce((s, a) => s + (cantidades[a.articuloId] || a.cantidadSugerida) * a.precioCoste, 0);

  const proveedorAutoDetect = (): string | null => {
    const provs = new Set(selItems.map(i => i.proveedorId).filter(Boolean));
    return provs.size === 1 ? [...provs][0]! : null;
  };

  const handleGenerar = async () => {
    const prov = proveedorPedido || proveedorAutoDetect();
    if (!prov) { toast.error('Selecciona un proveedor'); return; }
    setGenerando(true);
    try {
      const items = selItems.map(s => ({ articuloId: s.articuloId, cantidad: cantidades[s.articuloId] || s.cantidadSugerida }));
      const res = await fetch(`${API}/almacen/reposicion/generar-pedido`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ items, proveedorId: prov }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(`Pedido ${data.numero} creado con ${data.lineas?.length || items.length} líneas`);
      setShowGenerar(false);
      setSeleccionados(new Set());
      fetchData();
    } catch (err: any) { toast.error(err.message || 'Error generando pedido'); }
    setGenerando(false);
  };

  const handleCheck = async () => {
    try {
      const res = await fetch(`${API}/almacen/reposicion/check`, { method: 'POST', headers: headers() });
      const data = await res.json();
      toast.success(`Check completado: ${data.alertas} alertas generadas`);
    } catch { toast.error('Error verificando stock'); }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3"><ShoppingCart size={24} /> Auto-Reposición</h1>
          <p className="text-slate-400 text-sm mt-1">Sugerencias automáticas y generación de pedidos de compra</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleCheck} className="flex items-center gap-2 px-4 py-2 border border-slate-700 text-slate-300 rounded-lg text-sm hover:bg-slate-800">
            <AlertTriangle size={14} /> Verificar stock
          </button>
          <button onClick={fetchData} className="flex items-center gap-2 px-4 py-2 border border-slate-700 text-slate-300 rounded-lg text-sm hover:bg-slate-800">
            <RefreshCw size={14} /> Actualizar
          </button>
          {seleccionados.size > 0 && (
            <button onClick={() => { setProveedorPedido(proveedorAutoDetect() || ''); setShowGenerar(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm hover:bg-emerald-500 font-medium">
              <FileText size={14} /> Generar pedido ({seleccionados.size})
            </button>
          )}
        </div>
      </div>

      {/* KPI */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Total bajo mínimo', value: resumen.total, icon: AlertTriangle, color: 'text-orange-400' },
          { label: 'Sin stock', value: resumen.sinStock, icon: XCircle, color: 'text-red-400' },
          { label: 'Bajo mínimo', value: resumen.bajoMinimo, icon: Package, color: 'text-yellow-400' },
          { label: 'Coste estimado', value: `${resumen.costeEstimado.toFixed(2)} €`, icon: ShoppingCart, color: 'text-emerald-400' },
        ].map(k => (
          <div key={k.label} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2">
              <k.icon size={16} className={k.color} />
              <span className="text-sm text-slate-400">{k.label}</span>
            </div>
            <p className={`text-2xl font-bold mt-1 ${k.color}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Filter size={14} className="text-slate-500" />
        {[
          { key: 'bajo_minimo' as const, label: 'Todos bajo mínimo' },
          { key: 'parcial' as const, label: 'Solo stock parcial' },
          { key: 'todos' as const, label: 'Todos' },
        ].map(f => (
          <button key={f.key} onClick={() => setFiltro(f.key)}
            className={clsx('px-3 py-1.5 rounded-lg text-sm transition-colors',
              filtro === f.key ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white')}>
            {f.label}
          </button>
        ))}
        {seleccionados.size > 0 && (
          <span className="ml-auto text-sm text-slate-400">
            {seleccionados.size} sel. · <span className="text-emerald-400 font-semibold">{totalCoste.toFixed(2)} €</span>
          </span>
        )}
      </div>

      {/* Table */}
      {loading ? (
        <div className="text-center py-12 text-slate-500">Cargando...</div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <Check size={48} className="mx-auto mb-4 opacity-30" />
          <p className="text-lg">Stock correcto</p>
          <p className="text-sm mt-1">No hay artículos que necesiten reposición</p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase tracking-wider">
                <th className="px-3 py-3">
                  <input type="checkbox" checked={seleccionados.size === filtered.length && filtered.length > 0} onChange={selectAll} className="rounded" />
                </th>
                <th className="text-left px-4 py-3 font-medium">Referencia</th>
                <th className="text-left px-4 py-3 font-medium">Artículo</th>
                <th className="text-left px-4 py-3 font-medium">Familia</th>
                <th className="text-center px-4 py-3 font-medium">Stock</th>
                <th className="text-center px-4 py-3 font-medium">Mín</th>
                <th className="text-center px-4 py-3 font-medium">Máx</th>
                <th className="text-center px-4 py-3 font-medium">Cantidad</th>
                <th className="text-left px-4 py-3 font-medium">Proveedor</th>
                <th className="text-right px-4 py-3 font-medium">Coste</th>
                <th className="text-right px-4 py-3 font-medium">Importe</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(s => {
                const pct = s.stockMinimo > 0 ? (s.stockActual / s.stockMinimo) * 100 : 100;
                const cant = cantidades[s.articuloId] || s.cantidadSugerida;
                return (
                  <tr key={s.articuloId} className={clsx('border-b border-slate-800/50 transition-colors',
                    seleccionados.has(s.articuloId) ? 'bg-blue-500/5' : 'hover:bg-slate-800/30')}>
                    <td className="px-3 py-2.5 text-center">
                      <input type="checkbox" checked={seleccionados.has(s.articuloId)} onChange={() => toggleSelect(s.articuloId)} className="rounded" />
                    </td>
                    <td className="px-4 py-2.5 font-mono text-blue-400 text-xs">{s.referencia}</td>
                    <td className="px-4 py-2.5 text-white">{s.nombre}</td>
                    <td className="px-4 py-2.5 text-slate-400 text-xs">{s.familia || '-'}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span className={clsx('font-semibold', pct <= 0 ? 'text-red-400' : pct <= 50 ? 'text-orange-400' : 'text-yellow-400')}>
                        {s.stockActual}
                      </span>
                      <span className="text-slate-600 text-xs ml-1">{s.unidadMedida}</span>
                    </td>
                    <td className="px-4 py-2.5 text-center text-slate-400">{s.stockMinimo}</td>
                    <td className="px-4 py-2.5 text-center text-slate-400">{s.stockMaximo ?? '-'}</td>
                    <td className="px-4 py-2.5 text-center">
                      <input type="number" min={1} value={cant}
                        onChange={e => updateCantidad(s.articuloId, parseInt(e.target.value) || 1)}
                        className="w-16 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-center text-emerald-400 font-bold text-sm" />
                    </td>
                    <td className="px-4 py-2.5 text-slate-300 text-xs">{s.proveedorNombre || '-'}</td>
                    <td className="px-4 py-2.5 text-right text-slate-300">{s.precioCoste.toFixed(2)} €</td>
                    <td className="px-4 py-2.5 text-right text-white font-medium">{(cant * s.precioCoste).toFixed(2)} €</td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t border-slate-700 bg-slate-800/50">
                <td colSpan={10} className="px-4 py-3 text-right text-slate-400 font-medium">Total seleccionados:</td>
                <td className="px-4 py-3 text-right text-emerald-400 font-bold">{totalCoste.toFixed(2)} €</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Modal Generar Pedido */}
      {showGenerar && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowGenerar(false)}>
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-lg" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2"><FileText size={20} /> Generar Pedido de Compra</h2>

            <div className="space-y-4">
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Proveedor</label>
                <select value={proveedorPedido} onChange={e => setProveedorPedido(e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white">
                  <option value="">— Seleccionar proveedor —</option>
                  {proveedores.map(p => (
                    <option key={p.id} value={p.id}>{p.nombre}</option>
                  ))}
                </select>
              </div>

              <div className="bg-slate-800/50 rounded-lg p-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Artículos</span>
                  <span className="text-white font-medium">{selItems.length}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Unidades totales</span>
                  <span className="text-white font-medium">{selItems.reduce((s, i) => s + (cantidades[i.articuloId] || i.cantidadSugerida), 0)}</span>
                </div>
                <div className="flex justify-between text-sm border-t border-slate-700 pt-2">
                  <span className="text-slate-400">Importe estimado</span>
                  <span className="text-emerald-400 font-bold">{totalCoste.toFixed(2)} €</span>
                </div>
              </div>

              <div className="max-h-40 overflow-y-auto text-xs text-slate-400 space-y-1">
                {selItems.map(s => (
                  <div key={s.articuloId} className="flex justify-between">
                    <span>{s.referencia} — {s.nombre}</span>
                    <span className="text-white">{cantidades[s.articuloId] || s.cantidadSugerida} x {s.precioCoste.toFixed(2)} €</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowGenerar(false)} className="px-4 py-2 border border-slate-700 text-slate-300 rounded-lg text-sm hover:bg-slate-800">Cancelar</button>
              <button onClick={handleGenerar} disabled={generando}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-sm hover:bg-emerald-500 font-medium disabled:opacity-50">
                {generando ? 'Generando...' : 'Crear pedido de compra'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
