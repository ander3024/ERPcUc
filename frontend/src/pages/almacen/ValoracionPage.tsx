import { useState, useEffect } from 'react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import {
  Package, TrendingUp, AlertTriangle, Search, ArrowUpDown,
  DollarSign, BarChart3, Clock, ChevronRight, Filter, Layers
} from 'lucide-react';

const TABS = ['Valoracion', 'Rotacion', 'Movimientos'] as const;
type Tab = typeof TABS[number];

function fmt(n: number) {
  return n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function KPI({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  return (
    <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
      <p className="text-xs text-slate-400 mb-1">{label}</p>
      <p className={`text-xl font-bold ${color}`}>{value}</p>
      {sub && <p className="text-xs text-slate-500 mt-1">{sub}</p>}
    </div>
  );
}

export default function ValoracionPage() {
  const [tab, setTab] = useState<Tab>('Valoracion');
  const [valoracion, setValoracion] = useState<any>(null);
  const [rotacion, setRotacion] = useState<any>(null);
  const [familias, setFamilias] = useState<any[]>([]);
  const [familiaFiltro, setFamiliaFiltro] = useState('');
  const [searchVal, setSearchVal] = useState('');
  const [searchMov, setSearchMov] = useState('');
  const [articulosMov, setArticulosMov] = useState<any[]>([]);
  const [movData, setMovData] = useState<any>(null);
  const [loadingVal, setLoadingVal] = useState(false);
  const [loadingRot, setLoadingRot] = useState(false);
  const [loadingMov, setLoadingMov] = useState(false);
  const [sortField, setSortField] = useState('valor');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  useEffect(() => {
    api.get('/almacen/familias/todas').then(r => setFamilias(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    if (tab === 'Valoracion') loadValoracion();
    if (tab === 'Rotacion') loadRotacion();
  }, [tab, familiaFiltro]);

  const loadValoracion = async () => {
    setLoadingVal(true);
    try {
      const params: any = {};
      if (familiaFiltro) params.familiaId = familiaFiltro;
      const { data } = await api.get('/almacen/valoracion', { params });
      setValoracion(data);
    } catch {
      toast.error('Error cargando valoracion');
    } finally {
      setLoadingVal(false);
    }
  };

  const loadRotacion = async () => {
    setLoadingRot(true);
    try {
      const { data } = await api.get('/almacen/valoracion/rotacion');
      setRotacion(data);
    } catch {
      toast.error('Error cargando rotacion');
    } finally {
      setLoadingRot(false);
    }
  };

  const buscarArticulos = async () => {
    if (searchMov.length < 2) return;
    try {
      const { data } = await api.get('/almacen/articulos', { params: { search: searchMov, limit: 10 } });
      setArticulosMov(data.data || []);
    } catch {
      toast.error('Error buscando articulos');
    }
  };

  const loadMovimientos = async (articuloId: string) => {
    setLoadingMov(true);
    setArticulosMov([]);
    try {
      const { data } = await api.get(`/almacen/valoracion/movimientos/${articuloId}`);
      setMovData(data);
    } catch {
      toast.error('Error cargando movimientos');
    } finally {
      setLoadingMov(false);
    }
  };

  const sortItems = (items: any[]) => {
    return [...items].sort((a, b) => {
      const va = a[sortField] ?? 0;
      const vb = b[sortField] ?? 0;
      if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortDir === 'asc' ? va - vb : vb - va;
    });
  };

  const toggleSort = (field: string) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
  };

  const SortHeader = ({ field, children }: { field: string; children: React.ReactNode }) => (
    <th
      className="px-3 py-2 text-left text-xs font-medium text-slate-400 cursor-pointer hover:text-white select-none"
      onClick={() => toggleSort(field)}
    >
      <span className="inline-flex items-center gap-1">
        {children}
        {sortField === field && <ArrowUpDown size={12} className="text-blue-400" />}
      </span>
    </th>
  );

  const filteredItems = valoracion?.items?.filter((i: any) =>
    !searchVal || i.referencia.toLowerCase().includes(searchVal.toLowerCase()) || i.nombre.toLowerCase().includes(searchVal.toLowerCase())
  ) || [];

  const tipoLabel: Record<string, string> = {
    ENTRADA_COMPRA: 'Compra',
    SALIDA_VENTA: 'Venta',
    ENTRADA_DEVOLUCION: 'Dev. entrada',
    SALIDA_DEVOLUCION: 'Dev. salida',
    AJUSTE_POSITIVO: 'Ajuste +',
    AJUSTE_NEGATIVO: 'Ajuste -',
    INVENTARIO: 'Inventario',
    TRASPASO: 'Traspaso',
  };

  const tipoColor: Record<string, string> = {
    ENTRADA_COMPRA: 'text-green-400',
    SALIDA_VENTA: 'text-red-400',
    ENTRADA_DEVOLUCION: 'text-green-300',
    SALIDA_DEVOLUCION: 'text-red-300',
    AJUSTE_POSITIVO: 'text-blue-400',
    AJUSTE_NEGATIVO: 'text-orange-400',
    INVENTARIO: 'text-purple-400',
    TRASPASO: 'text-cyan-400',
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Valoracion de Stock</h1>
          <p className="text-sm text-slate-400 mt-1">Analisis de inventario, rotacion y movimientos</p>
        </div>
      </div>

      <div className="flex gap-1 bg-slate-800 p-1 rounded-lg w-fit">
        {TABS.map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
              tab === t ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-700'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'Valoracion' && (
        <div className="space-y-4">
          {valoracion?.resumen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KPI label="Total articulos" value={String(valoracion.resumen.totalArticulos)} color="text-white" sub="Con control de stock" />
              <KPI label="Stock total (uds)" value={fmt(valoracion.resumen.totalStock)} color="text-blue-400" />
              <KPI label="Valor total inventario" value={`${fmt(valoracion.resumen.totalValor)} EUR`} color="text-green-400" />
              <KPI label="Top familia" value={valoracion.resumen.topFamilia?.familia || '-'} color="text-indigo-400" sub={valoracion.resumen.topFamilia ? `${fmt(valoracion.resumen.topFamilia.totalValor)} EUR` : ''} />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                placeholder="Buscar por ref o nombre..."
                value={searchVal}
                onChange={e => setSearchVal(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-200 placeholder-slate-500 outline-none focus:border-blue-500"
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter size={14} className="text-slate-500" />
              <select
                value={familiaFiltro}
                onChange={e => setFamiliaFiltro(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-200 px-3 py-2 outline-none focus:border-blue-500"
              >
                <option value="">Todas las familias</option>
                {familias.map((f: any) => (
                  <option key={f.id} value={f.id}>{f.nombre}</option>
                ))}
              </select>
            </div>
          </div>

          {valoracion?.familias?.length > 0 && (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-2">
              {valoracion.familias.slice(0, 6).map((f: any) => (
                <div key={f.familia} className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-3">
                  <p className="text-xs text-slate-400 truncate">{f.familia}</p>
                  <p className="text-sm font-semibold text-white mt-1">{fmt(f.totalValor)} EUR</p>
                  <p className="text-xs text-slate-500">{f.totalArticulos} arts.</p>
                </div>
              ))}
            </div>
          )}

          <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden">
            {loadingVal ? (
              <div className="flex items-center justify-center py-16">
                <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-800/60">
                    <tr>
                      <SortHeader field="referencia">Ref</SortHeader>
                      <SortHeader field="nombre">Nombre</SortHeader>
                      <SortHeader field="familia">Familia</SortHeader>
                      <SortHeader field="stock">Stock</SortHeader>
                      <SortHeader field="precioCoste">Coste</SortHeader>
                      <SortHeader field="valor">Valor</SortHeader>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {sortItems(filteredItems).map((item: any) => (
                      <tr key={item.id} className="hover:bg-slate-800/40 transition-colors">
                        <td className="px-3 py-2 text-slate-300 font-mono text-xs">{item.referencia}</td>
                        <td className="px-3 py-2 text-slate-200">{item.nombre}</td>
                        <td className="px-3 py-2 text-slate-400">{item.familia}</td>
                        <td className="px-3 py-2 text-slate-300 text-right">{fmt(item.stock)}</td>
                        <td className="px-3 py-2 text-slate-300 text-right">{fmt(item.precioCoste)}</td>
                        <td className="px-3 py-2 text-green-400 font-medium text-right">{fmt(item.valor)}</td>
                      </tr>
                    ))}
                    {filteredItems.length === 0 && (
                      <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-500">Sin articulos</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'Rotacion' && (
        <div className="space-y-4">
          {rotacion?.resumen && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <KPI label="Articulos con stock" value={String(rotacion.resumen.totalArticulosConStock)} color="text-white" />
              <KPI label="Stock muerto" value={String(rotacion.resumen.articulosMuertos)} color="text-red-400" sub={`${fmt(rotacion.resumen.valorMuerto)} EUR (${rotacion.resumen.pctMuerto}%)`} />
              <KPI label="Rotacion lenta" value={String(rotacion.resumen.articulosLentos)} color="text-orange-400" sub={`${fmt(rotacion.resumen.valorLento)} EUR`} />
              <KPI label="Valor total stock" value={`${fmt(rotacion.resumen.valorTotal)} EUR`} color="text-green-400" />
            </div>
          )}

          {loadingRot ? (
            <div className="flex items-center justify-center py-16">
              <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="space-y-4">
              {rotacion?.stockMuerto?.length > 0 && (
                <div className="bg-slate-900 border border-red-500/30 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-red-500/10 border-b border-red-500/20 flex items-center gap-2">
                    <AlertTriangle size={15} className="text-red-400" />
                    <span className="text-sm font-semibold text-red-400">Stock muerto - Sin ventas en 90 dias ({rotacion.stockMuerto.length})</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-800/60">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-400">Ref</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-400">Nombre</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-400">Familia</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Stock</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Valor</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Ultima venta</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {rotacion.stockMuerto.map((item: any) => (
                          <tr key={item.id} className="hover:bg-red-500/5 transition-colors">
                            <td className="px-3 py-2 text-slate-300 font-mono text-xs">{item.referencia}</td>
                            <td className="px-3 py-2 text-slate-200">{item.nombre}</td>
                            <td className="px-3 py-2 text-slate-400">{item.familia}</td>
                            <td className="px-3 py-2 text-slate-300 text-right">{fmt(item.stock)}</td>
                            <td className="px-3 py-2 text-red-400 font-medium text-right">{fmt(item.valorStock)}</td>
                            <td className="px-3 py-2 text-slate-500 text-right text-xs">
                              {item.ultimaVenta ? new Date(item.ultimaVenta).toLocaleDateString('es-ES') : 'Nunca'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {rotacion?.lentos?.length > 0 && (
                <div className="bg-slate-900 border border-orange-500/30 rounded-xl overflow-hidden">
                  <div className="px-4 py-3 bg-orange-500/10 border-b border-orange-500/20 flex items-center gap-2">
                    <Clock size={15} className="text-orange-400" />
                    <span className="text-sm font-semibold text-orange-400">Rotacion lenta ({rotacion.lentos.length})</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-800/60">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-400">Ref</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-400">Nombre</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Stock</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Vendido 90d</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Rotacion</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {rotacion.lentos.map((item: any) => (
                          <tr key={item.id} className="hover:bg-orange-500/5 transition-colors">
                            <td className="px-3 py-2 text-slate-300 font-mono text-xs">{item.referencia}</td>
                            <td className="px-3 py-2 text-slate-200">{item.nombre}</td>
                            <td className="px-3 py-2 text-slate-300 text-right">{fmt(item.stock)}</td>
                            <td className="px-3 py-2 text-slate-300 text-right">{fmt(item.vendido90d)}</td>
                            <td className="px-3 py-2 text-orange-400 text-right">{item.indiceRotacion}x</td>
                            <td className="px-3 py-2 text-orange-400 font-medium text-right">{fmt(item.valorStock)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {rotacion && rotacion.stockMuerto?.length === 0 && rotacion.lentos?.length === 0 && (
                <div className="bg-slate-900 border border-slate-700 rounded-xl p-8 text-center">
                  <TrendingUp size={32} className="mx-auto text-green-400 mb-3" />
                  <p className="text-slate-300">Todo el inventario tiene buena rotacion</p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {tab === 'Movimientos' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              placeholder="Buscar articulo por ref o nombre..."
              value={searchMov}
              onChange={e => { setSearchMov(e.target.value); }}
              onKeyDown={e => { if (e.key === 'Enter') buscarArticulos(); }}
              className="w-full pl-9 pr-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-sm text-slate-200 placeholder-slate-500 outline-none focus:border-blue-500"
            />
            {articulosMov.length > 0 && (
              <div className="absolute top-full left-0 right-0 mt-1 bg-slate-900 border border-slate-700 rounded-lg shadow-xl z-20 max-h-60 overflow-y-auto">
                {articulosMov.map((a: any) => (
                  <button
                    key={a.id}
                    onClick={() => { loadMovimientos(a.id); setSearchMov(`${a.referencia} - ${a.nombre}`); }}
                    className="w-full text-left px-3 py-2 hover:bg-slate-800 transition-colors flex items-center gap-3"
                  >
                    <Package size={14} className="text-slate-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm text-slate-200 truncate">{a.nombre}</p>
                      <p className="text-xs text-slate-500">{a.referencia} | Stock: {a.stockActual}</p>
                    </div>
                    <ChevronRight size={14} className="text-slate-600 ml-auto shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {movData && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <KPI label="Articulo" value={movData.articulo.referencia} color="text-white" sub={movData.articulo.nombre} />
                <KPI label="Stock actual" value={fmt(movData.articulo.stockActual)} color="text-blue-400" sub={`Valor: ${fmt(movData.articulo.valorActual)} EUR`} />
                <KPI label="Total entradas" value={fmt(movData.resumen.totalEntradas)} color="text-green-400" sub={`${movData.resumen.numEntradas} movimientos`} />
                <KPI label="Total salidas" value={fmt(movData.resumen.totalSalidas)} color="text-red-400" sub={`${movData.resumen.numSalidas} movimientos`} />
              </div>

              <div className="bg-slate-900 border border-slate-700 rounded-xl overflow-hidden">
                {loadingMov ? (
                  <div className="flex items-center justify-center py-16">
                    <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-800/60">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-400">Fecha</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-400">Tipo</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Cantidad</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Antes</th>
                          <th className="px-3 py-2 text-right text-xs font-medium text-slate-400">Despues</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-slate-400">Concepto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800">
                        {movData.movimientos.map((m: any) => (
                          <tr key={m.id} className="hover:bg-slate-800/40 transition-colors">
                            <td className="px-3 py-2 text-slate-400 text-xs whitespace-nowrap">
                              {new Date(m.createdAt).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                            </td>
                            <td className={`px-3 py-2 text-xs font-medium ${tipoColor[m.tipo] || 'text-slate-300'}`}>
                              {tipoLabel[m.tipo] || m.tipo}
                            </td>
                            <td className={`px-3 py-2 text-right font-medium ${m.cantidad >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                              {m.cantidad >= 0 ? '+' : ''}{fmt(m.cantidad)}
                            </td>
                            <td className="px-3 py-2 text-slate-400 text-right">{fmt(m.cantidadAntes)}</td>
                            <td className="px-3 py-2 text-slate-300 text-right">{fmt(m.cantidadDespues)}</td>
                            <td className="px-3 py-2 text-slate-400 max-w-[200px] truncate">{m.concepto || '-'}</td>
                          </tr>
                        ))}
                        {movData.movimientos.length === 0 && (
                          <tr><td colSpan={6} className="px-3 py-8 text-center text-slate-500">Sin movimientos</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {!movData && !loadingMov && (
            <div className="bg-slate-900 border border-slate-700 rounded-xl p-12 text-center">
              <BarChart3 size={40} className="mx-auto text-slate-600 mb-3" />
              <p className="text-slate-400">Busca un articulo para ver su historial de movimientos</p>
              <p className="text-xs text-slate-600 mt-1">Escribe y pulsa Enter para buscar</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
