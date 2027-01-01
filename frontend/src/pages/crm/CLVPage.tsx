import { useState, useEffect, useCallback } from 'react';
import { BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);

const SEG_COLORS: Record<string, string> = {
  VIP: '#8b5cf6', PREMIUM: '#3b82f6', ACTIVO: '#10b981', EN_RIESGO: '#f59e0b', INACTIVO: '#ef4444', NUEVO: '#6b7280',
};

export default function CLVPage() {
  const [tab, setTab] = useState<'dashboard' | 'ranking'>('dashboard');
  const [dashboard, setDashboard] = useState<any>(null);
  const [segmentos, setSegmentos] = useState<any[]>([]);
  const [ranking, setRanking] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [d, s, r] = await Promise.all([
        fetch(`${API}/clv/dashboard`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/clv/segmentos`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/clv/ranking`, { headers: headers() }).then(r => r.json()),
      ]);
      setDashboard(d);
      setSegmentos(Array.isArray(s) ? s : []);
      setRanking(Array.isArray(r) ? r : []);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando CLV...</div>;

  const d = dashboard || {};

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Customer Lifetime Value</h1>
          <p className="text-sm text-gray-500">Valor de vida del cliente y segmentación</p>
        </div>
        <button onClick={cargar} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Actualizar</button>
      </div>

      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {(['dashboard', 'ranking'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-blue-600' : 'text-gray-600'}`}>
            {t === 'dashboard' ? 'Dashboard' : 'Ranking CLV'}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4">
              <p className="text-xs font-medium text-gray-500 uppercase">Clientes con Compras</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{d.totalClientes || 0}</p>
            </div>
            <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4">
              <p className="text-xs font-medium text-gray-500 uppercase">CLV Promedio</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{fmt(d.clvPromedio || 0)}</p>
            </div>
            <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-4">
              <p className="text-xs font-medium text-gray-500 uppercase">Activos (90d)</p>
              <p className="text-2xl font-bold text-purple-600 mt-1">{d.activosUlt90 || 0}</p>
            </div>
            <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4">
              <p className="text-xs font-medium text-gray-500 uppercase">En Riesgo</p>
              <p className="text-2xl font-bold text-amber-600 mt-1">{d.enRiesgo || 0}</p>
            </div>
            <div className="bg-indigo-50 dark:bg-indigo-900/20 rounded-xl p-4">
              <p className="text-xs font-medium text-gray-500 uppercase">Retención</p>
              <p className="text-2xl font-bold text-indigo-600 mt-1">{d.tasaRetencion || 0}%</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Segmentos de Clientes</h3>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={segmentos.filter(s => s.count > 0)} dataKey="count" nameKey="nombre" cx="50%" cy="50%" outerRadius={100} innerRadius={50}
                    label={({ nombre, percent }: any) => `${nombre} (${(percent*100).toFixed(0)}%)`}>
                    {segmentos.map((s, i) => <Cell key={i} fill={SEG_COLORS[s.nombre] || '#6b7280'} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Valor por Segmento</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={segmentos.filter(s => s.valor > 0)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="nombre" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Bar dataKey="valor" name="Valor">
                    {segmentos.map((s, i) => <Cell key={i} fill={SEG_COLORS[s.nombre] || '#6b7280'} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Top 10 Clientes por CLV</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b dark:border-gray-700">
                    <th className="text-left px-3 py-2">#</th>
                    <th className="text-left px-3 py-2">Cliente</th>
                    <th className="text-right px-3 py-2">CLV</th>
                    <th className="text-right px-3 py-2">Facturado</th>
                    <th className="text-right px-3 py-2">Ticket Medio</th>
                    <th className="text-center px-3 py-2">Segmento</th>
                  </tr>
                </thead>
                <tbody>
                  {ranking.slice(0, 10).map((c: any, i: number) => (
                    <tr key={c.id} className="border-b dark:border-gray-700">
                      <td className="px-3 py-2 font-medium">{i + 1}</td>
                      <td className="px-3 py-2">{c.nombre}</td>
                      <td className="px-3 py-2 text-right font-medium">{fmt(c.clv)}</td>
                      <td className="px-3 py-2 text-right">{fmt(c.totalFacturado)}</td>
                      <td className="px-3 py-2 text-right">{fmt(c.ticketMedio)}</td>
                      <td className="px-3 py-2 text-center">
                        <span className="px-2 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: SEG_COLORS[c.segmento] + '20', color: SEG_COLORS[c.segmento] }}>
                          {c.segmento}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'ranking' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b dark:border-gray-700 bg-gray-50 dark:bg-gray-700">
                  <th className="text-left px-3 py-3">#</th>
                  <th className="text-left px-3 py-3">Cliente</th>
                  <th className="text-right px-3 py-3">CLV</th>
                  <th className="text-right px-3 py-3">Facturado</th>
                  <th className="text-right px-3 py-3">Cobrado</th>
                  <th className="text-right px-3 py-3">Ticket Medio</th>
                  <th className="text-right px-3 py-3">Frecuencia</th>
                  <th className="text-right px-3 py-3">Días sin comprar</th>
                  <th className="text-center px-3 py-3">Segmento</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((c: any, i: number) => (
                  <tr key={c.id} className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700">
                    <td className="px-3 py-2 font-medium text-gray-500">{i + 1}</td>
                    <td className="px-3 py-2">
                      <p className="font-medium">{c.nombre}</p>
                      <p className="text-xs text-gray-500">{c.email}</p>
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-blue-600">{fmt(c.clv)}</td>
                    <td className="px-3 py-2 text-right">{fmt(c.totalFacturado)}</td>
                    <td className="px-3 py-2 text-right">{fmt(c.totalCobrado)}</td>
                    <td className="px-3 py-2 text-right">{fmt(c.ticketMedio)}</td>
                    <td className="px-3 py-2 text-right">{c.frecuencia}/mes</td>
                    <td className="px-3 py-2 text-right">
                      <span className={c.diasDesdeUltimaCompra > 90 ? 'text-red-600' : c.diasDesdeUltimaCompra > 60 ? 'text-amber-600' : 'text-green-600'}>
                        {c.diasDesdeUltimaCompra}d
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className="px-2 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: SEG_COLORS[c.segmento] + '20', color: SEG_COLORS[c.segmento] }}>
                        {c.segmento}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
