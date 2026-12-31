import { useState, useEffect } from 'react';
import { Mail, Plus, Edit, Trash2, Eye, Sparkles, Save, X } from 'lucide-react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';

const TIPOS = ['factura', 'presupuesto', 'albaran', 'cobro', 'recordatorio', 'vencimiento', 'bienvenida'];
const TIPO_COLORS: Record<string, string> = {
  factura: 'bg-green-500/20 text-green-400', presupuesto: 'bg-blue-500/20 text-blue-400',
  albaran: 'bg-orange-500/20 text-orange-400', cobro: 'bg-purple-500/20 text-purple-400',
  recordatorio: 'bg-yellow-500/20 text-yellow-400', vencimiento: 'bg-red-500/20 text-red-400',
  bienvenida: 'bg-cyan-500/20 text-cyan-400',
};

export default function PlantillasEmailPage() {
  const [plantillas, setPlantillas] = useState<any[]>([]);
  const [variablesPorTipo, setVariablesPorTipo] = useState<Record<string, string[]>>({});
  const [editing, setEditing] = useState<any>(null);
  const [preview, setPreview] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    Promise.all([
      api.get('/plantillas-email'),
      api.get('/plantillas-email/variables'),
    ]).then(([p, v]) => {
      setPlantillas(p.data);
      setVariablesPorTipo(v.data);
    }).catch(() => toast.error('Error cargando plantillas')).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const save = async () => {
    if (!editing) return;
    try {
      if (editing.id) {
        await api.put(`/plantillas-email/${editing.id}`, editing);
        toast.success('Plantilla actualizada');
      } else {
        await api.post('/plantillas-email', { ...editing, variables: variablesPorTipo[editing.tipo] || [] });
        toast.success('Plantilla creada');
      }
      setEditing(null);
      load();
    } catch {
      toast.error('Error guardando');
    }
  };

  const remove = async (id: string) => {
    if (!confirm('¿Eliminar esta plantilla?')) return;
    try {
      await api.delete(`/plantillas-email/${id}`);
      toast.success('Eliminada');
      load();
    } catch {
      toast.error('Error');
    }
  };

  const seed = async () => {
    try {
      const r = await api.post('/plantillas-email/seed');
      toast.success(r.data.message);
      load();
    } catch {
      toast.error('Error');
    }
  };

  const showPreview = async (p: any) => {
    const vars: Record<string, string> = {};
    (variablesPorTipo[p.tipo] || []).forEach(v => { vars[v] = `[${v}]`; });
    try {
      const r = await api.post(`/plantillas-email/${p.id}/preview`, { variables: vars });
      setPreview(r.data);
    } catch {
      toast.error('Error en preview');
    }
  };

  if (loading) return <div className="p-6 text-slate-400">Cargando...</div>;

  const varsForTipo = editing ? (variablesPorTipo[editing.tipo] || []) : [];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Mail size={24} /> Plantillas de Email</h1>
        <div className="flex gap-2">
          {plantillas.length === 0 && (
            <button onClick={seed} className="flex items-center gap-1.5 px-3 py-2 bg-purple-600 hover:bg-purple-700 text-white text-sm rounded-lg"><Sparkles size={14} />Crear por defecto</button>
          )}
          <button onClick={() => setEditing({ nombre: '', asunto: '', cuerpo: '', tipo: 'factura', activa: true })} className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg"><Plus size={14} />Nueva</button>
        </div>
      </div>

      {/* Editor */}
      {editing && (
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-white font-semibold">{editing.id ? 'Editar' : 'Nueva'} plantilla</h3>
            <button onClick={() => setEditing(null)} className="text-slate-400 hover:text-white"><X size={18} /></button>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <input value={editing.nombre} onChange={e => setEditing({ ...editing, nombre: e.target.value })} placeholder="Nombre" className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
            <select value={editing.tipo} onChange={e => setEditing({ ...editing, tipo: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
              {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <label className="flex items-center gap-2 text-sm text-slate-300">
              <input type="checkbox" checked={editing.activa} onChange={e => setEditing({ ...editing, activa: e.target.checked })} className="accent-indigo-500" />Activa
            </label>
          </div>
          <input value={editing.asunto} onChange={e => setEditing({ ...editing, asunto: e.target.value })} placeholder="Asunto" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
          <div>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {varsForTipo.map(v => (
                <button key={v} onClick={() => setEditing({ ...editing, cuerpo: editing.cuerpo + `{{${v}}}` })}
                  className="px-2 py-0.5 bg-indigo-500/20 text-indigo-400 text-xs rounded-full hover:bg-indigo-500/30">{`{{${v}}}`}</button>
              ))}
            </div>
            <textarea value={editing.cuerpo} onChange={e => setEditing({ ...editing, cuerpo: e.target.value })} rows={8} placeholder="Cuerpo del email..." className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm font-mono" />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setEditing(null)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
            <button onClick={save} className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg"><Save size={14} />Guardar</button>
          </div>
        </div>
      )}

      {/* Preview modal */}
      {preview && (
        <div className="bg-slate-800/50 border border-indigo-500/30 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-white font-semibold flex items-center gap-2"><Eye size={16} />Vista previa</h3>
            <button onClick={() => setPreview(null)} className="text-slate-400 hover:text-white"><X size={18} /></button>
          </div>
          <div className="text-sm text-indigo-400 mb-2">Asunto: {preview.asunto}</div>
          <div className="bg-slate-900 rounded-lg p-4 text-sm text-slate-300 whitespace-pre-wrap">{preview.cuerpo}</div>
        </div>
      )}

      {/* Table */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700">
              <th className="text-left p-3">Nombre</th>
              <th className="text-left p-3">Tipo</th>
              <th className="text-left p-3">Asunto</th>
              <th className="text-center p-3">Activa</th>
              <th className="text-right p-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {plantillas.map(p => (
              <tr key={p.id} className="border-b border-slate-800 hover:bg-slate-700/30">
                <td className="p-3 text-white">{p.nombre}</td>
                <td className="p-3"><span className={`px-2 py-0.5 rounded-full text-xs ${TIPO_COLORS[p.tipo] || 'bg-slate-600 text-slate-300'}`}>{p.tipo}</span></td>
                <td className="p-3 text-slate-300 truncate max-w-[300px]">{p.asunto}</td>
                <td className="p-3 text-center">{p.activa ? <span className="text-green-400">Sí</span> : <span className="text-slate-500">No</span>}</td>
                <td className="p-3 text-right">
                  <div className="flex justify-end gap-1">
                    <button onClick={() => showPreview(p)} className="p-1.5 text-slate-400 hover:text-blue-400"><Eye size={14} /></button>
                    <button onClick={() => setEditing(p)} className="p-1.5 text-slate-400 hover:text-indigo-400"><Edit size={14} /></button>
                    <button onClick={() => remove(p.id)} className="p-1.5 text-slate-400 hover:text-red-400"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
            {plantillas.length === 0 && (
              <tr><td colSpan={5} className="p-8 text-center text-slate-500">No hay plantillas. Usa el botón "Crear por defecto" para generar las plantillas estándar.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
