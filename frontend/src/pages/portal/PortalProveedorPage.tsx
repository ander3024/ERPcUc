import { useState, useEffect, useCallback } from 'react';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';


export default function PortalProveedorPage() {
  const [token, setToken] = useState(() => localStorage.getItem('portal_prov_token') || '');
  const [nombre, setNombre] = useState(() => localStorage.getItem('portal_prov_nombre') || '');

  if (!token) return <LoginProveedor onLogin={(t, n) => { setToken(t); setNombre(n); localStorage.setItem('portal_prov_token', t); localStorage.setItem('portal_prov_nombre', n); }} />;

  return <DashboardProveedor token={token} nombre={nombre} onLogout={() => { setToken(''); setNombre(''); localStorage.removeItem('portal_prov_token'); localStorage.removeItem('portal_prov_nombre'); }} />;
}

function LoginProveedor({ onLogin }: { onLogin: (token: string, nombre: string) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const r = await apiFetch(`${API}/portal-proveedor/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Error de autenticación');
      onLogin(data.token, data.nombre);
    } catch (err: any) { setError(err.message); }
    setLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md p-8">
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-indigo-600 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <span className="text-2xl text-white font-bold">N</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Portal de Proveedores</h1>
          <p className="text-sm text-gray-500 mt-1">NEXO ERP</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email</label>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
              className="w-full px-4 py-3 border rounded-xl bg-gray-50 dark:bg-gray-700 dark:border-gray-600 focus:ring-2 focus:ring-indigo-500 focus:border-transparent" placeholder="proveedor@ejemplo.com" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Contraseña</label>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
              className="w-full px-4 py-3 border rounded-xl bg-gray-50 dark:bg-gray-700 dark:border-gray-600 focus:ring-2 focus:ring-indigo-500 focus:border-transparent" placeholder="••••••••" />
          </div>
          {error && <p className="text-red-500 text-sm bg-red-50 dark:bg-red-900/20 rounded-lg p-3">{error}</p>}
          <button type="submit" disabled={loading}
            className="w-full py-3 bg-indigo-600 text-white rounded-xl font-medium hover:bg-indigo-700 transition-colors disabled:opacity-50">
            {loading ? 'Accediendo...' : 'Acceder al Portal'}
          </button>
        </form>
      </div>
    </div>
  );
}

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);
const fmtDate = (d: string) => new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

const estadoColor: Record<string, string> = {
  PENDIENTE: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400',
  PARCIAL: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  PAGADA: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  ANULADA: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  COMPLETADO: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  PAGADO: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
};

function DashboardProveedor({ token, nombre, onLogout }: { token: string; nombre: string; onLogout: () => void }) {
  const [tab, setTab] = useState<'dashboard' | 'pedidos' | 'facturas' | 'pagos'>('dashboard');
  const [dashboard, setDashboard] = useState<any>(null);
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [facturas, setFacturas] = useState<any[]>([]);
  const [pagos, setPagos] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const headers = useCallback(() => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }), [token]);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [d, p, f, pg] = await Promise.all([
        apiFetch(`${API}/portal-proveedor/dashboard`, { headers: authHeaders() }).then(r => r.ok ? r.json() : null),
        apiFetch(`${API}/portal-proveedor/pedidos`, { headers: authHeaders() }).then(r => r.ok ? r.json() : []),
        apiFetch(`${API}/portal-proveedor/facturas`, { headers: authHeaders() }).then(r => r.ok ? r.json() : []),
        apiFetch(`${API}/portal-proveedor/pagos`, { headers: authHeaders() }).then(r => r.ok ? r.json() : []),
      ]);
      setDashboard(d);
      setPedidos(Array.isArray(p) ? p : []);
      setFacturas(Array.isArray(f) ? f : []);
      setPagos(Array.isArray(pg) ? pg : []);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, [headers]);

  useEffect(() => { cargar(); }, [cargar]);

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <header className="bg-white dark:bg-gray-800 shadow-sm border-b dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center">
              <span className="text-lg text-white font-bold">N</span>
            </div>
            <div>
              <h1 className="text-lg font-bold text-gray-900 dark:text-white">Portal Proveedores</h1>
              <p className="text-xs text-gray-500">{nombre}</p>
            </div>
          </div>
          <button onClick={onLogout} className="px-4 py-2 text-sm text-gray-600 dark:text-gray-300 border rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700">
            Cerrar sesión
          </button>
        </div>
      </header>

      <nav className="bg-white dark:bg-gray-800 border-b dark:border-gray-700">
        <div className="max-w-7xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {(['dashboard', 'pedidos', 'facturas', 'pagos'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${tab === t ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              {t === 'dashboard' ? 'Resumen' : t.charAt(0).toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {loading ? (
          <p className="text-center text-gray-500 py-12">Cargando...</p>
        ) : tab === 'dashboard' ? (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <KPI label="Pedidos Pendientes" value={String(dashboard?.pedidosPendientes || 0)} color="blue" />
              <KPI label="Facturas Pend. Pago" value={String(dashboard?.numFacturasPendientes || 0)} sub={fmt(dashboard?.pendientePago || 0)} color="amber" />
              <KPI label="Total Facturado" value={fmt(dashboard?.totalFacturado || 0)} sub={`${dashboard?.numFacturas || 0} facturas`} color="green" />
              <KPI label="Último Pago" value={dashboard?.ultimoPago ? fmt(dashboard.ultimoPago.importe) : '-'} sub={dashboard?.ultimoPago ? fmtDate(dashboard.ultimoPago.fecha) : 'Sin pagos'} color="purple" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
                <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Últimos Pedidos</h3>
                <div className="space-y-3">
                  {pedidos.slice(0, 5).map(p => (
                    <div key={p.id} className="flex items-center justify-between py-2 border-b dark:border-gray-700 last:border-0">
                      <div>
                        <p className="font-medium text-gray-900 dark:text-white text-sm">Pedido #{p.numero}</p>
                        <p className="text-xs text-gray-500">{fmtDate(p.fecha)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-sm">{fmt(p.total)}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${estadoColor[p.estado] || 'bg-gray-100 text-gray-700'}`}>{p.estado}</span>
                      </div>
                    </div>
                  ))}
                  {pedidos.length === 0 && <p className="text-sm text-gray-500 text-center py-4">Sin pedidos</p>}
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
                <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Últimas Facturas</h3>
                <div className="space-y-3">
                  {facturas.slice(0, 5).map(f => (
                    <div key={f.id} className="flex items-center justify-between py-2 border-b dark:border-gray-700 last:border-0">
                      <div>
                        <p className="font-medium text-gray-900 dark:text-white text-sm">Factura #{f.numero || f.numeroProveedor}</p>
                        <p className="text-xs text-gray-500">{fmtDate(f.fecha)}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-medium text-sm">{fmt(f.total)}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${estadoColor[f.estado] || 'bg-gray-100 text-gray-700'}`}>{f.estado}</span>
                      </div>
                    </div>
                  ))}
                  {facturas.length === 0 && <p className="text-sm text-gray-500 text-center py-4">Sin facturas</p>}
                </div>
              </div>
            </div>

            {pagos.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
                <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Historial de Pagos</h3>
                <div className="space-y-3">
                  {pagos.slice(0, 8).map(p => (
                    <div key={p.id} className="flex items-center gap-4 py-2 border-b dark:border-gray-700 last:border-0">
                      <div className="w-2 h-2 rounded-full bg-green-500 flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900 dark:text-white">{fmt(p.importe)}</p>
                        <p className="text-xs text-gray-500">{p.facturaCompra?.numero ? `Factura #${p.facturaCompra.numero}` : ''} {p.formaPago ? `• ${p.formaPago}` : ''}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-xs text-gray-500">{fmtDate(p.fecha)}</p>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${estadoColor[p.estado] || 'bg-gray-100 text-gray-700'}`}>{p.estado}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : tab === 'pedidos' ? (
          <TableView title="Pedidos de Compra" data={pedidos}
            columns={[
              { key: 'numero', label: 'Número', render: (v: any) => `#${v}` },
              { key: 'fecha', label: 'Fecha', render: fmtDate },
              { key: 'total', label: 'Total', render: fmt, align: 'right' },
              { key: 'estado', label: 'Estado', render: (v: string) => <span className={`px-2 py-0.5 rounded-full text-xs ${estadoColor[v] || 'bg-gray-100 text-gray-700'}`}>{v}</span> },
            ]} />
        ) : tab === 'facturas' ? (
          <TableView title="Facturas" data={facturas}
            columns={[
              { key: 'numero', label: 'Número', render: (v: any, row: any) => `#${v || row.numeroProveedor}` },
              { key: 'fecha', label: 'Fecha', render: fmtDate },
              { key: 'baseImponible', label: 'Base', render: fmt, align: 'right' },
              { key: 'totalIva', label: 'IVA', render: fmt, align: 'right' },
              { key: 'total', label: 'Total', render: fmt, align: 'right' },
              { key: 'estado', label: 'Estado', render: (v: string) => <span className={`px-2 py-0.5 rounded-full text-xs ${estadoColor[v] || 'bg-gray-100 text-gray-700'}`}>{v}</span> },
            ]} />
        ) : (
          <TableView title="Pagos Recibidos" data={pagos}
            columns={[
              { key: 'fecha', label: 'Fecha', render: fmtDate },
              { key: 'importe', label: 'Importe', render: fmt, align: 'right' },
              { key: 'formaPago', label: 'Forma de Pago' },
              { key: 'referencia', label: 'Referencia' },
              { key: 'estado', label: 'Estado', render: (v: string) => <span className={`px-2 py-0.5 rounded-full text-xs ${estadoColor[v] || 'bg-gray-100 text-gray-700'}`}>{v}</span> },
            ]} />
        )}
      </main>
    </div>
  );
}

