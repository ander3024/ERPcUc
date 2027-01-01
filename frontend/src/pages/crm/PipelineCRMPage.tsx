import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);

const ETAPA_COLORS: Record<string, string> = {
  LEAD: '#94a3b8', CONTACTADO: '#60a5fa', PROPUESTA: '#a78bfa',
  NEGOCIACION: '#fbbf24', CERRADO_GANADO: '#34d399', CERRADO_PERDIDO: '#f87171',
};
const ETAPA_LABELS: Record<string, string> = {
  LEAD: 'Lead', CONTACTADO: 'Contactado', PROPUESTA: 'Propuesta',
  NEGOCIACION: 'Negociación', CERRADO_GANADO: 'Ganado', CERRADO_PERDIDO: 'Perdido',
};

export default function PipelineCRMPage() {
  const { token } = useAuth();
  const [tab, setTab] = useState<'pipeline' | 'dashboard'>('pipeline');
  const [oportunidades, setOportunidades] = useState<any[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [embudo, setEmbudo] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [clientes, setClientes] = useState<any[]>([]);
  const [form, setForm] = useState({ nombre: '', clienteId: '', valor: '', probabilidad: '50', etapa: 'LEAD', observaciones: '' });
  const headers = useCallback(() => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }), [token]);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [ops, dash, emb] = await Promise.all([
        apiFetch(`${API}/crm/pipeline/oportunidades`, { headers: authHeaders() }).then(r => r.json()),
        apiFetch(`${API}/crm/pipeline/dashboard`, { headers: authHeaders() }).then(r => r.json()),
        apiFetch(`${API}/crm/pipeline/embudo`, { headers: authHeaders() }).then(r => r.json()),
      ]);
      setOportunidades(Array.isArray(ops) ? ops : []);
      setDashboard(dash);
      setEmbudo(Array.isArray(emb) ? emb : []);
    } catch { /* ignore */ }
    setLoading(false);
  }, [headers]);

  const cargarClientes = async () => {
    try {
      const r = await apiFetch(`${API}/clientes?limit=500`, { headers: authHeaders() });
      const data = await r.json();
      setClientes(Array.isArray(data) ? data : data?.data || []);
    } catch { /* ignore */ }
  };

  useEffect(() => { cargar(); cargarClientes(); }, [cargar]);

  const crearOportunidad = async () => {
    try {
      await apiFetch(`${API}/crm/pipeline/oportunidades`, {
        method: 'POST', headers: authHeaders(),
        body: JSON.stringify({ ...form, valor: parseFloat(form.valor) || 0, probabilidad: parseInt(form.probabilidad) || 50 }),
      });
      setShowModal(false);
      setForm({ nombre: '', clienteId: '', valor: '', probabilidad: '50', etapa: 'LEAD', observaciones: '' });
      cargar();
    } catch { /* ignore */ }
  };

  const moverOportunidad = async (id: string, etapa: string) => {
    await apiFetch(`${API}/crm/pipeline/oportunidades/${id}/mover`, {
      method: 'POST', headers: authHeaders(), body: JSON.stringify({ etapa }),
    });
    cargar();
    setSelected(null);
  };

  const eliminar = async (id: string) => {
    await apiFetch(`${API}/crm/pipeline/oportunidades/${id}`, { method: 'DELETE', headers: authHeaders() });
    cargar();
    setSelected(null);
  };

  const etapasActivas = ['LEAD', 'CONTACTADO', 'PROPUESTA', 'NEGOCIACION', 'CERRADO_GANADO', 'CERRADO_PERDIDO'];
  const daysSince = (d: string) => Math.floor((Date.now() - new Date(d).getTime()) / 86400000);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Pipeline Comercial</h1>
          <p className="text-sm text-gray-500 mt-1">Gestión de oportunidades de venta</p>
        </div>
        <button onClick={() => setShowModal(true)} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700">+ Nueva Oportunidad</button>
      </div>

      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 w-fit">
        {(['pipeline', 'dashboard'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-gray-900 dark:text-white' : 'text-gray-500 hover:text-gray-700'}`}>
            {t === 'pipeline' ? 'Pipeline' : 'Dashboard'}
          </button>
        ))}
      </div>

      {loading ? <p className="text-center text-gray-500 py-12">Cargando...</p> : tab === 'pipeline' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {etapasActivas.map(etapa => {
            const ops = oportunidades.filter(o => o.etapa === etapa);
            const totalValor = ops.reduce((s: number, o: any) => s + o.valor, 0);
            return (
              <div key={etapa} className="bg-white dark:bg-gray-800 rounded-xl shadow min-h-[300px]">
                <div className="p-3 border-b dark:border-gray-700 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: ETAPA_COLORS[etapa] }} />
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">{ETAPA_LABELS[etapa]}</span>
                  </div>
                  <span className="text-xs text-gray-500">{ops.length}</span>
                </div>
                <div className="p-2 text-xs text-gray-500 border-b dark:border-gray-700 text-center">{fmt(totalValor)}</div>
                <div className="p-2 space-y-2 max-h-[400px] overflow-y-auto">
                  {ops.map(op => (
                    <div key={op.id} onClick={() => setSelected(op)}
                      className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg cursor-pointer hover:ring-2 hover:ring-indigo-400 transition-all">
                      <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{op.nombre}</p>
                      <p className="text-xs text-gray-500 truncate">{op.cliente?.nombre}</p>
                      <div className="flex items-center justify-between mt-2">
                        <span className="text-xs font-semibold text-indigo-600">{fmt(op.valor)}</span>
                        <span className="text-xs text-gray-400">{op.probabilidad}%</span>
                      </div>
                      <p className="text-xs text-gray-400 mt-1">{daysSince(op.updatedAt)}d</p>
                    </div>
                  ))}
                  {ops.length === 0 && <p className="text-xs text-gray-400 text-center py-4">Sin oportunidades</p>}
                </div>
              </div>
            );
          })}
        </div>
      ) : dashboard && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KPI label="Abiertas" value={String(dashboard.totalAbiertas)} sub={fmt(dashboard.valorAbiertas)} color="blue" />
            <KPI label="Forecast Ponderado" value={fmt(dashboard.forecastPonderado)} color="purple" />
            <KPI label="Tasa Conversión" value={`${dashboard.tasaConversion}%`} color="green" />
            <KPI label="Ganadas" value={String(dashboard.totalGanadas)} sub={fmt(dashboard.valorGanado)} color="emerald" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Embudo de Ventas</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={embudo.filter(e => !e.etapa.startsWith('CERRADO'))} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" tickFormatter={(v: number) => `${v}`} />
                  <YAxis type="category" dataKey="label" width={100} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v: number) => [v, 'Oportunidades']} />
                  <Bar dataKey="count" fill="#6366f1" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Valor por Etapa</h3>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={embudo.filter(e => e.valor > 0)} dataKey="valor" nameKey="label" cx="50%" cy="50%" innerRadius={60} outerRadius={110} label={({ label, percent }: any) => `${label} ${(percent * 100).toFixed(0)}%`}>
                    {embudo.filter(e => e.valor > 0).map((e: any) => <Cell key={e.etapa} fill={ETAPA_COLORS[e.etapa] || '#8884d8'} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => fmt(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Detalle por Etapa</h3>
            <div className="grid grid-cols-3 md:grid-cols-6 gap-3">
              {embudo.map(e => (
                <div key={e.etapa} className="text-center p-3 rounded-lg bg-gray-50 dark:bg-gray-700/50">
                  <div className="w-4 h-4 rounded-full mx-auto mb-2" style={{ backgroundColor: ETAPA_COLORS[e.etapa] }} />
                  <p className="text-xs font-medium text-gray-500">{e.label}</p>
                  <p className="text-lg font-bold text-gray-900 dark:text-white">{e.count}</p>
                  <p className="text-xs text-gray-500">{fmt(e.valor)}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setSelected(null)}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-lg p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-1">{selected.nombre}</h2>
            <p className="text-sm text-gray-500 mb-4">{selected.cliente?.nombre}</p>
            <div className="grid grid-cols-2 gap-4 mb-4">
              <div><p className="text-xs text-gray-500">Valor</p><p className="font-semibold">{fmt(selected.valor)}</p></div>
              <div><p className="text-xs text-gray-500">Probabilidad</p><p className="font-semibold">{selected.probabilidad}%</p></div>
              <div><p className="text-xs text-gray-500">Etapa</p><span className="px-2 py-0.5 rounded-full text-xs font-medium text-white" style={{ backgroundColor: ETAPA_COLORS[selected.etapa] }}>{ETAPA_LABELS[selected.etapa]}</span></div>
              <div><p className="text-xs text-gray-500">Días</p><p className="font-semibold">{daysSince(selected.updatedAt)}d en esta etapa</p></div>
            </div>
            {selected.observaciones && <p className="text-sm text-gray-600 dark:text-gray-300 mb-4 bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3">{selected.observaciones}</p>}
            <div className="space-y-3">
              <p className="text-xs font-medium text-gray-500">Mover a:</p>
              <div className="flex flex-wrap gap-2">
                {etapasActivas.filter(e => e !== selected.etapa).map(e => (
                  <button key={e} onClick={() => moverOportunidad(selected.id, e)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-colors" style={{ backgroundColor: ETAPA_COLORS[e] }}>
                    {ETAPA_LABELS[e]}
                  </button>
                ))}
              </div>
              <div className="flex gap-3 pt-3 border-t dark:border-gray-700">
                <button onClick={() => setSelected(null)} className="flex-1 py-2 border rounded-lg text-sm hover:bg-gray-50 dark:hover:bg-gray-700">Cerrar</button>
                <button onClick={() => eliminar(selected.id)} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700">Eliminar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowModal(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Nueva Oportunidad</h2>
            <div className="space-y-3">
              <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} placeholder="Nombre de la oportunidad"
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600" />
              <select value={form.clienteId} onChange={e => setForm({ ...form, clienteId: e.target.value })}
                className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-700 dark:border-gray-600">
                <option value="">Seleccionar cliente...</option>
                {clientes.map((c: any) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input type="number" value={form.valor} onChange={e => setForm({ ...form, valor: e.target.value })} placeholder="Valor (€)"
                  className="px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600" />
                <input type="number" value={form.probabilidad} onChange={e => setForm({ ...form, probabilidad: e.target.value })} placeholder="Prob. %"
                  className="px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600" min="0" max="100" />
              </div>
              <textarea value={form.observaciones} onChange={e => setForm({ ...form, observaciones: e.target.value })} placeholder="Observaciones..."
                className="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600" rows={2} />
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowModal(false)} className="flex-1 py-2 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">Cancelar</button>
                <button onClick={crearOportunidad} disabled={!form.nombre || !form.clienteId}
                  className="flex-1 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50">Crear</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KPI({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  const bg: Record<string, string> = { blue: 'bg-blue-50 dark:bg-blue-900/20', green: 'bg-green-50 dark:bg-green-900/20', purple: 'bg-purple-50 dark:bg-purple-900/20', emerald: 'bg-emerald-50 dark:bg-emerald-900/20' };
  const text: Record<string, string> = { blue: 'text-blue-600', green: 'text-green-600', purple: 'text-purple-600', emerald: 'text-emerald-600' };
  return (
    <div className={`${bg[color] || bg.blue} rounded-xl p-4`}>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
      <p className={`text-xl font-bold mt-1 ${text[color] || text.blue}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </div>
  );
}
