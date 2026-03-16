import { useState, useRef, useCallback } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import listPlugin from '@fullcalendar/list';
import { Calendar, Plus, X, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const COLORES = ['#ef4444', '#3b82f6', '#8b5cf6', '#22c55e', '#f59e0b', '#ec4899'];

export default function CalendarioPage() {
  const calRef = useRef<any>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ titulo: '', descripcion: '', inicio: '', fin: '', todoElDia: false, color: '#22c55e' });
  const [saving, setSaving] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<any>(null);

  const fetchEvents = useCallback(async (info: any, successCb: any) => {
    try {
      const inicio = info.start.toISOString();
      const fin = info.end.toISOString();
      const r = await fetch(`${API}/calendario/eventos?inicio=${inicio}&fin=${fin}`, { headers: hdrs() });
      const data = await r.json();
      successCb(data);
    } catch {
      successCb([]);
    }
  }, []);

  const handleDateClick = (info: any) => {
    setForm({ titulo: '', descripcion: '', inicio: info.dateStr, fin: '', todoElDia: true, color: '#22c55e' });
    setSelectedEvent(null);
    setShowModal(true);
  };

  const handleEventClick = (info: any) => {
    const event = info.event;
    const props = event.extendedProps;
    if (props.url && !props.editable) {
      window.location.href = props.url;
      return;
    }
    if (props.editable) {
      setSelectedEvent(event);
      setForm({
        titulo: event.title,
        descripcion: props.descripcion || '',
        inicio: event.start?.toISOString().slice(0, 16) || '',
        fin: event.end?.toISOString().slice(0, 16) || '',
        todoElDia: event.allDay,
        color: event.backgroundColor || '#22c55e',
      });
      setShowModal(true);
    }
  };

  const handleEventDrop = async (info: any) => {
    const event = info.event;
    if (!event.extendedProps?.editable) { info.revert(); return; }
    try {
      await fetch(`${API}/calendario/eventos/${event.id}`, {
        method: 'PUT', headers: hdrs(),
        body: JSON.stringify({ inicio: event.start?.toISOString(), fin: event.end?.toISOString() }),
      });
    } catch { info.revert(); }
  };

  const guardar = async () => {
    if (!form.titulo || !form.inicio) return toast.error('Titulo y fecha requeridos');
    setSaving(true);
    try {
      const url = selectedEvent ? `${API}/calendario/eventos/${selectedEvent.id}` : `${API}/calendario/eventos`;
      const method = selectedEvent ? 'PUT' : 'POST';
      const r = await fetch(url, { method, headers: hdrs(), body: JSON.stringify(form) });
      if (!r.ok) throw new Error();
      toast.success(selectedEvent ? 'Evento actualizado' : 'Evento creado');
      setShowModal(false);
      calRef.current?.getApi().refetchEvents();
    } catch { toast.error('Error al guardar'); }
    finally { setSaving(false); }
  };

  const eliminar = async () => {
    if (!selectedEvent) return;
    try {
      await fetch(`${API}/calendario/eventos/${selectedEvent.id}`, { method: 'DELETE', headers: hdrs() });
      toast.success('Evento eliminado');
      setShowModal(false);
      calRef.current?.getApi().refetchEvents();
    } catch { toast.error('Error al eliminar'); }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Calendar className="w-6 h-6 text-blue-400" />
          <h1 className="text-xl font-bold text-white">Calendario</h1>
        </div>
        <button onClick={() => { setSelectedEvent(null); setForm({ titulo: '', descripcion: '', inicio: new Date().toISOString().slice(0, 16), fin: '', todoElDia: false, color: '#22c55e' }); setShowModal(true); }}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg inline-flex items-center gap-2 text-sm transition-colors">
          <Plus className="w-4 h-4" /> Evento
        </button>
      </div>

      {/* Legend */}
      <div className="flex gap-4 mb-4 text-xs text-slate-400">
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-red-500 inline-block"></span> Vencimientos</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-blue-500 inline-block"></span> Entregas</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-purple-500 inline-block"></span> Tareas</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-green-500 inline-block"></span> Eventos</span>
        <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-full bg-yellow-500 inline-block"></span> Alertas</span>
      </div>

      <div className="bg-slate-900 border border-slate-700 rounded-xl p-4 fc-dark">
        <style>{`
          .fc-dark .fc { --fc-border-color: #334155; --fc-page-bg-color: #0f172a; --fc-neutral-bg-color: #1e293b; --fc-today-bg-color: rgba(59,130,246,0.05); }
          .fc-dark .fc-toolbar-title { color: white !important; font-size: 1.1rem !important; }
          .fc-dark .fc-button { background: #334155 !important; border-color: #475569 !important; color: #e2e8f0 !important; font-size: 0.8rem !important; }
          .fc-dark .fc-button-active, .fc-dark .fc-button:hover { background: #3b82f6 !important; border-color: #3b82f6 !important; }
          .fc-dark .fc-col-header-cell { background: #1e293b; }
          .fc-dark .fc-col-header-cell-cushion { color: #94a3b8 !important; font-size: 0.75rem; }
          .fc-dark .fc-daygrid-day-number { color: #94a3b8 !important; font-size: 0.8rem; }
          .fc-dark .fc-event { border: none !important; border-radius: 4px !important; font-size: 0.75rem !important; padding: 1px 4px !important; }
          .fc-dark .fc-daygrid-day.fc-day-today { background: rgba(59,130,246,0.05) !important; }
          .fc-dark .fc-list-day-cushion { background: #1e293b !important; }
          .fc-dark .fc-list-event:hover td { background: #1e293b !important; }
          .fc-dark .fc-list-day-text, .fc-dark .fc-list-day-side-text { color: #e2e8f0 !important; }
        `}</style>
        <FullCalendar
          ref={calRef}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]}
          initialView="dayGridMonth"
          headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek' }}
          events={fetchEvents}
          dateClick={handleDateClick}
          eventClick={handleEventClick}
          eventDrop={handleEventDrop}
          editable={true}
          selectable={true}
          height="auto"
          locale="es"
          buttonText={{ today: 'Hoy', month: 'Mes', week: 'Semana', day: 'Dia', list: 'Lista' }}
        />
      </div>

      {/* Event modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
              <h3 className="text-white font-semibold">{selectedEvent ? 'Editar evento' : 'Nuevo evento'}</h3>
              <button onClick={() => setShowModal(false)} className="p-1 text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Titulo</label>
                <input type="text" value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Descripcion</label>
                <textarea rows={2} value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 resize-none" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm text-slate-400 mb-1">Inicio</label>
                  <input type="datetime-local" value={form.inicio} onChange={e => setForm({ ...form, inicio: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
                </div>
                <div>
                  <label className="block text-sm text-slate-400 mb-1">Fin</label>
                  <input type="datetime-local" value={form.fin} onChange={e => setForm({ ...form, fin: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={() => setForm({ ...form, todoElDia: !form.todoElDia })}
                  className={`w-10 h-5 rounded-full transition-colors relative ${form.todoElDia ? 'bg-blue-600' : 'bg-slate-700'}`}>
                  <div className={`w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all ${form.todoElDia ? 'left-5' : 'left-0.5'}`} />
                </button>
                <span className="text-sm text-slate-400">Todo el dia</span>
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-2">Color</label>
                <div className="flex gap-2">
                  {COLORES.map(c => (
                    <button key={c} onClick={() => setForm({ ...form, color: c })}
                      className={`w-8 h-8 rounded-full transition-all ${form.color === c ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900' : ''}`}
                      style={{ backgroundColor: c }} />
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-700 flex justify-between">
              {selectedEvent && (
                <button onClick={eliminar} className="px-4 py-2 text-red-400 hover:text-red-300 text-sm transition-colors">Eliminar</button>
              )}
              <div className="flex gap-2 ml-auto">
                <button onClick={() => setShowModal(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm transition-colors">Cancelar</button>
                <button onClick={guardar} disabled={saving}
                  className="px-6 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-sm transition-colors">
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
