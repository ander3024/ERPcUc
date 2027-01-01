import { useState, useEffect, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { FolderTree, Plus, Edit3, Trash2, ChevronRight, ChevronDown, Target, TrendingUp, TrendingDown, DollarSign, Download, Filter, X } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api/contabilidad/centros-coste';
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtPct = (n: number | null) => n !== null ? `${n >= 0 ? '+' : ''}${n.toFixed(1)}%` : '-';
const token = () => localStorage.getItem('accessToken') || '';
const H = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const TIPOS = ['DEPARTAMENTO', 'PROYECTO', 'SUCURSAL', 'PRODUCTO'];
const TIPOS_IMP = ['FACTURA_VENTA', 'FACTURA_COMPRA', 'GASTO', 'NOMINA', 'MANUAL'];
const COLORES = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];

interface Centro {
  id: string; codigo: string; nombre: string; tipo: string; parentId: string | null;
  presupuesto: number | null; activo: boolean; children?: Centro[];
  _count?: { imputaciones: number; children: number };
}

interface Resumen {
  centro: Centro; ingresos: number; gastos: number; neto: number; desviacion: number | null;
  numImputaciones: number; porMes: { mes: string; ingresos: number; gastos: number }[];
  porTipo: { tipo: string; total: number }[];
}

