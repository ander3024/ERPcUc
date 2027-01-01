import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Warehouse, Package, ArrowRightLeft, History, Plus, X, MapPin, Star, AlertTriangle, ChevronDown } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../services/api';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const TABS = ['Almacenes', 'Stock global', 'Traspasos', 'Movimientos'] as const;
type Tab = typeof TABS[number];

function Badge({ children, color = 'blue' }: { children: React.ReactNode; color?: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    green: 'bg-green-500/10 text-green-400 border-green-500/20',
    orange: 'bg-orange-500/10 text-orange-400 border-orange-500/20',
    red: 'bg-red-500/10 text-red-400 border-red-500/20',
    purple: 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  };
  return <span className={`text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full border ${colors[color] || colors.blue}`}>{children}</span>;
}

function AlmacenesTab() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ codigo: '', nombre: '', direccion: '', principal: false });

  const { data: almacenes = [], isLoading } = useQuery({
    queryKey: ['almacenes'],
    queryFn: () => api.get('/almacenes').then(r => r.data),
  });

  const crear = useMutation({
    mutationFn: (data: any) => api.post('/almacenes', data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['almacenes'] }); setShowForm(false); setForm({ codigo: '', nombre: '', direccion: '', principal: false }); toast.success('Almacén creado'); },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Error'),
  });

  const seed = useMutation({
    mutationFn: () => api.post('/almacenes/seed-principal'),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['almacenes'] }); toast.success(`Almacén principal creado (${r.data.articulosMigrados} artículos migrados)`); },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Error'),
  });

  if (isLoading) return <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-400">{almacenes.length} almacenes</p>
        <div className="flex gap-2">
          {almacenes.length === 0 && (
            <button onClick={() => seed.mutate()} className="px-3 py-2 text-xs bg-purple-600 text-white rounded-lg hover:bg-purple-500 transition-colors font-medium">
              Crear almacén principal + migrar stock
            </button>
          )}
          <button onClick={() => setShowForm(true)} className="flex items-center gap-1.5 px-3 py-2 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-colors font-medium">
            <Plus size={14} /> Nuevo almacén
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {almacenes.map((a: any) => (
          <div key={a.id} className="bg-slate-900 border border-slate-800 rounded-xl p-5 hover:border-slate-700 transition-colors">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-blue-500/10 text-blue-400"><Warehouse size={18} /></div>
                <div>
                  <h3 className="text-white font-semibold text-sm">{a.nombre}</h3>
                  <p className="text-slate-500 text-xs font-mono">{a.codigo}</p>
                </div>
              </div>
              {a.principal && <Badge color="green"><Star size={10} className="inline mr-0.5" /> Principal</Badge>}
            </div>
            {a.direccion && <p className="text-slate-400 text-xs flex items-center gap-1 mb-3"><MapPin size={12} /> {a.direccion}</p>}
            <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-800">
              <div className="text-center">
                <p className="text-lg font-bold text-white">{a.totalArticulos}</p>
                <p className="text-[10px] text-slate-500 uppercase">Artículos</p>
              </div>
              <div className="text-center">
                <p className="text-lg font-bold text-white">{Math.round(a.totalUnidades)}</p>
                <p className="text-[10px] text-slate-500 uppercase">Unidades</p>
              </div>
              <div className="text-center">
                <p className="text-lg font-bold text-blue-400">{fmt(a.valorStock)}</p>
                <p className="text-[10px] text-slate-500 uppercase">Valor</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60" onClick={() => setShowForm(false)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-xl p-6 w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-bold">Nuevo almacén</h3>
              <button onClick={() => setShowForm(false)} className="p-1 text-slate-500 hover:text-white"><X size={16} /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Código *</label>
                <input value={form.codigo} onChange={e => setForm(p => ({ ...p, codigo: e.target.value.toUpperCase() }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500" placeholder="ALM01" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Nombre *</label>
                <input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500" placeholder="Almacén Norte" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Dirección</label>
                <input value={form.direccion} onChange={e => setForm(p => ({ ...p, direccion: e.target.value }))}
                  className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                <input type="checkbox" checked={form.principal} onChange={e => setForm(p => ({ ...p, principal: e.target.checked }))} className="rounded" />
                Almacén principal
              </label>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setShowForm(false)} className="flex-1 px-4 py-2.5 text-sm bg-slate-800 text-slate-300 rounded-lg hover:bg-slate-700">Cancelar</button>
              <button onClick={() => crear.mutate(form)} disabled={!form.codigo || !form.nombre}
                className="flex-1 px-4 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 disabled:opacity-40 font-medium">Crear</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StockGlobalTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['almacenes', 'stock-global'],
    queryFn: () => api.get('/almacenes/stock-global').then(r => r.data),
  });

  if (isLoading) return <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>;

  const almacenes = data?.almacenes || [];
  const articulos = data?.articulos || [];

  if (almacenes.length === 0) return <p className="text-slate-500 text-sm text-center py-12">No hay almacenes creados. Crea uno en la pestaña Almacenes.</p>;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-slate-500 border-b border-slate-800">
            <th className="pb-2 pr-3 font-medium">Ref</th>
            <th className="pb-2 pr-3 font-medium">Artículo</th>
            {almacenes.map((a: any) => <th key={a.id} className="pb-2 pr-3 font-medium text-center">{a.nombre}</th>)}
            <th className="pb-2 font-medium text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/50">
          {articulos.map((art: any) => (
            <tr key={art.id} className="hover:bg-slate-800/30 transition-colors">
              <td className="py-2 pr-3 text-slate-500 font-mono text-xs">{art.referencia}</td>
              <td className="py-2 pr-3 text-slate-300 truncate max-w-[200px]">{art.nombre}</td>
              {almacenes.map((a: any) => {
                const stock = art.almacenes?.[a.id];
                const qty = stock?.cantidad || 0;
                const isLow = stock?.stockMinimo > 0 && qty <= stock.stockMinimo;
                return (
                  <td key={a.id} className={`py-2 pr-3 text-center font-medium ${isLow ? 'text-red-400' : qty > 0 ? 'text-white' : 'text-slate-700'}`}>
                    {qty > 0 ? qty : '-'}
                    {isLow && <AlertTriangle size={10} className="inline ml-1 text-red-400" />}
                  </td>
                );
              })}
              <td className="py-2 text-right font-bold text-blue-400">{art.totalStock}</td>
            </tr>
          ))}
          {articulos.length === 0 && <tr><td colSpan={almacenes.length + 3} className="py-8 text-center text-slate-600">Sin stock en almacenes</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function TraspasosTab() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ almacenOrigenId: '', almacenDestinoId: '', articuloId: '', cantidad: '' });

  const { data: almacenes = [] } = useQuery({ queryKey: ['almacenes'], queryFn: () => api.get('/almacenes').then(r => r.data) });
  const { data: articulos = [] } = useQuery({ queryKey: ['articulos-basico'], queryFn: () => api.get('/articulos?limit=500').then(r => Array.isArray(r.data) ? r.data : r.data.articulos || []) });

  const traspasar = useMutation({
    mutationFn: (data: any) => api.post('/almacenes/traspaso', data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['almacenes'] }); setShowForm(false); toast.success('Traspaso creado'); },
    onError: (e: any) => toast.error(e.response?.data?.error || 'Error'),
  });

  const handleTraspaso = () => {
    if (!form.almacenOrigenId || !form.almacenDestinoId || !form.articuloId || !form.cantidad) {
      toast.error('Completa todos los campos'); return;
    }
    traspasar.mutate({
      almacenOrigenId: form.almacenOrigenId,
      almacenDestinoId: form.almacenDestinoId,
      lineas: [{ articuloId: form.articuloId, cantidad: parseFloat(form.cantidad) }],
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button onClick={() => setShowForm(!showForm)} className="flex items-center gap-1.5 px-3 py-2 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-colors font-medium">
          <ArrowRightLeft size={14} /> Nuevo traspaso
        </button>
      </div>

      {showForm && (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
          <h3 className="text-white font-semibold text-sm mb-4">Nuevo traspaso de stock</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Almacén origen</label>
              <select value={form.almacenOrigenId} onChange={e => setForm(p => ({ ...p, almacenOrigenId: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                <option value="">Seleccionar...</option>
                {almacenes.map((a: any) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Almacén destino</label>
              <select value={form.almacenDestinoId} onChange={e => setForm(p => ({ ...p, almacenDestinoId: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                <option value="">Seleccionar...</option>
                {almacenes.filter((a: any) => a.id !== form.almacenOrigenId).map((a: any) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Artículo</label>
              <select value={form.articuloId} onChange={e => setForm(p => ({ ...p, articuloId: e.target.value }))}
                className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                <option value="">Seleccionar...</option>
                {articulos.map((a: any) => <option key={a.id} value={a.id}>{a.referencia} - {a.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-slate-400 mb-1 block">Cantidad</label>
              <div className="flex gap-2">
                <input type="number" value={form.cantidad} onChange={e => setForm(p => ({ ...p, cantidad: e.target.value }))} min="0.01" step="0.01"
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" placeholder="0" />
                <button onClick={handleTraspaso} disabled={traspasar.isPending}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-500 text-sm font-medium disabled:opacity-40">
                  {traspasar.isPending ? '...' : 'Traspasar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <h3 className="text-white font-semibold text-sm mb-3">Historial de traspasos recientes</h3>
        <p className="text-slate-500 text-xs">Los traspasos se registran como movimientos de tipo TRASPASO en el historial de movimientos.</p>
      </div>
    </div>
  );
}

function MovimientosTab() {
  const [almacenId, setAlmacenId] = useState('');
  const { data: almacenes = [] } = useQuery({ queryKey: ['almacenes'], queryFn: () => api.get('/almacenes').then(r => r.data) });

  const { data: movimientos = [], isLoading } = useQuery({
    queryKey: ['almacenes', almacenId, 'movimientos'],
    queryFn: () => almacenId ? api.get(`/almacenes/${almacenId}/movimientos`).then(r => r.data) : Promise.resolve([]),
    enabled: !!almacenId,
  });

  const tipoColors: Record<string, string> = {
    ENTRADA: 'bg-green-500/10 text-green-400',
    SALIDA: 'bg-red-500/10 text-red-400',
    TRASPASO: 'bg-blue-500/10 text-blue-400',
    AJUSTE: 'bg-orange-500/10 text-orange-400',
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <label className="text-xs text-slate-400">Almacén:</label>
        <select value={almacenId} onChange={e => setAlmacenId(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm min-w-[200px]">
          <option value="">Seleccionar almacén...</option>
          {almacenes.map((a: any) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
        </select>
      </div>

      {!almacenId ? (
        <p className="text-slate-500 text-sm text-center py-12">Selecciona un almacén para ver sus movimientos</p>
      ) : isLoading ? (
        <div className="flex justify-center py-12"><div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" /></div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-slate-500 border-b border-slate-800">
                <th className="pb-2 font-medium">Fecha</th>
                <th className="pb-2 font-medium">Tipo</th>
                <th className="pb-2 font-medium">Artículo</th>
                <th className="pb-2 font-medium text-right">Cantidad</th>
                <th className="pb-2 font-medium">Origen</th>
                <th className="pb-2 font-medium">Destino</th>
                <th className="pb-2 font-medium">Motivo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/50">
              {movimientos.map((m: any) => (
                <tr key={m.id} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2 text-slate-400">{new Date(m.createdAt).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
                  <td className="py-2"><span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${tipoColors[m.tipo] || 'bg-slate-500/10 text-slate-400'}`}>{m.tipo}</span></td>
                  <td className="py-2 text-slate-300">{m.articulo?.referencia} {m.articulo?.nombre}</td>
                  <td className="py-2 text-right font-medium text-white">{m.cantidad}</td>
                  <td className="py-2 text-slate-400">{m.almacenOrigen?.nombre || '-'}</td>
                  <td className="py-2 text-slate-400">{m.almacenDestino?.nombre || '-'}</td>
                  <td className="py-2 text-slate-500 truncate max-w-[150px]">{m.motivo || '-'}</td>
                </tr>
              ))}
              {movimientos.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-slate-600">Sin movimientos registrados</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function MultiAlmacenPage() {
  const [tab, setTab] = useState<Tab>('Almacenes');
  const icons = { Almacenes: Warehouse, 'Stock global': Package, Traspasos: ArrowRightLeft, Movimientos: History };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-white">Multi-Almacén</h1>
        <p className="text-slate-400 text-sm mt-1">Gestión de stock por almacén, traspasos y movimientos</p>
      </div>

      <div className="flex gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800 w-fit">
        {TABS.map(t => {
          const Icon = icons[t];
          return (
            <button key={t} onClick={() => setTab(t)}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm rounded-lg transition-all ${tab === t ? 'bg-blue-600 text-white font-medium shadow-lg' : 'text-slate-400 hover:text-white hover:bg-slate-800'}`}>
              <Icon size={15} /> {t}
            </button>
          );
        })}
      </div>

      {tab === 'Almacenes' && <AlmacenesTab />}
      {tab === 'Stock global' && <StockGlobalTab />}
      {tab === 'Traspasos' && <TraspasosTab />}
      {tab === 'Movimientos' && <MovimientosTab />}
    </div>
  );
}