function KPI({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  const bg: Record<string, string> = { blue: 'bg-blue-50 dark:bg-blue-900/20', green: 'bg-green-50 dark:bg-green-900/20', amber: 'bg-amber-50 dark:bg-amber-900/20', purple: 'bg-purple-50 dark:bg-purple-900/20' };
  const text: Record<string, string> = { blue: 'text-blue-600', green: 'text-green-600', amber: 'text-amber-600', purple: 'text-purple-600' };
  return (
    <div className={`${bg[color]} rounded-xl p-4`}>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
      <p className={`text-xl font-bold mt-1 ${text[color]}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-0.5">{sub}</p>}
    </div>
  );
}

function TableView({ title, data, columns }: { title: string; data: any[]; columns: any[] }) {
  return (
    <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden">
      <div className="px-5 py-4 border-b dark:border-gray-700">
        <h3 className="font-semibold text-gray-900 dark:text-white">{title}</h3>
        <p className="text-xs text-gray-500">{data.length} registros</p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50 dark:bg-gray-900">
              {columns.map((col: any) => (
                <th key={col.key} className={`py-3 px-4 font-medium text-gray-500 ${col.align === 'right' ? 'text-right' : 'text-left'}`}>{col.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, i) => (
              <tr key={row.id || i} className="border-t dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                {columns.map((col: any) => (
                  <td key={col.key} className={`py-3 px-4 ${col.align === 'right' ? 'text-right' : ''}`}>
                    {col.render ? col.render(row[col.key], row) : (row[col.key] ?? '-')}
                  </td>
                ))}
              </tr>
            ))}
            {data.length === 0 && (
              <tr><td colSpan={columns.length} className="py-8 text-center text-gray-500">Sin datos</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
