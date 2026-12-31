import { useState, useEffect } from 'react';
import { Shield, Search, RefreshCw, ChevronLeft, ChevronRight, Filter, Eye } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

interface LogEntry {
  id: string; accion: string; entidad: string; entidadId?: string;
  datos?: any; datosAnteriores?: any; ip?: string; createdAt: string;
  usuario?: { nombre: string; apellidos: string; email: string };
}
interface Stats { totalHoy: number; totalSemana: number; porAccion: { accion: string; count: number }[]; porEntidad: { entidad: string; count: number }[]; }

const ACCION_COLOR: Record<string, string> = {
  CREAR: 'bg-green-500/20 text-green-400',
  MODIFICAR: 'bg-blue-500/20 text-blue-400',
  ELIMINAR: 'bg-red-500/20 text-red-400',
  LOGIN: 'bg-indigo-500/20 text-indigo-400',
  LOGOUT: 'bg-slate-500/20 text-slate-400',
  EXPORTAR: 'bg-amber-500/20 text-amber-400',
  IMPRIMIR: 'bg-purple-500/20 text-purple-400',
};

export default function AuditLogPage() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [paginas, setPaginas] = useState(1);
  const [loading, setLoading] = useState(true);
  const [filtros, setFiltros] = useState({ entidad: '', accion: '', search: '' });
  const [detalle, setDetalle] = useState<LogEntry | null>(null);

  const cargar = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '30' });
      if (filtros.entidad) qs.set('entidad', filtros.entidad);
      if (filtros.accion) qs.set('accion', filtros.accion);

      const [logsRes, statsRes] = await Promise.all([
        fetch(`${API}/audit?${qs}`, { headers: hdrs() }),
        fetch(`${API}/audit/stats`, { headers: hdrs() }),
      ]);
      if (logsRes.ok) { const d = await logsRes.json(); setLogs(d.logs); setTotal(d.total); setPaginas(d.paginas); }
      if (statsRes.ok) setStats(await statsRes.json());
    } catch { toast.error('Error al cargar auditoría'); }
    setLoading(false);
  };

  useEffect(() => { cargar(); }, [page, filtros.entidad, filtros.accion]);

  const entidades = [...new Set(logs.map(l => l.entidad))].sort();

  return (
    <div className="flex flex-col h-full p-6 gap-5 overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-amber-400" />Log de auditoría
          </h1>
          <p className="text-slate-400 text-sm mt-1">Registro de todas las acciones del sistema</p>
        </div>
        <button onClick={cargar} disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-lg text-sm">
          <RefreshCw className={'w-4 h-4 ' + (loading ? 'animate-spin' : '')} />Actualizar
        </button>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-800 border border-amber-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Acciones hoy</div>
            <div className="text-2xl font-bold text-amber-400">{stats.totalHoy}</div>
          </div>
          <div className="bg-slate-800 border border-blue-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Última semana</div>
            <div className="text-2xl font-bold text-blue-400">{stats.totalSemana}</div>
          </div>
          <div className="bg-slate-800 border border-green-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Top acción</div>
            <div className="text-lg font-bold text-green-400">{stats.porAccion.sort((a, b) => b.count - a.count)[0]?.accion || '-'}</div>
            <div className="text-xs text-slate-500">{stats.porAccion[0]?.count || 0} veces</div>
          </div>
          <div className="bg-slate-800 border border-indigo-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Entidad más activa</div>
            <div className="text-lg font-bold text-indigo-400">{stats.porEntidad[0]?.entidad || '-'}</div>
            <div className="text-xs text-slate-500">{stats.porEntidad[0]?.count || 0} cambios</div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex gap-3 items-center">
        <Filter className="w-4 h-4 text-slate-500" />
        <select value={filtros.accion} onChange={e => { setPage(1); setFiltros(f => ({ ...f, accion: e.target.value })); }}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
          <option value="">Todas las acciones</option>
          {['CREAR', 'MODIFICAR', 'ELIMINAR', 'LOGIN', 'LOGOUT', 'EXPORTAR', 'IMPRIMIR'].map(a => <option key={a} value={a}>{a}</option>)}
        </select>
        <select value={filtros.entidad} onChange={e => { setPage(1); setFiltros(f => ({ ...f, entidad: e.target.value })); }}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
          <option value="">Todas las entidades</option>
          {entidades.map(e => <option key={e} value={e}>{e}</option>)}
        </select>
        <span className="text-xs text-slate-500 ml-auto">{total} registros</span>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-700/30">
                {['Fecha', 'Usuario', 'Acción', 'Entidad', 'ID', 'IP', ''].map(h => (
                  <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {logs.map(log => (
                <tr key={log.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                  <td className="px-4 py-2.5 text-slate-400 text-xs whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </td>
                  <td className="px-4 py-2.5 text-white text-xs">
                    {log.usuario ? `${log.usuario.nombre} ${log.usuario.apellidos}` : <span className="text-slate-500">Sistema</span>}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${ACCION_COLOR[log.accion] || 'bg-slate-500/20 text-slate-400'}`}>{log.accion}</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-300 text-xs">{log.entidad}</td>
                  <td className="px-4 py-2.5 text-slate-500 text-xs font-mono">{log.entidadId?.slice(0, 8) || '-'}</td>
                  <td className="px-4 py-2.5 text-slate-600 text-xs">{log.ip || '-'}</td>
                  <td className="px-4 py-2.5">
                    {(log.datos || log.datosAnteriores) && (
                      <button onClick={() => setDetalle(log)} className="p-1 bg-slate-700 rounded hover:bg-slate-600 text-slate-400">
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!logs.length && (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">No hay registros de auditoría</td></tr>
              )}
            </tbody>
          </table>
          {paginas > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-700">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="flex items-center gap-1 text-xs text-slate-400 disabled:opacity-30">
                <ChevronLeft className="w-4 h-4" />Anterior
              </button>
              <span className="text-xs text-slate-500">Página {page} de {paginas}</span>
              <button onClick={() => setPage(p => Math.min(paginas, p + 1))} disabled={page === paginas}
                className="flex items-center gap-1 text-xs text-slate-400 disabled:opacity-30">
                Siguiente<ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Detail modal */}
      {detalle && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setDetalle(null)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-2xl p-6 max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-white">Detalle de auditoría</h3>
              <button onClick={() => setDetalle(null)} className="text-slate-400 hover:text-white text-xl">&times;</button>
            </div>
            <div className="grid grid-cols-2 gap-4 mb-4 text-sm">
              <div><span className="text-slate-500">Acción:</span> <span className={`ml-2 px-2 py-0.5 rounded-full text-xs ${ACCION_COLOR[detalle.accion]}`}>{detalle.accion}</span></div>
              <div><span className="text-slate-500">Entidad:</span> <span className="text-white ml-2">{detalle.entidad}</span></div>
              <div><span className="text-slate-500">Usuario:</span> <span className="text-white ml-2">{detalle.usuario?.nombre} {detalle.usuario?.apellidos}</span></div>
              <div><span className="text-slate-500">Fecha:</span> <span className="text-white ml-2">{new Date(detalle.createdAt).toLocaleString('es-ES')}</span></div>
            </div>
            {detalle.datosAnteriores && (
              <div className="mb-4">
                <h4 className="text-xs text-red-400 font-semibold mb-1 uppercase">Datos anteriores</h4>
                <pre className="bg-slate-900 rounded-lg p-3 text-xs text-slate-300 overflow-x-auto max-h-48">{JSON.stringify(detalle.datosAnteriores, null, 2)}</pre>
              </div>
            )}
            {detalle.datos && (
              <div>
                <h4 className="text-xs text-green-400 font-semibold mb-1 uppercase">Datos nuevos</h4>
                <pre className="bg-slate-900 rounded-lg p-3 text-xs text-slate-300 overflow-x-auto max-h-48">{JSON.stringify(detalle.datos, null, 2)}</pre>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
