import { useState, useEffect, useCallback } from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const ACCION_COLORS: Record<string, string> = {
  CREAR: 'bg-green-100 text-green-700', ACTUALIZAR: 'bg-blue-100 text-blue-700',
  ELIMINAR: 'bg-red-100 text-red-700', LOGIN: 'bg-purple-100 text-purple-700',
};

export default function AuditoriaAvanzadaPage() {
  const [tab, setTab] = useState<'historial' | 'estadisticas'>('historial');
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [filtros, setFiltros] = useState({ entidad: '', usuarioId: '', accion: '', fechaDesde: '', fechaHasta: '' });
  const [stats, setStats] = useState<any>(null);
  const [actividad, setActividad] = useState<any[]>([]);
  const [diffModal, setDiffModal] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const cargarHistorial = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '30' });
      Object.entries(filtros).forEach(([k, v]) => { if (v) params.set(k, v); });
      const r = await fetch(`${API}/auditoria-avanzada/historial?${params}`, { headers: headers() });
      const data = await r.json();
      setLogs(data.logs || []);
      setTotal(data.total || 0);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, [page, filtros]);

  const cargarStats = useCallback(async () => {
    try {
      const [s, a] = await Promise.all([
        fetch(`${API}/auditoria-avanzada/estadisticas`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/auditoria-avanzada/actividad-usuario`, { headers: headers() }).then(r => r.json()),
      ]);
      setStats(s);
      setActividad(Array.isArray(a) ? a : []);
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => { cargarHistorial(); }, [cargarHistorial]);
  useEffect(() => { if (tab === 'estadisticas') cargarStats(); }, [tab, cargarStats]);

  const verDiff = async (auditId: string) => {
    const r = await fetch(`${API}/auditoria-avanzada/diff/${auditId}`, { headers: headers() });
    setDiffModal(await r.json());
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Auditoría Avanzada</h1>
        <p className="text-sm text-gray-500">Registro detallado de cambios con diff por campo</p>
      </div>

      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {(['historial', 'estadisticas'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-blue-600' : 'text-gray-600'}`}>
            {t === 'historial' ? 'Historial' : 'Estadísticas'}
          </button>
        ))}
      </div>

      {tab === 'historial' && (
        <>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              <input placeholder="Entidad" value={filtros.entidad} onChange={e => setFiltros(f => ({ ...f, entidad: e.target.value }))}
                className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700" />
              <select value={filtros.accion} onChange={e => setFiltros(f => ({ ...f, accion: e.target.value }))}
                className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700">
                <option value="">Todas las acciones</option>
                <option value="CREAR">Crear</option>
                <option value="ACTUALIZAR">Actualizar</option>
                <option value="ELIMINAR">Eliminar</option>
                <option value="LOGIN">Login</option>
              </select>
              <input type="date" value={filtros.fechaDesde} onChange={e => setFiltros(f => ({ ...f, fechaDesde: e.target.value }))}
                className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700" />
              <input type="date" value={filtros.fechaHasta} onChange={e => setFiltros(f => ({ ...f, fechaHasta: e.target.value }))}
                className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700" />
              <button onClick={() => { setPage(1); cargarHistorial(); }}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Filtrar</button>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow">
            {loading ? (
              <div className="p-8 text-center text-gray-500">Cargando...</div>
            ) : logs.length === 0 ? (
              <div className="p-8 text-center text-gray-500">No hay registros de auditoría</div>
            ) : (
              <div className="divide-y dark:divide-gray-700">
                {logs.map(log => (
                  <div key={log.id} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer" onClick={() => verDiff(log.id)}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${ACCION_COLORS[log.accion] || 'bg-gray-100 text-gray-700'}`}>
                          {log.accion}
                        </span>
                        <span className="font-medium text-gray-900 dark:text-white">{log.entidad}</span>
                        {log.entidadId && <span className="text-xs text-gray-500 font-mono">{log.entidadId.slice(0, 12)}...</span>}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm text-gray-600 dark:text-gray-400">
                          {log.usuario ? `${log.usuario.nombre} ${log.usuario.apellidos}` : 'Sistema'}
                        </span>
                        <span className="text-xs text-gray-500">
                          {new Date(log.createdAt).toLocaleString('es-ES')}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {total > 30 && (
              <div className="flex items-center justify-center gap-2 p-4 border-t dark:border-gray-700">
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                  className="px-3 py-1 border rounded text-sm disabled:opacity-50">Anterior</button>
                <span className="text-sm text-gray-500">Página {page} de {Math.ceil(total / 30)}</span>
                <button onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(total / 30)}
                  className="px-3 py-1 border rounded text-sm disabled:opacity-50">Siguiente</button>
              </div>
            )}
          </div>
        </>
      )}

      {tab === 'estadisticas' && stats && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4">
              <p className="text-xs font-medium text-gray-500 uppercase">Cambios Hoy</p>
              <p className="text-2xl font-bold text-blue-600 mt-1">{stats.cambiosHoy}</p>
            </div>
            <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4">
              <p className="text-xs font-medium text-gray-500 uppercase">Cambios (30d)</p>
              <p className="text-2xl font-bold text-green-600 mt-1">{stats.cambiosMes}</p>
            </div>
            <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-4">
              <p className="text-xs font-medium text-gray-500 uppercase">Entidades</p>
              <p className="text-2xl font-bold text-purple-600 mt-1">{stats.entidadesModificadas?.length || 0}</p>
            </div>
          </div>

          {stats.evolucion && stats.evolucion.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold mb-4">Actividad (últimos 30 días)</h3>
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={stats.evolucion}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="dia" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#3b82f6" fill="#93c5fd" name="Cambios" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold mb-4">Top Entidades Modificadas</h3>
              <div className="space-y-2">
                {(stats.entidadesModificadas || []).map((e: any, i: number) => (
                  <div key={i} className="flex items-center justify-between p-2">
                    <span className="font-medium text-sm">{e.entidad}</span>
                    <div className="flex items-center gap-2">
                      <div className="w-24 bg-gray-200 dark:bg-gray-600 rounded-full h-2">
                        <div className="bg-blue-500 h-2 rounded-full" style={{ width: `${Math.min(100, (e.count / (stats.entidadesModificadas[0]?.count || 1)) * 100)}%` }} />
                      </div>
                      <span className="text-sm text-gray-500 w-10 text-right">{e.count}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold mb-4">Actividad por Usuario</h3>
              <div className="space-y-2">
                {actividad.map((a, i) => (
                  <div key={i} className="flex items-center justify-between p-2">
                    <span className="font-medium text-sm">{a.usuario?.nombre} {a.usuario?.apellidos}</span>
                    <span className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium">{a.acciones}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {diffModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-2xl max-h-[80vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                Diff: {diffModal.accion} en {diffModal.entidad}
              </h3>
              <button onClick={() => setDiffModal(null)} className="text-gray-500 hover:text-gray-700 text-2xl">&times;</button>
            </div>
            {diffModal.cambios && diffModal.cambios.length > 0 ? (
              <div className="space-y-3">
                {diffModal.cambios.map((c: any, i: number) => (
                  <div key={i} className="border dark:border-gray-600 rounded-lg p-3">
                    <p className="font-medium text-sm text-gray-700 dark:text-gray-300 mb-2">{c.campo}</p>
                    <div className="grid grid-cols-2 gap-3 text-sm">
                      <div className="bg-red-50 dark:bg-red-900/20 rounded p-2">
                        <p className="text-xs text-red-600 font-medium mb-1">Antes</p>
                        <p className="text-red-800 dark:text-red-300 break-all font-mono text-xs">
                          {c.antes !== null ? String(c.antes) : <span className="italic text-gray-400">null</span>}
                        </p>
                      </div>
                      <div className="bg-green-50 dark:bg-green-900/20 rounded p-2">
                        <p className="text-xs text-green-600 font-medium mb-1">Después</p>
                        <p className="text-green-800 dark:text-green-300 break-all font-mono text-xs">
                          {c.despues !== null ? String(c.despues) : <span className="italic text-gray-400">null</span>}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-gray-500 py-4">Sin cambios de campo detectados</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
