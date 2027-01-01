import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { formatCurrency, formatDate } from '../../utils/format';
import {
  ArrowLeft, Edit2, Save, X, Package, TrendingUp, TrendingDown,
  AlertTriangle, Plus, Tag, BarChart3, ShoppingCart, Truck,
  Activity, Calendar, Users, Euro, Percent, RotateCcw, Clock,
  ChevronDown, ChevronUp, Filter
} from 'lucide-react';
import toast from 'react-hot-toast';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const token = localStorage.getItem('accessToken');

type TabKey = 'datos' | 'ventas' | 'stock' | 'compras' | 'movimientos';

export default function ArticuloDetallePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabKey>('datos');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [articulo, setArticulo] = useState<any>(null);
  const [form, setForm] = useState<any>({});
  const [analytics, setAnalytics] = useState<any>(null);
  const [movimientos, setMovimientos] = useState<any[]>([]);
  const [movPage, setMovPage] = useState(1);
  const [movTotal, setMovTotal] = useState(0);
  const [movTipo, setMovTipo] = useState('');
  const [showMovModal, setShowMovModal] = useState(false);
  const [movForm, setMovForm] = useState({ tipo: 'AJUSTE_POSITIVO', cantidad: '', concepto: '' });
  const [movSaving, setMovSaving] = useState(false);
  const [compras, setCompras] = useState<any[]>([]);

  const fetchArticulo = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/almacen/articulos/${id}`, { headers: authHeaders() });
      if (!res.ok) throw new Error();
      const data = await res.json();
      setArticulo(data);
      setForm(data);
    } catch {
      toast.error('Error cargando articulo');
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchAnalytics = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/almacen/articulos/${id}/analytics`, { headers: authHeaders() });
      if (res.ok) setAnalytics(await res.json());
    } catch { /* silent */ }
  }, [id]);

  const fetchMovimientos = useCallback(async (page = 1, tipo = '') => {
    try {
      const params = new URLSearchParams({ articuloId: id!, page: String(page), limit: '20' });
      if (tipo) params.set('tipo', tipo);
      const res = await apiFetch(`/api/almacen/movimientos?${params}`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setMovimientos(data.data || []);
        setMovTotal(data.total || 0);
      }
    } catch { /* silent */ }
  }, [id]);

  const fetchCompras = useCallback(async () => {
    try {
      const res = await apiFetch(`/api/almacen/movimientos?articuloId=${id}&tipo=ENTRADA_COMPRA&limit=50`, { headers: authHeaders() });
      if (res.ok) {
        const data = await res.json();
        setCompras(data.data || []);
      }
    } catch { /* silent */ }
  }, [id]);

  useEffect(() => {
    fetchArticulo();
    fetchAnalytics();
  }, [fetchArticulo, fetchAnalytics]);

  useEffect(() => {
    if (tab === 'movimientos' || tab === 'stock') fetchMovimientos(movPage, movTipo);
  }, [tab, movPage, movTipo, fetchMovimientos]);

  useEffect(() => {
    if (tab === 'compras') fetchCompras();
  }, [tab, fetchCompras]);

  const guardar = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(`/api/almacen/articulos/${id}`, {
        method: 'PUT', headers: authHeaders(),
        body: JSON.stringify({
          ...form,
          precioCoste: parseFloat(form.precioCoste) || 0,
          precioVenta: parseFloat(form.precioVenta) || 0,
          tipoIva: parseFloat(form.tipoIva) || 21,
          stockMinimo: parseFloat(form.stockMinimo) || 0,
        }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      const data = await res.json();
      setArticulo(data);
      setForm(data);
      setEditing(false);
      toast.success('Articulo actualizado');
    } catch (e: any) {
      toast.error(e.message || 'Error guardando');
    } finally {
      setSaving(false);
    }
  };

  const registrarMovimiento = async () => {
    if (!movForm.cantidad) return;
    setMovSaving(true);
    try {
      const res = await apiFetch('/api/almacen/ajuste-stock', {
        method: 'POST', headers: authHeaders(),
        body: JSON.stringify({
          articuloId: id,
          tipo: movForm.tipo,
          cantidad: parseFloat(movForm.cantidad),
          concepto: movForm.concepto || 'Ajuste manual',
        }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      toast.success('Movimiento registrado');
      setShowMovModal(false);
      setMovForm({ tipo: 'AJUSTE_POSITIVO', cantidad: '', concepto: '' });
      fetchArticulo();
      fetchAnalytics();
      fetchMovimientos(1, movTipo);
    } catch (e: any) {
      toast.error(e.message || 'Error registrando movimiento');
    } finally {
      setMovSaving(false);
    }
  };

  const imprimirEtiqueta = async () => {
    try {
      const res = await apiFetch('/api/articulos/etiquetas', {
        method: 'POST', headers: authHeaders(),
        body: JSON.stringify({
          articuloIds: [id], formato: 'grande', cantidad: 1,
          mostrarPrecio: true, mostrarReferencia: true, mostrarCodigoBarras: true,
        }),
      });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank');
    } catch {
      toast.error('Error generando etiqueta');
    }
  };

  const set = (k: string, v: any) => setForm((p: any) => ({ ...p, [k]: v }));

  if (loading) return (
    <div className="space-y-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-24 bg-slate-800 rounded-xl animate-pulse" />
      ))}
    </div>
  );
  if (!articulo) return <div className="text-slate-400 text-center py-16">Articulo no encontrado</div>;

  const stockBajo = articulo.controlStock && articulo.stockActual <= articulo.stockMinimo;
  const margen = analytics?.margen ?? (articulo.precioCoste > 0
    ? Math.round((articulo.precioVenta - articulo.precioCoste) / articulo.precioCoste * 10000) / 100
    : null);

  const tabs: { key: TabKey; label: string; icon: any }[] = [
    { key: 'datos', label: 'Datos', icon: Package },
    { key: 'ventas', label: 'Ventas', icon: BarChart3 },
    { key: 'stock', label: 'Stock', icon: Activity },
    { key: 'compras', label: 'Compras', icon: Truck },
    { key: 'movimientos', label: 'Movimientos', icon: RotateCcw },
  ];

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={() => navigate('/almacen')} className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors">
          <ArrowLeft size={18} />
        </button>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold text-white truncate">{articulo.nombre}</h1>
          <div className="flex items-center gap-2 mt-0.5">
            {articulo.referencia && <span className="text-slate-500 text-sm font-mono">{articulo.referencia}</span>}
            {articulo.codigoBarras && <span className="text-slate-600 text-xs">| {articulo.codigoBarras}</span>}
            {!articulo.activo && <span className="text-xs bg-red-500/20 text-red-400 px-2 py-0.5 rounded-full">Inactivo</span>}
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={imprimirEtiqueta}
            className="flex items-center gap-1.5 px-3 py-2 text-sm bg-purple-600/20 border border-purple-500/30 text-purple-400 hover:bg-purple-600/30 rounded-xl transition-colors">
            <Tag size={14} />Etiqueta
          </button>
          {articulo.controlStock && (
            <button onClick={() => setShowMovModal(true)}
              className="flex items-center gap-1.5 px-3 py-2 text-sm bg-green-600/20 border border-green-500/30 text-green-400 hover:bg-green-600/30 rounded-xl transition-colors">
              <Plus size={14} />Movimiento
            </button>
          )}
          {editing ? (
            <>
              <button onClick={() => { setEditing(false); setForm(articulo); }}
                className="flex items-center gap-1.5 px-3 py-2 text-sm text-slate-400 border border-slate-700 rounded-xl hover:border-slate-600">
                <X size={14} />Cancelar
              </button>
              <button onClick={guardar} disabled={saving}
                className="flex items-center gap-1.5 px-3 py-2 text-sm bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-colors disabled:opacity-50">
                <Save size={14} />{saving ? 'Guardando...' : 'Guardar'}
              </button>
            </>
          ) : (
            <button onClick={() => setEditing(true)}
              className="flex items-center gap-1.5 px-3 py-2 text-sm text-slate-400 border border-slate-700 rounded-xl hover:border-slate-600 hover:text-white transition-colors">
              <Edit2 size={14} />Editar
            </button>
          )}
        </div>
      </div>

      {/* KPI STRIP */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <KpiCard icon={Euro} label="Precio venta" value={formatCurrency(articulo.precioVenta)} color="text-white" />
        <KpiCard icon={ShoppingCart} label="Precio compra" value={formatCurrency(articulo.precioCoste)} color="text-slate-300" />
        <KpiCard icon={Percent} label="Margen" value={margen != null ? `${margen}%` : "--"} color={margen != null && margen > 20 ? 'text-green-400' : margen != null && margen > 0 ? 'text-amber-400' : 'text-red-400'} />
        <KpiCard icon={Package} label="Stock actual" value={articulo.controlStock ? String(articulo.stockActual) : 'N/A'}
          color={stockBajo ? 'text-amber-400' : 'text-green-400'} alert={stockBajo} />
        <KpiCard icon={RotateCcw} label="Rotacion" value={analytics?.rotacion != null ? String(analytics.rotacion) : '--'} color="text-blue-400" />
        <KpiCard icon={Clock} label="Dias stock" value={analytics?.diasStock != null ? `${analytics.diasStock}d` : '--'} color="text-cyan-400" />
      </div>

      {/* TABS */}
      <div className="flex gap-1 bg-slate-800/50 rounded-xl p-1 overflow-x-auto">
        {tabs.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap transition-colors ${
              tab === t.key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
            }`}>
            <t.icon size={14} />{t.label}
          </button>
        ))}
      </div>

      {/* TAB CONTENT */}
      {tab === 'datos' && <TabDatos articulo={articulo} form={form} set={set} editing={editing} />}
      {tab === 'ventas' && <TabVentas analytics={analytics} />}
      {tab === 'stock' && <TabStock articulo={articulo} movimientos={movimientos} analytics={analytics} />}
      {tab === 'compras' && <TabCompras analytics={analytics} compras={compras} />}
      {tab === 'movimientos' && (
        <TabMovimientos movimientos={movimientos} total={movTotal} page={movPage}
          setPage={setMovPage} tipo={movTipo} setTipo={setMovTipo} />
      )}

      {/* MODAL MOVIMIENTO */}
      {showMovModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between p-5 border-b border-slate-800">
              <h2 className="font-semibold text-white">Registrar movimiento</h2>
              <button onClick={() => setShowMovModal(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Tipo</label>
                <select value={movForm.tipo} onChange={e => setMovForm(p => ({ ...p, tipo: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
                  <option value="AJUSTE_POSITIVO">Ajuste positivo (+)</option>
                  <option value="AJUSTE_NEGATIVO">Ajuste negativo (-)</option>
                  <option value="ENTRADA_COMPRA">Entrada compra</option>
                  <option value="ENTRADA_DEVOLUCION">Devolucion</option>
                  <option value="INVENTARIO">Inventario</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Cantidad *</label>
                <input type="number" min="0" step="1" value={movForm.cantidad}
                  onChange={e => setMovForm(p => ({ ...p, cantidad: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Concepto</label>
                <input value={movForm.concepto} onChange={e => setMovForm(p => ({ ...p, concepto: e.target.value }))}
                  placeholder="Ej: Compra proveedor, inventario..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
            </div>
            <div className="flex gap-3 p-5 border-t border-slate-800">
              <button onClick={() => setShowMovModal(false)} className="flex-1 py-2.5 rounded-xl text-sm text-slate-400 border border-slate-700">Cancelar</button>
              <button onClick={registrarMovimiento} disabled={!movForm.cantidad || movSaving}
                className="flex-1 py-2.5 rounded-xl text-sm font-medium bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white transition-colors">
                {movSaving ? 'Guardando...' : 'Registrar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================ */
/* KPI Card                                     */
/* ============================================ */
function KpiCard({ icon: Icon, label, value, color, alert: warn }: {
  icon: any; label: string; value: string; color: string; alert?: boolean;
}) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
      <p className="text-xs text-slate-500 mb-1 flex items-center gap-1">
        {warn && <AlertTriangle size={11} className="text-amber-400" />}
        <Icon size={11} className="text-slate-600" />
        {label}
      </p>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

/* ============================================ */
/* Tab: Datos                                   */
/* ============================================ */
function TabDatos({ articulo, form, set, editing }: { articulo: any; form: any; set: (k: string, v: any) => void; editing: boolean }) {
  if (editing) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2"><Package size={15} className="text-blue-400" />Informacion general</h3>
          {[
            { k: 'nombre', label: 'Nombre *' },
            { k: 'referencia', label: 'Referencia' },
            { k: 'codigoBarras', label: 'Codigo de barras' },
            { k: 'descripcion', label: 'Descripcion' },
          ].map(f => (
            <div key={f.k}>
              <label className="block text-xs text-slate-500 mb-1">{f.label}</label>
              {f.k === 'descripcion' ? (
                <textarea value={form[f.k] || ''} onChange={e => set(f.k, e.target.value)} rows={3}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
              ) : (
                <input type="text" value={form[f.k] || ''} onChange={e => set(f.k, e.target.value)}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
              )}
            </div>
          ))}
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2"><Euro size={15} className="text-green-400" />Precios y stock</h3>
          {[
            { k: 'precioVenta', label: 'Precio venta', type: 'number' },
            { k: 'precioCoste', label: 'Precio compra', type: 'number' },
          ].map(f => (
            <div key={f.k}>
              <label className="block text-xs text-slate-500 mb-1">{f.label}</label>
              <input type={f.type} value={form[f.k] ?? ''} onChange={e => set(f.k, e.target.value)}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
            </div>
          ))}
          <div>
            <label className="block text-xs text-slate-500 mb-1">IVA (%)</label>
            <select value={form.tipoIva ?? 21} onChange={e => set('tipoIva', e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
              <option value={21}>21%</option><option value={10}>10%</option><option value={4}>4%</option><option value={0}>0%</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Stock minimo</label>
            <input type="number" value={form.stockMinimo ?? ''} onChange={e => set('stockMinimo', e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div>
            <label className="block text-xs text-slate-500 mb-1">Unidad de medida</label>
            <input type="text" value={form.unidadMedida || ''} onChange={e => set('unidadMedida', e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
          </div>
          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { k: 'seVende', label: 'Se vende' },
              { k: 'seCompra', label: 'Se compra' },
              { k: 'controlStock', label: 'Control stock' },
              { k: 'activo', label: 'Activo' },
            ].map(f => (
              <label key={f.k} className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                <input type="checkbox" checked={form[f.k] ?? false} onChange={e => set(f.k, e.target.checked)}
                  className="rounded bg-slate-700 border-slate-600 text-blue-500 focus:ring-blue-500" />
                {f.label}
              </label>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const infoRows = [
    { label: 'Referencia', value: articulo.referencia },
    { label: 'Codigo barras', value: articulo.codigoBarras },
    { label: 'IVA', value: articulo.tipoIva != null ? `${articulo.tipoIva}%` : null },
    { label: 'Unidad', value: articulo.unidadMedida },
    { label: 'Familia', value: articulo.familia?.nombre },
    { label: 'Stock minimo', value: articulo.controlStock ? String(articulo.stockMinimo) : null },
    { label: 'Stock maximo', value: articulo.stockMaximo != null ? String(articulo.stockMaximo) : null },
    { label: 'Se vende', value: articulo.seVende ? 'Si' : 'No' },
    { label: 'Se compra', value: articulo.seCompra ? 'Si' : 'No' },
    { label: 'Control stock', value: articulo.controlStock ? 'Si' : 'No' },
  ].filter(r => r.value != null);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
          <Package size={15} className="text-blue-400" />Datos del articulo
        </h3>
        <div className="space-y-2.5">
          {infoRows.map(({ label, value }) => (
            <div key={label} className="flex justify-between items-center py-1.5 border-b border-slate-800/50 last:border-0">
              <span className="text-xs text-slate-500">{label}</span>
              <span className="text-sm text-white">{value}</span>
            </div>
          ))}
        </div>
        {articulo.descripcion && (
          <div className="mt-4 pt-3 border-t border-slate-800">
            <p className="text-xs text-slate-500 mb-1">Descripcion</p>
            <p className="text-sm text-slate-300">{articulo.descripcion}</p>
          </div>
        )}
        {articulo.observaciones && (
          <div className="mt-3 pt-3 border-t border-slate-800">
            <p className="text-xs text-slate-500 mb-1">Observaciones</p>
            <p className="text-sm text-slate-400">{articulo.observaciones}</p>
          </div>
        )}
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
          <Activity size={15} className="text-green-400" />Lotes activos
        </h3>
        {(articulo.lotes || []).length === 0 ? (
          <p className="text-sm text-slate-600 text-center py-8">Sin lotes activos</p>
        ) : (
          <div className="space-y-2">
            {(articulo.lotes || []).map((l: any) => (
              <div key={l.id} className="flex justify-between items-center p-3 bg-slate-800/50 rounded-lg">
                <div>
                  <p className="text-sm text-white font-medium">{l.codigo || l.numeroLote}</p>
                  {l.fechaCaducidad && <p className="text-xs text-slate-500">Cad: {formatDate(l.fechaCaducidad)}</p>}
                </div>
                <span className="text-sm font-semibold text-green-400">{l.cantidad} uds</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================ */
/* Tab: Ventas                                  */
/* ============================================ */
function TabVentas({ analytics }: { analytics: any }) {
  if (!analytics) return <div className="text-slate-500 text-center py-10">Cargando datos de ventas...</div>;

  const ventas = analytics.ventas12Meses || [];
  const maxIngresos = Math.max(...ventas.map((v: any) => v.ingresos), 1);

  return (
    <div className="space-y-4">
      {/* Sales chart */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
          <BarChart3 size={15} className="text-blue-400" />Ventas ultimos 12 meses
        </h3>
        <div className="flex items-end gap-1 h-48">
          {ventas.map((v: any, i: number) => {
            const pct = maxIngresos > 0 ? (v.ingresos / maxIngresos) * 100 : 0;
            return (
              <div key={i} className="flex-1 flex flex-col items-center gap-1 group relative">
                <div className="absolute bottom-full mb-2 hidden group-hover:block z-10 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-xs shadow-xl whitespace-nowrap">
                  <p className="text-white font-medium">{v.mesNombre} {v.anyo}</p>
                  <p className="text-slate-400">{v.cantidad} uds</p>
                  <p className="text-green-400">{new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(v.ingresos)}</p>
                </div>
                <div className="w-full rounded-t-sm transition-all duration-300"
                  style={{ height: `${Math.max(pct, 2)}%`, backgroundColor: v.ingresos > 0 ? '#3b82f6' : '#334155' }} />
                <span className="text-[10px] text-slate-500">{v.mesNombre}</span>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between mt-3 pt-3 border-t border-slate-800">
          <span className="text-xs text-slate-500">Total 12 meses: {analytics.unidadesVendidas12m || 0} uds</span>
          <span className="text-xs text-green-400 font-medium">
            {new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(
              ventas.reduce((s: number, v: any) => s + v.ingresos, 0)
            )}
          </span>
        </div>
      </div>

      {/* Top buyers */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
            <Users size={15} className="text-amber-400" />Top compradores
          </h3>
        </div>
        {(analytics.topClientes || []).length === 0 ? (
          <p className="text-sm text-slate-600 text-center py-8">Sin datos de clientes</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="text-xs text-slate-500 border-b border-slate-800">
                <th className="text-left px-4 py-2.5 font-medium">Cliente</th>
                <th className="text-right px-4 py-2.5 font-medium">Cantidad</th>
                <th className="text-right px-4 py-2.5 font-medium">Facturado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {(analytics.topClientes || []).map((c: any, i: number) => (
                <tr key={c.clienteId} className="hover:bg-slate-800/30">
                  <td className="px-4 py-3 text-sm text-white">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-blue-500/20 text-blue-400 text-[10px] font-bold mr-2">{i + 1}</span>
                    {c.nombre}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-300 text-right">{c.cantidad}</td>
                  <td className="px-4 py-3 text-sm text-green-400 text-right font-medium">
                    {new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(c.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Last sale info */}
      {analytics.ultimaVenta && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <h3 className="text-xs text-slate-500 mb-2">Ultima venta</h3>
          <div className="flex items-center gap-4 flex-wrap">
            <div>
              <p className="text-sm text-white">{analytics.ultimaVenta.cliente}</p>
              <p className="text-xs text-slate-500">{analytics.ultimaVenta.factura}</p>
            </div>
            <div className="text-right ml-auto">
              <p className="text-sm text-green-400 font-medium">
                {new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(analytics.ultimaVenta.precio)} x {analytics.ultimaVenta.cantidad}
              </p>
              <p className="text-xs text-slate-500">{formatDate(analytics.ultimaVenta.fecha)}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================ */
/* Tab: Stock                                   */
/* ============================================ */
function TabStock({ articulo, movimientos, analytics }: { articulo: any; movimientos: any[]; analytics: any }) {
  const stockPct = articulo.stockMaximo && articulo.stockMaximo > 0
    ? Math.min(100, (articulo.stockActual / articulo.stockMaximo) * 100)
    : null;
  const stockBajo = articulo.controlStock && articulo.stockActual <= articulo.stockMinimo;

  return (
    <div className="space-y-4">
      {/* Stock level indicator */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-300 mb-4 flex items-center gap-2">
          <Package size={15} className="text-blue-400" />Nivel de stock
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
          <div>
            <p className="text-xs text-slate-500">Stock actual</p>
            <p className={`text-2xl font-bold ${stockBajo ? 'text-amber-400' : 'text-green-400'}`}>
              {articulo.stockActual} <span className="text-sm text-slate-500">{articulo.unidadMedida}</span>
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Stock minimo</p>
            <p className="text-lg font-semibold text-slate-300">{articulo.stockMinimo}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Stock maximo</p>
            <p className="text-lg font-semibold text-slate-300">{articulo.stockMaximo ?? '--'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Reservado</p>
            <p className="text-lg font-semibold text-slate-300">{articulo.stockReservado || 0}</p>
          </div>
        </div>
        {stockPct != null && (
          <div>
            <div className="flex justify-between text-xs text-slate-500 mb-1">
              <span>0</span>
              <span>{articulo.stockMaximo}</span>
            </div>
            <div className="w-full h-3 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${stockPct}%`,
                  backgroundColor: stockPct < 25 ? '#ef4444' : stockPct < 50 ? '#f59e0b' : '#22c55e',
                }} />
            </div>
            {articulo.stockMinimo > 0 && (
              <div className="relative h-2">
                <div className="absolute w-0.5 h-2 bg-amber-400"
                  style={{ left: `${Math.min(100, (articulo.stockMinimo / articulo.stockMaximo) * 100)}%` }} />
              </div>
            )}
          </div>
        )}
        {stockBajo && (
          <div className="mt-3 flex items-center gap-2 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
            <AlertTriangle size={14} className="text-amber-400" />
            <span className="text-sm text-amber-400">Stock por debajo del minimo ({articulo.stockMinimo})</span>
          </div>
        )}
        {analytics && (
          <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-slate-800">
            <div>
              <p className="text-xs text-slate-500">Rotacion (12m)</p>
              <p className="text-lg font-semibold text-blue-400">{analytics.rotacion ?? '--'}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Dias de stock estimados</p>
              <p className="text-lg font-semibold text-cyan-400">{analytics.diasStock != null ? `${analytics.diasStock} dias` : '--'}</p>
            </div>
          </div>
        )}
      </div>

      {/* Recent movements */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-slate-300">Ultimos movimientos</h3>
        </div>
        <div className="divide-y divide-slate-800/50 max-h-96 overflow-y-auto">
          {movimientos.length === 0 ? (
            <div className="py-10 text-center text-slate-600 text-sm">Sin movimientos registrados</div>
          ) : movimientos.slice(0, 10).map((m: any) => {
            const esEntrada = m.cantidad > 0;
            return (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${esEntrada ? 'bg-green-500/10' : 'bg-red-500/10'}`}>
                  {esEntrada ? <TrendingUp size={14} className="text-green-400" /> : <TrendingDown size={14} className="text-red-400" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-white">{m.concepto || m.tipo}</p>
                  <p className="text-xs text-slate-500">{formatDate(m.createdAt)}</p>
                </div>
                <div className="text-right">
                  <span className={`text-sm font-semibold ${esEntrada ? 'text-green-400' : 'text-red-400'}`}>
                    {esEntrada ? '+' : ''}{m.cantidad}
                  </span>
                  <p className="text-xs text-slate-500">{m.cantidadDespues ?? '--'}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================ */
/* Tab: Compras                                 */
/* ============================================ */
function TabCompras({ analytics, compras }: { analytics: any; compras: any[] }) {
  return (
    <div className="space-y-4">
      {/* Last purchase info */}
      {analytics?.ultimaCompra && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-300 mb-3 flex items-center gap-2">
            <Truck size={15} className="text-purple-400" />Ultima compra
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <p className="text-xs text-slate-500">Proveedor</p>
              <p className="text-sm text-white font-medium">{analytics.ultimaCompra.proveedor}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Factura</p>
              <p className="text-sm text-slate-300">{analytics.ultimaCompra.factura}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Precio unitario</p>
              <p className="text-sm text-green-400 font-medium">
                {new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(analytics.ultimaCompra.precio)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Fecha</p>
              <p className="text-sm text-slate-300">{formatDate(analytics.ultimaCompra.fecha)}</p>
            </div>
          </div>
        </div>
      )}

      {/* Purchase movements */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
            <ShoppingCart size={15} className="text-blue-400" />Historial de compras (movimientos)
          </h3>
        </div>
        {compras.length === 0 ? (
          <p className="text-sm text-slate-600 text-center py-10">Sin movimientos de compra registrados</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="text-xs text-slate-500 border-b border-slate-800">
                <th className="text-left px-4 py-2.5 font-medium">Fecha</th>
                <th className="text-left px-4 py-2.5 font-medium">Concepto</th>
                <th className="text-right px-4 py-2.5 font-medium">Cantidad</th>
                <th className="text-right px-4 py-2.5 font-medium">Stock despues</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {compras.map((c: any) => (
                <tr key={c.id} className="hover:bg-slate-800/30">
                  <td className="px-4 py-3 text-sm text-slate-300">{formatDate(c.createdAt)}</td>
                  <td className="px-4 py-3 text-sm text-white">{c.concepto || c.tipo}</td>
                  <td className="px-4 py-3 text-sm text-green-400 text-right font-medium">+{Math.abs(c.cantidad)}</td>
                  <td className="px-4 py-3 text-sm text-slate-400 text-right">{c.cantidadDespues ?? '--'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ============================================ */
/* Tab: Movimientos                             */
/* ============================================ */
function TabMovimientos({ movimientos, total, page, setPage, tipo, setTipo }: {
  movimientos: any[]; total: number; page: number; setPage: (p: number) => void; tipo: string; setTipo: (t: string) => void;
}) {
  const totalPages = Math.ceil(total / 20);

  const tipoLabel = (t: string) => {
    const map: Record<string, string> = {
      AJUSTE_POSITIVO: 'Ajuste +',
      AJUSTE_NEGATIVO: 'Ajuste -',
      ENTRADA_COMPRA: 'Entrada compra',
      SALIDA_VENTA: 'Salida venta',
      ENTRADA_DEVOLUCION: 'Devolucion',
      INVENTARIO: 'Inventario',
      TRASPASO_ENTRADA: 'Traspaso entrada',
      TRASPASO_SALIDA: 'Traspaso salida',
    };
    return map[t] || t;
  };

  return (
    <div className="space-y-4">
      {/* Filter bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-slate-500" />
          <select value={tipo} onChange={e => { setTipo(e.target.value); setPage(1); }}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
            <option value="">Todos los tipos</option>
            <option value="AJUSTE_POSITIVO">Ajuste positivo</option>
            <option value="AJUSTE_NEGATIVO">Ajuste negativo</option>
            <option value="ENTRADA_COMPRA">Entrada compra</option>
            <option value="SALIDA_VENTA">Salida venta</option>
            <option value="INVENTARIO">Inventario</option>
            <option value="ENTRADA_DEVOLUCION">Devolucion</option>
          </select>
        </div>
        <span className="text-xs text-slate-500 ml-auto">{total} movimientos</span>
      </div>

      {/* Movements table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        {movimientos.length === 0 ? (
          <p className="text-sm text-slate-600 text-center py-10">Sin movimientos</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-xs text-slate-500 border-b border-slate-800">
                  <th className="text-left px-4 py-2.5 font-medium">Fecha</th>
                  <th className="text-left px-4 py-2.5 font-medium">Tipo</th>
                  <th className="text-left px-4 py-2.5 font-medium">Concepto</th>
                  <th className="text-right px-4 py-2.5 font-medium">Cantidad</th>
                  <th className="text-right px-4 py-2.5 font-medium">Antes</th>
                  <th className="text-right px-4 py-2.5 font-medium">Despues</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/50">
                {movimientos.map((m: any) => {
                  const esEntrada = m.cantidad > 0;
                  return (
                    <tr key={m.id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 text-sm text-slate-300 whitespace-nowrap">{formatDate(m.createdAt)}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                          esEntrada ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'
                        }`}>
                          {esEntrada ? <ChevronUp size={10} /> : <ChevronDown size={10} />}
                          {tipoLabel(m.tipo)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-white max-w-xs truncate">{m.concepto || '--'}</td>
                      <td className={`px-4 py-3 text-sm font-semibold text-right ${esEntrada ? 'text-green-400' : 'text-red-400'}`}>
                        {esEntrada ? '+' : ''}{m.cantidad}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500 text-right">{m.cantidadAntes ?? '--'}</td>
                      <td className="px-4 py-3 text-sm text-slate-300 text-right">{m.cantidadDespues ?? '--'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-slate-500">Pagina {page} de {totalPages}</p>
          <div className="flex gap-2">
            <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page <= 1}
              className="px-3 py-1.5 text-sm text-slate-400 border border-slate-700 rounded-lg hover:border-slate-600 disabled:opacity-30">
              Anterior
            </button>
            <button onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page >= totalPages}
              className="px-3 py-1.5 text-sm text-slate-400 border border-slate-700 rounded-lg hover:border-slate-600 disabled:opacity-30">
              Siguiente
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
