import { useState, useEffect } from 'react';
import { ArrowRightLeft, Plus, Truck, Package, CheckCircle2, Clock, Search, X, ChevronDown, ChevronRight, Send, PackageCheck } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

interface Almacen { id: string; codigo: string; nombre: string; direccion?: string; principal: boolean; }
interface Linea { id: string; articuloId: string; cantidad: number; cantidadRecibida: number; observaciones?: string; }
interface Traspaso {
  id: string; numero: string; fecha: string; estado: string; observaciones?: string;
  almacenOrigen: { codigo: string; nombre: string };
  almacenDestino: { codigo: string; nombre: string };
  creadoPor: { nombre: string };
  lineas: Linea[];
}
interface Articulo { id: string; referencia: string; nombre: string; stockActual: number; }

const ESTADOS: Record<string, { label: string; color: string }> = {
  PENDIENTE: { label: 'Pendiente', color: 'bg-yellow-500/20 text-yellow-400' },
  EN_TRANSITO: { label: 'En tránsito', color: 'bg-blue-500/20 text-blue-400' },
  RECIBIDO_PARCIAL: { label: 'Parcial', color: 'bg-orange-500/20 text-orange-400' },
  COMPLETADO: { label: 'Completado', color: 'bg-green-500/20 text-green-400' },
  CANCELADO: { label: 'Cancelado', color: 'bg-red-500/20 text-red-400' },
};

