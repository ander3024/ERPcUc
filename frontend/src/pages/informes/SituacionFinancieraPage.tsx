import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area,
} from 'recharts';
import { api } from '../../services/api';
import { formatCurrency } from '../../utils/format';
import clsx from 'clsx';

const tabs = [
  { id: 'resumen', label: 'Situación general' },
  { id: 'cobros', label: 'Antigüedad cobros' },
  { id: 'pagos', label: 'Antigüedad pagos' },
] as const;
type Tab = typeof tabs[number]['id'];

export default function SituacionFinancieraPage() {
  const [tab, setTab] = useState<Tab>('resumen');

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-1">Situación financiera</h1>
      <p className="text-slate-500 text-sm mb-6">Visión completa de la salud financiera de la empresa</p>

      <div className="flex gap-1 mb-6 bg-slate-900 rounded-xl p-1 w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={clsx('px-4 py-2 text-sm rounded-lg transition-colors font-medium',
              tab === t.id ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800')}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'resumen' && <ResumenPanel />}
      {tab === 'cobros' && <AgingPanel tipo="cobros" />}
      {tab === 'pagos' && <AgingPanel tipo="pagos" />}
    </div>
  );
}

function ResumenPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['situacion-financiera'],
    queryFn: () => api.get('/informes/financiero/situacion-financiera').then(r => r.data),
  });

  if (isLoading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>;
  if (!data) return null;

  const kpis = [
    { label: 'Cuentas a cobrar', value: data.cuentasCobrar, sub: `${data.facturasCobrarCount} facturas`, color: 'text-amber-400', bg: 'bg-amber-500/10 border-amber-500/20' },
    { label: 'Cuentas a pagar', value: data.cuentasPagar, sub: `${data.facturasPagarCount} facturas`, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/20' },
    { label: 'Flujo neto mes', value: data.flujoNetoMes, sub: `Cobros ${formatCurrency(data.cobrosEsteM)} · Pagos ${formatCurrency(data.pagosEsteM)}`, color: Number(data.flujoNetoMes) >= 0 ? 'text-green-400' : 'text-red-400', bg: Number(data.flujoNetoMes) >= 0 ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20' },
    { label: 'Valor stock', value: data.valorStock, sub: `${data.totalClientes} clientes · ${data.totalProveedores} proveedores`, color: 'text-blue-400', bg: 'bg-blue-500/10 border-blue-500/20' },
  ];

  const periodos = [
    { label: 'Este mes', ventas: data.ventasMes, compras: data.comprasMes, margen: data.margenMes },
    { label: 'Este año', ventas: data.ventasAnio, compras: data.comprasAnio, margen: data.margenAnio },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map(k => (
          <div key={k.label} className={`rounded-xl border p-5 ${k.bg}`}>
            <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-2">{k.label}</p>
            <p className={`text-2xl font-bold ${k.color}`}>{formatCurrency(k.value)}</p>
            <p className="text-slate-500 text-xs mt-1">{k.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {periodos.map(p => (
          <div key={p.label} className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-white mb-3">{p.label}</h3>
            <div className="space-y-2">
              <Row label="Ventas" value={formatCurrency(p.ventas)} cls="text-green-400" />
              <Row label="Compras" value={formatCurrency(p.compras)} cls="text-red-400" />
              <div className="border-t border-slate-800 pt-2">
                <Row label="Margen bruto" value={formatCurrency(p.margen)} cls={Number(p.margen) >= 0 ? 'text-green-400 font-bold' : 'text-red-400 font-bold'} />
              </div>
            </div>
          </div>
        ))}
      </div>

      {data.evolucion?.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-white mb-4">Evolución 12 meses</h3>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={data.evolucion}>
              <defs>
                <linearGradient id="gVentas" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="gCompras" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
              <XAxis dataKey="mes" stroke="#64748b" fontSize={11} />
              <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v: number) => `${(v/1000).toFixed(0)}k`} />
              <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 12, fontSize: 12 }}
                formatter={(v: number) => formatCurrency(v)} />
              <Area type="monotone" dataKey="ventas" stroke="#22c55e" fill="url(#gVentas)" name="Ventas" />
              <Area type="monotone" dataKey="compras" stroke="#ef4444" fill="url(#gCompras)" name="Compras" />
              <Area type="monotone" dataKey="margen" stroke="#3b82f6" fill="none" strokeDasharray="5 5" name="Margen" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function AgingPanel({ tipo }: { tipo: 'cobros' | 'pagos' }) {
  const endpoint = tipo === 'cobros' ? '/informes/financiero/antigüedad-cobros' : '/informes/financiero/antigüedad-pagos';
  const { data, isLoading } = useQuery({
    queryKey: ['aging', tipo],
    queryFn: () => api.get(endpoint).then(r => r.data),
  });

  if (isLoading) return <div className="flex justify-center py-20"><div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>;
  if (!data) return null;

  const bucketLabels = [
    { key: 'corriente', label: 'Al corriente', cls: 'text-green-400' },
    { key: 'de1a30', label: '1-30 días', cls: 'text-yellow-400' },
    { key: 'de31a60', label: '31-60 días', cls: 'text-orange-400' },
    { key: 'de61a90', label: '61-90 días', cls: 'text-red-400' },
    { key: 'mas90', label: '+90 días', cls: 'text-red-500' },
  ];

  const chartData = bucketLabels.map(b => ({
    name: b.label,
    importe: Number(data.resumen[b.key]),
  }));

  const items = tipo === 'cobros' ? data.clientes : data.proveedores;
  const entityLabel = tipo === 'cobros' ? 'Cliente' : 'Proveedor';

  return (
    <div className="space-y-6">
      {/* Summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {bucketLabels.map(b => (
          <div key={b.key} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">{b.label}</p>
            <p className={`text-lg font-bold ${b.cls}`}>{formatCurrency(data.resumen[b.key])}</p>
          </div>
        ))}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <p className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Total</p>
          <p className="text-lg font-bold text-white">{formatCurrency(data.resumen.total)}</p>
        </div>
      </div>

      {/* Chart */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-white mb-4">
          Distribución por antigüedad {tipo === 'cobros' ? '(cuentas a cobrar)' : '(cuentas a pagar)'}
        </h3>
        <ResponsiveContainer width="100%" height={250}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="name" stroke="#64748b" fontSize={11} />
            <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v: number) => `${(v/1000).toFixed(0)}k`} />
            <Tooltip contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 12, fontSize: 12 }}
              formatter={(v: number) => formatCurrency(v)} />
            <Bar dataKey="importe" fill={tipo === 'cobros' ? '#f59e0b' : '#ef4444'} radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Table */}
      {items?.length > 0 && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-800">
            <h3 className="text-sm font-semibold text-white">Detalle por {entityLabel.toLowerCase()}</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="text-left px-4 py-2 text-xs text-slate-500">{entityLabel}</th>
                  {bucketLabels.map(b => (
                    <th key={b.key} className="text-right px-3 py-2 text-xs text-slate-500">{b.label}</th>
                  ))}
                  <th className="text-right px-4 py-2 text-xs text-slate-500 font-bold">Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row: any, i: number) => {
                  const entity = tipo === 'cobros' ? row.cliente : row.proveedor;
                  return (
                    <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                      <td className="px-4 py-2.5">
                        <p className="text-sm text-white font-medium">{entity?.nombre || '—'}</p>
                        {entity?.cifNif && <p className="text-xs text-slate-500 font-mono">{entity.cifNif}</p>}
                      </td>
                      {bucketLabels.map(b => (
                        <td key={b.key} className={`px-3 py-2.5 text-right text-sm ${Number(row[b.key]) > 0 ? b.cls : 'text-slate-700'}`}>
                          {Number(row[b.key]) > 0 ? formatCurrency(row[b.key]) : '—'}
                        </td>
                      ))}
                      <td className="px-4 py-2.5 text-right text-sm font-bold text-white">{formatCurrency(row.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ label, value, cls }: { label: string; value: string; cls?: string }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-400">{label}</span>
      <span className={cls || 'text-white'}>{value}</span>
    </div>
  );
}
