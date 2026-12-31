import { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import { AlertTriangle, Mail, Phone, ChevronDown, ChevronRight, Search, RefreshCw } from 'lucide-react';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);

interface Vencimiento { id: string; fechaVencimiento: string; importe: number; importePagado: number; estado: string; diasVencido: number; }
interface FacturaImpagada { id: string; numero: string; fecha: string; total: number; pendiente: number; diasVencido: number; vencimientos: Vencimiento[]; }
interface ClienteImpagado {
  id: string; nombre: string; cifNif: string; email: string; telefono: string;
  totalPendiente: number; facturasPendientes: number; diasMaxVencido: number;
  riesgoVivo: number; ultimoPago: string | null; facturas: FacturaImpagada[];
}
interface Aging { total: number; count: number; }
interface ImpagadosData {
  resumen: { totalPendiente: number; totalClientes: number; aging: Record<string, Aging>; mediaDiasCobro: number };
  clientes: ClienteImpagado[];
}

const agingColor = (dias: number) => {
  if (dias <= 30) return 'text-emerald-400';
  if (dias <= 60) return 'text-yellow-400';
  if (dias <= 90) return 'text-orange-400';
  return 'text-red-400';
};
const agingBg = (dias: number) => {
  if (dias <= 30) return 'bg-emerald-500';
  if (dias <= 60) return 'bg-yellow-500';
  if (dias <= 90) return 'bg-orange-500';
  return 'bg-red-500';
};
const agingRowBg = (dias: number) => {
  if (dias <= 30) return '';
  if (dias <= 60) return 'bg-yellow-900/10';
  return 'bg-red-900/15';
};

