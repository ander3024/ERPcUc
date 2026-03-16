import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { TrendingUp, Users, AlertTriangle, FileText, Package, ShoppingCart } from 'lucide-react';

export default function DashboardKPIPage() {
  const [data, setData] = useState<any>(null);
  const [rol, setRol] = useState(localStorage.getItem('nexo_dashboard_rol') || '');

  useEffect(() => {
    const params = rol ? `?rol=${rol}` : '';
    api.get(`/dashboard-kpi/perfil${params}`).then(r => setData(r.data)).catch(() => {});
  }, [rol]);

  const changeRol = (r: string) => {
    setRol(r);
    localStorage.setItem('nexo_dashboard_rol', r);
  };

  if (!data) return <div className="p-6 text-slate-400">Cargando...</div>;

  const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Mi Dashboard KPI</h1>
        <select value={rol} onChange={e => changeRol(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
          <option value="">Auto (segun mi rol)</option>
          <option value="ADMIN">Admin</option>
          <option value="COMERCIAL">Comercial</option>
          <option value="CONTABLE">Contable</option>
          <option value="ALMACEN">Almacen</option>
        </select>
      </div>

      {['SUPERADMIN', 'ADMIN'].includes(data.rol) && (
        <div className="space-y-6">
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: 'Ventas mes', value: fmt(data.ventasMes), icon: TrendingUp, color: 'text-green-400', sub: data.ventasAnterior > 0 ? `${((data.ventasMes / data.ventasAnterior - 1) * 100).toFixed(0)}% vs anterior` : '' },
              { label: 'Cobros pendientes', value: fmt(data.cobrosPendientes), icon: FileText, color: 'text-orange-400', sub: `${data.cobrosCount || 0} facturas` },
              { label: 'Clientes nuevos', value: String(data.clientesNuevos || 0), icon: Users, color: 'text-blue-400', sub: 'este mes' },
              { label: 'Alertas', value: String(data.alertas || 0), icon: AlertTriangle, color: data.alertas > 0 ? 'text-red-400' : 'text-green-400', sub: 'facturas vencidas' },
            ].map((k, i) => {
              const Icon = k.icon;
              return (
                <div key={i} className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
                  <div className="flex items-center justify-between mb-2">
                    <Icon size={20} className={k.color} />
                    <span className="text-xs text-slate-500">{k.sub}</span>
                  </div>
                  <div className={`text-2xl font-bold ${k.color}`}>{k.value}</div>
                  <div className="text-xs text-slate-400 mt-1">{k.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {data.rol === 'COMERCIAL' && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-3xl font-bold text-green-400">{fmt(data.misVentasMes)}</div>
            <div className="text-xs text-slate-400 mt-1">Mis ventas este mes</div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-3xl font-bold text-blue-400">{data.presupuestosPendientes || 0}</div>
            <div className="text-xs text-slate-400 mt-1">Presupuestos pendientes</div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-3xl font-bold text-orange-400">{data.recordatoriosHoy || 0}</div>
            <div className="text-xs text-slate-400 mt-1">Recordatorios hoy</div>
          </div>
        </div>
      )}

      {data.rol === 'CONTABLE' && (
        <div className="grid grid-cols-4 gap-4">
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-2xl font-bold text-white">{data.facturasEmitidasMes || 0}</div>
            <div className="text-xs text-slate-400 mt-1">Facturas emitidas</div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-2xl font-bold text-orange-400">{fmt(data.cobrosPendientes)}</div>
            <div className="text-xs text-slate-400 mt-1">Cobros pendientes</div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-2xl font-bold text-red-400">{fmt(data.pagosPendientes)}</div>
            <div className="text-xs text-slate-400 mt-1">Pagos pendientes</div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-2xl font-bold text-yellow-400">{data.vencimientos7dias || 0}</div>
            <div className="text-xs text-slate-400 mt-1">Vencen en 7 dias</div>
          </div>
        </div>
      )}

      {data.rol === 'ALMACEN' && (
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-2xl font-bold text-orange-400">{data.pedidosPendientes || 0}</div>
            <div className="text-xs text-slate-400 mt-1">Pedidos pendientes servir</div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-2xl font-bold text-red-400">{data.stockBajo || 0}</div>
            <div className="text-xs text-slate-400 mt-1">Articulos stock bajo</div>
          </div>
          <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 text-center">
            <div className="text-2xl font-bold text-blue-400">{data.movimientosHoy || 0}</div>
            <div className="text-xs text-slate-400 mt-1">Movimientos hoy</div>
          </div>
        </div>
      )}
    </div>
  );
}