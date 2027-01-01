import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import {
  Clock, Play, Pause, RefreshCw, CheckCircle, XCircle,
  AlertTriangle, History, X, Loader2, Calendar, Timer, Zap
} from 'lucide-react';

interface TareaProgramada {
  id: string;
  nombre: string;
  descripcion: string | null;
  tipo: string;
  cronExpresion: string;
  activa: boolean;
  ultimaEjecucion: string | null;
  proximaEjecucion: string | null;
  resultado: string | null;
  ejecuciones: EjecucionTarea[];
}

interface EjecucionTarea {
  id: string;
  tareaId: string;
  inicio: string;
  fin: string | null;
  estado: string;
  resultado: any;
  error: string | null;
  tarea?: { nombre: string; tipo: string };
}

interface HistorialResponse {
  ejecuciones: EjecucionTarea[];
  total: number;
  page: number;
  totalPages: number;
}

const TIPO_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  VENCIMIENTOS: { label: 'Vencimientos', color: 'text-red-400', bg: 'bg-red-500/15' },
  RECORDATORIOS: { label: 'Recordatorios', color: 'text-amber-400', bg: 'bg-amber-500/15' },
  FACTURACION_RECURRENTE: { label: 'Facturacion recurrente', color: 'text-blue-400', bg: 'bg-blue-500/15' },
  STOCK_MINIMO: { label: 'Stock minimo', color: 'text-orange-400', bg: 'bg-orange-500/15' },
  RESUMEN_DIARIO: { label: 'Resumen diario', color: 'text-emerald-400', bg: 'bg-emerald-500/15' },
};

