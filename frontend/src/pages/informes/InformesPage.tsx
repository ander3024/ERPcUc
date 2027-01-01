import { useState, useEffect, useMemo, useCallback, Component, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  BarChart3, TrendingUp, Download, Calendar, AlertTriangle, Euro, Package,
  Users, ShoppingCart, Clock, Wallet, FileText, BookOpen, PieChart, ArrowUpDown
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  LineChart, Line, ComposedChart, PieChart as RPieChart, Pie, Cell
} from 'recharts';
import { api } from '../../services/api';

// ============================================
// Error Boundary
// ============================================
class InformesErrorBoundary extends Component<{ children: ReactNode }, { hasError: boolean; error: string }> {
  state = { hasError: false, error: '' };
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="p-12 text-center">
          <AlertTriangle className="w-12 h-12 mx-auto mb-3 text-red-400 opacity-60" />
          <p className="text-white font-semibold mb-1">Error al renderizar el informe</p>
          <p className="text-slate-500 text-sm mb-4">{this.state.error}</p>
          <button onClick={() => this.setState({ hasError: false, error: '' })}
            className="text-indigo-400 hover:text-indigo-300 text-sm underline">Reintentar</button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ============================================
// Helpers
// ============================================
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtPct = (n: number) => `${(n || 0).toFixed(1)}%`;
const fmtNum = (n: number) => new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }).format(n || 0);

const COLORS = ['#6366f1', '#22d3ee', '#f59e0b', '#ef4444', '#10b981', '#f97316', '#8b5cf6', '#ec4899', '#14b8a6', '#a3e635'];
const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

const downloadCSV = (data: string, filename: string) => {
  const blob = new Blob(['﻿' + data], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
};

const getPresetDates = (preset: string) => {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  switch (preset) {
    case 'este-mes': return { desde: new Date(y, m, 1), hasta: new Date(y, m + 1, 0) };
    case 'mes-anterior': return { desde: new Date(y, m - 1, 1), hasta: new Date(y, m, 0) };
    case 'este-trimestre': {
      const q = Math.floor(m / 3) * 3;
      return { desde: new Date(y, q, 1), hasta: new Date(y, q + 3, 0) };
    }
    case 'este-ano': return { desde: new Date(y, 0, 1), hasta: new Date(y, 11, 31) };
    case 'ano-anterior': return { desde: new Date(y - 1, 0, 1), hasta: new Date(y - 1, 11, 31) };
    default: return { desde: new Date(y, 0, 1), hasta: new Date(y, 11, 31) };
  }
};

const toInputDate = (d: Date) => d.toISOString().slice(0, 10);

// ============================================
// Common components
// ============================================
function StatCard({ label, value, icon: Icon, color = 'text-white' }: { label: string; value: string; icon?: any; color?: string }) {
  return (
    <div className="bg-slate-800/60 rounded-xl p-4 border border-slate-700/50">
      <div className="flex items-center gap-2 mb-1">
        {Icon && <Icon className="w-4 h-4 text-slate-500" />}
        <span className="text-slate-400 text-xs">{label}</span>
      </div>
      <div className={`text-lg font-bold ${color}`}>{value}</div>
    </div>
  );
}

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center p-12">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-400" />
    </div>
  );
}

