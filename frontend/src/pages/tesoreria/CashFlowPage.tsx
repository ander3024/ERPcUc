import { useState, useEffect } from 'react';
import { TrendingUp, RefreshCw, ArrowUpRight, ArrowDownRight, Wallet } from 'lucide-react';
import { BarChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart } from 'recharts';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);

interface CashFlowData {
  saldo_banco: number;
  proyeccion: {
    mes: string;
    cobros_previstos: number;
    pagos_previstos: number;
    saldo_neto: number;
    saldo_acumulado: number;
  }[];
}

export default function CashFlowPage() {
  const [data, setData] = useState<CashFlowData | null>(null);
  const [loading, setLoading] = useState(true);

  const cargar = async () => {
    setLoading(true);
    try {
      const r = await fetch(API + '/tesoreria/', { headers: hdrs() });
      if (!r.ok) throw new Error('Error al cargar datos');
      const json = await r.json();
      setData(json);
    } catch (e: any) {
      toast.error(e.message || 'Error al cargar cash flow');
    }
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const proyeccion = data?.proyeccion || [];
  const totalCobros = proyeccion.reduce((s, p) => s + p.cobros_previstos, 0);
  const totalPagos = proyeccion.reduce((s, p) => s + p.pagos_previstos, 0);

  return (
    <div className="flex flex-col h-full p-6 gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-emerald-400" />Cash Flow - Proyeccion 90 dias
          </h1>
          <p className="text-slate-400 text-sm mt-1">Prevision de tesoreria a corto plazo</p>
        </div>
        <button onClick={cargar} disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-lg text-sm">
          <RefreshCw className={"w-4 h-4 " + (loading ? 'animate-spin' : '')} />Actualizar
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-4 gap-4">
            <div className="bg-slate-800 border border-blue-500/20 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                <Wallet className="w-4 h-4" />Saldo bancario actual
              </div>
              <div className={"text-3xl font-bold " + ((data?.saldo_banco || 0) >= 0 ? 'text-blue-400' : 'text-red-400')}>
                {fmt(data?.saldo_banco || 0)}
              </div>
            </div>
            <div className="bg-slate-800 border border-green-500/20 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                <ArrowUpRight className="w-4 h-4 text-green-400" />Total cobros previstos
              </div>
              <div className="text-2xl font-bold text-green-400">{fmt(totalCobros)}</div>
            </div>
            <div className="bg-slate-800 border border-red-500/20 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                <ArrowDownRight className="w-4 h-4 text-red-400" />Total pagos previstos
              </div>
              <div className="text-2xl font-bold text-red-400">{fmt(totalPagos)}</div>
            </div>
            <div className="bg-slate-800 border border-emerald-500/20 rounded-xl p-5">
              <div className="flex items-center gap-2 text-xs text-slate-500 mb-2">
                <TrendingUp className="w-4 h-4 text-emerald-400" />Saldo final proyectado
              </div>
              <div className={"text-2xl font-bold " + ((proyeccion[proyeccion.length - 1]?.saldo_acumulado || 0) >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                {fmt(proyeccion[proyeccion.length - 1]?.saldo_acumulado || 0)}
              </div>
            </div>
          </div>

          {proyeccion.length > 0 && (
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-6">
              <h3 className="text-white font-semibold mb-4">Cobros vs Pagos previstos por mes</h3>
              <ResponsiveContainer width="100%" height={350}>
                <ComposedChart data={proyeccion}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="mes" tick={{ fill: '#94a3b8', fontSize: 12 }} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 12 }} tickFormatter={(v: number) => fmt(v)} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '8px', color: '#fff' }}
                    formatter={(value: number) => fmt(value)}
                  />
                  <Legend wrapperStyle={{ color: '#94a3b8' }} />
                  <Bar dataKey="cobros_previstos" name="Cobros previstos" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="pagos_previstos" name="Pagos previstos" fill="#ef4444" radius={[4, 4, 0, 0]} />
                  <Line type="monotone" dataKey="saldo_acumulado" name="Saldo acumulado" stroke="#3b82f6" strokeWidth={2} dot={{ fill: '#3b82f6', r: 4 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 bg-slate-700/30">
                  {['Mes', 'Cobros previstos', 'Pagos previstos', 'Saldo neto', 'Saldo acumulado'].map(h => (
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {proyeccion.map((row, i) => (
                  <tr key={i} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                    <td className="px-4 py-3 text-white font-medium">{row.mes}</td>
                    <td className="px-4 py-3 text-green-400 font-medium">{fmt(row.cobros_previstos)}</td>
                    <td className="px-4 py-3 text-red-400">{fmt(row.pagos_previstos)}</td>
                    <td className={"px-4 py-3 font-semibold " + (row.saldo_neto >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                      {fmt(row.saldo_neto)}
                    </td>
                    <td className={"px-4 py-3 font-bold " + (row.saldo_acumulado >= 0 ? 'text-blue-400' : 'text-red-400')}>
                      {fmt(row.saldo_acumulado)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-600">
                <tr>
                  <td className="px-4 py-3 text-white font-bold">TOTAL</td>
                  <td className="px-4 py-3 text-green-400 font-bold">{fmt(totalCobros)}</td>
                  <td className="px-4 py-3 text-red-400 font-bold">{fmt(totalPagos)}</td>
                  <td className={"px-4 py-3 font-bold " + (totalCobros - totalPagos >= 0 ? 'text-emerald-400' : 'text-red-400')}>
                    {fmt(totalCobros - totalPagos)}
                  </td>
                  <td className={"px-4 py-3 font-bold " + ((proyeccion[proyeccion.length - 1]?.saldo_acumulado || 0) >= 0 ? 'text-blue-400' : 'text-red-400')}>
                    {fmt(proyeccion[proyeccion.length - 1]?.saldo_acumulado || 0)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
