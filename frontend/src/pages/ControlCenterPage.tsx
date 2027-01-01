import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity, AlertTriangle, TrendingUp, TrendingDown, DollarSign,
  Package, FileText, ShoppingCart, RefreshCw, CheckCircle, Clock,
  ArrowRight, Zap
} from 'lucide-react';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ Authorization: 'Bearer ' + token(), 'Content-Type': 'application/json' });
const fmtEur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);

const nivelColor: Record<string, { bg: string; border: string; text: string; icon: string }> = {
  danger: { bg: 'bg-red-500/10', border: 'border-red-500/30', text: 'text-red-400', icon: 'text-red-400' },
  warning: { bg: 'bg-amber-500/10', border: 'border-amber-500/30', text: 'text-amber-400', icon: 'text-amber-400' },
  info: { bg: 'bg-blue-500/10', border: 'border-blue-500/30', text: 'text-blue-400', icon: 'text-blue-400' },
};

export default function ControlCenterPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const fetch_ = useCallback(async () => {
    try {
      const r = await fetch(`${API}/bi/health-check`, { headers: hdrs() });
      if (r.ok) {
        const d = await r.json();
        setData(d);
        setLastUpdate(new Date());
      }
    } catch {} finally { setLoading(false); }
  }, []);

  useEffect(() => { fetch_(); const i = setInterval(fetch_, 60000); return () => clearInterval(i); }, [fetch_]);

  if (loading) return (
    <div className="space-y-4 p-6">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="h-20 bg-slate-800 rounded-xl animate-pulse" />
      ))}
    </div>
  );

  if (!data) return <div className="p-6 text-slate-400">Error cargando datos</div>;

  const r = data.resumen;
  const alertas = data.alertas || [];
  const sinAlertas = alertas.length === 0;
  const variacionPositiva = r.variacionVentas >= 0;

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <Activity className="w-7 h-7 text-blue-400" />
            Centro de Control
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Monitorización en tiempo real del negocio
            {lastUpdate && <span className="ml-2 text-slate-600">· Actualizado {lastUpdate.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span>}
          </p>
        </div>
        <button onClick={() => { setLoading(true); fetch_(); }}
          className="flex items-center gap-2 px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-sm text-slate-400 hover:text-white hover:border-slate-600 transition-colors">
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Actualizar
        </button>
      </div>

      {/* Health Status Banner */}
      <div className={`rounded-xl p-4 flex items-center gap-4 ${sinAlertas ? 'bg-emerald-500/10 border border-emerald-500/30' : 'bg-amber-500/10 border border-amber-500/30'}`}>
        {sinAlertas
          ? <CheckCircle className="w-8 h-8 text-emerald-400 flex-shrink-0" />
          : <AlertTriangle className="w-8 h-8 text-amber-400 flex-shrink-0" />}
        <div className="flex-1">
          <h2 className={`text-lg font-semibold ${sinAlertas ? 'text-emerald-300' : 'text-amber-300'}`}>
            {sinAlertas ? 'Todo en orden' : `${alertas.length} alerta${alertas.length > 1 ? 's' : ''} activa${alertas.length > 1 ? 's' : ''}`}
          </h2>
          <p className="text-sm text-slate-400">
            {sinAlertas ? 'No se detectan problemas en el negocio' : 'Se requiere atención en las siguientes áreas'}
          </p>
        </div>
        <Zap className={`w-5 h-5 ${sinAlertas ? 'text-emerald-500' : 'text-amber-500'}`} />
      </div>

      {/* KPI Grid - Today */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="w-5 h-5 text-green-400" />
            <span className="text-xs text-slate-500">Hoy</span>
          </div>
          <div className="text-2xl font-bold text-green-400">{fmtEur(r.ventasHoy)}</div>
          <div className="text-xs text-slate-400 mt-1">{r.facturasHoy} facturas emitidas</div>
        </div>
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="w-5 h-5 text-blue-400" />
            <span className="text-xs text-slate-500">Cobros hoy</span>
          </div>
          <div className="text-2xl font-bold text-blue-400">{fmtEur(r.cobrosHoy)}</div>
          <div className="text-xs text-slate-400 mt-1">{r.nCobrosHoy} cobros registrados</div>
        </div>
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <ShoppingCart className="w-5 h-5 text-purple-400" />
            <span className="text-xs text-slate-500">Pedidos abiertos</span>
          </div>
          <div className="text-2xl font-bold text-purple-400">{r.pedidosPendientes}</div>
          <div className="text-xs text-slate-400 mt-1">{fmtEur(r.importePedidos)} en cartera</div>
        </div>
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <FileText className="w-5 h-5 text-cyan-400" />
            <span className="text-xs text-slate-500">Presupuestos</span>
          </div>
          <div className="text-2xl font-bold text-cyan-400">{r.presupuestosPendientes}</div>
          <div className="text-xs text-slate-400 mt-1">{fmtEur(r.importePresupuestos)} pendientes</div>
        </div>
      </div>

      {/* Month comparison */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-400 mb-3 flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-blue-400" /> Ventas del mes
        </h3>
        <div className="flex items-end gap-8">
          <div>
            <div className="text-3xl font-bold text-white">{fmtEur(r.ventasMes)}</div>
            <div className="text-xs text-slate-500 mt-1">Este mes</div>
          </div>
          <div>
            <div className="text-xl text-slate-400">{fmtEur(r.ventasMesAnterior)}</div>
            <div className="text-xs text-slate-500 mt-1">Mes anterior</div>
          </div>
          <div className={`flex items-center gap-1 px-3 py-1.5 rounded-lg ${variacionPositiva ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
            {variacionPositiva ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            <span className="text-sm font-semibold">{variacionPositiva ? '+' : ''}{r.variacionVentas.toFixed(1)}%</span>
          </div>
        </div>
        {/* Visual bar comparison */}
        <div className="mt-4 space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 w-20">Este mes</span>
            <div className="flex-1 h-4 bg-slate-700/50 rounded-full overflow-hidden">
              <div className="h-full bg-blue-500 rounded-full transition-all duration-700" style={{ width: `${Math.min((r.ventasMes / Math.max(r.ventasMes, r.ventasMesAnterior, 1)) * 100, 100)}%` }} />
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 w-20">Anterior</span>
            <div className="flex-1 h-4 bg-slate-700/50 rounded-full overflow-hidden">
              <div className="h-full bg-slate-500 rounded-full transition-all duration-700" style={{ width: `${Math.min((r.ventasMesAnterior / Math.max(r.ventasMes, r.ventasMesAnterior, 1)) * 100, 100)}%` }} />
            </div>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {alertas.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-400 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400" /> Alertas activas
          </h3>
          {alertas.map((a: any, i: number) => {
            const c = nivelColor[a.nivel] || nivelColor.info;
            return (
              <div key={i} className={`${c.bg} border ${c.border} rounded-xl p-4 flex items-center gap-4 cursor-pointer hover:brightness-110 transition-all`}
                onClick={() => a.enlace && navigate(a.enlace)}>
                <AlertTriangle className={`w-6 h-6 ${c.icon} flex-shrink-0`} />
                <div className="flex-1">
                  <div className={`font-semibold ${c.text}`}>{a.titulo}</div>
                  <div className="text-sm text-slate-400">{a.detalle}</div>
                </div>
                {a.enlace && <ArrowRight className="w-4 h-4 text-slate-500" />}
              </div>
            );
          })}
        </div>
      )}

      {/* Quick metrics */}
      <div className="grid grid-cols-3 gap-4">
        <div className={`bg-slate-800/50 border rounded-xl p-4 ${r.facturasVencidas > 0 ? 'border-red-500/30' : 'border-slate-700'}`}>
          <div className="flex items-center gap-2 mb-2">
            <Clock className={`w-4 h-4 ${r.facturasVencidas > 0 ? 'text-red-400' : 'text-slate-500'}`} />
            <span className="text-xs text-slate-500">Vencimientos</span>
          </div>
          <div className={`text-xl font-bold ${r.facturasVencidas > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
            {r.facturasVencidas > 0 ? `${r.facturasVencidas} vencidas` : 'Al día'}
          </div>
          {r.importeVencido > 0 && <div className="text-xs text-red-400/70 mt-1">{fmtEur(r.importeVencido)} pendiente</div>}
        </div>
        <div className={`bg-slate-800/50 border rounded-xl p-4 ${r.stockBajo > 0 ? 'border-amber-500/30' : 'border-slate-700'}`}>
          <div className="flex items-center gap-2 mb-2">
            <Package className={`w-4 h-4 ${r.stockBajo > 0 ? 'text-amber-400' : 'text-slate-500'}`} />
            <span className="text-xs text-slate-500">Inventario</span>
          </div>
          <div className={`text-xl font-bold ${r.stockBajo > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
            {r.stockBajo > 0 ? `${r.stockBajo} bajo mínimo` : 'OK'}
          </div>
        </div>
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <FileText className="w-4 h-4 text-slate-500" />
            <span className="text-xs text-slate-500">Presupuestos activos</span>
          </div>
          <div className="text-xl font-bold text-white">{r.presupuestosPendientes}</div>
          <div className="text-xs text-slate-400 mt-1">{fmtEur(r.importePresupuestos)} en pipeline</div>
        </div>
      </div>
    </div>
  );
}
