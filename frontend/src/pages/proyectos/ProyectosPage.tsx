import { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Plus, FolderKanban, Clock, BarChart3, ChevronRight, ChevronLeft,
  ArrowRight, Edit2, Trash2, X, Search, Users, Calendar,
  CheckCircle2, Pause, XCircle, PlayCircle, ExternalLink,
} from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';

type Estado = 'ACTIVO' | 'PAUSADO' | 'COMPLETADO' | 'CANCELADO';
type TareaEstado = 'TODO' | 'EN_PROGRESO' | 'REVISION' | 'HECHO';

const ESTADO_BADGE: Record<Estado, string> = {
  ACTIVO: 'bg-green-500/20 text-green-400 border-green-500/30',
  PAUSADO: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  COMPLETADO: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  CANCELADO: 'bg-red-500/20 text-red-400 border-red-500/30',
};

const COLUMNAS: { key: TareaEstado; label: string; color: string }[] = [
  { key: 'TODO', label: 'Por hacer', color: 'border-slate-500' },
  { key: 'EN_PROGRESO', label: 'En progreso', color: 'border-orange-500' },
  { key: 'REVISION', label: 'Revision', color: 'border-blue-500' },
  { key: 'HECHO', label: 'Hecho', color: 'border-green-500' },
];

interface Proyecto {
  id: string;
  nombre: string;
  descripcion?: string;
  clienteId?: string;
  cliente?: { nombre: string };
  estado: Estado;
  presupuesto?: number;
  fechaInicio?: string;
  tareas?: Tarea[];
  horas?: Hora[];
}

interface Tarea {
  id: string;
  titulo: string;
  estado: TareaEstado;
  asignadoId?: string;
  fechaFin?: string;
}

interface Hora {
  id: string;
  fecha: string;
  descripcion: string;
  horas: number;
  facturable: boolean;
}

