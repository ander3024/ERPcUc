import { useState, useEffect, useCallback } from 'react';
import {
  Layers, Plus, Search, X, Save, Package, ArrowUpCircle, ArrowDownCircle,
  AlertTriangle, Clock, Eye, ChevronLeft, ChevronRight, Filter, Calendar,
  Warehouse, TrendingUp, TrendingDown, RotateCcw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../services/api';
import clsx from 'clsx';

interface Lote {
  id: string;
  articuloId: string;
  numeroLote: string;
  fechaFabricacion: string | null;
  fechaCaducidad: string | null;
  proveedor: string | null;
  cantidad: number;
  cantidadInicial: number;
  almacenId: string | null;
  estado: string;
  observaciones: string | null;
  createdAt: string;
  updatedAt: string;
  articulo: { id: string; referencia: string; nombre: string; precioCoste: number };
  almacen: { id: string; codigo: string; nombre: string } | null;
  _count: { movimientos: number };
}

interface Movimiento {
  id: string;
  loteId: string;
  tipo: string;
  cantidad: number;
  documentoTipo: string | null;
  documentoId: string | null;
  documentoNumero: string | null;
  observaciones: string | null;
  createdAt: string;
}

interface LoteDetalle extends Omit<Lote, '_count'> {
  movimientos: Movimiento[];
}

interface Almacen {
  id: string;
  codigo: string;
  nombre: string;
}

interface Resumen {
  activos: number;
  agotados: number;
  totalLotes: number;
  proximosCaducar: number;
  caducados: number;
  valorTotal: number;
}

const ESTADOS = ['ACTIVO', 'AGOTADO', 'CADUCADO', 'RETIRADO'];
const TIPOS_MOV = ['ENTRADA', 'SALIDA', 'AJUSTE', 'TRASPASO'];

const estadoBadge: Record<string, string> = {
  ACTIVO: 'bg-emerald-500/20 text-emerald-400',
  AGOTADO: 'bg-slate-500/20 text-slate-400',
  CADUCADO: 'bg-red-500/20 text-red-400',
  RETIRADO: 'bg-orange-500/20 text-orange-400',
};

const tipoMovIcon: Record<string, { icon: any; color: string }> = {
  ENTRADA: { icon: ArrowDownCircle, color: 'text-emerald-400' },
  SALIDA: { icon: ArrowUpCircle, color: 'text-red-400' },
  AJUSTE: { icon: RotateCcw, color: 'text-blue-400' },
  TRASPASO: { icon: TrendingUp, color: 'text-orange-400' },
};

function formatDate(d: string | null) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function formatDateTime(d: string) {
  return new Date(d).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function LotesPage() {
  const [lotes, setLotes] = useState<Lote[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [filtroAlmacen, setFiltroAlmacen] = useState('');
  const [filtroCaducidad, setFiltroCaducidad] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [almacenes, setAlmacenes] = useState<Almacen[]>([]);

  const [modalCrear, setModalCrear] = useState(false);
  const [modalDetalle, setModalDetalle] = useState(false);
  const [modalMovimiento, setModalMovimiento] = useState(false);
  const [loteDetalle, setLoteDetalle] = useState<LoteDetalle | null>(null);
  const [detalleLoading, setDetalleLoading] = useState(false);

  const [form, setForm] = useState({
    articuloId: '', numeroLote: '', fechaFabricacion: '', fechaCaducidad: '',
    proveedor: '', cantidad: 0, almacenId: '', observaciones: '',
  });
  const [artSearch, setArtSearch] = useState('');
  const [artResults, setArtResults] = useState<any[]>([]);

  const [movForm, setMovForm] = useState({ tipo: 'ENTRADA', cantidad: 0, observaciones: '' });
  const [movLoteId, setMovLoteId] = useState('');

  const fetchLotes = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '30' });
      if (search) params.set('search', search);
      if (filtroEstado) params.set('estado', filtroEstado);
      if (filtroAlmacen) params.set('almacenId', filtroAlmacen);
      if (filtroCaducidad) params.set('caducidad', 'proximos');
      const { data } = await api.get(`/lotes?${params}`);
      setLotes(data.data || []);
      setTotalPages(data.totalPages || 1);
    } catch {
      toast.error('Error al cargar lotes');
    }
    setLoading(false);
  }, [search, filtroEstado, filtroAlmacen, filtroCaducidad, page]);

  const fetchResumen = async () => {
    try {
      const { data } = await api.get('/lotes/resumen');
      setResumen(data);
    } catch {}
  };

  const fetchAlmacenes = async () => {
    try {
      const { data } = await api.get('/almacen/almacenes');
      setAlmacenes(Array.isArray(data) ? data : data.data || []);
    } catch {}
  };

  useEffect(() => { fetchLotes(); }, [fetchLotes]);
  useEffect(() => { fetchResumen(); fetchAlmacenes(); }, []);

  const searchArticulos = async (q: string) => {
    setArtSearch(q);
    if (q.length < 2) { setArtResults([]); return; }
    try {
      const { data } = await api.get(`/articulos?search=${encodeURIComponent(q)}&limit=10`);
      setArtResults(Array.isArray(data) ? data : data.data || []);
    } catch {}
  };

  const selectArticulo = (art: any) => {
    setArtSearch(`${art.referencia} - ${art.nombre}`);
    setArtResults([]);
    setForm(f => ({ ...f, articuloId: art.id }));
  };

  const openCrear = () => {
    setForm({ articuloId: '', numeroLote: '', fechaFabricacion: '', fechaCaducidad: '', proveedor: '', cantidad: 0, almacenId: '', observaciones: '' });
    setArtSearch('');
    setArtResults([]);
    setModalCrear(true);
  };

  const guardarLote = async () => {
    if (!form.articuloId || !form.numeroLote || form.cantidad <= 0) {
      toast.error('Completa los campos obligatorios');
      return;
    }
    try {
      await api.post('/lotes', form);
      toast.success('Lote creado correctamente');
      setModalCrear(false);
      fetchLotes();
      fetchResumen();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Error al crear lote');
    }
  };

  const abrirDetalle = async (id: string) => {
    setDetalleLoading(true);
    setModalDetalle(true);
    try {
      const { data } = await api.get(`/lotes/${id}`);
      setLoteDetalle(data);
    } catch {
      toast.error('Error al cargar detalle');
      setModalDetalle(false);
    }
    setDetalleLoading(false);
  };

  const abrirMovimiento = (loteId: string) => {
    setMovLoteId(loteId);
    setMovForm({ tipo: 'ENTRADA', cantidad: 0, observaciones: '' });
    setModalMovimiento(true);
  };

  const guardarMovimiento = async () => {
    if (!movForm.tipo || movForm.cantidad <= 0) {
      toast.error('Tipo y cantidad son requeridos');
      return;
    }
    try {
      await api.post(`/lotes/${movLoteId}/movimiento`, movForm);
      toast.success('Movimiento registrado');
      setModalMovimiento(false);
      fetchLotes();
      fetchResumen();
      if (modalDetalle && loteDetalle?.id === movLoteId) {
        abrirDetalle(movLoteId);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Error al registrar movimiento');
    }
  };

  const diasHastaCaducidad = (fecha: string | null) => {
    if (!fecha) return null;
    const diff = Math.ceil((new Date(fecha).getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    return diff;
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <Layers size={24} className="text-indigo-400" /> Trazabilidad de Lotes
          </h1>
          <p className="text-slate-400 text-sm mt-1">Control de lotes, caducidades y movimientos</p>
        </div>
        <button onClick={openCrear} className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2.5 rounded-lg text-sm font-medium transition-colors">
          <Plus size={16} /> Nuevo Lote
        </button>
      </div>

      {resumen && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Lotes Activos</span>
              <Package size={16} className="text-indigo-400" />
            </div>
            <p className="text-2xl font-bold text-white">{resumen.activos}</p>
            <p className="text-xs text-slate-500 mt-1">{resumen.totalLotes} total registrados</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Por Caducar (30d)</span>
              <Clock size={16} className="text-orange-400" />
            </div>
            <p className="text-2xl font-bold text-orange-400">{resumen.proximosCaducar}</p>
            <p className="text-xs text-slate-500 mt-1">En los proximos 30 dias</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Caducados</span>
              <AlertTriangle size={16} className="text-red-400" />
            </div>
            <p className="text-2xl font-bold text-red-400">{resumen.caducados}</p>
            <p className="text-xs text-slate-500 mt-1">Requieren atencion</p>
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-slate-400 uppercase tracking-wider font-medium">Valor Total</span>
              <TrendingUp size={16} className="text-emerald-400" />
            </div>
            <p className="text-2xl font-bold text-white">{resumen.valorTotal.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' })}</p>
            <p className="text-xs text-slate-500 mt-1">Coste stock en lotes activos</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
            placeholder="Buscar por lote, articulo, proveedor..."
            className="w-full pl-9 pr-4 py-2.5 bg-slate-900 border border-slate-700 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition-colors" />
        </div>
        <select value={filtroAlmacen} onChange={e => { setFiltroAlmacen(e.target.value); setPage(1); }}
          className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500">
          <option value="">Todos los almacenes</option>
          {almacenes.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
        </select>
        <select value={filtroEstado} onChange={e => { setFiltroEstado(e.target.value); setPage(1); }}
          className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500">
          <option value="">Todos los estados</option>
          {ESTADOS.map(e => <option key={e} value={e}>{e}</option>)}
        </select>
        <button
          onClick={() => { setFiltroCaducidad(p => !p); setPage(1); }}
          className={clsx(
            'flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium border transition-colors',
            filtroCaducidad
              ? 'bg-orange-500/20 border-orange-500/50 text-orange-400'
              : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white hover:border-slate-600'
          )}
        >
          <AlertTriangle size={14} /> Por caducar
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
          <span className="ml-3 text-slate-400">Cargando lotes...</span>
        </div>
      ) : lotes.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <Layers size={48} className="mx-auto mb-4 opacity-30" />
          <p className="text-lg font-medium">No hay lotes registrados</p>
          <p className="text-sm mt-1">Crea tu primer lote para comenzar la trazabilidad</p>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 text-xs uppercase tracking-wider">
                  <th className="text-left px-5 py-3.5 font-medium">N. Lote</th>
                  <th className="text-left px-5 py-3.5 font-medium">Articulo</th>
                  <th className="text-right px-5 py-3.5 font-medium">Cantidad</th>
                  <th className="text-center px-5 py-3.5 font-medium">Fabricacion</th>
                  <th className="text-center px-5 py-3.5 font-medium">Caducidad</th>
                  <th className="text-left px-5 py-3.5 font-medium">Almacen</th>
                  <th className="text-center px-5 py-3.5 font-medium">Estado</th>
                  <th className="text-right px-5 py-3.5 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {lotes.map(l => {
                  const diasCad = diasHastaCaducidad(l.fechaCaducidad);
                  return (
                    <tr key={l.id} className="border-b border-slate-800/50 hover:bg-slate-800/30 transition-colors">
                      <td className="px-5 py-3">
                        <span className="font-mono text-white font-medium">{l.numeroLote}</span>
                        {l.proveedor && <p className="text-xs text-slate-500 mt-0.5">{l.proveedor}</p>}
                      </td>
                      <td className="px-5 py-3">
                        <span className="text-blue-400 text-xs font-mono">{l.articulo.referencia}</span>
                        <p className="text-slate-300 text-sm">{l.articulo.nombre}</p>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span className="text-white font-semibold">{l.cantidad}</span>
                        <span className="text-slate-500 text-xs ml-1">/ {l.cantidadInicial}</span>
                      </td>
                      <td className="px-5 py-3 text-center text-slate-400 text-xs">{formatDate(l.fechaFabricacion)}</td>
                      <td className="px-5 py-3 text-center">
                        <span className={clsx('text-xs', diasCad !== null && diasCad < 0 ? 'text-red-400 font-semibold' : diasCad !== null && diasCad <= 30 ? 'text-orange-400' : 'text-slate-400')}>
                          {formatDate(l.fechaCaducidad)}
                        </span>
                        {diasCad !== null && diasCad >= 0 && diasCad <= 30 && (
                          <p className="text-[10px] text-orange-400 mt-0.5">{diasCad}d restantes</p>
                        )}
                        {diasCad !== null && diasCad < 0 && (
                          <p className="text-[10px] text-red-400 mt-0.5">Caducado</p>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-400 text-xs">{l.almacen?.nombre || '-'}</td>
                      <td className="px-5 py-3 text-center">
                        <span className={clsx('px-2.5 py-1 rounded-full text-xs font-medium', estadoBadge[l.estado] || 'bg-slate-500/20 text-slate-400')}>
                          {l.estado}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => abrirDetalle(l.id)} className="p-1.5 text-slate-500 hover:text-indigo-400 rounded transition-colors" title="Ver detalle">
                            <Eye size={15} />
                          </button>
                          <button onClick={() => abrirMovimiento(l.id)} className="p-1.5 text-slate-500 hover:text-emerald-400 rounded transition-colors" title="Registrar movimiento">
                            <TrendingDown size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-5 py-3 border-t border-slate-800">
              <span className="text-xs text-slate-500">Pagina {page} de {totalPages}</span>
              <div className="flex items-center gap-1">
                <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                  className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 rounded transition-colors">
                  <ChevronLeft size={16} />
                </button>
                {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                  const p = i + 1;
                  return (
                    <button key={p} onClick={() => setPage(p)}
                      className={clsx('w-8 h-8 rounded text-xs font-medium transition-colors', page === p ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-800')}>
                      {p}
                    </button>
                  );
                })}
                <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                  className="p-1.5 text-slate-400 hover:text-white disabled:opacity-30 rounded transition-colors">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {modalCrear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setModalCrear(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-lg shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2"><Plus size={18} className="text-indigo-400" /> Nuevo Lote</h2>
              <button onClick={() => setModalCrear(false)} className="text-slate-500 hover:text-white transition-colors"><X size={18} /></button>
            </div>
            <div className="space-y-4">
              <div className="relative">
                <label className="text-xs text-slate-400 mb-1 block font-medium">Articulo *</label>
                <input value={artSearch} onChange={e => searchArticulos(e.target.value)}
                  placeholder="Buscar articulo..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors" />
                {artResults.length > 0 && (
                  <ul className="absolute z-50 mt-1 w-full bg-slate-800 border border-slate-700 rounded-lg shadow-xl max-h-40 overflow-y-auto">
                    {artResults.map((a: any) => (
                      <li key={a.id} onMouseDown={() => selectArticulo(a)}
                        className="px-3 py-2 text-sm hover:bg-slate-700 cursor-pointer transition-colors">
                        <span className="text-blue-400 font-mono text-xs">{a.referencia}</span>
                        <span className="text-white ml-2">{a.nombre}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block font-medium">N. Lote *</label>
                  <input value={form.numeroLote} onChange={e => setForm(f => ({ ...f, numeroLote: e.target.value }))}
                    placeholder="LOT-2024-001"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block font-medium">Cantidad *</label>
                  <input type="number" min="0" step="any" value={form.cantidad || ''} onChange={e => setForm(f => ({ ...f, cantidad: parseFloat(e.target.value) || 0 }))}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block font-medium">Fecha Fabricacion</label>
                  <input type="date" value={form.fechaFabricacion} onChange={e => setForm(f => ({ ...f, fechaFabricacion: e.target.value }))}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 [color-scheme:dark] transition-colors" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block font-medium">Fecha Caducidad</label>
                  <input type="date" value={form.fechaCaducidad} onChange={e => setForm(f => ({ ...f, fechaCaducidad: e.target.value }))}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 [color-scheme:dark] transition-colors" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block font-medium">Proveedor</label>
                  <input value={form.proveedor} onChange={e => setForm(f => ({ ...f, proveedor: e.target.value }))}
                    placeholder="Nombre del proveedor"
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors" />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block font-medium">Almacen</label>
                  <select value={form.almacenId} onChange={e => setForm(f => ({ ...f, almacenId: e.target.value }))}
                    className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors">
                    <option value="">Sin almacen</option>
                    {almacenes.map(a => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block font-medium">Observaciones</label>
                <textarea value={form.observaciones} onChange={e => setForm(f => ({ ...f, observaciones: e.target.value }))}
                  rows={2} placeholder="Notas sobre el lote..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none transition-colors" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setModalCrear(false)} className="px-4 py-2.5 text-slate-400 hover:text-white text-sm transition-colors">Cancelar</button>
              <button onClick={guardarLote} disabled={!form.articuloId || !form.numeroLote || form.cantidad <= 0}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 disabled:text-slate-500 text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors">
                <Save size={14} /> Crear Lote
              </button>
            </div>
          </div>
        </div>
      )}

      {modalDetalle && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setModalDetalle(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl shadow-2xl max-h-[90vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Layers size={18} className="text-indigo-400" /> Detalle del Lote
              </h2>
              <button onClick={() => setModalDetalle(false)} className="text-slate-500 hover:text-white transition-colors"><X size={18} /></button>
            </div>
            {detalleLoading ? (
              <div className="flex items-center justify-center py-16">
                <div className="w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : loteDetalle && (
              <div className="overflow-y-auto flex-1 px-6 py-4 space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">N. Lote</p>
                    <p className="text-white font-mono font-medium text-lg">{loteDetalle.numeroLote}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Estado</p>
                    <span className={clsx('px-3 py-1 rounded-full text-xs font-medium', estadoBadge[loteDetalle.estado])}>
                      {loteDetalle.estado}
                    </span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Articulo</p>
                    <p className="text-blue-400 font-mono text-xs">{loteDetalle.articulo.referencia}</p>
                    <p className="text-white text-sm">{loteDetalle.articulo.nombre}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Cantidad</p>
                    <p className="text-white font-semibold text-lg">{loteDetalle.cantidad} <span className="text-slate-500 text-sm font-normal">/ {loteDetalle.cantidadInicial} inicial</span></p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Fabricacion</p>
                    <p className="text-slate-300 text-sm">{formatDate(loteDetalle.fechaFabricacion)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Caducidad</p>
                    <p className="text-slate-300 text-sm">{formatDate(loteDetalle.fechaCaducidad)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Almacen</p>
                    <p className="text-slate-300 text-sm">{loteDetalle.almacen?.nombre || '-'}</p>
                  </div>
                </div>
                {loteDetalle.proveedor && (
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Proveedor</p>
                    <p className="text-slate-300 text-sm">{loteDetalle.proveedor}</p>
                  </div>
                )}
                {loteDetalle.observaciones && (
                  <div>
                    <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">Observaciones</p>
                    <p className="text-slate-300 text-sm">{loteDetalle.observaciones}</p>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-sm font-semibold text-white uppercase tracking-wider">Historial de Movimientos</h3>
                    <button onClick={() => abrirMovimiento(loteDetalle.id)}
                      className="flex items-center gap-1.5 text-xs bg-indigo-600/20 text-indigo-400 hover:bg-indigo-600/30 px-3 py-1.5 rounded-lg transition-colors font-medium">
                      <Plus size={12} /> Registrar
                    </button>
                  </div>
                  {loteDetalle.movimientos.length === 0 ? (
                    <p className="text-slate-500 text-sm py-4 text-center">Sin movimientos registrados</p>
                  ) : (
                    <div className="space-y-2">
                      {loteDetalle.movimientos.map(mov => {
                        const tmConfig = tipoMovIcon[mov.tipo] || { icon: RotateCcw, color: 'text-slate-400' };
                        const Icon = tmConfig.icon;
                        return (
                          <div key={mov.id} className="flex items-start gap-3 bg-slate-800/50 rounded-lg p-3 border border-slate-800">
                            <div className={clsx('mt-0.5 shrink-0', tmConfig.color)}>
                              <Icon size={16} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className={clsx('text-sm font-medium', tmConfig.color)}>{mov.tipo}</span>
                                <span className="text-white font-semibold text-sm">{mov.cantidad}</span>
                                {mov.documentoNumero && (
                                  <span className="text-xs text-slate-500 font-mono">Doc: {mov.documentoNumero}</span>
                                )}
                              </div>
                              {mov.observaciones && <p className="text-xs text-slate-400 mt-0.5">{mov.observaciones}</p>}
                              <p className="text-[10px] text-slate-600 mt-1">{formatDateTime(mov.createdAt)}</p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {modalMovimiento && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setModalMovimiento(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <TrendingDown size={18} className="text-emerald-400" /> Registrar Movimiento
              </h2>
              <button onClick={() => setModalMovimiento(false)} className="text-slate-500 hover:text-white transition-colors"><X size={18} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs text-slate-400 mb-1 block font-medium">Tipo de Movimiento *</label>
                <select value={movForm.tipo} onChange={e => setMovForm(f => ({ ...f, tipo: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors">
                  {TIPOS_MOV.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block font-medium">
                  {movForm.tipo === 'AJUSTE' ? 'Cantidad (nuevo total)' : 'Cantidad'} *
                </label>
                <input type="number" min="0" step="any" value={movForm.cantidad || ''} onChange={e => setMovForm(f => ({ ...f, cantidad: parseFloat(e.target.value) || 0 }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 transition-colors" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block font-medium">Observaciones</label>
                <textarea value={movForm.observaciones} onChange={e => setMovForm(f => ({ ...f, observaciones: e.target.value }))}
                  rows={2} placeholder="Motivo del movimiento..."
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-white focus:outline-none focus:border-indigo-500 resize-none transition-colors" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={() => setModalMovimiento(false)} className="px-4 py-2.5 text-slate-400 hover:text-white text-sm transition-colors">Cancelar</button>
              <button onClick={guardarMovimiento} disabled={movForm.cantidad <= 0}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:text-slate-500 text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors">
                <Save size={14} /> Registrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
