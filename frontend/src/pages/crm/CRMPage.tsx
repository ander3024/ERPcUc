import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Target, Plus, Search, X, Save, Trash2, Phone, Mail, Calendar, CheckCircle,
  Circle, Megaphone, Activity, ChevronRight, GripVertical, Eye, Edit3,
  TrendingUp, DollarSign, BarChart3, Clock, ArrowRight, MessageSquare,
  User, Tag, Filter, List, LayoutGrid,
} from 'lucide-react';
import clsx from 'clsx';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('accessToken') || '';
const H = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';
const fmtRelative = (d: string) => {
  if (!d) return '';
  const days = Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  if (days === 0) return 'hoy';
  if (days === 1) return 'ayer';
  return `hace ${days}d`;
};

const ETAPAS = [
  { id: 'NUEVA', label: 'Nueva', color: 'bg-slate-500', border: 'border-slate-500', text: 'text-slate-400', bg: 'bg-slate-500/10' },
  { id: 'CONTACTO', label: 'Contacto', color: 'bg-blue-500', border: 'border-blue-500', text: 'text-blue-400', bg: 'bg-blue-500/10' },
  { id: 'PROPUESTA', label: 'Propuesta', color: 'bg-purple-500', border: 'border-purple-500', text: 'text-purple-400', bg: 'bg-purple-500/10' },
  { id: 'NEGOCIACION', label: 'Negociación', color: 'bg-orange-500', border: 'border-orange-500', text: 'text-orange-400', bg: 'bg-orange-500/10' },
  { id: 'GANADA', label: 'Ganada', color: 'bg-emerald-500', border: 'border-emerald-500', text: 'text-emerald-400', bg: 'bg-emerald-500/10' },
  { id: 'PERDIDA', label: 'Perdida', color: 'bg-red-500', border: 'border-red-500', text: 'text-red-400', bg: 'bg-red-500/10' },
];

