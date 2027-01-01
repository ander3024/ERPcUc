import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  Lightbulb, TrendingUp, TrendingDown, AlertTriangle, Target,
  Users, Package, Euro, ArrowRight, RefreshCw, Zap, ShieldCheck,
  ChevronRight,
} from 'lucide-react';
import { api } from '../../services/api';
import clsx from 'clsx';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);

const TIPO_CONFIG: Record<string, { icon: any; bg: string; text: string; border: string }> = {
  alerta: { icon: AlertTriangle, bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/20' },
  advertencia: { icon: AlertTriangle, bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/20' },
  oportunidad: { icon: Target, bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20' },
  positivo: { icon: ShieldCheck, bg: 'bg-green-500/10', text: 'text-green-400', border: 'border-green-500/20' },
};

const PRIORIDAD_BADGE: Record<string, string> = {
  alta: 'bg-red-500/20 text-red-400',
  media: 'bg-orange-500/20 text-orange-400',
  baja: 'bg-green-500/20 text-green-400',
};

export default function InsightsPage() {
  const navigate = useNavigate();
  const [filtro, setFiltro] = useState<string>('todos');

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['insights'],
    queryFn: () => api.get('/insights/resumen').then(r => r.data),
    staleTime: 60000,
  });

  const kpis = data?.kpis;
  const insights = (data?.insights || []).filter((i: any) =>
    filtro === 'todos' || i.tipo === filtro
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-purple-500/20 to-blue-500/20 rounded-xl">
              <Lightbulb size={22} className="text-purple-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">Business Insights</h1>
              <p className="text-sm text-slate-400">Análisis inteligente de tu negocio con recomendaciones accionables</p>
            </div>
          </div>
        </div>
        <button onClick={() => refetch()} className="flex items-center gap-2 px-4 py-2 text-sm text-slate-400 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors">
          <RefreshCw size={14} /> Actualizar
        </button>
      </div>

      {/* KPI Cards */}
      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Euro size={16} className="text-blue-400" />
              <span className="text-xs text-slate-500 font-medium uppercase tracking-wide">Ventas 30d</span>
            </div>
            <p className="text-xl font-bold text-white">{fmt(kpis.ventasMes)}</p>
            <div className={clsx('flex items-center gap-1 text-xs mt-1', kpis.tendencia >= 0 ? 'text-green-400' : 'text-red-400')}>
              {kpis.tendencia >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
              {Math.abs(kpis.tendencia).toFixed(1)}% vs mes anterior
            </div>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Euro size={16} className="text-orange-400" />
              <span className="text-xs text-slate-500 font-medium uppercase tracking-wide">Pendiente cobro</span>
            </div>
            <p className="text-xl font-bold text-white">{fmt(kpis.pendienteCobro)}</p>
            {kpis.vencido > 0 && <p className="text-xs text-red-400 mt-1">{fmt(kpis.vencido)} vencido</p>}
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Zap size={16} className="text-emerald-400" />
              <span className="text-xs text-slate-500 font-medium uppercase tracking-wide">Margen bruto</span>
            </div>
            <p className={clsx('text-xl font-bold', kpis.margenBruto > 30 ? 'text-emerald-400' : kpis.margenBruto > 15 ? 'text-yellow-400' : 'text-red-400')}>
              {kpis.margenBruto.toFixed(1)}%
            </p>
            <p className="text-xs text-slate-500 mt-1">Cobros: {fmt(kpis.cobrosDelMes)}</p>
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Users size={16} className="text-purple-400" />
              <span className="text-xs text-slate-500 font-medium uppercase tracking-wide">Clientes</span>
            </div>
            <p className="text-xl font-bold text-white">{kpis.clientesActivos} activos</p>
            {kpis.clientesInactivos > 0 && <p className="text-xs text-orange-400 mt-1">{kpis.clientesInactivos} inactivos 90d</p>}
          </div>
        </div>
      )}

      {/* Filter pills */}
      <div className="flex gap-2">
        {[
          { id: 'todos', label: 'Todos', count: data?.insights?.length || 0 },
          { id: 'alerta', label: 'Alertas', count: (data?.insights || []).filter((i: any) => i.tipo === 'alerta').length },
          { id: 'advertencia', label: 'Advertencias', count: (data?.insights || []).filter((i: any) => i.tipo === 'advertencia').length },
          { id: 'oportunidad', label: 'Oportunidades', count: (data?.insights || []).filter((i: any) => i.tipo === 'oportunidad').length },
          { id: 'positivo', label: 'Positivos', count: (data?.insights || []).filter((i: any) => i.tipo === 'positivo').length },
        ].filter(f => f.count > 0 || f.id === 'todos').map(f => (
          <button key={f.id} onClick={() => setFiltro(f.id)}
            className={clsx('px-3 py-1.5 text-xs rounded-full transition-colors font-medium', filtro === f.id ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700')}>
            {f.label} {f.count > 0 && <span className="ml-1 opacity-60">({f.count})</span>}
          </button>
        ))}
      </div>

      {/* Insights cards */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <RefreshCw size={24} className="text-slate-500 animate-spin" />
        </div>
      ) : (
        <div className="space-y-3">
          {insights.map((insight: any, idx: number) => {
            const config = TIPO_CONFIG[insight.tipo] || TIPO_CONFIG.advertencia;
            const Icon = config.icon;
            return (
              <div key={idx} className={`${config.bg} border ${config.border} rounded-xl p-5 transition-all hover:scale-[1.005]`}>
                <div className="flex items-start gap-4">
                  <div className={`p-2 rounded-lg ${config.bg}`}>
                    <Icon size={18} className={config.text} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="text-sm font-semibold text-white">{insight.titulo}</h3>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${PRIORIDAD_BADGE[insight.prioridad]}`}>
                        {insight.prioridad}
                      </span>
                      {insight.valor && (
                        <span className="text-xs font-mono font-bold text-slate-300 ml-auto">{insight.valor}</span>
                      )}
                    </div>
                    <p className="text-sm text-slate-400 leading-relaxed">{insight.descripcion}</p>
                    {insight.accion && (
                      <div className="flex items-center gap-2 mt-3 text-xs text-blue-400">
                        <ArrowRight size={12} />
                        <span>{insight.accion}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {insights.length === 0 && !isLoading && (
            <div className="text-center py-16">
              <ShieldCheck size={40} className="mx-auto text-green-500/40 mb-3" />
              <p className="text-slate-400">Todo bien. No hay alertas ni oportunidades pendientes.</p>
            </div>
          )}
        </div>
      )}

      {/* Inactive clients and articles */}
      {data && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          {data.clientesSinActividad?.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Users size={14} className="text-orange-400" /> Clientes inactivos (+90 días)
                </h3>
                <button onClick={() => navigate('/crm')} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1">
                  Ir a CRM <ChevronRight size={12} />
                </button>
              </div>
              <div className="space-y-0 divide-y divide-slate-800">
                {data.clientesSinActividad.map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between py-2 cursor-pointer hover:bg-slate-800/50 -mx-2 px-2 rounded transition-colors"
                    onClick={() => navigate(`/clientes/${c.id}`)}>
                    <span className="text-sm text-slate-300">{c.nombre}</span>
                    <ChevronRight size={14} className="text-slate-600" />
                  </div>
                ))}
              </div>
            </div>
          )}

          {data.articulosSinRotacion?.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <Package size={14} className="text-yellow-400" /> Artículos sin rotación (+90 días)
                </h3>
                <button onClick={() => navigate('/almacen')} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1">
                  Ir a Almacén <ChevronRight size={12} />
                </button>
              </div>
              <div className="space-y-0 divide-y divide-slate-800">
                {data.articulosSinRotacion.map((a: any) => (
                  <div key={a.id} className="flex items-center justify-between py-2">
                    <div>
                      <span className="text-sm text-slate-300">{a.nombre}</span>
                      <span className="text-xs text-slate-600 ml-2">{a.referencia}</span>
                    </div>
                    <span className="text-xs text-slate-500">Stock: {a.stockActual || 0}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
