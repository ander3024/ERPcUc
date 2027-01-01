import { useState, useEffect, useRef } from 'react';
import { Printer, RefreshCw, TrendingUp, TrendingDown, DollarSign, Users, FileText, Package, Target, Calendar, BarChart3 } from 'lucide-react';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmtEur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n || 0);
const fmtN = (n: number) => new Intl.NumberFormat('es-ES').format(n || 0);

export default function ResumenEjecutivoPage() {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  const [periodo, setPeriodo] = useState<'mes' | 'trimestre' | 'anio'>('mes');
  const reportRef = useRef<HTMLDivElement>(null);

  const cargar = async () => {
    setLoading(true);
    const h = { headers: hdrs() };
    const year = new Date().getFullYear();
    try {
      const [health, kpis, embudo, aging, proyectos] = await Promise.all([
        fetch(`${API}/bi/health-check`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/kpis?year=${year}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/embudo-ventas?year=${year}`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/aging-proveedores`, h).then(r => r.ok ? r.json() : null),
        fetch(`${API}/bi/rentabilidad-proyectos`, h).then(r => r.ok ? r.json() : null),
      ]);
      setData({ health, kpis, embudo, aging, proyectos });
    } catch { }
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const imprimir = () => window.print();

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const health = data?.health;
  const kpis = data?.kpis;
  const embudo = data?.embudo;
  const aging = data?.aging;
  const proyectos = data?.proyectos;
  const alertas = health?.alertas || [];
  const hoy = new Date().toLocaleDateString('es-ES', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div className="max-w-5xl mx-auto">
      {/* Controls (hidden when printing) */}
      <div className="flex items-center justify-between mb-6 print:hidden">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-indigo-400" />Resumen Ejecutivo
          </h1>
          <p className="text-sm text-slate-400 mt-1">Informe de situación del negocio</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={cargar} className="p-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg text-slate-400 transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button onClick={imprimir}
            className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg inline-flex items-center gap-2 text-sm transition-colors">
            <Printer className="w-4 h-4" />Imprimir / PDF
          </button>
        </div>
      </div>

      {/* Report content */}
      <div ref={reportRef} className="space-y-6 print:space-y-4">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600/20 to-purple-600/20 border border-indigo-500/20 rounded-xl p-6 print:bg-white print:border-gray-300">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-white print:text-black">NEXO ERP — Resumen Ejecutivo</h2>
              <p className="text-sm text-slate-300 print:text-gray-600 mt-1 capitalize">{hoy}</p>
            </div>
            <div className="text-right">
              {alertas.length === 0 ? (
                <div className="flex items-center gap-2 text-green-400 print:text-green-700">
                  <Target className="w-5 h-5" />
                  <span className="text-sm font-medium">Situación normal</span>
                </div>
              ) : (
                <div className="flex items-center gap-2 text-amber-400 print:text-amber-700">
                  <TrendingDown className="w-5 h-5" />
                  <span className="text-sm font-medium">{alertas.length} alertas activas</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Key Metrics Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:grid-cols-4 print:gap-3">
          {[
            { label: 'Facturación anual', value: fmtEur(kpis?.facturacion || 0), icon: DollarSign, color: 'text-green-400 print:text-green-700', change: kpis?.crecimiento },
            { label: 'Clientes activos', value: fmtN(kpis?.clientesActivos || 0), icon: Users, color: 'text-blue-400 print:text-blue-700' },
            { label: 'Ticket medio', value: fmtEur(kpis?.ticketMedio || 0), icon: FileText, color: 'text-purple-400 print:text-purple-700' },
            { label: 'Ventas hoy', value: fmtEur(health?.resumen?.ventasHoy || 0), icon: TrendingUp, color: 'text-emerald-400 print:text-emerald-700' },
          ].map((m, i) => {
            const Icon = m.icon;
            return (
              <div key={i} className="bg-slate-800 border border-slate-700 rounded-xl p-4 print:bg-white print:border-gray-200">
                <div className="flex items-center gap-2 mb-2">
                  <Icon className={`w-4 h-4 ${m.color}`} />
                  <span className="text-xs text-slate-400 print:text-gray-500">{m.label}</span>
                </div>
                <div className={`text-xl font-bold ${m.color}`}>{m.value}</div>
                {m.change !== undefined && (
                  <div className={`text-xs mt-1 ${(m.change || 0) >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {(m.change || 0) >= 0 ? '▲' : '▼'} {Math.abs(m.change || 0).toFixed(1)}% vs año anterior
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Two column layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print:grid-cols-2">
          {/* Sales Funnel */}
          {embudo?.etapas && (
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 print:bg-white print:border-gray-200">
              <h3 className="text-white font-semibold mb-4 print:text-black">Embudo de Ventas</h3>
              <div className="space-y-3">
                {embudo.etapas.map((e: any, i: number) => {
                  const maxVal = Math.max(...embudo.etapas.map((x: any) => x.valor), 1);
                  const w = (e.valor / maxVal) * 100;
                  const colors = ['bg-blue-500', 'bg-indigo-500', 'bg-purple-500', 'bg-green-500'];
                  return (
                    <div key={i}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-slate-300 print:text-gray-700">{e.nombre}</span>
                        <span className="text-white font-medium print:text-black">{fmtEur(e.valor)}</span>
                      </div>
                      <div className="h-3 bg-slate-700 rounded-full overflow-hidden print:bg-gray-100">
                        <div className={`h-full rounded-full ${colors[i % colors.length]}`} style={{ width: `${w}%` }} />
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">{fmtN(e.cantidad)} documentos</div>
                    </div>
                  );
                })}
              </div>
              {embudo.valorPipeline > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-700 print:border-gray-200">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-400 print:text-gray-500">Pipeline total</span>
                    <span className="text-white font-bold print:text-black">{fmtEur(embudo.valorPipeline)}</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Alerts & Action Items */}
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 print:bg-white print:border-gray-200">
            <h3 className="text-white font-semibold mb-4 print:text-black">Puntos de Atención</h3>
            <div className="space-y-3">
              {[
                { label: 'Facturas vencidas', value: health?.resumen?.facturasVencidas || 0, importe: health?.resumen?.importeVencido, color: 'red', threshold: 0 },
                { label: 'Pedidos pendientes', value: health?.resumen?.pedidosPendientes || 0, importe: health?.resumen?.importePedidos, color: 'amber', threshold: 0 },
                { label: 'Artículos stock bajo', value: health?.resumen?.stockBajo || 0, color: 'orange', threshold: 0 },
                { label: 'Presupuestos sin respuesta', value: health?.resumen?.presupuestosPendientes || 0, importe: health?.resumen?.importePresupuestos, color: 'blue', threshold: 0 },
              ].map((item, i) => {
                const isAlert = item.value > item.threshold;
                const colors: Record<string, string> = {
                  red: 'text-red-400 print:text-red-700', amber: 'text-amber-400 print:text-amber-700',
                  orange: 'text-orange-400 print:text-orange-700', blue: 'text-blue-400 print:text-blue-700',
                };
                return (
                  <div key={i} className={`flex items-center justify-between p-3 rounded-lg ${isAlert ? 'bg-slate-700/30 print:bg-gray-50' : 'bg-slate-900/30'}`}>
                    <span className="text-sm text-slate-300 print:text-gray-700">{item.label}</span>
                    <div className="text-right">
                      <span className={`text-lg font-bold ${isAlert ? colors[item.color] : 'text-green-400 print:text-green-700'}`}>
                        {item.value}
                      </span>
                      {item.importe > 0 && (
                        <div className="text-xs text-slate-500">{fmtEur(item.importe)}</div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Supplier Aging Summary */}
        {aging?.resumen && (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 print:bg-white print:border-gray-200">
            <h3 className="text-white font-semibold mb-4 print:text-black">Antigüedad de Saldo Proveedores</h3>
            <div className="grid grid-cols-4 gap-4">
              {[
                { label: 'Corriente', value: aging.resumen.corriente || 0, color: 'green' },
                { label: '1-30 días', value: aging.resumen['1-30'] || 0, color: 'blue' },
                { label: '31-60 días', value: aging.resumen['31-60'] || 0, color: 'amber' },
                { label: '> 60 días', value: aging.resumen['>60'] || 0, color: 'red' },
              ].map((b, i) => {
                const total = (aging.resumen.corriente || 0) + (aging.resumen['1-30'] || 0) + (aging.resumen['31-60'] || 0) + (aging.resumen['>60'] || 0);
                const pct = total > 0 ? ((b.value / total) * 100).toFixed(1) : '0';
                const colors: Record<string, string> = {
                  green: 'text-green-400 bg-green-500', blue: 'text-blue-400 bg-blue-500',
                  amber: 'text-amber-400 bg-amber-500', red: 'text-red-400 bg-red-500',
                };
                return (
                  <div key={i} className="text-center">
                    <div className={`text-xl font-bold ${colors[b.color].split(' ')[0]}`}>{fmtEur(b.value)}</div>
                    <div className="text-xs text-slate-500 print:text-gray-500 mt-1">{b.label}</div>
                    <div className="w-full h-2 bg-slate-700 rounded-full mt-2 print:bg-gray-100">
                      <div className={`h-full rounded-full ${colors[b.color].split(' ')[1]}`} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-[10px] text-slate-600 mt-1">{pct}%</div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Projects Summary */}
        {proyectos?.totales && proyectos.totales.proyectos > 0 && (
          <div className="bg-slate-800 border border-slate-700 rounded-xl p-5 print:bg-white print:border-gray-200">
            <h3 className="text-white font-semibold mb-3 print:text-black">Resumen de Proyectos</h3>
            <div className="grid grid-cols-4 gap-4 text-center">
              <div>
                <div className="text-2xl font-bold text-purple-400 print:text-purple-700">{proyectos.totales.proyectos}</div>
                <div className="text-xs text-slate-500">Total proyectos</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-green-400 print:text-green-700">{proyectos.totales.activos}</div>
                <div className="text-xs text-slate-500">Activos</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-blue-400 print:text-blue-700">{fmtEur(proyectos.totales.presupuestoTotal)}</div>
                <div className="text-xs text-slate-500">Presupuestado</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-amber-400 print:text-amber-700">{proyectos.totales.horasTotal.toFixed(0)}h</div>
                <div className="text-xs text-slate-500">Horas invertidas</div>
              </div>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center text-xs text-slate-600 print:text-gray-400 pt-4 border-t border-slate-800 print:border-gray-200">
          Generado por NEXO ERP · {new Date().toLocaleString('es-ES')} · Confidencial
        </div>
      </div>

      {/* Print styles */}
      <style>{`
        @media print {
          body { background: white !important; color: black !important; }
          .print\\:hidden { display: none !important; }
          .print\\:bg-white { background: white !important; }
          .print\\:border-gray-200 { border-color: #e5e7eb !important; }
          .print\\:border-gray-300 { border-color: #d1d5db !important; }
          .print\\:text-black { color: black !important; }
          .print\\:text-gray-500 { color: #6b7280 !important; }
          .print\\:text-gray-600 { color: #4b5563 !important; }
          .print\\:text-gray-700 { color: #374151 !important; }
          .print\\:text-gray-400 { color: #9ca3af !important; }
          .print\\:text-green-700 { color: #15803d !important; }
          .print\\:text-blue-700 { color: #1d4ed8 !important; }
          .print\\:text-purple-700 { color: #7e22ce !important; }
          .print\\:text-emerald-700 { color: #047857 !important; }
          .print\\:text-red-700 { color: #b91c1c !important; }
          .print\\:text-amber-700 { color: #b45309 !important; }
          .print\\:text-orange-700 { color: #c2410c !important; }
          .print\\:bg-gray-50 { background: #f9fafb !important; }
          .print\\:bg-gray-100 { background: #f3f4f6 !important; }
          .print\\:grid-cols-2 { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
          .print\\:grid-cols-4 { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; }
          .print\\:gap-3 { gap: 0.75rem !important; }
          .print\\:space-y-4 > * + * { margin-top: 1rem !important; }
        }
      `}</style>
    </div>
  );
}
