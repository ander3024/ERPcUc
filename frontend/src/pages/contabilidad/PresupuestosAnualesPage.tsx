import { useState, useEffect } from 'react';
import { Calculator, TrendingUp, TrendingDown, AlertTriangle, Plus, Trash2, Save, CheckCircle, Loader2, ChevronLeft, ChevronRight } from 'lucide-react';
import clsx from 'clsx';
import toast from 'react-hot-toast';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('accessToken') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const MESES_CORTOS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
const CATEGORIAS = ['Compras','Personal','Marketing','Oficina','Transporte','Tecnología','Dietas','Otros gastos'];

interface Partida {
  id?: string;
  nombre: string;
  categoria: string;
  presupuestoMensual: number[];
  gastadoMensual: number[];
  desviacionMensual: number[];
  totalPresupuesto: number;
  totalGastado: number;
  desviacionTotal: number;
  porcentajeEjecucion: number;
}

interface Presupuesto {
  id?: string;
  ejercicio: number;
  estado: string | null;
  partidas: Partida[];
  totalPresupuesto: number;
  totalGastado: number;
  desviacionGlobal: number;
  porcentajeEjecucion?: number;
  notas?: string;
}

export default function PresupuestosAnualesPage() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState<Presupuesto | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editPartidas, setEditPartidas] = useState<Array<{ nombre: string; categoria: string; importes: number[] }>>([]);
  const [editing, setEditing] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API}/presupuestos-anuales/${year}`, { headers: headers() });
      const d = await res.json();
      setData(d);
      if (d.partidas?.length) {
        setEditPartidas(d.partidas.map((p: Partida) => ({
          nombre: p.nombre,
          categoria: p.categoria,
          importes: p.presupuestoMensual || new Array(12).fill(0),
        })));
      } else {
        setEditPartidas([]);
      }
      setEditing(false);
    } catch { /* */ }
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, [year]);

  const addPartida = () => {
    setEditPartidas(prev => [...prev, { nombre: '', categoria: 'Compras', importes: new Array(12).fill(0) }]);
    setEditing(true);
  };

  const removePartida = (idx: number) => {
    setEditPartidas(prev => prev.filter((_, i) => i !== idx));
    setEditing(true);
  };

  const updatePartida = (idx: number, field: string, value: any) => {
    setEditPartidas(prev => {
      const next = [...prev];
      (next[idx] as any)[field] = value;
      return [...next];
    });
    setEditing(true);
  };

  const updateImporte = (partidaIdx: number, mesIdx: number, value: number) => {
    setEditPartidas(prev => {
      const next = [...prev];
      next[partidaIdx] = { ...next[partidaIdx], importes: [...next[partidaIdx].importes] };
      next[partidaIdx].importes[mesIdx] = value;
      return next;
    });
    setEditing(true);
  };

  const distribuirUniforme = (partidaIdx: number) => {
    const total = editPartidas[partidaIdx].importes.reduce((s, v) => s + v, 0);
    const mensual = Math.round((total / 12) * 100) / 100;
    setEditPartidas(prev => {
      const next = [...prev];
      next[partidaIdx] = { ...next[partidaIdx], importes: new Array(12).fill(mensual) };
      return next;
    });
  };

  const handleSave = async () => {
    const valid = editPartidas.filter(p => p.nombre.trim());
    if (valid.length === 0) return toast.error('Añade al menos una partida');
    setSaving(true);
    try {
      const res = await fetch(`${API}/presupuestos-anuales`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ ejercicio: year, partidas: valid }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success('Presupuesto guardado');
      fetchData();
    } catch (err: any) { toast.error(err.message); }
    setSaving(false);
  };

  const handleAprobar = async () => {
    try {
      const res = await fetch(`${API}/presupuestos-anuales/${year}/aprobar`, { method: 'POST', headers: headers() });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success('Presupuesto aprobado');
      fetchData();
    } catch (err: any) { toast.error(err.message); }
  };

  const pctColor = (pct: number) => pct > 100 ? 'text-red-400' : pct > 80 ? 'text-yellow-400' : 'text-emerald-400';
  const pctBg = (pct: number) => pct > 100 ? 'bg-red-500' : pct > 80 ? 'bg-yellow-500' : 'bg-emerald-500';

  const categorias = [...new Set(editPartidas.map(p => p.categoria))].sort();

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3"><Calculator size={24} /> Presupuesto Anual</h1>
          <p className="text-slate-400 text-sm mt-1">Planificación y control presupuestario por departamento</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-800 rounded-lg">
            <button onClick={() => setYear(y => y - 1)} className="p-2 text-slate-400 hover:text-white"><ChevronLeft size={16} /></button>
            <span className="text-white font-bold px-2 min-w-[60px] text-center">{year}</span>
            <button onClick={() => setYear(y => y + 1)} className="p-2 text-slate-400 hover:text-white"><ChevronRight size={16} /></button>
          </div>
          {data?.estado && (
            <span className={clsx('px-3 py-1 rounded-full text-xs font-medium',
              data.estado === 'aprobado' ? 'bg-emerald-500/20 text-emerald-300' :
              data.estado === 'cerrado' ? 'bg-slate-500/20 text-slate-300' :
              'bg-yellow-500/20 text-yellow-300')}>
              {data.estado.charAt(0).toUpperCase() + data.estado.slice(1)}
            </span>
          )}
          {data?.estado === 'borrador' && (
            <button onClick={handleAprobar} className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm hover:bg-emerald-500 flex items-center gap-2">
              <CheckCircle size={14} /> Aprobar
            </button>
          )}
        </div>
      </div>

      {/* KPIs */}
      {!loading && data && (
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2"><Calculator size={16} className="text-indigo-400" /><span className="text-sm text-slate-400">Presupuesto</span></div>
            <p className="text-2xl font-bold text-white mt-1">{data.totalPresupuesto.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2"><TrendingDown size={16} className="text-orange-400" /><span className="text-sm text-slate-400">Gastado</span></div>
            <p className="text-2xl font-bold text-orange-400 mt-1">{data.totalGastado.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2">
              {data.desviacionGlobal >= 0 ? <TrendingUp size={16} className="text-emerald-400" /> : <AlertTriangle size={16} className="text-red-400" />}
              <span className="text-sm text-slate-400">Desviación</span>
            </div>
            <p className={clsx('text-2xl font-bold mt-1', data.desviacionGlobal >= 0 ? 'text-emerald-400' : 'text-red-400')}>
              {data.desviacionGlobal >= 0 ? '+' : ''}{data.desviacionGlobal.toLocaleString('es-ES', { minimumFractionDigits: 2 })} €
            </p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center gap-2"><TrendingUp size={16} className="text-blue-400" /><span className="text-sm text-slate-400">% Ejecución</span></div>
            <p className={clsx('text-2xl font-bold mt-1', pctColor(data.porcentajeEjecucion || 0))}>
              {(data.porcentajeEjecucion || 0).toFixed(1)}%
            </p>
            <div className="mt-2 bg-slate-800 rounded-full h-2 overflow-hidden">
              <div className={clsx('h-full rounded-full transition-all', pctBg(data.porcentajeEjecucion || 0))}
                style={{ width: `${Math.min(data.porcentajeEjecucion || 0, 100)}%` }} />
            </div>
          </div>
        </div>
      )}

      {/* Monthly comparison chart */}
      {data && data.partidas.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <h3 className="text-sm font-medium text-slate-300 mb-4">Presupuesto vs Gastado mensual</h3>
          <div className="flex items-end gap-1 h-40">
            {MESES_CORTOS.map((m, i) => {
              const pres = data.partidas.reduce((s, p) => s + (p.presupuestoMensual?.[i] || 0), 0);
              const gast = data.partidas.reduce((s, p) => s + (p.gastadoMensual?.[i] || 0), 0);
              const max = Math.max(...MESES_CORTOS.map((_, j) =>
                Math.max(
                  data.partidas.reduce((s, p) => s + (p.presupuestoMensual?.[j] || 0), 0),
                  data.partidas.reduce((s, p) => s + (p.gastadoMensual?.[j] || 0), 0),
                )
              ), 1);
              return (
                <div key={m} className="flex-1 flex flex-col items-center gap-1">
                  <div className="flex items-end gap-0.5 w-full h-32">
                    <div className="flex-1 bg-indigo-500/60 rounded-t" style={{ height: `${(pres / max) * 100}%` }} title={`Presupuesto: ${pres.toFixed(0)} €`} />
                    <div className={clsx('flex-1 rounded-t', gast > pres ? 'bg-red-500/60' : 'bg-emerald-500/60')} style={{ height: `${(gast / max) * 100}%` }} title={`Gastado: ${gast.toFixed(0)} €`} />
                  </div>
                  <span className="text-[10px] text-slate-500">{m}</span>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-4 mt-3 justify-center">
            <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-indigo-500/60" /><span className="text-xs text-slate-400">Presupuesto</span></div>
            <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-emerald-500/60" /><span className="text-xs text-slate-400">Gastado</span></div>
            <div className="flex items-center gap-1.5"><div className="w-3 h-3 rounded bg-red-500/60" /><span className="text-xs text-slate-400">Excedido</span></div>
          </div>
        </div>
      )}

      {/* Budget table */}
      {loading ? (
        <div className="text-center py-12 text-slate-500">Cargando...</div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-white">Partidas presupuestarias</h3>
            <div className="flex gap-2">
              <button onClick={addPartida} className="flex items-center gap-2 px-3 py-2 border border-slate-700 text-slate-300 rounded-lg text-sm hover:bg-slate-800">
                <Plus size={14} /> Añadir partida
              </button>
              {editing && (
                <button onClick={handleSave} disabled={saving}
                  className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-500 disabled:opacity-50 font-medium">
                  {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Guardar
                </button>
              )}
            </div>
          </div>

          {editPartidas.length === 0 ? (
            <div className="text-center py-16 text-slate-500">
              <Calculator size={48} className="mx-auto mb-4 opacity-30" />
              <p className="text-lg">Sin presupuesto</p>
              <p className="text-sm mt-1">Añade partidas para crear el presupuesto de {year}</p>
            </div>
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto">
              <table className="w-full text-sm min-w-[1200px]">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 text-[10px] uppercase tracking-wider">
                    <th className="text-left px-3 py-2 font-medium w-40">Concepto</th>
                    <th className="text-left px-2 py-2 font-medium w-24">Categoría</th>
                    {MESES_CORTOS.map(m => <th key={m} className="text-right px-1 py-2 font-medium w-16">{m}</th>)}
                    <th className="text-right px-2 py-2 font-medium w-20">Total</th>
                    <th className="text-right px-2 py-2 font-medium w-20">Gastado</th>
                    <th className="text-right px-2 py-2 font-medium w-16">%</th>
                    <th className="w-8"></th>
                  </tr>
                </thead>
                <tbody>
                  {editPartidas.map((p, pi) => {
                    const total = p.importes.reduce((s, v) => s + v, 0);
                    const partidaData = data?.partidas?.[pi];
                    const gastado = partidaData?.totalGastado || 0;
                    const pct = total > 0 ? (gastado / total) * 100 : 0;
                    return (
                      <tr key={pi} className="border-b border-slate-800/50 hover:bg-slate-800/20">
                        <td className="px-3 py-1.5">
                          <input value={p.nombre} onChange={e => updatePartida(pi, 'nombre', e.target.value)}
                            placeholder="Concepto..."
                            className="w-full bg-transparent text-white text-xs border-0 focus:ring-0 p-0" />
                        </td>
                        <td className="px-2 py-1.5">
                          <select value={p.categoria} onChange={e => updatePartida(pi, 'categoria', e.target.value)}
                            className="bg-slate-800 text-slate-300 text-[10px] border-0 rounded px-1 py-0.5">
                            {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
                          </select>
                        </td>
                        {p.importes.map((v, mi) => (
                          <td key={mi} className="px-0.5 py-1.5">
                            <input type="number" value={v || ''} onChange={e => updateImporte(pi, mi, parseFloat(e.target.value) || 0)}
                              className="w-full bg-slate-800/50 text-right text-white text-[11px] border border-slate-700/50 rounded px-1 py-0.5 focus:ring-1 focus:ring-indigo-500" />
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-right font-semibold text-white text-xs">{total.toLocaleString('es-ES', { minimumFractionDigits: 0 })}</td>
                        <td className={clsx('px-2 py-1.5 text-right text-xs font-medium', pctColor(pct))}>{gastado.toLocaleString('es-ES', { minimumFractionDigits: 0 })}</td>
                        <td className="px-2 py-1.5 text-right">
                          <span className={clsx('text-[10px] font-bold', pctColor(pct))}>{pct.toFixed(0)}%</span>
                        </td>
                        <td className="px-1 py-1.5">
                          <button onClick={() => removePartida(pi)} className="text-slate-600 hover:text-red-400 p-0.5"><Trash2 size={12} /></button>
                        </td>
                      </tr>
                    );
                  })}
                  {/* Totals row */}
                  <tr className="bg-slate-800/30 font-semibold">
                    <td className="px-3 py-2 text-white text-xs" colSpan={2}>TOTAL</td>
                    {MESES_CORTOS.map((_, mi) => {
                      const totalMes = editPartidas.reduce((s, p) => s + (p.importes[mi] || 0), 0);
                      return <td key={mi} className="px-1 py-2 text-right text-white text-[11px]">{totalMes.toLocaleString('es-ES', { minimumFractionDigits: 0 })}</td>;
                    })}
                    <td className="px-2 py-2 text-right text-white text-xs">{editPartidas.reduce((s, p) => s + p.importes.reduce((a, b) => a + b, 0), 0).toLocaleString('es-ES', { minimumFractionDigits: 0 })}</td>
                    <td className="px-2 py-2 text-right text-orange-400 text-xs">{(data?.totalGastado || 0).toLocaleString('es-ES', { minimumFractionDigits: 0 })}</td>
                    <td className={clsx('px-2 py-2 text-right text-[10px] font-bold', pctColor(data?.porcentajeEjecucion || 0))}>{(data?.porcentajeEjecucion || 0).toFixed(0)}%</td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* Deviations summary */}
          {data && data.partidas.length > 0 && data.partidas.some(p => p.porcentajeEjecucion > 80) && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
              <h3 className="text-sm font-medium text-white mb-3 flex items-center gap-2"><AlertTriangle size={14} className="text-yellow-400" /> Alertas de desviación</h3>
              <div className="space-y-2">
                {data.partidas.filter(p => p.porcentajeEjecucion > 80).sort((a, b) => b.porcentajeEjecucion - a.porcentajeEjecucion).map(p => (
                  <div key={p.id} className="flex items-center justify-between bg-slate-800/50 rounded-lg px-3 py-2">
                    <div className="flex items-center gap-3">
                      <span className={clsx('w-2 h-2 rounded-full', p.porcentajeEjecucion > 100 ? 'bg-red-400' : 'bg-yellow-400')} />
                      <span className="text-sm text-white">{p.nombre}</span>
                      <span className="text-xs text-slate-500">{p.categoria}</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-xs text-slate-400">{p.totalGastado.toFixed(0)} / {p.totalPresupuesto.toFixed(0)} €</span>
                      <span className={clsx('text-sm font-bold', pctColor(p.porcentajeEjecucion))}>{p.porcentajeEjecucion.toFixed(1)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
