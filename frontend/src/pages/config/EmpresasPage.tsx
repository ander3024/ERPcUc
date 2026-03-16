import { useState, useEffect } from 'react';
import { Building2, Plus, Users, Loader2, Trash2, X, Check } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

interface Empresa {
  id: string;
  nombre: string;
  nif: string;
  email?: string;
  telefono?: string;
  direccion?: string;
  rol: string;
  esActiva: boolean;
}

export default function EmpresasPage() {
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ nombre: '', nif: '', email: '', telefono: '', direccion: '' });
  const [saving, setSaving] = useState(false);
  const [showMembers, setShowMembers] = useState<string | null>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [newEmail, setNewEmail] = useState('');
  const [newRol, setNewRol] = useState('usuario');

  useEffect(() => { fetchEmpresas(); }, []);

  const fetchEmpresas = async () => {
    try {
      const r = await fetch(API + '/empresas/mis-empresas', { headers: hdrs() });
      const d = await r.json();
      setEmpresas(Array.isArray(d) ? d : []);
    } catch {} finally { setLoading(false); }
  };

  const crear = async () => {
    if (!form.nombre || !form.nif) return toast.error('Nombre y NIF requeridos');
    setSaving(true);
    try {
      const r = await fetch(API + '/empresas', { method: 'POST', headers: hdrs(), body: JSON.stringify(form) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      toast.success('Empresa creada');
      setShowNew(false);
      setForm({ nombre: '', nif: '', email: '', telefono: '', direccion: '' });
      fetchEmpresas();
    } catch (e: any) { toast.error(e.message); }
    finally { setSaving(false); }
  };

  const seleccionar = async (id: string) => {
    try {
      const r = await fetch(API + `/empresas/${id}/seleccionar`, { method: 'PUT', headers: hdrs() });
      if (!r.ok) throw new Error();
      toast.success('Empresa seleccionada');
      window.location.reload();
    } catch { toast.error('Error al seleccionar'); }
  };

  const anadirMiembro = async () => {
    if (!showMembers || !newEmail) return;
    try {
      const r = await fetch(API + `/empresas/${showMembers}/usuarios`, {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ email: newEmail, rol: newRol }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      toast.success('Usuario anadido');
      setNewEmail('');
    } catch (e: any) { toast.error(e.message); }
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 text-blue-400 animate-spin" /></div>;

  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Building2 className="w-6 h-6 text-blue-400" />
          <h1 className="text-xl font-bold text-white">Mis empresas</h1>
        </div>
        <button onClick={() => setShowNew(true)}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg inline-flex items-center gap-2 text-sm transition-colors">
          <Plus className="w-4 h-4" /> Nueva empresa
        </button>
      </div>

      <div className="space-y-3">
        {empresas.map(e => (
          <div key={e.id} className="bg-slate-900 border border-slate-700 rounded-xl p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center shrink-0">
              <span className="text-lg font-bold text-blue-400">{e.nombre[0]}</span>
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <h3 className="text-white font-medium">{e.nombre}</h3>
                {e.esActiva && <span className="text-xs px-2 py-0.5 bg-green-500/10 text-green-400 rounded-full border border-green-500/20">Activa</span>}
                <span className="text-xs px-2 py-0.5 bg-slate-700 text-slate-400 rounded-full">{e.rol}</span>
              </div>
              <p className="text-sm text-slate-400">{e.nif} {e.email ? `| ${e.email}` : ''}</p>
            </div>
            <div className="flex gap-2">
              {!e.esActiva && (
                <button onClick={() => seleccionar(e.id)}
                  className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-xs transition-colors">
                  Seleccionar
                </button>
              )}
              <button onClick={() => setShowMembers(e.id)}
                className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-lg transition-colors">
                <Users className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}

        {empresas.length === 0 && (
          <div className="text-center py-12 text-slate-500">
            <Building2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p className="text-sm">No tienes empresas. Crea la primera.</p>
          </div>
        )}
      </div>

      {/* New empresa modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowNew(false)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
              <h3 className="text-white font-semibold">Nueva empresa</h3>
              <button onClick={() => setShowNew(false)} className="p-1 text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              {(['nombre', 'nif', 'email', 'telefono', 'direccion'] as const).map(field => (
                <div key={field}>
                  <label className="block text-sm text-slate-400 mb-1 capitalize">{field}</label>
                  <input type="text" value={form[field]} onChange={e => setForm({ ...form, [field]: e.target.value })}
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
                </div>
              ))}
            </div>
            <div className="px-5 py-4 border-t border-slate-700 flex justify-end">
              <button onClick={crear} disabled={saving}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl text-sm transition-colors">
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Crear empresa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Members modal */}
      {showMembers && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowMembers(null)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
              <h3 className="text-white font-semibold">Miembros</h3>
              <button onClick={() => setShowMembers(null)} className="p-1 text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5">
              <div className="flex gap-2 mb-4">
                <input type="email" value={newEmail} onChange={e => setNewEmail(e.target.value)} placeholder="email@ejemplo.com"
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
                <select value={newRol} onChange={e => setNewRol(e.target.value)}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-2 text-sm text-white">
                  <option value="admin">Admin</option>
                  <option value="usuario">Usuario</option>
                  <option value="solo_lectura">Solo lectura</option>
                </select>
                <button onClick={anadirMiembro}
                  className="p-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
