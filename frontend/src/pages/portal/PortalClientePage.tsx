import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { FileText, Download, Truck, ClipboardList, User, HelpCircle, CheckCircle, Send } from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';


interface Factura { id: string; numeroCompleto: string; fecha: string; fechaVencimiento: string | null; total: number; estado: string; pendiente: number }
interface Albaran { id: string; numero: string; fecha: string; total: number; estado: string }
interface Presupuesto { id: string; numero: string; fecha: string; fechaValidez: string | null; total: number; estado: string }
interface Cuenta { nombre: string; cifNif: string; email: string; totalFacturado: number; totalCobrado: number; saldoPendiente: number; facturasCount: number; ultimoCobro: { fecha: string; importe: number } | null }
interface Ticket { id: string; numero: string; asunto: string; estado: string; prioridad: string; createdAt: string }

const COLORS: Record<string, string> = {
  EMITIDA: 'bg-blue-100 text-blue-700', COBRADA: 'bg-green-100 text-green-700', PARCIAL: 'bg-yellow-100 text-yellow-700',
  VENCIDA: 'bg-red-100 text-red-700', ANULADA: 'bg-gray-100 text-gray-500', PENDIENTE: 'bg-yellow-100 text-yellow-700',
  ENVIADO: 'bg-blue-100 text-blue-700', ACEPTADO: 'bg-green-100 text-green-700', RECHAZADO: 'bg-red-100 text-red-700',
  ABIERTA: 'bg-blue-100 text-blue-700', CERRADA: 'bg-gray-100 text-gray-500', EN_CURSO: 'bg-yellow-100 text-yellow-700',
  ALTA: 'bg-red-100 text-red-700', MEDIA: 'bg-yellow-100 text-yellow-700', BAJA: 'bg-green-100 text-green-700',
};

