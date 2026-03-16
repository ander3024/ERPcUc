import { useState, useEffect, useCallback } from 'react';
import { Zap, Plus, Pencil, Trash2, X, Save, ToggleLeft, ToggleRight, Clock, AlertTriangle, Mail, Bell } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Nunca';

const EVENTOS = [
  { value: 'FACTURA_VENCIDA', label: 'Factura vencida' },
  { value: 'STOCK_BAJO', label: 'Stock bajo' },
  { value: 'PRESUPUESTO_SIN_RESPUESTA', label: 'Presupuesto sin respuesta' },
  { value: 'COBRO_REGISTRADO', label: 'Cobro registrado' },
];

const ACCIONES = [
  { value: 'Enviar email', label: 'Enviar email', icon: Mail },
  { value: 'Crear alerta', label: 'Crear alerta', icon: AlertTriangle },
  { value: 'Notificar usuario', label: 'Notificar usuario', icon: Bell },
];

interface Regla {
  id: string;
  nombre: string;
  evento: string;
  condicion: Record<string, any>;
  accion: string;
  activa: boolean;
  ultimaEjecucion: string | null;
  createdAt: string;
}

const DEFAULT_FORM = { nombre: '', evento: 'FACTURA_VENCIDA', accion: 'Enviar email', condicionValor: 30, activa: true };