export default function ProyectosPage() {
  const nav = useNavigate();
  const [proyectos, setProyectos] = useState<Proyecto[]>([]);
  const [clientes, setClientes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ nombre: '', clienteId: '', presupuesto: '', descripcion: '', fechaInicio: new Date().toISOString().slice(0, 10) });
  const [editId, setEditId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<'kanban' | 'horas' | 'resumen'>('kanban');

  // Tarea modal
  const [showTareaModal, setShowTareaModal] = useState(false);
  const [tareaForm, setTareaForm] = useState({ titulo: '', asignadoId: '', fechaFin: '', estado: 'TODO' as TareaEstado });
  const [editTareaId, setEditTareaId] = useState<string | null>(null);

  // Hora modal
  const [showHoraModal, setShowHoraModal] = useState(false);
  const [horaForm, setHoraForm] = useState({ fecha: new Date().toISOString().slice(0, 10), horas: '', descripcion: '', facturable: true });

  const cargar = async () => {
    setLoading(true);
    try {
      const r = await fetch(API + '/proyectos', { headers: hdrs() });
      const data = await r.json();
      setProyectos(Array.isArray(data) ? data : data.data || []);
    } catch { toast.error('Error al cargar proyectos'); }
    setLoading(false);
  };

  const cargarClientes = async () => {
    try {
      const r = await fetch(API + '/clientes', { headers: hdrs() });
      const data = await r.json();
      setClientes(Array.isArray(data) ? data : data.data || []);
    } catch {}
  };

  useEffect(() => { cargar(); cargarClientes(); }, []);

  const selected = useMemo(() => proyectos.find(p => p.id === selectedId), [proyectos, selectedId]);

  const cargarDetalle = async (id: string) => {
    try {
      const r = await fetch(API + '/proyectos/' + id, { headers: hdrs() });
      const data = await r.json();
      setProyectos(prev => prev.map(p => p.id === id ? { ...p, ...data } : p));
    } catch {}
  };

  const filtrados = useMemo(() => {
    const q = search.toLowerCase();
    return proyectos.filter(p =>
      p.nombre.toLowerCase().includes(q) ||
      (p.cliente?.nombre || '').toLowerCase().includes(q)
    );
  }, [proyectos, search]);

  const getProgreso = (p: Proyecto) => {
    const tareas = p.tareas || [];
    if (!tareas.length) return 0;
    return Math.round((tareas.filter(t => t.estado === 'HECHO').length / tareas.length) * 100);
  };

  const getTotalHoras = (p: Proyecto) => {
    return (p.horas || []).reduce((s, h) => s + (h.horas || 0), 0);
  };

  // CRUD proyecto
  const guardarProyecto = async () => {
    try {
      const body = {
        nombre: form.nombre,
        clienteId: form.clienteId || undefined,
        presupuesto: form.presupuesto ? parseFloat(form.presupuesto) : undefined,
        descripcion: form.descripcion || undefined,
        fechaInicio: form.fechaInicio || undefined,
      };
      const url = editId ? API + '/proyectos/' + editId : API + '/proyectos';
      const method = editId ? 'PUT' : 'POST';
      const r = await fetch(url, { method, headers: hdrs(), body: JSON.stringify(body) });
      if (!r.ok) throw new Error('Error ' + r.status);
      toast.success(editId ? 'Proyecto actualizado' : 'Proyecto creado');
      setShowModal(false);
      setEditId(null);
      setForm({ nombre: '', clienteId: '', presupuesto: '', descripcion: '', fechaInicio: new Date().toISOString().slice(0, 10) });
      cargar();
    } catch (e: any) { toast.error(e.message || 'Error al guardar'); }
  };

  const eliminarProyecto = async (id: string) => {
    if (!confirm('Eliminar proyecto?')) return;
    try {
      await fetch(API + '/proyectos/' + id, { method: 'DELETE', headers: hdrs() });
      toast.success('Proyecto eliminado');
      if (selectedId === id) setSelectedId(null);
      cargar();
    } catch { toast.error('Error al eliminar'); }
  };

  const editarProyecto = (p: Proyecto) => {
    setForm({
      nombre: p.nombre,
      clienteId: p.clienteId || '',
      presupuesto: p.presupuesto ? String(p.presupuesto) : '',
      descripcion: p.descripcion || '',
      fechaInicio: p.fechaInicio ? p.fechaInicio.slice(0, 10) : '',
    });
    setEditId(p.id);
    setShowModal(true);
  };

  const selectProyecto = (id: string) => {
    setSelectedId(id);
    setTab('kanban');
    cargarDetalle(id);
  };

  // CRUD tareas
  const guardarTarea = async () => {
    if (!selectedId) return;
    try {
      const body = {
        titulo: tareaForm.titulo,
        asignadoId: tareaForm.asignadoId || undefined,
        fechaFin: tareaForm.fechaFin || undefined,
        estado: tareaForm.estado,
        proyectoId: selectedId,
      };
      const url = editTareaId
        ? API + '/proyectos/' + selectedId + '/tareas/' + editTareaId
        : API + '/proyectos/' + selectedId + '/tareas';
      const method = editTareaId ? 'PUT' : 'POST';
      const r = await fetch(url, { method, headers: hdrs(), body: JSON.stringify(body) });
      if (!r.ok) throw new Error('Error ' + r.status);
      toast.success(editTareaId ? 'Tarea actualizada' : 'Tarea creada');
      setShowTareaModal(false);
      setEditTareaId(null);
      setTareaForm({ titulo: '', asignadoId: '', fechaFin: '', estado: 'TODO' });
      cargarDetalle(selectedId);
    } catch (e: any) { toast.error(e.message || 'Error al guardar tarea'); }
  };

  const moverTarea = async (tareaId: string, nuevoEstado: TareaEstado) => {
    if (!selectedId) return;
    try {
      await fetch(API + '/proyectos/' + selectedId + '/tareas/' + tareaId, {
        method: 'PUT', headers: hdrs(), body: JSON.stringify({ estado: nuevoEstado }),
      });
      cargarDetalle(selectedId);
    } catch { toast.error('Error al mover tarea'); }
  };

  const eliminarTarea = async (tareaId: string) => {
    if (!selectedId) return;
    try {
      await fetch(API + '/proyectos/' + selectedId + '/tareas/' + tareaId, { method: 'DELETE', headers: hdrs() });
      toast.success('Tarea eliminada');
      cargarDetalle(selectedId);
    } catch { toast.error('Error al eliminar tarea'); }
  };

  // CRUD horas
  const guardarHora = async () => {
    if (!selectedId) return;
    try {
      const body = {
        fecha: horaForm.fecha,
        horas: parseFloat(horaForm.horas),
        descripcion: horaForm.descripcion,
        facturable: horaForm.facturable,
        proyectoId: selectedId,
      };
      const r = await fetch(API + '/proyectos/' + selectedId + '/horas', {
        method: 'POST', headers: hdrs(), body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error('Error ' + r.status);
      toast.success('Horas registradas');
      setShowHoraModal(false);
      setHoraForm({ fecha: new Date().toISOString().slice(0, 10), horas: '', descripcion: '', facturable: true });
      cargarDetalle(selectedId);
    } catch (e: any) { toast.error(e.message || 'Error al registrar horas'); }
  };

  const eliminarHora = async (horaId: string) => {
    if (!selectedId) return;
    try {
      await fetch(API + '/proyectos/' + selectedId + '/horas/' + horaId, { method: 'DELETE', headers: hdrs() });
      toast.success('Hora eliminada');
      cargarDetalle(selectedId);
    } catch { toast.error('Error al eliminar'); }
  };

  // Kanban helpers
  const getAdjacentStates = (estado: TareaEstado): TareaEstado[] => {
    const idx = COLUMNAS.findIndex(c => c.key === estado);
    const result: TareaEstado[] = [];
    if (idx > 0) result.push(COLUMNAS[idx - 1].key);
    if (idx < COLUMNAS.length - 1) result.push(COLUMNAS[idx + 1].key);
    return result;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white">Proyectos</h1>
          <p className="text-slate-400 text-sm mt-1">{proyectos.length} proyectos</p>
        </div>
        <button onClick={() => { setEditId(null); setForm({ nombre: '', clienteId: '', presupuesto: '', descripcion: '', fechaInicio: new Date().toISOString().slice(0, 10) }); setShowModal(true); }}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors text-sm font-medium">
          <Plus size={16} /> Nuevo proyecto
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar proyectos..."
          className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
      </div>

      {/* Table */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-800 bg-slate-900/50">
                <th className="px-4 py-3 font-medium">Nombre</th>
                <th className="px-4 py-3 font-medium">Cliente</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium">Progreso</th>
                <th className="px-4 py-3 font-medium text-right">Horas</th>
                <th className="px-4 py-3 font-medium text-right">Presupuesto</th>
                <th className="px-4 py-3 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading && (
                <tr><td colSpan={7} className="text-center py-12 text-slate-500">Cargando...</td></tr>
              )}
              {!loading && filtrados.length === 0 && (
                <tr><td colSpan={7} className="text-center py-12 text-slate-500">Sin proyectos</td></tr>
              )}
              {filtrados.map(p => {
                const progreso = getProgreso(p);
                return (
                  <tr key={p.id} className="hover:bg-slate-800/50 transition-colors cursor-pointer" onClick={() => selectProyecto(p.id)} onDoubleClick={() => nav(`/proyectos/${p.id}`)}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <FolderKanban size={16} className="text-blue-400 shrink-0" />
                        <span className="text-white font-medium truncate max-w-[200px]">{p.nombre}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-slate-400 truncate max-w-[150px]">{p.cliente?.nombre || '-'}</td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${ESTADO_BADGE[p.estado] || ESTADO_BADGE.ACTIVO}`}>
                        {p.estado}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-24 bg-slate-800 rounded-full h-1.5">
                          <div className="h-1.5 rounded-full bg-blue-500 transition-all" style={{ width: `${progreso}%` }} />
                        </div>
                        <span className="text-xs text-slate-400">{progreso}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-slate-400">{getTotalHoras(p)}h</td>
                    <td className="px-4 py-3 text-right text-slate-300 font-medium">{p.presupuesto ? fmt(p.presupuesto) : '-'}</td>
                    <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => editarProyecto(p)} className="p-1.5 text-slate-500 hover:text-blue-400 rounded transition-colors">
                          <Edit2 size={14} />
                        </button>
                        <button onClick={() => eliminarProyecto(p.id)} className="p-1.5 text-slate-500 hover:text-red-400 rounded transition-colors">
                          <Trash2 size={14} />
                        </button>
                        <button onClick={() => selectProyecto(p.id)} className="p-1.5 text-slate-500 hover:text-white rounded transition-colors">
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detail Panel */}
      {selected && (
        <div className="bg-slate-900 rounded-xl border border-slate-800">
          {/* Detail header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
            <div className="flex items-center gap-3">
              <button onClick={() => setSelectedId(null)} className="p-1 text-slate-500 hover:text-white rounded transition-colors">
                <ChevronLeft size={18} />
              </button>
              <div>
                <h2 className="text-lg font-semibold text-white">{selected.nombre}</h2>
                <p className="text-xs text-slate-500">{selected.cliente?.nombre || 'Sin cliente'} {selected.fechaInicio ? `- Inicio: ${fmtDate(selected.fechaInicio)}` : ''}</p>
              </div>
              <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${ESTADO_BADGE[selected.estado] || ''}`}>
                {selected.estado}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => nav(`/proyectos/${selected.id}`)} className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/30 text-blue-400 rounded-lg text-xs inline-flex items-center gap-1.5 transition-colors">
                <ExternalLink size={12} />Vista completa
              </button>
              <button onClick={() => setSelectedId(null)} className="p-1.5 text-slate-500 hover:text-white rounded transition-colors">
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex gap-1 px-5 pt-3 border-b border-slate-800">
            {(['kanban', 'horas', 'resumen'] as const).map(t => (
              <button key={t} onClick={() => setTab(t)}
                className={`px-4 py-2.5 text-sm font-medium rounded-t-lg transition-colors ${tab === t ? 'bg-slate-800 text-white border-b-2 border-blue-500' : 'text-slate-500 hover:text-slate-300'}`}>
                {t === 'kanban' && <FolderKanban size={14} className="inline mr-1.5" />}
                {t === 'horas' && <Clock size={14} className="inline mr-1.5" />}
                {t === 'resumen' && <BarChart3 size={14} className="inline mr-1.5" />}
                {t === 'kanban' ? 'Kanban' : t === 'horas' ? 'Horas' : 'Resumen'}
              </button>
            ))}
          </div>

          <div className="p-5">
            {/* Kanban Tab */}
            {tab === 'kanban' && (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                {COLUMNAS.map(col => {
                  const tareas = (selected.tareas || []).filter(t => t.estado === col.key);
                  return (
                    <div key={col.key} className={`bg-slate-950 rounded-lg border-t-2 ${col.color}`}>
                      <div className="flex items-center justify-between px-3 py-2.5">
                        <span className="text-xs font-semibold text-slate-400 uppercase tracking-wide">{col.label}</span>
                        <span className="text-xs text-slate-600 bg-slate-800 px-1.5 py-0.5 rounded">{tareas.length}</span>
                      </div>
                      <div className="px-2 pb-2 space-y-2 min-h-[100px]">
                        {tareas.map(t => {
                          const adj = getAdjacentStates(t.estado);
                          return (
                            <div key={t.id} className="bg-slate-900 border border-slate-800 rounded-lg p-3 group">
                              <p className="text-sm text-white font-medium mb-1">{t.titulo}</p>
                              {t.fechaFin && <p className="text-[10px] text-slate-500 flex items-center gap-1"><Calendar size={10} />{fmtDate(t.fechaFin)}</p>}
                              {t.asignadoId && <p className="text-[10px] text-slate-500 flex items-center gap-1 mt-0.5"><Users size={10} />{t.asignadoId}</p>}
                              <div className="flex items-center gap-1 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                {adj.map(st => {
                                  const targetCol = COLUMNAS.find(c => c.key === st);
                                  const isForward = COLUMNAS.findIndex(c => c.key === st) > COLUMNAS.findIndex(c => c.key === t.estado);
                                  return (
                                    <button key={st} onClick={() => moverTarea(t.id, st)}
                                      title={`Mover a ${targetCol?.label}`}
                                      className="p-1 text-slate-500 hover:text-blue-400 bg-slate-800 rounded transition-colors">
                                      {isForward ? <ArrowRight size={12} /> : <ChevronLeft size={12} />}
                                    </button>
                                  );
                                })}
                                <button onClick={() => eliminarTarea(t.id)}
                                  className="p-1 text-slate-500 hover:text-red-400 bg-slate-800 rounded transition-colors ml-auto">
                                  <Trash2 size={12} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <button onClick={() => { setTareaForm({ titulo: '', asignadoId: '', fechaFin: '', estado: col.key }); setEditTareaId(null); setShowTareaModal(true); }}
                        className="w-full flex items-center justify-center gap-1 px-3 py-2 text-xs text-slate-500 hover:text-blue-400 hover:bg-slate-800/50 transition-colors rounded-b-lg">
                        <Plus size={12} /> Tarea
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Horas Tab */}
            {tab === 'horas' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-slate-400">Total:</span>
                    <span className="text-lg font-bold text-white">{getTotalHoras(selected)}h</span>
                    <span className="text-sm text-slate-500">({(selected.horas || []).filter(h => h.facturable).reduce((s, h) => s + h.horas, 0)}h facturables)</span>
                  </div>
                  <button onClick={() => { setHoraForm({ fecha: new Date().toISOString().slice(0, 10), horas: '', descripcion: '', facturable: true }); setShowHoraModal(true); }}
                    className="flex items-center gap-2 px-3 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium transition-colors">
                    <Plus size={14} /> Registrar horas
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-500 border-b border-slate-800">
                        <th className="pb-2 px-3 font-medium">Fecha</th>
                        <th className="pb-2 px-3 font-medium">Descripcion</th>
                        <th className="pb-2 px-3 font-medium text-right">Horas</th>
                        <th className="pb-2 px-3 font-medium">Facturable</th>
                        <th className="pb-2 px-3 font-medium text-right">Acciones</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {(selected.horas || []).length === 0 && (
                        <tr><td colSpan={5} className="text-center py-8 text-slate-600">Sin horas registradas</td></tr>
                      )}
                      {(selected.horas || []).map(h => (
                        <tr key={h.id} className="hover:bg-slate-800/50 transition-colors">
                          <td className="py-2.5 px-3 text-slate-400">{fmtDate(h.fecha)}</td>
                          <td className="py-2.5 px-3 text-slate-300">{h.descripcion}</td>
                          <td className="py-2.5 px-3 text-right text-white font-medium">{h.horas}h</td>
                          <td className="py-2.5 px-3">
                            {h.facturable
                              ? <span className="text-[10px] bg-green-500/20 text-green-400 px-2 py-0.5 rounded-full">Si</span>
                              : <span className="text-[10px] bg-slate-500/20 text-slate-400 px-2 py-0.5 rounded-full">No</span>}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            <button onClick={() => eliminarHora(h.id)} className="p-1 text-slate-500 hover:text-red-400 rounded transition-colors">
                              <Trash2 size={14} />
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
            {tab === 'resumen' && (() => {
              const totalHoras = getTotalHoras(selected);
              const horasFacturables = (selected.horas || []).filter(h => h.facturable).reduce((s, h) => s + h.horas, 0);
              const costeEstimado = totalHoras * 50;
              const progreso = getProgreso(selected);
              const totalTareas = (selected.tareas || []).length;
              const tareasHechas = (selected.tareas || []).filter(t => t.estado === 'HECHO').length;

              return (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-5">
                      <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Presupuesto</p>
                      <p className="text-xl font-bold text-white">{selected.presupuesto ? fmt(selected.presupuesto) : '-'}</p>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-5">
                      <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Coste estimado</p>
                      <p className="text-xl font-bold text-white">{fmt(costeEstimado)}</p>
                      <p className="text-[10px] text-slate-600 mt-1">{totalHoras}h x 50 EUR/h</p>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-5">
                      <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Horas totales</p>
                      <p className="text-xl font-bold text-white">{totalHoras}h</p>
                      <p className="text-[10px] text-slate-600 mt-1">{horasFacturables}h facturables</p>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-5">
                      <p className="text-xs text-slate-500 uppercase tracking-wide mb-1">Completado</p>
                      <p className="text-xl font-bold text-white">{progreso}%</p>
                      <p className="text-[10px] text-slate-600 mt-1">{tareasHechas}/{totalTareas} tareas</p>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-5">
                    <p className="text-sm text-slate-400 mb-3">Progreso del proyecto</p>
                    <div className="w-full bg-slate-800 rounded-full h-4">
                      <div className="h-4 rounded-full bg-gradient-to-r from-blue-600 to-blue-400 transition-all flex items-center justify-center"
                        style={{ width: `${Math.max(progreso, 2)}%` }}>
                        {progreso > 10 && <span className="text-[10px] font-bold text-white">{progreso}%</span>}
                      </div>
                    </div>
                    <div className="flex justify-between mt-2 text-xs text-slate-600">
                      <span>TODO: {(selected.tareas || []).filter(t => t.estado === 'TODO').length}</span>
                      <span>En progreso: {(selected.tareas || []).filter(t => t.estado === 'EN_PROGRESO').length}</span>
                      <span>Revision: {(selected.tareas || []).filter(t => t.estado === 'REVISION').length}</span>
                      <span>Hecho: {tareasHechas}</span>
                    </div>
                  </div>

                  {/* Budget vs Cost */}
                  {selected.presupuesto && selected.presupuesto > 0 && (
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-5">
                      <p className="text-sm text-slate-400 mb-3">Presupuesto vs Coste</p>
                      <div className="w-full bg-slate-800 rounded-full h-3">
                        <div className={`h-3 rounded-full transition-all ${costeEstimado > selected.presupuesto ? 'bg-red-500' : 'bg-green-500'}`}
                          style={{ width: `${Math.min((costeEstimado / selected.presupuesto) * 100, 100)}%` }} />
                      </div>
                      <div className="flex justify-between mt-2 text-xs">
                        <span className="text-slate-500">Gastado: {fmt(costeEstimado)}</span>
                        <span className={costeEstimado > selected.presupuesto ? 'text-red-400' : 'text-green-400'}>
                          {costeEstimado > selected.presupuesto ? 'Sobre presupuesto' : `Restante: ${fmt(selected.presupuesto - costeEstimado)}`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal Proyecto */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative w-full max-w-lg mx-4 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/50">
              <h3 className="text-sm font-semibold text-white">{editId ? 'Editar proyecto' : 'Nuevo proyecto'}</h3>
              <button onClick={() => setShowModal(false)} className="p-1 text-slate-500 hover:text-white rounded"><X size={14} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Nombre *</label>
                <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Cliente</label>
                <select value={form.clienteId} onChange={e => setForm({ ...form, clienteId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500">
                  <option value="">Sin cliente</option>
                  {clientes.map(c => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Presupuesto</label>
                  <input type="number" step="0.01" value={form.presupuesto} onChange={e => setForm({ ...form, presupuesto: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Fecha inicio</label>
                  <input type="date" value={form.fechaInicio} onChange={e => setForm({ ...form, fechaInicio: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Descripcion</label>
                <textarea value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} rows={3}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500 resize-none" />
              </div>
            </div>
            <div className="flex justify-end gap-3 px-5 py-4 border-t border-slate-700/50">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">Cancelar</button>
              <button onClick={guardarProyecto} disabled={!form.nombre}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm rounded-lg transition-colors font-medium">
                {editId ? 'Guardar' : 'Crear'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tarea */}
      {showTareaModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowTareaModal(false)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/50">
              <h3 className="text-sm font-semibold text-white">{editTareaId ? 'Editar tarea' : 'Nueva tarea'}</h3>
              <button onClick={() => setShowTareaModal(false)} className="p-1 text-slate-500 hover:text-white rounded"><X size={14} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Titulo *</label>
                <input value={tareaForm.titulo} onChange={e => setTareaForm({ ...tareaForm, titulo: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Asignado a</label>
                  <input value={tareaForm.asignadoId} onChange={e => setTareaForm({ ...tareaForm, asignadoId: e.target.value })}
                    placeholder="ID del usuario"
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Fecha fin</label>
                  <input type="date" value={tareaForm.fechaFin} onChange={e => setTareaForm({ ...tareaForm, fechaFin: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 px-5 py-4 border-t border-slate-700/50">
              <button onClick={() => setShowTareaModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">Cancelar</button>
              <button onClick={guardarTarea} disabled={!tareaForm.titulo}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm rounded-lg transition-colors font-medium">
                {editTareaId ? 'Guardar' : 'Crear'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Hora */}
      {showHoraModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowHoraModal(false)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/50">
              <h3 className="text-sm font-semibold text-white">Registrar horas</h3>
              <button onClick={() => setShowHoraModal(false)} className="p-1 text-slate-500 hover:text-white rounded"><X size={14} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Fecha</label>
                  <input type="date" value={horaForm.fecha} onChange={e => setHoraForm({ ...horaForm, fecha: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Horas *</label>
                  <input type="number" step="0.25" min="0" value={horaForm.horas} onChange={e => setHoraForm({ ...horaForm, horas: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Descripcion</label>
                <input value={horaForm.descripcion} onChange={e => setHoraForm({ ...horaForm, descripcion: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={horaForm.facturable} onChange={e => setHoraForm({ ...horaForm, facturable: e.target.checked })}
                  className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-blue-600 focus:ring-blue-500" />
                <span className="text-sm text-slate-300">Facturable</span>
              </label>
            </div>
            <div className="flex justify-end gap-3 px-5 py-4 border-t border-slate-700/50">
              <button onClick={() => setShowHoraModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">Cancelar</button>
              <button onClick={guardarHora} disabled={!horaForm.horas}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm rounded-lg transition-colors font-medium">
                Registrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
