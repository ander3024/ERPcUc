import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const COLUMNAS = [
  { id: 'PENDIENTE', label: 'Pendiente', color: 'bg-gray-100 dark:bg-gray-800', dot: 'bg-gray-400' },
  { id: 'EN_PROGRESO', label: 'En Progreso', color: 'bg-blue-50 dark:bg-blue-900/20', dot: 'bg-blue-500' },
  { id: 'EN_REVISION', label: 'En Revisión', color: 'bg-yellow-50 dark:bg-yellow-900/20', dot: 'bg-yellow-500' },
  { id: 'COMPLETADA', label: 'Completada', color: 'bg-green-50 dark:bg-green-900/20', dot: 'bg-green-500' }
];

const PRIORIDADES: Record<string, { label: string; color: string }> = {
  URGENTE: { label: 'Urgente', color: 'bg-red-100 text-red-700' },
  ALTA: { label: 'Alta', color: 'bg-orange-100 text-orange-700' },
  MEDIA: { label: 'Media', color: 'bg-blue-100 text-blue-700' },
  BAJA: { label: 'Baja', color: 'bg-gray-100 text-gray-700' }
};

export default function TareasKanbanPage() {
  const [tareas, setTareas] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [modalNueva, setModalNueva] = useState(false);
  const [editando, setEditando] = useState<any>(null);
  const [form, setForm] = useState({ titulo: '', descripcion: '', prioridad: 'MEDIA', asignadoAId: '', fechaLimite: '', proyecto: '', etiquetas: '' });
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const [dragging, setDragging] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${API}/tareas`, { headers: headers() }),
        fetch(`${API}/tareas/estadisticas`, { headers: headers() })
      ]);
      setTareas(await r1.json());
      setStats(await r2.json());
    } catch (err) { console.error(err); }
  }, []);

  const cargarUsuarios = useCallback(async () => {
    try {
      const r = await fetch(`${API}/mensajeria/usuarios`, { headers: headers() });
      setUsuarios(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => { cargar(); cargarUsuarios(); }, [cargar, cargarUsuarios]);

  const guardar = async () => {
    if (!form.titulo.trim()) return;
    try {
      const url = editando ? `${API}/tareas/${editando.id}` : `${API}/tareas`;
      await fetch(url, {
        method: editando ? 'PUT' : 'POST', headers: headers(),
        body: JSON.stringify({ ...form, fechaLimite: form.fechaLimite || null, asignadoAId: form.asignadoAId || undefined })
      });
      setModalNueva(false);
      setEditando(null);
      setForm({ titulo: '', descripcion: '', prioridad: 'MEDIA', asignadoAId: '', fechaLimite: '', proyecto: '', etiquetas: '' });
      cargar();
    } catch (err) { console.error(err); }
  };

  const mover = async (tareaId: string, nuevoEstado: string) => {
    try {
      await fetch(`${API}/tareas/${tareaId}/mover`, {
        method: 'PUT', headers: headers(),
        body: JSON.stringify({ estado: nuevoEstado, orden: 0 })
      });
      cargar();
    } catch (err) { console.error(err); }
  };

  const eliminar = async (id: string) => {
    try {
      await fetch(`${API}/tareas/${id}`, { method: 'DELETE', headers: headers() });
      cargar();
    } catch (err) { console.error(err); }
  };

  const abrirEdicion = (t: any) => {
    setEditando(t);
    setForm({ titulo: t.titulo, descripcion: t.descripcion || '', prioridad: t.prioridad, asignadoAId: t.asignadoAId, fechaLimite: t.fechaLimite?.substring(0, 10) || '', proyecto: t.proyecto || '', etiquetas: t.etiquetas || '' });
    setModalNueva(true);
  };

  const isVencida = (t: any) => t.fechaLimite && new Date(t.fechaLimite) < new Date() && t.estado !== 'COMPLETADA';

  return (
    <div className="p-6 bg-gray-50 dark:bg-gray-900 min-h-screen">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Tablero de Tareas</h1>
          {stats && (
            <p className="text-sm text-gray-500 mt-1">
              {stats.total} tareas | {stats.tasaCompletado}% completadas
              {stats.vencidas > 0 && <span className="text-red-500 ml-2">| {stats.vencidas} vencidas</span>}
            </p>
          )}
        </div>
        <button onClick={() => { setEditando(null); setForm({ titulo: '', descripcion: '', prioridad: 'MEDIA', asignadoAId: '', fechaLimite: '', proyecto: '', etiquetas: '' }); setModalNueva(true); }}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
          + Nueva Tarea
        </button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {COLUMNAS.map(col => {
          const tareasCol = tareas.filter(t => t.estado === col.id);
          return (
            <div key={col.id} className={`${col.color} rounded-xl p-3 min-h-[60vh]`}
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); if (dragging) mover(dragging, col.id); setDragging(null); }}>
              <div className="flex items-center gap-2 mb-3 px-1">
                <div className={`w-2.5 h-2.5 rounded-full ${col.dot}`} />
                <h3 className="font-semibold text-sm text-gray-700 dark:text-gray-300">{col.label}</h3>
                <span className="ml-auto text-xs text-gray-400 bg-white dark:bg-gray-700 rounded-full px-2 py-0.5">{tareasCol.length}</span>
              </div>
              <div className="space-y-2">
                {tareasCol.map(t => (
                  <div key={t.id} draggable onDragStart={() => setDragging(t.id)} onDragEnd={() => setDragging(null)}
                    className={`bg-white dark:bg-gray-800 rounded-lg p-3 shadow-sm border dark:border-gray-700 cursor-grab hover:shadow-md transition-shadow ${isVencida(t) ? 'border-l-4 border-l-red-500' : ''}`}>
                    <div className="flex items-start justify-between mb-1">
                      <p className="font-medium text-sm text-gray-900 dark:text-white leading-tight">{t.titulo}</p>
                      <div className="flex gap-1 ml-2 flex-shrink-0">
                        <button onClick={() => abrirEdicion(t)} className="text-gray-400 hover:text-blue-500 text-xs">Ed</button>
                        <button onClick={() => eliminar(t.id)} className="text-gray-400 hover:text-red-500 text-xs">X</button>
                      </div>
                    </div>
                    {t.descripcion && <p className="text-xs text-gray-500 mb-2 line-clamp-2">{t.descripcion}</p>}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${PRIORIDADES[t.prioridad]?.color || 'bg-gray-100'}`}>
                        {PRIORIDADES[t.prioridad]?.label || t.prioridad}
                      </span>
                      {t.proyecto && <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">{t.proyecto}</span>}
                      {t.fechaLimite && (
                        <span className={`text-xs ${isVencida(t) ? 'text-red-500 font-medium' : 'text-gray-400'}`}>
                          {new Date(t.fechaLimite).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' })}
                        </span>
                      )}
                    </div>
                    {t.asignadoA && (
                      <div className="flex items-center gap-1.5 mt-2">
                        <div className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-[10px] font-bold text-blue-600">
                          {t.asignadoA.nombre?.[0] || '?'}
                        </div>
                        <span className="text-xs text-gray-400">{t.asignadoA.nombre}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {modalNueva && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg p-6">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{editando ? 'Editar Tarea' : 'Nueva Tarea'}</h3>
            <div className="space-y-3">
              <input value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))} placeholder="Título *"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <textarea value={form.descripcion} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))} placeholder="Descripción" rows={3}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.prioridad} onChange={e => setForm(f => ({ ...f, prioridad: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  <option value="BAJA">Baja</option>
                  <option value="MEDIA">Media</option>
                  <option value="ALTA">Alta</option>
                  <option value="URGENTE">Urgente</option>
                </select>
                <select value={form.asignadoAId} onChange={e => setForm(f => ({ ...f, asignadoAId: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  <option value="">Asignarme a mí</option>
                  {usuarios.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                </select>
                <input type="date" value={form.fechaLimite} onChange={e => setForm(f => ({ ...f, fechaLimite: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
                <input value={form.proyecto} onChange={e => setForm(f => ({ ...f, proyecto: e.target.value }))} placeholder="Proyecto"
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              </div>
              <input value={form.etiquetas} onChange={e => setForm(f => ({ ...f, etiquetas: e.target.value }))} placeholder="Etiquetas (separadas por coma)"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => { setModalNueva(false); setEditando(null); }} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={guardar} disabled={!form.titulo.trim()} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
                {editando ? 'Guardar' : 'Crear'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
