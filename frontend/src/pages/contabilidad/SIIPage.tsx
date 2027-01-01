import { useState, useEffect, useCallback } from 'react';
import { Send, RefreshCw, FileText, CheckCircle, XCircle, Clock, AlertTriangle, Download, ChevronDown, Loader2, Eye } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

interface Estado { pendientes: number; enviadas: number; aceptadas: number; rechazadas: number; conErrores: number; }
interface Factura { id: string; numeroCompleto: string; fecha: string; total: number; baseImponible: number; totalIva: number; nombreCliente: string; cifNif: string; estado: string; }
interface Envio { id: string; tipo: string; estado: string; csvRespuesta?: string; errorDescripcion?: string; fechaEnvio?: string; createdAt: string; factura: { id: string; numeroCompleto: string; fecha: string; total: number; nombreCliente: string; cifNif: string; }; }

export default function SIIPage() {
  const [tab, setTab] = useState<'pendientes' | 'historial'>('pendientes');
  const [estado, setEstado] = useState<Estado>({ pendientes: 0, enviadas: 0, aceptadas: 0, rechazadas: 0, conErrores: 0 });
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [envios, setEnvios] = useState<Envio[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [filtroEstado, setFiltroEstado] = useState('TODOS');
  const [xmlView, setXmlView] = useState<string | null>(null);

  const fetchEstado = useCallback(async () => {
    try {
      const r = await fetch(API + '/sii/estado', { headers: hdrs() });
      setEstado(await r.json());
    } catch {}
  }, []);

  const fetchPendientes = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(API + '/sii/pendientes', { headers: hdrs() });
      const d = await r.json();
      setFacturas(d.facturas || []);
    } catch {} finally { setLoading(false); }
  }, []);

  const fetchHistorial = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(API + `/sii/historial?estado=${filtroEstado}`, { headers: hdrs() });
      const d = await r.json();
      setEnvios(d.envios || []);
    } catch {} finally { setLoading(false); }
  }, [filtroEstado]);

  useEffect(() => { fetchEstado(); }, [fetchEstado]);
  useEffect(() => { if (tab === 'pendientes') fetchPendientes(); else fetchHistorial(); }, [tab, fetchPendientes, fetchHistorial]);

  const toggleAll = () => {
    if (selected.size === facturas.length) setSelected(new Set());
    else setSelected(new Set(facturas.map(f => f.id)));
  };

  const toggle = (id: string) => {
    const s = new Set(selected);
    s.has(id) ? s.delete(id) : s.add(id);
    setSelected(s);
  };

  const enviar = async () => {
    if (!selected.size) return toast.error('Selecciona facturas');
    setSending(true);
    try {
      const r = await fetch(API + '/sii/enviar', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ facturaIds: Array.from(selected) }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      toast.success(`${d.enviadas} facturas enviadas al SII`);
      if (d.errores?.length) toast.error(`${d.errores.length} con errores`);
      setSelected(new Set());
      fetchEstado();
      fetchPendientes();
    } catch (e: any) { toast.error(e.message); }
    finally { setSending(false); }
  };

  const reenviar = async (id: string) => {
    try {
      const r = await fetch(API + `/sii/reenviar/${id}`, { method: 'POST', headers: hdrs() });
      if (!r.ok) throw new Error('Error al reenviar');
      toast.success('Reenviada');
      fetchHistorial();
      fetchEstado();
    } catch (e: any) { toast.error(e.message); }
  };

  const exportCSV = () => {
    const rows = envios.map(e => [
      e.factura.numeroCompleto, e.factura.nombreCliente, e.factura.cifNif,
      e.factura.total, e.tipo, e.estado, e.csvRespuesta || '',
      e.errorDescripcion || '', e.fechaEnvio || '',
    ]);
    const csv = 'Factura,Cliente,CIF,Total,Tipo,Estado,CSV,Error,Fecha\n' +
      rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sii_historial_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const kpis = [
    { label: 'Pendientes', value: estado.pendientes, icon: Clock, color: 'text-amber-400', bg: 'bg-amber-500/10' },
    { label: 'Enviadas', value: estado.enviadas, icon: Send, color: 'text-blue-400', bg: 'bg-blue-500/10' },
    { label: 'Aceptadas', value: estado.aceptadas, icon: CheckCircle, color: 'text-green-400', bg: 'bg-green-500/10' },
    { label: 'Rechazadas', value: estado.rechazadas, icon: XCircle, color: 'text-red-400', bg: 'bg-red-500/10' },
    { label: 'Con errores', value: estado.conErrores, icon: AlertTriangle, color: 'text-orange-400', bg: 'bg-orange-500/10' },
  ];

  const estadoBadge = (e: string) => {
    const map: Record<string, string> = {
      PENDIENTE: 'bg-amber-500/20 text-amber-400',
      ENVIADA: 'bg-blue-500/20 text-blue-400',
      ACEPTADA: 'bg-green-500/20 text-green-400',
      RECHAZADA: 'bg-red-500/20 text-red-400',
      CON_ERRORES: 'bg-orange-500/20 text-orange-400',
    };
    return map[e] || 'bg-slate-500/20 text-slate-400';
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">SII - Suministro Inmediato de Información</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Comunicación automática de facturas a la AEAT</p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {kpis.map(k => (
          <div key={k.label} className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-lg ${k.bg} flex items-center justify-center`}>
                <k.icon size={18} className={k.color} />
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">{k.value}</p>
                <p className="text-xs text-slate-500">{k.label}</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        {(['pendientes', 'historial'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === t ? 'border-blue-500 text-blue-500' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}>
            {t === 'pendientes' ? 'Facturas pendientes' : 'Historial envíos'}
          </button>
        ))}
      </div>

      {tab === 'pendientes' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-sm text-slate-500">{facturas.length} facturas pendientes de envío</span>
            <button onClick={enviar} disabled={sending || !selected.size}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors">
              {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              Enviar seleccionadas ({selected.size})
            </button>
          </div>
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-blue-400 animate-spin" /></div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="p-3 text-left w-10">
                    <input type="checkbox" checked={selected.size === facturas.length && facturas.length > 0}
                      onChange={toggleAll} className="rounded border-slate-300 dark:border-slate-600" />
                  </th>
                  <th className="p-3 text-left text-slate-500 font-medium">Factura</th>
                  <th className="p-3 text-left text-slate-500 font-medium">Cliente</th>
                  <th className="p-3 text-left text-slate-500 font-medium">CIF/NIF</th>
                  <th className="p-3 text-left text-slate-500 font-medium">Fecha</th>
                  <th className="p-3 text-right text-slate-500 font-medium">Base</th>
                  <th className="p-3 text-right text-slate-500 font-medium">IVA</th>
                  <th className="p-3 text-right text-slate-500 font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {facturas.map(f => (
                  <tr key={f.id} className="border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3">
                      <input type="checkbox" checked={selected.has(f.id)} onChange={() => toggle(f.id)}
                        className="rounded border-slate-300 dark:border-slate-600" />
                    </td>
                    <td className="p-3 font-medium text-slate-900 dark:text-white">{f.numeroCompleto}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-400 max-w-[200px] truncate">{f.nombreCliente}</td>
                    <td className="p-3 text-slate-500 font-mono text-xs">{f.cifNif}</td>
                    <td className="p-3 text-slate-500">{new Date(f.fecha).toLocaleDateString('es-ES')}</td>
                    <td className="p-3 text-right font-mono text-slate-700 dark:text-slate-300">{f.baseImponible?.toFixed(2)}</td>
                    <td className="p-3 text-right font-mono text-slate-500">{f.totalIva?.toFixed(2)}</td>
                    <td className="p-3 text-right font-mono font-medium text-slate-900 dark:text-white">{f.total?.toFixed(2)} €</td>
                  </tr>
                ))}
                {!facturas.length && (
                  <tr><td colSpan={8} className="p-8 text-center text-slate-500">Todas las facturas han sido enviadas al SII</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'historial' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}
                className="bg-slate-100 dark:bg-slate-800 border-0 rounded-lg text-sm py-1.5 px-3 text-slate-700 dark:text-slate-300">
                <option value="TODOS">Todos los estados</option>
                <option value="ACEPTADA">Aceptadas</option>
                <option value="RECHAZADA">Rechazadas</option>
                <option value="CON_ERRORES">Con errores</option>
                <option value="ENVIADA">Enviadas</option>
                <option value="PENDIENTE">Pendientes</option>
              </select>
            </div>
            <button onClick={exportCSV}
              className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-sm transition-colors text-slate-600 dark:text-slate-400">
              <Download size={14} /> Exportar CSV
            </button>
          </div>
          {loading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-blue-400 animate-spin" /></div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800">
                  <th className="p-3 text-left text-slate-500 font-medium">Factura</th>
                  <th className="p-3 text-left text-slate-500 font-medium">Cliente</th>
                  <th className="p-3 text-left text-slate-500 font-medium">Estado</th>
                  <th className="p-3 text-left text-slate-500 font-medium">CSV</th>
                  <th className="p-3 text-left text-slate-500 font-medium">Error</th>
                  <th className="p-3 text-left text-slate-500 font-medium">Fecha envío</th>
                  <th className="p-3 text-right text-slate-500 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {envios.map(e => (
                  <tr key={e.id} className="border-b border-slate-50 dark:border-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="p-3 font-medium text-slate-900 dark:text-white">{e.factura.numeroCompleto}</td>
                    <td className="p-3 text-slate-600 dark:text-slate-400 max-w-[180px] truncate">{e.factura.nombreCliente}</td>
                    <td className="p-3">
                      <span className={`text-xs px-2 py-1 rounded-full font-medium ${estadoBadge(e.estado)}`}>{e.estado}</span>
                    </td>
                    <td className="p-3 font-mono text-xs text-slate-500">{e.csvRespuesta || '—'}</td>
                    <td className="p-3 text-xs text-red-400 max-w-[200px] truncate">{e.errorDescripcion || '—'}</td>
                    <td className="p-3 text-slate-500">{e.fechaEnvio ? new Date(e.fechaEnvio).toLocaleString('es-ES') : '—'}</td>
                    <td className="p-3 text-right">
                      <div className="flex items-center gap-1 justify-end">
                        {(e.estado === 'RECHAZADA' || e.estado === 'CON_ERRORES') && (
                          <button onClick={() => reenviar(e.id)} className="p-1.5 text-blue-400 hover:bg-blue-500/10 rounded-lg" title="Reenviar">
                            <RefreshCw size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!envios.length && (
                  <tr><td colSpan={7} className="p-8 text-center text-slate-500">No hay envíos registrados</td></tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
