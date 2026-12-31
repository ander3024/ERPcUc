import { useState, useEffect, useCallback } from 'react';
import { Banknote, Plus, Download, Send, FileText, RefreshCw, ChevronRight, X, Search, Loader2, AlertTriangle, CheckCircle, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { EmptyState } from '../../components/ui/EmptyState';
import { Tooltip } from '../../components/ui/Tooltip';

const API = '/api';
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';
const token = () => localStorage.getItem('accessToken') || '';
const headers = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const ESTADOS: Record<string, { label: string; color: string }> = {
  BORRADOR:          { label: 'Borrador',          color: 'bg-slate-500/20 text-slate-300 border-slate-500/30' },
  GENERADA:          { label: 'XML Generado',      color: 'bg-blue-500/20 text-blue-300 border-blue-500/30' },
  ENVIADA:           { label: 'Enviada al banco',  color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  COBRADA_PARCIAL:   { label: 'Cobrada parcial',   color: 'bg-orange-500/20 text-orange-300 border-orange-500/30' },
  COBRADA:           { label: 'Cobrada',           color: 'bg-green-500/20 text-green-300 border-green-500/30' },
  DEVUELTA_PARCIAL:  { label: 'Devol. parcial',    color: 'bg-red-500/20 text-red-300 border-red-500/30' },
};

function addBusinessDays(date: Date, days: number): string {
  const d = new Date(date);
  let added = 0;
  while (added < days) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) added++;
  }
  return d.toISOString().slice(0, 10);
}

