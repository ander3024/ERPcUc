import { useState, useEffect } from 'react';
import { TrendingUp, RefreshCw, ArrowUpRight, ArrowDownRight, Wallet, AlertTriangle, ChevronDown, ChevronRight, FileText } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);

interface Desglose {
  cobrosPorCliente: { nombre: string; importe: number }[];
  pagosPorProveedor: { nombre: string; importe: number }[];
}

interface MesPrevision {
  periodo: string;
  mes: string;
  cobrosPrevistos: number;
  pagosPrevistos: number;
  contratosRecurrentes: number;
  saldoPrevisto: number;
  desglose: Desglose;
}

interface PrevisionData {
  saldoActual: number;
  prevision: MesPrevision[];
  resumen: {
    totalCobros: number;
    totalPagos: number;
    saldoFinal: number;
    mesesNegativo: number;
  };
}

export default function CashFlowPage() {
  const [data, setData] = useState<PrevisionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [meses, setMeses] = useState(6);
  const [expanded, setExpanded] = useState<string | null>(null);

  const cargar = async (m: number) => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/tesoreria/prevision?meses=${m}`, { headers: hdrs() });
      if (!r.ok) throw new Error('Error al cargar datos');
      setData(await r.json());
    } catch (e: any) {
      toast.error(e.message || 'Error al cargar previsión');
    }
    setLoading(false);
  };

  useEffect(() => { cargar(meses); }, [meses]);

  const prev = data?.prevision || [];
  const maxBar = Math.max(...prev.map(p => Math.max(p.cobrosPrevistos + p.contratosRecurrentes, p.pagosPrevistos)), 1);

  return (
    <div className="flex flex-col h-full p-6 gap-5 overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-emerald-400" />Previsión de Tesorería
          </h1>
          <p className="text-slate-400 text-sm mt-1">Proyección de cobros y pagos futuros</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex bg-slate-800 border border-slate-700 rounded-lg overflow-hidden">
            {[3, 6, 12].map(m => (
              <button key={m} onClick={() => setMeses(m)}
                className={`px-3 py-1.5 text-sm font-medium transition-colors ${meses === m ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>
                {m} meses
              </button>
            ))}
          </div>
          <button onClick={() => cargar(meses)} disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-lg text-sm">
            <RefreshCw className={'w-4 h-4 ' + (loading ? 'animate-spin' : '')} />
          </button>
        </div>
      </div>

      {data?.resumen.mesesNegativo ? (
        <div className="bg-red-900/30 border border-red-500/40 rounded-xl px-5 py-3 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          <span className="text-red-300 text-sm">
            Saldo negativo previsto en {data.resumen.mesesNegativo} {data.resumen.mesesNegativo === 1 ? 'mes' : 'meses'}.
            Revise los cobros pendientes o considere financiación.
          </span>
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-800 border border-blue-500/20 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2"><Wallet className="w-4 h-4" />Saldo bancario actual</div>
              <div className={'text-3xl font-bold ' + ((data?.saldoActual || 0) >= 0 ? 'text-blue-400' : 'text-red-400')}>{fmt(data?.saldoActual || 0)}</div>
            </div>
            <div className="bg-slate-800 border border-green-500/20 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2"><ArrowUpRight className="w-4 h-4 text-green-400" />Cobros previstos</div>
              <div className="text-2xl font-bold text-green-400">{fmt(data?.resumen.totalCobros || 0)}</div>
            </div>
            <div className="bg-slate-800 border border-red-500/20 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2"><ArrowDownRight className="w-4 h-4 text-red-400" />Pagos previstos</div>
              <div className="text-2xl font-bold text-red-400">{fmt(data?.resumen.totalPagos || 0)}</div>
            </div>
            <div className="bg-slate-800 border border-emerald-500/20 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2"><TrendingUp className="w-4 h-4 text-emerald-400" />Saldo final proyectado</div>
              <div className={'text-2xl font-bold ' + ((data?.resumen.saldoFinal || 0) >= 0 ? 'text-emerald-400' : 'text-red-400')}>{fmt(data?.resumen.saldoFinal || 0)}</div>
            </div>
          </div>

          {/* Bar chart (pure CSS) */}
          {prev.length > 0 && (
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
              <h3 className="text-white font-semibold mb-4">Cobros vs Pagos por mes</h3>
              <div className="flex items-end gap-2 h-48">
                {prev.map((p, i) => {
                  const cobH = ((p.cobrosPrevistos + p.contratosRecurrentes) / maxBar) * 100;
                  const pagH = (p.pagosPrevistos / maxBar) * 100;
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1">
                      <div className="w-full flex items-end justify-center gap-1" style={{ height: '160px' }}>
                        <div className="w-5 bg-emerald-500 rounded-t transition-all" style={{ height: `${cobH}%`, minHeight: cobH > 0 ? '4px' : '0' }} title={`Cobros: ${fmt(p.cobrosPrevistos + p.contratosRecurrentes)}`} />
                        <div className="w-5 bg-red-500 rounded-t transition-all" style={{ height: `${pagH}%`, minHeight: pagH > 0 ? '4px' : '0' }} title={`Pagos: ${fmt(p.pagosPrevistos)}`} />
                      </div>
                      <div className={`w-2 h-2 rounded-full ${p.saldoPrevisto >= 0 ? 'bg-blue-400' : 'bg-red-400'}`} />
                      <span className="text-[10px] text-slate-500 text-center leading-tight">{p.mes.split(' ')[0].slice(0, 3)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center gap-6 mt-3 text-xs text-slate-500">
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-emerald-500" />Cobros</span>
                <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-red-500" />Pagos</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-400" />Saldo +</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-400" />Saldo -</span>
              </div>
            </div>
          )}

          {/* Detail table with expandable rows */}
          <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 bg-slate-700/30">
                  <th className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide w-8"></th>
                  <th className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">Mes</th>
                  <th className="text-right text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">Cobros</th>
                  <th className="text-right text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">Recurrentes</th>
                  <th className="text-right text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">Pagos</th>
                  <th className="text-right text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">Neto</th>
                  <th className="text-right text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">Saldo</th>
                </tr>
              </thead>
              <tbody>
                {prev.map((row) => {
                  const neto = row.cobrosPrevistos + row.contratosRecurrentes - row.pagosPrevistos;
                  const isExpanded = expanded === row.periodo;
                  return (
                    <>
                      <tr key={row.periodo}
                        className={`border-b border-slate-700/50 cursor-pointer hover:bg-slate-700/20 ${row.saldoPrevisto < 0 ? 'bg-red-900/10' : ''}`}
                        onClick={() => setExpanded(isExpanded ? null : row.periodo)}>
                        <td className="px-4 py-3 text-slate-500">
                          {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                        </td>
                        <td className="px-4 py-3 text-white font-medium">{row.mes}</td>
                        <td className="px-4 py-3 text-green-400 text-right">{fmt(row.cobrosPrevistos)}</td>
                        <td className="px-4 py-3 text-emerald-300 text-right">{fmt(row.contratosRecurrentes)}</td>
                        <td className="px-4 py-3 text-red-400 text-right">{fmt(row.pagosPrevistos)}</td>
                        <td className={`px-4 py-3 font-semibold text-right ${neto >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fmt(neto)}</td>
                        <td className={`px-4 py-3 font-bold text-right ${row.saldoPrevisto >= 0 ? 'text-blue-400' : 'text-red-400'}`}>
                          {fmt(row.saldoPrevisto)}
                          {row.saldoPrevisto < 0 && <AlertTriangle className="w-3 h-3 text-red-400 inline ml-1" />}
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr key={row.periodo + '-detail'} className="bg-slate-900/50">
                          <td colSpan={7} className="px-6 py-4">
                            <div className="grid grid-cols-2 gap-6">
                              <div>
                                <h4 className="text-xs font-semibold text-green-400 uppercase tracking-wide mb-2 flex items-center gap-1">
                                  <ArrowUpRight className="w-3 h-3" />Top cobros por cliente
                                </h4>
                                {row.desglose.cobrosPorCliente.length > 0 ? (
                                  <div className="space-y-1">
                                    {row.desglose.cobrosPorCliente.map((c, i) => (
                                      <div key={i} className="flex justify-between text-sm">
                                        <span className="text-slate-300 truncate">{c.nombre}</span>
                                        <span className="text-green-400 font-medium shrink-0 ml-2">{fmt(c.importe)}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : <p className="text-slate-600 text-xs">Sin cobros previstos</p>}
                              </div>
                              <div>
                                <h4 className="text-xs font-semibold text-red-400 uppercase tracking-wide mb-2 flex items-center gap-1">
                                  <ArrowDownRight className="w-3 h-3" />Top pagos por proveedor
                                </h4>
                                {row.desglose.pagosPorProveedor.length > 0 ? (
                                  <div className="space-y-1">
                                    {row.desglose.pagosPorProveedor.map((p, i) => (
                                      <div key={i} className="flex justify-between text-sm">
                                        <span className="text-slate-300 truncate">{p.nombre}</span>
                                        <span className="text-red-400 font-medium shrink-0 ml-2">{fmt(p.importe)}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : <p className="text-slate-600 text-xs">Sin pagos previstos</p>}
                              </div>
                            </div>
                            {row.contratosRecurrentes > 0 && (
                              <div className="mt-3 pt-3 border-t border-slate-700">
                                <div className="flex items-center gap-2 text-sm">
                                  <FileText className="w-4 h-4 text-emerald-400" />
                                  <span className="text-slate-400">Ingresos recurrentes (contratos):</span>
                                  <span className="text-emerald-400 font-medium">{fmt(row.contratosRecurrentes)}</span>
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </>
                  );
                })}
              </tbody>
              <tfoot className="border-t-2 border-slate-600">
                <tr>
                  <td className="px-4 py-3" />
                  <td className="px-4 py-3 text-white font-bold">TOTAL</td>
                  <td className="px-4 py-3 text-green-400 font-bold text-right">{fmt(prev.reduce((s, p) => s + p.cobrosPrevistos, 0))}</td>
                  <td className="px-4 py-3 text-emerald-300 font-bold text-right">{fmt(prev.reduce((s, p) => s + p.contratosRecurrentes, 0))}</td>
                  <td className="px-4 py-3 text-red-400 font-bold text-right">{fmt(data?.resumen.totalPagos || 0)}</td>
                  <td className={'px-4 py-3 font-bold text-right ' + ((data?.resumen.totalCobros || 0) - (data?.resumen.totalPagos || 0) >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                    {fmt((data?.resumen.totalCobros || 0) - (data?.resumen.totalPagos || 0))}
                  </td>
                  <td className={'px-4 py-3 font-bold text-right ' + ((data?.resumen.saldoFinal || 0) >= 0 ? 'text-blue-400' : 'text-red-400')}>
                    {fmt(data?.resumen.saldoFinal || 0)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
