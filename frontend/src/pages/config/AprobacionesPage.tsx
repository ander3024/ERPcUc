import { useState, useEffect } from 'react';
import { ShieldCheck, Plus, Trash2, CheckCircle, XCircle, Clock, Edit2 } from 'lucide-react';
import toast from 'react-hot-toast';
import clsx from 'clsx';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('accessToken') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

interface Regla { id: string; nombre: string; tipo: string; umbral: number; aprobadorId: string; activa: boolean; aprobador: { id: string; nombre: string; apellidos: string } }
interface Solicitud { id: string; tipo: string; referenciaTipo: string; referenciaNumero: string; importe: number; estado: string; comentario: string | null; createdAt: string; fechaRespuesta: string | null; solicitante: { nombre: string; apellidos: string }; aprobador: { nombre: string; apellidos: string } }
interface Usuario { id: string; nombre: string; apellidos: string }

const TIPOS = [
  { value: 'COMPRA', label: 'Compra' },
  { value: 'GASTO', label: 'Gasto' },
  { value: 'DESCUENTO', label: 'Descuento' },
];

const ESTADOS_BADGE: Record<string, string> = {
  PENDIENTE: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  APROBADA: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  RECHAZADA: 'bg-red-500/10 text-red-400 border-red-500/20',
};

