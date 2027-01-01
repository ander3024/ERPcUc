import { useState, useEffect, useCallback } from 'react';
import {
  DollarSign, Receipt, TrendingUp, Clock, Users, Package,
  BarChart3, Calendar, RefreshCw, ChevronDown
} from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const COLORES = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#ec4899','#06b6d4','#f97316','#84cc16','#6366f1'];

const fmt = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtK = (n: number) => {
  if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
  return n.toFixed(0);
};
const fmtEur = (n: number) => fmt(n) + ' €';

// ─── Interfaces ───
interface KpiData { totalFacturado: number; totalCobrado: number; numFacturas: number; ticketMedio: number; margenPct: number; dso: number; conversionPresupuesto: number; numClientes: number; totalCompras: number; }
interface MesMensual { mes: number; mesNombre: string; facturado: number; cobrado: number; }
interface ClienteTop { nombre: string; total: number; numFacturas: number; }
interface ArticuloTop { nombre: string; cantidad: number; total: number; }
interface MesMargen { mes: number; mesNombre: string; ventas: number; compras: number; margen: number; }
interface BucketCartera { rango: string; count: number; total: number; }
interface MesComp { mes: number; mesNombre: string; total: number; }
interface AgenteVentas { nombre: string; total: number; numFacturas: number; }
interface AbcCliente { nombre: string; total: number; porcentaje: number; acumulado: number; clasificacion: string; }
interface FamiliaVentas { nombre: string; total: number; }

