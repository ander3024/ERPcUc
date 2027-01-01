import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import hotToast from 'react-hot-toast';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Avatar } from '../../components/ui/Avatar';

const API = '/api';
const inp = 'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors';

export default function ProveedoresPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 0 });
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [newForm, setNewForm] = useState<any>({ nombre: '', cifNif: '', email: '', telefono: '', direccion: '', observaciones: '' });

  const token = localStorage.getItem('accessToken');
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(''), 3500); };

  const cargar = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20', search });
      const r = await fetch(`${API}/compras/proveedores?${params}`, { headers });
      const d = await r.json();
      setData(Array.isArray(d.data) ? d.data : []);
      setPagination(d.pagination || { page: 1, total: 0, pages: 0 });
    } catch { setData([]); } finally { setLoading(false); }
  }, [search]);

  useEffect(() => { cargar(1); }, [cargar]);
  useEffect(() => { const t = setTimeout(() => setSearch(searchInput), 400); return () => clearTimeout(t); }, [searchInput]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowNew(false); };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, []);

  const crear = async () => {
    if (!newForm.nombre) { showToast('Nombre requerido'); return; }
    setSaving(true);
    try {
      const r = await fetch(`${API}/compras/proveedores`, { method: 'POST', headers, body: JSON.stringify(newForm) });
      const d = await r.json();
      if (r.ok) { showToast('✅ Proveedor creado'); hotToast.success('Proveedor creado'); setShowNew(false); setNewForm({ nombre: '', cifNif: '', email: '', telefono: '', direccion: '', observaciones: '' }); cargar(1); }
      else showToast(d.error || 'Error');
    } catch { showToast('Error'); } finally { setSaving(false); }
  };

  return (
    <div className="p-6 space-y-6">
      {toast && <div className="fixed top-4 left-1/2 -translate-x-1/2 z-50 bg-slate-800 border border-slate-700 text-white text-sm px-4 py-2.5 rounded-xl shadow-2xl whitespace-nowrap">{toast}</div>}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Proveedores</h1>
          <p className="text-slate-500 text-sm mt-0.5">{pagination.total} proveedores</p>
        </div>
        <button onClick={() => setShowNew(true)} className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors">+ Nuevo proveedor</button>
      </div>

      <input type="text" placeholder="Buscar por nombre o CIF/NIF..." value={searchInput}
        onChange={e => setSearchInput(e.target.value)}
        className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500" />

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        {loading ? <SkeletonTable rows={8} cols={5} />
        : data.length === 0 ? <EmptyState icon={<svg className="w-7 h-7 text-slate-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 19.128a9.38 9.38 0 0 0 2.625.372 9.337 9.337 0 0 0 4.121-.952 4.125 4.125 0 0 0-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 0 1 8.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0 1 11.964-3.07M12 6.375a3.375 3.375 0 1 1-6.75 0 3.375 3.375 0 0 1 6.75 0Zm8.25 2.25a2.625 2.625 0 1 1-5.25 0 2.625 2.625 0 0 1 5.25 0Z" /></svg>} title="Sin proveedores todavia" description="Anade tu primer proveedor" />
        : <>
          <table className="w-full">
            <thead><tr className="border-b border-slate-800">
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Nombre</th>
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">CIF/NIF</th>
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Email</th>
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Teléfono</th>
              <th className="text-center px-4 py-3 text-xs text-slate-500 font-medium">Estado</th>
            </tr></thead>
            <tbody>
              {data.map((p: any) => (
                <tr key={p.id} onClick={() => navigate('/compras/proveedores/' + p.id)} className="border-b border-slate-800/50 hover:bg-slate-800/30 cursor-pointer transition-colors">
                  <td className="px-4 py-3 font-medium text-white text-sm"><div className="flex items-center gap-2"><Avatar name={p.nombre} size="sm" />{p.nombre}</div></td>
                  <td className="px-4 py-3 text-sm font-mono text-slate-400">{p.cifNif || '—'}</td>
                  <td className="px-4 py-3 text-sm text-slate-400">{p.email || '—'}</td>
                  <td className="px-4 py-3 text-sm text-slate-400">{p.telefono || '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${p.activo ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-slate-700 text-slate-500'}`}>{p.activo ? 'Activo' : 'Inactivo'}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pagination.pages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800">
              <span className="text-xs text-slate-500">Página {pagination.page} de {pagination.pages}</span>
              <div className="flex gap-2">
                <button onClick={() => cargar(pagination.page - 1)} disabled={pagination.page <= 1} className="px-3 py-1.5 text-xs bg-slate-800 text-slate-400 rounded-lg disabled:opacity-30 hover:bg-slate-700">← Anterior</button>
                <button onClick={() => cargar(pagination.page + 1)} disabled={pagination.page >= pagination.pages} className="px-3 py-1.5 text-xs bg-slate-800 text-slate-400 rounded-lg disabled:opacity-30 hover:bg-slate-700">Siguiente →</button>
              </div>
            </div>
          )}
        </>}
      </div>

      {showNew && <>
        <div className="fixed inset-0 z-40 bg-black/50" onClick={() => setShowNew(false)} />
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-lg space-y-4">
            <h2 className="text-lg font-bold text-white">Nuevo proveedor</h2>
            {(['nombre', 'Nombre *'] as const) && [['nombre','Nombre *'],['cifNif','CIF/NIF'],['email','Email'],['telefono','Teléfono'],['direccion','Dirección']].map(([field, label]) => (
              <div key={field}>
                <label className="text-xs text-slate-500 block mb-1">{label}</label>
                <input type="text" value={newForm[field] || ''} onChange={e => setNewForm((p: any) => ({ ...p, [field]: e.target.value }))} className={inp} />
              </div>
            ))}
            <div>
              <label className="text-xs text-slate-500 block mb-1">Observaciones</label>
              <textarea value={newForm.observaciones || ''} rows={2} onChange={e => setNewForm((p: any) => ({ ...p, observaciones: e.target.value }))} className={`${inp} resize-none`} />
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={() => setShowNew(false)} className="flex-1 py-2.5 text-sm text-slate-400 border border-slate-700 rounded-xl hover:border-slate-500">Cancelar</button>
              <button onClick={crear} disabled={saving} className="flex-1 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50">{saving ? 'Guardando...' : 'Crear proveedor'}</button>
            </div>
          </div>
        </div>
      </>}

    </div>
  );
}
