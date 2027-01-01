import { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import {
  PieChart, Pie, Cell, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';
import {
  Plus, CheckCircle, XCircle, Download, Filter, Search,
  TrendingUp, AlertTriangle, Receipt, Wallet, X
} from 'lucide-react';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';

const CATEGORIAS = ['MATERIAL', 'SERVICIO', 'VIAJE', 'ALOJAMIENTO', 'COMIDA', 'TRANSPORTE', 'TELEFONIA', 'SOFTWARE', 'OTRO'];
const CAT_COLORS: Record<string, string> = {
  MATERIAL: '#6366f1', SERVICIO: '#8b5cf6', VIAJE: '#06b6d4', ALOJAMIENTO: '#f59e0b',
  COMIDA: '#ef4444', TRANSPORTE: '#10b981', TELEFONIA: '#3b82f6', SOFTWARE: '#ec4899', OTRO: '#6b7280',
};
const CAT_BG: Record<string, string> = {
  MATERIAL: 'bg-indigo-900/40 text-indigo-400', SERVICIO: 'bg-purple-900/40 text-purple-400',
  VIAJE: 'bg-cyan-900/40 text-cyan-400', ALOJAMIENTO: 'bg-amber-900/40 text-amber-400',
  COMIDA: 'bg-red-900/40 text-red-400', TRANSPORTE: 'bg-emerald-900/40 text-emerald-400',
  TELEFONIA: 'bg-blue-900/40 text-blue-400', SOFTWARE: 'bg-pink-900/40 text-pink-400',
  OTRO: 'bg-gray-700 text-gray-300',
};
const ESTADO_BG: Record<string, string> = {
  PENDIENTE: 'bg-yellow-900/40 text-yellow-400', APROBADO: 'bg-emerald-900/40 text-emerald-400',
  RECHAZADO: 'bg-red-900/40 text-red-400', PAGADO: 'bg-blue-900/40 text-blue-400',
  CONTABILIZADO: 'bg-purple-900/40 text-purple-400',
};
const CHART_COLORS = ['#6366f1', '#8b5cf6', '#06b6d4', '#f59e0b', '#ef4444', '#10b981', '#3b82f6', '#ec4899', '#6b7280'];

export default function GastosGestionPage() {
  const [tab, setTab] = useState<'lista' | 'resumen' | 'presupuestos'>('lista');
  const [gastos, setGastos] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [resumen, setResumen] = useState<any>(null);
  const [presupuestos, setPresupuestos] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [showPresModal, setShowPresModal] = useState(false);
  const [proveedores, setProveedores] = useState<any[]>([]);

  const [filtros, setFiltros] = useState({ estado: '', categoria: '', desde: '', hasta: '', q: '' });
  const [form, setForm] = useState({
    fecha: new Date().toISOString().slice(0, 10), concepto: '', categoria: 'OTRO',
    baseImponible: '', tipoIva: '21', proveedorId: '', formaPago: '', notas: '', deducible: true,
  });
  const [presForm, setPresForm] = useState({ nombre: '', periodo: '', categoria: 'OTRO', importe: '', alerta: '80' });

  const fetchGastos = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { page, limit: 25 };
      if (filtros.estado) params.estado = filtros.estado;
      if (filtros.categoria) params.categoria = filtros.categoria;
      if (filtros.desde) params.desde = filtros.desde;
      if (filtros.hasta) params.hasta = filtros.hasta;
      if (filtros.q) params.q = filtros.q;
      const { data } = await api.get('/gastos-gestion', { params });
      setGastos(data.data || []);
      setTotal(data.total || 0);
    } catch { /* ignore */ } finally { setLoading(false); }
  }, [page, filtros]);

  const fetchResumen = async () => {
    try { const { data } = await api.get('/gastos-gestion/resumen'); setResumen(data); } catch { /* ignore */ }
  };

  const fetchPresupuestos = async () => {
    try { const { data } = await api.get('/gastos-gestion/presupuestos/estado'); setPresupuestos(data); } catch { /* ignore */ }
  };

  const fetchProveedores = async () => {
    try { const { data } = await api.get('/compras/proveedores', { params: { limit: 500 } }); setProveedores(data.data || data || []); } catch { /* ignore */ }
  };

  useEffect(() => { fetchGastos(); }, [fetchGastos]);
  useEffect(() => { fetchResumen(); fetchPresupuestos(); fetchProveedores(); }, []);

  const crearGasto = async () => {
    try {
      await api.post('/gastos-gestion', { ...form, baseImponible: parseFloat(form.baseImponible) || 0, tipoIva: parseFloat(form.tipoIva) || 21 });
      toast.success('Gasto creado');
      setShowModal(false);
      setForm({ fecha: new Date().toISOString().slice(0, 10), concepto: '', categoria: 'OTRO', baseImponible: '', tipoIva: '21', proveedorId: '', formaPago: '', notas: '', deducible: true });
      fetchGastos(); fetchResumen(); fetchPresupuestos();
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const aprobar = async (id: string) => {
    try { await api.post(`/gastos-gestion/${id}/aprobar`); toast.success('Aprobado'); fetchGastos(); fetchResumen(); } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const rechazar = async (id: string) => {
    const motivo = prompt('Motivo del rechazo:');
    if (!motivo) return;
    try { await api.post(`/gastos-gestion/${id}/rechazar`, { motivo }); toast.success('Rechazado'); fetchGastos(); } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const crearPresupuesto = async () => {
    try {
      await api.post('/gastos-gestion/presupuestos', { ...presForm, importe: parseFloat(presForm.importe) || 0, alerta: parseFloat(presForm.alerta) || 80 });
      toast.success('Presupuesto creado');
      setShowPresModal(false);
      setPresForm({ nombre: '', periodo: '', categoria: 'OTRO', importe: '', alerta: '80' });
      fetchPresupuestos();
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const eliminarPresupuesto = async (id: string) => {
    if (!confirm('¿Eliminar presupuesto?')) return;
    try { await api.delete(`/gastos-gestion/presupuestos/${id}`); toast.success('Eliminado'); fetchPresupuestos(); } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const exportCSV = () => {
    const rows = [['Número', 'Fecha', 'Concepto', 'Categoría', 'Proveedor', 'Base', 'IVA', 'Total', 'Estado']];
    gastos.forEach(g => rows.push([g.numero, fmtDate(g.fecha), g.concepto, g.categoria, g.proveedor?.nombre || '', g.baseImponible, g.totalIva, g.total, g.estado]));
    const csv = rows.map(r => r.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'gastos.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const pages = Math.ceil(total / 25);

  return (
    <div className="flex flex-col h-full">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 pb-0">
        <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
          <div className="flex items-center gap-2 mb-1">
            <Receipt className="w-4 h-4 text-indigo-400" />
            <p className="text-slate-400 text-xs">Total gastos mes</p>
          </div>
          <p className="text-white text-lg font-bold">{fmt(resumen?.totalMes || 0)}</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle className="w-4 h-4 text-yellow-400" />
            <p className="text-slate-400 text-xs">Pendientes aprobación</p>
          </div>
          <p className="text-yellow-400 text-lg font-bold">{resumen?.pendientes || 0}</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
          <div className="flex items-center gap-2 mb-1">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <p className="text-slate-400 text-xs">Deducibles mes</p>
          </div>
          <p className="text-emerald-400 text-lg font-bold">{fmt(resumen?.deduciblesMes || 0)}</p>
        </div>
        <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
          <div className="flex items-center gap-2 mb-1">
            <Wallet className="w-4 h-4 text-blue-400" />
            <p className="text-slate-400 text-xs">Presupuesto restante</p>
          </div>
          <p className="text-blue-400 text-lg font-bold">{fmt(resumen?.presupuestoRestante || 0)}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 p-4 pb-2">
        <div className="flex gap-1 bg-slate-800 rounded-lg p-1">
          {(['lista', 'resumen', 'presupuestos'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors capitalize ${tab === t ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              {t === 'lista' ? 'Lista Gastos' : t === 'resumen' ? 'Resumen / Analytics' : 'Presupuestos'}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        {tab === 'lista' && (
          <>
            <button onClick={exportCSV} className="flex items-center gap-1.5 bg-slate-700 hover:bg-slate-600 text-white px-3 py-1.5 rounded-lg text-sm transition-colors">
              <Download className="w-4 h-4" />CSV
            </button>
            <button onClick={() => setShowModal(true)} className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" />Nuevo gasto
            </button>
          </>
        )}
        {tab === 'presupuestos' && (
          <button onClick={() => setShowPresModal(true)} className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-colors">
            <Plus className="w-4 h-4" />Nuevo presupuesto
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto px-4 pb-4">
        {tab === 'lista' && (
          <div className="space-y-3">
            {/* Filters */}
            <div className="flex flex-wrap gap-2 items-center">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input placeholder="Buscar por concepto o número..." value={filtros.q}
                  onChange={e => { setFiltros({ ...filtros, q: e.target.value }); setPage(1); }}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-3 py-1.5 text-white text-sm" />
              </div>
              <select value={filtros.estado} onChange={e => { setFiltros({ ...filtros, estado: e.target.value }); setPage(1); }}
                className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white text-sm">
                <option value="">Todos los estados</option>
                {['PENDIENTE', 'APROBADO', 'RECHAZADO', 'PAGADO', 'CONTABILIZADO'].map(e => <option key={e} value={e}>{e}</option>)}
              </select>
              <select value={filtros.categoria} onChange={e => { setFiltros({ ...filtros, categoria: e.target.value }); setPage(1); }}
                className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white text-sm">
                <option value="">Todas las categorías</option>
                {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
              <input type="date" value={filtros.desde} onChange={e => { setFiltros({ ...filtros, desde: e.target.value }); setPage(1); }}
                className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-sm" />
              <input type="date" value={filtros.hasta} onChange={e => { setFiltros({ ...filtros, hasta: e.target.value }); setPage(1); }}
                className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-white text-sm" />
              {(filtros.estado || filtros.categoria || filtros.desde || filtros.hasta || filtros.q) && (
                <button onClick={() => { setFiltros({ estado: '', categoria: '', desde: '', hasta: '', q: '' }); setPage(1); }}
                  className="text-slate-400 hover:text-white text-sm flex items-center gap-1"><Filter className="w-3.5 h-3.5" />Limpiar</button>
              )}
            </div>

            {/* Table */}
            <div className="bg-slate-800 rounded-xl border border-slate-700 overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-slate-900/50">
                  <tr className="text-slate-400 text-xs">
                    <th className="text-left px-4 py-3 font-medium">Número</th>
                    <th className="text-left px-4 py-3 font-medium">Fecha</th>
                    <th className="text-left px-4 py-3 font-medium">Concepto</th>
                    <th className="text-left px-4 py-3 font-medium">Categoría</th>
                    <th className="text-left px-4 py-3 font-medium">Proveedor</th>
                    <th className="text-right px-4 py-3 font-medium">Base</th>
                    <th className="text-right px-4 py-3 font-medium">Total</th>
                    <th className="text-center px-4 py-3 font-medium">Estado</th>
                    <th className="text-center px-4 py-3 font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {gastos.map(g => (
                    <tr key={g.id} className="border-t border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                      <td className="px-4 py-2.5 font-mono text-slate-300 text-xs">{g.numero}</td>
                      <td className="px-4 py-2.5 text-slate-400">{fmtDate(g.fecha)}</td>
                      <td className="px-4 py-2.5 text-white max-w-[200px] truncate">{g.concepto}</td>
                      <td className="px-4 py-2.5">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${CAT_BG[g.categoria] || CAT_BG.OTRO}`}>{g.categoria}</span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-400">{g.proveedor?.nombre || '-'}</td>
                      <td className="px-4 py-2.5 text-right text-slate-300">{fmt(g.baseImponible)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-white">{fmt(g.total)}</td>
                      <td className="px-4 py-2.5 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ESTADO_BG[g.estado] || 'bg-slate-700 text-slate-300'}`}>{g.estado}</span>
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          {g.estado === 'PENDIENTE' && (
                            <>
                              <button onClick={() => aprobar(g.id)} title="Aprobar" className="p-1 hover:bg-emerald-900/30 rounded"><CheckCircle className="w-4 h-4 text-emerald-400" /></button>
                              <button onClick={() => rechazar(g.id)} title="Rechazar" className="p-1 hover:bg-red-900/30 rounded"><XCircle className="w-4 h-4 text-red-400" /></button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {gastos.length === 0 && <tr><td colSpan={9} className="px-4 py-8 text-center text-slate-500">{loading ? 'Cargando...' : 'Sin gastos'}</td></tr>}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {pages > 1 && (
              <div className="flex items-center justify-between text-sm text-slate-400">
                <span>{total} gastos totales</span>
                <div className="flex gap-1">
                  {Array.from({ length: Math.min(pages, 10) }, (_, i) => (
                    <button key={i} onClick={() => setPage(i + 1)}
                      className={`px-3 py-1 rounded ${page === i + 1 ? 'bg-indigo-600 text-white' : 'bg-slate-800 hover:bg-slate-700'}`}>{i + 1}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'resumen' && resumen && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Pie: Por categoría */}
              <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
                <h3 className="text-white font-medium mb-3">Gastos por categoría (mes actual)</h3>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={(resumen.porCategoria || []).filter((c: any) => c.total > 0)}
                      dataKey="total" nameKey="categoria" cx="50%" cy="50%" outerRadius={100} label={({ categoria, percent }: any) => `${categoria} ${(percent * 100).toFixed(0)}%`}>
                      {(resumen.porCategoria || []).filter((c: any) => c.total > 0).map((_: any, i: number) => (
                        <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => fmt(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Area: Evolución mensual */}
              <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
                <h3 className="text-white font-medium mb-3">Evolución mensual</h3>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={resumen.porMes || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="mes" stroke="#94a3b8" tick={{ fontSize: 12 }} />
                    <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                    <Tooltip formatter={(v: number) => fmt(v)} />
                    <Area type="monotone" dataKey="total" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} name="Total" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Bar: Categorías detalle */}
            <div className="bg-slate-800 rounded-xl border border-slate-700 p-4">
              <h3 className="text-white font-medium mb-3">Desglose por categoría (mes actual)</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={(resumen.porCategoria || []).filter((c: any) => c.total > 0)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="categoria" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                  <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Legend />
                  <Bar dataKey="total" name="Total" radius={[4, 4, 0, 0]}>
                    {(resumen.porCategoria || []).filter((c: any) => c.total > 0).map((_: any, i: number) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {tab === 'presupuestos' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {presupuestos.map((p: any) => {
              const pct = Math.min(p.porcentaje || 0, 100);
              const isOver = pct >= (p.alerta || 80);
              const isMax = pct >= 100;
              return (
                <div key={p.id} className={`bg-slate-800 rounded-xl border p-4 ${isMax ? 'border-red-500/50' : isOver ? 'border-yellow-500/50' : 'border-slate-700'}`}>
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h4 className="text-white font-medium">{p.nombre}</h4>
                      <p className="text-slate-400 text-xs">{p.periodo} &middot; {p.categoria}</p>
                    </div>
                    {isOver && <AlertTriangle className={`w-5 h-5 ${isMax ? 'text-red-400' : 'text-yellow-400'}`} />}
                  </div>
                  <div className="mt-3">
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-400">Gastado</span>
                      <span className={`font-medium ${isMax ? 'text-red-400' : isOver ? 'text-yellow-400' : 'text-white'}`}>{fmt(p.gastado)}</span>
                    </div>
                    <div className="w-full bg-slate-700 rounded-full h-2.5 mb-1">
                      <div className={`h-2.5 rounded-full transition-all ${isMax ? 'bg-red-500' : isOver ? 'bg-yellow-500' : 'bg-indigo-500'}`}
                        style={{ width: `${Math.min(pct, 100)}%` }} />
                    </div>
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>{pct.toFixed(1)}%</span>
                      <span>Presupuesto: {fmt(p.importe)}</span>
                    </div>
                  </div>
                  <div className="flex justify-between items-center mt-3 pt-2 border-t border-slate-700">
                    <span className="text-xs text-slate-500">Alerta al {p.alerta}%</span>
                    <button onClick={() => eliminarPresupuesto(p.id)} className="text-red-400/60 hover:text-red-400 text-xs">Eliminar</button>
                  </div>
                </div>
              );
            })}
            {presupuestos.length === 0 && (
              <div className="col-span-full text-center py-12 text-slate-500">
                <Wallet className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>Sin presupuestos de gasto configurados</p>
                <button onClick={() => setShowPresModal(true)} className="mt-2 text-indigo-400 hover:text-indigo-300 text-sm font-medium">Crear primer presupuesto</button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Nuevo Gasto */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-lg max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between p-4 border-b border-slate-700">
              <h3 className="text-white font-bold text-lg">Nuevo gasto</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 text-xs block mb-1">Fecha</label>
                  <input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })}
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
                <div>
                  <label className="text-slate-400 text-xs block mb-1">Categoría</label>
                  <select value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })}
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm">
                    {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-slate-400 text-xs block mb-1">Concepto</label>
                <input value={form.concepto} onChange={e => setForm({ ...form, concepto: e.target.value })} placeholder="Descripción del gasto"
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 text-xs block mb-1">Base imponible</label>
                  <input type="number" step="0.01" value={form.baseImponible} onChange={e => setForm({ ...form, baseImponible: e.target.value })} placeholder="0.00"
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
                <div>
                  <label className="text-slate-400 text-xs block mb-1">Tipo IVA</label>
                  <select value={form.tipoIva} onChange={e => setForm({ ...form, tipoIva: e.target.value })}
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm">
                    <option value="21">21%</option><option value="10">10%</option><option value="4">4%</option><option value="0">0%</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-slate-400 text-xs block mb-1">Proveedor (opcional)</label>
                <select value={form.proveedorId} onChange={e => setForm({ ...form, proveedorId: e.target.value })}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm">
                  <option value="">Sin proveedor</option>
                  {proveedores.map((p: any) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="text-slate-400 text-xs block mb-1">Forma de pago</label>
                <select value={form.formaPago} onChange={e => setForm({ ...form, formaPago: e.target.value })}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm">
                  <option value="">Seleccionar</option>
                  <option value="EFECTIVO">Efectivo</option><option value="TARJETA">Tarjeta</option>
                  <option value="TRANSFERENCIA">Transferencia</option><option value="DOMICILIACION">Domiciliación</option>
                </select>
              </div>
              <div>
                <label className="text-slate-400 text-xs block mb-1">Notas</label>
                <textarea value={form.notas} onChange={e => setForm({ ...form, notas: e.target.value })} rows={2} placeholder="Observaciones..."
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm resize-none" />
              </div>
              <label className="flex items-center gap-2 text-slate-300 text-sm">
                <input type="checkbox" checked={form.deducible} onChange={e => setForm({ ...form, deducible: e.target.checked })}
                  className="rounded bg-slate-700 border-slate-600" />
                Gasto deducible fiscalmente
              </label>
              {form.baseImponible && (
                <div className="bg-slate-900/50 rounded-lg p-3 flex justify-between">
                  <span className="text-slate-400 text-sm">Total estimado:</span>
                  <span className="text-white font-bold">{fmt((parseFloat(form.baseImponible) || 0) * (1 + (parseFloat(form.tipoIva) || 21) / 100))}</span>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-slate-700 flex justify-end gap-2">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">Cancelar</button>
              <button onClick={crearGasto} disabled={!form.concepto || !form.baseImponible}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium">Crear gasto</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Nuevo Presupuesto */}
      {showPresModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-slate-800 rounded-2xl border border-slate-700 w-full max-w-md">
            <div className="flex items-center justify-between p-4 border-b border-slate-700">
              <h3 className="text-white font-bold text-lg">Nuevo presupuesto de gasto</h3>
              <button onClick={() => setShowPresModal(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="text-slate-400 text-xs block mb-1">Nombre</label>
                <input value={presForm.nombre} onChange={e => setPresForm({ ...presForm, nombre: e.target.value })} placeholder="Ej: Gastos viaje Q1"
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 text-xs block mb-1">Periodo</label>
                  <input value={presForm.periodo} onChange={e => setPresForm({ ...presForm, periodo: e.target.value })} placeholder="2027, 2027-Q1, 2027-01"
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
                <div>
                  <label className="text-slate-400 text-xs block mb-1">Categoría</label>
                  <select value={presForm.categoria} onChange={e => setPresForm({ ...presForm, categoria: e.target.value })}
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm">
                    {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-slate-400 text-xs block mb-1">Importe presupuestado</label>
                  <input type="number" step="0.01" value={presForm.importe} onChange={e => setPresForm({ ...presForm, importe: e.target.value })} placeholder="0.00"
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
                <div>
                  <label className="text-slate-400 text-xs block mb-1">Alerta al %</label>
                  <input type="number" value={presForm.alerta} onChange={e => setPresForm({ ...presForm, alerta: e.target.value })} placeholder="80"
                    className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-white text-sm" />
                </div>
              </div>
            </div>
            <div className="p-4 border-t border-slate-700 flex justify-end gap-2">
              <button onClick={() => setShowPresModal(false)} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">Cancelar</button>
              <button onClick={crearPresupuesto} disabled={!presForm.nombre || !presForm.periodo || !presForm.importe}
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium">Crear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