export default function PortalClientePage() {
  const { token: urlToken } = useParams<{ token: string }>();
  const stored = typeof window !== 'undefined' ? localStorage.getItem('portalToken') : null;
  const initialToken = urlToken || new URLSearchParams(window.location.search).get('token') || stored || '';

  const [portalToken, setPortalToken] = useState(initialToken);
  const [tab, setTab] = useState<'cuenta' | 'facturas' | 'albaranes' | 'presupuestos' | 'soporte'>('cuenta');
  const [cuenta, setCuenta] = useState<Cuenta | null>(null);
  const [facturas, setFacturas] = useState<Factura[]>([]);
  const [albaranes, setAlbaranes] = useState<Albaran[]>([]);
  const [presupuestos, setPresupuestos] = useState<Presupuesto[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [showTicketForm, setShowTicketForm] = useState(false);
  const [ticketForm, setTicketForm] = useState({ asunto: '', descripcion: '', prioridad: 'MEDIA' });
  const [loading, setLoading] = useState(true);
  const [loginForm, setLoginForm] = useState({ cifNif: '', pin: '' });
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError('');
    try {
      const r = await apiFetch(`${API}/portal/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Error de acceso');
      localStorage.setItem('portalToken', data.token);
      setPortalToken(data.token);
      toast.success(`Bienvenido, ${data.nombre}`);
    } catch (err: any) {
      setLoginError(err.message || 'Credenciales incorrectas');
    }
    setLoginLoading(false);
  };

  const handleLogout = () => {
    localStorage.removeItem('portalToken');
    setPortalToken('');
    setCuenta(null);
  };

  const api = (path: string) => `${API}/portal/${portalToken}${path}`;
  const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('es-ES') : '-';
  const fmtMoney = (n: number) => n.toFixed(2) + ' €';
  const badge = (s: string) => <span className={`px-2 py-0.5 rounded text-xs font-medium ${COLORS[s] || 'bg-gray-100 text-gray-600'}`}>{s}</span>;

  useEffect(() => {
    setLoading(true);
    const f = async () => {
      try {
        if (tab === 'cuenta') { const r = await apiFetch(api('/cuenta')); if (r.ok) setCuenta(await r.json()); }
        if (tab === 'facturas') { const r = await apiFetch(api('/facturas')); if (r.ok) setFacturas(await r.json()); }
        if (tab === 'albaranes') { const r = await apiFetch(api('/albaranes')); if (r.ok) setAlbaranes(await r.json()); }
        if (tab === 'presupuestos') { const r = await apiFetch(api('/presupuestos')); if (r.ok) setPresupuestos(await r.json()); }
        if (tab === 'soporte') { const r = await apiFetch(api('/soporte')); if (r.ok) setTickets(await r.json()); }
      } catch { toast.error('Error cargando datos'); }
      setLoading(false);
    };
    f();
  }, [tab, portalToken]);

  const aceptarPresupuesto = async (id: string) => {
    try {
      const r = await apiFetch(api(`/presupuestos/${id}/aceptar`), { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Presupuesto aceptado');
      const res = await apiFetch(api('/presupuestos')); if (res.ok) setPresupuestos(await res.json());
    } catch (e: any) { toast.error(e.message); }
  };

  const crearTicket = async () => {
    if (!ticketForm.asunto) { toast.error('Escribe un asunto'); return; }
    try {
      const r = await apiFetch(api('/soporte'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ticketForm) });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Consulta enviada');
      setShowTicketForm(false); setTicketForm({ asunto: '', descripcion: '', prioridad: 'MEDIA' });
      const res = await apiFetch(api('/soporte')); if (res.ok) setTickets(await res.json());
    } catch (e: any) { toast.error(e.message); }
  };

  if (!portalToken) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Toaster position="top-right" />
        <div className="bg-white shadow-lg rounded-2xl p-8 max-w-sm w-full">
          <div className="text-center mb-6">
            <div className="w-14 h-14 bg-blue-600 rounded-xl flex items-center justify-center text-white font-bold text-2xl mx-auto mb-3">N</div>
            <h2 className="text-xl font-bold text-gray-800">Portal del Cliente</h2>
            <p className="text-gray-500 text-sm mt-1">Introduce tu NIF/CIF y PIN de acceso</p>
          </div>
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">NIF / CIF</label>
              <input type="text" value={loginForm.cifNif} onChange={e => setLoginForm(f => ({ ...f, cifNif: e.target.value }))}
                placeholder="B12345678" autoComplete="username"
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">PIN</label>
              <input type="password" value={loginForm.pin} onChange={e => setLoginForm(f => ({ ...f, pin: e.target.value }))}
                placeholder="****" autoComplete="current-password"
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none" />
            </div>
            {loginError && <p className="text-red-600 text-sm text-center">{loginError}</p>}
            <button type="submit" disabled={loginLoading || !loginForm.cifNif || !loginForm.pin}
              className="w-full py-2.5 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-500 disabled:opacity-50 transition-colors">
              {loginLoading ? 'Accediendo...' : 'Acceder'}
            </button>
          </form>
          <p className="text-xs text-gray-400 text-center mt-4">Solicita tus credenciales a tu gestor comercial</p>
        </div>
      </div>
    );
  }

  const tabs = [
    { key: 'cuenta' as const, label: 'Mi Cuenta', icon: User },
    { key: 'facturas' as const, label: 'Facturas', icon: FileText },
    { key: 'albaranes' as const, label: 'Albaranes', icon: Truck },
    { key: 'presupuestos' as const, label: 'Presupuestos', icon: ClipboardList },
    { key: 'soporte' as const, label: 'Soporte', icon: HelpCircle },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      <Toaster position="top-right" />
      <header className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-lg">N</div>
            <div>
              <h1 className="text-lg font-bold text-gray-800">Portal del Cliente</h1>
              {cuenta && <p className="text-sm text-gray-500">{cuenta.nombre}</p>}
            </div>
          </div>
          <button onClick={handleLogout} className="text-sm text-gray-500 hover:text-red-600 transition-colors">
            Cerrar sesión
          </button>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-6 py-6">
        <div className="flex gap-1 mb-6 bg-gray-100 p-1 rounded-lg w-fit">
          {tabs.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t.key ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}>
              <t.icon size={16} /> {t.label}
            </button>
          ))}
        </div>

        {loading ? <div className="text-center py-12 text-gray-400">Cargando...</div> : (
          <>
            {tab === 'cuenta' && cuenta && (
              <div className="space-y-6">
                <div className="grid grid-cols-3 gap-4">
                  <div className="bg-white rounded-xl border border-gray-200 p-5">
                    <p className="text-sm text-gray-500 mb-1">Total facturado</p>
                    <p className="text-2xl font-bold text-gray-800">{fmtMoney(cuenta.totalFacturado)}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-gray-200 p-5">
                    <p className="text-sm text-gray-500 mb-1">Total cobrado</p>
                    <p className="text-2xl font-bold text-green-600">{fmtMoney(cuenta.totalCobrado)}</p>
                  </div>
                  <div className="bg-white rounded-xl border border-gray-200 p-5">
                    <p className="text-sm text-gray-500 mb-1">Saldo pendiente</p>
                    <p className={`text-2xl font-bold ${cuenta.saldoPendiente > 0 ? 'text-red-600' : 'text-green-600'}`}>{fmtMoney(cuenta.saldoPendiente)}</p>
                  </div>
                </div>
                <div className="bg-white rounded-xl border border-gray-200 p-6">
                  <h3 className="font-semibold text-gray-800 mb-4">Datos de la cuenta</h3>
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div><span className="text-gray-500">Nombre:</span> <span className="font-medium ml-2">{cuenta.nombre}</span></div>
                    <div><span className="text-gray-500">CIF/NIF:</span> <span className="font-medium ml-2">{cuenta.cifNif}</span></div>
                    <div><span className="text-gray-500">Email:</span> <span className="font-medium ml-2">{cuenta.email}</span></div>
                    <div><span className="text-gray-500">Facturas:</span> <span className="font-medium ml-2">{cuenta.facturasCount}</span></div>
                    {cuenta.ultimoCobro && (
                      <div><span className="text-gray-500">Último pago:</span> <span className="font-medium ml-2">{fmtDate(cuenta.ultimoCobro.fecha)} — {fmtMoney(cuenta.ultimoCobro.importe)}</span></div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {tab === 'facturas' && (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-gray-200 bg-gray-50 text-gray-500 text-xs uppercase">
                    <th className="text-left px-4 py-3">Número</th><th className="text-left px-4 py-3">Fecha</th>
                    <th className="text-left px-4 py-3">Vencimiento</th><th className="text-right px-4 py-3">Total</th>
                    <th className="text-right px-4 py-3">Pendiente</th><th className="text-center px-4 py-3">Estado</th>
                    <th className="text-center px-4 py-3">PDF</th>
                  </tr></thead>
                  <tbody>
                    {facturas.map(f => (
                      <tr key={f.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-blue-600">{f.numeroCompleto}</td>
                        <td className="px-4 py-3 text-gray-600">{fmtDate(f.fecha)}</td>
                        <td className="px-4 py-3 text-gray-600">{fmtDate(f.fechaVencimiento)}</td>
                        <td className="px-4 py-3 text-right font-medium">{fmtMoney(f.total)}</td>
                        <td className={`px-4 py-3 text-right font-medium ${f.pendiente > 0 ? 'text-red-600' : 'text-green-600'}`}>{fmtMoney(f.pendiente)}</td>
                        <td className="px-4 py-3 text-center">{badge(f.estado)}</td>
                        <td className="px-4 py-3 text-center">
                          <button onClick={() => window.open(`${API}/portal/${portalToken}/facturas/${f.id}/pdf`, '_blank')} className="text-blue-600 hover:text-blue-800"><Download size={16} /></button>
                        </td>
                      </tr>
                    ))}
                    {facturas.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">Sin facturas</td></tr>}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'albaranes' && (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-gray-200 bg-gray-50 text-gray-500 text-xs uppercase">
                    <th className="text-left px-4 py-3">Número</th><th className="text-left px-4 py-3">Fecha</th>
                    <th className="text-right px-4 py-3">Total</th><th className="text-center px-4 py-3">Estado</th>
                  </tr></thead>
                  <tbody>
                    {albaranes.map(a => (
                      <tr key={a.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium">{a.numero}</td>
                        <td className="px-4 py-3 text-gray-600">{fmtDate(a.fecha)}</td>
                        <td className="px-4 py-3 text-right font-medium">{fmtMoney(a.total)}</td>
                        <td className="px-4 py-3 text-center">{badge(a.estado)}</td>
                      </tr>
                    ))}
                    {albaranes.length === 0 && <tr><td colSpan={4} className="px-4 py-8 text-center text-gray-400">Sin albaranes</td></tr>}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'presupuestos' && (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-gray-200 bg-gray-50 text-gray-500 text-xs uppercase">
                    <th className="text-left px-4 py-3">Número</th><th className="text-left px-4 py-3">Fecha</th>
                    <th className="text-left px-4 py-3">Validez</th><th className="text-right px-4 py-3">Total</th>
                    <th className="text-center px-4 py-3">Estado</th><th className="text-center px-4 py-3">Acción</th>
                  </tr></thead>
                  <tbody>
                    {presupuestos.map(p => (
                      <tr key={p.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium">{p.numero}</td>
                        <td className="px-4 py-3 text-gray-600">{fmtDate(p.fecha)}</td>
                        <td className="px-4 py-3 text-gray-600">{fmtDate(p.fechaValidez)}</td>
                        <td className="px-4 py-3 text-right font-medium">{fmtMoney(p.total)}</td>
                        <td className="px-4 py-3 text-center">{badge(p.estado)}</td>
                        <td className="px-4 py-3 text-center">
                          {p.estado === 'ENVIADO' && (
                            <button onClick={() => aceptarPresupuesto(p.id)}
                              className="px-3 py-1 bg-green-600 text-white text-xs rounded-lg hover:bg-green-500 inline-flex items-center gap-1">
                              <CheckCircle size={12} /> Aceptar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {presupuestos.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-gray-400">Sin presupuestos</td></tr>}
                  </tbody>
                </table>
              </div>
            )}

            {tab === 'soporte' && (
              <div className="space-y-4">
                <div className="flex justify-end">
                  <button onClick={() => setShowTicketForm(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-500">
                    <Send size={14} /> Nueva consulta
                  </button>
                </div>
                <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                  <table className="w-full text-sm">
                    <thead><tr className="border-b border-gray-200 bg-gray-50 text-gray-500 text-xs uppercase">
                      <th className="text-left px-4 py-3">Número</th><th className="text-left px-4 py-3">Asunto</th>
                      <th className="text-center px-4 py-3">Prioridad</th><th className="text-center px-4 py-3">Estado</th>
                      <th className="text-left px-4 py-3">Fecha</th>
                    </tr></thead>
                    <tbody>
                      {tickets.map(t => (
                        <tr key={t.id} className="border-b border-gray-100 hover:bg-gray-50">
                          <td className="px-4 py-3 font-mono text-xs text-blue-600">{t.numero}</td>
                          <td className="px-4 py-3">{t.asunto}</td>
                          <td className="px-4 py-3 text-center">{badge(t.prioridad)}</td>
                          <td className="px-4 py-3 text-center">{badge(t.estado)}</td>
                          <td className="px-4 py-3 text-gray-500 text-xs">{fmtDate(t.createdAt)}</td>
                        </tr>
                      ))}
                      {tickets.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">Sin consultas</td></tr>}
                    </tbody>
                  </table>
                </div>

                {showTicketForm && (
                  <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50" onClick={() => setShowTicketForm(false)}>
                    <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-xl" onClick={e => e.stopPropagation()}>
                      <h3 className="text-lg font-bold text-gray-800 mb-4">Nueva consulta</h3>
                      <div className="space-y-4">
                        <div>
                          <label className="text-sm text-gray-500 mb-1 block">Asunto</label>
                          <input value={ticketForm.asunto} onChange={e => setTicketForm({ ...ticketForm, asunto: e.target.value })}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2" />
                        </div>
                        <div>
                          <label className="text-sm text-gray-500 mb-1 block">Descripción</label>
                          <textarea value={ticketForm.descripcion} onChange={e => setTicketForm({ ...ticketForm, descripcion: e.target.value })}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2 h-24 resize-none" />
                        </div>
                        <div>
                          <label className="text-sm text-gray-500 mb-1 block">Prioridad</label>
                          <select value={ticketForm.prioridad} onChange={e => setTicketForm({ ...ticketForm, prioridad: e.target.value })}
                            className="w-full border border-gray-300 rounded-lg px-3 py-2">
                            <option value="BAJA">Baja</option><option value="MEDIA">Media</option><option value="ALTA">Alta</option>
                          </select>
                        </div>
                      </div>
                      <div className="flex justify-end gap-3 mt-6">
                        <button onClick={() => setShowTicketForm(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-600">Cancelar</button>
                        <button onClick={crearTicket} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-500">Enviar</button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