const ESTADO_CONFIG: Record<string, { label: string; icon: any; color: string; bg: string }> = {
  EJECUTANDO: { label: 'Ejecutando', icon: Loader2, color: 'text-blue-400', bg: 'bg-blue-500/15' },
  COMPLETADA: { label: 'Completada', icon: CheckCircle, color: 'text-emerald-400', bg: 'bg-emerald-500/15' },
  ERROR: { label: 'Error', icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/15' },
};

function formatFecha(fecha: string | null): string {
  if (!fecha) return '-';
  const d = new Date(fecha);
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ' ' + d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

function formatDuracion(inicio: string, fin: string | null): string {
  if (!fin) return 'En curso...';
  const ms = new Date(fin).getTime() - new Date(inicio).getTime();
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`;
}

function describeCron(expr: string): string {
  const partes = expr.split(' ');
  if (partes.length !== 5) return expr;
  const [min, hora, , , diasSemana] = partes;

  if (hora === '*' && min === '0') return 'Cada hora';
  if (hora === '*' && min !== '*') return `Cada hora (min ${min})`;
  if (hora !== '*' && diasSemana === '1-5') return `Lun-Vie a las ${hora}:${min.padStart(2, '0')}`;
  if (hora !== '*' && diasSemana === '*') return `Diario a las ${hora}:${min.padStart(2, '0')}`;
  return expr;
}

export default function SchedulerPage() {
  const [tareas, setTareas] = useState<TareaProgramada[]>([]);
  const [loading, setLoading] = useState(true);
  const [ejecutando, setEjecutando] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);

  // Modal historial
  const [historialOpen, setHistorialOpen] = useState(false);
  const [historialTareaId, setHistorialTareaId] = useState<string | null>(null);
  const [historial, setHistorial] = useState<HistorialResponse | null>(null);
  const [historialLoading, setHistorialLoading] = useState(false);
  const [historialPage, setHistorialPage] = useState(1);

  const cargarTareas = async () => {
    try {
      const { data } = await api.get('/scheduler');
      setTareas(data);
    } catch (err: any) {
      toast.error('Error cargando tareas: ' + (err.response?.data?.error || err.message));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { cargarTareas(); }, []);

  const ejecutarManual = async (tareaId: string) => {
    setEjecutando(tareaId);
    try {
      const { data } = await api.post(`/scheduler/${tareaId}/ejecutar`);
      toast.success('Tarea ejecutada correctamente');
      cargarTareas();
    } catch (err: any) {
      toast.error('Error: ' + (err.response?.data?.error || err.message));
    } finally {
      setEjecutando(null);
    }
  };

  const toggleActiva = async (tareaId: string, activa: boolean) => {
    setToggling(tareaId);
    try {
      await api.patch(`/scheduler/${tareaId}`, { activa });
      toast.success(activa ? 'Tarea activada' : 'Tarea desactivada');
      cargarTareas();
    } catch (err: any) {
      toast.error('Error: ' + (err.response?.data?.error || err.message));
    } finally {
      setToggling(null);
    }
  };

  const abrirHistorial = async (tareaId?: string) => {
    setHistorialTareaId(tareaId || null);
    setHistorialOpen(true);
    setHistorialPage(1);
    await cargarHistorial(tareaId, 1);
  };

  const cargarHistorial = async (tareaId?: string | null, page = 1) => {
    setHistorialLoading(true);
    try {
      const params = new URLSearchParams();
      if (tareaId) params.set('tareaId', tareaId);
      params.set('page', String(page));
      params.set('limit', '20');
      const { data } = await api.get(`/scheduler/historial?${params}`);
      setHistorial(data);
    } catch (err: any) {
      toast.error('Error cargando historial');
    } finally {
      setHistorialLoading(false);
    }
  };

  // Estadisticas rapidas
  const tareasActivas = tareas.filter(t => t.activa).length;
  const ultimoError = tareas.find(t => t.resultado?.startsWith('ERROR'));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Tareas Programadas</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Sistema de automatizacion CRON para operaciones del ERP
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => abrirHistorial()}
            className="flex items-center gap-2 px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-sm font-medium transition-colors"
          >
            <History size={16} />
            Historial completo
          </button>
          <button
            onClick={cargarTareas}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
          >
            <RefreshCw size={16} />
            Actualizar
          </button>
        </div>
      </div>

      {/* Stats cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-500/15 flex items-center justify-center">
              <Timer size={20} className="text-blue-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{tareas.length}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Total tareas</p>
            </div>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-emerald-500/15 flex items-center justify-center">
              <Zap size={20} className="text-emerald-400" />
            </div>
            <div>
              <p className="text-2xl font-bold text-slate-900 dark:text-white">{tareasActivas}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Activas</p>
            </div>
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${ultimoError ? 'bg-red-500/15' : 'bg-emerald-500/15'}`}>
              {ultimoError ? <AlertTriangle size={20} className="text-red-400" /> : <CheckCircle size={20} className="text-emerald-400" />}
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900 dark:text-white">{ultimoError ? 'Con errores' : 'Sin errores'}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">Estado general</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabla de tareas */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-blue-400" />
            <span className="ml-3 text-sm text-slate-400">Cargando tareas...</span>
          </div>
        ) : tareas.length === 0 ? (
          <div className="flex flex-col items-center py-16 text-slate-500 dark:text-slate-400">
            <Clock size={32} className="mb-3 opacity-40" />
            <p className="text-sm">No hay tareas programadas</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Tarea</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Tipo</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Programacion</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ultima ejecucion</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Proxima ejecucion</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Estado</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {tareas.map(tarea => {
                  const tipoConfig = TIPO_LABELS[tarea.tipo] || { label: tarea.tipo, color: 'text-slate-400', bg: 'bg-slate-500/15' };
                  const ultimaEjecucion = tarea.ejecuciones?.[0];
                  const estadoEjec = ultimaEjecucion ? ESTADO_CONFIG[ultimaEjecucion.estado] : null;

                  return (
                    <tr key={tarea.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-slate-900 dark:text-white">{tarea.nombre}</p>
                          {tarea.descripcion && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs truncate">{tarea.descripcion}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${tipoConfig.bg} ${tipoConfig.color}`}>
                          {tipoConfig.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-sm text-slate-700 dark:text-slate-300">{describeCron(tarea.cronExpresion)}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-500 font-mono">{tarea.cronExpresion}</p>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm text-slate-700 dark:text-slate-300">{formatFecha(tarea.ultimaEjecucion)}</p>
                        {tarea.resultado && (
                          <p className={`text-xs mt-0.5 truncate max-w-[180px] ${tarea.resultado.startsWith('ERROR') ? 'text-red-400' : 'text-slate-500 dark:text-slate-400'}`}>
                            {tarea.resultado}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-sm text-slate-700 dark:text-slate-300">{formatFecha(tarea.proximaEjecucion)}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {/* Toggle activa/inactiva */}
                          <button
                            onClick={() => toggleActiva(tarea.id, !tarea.activa)}
                            disabled={toggling === tarea.id}
                            className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                              tarea.activa ? 'bg-emerald-500' : 'bg-slate-600'
                            } ${toggling === tarea.id ? 'opacity-50' : ''}`}
                          >
                            <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition-transform duration-200 ${
                              tarea.activa ? 'translate-x-4' : 'translate-x-0'
                            }`} />
                          </button>
                          <span className={`text-xs font-medium ${tarea.activa ? 'text-emerald-400' : 'text-slate-500'}`}>
                            {tarea.activa ? 'Activa' : 'Inactiva'}
                          </span>
                        </div>
                        {/* Ultimo estado ejecucion */}
                        {estadoEjec && (
                          <div className={`flex items-center gap-1 mt-1 ${estadoEjec.color}`}>
                            <estadoEjec.icon size={12} className={estadoEjec.estado === 'EJECUTANDO' ? 'animate-spin' : ''} />
                            <span className="text-xs">{estadoEjec.label}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => ejecutarManual(tarea.id)}
                            disabled={ejecutando === tarea.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
                            title="Ejecutar ahora"
                          >
                            {ejecutando === tarea.id ? (
                              <Loader2 size={13} className="animate-spin" />
                            ) : (
                              <Play size={13} />
                            )}
                            Ejecutar
                          </button>
                          <button
                            onClick={() => abrirHistorial(tarea.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg text-xs font-medium transition-colors"
                            title="Ver historial"
                          >
                            <History size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal historial */}
      {historialOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setHistorialOpen(false)} />
          <div className="relative w-full max-w-3xl mx-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden max-h-[80vh] flex flex-col">
            {/* Header modal */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-700/50 shrink-0">
              <div className="flex items-center gap-2">
                <History size={18} className="text-slate-400" />
                <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                  Historial de ejecuciones
                </h2>
                {historial && (
                  <span className="ml-2 px-2 py-0.5 text-xs font-medium rounded-full bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400">
                    {historial.total} registros
                  </span>
                )}
              </div>
              <button
                onClick={() => setHistorialOpen(false)}
                className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto">
              {historialLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 size={24} className="animate-spin text-blue-400" />
                  <span className="ml-3 text-sm text-slate-400">Cargando historial...</span>
                </div>
              ) : !historial || historial.ejecuciones.length === 0 ? (
                <div className="flex flex-col items-center py-16 text-slate-500">
                  <History size={32} className="mb-3 opacity-40" />
                  <p className="text-sm">Sin ejecuciones registradas</p>
                </div>
              ) : (
                <table className="w-full">
                  <thead className="sticky top-0 bg-slate-50 dark:bg-slate-800/80 backdrop-blur">
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Tarea</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Inicio</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Duracion</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Estado</th>
                      <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase">Detalle</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {historial.ejecuciones.map(ejec => {
                      const config = ESTADO_CONFIG[ejec.estado] || ESTADO_CONFIG.COMPLETADA;
                      const Icon = config.icon;
                      return (
                        <tr key={ejec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300">
                            {ejec.tarea?.nombre || '-'}
                          </td>
                          <td className="px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300">
                            {formatFecha(ejec.inicio)}
                          </td>
                          <td className="px-4 py-2.5 text-sm text-slate-700 dark:text-slate-300 font-mono text-xs">
                            {formatDuracion(ejec.inicio, ejec.fin)}
                          </td>
                          <td className="px-4 py-2.5">
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${config.bg} ${config.color}`}>
                              <Icon size={12} className={ejec.estado === 'EJECUTANDO' ? 'animate-spin' : ''} />
                              {config.label}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            {ejec.error ? (
                              <p className="text-xs text-red-400 truncate max-w-[200px]" title={ejec.error}>{ejec.error}</p>
                            ) : ejec.resultado ? (
                              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[200px]" title={JSON.stringify(ejec.resultado)}>
                                {typeof ejec.resultado === 'object' ? JSON.stringify(ejec.resultado) : String(ejec.resultado)}
                              </p>
                            ) : (
                              <span className="text-xs text-slate-500">-</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {/* Paginacion */}
            {historial && historial.totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 dark:border-slate-700/50 shrink-0">
                <p className="text-xs text-slate-500">
                  Pagina {historial.page} de {historial.totalPages}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      const p = historialPage - 1;
                      setHistorialPage(p);
                      cargarHistorial(historialTareaId, p);
                    }}
                    disabled={historialPage <= 1}
                    className="px-3 py-1 text-xs bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg disabled:opacity-40 transition-colors"
                  >
                    Anterior
                  </button>
                  <button
                    onClick={() => {
                      const p = historialPage + 1;
                      setHistorialPage(p);
                      cargarHistorial(historialTareaId, p);
                    }}
                    disabled={historialPage >= historial.totalPages}
                    className="px-3 py-1 text-xs bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-lg disabled:opacity-40 transition-colors"
                  >
                    Siguiente
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
