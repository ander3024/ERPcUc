import { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import {
  ArrowLeft, Building2, FileText, ShoppingCart, CreditCard, Package,
  Clock, AlertTriangle, TrendingUp, Save, X, Edit3, CheckCircle
} from "lucide-react";
import toast from "react-hot-toast";

const API = "/api";
const fmt = (n: number) => new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR" }).format(n || 0);
const fmtDate = (d: string) => (d ? new Date(d).toLocaleDateString("es-ES") : "--");
const token = () => localStorage.getItem("accessToken") || "";
const hdrs = () => ({ "Content-Type": "application/json", Authorization: "Bearer " + token() });

const inp = "w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors";

const TABS = [
  { key: "datos", label: "Datos", icon: Building2 },
  { key: "facturas", label: "Facturas", icon: FileText },
  { key: "pedidos", label: "Pedidos", icon: ShoppingCart },
  { key: "pagos", label: "Pagos", icon: CreditCard },
  { key: "articulos", label: "Articulos", icon: Package },
];

const ESTADO_FACTURA: Record<string, { label: string; cls: string }> = {
  EMITIDA: { label: "Pendiente", cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20" },
  PARCIALMENTE_COBRADA: { label: "Parcial", cls: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  COBRADA: { label: "Pagada", cls: "bg-green-500/10 text-green-400 border-green-500/20" },
};

const ESTADO_PEDIDO: Record<string, { label: string; cls: string }> = {
  BORRADOR: { label: "Borrador", cls: "bg-slate-500/10 text-slate-400 border-slate-500/20" },
  ENVIADO: { label: "Enviado", cls: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  PARCIALMENTE_RECIBIDO: { label: "Parcial", cls: "bg-orange-500/10 text-orange-400 border-orange-500/20" },
  RECIBIDO: { label: "Recibido", cls: "bg-green-500/10 text-green-400 border-green-500/20" },
  FACTURADO: { label: "Facturado", cls: "bg-purple-500/10 text-purple-400 border-purple-500/20" },
  CANCELADO: { label: "Cancelado", cls: "bg-red-500/10 text-red-400 border-red-500/20" },
};

function Badge({ estado, map }: { estado: string; map: Record<string, { label: string; cls: string }> }) {
  const e = map[estado] || { label: estado, cls: "bg-slate-600/10 text-slate-500 border-slate-600/20" };
  return <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${e.cls}`}>{e.label}</span>;
}

export default function ProveedorDetallePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [proveedor, setProveedor] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("datos");
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [resumen, setResumen] = useState<any>(null);
  const [facturas, setFacturas] = useState<any[]>([]);
  const [pedidos, setPedidos] = useState<any[]>([]);
  const [pagos, setPagos] = useState<any[]>([]);
  const [articulos, setArticulos] = useState<any[]>([]);
  const [formasPago, setFormasPago] = useState<any[]>([]);
  const [facPag, setFacPag] = useState({ page: 1, pages: 0, total: 0 });
  const [pedPag, setPedPag] = useState({ page: 1, pages: 0, total: 0 });
  const [pagPag, setPagPag] = useState({ page: 1, pages: 0, total: 0 });
  const [artPag, setArtPag] = useState({ page: 1, pages: 0, total: 0 });

  const cargarProveedor = useCallback(async () => {
    try {
      const r = await fetch(`${API}/compras/proveedores/${id}`, { headers: hdrs() });
      if (!r.ok) { navigate("/compras/proveedores"); return; }
      const d = await r.json();
      setProveedor(d);
      setForm({ ...d });
    } catch { navigate("/compras/proveedores"); }
  }, [id, navigate]);

  const cargarResumen = useCallback(async () => {
    try {
      const r = await fetch(`${API}/compras/proveedores/${id}/resumen`, { headers: hdrs() });
      if (r.ok) setResumen(await r.json());
    } catch { /* silencioso */ }
  }, [id]);

  const cargarFacturas = useCallback(async (page = 1) => {
    try {
      const r = await fetch(`${API}/compras/proveedores/${id}/facturas-compra?page=${page}&limit=15`, { headers: hdrs() });
      if (r.ok) {
        const d = await r.json();
        setFacturas(d.data || []);
        setFacPag(d.pagination || { page: 1, pages: 0, total: 0 });
      }
    } catch { /* silencioso */ }
  }, [id]);

  const cargarPedidos = useCallback(async (page = 1) => {
    try {
      const r = await fetch(`${API}/compras/proveedores/${id}/pedidos-compra?page=${page}&limit=15`, { headers: hdrs() });
      if (r.ok) {
        const d = await r.json();
        setPedidos(d.data || []);
        setPedPag(d.pagination || { page: 1, pages: 0, total: 0 });
      }
    } catch { /* silencioso */ }
  }, [id]);

  const cargarPagos = useCallback(async (page = 1) => {
    try {
      const r = await fetch(`${API}/compras/proveedores/${id}/pagos?page=${page}&limit=15`, { headers: hdrs() });
      if (r.ok) {
        const d = await r.json();
        setPagos(d.data || []);
        setPagPag(d.pagination || { page: 1, pages: 0, total: 0 });
      }
    } catch { /* silencioso */ }
  }, [id]);

  const cargarArticulos = useCallback(async (page = 1) => {
    try {
      const r = await fetch(`${API}/compras/proveedores/${id}/articulos?page=${page}&limit=15`, { headers: hdrs() });
      if (r.ok) {
        const d = await r.json();
        setArticulos(d.data || []);
        setArtPag(d.pagination || { page: 1, pages: 0, total: 0 });
      }
    } catch { /* silencioso */ }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    Promise.all([cargarProveedor(), cargarResumen()]).finally(() => setLoading(false));
  }, [cargarProveedor, cargarResumen]);

  useEffect(() => {
    if (tab === "facturas") cargarFacturas(1);
    if (tab === "pedidos") cargarPedidos(1);
    if (tab === "pagos") cargarPagos(1);
    if (tab === "articulos") cargarArticulos(1);
  }, [tab, cargarFacturas, cargarPedidos, cargarPagos, cargarArticulos]);

  useEffect(() => {
    fetch(`${API}/config/formas-pago`, { headers: hdrs() })
      .then(r => r.ok ? r.json() : [])
      .then(d => setFormasPago(Array.isArray(d) ? d : d.data || []))
      .catch(() => {});
  }, []);

  const guardar = async () => {
    setSaving(true);
    try {
      const r = await fetch(`${API}/compras/proveedores/${id}`, {
        method: "PUT", headers: hdrs(), body: JSON.stringify(form),
      });
      const d = await r.json();
      if (r.ok) {
        toast.success("Proveedor guardado");
        setProveedor(d);
        setForm({ ...d });
        setEditMode(false);
      } else {
        toast.error(d.error || "Error al guardar");
      }
    } catch {
      toast.error("Error de conexion");
    } finally { setSaving(false); }
  };

  if (loading) return (
    <div className="p-6 flex items-center justify-center min-h-[60vh]">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500" />
    </div>
  );

  if (!proveedor) return null;

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate("/compras/proveedores")}
            className="p-2 rounded-lg bg-slate-800 border border-slate-700 text-slate-400 hover:text-white hover:border-slate-600 transition-colors">
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-bold text-white">{proveedor.nombre}</h1>
              {proveedor.cifNif && (
                <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-400">{proveedor.cifNif}</span>
              )}
              <span className={`text-xs px-2 py-0.5 rounded-full border font-medium ${proveedor.activo ? "bg-green-500/10 text-green-400 border-green-500/20" : "bg-red-500/10 text-red-400 border-red-500/20"}`}>
                {proveedor.activo ? "Activo" : "Inactivo"}
              </span>
            </div>
            <p className="text-sm text-slate-500 mt-0.5">
              {proveedor.codigo} {proveedor.ciudad ? ` - ${proveedor.ciudad}` : ""}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {editMode ? (
            <>
              <button onClick={() => { setEditMode(false); setForm({ ...proveedor }); }}
                className="px-4 py-2 text-sm text-slate-400 border border-slate-700 rounded-xl hover:border-slate-500 transition-colors flex items-center gap-2">
                <X className="w-4 h-4" /> Cancelar
              </button>
              <button onClick={guardar} disabled={saving}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 transition-colors flex items-center gap-2">
                <Save className="w-4 h-4" /> {saving ? "Guardando..." : "Guardar"}
              </button>
            </>
          ) : (
            <button onClick={() => setEditMode(true)}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 transition-colors flex items-center gap-2">
              <Edit3 className="w-4 h-4" /> Editar
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      {resumen && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <KpiCard icon={<TrendingUp className="w-5 h-5 text-blue-400" />} label="Total compras (anual)" value={fmt(resumen.totalComprasAnio)} sub={`Hist.: ${fmt(resumen.totalCompras)}`} />
          <KpiCard icon={<AlertTriangle className="w-5 h-5 text-yellow-400" />} label="Facturas pendientes" value={`${resumen.facturasPendientes?.count || 0}`} sub={fmt(resumen.facturasPendientes?.importe || 0)} />
          <KpiCard icon={<ShoppingCart className="w-5 h-5 text-purple-400" />} label="Total facturas" value={`${resumen.totalFacturas}`} sub={resumen.ultimaCompra ? `Ult.: ${fmtDate(resumen.ultimaCompra)}` : "Sin pedidos"} />
          <KpiCard icon={<Clock className="w-5 h-5 text-cyan-400" />} label="Plazo medio pago" value={`${resumen.mediaPago} dias`} sub="Dias entre factura y pago" />
          <KpiCard icon={<Package className="w-5 h-5 text-green-400" />} label="Articulos" value={`${resumen.articulosHabituales}`} sub="Con este proveedor habitual" />
        </div>
      )}

      {/* Tabs */}
      <div className="border-b border-slate-800">
        <nav className="flex gap-1 -mb-px">
          {TABS.map(t => {
            const Icon = t.icon;
            const active = tab === t.key;
            return (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${active ? "border-blue-500 text-blue-400" : "border-transparent text-slate-500 hover:text-slate-300"}`}>
                <Icon className="w-4 h-4" /> {t.label}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab content */}
      {tab === "datos" && <TabDatos proveedor={proveedor} form={form} setForm={setForm} editMode={editMode} formasPago={formasPago} />}
      {tab === "facturas" && <TabFacturas facturas={facturas} pag={facPag} onPage={cargarFacturas} />}
      {tab === "pedidos" && <TabPedidos pedidos={pedidos} pag={pedPag} onPage={cargarPedidos} />}
      {tab === "pagos" && <TabPagos pagos={pagos} pag={pagPag} onPage={cargarPagos} />}
      {tab === "articulos" && <TabArticulos articulos={articulos} pag={artPag} onPage={cargarArticulos} />}
    </div>
  );
}

function KpiCard({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: string; sub: string }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
      <div className="flex items-center gap-2 mb-2">{icon}<span className="text-xs text-slate-500">{label}</span></div>
      <p className="text-xl font-bold text-white">{value}</p>
      <p className="text-xs text-slate-500 mt-1">{sub}</p>
    </div>
  );
}

