import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { TrendingUp, TrendingDown, Users, AlertTriangle, FileText, Package, DollarSign, Target, ArrowUpRight, ArrowDownRight, BarChart3, Clock, Zap, RefreshCw } from 'lucide-react';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);
const fmtN = (n: number) => new Intl.NumberFormat('es-ES').format(n || 0);

interface KPI {
  label: string;
  value: string;
  sub: string;
  icon: any;
  color: string;
  trend?: number;
}

export default function DashboardKPIPage() {
  const [data, setData] = useState<any>(null);
  const [healthData, setHealthData] = useState<any>(null);
  const [rol, setRol] = useState(localStorage.getItem('nexo_dashboard_rol') || '');
  const [loading, setLoading] = useState(true);

  const cargar = () => {
    setLoading(true);
    const params = rol ? `?rol=${rol}` : '';
    Promise.all([
      api.get(`/dashboard-kpi/perfil${params}`).then(r => r.data).catch(() => null),
      api.get('/bi/health-check').then(r => r.data).catch(() => null),
    ]).then(([kpi, health]) => {
      setData(kpi);
      setHealthData(health);
      setLoading(false);
    });
  };

  useEffect(() => { cargar(); }, [rol]);

  const changeRol = (r: string) => {
    setRol(r);
    localStorage.setItem('nexo_dashboard_rol', r);
  };

  if (loading || !data) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const pctChange = (curr: number, prev: number) => prev > 0 ? Math.round(((curr / prev) - 1) * 100) : 0;

  const adminKPIs: KPI[] = [
    { label: 'Ventas mes', value: fmt(data.ventasMes), icon: TrendingUp, color: 'green', sub: data.ventasAnterior > 0 ? `vs ${fmt(data.ventasAnterior)} anterior` : 'este mes', trend: pctChange(data.ventasMes, data.ventasAnterior) },
    { label: 'Cobros pendientes', value: fmt(data.cobrosPendientes), icon: DollarSign, color: 'amber', sub: `${data.cobrosCount || 0} facturas pendientes` },
    { label: 'Clientes nuevos', value: fmtN(data.clientesNuevos || 0), icon: Users, color: 'blue', sub: 'nuevos este mes' },
    { label: 'Alertas activas', value: fmtN(data.alertas || 0), icon: AlertTriangle, color: (data.alertas || 0) > 0 ? 'red' : 'green', sub: 'requieren atención' },
  ];

  const kpis = ['SUPERADMIN', 'ADMIN'].includes(data.rol) ? adminKPIs : [];
  const alertas = healthData?.alertas || [];

  const colorClasses: Record<string, { bg: string; text: string; border: string; ring: string }> = {
    green: { bg: 'bg-green-500/10', text: 'text-green-400', border: 'border-green-500/20', ring: 'ring-green-500/20' },
    blue: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20', ring: 'ring-blue-500/20' },
    amber: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20', ring: 'ring-amber-500/20' },
    red: { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/20', ring: 'ring-red-500/20' },
    purple: { bg: 'bg-purple-500/10', text: 'text-purple-400', border: 'border-purple-500/20', ring: 'ring-purple-500/20' },
    orange: { bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/20', ring: 'ring-orange-500/20' },
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-blue-400" />Mi Dashboard KPI
          </h1>
          <p className="text-sm text-slate-400 mt-1">Panel personalizado según tu rol</p>
        </div>
        <div className="flex items-center gap-3">
          <select value={rol} onChange={e => changeRol(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500">
            <option value="">Auto (según mi rol)</option>
            <option value="ADMIN">Admin / Dirección</option>
            <option value="COMERCIAL">Comercial</option>
            <option value="CONTABLE">Contable</option>
            <option value="ALMACEN">Almacén</option>
          </select>
          <button onClick={cargar} className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-400 transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Admin / Director Dashboard */}
      {['SUPERADMIN', 'ADMIN'].includes(data.rol) && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {kpis.map((k, i) => {
              const Icon = k.icon;
              const c = colorClasses[k.color] || colorClasses.blue;
              return (
                <div key={i} className={`bg-slate-800/50 border ${c.border} rounded-xl p-5 relative overflow-hidden`}>
                  <div className="flex items-center justify-between mb-3">
                    <div className={`w-10 h-10 rounded-lg ${c.bg} flex items-center justify-center`}>
                      <Icon className={`w-5 h-5 ${c.text}`} />
                    </div>
                    {k.trend !== undefined && k.trend !== 0 && (
                      <div className={`flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-full ${
                        k.trend > 0 ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'
                      }`}>
                        {k.trend > 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                        {Math.abs(k.trend)}%
                      </div>
                    )}
                  </div>
                  <div className={`text-2xl font-bold ${c.text}`}>{k.value}</div>
                  <div className="text-xs text-slate-500 mt-1">{k.label}</div>
                  <div className="text-[10px] text-slate-600 mt-0.5">{k.sub}</div>
                </div>
              );
            })}
          </div>

          {/* Health overview + Alerts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Quick metrics */}
            <div className="lg:col-span-2 bg-slate-800/50 border border-slate-700 rounded-xl p-5">
              <h3 className="text-white font-semibold mb-4 flex items-center gap-2"><Zap className="w-4 h-4 text-amber-400" />Métricas rápidas</h3>
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: 'Ventas hoy', value: fmt(healthData?.resumen?.ventasHoy || 0), color: 'green' },
                  { label: 'Cobros hoy', value: fmt(healthData?.resumen?.cobrosHoy || 0), color: 'blue' },
                  { label: 'Pedidos abiertos', value: fmtN(healthData?.resumen?.pedidosPendientes || 0), color: 'amber' },
                  { label: 'Facturas vencidas', value: fmtN(healthData?.resumen?.facturasVencidas || 0), color: 'red' },
                  { label: 'Stock bajo', value: fmtN(healthData?.resumen?.stockBajo || 0), color: 'orange' },
                  { label: 'Presupuestos pendientes', value: fmtN(healthData?.resumen?.presupuestosPendientes || 0), color: 'purple' },
                ].map((m, i) => {
                  const c = colorClasses[m.color] || colorClasses.blue;
                  return (
                    <div key={i} className="text-center p-3 rounded-lg bg-slate-900/50">
                      <div className={`text-xl font-bold ${c.text}`}>{m.value}</div>
                      <div className="text-xs text-slate-500 mt-1">{m.label}</div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Alerts */}
            <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
              <h3 className="text-white font-semibold mb-3 flex items-center gap-2">
                <AlertTriangle className={`w-4 h-4 ${alertas.length > 0 ? 'text-amber-400' : 'text-green-400'}`} />
                Alertas
              </h3>
              {alertas.length === 0 ? (
                <div className="text-center py-6">
                  <div className="w-10 h-10 rounded-full bg-green-500/10 flex items-center justify-center mx-auto mb-2">
                    <Target className="w-5 h-5 text-green-400" />
                  </div>
                  <p className="text-sm text-green-400">Todo en orden</p>
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {alertas.map((a: any, i: number) => (
                    <div key={i} className={`p-3 rounded-lg border ${
                      a.nivel === 'critico' ? 'bg-red-500/5 border-red-500/20' :
                      a.nivel === 'advertencia' ? 'bg-amber-500/5 border-amber-500/20' : 'bg-blue-500/5 border-blue-500/20'
                    }`}>
                      <p className="text-sm text-white">{a.titulo}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{a.detalle}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Monthly comparison bar */}
          {healthData?.comparativa && (
            <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
              <h3 className="text-white font-semibold mb-4">Este mes vs anterior</h3>
              <div className="space-y-3">
                {[
                  { label: 'Ventas', actual: healthData.comparativa.ventasMes, anterior: healthData.comparativa.ventasMesAnterior, color: 'bg-green-500' },
                  { label: 'Cobros', actual: healthData.comparativa.cobrosMes, anterior: healthData.comparativa.cobrosMesAnterior, color: 'bg-blue-500' },
                  { label: 'Gastos', actual: healthData.comparativa.gastosMes, anterior: healthData.comparativa.gastosMesAnterior, color: 'bg-red-500' },
                ].map((item, i) => {
                  const max = Math.max(item.actual || 1, item.anterior || 1);
                  return (
                    <div key={i}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-slate-400">{item.label}</span>
                        <span className="text-white font-medium">{fmt(item.actual)}</span>
                      </div>
                      <div className="flex gap-1 h-5">
                        <div className={`${item.color} rounded-l transition-all`} style={{ width: `${((item.actual || 0) / max) * 100}%` }} />
                        <div className="bg-slate-700 rounded-r transition-all flex-1 relative">
                          <div className="absolute right-2 top-0.5 text-[10px] text-slate-500">{fmt(item.anterior)}</div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </>
      )}

      {/* Comercial Dashboard */}
      {data.rol === 'COMERCIAL' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { label: 'Mis ventas mes', value: fmt(data.misVentasMes), icon: TrendingUp, color: 'green' },
              { label: 'Presupuestos pendientes', value: fmtN(data.presupuestosPendientes || 0), icon: FileText, color: 'blue' },
              { label: 'Recordatorios hoy', value: fmtN(data.recordatoriosHoy || 0), icon: Clock, color: 'amber' },
              { label: 'Oportunidades abiertas', value: fmtN(data.oportunidades || 0), icon: Target, color: 'purple' },
            ].map((k, i) => {
              const Icon = k.icon;
              const c = colorClasses[k.color] || colorClasses.blue;
              return (
                <div key={i} className={`bg-slate-800/50 border ${c.border} rounded-xl p-5`}>
                  <div className={`w-10 h-10 rounded-lg ${c.bg} flex items-center justify-center mb-3`}>
                    <Icon className={`w-5 h-5 ${c.text}`} />
                  </div>
                  <div className={`text-2xl font-bold ${c.text}`}>{k.value}</div>
                  <div className="text-xs text-slate-500 mt-1">{k.label}</div>
                </div>
              );
            })}
          </div>
          {data.objetivo > 0 && (
            <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-white font-semibold">Objetivo mensual</h3>
                <span className="text-sm text-slate-400">{fmt(data.misVentasMes)} / {fmt(data.objetivo)}</span>
              </div>
              <div className="w-full h-4 bg-slate-700 rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all ${
                  (data.misVentasMes / data.objetivo) >= 1 ? 'bg-green-500' :
                  (data.misVentasMes / data.objetivo) >= 0.7 ? 'bg-amber-500' : 'bg-red-500'
                }`} style={{ width: `${Math.min((data.misVentasMes / data.objetivo) * 100, 100)}%` }} />
              </div>
              <div className="text-xs text-slate-500 mt-2">
                {((data.misVentasMes / data.objetivo) * 100).toFixed(0)}% completado
              </div>
            </div>
          )}
        </>
      )}

      {/* Contable Dashboard */}
      {data.rol === 'CONTABLE' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: 'Facturas emitidas', value: fmtN(data.facturasEmitidasMes || 0), icon: FileText, color: 'blue' },
            { label: 'Cobros pendientes', value: fmt(data.cobrosPendientes), icon: DollarSign, color: 'amber' },
            { label: 'Pagos pendientes', value: fmt(data.pagosPendientes), icon: TrendingDown, color: 'red' },
            { label: 'Vencen en 7 días', value: fmtN(data.vencimientos7dias || 0), icon: Clock, color: 'orange' },
          ].map((k, i) => {
            const Icon = k.icon;
            const c = colorClasses[k.color] || colorClasses.blue;
            return (
              <div key={i} className={`bg-slate-800/50 border ${c.border} rounded-xl p-5`}>
                <div className={`w-10 h-10 rounded-lg ${c.bg} flex items-center justify-center mb-3`}>
                  <Icon className={`w-5 h-5 ${c.text}`} />
                </div>
                <div className={`text-2xl font-bold ${c.text}`}>{k.value}</div>
                <div className="text-xs text-slate-500 mt-1">{k.label}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Almacen Dashboard */}
      {data.rol === 'ALMACEN' && (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { label: 'Pedidos pendientes', value: fmtN(data.pedidosPendientes || 0), icon: Package, color: 'amber' },
            { label: 'Stock bajo', value: fmtN(data.stockBajo || 0), icon: AlertTriangle, color: 'red' },
            { label: 'Movimientos hoy', value: fmtN(data.movimientosHoy || 0), icon: BarChart3, color: 'blue' },
          ].map((k, i) => {
            const Icon = k.icon;
            const c = colorClasses[k.color] || colorClasses.blue;
            return (
              <div key={i} className={`bg-slate-800/50 border ${c.border} rounded-xl p-5`}>
                <div className={`w-10 h-10 rounded-lg ${c.bg} flex items-center justify-center mb-3`}>
                  <Icon className={`w-5 h-5 ${c.text}`} />
                </div>
                <div className={`text-2xl font-bold ${c.text}`}>{k.value}</div>
                <div className="text-xs text-slate-500 mt-1">{k.label}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Footer timestamp */}
      <div className="text-center text-xs text-slate-600">
        Datos actualizados: {new Date().toLocaleString('es-ES')} · Rol: {data.rol}
      </div>
    </div>
  );
}
