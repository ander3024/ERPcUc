import { useState, useEffect, useMemo } from 'react';
import {
  Plus, Factory, Search, X, Play, CheckCircle2, Trash2,
  Edit2, Save, Package, AlertTriangle, Loader2, Cog,
  ClipboardList, BarChart3,
} from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';

type OrdenEstado = 'PLANIFICADA' | 'EN_PROCESO' | 'COMPLETADA' | 'CANCELADA';

const ESTADO_BADGE: Record<OrdenEstado, string> = {
  PLANIFICADA: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
  EN_PROCESO: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
  COMPLETADA: 'bg-green-500/20 text-green-400 border-green-500/30',
  CANCELADA: 'bg-red-500/20 text-red-400 border-red-500/30',
};

interface Orden {
  id: string;
  articuloId: string;
  articulo?: { nombre: string; referencia?: string };
  cantidad: number;
  estado: OrdenEstado;
  fechaInicio?: string;
  fechaFin?: string;
  notas?: string;
}

interface Componente {
  id?: string;
  articuloId: string;
  articulo?: { nombre: string; referencia?: string };
  cantidad: number;
  unidad?: string;
}

interface Necesidad {
  articuloId: string;
  articulo?: { nombre: string };
  necesario: number;
  disponible: number;
  falta: number;
}

