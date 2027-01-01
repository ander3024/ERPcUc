import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import {
  MapPin, ExternalLink, Phone, Mail, ArrowLeft, Shield, TrendingUp, TrendingDown,
  Minus, FileText, ShoppingCart, Truck, ClipboardList, CreditCard, Clock,
  AlertTriangle, CheckCircle, Plus, Send, Activity, BookOpen, Users, StickyNote
} from "lucide-react";
import toast from "react-hot-toast";
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const fmt = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n || 0);
const fmtDate = (d: string) => (d ? new Date(d).toLocaleDateString("es-ES") : "—");

const TABS = [
  { key: "resumen", label: "Resumen", icon: Activity },
  { key: "scoring", label: "Scoring", icon: Shield },
  { key: "documentos", label: "Documentos", icon: FileText },
  { key: "cuentaCorriente", label: "Cta. Corriente", icon: BookOpen },
  { key: "timeline", label: "Timeline", icon: Clock },
  { key: "contactos", label: "Contactos", icon: Users },
  { key: "notas", label: "Notas", icon: StickyNote },
];

const ESTADO_FACTURA: Record<string, { label: string; cls: string }> = {
  BORRADOR: { label: "Borrador", cls: "bg-slate-500/10 text-slate-400 border-slate-500/20" },
  EMITIDA: { label: "Emitida", cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  PARCIALMENTE_COBRADA: { label: "Parcial", cls: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  COBRADA: { label: "Cobrada", cls: "bg-green-500/10 text-green-400 border-green-500/20" },
  VENCIDA: { label: "Vencida", cls: "bg-red-500/10 text-red-400 border-red-500/20" },
  ANULADA: { label: "Anulada", cls: "bg-slate-600/10 text-slate-500 border-slate-600/20" },
};

const ESTADO_PRES: Record<string, { label: string; cls: string }> = {
  BORRADOR: { label: "Borrador", cls: "bg-slate-500/10 text-slate-400 border-slate-500/20" },
  ENVIADO: { label: "Enviado", cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  ACEPTADO: { label: "Aceptado", cls: "bg-green-500/10 text-green-400 border-green-500/20" },
  RECHAZADO: { label: "Rechazado", cls: "bg-red-500/10 text-red-400 border-red-500/20" },
  CONVERTIDO: { label: "Convertido", cls: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
};

const ESTADO_PEDIDO: Record<string, { label: string; cls: string }> = {
  BORRADOR: { label: "Borrador", cls: "bg-slate-500/10 text-slate-400 border-slate-500/20" },
  CONFIRMADO: { label: "Confirmado", cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  PARCIALMENTE_SERVIDO: { label: "Parcial", cls: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  SERVIDO: { label: "Servido", cls: "bg-green-500/10 text-green-400 border-green-500/20" },
  CANCELADO: { label: "Cancelado", cls: "bg-red-500/10 text-red-400 border-red-500/20" },
};

const ESTADO_ALBARAN: Record<string, { label: string; cls: string }> = {
  BORRADOR: { label: "Borrador", cls: "bg-slate-500/10 text-slate-400 border-slate-500/20" },
  CONFIRMADO: { label: "Confirmado", cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  FACTURADO: { label: "Facturado", cls: "bg-green-500/10 text-green-400 border-green-500/20" },
  CANCELADO: { label: "Cancelado", cls: "bg-red-500/10 text-red-400 border-red-500/20" },
};

function Badge({ estado, map }: { estado: string; map: Record<string, { label: string; cls: string }> }) {
  const e = map[estado] || { label: estado, cls: "bg-slate-600/10 text-slate-500 border-slate-600/20" };
  return <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${e.cls}`}>{e.label}</span>;
}

// ─── Score Ring ────────────────────────────────────────────
function ScoreRing({ score, size = 120 }: { score: number; size?: number }) {
  const r = (size - 12) / 2;
  const circ = 2 * Math.PI * r;
  const pct = score / 100;
  const color = score >= 80 ? '#22c55e' : score >= 60 ? '#f59e0b' : score >= 40 ? '#f97316' : '#ef4444';
  return (
    <svg width={size} height={size} className="block">
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#334155" strokeWidth="8" />
      <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth="8"
        strokeDasharray={circ} strokeDashoffset={circ * (1 - pct)}
        strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`}
        className="transition-all duration-1000" />
      <text x={size/2} y={size/2 - 6} textAnchor="middle" className="fill-white text-2xl font-bold" fontSize="28">{score}</text>
      <text x={size/2} y={size/2 + 14} textAnchor="middle" className="fill-slate-400 text-xs" fontSize="12">de 100</text>
    </svg>
  );
}

// ─── Aging Bar ─────────────────────────────────────────────
function AgingBar({ aging }: { aging: Record<string, number> }) {
  const total = Object.values(aging).reduce((s, v) => s + v, 0);
  if (total === 0) return <p className="text-slate-500 text-sm italic">Sin deuda pendiente</p>;
  const segments = [
    { key: 'corriente', label: 'Al corriente', color: 'bg-green-500', value: aging.corriente || 0 },
    { key: 'de1a30', label: '1-30 días', color: 'bg-yellow-500', value: aging.de1a30 || 0 },
    { key: 'de31a60', label: '31-60 días', color: 'bg-orange-500', value: aging.de31a60 || 0 },
    { key: 'de61a90', label: '61-90 días', color: 'bg-red-400', value: aging.de61a90 || 0 },
    { key: 'masde90', label: '+90 días', color: 'bg-red-600', value: aging.masde90 || 0 },
  ];
  return (
    <div>
      <div className="flex h-6 rounded-lg overflow-hidden mb-3">
        {segments.filter(s => s.value > 0).map(s => (
          <div key={s.key} className={`${s.color} relative group`} style={{ width: `${(s.value / total) * 100}%` }}>
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-slate-700 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none z-10">
              {s.label}: {fmt(s.value)}
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-2 text-center">
        {segments.map(s => (
          <div key={s.key}>
            <div className={`w-3 h-3 rounded-full ${s.color} mx-auto mb-1`} />
            <div className="text-xs text-slate-400">{s.label}</div>
            <div className="text-sm font-semibold text-white">{fmt(s.value)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function ClienteDetallePage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [cliente, setCliente] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("resumen");

  // Tab data
  const [resumen, setResumen] = useState<any>(null);
  const [scoring, setScoring] = useState<any>(null);
  const [facturas, setFacturas] = useState<any[]>([]);
  const [presupuestos, setPresupuestos] = useState<any[]>([]);
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [albaranes, setAlbaranes] = useState<any[]>([]);
  const [cuentaCorriente, setCuentaCorriente] = useState<any>(null);
  const [eventos, setEventos] = useState<any[]>([]);
  const [contactos, setContactos] = useState<any[]>([]);
  const [notas, setNotas] = useState<any[]>([]);

  // Forms
  const [contactoForm, setContactoForm] = useState<any>({ nombre: "", cargo: "", email: "", telefono: "", principal: false });
  const [editingContacto, setEditingContacto] = useState<string | null>(null);
  const [showAddContacto, setShowAddContacto] = useState(false);
  const [nuevaNota, setNuevaNota] = useState("");
  const [docSubTab, setDocSubTab] = useState<'facturas' | 'presupuestos' | 'pedidos' | 'albaranes'>('facturas');
  const [filtroEstado, setFiltroEstado] = useState("");

  const cargarCliente = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await apiFetch(`${API}/clientes/${id}`, { headers: authHeaders() });
      if (!res.ok) throw new Error();
      const c = await res.json();
      setCliente(c);
      if (c.contactos) setContactos(c.contactos);
    } catch { toast.error("Error al cargar cliente"); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { cargarCliente(); }, [cargarCliente]);

  const cargarTabData = useCallback(async (tab: string) => {
    if (!id) return;
    try {
      if (tab === "resumen" && !resumen) {
        const res = await apiFetch(`${API}/clientes/${id}/resumen`, { headers: authHeaders() });
        if (res.ok) setResumen(await res.json());
      }
      if (tab === "scoring" && !scoring) {
        const res = await apiFetch(`${API}/clientes/${id}/scoring`, { headers: authHeaders() });
        if (res.ok) setScoring(await res.json());
      }
      if (tab === "documentos") {
        const [f, p, pe, a] = await Promise.all([
          facturas.length ? null : apiFetch(`${API}/clientes/${id}/facturas`, { headers: authHeaders() }).then(r => r.json()),
          presupuestos.length ? null : apiFetch(`${API}/clientes/${id}/presupuestos`, { headers: authHeaders() }).then(r => r.json()),
          pedidos.length ? null : apiFetch(`${API}/clientes/${id}/pedidos`, { headers: authHeaders() }).then(r => r.json()),
          albaranes.length ? null : apiFetch(`${API}/clientes/${id}/albaranes`, { headers: authHeaders() }).then(r => r.json()),
        ]);
        if (f) setFacturas(Array.isArray(f) ? f : f.data || []);
        if (p) setPresupuestos(Array.isArray(p) ? p : []);
        if (pe) setPedidos(Array.isArray(pe) ? pe : []);
        if (a) setAlbaranes(Array.isArray(a) ? a : []);
      }
      if (tab === "cuentaCorriente" && !cuentaCorriente) {
        const res = await apiFetch(`${API}/clientes/${id}/cuenta-corriente`, { headers: authHeaders() });
        if (res.ok) setCuentaCorriente(await res.json());
      }
      if (tab === "timeline" && eventos.length === 0) {
        const res = await apiFetch(`${API}/clientes/${id}/eventos`, { headers: authHeaders() });
        if (res.ok) setEventos(await res.json());
      }
      if (tab === "contactos" && contactos.length === 0) {
        const res = await apiFetch(`${API}/clientes/${id}`, { headers: authHeaders() });
        if (res.ok) { const d = await res.json(); if (d.contactos) setContactos(d.contactos); }
      }
      if (tab === "notas" && notas.length === 0) {
        const res = await apiFetch(`${API}/clientes/${id}/notas`, { headers: authHeaders() });
        if (res.ok) { const d = await res.json(); setNotas(Array.isArray(d) ? d : d.data || []); }
      }
    } catch { /* silently fail */ }
  }, [id, resumen, scoring, facturas.length, presupuestos.length, pedidos.length, albaranes.length, cuentaCorriente, eventos.length, contactos.length, notas.length]);

  const handleTabClick = (key: string) => { setActiveTab(key); cargarTabData(key); };

  useEffect(() => { if (cliente) { cargarTabData("resumen"); } }, [cliente]);

  // Contacto CRUD
  const guardarContacto = async () => {
    if (!contactoForm.nombre.trim()) return;
    try {
      if (editingContacto) {
        const res = await apiFetch(`${API}/clientes/${id}/contactos/${editingContacto}`, { method: "PUT", headers: authHeaders(), body: JSON.stringify(contactoForm) });
        if (res.ok) { const u = await res.json(); setContactos(prev => prev.map(c => c.id === editingContacto ? u : c)); toast.success("Contacto actualizado"); }
      } else {
        const res = await apiFetch(`${API}/clientes/${id}/contactos`, { method: "POST", headers: authHeaders(), body: JSON.stringify(contactoForm) });
        if (res.ok) { const n = await res.json(); setContactos(prev => [...prev, n]); toast.success("Contacto añadido"); }
      }
    } catch { toast.error("Error de conexión"); }
    setContactoForm({ nombre: "", cargo: "", email: "", telefono: "", principal: false });
    setEditingContacto(null);
    setShowAddContacto(false);
  };

  const eliminarContacto = async (cid: string) => {
    try {
      const res = await apiFetch(`${API}/clientes/${id}/contactos/${cid}`, { method: "DELETE", headers: authHeaders() });
      if (res.ok) { setContactos(prev => prev.filter(c => c.id !== cid)); toast.success("Eliminado"); }
    } catch { toast.error("Error"); }
  };

  const añadirNota = async () => {
    if (!nuevaNota.trim()) return;
    try {
      const res = await apiFetch(`${API}/clientes/${id}/notas`, { method: "POST", headers: authHeaders(), body: JSON.stringify({ texto: nuevaNota }) });
      if (res.ok) { const n = await res.json(); setNotas(prev => [n, ...prev]); setNuevaNota(""); toast.success("Nota añadida"); }
    } catch { toast.error("Error"); }
  };

  if (loading) return <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>;
  if (!cliente) return (
    <div className="text-center py-20">
      <p className="text-slate-400">Cliente no encontrado</p>
      <button onClick={() => navigate("/clientes")} className="mt-4 text-blue-400 text-sm hover:underline">Volver</button>
    </div>
  );

  return (
    <div className="space-y-6 p-6">
      {/* Back */}
      <button onClick={() => navigate("/clientes")} className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors text-sm">
        <ArrowLeft className="w-4 h-4" /> Clientes
      </button>

      {/* Header */}
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-white">{cliente.nombre}</h1>
            <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${cliente.activo !== false ? "bg-green-500/10 text-green-400" : "bg-slate-700 text-slate-500"}`}>
              {cliente.activo !== false ? "Activo" : "Inactivo"}
            </span>
            {scoring && (
              <span className={`text-xs px-2.5 py-1 rounded-full font-medium border ${
                scoring.nivelRiesgo === 'BAJO' ? 'bg-green-500/10 text-green-400 border-green-500/20' :
                scoring.nivelRiesgo === 'MEDIO' ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' :
                scoring.nivelRiesgo === 'ALTO' ? 'bg-orange-500/10 text-orange-400 border-orange-500/20' :
                'bg-red-500/10 text-red-400 border-red-500/20'
              }`}>
                <Shield className="w-3 h-3 inline mr-1" />
                Riesgo {scoring.nivelRiesgo.toLowerCase().replace('_', ' ')}
              </span>
            )}
          </div>
          <div className="flex items-center gap-4 mt-1.5 flex-wrap">
            {cliente.cifNif && <span className="font-mono text-sm text-slate-400">{cliente.cifNif}</span>}
            {cliente.telefono && <a href={`tel:${cliente.telefono}`} className="inline-flex items-center gap-1 text-sm text-blue-400 hover:underline"><Phone className="w-3.5 h-3.5" />{cliente.telefono}</a>}
            {cliente.email && <a href={`mailto:${cliente.email}`} className="inline-flex items-center gap-1 text-sm text-blue-400 hover:underline"><Mail className="w-3.5 h-3.5" />{cliente.email}</a>}
            {cliente.ciudad && (
              <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([cliente.direccion, cliente.codigoPostal, cliente.ciudad, cliente.provincia, cliente.pais].filter(Boolean).join(", "))}`}
                target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-slate-400 hover:text-blue-400">
                <MapPin className="w-3.5 h-3.5" />{cliente.ciudad}<ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button onClick={() => navigate(`/ventas/nuevo/presupuesto?clienteId=${id}`)}
            className="px-3 py-2 text-sm font-medium text-emerald-400 border border-emerald-500/30 rounded-lg hover:bg-emerald-500/10 transition-colors flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Presupuesto
          </button>
          <button onClick={() => navigate(`/ventas/nuevo/factura?clienteId=${id}`)}
            className="px-3 py-2 text-sm font-medium text-indigo-400 border border-indigo-500/30 rounded-lg hover:bg-indigo-500/10 transition-colors flex items-center gap-1.5">
            <Plus className="w-4 h-4" /> Factura
          </button>
          <button onClick={async () => {
            try {
              const res = await apiFetch(`${API}/clientes/${id}/portal-token`, { method: 'POST', headers: authHeaders() });
              const d = await res.json();
              if (res.ok) {
                const url = `${window.location.origin}/portal/${d.token}`;
                navigator.clipboard.writeText(`Portal: ${url}\nPIN: ${d.pin}`);
                toast.success(`Portal activado - PIN: ${d.pin} (copiado)`);
              }
            } catch { toast.error('Error'); }
          }} className="px-3 py-2 text-sm font-medium text-blue-400 border border-blue-500/30 rounded-lg hover:bg-blue-500/10 transition-colors flex items-center gap-1.5">
            <Send className="w-4 h-4" /> Portal
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Facturado (año)', value: fmt(resumen?.totalFacturadoAnio ?? resumen?.totalFacturado ?? 0), accent: 'text-white' },
          { label: 'Pendiente cobro', value: fmt(resumen?.pendienteCobro ?? 0), accent: (resumen?.pendienteCobro ?? 0) > 0 ? 'text-orange-400' : 'text-green-400' },
          { label: 'Nº facturas', value: String(resumen?.numFacturas ?? resumen?.nFacturas ?? 0), accent: 'text-indigo-400' },
          { label: 'Score crédito', value: scoring ? `${scoring.score}/100` : '—', accent: scoring?.score >= 80 ? 'text-green-400' : scoring?.score >= 60 ? 'text-yellow-400' : scoring?.score >= 40 ? 'text-orange-400' : scoring ? 'text-red-400' : 'text-slate-400' },
          { label: 'DSO', value: scoring ? `${scoring.dso} días` : '—', accent: scoring?.dso <= 30 ? 'text-green-400' : scoring?.dso <= 60 ? 'text-yellow-400' : 'text-red-400' },
        ].map((k, i) => (
          <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <p className={`text-xl font-bold ${k.accent}`}>{k.value}</p>
            <p className="text-xs text-slate-500 mt-1">{k.label}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="border-b border-slate-800 overflow-x-auto">
        <div className="flex gap-0.5 min-w-max">
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button key={tab.key} onClick={() => handleTabClick(tab.key)}
                className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 -mb-px flex items-center gap-1.5 whitespace-nowrap ${
                  activeTab === tab.key ? "text-white border-blue-500" : "text-slate-500 border-transparent hover:text-slate-300"
                }`}>
                <Icon className="w-3.5 h-3.5" />{tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ═══ TAB: RESUMEN ═══ */}
      {activeTab === "resumen" && (
        <div className="space-y-6">
          {resumen && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Resumen financiero</h3>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <p className="text-lg font-bold text-white">{fmt(resumen.totalFacturado ?? resumen.totalFacturadoAnio ?? 0)}</p>
                  <p className="text-xs text-slate-500 mt-0.5">Total facturado</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-green-400">{fmt(resumen.totalCobrado ?? ((resumen.totalFacturado ?? resumen.totalFacturadoAnio ?? 0) - (resumen.pendienteCobro ?? 0)))}</p>
                  <p className="text-xs text-slate-500 mt-0.5">Total cobrado</p>
                </div>
                <div>
                  <p className={`text-lg font-bold ${(resumen.pendienteCobro ?? 0) > 0 ? "text-orange-400" : "text-green-400"}`}>{fmt(resumen.pendienteCobro ?? 0)}</p>
                  <p className="text-xs text-slate-500 mt-0.5">Pendiente</p>
                </div>
              </div>
            </div>
          )}

          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Datos del cliente</h3>
            <div className="grid grid-cols-2 gap-x-8 gap-y-3 text-sm">
              {cliente.cifNif && <div><span className="text-slate-500">CIF/NIF:</span> <span className="text-slate-300 font-mono">{cliente.cifNif}</span></div>}
              {cliente.tipoCliente && <div><span className="text-slate-500">Tipo:</span> <span className="text-slate-300">{cliente.tipoCliente}</span></div>}
              {cliente.telefono && <div><span className="text-slate-500">Teléfono:</span> <a href={`tel:${cliente.telefono}`} className="text-blue-400 hover:underline ml-1">{cliente.telefono}</a></div>}
              {cliente.movil && <div><span className="text-slate-500">Móvil:</span> <a href={`tel:${cliente.movil}`} className="text-blue-400 hover:underline ml-1">{cliente.movil}</a></div>}
              {cliente.email && <div><span className="text-slate-500">Email:</span> <a href={`mailto:${cliente.email}`} className="text-blue-400 hover:underline ml-1">{cliente.email}</a></div>}
              {cliente.web && <div><span className="text-slate-500">Web:</span> <a href={cliente.web.startsWith("http") ? cliente.web : `https://${cliente.web}`} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline ml-1">{cliente.web}</a></div>}
              {(cliente.direccion || cliente.ciudad) && (
                <div className="col-span-2"><span className="text-slate-500">Dirección:</span> <span className="text-slate-300 ml-1">{[cliente.direccion, cliente.codigoPostal, cliente.ciudad, cliente.provincia, cliente.pais].filter(Boolean).join(", ")}</span></div>
              )}
              {cliente.formaPago?.nombre && <div><span className="text-slate-500">Forma pago:</span> <span className="text-slate-300 ml-1">{cliente.formaPago.nombre}</span></div>}
              {cliente.tipoIva != null && <div><span className="text-slate-500">IVA:</span> <span className="text-slate-300 ml-1">{cliente.tipoIva}%</span></div>}
              {cliente.descuento > 0 && <div><span className="text-slate-500">Descuento:</span> <span className="text-slate-300 ml-1">{cliente.descuento}%</span></div>}
              {cliente.iban && <div><span className="text-slate-500">IBAN:</span> <span className="text-slate-300 font-mono ml-1">{cliente.iban}</span></div>}
              {cliente.mandatoSEPA && <div><span className="text-slate-500">Mandato SEPA:</span> <span className="text-slate-300 font-mono ml-1">{cliente.mandatoSEPA}</span></div>}
            </div>
          </div>

          {resumen?.evolucionMensual && resumen.evolucionMensual.length > 0 && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
              <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Facturación últimos 12 meses</h3>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={resumen.evolucionMensual}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="mes" tick={{ fill: "#94a3b8", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "#475569" }} />
                  <YAxis tick={{ fill: "#94a3b8", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "#475569" }}
                    tickFormatter={(v: number) => v >= 1000 ? `${(v/1000).toFixed(0)}k` : String(v)} />
                  <Tooltip contentStyle={{ backgroundColor: "#1e293b", border: "1px solid #334155", borderRadius: "8px", color: "#fff" }}
                    formatter={(value: number) => [fmt(value), "Importe"]} />
                  <Bar dataKey="importe" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      )}

      {/* ═══ TAB: SCORING ═══ */}
      {activeTab === "scoring" && (
        <div className="space-y-6">
          {!scoring ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center">
              <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-slate-500 text-sm mt-3">Calculando scoring...</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Score Card */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 flex flex-col items-center">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Credit Score</h3>
                  <ScoreRing score={scoring.score} />
                  <div className={`mt-3 text-sm font-semibold px-3 py-1 rounded-full ${
                    scoring.nivelRiesgo === 'BAJO' ? 'bg-green-500/10 text-green-400' :
                    scoring.nivelRiesgo === 'MEDIO' ? 'bg-yellow-500/10 text-yellow-400' :
                    scoring.nivelRiesgo === 'ALTO' ? 'bg-orange-500/10 text-orange-400' :
                    'bg-red-500/10 text-red-400'
                  }`}>
                    Riesgo {scoring.nivelRiesgo.toLowerCase().replace('_', ' ')}
                  </div>
                  <div className="flex items-center gap-1 mt-2 text-sm">
                    {scoring.tendencia === 'mejorando' && <><TrendingUp className="w-4 h-4 text-green-400" /><span className="text-green-400">Mejorando</span></>}
                    {scoring.tendencia === 'empeorando' && <><TrendingDown className="w-4 h-4 text-red-400" /><span className="text-red-400">Empeorando</span></>}
                    {scoring.tendencia === 'estable' && <><Minus className="w-4 h-4 text-slate-400" /><span className="text-slate-400">Estable</span></>}
                  </div>
                </div>

                {/* Metrics */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Métricas clave</h3>
                  {[
                    { label: 'DSO (días cobro medio)', value: `${scoring.dso} días`, color: scoring.dso <= 30 ? 'text-green-400' : scoring.dso <= 60 ? 'text-yellow-400' : 'text-red-400', icon: Clock },
                    { label: 'Fiabilidad de pago', value: `${scoring.fiabilidadPago}%`, color: scoring.fiabilidadPago >= 85 ? 'text-green-400' : scoring.fiabilidadPago >= 70 ? 'text-yellow-400' : 'text-red-400', icon: CheckCircle },
                    { label: 'Facturas vencidas', value: String(scoring.facturasVencidas), color: scoring.facturasVencidas === 0 ? 'text-green-400' : 'text-red-400', icon: AlertTriangle },
                    { label: 'Total facturas', value: String(scoring.totalFacturas), color: 'text-indigo-400', icon: FileText },
                    { label: 'Riesgo actual', value: fmt(scoring.riesgoActual), color: scoring.riesgoActual > 0 ? 'text-orange-400' : 'text-green-400', icon: CreditCard },
                  ].map((m, i) => {
                    const Icon = m.icon;
                    return (
                      <div key={i} className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm text-slate-400"><Icon className="w-4 h-4" />{m.label}</div>
                        <span className={`text-sm font-semibold ${m.color}`}>{m.value}</span>
                      </div>
                    );
                  })}
                  {scoring.limiteCredito && (
                    <div className="pt-3 border-t border-slate-800">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-slate-400">Límite de crédito</span>
                        <span className="text-white font-semibold">{fmt(scoring.limiteCredito)}</span>
                      </div>
                      <div className="mt-2 bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div className={`h-full rounded-full transition-all ${
                          scoring.riesgoActual / scoring.limiteCredito > 0.9 ? 'bg-red-500' :
                          scoring.riesgoActual / scoring.limiteCredito > 0.7 ? 'bg-orange-500' : 'bg-green-500'
                        }`} style={{ width: `${Math.min(100, (scoring.riesgoActual / scoring.limiteCredito) * 100)}%` }} />
                      </div>
                      <div className="text-xs text-slate-500 mt-1">
                        {fmt(scoring.riesgoActual)} de {fmt(scoring.limiteCredito)} utilizado ({Math.round((scoring.riesgoActual / scoring.limiteCredito) * 100)}%)
                      </div>
                    </div>
                  )}
                </div>

                {/* Facturas stats */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
                  <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Estado facturas</h3>
                  {[
                    { label: 'Cobradas', value: scoring.facturasCobradas, total: scoring.totalFacturas, color: 'bg-green-500' },
                    { label: 'Pendientes', value: scoring.totalFacturas - scoring.facturasCobradas - scoring.facturasVencidas, total: scoring.totalFacturas, color: 'bg-blue-500' },
                    { label: 'Vencidas', value: scoring.facturasVencidas, total: scoring.totalFacturas, color: 'bg-red-500' },
                  ].map((s, i) => (
                    <div key={i}>
                      <div className="flex items-center justify-between text-sm mb-1">
                        <span className="text-slate-400">{s.label}</span>
                        <span className="text-white font-medium">{s.value}</span>
                      </div>
                      <div className="bg-slate-800 rounded-full h-2 overflow-hidden">
                        <div className={`h-full rounded-full ${s.color}`} style={{ width: `${s.total > 0 ? (s.value / s.total) * 100 : 0}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Aging */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-4">Antigüedad de deuda (Aging)</h3>
                <AgingBar aging={scoring.aging} />
              </div>
            </>
          )}
        </div>
      )}

      {/* ═══ TAB: DOCUMENTOS ═══ */}
      {activeTab === "documentos" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            {([
              { key: 'facturas', label: 'Facturas', count: facturas.length, icon: FileText },
              { key: 'presupuestos', label: 'Presupuestos', count: presupuestos.length, icon: ClipboardList },
              { key: 'pedidos', label: 'Pedidos', count: pedidos.length, icon: ShoppingCart },
              { key: 'albaranes', label: 'Albaranes', count: albaranes.length, icon: Truck },
            ] as const).map(st => {
              const Icon = st.icon;
              return (
                <button key={st.key} onClick={() => { setDocSubTab(st.key); setFiltroEstado(''); }}
                  className={`px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors ${
                    docSubTab === st.key ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30' : 'text-slate-400 hover:bg-slate-800 border border-transparent'
                  }`}>
                  <Icon className="w-4 h-4" />{st.label}<span className="text-xs opacity-60 ml-1">({st.count})</span>
                </button>
              );
            })}
          </div>

          {docSubTab === 'facturas' && (
            <DocTable
              data={facturas} estadoMap={ESTADO_FACTURA} filtro={filtroEstado} setFiltro={setFiltroEstado}
              columns={[
                { key: 'numero', label: 'Número', render: (f: any) => <span className="font-mono text-indigo-400">{f.numeroCompleto || f.numero}</span> },
                { key: 'fecha', label: 'Fecha', render: (f: any) => fmtDate(f.fecha) },
                { key: 'total', label: 'Total', render: (f: any) => <span className="font-semibold">{fmt(f.total)}</span> },
                { key: 'pagado', label: 'Pagado', render: (f: any) => <span className="text-green-400">{fmt(f.pagado ?? f.totalCobrado ?? f.totalPagado ?? 0)}</span> },
                { key: 'estado', label: 'Estado', render: (f: any) => <Badge estado={f.estado} map={ESTADO_FACTURA} /> },
              ]}
            />
          )}
          {docSubTab === 'presupuestos' && (
            <DocTable
              data={presupuestos} estadoMap={ESTADO_PRES} filtro={filtroEstado} setFiltro={setFiltroEstado}
              columns={[
                { key: 'numero', label: 'Número', render: (f: any) => <span className="font-mono text-indigo-400">{f.numero}</span> },
                { key: 'fecha', label: 'Fecha', render: (f: any) => fmtDate(f.fecha) },
                { key: 'total', label: 'Total', render: (f: any) => <span className="font-semibold">{fmt(f.total)}</span> },
                { key: 'validez', label: 'Validez', render: (f: any) => fmtDate(f.fechaValidez) },
                { key: 'estado', label: 'Estado', render: (f: any) => <Badge estado={f.estado} map={ESTADO_PRES} /> },
              ]}
            />
          )}
          {docSubTab === 'pedidos' && (
            <DocTable
              data={pedidos} estadoMap={ESTADO_PEDIDO} filtro={filtroEstado} setFiltro={setFiltroEstado}
              columns={[
                { key: 'numero', label: 'Número', render: (f: any) => <span className="font-mono text-indigo-400">{f.numero}</span> },
                { key: 'fecha', label: 'Fecha', render: (f: any) => fmtDate(f.fecha) },
                { key: 'total', label: 'Total', render: (f: any) => <span className="font-semibold">{fmt(f.total)}</span> },
                { key: 'lineas', label: 'Líneas', render: (f: any) => f._count?.lineas ?? '—' },
                { key: 'estado', label: 'Estado', render: (f: any) => <Badge estado={f.estado} map={ESTADO_PEDIDO} /> },
              ]}
            />
          )}
          {docSubTab === 'albaranes' && (
            <DocTable
              data={albaranes} estadoMap={ESTADO_ALBARAN} filtro={filtroEstado} setFiltro={setFiltroEstado}
              columns={[
                { key: 'numero', label: 'Número', render: (f: any) => <span className="font-mono text-indigo-400">{f.numero}</span> },
                { key: 'fecha', label: 'Fecha', render: (f: any) => fmtDate(f.fecha) },
                { key: 'total', label: 'Total', render: (f: any) => <span className="font-semibold">{fmt(f.total)}</span> },
                { key: 'lineas', label: 'Líneas', render: (f: any) => f._count?.lineas ?? '—' },
                { key: 'estado', label: 'Estado', render: (f: any) => <Badge estado={f.estado} map={ESTADO_ALBARAN} /> },
              ]}
            />
          )}
        </div>
      )}

      {/* ═══ TAB: CUENTA CORRIENTE ═══ */}
      {activeTab === "cuentaCorriente" && (
        <div className="space-y-4">
          {cuentaCorriente && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wider">Saldo actual</p>
                <p className={`text-2xl font-bold mt-1 ${cuentaCorriente.saldoActual > 0 ? 'text-orange-400' : 'text-green-400'}`}>
                  {fmt(cuentaCorriente.saldoActual)}
                </p>
              </div>
              <div className="text-right text-sm text-slate-400">
                {cuentaCorriente.movimientos?.length || 0} movimientos
              </div>
            </div>
          )}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-800">
                  {["Fecha", "Concepto", "Cargo", "Abono", "Saldo"].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(!cuentaCorriente?.movimientos || cuentaCorriente.movimientos.length === 0) ? (
                  <tr><td colSpan={5} className="py-12 text-center text-slate-500 italic">Sin movimientos</td></tr>
                ) : [...cuentaCorriente.movimientos].reverse().map((m: any, i: number) => (
                  <tr key={i} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(m.fecha)}</td>
                    <td className="px-4 py-3 text-sm text-slate-300">{m.concepto}</td>
                    <td className="px-4 py-3 text-sm text-red-400">{m.cargo > 0 ? fmt(m.cargo) : ''}</td>
                    <td className="px-4 py-3 text-sm text-green-400">{m.abono > 0 ? fmt(m.abono) : ''}</td>
                    <td className={`px-4 py-3 text-sm font-semibold ${m.saldo > 0 ? 'text-orange-400' : 'text-green-400'}`}>{fmt(m.saldo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ═══ TAB: TIMELINE ═══ */}
      {activeTab === "timeline" && (
        <div className="space-y-1">
          {eventos.length === 0 ? (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center"><p className="text-slate-500 italic">Sin actividad registrada</p></div>
          ) : eventos.map((ev: any, i: number) => (
            <div key={i} className="flex gap-3 group">
              <div className="flex flex-col items-center">
                <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                  ev.tipo === 'factura' ? 'bg-indigo-500/20 text-indigo-400' :
                  ev.tipo === 'cobro' ? 'bg-green-500/20 text-green-400' :
                  'bg-slate-700 text-slate-400'
                }`}>
                  {ev.tipo === 'factura' && <FileText className="w-4 h-4" />}
                  {ev.tipo === 'cobro' && <CreditCard className="w-4 h-4" />}
                  {ev.tipo === 'nota' && <StickyNote className="w-4 h-4" />}
                </div>
                {i < eventos.length - 1 && <div className="w-px flex-1 bg-slate-800 my-1" />}
              </div>
              <div className="pb-4 flex-1">
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-3 group-hover:border-slate-700 transition-colors">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-white font-medium">
                      {ev.tipo === 'factura' && `Factura ${ev.datos.numeroCompleto} — ${fmt(ev.datos.total)}`}
                      {ev.tipo === 'cobro' && `Cobro ${fmt(ev.datos.importe)} (${ev.datos.formaPago || ev.datos.factura?.numeroCompleto || ''})`}
                      {ev.tipo === 'nota' && (ev.datos.texto?.slice(0, 80) || 'Nota')}
                    </span>
                    {ev.tipo === 'factura' && ev.datos.estado && <Badge estado={ev.datos.estado} map={ESTADO_FACTURA} />}
                  </div>
                  <p className="text-xs text-slate-500 mt-1">{fmtDate(ev.fecha)}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ═══ TAB: CONTACTOS ═══ */}
      {activeTab === "contactos" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-medium text-slate-400">Contactos ({contactos.length})</h3>
            {!showAddContacto && (
              <button onClick={() => { setShowAddContacto(true); setEditingContacto(null); setContactoForm({ nombre: "", cargo: "", email: "", telefono: "", principal: false }); }}
                className="px-3 py-1.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Añadir
              </button>
            )}
          </div>

          {showAddContacto && (
            <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-medium text-white">{editingContacto ? "Editar contacto" : "Nuevo contacto"}</h4>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { key: 'nombre', label: 'Nombre *', placeholder: 'Nombre completo' },
                  { key: 'cargo', label: 'Cargo', placeholder: 'Cargo' },
                  { key: 'email', label: 'Email', placeholder: 'email@ejemplo.com', type: 'email' },
                  { key: 'telefono', label: 'Teléfono', placeholder: 'Teléfono' },
                ].map(f => (
                  <div key={f.key}>
                    <label className="block text-xs text-slate-500 mb-1">{f.label}</label>
                    <input value={contactoForm[f.key]} onChange={e => setContactoForm((p: any) => ({ ...p, [f.key]: e.target.value }))}
                      type={f.type || 'text'} placeholder={f.placeholder}
                      className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" checked={contactoForm.principal} onChange={e => setContactoForm((p: any) => ({ ...p, principal: e.target.checked }))}
                  className="rounded border-slate-600 bg-slate-800 text-blue-500" />
                <label className="text-sm text-slate-400">Contacto principal</label>
              </div>
              <div className="flex gap-2 pt-2">
                <button onClick={guardarContacto} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700">{editingContacto ? "Actualizar" : "Guardar"}</button>
                <button onClick={() => { setShowAddContacto(false); setEditingContacto(null); }} className="px-4 py-2 text-sm text-slate-400 border border-slate-700 rounded-lg hover:border-slate-600">Cancelar</button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {contactos.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center"><p className="text-slate-500 italic">Sin contactos</p></div>
            ) : contactos.map((c: any) => (
              <div key={c.id} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-start justify-between hover:border-slate-700 transition-colors">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-white font-medium">{c.nombre}</span>
                    {c.principal && <span className="text-[10px] px-1.5 py-0.5 bg-blue-500/20 text-blue-400 rounded-full">Principal</span>}
                  </div>
                  {c.cargo && <div className="text-xs text-slate-500 mt-0.5">{c.cargo}</div>}
                  <div className="flex gap-4 mt-1">
                    {c.email && <a href={`mailto:${c.email}`} className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"><Mail className="w-3 h-3" />{c.email}</a>}
                    {c.telefono && <a href={`tel:${c.telefono}`} className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"><Phone className="w-3 h-3" />{c.telefono}</a>}
                  </div>
                </div>
                <div className="flex gap-1 flex-shrink-0">
                  <button onClick={() => { setContactoForm({ nombre: c.nombre||'', cargo: c.cargo||'', email: c.email||'', telefono: c.telefono||'', principal: c.principal||false }); setEditingContacto(c.id); setShowAddContacto(true); }}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-blue-400 hover:bg-slate-800" title="Editar">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></svg>
                  </button>
                  <button onClick={() => eliminarContacto(c.id)} className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-slate-800" title="Eliminar">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ═══ TAB: NOTAS ═══ */}
      {activeTab === "notas" && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
            <textarea value={nuevaNota} onChange={e => setNuevaNota(e.target.value)} rows={3}
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 resize-none"
              placeholder="Escribe una nota..." />
            <button onClick={añadirNota} disabled={!nuevaNota.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
              Añadir nota
            </button>
          </div>
          <div className="space-y-2">
            {notas.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-8 text-center"><p className="text-slate-500 italic">Sin notas</p></div>
            ) : notas.map((n: any, i: number) => (
              <div key={n.id || i} className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                <p className="text-sm text-slate-300 whitespace-pre-wrap">{n.texto}</p>
                <p className="text-xs text-slate-600 mt-2">{fmtDate(n.fecha || n.createdAt || n.creadoEn)}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Reusable Document Table ──────────────────────────────
function DocTable({ data, estadoMap, filtro, setFiltro, columns }: {
  data: any[]; estadoMap: Record<string, any>; filtro: string; setFiltro: (v: string) => void;
  columns: { key: string; label: string; render: (item: any) => React.ReactNode }[];
}) {
  const filtered = filtro ? data.filter(d => d.estado === filtro) : data;
  return (
    <>
      <div className="flex items-center gap-3">
        <select value={filtro} onChange={e => setFiltro(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
          <option value="">Todos</option>
          {Object.entries(estadoMap).map(([k, v]: [string, any]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <span className="text-xs text-slate-500">{filtered.length} documentos</span>
      </div>
      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-800">
              {columns.map(c => <th key={c.key} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={columns.length} className="py-12 text-center text-slate-500 italic">Sin documentos</td></tr>
            ) : filtered.map((d: any) => (
              <tr key={d.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
                {columns.map(c => <td key={c.key} className="px-4 py-3 text-sm text-slate-300">{c.render(d)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
