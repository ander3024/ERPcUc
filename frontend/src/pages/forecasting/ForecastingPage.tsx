import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  TrendingUp, DollarSign, Package, Calendar, RefreshCw,
  AlertTriangle, ArrowUpRight, ArrowDownRight, Users, Banknote,
} from 'lucide-react';
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, ReferenceLine, ComposedChart,
} from 'recharts';
import { api } from '../../services/api';
import clsx from 'clsx';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);
const TABS = [
  { id: 'ventas', label: 'Previsión Ventas', icon: TrendingUp },
  { id: 'cashflow', label: 'Flujo de Caja', icon: DollarSign },
  { id: 'cobros', label: 'Cobros Previstos', icon: Banknote },
  { id: 'demanda', label: 'Demanda Productos', icon: Package },
  { id: 'estacionalidad', label: 'Estacionalidad', icon: Calendar },
  { id: 'riesgo', label: 'Clientes en Riesgo', icon: Users },
];

const tooltipStyle = { contentStyle: { background: '#1e293b', border: '1px solid #334155', borderRadius: 8, color: '#e2e8f0' } };

export default function ForecastingPage() {
  const [tab, setTab] = useState('ventas');
  const [meses, setMeses] = useState(12);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-gradient-to-br from-indigo-500/20 to-cyan-500/20 rounded-xl">
            <TrendingUp size={22} className="text-indigo-400" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white">Forecasting</h1>
            <p className="text-sm text-slate-400">Predicciones y análisis de tendencias basados en datos históricos</p>
          </div>
        </div>
        <select value={meses} onChange={e => setMeses(Number(e.target.value))}
          className="px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-300">
          <option value={6}>6 meses</option>
          <option value={12}>12 meses</option>
          <option value={24}>24 meses</option>
        </select>
      </div>

      <div className="flex gap-2 border-b border-slate-800 pb-2">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={clsx('flex items-center gap-2 px-4 py-2 text-sm rounded-lg transition-colors',
              tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800')}>
            <t.icon size={14} /> {t.label}
          </button>
        ))}
      </div>

      {tab === 'ventas' && <VentasForecast meses={meses} />}
      {tab === 'cashflow' && <CashFlowForecast meses={meses} />}
      {tab === 'cobros' && <CobrosPrevistos />}
      {tab === 'demanda' && <DemandaForecast meses={meses} />}
      {tab === 'estacionalidad' && <Estacionalidad />}
      {tab === 'riesgo' && <ClientesRiesgo />}
    </div>
  );
}

