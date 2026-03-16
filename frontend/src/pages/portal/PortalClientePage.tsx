import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';

const API = '/api/portal';
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';
const fmtMoney = (n: number) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' EUR';

const ESTADO_COLORS: Record<string, string> = {
  EMITIDA: 'bg-blue-500/20 text-blue-300',
  COBRADA: 'bg-green-500/20 text-green-300',
  VENCIDA: 'bg-red-500/20 text-red-300',
  PARCIALMENTE_COBRADA: 'bg-yellow-500/20 text-yellow-300',
  PENDIENTE: 'bg-orange-500/20 text-orange-300',
  PAGADO: 'bg-green-500/20 text-green-300',
  ENVIADO: 'bg-blue-500/20 text-blue-300',
  ACEPTADO: 'bg-green-500/20 text-green-300',
  PROCESANDO: 'bg-yellow-500/20 text-yellow-300',
  COMPLETADO: 'bg-green-500/20 text-green-300',
  CANCELADO: 'bg-red-500/20 text-red-300',
};

type Tab = 'facturas' | 'cobros' | 'presupuestos' | 'catalogo' | 'carrito' | 'pedidos';

interface CartItem {
  articuloId: string;
  nombre: string;
  referencia: string;
  precio: number;
  cantidad: number;
}

export default function PortalClientePage() {
  const { token } = useParams<{ token: string }>();
  const [cliente, setCliente] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('facturas');
  const [facturas, setFacturas] = useState<any[]>([]);
  const [cobros, setCobros] = useState<any[]>([]);
  const [presupuestos, setPresupuestos] = useState<any[]>([]);
  const [catalogo, setCatalogo] = useState<any[]>([]);
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toastMsg, setToastMsg] = useState('');
  const [loadingPedido, setLoadingPedido] = useState(false);

  useEffect(() => {
    fetch(`${API}/${token}`)
      .then(r => r.ok ? r.json() : Promise.reject('Portal no encontrado'))
      .then(setCliente)
      .catch(() => setError('Portal no encontrado o enlace invalido'))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!cliente) return;
    fetch(`${API}/${token}/facturas`).then(r => r.json()).then(setFacturas).catch(() => {});
    fetch(`${API}/${token}/cobros`).then(r => r.json()).then(setCobros).catch(() => {});
    fetch(`${API}/${token}/presupuestos`).then(r => r.json()).then(setPresupuestos).catch(() => {});
    fetch(`${API}/${token}/catalogo`).then(r => r.json()).then(d => setCatalogo(Array.isArray(d) ? d : [])).catch(() => {});
    fetch(`${API}/${token}/pedidos`).then(r => r.json()).then(d => setPedidos(Array.isArray(d) ? d : [])).catch(() => {});
  }, [cliente, token]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 3000);
  };

  const handleAceptar = async (id: string) => {
    if (!confirm('Aceptar este presupuesto?')) return;
    const res = await fetch(`${API}/${token}/presupuestos/${id}/aceptar`, { method: 'POST' });
    if (res.ok) {
      setPresupuestos(prev => prev.map(p => p.id === id ? { ...p, estado: 'ACEPTADO' } : p));
    }
  };

  const addToCart = (art: any) => {
    setCart(prev => {
      const existing = prev.find(c => c.articuloId === art.id);
      if (existing) {
        return prev.map(c => c.articuloId === art.id ? { ...c, cantidad: c.cantidad + 1 } : c);
      }
      return [...prev, { articuloId: art.id, nombre: art.nombre, referencia: art.referencia || '', precio: art.precioVenta || 0, cantidad: 1 }];
    });
    showToast(`${art.nombre} agregado al carrito`);
  };

  const updateCartQty = (articuloId: string, cantidad: number) => {
    if (cantidad <= 0) {
      setCart(prev => prev.filter(c => c.articuloId !== articuloId));
    } else {
      setCart(prev => prev.map(c => c.articuloId === articuloId ? { ...c, cantidad } : c));
    }
  };

  const removeFromCart = (articuloId: string) => {
    setCart(prev => prev.filter(c => c.articuloId !== articuloId));
  };

  const cartTotal = cart.reduce((s, c) => s + c.precio * c.cantidad, 0);

  const confirmarPedido = async () => {
    if (cart.length === 0) return;
    setLoadingPedido(true);
    try {
      const res = await fetch(`${API}/${token}/pedido`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lineas: cart.map(c => ({ articuloId: c.articuloId, cantidad: c.cantidad })) }),
      });
      if (!res.ok) throw new Error('Error al crear pedido');
      setCart([]);
      showToast('Pedido confirmado correctamente');
      // Refresh pedidos
      fetch(`${API}/${token}/pedidos`).then(r => r.json()).then(d => setPedidos(Array.isArray(d) ? d : [])).catch(() => {});
      setTab('pedidos');
    } catch {
      showToast('Error al confirmar el pedido');
    }
    setLoadingPedido(false);
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="text-slate-400">Cargando portal...</div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center max-w-md">
        <div className="text-4xl mb-4">🔒</div>
        <h1 className="text-xl font-bold text-white mb-2">Acceso denegado</h1>
        <p className="text-slate-400">{error}</p>
      </div>
    </div>
  );

  const tabs: { key: Tab; label: string; count?: number }[] = [
    { key: 'facturas', label: 'Facturas', count: facturas.length },
    { key: 'cobros', label: 'Pagos', count: cobros.length },
    { key: 'presupuestos', label: 'Presupuestos', count: presupuestos.length },
    { key: 'catalogo', label: 'Catalogo', count: catalogo.length },
    { key: 'carrito', label: 'Carrito', count: cart.length },
    { key: 'pedidos', label: 'Mis pedidos', count: pedidos.length },
  ];

  return (
    <div className="min-h-screen bg-slate-950">
      {/* Toast */}
      {toastMsg && (
        <div className="fixed top-4 right-4 z-50 bg-green-600 text-white px-4 py-2.5 rounded-xl text-sm font-medium shadow-lg animate-pulse">
          {toastMsg}
        </div>
      )}

      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4">
        <div className="max-w-5xl mx-auto flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-white">Portal del Cliente</h1>
            <p className="text-sm text-slate-400">{cliente.nombre} {cliente.cifNif ? `\u00b7 ${cliente.cifNif}` : ''}</p>
          </div>
          <div className="text-xs text-slate-500">{cliente.email}</div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-6 space-y-6">
        {/* Tabs */}
        <div className="flex gap-1 bg-slate-900 border border-slate-800 rounded-xl p-1 overflow-x-auto">
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`flex-1 px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                tab === t.key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}>
              {t.label}{t.count !== undefined ? ` (${t.count})` : ''}
            </button>
          ))}
        </div>

        {/* Content */}
        {tab === 'facturas' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Numero', 'Fecha', 'Vencimiento', 'Total', 'Cobrado', 'Pendiente', 'Estado'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {facturas.length === 0 ? (
                  <tr><td colSpan={7} className="py-12 text-center text-slate-500">No hay facturas</td></tr>
                ) : facturas.map(f => (
                  <tr key={f.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-4 py-3 text-sm font-medium text-white">{f.numeroCompleto}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(f.fecha)}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(f.fechaVencimiento)}</td>
                    <td className="px-4 py-3 text-sm text-white font-medium">{fmtMoney(f.total)}</td>
                    <td className="px-4 py-3 text-sm text-green-400">{fmtMoney(f.cobrado)}</td>
                    <td className="px-4 py-3 text-sm text-orange-400">{fmtMoney(f.pendiente)}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${ESTADO_COLORS[f.estado] || 'bg-slate-700 text-slate-300'}`}>
                        {f.estado}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'cobros' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Factura', 'Fecha', 'Importe', 'Forma pago', 'Estado'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cobros.length === 0 ? (
                  <tr><td colSpan={5} className="py-12 text-center text-slate-500">No hay pagos registrados</td></tr>
                ) : cobros.map(c => (
                  <tr key={c.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-4 py-3 text-sm text-white">{c.factura?.numeroCompleto || '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(c.fecha)}</td>
                    <td className="px-4 py-3 text-sm text-white font-medium">{fmtMoney(c.importe)}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{c.formaPago}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${ESTADO_COLORS[c.estado] || 'bg-slate-700 text-slate-300'}`}>
                        {c.estado}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'presupuestos' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Numero', 'Fecha', 'Valido hasta', 'Total', 'Estado', 'Acciones'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {presupuestos.length === 0 ? (
                  <tr><td colSpan={6} className="py-12 text-center text-slate-500">No hay presupuestos pendientes</td></tr>
                ) : presupuestos.map(p => (
                  <tr key={p.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-4 py-3 text-sm font-medium text-white">{p.numero}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(p.fecha)}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(p.fechaValidez)}</td>
                    <td className="px-4 py-3 text-sm text-white font-medium">{fmtMoney(p.total)}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${ESTADO_COLORS[p.estado] || 'bg-slate-700 text-slate-300'}`}>
                        {p.estado}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {p.estado !== 'ACEPTADO' && (
                        <button onClick={() => handleAceptar(p.id)}
                          className="px-3 py-1.5 text-xs font-medium bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors">
                          Aceptar presupuesto
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'catalogo' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {catalogo.length === 0 ? (
              <div className="col-span-full py-12 text-center text-slate-500">No hay articulos en el catalogo</div>
            ) : catalogo.map(art => {
              const disponible = art.stockActual > 0;
              return (
                <div key={art.id} className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col gap-3 hover:border-slate-700 transition-colors">
                  <div>
                    <h3 className="text-sm font-semibold text-white">{art.nombre}</h3>
                    {art.referencia && <p className="text-xs text-slate-500 font-mono mt-0.5">{art.referencia}</p>}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-bold text-blue-400">{fmtMoney(art.precioVenta || 0)}</span>
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${disponible ? 'bg-green-500/20 text-green-300' : 'bg-red-500/20 text-red-300'}`}>
                      {disponible ? 'Disponible' : 'Agotado'}
                    </span>
                  </div>
                  <button
                    onClick={() => addToCart(art)}
                    disabled={!disponible}
                    className="mt-auto w-full py-2 text-sm font-medium rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed bg-blue-600 hover:bg-blue-500 text-white"
                  >
                    Anadir
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {tab === 'carrito' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            {cart.length === 0 ? (
              <div className="py-12 text-center text-slate-500">
                <p className="mb-2">El carrito esta vacio</p>
                <button onClick={() => setTab('catalogo')} className="text-blue-400 hover:text-blue-300 text-sm">Ver catalogo</button>
              </div>
            ) : (
              <>
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-800">
                      {['Articulo', 'Precio', 'Cantidad', 'Subtotal', ''].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {cart.map(item => (
                      <tr key={item.articuloId} className="border-b border-slate-800/50">
                        <td className="px-4 py-3">
                          <div className="text-sm text-white font-medium">{item.nombre}</div>
                          {item.referencia && <div className="text-xs text-slate-500 font-mono">{item.referencia}</div>}
                        </td>
                        <td className="px-4 py-3 text-sm text-slate-300">{fmtMoney(item.precio)}</td>
                        <td className="px-4 py-3">
                          <input
                            type="number"
                            min="1"
                            value={item.cantidad}
                            onChange={e => updateCartQty(item.articuloId, parseInt(e.target.value) || 0)}
                            className="w-20 bg-slate-800 border border-slate-700 rounded-lg px-2 py-1.5 text-sm text-white text-center focus:outline-none focus:border-blue-500"
                          />
                        </td>
                        <td className="px-4 py-3 text-sm text-white font-medium">{fmtMoney(item.precio * item.cantidad)}</td>
                        <td className="px-4 py-3">
                          <button onClick={() => removeFromCart(item.articuloId)} className="text-red-400 hover:text-red-300 text-xs">
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="p-4 border-t border-slate-800 flex items-center justify-between">
                  <div className="text-lg font-bold text-white">Total: {fmtMoney(cartTotal)}</div>
                  <button
                    onClick={confirmarPedido}
                    disabled={loadingPedido || cart.length === 0}
                    className="px-6 py-2.5 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition-colors"
                  >
                    {loadingPedido ? 'Procesando...' : 'Confirmar pedido'}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {tab === 'pedidos' && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  {['Numero', 'Fecha', 'Total', 'Estado'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pedidos.length === 0 ? (
                  <tr><td colSpan={4} className="py-12 text-center text-slate-500">No hay pedidos</td></tr>
                ) : pedidos.map(p => (
                  <tr key={p.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                    <td className="px-4 py-3 text-sm font-medium text-white">{p.numero || p.id?.slice(0, 8)}</td>
                    <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(p.fecha || p.createdAt)}</td>
                    <td className="px-4 py-3 text-sm text-white font-medium">{fmtMoney(p.total || 0)}</td>
                    <td className="px-4 py-3">
                      <span className={`text-xs px-2 py-1 rounded-full ${ESTADO_COLORS[p.estado] || 'bg-slate-700 text-slate-300'}`}>
                        {p.estado || 'PENDIENTE'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-800 px-6 py-4 mt-8">
        <p className="text-center text-xs text-slate-600">Portal del cliente - NEXO</p>
      </footer>
    </div>
  );
}
