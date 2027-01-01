import { useState, useEffect, useCallback } from 'react';
import { AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);

export default function ComprasDashboardPage() {
  const [resumen, setResumen] = useState<any>(null);
  const [topProveedores, setTopProveedores] = useState<any[]>([]);
  const [evolucion, setEvolucion] = useState<any[]>([]);
  const [vencimientos, setVencimientos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [r, t, e, v] = await Promise.all([
        fetch(`${API}/compras-dashboard/resumen`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/compras-dashboard/top-proveedores`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/compras-dashboard/evolucion`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/compras-dashboard/vencimientos`, { headers: headers() }).then(r => r.json()),
      ]);
      setResumen(r);
      setTopProveedores(Array.isArray(t) ? t : []);
      setEvolucion(Array.isArray(e) ? e : []);
      setVencimientos(Array.isArray(v) ? v : []);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando dashboard de compras...</div>;

  const d = resumen || {};

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard de Compras</h1>
          <p className="text-sm text-gray-500">Análisis de compras, proveedores y vencimientos</p>
        </div>
        <button onClick={cargar} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Actualizar</button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Compras este Mes</p>
          <p className="text-2xl font-bold text-blue-600 mt-1">{fmt(d.comprasMes || 0)}</p>
          <p className="text-xs text-gray-500 mt-1">{d.numFacturasMes || 0} facturas</p>
        </div>
        <div className={`rounded-xl p-4 ${d.variacionMensual >= 0 ? 'bg-red-50 dark:bg-red-900/20' : 'bg-green-50 dark:bg-green-900/20'}`}>
          <p className="text-xs font-medium text-gray-500 uppercase">Variación Mensual</p>
          <p className={`text-2xl font-bold mt-1 ${d.variacionMensual >= 0 ? 'text-red-600' : 'text-green-600'}`}>
            {d.variacionMensual >= 0 ? '+' : ''}{d.variacionMensual || 0}%
          </p>
        </div>
        <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Pendiente Pago</p>
          <p className="text-2xl font-bold text-amber-600 mt-1">{fmt(d.pendientePago || 0)}</p>
          <p className="text-xs text-gray-500 mt-1">{d.facturasPendientes || 0} facturas</p>
        </div>
        <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-4">
          <p className="text-xs font-medium text-gray-500 uppercase">Pedidos Pendientes</p>
          <p className="text-2xl font-bold text-purple-600 mt-1">{d.pedidosPendientes || 0}</p>
          <p className="text-xs text-gray-500 mt-1">{d.proveedoresActivos || 0} proveedores</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
          <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Evolución Compras (12 meses)</h3>
          <ResponsiveContainer width="100%" height={280}>
            <AreaChart data={evolucion}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="mes" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
              <Tooltip formatter={(v: number) => fmt(v)} />
              <Area type="monotone" dataKey="total" stroke="#ef4444" fill="#fca5a5" name="Compras" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
          <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Top Proveedores</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={topProveedores.slice(0, 8)} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
              <YAxis type="category" dataKey="nombre" tick={{ fontSize: 10 }} width={120} />
              <Tooltip formatter={(v: number) => fmt(v)} />
              <Bar dataKey="totalComprado" fill="#8b5cf6" name="Total Comprado" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {vencimientos.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
          <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Próximos Vencimientos</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b dark:border-gray-700">
                  <th className="text-left px-3 py-2">Factura</th>
                  <th className="text-left px-3 py-2">Proveedor</th>
                  <th className="text-right px-3 py-2">Importe</th>
                  <th className="text-center px-3 py-2">Vencimiento</th>
                  <th className="text-center px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {vencimientos.map((f: any) => (
                  <tr key={f.id} className="border-b dark:border-gray-700">
                    <td className="px-3 py-2 font-medium">{f.numero}</td>
                    <td className="px-3 py-2">{f.proveedor}</td>
                    <td className="px-3 py-2 text-right font-medium">{fmt(f.total)}</td>
                    <td className="px-3 py-2 text-center text-sm">
                      {f.fechaVencimiento ? new Date(f.fechaVencimiento).toLocaleDateString('es-ES') : '-'}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${f.vencida ? 'bg-red-100 text-red-700' : f.diasRestantes <= 7 ? 'bg-amber-100 text-amber-700' : 'bg-green-100 text-green-700'}`}>
                        {f.vencida ? `Vencida (${Math.abs(f.diasRestantes)}d)` : `${f.diasRestantes}d`}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