function VentasForecast({ meses }: { meses: number }) {
  const { data, isLoading } = useQuery({
    queryKey: ['forecast-ventas', meses],
    queryFn: () => api.get(`/forecasting/ventas?meses=${meses}&forecast=3`).then(r => r.data),
  });

  if (isLoading) return <Loading />;
  if (!data) return null;

  const chartData = [
    ...data.historico.map((h: any) => ({ mes: h.mes.slice(2), real: h.total, mediaMovil: h.mediaMovil })),
    ...data.forecast.map((f: any) => ({ mes: f.mes.slice(2), prediccion: f.totalPredicho })),
  ];

  const est = data.estadisticas;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPICard label="Media mensual" value={fmt(est.mediaHistorica)} />
        <KPICard label="Tendencia" value={fmt(est.tendenciaMensual)} subtitle="/mes"
          trend={est.tendenciaMensual > 0 ? 'up' : 'down'} />
        <KPICard label="Mejor mes" value={fmt(est.mejorMes?.total || 0)} subtitle={est.mejorMes?.mes} />
        <KPICard label="Peor mes" value={fmt(est.peorMes?.total || 0)} subtitle={est.peorMes?.mes} />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-4">Ventas históricas y predicción</h3>
        <ResponsiveContainer width="100%" height={400}>
          <ComposedChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="mes" stroke="#64748b" fontSize={11} />
            <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
            <Tooltip {...tooltipStyle} formatter={(v: number) => fmt(v)} />
            <Legend />
            <Area type="monotone" dataKey="real" name="Ventas reales" fill="#3b82f6" fillOpacity={0.15} stroke="#3b82f6" strokeWidth={2} />
            <Line type="monotone" dataKey="mediaMovil" name="Media móvil 3m" stroke="#f59e0b" strokeWidth={1.5} dot={false} strokeDasharray="4 4" />
            <Area type="monotone" dataKey="prediccion" name="Predicción" fill="#8b5cf6" fillOpacity={0.2} stroke="#8b5cf6" strokeWidth={2} strokeDasharray="6 3" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {data.forecast.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white mb-3">Predicción próximos meses</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {data.forecast.map((f: any) => (
              <div key={f.mes} className="bg-slate-800/50 rounded-lg p-4">
                <p className="text-xs text-slate-500">{f.mes}</p>
                <p className="text-lg font-bold text-purple-400">{fmt(f.totalPredicho)}</p>
                <div className="flex items-center gap-1 mt-1">
                  <div className="flex-1 bg-slate-700 rounded-full h-1.5">
                    <div className="bg-purple-500 h-1.5 rounded-full" style={{ width: `${f.confianza * 100}%` }} />
                  </div>
                  <span className="text-[10px] text-slate-500">{(f.confianza * 100).toFixed(0)}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function CashFlowForecast({ meses }: { meses: number }) {
  const { data, isLoading } = useQuery({
    queryKey: ['forecast-cashflow', meses],
    queryFn: () => api.get(`/forecasting/cashflow?meses=${meses}`).then(r => r.data),
  });

  if (isLoading) return <Loading />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4">
        <KPICard label="Por cobrar" value={fmt(data.pendientes.totalPorCobrar)} trend="up" />
        <KPICard label="Vence en 30 días" value={fmt(data.pendientes.vencePronto30d)}
          trend={data.pendientes.vencePronto30d > 0 ? 'down' : 'up'} />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-4">Flujo de caja mensual</h3>
        <ResponsiveContainer width="100%" height={400}>
          <ComposedChart data={data.historico}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="mes" stroke="#64748b" fontSize={11} />
            <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
            <Tooltip {...tooltipStyle} formatter={(v: number) => fmt(v)} />
            <Legend />
            <Bar dataKey="ingresos" name="Cobros" fill="#22c55e" radius={[4, 4, 0, 0]} />
            <Bar dataKey="gastos" name="Pagos" fill="#ef4444" radius={[4, 4, 0, 0]} />
            <Line type="monotone" dataKey="acumulado" name="Acumulado" stroke="#f59e0b" strokeWidth={2} dot={false} />
            <ReferenceLine y={0} stroke="#64748b" strokeDasharray="3 3" />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function DemandaForecast({ meses }: { meses: number }) {
  const { data, isLoading } = useQuery({
    queryKey: ['forecast-demanda', meses],
    queryFn: () => api.get(`/forecasting/demanda?meses=${meses}&top=15`).then(r => r.data),
  });

  if (isLoading) return <Loading />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      {data.alertasReposicion.length > 0 && (
        <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle size={16} className="text-orange-400" />
            <h3 className="text-sm font-semibold text-orange-400">{data.alertasReposicion.length} artículos necesitan reposición</h3>
          </div>
          <div className="flex flex-wrap gap-2">
            {data.alertasReposicion.map((a: any) => (
              <span key={a.id} className="px-2 py-1 bg-orange-500/20 text-orange-300 text-xs rounded-lg">
                {a.nombre} (stock: {a.stockActual}, media/mes: {a.mediaVentasMes})
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-4">Top productos por demanda</h3>
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={data.topArticulos} layout="vertical">
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis type="number" stroke="#64748b" fontSize={11} />
            <YAxis dataKey="nombre" type="category" stroke="#64748b" fontSize={10} width={150} />
            <Tooltip {...tooltipStyle} />
            <Bar dataKey="totalVendido" name="Unidades vendidas" fill="#3b82f6" radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3">Detalle de stock y rotación</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="text-left py-2 px-3 text-slate-500 font-medium">Artículo</th>
                <th className="text-right py-2 px-3 text-slate-500 font-medium">Vendido</th>
                <th className="text-right py-2 px-3 text-slate-500 font-medium">Media/mes</th>
                <th className="text-right py-2 px-3 text-slate-500 font-medium">Stock</th>
                <th className="text-right py-2 px-3 text-slate-500 font-medium">Meses stock</th>
                <th className="text-center py-2 px-3 text-slate-500 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {data.topArticulos.map((a: any) => (
                <tr key={a.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                  <td className="py-2 px-3 text-slate-300">{a.nombre}</td>
                  <td className="py-2 px-3 text-right text-slate-400">{a.totalVendido}</td>
                  <td className="py-2 px-3 text-right text-slate-400">{a.mediaVentasMes}</td>
                  <td className="py-2 px-3 text-right text-slate-400">{a.stockActual}</td>
                  <td className="py-2 px-3 text-right text-slate-400">{a.mesesStock || '∞'}</td>
                  <td className="py-2 px-3 text-center">
                    <span className={clsx('text-[10px] px-2 py-0.5 rounded-full font-medium',
                      a.necesitaReposicion ? 'bg-red-500/20 text-red-400' : 'bg-green-500/20 text-green-400')}>
                      {a.necesitaReposicion ? 'Reponer' : 'OK'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Estacionalidad() {
  const { data, isLoading } = useQuery({
    queryKey: ['forecast-estacionalidad'],
    queryFn: () => api.get('/forecasting/estacionalidad').then(r => r.data),
  });

  if (isLoading) return <Loading />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-4">Índice de estacionalidad por mes</h3>
        <ResponsiveContainer width="100%" height={350}>
          <BarChart data={data.estacionalidad}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="nombre" stroke="#64748b" fontSize={12} />
            <YAxis stroke="#64748b" fontSize={11} domain={[0, 100]} tickFormatter={(v: number) => `${v}%`} />
            <Tooltip {...tooltipStyle} formatter={(v: number, name: string) => name === 'indiceEstacional' ? `${v}%` : fmt(v)} />
            <Bar dataKey="indiceEstacional" name="Índice estacional" fill="#6366f1" radius={[6, 6, 0, 0]}>
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-4">Ventas medias por mes (anualizado)</h3>
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={data.estacionalidad}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="nombre" stroke="#64748b" fontSize={12} />
            <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
            <Tooltip {...tooltipStyle} formatter={(v: number) => fmt(v)} />
            <Area type="monotone" dataKey="mediaAnual" name="Media anual" fill="#3b82f6" fillOpacity={0.2} stroke="#3b82f6" strokeWidth={2} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function CobrosPrevistos() {
  const { data, isLoading } = useQuery({
    queryKey: ['forecast-cobros'],
    queryFn: () => api.get('/forecasting/cobros').then(r => r.data),
  });

  if (isLoading) return <Loading />;
  if (!data) return null;

  const maxEsperado = Math.max(...(data.semanas || []).map((s: any) => s.esperado), 1);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KPICard label="Total esperado" value={fmt(data.totalEsperado)} />
        <KPICard label="Total cobrable" value={fmt(data.totalCobrable)} subtitle={`Tasa cobro: ${data.tasaCobro}%`} />
        <KPICard label="Tasa de cobro" value={`${data.tasaCobro}%`} trend={data.tasaCobro >= 70 ? 'up' : 'down'} />
        <KPICard label="Semanas cubiertas" value={`${data.semanas?.filter((s: any) => s.numVencimientos > 0).length || 0} / 13`} />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-4">Cobros previstos por semana (90 días)</h3>
        <ResponsiveContainer width="100%" height={350}>
          <BarChart data={data.semanas}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="semana" stroke="#64748b" fontSize={11} />
            <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`} />
            <Tooltip {...tooltipStyle} formatter={(v: number) => fmt(v)} />
            <Legend />
            <Bar dataKey="esperado" name="Esperado" fill="#6366f1" radius={[4, 4, 0, 0]} />
            <Bar dataKey="cobrable" name="Cobrable estimado" fill="#22c55e" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-3">Detalle semanal</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800">
                <th className="text-left py-2 px-3 text-slate-500 font-medium">Semana</th>
                <th className="text-left py-2 px-3 text-slate-500 font-medium">Período</th>
                <th className="text-right py-2 px-3 text-slate-500 font-medium">Vencimientos</th>
                <th className="text-right py-2 px-3 text-slate-500 font-medium">Esperado</th>
                <th className="text-right py-2 px-3 text-slate-500 font-medium">Cobrable</th>
                <th className="py-2 px-3 text-slate-500 font-medium">Progreso</th>
              </tr>
            </thead>
            <tbody>
              {(data.semanas || []).map((s: any) => (
                <tr key={s.semana} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                  <td className="py-2 px-3 text-slate-300 font-medium">{s.semana}</td>
                  <td className="py-2 px-3 text-slate-500 text-xs">{s.desde} → {s.hasta}</td>
                  <td className="py-2 px-3 text-right text-slate-400">{s.numVencimientos}</td>
                  <td className="py-2 px-3 text-right text-slate-200 font-medium">{fmt(s.esperado)}</td>
                  <td className="py-2 px-3 text-right text-green-400 font-medium">{fmt(s.cobrable)}</td>
                  <td className="py-2 px-3 w-32">
                    <div className="w-full bg-slate-800 rounded-full h-2">
                      <div className="bg-indigo-500 h-2 rounded-full transition-all" style={{ width: `${maxEsperado > 0 ? (s.esperado / maxEsperado) * 100 : 0}%` }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4">
        <p className="text-xs text-blue-300">
          La tasa de cobro ({data.tasaCobro}%) se calcula sobre facturas del último año.
          El importe &quot;cobrable&quot; aplica esa tasa al vencimiento esperado de cada semana.
        </p>
      </div>
    </div>
  );
}

function ClientesRiesgo() {
  const { data, isLoading } = useQuery({
    queryKey: ['forecast-clientes-riesgo'],
    queryFn: () => api.get('/forecasting/clientes-riesgo').then(r => r.data),
  });
  const [sortBy, setSortBy] = useState<'variacion' | 'deuda' | 'dias'>('variacion');

  if (isLoading) return <Loading />;
  if (!data) return null;

  const sorted = [...(data.enRiesgo || [])].sort((a: any, b: any) => {
    if (sortBy === 'deuda') return b.deudaPendiente - a.deudaPendiente;
    if (sortBy === 'dias') return b.diasSinCompra - a.diasSinCompra;
    return a.variacion - b.variacion;
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        <KPICard label="Clientes en riesgo" value={String(data.totalClientesRiesgo)} trend={data.totalClientesRiesgo > 0 ? 'down' : 'up'} />
        <KPICard label="Deuda total en riesgo" value={fmt(data.totalDeudaRiesgo)} trend={data.totalDeudaRiesgo > 0 ? 'down' : 'up'} />
        <KPICard label="Media deuda/cliente" value={fmt(data.totalClientesRiesgo > 0 ? data.totalDeudaRiesgo / data.totalClientesRiesgo : 0)} />
      </div>

      {data.totalClientesRiesgo === 0 ? (
        <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-8 text-center">
          <Users size={32} className="text-green-400 mx-auto mb-3" />
          <p className="text-green-300 font-medium">No hay clientes en riesgo</p>
          <p className="text-sm text-slate-500 mt-1">Todos los clientes mantienen su nivel de compras habitual</p>
        </div>
      ) : (
        <>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Clientes en riesgo</h3>
              <div className="flex gap-1">
                {([['variacion', 'Variación'], ['deuda', 'Deuda'], ['dias', 'Días sin compra']] as const).map(([key, label]) => (
                  <button key={key} onClick={() => setSortBy(key)}
                    className={clsx('px-3 py-1 text-xs rounded-lg transition-colors',
                      sortBy === key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:bg-slate-800')}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className="text-left py-2 px-3 text-slate-500 font-medium">Cliente</th>
                    <th className="text-right py-2 px-3 text-slate-500 font-medium">Ventas 3m</th>
                    <th className="text-right py-2 px-3 text-slate-500 font-medium">Ant. 3m</th>
                    <th className="text-right py-2 px-3 text-slate-500 font-medium">Variación</th>
                    <th className="text-right py-2 px-3 text-slate-500 font-medium">Deuda</th>
                    <th className="text-right py-2 px-3 text-slate-500 font-medium">Vencidas</th>
                    <th className="text-right py-2 px-3 text-slate-500 font-medium">Últ. compra</th>
                    <th className="text-center py-2 px-3 text-slate-500 font-medium">Riesgo</th>
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((c: any) => {
                    const riesgoAlto = c.variacion < -70 || c.deudaPendiente > 5000 || c.diasSinCompra > 120;
                    return (
                      <tr key={c.clienteId} className={clsx('border-b border-slate-800/50 hover:bg-slate-800/30', riesgoAlto && 'bg-red-500/5')}>
                        <td className="py-2.5 px-3">
                          <p className="text-slate-200 font-medium">{c.nombre}</p>
                          <p className="text-[10px] text-slate-600">{c.cifNif}</p>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-300">{fmt(c.ventasRecientes)}</td>
                        <td className="py-2.5 px-3 text-right text-slate-500">{fmt(c.ventasAnteriores)}</td>
                        <td className="py-2.5 px-3 text-right">
                          <span className={clsx('font-bold', c.variacion < -50 ? 'text-red-400' : c.variacion < 0 ? 'text-orange-400' : 'text-green-400')}>
                            {c.variacion > 0 ? '+' : ''}{c.variacion}%
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className={clsx('font-medium', c.deudaPendiente > 0 ? 'text-red-400' : 'text-slate-400')}>
                            {fmt(c.deudaPendiente)}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right text-slate-400">{c.facturasVencidas}</td>
                        <td className="py-2.5 px-3 text-right text-slate-500 text-xs">
                          {c.ultimaCompra || 'N/A'}
                          {c.diasSinCompra > 60 && <span className="ml-1 text-orange-400">({c.diasSinCompra}d)</span>}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={clsx('text-[10px] px-2 py-0.5 rounded-full font-semibold',
                            riesgoAlto ? 'bg-red-500/20 text-red-400' : 'bg-orange-500/20 text-orange-400')}>
                            {riesgoAlto ? 'ALTO' : 'MEDIO'}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-orange-500/10 border border-orange-500/20 rounded-xl p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle size={14} className="text-orange-400" />
              <p className="text-xs font-medium text-orange-300">Criterios de riesgo</p>
            </div>
            <ul className="text-xs text-slate-400 space-y-1 list-disc list-inside">
              <li>Variación &gt; -50% en ventas de los últimos 3 meses vs anteriores 3 meses</li>
              <li>Facturas vencidas pendientes de cobro</li>
              <li>Sin compras en los últimos 90 días</li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}

function KPICard({ label, value, subtitle, trend }: { label: string; value: string; subtitle?: string; trend?: 'up' | 'down' }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
      <p className="text-xs text-slate-500 font-medium uppercase tracking-wide mb-2">{label}</p>
      <div className="flex items-center gap-2">
        <p className="text-lg font-bold text-white">{value}</p>
        {trend && (trend === 'up'
          ? <ArrowUpRight size={14} className="text-green-400" />
          : <ArrowDownRight size={14} className="text-red-400" />)}
      </div>
      {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
    </div>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center py-20">
      <RefreshCw size={24} className="text-slate-500 animate-spin" />
    </div>
  );
}
