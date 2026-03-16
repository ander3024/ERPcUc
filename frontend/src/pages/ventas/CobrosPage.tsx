import { useState, useEffect, useCallback, useRef } from 'react';
import { Search, RefreshCw, CreditCard, Euro, CheckCircle, ChevronRight, TrendingDown, X, Trash2, Save, AlertTriangle, Download, ArrowUpDown, ArrowUp, ArrowDown, Plus, FileText, Loader2, Banknote } from 'lucide-react';
import toast from 'react-hot-toast';
import { EmptyState } from '../../components/ui/EmptyState';
import { SkeletonTable, SkeletonPanel } from '../../components/ui/Skeleton';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { Tooltip } from '../../components/ui/Tooltip';
import { Avatar } from '../../components/ui/Avatar';
import { relativeDate } from '../../utils/format';
import { ESTADO_TOOLTIPS } from '../../utils/estadoTooltips';
import { addRecentItem } from '../../hooks/useRecentlyVisited';

const API = '/api';
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const METODO: Record<string, string> = {
  Transferencia: 'Transferencia',
  Efectivo: 'Efectivo',
  Cheque: 'Cheque',
  Domiciliacion: 'Domiciliacion',
  Tarjeta: 'Tarjeta',
  Pagare: 'Pagare',
  Compensacion: 'Compensacion',
};

