import { useState, useEffect, useCallback } from 'react';
import { TrendingUp, Plus, Pencil, Trash2, X, Save, BarChart3, Users, ChevronDown, ChevronUp } from 'lucide-react';
import clsx from 'clsx';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('accessToken') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

interface Tramo { id?: string; importeDesde: number; importeHasta: number | null; porcentaje: number; }
interface RappelConfig { id: string; nombre: string; clienteId: string | null; grupoCliente: string | null; periodo: string; activo: boolean; tramos: Tramo[]; cliente?: { id: string; nombre: string; codigo: string } | null; }
interface RappelResumen { id: string; nombre: string; cliente: { id: string; nombre: string; codigo: string } | null; tramos: Tramo[]; calculo: { totalPeriodo: number; porcentaje: number; importeRappel: number; periodo: string } | null; }

const PERIODOS = [
  { value: 'MENSUAL', label: 'Mensual' },
  { value: 'TRIMESTRAL', label: 'Trimestral' },
  { value: 'ANUAL', label: 'Anual' },
];

export default function RappelsPage() {
  const [tab, setTab] = useState<'config' | 'resumen'>('config');
  const [configs, setConfigs] = useState<RappelConfig[]>([]);
  const [resumen, setResumen] = useState<RappelResumen[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ nombre: '', clienteId: '', grupoCliente: '', periodo: 'TRIMESTRAL', activo: true });
  const [tramos, setTramos] = useState<Tramo[]>([{ importeDesde: 0, importeHasta: 5000, porcentaje: 1 }, { importeDesde: 5000, importeHasta: 15000, porcentaje: 2 }, { importeDesde: 15000, importeHasta: null, porcentaje: 3 }]);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchConfigs = useCallback(async () => {
    setLoading(true);
    try { const res = await fetch(`${API}/precios/rappels`, { headers: headers() }); setConfigs(await res.json()); } catch { /* */ }
    setLoading(false);
  }, []);

  const fetchResumen = useCallback(async () => {
    setLoading(true);
    try { const res = await fetch(`${API}/precios/rappels/resumen`, { headers: headers() }); setResumen(await res.json()); } catch { /* */ }
    setLoading(false);
  }, []);

  useEffect(() => { if (tab === 'config') fetchConfigs(); else fetchResumen(); }, [tab, fetchConfigs, fetchResumen]);

  const openNew = () => {
    setEditId(null);
    setForm({ nombre: '', clienteId: '', grupoCliente: '', periodo: 'TRIMESTRAL', activo: true });
    setTramos([{ importeDesde: 0, importeHasta: 5000, porcentaje: 1 }, { importeDesde: 5000, importeHasta: 15000, porcentaje: 2 }, { importeDesde: 15000, importeHasta: null, porcentaje: 3 }]);
    setModal(true);
  };

  const openEdit = (c: RappelConfig) => {
    setEditId(c.id);
    setForm({ nombre: c.nombre, clienteId: c.clienteId || '', grupoCliente: c.grupoCliente || '', periodo: c.periodo, activo: c.activo });
    setTramos(c.tramos.map(t => ({ importeDesde: t.importeDesde, importeHasta: t.importeHasta, porcentaje: t.porcentaje })));
    setModal(true);
  };

  const save = async () => {
    const data: any = { ...form, tramos: tramos.filter(t => t.porcentaje > 0) };
    if (!data.clienteId) delete data.clienteId;
    if (!data.grupoCliente) delete data.grupoCliente;
    const url = editId ? `${API}/precios/rappels/${editId}` : `${API}/precios/rappels`;
    await fetch(url, { method: editId ? 'PUT' : 'POST', headers: headers(), body: JSON.stringify(data) });
    setModal(false);
    fetchConfigs();
  };

  const del = async (id: string) => {
    if (!confirm('Eliminar configuración de rappel?')) return;
    await fetch(`${API}/precios/rappels/${id}`, { method: 'DELETE', headers: headers() });
    fetchConfigs();
  };

  const addTramo = () => {
    const last = tramos[tramos.length - 1];
    setTramos([...tramos, { importeDesde: last?.importeHasta || 0, importeHasta: null, porcentaje: (last?.porcentaje || 0) + 1 }]);
  };

  const removeTramo = (i: number) => setTramos(tramos.filter((_, idx) => idx !== i));
  const updateTramo = (i: number, field: keyof Tramo, value: number | null) => setTramos(tramos.map((t, idx) => idx === i ? { ...t, [field]: value } : t));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3"><TrendingUp size={24} /> Rappels</h1>
          <p className="text-slate-400 text-sm mt-1">Descuentos por volumen de compras acumuladas</p>
        </div>
        {tab === 'config' && (
          <button onClick={openNew} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"><Plus size={16} /> Nuevo rappel</button>
        )}
      </div>

      <div className="flex gap-1 bg-slate-900 p-1 rounded-lg w-fit border border-slate-800">
        <button onClick={() => setTab('config')} className={clsx('flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors', tab === 'config' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800')}>
          <Users size={15} /> Configuraciones
        </button>
        <button onClick={() => setTab('resumen')} className={clsx('flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors', tab === 'resumen' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800')}>
          <BarChart3 size={15} /> Resumen periodo
        </button>
      </div>

      {loading ? <div className="text-center py-12 text-slate-500">Cargando...</div> : tab === 'config' ? (
        configs.length === 0 ? <div className="text-center py-12 text-slate-500">No hay rappels configurados</div> : (
          <div className="space-y-3">
            {configs.map(c => (
              <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <div className="p-4 flex items-center justify-between cursor-pointer" onClick={() => setExpandedId(expandedId === c.id ? null : c.id)}>
                  <div className="flex items-center gap-4">
                    <div className={clsx('w-2 h-2 rounded-full', c.activo ? 'bg-emerald-400' : 'bg-red-400')} />
                    <div>
                      <h3 className="font-semibold text-white">{c.nombre}</h3>
                      <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                        {c.cliente && <span>Cliente: {c.cliente.codigo} - {c.cliente.nombre}</span>}
                        {c.grupoCliente && <span>Grupo: {c.grupoCliente}</span>}
                        <span className="bg-slate-700 text-slate-300 px-2 py-0.5 rounded-full">{PERIODOS.find(p => p.value === c.periodo)?.label}</span>
                        <span>{c.tramos.length} tramos</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={e => { e.stopPropagation(); openEdit(c); }} className="p-1.5 text-slate-500 hover:text-blue-400 rounded"><Pencil size={14} /></button>
                    <button onClick={e => { e.stopPropagation(); del(c.id); }} className="p-1.5 text-slate-500 hover:text-red-400 rounded"><Trash2 size={14} /></button>
                    {expandedId === c.id ? <ChevronUp size={16} className="text-slate-500" /> : <ChevronDown size={16} className="text-slate-500" />}
                  </div>
                </div>
                {expandedId === c.id && (
                  <div className="px-4 pb-4 border-t border-slate-800">
                    <table className="w-full text-sm mt-3">
                      <thead><tr className="text-xs text-slate-500 uppercase"><th className="text-left py-1">Desde</th><th className="text-left py-1">Hasta</th><th className="text-right py-1">Porcentaje</th></tr></thead>
                      <tbody>
                        {c.tramos.map((t, i) => (
                          <tr key={i} className="border-t border-slate-800/50">
                            <td className="py-2 text-slate-300">{t.importeDesde.toLocaleString('es')} €</td>
                            <td className="py-2 text-slate-300">{t.importeHasta ? `${t.importeHasta.toLocaleString('es')} €` : '∞'}</td>
                            <td className="py-2 text-right text-white font-semibold">{t.porcentaje}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        resumen.length === 0 ? <div className="text-center py-12 text-slate-500">No hay rappels activos con clientes asignados</div> : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {resumen.map(r => (
              <div key={r.id} className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h4 className="font-semibold text-white">{r.nombre}</h4>
                    {r.cliente && <p className="text-xs text-slate-400 mt-0.5">{r.cliente.codigo} - {r.cliente.nombre}</p>}
                  </div>
                  {r.calculo && <span className="bg-slate-700 text-slate-300 text-xs px-2 py-0.5 rounded-full">{PERIODOS.find(p => p.value === r.calculo!.periodo)?.label}</span>}
                </div>
                {r.calculo && (
                  <div className="mt-4 space-y-3">
                    <div>
                      <p className="text-xs text-slate-500">Facturado en periodo</p>
                      <p className="text-lg font-bold text-white">{r.calculo.totalPeriodo.toLocaleString('es', { minimumFractionDigits: 2 })} €</p>
                    </div>
                    <div className="flex gap-4">
                      <div className="flex-1 bg-blue-600/20 border border-blue-500/30 rounded-lg p-3">
                        <p className="text-xs text-blue-400">Porcentaje</p>
                        <p className="text-xl font-bold text-white">{r.calculo.porcentaje}%</p>
                      </div>
                      <div className="flex-1 bg-emerald-600/20 border border-emerald-500/30 rounded-lg p-3">
                        <p className="text-xs text-emerald-400">Rappel</p>
                        <p className="text-xl font-bold text-white">{r.calculo.importeRappel.toLocaleString('es', { minimumFractionDigits: 2 })} €</p>
                      </div>
                    </div>
                    <div className="mt-2">
                      <div className="flex justify-between text-xs text-slate-500 mb-1">
                        <span>Progreso tramos</span>
                        <span>{r.calculo.totalPeriodo.toLocaleString('es')} €</span>
                      </div>
                      <div className="w-full bg-slate-800 rounded-full h-2 overflow-hidden">
                        {r.tramos.length > 0 && (() => {
                          const maxTramo = r.tramos[r.tramos.length - 1]?.importeHasta || r.tramos[r.tramos.length - 1]?.importeDesde * 2 || 10000;
                          const pct = Math.min(100, (r.calculo!.totalPeriodo / maxTramo) * 100);
                          return <div className="bg-blue-500 h-2 rounded-full transition-all" style={{ width: `${pct}%` }} />;
                        })()}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setModal(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">{editId ? 'Editar' : 'Nuevo'} Rappel</h2>
              <button onClick={() => setModal(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div><label className="text-xs text-slate-400 mb-1 block">Nombre *</label>
                <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              <div><label className="text-xs text-slate-400 mb-1 block">ID Cliente (opcional)</label>
                <input value={form.clienteId} onChange={e => setForm(f => ({ ...f, clienteId: e.target.value }))} placeholder="Dejar vacío para general" className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500" /></div>
              <div><label className="text-xs text-slate-400 mb-1 block">Periodo</label>
                <select value={form.periodo} onChange={e => setForm(f => ({ ...f, periodo: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
                  {PERIODOS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                </select></div>
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" checked={form.activo} onChange={e => setForm(f => ({ ...f, activo: e.target.checked }))} className="rounded" /> Activo
              </label>

              <div className="border-t border-slate-800 pt-3">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs text-slate-400 uppercase tracking-wide font-semibold">Tramos</label>
                  <button onClick={addTramo} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1"><Plus size={12} /> Añadir tramo</button>
                </div>
                <div className="space-y-2">
                  {tramos.map((t, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input type="number" value={t.importeDesde} onChange={e => updateTramo(i, 'importeDesde', parseFloat(e.target.value) || 0)} placeholder="Desde €" className="w-28 bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-white text-center focus:outline-none focus:border-blue-500" />
                      <span className="text-slate-600 text-xs">→</span>
                      <input type="number" value={t.importeHasta ?? ''} onChange={e => updateTramo(i, 'importeHasta', e.target.value ? parseFloat(e.target.value) : null)} placeholder="Hasta € (∞)" className="w-28 bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-white text-center focus:outline-none focus:border-blue-500" />
                      <span className="text-slate-600 text-xs">=</span>
                      <div className="relative">
                        <input type="number" step="0.1" value={t.porcentaje} onChange={e => updateTramo(i, 'porcentaje', parseFloat(e.target.value) || 0)} className="w-20 bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-white text-center focus:outline-none focus:border-blue-500" />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 text-xs">%</span>
                      </div>
                      {tramos.length > 1 && <button onClick={() => removeTramo(i)} className="text-slate-600 hover:text-red-400"><Trash2 size={13} /></button>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setModal(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={save} disabled={!form.nombre} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium"><Save size={14} /> Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