export default function AutomatizacionesPage() {
  const [reglas, setReglas] = useState<Regla[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState(DEFAULT_FORM);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/config/automatizaciones`, { headers: hdrs() });
      const json = await r.json();
      setReglas(Array.isArray(json) ? json : json.data || []);
    } catch {
      toast.error('Error al cargar reglas');
    }
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const getCondicionLabel = (evento: string) => {
    switch (evento) {
      case 'FACTURA_VENCIDA': return 'Dias vencida mayor que';
      case 'STOCK_BAJO': return 'Stock menor que minimo';
      case 'PRESUPUESTO_SIN_RESPUESTA': return 'Dias sin respuesta mayor que';
      case 'COBRO_REGISTRADO': return 'Importe mayor que';
      default: return 'Valor';
    }
  };

  const buildCondicion = (evento: string, valor: number) => {
    switch (evento) {
      case 'FACTURA_VENCIDA': return { diasVencida: valor };
      case 'STOCK_BAJO': return { stockMenorQueMinimo: true };
      case 'PRESUPUESTO_SIN_RESPUESTA': return { diasSinRespuesta: valor };
      case 'COBRO_REGISTRADO': return { importeMayorQue: valor };
      default: return { valor };
    }
  };

  const extractCondicionValor = (regla: Regla): number => {
    const c = regla.condicion || {};
    return c.diasVencida || c.diasSinRespuesta || c.importeMayorQue || c.valor || 0;
  };

  const guardar = async () => {
    if (!form.nombre.trim()) { toast.error('El nombre es obligatorio'); return; }
    const body = {
      nombre: form.nombre,
      evento: form.evento,
      accion: form.accion,
      condicion: buildCondicion(form.evento, form.condicionValor),
      activa: form.activa,
    };
    try {
      if (editId) {
        await fetch(`${API}/config/automatizaciones/${editId}`, { method: 'PUT', headers: hdrs(), body: JSON.stringify(body) });
        toast.success('Regla actualizada');
      } else {
        await fetch(`${API}/config/automatizaciones`, { method: 'POST', headers: hdrs(), body: JSON.stringify(body) });
        toast.success('Regla creada');
      }
      setShowForm(false);
      setEditId(null);
      setForm(DEFAULT_FORM);
      cargar();
    } catch {
      toast.error('Error al guardar regla');
    }
  };

  const eliminar = async (id: string) => {
    if (!confirm('Eliminar esta regla de automatizacion?')) return;
    try {
      await fetch(`${API}/config/automatizaciones/${id}`, { method: 'DELETE', headers: hdrs() });
      toast.success('Regla eliminada');
      cargar();
    } catch {
      toast.error('Error al eliminar');
    }
  };

  const toggleActiva = async (regla: Regla) => {
    try {
      await fetch(`${API}/config/automatizaciones/${regla.id}`, {
        method: 'PUT', headers: hdrs(),
        body: JSON.stringify({ ...regla, activa: !regla.activa })
      });
      cargar();
    } catch {
      toast.error('Error al cambiar estado');
    }
  };

  const startEdit = (regla: Regla) => {
    setEditId(regla.id);
    setForm({
      nombre: regla.nombre,
      evento: regla.evento,
      accion: regla.accion,
      condicionValor: extractCondicionValor(regla),
      activa: regla.activa,
    });
    setShowForm(true);
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditId(null);
    setForm(DEFAULT_FORM);
  };

  const eventoLabel = (ev: string) => EVENTOS.find(e => e.value === ev)?.label || ev;

  return (
    <div className="flex flex-col h-full p-6 gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Zap className="w-6 h-6 text-yellow-400" />Automatizaciones
          </h1>
          <p className="text-slate-400 text-sm mt-1">Reglas automaticas para eventos del sistema</p>
        </div>
        <button onClick={() => { cancelForm(); setShowForm(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-sm font-medium">
          <Plus className="w-4 h-4" />Nueva regla
        </button>
      </div>

      {showForm && (
        <div className="bg-slate-800 border border-blue-500/30 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-white font-semibold">{editId ? 'Editar regla' : 'Nueva regla'}</h3>
            <button onClick={cancelForm} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Nombre *</label>
              <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })}
                placeholder="Ej: Recordatorio facturas vencidas"
                className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Evento</label>
              <select value={form.evento} onChange={e => setForm({ ...form, evento: e.target.value })}
                className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none">
                {EVENTOS.map(ev => <option key={ev.value} value={ev.value}>{ev.label}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">{getCondicionLabel(form.evento)}</label>
              {form.evento === 'STOCK_BAJO' ? (
                <div className="flex items-center gap-2 h-[38px]">
                  <input type="checkbox" checked={true} disabled className="w-4 h-4 rounded bg-slate-700 border-slate-600" />
                  <span className="text-sm text-slate-300">Activado automaticamente</span>
                </div>
              ) : (
                <input type="number" value={form.condicionValor}
                  onChange={e => setForm({ ...form, condicionValor: parseFloat(e.target.value) || 0 })}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 text-right" />
              )}
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Accion</label>
              <select value={form.accion} onChange={e => setForm({ ...form, accion: e.target.value })}
                className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none">
                {ACCIONES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-3">
            <button onClick={cancelForm}
              className="px-4 py-2 text-sm text-slate-400 hover:text-white">Cancelar</button>
            <button onClick={guardar}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium">
              <Save className="w-4 h-4" />{editId ? 'Actualizar' : 'Crear regla'}
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">Total reglas</div>
          <div className="text-2xl font-bold text-white">{reglas.length}</div>
        </div>
        <div className="bg-slate-800 border border-green-500/20 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">Activas</div>
          <div className="text-2xl font-bold text-green-400">{reglas.filter(r => r.activa).length}</div>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
          <div className="text-xs text-slate-500 mb-1">Inactivas</div>
          <div className="text-2xl font-bold text-slate-400">{reglas.filter(r => !r.activa).length}</div>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-yellow-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : reglas.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <Zap className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="font-medium">No hay reglas de automatizacion</p>
          <p className="text-sm mt-1">Crea una nueva regla para empezar</p>
        </div>
      ) : (
        <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-700/30">
                {['Nombre', 'Evento', 'Accion', 'Activa', 'Ultima ejecucion', 'Acciones'].map(h => (
                  <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {reglas.map(r => (
                <tr key={r.id} className={"border-b border-slate-700/50 hover:bg-slate-700/20 " + (!r.activa ? 'opacity-50' : '')}>
                  <td className="px-4 py-3">
                    <div className="text-white font-medium">{r.nombre}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {r.evento === 'FACTURA_VENCIDA' && `Dias > ${r.condicion?.diasVencida || 0}`}
                      {r.evento === 'STOCK_BAJO' && 'Stock menor que minimo'}
                      {r.evento === 'PRESUPUESTO_SIN_RESPUESTA' && `Dias > ${r.condicion?.diasSinRespuesta || 0}`}
                      {r.evento === 'COBRO_REGISTRADO' && `Importe > ${r.condicion?.importeMayorQue || 0}`}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs px-2.5 py-1 rounded-full bg-slate-700 text-slate-300 font-medium">
                      {eventoLabel(r.evento)}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 text-slate-300 text-sm">
                      {r.accion === 'Enviar email' && <Mail className="w-3.5 h-3.5 text-blue-400" />}
                      {r.accion === 'Crear alerta' && <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />}
                      {r.accion === 'Notificar usuario' && <Bell className="w-3.5 h-3.5 text-purple-400" />}
                      {r.accion}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => toggleActiva(r)} className="focus:outline-none">
                      {r.activa
                        ? <ToggleRight className="w-7 h-7 text-emerald-400" />
                        : <ToggleLeft className="w-7 h-7 text-slate-500" />
                      }
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <Clock className="w-3 h-3" />
                      {fmtDate(r.ultimaEjecucion || '')}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <button onClick={() => startEdit(r)}
                        className="p-1.5 text-slate-400 hover:text-blue-400 rounded hover:bg-slate-700">
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button onClick={() => eliminar(r.id)}
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded hover:bg-slate-700">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