const ESTADO_COBRO: Record<string, { label: string; color: string }> = {
  PENDIENTE: { label: 'Pendiente', color: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  PAGADO:    { label: 'Pagado',    color: 'bg-green-500/20 text-green-300 border-green-500/30' },
  EMITIDO:   { label: 'Emitido',   color: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
  DEVUELTO:  { label: 'Devuelto',  color: 'bg-red-500/20 text-red-300 border-red-500/30' },
};

function PanelDetalleCobro({ id, onClose, onRefresh }: { id: string; onClose: () => void; onRefresh: () => void }) {
  const [cobro, setCobro] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [msg, setMsg] = useState<{ type: string; text: string } | null>(null);
  const [form, setForm] = useState({ importe: '', fecha: '', formaPago: '', referencia: '', observaciones: '' });

  const cargar = async () => {
    setLoading(true);
    try {
      const r = await fetch(API + '/ventas/cobros/' + id, { headers: hdrs() });
      if (!r.ok) throw new Error('Error');
      const d = await r.json();
      setCobro(d);
      addRecentItem({ id: d.id, tipo: 'cobro', titulo: fmt(d.importe), subtitulo: d.factura?.cliente?.nombre || d.cliente?.nombre || '', estado: d.estado, link: '/ventas/cobros' });
      setForm({
        importe: String(d.importe || ''),
        fecha: d.fecha ? d.fecha.split('T')[0] : '',
        formaPago: d.formaPago || 'Transferencia',
        referencia: d.referencia || '',
        observaciones: d.observaciones || '',
      });
    } catch { setCobro(null); } finally { setLoading(false); }
  };

  useEffect(() => { cargar(); }, [id]);

  const guardar = async () => {
    setSaving(true);
    try {
      const body = {
        importe: parseFloat(form.importe),
        fecha: form.fecha,
        formaPago: form.formaPago,
        referencia: form.referencia || null,
        observaciones: form.observaciones || null,
      };
      const r = await fetch(API + '/ventas/cobros/' + id, { method: 'PUT', headers: hdrs(), body: JSON.stringify(body) });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || 'Error'); }
      setMsg({ type: 'ok', text: 'Cobro actualizado' }); toast.success('Cobro actualizado'); setEditing(false); cargar(); onRefresh();
      setTimeout(() => setMsg(null), 3000);
    } catch (e: any) { setMsg({ type: 'error', text: e.message }); }
    setSaving(false);
  };

  const cambiarEstado = async (estado: string) => {
    setSaving(true);
    try {
      const r = await fetch(API + '/ventas/cobros/' + id, { method: 'PUT', headers: hdrs(), body: JSON.stringify({ estado }) });
      if (!r.ok) throw new Error('Error');
      setMsg({ type: 'ok', text: 'Estado: ' + (ESTADO_COBRO[estado]?.label || estado) }); toast.success('Estado: ' + (ESTADO_COBRO[estado]?.label || estado)); cargar(); onRefresh();
      setTimeout(() => setMsg(null), 3000);
    } catch (e: any) { setMsg({ type: 'error', text: e.message }); }
    setSaving(false);
  };

  const eliminar = async () => {
    setSaving(true);
    try {
      await fetch(API + '/ventas/cobros/' + id, { method: 'DELETE', headers: hdrs() });
      toast.success('Cobro eliminado'); onRefresh(); onClose();
    } catch (e: any) { setMsg({ type: 'error', text: e.message }); setSaving(false); }
  };

  if (loading) return <SkeletonPanel />;
  if (!cobro) return <div className="p-5 text-slate-400 text-center">No se pudo cargar el cobro</div>;

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-start justify-between p-5 border-b border-slate-700 shrink-0">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-lg font-bold text-white">{fmt(cobro.importe)}</span>
            <Tooltip text={ESTADO_TOOLTIPS[cobro.estado] || cobro.estado}><span className={"text-xs px-2 py-1 rounded-full border font-medium " + (ESTADO_COBRO[cobro.estado]?.color || 'bg-slate-600 text-slate-300')}>
              {ESTADO_COBRO[cobro.estado]?.label || cobro.estado}
            </span></Tooltip>
          </div>
          <div className="text-sm text-slate-400">{cobro.factura?.cliente?.nombre || cobro.cliente?.nombre || '-'}</div>
        </div>
        <button onClick={onClose} className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-400"><X className="w-5 h-5" /></button>
      </div>

      {msg && <div className={"mx-5 mt-3 px-3 py-2 rounded-lg text-sm font-medium " + (msg.type === 'ok' ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300')}>{msg.text}</div>}

      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {/* Info basica */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-slate-700/50 rounded-lg p-3"><div className="text-xs text-slate-500 mb-1">Fecha</div><div className="text-sm text-white">{fmtDate(cobro.fecha)}</div></div>
          <div className="bg-slate-700/50 rounded-lg p-3"><div className="text-xs text-slate-500 mb-1">Factura</div><div className="text-sm text-white font-mono">{cobro.factura?.numeroCompleto || '-'}</div></div>
          <div className="bg-slate-700/50 rounded-lg p-3"><div className="text-xs text-slate-500 mb-1">Forma de pago</div><div className="text-sm text-white">{METODO[cobro.formaPago] || cobro.formaPago || '-'}</div></div>
          <div className="bg-slate-700/50 rounded-lg p-3"><div className="text-xs text-slate-500 mb-1">Referencia</div><div className="text-sm text-white font-mono">{cobro.referencia || '-'}</div></div>
        </div>

        {/* Cliente */}
        {(cobro.factura?.cliente || cobro.cliente) && (
          <div className="bg-slate-700/30 rounded-xl p-4">
            <div className="text-xs text-slate-500 mb-2 font-medium uppercase tracking-wide">Cliente</div>
            <p className="text-sm text-white font-medium">{cobro.factura?.cliente?.nombre || cobro.cliente?.nombre || '-'}</p>
            {cobro.factura?.cliente?.cifNif && <p className="text-xs text-slate-400 mt-0.5">CIF/NIF: {cobro.factura.cliente.cifNif}</p>}
            {cobro.factura?.cliente?.email && <p className="text-xs text-slate-400">{cobro.factura.cliente.email}</p>}
            {cobro.factura?.cliente?.telefono && <p className="text-xs text-slate-400">{cobro.factura.cliente.telefono}</p>}
          </div>
        )}

        {/* Info factura */}
        {cobro.factura && (
          <div className="bg-slate-700/30 rounded-xl p-4 space-y-2">
            <div className="flex justify-between text-sm"><span className="text-slate-400">Total factura</span><span className="text-white font-semibold">{fmt(cobro.factura.total)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-slate-400">Cobrado</span><span className="text-green-400 font-semibold">{fmt(cobro.factura.totalPagado || 0)}</span></div>
            {Number(cobro.factura.total) - Number(cobro.factura.totalPagado || 0) > 0.01 && (
              <div className="flex justify-between text-sm pt-2 border-t border-slate-600"><span className="text-orange-400 font-medium">Pendiente</span><span className="text-orange-400 font-bold">{fmt(Number(cobro.factura.total) - Number(cobro.factura.totalPagado || 0))}</span></div>
            )}
          </div>
        )}

        {cobro.observaciones && (
          <div className="bg-slate-700/50 rounded-lg p-3"><div className="text-xs text-slate-500 mb-1">Observaciones</div><div className="text-sm text-white">{cobro.observaciones}</div></div>
        )}

        {/* Vencimientos asociados */}
        {cobro.factura?.vencimientos?.length > 0 && (
          <div>
            <div className="text-xs text-slate-500 mb-2 font-medium uppercase tracking-wide">Vencimientos de la factura</div>
            <div className="space-y-1">
              {cobro.factura.vencimientos.map((v: any) => {
                const estColor = v.estado === 'PAGADO' ? 'text-green-400' : v.estado === 'VENCIDO' ? 'text-red-400' : v.estado === 'PAGADO_PARCIAL' ? 'text-orange-400' : 'text-slate-400';
                return (
                  <div key={v.id} className="flex items-center justify-between bg-slate-700/50 rounded-lg px-3 py-2 text-sm">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-500">Vto. {v.numero}</span>
                      <span className="text-slate-400">{fmtDate(v.fechaVencimiento)}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-white font-medium">{fmt(v.importe)}</span>
                      <span className={"text-xs font-medium " + estColor}>{(v.estado || '').replace('_', ' ')}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Cambiar estado */}
        <div>
          <div className="text-xs text-slate-500 mb-2 font-medium uppercase tracking-wide">Estado del cobro</div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(ESTADO_COBRO).map(([k, v]) => (
              <button key={k} onClick={() => cambiarEstado(k)} disabled={saving || cobro.estado === k}
                className={"text-xs px-3 py-1.5 rounded-full border font-medium transition-all " + (cobro.estado === k ? v.color + ' opacity-50' : 'border-slate-600 text-slate-400 hover:border-slate-400 hover:text-white')}>
                {v.label}
              </button>
            ))}
          </div>
        </div>

        {/* Formulario edicion */}
        {editing && (
          <div className="bg-slate-700/50 rounded-xl p-4 space-y-3 border border-teal-500/30">
            <div className="text-xs font-medium text-teal-400 uppercase tracking-wide">Editar cobro</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-slate-500 mb-1 block">Importe</label>
                <input type="number" step="0.01" value={form.importe} onChange={e => setForm({ ...form, importe: e.target.value })}
                  className="w-full bg-slate-600 border border-slate-500 rounded px-2 py-1.5 text-sm text-white focus:outline-none focus:border-teal-500" />
              </div>
              <div>
                <label className="text-xs text-slate-500 mb-1 block">Fecha</label>
                <input type="date" value={form.fecha} onChange={e => setForm({ ...form, fecha: e.target.value })}
                  className="w-full bg-slate-600 border border-slate-500 rounded px-2 py-1.5 text-sm text-white focus:outline-none focus:border-teal-500" />
              </div>
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Forma de pago</label>
              <select value={form.formaPago} onChange={e => setForm({ ...form, formaPago: e.target.value })}
                className="w-full bg-slate-600 border border-slate-500 rounded px-2 py-1.5 text-sm text-white focus:outline-none">
                {Object.entries(METODO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Referencia</label>
              <input type="text" value={form.referencia} onChange={e => setForm({ ...form, referencia: e.target.value })}
                className="w-full bg-slate-600 border border-slate-500 rounded px-2 py-1.5 text-sm text-white focus:outline-none"
                placeholder="N. transferencia, cheque..." />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1 block">Observaciones</label>
              <textarea value={form.observaciones} onChange={e => setForm({ ...form, observaciones: e.target.value })} rows={2}
                className="w-full bg-slate-600 border border-slate-500 rounded px-2 py-1.5 text-sm text-white focus:outline-none resize-none"
                placeholder="Notas internas..." />
            </div>
            <div className="flex gap-2">
              <button onClick={() => setEditing(false)} className="flex-1 px-3 py-2 bg-slate-600 hover:bg-slate-500 text-white rounded text-sm">Cancelar</button>
              <button onClick={guardar} disabled={saving || !form.importe}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded text-sm font-medium">
                <Save className="w-4 h-4" />Guardar
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-slate-700 p-4 shrink-0 space-y-2">
        {/* Editar cobro - reglas por estado */}
        {!editing && cobro.estado === 'EMITIDO' && (
          <button onClick={() => setEditing(true)}
            className="w-full flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition-colors">
            <Save className="w-4 h-4" />Editar cobro
          </button>
        )}
        {!editing && cobro.estado === 'PAGADO' && (
          <div className="p-3 bg-orange-500/10 border border-orange-500/30 rounded-lg text-xs text-orange-300 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5"/>
            <span>Este cobro ya esta pagado. Cambia el estado a Emitido para poder editarlo.</span>
          </div>
        )}
        <button onClick={() => setConfirmDelete(true)} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-red-600/20 hover:bg-red-600/40 text-red-400 rounded-lg text-sm">
          <Trash2 className="w-4 h-4" />Eliminar cobro
        </button>
        {confirmDelete && (
          <ConfirmModal
            title="Eliminar cobro"
            message={`¿Eliminar este cobro de ${fmt(cobro.importe)}? Esta accion no se puede deshacer.`}
            confirmLabel="Eliminar cobro"
            onConfirm={() => { setConfirmDelete(false); eliminar(); }}
            onCancel={() => setConfirmDelete(false)}
            loading={saving}
          />
        )}
      </div>
    </div>
  );
}

function ModalNuevoCobro({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<any>(null);
  const [importe, setImporte] = useState('');
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [metodo, setMetodo] = useState('TRANSFERENCIA');
  const [referencia, setReferencia] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!query || query.length < 2) { setResults([]); return; }
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setSearching(true);
      try {
        const r = await fetch(API + '/ventas/facturas/buscar-pendientes?q=' + encodeURIComponent(query), { headers: hdrs() });
        const d = await r.json();
        setResults(Array.isArray(d) ? d : []);
      } catch { setResults([]); }
      setSearching(false);
    }, 350);
    return () => clearTimeout(debounceRef.current);
  }, [query]);

  const selectFactura = (f: any) => {
    setSelected(f);
    setImporte(String(f.pendiente.toFixed(2)));
    setQuery('');
    setResults([]);
  };

  const guardar = async () => {
    if (!selected) { setError('Selecciona una factura'); return; }
    if (!importe || parseFloat(importe) <= 0) { setError('Importe debe ser mayor que 0'); return; }
    setSaving(true); setError('');
    try {
      const body = { facturaId: selected.id, clienteId: selected.clienteId, importe: parseFloat(importe), fecha, formaPago: metodo, referencia: referencia || undefined };
      const r = await fetch(API + '/ventas/cobros', { method: 'POST', headers: hdrs(), body: JSON.stringify(body) });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || 'Error al crear cobro'); }
      onCreated();
    } catch (e: any) { setError(e.message); setSaving(false); }
  };

  const inp = "w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-500";

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-slate-700">
          <h2 className="font-semibold text-white flex items-center gap-2"><CreditCard className="w-5 h-5 text-teal-400" />Nuevo cobro</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          {/* Buscar factura */}
          {!selected ? (
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Factura *</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input className={inp + " pl-9"} placeholder="Buscar por numero o cliente..." value={query} onChange={e => setQuery(e.target.value)} autoFocus />
                {searching && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-teal-400 animate-spin" />}
              </div>
              {results.length > 0 && (
                <div className="mt-1 bg-slate-800 border border-slate-700 rounded-lg max-h-48 overflow-y-auto">
                  {results.map(f => (
                    <button key={f.id} onClick={() => selectFactura(f)} className="w-full text-left px-3 py-2 hover:bg-slate-700 transition-colors flex items-center justify-between gap-2">
                      <div>
                        <span className="text-sm font-mono text-indigo-400">{f.numeroCompleto}</span>
                        <span className="text-xs text-slate-400 ml-2">{f.clienteNombre}</span>
                      </div>
                      <span className="text-sm text-orange-400 font-medium">{fmt(f.pendiente)} pte.</span>
                    </button>
                  ))}
                </div>
              )}
              {query.length >= 2 && !searching && results.length === 0 && (
                <p className="text-xs text-slate-500 mt-1">Sin facturas pendientes</p>
              )}
            </div>
          ) : (
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Factura seleccionada</label>
              <div className="flex items-center justify-between bg-slate-800 border border-slate-700 rounded-lg px-3 py-2">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-indigo-400" />
                  <span className="text-sm font-mono text-indigo-400">{selected.numeroCompleto}</span>
                  <span className="text-xs text-slate-400">{selected.clienteNombre}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-orange-400">Pte: {fmt(selected.pendiente)}</span>
                  <button onClick={() => setSelected(null)} className="text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Importe *</label>
              <input type="number" step="0.01" value={importe} onChange={e => setImporte(e.target.value)} className={inp} placeholder="0.00" />
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1.5 block">Fecha</label>
              <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className={inp} />
            </div>
          </div>

          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Metodo de pago</label>
            <select value={metodo} onChange={e => setMetodo(e.target.value)} className={inp}>
              <option value="TRANSFERENCIA">Transferencia</option>
              <option value="CONTADO">Contado</option>
              <option value="TARJETA">Tarjeta</option>
              <option value="CHEQUE">Cheque</option>
              <option value="DOMICILIACION">Domiciliacion</option>
              <option value="Efectivo">Efectivo</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-slate-400 mb-1.5 block">Referencia (opcional)</label>
            <input type="text" value={referencia} onChange={e => setReferencia(e.target.value)} className={inp} placeholder="N. transferencia, cheque..." />
          </div>

          {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 p-5 border-t border-slate-700">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">Cancelar</button>
          <button onClick={guardar} disabled={saving || !selected || !importe}
            className="flex items-center gap-2 px-5 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
            Registrar cobro
          </button>
        </div>
      </div>
    </div>
  );
}

function ModalSEPA({ cobroIds, cobros, onClose }: { cobroIds: string[]; cobros: any[]; onClose: () => void }) {
  const [nombre, setNombre] = useState('');
  const [cif, setCif] = useState('');
  const [iban, setIban] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const selectedCobros = cobros.filter(c => cobroIds.includes(c.id));
  const total = selectedCobros.reduce((s, c) => s + (c.importe || 0), 0);

  useEffect(() => {
    fetch(API + '/config', { headers: hdrs() })
      .then(r => r.json())
      .then((cfg: any) => {
        if (cfg.nombre) setNombre(cfg.nombre);
        if (cfg.cifNif || cfg.cif) setCif(cfg.cifNif || cfg.cif || '');
        if (cfg.iban) setIban(cfg.iban);
      })
      .catch(() => {});
  }, []);

  const generar = async () => {
    if (!nombre || !cif || !iban) { setError('Completa todos los campos de la empresa'); return; }
    setSaving(true); setError('');
    try {
      const r = await fetch(API + '/ventas/remesas/generar', {
        method: 'POST',
        headers: hdrs(),
        body: JSON.stringify({ cobroIds, nombreEmpresa: nombre, cifEmpresa: cif, ibanEmpresa: iban }),
      });
      if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.error || 'Error al generar remesa'); }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `remesa_sepa_${new Date().toISOString().slice(0, 10)}.xml`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Remesa SEPA generada');
      onClose();
    } catch (e: any) { setError(e.message); }
    setSaving(false);
  };

  const inp = "w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-500";

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between p-5 border-b border-slate-700">
          <h2 className="font-semibold text-white flex items-center gap-2"><Banknote className="w-5 h-5 text-blue-400" />Generar remesa SEPA</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-5 space-y-4">
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-4 space-y-2 max-h-48 overflow-y-auto">
            <div className="text-xs text-slate-500 font-medium uppercase tracking-wide mb-2">Cobros seleccionados ({selectedCobros.length})</div>
            {selectedCobros.map(c => (
              <div key={c.id} className="flex items-center justify-between text-sm">
                <span className="text-slate-300">{c.cliente?.nombre || c.factura?.cliente?.nombre || '-'} - {c.factura?.numeroCompleto || '-'}</span>
                <span className="text-green-400 font-medium">{fmt(c.importe)}</span>
              </div>
            ))}
            <div className="flex items-center justify-between text-sm pt-2 border-t border-slate-600 font-bold">
              <span className="text-white">Total</span>
              <span className="text-white">{fmt(total)}</span>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs text-slate-500 font-medium uppercase tracking-wide">Datos de la empresa</div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Nombre empresa</label>
              <input type="text" value={nombre} onChange={e => setNombre(e.target.value)} className={inp} placeholder="Nombre de la empresa" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">CIF</label>
                <input type="text" value={cif} onChange={e => setCif(e.target.value)} className={inp} placeholder="B12345678" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">IBAN</label>
                <input type="text" value={iban} onChange={e => setIban(e.target.value)} className={inp} placeholder="ES00 0000 0000 0000 0000 0000" />
              </div>
            </div>
          </div>

          {error && <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 p-5 border-t border-slate-700">
          <button onClick={onClose} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">Cancelar</button>
          <button onClick={generar} disabled={saving}
            className="flex items-center gap-2 px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Banknote className="w-4 h-4" />}
            Generar XML SEPA
          </button>
        </div>
      </div>
    </div>
  );
}

export default function CobrosPage() {
  const [data, setData] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [pagination, setPagination] = useState({ page: 1, total: 0, pages: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [showNuevo, setShowNuevo] = useState(false);
  const [sortBy, setSortBy] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [showSEPA, setShowSEPA] = useState(false);

  const cargar = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20', search });
      if (desde) params.set('desde', desde);
      if (hasta) params.set('hasta', hasta);
      const [dr, sr] = await Promise.all([
        fetch(API + '/ventas/cobros?' + params, { headers: hdrs() }).then(r => r.json()),
        fetch(API + '/ventas/cobros/stats', { headers: hdrs() }).then(r => r.json()).catch(() => ({})),
      ]);
      setData(Array.isArray(dr.data) ? dr.data : (Array.isArray(dr) ? dr : []));
      setPagination(dr.pagination || { page: 1, total: dr.length || 0, pages: 1 });
      setStats(sr);
    } catch { setData([]); } finally { setLoading(false); }
  }, [search, desde, hasta]);

  useEffect(() => { cargar(1); }, [cargar]);
  useEffect(() => { const t = setTimeout(() => setSearch(searchInput), 400); return () => clearTimeout(t); }, [searchInput]);

  const toggleCheck = (id: string) => {
    setCheckedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  };
  const toggleAll = () => {
    if (checkedIds.length === sortedData.length) setCheckedIds([]);
    else setCheckedIds(sortedData.map(c => c.id));
  };

  const totalCobrado = data.reduce((s, c) => s + (c.importe || 0), 0);

  const toggleSort = (col: string) => {
    if (sortBy === col) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortBy(col); setSortDir('asc'); }
  };

  const sortedData = [...data].sort((a, b) => {
    if (!sortBy) return 0;
    const dir = sortDir === 'asc' ? 1 : -1;
    const valA = sortBy === 'cliente' ? (a.cliente?.nombre || a.factura?.cliente?.nombre || '')
      : sortBy === 'factura' ? (a.factura?.numeroCompleto || '')
      : sortBy === 'metodo' ? (a.formaPago || '')
      : sortBy === 'importe' ? (a.importe || 0)
      : sortBy === 'estado' ? (a.estado || '')
      : (a.fecha || a.createdAt || '');
    const valB = sortBy === 'cliente' ? (b.cliente?.nombre || b.factura?.cliente?.nombre || '')
      : sortBy === 'factura' ? (b.factura?.numeroCompleto || '')
      : sortBy === 'metodo' ? (b.formaPago || '')
      : sortBy === 'importe' ? (b.importe || 0)
      : sortBy === 'estado' ? (b.estado || '')
      : (b.fecha || b.createdAt || '');
    if (typeof valA === 'number' && typeof valB === 'number') return (valA - valB) * dir;
    return String(valA).localeCompare(String(valB), 'es') * dir;
  });

  const exportCSV = () => {
    const rows = [['Fecha', 'Cliente', 'Factura', 'Metodo', 'Importe', 'Estado'].join(';')];
    sortedData.forEach(c => rows.push([
      fmtDate(c.fecha || c.createdAt),
      c.cliente?.nombre || c.factura?.cliente?.nombre || '',
      c.factura?.numeroCompleto || '',
      METODO[c.formaPago] || c.formaPago || '',
      String(c.importe || 0).replace('.', ','),
      ESTADO_COBRO[c.estado]?.label || c.estado || '',
    ].join(';')));
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'cobros.csv'; a.click();
    URL.revokeObjectURL(url);
  };

  const SortIcon = ({ col }: { col: string }) => sortBy === col
    ? (sortDir === 'asc' ? <ArrowUp className="w-3 h-3 inline ml-1" /> : <ArrowDown className="w-3 h-3 inline ml-1" />)
    : <ArrowUpDown className="w-3 h-3 inline ml-1 opacity-40" />;

  const kpis = [
    { label: 'Total cobros', value: pagination.total, icon: CreditCard, color: 'text-teal-400' },
    { label: 'Importe cobrado', value: fmt(stats.totalCobrado || totalCobrado), icon: Euro, color: 'text-green-400', isText: true },
    { label: 'Este mes', value: fmt(stats.totalMes || 0), icon: TrendingDown, color: 'text-blue-400', isText: true },
    { label: 'Num. facturas cobradas', value: stats.facturasCobradas || '-', icon: CheckCircle, color: 'text-purple-400' },
  ];

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <CreditCard className="w-6 h-6 text-teal-400" />Cobros
            </h1>
            <p className="text-slate-400 text-sm mt-1">{pagination.total} cobros registrados</p>
          </div>
          <button onClick={() => setShowNuevo(true)}
            className="flex items-center gap-2 px-4 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-sm font-medium transition-colors shadow-lg shadow-teal-600/20">
            <Plus className="w-4 h-4" />Nuevo cobro
          </button>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-6">
          {kpis.map((k, i) => (
            <div key={i} className="bg-slate-800 rounded-xl p-4 border border-slate-700 hover:border-slate-600 transition-colors">
              <div className="flex items-center justify-between mb-2">
                <span className="text-slate-400 text-sm">{k.label}</span>
                <k.icon className={"w-5 h-5 " + k.color} />
              </div>
              <div className={"font-bold " + (k.isText ? 'text-white text-lg' : 'text-white text-2xl')}>{k.value}</div>
            </div>
          ))}
        </div>

        <div className="bg-slate-800 rounded-xl border border-slate-700">
          <div className="p-4 border-b border-slate-700 flex items-center gap-3">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              <input className="w-full bg-slate-700 border border-slate-600 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-teal-500"
                placeholder="Buscar cliente o factura..." value={searchInput} onChange={e => setSearchInput(e.target.value)} />
            </div>
            <input type="date" value={desde} onChange={e => setDesde(e.target.value)}
              className="bg-slate-700 border border-slate-600 rounded-lg px-2 py-2 text-sm text-white focus:outline-none focus:border-teal-500"
              title="Desde" />
            <input type="date" value={hasta} onChange={e => setHasta(e.target.value)}
              className="bg-slate-700 border border-slate-600 rounded-lg px-2 py-2 text-sm text-white focus:outline-none focus:border-teal-500"
              title="Hasta" />
            <button onClick={exportCSV} title="Exportar CSV" className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg">
              <Download className="w-4 h-4" />
            </button>
            <button onClick={() => cargar(1)} className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg">
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {checkedIds.length > 0 && (
            <div className="px-4 py-2.5 border-b border-slate-700 bg-blue-500/10 flex items-center justify-between">
              <span className="text-sm text-blue-300 font-medium">{checkedIds.length} cobro{checkedIds.length > 1 ? 's' : ''} seleccionado{checkedIds.length > 1 ? 's' : ''}</span>
              <div className="flex items-center gap-2">
                <button onClick={() => setShowSEPA(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-medium transition-colors">
                  <Banknote className="w-4 h-4" />Generar remesa SEPA
                </button>
                <button onClick={() => setCheckedIds([])} className="text-xs text-slate-400 hover:text-white px-2 py-1.5">Deseleccionar</button>
              </div>
            </div>
          )}

          {loading ? (
            <SkeletonTable rows={8} cols={8} />
          ) : data.length === 0 ? (
            <EmptyState
              icon={<CreditCard className="w-8 h-8 text-teal-400" />}
              title="Todo al dia, no hay cobros pendientes"
              description="Los cobros aparecen aqui cuando registras pagos de tus facturas."
              action={{ label: '+ Nuevo cobro', onClick: () => setShowNuevo(true) }}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead><tr className="border-b border-slate-700">
                  <th className="px-4 py-3 w-10">
                    <input type="checkbox" checked={checkedIds.length === sortedData.length && sortedData.length > 0}
                      onChange={toggleAll}
                      className="w-4 h-4 rounded border-slate-500 bg-slate-700 text-teal-500 focus:ring-teal-500 focus:ring-offset-0 cursor-pointer" />
                  </th>
                  {[
                    { key: 'fecha', label: 'Fecha' },
                    { key: 'cliente', label: 'Cliente' },
                    { key: 'factura', label: 'Factura' },
                    { key: 'metodo', label: 'Metodo' },
                    { key: '', label: 'Referencia' },
                    { key: 'importe', label: 'Importe' },
                    { key: 'estado', label: 'Estado' },
                    { key: '', label: '' },
                  ].map((h, i) => (
                    <th key={i} className={"text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide" + (h.key ? ' cursor-pointer select-none hover:text-white' : '')}
                      onClick={() => h.key && toggleSort(h.key)}>
                      {h.label}{h.key && <SortIcon col={h.key} />}
                    </th>
                  ))}
                </tr></thead>
                <tbody>{sortedData.map(c => (
                  <tr key={c.id} onClick={() => setSelectedId(c.id === selectedId ? null : c.id)}
                    className={"border-b border-slate-700/50 hover:bg-slate-700/30 cursor-pointer transition-colors group " + (c.id === selectedId ? 'bg-teal-500/10 border-l-2 border-l-teal-500' : '') + (checkedIds.includes(c.id) ? ' bg-blue-500/5' : '')}>
                    <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                      <input type="checkbox" checked={checkedIds.includes(c.id)}
                        onChange={() => toggleCheck(c.id)}
                        className="w-4 h-4 rounded border-slate-500 bg-slate-700 text-teal-500 focus:ring-teal-500 focus:ring-offset-0 cursor-pointer" />
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-400" title={fmtDate(c.fecha || c.createdAt)}>{relativeDate(c.fecha || c.createdAt).isRelative ? relativeDate(c.fecha || c.createdAt).text : fmtDate(c.fecha || c.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar name={c.cliente?.nombre || c.factura?.cliente?.nombre || '-'} size="sm" />
                        <div className="text-sm text-white font-medium">{c.cliente?.nombre || c.factura?.cliente?.nombre || '-'}</div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm font-mono text-indigo-400">{c.factura?.numeroCompleto || c.facturaId || '-'}</td>
                    <td className="px-4 py-3">
                      <span className="text-xs px-2 py-1 rounded-full border bg-teal-500/20 text-teal-300 border-teal-500/30 font-medium">
                        {METODO[c.formaPago] || c.formaPago || '-'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-400 font-mono">{c.referencia || '-'}</td>
                    <td className="px-4 py-3 text-sm font-bold text-green-400">{fmt(c.importe)}</td>
                    <td className="px-4 py-3">
                      <Tooltip text={ESTADO_TOOLTIPS[c.estado] || c.estado}><span className={"text-xs px-2 py-1 rounded-full border font-medium " + (ESTADO_COBRO[c.estado]?.color || 'bg-slate-600 text-slate-300')}>
                        {ESTADO_COBRO[c.estado]?.label || c.estado || '-'}
                      </span></Tooltip>
                    </td>
                    <td className="px-4 py-3"><ChevronRight className={"w-4 h-4 transition-transform " + (c.id === selectedId ? 'rotate-90 text-teal-400' : 'text-slate-500 group-hover:text-slate-300')} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
          {pagination.pages > 1 && (
            <div className="p-4 flex items-center justify-between border-t border-slate-700">
              <span className="text-slate-400 text-sm">Pagina {pagination.page} de {pagination.pages} · {pagination.total} resultados</span>
              <div className="flex items-center gap-1">
                <button onClick={() => cargar(1)} disabled={pagination.page <= 1} className="px-2 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white text-sm rounded-lg">{'<<'}</button>
                <button onClick={() => cargar(pagination.page - 1)} disabled={pagination.page <= 1} className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white text-sm rounded-lg">Anterior</button>
                {(() => {
                  const start = Math.max(1, Math.min(pagination.page - 2, pagination.pages - 4));
                  return Array.from({ length: Math.min(5, pagination.pages) }, (_, i) => {
                    const p = start + i;
                    if (p > pagination.pages) return null;
                    return (
                      <button key={p} onClick={() => cargar(p)}
                        className={"px-3 py-1.5 text-sm rounded-lg " + (p === pagination.page ? 'bg-teal-600 text-white font-bold' : 'bg-slate-700 hover:bg-slate-600 text-white')}>
                        {p}
                      </button>
                    );
                  });
                })()}
                <button onClick={() => cargar(pagination.page + 1)} disabled={pagination.page >= pagination.pages} className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white text-sm rounded-lg">Siguiente</button>
                <button onClick={() => cargar(pagination.pages)} disabled={pagination.page >= pagination.pages} className="px-2 py-1.5 bg-slate-700 hover:bg-slate-600 disabled:opacity-40 text-white text-sm rounded-lg">{'>>'}</button>
              </div>
            </div>
          )}
        </div>
      </div>

      {selectedId && (
        <div className="w-96 shrink-0 border-l border-slate-700 bg-slate-800 overflow-hidden flex flex-col">
          <PanelDetalleCobro id={selectedId} onClose={() => setSelectedId(null)} onRefresh={() => cargar(pagination.page)} />
        </div>
      )}

      {showNuevo && (
        <ModalNuevoCobro onClose={() => setShowNuevo(false)} onCreated={() => { setShowNuevo(false); cargar(1); }} />
      )}

      {showSEPA && (
        <ModalSEPA cobroIds={checkedIds} cobros={data} onClose={() => { setShowSEPA(false); setCheckedIds([]); }} />
      )}
    </div>
  );
}
