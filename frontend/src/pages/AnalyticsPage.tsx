import { useState, useEffect } from 'react';
import { BarChart3, TrendingUp, TrendingDown, Calendar, Users, ShoppingCart, DollarSign, ArrowUpRight, ArrowDownRight, Clock } from 'lucide-react';
import { api } from '../services/api';
import toast from 'react-hot-toast';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;
const MESES_NOMBRE = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function MiniBar({ values, color = 'bg-indigo-500', height = 40 }: { values: number[]; color?: string; height?: number }) {
  const max = Math.max(...values, 1);
  return (
    <div className="flex items-end gap-[2px]" style={{ height }}>
      {values.map((v, i) => (
        <div key={i} className={`flex-1 rounded-t ${color} opacity-80 hover:opacity-100 transition-opacity`}
          style={{ height: `${(v / max) * 100}%`, minHeight: v > 0 ? 2 : 0 }}
          title={`${MESES_NOMBRE[i] || i}: ${fmt(v)}`} />
      ))}
    </div>
  );
}

function HBar({ items, maxVal }: { items: { label: string; value: number; pct?: number }[]; maxVal: number }) {
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i}>
          <div className="flex justify-between text-xs mb-1">
            <span className="text-slate-300 truncate max-w-[200px]">{it.label}</span>
            <span className="text-white font-medium">{fmt(it.value)}{it.pct !== undefined && <span className="text-slate-500 ml-1">({it.pct.toFixed(1)}%)</span>}</span>
          </div>
          <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
            <div className="h-full bg-indigo-500 rounded-full transition-all" style={{ width: `${maxVal > 0 ? (it.value / maxVal) * 100 : 0}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function AnalyticsPage() {
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [comparativa, setComparativa] = useState<any>(null);
  const [ventas, setVentas] = useState<any>(null);
  const [tendencias, setTendencias] = useState<any>(null);
  const [tab, setTab] = useState<'yoy' | 'ventas' | 'tendencias'>('yoy');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.get(`/bi/comparativa-anual?anio=${anio}`),
      api.get(`/bi/analisis-ventas?anio=${anio}`),
      api.get('/bi/tendencias?meses=12'),
    ]).then(([c, v, t]) => {
      setComparativa(c.data);
      setVentas(v.data);
      setTendencias(t.data);
    }).catch(() => toast.error('Error cargando analytics')).finally(() => setLoading(false));
  }, [anio]);

  if (loading) return <div className="p-6 text-slate-400">Cargando analytics...</div>;

  const r = comparativa?.resumen;
  const tabs = [
    { id: 'yoy' as const, label: 'Comparativa YoY', icon: BarChart3 },
    { id: 'ventas' as const, label: 'Análisis ventas', icon: ShoppingCart },
    { id: 'tendencias' as const, label: 'Tendencias', icon: TrendingUp },
  ];

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white flex items-center gap-2"><BarChart3 size={24} /> Analytics</h1>
        <div className="flex items-center gap-3">
          <select value={anio} onChange={e => setAnio(+e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
            {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {/* KPI cards */}
      {r && (
        <div className="grid grid-cols-5 gap-4">
          {[
            { label: `Ventas ${anio}`, value: fmt(r.ventasActual), change: r.variacionVentas, icon: DollarSign, color: 'text-green-400' },
            { label: 'Margen bruto', value: fmt(r.margenActual), change: r.margenAnterior > 0 ? ((r.margenActual / r.margenAnterior - 1) * 100) : 0, icon: TrendingUp, color: 'text-indigo-400' },
            { label: 'Ticket medio', value: fmt(r.ticketMedioActual), change: r.ticketMedioAnterior > 0 ? ((r.ticketMedioActual / r.ticketMedioAnterior - 1) * 100) : 0, icon: ShoppingCart, color: 'text-blue-400' },
            { label: 'Facturas', value: String(r.numFacturasActual), change: r.numFacturasAnterior > 0 ? ((r.numFacturasActual / r.numFacturasAnterior - 1) * 100) : 0, icon: Calendar, color: 'text-orange-400' },
            { label: 'Gastos', value: fmt(r.gastosActual), change: r.gastosAnterior > 0 ? ((r.gastosActual / r.gastosAnterior - 1) * 100) : 0, icon: TrendingDown, color: 'text-red-400' },
          ].map((k, i) => {
            const Icon = k.icon;
            const up = k.change >= 0;
            const Arrow = up ? ArrowUpRight : ArrowDownRight;
            return (
              <div key={i} className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <Icon size={18} className={k.color} />
                  <span className={`text-xs flex items-center gap-0.5 ${k.label === 'Gastos' ? (up ? 'text-red-400' : 'text-green-400') : (up ? 'text-green-400' : 'text-red-400')}`}>
                    <Arrow size={12} />{pct(k.change)}
                  </span>
                </div>
                <div className={`text-xl font-bold ${k.color}`}>{k.value}</div>
                <div className="text-xs text-slate-500 mt-1">{k.label}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800/50 p-1 rounded-lg w-fit">
        {tabs.map(t => {
          const Icon = t.icon;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex items-center gap-1.5 px-4 py-2 rounded-md text-sm transition-colors ${tab === t.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              <Icon size={14} />{t.label}
            </button>
          );
        })}
      </div>

      {/* YoY Tab */}
      {tab === 'yoy' && comparativa && (
        <div className="space-y-4">
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-4">Ventas mensuales: {anio} vs {anio - 1}</h3>
            <div className="space-y-3">
              {comparativa.meses.map((m: any, i: number) => {
                const maxV = Math.max(...comparativa.meses.map((x: any) => Math.max(x.ventasActual, x.ventasAnterior)), 1);
                return (
                  <div key={i} className="flex items-center gap-3">
                    <span className="text-xs text-slate-400 w-8">{MESES_NOMBRE[i]}</span>
                    <div className="flex-1 space-y-1">
                      <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${(m.ventasActual / maxV) * 100}%` }} />
                      </div>
                      <div className="h-3 bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full bg-slate-500 rounded-full" style={{ width: `${(m.ventasAnterior / maxV) * 100}%` }} />
                      </div>
                    </div>
                    <div className="text-right w-28">
                      <div className="text-xs text-indigo-400">{fmt(m.ventasActual)}</div>
                      <div className="text-xs text-slate-500">{fmt(m.ventasAnterior)}</div>
                    </div>
                    <span className={`text-xs w-14 text-right ${m.ventasAnterior > 0 ? ((m.ventasActual / m.ventasAnterior - 1) >= 0 ? 'text-green-400' : 'text-red-400') : 'text-slate-500'}`}>
                      {m.ventasAnterior > 0 ? pct((m.ventasActual / m.ventasAnterior - 1) * 100) : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
              <span className="flex items-center gap-1"><span className="w-3 h-3 bg-indigo-500 rounded" />{anio}</span>
              <span className="flex items-center gap-1"><span className="w-3 h-3 bg-slate-500 rounded" />{anio - 1}</span>
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-4">Margen bruto mensual</h3>
            <div className="grid grid-cols-12 gap-2 items-end" style={{ height: 120 }}>
              {comparativa.meses.map((m: any, i: number) => {
                const maxM = Math.max(...comparativa.meses.map((x: any) => Math.abs(x.margenActual)), 1);
                const h = Math.abs(m.margenActual) / maxM * 100;
                return (
                  <div key={i} className="flex flex-col items-center">
                    <div className={`w-full rounded-t ${m.margenActual >= 0 ? 'bg-green-500' : 'bg-red-500'}`} style={{ height: `${h}%`, minHeight: 2 }} title={fmt(m.margenActual)} />
                    <span className="text-[10px] text-slate-500 mt-1">{MESES_NOMBRE[i]}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Ventas Tab */}
      {tab === 'ventas' && ventas && (
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><Calendar size={16} /> Ventas por día de semana</h3>
            <div className="space-y-2">
              {ventas.porDiaSemana.map((d: any) => {
                const maxD = Math.max(...ventas.porDiaSemana.map((x: any) => x.total), 1);
                return (
                  <div key={d.dia} className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 w-8">{d.dia}</span>
                    <div className="flex-1 h-4 bg-slate-700 rounded overflow-hidden">
                      <div className="h-full bg-blue-500 rounded" style={{ width: `${(d.total / maxD) * 100}%` }} />
                    </div>
                    <span className="text-xs text-white w-20 text-right">{fmt(d.total)}</span>
                    <span className="text-xs text-slate-500 w-10 text-right">{d.count}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><Clock size={16} /> Ventas por hora</h3>
            <div className="flex items-end gap-[2px]" style={{ height: 100 }}>
              {ventas.porHora.filter((_: any, i: number) => i >= 7 && i <= 21).map((h: any) => {
                const maxH = Math.max(...ventas.porHora.map((x: any) => x.total), 1);
                return (
                  <div key={h.hora} className="flex-1 flex flex-col items-center">
                    <div className="w-full bg-indigo-500 rounded-t hover:bg-indigo-400 transition-colors" style={{ height: `${(h.total / maxH) * 100}%`, minHeight: h.total > 0 ? 2 : 0 }} title={`${h.hora}: ${fmt(h.total)}`} />
                    <span className="text-[9px] text-slate-500 mt-1">{h.hora.slice(0, 2)}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><DollarSign size={16} /> Forma de pago</h3>
            {ventas.porFormaPago.length > 0 ? (
              <HBar items={ventas.porFormaPago.map((f: any) => ({ label: f.nombre, value: f.total, pct: ventas.totalVentas > 0 ? (f.total / ventas.totalVentas) * 100 : 0 }))} maxVal={ventas.porFormaPago[0]?.total || 1} />
            ) : <p className="text-slate-500 text-sm">Sin datos</p>}
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><ShoppingCart size={16} /> Por familia</h3>
            {ventas.porFamilia.length > 0 ? (
              <HBar items={ventas.porFamilia.map((f: any) => ({ label: f.nombre, value: f.total, pct: ventas.totalVentas > 0 ? (f.total / ventas.totalVentas) * 100 : 0 }))} maxVal={ventas.porFamilia[0]?.total || 1} />
            ) : <p className="text-slate-500 text-sm">Sin datos</p>}
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-3">Top 15 productos</h3>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {ventas.topProductos.map((p: any, i: number) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 truncate max-w-[250px]"><span className="text-slate-500 mr-1">#{i + 1}</span>{p.nombre}</span>
                  <span className="text-white font-medium">{fmt(p.total)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-3 flex items-center gap-2"><Users size={16} /> Top 15 clientes</h3>
            <div className="space-y-1.5 max-h-64 overflow-y-auto">
              {ventas.topClientes.map((c: any, i: number) => (
                <div key={i} className="flex items-center justify-between text-xs">
                  <span className="text-slate-300 truncate max-w-[250px]"><span className="text-slate-500 mr-1">#{i + 1}</span>{c.nombre}</span>
                  <div className="text-right">
                    <span className="text-white font-medium">{fmt(c.total)}</span>
                    <span className="text-slate-500 ml-2">{c.count} fact.</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tendencias Tab */}
      {tab === 'tendencias' && tendencias && (
        <div className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: 'Ventas 12m', values: tendencias.meses.map((m: any) => m.ventas), color: 'bg-indigo-500', total: tendencias.meses.reduce((s: number, m: any) => s + m.ventas, 0) },
              { label: 'Margen 12m', values: tendencias.meses.map((m: any) => m.margen), color: 'bg-green-500', total: tendencias.meses.reduce((s: number, m: any) => s + m.margen, 0) },
              { label: 'Cobros 12m', values: tendencias.meses.map((m: any) => m.cobros), color: 'bg-blue-500', total: tendencias.meses.reduce((s: number, m: any) => s + m.cobros, 0) },
              { label: 'Clientes nuevos', values: tendencias.meses.map((m: any) => m.clientesNuevos), color: 'bg-purple-500', total: tendencias.meses.reduce((s: number, m: any) => s + m.clientesNuevos, 0) },
            ].map((card, i) => (
              <div key={i} className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
                <div className="text-xs text-slate-400 mb-1">{card.label}</div>
                <div className="text-lg font-bold text-white mb-2">{i < 3 ? fmt(card.total) : card.total}</div>
                <MiniBar values={card.values} color={card.color} />
              </div>
            ))}
          </div>

          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
            <h3 className="text-white font-semibold mb-4">Evolución mensual detallada</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-slate-400 border-b border-slate-700">
                    <th className="text-left pb-2 pr-4">Mes</th>
                    <th className="text-right pb-2 pr-4">Ventas</th>
                    <th className="text-right pb-2 pr-4">Gastos</th>
                    <th className="text-right pb-2 pr-4">Margen</th>
                    <th className="text-right pb-2 pr-4">Facturas</th>
                    <th className="text-right pb-2 pr-4">Ticket medio</th>
                    <th className="text-right pb-2 pr-4">Cobros</th>
                    <th className="text-right pb-2">Clientes +</th>
                  </tr>
                </thead>
                <tbody>
                  {tendencias.meses.map((m: any) => (
                    <tr key={m.mes} className="border-b border-slate-800 hover:bg-slate-700/30">
                      <td className="py-1.5 pr-4 text-slate-300">{m.mes}</td>
                      <td className="text-right pr-4 text-white">{fmt(m.ventas)}</td>
                      <td className="text-right pr-4 text-orange-400">{fmt(m.gastos)}</td>
                      <td className={`text-right pr-4 ${m.margen >= 0 ? 'text-green-400' : 'text-red-400'}`}>{fmt(m.margen)}</td>
                      <td className="text-right pr-4 text-slate-300">{m.numFacturas}</td>
                      <td className="text-right pr-4 text-slate-300">{fmt(m.ticketMedio)}</td>
                      <td className="text-right pr-4 text-blue-400">{fmt(m.cobros)}</td>
                      <td className="text-right text-purple-400">{m.clientesNuevos}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