// ─── Skeleton ───
function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-700 rounded-lg ${className}`} />;
}

function CardSkeleton() {
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
      <Skeleton className="h-4 w-24 mb-3" />
      <Skeleton className="h-8 w-32 mb-2" />
      <Skeleton className="h-3 w-20" />
    </div>
  );
}

function ChartSkeleton({ height = 'h-72' }: { height?: string }) {
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
      <Skeleton className="h-5 w-48 mb-4" />
      <Skeleton className={`w-full ${height}`} />
    </div>
  );
}

// ─── SVG Bar Chart: Monthly Sales ───
function BarChartMensual({ data }: { data: MesMensual[] }) {
  const W = 800, H = 380, padL = 60, padR = 20, padT = 20, padB = 40;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const maxVal = Math.max(...data.map(d => Math.max(d.facturado, d.cobrado)), 1);
  const niceMax = Math.ceil(maxVal / Math.pow(10, Math.floor(Math.log10(maxVal || 1)))) * Math.pow(10, Math.floor(Math.log10(maxVal || 1)));
  const gridLines = 5;
  const barGroupW = chartW / data.length;
  const barW = barGroupW * 0.35;
  const gap = barGroupW * 0.05;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      <defs>
        <linearGradient id="gradBlue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
        <linearGradient id="gradEmerald" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#34d399" />
          <stop offset="100%" stopColor="#10b981" />
        </linearGradient>
      </defs>
      {/* Grid lines */}
      {Array.from({ length: gridLines + 1 }, (_, i) => {
        const y = padT + (chartH / gridLines) * i;
        const val = niceMax - (niceMax / gridLines) * i;
        return (
          <g key={i}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#1e293b" strokeDasharray="4" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="11">{fmtK(val)}</text>
          </g>
        );
      })}
      {/* Axis */}
      <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke="#334155" />
      <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="#334155" />
      {/* Bars */}
      {data.map((d, i) => {
        const x = padL + barGroupW * i;
        const hFact = (d.facturado / niceMax) * chartH;
        const hCob = (d.cobrado / niceMax) * chartH;
        const cx = x + barGroupW / 2;
        return (
          <g key={i}>
            <rect x={cx - barW - gap / 2} y={H - padB - hFact} width={barW} height={hFact} fill="url(#gradBlue)" rx="3">
              <title>{d.mesNombre}: Facturado {fmt(d.facturado)} EUR</title>
            </rect>
            <rect x={cx + gap / 2} y={H - padB - hCob} width={barW} height={hCob} fill="url(#gradEmerald)" rx="3">
              <title>{d.mesNombre}: Cobrado {fmt(d.cobrado)} EUR</title>
            </rect>
            <text x={cx} y={H - padB + 16} textAnchor="middle" fill="#94a3b8" fontSize="11">{d.mesNombre}</text>
          </g>
        );
      })}
      {/* Legend */}
      <rect x={W - 200} y={6} width={12} height={12} fill="url(#gradBlue)" rx="2" />
      <text x={W - 184} y={16} fill="#94a3b8" fontSize="11">Facturado</text>
      <rect x={W - 110} y={6} width={12} height={12} fill="url(#gradEmerald)" rx="2" />
      <text x={W - 94} y={16} fill="#94a3b8" fontSize="11">Cobrado</text>
    </svg>
  );
}

// ─── SVG Horizontal Bar Chart ───
function HBarChart({ items, color = '#3b82f6', labelWidth = 130 }: { items: { nombre: string; total: number }[]; color?: string; labelWidth?: number }) {
  const W = 500, barH = 26, gap = 6, padL = labelWidth, padR = 70, padT = 5;
  const H = padT + items.length * (barH + gap);
  const maxVal = Math.max(...items.map(d => d.total), 1);
  const barArea = W - padL - padR;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {items.map((d, i) => {
        const y = padT + i * (barH + gap);
        const bw = (d.total / maxVal) * barArea;
        const label = d.nombre.length > 18 ? d.nombre.slice(0, 17) + '...' : d.nombre;
        return (
          <g key={i}>
            <text x={padL - 8} y={y + barH / 2 + 4} textAnchor="end" fill="#cbd5e1" fontSize="11">{label}</text>
            <rect x={padL} y={y} width={Math.max(bw, 2)} height={barH} fill={color} rx="4" opacity="0.85">
              <title>{d.nombre}: {fmt(d.total)} EUR</title>
            </rect>
            <text x={padL + bw + 6} y={y + barH / 2 + 4} fill="#e2e8f0" fontSize="11" fontWeight="600">{fmtK(d.total)}</text>
          </g>
        );
      })}
    </svg>
  );
}

// ─── SVG Donut Chart ───
function DonutChart({ data }: { data: FamiliaVentas[] }) {
  const total = data.reduce((s, d) => s + d.total, 0) || 1;
  const cx = 120, cy = 120, r = 90, strokeW = 35;
  const circumference = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 240 240" className="w-48 h-48">
        {data.map((d, i) => {
          const pct = d.total / total;
          const dashLen = pct * circumference;
          const dashOffset = -offset * circumference;
          offset += pct;
          return (
            <circle
              key={i}
              cx={cx} cy={cy} r={r}
              fill="none"
              stroke={COLORES[i % COLORES.length]}
              strokeWidth={strokeW}
              strokeDasharray={`${dashLen} ${circumference - dashLen}`}
              strokeDashoffset={dashOffset}
              transform={`rotate(-90 ${cx} ${cy})`}
            >
              <title>{d.nombre}: {fmt(d.total)} EUR ({(pct * 100).toFixed(1)}%)</title>
            </circle>
          );
        })}
        <text x={cx} y={cy - 6} textAnchor="middle" fill="#e2e8f0" fontSize="16" fontWeight="700">{fmtK(total)}</text>
        <text x={cx} y={cy + 12} textAnchor="middle" fill="#94a3b8" fontSize="10">Total</text>
      </svg>
      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-3 justify-center">
        {data.slice(0, 8).map((d, i) => (
          <div key={i} className="flex items-center gap-1.5 text-xs text-slate-400">
            <span className="w-2.5 h-2.5 rounded-full inline-block" style={{ backgroundColor: COLORES[i % COLORES.length] }} />
            {d.nombre.length > 15 ? d.nombre.slice(0, 14) + '...' : d.nombre}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── SVG Line Chart: Margin ───
function LineChartMargen({ data }: { data: MesMargen[] }) {
  const W = 800, H = 350, padL = 60, padR = 20, padT = 20, padB = 40;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const allVals = data.flatMap(d => [d.ventas, d.compras, d.margen]);
  const minVal = Math.min(...allVals, 0);
  const maxVal = Math.max(...allVals, 1);
  const range = maxVal - minVal || 1;
  const niceRange = Math.ceil(range / Math.pow(10, Math.floor(Math.log10(range)))) * Math.pow(10, Math.floor(Math.log10(range)));
  const niceMin = Math.floor(minVal / (niceRange / 5)) * (niceRange / 5);
  const niceMax = niceMin + niceRange;
  const gridLines = 5;

  const toX = (i: number) => padL + (i / Math.max(data.length - 1, 1)) * chartW;
  const toY = (v: number) => padT + chartH - ((v - niceMin) / (niceMax - niceMin || 1)) * chartH;

  const buildPath = (key: 'ventas' | 'compras' | 'margen') =>
    data.map((d, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(d[key]).toFixed(1)}`).join(' ');

  const areaPath = (key: 'margen') => {
    const line = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(d[key]).toFixed(1)}`).join(' ');
    const baseline = toY(0);
    return `${line} L${toX(data.length - 1).toFixed(1)},${baseline} L${toX(0).toFixed(1)},${baseline} Z`;
  };

  const series: { key: 'ventas' | 'compras' | 'margen'; color: string; label: string }[] = [
    { key: 'ventas', color: '#3b82f6', label: 'Ventas' },
    { key: 'compras', color: '#ef4444', label: 'Compras' },
    { key: 'margen', color: '#10b981', label: 'Margen' },
  ];

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {/* Grid */}
      {Array.from({ length: gridLines + 1 }, (_, i) => {
        const y = padT + (chartH / gridLines) * i;
        const val = niceMax - ((niceMax - niceMin) / gridLines) * i;
        return (
          <g key={i}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#1e293b" strokeDasharray="4" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="11">{fmtK(val)}</text>
          </g>
        );
      })}
      <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke="#334155" />
      <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="#334155" />
      {/* Zero line */}
      {niceMin < 0 && <line x1={padL} y1={toY(0)} x2={W - padR} y2={toY(0)} stroke="#475569" strokeDasharray="6" />}
      {/* Margin area fill */}
      {data.length > 1 && <path d={areaPath('margen')} fill="#10b981" opacity="0.1" />}
      {/* Lines */}
      {series.map(s => (
        data.length > 1 && <path key={s.key} d={buildPath(s.key)} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      ))}
      {/* Dots */}
      {series.map(s => data.map((d, i) => (
        <circle key={`${s.key}-${i}`} cx={toX(i)} cy={toY(d[s.key])} r="3.5" fill={s.color} stroke="#0f172a" strokeWidth="1.5">
          <title>{d.mesNombre}: {s.label} {fmt(d[s.key])} EUR</title>
        </circle>
      )))}
      {/* X labels */}
      {data.map((d, i) => (
        <text key={i} x={toX(i)} y={H - padB + 16} textAnchor="middle" fill="#94a3b8" fontSize="11">{d.mesNombre}</text>
      ))}
      {/* Legend */}
      {series.map((s, i) => (
        <g key={s.key}>
          <line x1={W - 220 + i * 80} y1={10} x2={W - 208 + i * 80} y2={10} stroke={s.color} strokeWidth="3" strokeLinecap="round" />
          <text x={W - 204 + i * 80} y={14} fill="#94a3b8" fontSize="11">{s.label}</text>
        </g>
      ))}
    </svg>
  );
}

// ─── SVG Line Chart: YoY Comparison ───
function LineChartYoY({ actual, anterior, yearActual, yearAnterior }: { actual: MesComp[]; anterior: MesComp[]; yearActual: number; yearAnterior: number }) {
  const W = 800, H = 320, padL = 60, padR = 20, padT = 20, padB = 40;
  const chartW = W - padL - padR;
  const chartH = H - padT - padB;
  const allVals = [...actual.map(d => d.total), ...anterior.map(d => d.total)];
  const maxVal = Math.max(...allVals, 1);
  const niceMax = Math.ceil(maxVal / Math.pow(10, Math.floor(Math.log10(maxVal || 1)))) * Math.pow(10, Math.floor(Math.log10(maxVal || 1)));
  const gridLines = 5;

  const toX = (i: number) => padL + (i / Math.max(actual.length - 1, 1)) * chartW;
  const toY = (v: number) => padT + chartH - (v / niceMax) * chartH;
  const buildPath = (arr: MesComp[]) =>
    arr.map((d, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(d.total).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
      {Array.from({ length: gridLines + 1 }, (_, i) => {
        const y = padT + (chartH / gridLines) * i;
        const val = niceMax - (niceMax / gridLines) * i;
        return (
          <g key={i}>
            <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="#1e293b" strokeDasharray="4" />
            <text x={padL - 8} y={y + 4} textAnchor="end" fill="#94a3b8" fontSize="11">{fmtK(val)}</text>
          </g>
        );
      })}
      <line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke="#334155" />
      <line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke="#334155" />
      {/* Area fills */}
      {actual.length > 1 && (
        <path d={`${buildPath(actual)} L${toX(actual.length - 1).toFixed(1)},${H - padB} L${toX(0).toFixed(1)},${H - padB} Z`} fill="#3b82f6" opacity="0.08" />
      )}
      {anterior.length > 1 && (
        <path d={`${buildPath(anterior)} L${toX(anterior.length - 1).toFixed(1)},${H - padB} L${toX(0).toFixed(1)},${H - padB} Z`} fill="#94a3b8" opacity="0.06" />
      )}
      {/* Lines */}
      {anterior.length > 1 && <path d={buildPath(anterior)} fill="none" stroke="#64748b" strokeWidth="2" strokeDasharray="6" strokeLinecap="round" />}
      {actual.length > 1 && <path d={buildPath(actual)} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
      {/* Dots */}
      {anterior.map((d, i) => (
        <circle key={`a-${i}`} cx={toX(i)} cy={toY(d.total)} r="3" fill="#64748b" stroke="#0f172a" strokeWidth="1.5">
          <title>{d.mesNombre} {yearAnterior}: {fmt(d.total)} EUR</title>
        </circle>
      ))}
      {actual.map((d, i) => (
        <circle key={`c-${i}`} cx={toX(i)} cy={toY(d.total)} r="3.5" fill="#3b82f6" stroke="#0f172a" strokeWidth="1.5">
          <title>{d.mesNombre} {yearActual}: {fmt(d.total)} EUR</title>
        </circle>
      ))}
      {/* X labels */}
      {actual.map((d, i) => (
        <text key={i} x={toX(i)} y={H - padB + 16} textAnchor="middle" fill="#94a3b8" fontSize="11">{d.mesNombre}</text>
      ))}
      {/* Legend */}
      <line x1={W - 180} y1={10} x2={W - 168} y2={10} stroke="#3b82f6" strokeWidth="3" strokeLinecap="round" />
      <text x={W - 164} y={14} fill="#94a3b8" fontSize="11">{yearActual}</text>
      <line x1={W - 110} y1={10} x2={W - 98} y2={10} stroke="#64748b" strokeWidth="2" strokeDasharray="4" strokeLinecap="round" />
      <text x={W - 94} y={14} fill="#94a3b8" fontSize="11">{yearAnterior}</text>
    </svg>
  );
}

// ─── AR Aging Bars ───
function AgingBars({ buckets, totalPendiente }: { buckets: BucketCartera[]; totalPendiente: number }) {
  const maxVal = Math.max(...buckets.map(b => b.total), 1);
  const agingColors = ['#10b981', '#f59e0b', '#f97316', '#ef4444'];

  return (
    <div>
      <div className="flex items-baseline justify-between mb-4">
        <span className="text-sm text-slate-400">Total pendiente</span>
        <span className="text-xl font-bold text-white">{fmtEur(totalPendiente)}</span>
      </div>
      <div className="space-y-3">
        {buckets.map((b, i) => {
          const pct = (b.total / maxVal) * 100;
          return (
            <div key={i}>
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-slate-300 font-medium">{b.rango}</span>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">{b.count} fact.</span>
                  <span className="text-sm font-semibold text-white">{fmtEur(b.total)}</span>
                </div>
              </div>
              <div className="w-full h-5 bg-slate-700/50 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{ width: `${Math.max(pct, 1)}%`, backgroundColor: agingColors[i] || '#ef4444' }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main Component ───
export default function BIPage() {
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [loading, setLoading] = useState(true);

  // Data state
  const [kpis, setKpis] = useState<KpiData | null>(null);
  const [ventasMensual, setVentasMensual] = useState<MesMensual[]>([]);
  const [topClientes, setTopClientes] = useState<ClienteTop[]>([]);
  const [topArticulos, setTopArticulos] = useState<ArticuloTop[]>([]);
  const [margenBruto, setMargenBruto] = useState<MesMargen[]>([]);
  const [cartera, setCartera] = useState<{ buckets: BucketCartera[]; totalPendiente: number }>({ buckets: [], totalPendiente: 0 });
  const [comparativa, setComparativa] = useState<{ actual: MesComp[]; anterior: MesComp[]; yearActual: number; yearAnterior: number }>({ actual: [], anterior: [], yearActual: currentYear, yearAnterior: currentYear - 1 });
  const [agentes, setAgentes] = useState<AgenteVentas[]>([]);
  const [abcClientes, setAbcClientes] = useState<AbcCliente[]>([]);
  const [familias, setFamilias] = useState<FamiliaVentas[]>([]);
  const [embudo, setEmbudo] = useState<any>(null);
  const [rentabilidad, setRentabilidad] = useState<any>(null);
  const [agingProv, setAgingProv] = useState<any>(null);
  const [rentProyectos, setRentProyectos] = useState<any>(null);
  const [velocidad, setVelocidad] = useState<any>(null);
  const [compCompleta, setCompCompleta] = useState<any>(null);

  const fetchAll = useCallback(async (y: number) => {
    setLoading(true);
    const h = { headers: hdrs() };
    try {
      const [
        rKpi, rMensual, rClientes, rArticulos, rMargen,
        rCartera, rComp, rAgentes, rAbc, rFamilias, rEmbudo,
        rRent, rAgingP, rRentProy, rVeloc
      ] = await Promise.all([
        fetch(`${API}/bi/kpis?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/ventas-mensual?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/top-clientes?limit=10&year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/top-articulos?limit=10&year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/margen-bruto?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/evolucion-cartera`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/comparativa-periodos?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/ventas-por-agente?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/abc-clientes?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/ventas-por-familia?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/embudo-ventas?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/rentabilidad-clientes?year=${y}&limit=15`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/aging-proveedores`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/rentabilidad-proyectos`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/velocidad-ventas?year=${y}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/comparativa-completa?year1=${y-1}&year2=${y}`, h).then(r => r.ok ? r.json() : null),
      ]);
      if (rKpi) setKpis(rKpi);
      if (rMensual?.meses) setVentasMensual(rMensual.meses);
      if (rClientes?.clientes) setTopClientes(rClientes.clientes);
      if (rArticulos?.articulos) setTopArticulos(rArticulos.articulos);
      if (rMargen?.meses) setMargenBruto(rMargen.meses);
      if (rCartera) setCartera(rCartera);
      if (rComp) setComparativa(rComp);
      if (rAgentes?.agentes) setAgentes(rAgentes.agentes);
      if (rAbc?.clientes) setAbcClientes(rAbc.clientes);
      if (rFamilias?.familias) setFamilias(rFamilias.familias);
      if (rEmbudo) setEmbudo(rEmbudo);
      if (rRent) setRentabilidad(rRent);
      if (rAgingP) setAgingProv(rAgingP);
      if (rRentProy) setRentProyectos(rRentProy);
      if (rVeloc) setVelocidad(rVeloc);
    } catch (e: any) {
      toast.error('Error cargando datos BI: ' + (e.message || 'Error desconocido'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(year); }, [year, fetchAll]);

  const handleYearChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setYear(parseInt(e.target.value));
  };

  const yearOptions = Array.from({ length: currentYear - 2019 }, (_, i) => currentYear - i);

  // ─── ABC classification colors ───
  const abcColor = (c: string) => {
    if (c === 'A') return 'text-emerald-400';
    if (c === 'B') return 'text-yellow-400';
    return 'text-red-400';
  };
  const abcBg = (c: string) => {
    if (c === 'A') return 'bg-emerald-500/10';
    if (c === 'B') return 'bg-yellow-500/10';
    return 'bg-red-500/10';
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <BarChart3 className="w-7 h-7 text-blue-400" />
            Business Intelligence
          </h1>
          <p className="text-sm text-slate-400 mt-1">Panel de analisis y metricas del negocio</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={year}
              onChange={handleYearChange}
              className="appearance-none bg-slate-800 border border-slate-700 rounded-lg pl-9 pr-8 py-2 text-sm text-white focus:outline-none focus:border-blue-500 cursor-pointer"
            >
              {yearOptions.map(y => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-slate-400 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          <button
            onClick={() => fetchAll(year)}
            className="p-2 bg-slate-800 border border-slate-700 rounded-lg text-slate-400 hover:text-white hover:border-slate-600 transition-colors"
            title="Actualizar datos"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Row 1: KPI Cards */}
      {loading && !kpis ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1,2,3,4].map(i => <CardSkeleton key={i} />)}
        </div>
      ) : kpis && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-blue-500/10 rounded-lg"><DollarSign className="w-4 h-4 text-blue-400" /></div>
              <span className="text-sm text-slate-400">Facturacion Total</span>
            </div>
            <p className="text-2xl font-bold text-white">{fmtEur(kpis.totalFacturado)}</p>
            <p className="text-xs text-slate-500 mt-1">{kpis.numFacturas} facturas | Cobrado: {fmtEur(kpis.totalCobrado)}</p>
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-emerald-500/10 rounded-lg"><Receipt className="w-4 h-4 text-emerald-400" /></div>
              <span className="text-sm text-slate-400">Ticket Medio</span>
            </div>
            <p className="text-2xl font-bold text-white">{fmtEur(kpis.ticketMedio)}</p>
            <p className="text-xs text-slate-500 mt-1">{kpis.numClientes} clientes activos</p>
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-purple-500/10 rounded-lg"><TrendingUp className="w-4 h-4 text-purple-400" /></div>
              <span className="text-sm text-slate-400">Margen Bruto</span>
            </div>
            <p className={`text-2xl font-bold ${kpis.margenPct > 20 ? 'text-emerald-400' : kpis.margenPct > 10 ? 'text-yellow-400' : 'text-red-400'}`}>
              {kpis.margenPct.toFixed(1)}%
            </p>
            <p className="text-xs text-slate-500 mt-1">Compras: {fmtEur(kpis.totalCompras)}</p>
          </div>

          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <div className="p-2 bg-orange-500/10 rounded-lg"><Clock className="w-4 h-4 text-orange-400" /></div>
              <span className="text-sm text-slate-400">DSO (Dias de Cobro)</span>
            </div>
            <p className="text-2xl font-bold text-white">{kpis.dso} dias</p>
            <p className="text-xs text-slate-500 mt-1">Conversion presup.: {kpis.conversionPresupuesto.toFixed(1)}%</p>
          </div>
        </div>
      )}

      {/* Row 2: Monthly Sales + Top Clients */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {loading && ventasMensual.length === 0 ? (
          <>
            <ChartSkeleton height="h-80" />
            <ChartSkeleton height="h-80" />
          </>
        ) : (
          <>
            <div className="lg:col-span-2 bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-white mb-4">Ventas Mensuales {year}</h3>
              {ventasMensual.length > 0 ? (
                <BarChartMensual data={ventasMensual} />
              ) : (
                <p className="text-sm text-slate-500 text-center py-16">Sin datos de ventas mensuales</p>
              )}
            </div>

            <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                <Users className="w-4 h-4 text-blue-400" />
                Top 10 Clientes
              </h3>
              {topClientes.length > 0 ? (
                <HBarChart items={topClientes} color="#3b82f6" labelWidth={120} />
              ) : (
                <p className="text-sm text-slate-500 text-center py-16">Sin datos de clientes</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Row 3: Donut (Familias) + Margin Line Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {loading && familias.length === 0 ? (
          <>
            <ChartSkeleton height="h-72" />
            <ChartSkeleton height="h-72" />
          </>
        ) : (
          <>
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                <Package className="w-4 h-4 text-emerald-400" />
                Ventas por Familia
              </h3>
              {familias.length > 0 ? (
                <DonutChart data={familias} />
              ) : (
                <p className="text-sm text-slate-500 text-center py-16">Sin datos de familias</p>
              )}
            </div>

            <div className="lg:col-span-2 bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-white mb-4">Evolucion del Margen Bruto {year}</h3>
              {margenBruto.length > 0 ? (
                <LineChartMargen data={margenBruto} />
              ) : (
                <p className="text-sm text-slate-500 text-center py-16">Sin datos de margen</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Row 4: ABC Analysis + AR Aging */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading && abcClientes.length === 0 ? (
          <>
            <ChartSkeleton height="h-96" />
            <ChartSkeleton height="h-96" />
          </>
        ) : (
          <>
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-white mb-4">Analisis ABC - Pareto Clientes</h3>
              {abcClientes.length > 0 ? (
                <div className="overflow-auto max-h-[420px]">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-slate-800">
                      <tr className="border-b border-slate-700">
                        <th className="text-left py-2 px-2 text-slate-400 font-medium w-8">#</th>
                        <th className="text-left py-2 px-2 text-slate-400 font-medium">Cliente</th>
                        <th className="text-right py-2 px-2 text-slate-400 font-medium">Total</th>
                        <th className="text-right py-2 px-2 text-slate-400 font-medium">%</th>
                        <th className="text-right py-2 px-2 text-slate-400 font-medium">Acum.</th>
                        <th className="text-center py-2 px-2 text-slate-400 font-medium">Clasif.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {abcClientes.slice(0, 20).map((c, i) => (
                        <tr key={i} className={`border-b border-slate-700/50 ${abcBg(c.clasificacion)}`}>
                          <td className="py-2 px-2 text-slate-500 text-xs">{i + 1}</td>
                          <td className="py-2 px-2 text-slate-300 truncate max-w-[200px]">{c.nombre}</td>
                          <td className="py-2 px-2 text-right text-white font-medium">{fmtEur(c.total)}</td>
                          <td className="py-2 px-2 text-right text-slate-400">{c.porcentaje.toFixed(1)}%</td>
                          <td className="py-2 px-2 text-right text-slate-400">{c.acumulado.toFixed(1)}%</td>
                          <td className="py-2 px-2 text-center">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${abcColor(c.clasificacion)}`}>
                              {c.clasificacion}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-sm text-slate-500 text-center py-16">Sin datos ABC</p>
              )}
            </div>

            <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                <Clock className="w-4 h-4 text-orange-400" />
                Cartera - Antiguedad de Saldos
              </h3>
              {cartera.buckets.length > 0 ? (
                <AgingBars buckets={cartera.buckets} totalPendiente={cartera.totalPendiente} />
              ) : (
                <p className="text-sm text-slate-500 text-center py-16">Sin datos de cartera</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Row 5: YoY Comparison + Sales by Agent */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {loading && comparativa.actual.length === 0 ? (
          <>
            <ChartSkeleton height="h-72" />
            <ChartSkeleton height="h-72" />
          </>
        ) : (
          <>
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-white mb-4">
                Comparativa Interanual ({comparativa.yearAnterior} vs {comparativa.yearActual})
              </h3>
              {comparativa.actual.length > 0 ? (
                <LineChartYoY
                  actual={comparativa.actual}
                  anterior={comparativa.anterior}
                  yearActual={comparativa.yearActual}
                  yearAnterior={comparativa.yearAnterior}
                />
              ) : (
                <p className="text-sm text-slate-500 text-center py-16">Sin datos comparativos</p>
              )}
            </div>

            <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
              <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
                <Users className="w-4 h-4 text-purple-400" />
                Ventas por Agente Comercial
              </h3>
              {agentes.length > 0 ? (
                <HBarChart items={agentes} color="#8b5cf6" labelWidth={120} />
              ) : (
                <p className="text-sm text-slate-500 text-center py-16">Sin datos de agentes</p>
              )}
            </div>
          </>
        )}
      </div>

      {/* Sales Funnel */}
      {!loading && embudo && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-purple-400" />
            Embudo de ventas {year}
          </h3>
          <div className="grid grid-cols-2 gap-6">
            {/* Funnel visualization */}
            <div className="space-y-2">
              {(() => {
                const maxTotal = Math.max(...embudo.etapas.map((e: any) => e.total), 1);
                const colors = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981'];
                return embudo.etapas.map((etapa: any, i: number) => {
                  const pct = (etapa.total / maxTotal) * 100;
                  return (
                    <div key={i}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm text-slate-300 font-medium">{etapa.nombre}</span>
                        <span className="text-sm text-white font-semibold">{etapa.total} — {fmtEur(etapa.importe)}</span>
                      </div>
                      <div className="relative h-8 bg-slate-700/50 rounded-lg overflow-hidden flex items-center justify-center">
                        <div className="absolute left-0 top-0 h-full rounded-lg transition-all duration-700" style={{ width: `${pct}%`, backgroundColor: colors[i], opacity: 0.7 }} />
                        <span className="relative text-xs text-white font-medium z-10">{pct.toFixed(0)}%</span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
            {/* Conversion rates */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Tasas de conversión</h4>
              {[
                { label: 'Presupuesto → Pedido', value: embudo.conversiones.presupuestoAPedido, color: 'text-purple-400' },
                { label: 'Presupuesto → Factura', value: embudo.conversiones.presupuestoAFactura, color: 'text-blue-400' },
                { label: 'Albarán → Factura', value: embudo.conversiones.albaranAFactura, color: 'text-cyan-400' },
                { label: 'Factura → Cobrada', value: embudo.conversiones.facturaACobrada, color: 'text-emerald-400' },
              ].map((c, i) => (
                <div key={i} className="flex items-center justify-between">
                  <span className="text-sm text-slate-400">{c.label}</span>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-2 bg-slate-700 rounded-full overflow-hidden">
                      <div className={`h-full rounded-full`} style={{ width: `${Math.min(c.value, 100)}%`, backgroundColor: c.color.replace('text-', '').includes('purple') ? '#8b5cf6' : c.color.includes('blue') ? '#3b82f6' : c.color.includes('cyan') ? '#06b6d4' : '#10b981' }} />
                    </div>
                    <span className={`text-sm font-semibold ${c.color}`}>{c.value}%</span>
                  </div>
                </div>
              ))}
              <div className="pt-3 mt-3 border-t border-slate-700">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-400">Valor pipeline activo</span>
                  <span className="text-lg font-bold text-white">{fmtEur(embudo.valorPipeline)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Profitability by Client */}
      {!loading && rentabilidad?.clientes?.length > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <h3 className="text-base font-semibold text-white mb-1 flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-400" />
            Rentabilidad por cliente {year}
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Margen global: <span className={`font-semibold ${rentabilidad.totales.margenPct >= 20 ? 'text-emerald-400' : rentabilidad.totales.margenPct >= 10 ? 'text-yellow-400' : 'text-red-400'}`}>
              {rentabilidad.totales.margenPct}%
            </span> — Ingresos {fmtEur(rentabilidad.totales.ingresos)} / Coste {fmtEur(rentabilidad.totales.coste)}
          </p>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700">
                  <th className="text-left py-2 px-3 text-slate-400 font-medium">Cliente</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium">Ingresos</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium">Coste</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium">Margen</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium">%</th>
                  <th className="text-left py-2 px-3 text-slate-400 font-medium w-32">Visual</th>
                </tr>
              </thead>
              <tbody>
                {rentabilidad.clientes.map((c: any, i: number) => (
                  <tr key={c.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                    <td className="py-2.5 px-3 text-slate-300">{c.nombre}</td>
                    <td className="py-2.5 px-3 text-right text-white">{fmtEur(c.ingresos)}</td>
                    <td className="py-2.5 px-3 text-right text-slate-400">{fmtEur(c.coste)}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-white">{fmtEur(c.margenBruto)}</td>
                    <td className={`py-2.5 px-3 text-right font-semibold ${c.margenPct >= 25 ? 'text-emerald-400' : c.margenPct >= 10 ? 'text-yellow-400' : 'text-red-400'}`}>{c.margenPct}%</td>
                    <td className="py-2.5 px-3">
                      <div className="w-full h-3 bg-slate-700/50 rounded-full overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(Math.max(c.margenPct, 0), 100)}%`, backgroundColor: c.margenPct >= 25 ? '#10b981' : c.margenPct >= 10 ? '#eab308' : '#ef4444' }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Supplier Aging (Accounts Payable) */}
      {!loading && agingProv?.proveedores?.length > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <h3 className="text-base font-semibold text-white mb-1 flex items-center gap-2">
            <Clock className="w-4 h-4 text-orange-400" />
            Antiguedad cuentas a pagar
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Total pendiente: <span className="font-semibold text-white">{fmtEur(agingProv.totales.pendiente)}</span>
            {agingProv.totales.masde60 > 0 && <span className="text-red-400 ml-2">({fmtEur(agingProv.totales.masde60)} vencido &gt;60d)</span>}
          </p>
          {/* Aging summary bar */}
          {(() => {
            const t = agingProv.totales;
            const total = t.pendiente || 1;
            const segments = [
              { label: 'Corriente', value: t.corriente, color: '#10b981' },
              { label: '1-30d', value: t.de1a30, color: '#eab308' },
              { label: '31-60d', value: t.de31a60, color: '#f97316' },
              { label: '>60d', value: t.masde60, color: '#ef4444' },
            ];
            return (
              <div className="mb-4">
                <div className="h-6 bg-slate-700/50 rounded-full overflow-hidden flex">
                  {segments.filter(s => s.value > 0).map((s, i) => (
                    <div key={i} className="h-full flex items-center justify-center text-[10px] font-semibold text-white" style={{ width: `${(s.value / total) * 100}%`, backgroundColor: s.color, minWidth: s.value > 0 ? '2rem' : 0 }} title={`${s.label}: ${fmtEur(s.value)}`}>
                      {(s.value / total) * 100 > 8 ? s.label : ''}
                    </div>
                  ))}
                </div>
                <div className="flex gap-4 mt-2">
                  {segments.map((s, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                      <span className="text-xs text-slate-400">{s.label}: {fmtEur(s.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}
          <div className="overflow-auto max-h-72">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-800">
                <tr className="border-b border-slate-700">
                  <th className="text-left py-2 px-3 text-slate-400 font-medium">Proveedor</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium">Total</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium text-emerald-400/70">Corriente</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium text-yellow-400/70">1-30d</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium text-orange-400/70">31-60d</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium text-red-400/70">&gt;60d</th>
                </tr>
              </thead>
              <tbody>
                {agingProv.proveedores.map((p: any) => (
                  <tr key={p.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                    <td className="py-2 px-3 text-slate-300">{p.nombre}</td>
                    <td className="py-2 px-3 text-right font-semibold text-white">{fmtEur(p.pendiente)}</td>
                    <td className="py-2 px-3 text-right text-emerald-400">{p.corriente > 0 ? fmtEur(p.corriente) : '—'}</td>
                    <td className="py-2 px-3 text-right text-yellow-400">{p.de1a30 > 0 ? fmtEur(p.de1a30) : '—'}</td>
                    <td className="py-2 px-3 text-right text-orange-400">{p.de31a60 > 0 ? fmtEur(p.de31a60) : '—'}</td>
                    <td className="py-2 px-3 text-right text-red-400 font-semibold">{p.masde60 > 0 ? fmtEur(p.masde60) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Row 6: Top Articles table */}
      {!loading && topArticulos.length > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <h3 className="text-base font-semibold text-white mb-4 flex items-center gap-2">
            <Package className="w-4 h-4 text-cyan-400" />
            Top 10 Articulos
          </h3>
          <div className="overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700">
                  <th className="text-left py-2 px-3 text-slate-400 font-medium w-8">#</th>
                  <th className="text-left py-2 px-3 text-slate-400 font-medium">Articulo</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium">Cantidad</th>
                  <th className="text-right py-2 px-3 text-slate-400 font-medium">Importe</th>
                  <th className="text-left py-2 px-3 text-slate-400 font-medium w-48">Proporcion</th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  const maxArticuloTotal = Math.max(...topArticulos.map(a => a.total), 1);
                  return topArticulos.map((a, i) => (
                    <tr key={i} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                      <td className="py-2.5 px-3 text-slate-500 text-xs">{i + 1}</td>
                      <td className="py-2.5 px-3 text-slate-300">{a.nombre}</td>
                      <td className="py-2.5 px-3 text-right text-white font-medium">{a.cantidad.toLocaleString('es-ES')}</td>
                      <td className="py-2.5 px-3 text-right text-white font-medium">{fmtEur(a.total)}</td>
                      <td className="py-2.5 px-3">
                        <div className="w-full h-3 bg-slate-700/50 rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-cyan-500/70" style={{ width: `${(a.total / maxArticuloTotal) * 100}%` }} />
                        </div>
                      </td>
                    </tr>
                  ));
                })()}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══ Project Profitability ═══ */}
      {!loading && rentProyectos?.proyectos?.length > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
          <div className="p-5 border-b border-slate-700 flex items-center justify-between">
            <h3 className="text-white font-semibold text-base flex items-center gap-2">
              <svg className="w-5 h-5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              Rentabilidad de Proyectos
            </h3>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span>{rentProyectos.totales.activos} activos</span>
              <span>{fmtEur(rentProyectos.totales.presupuestoTotal)} presupuestado</span>
            </div>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-700/20">
                <th className="text-left text-slate-400 text-xs font-medium px-4 py-2.5 uppercase">Proyecto</th>
                <th className="text-left text-slate-400 text-xs font-medium px-4 py-2.5 uppercase">Cliente</th>
                <th className="text-right text-slate-400 text-xs font-medium px-4 py-2.5 uppercase">Presupuesto</th>
                <th className="text-right text-slate-400 text-xs font-medium px-4 py-2.5 uppercase">Coste real</th>
                <th className="text-right text-slate-400 text-xs font-medium px-4 py-2.5 uppercase">Margen</th>
                <th className="text-right text-slate-400 text-xs font-medium px-4 py-2.5 uppercase">Horas</th>
                <th className="text-center text-slate-400 text-xs font-medium px-4 py-2.5 uppercase">Progreso</th>
              </tr>
            </thead>
            <tbody>
              {rentProyectos.proyectos.map((p: any) => (
                <tr key={p.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                  <td className="px-4 py-2.5">
                    <span className="text-white font-medium">{p.nombre}</span>
                    <span className={`ml-2 text-[10px] px-1.5 py-0.5 rounded-full ${
                      p.estado === 'ACTIVO' ? 'bg-green-500/10 text-green-400' : 'bg-slate-500/10 text-slate-400'
                    }`}>{p.estado}</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-400">{p.cliente || '-'}</td>
                  <td className="px-4 py-2.5 text-right text-white">{fmtEur(p.presupuesto)}</td>
                  <td className="px-4 py-2.5 text-right text-amber-400">{fmtEur(p.costeReal)}</td>
                  <td className={`px-4 py-2.5 text-right font-medium ${p.margen >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {p.margen.toFixed(1)}%
                  </td>
                  <td className="px-4 py-2.5 text-right text-slate-300">{p.horasTotal.toFixed(1)}h</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-2 justify-center">
                      <div className="w-16 h-2 bg-slate-700 rounded-full overflow-hidden">
                        <div className="h-full bg-purple-500 rounded-full" style={{ width: `${Math.min(p.progreso, 100)}%` }} />
                      </div>
                      <span className="text-xs text-slate-400 w-8 text-right">{p.progreso}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* ═══ Sales Velocity ═══ */}
      {!loading && velocidad?.meses && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-5">
          <h3 className="text-white font-semibold text-base mb-4 flex items-center gap-2">
            <svg className="w-5 h-5 text-cyan-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            Velocidad de Ventas — Días de conversión ({velocidad.year})
          </h3>
          <div className="grid grid-cols-12 gap-1">
            {velocidad.meses.map((m: any) => {
              const dias = m.diasPresupToFactura;
              const maxDias = Math.max(...velocidad.meses.filter((x: any) => x.diasPresupToFactura).map((x: any) => x.diasPresupToFactura), 1);
              const h = dias ? (dias / maxDias) * 100 : 0;
              return (
                <div key={m.mes} className="text-center">
                  <div className="h-24 flex items-end justify-center mb-1">
                    {dias ? (
                      <div className="w-6 bg-cyan-500/70 rounded-t transition-all" style={{ height: `${Math.max(h, 8)}%` }}
                        title={`${dias} días, ${m.facturas} facturas, ${fmtEur(m.volumen)}`} />
                    ) : (
                      <div className="w-6 h-1 bg-slate-700 rounded" />
                    )}
                  </div>
                  <div className="text-[10px] text-slate-500">{m.mesNombre}</div>
                  {dias && <div className="text-xs text-cyan-400 font-medium">{dias}d</div>}
                  {m.facturas > 0 && <div className="text-[9px] text-slate-600">{m.facturas}f</div>}
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-6 mt-4 text-xs text-slate-500">
            <span>Promedio: {(() => {
              const withData = velocidad.meses.filter((m: any) => m.diasPresupToFactura);
              if (withData.length === 0) return 'N/A';
              const avg = withData.reduce((s: number, m: any) => s + m.diasPresupToFactura, 0) / withData.length;
              return `${Math.round(avg)} días`;
            })()}</span>
            <span className="flex items-center gap-1">
              <span className="w-3 h-3 bg-cyan-500/70 rounded" /> Días presupuesto → factura
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
