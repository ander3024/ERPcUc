import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import toast from 'react-hot-toast';
import { Plus, Phone, Mail, Users, CheckSquare, Square, Trash2, Edit, Clock, AlertTriangle } from 'lucide-react';

const TIPO_ICONS: Record<string, any> = { llamada: Phone, email: Mail, reunion: Users, tarea: CheckSquare };
const PRIORIDAD_CLS: Record<string, string> = {
  alta: 'bg-red-500/20 text-red-400',
  media: 'bg-yellow-500/20 text-yellow-400',
  baja: 'bg-green-500/20 text-green-400'
};

export default function RecordatoriosPage() {
  const [records, setRecords] = useState<any[]>([]);
  const [filtro, setFiltro] = useState('pendientes');
  const [showModal, setShowModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);

  const fetchRecords = useCallback(async () => {
    try {
      const params: any = {};
      if (filtro === 'pendientes') params.completado = 'false';
      else if (filtro === 'completados') params.completado = 'true';
      const { data } = await api.get('/recordatorios-crm', { params });
      setRecords(data);
    } catch {}
  }, [filtro]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const toggleComplete = async (id: string) => {
    try {
      await api.put(`/recordatorios-crm/${id}/completar`);
      fetchRecords();
    } catch {}
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Eliminar este recordatorio?')) return;
    await api.delete(`/recordatorios-crm/${id}`);
    toast.success('Eliminado');
    fetchRecords();
  };

  const isVencido = (fecha: string) => new Date(fecha) < new Date();
  const isHoy = (fecha: string) => new Date(fecha).toDateString() === new Date().toDateString();

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Recordatorios CRM</h1>
        <button onClick={() => { setEditId(null); setShowModal(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
          <Plus size={16} /> Nuevo recordatorio
        </button>
      </div>

      <div className="flex gap-2">
        {[
          { key: 'pendientes', label: 'Pendientes' },
          { key: 'todos', label: 'Todos' },
          { key: 'completados', label: 'Completados' },
        ].map(f => (
          <button key={f.key} onClick={() => setFiltro(f.key)}
            className={`px-4 py-2 rounded-lg text-sm ${filtro === f.key ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700/50'}`}>
            {f.label}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {records.map(r => {
          const Icon = TIPO_ICONS[r.tipo] || CheckSquare;
          const vencido = !r.completado && isVencido(r.fechaVence);
          const hoy = isHoy(r.fechaVence);
          return (
            <div key={r.id} className={`flex items-center gap-4 p-4 bg-slate-800/50 border border-slate-700 rounded-xl ${r.completado ? 'opacity-60' : ''}`}>
              <button onClick={(e) => { e.stopPropagation(); toggleComplete(r.id); }}
                className="text-slate-400 hover:text-green-400">
                {r.completado ? <CheckSquare size={20} className="text-green-400" /> : <Square size={20} />}
              </button>
              <Icon size={18} className="text-slate-400" />
              <div className="flex-1">
                <div className={`font-medium ${r.completado ? 'line-through text-slate-500' : 'text-white'}`}>{r.titulo}</div>
                {r.cliente && <div className="text-xs text-slate-400">{r.cliente.nombre}</div>}
                {r.descripcion && <div className="text-xs text-slate-500 mt-1">{r.descripcion}</div>}
              </div>
              <span className={`px-2 py-0.5 text-xs rounded-full ${PRIORIDAD_CLS[r.prioridad] || ''}`}>{r.prioridad}</span>
              <span className={`text-xs ${vencido ? 'text-red-400' : hoy ? 'text-orange-400' : 'text-slate-400'}`}>
                {vencido && <AlertTriangle size={12} className="inline mr-1" />}
                {new Date(r.fechaVence).toLocaleDateString('es-ES')}
              </span>
              <button onClick={(e) => { e.stopPropagation(); setEditId(r.id); setShowModal(true); }}
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded"><Edit size={14} /></button>
              <button onClick={(e) => { e.stopPropagation(); handleDelete(r.id); }}
                className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded"><Trash2 size={14} /></button>
            </div>
          );
        })}
        {records.length === 0 && (
          <div className="text-center py-12 text-slate-400">Sin recordatorios</div>
        )}
      </div>

      {showModal && <ModalRecordatorio editId={editId} onClose={() => setShowModal(false)} onSaved={() => { setShowModal(false); fetchRecords(); }} />}
    </div>
  );
}

function ModalRecordatorio({ editId, onClose, onSaved }: { editId: string | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ titulo: '', descripcion: '', fechaVence: '', prioridad: 'media', tipo: 'llamada', clienteId: '' });
  const [clientes, setClientes] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/clientes?limit=200').then(r => setClientes(Array.isArray(r.data) ? r.data : r.data.clientes || [])).catch(() => {});
    if (editId) {
      api.get(`/recordatorios-crm`).then(r => {
        const rec = (r.data || []).find((x: any) => x.id === editId);
        if (rec) setForm({
          titulo: rec.titulo, descripcion: rec.descripcion || '', prioridad: rec.prioridad,
          tipo: rec.tipo, clienteId: rec.clienteId || '',
          fechaVence: new Date(rec.fechaVence).toISOString().substring(0, 16)
        });
      });
    }
  }, [editId]);

  const handleSave = async () => {
    if (!form.titulo || !form.fechaVence) { toast.error('Titulo y fecha son obligatorios'); return; }
    setSaving(true);
    try {
      if (editId) {
        await api.put(`/recordatorios-crm/${editId}`, form);
      } else {
        await api.post('/recordatorios-crm', form);
      }
      toast.success(editId ? 'Actualizado' : 'Creado');
      onSaved();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b border-slate-700">
          <h2 className="text-lg font-semibold text-white">{editId ? 'Editar recordatorio' : 'Nuevo recordatorio'}</h2>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm text-slate-400 mb-1">Titulo</label>
            <input value={form.titulo} onChange={e => setForm(p => ({ ...p, titulo: e.target.value }))}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-slate-400 mb-1">Tipo</label>
              <select value={form.tipo} onChange={e => setForm(p => ({ ...p, tipo: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                <option value="llamada">Llamada</option>
                <option value="email">Email</option>
                <option value="reunion">Reunion</option>
                <option value="tarea">Tarea</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Prioridad</label>
              <select value={form.prioridad} onChange={e => setForm(p => ({ ...p, prioridad: e.target.value }))}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                <option value="alta">Alta</option>
                <option value="media">Media</option>
                <option value="baja">Baja</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Fecha y hora</label>
            <input type="datetime-local" value={form.fechaVence} onChange={e => setForm(p => ({ ...p, fechaVence: e.target.value }))}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Cliente (opcional)</label>
            <select value={form.clienteId} onChange={e => setForm(p => ({ ...p, clienteId: e.target.value }))}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
              <option value="">Sin cliente</option>
              {clientes.map((c: any) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm text-slate-400 mb-1">Descripcion</label>
            <textarea value={form.descripcion} onChange={e => setForm(p => ({ ...p, descripcion: e.target.value }))}
              rows={3} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
          </div>
        </div>
        <div className="flex justify-end gap-2 p-5 border-t border-slate-700">
          <button onClick={onClose} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">Cancelar</button>
          <button onClick={handleSave} disabled={saving}
            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}