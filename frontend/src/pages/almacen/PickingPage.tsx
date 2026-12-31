import { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import { Package, CheckCircle, Clock, User, Play, X, ChevronRight, AlertTriangle } from 'lucide-react';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(n || 0);

const ESTADO_BADGE: Record<string, string> = {
  PENDIENTE: 'bg-yellow-900/40 text-yellow-400',
  EN_PROCESO: 'bg-blue-900/40 text-blue-400',
  COMPLETADO: 'bg-emerald-900/40 text-emerald-400',
  PARCIAL: 'bg-orange-900/40 text-orange-400',
  CANCELADO: 'bg-red-900/40 text-red-400',
};

const PRIORIDAD_LABEL: Record<number, { text: string; cls: string }> = {
  0: { text: 'Normal', cls: 'text-slate-400' },
  1: { text: 'Urgente', cls: 'text-yellow-400' },
  2: { text: 'Express', cls: 'text-red-400' },
};

export default function PickingPage() {
  const [ordenes, setOrdenes] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [selected, setSelected] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [showCrear, setShowCrear] = useState<'pedido' | 'albaran' | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const params = filtroEstado ? `?estado=${filtroEstado}` : '';
      const [ord, st] = await Promise.all([
        api.get(`/almacen/picking${params}`),
        api.get('/almacen/picking/stats'),
      ]);
      setOrdenes(ord.data.data || []);
      setStats(st.data);
    } catch {} finally { setLoading(false); }
  }, [filtroEstado]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const selectOrden = async (id: string) => {
    try {
      const { data } = await api.get(`/almacen/picking/${id}`);
      setSelected(data);
    } catch { toast.error('Error cargando orden'); }
  };

  const iniciar = async (id: string) => {
    try {
      await api.put(`/almacen/picking/${id}/iniciar`);
      toast.success('Picking iniciado');
      selectOrden(id);
      fetchData();
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const completar = async (id: string) => {
    try {
      await api.put(`/almacen/picking/${id}/completar`);
      toast.success('Picking completado');
      selectOrden(id);
      fetchData();
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const cancelar = async (id: string) => {
    try {
      await api.delete(`/almacen/picking/${id}`);
      toast.success('Orden cancelada');
      setSelected(null);
      fetchData();
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const marcarLinea = async (ordenId: string, lineaId: string, cantidad: number) => {
    try {
      await api.put(`/almacen/picking/${ordenId}/lineas/${lineaId}`, { cantidadRecogida: cantidad });
      selectOrden(ordenId);
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  return (
    <div className="flex h-full">
      {/* Left panel - list */}
      <div className={`${selected ? 'w-1/2 border-r border-slate-700' : 'w-full'} flex flex-col overflow-hidden`}>
        <div className="p-4 border-b border-slate-700">
          <div className="flex items-center justify-between mb-3">
            <h1 className="text-xl font-bold text-white flex items-center gap-2"><Package className="w-5 h-5" /> Preparación de Pedidos</h1>
            <div className="flex gap-2">
              <button onClick={() => setShowCrear('pedido')} className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-sm rounded-lg font-medium">+ Desde pedido</button>
              <button onClick={() => setShowCrear('albaran')} className="px-3 py-1.5 bg-slate-700 hover:bg-slate-600 text-white text-sm rounded-lg font-medium">+ Desde albarán</button>
            </div>
          </div>

          {stats && (
            <div className="flex gap-3 mb-3">
              <div className="bg-yellow-900/20 border border-yellow-800/30 rounded-lg px-3 py-1.5 text-center">
                <p className="text-yellow-400 font-bold text-lg">{stats.pendientes}</p>
                <p className="text-yellow-500/70 text-[10px]">Pendientes</p>
              </div>
              <div className="bg-blue-900/20 border border-blue-800/30 rounded-lg px-3 py-1.5 text-center">
                <p className="text-blue-400 font-bold text-lg">{stats.enProceso}</p>
                <p className="text-blue-500/70 text-[10px]">En proceso</p>
              </div>
              <div className="bg-emerald-900/20 border border-emerald-800/30 rounded-lg px-3 py-1.5 text-center">
                <p className="text-emerald-400 font-bold text-lg">{stats.completadosHoy}</p>
                <p className="text-emerald-500/70 text-[10px]">Hoy</p>
              </div>
            </div>
          )}

          <div className="flex gap-1">
            {['', 'PENDIENTE', 'EN_PROCESO', 'COMPLETADO', 'PARCIAL'].map(e => (
              <button key={e} onClick={() => setFiltroEstado(e)}
                className={`px-2 py-1 text-xs rounded-md ${filtroEstado === e ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
                {e || 'Todos'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <p className="text-slate-400 p-4">Cargando...</p>
          ) : ordenes.length === 0 ? (
            <p className="text-slate-500 p-4 text-center mt-8">No hay órdenes de picking</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-800">
                <tr className="text-slate-400 text-xs">
                  <th className="text-left p-2 pl-4">Número</th>
                  <th className="text-left p-2">Estado</th>
                  <th className="text-left p-2">Prior.</th>
                  <th className="text-left p-2">Asignado</th>
                  <th className="text-right p-2">Líneas</th>
                  <th className="text-left p-2 pr-4">Fecha</th>
                </tr>
              </thead>
              <tbody>
                {ordenes.map((o: any) => (
                  <tr key={o.id} onClick={() => selectOrden(o.id)}
                    className={`cursor-pointer border-b border-slate-800 hover:bg-slate-800/50 ${selected?.id === o.id ? 'bg-slate-800' : ''}`}>
                    <td className="p-2 pl-4 text-white font-mono text-xs">{o.numero}</td>
                    <td className="p-2"><span className={`px-2 py-0.5 rounded text-xs font-medium ${ESTADO_BADGE[o.estado] || ''}`}>{o.estado}</span></td>
                    <td className={`p-2 text-xs ${PRIORIDAD_LABEL[o.prioridad]?.cls || ''}`}>{PRIORIDAD_LABEL[o.prioridad]?.text || o.prioridad}</td>
                    <td className="p-2 text-slate-300 text-xs">{o.asignadoA?.nombre || '-'}</td>
                    <td className="p-2 text-right text-slate-300">{o._count?.lineas || 0}</td>
                    <td className="p-2 pr-4 text-slate-400 text-xs">{new Date(o.createdAt).toLocaleDateString('es-ES')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Right panel - detail */}
      {selected && (
        <div className="w-1/2 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-slate-700">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h2 className="text-lg font-bold text-white">{selected.numero}</h2>
                <span className={`px-2 py-0.5 rounded text-xs font-medium ${ESTADO_BADGE[selected.estado] || ''}`}>{selected.estado}</span>
              </div>
              <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>

            <div className="flex gap-2 text-xs text-slate-400 mb-3">
              {selected.asignadoA && <span className="flex items-center gap-1"><User className="w-3 h-3" /> {selected.asignadoA.nombre}</span>}
              {selected.fechaInicio && <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Inicio: {new Date(selected.fechaInicio).toLocaleString('es-ES')}</span>}
              {selected.pedidoVentaId && <span>Pedido: {selected.pedidoVentaId.slice(0, 8)}...</span>}
              {selected.albaranId && <span>Albarán: {selected.albaranId.slice(0, 8)}...</span>}
            </div>

            {/* Progress bar */}
            {selected.lineas && selected.lineas.length > 0 && (() => {
              const recogidas = selected.lineas.filter((l: any) => l.recogido).length;
              const total = selected.lineas.length;
              const pct = Math.round((recogidas / total) * 100);
              return (
                <div className="mb-3">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-400">{recogidas}/{total} líneas recogidas</span>
                    <span className="text-white font-bold">{pct}%</span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2">
                    <div className={`h-2 rounded-full transition-all ${pct === 100 ? 'bg-emerald-500' : 'bg-indigo-500'}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })()}

            <div className="flex gap-2">
              {selected.estado === 'PENDIENTE' && (
                <button onClick={() => iniciar(selected.id)} className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white text-sm rounded-lg">
                  <Play className="w-3 h-3" /> Iniciar
                </button>
              )}
              {selected.estado === 'EN_PROCESO' && (
                <button onClick={() => completar(selected.id)} className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-sm rounded-lg">
                  <CheckCircle className="w-3 h-3" /> Completar
                </button>
              )}
              {selected.estado !== 'COMPLETADO' && selected.estado !== 'CANCELADO' && (
                <button onClick={() => cancelar(selected.id)} className="flex items-center gap-1 px-3 py-1.5 bg-slate-700 hover:bg-red-900/50 text-slate-300 hover:text-red-300 text-sm rounded-lg">
                  <X className="w-3 h-3" /> Cancelar
                </button>
              )}
            </div>
          </div>

          {/* Lines */}
          <div className="flex-1 overflow-y-auto p-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 text-xs border-b border-slate-700">
                  <th className="text-left pb-2">Artículo</th>
                  <th className="text-left pb-2">Ubic.</th>
                  <th className="text-right pb-2">Pedida</th>
                  <th className="text-right pb-2">Recogida</th>
                  <th className="text-center pb-2 w-16">OK</th>
                </tr>
              </thead>
              <tbody>
                {selected.lineas?.map((l: any) => (
                  <tr key={l.id} className={`border-b border-slate-800 ${l.recogido ? 'opacity-60' : ''}`}>
                    <td className="py-2">
                      <p className="text-white text-xs">{l.articulo?.referencia || '-'}</p>
                      <p className="text-slate-400 text-[11px]">{l.descripcion}</p>
                    </td>
                    <td className="py-2 text-slate-400 text-xs">{l.ubicacion || '-'}</td>
                    <td className="py-2 text-right text-white">{fmt(l.cantidadPedida)}</td>
                    <td className="py-2 text-right">
                      {selected.estado === 'EN_PROCESO' && !l.recogido ? (
                        <input
                          type="number"
                          min="0"
                          step="1"
                          defaultValue={l.cantidadRecogida}
                          onBlur={(e) => {
                            const val = parseFloat(e.target.value);
                            if (!isNaN(val) && val !== l.cantidadRecogida) {
                              marcarLinea(selected.id, l.id, val);
                            }
                          }}
                          className="w-16 bg-slate-800 border border-slate-600 rounded px-2 py-1 text-white text-right text-xs"
                        />
                      ) : (
                        <span className={l.recogido ? 'text-emerald-400' : 'text-slate-300'}>{fmt(l.cantidadRecogida)}</span>
                      )}
                    </td>
                    <td className="py-2 text-center">
                      {selected.estado === 'EN_PROCESO' && !l.recogido ? (
                        <button
                          onClick={() => marcarLinea(selected.id, l.id, l.cantidadPedida)}
                          className="text-slate-400 hover:text-emerald-400"
                          title="Marcar cantidad completa"
                        >
                          <CheckCircle className="w-4 h-4" />
                        </button>
                      ) : l.recogido ? (
                        <CheckCircle className="w-4 h-4 text-emerald-500 mx-auto" />
                      ) : (
                        <span className="text-slate-600">-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal crear picking */}
      {showCrear && <CrearPickingModal tipo={showCrear} onClose={() => setShowCrear(null)} onCreated={(id) => { setShowCrear(null); fetchData(); selectOrden(id); }} />}
    </div>
  );
}

function CrearPickingModal({ tipo, onClose, onCreated }: { tipo: 'pedido' | 'albaran'; onClose: () => void; onCreated: (id: string) => void }) {
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState('');

  useEffect(() => {
    (async () => {
      try {
        if (tipo === 'pedido') {
          const { data } = await api.get('/ventas/pedidos?estado=PENDIENTE&limit=50');
          setDocs(data.data || data || []);
        } else {
          const { data } = await api.get('/ventas/albaranes?estado=PENDIENTE&limit=50');
          setDocs(data.data || data || []);
        }
      } catch {} finally { setLoading(false); }
    })();
  }, [tipo]);

  const crear = async (docId: string) => {
    setCreating(docId);
    try {
      const endpoint = tipo === 'pedido' ? `/almacen/picking/desde-pedido/${docId}` : `/almacen/picking/desde-albaran/${docId}`;
      const { data } = await api.post(endpoint, {});
      toast.success(`Orden ${data.numero} creada`);
      onCreated(data.id);
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error creando orden');
    } finally { setCreating(''); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60">
      <div className="bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-lg shadow-2xl max-h-[80vh] flex flex-col">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-white">Crear picking desde {tipo}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        {loading ? <p className="text-slate-400">Cargando...</p> : docs.length === 0 ? (
          <div className="text-center py-8">
            <AlertTriangle className="w-8 h-8 text-yellow-500 mx-auto mb-2" />
            <p className="text-slate-400">No hay {tipo === 'pedido' ? 'pedidos pendientes' : 'albaranes pendientes'}</p>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-1">
            {docs.map((d: any) => (
              <div key={d.id} className="flex items-center justify-between p-3 bg-slate-800 rounded-lg hover:bg-slate-750">
                <div>
                  <p className="text-white font-mono text-sm">{d.numero || d.numeroCompleto}</p>
                  <p className="text-slate-400 text-xs">{d.nombreCliente || d.cliente?.nombre || '-'} · {new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(d.total || 0)}</p>
                </div>
                <button onClick={() => crear(d.id)} disabled={!!creating}
                  className="flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-700 text-white text-xs rounded-lg">
                  {creating === d.id ? '...' : <><ChevronRight className="w-3 h-3" /> Crear</>}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
