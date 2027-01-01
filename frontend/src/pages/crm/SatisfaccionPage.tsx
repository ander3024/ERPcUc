import { useState, useEffect, useCallback } from 'react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const NPS_COLORS = { promotor: '#10b981', pasivo: '#f59e0b', detractor: '#ef4444' };

export default function SatisfaccionPage() {
  const [tab, setTab] = useState<'dashboard' | 'encuestas' | 'enviar'>('dashboard');
  const [dashboard, setDashboard] = useState<any>(null);
  const [encuestas, setEncuestas] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [modalEnvio, setModalEnvio] = useState(false);
  const [clientes, setClientes] = useState<any[]>([]);
  const [selectedClientes, setSelectedClientes] = useState<string[]>([]);
  const [tipoEncuesta, setTipoEncuesta] = useState('NPS');
  const [enviando, setEnviando] = useState(false);

  const cargarDashboard = useCallback(async () => {
    try {
      const r = await fetch(`${API}/satisfaccion/dashboard`, { headers: headers() });
      setDashboard(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  const cargarEncuestas = useCallback(async () => {
    try {
      const r = await fetch(`${API}/satisfaccion?page=${page}&limit=20`, { headers: headers() });
      const data = await r.json();
      setEncuestas(data.encuestas || []);
      setTotal(data.total || 0);
    } catch (err) { console.error(err); }
  }, [page]);

  const cargarClientes = useCallback(async () => {
    try {
      const r = await fetch(`${API}/clientes?limit=500`, { headers: headers() });
      const data = await r.json();
      setClientes(data.clientes || data || []);
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => {
    Promise.all([cargarDashboard(), cargarEncuestas()]).then(() => setLoading(false));
  }, [cargarDashboard, cargarEncuestas]);

  const enviarMasivo = async () => {
    if (selectedClientes.length === 0) return;
    setEnviando(true);
    try {
      await fetch(`${API}/satisfaccion/enviar-masivo`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ clienteIds: selectedClientes, tipo: tipoEncuesta })
      });
      setModalEnvio(false);
      setSelectedClientes([]);
      cargarEncuestas();
      cargarDashboard();
    } catch (err) { console.error(err); }
    setEnviando(false);
  };

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando...</div>;

  const d = dashboard || {};
  const npsData = [
    { name: 'Promotores', value: d.promotores || 0, color: NPS_COLORS.promotor },
    { name: 'Pasivos', value: d.pasivos || 0, color: NPS_COLORS.pasivo },
    { name: 'Detractores', value: d.detractores || 0, color: NPS_COLORS.detractor }
  ];

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Satisfacción del Cliente</h1>
          <p className="text-sm text-gray-500">NPS, encuestas y feedback</p>
        </div>
        <button onClick={() => { setModalEnvio(true); cargarClientes(); }} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
          Enviar Encuestas
        </button>
      </div>

      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {(['dashboard', 'encuestas'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-blue-600' : 'text-gray-600'}`}>
            {t === 'dashboard' ? 'Dashboard NPS' : 'Encuestas'}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <NPSGauge nps={d.nps || 0} />
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4 text-center">
              <p className="text-3xl font-bold text-blue-600">{d.satisfaccion || 0}</p>
              <p className="text-sm text-gray-500">Satisfacción Media</p>
              <p className="text-xs text-gray-400">/10</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4 text-center">
              <p className="text-3xl font-bold text-green-600">{d.total || 0}</p>
              <p className="text-sm text-gray-500">Respuestas</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4 text-center">
              <p className="text-3xl font-bold text-purple-600">{d.tasaRespuesta || 0}%</p>
              <p className="text-sm text-gray-500">Tasa Respuesta</p>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4 text-center">
              <div className="flex justify-center gap-3 text-sm">
                <span className="text-green-600 font-bold">{d.promotores || 0}P</span>
                <span className="text-amber-600 font-bold">{d.pasivos || 0}N</span>
                <span className="text-red-600 font-bold">{d.detractores || 0}D</span>
              </div>
              <p className="text-sm text-gray-500 mt-1">Distribución</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Distribución NPS</h3>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie data={npsData.filter(d => d.value > 0)} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} innerRadius={50} label={({ name, percent }: any) => `${name} (${(percent * 100).toFixed(0)}%)`}>
                    {npsData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Evolución NPS</h3>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={(d.evolucion || []).reverse()}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                  <YAxis domain={[-100, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="nps" stroke="#3b82f6" strokeWidth={3} dot={{ fill: '#3b82f6', r: 5 }} name="NPS" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {(d.porTipo || []).length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Por Tipo de Encuesta</h3>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={d.porTipo}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="tipo" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="promotores" fill={NPS_COLORS.promotor} name="Promotores" stackId="a" />
                  <Bar dataKey="detractores" fill={NPS_COLORS.detractor} name="Detractores" stackId="a" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}

      {tab === 'encuestas' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
                <th className="text-left py-3 px-4">Cliente</th>
                <th className="text-left py-3 px-4">Tipo</th>
                <th className="text-center py-3 px-4">Puntuación</th>
                <th className="text-left py-3 px-4">Estado</th>
                <th className="text-left py-3 px-4">Comentario</th>
                <th className="text-left py-3 px-4">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {encuestas.map(e => (
                <tr key={e.id} className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700">
                  <td className="py-3 px-4 font-medium">{e.cliente?.nombre || '-'}</td>
                  <td className="py-3 px-4">
                    <span className="px-2 py-1 rounded-full text-xs bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300">{e.tipo}</span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    {e.puntuacion !== null ? (
                      <span className={`text-lg font-bold ${e.puntuacion >= 9 ? 'text-green-600' : e.puntuacion >= 7 ? 'text-amber-600' : 'text-red-600'}`}>
                        {e.puntuacion}
                      </span>
                    ) : '-'}
                  </td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-1 rounded-full text-xs ${e.estado === 'RESPONDIDA' ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' : e.estado === 'EXPIRADA' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300'}`}>
                      {e.estado}
                    </span>
                  </td>
                  <td className="py-3 px-4 max-w-xs truncate">{e.comentario || '-'}</td>
                  <td className="py-3 px-4 text-gray-500">{new Date(e.createdAt).toLocaleDateString('es-ES')}</td>
                </tr>
              ))}
              {encuestas.length === 0 && <tr><td colSpan={6} className="py-8 text-center text-gray-500">No hay encuestas</td></tr>}
            </tbody>
          </table>
          {total > 20 && (
            <div className="flex justify-center gap-2 p-4">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-1 rounded border disabled:opacity-50">Anterior</button>
              <span className="px-3 py-1 text-sm">Página {page} de {Math.ceil(total / 20)}</span>
              <button onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / 20)} className="px-3 py-1 rounded border disabled:opacity-50">Siguiente</button>
            </div>
          )}
        </div>
      )}

      {modalEnvio && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg max-h-[80vh] overflow-y-auto p-6">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Enviar Encuestas</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Tipo de Encuesta</label>
                <select value={tipoEncuesta} onChange={e => setTipoEncuesta(e.target.value)} className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700">
                  <option value="NPS">NPS (Net Promoter Score)</option>
                  <option value="POST_VENTA">Post-Venta</option>
                  <option value="POST_SOPORTE">Post-Soporte</option>
                  <option value="PERIODICA">Periódica</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Seleccionar Clientes ({selectedClientes.length})</label>
                <div className="border rounded-lg max-h-60 overflow-y-auto">
                  {clientes.map(c => (
                    <label key={c.id} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">
                      <input type="checkbox" checked={selectedClientes.includes(c.id)} onChange={e => {
                        if (e.target.checked) setSelectedClientes(prev => [...prev, c.id]);
                        else setSelectedClientes(prev => prev.filter(id => id !== c.id));
                      }} />
                      <span className="text-sm">{c.nombre}</span>
                    </label>
                  ))}
                </div>
                <button onClick={() => setSelectedClientes(clientes.map((c: any) => c.id))} className="text-xs text-blue-600 mt-1">Seleccionar todos</button>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setModalEnvio(false)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={enviarMasivo} disabled={enviando || selectedClientes.length === 0} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
                {enviando ? 'Enviando...' : `Enviar a ${selectedClientes.length} clientes`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NPSGauge({ nps }: { nps: number }) {
  const color = nps >= 50 ? '#10b981' : nps >= 0 ? '#f59e0b' : '#ef4444';
  const label = nps >= 50 ? 'Excelente' : nps >= 0 ? 'Bueno' : 'Necesita Mejora';
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4 text-center">
      <div className="relative w-24 h-24 mx-auto">
        <svg viewBox="0 0 36 36" className="w-24 h-24 transform -rotate-90">
          <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#e5e7eb" strokeWidth="3" />
          <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke={color} strokeWidth="3" strokeDasharray={`${Math.max(0, (nps + 100) / 2)}, 100`} strokeLinecap="round" />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-bold" style={{ color }}>{nps}</span>
        </div>
      </div>
      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mt-1">NPS</p>
      <p className="text-xs" style={{ color }}>{label}</p>
    </div>
  );
}
