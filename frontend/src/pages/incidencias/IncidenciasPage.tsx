import { useState, useEffect } from 'react';
import { AlertTriangle, Plus, MessageSquare, X, Send, ChevronRight } from 'lucide-react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';

const ESTADOS_COLOR: Record<string, string> = {
  ABIERTA: 'bg-red-500/20 text-red-400', EN_PROCESO: 'bg-yellow-500/20 text-yellow-400',
  PENDIENTE_CLIENTE: 'bg-orange-500/20 text-orange-400', RESUELTA: 'bg-green-500/20 text-green-400',
  CERRADA: 'bg-slate-500/20 text-slate-400',
};
const PRIORIDAD_COLOR: Record<string, string> = {
  BAJA: 'text-slate-400', MEDIA: 'text-blue-400', ALTA: 'text-orange-400', URGENTE: 'text-red-400',
};
const TIPOS = ['RECLAMACION', 'DEVOLUCION', 'GARANTIA', 'CALIDAD', 'CONSULTA'];
const ESTADOS = ['ABIERTA', 'EN_PROCESO', 'PENDIENTE_CLIENTE', 'RESUELTA', 'CERRADA'];
const PRIORIDADES = ['BAJA', 'MEDIA', 'ALTA', 'URGENTE'];

export default function IncidenciasPage() {
  const [incidencias, setIncidencias] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [selected, setSelected] = useState<any>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ asunto: '', descripcion: '', tipo: 'RECLAMACION', prioridad: 'MEDIA', clienteId: '' });
  const [nota, setNota] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [loading, setLoading] = useState(true);

  const load = () => {
    const params = filtroEstado ? `?estado=${filtroEstado}` : '';
    Promise.all([
      api.get(`/incidencias${params}`),
      api.get('/incidencias/stats'),
    ]).then(([i, s]) => {
      setIncidencias(i.data);
      setStats(s.data);
    }).catch(() => {}).finally(() => setLoading(false));
  };
  useEffect(load, [filtroEstado]);

  const crear = async () => {
    if (!form.asunto || !form.descripcion) return toast.error('Asunto y descripción requeridos');
    try {
      await api.post('/incidencias', form);
      toast.success('Incidencia creada');
      setCreating(false);
      setForm({ asunto: '', descripcion: '', tipo: 'RECLAMACION', prioridad: 'MEDIA', clienteId: '' });
      load();
    } catch { toast.error('Error'); }
  };

  const loadDetail = async (id: string) => {
    const r = await api.get(`/incidencias/${id}`);
    setSelected(r.data);
  };

  const cambiarEstado = async (estado: string) => {
    if (!selected) return;
    try {
      await api.put(`/incidencias/${selected.id}`, { estado });
      toast.success('Estado actualizado');
      loadDetail(selected.id);
      load();
    } catch { toast.error('Error'); }
  };

  const enviarNota = async () => {
    if (!nota.trim() || !selected) return;
    try {
      await api.post(`/incidencias/${selected.id}/notas`, { texto: nota });
      setNota('');
      loadDetail(selected.id);
    } catch { toast.error('Error'); }
  };

  if (loading) return <div className="p-6 text-slate-400">Cargando...</div>;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2"><AlertTriangle size={24} /> Incidencias</h1>
        <button onClick={() => setCreating(true)} className="flex items-center gap-1.5 px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg"><Plus size={14} />Nueva</button>
      </div>

      {/* KPIs */}
      {stats && (
        <div className="grid grid-cols-4 gap-4">
          {[
            { label: 'Abiertas', value: stats.abiertas, color: 'text-red-400' },
            { label: 'En proceso', value: stats.enProceso, color: 'text-yellow-400' },
            { label: 'Resueltas este mes', value: stats.resueltasMes, color: 'text-green-400' },
            { label: 'Total activas', value: stats.abiertas + stats.enProceso, color: 'text-blue-400' },
          ].map((k, i) => (
            <div key={i} className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 text-center">
              <div className={`text-2xl font-bold ${k.color}`}>{k.value}</div>
              <div className="text-xs text-slate-400 mt-1">{k.label}</div>
            </div>
          ))}
        </div>
      )}

      {/* Create form */}
      {creating && (
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-white font-semibold">Nueva incidencia</h3>
            <button onClick={() => setCreating(false)} className="text-slate-400 hover:text-white"><X size={18} /></button>
          </div>
          <input value={form.asunto} onChange={e => setForm({ ...form, asunto: e.target.value })} placeholder="Asunto" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
              {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
            <select value={form.prioridad} onChange={e => setForm({ ...form, prioridad: e.target.value })} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
              {PRIORIDADES.map(p => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <textarea value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} rows={4} placeholder="Descripción..." className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
          <div className="flex justify-end"><button onClick={crear} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm rounded-lg">Crear</button></div>
        </div>
      )}

      <div className="flex gap-6">
        {/* List */}
        <div className="flex-1 space-y-2">
          <div className="flex gap-1 mb-3">
            <button onClick={() => setFiltroEstado('')} className={`px-3 py-1 rounded-full text-xs ${!filtroEstado ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>Todas</button>
            {ESTADOS.map(e => (
              <button key={e} onClick={() => setFiltroEstado(e)} className={`px-3 py-1 rounded-full text-xs ${filtroEstado === e ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'}`}>{e.replace('_', ' ')}</button>
            ))}
          </div>
          {incidencias.map(inc => (
            <div key={inc.id} onClick={() => loadDetail(inc.id)}
              className={`bg-slate-800/50 border rounded-xl p-3 cursor-pointer hover:border-indigo-500/50 transition-colors ${selected?.id === inc.id ? 'border-indigo-500' : 'border-slate-700'}`}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs text-slate-500">{inc.numero}</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] ${ESTADOS_COLOR[inc.estado]}`}>{inc.estado.replace('_', ' ')}</span>
              </div>
              <div className="text-sm text-white font-medium">{inc.asunto}</div>
              <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                <span className={PRIORIDAD_COLOR[inc.prioridad]}>{inc.prioridad}</span>
                <span>{inc.tipo}</span>
                {inc.cliente && <span>{inc.cliente.nombre}</span>}
                {inc._count?.notas > 0 && <span className="flex items-center gap-0.5"><MessageSquare size={10} />{inc._count.notas}</span>}
              </div>
            </div>
          ))}
          {incidencias.length === 0 && <p className="text-center text-slate-500 py-8">No hay incidencias</p>}
        </div>

        {/* Detail */}
        {selected && (
          <div className="w-96 bg-slate-800/50 border border-slate-700 rounded-xl p-4 space-y-3 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">{selected.numero}</span>
              <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-white"><X size={16} /></button>
            </div>
            <h3 className="text-white font-semibold">{selected.asunto}</h3>
            <div className="flex flex-wrap gap-2">
              <span className={`px-2 py-0.5 rounded-full text-xs ${ESTADOS_COLOR[selected.estado]}`}>{selected.estado}</span>
              <span className={`text-xs ${PRIORIDAD_COLOR[selected.prioridad]}`}>{selected.prioridad}</span>
              <span className="text-xs text-slate-500">{selected.tipo}</span>
            </div>
            <p className="text-sm text-slate-300">{selected.descripcion}</p>
            {selected.cliente && <p className="text-xs text-slate-400">Cliente: {selected.cliente.nombre}</p>}
            <p className="text-xs text-slate-500">Creado por {selected.creadoPor?.nombre} · {new Date(selected.createdAt).toLocaleDateString('es-ES')}</p>

            {/* Change estado */}
            <div className="flex flex-wrap gap-1">
              {ESTADOS.filter(e => e !== selected.estado).map(e => (
                <button key={e} onClick={() => cambiarEstado(e)} className="px-2 py-1 bg-slate-700 hover:bg-slate-600 text-xs text-slate-300 rounded">
                  <ChevronRight size={10} className="inline" /> {e.replace('_', ' ')}
                </button>
              ))}
            </div>

            {/* Solution */}
            {selected.solucion && (
              <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3">
                <div className="text-xs text-green-400 font-medium mb-1">Solución</div>
                <p className="text-sm text-slate-300">{selected.solucion}</p>
              </div>
            )}

            {/* Notes */}
            <div className="border-t border-slate-700 pt-3 space-y-2">
              <h4 className="text-xs text-slate-400 font-medium">Notas ({selected.notas?.length || 0})</h4>
              {selected.notas?.map((n: any) => (
                <div key={n.id} className={`p-2 rounded-lg text-xs ${n.esInterna ? 'bg-yellow-500/10 border border-yellow-500/20' : 'bg-slate-700/50'}`}>
                  <div className="flex justify-between mb-1">
                    <span className="text-slate-400">{n.autor?.nombre}{n.esInterna && ' (interna)'}</span>
                    <span className="text-slate-500">{new Date(n.createdAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  <p className="text-slate-300">{n.texto}</p>
                </div>
              ))}
              <div className="flex gap-2">
                <input value={nota} onChange={e => setNota(e.target.value)} placeholder="Añadir nota..."
                  onKeyDown={e => e.key === 'Enter' && enviarNota()}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-white text-xs" />
                <button onClick={enviarNota} className="p-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg"><Send size={12} /></button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