export default function ImpagadosPage() {
  const [data, setData] = useState<ImpagadosData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [agingFilter, setAgingFilter] = useState('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [sendingReminder, setSendingReminder] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const { data: d } = await api.get('/informes/impagados');
      setData(d);
    } catch { toast.error('Error cargando impagados'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const toggleExpand = (id: string) => setExpanded(prev => ({ ...prev, [id]: !prev[id] }));

  const enviarRecordatorio = async (facturaId: string) => {
    setSendingReminder(facturaId);
    try {
      const { data: r } = await api.post(`/informes/impagados/${facturaId}/recordatorio`);
      toast.success(r.message || 'Recordatorio enviado');
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error enviando recordatorio');
    } finally { setSendingReminder(null); }
  };

  const filteredClientes = data?.clientes.filter(c => {
    if (search && !c.nombre.toLowerCase().includes(search.toLowerCase()) && !c.cifNif?.toLowerCase().includes(search.toLowerCase())) return false;
    if (agingFilter === '0-30') return c.diasMaxVencido <= 30;
    if (agingFilter === '31-60') return c.diasMaxVencido > 30 && c.diasMaxVencido <= 60;
    if (agingFilter === '61-90') return c.diasMaxVencido > 60 && c.diasMaxVencido <= 90;
    if (agingFilter === '90+') return c.diasMaxVencido > 90;
    return true;
  }) || [];

  if (loading) return <div className="p-8 text-slate-400">Cargando impagados...</div>;
  if (!data) return <div className="p-8 text-red-400">Error cargando datos</div>;

  const { resumen } = data;
  const agingTotal = resumen.aging['0-30'].total + resumen.aging['31-60'].total + resumen.aging['61-90'].total + resumen.aging['90+'].total;

  return (
    <div className="p-6 space-y-6 max-w-[1400px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <AlertTriangle className="w-6 h-6 text-red-400" /> Panel de Impagados
          </h1>
          <p className="text-slate-400 text-sm mt-1">Gestion de cobros pendientes y morosidad</p>
        </div>
        <button onClick={fetchData} className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
          <RefreshCw className="w-4 h-4" /> Actualizar
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <p className="text-slate-400 text-xs uppercase tracking-wide">Total pendiente</p>
          <p className="text-3xl font-bold text-red-400 mt-1">{fmt(resumen.totalPendiente)}</p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <p className="text-slate-400 text-xs uppercase tracking-wide">Clientes con deuda</p>
          <p className="text-3xl font-bold text-white mt-1">{resumen.totalClientes}</p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <p className="text-slate-400 text-xs uppercase tracking-wide">DSO (dias medio cobro)</p>
          <p className="text-3xl font-bold text-yellow-400 mt-1">{resumen.mediaDiasCobro} <span className="text-lg text-slate-500">dias</span></p>
        </div>
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <p className="text-slate-400 text-xs uppercase tracking-wide mb-3">Aging</p>
          <div className="flex h-5 rounded-full overflow-hidden bg-slate-700">
            {(['0-30', '31-60', '61-90', '90+'] as const).map(range => {
              const pct = agingTotal > 0 ? (resumen.aging[range].total / agingTotal) * 100 : 0;
              if (pct <= 0) return null;
              const colors: Record<string, string> = { '0-30': 'bg-emerald-500', '31-60': 'bg-yellow-500', '61-90': 'bg-orange-500', '90+': 'bg-red-500' };
              return <div key={range} className={`${colors[range]} transition-all`} style={{ width: `${pct}%` }} title={`${range}d: ${fmt(resumen.aging[range].total)} (${resumen.aging[range].count})`} />;
            })}
          </div>
          <div className="flex justify-between mt-2 text-[10px] text-slate-500">
            <span className="text-emerald-400">0-30d</span>
            <span className="text-yellow-400">31-60d</span>
            <span className="text-orange-400">61-90d</span>
            <span className="text-red-400">90+d</span>
          </div>
        </div>
      </div>

      {/* Aging detail cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {(['0-30', '31-60', '61-90', '90+'] as const).map(range => {
          const a = resumen.aging[range];
          const colors: Record<string, string> = { '0-30': 'border-emerald-800 bg-emerald-900/20', '31-60': 'border-yellow-800 bg-yellow-900/20', '61-90': 'border-orange-800 bg-orange-900/20', '90+': 'border-red-800 bg-red-900/20' };
          const textColors: Record<string, string> = { '0-30': 'text-emerald-400', '31-60': 'text-yellow-400', '61-90': 'text-orange-400', '90+': 'text-red-400' };
          return (
            <button key={range} onClick={() => setAgingFilter(agingFilter === range ? 'all' : range)}
              className={`border rounded-lg p-3 text-left transition-all ${agingFilter === range ? 'ring-2 ring-indigo-500 ' : ''}${colors[range]}`}>
              <p className="text-slate-400 text-xs">{range} dias ({a.count})</p>
              <p className={`text-lg font-bold ${textColors[range]}`}>{fmt(a.total)}</p>
            </button>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input type="text" placeholder="Buscar cliente..." value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm focus:outline-none focus:border-indigo-500" />
        </div>
        {agingFilter !== 'all' && (
          <button onClick={() => setAgingFilter('all')} className="text-xs text-slate-400 hover:text-white px-3 py-1.5 bg-slate-700 rounded-lg">
            Limpiar filtro
          </button>
        )}
        <span className="text-slate-500 text-sm">{filteredClientes.length} clientes</span>
      </div>

      {/* Clients table */}
      <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-slate-700 text-slate-400 text-xs uppercase">
              <th className="text-left px-4 py-3 w-8"></th>
              <th className="text-left px-4 py-3">Cliente</th>
              <th className="text-left px-4 py-3">CIF</th>
              <th className="text-right px-4 py-3">Pendiente</th>
              <th className="text-center px-4 py-3">Facturas</th>
              <th className="text-center px-4 py-3">Max dias</th>
              <th className="text-center px-4 py-3">Ultimo pago</th>
              <th className="text-center px-4 py-3">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filteredClientes.map(c => (
              <ClienteRow key={c.id} cliente={c} expanded={!!expanded[c.id]} onToggle={() => toggleExpand(c.id)}
                onReminder={enviarRecordatorio} sendingReminder={sendingReminder} />
            ))}
            {filteredClientes.length === 0 && (
              <tr><td colSpan={8} className="text-center py-8 text-slate-500">No hay impagados{search ? ' con ese filtro' : ''}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ClienteRow({ cliente: c, expanded, onToggle, onReminder, sendingReminder }: {
  cliente: ClienteImpagado; expanded: boolean; onToggle: () => void;
  onReminder: (fId: string) => void; sendingReminder: string | null;
}) {
  return (
    <>
      <tr className={`border-b border-slate-700/50 hover:bg-slate-700/30 cursor-pointer ${agingRowBg(c.diasMaxVencido)}`} onClick={onToggle}>
        <td className="px-4 py-3 text-slate-400">{expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}</td>
        <td className="px-4 py-3 text-white font-medium">{c.nombre}</td>
        <td className="px-4 py-3 text-slate-400">{c.cifNif}</td>
        <td className="px-4 py-3 text-right font-bold text-red-400">{fmt(c.totalPendiente)}</td>
        <td className="px-4 py-3 text-center text-slate-300">{c.facturasPendientes}</td>
        <td className={`px-4 py-3 text-center font-bold ${agingColor(c.diasMaxVencido)}`}>{c.diasMaxVencido}d</td>
        <td className="px-4 py-3 text-center text-slate-400">{c.ultimoPago || '-'}</td>
        <td className="px-4 py-3 text-center" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-center gap-1">
            {c.telefono && (
              <a href={`tel:${c.telefono}`} className="p-1.5 hover:bg-slate-600 rounded-lg text-slate-400 hover:text-blue-400" title={c.telefono}>
                <Phone className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
        </td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={8} className="bg-slate-900/50 px-4 py-3">
            <div className="space-y-2">
              {c.facturas.map(f => (
                <div key={f.id} className="bg-slate-800 rounded-lg p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-4">
                      <span className="text-white font-mono font-medium">{f.numero}</span>
                      <span className="text-slate-400 text-xs">{f.fecha}</span>
                      <span className="text-slate-300">Total: {fmt(f.total)}</span>
                      <span className="text-red-400 font-bold">Pdte: {fmt(f.pendiente)}</span>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded ${agingBg(f.diasVencido)} text-white`}>{f.diasVencido}d</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {c.email && (
                        <button onClick={() => onReminder(f.id)} disabled={sendingReminder === f.id}
                          className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-600 text-white text-xs rounded-lg">
                          <Mail className="w-3 h-3" /> {sendingReminder === f.id ? 'Enviando...' : 'Recordatorio'}
                        </button>
                      )}
                      <a href={`/ventas/facturas?id=${f.id}`} className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-xs rounded-lg">
                        Ver factura
                      </a>
                    </div>
                  </div>
                  {f.vencimientos.length > 0 && (
                    <div className="mt-2 ml-4">
                      <table className="w-full text-xs">
                        <thead><tr className="text-slate-500"><th className="text-left py-1">Vencimiento</th><th className="text-right py-1">Importe</th><th className="text-right py-1">Pagado</th><th className="text-center py-1">Estado</th><th className="text-center py-1">Dias</th></tr></thead>
                        <tbody>
                          {f.vencimientos.map(v => (
                            <tr key={v.id} className="text-slate-300">
                              <td className="py-1">{v.fechaVencimiento}</td>
                              <td className="text-right py-1">{fmt(v.importe)}</td>
                              <td className="text-right py-1">{fmt(v.importePagado)}</td>
                              <td className="text-center py-1">
                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                  v.estado === 'PAGADO' ? 'bg-emerald-900/50 text-emerald-400' :
                                  v.estado === 'VENCIDO' ? 'bg-red-900/50 text-red-400' :
                                  'bg-yellow-900/50 text-yellow-400'
                                }`}>{v.estado}</span>
                              </td>
                              <td className={`text-center py-1 font-bold ${agingColor(v.diasVencido)}`}>{v.diasVencido}d</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