function TabDatos({ proveedor, form, setForm, editMode, formasPago }: any) {
  const Field = ({ label, field, mono }: { label: string; field: string; mono?: boolean }) => {
    if (editMode) return (
      <div>
        <label className="text-xs text-slate-500 block mb-1">{label}</label>
        <input type="text" value={form[field] || ""} onChange={e => setForm((p: any) => ({ ...p, [field]: e.target.value }))} className={inp} />
      </div>
    );
    const val = proveedor[field];
    if (!val && val !== 0) return null;
    return (
      <div className="flex justify-between items-baseline gap-4 py-1">
        <span className="text-xs text-slate-500 shrink-0">{label}</span>
        <span className={`text-sm text-slate-200 text-right ${mono ? "font-mono" : ""}`}>{val}</span>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Datos generales</h3>
        <Field label="Nombre" field="nombre" />
        <Field label="CIF/NIF" field="cifNif" mono />
        <Field label="Contacto" field="contacto" />
        <Field label="Email" field="email" />
        <Field label="Telefono" field="telefono" />
        <Field label="Movil" field="movil" />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Direccion</h3>
        <Field label="Direccion" field="direccion" />
        <Field label="Codigo Postal" field="codigoPostal" />
        <Field label="Ciudad" field="ciudad" />
        <Field label="Provincia" field="provincia" />
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Condiciones comerciales</h3>
        {editMode ? (
          <>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Forma de pago</label>
              <select value={form.formaPagoId || ""} onChange={e => setForm((p: any) => ({ ...p, formaPagoId: e.target.value }))} className={inp}>
                <option value="">Sin forma de pago</option>
                {formasPago.map((fp: any) => <option key={fp.id} value={fp.id}>{fp.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-500 block mb-1">Descuento (%)</label>
              <input type="number" step="0.01" min="0" max="100" value={form.descuento ?? 0} onChange={e => setForm((p: any) => ({ ...p, descuento: e.target.value }))} className={inp} />
            </div>
          </>
        ) : (
          <>
            {proveedor.formaPago && (
              <div className="flex justify-between items-baseline gap-4 py-1">
                <span className="text-xs text-slate-500">Forma de pago</span>
                <span className="text-sm text-slate-200">{proveedor.formaPago.nombre}</span>
              </div>
            )}
            {(proveedor.descuento > 0) && (
              <div className="flex justify-between items-baseline gap-4 py-1">
                <span className="text-xs text-slate-500">Descuento</span>
                <span className="text-sm text-slate-200">{proveedor.descuento}%</span>
              </div>
            )}
            {!proveedor.formaPago && !proveedor.descuento && (
              <p className="text-sm text-slate-600 italic">Sin condiciones especiales</p>
            )}
          </>
        )}
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">Observaciones</h3>
        {editMode ? (
          <textarea value={form.observaciones || ""} rows={4} onChange={e => setForm((p: any) => ({ ...p, observaciones: e.target.value }))} className={`${inp} resize-none`} />
        ) : (
          <p className="text-sm text-slate-400 italic">{proveedor.observaciones || "Sin observaciones"}</p>
        )}
        {editMode && (
          <div className="flex items-center gap-2 pt-2">
            <input type="checkbox" id="activo" checked={form.activo ?? true} onChange={e => setForm((p: any) => ({ ...p, activo: e.target.checked }))} className="rounded border-slate-600" />
            <label htmlFor="activo" className="text-sm text-slate-300">Proveedor activo</label>
          </div>
        )}
      </div>
    </div>
  );
}

function Paginator({ pag, onPage }: { pag: any; onPage: (p: number) => void }) {
  if (pag.pages <= 1) return null;
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t border-slate-800">
      <span className="text-xs text-slate-500">Pagina {pag.page} de {pag.pages} ({pag.total} registros)</span>
      <div className="flex gap-2">
        <button onClick={() => onPage(pag.page - 1)} disabled={pag.page <= 1} className="px-3 py-1.5 text-xs bg-slate-800 text-slate-400 rounded-lg disabled:opacity-30 hover:bg-slate-700">Anterior</button>
        <button onClick={() => onPage(pag.page + 1)} disabled={pag.page >= pag.pages} className="px-3 py-1.5 text-xs bg-slate-800 text-slate-400 rounded-lg disabled:opacity-30 hover:bg-slate-700">Siguiente</button>
      </div>
    </div>
  );
}

function TabFacturas({ facturas, pag, onPage }: { facturas: any[]; pag: any; onPage: (p: number) => void }) {
  if (facturas.length === 0) return <EmptyTab msg="No hay facturas de compra para este proveedor" />;
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      <table className="w-full">
        <thead><tr className="border-b border-slate-800">
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Numero</th>
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Fecha</th>
          <th className="text-center px-4 py-3 text-xs text-slate-500 font-medium">Estado</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Base imp.</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Total</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Pagado</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Pendiente</th>
        </tr></thead>
        <tbody>
          {facturas.map((f: any) => (
            <tr key={f.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
              <td className="px-4 py-3 text-sm font-mono text-white">{f.numero || f.numeroProveedor}</td>
              <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(f.fecha)}</td>
              <td className="px-4 py-3 text-center"><Badge estado={f.estado} map={ESTADO_FACTURA} /></td>
              <td className="px-4 py-3 text-sm text-slate-400 text-right">{fmt(Number(f.baseImponible))}</td>
              <td className="px-4 py-3 text-sm text-white text-right font-medium">{fmt(Number(f.total))}</td>
              <td className="px-4 py-3 text-sm text-green-400 text-right">{fmt(f.pagado)}</td>
              <td className="px-4 py-3 text-sm text-right">
                <span className={f.pendiente > 0.01 ? "text-yellow-400" : "text-slate-600"}>{fmt(f.pendiente)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Paginator pag={pag} onPage={onPage} />
    </div>
  );
}

function TabPedidos({ pedidos, pag, onPage }: { pedidos: any[]; pag: any; onPage: (p: number) => void }) {
  if (pedidos.length === 0) return <EmptyTab msg="No hay pedidos de compra para este proveedor" />;
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      <table className="w-full">
        <thead><tr className="border-b border-slate-800">
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Numero</th>
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Fecha</th>
          <th className="text-center px-4 py-3 text-xs text-slate-500 font-medium">Estado</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Lineas</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Base imp.</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Total</th>
        </tr></thead>
        <tbody>
          {pedidos.map((p: any) => (
            <tr key={p.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
              <td className="px-4 py-3 text-sm font-mono text-white">{p.numero}</td>
              <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(p.fecha)}</td>
              <td className="px-4 py-3 text-center"><Badge estado={p.estado} map={ESTADO_PEDIDO} /></td>
              <td className="px-4 py-3 text-sm text-slate-400 text-right">{p._count?.lineas ?? "--"}</td>
              <td className="px-4 py-3 text-sm text-slate-400 text-right">{fmt(Number(p.baseImponible))}</td>
              <td className="px-4 py-3 text-sm text-white text-right font-medium">{fmt(Number(p.total))}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Paginator pag={pag} onPage={onPage} />
    </div>
  );
}

function TabPagos({ pagos, pag, onPage }: { pagos: any[]; pag: any; onPage: (p: number) => void }) {
  if (pagos.length === 0) return <EmptyTab msg="No hay pagos registrados para este proveedor" />;
  let acumulado = 0;
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      <table className="w-full">
        <thead><tr className="border-b border-slate-800">
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Fecha</th>
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Factura</th>
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Forma pago</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Importe</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Acumulado</th>
        </tr></thead>
        <tbody>
          {pagos.map((p: any) => {
            acumulado += Number(p.importe);
            return (
              <tr key={p.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
                <td className="px-4 py-3 text-sm text-slate-400">{fmtDate(p.fecha)}</td>
                <td className="px-4 py-3 text-sm font-mono text-white">{p.factura?.numeroProveedor || "--"}</td>
                <td className="px-4 py-3 text-sm text-slate-400">{p.formaPago}</td>
                <td className="px-4 py-3 text-sm text-green-400 text-right font-medium">{fmt(Number(p.importe))}</td>
                <td className="px-4 py-3 text-sm text-slate-400 text-right">{fmt(acumulado)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <Paginator pag={pag} onPage={onPage} />
    </div>
  );
}

function TabArticulos({ articulos, pag, onPage }: { articulos: any[]; pag: any; onPage: (p: number) => void }) {
  if (articulos.length === 0) return <EmptyTab msg="Este proveedor no es habitual de ningun articulo" />;
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
      <table className="w-full">
        <thead><tr className="border-b border-slate-800">
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Referencia</th>
          <th className="text-left px-4 py-3 text-xs text-slate-500 font-medium">Nombre</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">P. Coste</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">P. Venta</th>
          <th className="text-right px-4 py-3 text-xs text-slate-500 font-medium">Stock</th>
          <th className="text-center px-4 py-3 text-xs text-slate-500 font-medium">Estado</th>
        </tr></thead>
        <tbody>
          {articulos.map((a: any) => (
            <tr key={a.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
              <td className="px-4 py-3 text-sm font-mono text-blue-400">{a.referencia}</td>
              <td className="px-4 py-3 text-sm text-white">{a.nombre}</td>
              <td className="px-4 py-3 text-sm text-slate-400 text-right">{fmt(Number(a.precioCoste))}</td>
              <td className="px-4 py-3 text-sm text-slate-400 text-right">{fmt(Number(a.precioVenta))}</td>
              <td className="px-4 py-3 text-sm text-right">
                <span className={Number(a.stockActual) <= 0 ? "text-red-400" : "text-white"}>{a.stockActual}</span>
              </td>
              <td className="px-4 py-3 text-center">
                <span className={`text-xs px-2 py-0.5 rounded-full border ${a.activo ? "bg-green-500/10 text-green-400 border-green-500/20" : "bg-slate-700 text-slate-500 border-slate-600"}`}>
                  {a.activo ? "Activo" : "Inactivo"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Paginator pag={pag} onPage={onPage} />
    </div>
  );
}

function EmptyTab({ msg }: { msg: string }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center">
      <p className="text-slate-500 text-sm">{msg}</p>
    </div>
  );
}
