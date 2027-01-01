import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Loader2, Clock, CheckCircle2, Circle, AlertCircle, GripVertical, Trash2, Timer, BarChart3, Users, Calendar, X } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);

interface Tarea {
  id: string;
  titulo: string;
  descripcion?: string;
  estado: string;
  asignadoId?: string;
  fechaFin?: string;
  orden: number;
}

interface Hora {
  id: string;
  empleadoId?: string;
  fecha: string;
  horas: number;
  descripcion?: string;
  facturable: boolean;
}

interface Proyecto {
  id: string;
  nombre: string;
  descripcion?: string;
  estado: string;
  clienteId?: string;
  cliente?: { nombre: string };
  fechaInicio: string;
  fechaFin?: string;
  presupuesto: number;
  tareas: Tarea[];
  horas: Hora[];
}

interface Resumen {
  horasTotal: number;
  horasFacturables: number;
  costEstimado: number;
  tareasTotal: number;
  tareasCompletadas: number;
  porcentaje: number;
}

const COLUMNAS = [
  { key: 'TODO', label: 'Por hacer', color: 'slate', icon: Circle },
  { key: 'IN_PROGRESS', label: 'En progreso', color: 'blue', icon: Clock },
  { key: 'REVIEW', label: 'Revisión', color: 'amber', icon: AlertCircle },
  { key: 'DONE', label: 'Completado', color: 'green', icon: CheckCircle2 },
];

type Tab = 'kanban' | 'horas' | 'resumen';

