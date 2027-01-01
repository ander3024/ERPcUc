import { useState, useEffect, useCallback } from 'react';
import { Tag, Plus, Pencil, Trash2, Search, X, Save, Calculator, Gift, TrendingUp, ChevronRight, Copy } from 'lucide-react';
import clsx from 'clsx';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('accessToken') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

interface Regla { id: string; nombre: string; tipo: string; clienteId: string | null; grupoCliente: string | null; familiaId: string | null; articuloId: string | null; cantidadMinima: number; valor: number; fechaInicio: string | null; fechaFin: string | null; prioridad: number; activa: boolean; cliente?: { nombre: string; codigo: string } | null; articulo?: { referencia: string; nombre: string } | null; }
interface Promo { id: string; nombre: string; codigo: string | null; tipo: string; valor: number; cantidadCompra: number; cantidadGratis: number; familiaId: string | null; articuloId: string | null; fechaInicio: string; fechaFin: string; activa: boolean; usosMaximos: number | null; usosActuales: number; }
interface SimResult { referencia: string; nombre: string; precioBase: number; precioFinal: number; descuentoTotal: number; cantidad: number; totalLinea: number; reglasAplicadas: Array<{ nombre: string; tipo: string; valor: number }>; }

const TIPOS_REGLA = [
  { value: 'DESCUENTO_PORCENTAJE', label: 'Descuento %', color: 'bg-purple-500/20 text-purple-400' },
  { value: 'DESCUENTO_FIJO', label: 'Descuento fijo €', color: 'bg-orange-500/20 text-orange-400' },
  { value: 'PRECIO_FIJO', label: 'Precio fijo', color: 'bg-green-500/20 text-green-400' },
  { value: 'RAPPEL', label: 'Rappel', color: 'bg-blue-500/20 text-blue-400' },
];

const TIPOS_PROMO = [
  { value: 'PORCENTAJE', label: 'Descuento %' },
  { value: 'FIJO', label: 'Descuento fijo €' },
  { value: '2X1', label: '2x1' },
  { value: 'NxM', label: 'N compra / M gratis' },
];