const PRIORIDAD_CONFIG: Record<string, { label: string; color: string }> = {
  ALTA: { label: 'Alta', color: 'bg-red-500/20 text-red-400 border-red-500/30' },
  MEDIA: { label: 'Media', color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' },
  BAJA: { label: 'Baja', color: 'bg-green-500/20 text-green-400 border-green-500/30' },
};

const TIPOS_ACTIVIDAD = ['NOTA', 'LLAMADA', 'EMAIL', 'REUNION', 'TAREA', 'SEGUIMIENTO'];

// ---- TAB: KANBAN with Drag & Drop ----
function TabKanban() {
  const [oportunidades, setOportunidades] = useState<any[]>([]);
  const [resumen, setResumen] = useState<any>({});
  const [modal, setModal] = useState(false);
  const [detailPanel, setDetailPanel] = useState<any>(null);
  const [editingDetail, setEditingDetail] = useState(false);
  const [editForm, setEditForm] = useState<any>({});
  const [form, setForm] = useState({ titulo: '', contactoNombre: '', contactoEmail: '', contactoTelefono: '', importe: 0, probabilidad: 50, etapa: 'NUEVA', origen: '', observaciones: '', prioridad: 'MEDIA' });
  const [clienteSearch, setClienteSearch] = useState('');
  const [clienteResults, setClienteResults] = useState<any[]>([]);
  const [selectedClienteId, setSelectedClienteId] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState('');
  const [viewMode, setViewMode] = useState<'kanban' | 'list'>('kanban');
  const [saving, setSaving] = useState(false);

  const cargar = async () => {
    try {
      const [ops, res] = await Promise.all([
        fetch(API + '/crm/oportunidades', { headers: H() }).then(r => r.json()),
        fetch(API + '/crm/oportunidades/resumen', { headers: H() }).then(r => r.json()),
      ]);
      setOportunidades(Array.isArray(ops) ? ops : []);
      setResumen(res);
    } catch {}
  };

  useEffect(() => { cargar(); }, []);

  const searchClientes = async (q: string) => {
    setClienteSearch(q);
    if (q.length < 2) { setClienteResults([]); return; }
    try {
      const r = await fetch(API + '/clientes?search=' + encodeURIComponent(q) + '&limit=8', { headers: H() }).then(r => r.json());
      setClienteResults(r.data || []);
    } catch {}
  };

  const crear = async () => {
    setSaving(true);
    try {
      await fetch(API + '/crm/oportunidades', { method: 'POST', headers: H(), body: JSON.stringify({ ...form, clienteId: selectedClienteId || null }) });
      setModal(false); cargar();
      setForm({ titulo: '', contactoNombre: '', contactoEmail: '', contactoTelefono: '', importe: 0, probabilidad: 50, etapa: 'NUEVA', origen: '', observaciones: '', prioridad: 'MEDIA' });
      setSelectedClienteId(''); setClienteSearch('');
    } finally { setSaving(false); }
  };

  const moverEtapa = async (id: string, etapa: string) => {
    setOportunidades(prev => prev.map(o => o.id === id ? { ...o, etapa } : o));
    await fetch(API + '/crm/oportunidades/' + id + '/etapa', { method: 'PUT', headers: H(), body: JSON.stringify({ etapa }) });
    cargar();
  };

  const guardarDetalle = async () => {
    if (!detailPanel) return;
    setSaving(true);
    try {
      await fetch(API + '/crm/oportunidades/' + detailPanel.id, { method: 'PUT', headers: H(), body: JSON.stringify(editForm) });
      setEditingDetail(false);
      cargar();
      const updated = await fetch(API + '/crm/oportunidades/' + detailPanel.id, { headers: H() }).then(r => r.json()).catch(() => null);
      if (updated) setDetailPanel(updated);
    } finally { setSaving(false); }
  };

  const eliminar = async (id: string) => {
    await fetch(API + '/crm/oportunidades/' + id, { method: 'DELETE', headers: H() });
    if (detailPanel?.id === id) setDetailPanel(null);
    cargar();
  };

  // Drag & Drop handlers
  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDraggedId(id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    const el = e.currentTarget as HTMLElement;
    el.style.opacity = '0.5';
  };

  const handleDragEnd = (e: React.DragEvent) => {
    const el = e.currentTarget as HTMLElement;
    el.style.opacity = '1';
    setDraggedId(null);
    setDragOverCol(null);
  };

  const handleDragOver = (e: React.DragEvent, etapaId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverCol(etapaId);
  };

  const handleDragLeave = () => {
    setDragOverCol(null);
  };

  const handleDrop = (e: React.DragEvent, etapaId: string) => {
    e.preventDefault();
    setDragOverCol(null);
    const id = e.dataTransfer.getData('text/plain');
    if (id && draggedId) {
      const op = oportunidades.find(o => o.id === id);
      if (op && op.etapa !== etapaId) {
        moverEtapa(id, etapaId);
      }
    }
    setDraggedId(null);
  };

  const openDetail = (op: any) => {
    setDetailPanel(op);
    setEditForm({ titulo: op.titulo, contactoNombre: op.contactoNombre, contactoEmail: op.contactoEmail, contactoTelefono: op.contactoTelefono, importe: op.importe, probabilidad: op.probabilidad, origen: op.origen, observaciones: op.observaciones, prioridad: op.prioridad || 'MEDIA' });
    setEditingDetail(false);
  };

  const filteredOps = searchFilter
    ? oportunidades.filter(o =>
        o.titulo?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        o.cliente?.nombre?.toLowerCase().includes(searchFilter.toLowerCase()) ||
        o.contactoNombre?.toLowerCase().includes(searchFilter.toLowerCase()))
    : oportunidades;

  const etapasAbiertas = ETAPAS.filter(e => !['GANADA', 'PERDIDA'].includes(e.id));
  const totalPipeline = filteredOps.filter(o => !['GANADA', 'PERDIDA'].includes(o.etapa)).reduce((s, o) => s + (o.importe || 0), 0);
  const totalGanado = filteredOps.filter(o => o.etapa === 'GANADA').reduce((s, o) => s + (o.importe || 0), 0);
  const totalAbiertas = filteredOps.filter(o => !['GANADA', 'PERDIDA'].includes(o.etapa)).length;
  const tasaConversion = oportunidades.length > 0
    ? Math.round((oportunidades.filter(o => o.etapa === 'GANADA').length / oportunidades.length) * 100)
    : 0;

  return (
    <div className="space-y-4">
      {/* Summary bar */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-2.5 flex items-center gap-2">
            <Target size={14} className="text-blue-400" />
            <div>
              <span className="text-[10px] text-slate-500 uppercase block leading-none">Abiertas</span>
              <span className="text-white font-bold text-sm">{totalAbiertas}</span>
            </div>
          </div>
          <div className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-2.5 flex items-center gap-2">
            <DollarSign size={14} className="text-blue-400" />
            <div>
              <span className="text-[10px] text-slate-500 uppercase block leading-none">Pipeline</span>
              <span className="text-blue-400 font-bold text-sm">{fmt(totalPipeline)}</span>
            </div>
          </div>
          <div className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-2.5 flex items-center gap-2">
            <TrendingUp size={14} className="text-emerald-400" />
            <div>
              <span className="text-[10px] text-slate-500 uppercase block leading-none">Ganado</span>
              <span className="text-emerald-400 font-bold text-sm">{fmt(totalGanado)}</span>
            </div>
          </div>
          <div className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-2.5 flex items-center gap-2">
            <BarChart3 size={14} className="text-purple-400" />
            <div>
              <span className="text-[10px] text-slate-500 uppercase block leading-none">Conversión</span>
              <span className="text-purple-400 font-bold text-sm">{tasaConversion}%</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input value={searchFilter} onChange={e => setSearchFilter(e.target.value)}
              placeholder="Filtrar oportunidades..."
              className="bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 w-52" />
          </div>
          <div className="flex bg-slate-800 border border-slate-700 rounded-lg p-0.5">
            <button onClick={() => setViewMode('kanban')} className={clsx('p-1.5 rounded', viewMode === 'kanban' ? 'bg-slate-700 text-white' : 'text-slate-500 hover:text-white')}><LayoutGrid size={14} /></button>
            <button onClick={() => setViewMode('list')} className={clsx('p-1.5 rounded', viewMode === 'list' ? 'bg-slate-700 text-white' : 'text-slate-500 hover:text-white')}><List size={14} /></button>
          </div>
          <button onClick={() => setModal(true)} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors">
            <Plus size={16} />Nueva oportunidad
          </button>
        </div>
      </div>

      {viewMode === 'kanban' ? (
        <>
          {/* Kanban Board with drag & drop */}
          <div className="flex gap-3 overflow-x-auto pb-4" style={{ minHeight: '400px' }}>
            {etapasAbiertas.map(etapa => {
              const ops = filteredOps.filter(o => o.etapa === etapa.id);
              const totalEtapa = ops.reduce((s: number, o: any) => s + (o.importe || 0), 0);
              const isOver = dragOverCol === etapa.id;
              return (
                <div key={etapa.id} className="min-w-[260px] w-[260px] flex-shrink-0 flex flex-col"
                  onDragOver={e => handleDragOver(e, etapa.id)}
                  onDragLeave={handleDragLeave}
                  onDrop={e => handleDrop(e, etapa.id)}>
                  <div className={clsx('rounded-t-lg px-3 py-2.5 flex items-center justify-between', etapa.color)}>
                    <span className="text-white text-sm font-semibold">{etapa.label}</span>
                    <span className="text-white/80 text-xs font-medium">{ops.length} · {fmt(totalEtapa)}</span>
                  </div>
                  <div className={clsx(
                    'flex-1 border border-t-0 rounded-b-lg p-2 space-y-2 transition-colors',
                    isOver ? 'bg-blue-500/10 border-blue-500/30' : 'bg-slate-800/50 border-slate-700'
                  )}>
                    {isOver && ops.length === 0 && (
                      <div className="border-2 border-dashed border-blue-500/30 rounded-lg p-6 text-center text-xs text-blue-400">
                        Soltar aquí
                      </div>
                    )}
                    {ops.map(op => {
                      const prio = PRIORIDAD_CONFIG[op.prioridad] || PRIORIDAD_CONFIG.MEDIA;
                      return (
                        <div key={op.id}
                          draggable
                          onDragStart={e => handleDragStart(e, op.id)}
                          onDragEnd={handleDragEnd}
                          onClick={() => openDetail(op)}
                          className={clsx(
                            'bg-slate-800 border rounded-lg p-3 cursor-grab active:cursor-grabbing group hover:border-slate-600 transition-all',
                            etapa.border, 'border-l-2',
                            draggedId === op.id && 'opacity-50'
                          )}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <GripVertical size={12} className="text-slate-600 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                              <span className="text-white text-sm font-medium truncate">{op.titulo}</span>
                            </div>
                            <span className={clsx('text-[10px] px-1.5 py-0.5 rounded-full border shrink-0', prio.color)}>{prio.label}</span>
                          </div>
                          {op.cliente && <div className="text-xs text-blue-400 mt-1.5 truncate">{op.cliente.nombre}</div>}
                          {op.contactoNombre && !op.cliente && <div className="text-xs text-slate-400 mt-1.5 truncate flex items-center gap-1"><User size={10} />{op.contactoNombre}</div>}
                          <div className="flex items-center justify-between mt-2.5">
                            <span className="text-emerald-400 text-sm font-semibold">{fmt(op.importe)}</span>
                            <div className="flex items-center gap-2">
                              <div className="flex items-center gap-1">
                                <div className="w-14 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                                  <div className={clsx('h-full rounded-full', op.probabilidad >= 70 ? 'bg-emerald-500' : op.probabilidad >= 40 ? 'bg-yellow-500' : 'bg-red-500')}
                                    style={{ width: `${op.probabilidad || 0}%` }} />
                                </div>
                                <span className="text-[10px] text-slate-500">{op.probabilidad}%</span>
                              </div>
                            </div>
                          </div>
                          {op.createdAt && (
                            <div className="text-[10px] text-slate-600 mt-1.5">{fmtRelative(op.createdAt)}</div>
                          )}
                        </div>
                      );
                    })}
                    {ops.length === 0 && !isOver && (
                      <div className="text-center py-8 text-slate-600 text-xs">Sin oportunidades</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Closed stages */}
          <div className="grid grid-cols-2 gap-4">
            {['GANADA', 'PERDIDA'].map(et => {
              const ops = filteredOps.filter(o => o.etapa === et);
              const etapa = ETAPAS.find(e => e.id === et)!;
              const totalEt = ops.reduce((s, o) => s + (o.importe || 0), 0);
              return (
                <div key={et}
                  className={clsx('bg-slate-800 border border-slate-700 rounded-xl p-4 transition-colors', dragOverCol === et && 'border-blue-500/30 bg-blue-500/5')}
                  onDragOver={e => handleDragOver(e, et)}
                  onDragLeave={handleDragLeave}
                  onDrop={e => handleDrop(e, et)}>
                  <div className="flex items-center gap-2 mb-3">
                    <div className={clsx('w-3 h-3 rounded-full', etapa.color)} />
                    <span className="text-white font-semibold">{etapa.label}</span>
                    <span className="text-slate-500 text-xs">({ops.length})</span>
                    <span className="text-slate-500 text-xs ml-auto">{fmt(totalEt)}</span>
                  </div>
                  {ops.length === 0 ? (
                    <div className="text-slate-600 text-sm text-center py-2">
                      {dragOverCol === et ? 'Soltar aquí' : 'Sin oportunidades'}
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {ops.map(op => (
                        <div key={op.id} onClick={() => openDetail(op)}
                          className="flex items-center justify-between text-sm cursor-pointer hover:bg-slate-700/30 rounded px-2 py-1.5 transition-colors">
                          <div className="min-w-0">
                            <span className="text-slate-300 truncate block">{op.titulo}</span>
                            {op.cliente && <span className="text-xs text-slate-500">{op.cliente.nombre}</span>}
                          </div>
                          <span className={et === 'GANADA' ? 'text-emerald-400 font-semibold shrink-0 ml-2' : 'text-red-400 font-semibold shrink-0 ml-2'}>{fmt(op.importe)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        /* List view */
        <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-700 text-slate-400 text-xs uppercase">
                <th className="text-left px-4 py-3">Oportunidad</th>
                <th className="text-left px-4 py-3">Cliente</th>
                <th className="text-center px-4 py-3">Etapa</th>
                <th className="text-right px-4 py-3">Importe</th>
                <th className="text-center px-4 py-3">Probabilidad</th>
                <th className="text-center px-4 py-3">Prioridad</th>
                <th className="text-center px-4 py-3">Creada</th>
                <th className="text-center px-4 py-3">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {filteredOps.length === 0 ? (
                <tr><td colSpan={8} className="py-16 text-center text-slate-500">Sin oportunidades</td></tr>
              ) : filteredOps.map(op => {
                const etapa = ETAPAS.find(e => e.id === op.etapa) || ETAPAS[0];
                const prio = PRIORIDAD_CONFIG[op.prioridad] || PRIORIDAD_CONFIG.MEDIA;
                return (
                  <tr key={op.id} onClick={() => openDetail(op)} className="border-b border-slate-700/50 hover:bg-slate-700/20 cursor-pointer transition-colors">
                    <td className="px-4 py-3">
                      <p className="text-sm font-medium text-white">{op.titulo}</p>
                      {op.contactoNombre && <p className="text-xs text-slate-500">{op.contactoNombre}</p>}
                    </td>
                    <td className="px-4 py-3 text-sm text-blue-400">{op.cliente?.nombre || '-'}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={clsx('text-xs px-2 py-1 rounded-full', etapa.bg, etapa.text)}>{etapa.label}</span>
                    </td>
                    <td className="px-4 py-3 text-right text-sm text-emerald-400 font-semibold">{fmt(op.importe)}</td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <div className="w-12 h-1.5 bg-slate-700 rounded-full overflow-hidden">
                          <div className={clsx('h-full rounded-full', op.probabilidad >= 70 ? 'bg-emerald-500' : op.probabilidad >= 40 ? 'bg-yellow-500' : 'bg-red-500')}
                            style={{ width: `${op.probabilidad}%` }} />
                        </div>
                        <span className="text-xs text-slate-400">{op.probabilidad}%</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className={clsx('text-[10px] px-1.5 py-0.5 rounded-full border', prio.color)}>{prio.label}</span>
                    </td>
                    <td className="px-4 py-3 text-center text-xs text-slate-500">{fmtDate(op.createdAt)}</td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1" onClick={e => e.stopPropagation()}>
                        {op.etapa !== 'GANADA' && <button onClick={() => moverEtapa(op.id, 'GANADA')} className="p-1 text-slate-500 hover:text-emerald-400" title="Marcar ganada"><CheckCircle size={14} /></button>}
                        {op.etapa !== 'PERDIDA' && <button onClick={() => moverEtapa(op.id, 'PERDIDA')} className="p-1 text-slate-500 hover:text-red-400" title="Marcar perdida"><X size={14} /></button>}
                        <button onClick={() => eliminar(op.id)} className="p-1 text-slate-500 hover:text-red-400" title="Eliminar"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail slide-over panel */}
      {detailPanel && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/50" onClick={() => setDetailPanel(null)} />
          <div className="relative w-full max-w-lg bg-slate-900 border-l border-slate-700 shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right">
            {/* Panel header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/50">
              <div className="flex items-center gap-3 min-w-0">
                <div className={clsx('w-3 h-3 rounded-full shrink-0', (ETAPAS.find(e => e.id === detailPanel.etapa) || ETAPAS[0]).color)} />
                {editingDetail ? (
                  <input value={editForm.titulo} onChange={e => setEditForm({ ...editForm, titulo: e.target.value })}
                    className="bg-slate-800 border border-slate-700 rounded px-2 py-1 text-white text-sm flex-1 focus:outline-none focus:border-blue-500" />
                ) : (
                  <h3 className="text-white font-semibold truncate">{detailPanel.titulo}</h3>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {editingDetail ? (
                  <>
                    <button onClick={guardarDetalle} disabled={saving} className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-xs rounded-lg font-medium"><Save size={12} className="inline mr-1" />Guardar</button>
                    <button onClick={() => setEditingDetail(false)} className="p-1.5 text-slate-400 hover:text-white"><X size={16} /></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => setEditingDetail(true)} className="p-1.5 text-slate-400 hover:text-white" title="Editar"><Edit3 size={16} /></button>
                    <button onClick={() => { eliminar(detailPanel.id); }} className="p-1.5 text-slate-400 hover:text-red-400" title="Eliminar"><Trash2 size={16} /></button>
                    <button onClick={() => setDetailPanel(null)} className="p-1.5 text-slate-400 hover:text-white"><X size={16} /></button>
                  </>
                )}
              </div>
            </div>

            {/* Panel body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Stage selector */}
              <div>
                <label className="text-xs text-slate-500 mb-2 block uppercase tracking-wider">Etapa</label>
                <div className="flex flex-wrap gap-1.5">
                  {ETAPAS.map(et => (
                    <button key={et.id}
                      onClick={() => { moverEtapa(detailPanel.id, et.id); setDetailPanel({ ...detailPanel, etapa: et.id }); }}
                      className={clsx('text-xs px-3 py-1.5 rounded-full transition-all border',
                        detailPanel.etapa === et.id ? `${et.color} text-white border-transparent` : `${et.bg} ${et.text} border-transparent hover:border-slate-600`)}>
                      {et.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Key metrics */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-3">
                  <label className="text-[10px] text-slate-500 uppercase">Importe</label>
                  {editingDetail ? (
                    <input type="number" value={editForm.importe} onChange={e => setEditForm({ ...editForm, importe: parseFloat(e.target.value) || 0 })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-emerald-400 font-bold text-sm mt-1 focus:outline-none" />
                  ) : (
                    <p className="text-emerald-400 font-bold text-lg">{fmt(detailPanel.importe)}</p>
                  )}
                </div>
                <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-3">
                  <label className="text-[10px] text-slate-500 uppercase">Probabilidad</label>
                  {editingDetail ? (
                    <input type="number" min="0" max="100" value={editForm.probabilidad} onChange={e => setEditForm({ ...editForm, probabilidad: parseInt(e.target.value) || 0 })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1 text-white font-bold text-sm mt-1 focus:outline-none" />
                  ) : (
                    <div className="flex items-center gap-2 mt-1">
                      <div className="flex-1 h-2 bg-slate-700 rounded-full overflow-hidden">
                        <div className={clsx('h-full rounded-full', detailPanel.probabilidad >= 70 ? 'bg-emerald-500' : detailPanel.probabilidad >= 40 ? 'bg-yellow-500' : 'bg-red-500')}
                          style={{ width: `${detailPanel.probabilidad}%` }} />
                      </div>
                      <span className="text-white font-bold text-lg">{detailPanel.probabilidad}%</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Contact info */}
              <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-4 space-y-3">
                <label className="text-xs text-slate-500 uppercase tracking-wider">Contacto</label>
                {detailPanel.cliente && (
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-blue-500/20 flex items-center justify-center"><User size={12} className="text-blue-400" /></div>
                    <div>
                      <p className="text-sm text-white font-medium">{detailPanel.cliente.nombre}</p>
                      <p className="text-xs text-slate-500">{detailPanel.cliente.cifNif}</p>
                    </div>
                  </div>
                )}
                {editingDetail ? (
                  <div className="space-y-2">
                    <input value={editForm.contactoNombre || ''} onChange={e => setEditForm({ ...editForm, contactoNombre: e.target.value })} placeholder="Nombre contacto"
                      className="w-full bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-sm text-white focus:outline-none" />
                    <div className="grid grid-cols-2 gap-2">
                      <input value={editForm.contactoEmail || ''} onChange={e => setEditForm({ ...editForm, contactoEmail: e.target.value })} placeholder="Email"
                        className="bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-sm text-white focus:outline-none" />
                      <input value={editForm.contactoTelefono || ''} onChange={e => setEditForm({ ...editForm, contactoTelefono: e.target.value })} placeholder="Teléfono"
                        className="bg-slate-800 border border-slate-700 rounded px-3 py-1.5 text-sm text-white focus:outline-none" />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {detailPanel.contactoNombre && <div className="flex items-center gap-2 text-sm text-slate-300"><User size={13} className="text-slate-500" />{detailPanel.contactoNombre}</div>}
                    {detailPanel.contactoEmail && <div className="flex items-center gap-2 text-sm text-slate-300"><Mail size={13} className="text-slate-500" />{detailPanel.contactoEmail}</div>}
                    {detailPanel.contactoTelefono && <div className="flex items-center gap-2 text-sm text-slate-300"><Phone size={13} className="text-slate-500" />{detailPanel.contactoTelefono}</div>}
                    {!detailPanel.contactoNombre && !detailPanel.contactoEmail && !detailPanel.contactoTelefono && !detailPanel.cliente && (
                      <p className="text-xs text-slate-600">Sin datos de contacto</p>
                    )}
                  </div>
                )}
              </div>

              {/* Details */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] text-slate-500 uppercase">Prioridad</label>
                  {editingDetail ? (
                    <select value={editForm.prioridad || 'MEDIA'} onChange={e => setEditForm({ ...editForm, prioridad: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-white focus:outline-none mt-1">
                      <option value="ALTA">Alta</option>
                      <option value="MEDIA">Media</option>
                      <option value="BAJA">Baja</option>
                    </select>
                  ) : (
                    <p className="text-sm text-slate-300 mt-1">{(PRIORIDAD_CONFIG[detailPanel.prioridad] || PRIORIDAD_CONFIG.MEDIA).label}</p>
                  )}
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 uppercase">Origen</label>
                  {editingDetail ? (
                    <input value={editForm.origen || ''} onChange={e => setEditForm({ ...editForm, origen: e.target.value })}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-sm text-white focus:outline-none mt-1" />
                  ) : (
                    <p className="text-sm text-slate-300 mt-1">{detailPanel.origen || '-'}</p>
                  )}
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 uppercase">Creada</label>
                  <p className="text-sm text-slate-300 mt-1">{fmtDate(detailPanel.createdAt)}</p>
                </div>
                <div>
                  <label className="text-[10px] text-slate-500 uppercase">Valor ponderado</label>
                  <p className="text-sm text-blue-400 font-semibold mt-1">{fmt((detailPanel.importe || 0) * (detailPanel.probabilidad || 0) / 100)}</p>
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="text-xs text-slate-500 uppercase tracking-wider">Observaciones</label>
                {editingDetail ? (
                  <textarea value={editForm.observaciones || ''} onChange={e => setEditForm({ ...editForm, observaciones: e.target.value })}
                    rows={4} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 mt-2 resize-none" />
                ) : (
                  <p className="text-sm text-slate-400 mt-2 whitespace-pre-wrap">{detailPanel.observaciones || 'Sin observaciones'}</p>
                )}
              </div>

              {/* Quick stage actions */}
              {!editingDetail && !['GANADA', 'PERDIDA'].includes(detailPanel.etapa) && (
                <div className="flex gap-2 pt-2">
                  <button onClick={() => { moverEtapa(detailPanel.id, 'GANADA'); setDetailPanel({ ...detailPanel, etapa: 'GANADA' }); }}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-400 border border-emerald-500/30 rounded-lg text-sm font-medium transition-colors">
                    <CheckCircle size={14} /> Marcar ganada
                  </button>
                  <button onClick={() => { moverEtapa(detailPanel.id, 'PERDIDA'); setDetailPanel({ ...detailPanel, etapa: 'PERDIDA' }); }}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600/20 hover:bg-red-600/30 text-red-400 border border-red-500/30 rounded-lg text-sm font-medium transition-colors">
                    <X size={14} /> Marcar perdida
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal nueva oportunidad */}
      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setModal(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">Nueva Oportunidad</h2>
              <button onClick={() => setModal(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Titulo *</label>
                <input value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
              </div>
              <div className="relative">
                <label className="text-xs text-slate-400 mb-1 block">Cliente (opcional)</label>
                <input value={clienteSearch} onChange={e => searchClientes(e.target.value)} placeholder="Buscar cliente..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
                {clienteResults.length > 0 && (
                  <ul className="absolute z-50 mt-1 w-full bg-slate-800 border border-slate-700 rounded-lg shadow-xl max-h-32 overflow-y-auto">
                    {clienteResults.map((c: any) => (
                      <li key={c.id} onMouseDown={() => { setSelectedClienteId(c.id); setClienteSearch(c.nombre); setClienteResults([]); }}
                        className="px-3 py-2 text-sm hover:bg-slate-700 cursor-pointer text-white">{c.codigo} - {c.nombre}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Contacto</label><input value={form.contactoNombre} onChange={e => setForm({ ...form, contactoNombre: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Email</label><input value={form.contactoEmail} onChange={e => setForm({ ...form, contactoEmail: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Telefono</label><input value={form.contactoTelefono} onChange={e => setForm({ ...form, contactoTelefono: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Importe</label><input type="number" value={form.importe} onChange={e => setForm({ ...form, importe: parseFloat(e.target.value) || 0 })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 text-right" /></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Probabilidad %</label><input type="number" min="0" max="100" value={form.probabilidad} onChange={e => setForm({ ...form, probabilidad: parseInt(e.target.value) || 0 })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 text-right" /></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Prioridad</label>
                  <select value={form.prioridad} onChange={e => setForm({ ...form, prioridad: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none">
                    <option value="ALTA">Alta</option>
                    <option value="MEDIA">Media</option>
                    <option value="BAJA">Baja</option>
                  </select>
                </div>
              </div>
              <div><label className="text-xs text-slate-400 mb-1 block">Origen</label><input value={form.origen} onChange={e => setForm({ ...form, origen: e.target.value })} placeholder="Web, referido..." className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setModal(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={crear} disabled={!form.titulo || saving} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white px-4 py-2 rounded-lg text-sm font-medium"><Save size={14} />Crear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- TAB: ACTIVIDADES ----
function TabActividades() {
  const [actividades, setActividades] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState('');
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ tipo: 'NOTA', titulo: '', descripcion: '', fecha: new Date().toISOString().slice(0, 10) });

  const cargar = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (filtro) params.set('completada', filtro);
      const r = await fetch(API + '/crm/actividades?' + params, { headers: H() }).then(r => r.json());
      setActividades(r.data || []);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { cargar(); }, [filtro]);

  const crear = async () => {
    await fetch(API + '/crm/actividades', { method: 'POST', headers: H(), body: JSON.stringify(form) });
    setModal(false); cargar();
    setForm({ tipo: 'NOTA', titulo: '', descripcion: '', fecha: new Date().toISOString().slice(0, 10) });
  };

  const toggleCompletada = async (id: string) => {
    await fetch(API + '/crm/actividades/' + id + '/toggle', { method: 'PUT', headers: H() });
    cargar();
  };

  const eliminar = async (id: string) => {
    await fetch(API + '/crm/actividades/' + id, { method: 'DELETE', headers: H() });
    cargar();
  };

  const iconTipo: Record<string, any> = {
    NOTA: Circle, LLAMADA: Phone, EMAIL: Mail, REUNION: Calendar, TAREA: CheckCircle, SEGUIMIENTO: Activity,
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          {[{ v: '', l: 'Todas' }, { v: 'false', l: 'Pendientes' }, { v: 'true', l: 'Completadas' }].map(f => (
            <button key={f.v} onClick={() => setFiltro(f.v)}
              className={clsx('px-3 py-1.5 rounded-lg text-sm', filtro === f.v ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white')}>
              {f.l}
            </button>
          ))}
        </div>
        <button onClick={() => setModal(true)} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm"><Plus size={16} />Nueva actividad</button>
      </div>

      {loading ? <div className="text-center py-12 text-slate-500">Cargando...</div> :
        actividades.length === 0 ? <div className="text-center py-16 text-slate-500"><Activity size={48} className="mx-auto mb-4 opacity-30" /><p>No hay actividades</p></div> : (
          <div className="space-y-2">
            {actividades.map(a => {
              const Icon = iconTipo[a.tipo] || Circle;
              return (
                <div key={a.id} className={clsx('bg-slate-800 border border-slate-700 rounded-lg p-4 flex items-center gap-4', a.completada && 'opacity-60')}>
                  <button onClick={() => toggleCompletada(a.id)} className={clsx('w-6 h-6 rounded-full border-2 flex items-center justify-center', a.completada ? 'border-emerald-500 bg-emerald-500/20' : 'border-slate-600')}>
                    {a.completada && <CheckCircle size={14} className="text-emerald-400" />}
                  </button>
                  <Icon size={16} className="text-slate-400 shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className={clsx('text-sm font-medium', a.completada ? 'text-slate-500 line-through' : 'text-white')}>{a.titulo}</div>
                    {a.descripcion && <div className="text-xs text-slate-500 mt-0.5 truncate">{a.descripcion}</div>}
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-xs text-slate-500">{fmtDate(a.fecha)}</span>
                      {a.cliente && <span className="text-xs text-blue-400">{a.cliente.nombre}</span>}
                      {a.oportunidad && <span className="text-xs text-purple-400">{a.oportunidad.titulo}</span>}
                      <span className="text-xs px-1.5 py-0.5 rounded bg-slate-700 text-slate-400">{a.tipo}</span>
                    </div>
                  </div>
                  <button onClick={() => eliminar(a.id)} className="text-slate-600 hover:text-red-400 p-1"><Trash2 size={14} /></button>
                </div>
              );
            })}
          </div>
        )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setModal(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">Nueva Actividad</h2>
              <button onClick={() => setModal(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Tipo</label>
                  <select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none">
                    {TIPOS_ACTIVIDAD.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div><label className="text-xs text-slate-400 mb-1 block">Fecha</label><input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none [color-scheme:dark]" /></div>
              </div>
              <div><label className="text-xs text-slate-400 mb-1 block">Titulo *</label><input value={form.titulo} onChange={e => setForm({ ...form, titulo: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              <div><label className="text-xs text-slate-400 mb-1 block">Descripcion</label><textarea value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} rows={3} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 resize-none" /></div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setModal(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={crear} disabled={!form.titulo} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white px-4 py-2 rounded-lg text-sm font-medium"><Save size={14} />Crear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- TAB: CAMPANAS ----
function TabCampanas() {
  const [campanas, setCampanas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ nombre: '', descripcion: '', tipo: 'EMAIL', presupuesto: 0, objetivo: '', fechaInicio: '', fechaFin: '' });

  const cargar = async () => {
    setLoading(true);
    try {
      const r = await fetch(API + '/crm/campanas', { headers: H() }).then(r => r.json());
      setCampanas(Array.isArray(r) ? r : []);
    } catch {}
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const crear = async () => {
    await fetch(API + '/crm/campanas', { method: 'POST', headers: H(), body: JSON.stringify(form) });
    setModal(false); cargar();
    setForm({ nombre: '', descripcion: '', tipo: 'EMAIL', presupuesto: 0, objetivo: '', fechaInicio: '', fechaFin: '' });
  };

  const cambiarEstado = async (id: string, estado: string) => {
    await fetch(API + '/crm/campanas/' + id, { method: 'PUT', headers: H(), body: JSON.stringify({ estado }) });
    cargar();
  };

  const eliminar = async (id: string) => {
    await fetch(API + '/crm/campanas/' + id, { method: 'DELETE', headers: H() });
    cargar();
  };

  const ESTADOS_CAMP = ['BORRADOR', 'ACTIVA', 'PAUSADA', 'FINALIZADA'];
  const TIPOS_CAMP = ['EMAIL', 'TELEFONO', 'REDES_SOCIALES', 'EVENTO', 'PUBLICIDAD', 'OTRO'];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <button onClick={() => setModal(true)} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg text-sm"><Plus size={16} />Nueva campaña</button>
      </div>

      {loading ? <div className="text-center py-12 text-slate-500">Cargando...</div> :
        campanas.length === 0 ? <div className="text-center py-16 text-slate-500"><Megaphone size={48} className="mx-auto mb-4 opacity-30" /><p>No hay campañas</p></div> : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {campanas.map(c => (
              <div key={c.id} className="bg-slate-800 border border-slate-700 rounded-xl p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-white font-semibold">{c.nombre}</div>
                    {c.descripcion && <div className="text-sm text-slate-400 mt-1">{c.descripcion}</div>}
                  </div>
                  <button onClick={() => eliminar(c.id)} className="text-slate-600 hover:text-red-400 p-1"><Trash2 size={14} /></button>
                </div>
                <div className="flex items-center gap-3 mt-3">
                  <span className="text-xs px-2 py-1 rounded bg-slate-700 text-slate-300">{c.tipo}</span>
                  <select value={c.estado} onChange={e => cambiarEstado(c.id, e.target.value)}
                    className={clsx('text-xs px-2 py-1 rounded border-0 focus:outline-none',
                      c.estado === 'ACTIVA' ? 'bg-emerald-500/20 text-emerald-400' :
                        c.estado === 'PAUSADA' ? 'bg-orange-500/20 text-orange-400' :
                          c.estado === 'FINALIZADA' ? 'bg-blue-500/20 text-blue-400' :
                            'bg-slate-700 text-slate-300')}>
                    {ESTADOS_CAMP.map(e => <option key={e} value={e}>{e}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-3 mt-3 text-xs">
                  <div><span className="text-slate-500">Presupuesto:</span><span className="text-white ml-1">{fmt(c.presupuesto)}</span></div>
                  <div><span className="text-slate-500">Inicio:</span><span className="text-slate-300 ml-1">{fmtDate(c.fechaInicio)}</span></div>
                  <div><span className="text-slate-500">Oportunidades:</span><span className="text-blue-400 ml-1">{c._count?.oportunidades || 0}</span></div>
                </div>
                {c.objetivo && <div className="text-xs text-slate-500 mt-2">Objetivo: {c.objetivo}</div>}
              </div>
            ))}
          </div>
        )}

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setModal(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-lg shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">Nueva Campaña</h2>
              <button onClick={() => setModal(false)} className="text-slate-500 hover:text-white"><X size={18} /></button>
            </div>
            <div className="space-y-3">
              <div><label className="text-xs text-slate-400 mb-1 block">Nombre *</label><input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
              <div><label className="text-xs text-slate-400 mb-1 block">Descripcion</label><textarea value={form.descripcion} onChange={e => setForm({ ...form, descripcion: e.target.value })} rows={2} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 resize-none" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Tipo</label>
                  <select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none">
                    {TIPOS_CAMP.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div><label className="text-xs text-slate-400 mb-1 block">Presupuesto</label><input type="number" value={form.presupuesto} onChange={e => setForm({ ...form, presupuesto: parseFloat(e.target.value) || 0 })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none text-right" /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-xs text-slate-400 mb-1 block">Fecha inicio</label><input type="date" value={form.fechaInicio} onChange={e => setForm({ ...form, fechaInicio: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none [color-scheme:dark]" /></div>
                <div><label className="text-xs text-slate-400 mb-1 block">Fecha fin</label><input type="date" value={form.fechaFin} onChange={e => setForm({ ...form, fechaFin: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none [color-scheme:dark]" /></div>
              </div>
              <div><label className="text-xs text-slate-400 mb-1 block">Objetivo</label><input value={form.objetivo} onChange={e => setForm({ ...form, objetivo: e.target.value })} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" /></div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setModal(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={crear} disabled={!form.nombre} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-700 text-white px-4 py-2 rounded-lg text-sm font-medium"><Save size={14} />Crear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- PAGINA PRINCIPAL ----
const TABS = [
  { id: 'kanban', label: 'Oportunidades', icon: Target },
  { id: 'actividades', label: 'Actividades', icon: Activity },
  { id: 'campanas', label: 'Campañas', icon: Megaphone },
];

export default function CRMPage() {
  const [tab, setTab] = useState('kanban');

  return (
    <div className="flex flex-col h-full p-6 gap-5">
      <div>
        <h1 className="text-2xl font-bold text-white flex items-center gap-3"><Target size={24} className="text-blue-400" /> CRM</h1>
        <p className="text-slate-400 text-sm mt-1">Oportunidades, actividades y campañas comerciales</p>
      </div>

      <div className="flex gap-1 bg-slate-800 rounded-xl p-1 border border-slate-700 w-fit">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={clsx('flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all',
              tab === t.id ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white')}>
            <t.icon size={16} />{t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto">
        {tab === 'kanban' && <TabKanban />}
        {tab === 'actividades' && <TabActividades />}
        {tab === 'campanas' && <TabCampanas />}
      </div>
    </div>
  );
}