export default function TraspasosPage() {
  const [traspasos, setTraspasos] = useState<Traspaso[]>([]);
  const [almacenes, setAlmacenes] = useState<Almacen[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showAlmacenModal, setShowAlmacenModal] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const [form, setForm] = useState({ almacenOrigenId: '', almacenDestinoId: '', observaciones: '', lineas: [] as { articuloId: string; nombre: string; cantidad: number }[] });
  const [almacenForm, setAlmacenForm] = useState({ codigo: '', nombre: '', direccion: '' });
  const [artSearch, setArtSearch] = useState('');
  const [artResults, setArtResults] = useState<Articulo[]>([]);

  const cargar = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (filtroEstado) qs.set('estado', filtroEstado);
      if (search) qs.set('search', search);
      const [tRes, aRes] = await Promise.all([
        fetch(`${API}/almacen/traspasos?${qs}`, { headers: hdrs() }),
        fetch(`${API}/almacen/almacenes`, { headers: hdrs() }),
      ]);
      if (tRes.ok) setTraspasos(await tRes.json());
      if (aRes.ok) setAlmacenes(await aRes.json());
    } catch { toast.error('Error al cargar'); }
    setLoading(false);
  };

  useEffect(() => { cargar(); }, [filtroEstado]);

  const buscarArticulos = async (q: string) => {
    setArtSearch(q);
    if (q.length < 2) { setArtResults([]); return; }
    try {
      const r = await fetch(`${API}/articulos?search=${encodeURIComponent(q)}&limit=10`, { headers: hdrs() });
      if (r.ok) { const d = await r.json(); setArtResults(d.articulos || d); }
    } catch {}
  };

  const addLinea = (art: Articulo) => {
    if (form.lineas.some(l => l.articuloId === art.id)) return;
    setForm(f => ({ ...f, lineas: [...f.lineas, { articuloId: art.id, nombre: `${art.referencia} - ${art.nombre}`, cantidad: 1 }] }));
    setArtSearch(''); setArtResults([]);
  };

  const crearTraspaso = async () => {
    if (!form.almacenOrigenId || !form.almacenDestinoId || !form.lineas.length) {
      toast.error('Complete origen, destino y al menos una línea'); return;
    }
    try {
      const r = await fetch(`${API}/almacen/traspasos`, {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ almacenOrigenId: form.almacenOrigenId, almacenDestinoId: form.almacenDestinoId, observaciones: form.observaciones, lineas: form.lineas.map(l => ({ articuloId: l.articuloId, cantidad: l.cantidad })) }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Traspaso creado');
      setShowCreate(false);
      setForm({ almacenOrigenId: '', almacenDestinoId: '', observaciones: '', lineas: [] });
      cargar();
    } catch (e: any) { toast.error(e.message); }
  };

  const crearAlmacen = async () => {
    try {
      const r = await fetch(`${API}/almacen/almacenes`, { method: 'POST', headers: hdrs(), body: JSON.stringify(almacenForm) });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Almacén creado');
      setShowAlmacenModal(false);
      setAlmacenForm({ codigo: '', nombre: '', direccion: '' });
      cargar();
    } catch (e: any) { toast.error(e.message); }
  };

  const enviar = async (id: string) => {
    try {
      const r = await fetch(`${API}/almacen/traspasos/${id}/enviar`, { method: 'PUT', headers: hdrs() });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Traspaso enviado');
      cargar();
    } catch (e: any) { toast.error(e.message); }
  };

  const recibir = async (id: string, lineas: Linea[]) => {
    try {
      const r = await fetch(`${API}/almacen/traspasos/${id}/recibir`, {
        method: 'PUT', headers: hdrs(),
        body: JSON.stringify({ lineas: lineas.map(l => ({ lineaId: l.id, cantidadRecibida: l.cantidad })) }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Recepción registrada');
      cargar();
    } catch (e: any) { toast.error(e.message); }
  };

  const enTransito = traspasos.filter(t => t.estado === 'EN_TRANSITO').length;
  const completados = traspasos.filter(t => t.estado === 'COMPLETADO').length;
  const totalLineas = traspasos.filter(t => t.estado === 'EN_TRANSITO').reduce((s, t) => s + t.lineas.reduce((s2, l) => s2 + l.cantidad, 0), 0);

  return (
    <div className="flex flex-col h-full p-6 gap-5 overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <ArrowRightLeft className="w-6 h-6 text-indigo-400" />Traspasos entre almacenes
          </h1>
          <p className="text-slate-400 text-sm mt-1">Gestión de movimientos inter-almacén</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowAlmacenModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <Package className="w-4 h-4" />Nuevo almacén
          </button>
          <button onClick={() => setShowCreate(true)}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-sm">
            <Plus className="w-4 h-4" />Nuevo traspaso
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'Total traspasos', value: traspasos.length, icon: ArrowRightLeft, color: 'text-indigo-400', border: 'border-indigo-500/20' },
          { label: 'En tránsito', value: enTransito, icon: Truck, color: 'text-blue-400', border: 'border-blue-500/20' },
          { label: 'Completados', value: completados, icon: CheckCircle2, color: 'text-green-400', border: 'border-green-500/20' },
          { label: 'Uds. en movimiento', value: totalLineas, icon: Package, color: 'text-amber-400', border: 'border-amber-500/20' },
        ].map(k => (
          <div key={k.label} className={`bg-slate-800 border ${k.border} rounded-xl p-5`}>
            <div className="flex items-center gap-2 text-xs text-slate-500 mb-2"><k.icon className="w-4 h-4" />{k.label}</div>
            <div className={`text-2xl font-bold ${k.color}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e => e.key === 'Enter' && cargar()}
            placeholder="Buscar por número o almacén..." className="w-full pl-10 pr-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm" />
        </div>
        <select value={filtroEstado} onChange={e => setFiltroEstado(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
          <option value="">Todos los estados</option>
          {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-700/30">
                <th className="w-8 px-3 py-3" />
                {['Número', 'Fecha', 'Origen → Destino', 'Estado', 'Líneas', 'Acciones'].map(h => (
                  <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {traspasos.map(t => {
                const isExp = expanded === t.id;
                const est = ESTADOS[t.estado] || { label: t.estado, color: 'bg-slate-500/20 text-slate-400' };
                return (
                  <>
                    <tr key={t.id} className="border-b border-slate-700/50 hover:bg-slate-700/20 cursor-pointer" onClick={() => setExpanded(isExp ? null : t.id)}>
                      <td className="px-3 py-3 text-slate-500">{isExp ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}</td>
                      <td className="px-4 py-3 text-white font-mono font-medium">{t.numero}</td>
                      <td className="px-4 py-3 text-slate-400">{new Date(t.fecha).toLocaleDateString('es-ES')}</td>
                      <td className="px-4 py-3">
                        <span className="text-white">{t.almacenOrigen.nombre}</span>
                        <span className="text-slate-500 mx-2">→</span>
                        <span className="text-white">{t.almacenDestino.nombre}</span>
                      </td>
                      <td className="px-4 py-3"><span className={`px-2 py-1 rounded-full text-xs font-medium ${est.color}`}>{est.label}</span></td>
                      <td className="px-4 py-3 text-slate-400">{t.lineas.length}</td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1" onClick={e => e.stopPropagation()}>
                          {t.estado === 'PENDIENTE' && (
                            <button onClick={() => enviar(t.id)} className="p-1.5 bg-blue-600/20 text-blue-400 rounded hover:bg-blue-600/30" title="Enviar">
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {['EN_TRANSITO', 'RECIBIDO_PARCIAL'].includes(t.estado) && (
                            <button onClick={() => recibir(t.id, t.lineas)} className="p-1.5 bg-green-600/20 text-green-400 rounded hover:bg-green-600/30" title="Recibir todo">
                              <PackageCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {isExp && (
                      <tr key={t.id + '-detail'} className="bg-slate-900/50">
                        <td colSpan={7} className="px-6 py-4">
                          <div className="text-xs text-slate-500 mb-2">Creado por {t.creadoPor.nombre} {t.observaciones ? `· ${t.observaciones}` : ''}</div>
                          <table className="w-full text-xs">
                            <thead><tr className="text-slate-500"><th className="text-left py-1">Artículo</th><th className="text-right py-1">Cantidad</th><th className="text-right py-1">Recibido</th><th className="text-right py-1">Progreso</th></tr></thead>
                            <tbody>
                              {t.lineas.map(l => (
                                <tr key={l.id} className="border-t border-slate-800">
                                  <td className="py-1.5 text-slate-300">{l.articuloId.slice(0, 8)}...</td>
                                  <td className="text-right text-white">{l.cantidad}</td>
                                  <td className="text-right text-green-400">{l.cantidadRecibida}</td>
                                  <td className="text-right">
                                    <div className="w-20 bg-slate-700 rounded-full h-1.5 ml-auto">
                                      <div className="bg-green-500 rounded-full h-1.5" style={{ width: `${Math.min((l.cantidadRecibida / l.cantidad) * 100, 100)}%` }} />
                                    </div>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
              {!traspasos.length && (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-slate-500">No hay traspasos</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Transfer Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowCreate(false)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-white">Nuevo traspaso</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Almacén origen</label>
                  <select value={form.almacenOrigenId} onChange={e => setForm(f => ({ ...f, almacenOrigenId: e.target.value }))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                    <option value="">Seleccionar...</option>
                    {almacenes.map(a => <option key={a.id} value={a.id}>{a.codigo} - {a.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Almacén destino</label>
                  <select value={form.almacenDestinoId} onChange={e => setForm(f => ({ ...f, almacenDestinoId: e.target.value }))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                    <option value="">Seleccionar...</option>
                    {almacenes.filter(a => a.id !== form.almacenOrigenId).map(a => <option key={a.id} value={a.id}>{a.codigo} - {a.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Buscar artículo</label>
                <input value={artSearch} onChange={e => buscarArticulos(e.target.value)} placeholder="Referencia o nombre..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
                {artResults.length > 0 && (
                  <div className="mt-1 bg-slate-900 border border-slate-700 rounded-lg max-h-32 overflow-y-auto">
                    {artResults.map(a => (
                      <div key={a.id} onClick={() => addLinea(a)}
                        className="px-3 py-2 hover:bg-slate-700 cursor-pointer text-sm flex justify-between">
                        <span className="text-white">{a.referencia} - {a.nombre}</span>
                        <span className="text-slate-500">Stock: {a.stockActual}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              {form.lineas.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs text-slate-400">Líneas ({form.lineas.length})</label>
                  {form.lineas.map((l, i) => (
                    <div key={l.articuloId} className="flex items-center gap-2 bg-slate-900 rounded-lg px-3 py-2">
                      <span className="flex-1 text-sm text-white truncate">{l.nombre}</span>
                      <input type="number" min={1} value={l.cantidad}
                        onChange={e => { const lineas = [...form.lineas]; lineas[i] = { ...l, cantidad: Number(e.target.value) }; setForm(f => ({ ...f, lineas })); }}
                        className="w-20 bg-slate-800 border border-slate-700 rounded px-2 py-1 text-white text-sm text-right" />
                      <button onClick={() => setForm(f => ({ ...f, lineas: f.lineas.filter((_, j) => j !== i) }))}
                        className="text-red-400 hover:text-red-300"><X className="w-4 h-4" /></button>
                    </div>
                  ))}
                </div>
              )}
              <textarea value={form.observaciones} onChange={e => setForm(f => ({ ...f, observaciones: e.target.value }))}
                placeholder="Observaciones..." rows={2}
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              <button onClick={crearTraspaso} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-sm">
                Crear traspaso
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Warehouse Modal */}
      {showAlmacenModal && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowAlmacenModal(false)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-white">Nuevo almacén</h3>
              <button onClick={() => setShowAlmacenModal(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3">
              <input value={almacenForm.codigo} onChange={e => setAlmacenForm(f => ({ ...f, codigo: e.target.value }))}
                placeholder="Código (ej: ALM01)" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              <input value={almacenForm.nombre} onChange={e => setAlmacenForm(f => ({ ...f, nombre: e.target.value }))}
                placeholder="Nombre" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              <input value={almacenForm.direccion} onChange={e => setAlmacenForm(f => ({ ...f, direccion: e.target.value }))}
                placeholder="Dirección (opcional)" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              <button onClick={crearAlmacen} className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-sm">
                Crear almacén
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