function DateRangeBar({ desde, hasta, onDesde, onHasta, onPreset, children }: {
  desde: string; hasta: string; onDesde: (v: string) => void; onHasta: (v: string) => void;
  onPreset: (p: string) => void; children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 mb-4">
      <div className="flex items-center gap-2">
        <Calendar className="w-4 h-4 text-slate-400" />
        <input type="date" value={desde} onChange={e => onDesde(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent" />
        <span className="text-slate-500">-</span>
        <input type="date" value={hasta} onChange={e => onHasta(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:ring-2 focus:ring-indigo-500 focus:border-transparent" />
      </div>
      <div className="flex gap-1.5 flex-wrap">
        {[
          { key: 'este-mes', label: 'Este mes' },
          { key: 'mes-anterior', label: 'Mes anterior' },
          { key: 'este-trimestre', label: 'Trimestre' },
          { key: 'este-ano', label: 'Este ano' },
          { key: 'ano-anterior', label: 'Ano anterior' },
        ].map(p => (
          <button key={p.key} onClick={() => onPreset(p.key)}
            className="px-2.5 py-1 text-xs rounded-md bg-slate-700/50 text-slate-300 hover:bg-indigo-600/30 hover:text-indigo-300 transition-colors">
            {p.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}

const customTooltipStyle = {
  backgroundColor: '#1e293b',
  border: '1px solid #334155',
  borderRadius: '8px',
  color: '#e2e8f0',
  fontSize: '12px',
};

// ============================================
// TAB: Cuenta de Resultados (P&L)
// ============================================
function CuentaResultadosTab() {
  const [desde, setDesde] = useState(toInputDate(new Date(new Date().getFullYear(), 0, 1)));
  const [hasta, setHasta] = useState(toInputDate(new Date()));
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/informes/cuenta-resultados', { params: { desde, hasta } });
      setData(r.data);
    } catch { setData(null); }
    setLoading(false);
  }, [desde, hasta]);

  useEffect(() => { cargar(); }, [cargar]);

  const onPreset = (p: string) => {
    const { desde: d, hasta: h } = getPresetDates(p);
    setDesde(toInputDate(d)); setHasta(toInputDate(h));
  };

  const exportCSV = () => {
    if (!data?.meses) return;
    const rows = ['Mes;Ingresos;Gastos;Beneficio;Margen %'];
    data.meses.forEach((m: any) => rows.push(`${m.mes};${m.ingresos.toFixed(2)};${m.gastos.toFixed(2)};${m.beneficio.toFixed(2)};${m.margen.toFixed(1)}`));
    downloadCSV(rows.join('\n'), 'cuenta-resultados.csv');
  };

  const chartData = useMemo(() => {
    if (!data?.meses) return [];
    return data.meses.map((m: any) => {
      const parts = m.mes.split('-');
      return { name: `${MESES[parseInt(parts[1]) - 1]} ${parts[0].slice(2)}`, ingresos: m.ingresos, gastos: m.gastos, beneficio: m.beneficio, margen: m.margen };
    });
  }, [data]);

  return (
    <div>
      <DateRangeBar desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta} onPreset={onPreset}>
        <button onClick={exportCSV} className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 transition-colors">
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
      </DateRangeBar>

      {loading ? <LoadingSpinner /> : data ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            <StatCard label="Total Ingresos" value={fmt(data.resumen.totalIngresos)} icon={TrendingUp} color="text-emerald-400" />
            <StatCard label="Total Gastos" value={fmt(data.resumen.totalGastos)} icon={Wallet} color="text-red-400" />
            <StatCard label="Beneficio Bruto" value={fmt(data.resumen.beneficioBruto)} icon={Euro}
              color={data.resumen.beneficioBruto >= 0 ? 'text-emerald-400' : 'text-red-400'} />
            <StatCard label="Margen" value={fmtPct(data.resumen.margen)} icon={BarChart3}
              color={data.resumen.margen >= 0 ? 'text-indigo-400' : 'text-red-400'} />
          </div>

          <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4 mb-6">
            <h3 className="text-sm font-medium text-slate-300 mb-3">Ingresos vs Gastos</h3>
            <ResponsiveContainer width="100%" height={350}>
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis yAxisId="left" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `${v.toFixed(0)}%`} />
                <Tooltip contentStyle={customTooltipStyle} formatter={(v: number, name: string) => name === 'margen' ? `${v.toFixed(1)}%` : fmt(v)} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }} />
                <Bar yAxisId="left" dataKey="ingresos" name="Ingresos" fill="#22c55e" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="left" dataKey="gastos" name="Gastos" fill="#ef4444" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="margen" name="Margen %" stroke="#6366f1" strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700/50">
                  <th className="text-left p-3 text-slate-400 font-medium">Mes</th>
                  <th className="text-right p-3 text-slate-400 font-medium">Ingresos</th>
                  <th className="text-right p-3 text-slate-400 font-medium">Gastos</th>
                  <th className="text-right p-3 text-slate-400 font-medium">Beneficio</th>
                  <th className="text-right p-3 text-slate-400 font-medium">Margen</th>
                </tr>
              </thead>
              <tbody>
                {data.meses.map((m: any) => (
                  <tr key={m.mes} className="border-b border-slate-800/50 hover:bg-slate-700/20">
                    <td className="p-3 text-white">{m.mes}</td>
                    <td className="p-3 text-right text-emerald-400">{fmt(m.ingresos)}</td>
                    <td className="p-3 text-right text-red-400">{fmt(m.gastos)}</td>
                    <td className={`p-3 text-right ${m.beneficio >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fmt(m.beneficio)}</td>
                    <td className={`p-3 text-right ${m.margen >= 0 ? 'text-indigo-400' : 'text-red-400'}`}>{fmtPct(m.margen)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-600 font-semibold">
                  <td className="p-3 text-white">TOTAL</td>
                  <td className="p-3 text-right text-emerald-400">{fmt(data.resumen.totalIngresos)}</td>
                  <td className="p-3 text-right text-red-400">{fmt(data.resumen.totalGastos)}</td>
                  <td className={`p-3 text-right ${data.resumen.beneficioBruto >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>{fmt(data.resumen.beneficioBruto)}</td>
                  <td className={`p-3 text-right ${data.resumen.margen >= 0 ? 'text-indigo-400' : 'text-red-400'}`}>{fmtPct(data.resumen.margen)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      ) : <p className="text-slate-500 text-center py-8">No hay datos disponibles</p>}
    </div>
  );
}

// ============================================
// TAB: Ventas por Periodo
// ============================================
function VentasPeriodoTab() {
  const [desde, setDesde] = useState(toInputDate(new Date(new Date().getFullYear(), 0, 1)));
  const [hasta, setHasta] = useState(toInputDate(new Date()));
  const [agrupar, setAgrupar] = useState('mes');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/informes/ventas-periodo', { params: { desde, hasta, agrupar } });
      setData(r.data);
    } catch { setData(null); }
    setLoading(false);
  }, [desde, hasta, agrupar]);

  useEffect(() => { cargar(); }, [cargar]);

  const onPreset = (p: string) => {
    const { desde: d, hasta: h } = getPresetDates(p);
    setDesde(toInputDate(d)); setHasta(toInputDate(h));
  };

  const exportCSV = () => {
    if (!data?.periodos) return;
    const rows = ['Periodo;Facturas;Total;Promedio'];
    data.periodos.forEach((p: any) => rows.push(`${p.periodo};${p.cantidad};${p.total.toFixed(2)};${p.promedio.toFixed(2)}`));
    downloadCSV(rows.join('\n'), 'ventas-periodo.csv');
  };

  const chartData = useMemo(() => {
    if (!data?.periodos) return [];
    return data.periodos.map((p: any) => {
      let label = p.periodo;
      if (agrupar === 'mes') {
        const parts = p.periodo.split('-');
        label = `${MESES[parseInt(parts[1]) - 1]} ${parts[0].slice(2)}`;
      }
      return { name: label, total: p.total, cantidad: p.cantidad, promedio: p.promedio };
    });
  }, [data, agrupar]);

  return (
    <div>
      <DateRangeBar desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta} onPreset={onPreset}>
        <select value={agrupar} onChange={e => setAgrupar(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:ring-2 focus:ring-indigo-500">
          <option value="mes">Por mes</option>
          <option value="semana">Por semana</option>
          <option value="dia">Por dia</option>
        </select>
        <button onClick={exportCSV} className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 transition-colors">
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
      </DateRangeBar>

      {loading ? <LoadingSpinner /> : data ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
            <StatCard label="Total Ventas" value={fmt(data.resumen.totalVentas)} icon={Euro} color="text-emerald-400" />
            <StatCard label="Facturas" value={fmtNum(data.resumen.totalFacturas)} icon={FileText} color="text-indigo-400" />
            <StatCard label="Promedio / Factura" value={fmt(data.resumen.promedioFactura)} icon={TrendingUp} color="text-cyan-400" />
          </div>

          <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4 mb-6">
            <h3 className="text-sm font-medium text-slate-300 mb-3">Ventas por {agrupar}</h3>
            <ResponsiveContainer width="100%" height={350}>
              <ComposedChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} angle={agrupar === 'dia' ? -45 : 0} textAnchor={agrupar === 'dia' ? 'end' : 'middle'} height={agrupar === 'dia' ? 60 : 30} />
                <YAxis yAxisId="left" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={customTooltipStyle} formatter={(v: number, name: string) => name === 'Facturas' ? v : fmt(v)} />
                <Legend wrapperStyle={{ fontSize: '12px', color: '#94a3b8' }} />
                <Bar yAxisId="left" dataKey="total" name="Total" fill="#6366f1" radius={[4, 4, 0, 0]} />
                <Line yAxisId="right" type="monotone" dataKey="cantidad" name="Facturas" stroke="#22d3ee" strokeWidth={2} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700/50">
                  <th className="text-left p-3 text-slate-400 font-medium">Periodo</th>
                  <th className="text-right p-3 text-slate-400 font-medium">Facturas</th>
                  <th className="text-right p-3 text-slate-400 font-medium">Total</th>
                  <th className="text-right p-3 text-slate-400 font-medium">Promedio</th>
                </tr>
              </thead>
              <tbody>
                {data.periodos.map((p: any) => (
                  <tr key={p.periodo} className="border-b border-slate-800/50 hover:bg-slate-700/20">
                    <td className="p-3 text-white">{p.periodo}</td>
                    <td className="p-3 text-right text-slate-300">{p.cantidad}</td>
                    <td className="p-3 text-right text-emerald-400">{fmt(p.total)}</td>
                    <td className="p-3 text-right text-indigo-400">{fmt(p.promedio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : <p className="text-slate-500 text-center py-8">No hay datos disponibles</p>}
    </div>
  );
}

// ============================================
// TAB: Aging (Antiguedad de Deuda)
// ============================================
function AgingTab() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/informes/aging');
      setData(r.data);
    } catch { setData(null); }
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const exportCSV = () => {
    if (!data?.brackets) return;
    const rows = ['Tramo;Total;Porcentaje'];
    data.brackets.forEach((b: any) => rows.push(`${b.label};${b.total.toFixed(2)};${b.porcentaje.toFixed(1)}`));
    downloadCSV(rows.join('\n'), 'aging-deuda.csv');
  };

  const chartData = useMemo(() => {
    if (!data?.brackets) return [];
    return data.brackets.map((b: any) => ({ name: b.label, total: b.total, porcentaje: b.porcentaje }));
  }, [data]);

  const barColors = ['#22c55e', '#f59e0b', '#f97316', '#ef4444'];

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-slate-400 text-sm">Deuda pendiente clasificada por antiguedad a fecha de hoy</p>
        <button onClick={exportCSV} className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 transition-colors">
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
      </div>

      {loading ? <LoadingSpinner /> : data ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
            <StatCard label="Total Pendiente" value={fmt(data.totalPendiente)} icon={AlertTriangle} color="text-amber-400" />
            {data.brackets.map((b: any, i: number) => (
              <StatCard key={b.label} label={b.label} value={fmt(b.total)} color={['text-emerald-400', 'text-amber-400', 'text-orange-400', 'text-red-400'][i]} />
            ))}
          </div>

          <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4 mb-6">
            <h3 className="text-sm font-medium text-slate-300 mb-3">Distribucion por antiguedad</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={chartData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                <YAxis type="category" dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} width={100} />
                <Tooltip contentStyle={customTooltipStyle} formatter={(v: number) => fmt(v)} />
                <Bar dataKey="total" name="Pendiente" radius={[0, 4, 4, 0]}>
                  {chartData.map((_: any, i: number) => <Cell key={i} fill={barColors[i]} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {data.brackets.map((b: any, i: number) => (
            b.clientes.length > 0 && (
              <div key={b.label} className="bg-slate-800/40 rounded-xl border border-slate-700/50 overflow-hidden mb-4">
                <div className="p-3 border-b border-slate-700/50 flex items-center justify-between">
                  <h4 className="text-sm font-medium text-slate-300">{b.label}</h4>
                  <span className={`text-sm font-semibold ${['text-emerald-400', 'text-amber-400', 'text-orange-400', 'text-red-400'][i]}`}>{fmt(b.total)}</span>
                </div>
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-700/50">
                      <th className="text-left p-3 text-slate-400 font-medium">Cliente</th>
                      <th className="text-right p-3 text-slate-400 font-medium">Facturas</th>
                      <th className="text-right p-3 text-slate-400 font-medium">Pendiente</th>
                    </tr>
                  </thead>
                  <tbody>
                    {b.clientes.map((c: any, j: number) => (
                      <tr key={j} className="border-b border-slate-800/50 hover:bg-slate-700/20">
                        <td className="p-3 text-white">{c.nombre}</td>
                        <td className="p-3 text-right text-slate-300">{c.facturas}</td>
                        <td className="p-3 text-right text-amber-400">{fmt(c.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ))}
        </>
      ) : <p className="text-slate-500 text-center py-8">No hay datos disponibles</p>}
    </div>
  );
}

// ============================================
// TAB: Rankings (Top Clientes / Articulos)
// ============================================
function RankingsTab() {
  const [desde, setDesde] = useState(toInputDate(new Date(new Date().getFullYear(), 0, 1)));
  const [hasta, setHasta] = useState(toInputDate(new Date()));
  const [limite, setLimite] = useState(10);
  const [clientes, setClientes] = useState<any>(null);
  const [articulos, setArticulos] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [subTab, setSubTab] = useState<'clientes' | 'articulos'>('clientes');

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [rc, ra] = await Promise.all([
        api.get('/informes/top-clientes', { params: { desde, hasta, limite } }),
        api.get('/informes/top-articulos', { params: { desde, hasta, limite } })
      ]);
      setClientes(rc.data);
      setArticulos(ra.data);
    } catch {
      setClientes(null); setArticulos(null);
    }
    setLoading(false);
  }, [desde, hasta, limite]);

  useEffect(() => { cargar(); }, [cargar]);

  const onPreset = (p: string) => {
    const { desde: d, hasta: h } = getPresetDates(p);
    setDesde(toInputDate(d)); setHasta(toInputDate(h));
  };

  const exportCSV = () => {
    if (subTab === 'clientes' && clientes?.clientes) {
      const rows = ['Pos;Cliente;Facturas;Total;% Total'];
      clientes.clientes.forEach((c: any) => rows.push(`${c.posicion};${c.nombre};${c.facturas};${c.total.toFixed(2)};${c.porcentaje.toFixed(1)}`));
      downloadCSV(rows.join('\n'), 'top-clientes.csv');
    } else if (articulos) {
      const rows = ['Pos;Referencia;Descripcion;Cantidad;Total'];
      (articulos.porIngreso || []).forEach((a: any) => rows.push(`${a.posicion};${a.referencia};${a.descripcion};${a.cantidad};${a.total.toFixed(2)}`));
      downloadCSV(rows.join('\n'), 'top-articulos.csv');
    }
  };

  return (
    <div>
      <DateRangeBar desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta} onPreset={onPreset}>
        <select value={limite} onChange={e => setLimite(parseInt(e.target.value))}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white focus:ring-2 focus:ring-indigo-500">
          <option value={5}>Top 5</option>
          <option value={10}>Top 10</option>
          <option value={20}>Top 20</option>
        </select>
        <button onClick={exportCSV} className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 transition-colors">
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
      </DateRangeBar>

      <div className="flex gap-2 mb-4">
        <button onClick={() => setSubTab('clientes')}
          className={`px-4 py-1.5 text-sm rounded-lg transition-colors ${subTab === 'clientes' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}>
          <Users className="w-4 h-4 inline mr-1.5" />Clientes
        </button>
        <button onClick={() => setSubTab('articulos')}
          className={`px-4 py-1.5 text-sm rounded-lg transition-colors ${subTab === 'articulos' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white'}`}>
          <Package className="w-4 h-4 inline mr-1.5" />Articulos
        </button>
      </div>

      {loading ? <LoadingSpinner /> : (
        subTab === 'clientes' && clientes ? (
          <>
            <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4 mb-6">
              <h3 className="text-sm font-medium text-slate-300 mb-3">Top {limite} Clientes por Facturacion</h3>
              <ResponsiveContainer width="100%" height={Math.max(250, clientes.clientes.length * 40)}>
                <BarChart data={clientes.clientes} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="nombre" tick={{ fill: '#94a3b8', fontSize: 11 }} width={160} />
                  <Tooltip contentStyle={customTooltipStyle} formatter={(v: number) => fmt(v)} />
                  <Bar dataKey="total" name="Total" fill="#6366f1" radius={[0, 4, 4, 0]}>
                    {clientes.clientes.map((_: any, i: number) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700/50">
                    <th className="text-left p-3 text-slate-400 font-medium">#</th>
                    <th className="text-left p-3 text-slate-400 font-medium">Cliente</th>
                    <th className="text-right p-3 text-slate-400 font-medium">Facturas</th>
                    <th className="text-right p-3 text-slate-400 font-medium">Total</th>
                    <th className="text-right p-3 text-slate-400 font-medium">% Total</th>
                  </tr>
                </thead>
                <tbody>
                  {clientes.clientes.map((c: any) => (
                    <tr key={c.clienteId} className="border-b border-slate-800/50 hover:bg-slate-700/20">
                      <td className="p-3 text-slate-500">{c.posicion}</td>
                      <td className="p-3 text-white">{c.nombre}</td>
                      <td className="p-3 text-right text-slate-300">{c.facturas}</td>
                      <td className="p-3 text-right text-emerald-400">{fmt(c.total)}</td>
                      <td className="p-3 text-right text-indigo-400">{fmtPct(c.porcentaje)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : subTab === 'articulos' && articulos ? (
          <>
            <div className="grid md:grid-cols-2 gap-6 mb-6">
              <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4">
                <h3 className="text-sm font-medium text-slate-300 mb-3">Top por Cantidad Vendida</h3>
                <ResponsiveContainer width="100%" height={Math.max(250, (articulos.porCantidad?.length || 0) * 35)}>
                  <BarChart data={articulos.porCantidad || []} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                    <YAxis type="category" dataKey="descripcion" tick={{ fill: '#94a3b8', fontSize: 10 }} width={140} />
                    <Tooltip contentStyle={customTooltipStyle} />
                    <Bar dataKey="cantidad" name="Cantidad" fill="#22d3ee" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4">
                <h3 className="text-sm font-medium text-slate-300 mb-3">Top por Ingreso</h3>
                <ResponsiveContainer width="100%" height={Math.max(250, (articulos.porIngreso?.length || 0) * 35)}>
                  <BarChart data={articulos.porIngreso || []} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
                    <YAxis type="category" dataKey="descripcion" tick={{ fill: '#94a3b8', fontSize: 10 }} width={140} />
                    <Tooltip contentStyle={customTooltipStyle} formatter={(v: number) => fmt(v)} />
                    <Bar dataKey="total" name="Total" fill="#f59e0b" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700/50">
                    <th className="text-left p-3 text-slate-400 font-medium">#</th>
                    <th className="text-left p-3 text-slate-400 font-medium">Referencia</th>
                    <th className="text-left p-3 text-slate-400 font-medium">Descripcion</th>
                    <th className="text-right p-3 text-slate-400 font-medium">Cantidad</th>
                    <th className="text-right p-3 text-slate-400 font-medium">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {(articulos.porIngreso || []).map((a: any) => (
                    <tr key={a.articuloId || a.descripcion} className="border-b border-slate-800/50 hover:bg-slate-700/20">
                      <td className="p-3 text-slate-500">{a.posicion}</td>
                      <td className="p-3 text-slate-300">{a.referencia || '-'}</td>
                      <td className="p-3 text-white">{a.descripcion}</td>
                      <td className="p-3 text-right text-cyan-400">{fmtNum(a.cantidad)}</td>
                      <td className="p-3 text-right text-emerald-400">{fmt(a.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : <p className="text-slate-500 text-center py-8">No hay datos disponibles</p>
      )}
    </div>
  );
}

// ============================================
// TAB: Impuestos (IVA)
// ============================================
function ImpuestosTab() {
  const [desde, setDesde] = useState(toInputDate(new Date(new Date().getFullYear(), 0, 1)));
  const [hasta, setHasta] = useState(toInputDate(new Date()));
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/informes/impuestos', { params: { desde, hasta } });
      setData(r.data);
    } catch { setData(null); }
    setLoading(false);
  }, [desde, hasta]);

  useEffect(() => { cargar(); }, [cargar]);

  const onPreset = (p: string) => {
    const { desde: d, hasta: h } = getPresetDates(p);
    setDesde(toInputDate(d)); setHasta(toInputDate(h));
  };

  const exportCSV = () => {
    if (!data) return;
    const rows = ['Concepto;Tipo IVA;Base;Cuota'];
    (data.repercutido || []).forEach((r: any) => rows.push(`Repercutido;${r.tipo}%;${r.base.toFixed(2)};${r.cuota.toFixed(2)}`));
    (data.soportado || []).forEach((s: any) => rows.push(`Soportado;${s.tipo}%;${s.base.toFixed(2)};${s.cuota.toFixed(2)}`));
    rows.push(`;;Liquidacion;${data.liquidacion?.toFixed(2) || '0.00'}`);
    downloadCSV(rows.join('\n'), 'impuestos.csv');
  };

  const pieData = useMemo(() => {
    if (!data) return [];
    return [
      { name: 'IVA Repercutido', value: Math.abs(data.totalRepercutido || 0) },
      { name: 'IVA Soportado', value: Math.abs(data.totalSoportado || 0) },
    ];
  }, [data]);

  return (
    <div>
      <DateRangeBar desde={desde} hasta={hasta} onDesde={setDesde} onHasta={setHasta} onPreset={onPreset}>
        <button onClick={exportCSV} className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600/30 transition-colors">
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
      </DateRangeBar>

      {loading ? <LoadingSpinner /> : data ? (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
            <StatCard label="IVA Repercutido" value={fmt(data.totalRepercutido)} icon={TrendingUp} color="text-emerald-400" />
            <StatCard label="IVA Soportado" value={fmt(data.totalSoportado)} icon={Wallet} color="text-red-400" />
            <StatCard label="Liquidacion" value={fmt(data.liquidacion)} icon={Euro}
              color={data.liquidacion >= 0 ? 'text-amber-400' : 'text-emerald-400'} />
            <StatCard label={data.liquidacion >= 0 ? 'A pagar a Hacienda' : 'A devolver por Hacienda'}
              value={fmt(Math.abs(data.liquidacion))} icon={ArrowUpDown}
              color={data.liquidacion >= 0 ? 'text-red-400' : 'text-emerald-400'} />
          </div>

          <div className="grid md:grid-cols-2 gap-6 mb-6">
            <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4">
              <h3 className="text-sm font-medium text-slate-300 mb-3">Repercutido vs Soportado</h3>
              <ResponsiveContainer width="100%" height={260}>
                <RPieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={4} dataKey="value"
                    label={({ name, percent }: any) => `${name}: ${(percent * 100).toFixed(0)}%`}>
                    <Cell fill="#22c55e" />
                    <Cell fill="#ef4444" />
                  </Pie>
                  <Tooltip contentStyle={customTooltipStyle} formatter={(v: number) => fmt(v)} />
                </RPieChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 p-4">
              <h3 className="text-sm font-medium text-slate-300 mb-3">Resumen Liquidacion</h3>
              <div className="space-y-3 mt-4">
                <div className="flex justify-between items-center p-3 bg-slate-900/50 rounded-lg">
                  <span className="text-slate-400">Base Imponible (Ventas)</span>
                  <span className="text-white font-semibold">{fmt(data.baseRepercutido)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-900/50 rounded-lg">
                  <span className="text-slate-400">IVA Repercutido</span>
                  <span className="text-emerald-400 font-semibold">{fmt(data.totalRepercutido)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-900/50 rounded-lg">
                  <span className="text-slate-400">Base Imponible (Compras)</span>
                  <span className="text-white font-semibold">{fmt(data.baseSoportado)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-slate-900/50 rounded-lg">
                  <span className="text-slate-400">IVA Soportado</span>
                  <span className="text-red-400 font-semibold">{fmt(data.totalSoportado)}</span>
                </div>
                <div className="flex justify-between items-center p-3 bg-indigo-900/30 rounded-lg border border-indigo-800/50">
                  <span className="text-indigo-300 font-medium">Resultado Liquidacion</span>
                  <span className={`font-bold text-lg ${data.liquidacion >= 0 ? 'text-amber-400' : 'text-emerald-400'}`}>{fmt(data.liquidacion)}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 overflow-hidden">
              <div className="p-3 border-b border-slate-700/50">
                <h4 className="text-sm font-medium text-slate-300">IVA Repercutido (Ventas)</h4>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700/50">
                    <th className="text-left p-3 text-slate-400 font-medium">Tipo</th>
                    <th className="text-right p-3 text-slate-400 font-medium">Base</th>
                    <th className="text-right p-3 text-slate-400 font-medium">Cuota</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.repercutido || []).map((r: any) => (
                    <tr key={r.tipo} className="border-b border-slate-800/50">
                      <td className="p-3 text-white">{r.tipo}%</td>
                      <td className="p-3 text-right text-slate-300">{fmt(r.base)}</td>
                      <td className="p-3 text-right text-emerald-400">{fmt(r.cuota)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-600 font-semibold">
                    <td className="p-3 text-white">TOTAL</td>
                    <td className="p-3 text-right text-slate-300">{fmt(data.baseRepercutido)}</td>
                    <td className="p-3 text-right text-emerald-400">{fmt(data.totalRepercutido)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <div className="bg-slate-800/40 rounded-xl border border-slate-700/50 overflow-hidden">
              <div className="p-3 border-b border-slate-700/50">
                <h4 className="text-sm font-medium text-slate-300">IVA Soportado (Compras)</h4>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700/50">
                    <th className="text-left p-3 text-slate-400 font-medium">Tipo</th>
                    <th className="text-right p-3 text-slate-400 font-medium">Base</th>
                    <th className="text-right p-3 text-slate-400 font-medium">Cuota</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.soportado || []).map((s: any) => (
                    <tr key={s.tipo} className="border-b border-slate-800/50">
                      <td className="p-3 text-white">{s.tipo}%</td>
                      <td className="p-3 text-right text-slate-300">{fmt(s.base)}</td>
                      <td className="p-3 text-right text-red-400">{fmt(s.cuota)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-600 font-semibold">
                    <td className="p-3 text-white">TOTAL</td>
                    <td className="p-3 text-right text-slate-300">{fmt(data.baseSoportado)}</td>
                    <td className="p-3 text-right text-red-400">{fmt(data.totalSoportado)}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </>
      ) : <p className="text-slate-500 text-center py-8">No hay datos disponibles</p>}
    </div>
  );
}

// ============================================
// MAIN: Tabs Layout
// ============================================
const TABS = [
  { key: 'cuenta-resultados', label: 'Cuenta de Resultados', icon: BookOpen },
  { key: 'ventas-periodo', label: 'Ventas por Periodo', icon: ShoppingCart },
  { key: 'aging', label: 'Antiguedad de Deuda', icon: Clock },
  { key: 'rankings', label: 'Rankings', icon: Users },
  { key: 'impuestos', label: 'Impuestos', icon: Euro },
];

function InformesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'cuenta-resultados';

  const setTab = (key: string) => setSearchParams({ tab: key });

  return (
    <InformesErrorBoundary>
      <div className="p-4 md:p-6 max-w-[1400px] mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <BarChart3 className="w-7 h-7 text-indigo-400" />
          <div>
            <h1 className="text-2xl font-bold text-white">Informes Financieros</h1>
            <p className="text-slate-400 text-sm">Analisis avanzado de resultados, ventas, deuda, rankings e impuestos</p>
          </div>
        </div>

        <div className="flex gap-1.5 mb-6 overflow-x-auto pb-1">
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === t.key
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/20'
                  : 'bg-slate-800/60 text-slate-400 hover:text-white hover:bg-slate-700/50'
              }`}>
              <t.icon className="w-4 h-4" />
              {t.label}
            </button>
          ))}
        </div>

        {activeTab === 'cuenta-resultados' && <CuentaResultadosTab />}
        {activeTab === 'ventas-periodo' && <VentasPeriodoTab />}
        {activeTab === 'aging' && <AgingTab />}
        {activeTab === 'rankings' && <RankingsTab />}
        {activeTab === 'impuestos' && <ImpuestosTab />}
      </div>
    </InformesErrorBoundary>
  );
}

export default InformesPage;