export default function FabricacionPage() {
  const [tab, setTab] = useState<'ordenes' | 'bom' | 'necesidades'>('ordenes');
  const [articulos, setArticulos] = useState<any[]>([]);

  useEffect(() => {
    fetch(API + '/articulos', { headers: hdrs() })
      .then(r => r.json())
      .then(data => setArticulos(Array.isArray(data) ? data : data.data || []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-3">
          <Factory size={24} className="text-orange-400" />
          Fabricacion
        </h1>
        <p className="text-slate-400 text-sm mt-1">Ordenes de fabricacion, listas de materiales y necesidades</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-900 border border-slate-800 rounded-lg p-1 w-fit">
        {([
          { key: 'ordenes' as const, label: 'Ordenes', icon: ClipboardList },
          { key: 'bom' as const, label: 'Listas de materiales', icon: Cog },
          { key: 'necesidades' as const, label: 'Necesidades', icon: BarChart3 },
        ]).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-md transition-colors ${tab === t.key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'ordenes' && <TabOrdenes articulos={articulos} />}
      {tab === 'bom' && <TabBOM articulos={articulos} />}
      {tab === 'necesidades' && <TabNecesidades />}
    </div>
  );
}

// ─── Tab Ordenes ──────────────────────────────────────────────────────────────

function TabOrdenes({ articulos }: { articulos: any[] }) {
  const [ordenes, setOrdenes] = useState<Orden[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ articuloId: '', cantidad: '', notas: '' });
  const [search, setSearch] = useState('');

  const cargar = async () => {
    setLoading(true);
    try {
      const r = await fetch(API + '/fabricacion/ordenes', { headers: hdrs() });
      const data = await r.json();
      setOrdenes(Array.isArray(data) ? data : data.data || []);
    } catch { toast.error('Error al cargar ordenes'); }
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const filtradas = useMemo(() => {
    const q = search.toLowerCase();
    return ordenes.filter(o =>
      (o.articulo?.nombre || '').toLowerCase().includes(q) ||
      o.estado.toLowerCase().includes(q)
    );
  }, [ordenes, search]);

  const crear = async () => {
    try {
      const body = {
        articuloId: form.articuloId,
        cantidad: parseFloat(form.cantidad),
        notas: form.notas || undefined,
      };
      const r = await fetch(API + '/fabricacion/ordenes', { method: 'POST', headers: hdrs(), body: JSON.stringify(body) });
      if (!r.ok) throw new Error('Error ' + r.status);
      toast.success('Orden de fabricacion creada');
      setShowModal(false);
      setForm({ articuloId: '', cantidad: '', notas: '' });
      cargar();
    } catch (e: any) { toast.error(e.message || 'Error al crear'); }
  };

  const iniciar = async (id: string) => {
    try {
      const r = await fetch(API + '/fabricacion/ordenes/' + id + '/iniciar', { method: 'POST', headers: hdrs() });
      if (!r.ok) throw new Error('Error ' + r.status);
      toast.success('Orden iniciada');
      cargar();
    } catch (e: any) { toast.error(e.message || 'Error'); }
  };

  const completar = async (id: string) => {
    try {
      const r = await fetch(API + '/fabricacion/ordenes/' + id + '/completar', { method: 'POST', headers: hdrs() });
      if (!r.ok) throw new Error('Error ' + r.status);
      toast.success('Orden completada');
      cargar();
    } catch (e: any) { toast.error(e.message || 'Error'); }
  };

  const eliminar = async (id: string) => {
    if (!confirm('Eliminar orden?')) return;
    try {
      await fetch(API + '/fabricacion/ordenes/' + id, { method: 'DELETE', headers: hdrs() });
      toast.success('Orden eliminada');
      cargar();
    } catch { toast.error('Error al eliminar'); }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="relative max-w-sm flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar ordenes..."
            className="w-full pl-10 pr-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
        </div>
        <button onClick={() => { setForm({ articuloId: '', cantidad: '', notas: '' }); setShowModal(true); }}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors text-sm font-medium">
          <Plus size={16} /> Nueva orden
        </button>
      </div>

      <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-800 bg-slate-900/50">
                <th className="px-4 py-3 font-medium">Articulo</th>
                <th className="px-4 py-3 font-medium text-right">Cantidad</th>
                <th className="px-4 py-3 font-medium">Estado</th>
                <th className="px-4 py-3 font-medium">Fecha inicio</th>
                <th className="px-4 py-3 font-medium">Fecha fin</th>
                <th className="px-4 py-3 font-medium text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading && (
                <tr><td colSpan={6} className="text-center py-12 text-slate-500"><Loader2 size={20} className="animate-spin inline mr-2" />Cargando...</td></tr>
              )}
              {!loading && filtradas.length === 0 && (
                <tr><td colSpan={6} className="text-center py-12 text-slate-500">Sin ordenes de fabricacion</td></tr>
              )}
              {filtradas.map(o => (
                <tr key={o.id} className="hover:bg-slate-800/50 transition-colors">
                  <td className="px-4 py-3">
                    <div>
                      <span className="text-white font-medium">{o.articulo?.nombre || o.articuloId}</span>
                      {o.articulo?.referencia && <span className="text-slate-600 text-xs ml-2">{o.articulo.referencia}</span>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">{o.cantidad}</td>
                  <td className="px-4 py-3">
                    <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${ESTADO_BADGE[o.estado] || ESTADO_BADGE.PLANIFICADA}`}>
                      {o.estado.replace(/_/g, ' ')}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-400">{fmtDate(o.fechaInicio || '')}</td>
                  <td className="px-4 py-3 text-slate-400">{fmtDate(o.fechaFin || '')}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {o.estado === 'PLANIFICADA' && (
                        <button onClick={() => iniciar(o.id)} title="Iniciar"
                          className="p-1.5 text-slate-500 hover:text-orange-400 bg-slate-800 rounded transition-colors">
                          <Play size={14} />
                        </button>
                      )}
                      {o.estado === 'EN_PROCESO' && (
                        <button onClick={() => completar(o.id)} title="Completar"
                          className="p-1.5 text-slate-500 hover:text-green-400 bg-slate-800 rounded transition-colors">
                          <CheckCircle2 size={14} />
                        </button>
                      )}
                      {(o.estado === 'PLANIFICADA' || o.estado === 'CANCELADA') && (
                        <button onClick={() => eliminar(o.id)} title="Eliminar"
                          className="p-1.5 text-slate-500 hover:text-red-400 bg-slate-800 rounded transition-colors">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Nueva Orden */}
      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowModal(false)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/50">
              <h3 className="text-sm font-semibold text-white">Nueva orden de fabricacion</h3>
              <button onClick={() => setShowModal(false)} className="p-1 text-slate-500 hover:text-white rounded"><X size={14} /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Articulo *</label>
                <select value={form.articuloId} onChange={e => setForm({ ...form, articuloId: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500">
                  <option value="">Seleccionar articulo</option>
                  {articulos.map(a => <option key={a.id} value={a.id}>{a.referencia ? `[${a.referencia}] ` : ''}{a.nombre}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Cantidad *</label>
                <input type="number" min="1" step="1" value={form.cantidad} onChange={e => setForm({ ...form, cantidad: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Notas</label>
                <textarea value={form.notas} onChange={e => setForm({ ...form, notas: e.target.value })} rows={3}
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500 resize-none" />
              </div>
            </div>
            <div className="flex justify-end gap-3 px-5 py-4 border-t border-slate-700/50">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">Cancelar</button>
              <button onClick={crear} disabled={!form.articuloId || !form.cantidad}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm rounded-lg transition-colors font-medium">
                Crear orden
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Tab BOM ──────────────────────────────────────────────────────────────────

function TabBOM({ articulos }: { articulos: any[] }) {
  const [selectedArticuloId, setSelectedArticuloId] = useState('');
  const [componentes, setComponentes] = useState<Componente[]>([]);
  const [loading, setLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [searchArt, setSearchArt] = useState('');

  const cargarBOM = async (artId: string) => {
    if (!artId) { setComponentes([]); return; }
    setLoading(true);
    try {
      const r = await fetch(API + '/fabricacion/bom/' + artId, { headers: hdrs() });
      const data = await r.json();
      setComponentes(Array.isArray(data) ? data : data.componentes || data.data || []);
    } catch { setComponentes([]); }
    setLoading(false);
  };

  const handleSelect = (artId: string) => {
    setSelectedArticuloId(artId);
    setEditMode(false);
    cargarBOM(artId);
  };

  const addComponente = () => {
    setComponentes(prev => [...prev, { articuloId: '', cantidad: 1, unidad: 'UND' }]);
  };

  const updateComponente = (idx: number, field: string, value: any) => {
    setComponentes(prev => prev.map((c, i) => i === idx ? { ...c, [field]: value } : c));
  };

  const removeComponente = (idx: number) => {
    setComponentes(prev => prev.filter((_, i) => i !== idx));
  };

  const guardarBOM = async () => {
    if (!selectedArticuloId) return;
    setSaving(true);
    try {
      const body = {
        articuloId: selectedArticuloId,
        componentes: componentes.filter(c => c.articuloId).map(c => ({
          articuloId: c.articuloId,
          cantidad: c.cantidad,
          unidad: c.unidad || 'UND',
        })),
      };
      const r = await fetch(API + '/fabricacion/bom', { method: 'POST', headers: hdrs(), body: JSON.stringify(body) });
      if (!r.ok) throw new Error('Error ' + r.status);
      toast.success('Lista de materiales guardada');
      setEditMode(false);
      cargarBOM(selectedArticuloId);
    } catch (e: any) { toast.error(e.message || 'Error al guardar'); }
    setSaving(false);
  };

  const articulosFiltrados = useMemo(() => {
    if (!searchArt) return articulos.slice(0, 50);
    const q = searchArt.toLowerCase();
    return articulos.filter(a =>
      (a.nombre || '').toLowerCase().includes(q) ||
      (a.referencia || '').toLowerCase().includes(q)
    ).slice(0, 50);
  }, [articulos, searchArt]);

  return (
    <div className="space-y-4">
      {/* Article selector */}
      <div className="bg-slate-900 rounded-xl border border-slate-800 p-5">
        <label className="text-xs text-slate-400 mb-2 block">Seleccionar articulo para ver su lista de materiales</label>
        <div className="flex gap-3 flex-wrap items-end">
          <div className="flex-1 min-w-[250px]">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input value={searchArt} onChange={e => setSearchArt(e.target.value)} placeholder="Buscar articulo..."
                className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500" />
            </div>
          </div>
          <select value={selectedArticuloId} onChange={e => handleSelect(e.target.value)}
            className="px-3 py-2.5 bg-slate-950 border border-slate-700 rounded-lg text-sm text-white focus:outline-none focus:border-blue-500 max-w-sm">
            <option value="">Seleccionar...</option>
            {articulosFiltrados.map(a => <option key={a.id} value={a.id}>{a.referencia ? `[${a.referencia}] ` : ''}{a.nombre}</option>)}
          </select>
        </div>
      </div>

      {/* BOM Table */}
      {selectedArticuloId && (
        <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3 border-b border-slate-800">
            <h3 className="text-sm font-semibold text-white">
              Componentes de: {articulos.find(a => a.id === selectedArticuloId)?.nombre || selectedArticuloId}
            </h3>
            <div className="flex gap-2">
              {!editMode ? (
                <button onClick={() => setEditMode(true)}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs text-slate-400 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors">
                  <Edit2 size={12} /> Editar
                </button>
              ) : (
                <>
                  <button onClick={() => { setEditMode(false); cargarBOM(selectedArticuloId); }}
                    className="px-3 py-1.5 text-xs text-slate-400 hover:text-white transition-colors">Cancelar</button>
                  <button onClick={guardarBOM} disabled={saving}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors">
                    {saving ? <Loader2 size={12} className="animate-spin" /> : <Save size={12} />} Guardar BOM
                  </button>
                </>
              )}
            </div>
          </div>

          {loading ? (
            <div className="p-8 text-center text-slate-500"><Loader2 size={20} className="animate-spin inline mr-2" />Cargando...</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-800 bg-slate-900/50">
                    <th className="px-4 py-3 font-medium">Componente</th>
                    <th className="px-4 py-3 font-medium text-right">Cantidad</th>
                    <th className="px-4 py-3 font-medium">Unidad</th>
                    {editMode && <th className="px-4 py-3 font-medium text-right">Acciones</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {componentes.length === 0 && !editMode && (
                    <tr><td colSpan={3} className="text-center py-8 text-slate-600">Sin componentes definidos</td></tr>
                  )}
                  {componentes.map((c, idx) => (
                    <tr key={c.id || idx} className="hover:bg-slate-800/50 transition-colors">
                      <td className="px-4 py-2.5">
                        {editMode ? (
                          <select value={c.articuloId} onChange={e => updateComponente(idx, 'articuloId', e.target.value)}
                            className="w-full px-2 py-1.5 bg-slate-950 border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-blue-500">
                            <option value="">Seleccionar...</option>
                            {articulos.filter(a => a.id !== selectedArticuloId).map(a => (
                              <option key={a.id} value={a.id}>{a.referencia ? `[${a.referencia}] ` : ''}{a.nombre}</option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-white">{c.articulo?.nombre || articulos.find(a => a.id === c.articuloId)?.nombre || c.articuloId}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {editMode ? (
                          <input type="number" min="0" step="0.01" value={c.cantidad}
                            onChange={e => updateComponente(idx, 'cantidad', parseFloat(e.target.value) || 0)}
                            className="w-24 px-2 py-1.5 bg-slate-950 border border-slate-700 rounded text-sm text-white text-right focus:outline-none focus:border-blue-500" />
                        ) : (
                          <span className="text-slate-300">{c.cantidad}</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        {editMode ? (
                          <input value={c.unidad || ''} onChange={e => updateComponente(idx, 'unidad', e.target.value)}
                            className="w-20 px-2 py-1.5 bg-slate-950 border border-slate-700 rounded text-sm text-white focus:outline-none focus:border-blue-500"
                            placeholder="UND" />
                        ) : (
                          <span className="text-slate-400">{c.unidad || 'UND'}</span>
                        )}
                      </td>
                      {editMode && (
                        <td className="px-4 py-2.5 text-right">
                          <button onClick={() => removeComponente(idx)} className="p-1 text-slate-500 hover:text-red-400 rounded transition-colors">
                            <Trash2 size={14} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {editMode && (
                <div className="px-4 py-3 border-t border-slate-800">
                  <button onClick={addComponente}
                    className="flex items-center gap-1 text-xs text-slate-500 hover:text-blue-400 transition-colors">
                    <Plus size={12} /> Agregar componente
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Tab Necesidades ──────────────────────────────────────────────────────────

function TabNecesidades() {
  const [necesidades, setNecesidades] = useState<Necesidad[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const cargar = async () => {
      setLoading(true);
      try {
        const r = await fetch(API + '/fabricacion/necesidades', { headers: hdrs() });
        const data = await r.json();
        setNecesidades(Array.isArray(data) ? data : data.data || []);
      } catch { toast.error('Error al cargar necesidades'); }
      setLoading(false);
    };
    cargar();
  }, []);

  return (
    <div className="bg-slate-900 rounded-xl border border-slate-800 overflow-hidden">
      <div className="px-5 py-3 border-b border-slate-800">
        <h3 className="text-sm font-semibold text-white">Necesidades de material</h3>
        <p className="text-xs text-slate-500 mt-0.5">Basado en ordenes de fabricacion pendientes</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-slate-500 border-b border-slate-800 bg-slate-900/50">
              <th className="px-4 py-3 font-medium">Articulo</th>
              <th className="px-4 py-3 font-medium text-right">Necesario</th>
              <th className="px-4 py-3 font-medium text-right">Disponible</th>
              <th className="px-4 py-3 font-medium text-right">Falta</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800">
            {loading && (
              <tr><td colSpan={4} className="text-center py-12 text-slate-500"><Loader2 size={20} className="animate-spin inline mr-2" />Cargando...</td></tr>
            )}
            {!loading && necesidades.length === 0 && (
              <tr><td colSpan={4} className="text-center py-12 text-slate-500">Sin necesidades pendientes</td></tr>
            )}
            {necesidades.map((n, i) => {
              const ok = n.disponible >= n.necesario;
              return (
                <tr key={n.articuloId || i} className={`transition-colors ${ok ? 'hover:bg-green-500/5' : 'bg-red-500/5 hover:bg-red-500/10'}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {!ok && <AlertTriangle size={14} className="text-red-400 shrink-0" />}
                      <span className="text-white">{n.articulo?.nombre || n.articuloId}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-slate-300">{n.necesario}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={ok ? 'text-green-400' : 'text-red-400'}>{n.disponible}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {n.falta > 0 ? (
                      <span className="text-red-400 font-medium">{n.falta}</span>
                    ) : (
                      <span className="text-green-400">0</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
