import { useState, useEffect } from 'react';
import { Target, TrendingUp, Users, FileText, DollarSign } from 'lucide-react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function ProgressBar({ value, max, color = 'bg-indigo-500' }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min((value / max) * 100, 150) : 0;
  return (
    <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
      <div className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-green-500' : pct >= 75 ? color : pct >= 50 ? 'bg-yellow-500' : 'bg-red-500'}`}
        style={{ width: `${Math.min(pct, 100)}%` }} />
    </div>
  );
}

export default function ObjetivosPage() {
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [mes, setMes] = useState<number | undefined>(new Date().getMonth() + 1);
  const [progreso, setProgreso] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState<any>(null);
  const [agentes, setAgentes] = useState<any[]>([]);

  const load = () => {
    setLoading(true);
    const params = `?anio=${anio}${mes ? `&mes=${mes}` : ''}`;
    api.get(`/objetivos/progreso${params}`).then(r => setProgreso(r.data)).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(load, [anio, mes]);

  useEffect(() => {
    api.get('/objetivos?anio=' + anio).then(r => {
      const uniqueAgentes = new Map();
      r.data.forEach((o: any) => { if (o.agente) uniqueAgentes.set(o.agente.nombre, o.agenteId); });
      setAgentes(Array.from(uniqueAgentes.entries()).map(([nombre, id]) => ({ id, nombre })));
    }).catch(() => {});
  }, [anio]);

  const guardarObjetivo = async () => {
    if (!editando) return;
    try {
      await api.post('/objetivos', editando);
      toast.success('Objetivo guardado');
      setEditando(null);
      load();
    } catch { toast.error('Error'); }
  };

  if (loading) return <div className="p-6 text-slate-400">Cargando...</div>;

  const totalReal = progreso.reduce((s, p) => s + p.real.ventas, 0);
  const totalObj = progreso.reduce((s, p) => s + p.objetivos.ventas, 0);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Target size={24} /> Objetivos comerciales</h1>
        <div className="flex items-center gap-3">
          <select value={mes || ''} onChange={e => setMes(e.target.value ? +e.target.value : undefined)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
            <option value="">Todo el año</option>
            {MESES.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
          </select>
          <select value={anio} onChange={e => setAnio(+e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
            {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {/* Global KPIs */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2"><DollarSign size={18} className="text-green-400" /><span className="text-xs text-slate-400">Ventas vs Objetivo</span></div>
          <div className="text-xl font-bold text-white">{fmt(totalReal)} <span className="text-sm text-slate-500">/ {fmt(totalObj)}</span></div>
          <ProgressBar value={totalReal} max={totalObj} />
          <div className="text-xs text-slate-500 mt-1">{totalObj > 0 ? ((totalReal / totalObj) * 100).toFixed(1) : 0}% cumplimiento</div>
        </div>
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2"><Users size={18} className="text-blue-400" /><span className="text-xs text-slate-400">Agentes activos</span></div>
          <div className="text-xl font-bold text-white">{progreso.length}</div>
        </div>
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-2"><TrendingUp size={18} className="text-indigo-400" /><span className="text-xs text-slate-400">Mejor rendimiento</span></div>
          {progreso.length > 0 ? (() => {
            const best = [...progreso].sort((a, b) => b.cumplimiento.ventas - a.cumplimiento.ventas)[0];
            return <div className="text-xl font-bold text-white">{best.agente.nombre} <span className="text-sm text-green-400">{best.cumplimiento.ventas}%</span></div>;
          })() : <div className="text-slate-500">-</div>}
        </div>
      </div>

      {/* Per agent */}
      <div className="space-y-4">
        {progreso.map(p => (
          <div key={p.agente.id} className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-semibold">{p.agente.nombre}</h3>
              <button onClick={() => setEditando({ agenteId: p.agente.id, anio, mes: mes || new Date().getMonth() + 1, ventasObjetivo: p.objetivos.ventas, facturasObjetivo: p.objetivos.facturas, clientesObjetivo: p.objetivos.clientes, margenObjetivo: p.objetivos.margen })}
                className="text-xs text-indigo-400 hover:text-indigo-300">Editar objetivos</button>
            </div>
            <div className="grid grid-cols-4 gap-4">
              {[
                { label: 'Ventas', real: fmt(p.real.ventas), obj: fmt(p.objetivos.ventas), pct: p.cumplimiento.ventas, icon: DollarSign },
                { label: 'Facturas', real: String(p.real.facturas), obj: String(p.objetivos.facturas), pct: p.cumplimiento.facturas, icon: FileText },
                { label: 'Clientes', real: String(p.real.clientes), obj: String(p.objetivos.clientes), pct: p.cumplimiento.clientes, icon: Users },
                { label: 'Margen', real: fmt(p.real.margen), obj: fmt(p.objetivos.margen), pct: p.cumplimiento.margen, icon: TrendingUp },
              ].map((m, i) => {
                const Icon = m.icon;
                return (
                  <div key={i}>
                    <div className="flex items-center gap-1 text-xs text-slate-400 mb-1"><Icon size={12} />{m.label}</div>
                    <div className="text-sm text-white font-medium">{m.real} <span className="text-slate-500 text-xs">/ {m.obj}</span></div>
                    <ProgressBar value={m.pct} max={100} />
                    <div className={`text-xs mt-1 ${m.pct >= 100 ? 'text-green-400' : m.pct >= 75 ? 'text-blue-400' : 'text-orange-400'}`}>{m.pct}%</div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
        {progreso.length === 0 && <p className="text-center text-slate-500 py-8">No hay agentes comerciales activos</p>}
      </div>

      {/* Edit modal */}
      {editando && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setEditando(null)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-6 w-96 space-y-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-white font-semibold">Objetivos - {MESES[(editando.mes || 1) - 1]} {editando.anio}</h3>
            {[
              { key: 'ventasObjetivo', label: 'Ventas objetivo (€)', type: 'number' },
              { key: 'facturasObjetivo', label: 'Facturas objetivo', type: 'number' },
              { key: 'clientesObjetivo', label: 'Clientes objetivo', type: 'number' },
              { key: 'margenObjetivo', label: 'Margen objetivo (€)', type: 'number' },
            ].map(f => (
              <div key={f.key}>
                <label className="text-xs text-slate-400">{f.label}</label>
                <input type={f.type} value={editando[f.key]} onChange={e => setEditando({ ...editando, [f.key]: +e.target.value })}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm mt-1" />
              </div>
            ))}
            <div className="flex justify-end gap-2">
              <button onClick={() => setEditando(null)} className="px-4 py-2 text-slate-400 text-sm">Cancelar</button>
              <button onClick={guardarObjetivo} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg">Guardar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