export default function AprobacionesPage() {
  const [tab, setTab] = useState<'reglas' | 'solicitudes' | 'pendientes'>('pendientes');
  const [reglas, setReglas] = useState<Regla[]>([]);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [pendientes, setPendientes] = useState<Solicitud[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ nombre: '', tipo: 'COMPRA', umbral: '', aprobadorId: '' });

  const fetchReglas = async () => {
    try { const r = await fetch(`${API}/aprobaciones/reglas`, { headers: headers() }); setReglas(await r.json()); } catch {}
  };
  const fetchSolicitudes = async () => {
    try { const r = await fetch(`${API}/aprobaciones/solicitudes`, { headers: headers() }); setSolicitudes(await r.json()); } catch {}
  };
  const fetchPendientes = async () => {
    try { const r = await fetch(`${API}/aprobaciones/pendientes`, { headers: headers() }); setPendientes(await r.json()); } catch {}
  };
  const fetchUsuarios = async () => {
    try { const r = await fetch(`${API}/usuarios`, { headers: headers() }); const d = await r.json(); setUsuarios(Array.isArray(d) ? d : d.data || []); } catch {}
  };

  useEffect(() => { fetchReglas(); fetchSolicitudes(); fetchPendientes(); fetchUsuarios(); }, []);

  const handleSave = async () => {
    if (!form.nombre || !form.aprobadorId || !form.umbral) { toast.error('Completa todos los campos'); return; }
    try {
      const url = editId ? `${API}/aprobaciones/reglas/${editId}` : `${API}/aprobaciones/reglas`;
      const res = await fetch(url, { method: editId ? 'PUT' : 'POST', headers: headers(), body: JSON.stringify({ ...form, umbral: parseFloat(form.umbral) }) });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success(editId ? 'Regla actualizada' : 'Regla creada');
      setShowForm(false); setEditId(null); setForm({ nombre: '', tipo: 'COMPRA', umbral: '', aprobadorId: '' });
      fetchReglas();
    } catch (e: any) { toast.error(e.message); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('¿Eliminar esta regla?')) return;
    try { await fetch(`${API}/aprobaciones/reglas/${id}`, { method: 'DELETE', headers: headers() }); fetchReglas(); toast.success('Eliminada'); } catch { toast.error('Error'); }
  };

  const handleAprobar = async (id: string) => {
    try {
      const res = await fetch(`${API}/aprobaciones/${id}/aprobar`, { method: 'POST', headers: headers(), body: '{}' });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success('Aprobada'); fetchPendientes(); fetchSolicitudes();
    } catch (e: any) { toast.error(e.message); }
  };

  const handleRechazar = async (id: string) => {
    const comentario = prompt('Motivo del rechazo (opcional):');
    try {
      const res = await fetch(`${API}/aprobaciones/${id}/rechazar`, { method: 'POST', headers: headers(), body: JSON.stringify({ comentario }) });
      if (!res.ok) throw new Error((await res.json()).error);
      toast.success('Rechazada'); fetchPendientes(); fetchSolicitudes();
    } catch (e: any) { toast.error(e.message); }
  };

  const openEdit = (r: Regla) => {
    setEditId(r.id); setForm({ nombre: r.nombre, tipo: r.tipo, umbral: String(r.umbral), aprobadorId: r.aprobadorId }); setShowForm(true);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3"><ShieldCheck size={24} /> Aprobaciones</h1>
          <p className="text-slate-400 text-sm mt-1">Workflow de aprobación para compras, gastos y descuentos</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800/50 p-1 rounded-lg w-fit">
        {[
          { key: 'pendientes' as const, label: 'Pendientes', count: pendientes.length },
          { key: 'solicitudes' as const, label: 'Historial' },
          { key: 'reglas' as const, label: 'Reglas' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={clsx('px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-2',
              tab === t.key ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white')}>
            {t.label}
            {t.count ? <span className="bg-yellow-500 text-black text-xs font-bold px-1.5 py-0.5 rounded-full">{t.count}</span> : null}
          </button>
        ))}
      </div>

      {/* Pendientes */}
      {tab === 'pendientes' && (
        pendientes.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <CheckCircle size={48} className="mx-auto mb-4 opacity-30" />
            <p className="text-lg">Sin aprobaciones pendientes</p>
          </div>
        ) : (
          <div className="space-y-3">
            {pendientes.map(s => (
              <div key={s.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-2 py-0.5 rounded">{s.tipo}</span>
                    <span className="text-white font-medium">{s.referenciaTipo} {s.referenciaNumero}</span>
                    <span className="text-emerald-400 font-bold">{s.importe.toFixed(2)} €</span>
                  </div>
                  <p className="text-sm text-slate-400 mt-1">Solicitado por {s.solicitante.nombre} {s.solicitante.apellidos} · {new Date(s.createdAt).toLocaleDateString('es-ES')}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleAprobar(s.id)} className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 text-white rounded-lg text-sm hover:bg-emerald-500">
                    <CheckCircle size={14} /> Aprobar
                  </button>
                  <button onClick={() => handleRechazar(s.id)} className="flex items-center gap-1 px-3 py-1.5 bg-red-600 text-white rounded-lg text-sm hover:bg-red-500">
                    <XCircle size={14} /> Rechazar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Historial */}
      {tab === 'solicitudes' && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase tracking-wider">
                <th className="text-left px-4 py-3">Tipo</th>
                <th className="text-left px-4 py-3">Referencia</th>
                <th className="text-right px-4 py-3">Importe</th>
                <th className="text-left px-4 py-3">Solicitante</th>
                <th className="text-left px-4 py-3">Aprobador</th>
                <th className="text-center px-4 py-3">Estado</th>
                <th className="text-left px-4 py-3">Fecha</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes.map(s => (
                <tr key={s.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                  <td className="px-4 py-2.5 text-slate-300">{s.tipo}</td>
                  <td className="px-4 py-2.5 text-white">{s.referenciaTipo} {s.referenciaNumero}</td>
                  <td className="px-4 py-2.5 text-right text-emerald-400 font-medium">{s.importe.toFixed(2)} €</td>
                  <td className="px-4 py-2.5 text-slate-300">{s.solicitante.nombre} {s.solicitante.apellidos}</td>
                  <td className="px-4 py-2.5 text-slate-300">{s.aprobador.nombre} {s.aprobador.apellidos}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={clsx('px-2 py-0.5 rounded border text-xs font-medium', ESTADOS_BADGE[s.estado])}>{s.estado}</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-400 text-xs">{new Date(s.createdAt).toLocaleDateString('es-ES')}</td>
                </tr>
              ))}
              {solicitudes.length === 0 && (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-500">Sin solicitudes</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Reglas */}
      {tab === 'reglas' && (
        <>
          <div className="flex justify-end">
            <button onClick={() => { setEditId(null); setForm({ nombre: '', tipo: 'COMPRA', umbral: '', aprobadorId: '' }); setShowForm(true); }}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-500">
              <Plus size={14} /> Nueva regla
            </button>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase tracking-wider">
                  <th className="text-left px-4 py-3">Nombre</th>
                  <th className="text-left px-4 py-3">Tipo</th>
                  <th className="text-right px-4 py-3">Umbral</th>
                  <th className="text-left px-4 py-3">Aprobador</th>
                  <th className="text-center px-4 py-3">Estado</th>
                  <th className="text-right px-4 py-3">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {reglas.map(r => (
                  <tr key={r.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-4 py-2.5 text-white font-medium">{r.nombre}</td>
                    <td className="px-4 py-2.5 text-slate-300">{TIPOS.find(t => t.value === r.tipo)?.label || r.tipo}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-400">{r.umbral.toFixed(2)} €</td>
                    <td className="px-4 py-2.5 text-slate-300">{r.aprobador.nombre} {r.aprobador.apellidos}</td>
                    <td className="px-4 py-2.5 text-center">
                      <span className={clsx('px-2 py-0.5 rounded text-xs', r.activa ? 'bg-emerald-500/10 text-emerald-400' : 'bg-slate-700 text-slate-400')}>
                        {r.activa ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(r)} className="p-1.5 hover:bg-slate-700 rounded"><Edit2 size={14} className="text-slate-400" /></button>
                        <button onClick={() => handleDelete(r.id)} className="p-1.5 hover:bg-slate-700 rounded"><Trash2 size={14} className="text-red-400" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {reglas.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">Sin reglas configuradas</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Modal Form */}
      {showForm && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowForm(false)}>
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-white mb-4">{editId ? 'Editar regla' : 'Nueva regla de aprobación'}</h2>
            <div className="space-y-4">
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Nombre</label>
                <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white" placeholder="Ej: Compras > 1000€" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm text-slate-400 mb-1 block">Tipo</label>
                  <select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white">
                    {TIPOS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm text-slate-400 mb-1 block">Umbral (€)</label>
                  <input type="number" value={form.umbral} onChange={e => setForm({ ...form, umbral: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white" placeholder="1000" />
                </div>
              </div>
              <div>
                <label className="text-sm text-slate-400 mb-1 block">Aprobador</label>
                <select value={form.aprobadorId} onChange={e => setForm({ ...form, aprobadorId: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white">
                  <option value="">— Seleccionar —</option>
                  {usuarios.map(u => <option key={u.id} value={u.id}>{u.nombre} {u.apellidos}</option>)}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setShowForm(false)} className="px-4 py-2 border border-slate-700 text-slate-300 rounded-lg text-sm">Cancelar</button>
              <button onClick={handleSave} className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-500">{editId ? 'Guardar' : 'Crear'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
