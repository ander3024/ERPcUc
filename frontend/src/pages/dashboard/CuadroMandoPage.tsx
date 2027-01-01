import { useState, useEffect, useCallback } from 'react';
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ComposedChart
} from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);
const fmtPct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(1)}%`;

const COLORES = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#ec4899', '#14b8a6', '#6366f1'];

export default function CuadroMandoPage() {
  const [resumen, setResumen] = useState<any>(null);
  const [evolucion, setEvolucion] = useState<any[]>([]);
  const [topClientes, setTopClientes] = useState<any[]>([]);
  const [topArticulos, setTopArticulos] = useState<any[]>([]);
  const [flujoCaja, setFlujoCaja] = useState<any[]>([]);
  const [indicadores, setIndicadores] = useState<any>(null);
  const [comparativa, setComparativa] = useState<any>(null);
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [tab, setTab] = useState<'general' | 'comercial' | 'financiero'>('general');
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [r1, r2, r3, r4, r5, r6, r7] = await Promise.all([
        fetch(`${API}/cuadro-mando/resumen-ejecutivo`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/cuadro-mando/evolucion-ventas?meses=12`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/cuadro-mando/ranking-clientes?limite=10&anio=${anio}`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/cuadro-mando/ranking-articulos?limite=10&anio=${anio}`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/cuadro-mando/flujo-caja?meses=6`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/cuadro-mando/indicadores-rendimiento`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/cuadro-mando/comparativa-periodos?anio1=${anio}&anio2=${anio - 1}`, { headers: headers() }).then(r => r.json())
      ]);
      setResumen(r1);
      setEvolucion(Array.isArray(r2) ? r2 : []);
      setTopClientes(Array.isArray(r3) ? r3 : []);
      setTopArticulos(Array.isArray(r4) ? r4 : []);
      setFlujoCaja(Array.isArray(r5) ? r5 : []);
      setIndicadores(r6);
      setComparativa(r7);
    } catch (err) {
      console.error('Error cargando cuadro de mando:', err);
    }
    setLoading(false);
  }, [anio]);

  useEffect(() => { cargar(); }, [cargar]);

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando cuadro de mando...</div>;

  const fin = resumen?.financiero;
  const com = resumen?.comercial;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Cuadro de Mando Integral</h1>
          <p className="text-sm text-gray-500">Visión 360° del negocio en tiempo real</p>
        </div>
        <div className="flex items-center gap-3">
          <select value={anio} onChange={e => setAnio(Number(e.target.value))} className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
            {[2027, 2026, 2025, 2024, 2023, 2022, 2021].map(a => <option key={a} value={a}>{a}</option>)}
          </select>
          <button onClick={cargar} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Actualizar</button>
        </div>
      </div>

      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {(['general', 'comercial', 'financiero'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}>
            {t === 'general' ? 'Resumen General' : t === 'comercial' ? 'Comercial' : 'Financiero'}
          </button>
        ))}
      </div>

      {tab === 'general' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KPI titulo="Ventas Mes" valor={fmt(fin?.ventasMes || 0)} tendencia={fin?.crecimientoMensual} color="blue" />
            <KPI titulo="Ventas Año" valor={fmt(fin?.ventasAnio || 0)} subtitulo={`${fin?.facturasAnio || 0} facturas`} color="green" />
            <KPI titulo="Pendiente Cobro" valor={fmt(fin?.pendienteCobro || 0)} subtitulo={`${fin?.facturasPendientes || 0} facturas`} color="amber" />
            <KPI titulo="Margen Bruto" valor={fmt(fin?.margenBruto || 0)} subtitulo={`${fin?.margenPct || 0}%`} color="purple" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Evolución Ventas vs Compras</h3>
              <ResponsiveContainer width="100%" height={300}>
                <ComposedChart data={evolucion}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Legend />
                  <Area type="monotone" dataKey="ventas" fill="#3b82f620" stroke="#3b82f6" name="Ventas" />
                  <Area type="monotone" dataKey="compras" fill="#ef444420" stroke="#ef4444" name="Compras" />
                  <Line type="monotone" dataKey="margen" stroke="#10b981" strokeWidth={2} name="Margen" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Flujo de Caja</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={flujoCaja}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Legend />
                  <Bar dataKey="cobros" fill="#10b981" name="Cobros" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pagos" fill="#ef4444" name="Pagos" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {indicadores && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <IndicadorCard titulo="Tasa de Cobro" valor={`${indicadores.tasaCobro}%`} icono="💰" desc="Facturas cobradas / emitidas (30d)" />
              <IndicadorCard titulo="DSO" valor={`${indicadores.dso} días`} icono="📅" desc="Días promedio de cobro" />
              <IndicadorCard titulo="Tasa Conversión" valor={`${indicadores.tasaConversion}%`} icono="🎯" desc="Presupuestos aceptados" />
              <IndicadorCard titulo="Ticket Medio" valor={fmt(com?.ticketMedio || 0)} icono="🧾" desc="Importe medio por factura" />
            </div>
          )}

          {comparativa && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Comparativa {comparativa.anio2} vs {comparativa.anio1}</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={comparativa.comparativa}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Legend />
                  <Bar dataKey={`${comparativa.anio1}`} fill="#3b82f6" name={`${comparativa.anio1}`} radius={[4, 4, 0, 0]} />
                  <Bar dataKey={`${comparativa.anio2}`} fill="#94a3b8" name={`${comparativa.anio2}`} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </>
      )}

      {tab === 'comercial' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KPI titulo="Clientes Activos" valor={String(com?.clientesActivos || 0)} color="blue" />
            <KPI titulo="Artículos" valor={String(com?.articulosActivos || 0)} color="green" />
            <KPI titulo="Pedidos Pendientes" valor={String(com?.pedidosPendientes || 0)} color="amber" />
            <KPI titulo="Presupuestos Abiertos" valor={String(com?.presupuestosAbiertos || 0)} color="purple" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Top 10 Clientes ({anio})</h3>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={topClientes} layout="vertical" margin={{ left: 100 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="nombre" tick={{ fontSize: 11 }} width={100} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Bar dataKey="total" fill="#3b82f6" name="Facturado" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Top 10 Artículos ({anio})</h3>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={topArticulos} layout="vertical" margin={{ left: 100 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <YAxis type="category" dataKey="nombre" tick={{ fontSize: 11 }} width={100} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Bar dataKey="total" fill="#10b981" name="Vendido" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Distribución por Clientes</h3>
            <div className="flex flex-col lg:flex-row items-center gap-6">
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={topClientes.slice(0, 8)} dataKey="total" nameKey="nombre" cx="50%" cy="50%" outerRadius={110} label={({ nombre, percent }: any) => `${nombre?.substring(0, 12)} (${(percent * 100).toFixed(0)}%)`}>
                    {topClientes.slice(0, 8).map((_: any, i: number) => <Cell key={i} fill={COLORES[i % COLORES.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v: number) => fmt(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5 overflow-x-auto">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Detalle Clientes</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b dark:border-gray-700">
                  <th className="text-left py-2 px-3">Cliente</th>
                  <th className="text-right py-2 px-3">Facturas</th>
                  <th className="text-right py-2 px-3">Total</th>
                  <th className="text-right py-2 px-3">Pagado</th>
                  <th className="text-right py-2 px-3">Deuda</th>
                  <th className="text-right py-2 px-3">Ticket Medio</th>
                </tr>
              </thead>
              <tbody>
                {topClientes.map((c: any) => (
                  <tr key={c.id} className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700">
                    <td className="py-2 px-3 font-medium">{c.nombre}</td>
                    <td className="py-2 px-3 text-right">{c.facturas}</td>
                    <td className="py-2 px-3 text-right font-medium">{fmt(c.total)}</td>
                    <td className="py-2 px-3 text-right text-green-600">{fmt(c.pagado)}</td>
                    <td className="py-2 px-3 text-right text-red-600">{fmt(c.deuda)}</td>
                    <td className="py-2 px-3 text-right">{fmt(c.ticketMedio)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === 'financiero' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KPI titulo="Cobros Mes" valor={fmt(fin?.cobrosMes || 0)} color="green" />
            <KPI titulo="Gastos Mes" valor={fmt(fin?.gastosMes || 0)} color="red" />
            <KPI titulo="Margen Bruto" valor={fmt(fin?.margenBruto || 0)} subtitulo={`${fin?.margenPct}%`} color="blue" />
            <KPI titulo="Crecimiento" valor={fmtPct(fin?.crecimientoMensual || 0)} subtitulo="vs mes anterior" color={fin?.crecimientoMensual >= 0 ? 'green' : 'red'} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Evolución Cobros</h3>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={evolucion}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Area type="monotone" dataKey="cobrado" fill="#10b98130" stroke="#10b981" strokeWidth={2} name="Cobrado" />
                  <Area type="monotone" dataKey="ventas" fill="#3b82f620" stroke="#3b82f6" strokeWidth={1} strokeDasharray="5 5" name="Facturado" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Flujo Neto de Caja</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={flujoCaja}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="mes" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} tickFormatter={v => `${(v / 1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Line type="monotone" dataKey="neto" stroke="#8b5cf6" strokeWidth={3} name="Flujo Neto" dot={{ fill: '#8b5cf6', r: 5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {indicadores && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Indicadores de Rendimiento</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <GaugeCard titulo="Tasa de Cobro" valor={indicadores.tasaCobro} max={100} sufijo="%" color="#10b981" desc="Objetivo: >80%" />
                <GaugeCard titulo="DSO (Días de Cobro)" valor={indicadores.dso} max={90} sufijo=" días" color={indicadores.dso > 60 ? '#ef4444' : '#3b82f6'} desc="Objetivo: <45 días" />
                <GaugeCard titulo="Conversión Presupuestos" valor={indicadores.tasaConversion} max={100} sufijo="%" color="#8b5cf6" desc={`${indicadores.presupuestosConvertidos}/${indicadores.totalPresupuestos}`} />
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function KPI({ titulo, valor, subtitulo, tendencia, color }: { titulo: string; valor: string; subtitulo?: string; tendencia?: number; color: string }) {
  const bg: Record<string, string> = { blue: 'bg-blue-50 dark:bg-blue-900/20', green: 'bg-green-50 dark:bg-green-900/20', amber: 'bg-amber-50 dark:bg-amber-900/20', red: 'bg-red-50 dark:bg-red-900/20', purple: 'bg-purple-50 dark:bg-purple-900/20' };
  const text: Record<string, string> = { blue: 'text-blue-600', green: 'text-green-600', amber: 'text-amber-600', red: 'text-red-600', purple: 'text-purple-600' };
  return (
    <div className={`${bg[color] || bg.blue} rounded-xl p-4`}>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{titulo}</p>
      <p className={`text-xl md:text-2xl font-bold mt-1 ${text[color] || text.blue}`}>{valor}</p>
      <div className="flex items-center gap-2 mt-1">
        {tendencia !== undefined && (
          <span className={`text-xs font-medium ${tendencia >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {tendencia >= 0 ? '↑' : '↓'} {Math.abs(tendencia).toFixed(1)}%
          </span>
        )}
        {subtitulo && <span className="text-xs text-gray-500">{subtitulo}</span>}
      </div>
    </div>
  );
}

function IndicadorCard({ titulo, valor, icono, desc }: { titulo: string; valor: string; icono: string; desc: string }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4 text-center">
      <span className="text-2xl">{icono}</span>
      <p className="text-lg font-bold text-gray-900 dark:text-white mt-2">{valor}</p>
      <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{titulo}</p>
      <p className="text-xs text-gray-500 mt-1">{desc}</p>
    </div>
  );
}

function GaugeCard({ titulo, valor, max, sufijo, color, desc }: { titulo: string; valor: number; max: number; sufijo: string; color: string; desc: string }) {
  const pct = Math.min(valor / max * 100, 100);
  return (
    <div className="text-center">
      <div className="relative w-32 h-32 mx-auto">
        <svg viewBox="0 0 36 36" className="w-32 h-32 transform -rotate-90">
          <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#e5e7eb" strokeWidth="3" />
          <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke={color} strokeWidth="3" strokeDasharray={`${pct}, 100`} strokeLinecap="round" />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-lg font-bold text-gray-900 dark:text-white">{valor}{sufijo}</span>
        </div>
      </div>
      <p className="font-medium text-gray-900 dark:text-white mt-2">{titulo}</p>
      <p className="text-xs text-gray-500">{desc}</p>
    </div>
  );
}