export default function ProyectoDetallePage() {
  const { id } = useParams<{ id: string }>();
  const nav = useNavigate();
  const [proy, setProy] = useState<Proyecto | null>(null);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<Tab>('kanban');
  const [showAddTarea, setShowAddTarea] = useState(false);
  const [showAddHora, setShowAddHora] = useState(false);
  const [newTarea, setNewTarea] = useState({ titulo: '', descripcion: '', estado: 'TODO' });
  const [newHora, setNewHora] = useState({ horas: '', descripcion: '', facturable: true, fecha: new Date().toISOString().slice(0, 10) });
  const [saving, setSaving] = useState(false);
  const [dragTarea, setDragTarea] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [rp, rr] = await Promise.all([
        fetch(`${API}/proyectos/${id}`, { headers: hdrs() }),
        fetch(`${API}/proyectos/${id}/resumen`, { headers: hdrs() }),
      ]);
      if (!rp.ok) throw new Error('Proyecto no encontrado');
      setProy(await rp.json());
      setResumen(await rr.json());
    } catch (e: any) {
      toast.error(e.message);
    }
    setLoading(false);
  }, [id]);

  useEffect(() => { cargar(); }, [cargar]);

  const crearTarea = async () => {
    if (!newTarea.titulo.trim()) return toast.error('Título requerido');
    setSaving(true);
    try {
      const r = await fetch(`${API}/proyectos/${id}/tareas`, {
        method: 'POST', headers: hdrs(), body: JSON.stringify(newTarea),
      });
      if (!r.ok) throw new Error();
      toast.success('Tarea creada');
      setShowAddTarea(false);
      setNewTarea({ titulo: '', descripcion: '', estado: 'TODO' });
      cargar();
    } catch { toast.error('Error al crear tarea'); }
    setSaving(false);
  };

  const moverTarea = async (tareaId: string, nuevoEstado: string) => {
    try {
      await fetch(`${API}/proyectos/tareas/${tareaId}/estado`, {
        method: 'PUT', headers: hdrs(), body: JSON.stringify({ estado: nuevoEstado }),
      });
      setProy(prev => {
        if (!prev) return prev;
        return { ...prev, tareas: prev.tareas.map(t => t.id === tareaId ? { ...t, estado: nuevoEstado } : t) };
      });
    } catch { toast.error('Error al mover tarea'); }
  };

  const eliminarTarea = async (tareaId: string) => {
    try {
      await fetch(`${API}/proyectos/tareas/${tareaId}`, { method: 'DELETE', headers: hdrs() });
      setProy(prev => prev ? { ...prev, tareas: prev.tareas.filter(t => t.id !== tareaId) } : prev);
    } catch { toast.error('Error al eliminar'); }
  };

  const crearHora = async () => {
    const h = parseFloat(newHora.horas);
    if (!h || h <= 0) return toast.error('Horas inválidas');
    setSaving(true);
    try {
      const r = await fetch(`${API}/proyectos/${id}/horas`, {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ horas: h, descripcion: newHora.descripcion, facturable: newHora.facturable, fecha: new Date(newHora.fecha) }),
      });
      if (!r.ok) throw new Error();
      toast.success('Horas registradas');
      setShowAddHora(false);
      setNewHora({ horas: '', descripcion: '', facturable: true, fecha: new Date().toISOString().slice(0, 10) });
      cargar();
    } catch { toast.error('Error al registrar horas'); }
    setSaving(false);
  };

  const eliminarHora = async (horaId: string) => {
    try {
      await fetch(`${API}/proyectos/horas/${horaId}`, { method: 'DELETE', headers: hdrs() });
      cargar();
    } catch { toast.error('Error al eliminar'); }
  };

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
    </div>
  );

  if (!proy) return (
    <div className="text-center py-20">
      <p className="text-slate-400">Proyecto no encontrado</p>
      <button onClick={() => nav('/proyectos')} className="mt-4 text-blue-400 hover:text-blue-300 text-sm">Volver a proyectos</button>
    </div>
  );

  const tareasCount = proy.tareas.length;
  const tareasDone = proy.tareas.filter(t => t.estado === 'DONE').length;
  const pct = tareasCount > 0 ? Math.round((tareasDone / tareasCount) * 100) : 0;

  const handleDragStart = (tareaId: string) => setDragTarea(tareaId);
  const handleDragOver = (e: React.DragEvent) => e.preventDefault();
  const handleDrop = (estado: string) => {
    if (dragTarea) { moverTarea(dragTarea, estado); setDragTarea(null); }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-start justify-between mb-5">
        <div className="flex items-start gap-4">
          <button onClick={() => nav('/proyectos')} className="mt-1 p-2 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-white">{proy.nombre}</h1>
              <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${
                proy.estado === 'ACTIVO' ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
                proy.estado === 'COMPLETADO' ? 'bg-blue-500/10 text-blue-400 border border-blue-500/20' :
                'bg-slate-500/10 text-slate-400 border border-slate-500/20'
              }`}>{proy.estado}</span>
            </div>
            {proy.descripcion && <p className="text-sm text-slate-400 mt-1">{proy.descripcion}</p>}
            <div className="flex items-center gap-4 mt-2 text-xs text-slate-500">
              {proy.cliente && <span className="flex items-center gap-1"><Users className="w-3 h-3" />{proy.cliente.nombre}</span>}
              <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{new Date(proy.fechaInicio).toLocaleDateString('es-ES')}</span>
              {proy.presupuesto > 0 && <span className="flex items-center gap-1"><BarChart3 className="w-3 h-3" />Ppto: {fmt(proy.presupuesto)}</span>}
            </div>
          </div>
        </div>

        {/* Progress */}
        <div className="text-right">
          <div className="text-3xl font-bold text-white">{pct}%</div>
          <div className="w-32 h-2 bg-slate-700 rounded-full mt-1 overflow-hidden">
            <div className="h-full bg-green-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
          </div>
          <div className="text-xs text-slate-500 mt-1">{tareasDone}/{tareasCount} tareas</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 mb-4 border-b border-slate-700">
        {([
          { key: 'kanban' as Tab, label: 'Kanban', icon: GripVertical },
          { key: 'horas' as Tab, label: 'Horas', icon: Timer },
          { key: 'resumen' as Tab, label: 'Resumen', icon: BarChart3 },
        ]).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-sm font-medium flex items-center gap-2 border-b-2 transition-colors ${
              tab === t.key ? 'border-blue-500 text-blue-400' : 'border-transparent text-slate-400 hover:text-white'
            }`}>
            <t.icon className="w-4 h-4" />{t.label}
          </button>
        ))}
        <div className="ml-auto flex gap-2 pb-2">
          {tab === 'kanban' && (
            <button onClick={() => setShowAddTarea(true)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />Tarea
            </button>
          )}
          {tab === 'horas' && (
            <button onClick={() => setShowAddHora(true)}
              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs inline-flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5" />Registrar horas
            </button>
          )}
        </div>
      </div>

      {/* Kanban Tab */}
      {tab === 'kanban' && (
        <div className="flex-1 grid grid-cols-4 gap-3 min-h-0 overflow-hidden">
          {COLUMNAS.map(col => {
            const Icon = col.icon;
            const tareas = proy.tareas.filter(t => t.estado === col.key);
            const colColors: Record<string, string> = {
              slate: 'border-slate-600 text-slate-400',
              blue: 'border-blue-500/40 text-blue-400',
              amber: 'border-amber-500/40 text-amber-400',
              green: 'border-green-500/40 text-green-400',
            };
            return (
              <div key={col.key}
                className="flex flex-col bg-slate-900/50 rounded-xl border border-slate-700/50 overflow-hidden"
                onDragOver={handleDragOver} onDrop={() => handleDrop(col.key)}>
                <div className={`px-3 py-2.5 border-b ${colColors[col.color].split(' ')[0]} flex items-center gap-2`}>
                  <Icon className={`w-4 h-4 ${colColors[col.color].split(' ')[1]}`} />
                  <span className="text-sm font-medium text-white">{col.label}</span>
                  <span className="ml-auto text-xs text-slate-500 bg-slate-800 px-1.5 py-0.5 rounded">{tareas.length}</span>
                </div>
                <div className="flex-1 overflow-y-auto p-2 space-y-2">
                  {tareas.map(tarea => (
                    <div key={tarea.id} draggable onDragStart={() => handleDragStart(tarea.id)}
                      className="bg-slate-800 border border-slate-700 rounded-lg p-3 cursor-grab active:cursor-grabbing hover:border-slate-600 group transition-colors">
                      <div className="flex items-start justify-between">
                        <p className="text-sm text-white font-medium leading-snug">{tarea.titulo}</p>
                        <button onClick={() => eliminarTarea(tarea.id)}
                          className="p-1 text-slate-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-all">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      {tarea.descripcion && <p className="text-xs text-slate-500 mt-1 line-clamp-2">{tarea.descripcion}</p>}
                      {tarea.fechaFin && (
                        <div className="flex items-center gap-1 mt-2 text-xs text-slate-500">
                          <Calendar className="w-3 h-3" />{new Date(tarea.fechaFin).toLocaleDateString('es-ES')}
                        </div>
                      )}
                      {/* Quick move buttons */}
                      <div className="flex gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-all">
                        {COLUMNAS.filter(c => c.key !== col.key).map(c => (
                          <button key={c.key} onClick={() => moverTarea(tarea.id, c.key)}
                            className="text-[10px] px-1.5 py-0.5 bg-slate-700 hover:bg-slate-600 text-slate-400 rounded transition-colors">
                            {c.label.slice(0, 3)}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  {tareas.length === 0 && (
                    <div className="text-xs text-slate-600 text-center py-6">Sin tareas</div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Horas Tab */}
      {tab === 'horas' && (
        <div className="flex-1 overflow-y-auto">
          <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 bg-slate-700/30">
                  <th className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase">Fecha</th>
                  <th className="text-right text-slate-400 text-xs font-medium px-4 py-3 uppercase">Horas</th>
                  <th className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase">Descripción</th>
                  <th className="text-center text-slate-400 text-xs font-medium px-4 py-3 uppercase">Facturable</th>
                  <th className="text-right text-slate-400 text-xs font-medium px-4 py-3 uppercase w-16"></th>
                </tr>
              </thead>
              <tbody>
                {proy.horas.length === 0 ? (
                  <tr><td colSpan={5} className="text-center py-12 text-slate-500">No hay horas registradas</td></tr>
                ) : proy.horas.map(h => (
                  <tr key={h.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                    <td className="px-4 py-3 text-white">{new Date(h.fecha).toLocaleDateString('es-ES')}</td>
                    <td className="px-4 py-3 text-right font-mono text-blue-400 font-medium">{h.horas.toFixed(1)}h</td>
                    <td className="px-4 py-3 text-slate-300">{h.descripcion || '-'}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${h.facturable ? 'bg-green-500/10 text-green-400' : 'bg-slate-700 text-slate-500'}`}>
                        {h.facturable ? 'Sí' : 'No'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => eliminarHora(h.id)} className="p-1 text-slate-600 hover:text-red-400 transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Resumen Tab */}
      {tab === 'resumen' && resumen && (
        <div className="flex-1 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-800 border border-blue-500/20 rounded-xl p-5">
              <div className="text-xs text-slate-500 mb-1">Horas totales</div>
              <div className="text-3xl font-bold text-blue-400">{resumen.horasTotal.toFixed(1)}h</div>
            </div>
            <div className="bg-slate-800 border border-green-500/20 rounded-xl p-5">
              <div className="text-xs text-slate-500 mb-1">Horas facturables</div>
              <div className="text-3xl font-bold text-green-400">{resumen.horasFacturables.toFixed(1)}h</div>
            </div>
            <div className="bg-slate-800 border border-amber-500/20 rounded-xl p-5">
              <div className="text-xs text-slate-500 mb-1">Coste estimado</div>
              <div className="text-2xl font-bold text-amber-400">{fmt(resumen.costEstimado)}</div>
            </div>
            <div className="bg-slate-800 border border-purple-500/20 rounded-xl p-5">
              <div className="text-xs text-slate-500 mb-1">Progreso</div>
              <div className="text-3xl font-bold text-purple-400">{resumen.porcentaje}%</div>
              <div className="text-xs text-slate-500 mt-1">{resumen.tareasCompletadas}/{resumen.tareasTotal} tareas</div>
            </div>
          </div>

          {proy.presupuesto > 0 && (
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-white font-semibold mb-3">Presupuesto vs Coste real</h3>
              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <div className="flex justify-between text-sm mb-1">
                    <span className="text-slate-400">Consumido</span>
                    <span className="text-white">{fmt(resumen.costEstimado)} / {fmt(proy.presupuesto)}</span>
                  </div>
                  <div className="w-full h-4 bg-slate-700 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${
                      (resumen.costEstimado / proy.presupuesto) > 0.9 ? 'bg-red-500' :
                      (resumen.costEstimado / proy.presupuesto) > 0.7 ? 'bg-amber-500' : 'bg-green-500'
                    }`} style={{ width: `${Math.min((resumen.costEstimado / proy.presupuesto) * 100, 100)}%` }} />
                  </div>
                </div>
                <div className="text-right">
                  <div className={`text-2xl font-bold ${(resumen.costEstimado / proy.presupuesto) > 0.9 ? 'text-red-400' : 'text-green-400'}`}>
                    {Math.round((resumen.costEstimado / proy.presupuesto) * 100)}%
                  </div>
                </div>
              </div>
              <div className="mt-3 text-sm text-slate-400">
                Restante: <span className="text-white font-medium">{fmt(proy.presupuesto - resumen.costEstimado)}</span>
              </div>
            </div>
          )}

          {/* Tareas por estado */}
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-3">Distribución de tareas</h3>
            <div className="grid grid-cols-4 gap-3">
              {COLUMNAS.map(col => {
                const count = proy.tareas.filter(t => t.estado === col.key).length;
                const barH = tareasCount > 0 ? (count / tareasCount) * 100 : 0;
                const barColors: Record<string, string> = {
                  slate: 'bg-slate-500', blue: 'bg-blue-500', amber: 'bg-amber-500', green: 'bg-green-500',
                };
                return (
                  <div key={col.key} className="text-center">
                    <div className="h-24 flex items-end justify-center mb-2">
                      <div className={`w-10 ${barColors[col.color]} rounded-t transition-all`}
                        style={{ height: `${Math.max(barH, 4)}%` }} />
                    </div>
                    <div className="text-lg font-bold text-white">{count}</div>
                    <div className="text-xs text-slate-500">{col.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Add Tarea Modal */}
      {showAddTarea && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowAddTarea(false)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
              <h3 className="text-white font-semibold">Nueva tarea</h3>
              <button onClick={() => setShowAddTarea(false)} className="p-1 text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Título</label>
                <input type="text" value={newTarea.titulo} onChange={e => setNewTarea({ ...newTarea, titulo: e.target.value })}
                  placeholder="Ej: Diseñar mockups" autoFocus
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Descripción</label>
                <textarea rows={2} value={newTarea.descripcion} onChange={e => setNewTarea({ ...newTarea, descripcion: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 resize-none" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Estado inicial</label>
                <select value={newTarea.estado} onChange={e => setNewTarea({ ...newTarea, estado: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500">
                  {COLUMNAS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                </select>
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-700 flex justify-end gap-2">
              <button onClick={() => setShowAddTarea(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={crearTarea} disabled={saving}
                className="px-6 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-sm inline-flex items-center gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}Crear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Hora Modal */}
      {showAddHora && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowAddHora(false)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
              <h3 className="text-white font-semibold">Registrar horas</h3>
              <button onClick={() => setShowAddHora(false)} className="p-1 text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-slate-400 mb-1">Horas</label>
                  <input type="number" step="0.5" min="0.5" value={newHora.horas} onChange={e => setNewHora({ ...newHora, horas: e.target.value })}
                    placeholder="2.5" autoFocus
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-1">Fecha</label>
                  <input type="date" value={newHora.fecha} onChange={e => setNewHora({ ...newHora, fecha: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
                </div>
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Descripción</label>
                <input type="text" value={newHora.descripcion} onChange={e => setNewHora({ ...newHora, descripcion: e.target.value })}
                  placeholder="Qué has hecho"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => setNewHora({ ...newHora, facturable: !newHora.facturable })}
                  className={`w-10 h-5 rounded-full transition-colors relative ${newHora.facturable ? 'bg-green-600' : 'bg-slate-700'}`}>
                  <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all ${newHora.facturable ? 'left-5' : 'left-0.5'}`} />
                </button>
                <span className="text-sm text-slate-400">Facturable</span>
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-700 flex justify-end gap-2">
              <button onClick={() => setShowAddHora(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={crearHora} disabled={saving}
                className="px-6 py-2 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-xl text-sm inline-flex items-center gap-2">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Timer className="w-4 h-4" />}Registrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