// ---- Detail Panel ----
function PanelDetalle({ id, onClose, onRefresh }: { id: string; onClose: () => void; onRefresh: () => void }) {
  const [remesa, setRemesa] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState('');
  const [showAddFacturas, setShowAddFacturas] = useState(false);
  const [facturasDisponibles, setFacturasDisponibles] = useState<any[]>([]);
  const [facturasSearch, setFacturasSearch] = useState('');
  const [selectedFacturas, setSelectedFacturas] = useState<Set<string>>(new Set());
  const [addLoading, setAddLoading] = useState(false);
  const [devMotivo, setDevMotivo] = useState<Record<string, string>>({});

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(API + '/remesas/' + id, { headers: headers() });
      if (r.ok) setRemesa(await r.json());
    } catch {}
    setLoading(false);
  }, [id]);

  useEffect(() => { cargar(); }, [cargar]);

  const cargarFacturasDisponibles = async () => {
    try {
      const r = await fetch(API + '/remesas/facturas-disponibles?search=' + encodeURIComponent(facturasSearch), { headers: headers() });
      if (r.ok) setFacturasDisponibles(await r.json());
    } catch {}
  };

  useEffect(() => {
    if (showAddFacturas) cargarFacturasDisponibles();
  }, [showAddFacturas, facturasSearch]);

  const addFacturas = async () => {
    if (selectedFacturas.size === 0) return;
    setAddLoading(true);
    try {
      const r = await fetch(API + '/remesas/' + id + '/facturas', {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ facturaIds: Array.from(selectedFacturas) }),
      });
      if (r.ok) {
        toast.success('Facturas añadidas');
        setShowAddFacturas(false);
        setSelectedFacturas(new Set());
        cargar();
        onRefresh();
      } else {
        const d = await r.json().catch(() => ({}));
        toast.error(d.error || 'Error añadiendo facturas');
      }
    } catch { toast.error('Error de conexion'); }
    setAddLoading(false);
  };

  const generarXML = async () => {
    setActionLoading('generar');
    try {
      const r = await fetch(API + '/remesas/' + id + '/generar-xml', { method: 'POST', headers: headers() });
      if (r.ok) { toast.success('XML SEPA generado'); cargar(); onRefresh(); }
      else { const d = await r.json().catch(() => ({})); toast.error(d.error || 'Error generando XML'); }
    } catch { toast.error('Error generando XML'); }
    setActionLoading('');
  };

  const descargarXML = async () => {
    try {
      const r = await fetch(API + '/remesas/' + id + '/descargar-xml', { headers: headers() });
      if (!r.ok) { toast.error('Error descargando XML'); return; }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `remesa-sepa-${remesa?.numero || id}.xml`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { toast.error('Error descargando'); }
  };

  const marcarEnviada = async () => {
    setActionLoading('enviar');
    try {
      const r = await fetch(API + '/remesas/' + id + '/enviar', { method: 'PUT', headers: headers() });
      if (r.ok) { toast.success('Remesa marcada como enviada'); cargar(); onRefresh(); }
      else toast.error('Error');
    } catch { toast.error('Error'); }
    setActionLoading('');
  };

  const eliminarRemesa = async () => {
    if (!confirm('¿Eliminar esta remesa?')) return;
    setActionLoading('delete');
    try {
      const r = await fetch(API + '/remesas/' + id, { method: 'DELETE', headers: headers() });
      if (r.ok) { toast.success('Remesa eliminada'); onClose(); onRefresh(); }
      else toast.error('Error eliminando');
    } catch { toast.error('Error'); }
    setActionLoading('');
  };

  const eliminarRecibo = async (reciboId: string) => {
    try {
      const r = await fetch(API + '/remesas/' + id + '/recibos/' + reciboId, { method: 'DELETE', headers: headers() });
      if (r.ok) { cargar(); onRefresh(); }
      else toast.error('Error');
    } catch {}
  };

  const registrarDevolucion = async (reciboId: string) => {
    const motivo = devMotivo[reciboId] || 'Devolucion bancaria';
    try {
      const r = await fetch(API + '/remesas/recibos/' + reciboId + '/devolucion', {
        method: 'PUT', headers: headers(),
        body: JSON.stringify({ motivo }),
      });
      if (r.ok) { toast.success('Devolucion registrada'); cargar(); onRefresh(); }
      else toast.error('Error');
    } catch { toast.error('Error'); }
  };

  if (loading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 text-slate-400 animate-spin" /></div>;
  if (!remesa) return <div className="p-6 text-slate-400">No encontrada</div>;

  const est = ESTADOS[remesa.estado] || ESTADOS.BORRADOR;

  return (
    <div className="h-full overflow-y-auto p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold text-white">Remesa {remesa.numero}</h3>
        <button onClick={onClose} className="p-1 text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
      </div>

      <div className="space-y-2 text-sm">
        <div className="flex justify-between"><span className="text-slate-500">Estado</span><span className={"text-xs px-2 py-1 rounded-full border font-medium " + est.color}>{est.label}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Fecha</span><span className="text-slate-300">{fmtDate(remesa.fecha)}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Fecha cobro</span><span className="text-slate-300">{fmtDate(remesa.fechaCobro)}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Cuenta</span><span className="text-slate-300">{remesa.cuentaBancaria?.nombre || '-'}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">IBAN</span><span className="text-slate-300 font-mono text-xs">{remesa.cuentaBancaria?.iban || '-'}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Recibos</span><span className="text-white font-bold">{remesa.recibos?.length || 0}</span></div>
        <div className="flex justify-between"><span className="text-slate-500">Importe total</span><span className="text-white font-bold">{fmt(remesa.importeTotal)}</span></div>
        {remesa.observaciones && <div className="text-xs text-slate-500 italic mt-2">{remesa.observaciones}</div>}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-2">
        {remesa.estado === 'BORRADOR' && (
          <>
            <button onClick={() => setShowAddFacturas(true)} className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-xs font-medium"><Plus className="w-3.5 h-3.5" />Añadir facturas</button>
            <button onClick={generarXML} disabled={actionLoading === 'generar' || !remesa.recibos?.length}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded text-xs font-medium">
              {actionLoading === 'generar' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}Generar XML
            </button>
            <button onClick={eliminarRemesa} disabled={actionLoading === 'delete'}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600/80 hover:bg-red-600 text-white rounded text-xs font-medium">
              <Trash2 className="w-3.5 h-3.5" />Eliminar
            </button>
          </>
        )}
        {remesa.estado === 'GENERADA' && (
          <>
            <button onClick={descargarXML} className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium"><Download className="w-3.5 h-3.5" />Descargar XML</button>
            <button onClick={marcarEnviada} disabled={actionLoading === 'enviar'}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white rounded text-xs font-medium">
              {actionLoading === 'enviar' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}Marcar enviada
            </button>
          </>
        )}
        {remesa.estado === 'ENVIADA' && (
          <button onClick={descargarXML} className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-600 hover:bg-slate-500 text-white rounded text-xs font-medium"><Download className="w-3.5 h-3.5" />Descargar XML</button>
        )}
      </div>

      {/* Recibos table */}
      {remesa.recibos?.length > 0 && (
        <div>
          <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wide mb-2">Recibos ({remesa.recibos.length})</h4>
          <div className="space-y-2">
            {remesa.recibos.map((rec: any) => (
              <div key={rec.id} className="bg-slate-700/50 rounded-lg p-3 text-sm">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-white font-medium truncate">{rec.clienteNombre || rec.factura?.nombreCliente || '-'}</span>
                  <span className="text-white font-bold">{fmt(rec.importe)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-mono">{rec.factura?.numeroCompleto || '-'}</span>
                  <span className={"px-1.5 py-0.5 rounded font-bold " + (
                    rec.estado === 'COBRADO' ? 'bg-green-500/20 text-green-400' :
                    rec.estado === 'DEVUELTO' ? 'bg-red-500/20 text-red-400' :
                    'bg-slate-500/20 text-slate-300'
                  )}>{rec.estado === 'COBRADO' ? 'Cobrado' : rec.estado === 'DEVUELTO' ? 'Devuelto' : 'Pendiente'}</span>
                </div>
                {rec.iban && <div className="text-xs text-slate-500 font-mono mt-1">{rec.iban}</div>}
                {remesa.estado === 'BORRADOR' && (
                  <button onClick={() => eliminarRecibo(rec.id)} className="mt-1 text-xs text-red-400 hover:text-red-300"><Trash2 className="w-3 h-3 inline mr-1" />Quitar</button>
                )}
                {remesa.estado === 'ENVIADA' && rec.estado === 'PENDIENTE' && (
                  <div className="mt-2 flex items-center gap-2">
                    <input value={devMotivo[rec.id] || ''} onChange={e => setDevMotivo(p => ({ ...p, [rec.id]: e.target.value }))}
                      placeholder="Motivo devolucion..." className="flex-1 bg-slate-600 border border-slate-500 rounded px-2 py-1 text-xs text-white" />
                    <button onClick={() => registrarDevolucion(rec.id)} className="text-xs px-2 py-1 bg-red-600/80 hover:bg-red-600 text-white rounded">Devolucion</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add facturas modal */}
      {showAddFacturas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowAddFacturas(false)}>
          <div className="bg-slate-800 rounded-xl border border-slate-700 w-full max-w-lg max-h-[80vh] overflow-hidden" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b border-slate-700 flex items-center justify-between">
              <h3 className="text-white font-semibold">Añadir facturas a remesa</h3>
              <button onClick={() => setShowAddFacturas(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4">
              <div className="relative mb-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                <input className="w-full bg-slate-700 border border-slate-600 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                  placeholder="Buscar cliente..." value={facturasSearch} onChange={e => setFacturasSearch(e.target.value)} />
              </div>
              <div className="max-h-60 overflow-y-auto space-y-1">
                {facturasDisponibles.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4 text-center">No hay facturas pendientes con domiciliacion</p>
                ) : facturasDisponibles.map((f: any) => (
                  <label key={f.id} className="flex items-center gap-3 p-2 rounded-lg hover:bg-slate-700/50 cursor-pointer">
                    <input type="checkbox" checked={selectedFacturas.has(f.id)}
                      onChange={() => setSelectedFacturas(prev => {
                        const next = new Set(prev);
                        if (next.has(f.id)) next.delete(f.id); else next.add(f.id);
                        return next;
                      })}
                      className="rounded border-slate-500" />
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between">
                        <span className="text-sm text-white truncate">{f.nombreCliente || f.cliente?.nombre || '-'}</span>
                        <span className="text-sm font-bold text-white">{fmt(f.total)}</span>
                      </div>
                      <div className="text-xs text-slate-400">{f.numeroCompleto} - {fmtDate(f.fecha)}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
            <div className="p-4 border-t border-slate-700 flex items-center justify-between">
              <span className="text-sm text-slate-400">{selectedFacturas.size} seleccionadas</span>
              <button onClick={addFacturas} disabled={selectedFacturas.size === 0 || addLoading}
                className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
                {addLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Añadir seleccionadas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---- Main Page ----
export default function RemesasSEPAPage() {
  const [data, setData] = useState<any[]>([]);
  const [stats, setStats] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [estadoFilter, setEstadoFilter] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNueva, setShowNueva] = useState(false);
  const [cuentas, setCuentas] = useState<any[]>([]);
  const [nuevaForm, setNuevaForm] = useState({ fechaCobro: addBusinessDays(new Date(), 5), cuentaBancariaId: '', observaciones: '' });
  const [creando, setCreando] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (estadoFilter) params.set('estado', estadoFilter);
      const [dr, sr] = await Promise.all([
        fetch(API + '/remesas?' + params, { headers: headers() }).then(r => r.ok ? r.json() : []),
        fetch(API + '/remesas/stats', { headers: headers() }).then(r => r.ok ? r.json() : {}),
      ]);
      setData(Array.isArray(dr) ? dr : dr.data || []);
      setStats(sr);
    } catch { setData([]); }
    setLoading(false);
  }, [search, estadoFilter]);

  useEffect(() => { cargar(); }, [cargar]);

  const cargarCuentas = async () => {
    try {
      const r = await fetch(API + '/tesoreria/cuentas-bancarias', { headers: headers() });
      if (r.ok) setCuentas(await r.json());
    } catch {}
  };

  const crearRemesa = async () => {
    if (!nuevaForm.cuentaBancariaId) { toast.error('Selecciona una cuenta bancaria'); return; }
    setCreando(true);
    try {
      const r = await fetch(API + '/remesas', { method: 'POST', headers: headers(), body: JSON.stringify(nuevaForm) });
      if (r.ok) {
        const d = await r.json();
        toast.success('Remesa creada');
        setShowNueva(false);
        setSelectedId(d.id);
        cargar();
      } else {
        const d = await r.json().catch(() => ({}));
        toast.error(d.error || 'Error creando remesa');
      }
    } catch { toast.error('Error de conexion'); }
    setCreando(false);
  };

  const kpis = [
    { label: 'Total remesas', value: stats.total || 0, icon: Banknote, color: 'text-indigo-400' },
    { label: 'Pendiente cobro', value: fmt(stats.importePendiente || 0), icon: AlertTriangle, color: 'text-amber-400', isText: true },
    { label: 'Cobrado', value: fmt(stats.importeCobrado || 0), icon: CheckCircle, color: 'text-green-400', isText: true },
    { label: 'Devoluciones', value: stats.devoluciones || 0, icon: AlertTriangle, color: 'text-red-400' },
  ];

  return (
    <div className="flex h-full overflow-hidden">
      <div className="flex-1 overflow-y-auto p-6">
        <div className="flex items-center justify-between mb-6">
          <button onClick={() => { setShowNueva(true); cargarCuentas(); }}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors text-sm font-medium">
            <Plus className="w-4 h-4" />Nueva remesa
          </button>
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <Banknote className="w-6 h-6 text-indigo-400" />Remesas SEPA
            </h1>
            <p className="text-slate-400 text-sm mt-1">Cobros por domiciliacion bancaria</p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4 mb-6">
          {kpis.map((k, i) => (
            <div key={i} className="bg-slate-800 rounded-xl p-4 border border-slate-700">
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
              <input className="w-full bg-slate-700 border border-slate-600 rounded-lg pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                placeholder="Buscar por numero..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <select className="bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none"
              value={estadoFilter} onChange={e => setEstadoFilter(e.target.value)}>
              <option value="">Todos los estados</option>
              {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
            </select>
            <button onClick={() => cargar()} className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg"><RefreshCw className="w-4 h-4" /></button>
          </div>

          <div className="px-4 py-2 border-b border-slate-700/50 flex items-center gap-2 flex-wrap">
            {[{ key: '', label: 'Todas' }, ...Object.entries(ESTADOS).map(([k, v]) => ({ key: k, label: v.label }))].map(e => (
              <button key={e.key} onClick={() => setEstadoFilter(e.key)}
                className={"text-xs px-3 py-1 rounded-full border font-medium transition-all " + (estadoFilter === e.key ? (e.key ? ESTADOS[e.key]?.color || '' : 'bg-white/10 text-white border-white/20') : 'border-slate-700 text-slate-500 hover:border-slate-500 hover:text-slate-300')}>
                {e.label}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>
          ) : data.length === 0 ? (
            <EmptyState
              icon={<Banknote className="w-8 h-8 text-indigo-400" />}
              title="Sin remesas"
              description="Crea tu primera remesa SEPA para cobrar por domiciliacion bancaria."
              action={{ label: '+ Nueva remesa', onClick: () => { setShowNueva(true); cargarCuentas(); } }}
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead><tr className="border-b border-slate-700">
                  {['Numero', 'Fecha', 'Fecha cobro', 'Cuenta', 'Recibos', 'Importe', 'Estado'].map(h => (
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                  ))}
                  <th className="px-4 py-3"></th>
                </tr></thead>
                <tbody>{data.map(r => {
                  const est = ESTADOS[r.estado] || ESTADOS.BORRADOR;
                  return (
                    <tr key={r.id} onClick={() => setSelectedId(r.id === selectedId ? null : r.id)}
                      className={"border-b border-slate-700/50 hover:bg-slate-700/30 cursor-pointer transition-colors group " + (r.id === selectedId ? 'bg-indigo-500/10 border-l-2 border-l-indigo-500' : '')}>
                      <td className="px-4 py-3 text-sm font-mono text-indigo-400 font-medium">{r.numero}</td>
                      <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(r.fecha)}</td>
                      <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(r.fechaCobro)}</td>
                      <td className="px-4 py-3 text-sm text-slate-300">{r.cuentaBancaria?.nombre || '-'}</td>
                      <td className="px-4 py-3 text-sm text-white font-medium">{r._count?.recibos || r.numRecibos || 0}</td>
                      <td className="px-4 py-3 text-sm font-semibold text-white">{fmt(r.importeTotal)}</td>
                      <td className="px-4 py-3">
                        <Tooltip text={est.label}><span className={"text-xs px-2 py-1 rounded-full border font-medium " + est.color}>{est.label}</span></Tooltip>
                      </td>
                      <td className="px-4 py-3"><ChevronRight className={"w-4 h-4 transition-transform " + (r.id === selectedId ? 'rotate-90 text-indigo-400' : 'text-slate-500 group-hover:text-slate-300')} /></td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {selectedId && (
        <div className="w-96 shrink-0 border-l border-slate-700 bg-slate-800 overflow-hidden flex flex-col">
          <PanelDetalle id={selectedId} onClose={() => setSelectedId(null)} onRefresh={cargar} />
        </div>
      )}

      {/* Nueva remesa modal */}
      {showNueva && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowNueva(false)}>
          <div className="bg-slate-800 rounded-xl border border-slate-700 w-full max-w-md" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b border-slate-700 flex items-center justify-between">
              <h3 className="text-white font-semibold flex items-center gap-2"><Banknote className="w-5 h-5 text-indigo-400" />Nueva remesa SEPA</h3>
              <button onClick={() => setShowNueva(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="p-4 space-y-4">
              <div>
                <label className="text-slate-400 text-xs mb-1 block">Fecha de cobro</label>
                <input type="date" value={nuevaForm.fechaCobro}
                  onChange={e => setNuevaForm(f => ({ ...f, fechaCobro: e.target.value }))}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500" />
              </div>
              <div>
                <label className="text-slate-400 text-xs mb-1 block">Cuenta bancaria</label>
                <select value={nuevaForm.cuentaBancariaId}
                  onChange={e => setNuevaForm(f => ({ ...f, cuentaBancariaId: e.target.value }))}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500">
                  <option value="">Seleccionar cuenta...</option>
                  {cuentas.map(c => <option key={c.id} value={c.id}>{c.nombre} {c.iban ? '- ' + c.iban : ''}</option>)}
                </select>
              </div>
              <div>
                <label className="text-slate-400 text-xs mb-1 block">Observaciones (opcional)</label>
                <textarea value={nuevaForm.observaciones}
                  onChange={e => setNuevaForm(f => ({ ...f, observaciones: e.target.value }))}
                  className="w-full bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-indigo-500 h-20 resize-none"
                  placeholder="Notas internas..." />
              </div>
            </div>
            <div className="p-4 border-t border-slate-700 flex justify-end gap-2">
              <button onClick={() => setShowNueva(false)} className="px-4 py-2 text-sm text-slate-400 border border-slate-700 rounded-lg hover:border-slate-600">Cancelar</button>
              <button onClick={crearRemesa} disabled={creando}
                className="flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
                {creando ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}Crear remesa
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