export default function TarifasPage() {
  const [tab, setTab] = useState<'reglas' | 'promos' | 'simulador'>('reglas');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3"><Tag size={24} /> Motor de Precios</h1>
          <p className="text-slate-400 text-sm mt-1">Reglas, promociones y simulador de precios</p>
        </div>
      </div>
      <div className="flex gap-1 bg-slate-900 p-1 rounded-lg w-fit border border-slate-800">
        {([['reglas', 'Reglas de precio', TrendingUp], ['promos', 'Promociones', Gift], ['simulador', 'Simulador', Calculator]] as const).map(([key, label, Icon]) => (
          <button key={key} onClick={() => setTab(key)} className={clsx('flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors', tab === key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800')}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>
      {tab === 'reglas' && <ReglasTab />}
      {tab === 'promos' && <PromosTab />}
      {tab === 'simulador' && <SimuladorTab />}
    </div>
  );
}

function ReglasTab() {
  const [reglas, setReglas] = useState<Regla[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ nombre: '', tipo: 'DESCUENTO_PORCENTAJE', valor: 0, prioridad: 0, cantidadMinima: 0, clienteId: '', articuloId: '', fechaInicio: '', fechaFin: '', activa: true });
  const [filtroTipo, setFiltroTipo] = useState('');
  const [search, setSearch] = useState('');

  const fetch_ = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filtroTipo) params.set('tipo', filtroTipo);
      const res = await fetch(`${API}/precios/reglas?${params}`, { headers: headers() });
      setReglas(await res.json());
    } catch { /* */ }
    setLoading(false);
  }, [filtroTipo]);

  useEffect(() => { fetch_(); }, [fetch_]);

  const save = async () => {
    const data: any = { ...form, valor: parseFloat(String(form.valor)), prioridad: parseInt(String(form.prioridad)), cantidadMinima: parseFloat(String(form.cantidadMinima)) || 0 };
    if (!data.clienteId) delete data.clienteId;
    if (!data.articuloId) delete data.articuloId;
    if (!data.fechaInicio) { delete data.fechaInicio; } else { data.fechaInicio = new Date(data.fechaInicio).toISOString(); }
    if (!data.fechaFin) { delete data.fechaFin; } else { data.fechaFin = new Date(data.fechaFin).toISOString(); }
    const url = editId ? `${API}/precios/reglas/${editId}` : `${API}/precios/reglas`;
    await fetch(url, { method: editId ? 'PUT' : 'POST', headers: headers(), body: JSON.stringify(data) });
    setModal(false);
    fetch_();
  };

  const del = async (id: string) => {
    if (!confirm('Eliminar regla?')) return;
    await fetch(`${API}/precios/reglas/${id}`, { method: 'DELETE', headers: headers() });
    fetch_();
  };

  const openEdit = (r: Regla) => {
    setEditId(r.id);
    setForm({ nombre: r.nombre, tipo: r.tipo, valor: r.valor, prioridad: r.prioridad, cantidadMinima: r.cantidadMinima, clienteId: r.clienteId || '', articuloId: r.articuloId || '', fechaInicio: r.fechaInicio?.split('T')[0] || '', fechaFin: r.fechaFin?.split('T')[0] || '', activa: r.activa });
    setModal(true);
  };

  const tipoInfo = (tipo: string) => TIPOS_REGLA.find(t => t.value === tipo) || TIPOS_REGLA[0];
  const filtered = reglas.filter(r => !search || r.nombre.toLowerCase().includes(search.toLowerCase()) || r.cliente?.nombre?.toLowerCase().includes(search.toLowerCase()) || r.articulo?.nombre?.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar reglas..." className="w-full pl-9 pr-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
        </div>
        <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)} className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          <option value="">Todos los tipos</option>
          {TIPOS_REGLA.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <button onClick={() => { setEditId(null); setForm({ nombre: '', tipo: 'DESCUENTO_PORCENTAJE', valor: 0, prioridad: 0, cantidadMinima: 0, clienteId: '', articuloId: '', fechaInicio: '', fechaFin: '', activa: true }); setModal(true); }} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
          <Plus size={16} /> Nueva regla
        </button>
      </div>

      {loading ? <div className="text-center py-12 text-slate-500">Cargando...</div> : filtered.length === 0 ? <div className="text-center py-12 text-slate-500">No hay reglas de precio</div> : (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-slate-800 text-slate-400 text-xs uppercase tracking-wide">
              <th className="text-left p-3">Nombre</th><th className="text-left p-3">Tipo</th><th className="text-left p-3">Aplica a</th><th className="text-right p-3">Valor</th><th className="text-right p-3">Cant. mín.</th><th className="text-center p-3">Fechas</th><th className="text-center p-3">Prior.</th><th className="text-center p-3">Estado</th><th className="p-3" />
            </tr></thead>
            <tbody>
              {filtered.map(r => {
                const ti = tipoInfo(r.tipo);
                return (
                  <tr key={r.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="p-3 text-white font-medium">{r.nombre}</td>
                    <td className="p-3"><span className={clsx('px-2 py-0.5 rounded-full text-xs', ti.color)}>{ti.label}</span></td>
                    <td className="p-3 text-slate-400 text-xs">
                      {r.cliente && <span className="block">Cliente: {r.cliente.nombre}</span>}
                      {r.articulo && <span className="block">Art: {r.articulo.referencia} - {r.articulo.nombre}</span>}
                      {!r.cliente && !r.articulo && !r.familiaId && <span className="text-slate-600">General</span>}
                      {r.familiaId && <span className="block">Familia: {r.familiaId}</span>}
                    </td>
                    <td className="p-3 text-right text-white font-mono">{r.tipo.includes('PORCENTAJE') || r.tipo === 'RAPPEL' ? `${r.valor}%` : `${r.valor.toFixed(2)} €`}</td>
                    <td className="p-3 text-right text-slate-400">{r.cantidadMinima > 0 ? r.cantidadMinima : '-'}</td>
                    <td className="p-3 text-center text-xs text-slate-500">{r.fechaInicio ? `${new Date(r.fechaInicio).toLocaleDateString('es')} → ${r.fechaFin ? new Date(r.fechaFin).toLocaleDateString('es') : '∞'}` : 'Siempre'}</td>
                    <td className="p-3 text-center"><span className="bg-slate-700 text-slate-300 text-xs px-2 py-0.5 rounded-full">{r.prioridad}</span></td>
                    <td className="p-3 text-center"><span className={clsx('w-2 h-2 rounded-full inline-block', r.activa ? 'bg-emerald-400' : 'bg-red-400')} /></td>
                    <td className="p-3 text-right">
                      <button onClick={() => openEdit(r)} className="p-1 text-slate-500 hover:text-blue-400"><Pencil size={13} /></button>
                      <button onClick={() => del(r.id)} className="p-1 text-slate-500 hover:text-red-400"><Trash2 size={13} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setModal(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">{editId ? 'Editar' : 'Nueva'} regla de precio</h2>
              <button onClick={() => setModal(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div><label className="text-xs text-slate-400 mb-1 block">Nombre *</label>
                <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Tipo</label>
                  <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
                    {TIPOS_REGLA.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Valor</label>
                  <input type="number" step="0.01" value={form.valor} onChange={e => setForm(f => ({ ...f, valor: parseFloat(e.target.value) || 0 }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Prioridad (mayor = primero)</label>
                  <input type="number" value={form.prioridad} onChange={e => setForm(f => ({ ...f, prioridad: parseInt(e.target.value) || 0 }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Cantidad mínima</label>
                  <input type="number" step="0.01" value={form.cantidadMinima} onChange={e => setForm(f => ({ ...f, cantidadMinima: parseFloat(e.target.value) || 0 }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Fecha inicio</label>
                  <input type="date" value={form.fechaInicio} onChange={e => setForm(f => ({ ...f, fechaInicio: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Fecha fin</label>
                  <input type="date" value={form.fechaFin} onChange={e => setForm(f => ({ ...f, fechaFin: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              </div>
              <div><label className="text-xs text-slate-400 mb-1 block">ID Cliente (dejar vacío para general)</label>
                <input value={form.clienteId} onChange={e => setForm(f => ({ ...f, clienteId: e.target.value }))} placeholder="Opcional" className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500" /></div>
              <div><label className="text-xs text-slate-400 mb-1 block">ID Artículo (dejar vacío para todos)</label>
                <input value={form.articuloId} onChange={e => setForm(f => ({ ...f, articuloId: e.target.value }))} placeholder="Opcional" className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500" /></div>
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" checked={form.activa} onChange={e => setForm(f => ({ ...f, activa: e.target.checked }))} className="rounded" /> Activa
              </label>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setModal(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={save} disabled={!form.nombre} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium"><Save size={14} /> Guardar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PromosTab() {
  const [promos, setPromos] = useState<Promo[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ nombre: '', codigo: '', tipo: 'PORCENTAJE', valor: 0, cantidadCompra: 0, cantidadGratis: 0, fechaInicio: '', fechaFin: '', activa: true, usosMaximos: '' as string | number });

  const fetch_ = useCallback(async () => {
    setLoading(true);
    try { const res = await fetch(`${API}/precios/promociones`, { headers: headers() }); setPromos(await res.json()); } catch { /* */ }
    setLoading(false);
  }, []);

  useEffect(() => { fetch_(); }, [fetch_]);

  const genCode = () => {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let code = '';
    for (let i = 0; i < 8; i++) code += chars[Math.floor(Math.random() * chars.length)];
    setForm(f => ({ ...f, codigo: code }));
  };

  const save = async () => {
    const data: any = { ...form, valor: parseFloat(String(form.valor)), cantidadCompra: parseInt(String(form.cantidadCompra)) || 0, cantidadGratis: parseInt(String(form.cantidadGratis)) || 0, usosMaximos: form.usosMaximos ? parseInt(String(form.usosMaximos)) : null, fechaInicio: new Date(form.fechaInicio).toISOString(), fechaFin: new Date(form.fechaFin).toISOString() };
    if (!data.codigo) delete data.codigo;
    const url = editId ? `${API}/precios/promociones/${editId}` : `${API}/precios/promociones`;
    await fetch(url, { method: editId ? 'PUT' : 'POST', headers: headers(), body: JSON.stringify(data) });
    setModal(false); fetch_();
  };

  const del = async (id: string) => { if (!confirm('Eliminar promoción?')) return; await fetch(`${API}/precios/promociones/${id}`, { method: 'DELETE', headers: headers() }); fetch_(); };

  const now = new Date();
  const activas = promos.filter(p => p.activa && new Date(p.fechaFin) >= now);
  const expiradas = promos.filter(p => !p.activa || new Date(p.fechaFin) < now);

  return (
    <>
      <div className="flex justify-end">
        <button onClick={() => { setEditId(null); setForm({ nombre: '', codigo: '', tipo: 'PORCENTAJE', valor: 0, cantidadCompra: 0, cantidadGratis: 0, fechaInicio: new Date().toISOString().split('T')[0], fechaFin: '', activa: true, usosMaximos: '' }); setModal(true); }} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"><Plus size={16} /> Nueva promoción</button>
      </div>

      {loading ? <div className="text-center py-12 text-slate-500">Cargando...</div> : (
        <div className="space-y-6">
          {activas.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-emerald-400 uppercase tracking-wide mb-3">Activas ({activas.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {activas.map(p => <PromoCard key={p.id} p={p} onEdit={() => { setEditId(p.id); setForm({ nombre: p.nombre, codigo: p.codigo || '', tipo: p.tipo, valor: p.valor, cantidadCompra: p.cantidadCompra, cantidadGratis: p.cantidadGratis, fechaInicio: p.fechaInicio.split('T')[0], fechaFin: p.fechaFin.split('T')[0], activa: p.activa, usosMaximos: p.usosMaximos || '' }); setModal(true); }} onDelete={() => del(p.id)} />)}
              </div>
            </div>
          )}
          {expiradas.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-3">Expiradas / Inactivas ({expiradas.length})</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {expiradas.map(p => <PromoCard key={p.id} p={p} onEdit={() => { setEditId(p.id); setForm({ nombre: p.nombre, codigo: p.codigo || '', tipo: p.tipo, valor: p.valor, cantidadCompra: p.cantidadCompra, cantidadGratis: p.cantidadGratis, fechaInicio: p.fechaInicio.split('T')[0], fechaFin: p.fechaFin.split('T')[0], activa: p.activa, usosMaximos: p.usosMaximos || '' }); setModal(true); }} onDelete={() => del(p.id)} />)}
              </div>
            </div>
          )}
          {promos.length === 0 && <div className="text-center py-12 text-slate-500">No hay promociones</div>}
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setModal(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">{editId ? 'Editar' : 'Nueva'} promoción</h2>
              <button onClick={() => setModal(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div><label className="text-xs text-slate-400 mb-1 block">Nombre *</label>
                <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              <div><label className="text-xs text-slate-400 mb-1 block">Código promocional</label>
                <div className="flex gap-2">
                  <input value={form.codigo} onChange={e => setForm(f => ({ ...f, codigo: e.target.value.toUpperCase() }))} placeholder="Ej: VERANO2027" className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono uppercase placeholder-slate-600 focus:outline-none focus:border-blue-500" />
                  <button onClick={genCode} className="px-3 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-xs text-slate-300"><Copy size={14} /></button>
                </div></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Tipo</label>
                  <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
                    {TIPOS_PROMO.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Valor</label>
                  <input type="number" step="0.01" value={form.valor} onChange={e => setForm(f => ({ ...f, valor: parseFloat(e.target.value) || 0 }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              </div>
              {form.tipo === 'NxM' && (
                <div className="grid grid-cols-2 gap-3">
                  <div><label className="text-xs text-slate-400 mb-1 block">Compra (N)</label>
                    <input type="number" value={form.cantidadCompra} onChange={e => setForm(f => ({ ...f, cantidadCompra: parseInt(e.target.value) || 0 }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
                  <div><label className="text-xs text-slate-400 mb-1 block">Gratis (M)</label>
                    <input type="number" value={form.cantidadGratis} onChange={e => setForm(f => ({ ...f, cantidadGratis: parseInt(e.target.value) || 0 }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Fecha inicio *</label>
                  <input type="date" value={form.fechaInicio} onChange={e => setForm(f => ({ ...f, fechaInicio: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Fecha fin *</label>
                  <input type="date" value={form.fechaFin} onChange={e => setForm(f => ({ ...f, fechaFin: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              </div>
              <div><label className="text-xs text-slate-400 mb-1 block">Usos máximos (vacío = ilimitado)</label>
                <input type="number" value={form.usosMaximos} onChange={e => setForm(f => ({ ...f, usosMaximos: e.target.value }))} placeholder="Ilimitado" className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500" /></div>
              <label className="flex items-center gap-2 text-sm text-slate-300">
                <input type="checkbox" checked={form.activa} onChange={e => setForm(f => ({ ...f, activa: e.target.checked }))} className="rounded" /> Activa
              </label>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setModal(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={save} disabled={!form.nombre || !form.fechaInicio || !form.fechaFin} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-medium"><Save size={14} /> Guardar</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function PromoCard({ p, onEdit, onDelete }: { p: Promo; onEdit: () => void; onDelete: () => void }) {
  const now = new Date();
  const expired = new Date(p.fechaFin) < now;
  const tipoLabel = TIPOS_PROMO.find(t => t.value === p.tipo)?.label || p.tipo;
  return (
    <div className={clsx('bg-slate-900 border rounded-xl p-4 transition-all', expired || !p.activa ? 'border-slate-800 opacity-60' : 'border-slate-700')}>
      <div className="flex items-start justify-between">
        <div>
          <h4 className="font-semibold text-white">{p.nombre}</h4>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-xs bg-purple-500/20 text-purple-400 px-2 py-0.5 rounded-full">{tipoLabel}</span>
            {p.codigo && <span className="text-xs bg-slate-700 text-slate-300 px-2 py-0.5 rounded-full font-mono">{p.codigo}</span>}
          </div>
        </div>
        <div className="flex gap-1">
          <button onClick={onEdit} className="p-1.5 text-slate-500 hover:text-blue-400 rounded"><Pencil size={13} /></button>
          <button onClick={onDelete} className="p-1.5 text-slate-500 hover:text-red-400 rounded"><Trash2 size={13} /></button>
        </div>
      </div>
      <div className="mt-3 text-2xl font-bold text-white">
        {p.tipo === 'PORCENTAJE' ? `${p.valor}%` : p.tipo === 'FIJO' ? `${p.valor.toFixed(2)} €` : p.tipo === '2X1' ? '2x1' : `${p.cantidadCompra}x${p.cantidadCompra - p.cantidadGratis}`}
      </div>
      <div className="mt-2 text-xs text-slate-500">
        {new Date(p.fechaInicio).toLocaleDateString('es')} → {new Date(p.fechaFin).toLocaleDateString('es')}
        {p.usosMaximos && <span className="ml-3">Usos: {p.usosActuales}/{p.usosMaximos}</span>}
      </div>
    </div>
  );
}

function SimuladorTab() {
  const [artQuery, setArtQuery] = useState('');
  const [artResults, setArtResults] = useState<Array<{ id: string; referencia: string; nombre: string; precioVenta: number }>>([]);
  const [selectedArt, setSelectedArt] = useState<{ id: string; referencia: string; nombre: string } | null>(null);
  const [clienteQuery, setClienteQuery] = useState('');
  const [clienteResults, setClienteResults] = useState<Array<{ id: string; nombre: string; codigo: string }>>([]);
  const [selectedCliente, setSelectedCliente] = useState<{ id: string; nombre: string } | null>(null);
  const [cantidad, setCantidad] = useState(1);
  const [result, setResult] = useState<SimResult | null>(null);

  const searchArt = async (q: string) => {
    setArtQuery(q); setSelectedArt(null);
    if (q.length < 2) { setArtResults([]); return; }
    try { const res = await fetch(`${API}/articulos?search=${encodeURIComponent(q)}&limit=8`, { headers: headers() }); const d = await res.json(); setArtResults(Array.isArray(d) ? d : d.data || []); } catch { /* */ }
  };

  const searchCliente = async (q: string) => {
    setClienteQuery(q); setSelectedCliente(null);
    if (q.length < 2) { setClienteResults([]); return; }
    try { const res = await fetch(`${API}/clientes?search=${encodeURIComponent(q)}&limit=8`, { headers: headers() }); const d = await res.json(); setClienteResults(Array.isArray(d) ? d : d.data || []); } catch { /* */ }
  };

  const simular = async () => {
    if (!selectedArt) return;
    try {
      const params = new URLSearchParams({ articuloId: selectedArt.id, cantidad: String(cantidad) });
      if (selectedCliente) params.set('clienteId', selectedCliente.id);
      const res = await fetch(`${API}/precios/simular?${params}`, { headers: headers() });
      setResult(await res.json());
    } catch { /* */ }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
        <h3 className="text-lg font-semibold text-white flex items-center gap-2"><Calculator size={18} /> Simulador de precios</h3>
        <div className="relative">
          <label className="text-xs text-slate-400 mb-1 block">Artículo *</label>
          <input value={selectedArt ? `${selectedArt.referencia} - ${selectedArt.nombre}` : artQuery} onChange={e => searchArt(e.target.value)} placeholder="Buscar artículo..." className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
          {artResults.length > 0 && !selectedArt && (
            <ul className="absolute z-50 mt-1 w-full bg-slate-800 border border-slate-700 rounded-lg shadow-xl max-h-48 overflow-y-auto">
              {artResults.map(a => (
                <li key={a.id} onMouseDown={() => { setSelectedArt(a); setArtResults([]); }} className="px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 cursor-pointer">
                  <span className="font-medium text-white">{a.referencia}</span> <span className="text-slate-400">{a.nombre}</span> <span className="float-right text-blue-400">{a.precioVenta.toFixed(2)} €</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="relative">
          <label className="text-xs text-slate-400 mb-1 block">Cliente (opcional)</label>
          <input value={selectedCliente ? selectedCliente.nombre : clienteQuery} onChange={e => searchCliente(e.target.value)} placeholder="Buscar cliente..." className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
          {clienteResults.length > 0 && !selectedCliente && (
            <ul className="absolute z-50 mt-1 w-full bg-slate-800 border border-slate-700 rounded-lg shadow-xl max-h-48 overflow-y-auto">
              {clienteResults.map(c => (
                <li key={c.id} onMouseDown={() => { setSelectedCliente(c); setClienteResults([]); }} className="px-3 py-2 text-sm text-slate-200 hover:bg-slate-700 cursor-pointer">
                  <span className="font-medium text-white">{c.codigo}</span> <span className="text-slate-400">{c.nombre}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div>
          <label className="text-xs text-slate-400 mb-1 block">Cantidad</label>
          <input type="number" min={1} value={cantidad} onChange={e => setCantidad(parseInt(e.target.value) || 1)} className="w-32 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
        </div>
        <button onClick={simular} disabled={!selectedArt} className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-4 py-3 rounded-lg text-sm font-medium transition-colors">
          <Calculator size={16} /> Calcular precio
        </button>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
        {!result ? (
          <div className="flex flex-col items-center justify-center h-full py-16 text-slate-500">
            <Calculator size={40} className="mb-3 opacity-30" />
            <p className="text-sm">Selecciona un artículo y pulsa calcular</p>
          </div>
        ) : (
          <div className="space-y-4">
            <h3 className="font-semibold text-white">{result.referencia} - {result.nombre}</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-slate-800 rounded-lg p-4">
                <p className="text-xs text-slate-500 uppercase">Precio base</p>
                <p className="text-xl font-bold text-slate-300">{result.precioBase.toFixed(2)} €</p>
              </div>
              <div className="bg-blue-600/20 border border-blue-500/30 rounded-lg p-4">
                <p className="text-xs text-blue-400 uppercase">Precio final</p>
                <p className="text-xl font-bold text-white">{result.precioFinal.toFixed(2)} €</p>
              </div>
            </div>
            {result.descuentoTotal > 0 && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg px-4 py-2 text-sm text-emerald-400">
                Descuento total: {result.descuentoTotal}%
              </div>
            )}
            <div className="bg-slate-800 rounded-lg px-4 py-3">
              <p className="text-xs text-slate-500 uppercase mb-1">Total línea ({result.cantidad} uds)</p>
              <p className="text-2xl font-bold text-white">{result.totalLinea.toFixed(2)} €</p>
            </div>
            {result.reglasAplicadas.length > 0 && (
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Reglas aplicadas</p>
                <div className="space-y-1">
                  {result.reglasAplicadas.map((r, i) => {
                    const ti = TIPOS_REGLA.find(t => t.value === r.tipo) || TIPOS_REGLA[0];
                    return (
                      <div key={i} className="flex items-center gap-2 text-sm">
                        <ChevronRight size={12} className="text-blue-400" />
                        <span className="text-slate-300">{r.nombre}</span>
                        <span className={clsx('px-2 py-0.5 rounded-full text-xs ml-auto', ti.color)}>{r.tipo.includes('PORCENTAJE') || r.tipo === 'RAPPEL' ? `${r.valor}%` : `${r.valor.toFixed(2)} €`}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {result.reglasAplicadas.length === 0 && <p className="text-sm text-slate-500 text-center">Sin reglas especiales aplicadas</p>}
          </div>
        )}
      </div>
    </div>
  );
}
