import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const ACCIONES = ['CREAR', 'MODIFICAR', 'ELIMINAR', 'LOGIN', 'LOGOUT', 'EXPORTAR', 'IMPRIMIR', 'APROBAR', 'RECHAZAR', 'VER'];
const ENTIDADES = ['FACTURA', 'PRESUPUESTO', 'CLIENTE', 'ARTICULO', 'PEDIDO', 'ALBARAN', 'COBRO', 'PROVEEDOR', 'USUARIO', 'CONFIG'];

const ACCION_COLORES: Record<string, string> = {
  CREAR: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400',
  MODIFICAR: 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400',
  ELIMINAR: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400',
  LOGIN: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-400',
  LOGOUT: 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-300',
  EXPORTAR: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400',
  IMPRIMIR: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-400',
  APROBAR: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-400',
  RECHAZAR: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-400',
  VER: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-400',
};

const ACCION_ICONOS: Record<string, string> = {
  CREAR: '+', MODIFICAR: '~', ELIMINAR: 'x', LOGIN: '>', LOGOUT: '<',
  EXPORTAR: '↓', IMPRIMIR: '⎙', APROBAR: '✓', RECHAZAR: '✗', VER: '◉',
};

const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

export default function ActividadPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [pagina, setPagina] = useState(1);
  const [paginas, setPaginas] = useState(1);
  const [resumen, setResumen] = useState<any>(null);
  const [activos, setActivos] = useState<any[]>([]);
  const [filtros, setFiltros] = useState({ accion: '', entidad: '', usuarioId: '', desde: '', hasta: '', search: '' });
  const [tab, setTab] = useState<'feed' | 'resumen' | 'entidad'>('feed');
  const [entidadDetalle, setEntidadDetalle] = useState<{ entidad: string; id: string } | null>(null);
  const [entidadLogs, setEntidadLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const cargarLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(pagina), limit: '30' });
      if (filtros.accion) params.set('accion', filtros.accion);
      if (filtros.entidad) params.set('entidad', filtros.entidad);
      if (filtros.usuarioId) params.set('usuarioId', filtros.usuarioId);
      if (filtros.desde) params.set('desde', filtros.desde);
      if (filtros.hasta) params.set('hasta', filtros.hasta);
      if (filtros.search) params.set('search', filtros.search);
      const r = await fetch(`${API}/audit?${params}`, { headers: headers() });
      const data = await r.json();
      setLogs(data.logs || []);
      setTotal(data.total || 0);
      setPaginas(data.paginas || 1);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, [pagina, filtros]);

  const cargarResumen = useCallback(async () => {
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${API}/audit/resumen`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/audit/usuarios-activos`, { headers: headers() }).then(r => r.json()),
      ]);
      setResumen(r1);
      setActivos(Array.isArray(r2) ? r2 : []);
    } catch (err) { console.error(err); }
  }, []);

  const cargarEntidad = useCallback(async (entidad: string, id: string) => {
    try {
      const r = await fetch(`${API}/audit/actividad/${entidad}/${id}`, { headers: headers() });
      const data = await r.json();
      setEntidadLogs(Array.isArray(data) ? data : []);
      setEntidadDetalle({ entidad, id });
      setTab('entidad');
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => { cargarLogs(); }, [cargarLogs]);
  useEffect(() => { cargarResumen(); }, [cargarResumen]);

  const exportCSV = () => {
    const csv = ['Fecha,Usuario,Acción,Entidad,ID Entidad,IP']
      .concat(logs.map(l => {
        const u = l.usuario ? `${l.usuario.nombre || ''} ${l.usuario.apellidos || ''}`.trim() : 'Sistema';
        return `${new Date(l.createdAt).toLocaleString('es-ES')},${u},${l.accion},${l.entidad},${l.entidadId || ''},${l.ip || ''}`;
      }))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `actividad_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
  };

  const fmtFecha = (d: string) => {
    const f = new Date(d);
    const ahora = new Date();
    const diff = ahora.getTime() - f.getTime();
    if (diff < 60000) return 'Hace un momento';
    if (diff < 3600000) return `Hace ${Math.floor(diff / 60000)} min`;
    if (diff < 86400000) return `Hace ${Math.floor(diff / 3600000)}h`;
    return f.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const iniciales = (u: any) => {
    if (!u) return '?';
    const n = u.nombre || '';
    const a = u.apellidos || '';
    return (n.charAt(0) + a.charAt(0)).toUpperCase() || u.email?.charAt(0)?.toUpperCase() || '?';
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Registro de Actividad</h1>
          <p className="text-sm text-gray-500">Auditoría completa de todas las acciones del sistema</p>
        </div>
        <button onClick={exportCSV} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700">Exportar CSV</button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard label="Acciones hoy" value={resumen?.totalHoy || 0} color="blue" />
        <SummaryCard label="Acciones semana" value={resumen?.totalSemana || 0} color="green" />
        <SummaryCard label="Usuarios activos" value={activos.length} color="purple" />
        <SummaryCard label="Usuario más activo" value={resumen?.porUsuario?.[0]?.nombre || '-'} sub={resumen?.porUsuario?.[0]?.total ? `${resumen.porUsuario[0].total} acciones` : undefined} color="amber" />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {(['feed', 'resumen', 'entidad'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}>
            {t === 'feed' ? 'Timeline' : t === 'resumen' ? 'Análisis' : 'Por Entidad'}
          </button>
        ))}
      </div>

      {tab === 'feed' && (
        <>
          {/* Filters */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4">
            <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
              <input type="text" placeholder="Buscar..." value={filtros.search} onChange={e => { setFiltros({ ...filtros, search: e.target.value }); setPagina(1); }} className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <select value={filtros.accion} onChange={e => { setFiltros({ ...filtros, accion: e.target.value }); setPagina(1); }} className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                <option value="">Todas las acciones</option>
                {ACCIONES.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
              <select value={filtros.entidad} onChange={e => { setFiltros({ ...filtros, entidad: e.target.value }); setPagina(1); }} className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                <option value="">Todas las entidades</option>
                {ENTIDADES.map(e => <option key={e} value={e}>{e}</option>)}
              </select>
              <input type="date" value={filtros.desde} onChange={e => { setFiltros({ ...filtros, desde: e.target.value }); setPagina(1); }} className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <input type="date" value={filtros.hasta} onChange={e => { setFiltros({ ...filtros, hasta: e.target.value }); setPagina(1); }} className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <button onClick={() => { setFiltros({ accion: '', entidad: '', usuarioId: '', desde: '', hasta: '', search: '' }); setPagina(1); }} className="border rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700">Limpiar</button>
            </div>
          </div>

          {/* Timeline */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow">
            {loading ? (
              <div className="p-8 text-center text-gray-500">Cargando...</div>
            ) : logs.length === 0 ? (
              <div className="p-8 text-center text-gray-500">No hay registros de actividad</div>
            ) : (
              <div className="divide-y dark:divide-gray-700">
                {logs.map(log => (
                  <div key={log.id} className="p-4 hover:bg-gray-50 dark:hover:bg-gray-700/50 flex items-start gap-4">
                    <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 font-semibold text-sm shrink-0">
                      {iniciales(log.usuario)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-gray-900 dark:text-white text-sm">
                          {log.usuario ? `${log.usuario.nombre || ''} ${log.usuario.apellidos || ''}`.trim() || log.usuario.email : 'Sistema'}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACCION_COLORES[log.accion] || 'bg-gray-100 text-gray-700'}`}>
                          {ACCION_ICONOS[log.accion] || '•'} {log.accion}
                        </span>
                        <button onClick={() => cargarEntidad(log.entidad, log.entidadId || '')} className="text-xs text-blue-600 hover:underline font-medium">
                          {log.entidad}{log.entidadId ? ` #${log.entidadId.substring(0, 8)}` : ''}
                        </button>
                      </div>
                      {log.datos?.descripcion && <p className="text-sm text-gray-500 mt-0.5">{log.datos.descripcion}</p>}
                      <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                        <span>{fmtFecha(log.createdAt)}</span>
                        {log.ip && <span>{log.ip}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pagination */}
            {paginas > 1 && (
              <div className="flex items-center justify-between p-4 border-t dark:border-gray-700">
                <span className="text-sm text-gray-500">{total} registros totales</span>
                <div className="flex gap-2">
                  <button disabled={pagina <= 1} onClick={() => setPagina(p => p - 1)} className="px-3 py-1.5 border rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-gray-700">Anterior</button>
                  <span className="px-3 py-1.5 text-sm text-gray-600">{pagina} / {paginas}</span>
                  <button disabled={pagina >= paginas} onClick={() => setPagina(p => p + 1)} className="px-3 py-1.5 border rounded-lg text-sm disabled:opacity-40 hover:bg-gray-50 dark:hover:bg-gray-700">Siguiente</button>
                </div>
              </div>
            )}
          </div>

          {/* Active users */}
          {activos.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-3">Usuarios Activos (últimos 30 min)</h3>
              <div className="flex flex-wrap gap-3">
                {activos.map((u: any) => (
                  <div key={u.usuarioId} className="flex items-center gap-2 bg-green-50 dark:bg-green-900/20 rounded-lg px-3 py-2">
                    <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                    <span className="text-sm font-medium text-gray-900 dark:text-white">{u.nombre} {u.apellidos}</span>
                    <span className="text-xs text-gray-500">{u.accion} {u.entidad}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {tab === 'resumen' && resumen && (
        <>
          {/* Activity by action type */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Acciones (últimos 7 días)</h3>
              <div className="space-y-3">
                {resumen.porAccion?.sort((a: any, b: any) => b.count - a.count).map((a: any) => {
                  const max = Math.max(...resumen.porAccion.map((x: any) => x.count));
                  const pct = max > 0 ? (a.count / max * 100) : 0;
                  return (
                    <div key={a.accion}>
                      <div className="flex items-center justify-between mb-1">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACCION_COLORES[a.accion] || 'bg-gray-100'}`}>{a.accion}</span>
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{a.count}</span>
                      </div>
                      <div className="w-full h-2 bg-gray-100 dark:bg-gray-700 rounded-full"><div className="h-2 bg-blue-500 rounded-full transition-all" style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Entidades más activas</h3>
              <div className="space-y-3">
                {resumen.porEntidad?.map((e: any) => {
                  const max = Math.max(...resumen.porEntidad.map((x: any) => x.count));
                  const pct = max > 0 ? (e.count / max * 100) : 0;
                  return (
                    <div key={e.entidad}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{e.entidad}</span>
                        <span className="text-sm text-gray-500">{e.count}</span>
                      </div>
                      <div className="w-full h-2 bg-gray-100 dark:bg-gray-700 rounded-full"><div className="h-2 bg-green-500 rounded-full transition-all" style={{ width: `${pct}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Top users */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Usuarios más activos</h3>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {resumen.porUsuario?.map((u: any, i: number) => (
                <div key={u.usuarioId || i} className="text-center p-4 rounded-lg bg-gray-50 dark:bg-gray-700">
                  <div className="w-12 h-12 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center text-blue-600 font-semibold mx-auto mb-2">
                    {u.nombre?.charAt(0)?.toUpperCase() || '?'}
                  </div>
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{u.nombre}</p>
                  <p className="text-lg font-bold text-blue-600">{u.total}</p>
                  <p className="text-xs text-gray-500">acciones</p>
                </div>
              ))}
            </div>
          </div>

          {/* Activity heatmap */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Mapa de Actividad (últimos 7 días)</h3>
            <Heatmap data={resumen.heatmap || []} />
          </div>
        </>
      )}

      {tab === 'entidad' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
          {entidadDetalle ? (
            <>
              <div className="flex items-center gap-3 mb-4">
                <button onClick={() => setTab('feed')} className="text-sm text-blue-600 hover:underline">&larr; Volver</button>
                <h3 className="font-semibold text-gray-900 dark:text-white">
                  Historial: {entidadDetalle.entidad} #{entidadDetalle.id?.substring(0, 12)}
                </h3>
              </div>
              {entidadLogs.length === 0 ? (
                <p className="text-gray-500 text-center py-8">No hay actividad registrada para esta entidad</p>
              ) : (
                <div className="relative pl-6 border-l-2 border-blue-200 dark:border-blue-800 space-y-6">
                  {entidadLogs.map(log => (
                    <div key={log.id} className="relative">
                      <div className="absolute -left-[31px] w-4 h-4 rounded-full bg-blue-500 border-2 border-white dark:border-gray-800" />
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ACCION_COLORES[log.accion] || 'bg-gray-100'}`}>{log.accion}</span>
                        <span className="text-sm font-medium text-gray-900 dark:text-white">
                          {log.usuario ? `${log.usuario.nombre || ''} ${log.usuario.apellidos || ''}`.trim() || log.usuario.email : 'Sistema'}
                        </span>
                        <span className="text-xs text-gray-400">{new Date(log.createdAt).toLocaleString('es-ES')}</span>
                      </div>
                      {log.datos && (
                        <pre className="mt-1 text-xs bg-gray-50 dark:bg-gray-700 rounded p-2 overflow-x-auto max-h-32">{JSON.stringify(log.datos, null, 2)}</pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12 text-gray-500">
              <p>Haz clic en una entidad del timeline para ver su historial completo</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color: string }) {
  const bg: Record<string, string> = { blue: 'bg-blue-50 dark:bg-blue-900/20', green: 'bg-green-50 dark:bg-green-900/20', purple: 'bg-purple-50 dark:bg-purple-900/20', amber: 'bg-amber-50 dark:bg-amber-900/20' };
  const text: Record<string, string> = { blue: 'text-blue-600', green: 'text-green-600', purple: 'text-purple-600', amber: 'text-amber-600' };
  return (
    <div className={`${bg[color] || bg.blue} rounded-xl p-4`}>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
      <p className={`text-xl font-bold mt-1 ${text[color] || text.blue} truncate`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function Heatmap({ data }: { data: any[] }) {
  const grid: Record<string, number> = {};
  let maxVal = 1;
  data.forEach((d: any) => {
    const key = `${d.dia}-${d.hora}`;
    grid[key] = d.total;
    if (d.total > maxVal) maxVal = d.total;
  });

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[600px]">
        <div className="flex items-center gap-1 mb-1 pl-12">
          {Array.from({ length: 24 }, (_, h) => (
            <div key={h} className="w-6 text-center text-[10px] text-gray-400">{h}</div>
          ))}
        </div>
        {DIAS.map((dia, d) => (
          <div key={d} className="flex items-center gap-1 mb-1">
            <span className="w-10 text-xs text-gray-500 text-right pr-1">{dia}</span>
            {Array.from({ length: 24 }, (_, h) => {
              const val = grid[`${d}-${h}`] || 0;
              const intensity = val > 0 ? Math.max(0.15, val / maxVal) : 0;
              return (
                <div
                  key={h}
                  className="w-6 h-6 rounded-sm transition-colors"
                  style={{ backgroundColor: val > 0 ? `rgba(59, 130, 246, ${intensity})` : 'rgba(0,0,0,0.04)' }}
                  title={`${dia} ${h}:00 — ${val} acciones`}
                />
              );
            })}
          </div>
        ))}
        <div className="flex items-center gap-2 mt-3 pl-12">
          <span className="text-xs text-gray-400">Menos</span>
          {[0, 0.2, 0.4, 0.6, 0.8, 1].map(i => (
            <div key={i} className="w-4 h-4 rounded-sm" style={{ backgroundColor: i === 0 ? 'rgba(0,0,0,0.04)' : `rgba(59, 130, 246, ${i})` }} />
          ))}
          <span className="text-xs text-gray-400">Más</span>
        </div>
      </div>
    </div>
  );
}