function TreeNode({ node, level, selected, onSelect, onEdit, onDelete }: {
  node: Centro; level: number; selected: string | null;
  onSelect: (id: string) => void; onEdit: (c: Centro) => void; onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(level < 2);
  const hasChildren = node.children && node.children.length > 0;
  const isSelected = selected === node.id;

  return (
    <div>
      <div
        className={`flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer transition-all group ${isSelected ? 'bg-emerald-500/20 border border-emerald-500/30' : 'hover:bg-slate-700/50'}`}
        style={{ paddingLeft: `${level * 20 + 12}px` }}
        onClick={() => onSelect(node.id)}
      >
        {hasChildren ? (
          <button onClick={e => { e.stopPropagation(); setOpen(!open); }} className="text-slate-400 hover:text-white">
            {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
        ) : <span className="w-4" />}
        <FolderTree size={16} className="text-emerald-400" />
        <span className="text-sm font-medium text-slate-200 flex-1">{node.codigo} - {node.nombre}</span>
        <span className="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-400">{node.tipo}</span>
        {node.presupuesto !== null && (
          <span className="text-xs text-slate-500">{fmt(node.presupuesto)}</span>
        )}
        <div className="opacity-0 group-hover:opacity-100 flex gap-1">
          <button onClick={e => { e.stopPropagation(); onEdit(node); }} className="p-1 hover:bg-slate-600 rounded"><Edit3 size={14} className="text-blue-400" /></button>
          <button onClick={e => { e.stopPropagation(); onDelete(node.id); }} className="p-1 hover:bg-slate-600 rounded"><Trash2 size={14} className="text-red-400" /></button>
        </div>
      </div>
      {open && hasChildren && node.children!.map(child => (
        <TreeNode key={child.id} node={child} level={level + 1} selected={selected} onSelect={onSelect} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </div>
  );
}

export default function CentrosCoste() {
  const [arbol, setArbol] = useState<Centro[]>([]);
  const [centrosFlat, setCentrosFlat] = useState<Centro[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [informe, setInforme] = useState<any>(null);
  const [distribucion, setDistribucion] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [showImpModal, setShowImpModal] = useState(false);
  const [editCentro, setEditCentro] = useState<Centro | null>(null);
  const [form, setForm] = useState({ codigo: '', nombre: '', tipo: 'DEPARTAMENTO', parentId: '', presupuesto: '' });
  const [impForm, setImpForm] = useState({ tipo: 'MANUAL', concepto: '', importe: '', fecha: new Date().toISOString().split('T')[0] });
  const [tab, setTab] = useState<'arbol' | 'informe' | 'distribucion'>('arbol');
  const [filtroDesde, setFiltroDesde] = useState('');
  const [filtroHasta, setFiltroHasta] = useState('');
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [arbolRes, flatRes] = await Promise.all([
        fetch(API + '/arbol', { headers: H() }).then(r => r.json()),
        fetch(API, { headers: H() }).then(r => r.json())
      ]);
      setArbol(arbolRes);
      setCentrosFlat(flatRes);
    } finally { setLoading(false); }
  }, []);

  const cargarInforme = useCallback(async () => {
    const params = new URLSearchParams();
    if (filtroDesde) params.set('desde', filtroDesde);
    if (filtroHasta) params.set('hasta', filtroHasta);
    const [inf, dist] = await Promise.all([
      fetch(API + '/informe?' + params, { headers: H() }).then(r => r.json()),
      fetch(API + '/distribucion?' + params, { headers: H() }).then(r => r.json())
    ]);
    setInforme(inf);
    setDistribucion(dist);
  }, [filtroDesde, filtroHasta]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { if (tab === 'informe' || tab === 'distribucion') cargarInforme(); }, [tab, cargarInforme]);

  useEffect(() => {
    if (!selected) { setResumen(null); return; }
    const params = new URLSearchParams();
    if (filtroDesde) params.set('desde', filtroDesde);
    if (filtroHasta) params.set('hasta', filtroHasta);
    fetch(API + '/' + selected + '/resumen?' + params, { headers: H() })
      .then(r => r.json()).then(setResumen);
  }, [selected, filtroDesde, filtroHasta]);

  const guardar = async () => {
    const body = { ...form, presupuesto: form.presupuesto ? Number(form.presupuesto) : null, parentId: form.parentId || null };
    const url = editCentro ? API + '/' + editCentro.id : API;
    const method = editCentro ? 'PUT' : 'POST';
    const r = await fetch(url, { method, headers: H(), body: JSON.stringify(body) });
    if (!r.ok) { const e = await r.json(); toast.error(e.error || 'Error'); return; }
    toast.success(editCentro ? 'Centro actualizado' : 'Centro creado');
    setShowModal(false);
    setEditCentro(null);
    cargar();
  };

  const eliminar = async (id: string) => {
    if (!confirm('¿Eliminar este centro de coste y sus imputaciones?')) return;
    await fetch(API + '/' + id, { method: 'DELETE', headers: H() });
    toast.success('Centro eliminado');
    if (selected === id) setSelected(null);
    cargar();
  };

  const imputar = async () => {
    if (!selected) return;
    const body = { ...impForm, importe: Number(impForm.importe) };
    const r = await fetch(API + '/' + selected + '/imputar', { method: 'POST', headers: H(), body: JSON.stringify(body) });
    if (!r.ok) { const e = await r.json(); toast.error(e.error || 'Error'); return; }
    toast.success('Imputación registrada');
    setShowImpModal(false);
    setImpForm({ tipo: 'MANUAL', concepto: '', importe: '', fecha: new Date().toISOString().split('T')[0] });
    const params = new URLSearchParams();
    if (filtroDesde) params.set('desde', filtroDesde);
    if (filtroHasta) params.set('hasta', filtroHasta);
    fetch(API + '/' + selected + '/resumen?' + params, { headers: H() }).then(r2 => r2.json()).then(setResumen);
    cargarInforme();
  };

  const abrirEdicion = (c: Centro) => {
    setEditCentro(c);
    setForm({ codigo: c.codigo, nombre: c.nombre, tipo: c.tipo, parentId: c.parentId || '', presupuesto: c.presupuesto?.toString() || '' });
    setShowModal(true);
  };

  const abrirNuevo = () => {
    setEditCentro(null);
    setForm({ codigo: '', nombre: '', tipo: 'DEPARTAMENTO', parentId: '', presupuesto: '' });
    setShowModal(true);
  };

  const exportCSV = () => {
    if (!informe) return;
    const rows = [['Código', 'Nombre', 'Tipo', 'Presupuesto', 'Ingresos', 'Gastos', 'Neto', 'Desviación %']];
    informe.centros.forEach((c: any) => {
      rows.push([c.codigo, c.nombre, c.tipo, c.presupuesto || '', c.ingresos, c.gastos, c.neto, c.desviacion !== null ? c.desviacion.toFixed(1) : '']);
    });
    const csv = rows.map(r => r.join(';')).join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'centros_coste.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <FolderTree className="text-emerald-400" /> Centros de Coste
          </h1>
          <p className="text-slate-400 text-sm mt-1">Contabilidad analítica y control presupuestario</p>
        </div>
        <div className="flex gap-2">
          <button onClick={exportCSV} className="flex items-center gap-2 px-3 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm text-slate-300">
            <Download size={16} /> CSV
          </button>
          <button onClick={abrirNuevo} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-sm text-white font-medium">
            <Plus size={16} /> Nuevo centro
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex items-center gap-4 bg-slate-800/50 rounded-xl p-3 border border-slate-700/50">
        <Filter size={16} className="text-slate-400" />
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500">Desde</label>
          <input type="date" value={filtroDesde} onChange={e => setFiltroDesde(e.target.value)} className="bg-slate-700 border border-slate-600 rounded px-2 py-1 text-sm text-white" />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-slate-500">Hasta</label>
          <input type="date" value={filtroHasta} onChange={e => setFiltroHasta(e.target.value)} className="bg-slate-700 border border-slate-600 rounded px-2 py-1 text-sm text-white" />
        </div>
        {(filtroDesde || filtroHasta) && (
          <button onClick={() => { setFiltroDesde(''); setFiltroHasta(''); }} className="text-slate-400 hover:text-white"><X size={16} /></button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800/50 p-1 rounded-xl border border-slate-700/50 w-fit">
        {[{ key: 'arbol', label: 'Árbol' }, { key: 'informe', label: 'Informe' }, { key: 'distribucion', label: 'Distribución' }].map(t => (
          <button key={t.key} onClick={() => setTab(t.key as any)} className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === t.key ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'arbol' && (
        <div className="grid grid-cols-12 gap-6">
          {/* Tree */}
          <div className="col-span-5 bg-slate-800/50 rounded-xl border border-slate-700/50 p-4 max-h-[600px] overflow-auto">
            <h3 className="text-sm font-semibold text-slate-300 mb-3">Jerarquía de centros</h3>
            {arbol.length === 0 ? (
              <p className="text-slate-500 text-sm text-center py-8">Sin centros de coste. Crea el primero.</p>
            ) : arbol.map(node => (
              <TreeNode key={node.id} node={node} level={0} selected={selected} onSelect={setSelected} onEdit={abrirEdicion} onDelete={eliminar} />
            ))}
          </div>

          {/* Detail */}
          <div className="col-span-7 space-y-4">
            {resumen ? (
              <>
                <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-4">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold text-white">{resumen.centro.codigo} - {resumen.centro.nombre}</h3>
                    <button onClick={() => setShowImpModal(true)} className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 rounded-lg text-xs text-white">
                      <Plus size={14} /> Imputar
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-3">
                    {[
                      { label: 'Presupuesto', value: fmt(resumen.centro.presupuesto || 0), icon: Target, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
                      { label: 'Ingresos', value: fmt(resumen.ingresos), icon: TrendingUp, color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
                      { label: 'Gastos', value: fmt(resumen.gastos), icon: TrendingDown, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
                      { label: 'Desviación', value: fmtPct(resumen.desviacion), icon: DollarSign, color: resumen.desviacion !== null && resumen.desviacion >= 0 ? 'text-emerald-400' : 'text-red-400', bg: resumen.desviacion !== null && resumen.desviacion >= 0 ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-red-500/10 border-red-500/20' },
                    ].map((k, i) => (
                      <div key={i} className={`rounded-xl p-3 border ${k.bg}`}>
                        <div className="flex items-center gap-1 text-xs text-slate-500 mb-1"><k.icon size={12} /> {k.label}</div>
                        <div className={`font-bold text-lg ${k.color}`}>{k.value}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {resumen.porMes.length > 0 && (
                  <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-4">
                    <h4 className="text-sm font-semibold text-slate-300 mb-3">Evolución mensual</h4>
                    <ResponsiveContainer width="100%" height={220}>
                      <BarChart data={resumen.porMes}>
                        <XAxis dataKey="mes" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                        <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                        <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }} />
                        <Bar dataKey="ingresos" fill="#10b981" radius={[4, 4, 0, 0]} name="Ingresos" />
                        <Bar dataKey="gastos" fill="#ef4444" radius={[4, 4, 0, 0]} name="Gastos" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                {resumen.porTipo.length > 0 && (
                  <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-4">
                    <h4 className="text-sm font-semibold text-slate-300 mb-3">Por tipo de imputación</h4>
                    <div className="flex flex-wrap gap-2">
                      {resumen.porTipo.map((t, i) => (
                        <div key={i} className="px-3 py-1.5 bg-slate-700 rounded-lg text-sm">
                          <span className="text-slate-400">{t.tipo}:</span> <span className="text-white font-medium">{fmt(t.total)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-12 text-center">
                <FolderTree size={40} className="text-slate-600 mx-auto mb-3" />
                <p className="text-slate-500">Selecciona un centro para ver su detalle</p>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'informe' && informe && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: 'Total presupuesto', value: fmt(informe.totales.presupuesto), color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
              { label: 'Total ingresos', value: fmt(informe.totales.ingresos), color: 'text-green-400', bg: 'bg-green-500/10 border-green-500/20' },
              { label: 'Total gastos', value: fmt(informe.totales.gastos), color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
              { label: 'Resultado neto', value: fmt(informe.totales.neto), color: informe.totales.neto >= 0 ? 'text-emerald-400' : 'text-red-400', bg: informe.totales.neto >= 0 ? 'bg-emerald-500/10 border-emerald-500/20' : 'bg-red-500/10 border-red-500/20' },
            ].map((k, i) => (
              <div key={i} className={`rounded-xl p-4 border ${k.bg}`}>
                <div className="text-xs text-slate-500 mb-2">{k.label}</div>
                <div className={`font-bold text-xl ${k.color}`}>{k.value}</div>
              </div>
            ))}
          </div>
          <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 text-slate-400">
                  <th className="text-left p-3">Código</th><th className="text-left p-3">Nombre</th><th className="text-left p-3">Tipo</th>
                  <th className="text-right p-3">Presupuesto</th><th className="text-right p-3">Ingresos</th><th className="text-right p-3">Gastos</th>
                  <th className="text-right p-3">Neto</th><th className="text-right p-3">Desviación</th>
                </tr>
              </thead>
              <tbody>
                {informe.centros.map((c: any) => (
                  <tr key={c.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 text-slate-300">
                    <td className="p-3 font-mono text-xs">{c.codigo}</td>
                    <td className="p-3">{c.nombre}</td>
                    <td className="p-3"><span className="px-2 py-0.5 rounded bg-slate-700 text-xs">{c.tipo}</span></td>
                    <td className="p-3 text-right">{c.presupuesto ? fmt(c.presupuesto) : '-'}</td>
                    <td className="p-3 text-right text-green-400">{fmt(c.ingresos)}</td>
                    <td className="p-3 text-right text-red-400">{fmt(c.gastos)}</td>
                    <td className={`p-3 text-right font-medium ${c.neto >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fmt(c.neto)}</td>
                    <td className={`p-3 text-right ${c.desviacion !== null && c.desviacion >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fmtPct(c.desviacion)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'distribucion' && (
        <div className="grid grid-cols-2 gap-6">
          <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-4">
            <h4 className="text-sm font-semibold text-slate-300 mb-3">Distribución de costes</h4>
            {distribucion.length > 0 ? (
              <ResponsiveContainer width="100%" height={350}>
                <PieChart>
                  <Pie data={distribucion} dataKey="total" nameKey="nombre" cx="50%" cy="50%" outerRadius={130} label={({ nombre, percent }: any) => `${nombre} (${(percent * 100).toFixed(0)}%)`}>
                    {distribucion.map((_: any, i: number) => <Cell key={i} fill={COLORES[i % COLORES.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: '8px' }} formatter={(v: number) => fmt(v)} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            ) : <p className="text-slate-500 text-sm text-center py-12">Sin datos de distribución</p>}
          </div>
          <div className="bg-slate-800/50 rounded-xl border border-slate-700/50 p-4">
            <h4 className="text-sm font-semibold text-slate-300 mb-3">Ranking por volumen</h4>
            <div className="space-y-2">
              {distribucion.map((d: any, i: number) => {
                const max = distribucion[0]?.total || 1;
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 w-20 truncate">{d.codigo}</span>
                    <div className="flex-1 bg-slate-700 rounded-full h-6 overflow-hidden">
                      <div className="h-full rounded-full flex items-center px-2" style={{ width: `${(d.total / max) * 100}%`, background: COLORES[i % COLORES.length] }}>
                        <span className="text-xs text-white font-medium truncate">{d.nombre}</span>
                      </div>
                    </div>
                    <span className="text-sm font-medium text-white w-24 text-right">{fmt(d.total)}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal Crear/Editar Centro */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowModal(false)}>
          <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6 w-[480px] max-h-[90vh] overflow-auto" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white mb-4">{editCentro ? 'Editar centro' : 'Nuevo centro de coste'}</h3>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Código *</label>
                  <input value={form.codigo} onChange={e => setForm({ ...form, codigo: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white" placeholder="CC-001" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Tipo</label>
                  <select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white">
                    {TIPOS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Nombre *</label>
                <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white" placeholder="Departamento comercial" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Centro padre</label>
                  <select value={form.parentId} onChange={e => setForm({ ...form, parentId: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white">
                    <option value="">Sin padre (raíz)</option>
                    {centrosFlat.filter(c => c.id !== editCentro?.id).map(c => (
                      <option key={c.id} value={c.id}>{c.codigo} - {c.nombre}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Presupuesto</label>
                  <input type="number" value={form.presupuesto} onChange={e => setForm({ ...form, presupuesto: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white" placeholder="0.00" />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setShowModal(false)} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm text-slate-300">Cancelar</button>
              <button onClick={guardar} className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-sm text-white font-medium">Guardar</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Imputación */}
      {showImpModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowImpModal(false)}>
          <div className="bg-slate-800 rounded-2xl border border-slate-700 p-6 w-[420px]" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white mb-4">Nueva imputación</h3>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Tipo</label>
                  <select value={impForm.tipo} onChange={e => setImpForm({ ...impForm, tipo: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white">
                    {TIPOS_IMP.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Fecha</label>
                  <input type="date" value={impForm.fecha} onChange={e => setImpForm({ ...impForm, fecha: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white" />
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Concepto *</label>
                <input value={impForm.concepto} onChange={e => setImpForm({ ...impForm, concepto: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white" placeholder="Descripción del coste" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Importe * (negativo = gasto)</label>
                <input type="number" step="0.01" value={impForm.importe} onChange={e => setImpForm({ ...impForm, importe: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white" placeholder="-500.00" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setShowImpModal(false)} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 rounded-lg text-sm text-slate-300">Cancelar</button>
              <button onClick={imputar} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 rounded-lg text-sm text-white font-medium">Imputar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
