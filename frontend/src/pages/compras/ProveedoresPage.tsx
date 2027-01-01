import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import hotToast from 'react-hot-toast';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonTable } from '../../components/ui/Skeleton';
import { Avatar } from '../../components/ui/Avatar';
import { Truck, Download, Filter, X, Search, Plus, Building2, Phone, Mail as MailIcon } from 'lucide-react';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const inp = 'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors';

export default function ProveedoresPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [filtroActivo, setFiltroActivo] = useState<'todos' | 'activos' | 'inactivos'>('todos');
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 0 });
  const [saving, setSaving] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [stats, setStats] = useState<any>(null);
  const [newForm, setNewForm] = useState<any>({
    nombre: '', cifNif: '', email: '', telefono: '', direccion: '',
    codigoPostal: '', ciudad: '', provincia: '', pais: 'España',
    personaContacto: '', web: '', observaciones: '', formaPago: '',
  });

  const token = localStorage.getItem('accessToken');
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  const cargar = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25', search });
      if (filtroActivo === 'activos') params.set('activo', 'true');
      if (filtroActivo === 'inactivos') params.set('activo', 'false');
      const [r, s] = await Promise.all([
        apiFetch(`${API}/compras/proveedores?${params}`, { headers }),
        apiFetch(`${API}/compras/proveedores/stats`, { headers }),
      ]);
      const d = await r.json();
      const st = await s.json();
      setData(Array.isArray(d.data) ? d.data : []);
      setPagination(d.pagination || { page: 1, total: 0, pages: 0 });
      setStats(st);
    } catch { setData([]); } finally { setLoading(false); }
  }, [search, filtroActivo]);

  useEffect(() => { cargar(1); }, [cargar]);
  useEffect(() => { const t = setTimeout(() => setSearch(searchInput), 400); return () => clearTimeout(t); }, [searchInput]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowNew(false); };
    document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h);
  }, []);

  const crear = async () => {
    if (!newForm.nombre) { hotToast.error('Nombre requerido'); return; }
    setSaving(true);
    try {
      const body = { ...newForm };
      Object.keys(body).forEach(k => { if (!body[k]) delete body[k]; });
      const r = await apiFetch(`${API}/compras/proveedores`, { method: 'POST', headers, body: JSON.stringify(body) });
      const d = await r.json();
      if (r.ok) {
        hotToast.success('Proveedor creado');
        setShowNew(false);
        setNewForm({ nombre: '', cifNif: '', email: '', telefono: '', direccion: '', codigoPostal: '', ciudad: '', provincia: '', pais: 'España', personaContacto: '', web: '', observaciones: '', formaPago: '' });
        cargar(1);
      } else hotToast.error(d.error || 'Error');
    } catch { hotToast.error('Error de red'); } finally { setSaving(false); }
  };

  const exportCSV = () => {
    if (!data.length) return;
    const cols = ['nombre', 'cifNif', 'email', 'telefono', 'direccion', 'ciudad', 'provincia'];
    const header = cols.join(';');
    const rows = data.map(p => cols.map(c => `"${(p[c] || '').toString().replace(/"/g, '""')}"`).join(';'));
    const csv = [header, ...rows].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `proveedores_${new Date().toISOString().slice(0,10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    hotToast.success('CSV exportado');
  };

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2"><Truck className="w-6 h-6 text-orange-400" />Proveedores</h1>
          <p className="text-slate-500 text-sm mt-0.5">{pagination.total} proveedores registrados</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={exportCSV} className="px-3 py-2 text-sm text-slate-400 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 hover:text-white transition-colors flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5" />CSV
          </button>
          <button onClick={() => setShowNew(true)} className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5">
            <Plus className="w-4 h-4" />Nuevo proveedor
          </button>
        </div>
      </div>

      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: 'Total', value: stats.total, color: 'text-white', bg: 'bg-slate-800' },
            { label: 'Activos', value: stats.activos, color: 'text-green-400', bg: 'bg-green-500/5 border-green-500/10' },
            { label: 'Inactivos', value: (stats.total || 0) - (stats.activos || 0), color: 'text-slate-500', bg: 'bg-slate-800/50' },
            { label: '% Activos', value: stats.total > 0 ? Math.round((stats.activos / stats.total) * 100) + '%' : '—', color: 'text-blue-400', bg: 'bg-blue-500/5 border-blue-500/10' },
          ].map((s, i) => (
            <div key={i} className={`${s.bg} border border-slate-700 rounded-xl px-4 py-3`}>
              <div className="text-xs text-slate-500 mb-1">{s.label}</div>
              <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
            </div>
          ))}
        </div>
      )}

      {/* Search + Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input type="text" placeholder="Buscar por nombre, CIF/NIF o email..." value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg pl-9 pr-4 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500" />
        </div>
        <div className="flex items-center gap-1 bg-slate-800 border border-slate-700 rounded-lg p-0.5">
          {(['todos', 'activos', 'inactivos'] as const).map(f => (
            <button key={f} onClick={() => setFiltroActivo(f)}
              className={`px-3 py-1.5 text-xs rounded-md transition-colors capitalize ${filtroActivo === f ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        {loading ? <SkeletonTable rows={8} cols={6} />
        : data.length === 0 ? <EmptyState icon={<Truck className="w-7 h-7 text-slate-400" />} title="Sin proveedores" description={search ? 'Prueba con otra búsqueda' : 'Añade tu primer proveedor'} />
        : <>
          <table className="w-full">
            <thead><tr className="border-b border-slate-800">
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Proveedor</th>
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">CIF/NIF</th>
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Contacto</th>
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Ubicación</th>
              <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">F. Pago</th>
              <th className="text-center px-4 py-3 text-xs text-slate-500 font-medium">Estado</th>
            </tr></thead>
            <tbody>
              {data.map((p: any) => (
                <tr key={p.id} onClick={() => navigate('/compras/proveedores/' + p.id)} className="border-b border-slate-800/50 hover:bg-slate-800/30 cursor-pointer transition-colors group">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <Avatar name={p.nombre} size="sm" />
                      <div>
                        <div className="font-medium text-white text-sm group-hover:text-blue-400 transition-colors">{p.nombre}</div>
                        {p.personaContacto && <div className="text-xs text-slate-600">{p.personaContacto}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm font-mono text-slate-400">{p.cifNif || '—'}</td>
                  <td className="px-4 py-3">
                    <div className="space-y-0.5">
                      {p.email && <div className="flex items-center gap-1 text-xs text-slate-400"><MailIcon className="w-3 h-3" />{p.email}</div>}
                      {p.telefono && <div className="flex items-center gap-1 text-xs text-slate-500"><Phone className="w-3 h-3" />{p.telefono}</div>}
                      {!p.email && !p.telefono && <span className="text-xs text-slate-600">—</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {(p.ciudad || p.provincia) ? (
                      <div className="flex items-center gap-1 text-xs text-slate-400">
                        <Building2 className="w-3 h-3 text-slate-600" />
                        {[p.ciudad, p.provincia].filter(Boolean).join(', ')}
                      </div>
                    ) : <span className="text-xs text-slate-600">—</span>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">{p.formaPago || '—'}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${p.activo !== false ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-slate-700 text-slate-500 border border-slate-600'}`}>
                      {p.activo !== false ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {pagination.pages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800">
              <span className="text-xs text-slate-500">
                Mostrando {((pagination.page - 1) * 25) + 1}-{Math.min(pagination.page * 25, pagination.total)} de {pagination.total}
              </span>
              <div className="flex gap-1">
                <button onClick={() => cargar(1)} disabled={pagination.page <= 1}
                  className="px-2 py-1 text-xs bg-slate-800 text-slate-400 rounded disabled:opacity-30 hover:bg-slate-700">«</button>
                <button onClick={() => cargar(pagination.page - 1)} disabled={pagination.page <= 1}
                  className="px-3 py-1 text-xs bg-slate-800 text-slate-400 rounded disabled:opacity-30 hover:bg-slate-700">‹ Ant</button>
                <button onClick={() => cargar(pagination.page + 1)} disabled={pagination.page >= pagination.pages}
                  className="px-3 py-1 text-xs bg-slate-800 text-slate-400 rounded disabled:opacity-30 hover:bg-slate-700">Sig ›</button>
                <button onClick={() => cargar(pagination.pages)} disabled={pagination.page >= pagination.pages}
                  className="px-2 py-1 text-xs bg-slate-800 text-slate-400 rounded disabled:opacity-30 hover:bg-slate-700">»</button>
              </div>
            </div>
          )}
        </>}
      </div>

      {/* New supplier modal */}
      {showNew && <>
        <div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm" onClick={() => setShowNew(false)} />
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-slate-800 flex items-center justify-between sticky top-0 bg-slate-900 z-10 rounded-t-2xl">
              <h2 className="text-lg font-bold text-white flex items-center gap-2"><Truck className="w-5 h-5 text-orange-400" />Nuevo proveedor</h2>
              <button onClick={() => setShowNew(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-6 space-y-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="text-xs text-slate-500 block mb-1.5">Nombre / Razón social *</label>
                  <input type="text" value={newForm.nombre} onChange={e => setNewForm((p: any) => ({ ...p, nombre: e.target.value }))} className={inp} placeholder="Ej: Distribuciones García S.L." autoFocus />
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1.5">CIF/NIF</label>
                  <input type="text" value={newForm.cifNif} onChange={e => setNewForm((p: any) => ({ ...p, cifNif: e.target.value }))} className={inp} placeholder="B12345678" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 block mb-1.5">Forma de pago</label>
                  <select value={newForm.formaPago} onChange={e => setNewForm((p: any) => ({ ...p, formaPago: e.target.value }))} className={inp}>
                    <option value="">Seleccionar...</option>
                    <option value="Contado">Contado</option>
                    <option value="Transferencia 30 días">Transferencia 30 días</option>
                    <option value="Transferencia 60 días">Transferencia 60 días</option>
                    <option value="Domiciliación">Domiciliación</option>
                    <option value="Confirming">Confirming</option>
                    <option value="Pagaré">Pagaré</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4">
                <h3 className="text-xs uppercase text-slate-600 font-medium mb-3 tracking-wider">Contacto</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-500 block mb-1.5">Email</label>
                    <input type="email" value={newForm.email} onChange={e => setNewForm((p: any) => ({ ...p, email: e.target.value }))} className={inp} placeholder="proveedor@ejemplo.com" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block mb-1.5">Teléfono</label>
                    <input type="tel" value={newForm.telefono} onChange={e => setNewForm((p: any) => ({ ...p, telefono: e.target.value }))} className={inp} placeholder="912 345 678" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block mb-1.5">Persona de contacto</label>
                    <input type="text" value={newForm.personaContacto} onChange={e => setNewForm((p: any) => ({ ...p, personaContacto: e.target.value }))} className={inp} placeholder="Juan García" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block mb-1.5">Web</label>
                    <input type="url" value={newForm.web} onChange={e => setNewForm((p: any) => ({ ...p, web: e.target.value }))} className={inp} placeholder="https://..." />
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-800 pt-4">
                <h3 className="text-xs uppercase text-slate-600 font-medium mb-3 tracking-wider">Dirección</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="text-xs text-slate-500 block mb-1.5">Dirección</label>
                    <input type="text" value={newForm.direccion} onChange={e => setNewForm((p: any) => ({ ...p, direccion: e.target.value }))} className={inp} placeholder="Calle, número, piso..." />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block mb-1.5">Código postal</label>
                    <input type="text" value={newForm.codigoPostal} onChange={e => setNewForm((p: any) => ({ ...p, codigoPostal: e.target.value }))} className={inp} placeholder="28001" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block mb-1.5">Ciudad</label>
                    <input type="text" value={newForm.ciudad} onChange={e => setNewForm((p: any) => ({ ...p, ciudad: e.target.value }))} className={inp} placeholder="Madrid" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block mb-1.5">Provincia</label>
                    <input type="text" value={newForm.provincia} onChange={e => setNewForm((p: any) => ({ ...p, provincia: e.target.value }))} className={inp} placeholder="Madrid" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 block mb-1.5">País</label>
                    <input type="text" value={newForm.pais} onChange={e => setNewForm((p: any) => ({ ...p, pais: e.target.value }))} className={inp} />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs text-slate-500 block mb-1.5">Observaciones</label>
                <textarea value={newForm.observaciones} rows={2} onChange={e => setNewForm((p: any) => ({ ...p, observaciones: e.target.value }))} className={`${inp} resize-none`} />
              </div>
            </div>
            <div className="p-6 border-t border-slate-800 flex gap-3 sticky bottom-0 bg-slate-900 rounded-b-2xl">
              <button onClick={() => setShowNew(false)} className="flex-1 py-2.5 text-sm text-slate-400 border border-slate-700 rounded-xl hover:border-slate-500 transition-colors">Cancelar</button>
              <button onClick={crear} disabled={saving} className="flex-1 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors">{saving ? 'Guardando...' : 'Crear proveedor'}</button>
            </div>
          </div>
        </div>
      </>}
    </div>
  );
}
