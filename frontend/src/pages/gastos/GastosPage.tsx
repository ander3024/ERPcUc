import { useState, useEffect, useCallback } from 'react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';
import { Plus, Send, CheckCircle, XCircle, Receipt, CreditCard, Trash2, ChevronRight } from 'lucide-react';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';

const CATEGORIAS = ['TRANSPORTE', 'ALOJAMIENTO', 'COMIDA', 'MATERIAL', 'TELEFONO', 'OTROS'];
const CAT_COLORS: Record<string, string> = {
  TRANSPORTE: 'bg-blue-900/40 text-blue-400', ALOJAMIENTO: 'bg-purple-900/40 text-purple-400',
  COMIDA: 'bg-orange-900/40 text-orange-400', MATERIAL: 'bg-slate-700 text-slate-300',
  TELEFONO: 'bg-cyan-900/40 text-cyan-400', OTROS: 'bg-gray-700 text-gray-300',
};
const ESTADO_COLORS: Record<string, string> = {
  BORRADOR: 'bg-slate-700 text-slate-300', PENDIENTE: 'bg-yellow-900/40 text-yellow-400',
  APROBADA: 'bg-emerald-900/40 text-emerald-400', RECHAZADA: 'bg-red-900/40 text-red-400',
  PAGADA: 'bg-blue-900/40 text-blue-400',
};

export default function GastosPage() {
  const [notas, setNotas] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [selected, setSelected] = useState<any>(null);
  const [tab, setTab] = useState<'mis' | 'pendientes' | 'todas'>('mis');
  const [loading, setLoading] = useState(false);
  const [showAddLine, setShowAddLine] = useState(false);
  const [newLine, setNewLine] = useState({ fecha: new Date().toISOString().slice(0, 10), concepto: '', categoria: 'OTROS', importe: '', tipoIva: '21' });
  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const isAdmin = ['SUPERADMIN', 'ADMIN', 'CONTABLE'].includes(user.rol);

  const fetchNotas = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (tab === 'pendientes') params.estado = 'PENDIENTE';
      if (tab === 'mis') params.empleadoId = user.id;
      const { data } = await api.get('/gastos', { params });
      setNotas(data.data || []);
    } catch {} finally { setLoading(false); }
  }, [tab]);

  const fetchStats = async () => {
    try { const { data } = await api.get('/gastos/stats'); setStats(data); } catch {}
  };

  const fetchDetalle = async (id: string) => {
    try { const { data } = await api.get(`/gastos/${id}`); setSelected(data); } catch {}
  };

  useEffect(() => { fetchNotas(); fetchStats(); }, [fetchNotas]);

  const crearNota = async () => {
    try {
      const { data } = await api.post('/gastos');
      toast.success(`Nota ${data.numero} creada`);
      fetchNotas(); fetchStats();
      fetchDetalle(data.id);
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const addLinea = async () => {
    if (!selected || !newLine.concepto || !newLine.importe) return;
    try {
      await api.post(`/gastos/${selected.id}/lineas`, { ...newLine, importe: parseFloat(newLine.importe) || 0, tipoIva: parseFloat(newLine.tipoIva) || 21 });
      toast.success('Línea añadida');
      setNewLine({ fecha: new Date().toISOString().slice(0, 10), concepto: '', categoria: 'OTROS', importe: '', tipoIva: '21' });
      setShowAddLine(false);
      fetchDetalle(selected.id); fetchStats();
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const deleteLinea = async (lineaId: string) => {
    try { await api.delete(`/gastos/${selected.id}/lineas/${lineaId}`); toast.success('Eliminada'); fetchDetalle(selected.id); fetchStats(); }
    catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const accion = async (action: string, body?: any) => {
    if (!selected) return;
    try {
      await api.put(`/gastos/${selected.id}/${action}`, body || {});
      toast.success(action === 'enviar' ? 'Enviada a aprobación' : action === 'aprobar' ? 'Aprobada' : action === 'rechazar' ? 'Rechazada' : 'Pagada');
      fetchDetalle(selected.id); fetchNotas(); fetchStats();
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  const deleteNota = async () => {
    if (!selected) return;
    try { await api.delete(`/gastos/${selected.id}`); toast.success('Eliminada'); setSelected(null); fetchNotas(); fetchStats(); }
    catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
  };

  return (
    <div className="flex flex-col h-full">
      {/* KPIs */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 pb-0">
          <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
            <p className="text-slate-400 text-xs">Total mes</p>
            <p className="text-white text-lg font-bold">{fmt(stats.totalMes)}</p>
          </div>
          <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
            <p className="text-slate-400 text-xs">Pendientes aprobación</p>
            <p className="text-yellow-400 text-lg font-bold">{stats.pendientes}</p>
          </div>
          <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
            <p className="text-slate-400 text-xs">Aprobadas sin pagar</p>
            <p className="text-emerald-400 text-lg font-bold">{stats.aprobadas}</p>
          </div>
          <div className="bg-slate-800 rounded-xl p-3 border border-slate-700">
            <p className="text-slate-400 text-xs">Total año</p>
            <p className="text-white text-lg font-bold">{fmt(stats.totalAnio)}</p>
          </div>
        </div>
      )}

      {/* Tabs + actions */}
      <div className="flex items-center gap-2 p-4 pb-2">
        <div className="flex gap-1 bg-slate-800 rounded-lg p-1">
          <button onClick={() => setTab('mis')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === 'mis' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>Mis notas</button>
          {isAdmin && <button onClick={() => setTab('pendientes')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === 'pendientes' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>Pendientes</button>}
          {isAdmin && <button onClick={() => setTab('todas')} className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${tab === 'todas' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white'}`}>Todas</button>}
        </div>
        <div className="flex-1" />
        <button onClick={crearNota} className="flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-colors">
          <Plus className="w-4 h-4" />Nueva nota
        </button>
      </div>

      {/* Content */}
      <div className="flex flex-1 overflow-hidden px-4 pb-4 gap-4">
        {/* Table */}
        <div className="flex-1 overflow-auto bg-slate-800 rounded-xl border border-slate-700">
          <table className="w-full text-sm">
            <thead className="bg-slate-900/50 sticky top-0">
              <tr className="text-slate-400 text-xs">
                <th className="text-left px-4 py-3 font-medium">Número</th>
                <th className="text-left px-4 py-3 font-medium">Empleado</th>
                <th className="text-left px-4 py-3 font-medium">Periodo</th>
                <th className="text-right px-4 py-3 font-medium">Líneas</th>
                <th className="text-right px-4 py-3 font-medium">Total</th>
                <th className="text-center px-4 py-3 font-medium">Estado</th>
              </tr>
            </thead>
            <tbody>
              {notas.map(n => (
                <tr key={n.id} onClick={() => fetchDetalle(n.id)}
                  className={`border-t border-slate-700/50 cursor-pointer transition-colors hover:bg-slate-700/30 ${selected?.id === n.id ? 'bg-indigo-900/20' : ''}`}>
                  <td className="px-4 py-2.5 font-mono text-slate-300">{n.numero}</td>
                  <td className="px-4 py-2.5 text-slate-300">{n.empleado?.nombre} {n.empleado?.apellidos || ''}</td>
                  <td className="px-4 py-2.5 text-slate-400">{n.periodo}</td>
                  <td className="px-4 py-2.5 text-right text-slate-400">{n._count?.lineas || 0}</td>
                  <td className="px-4 py-2.5 text-right font-medium text-white">{fmt(n.totalImporte)}</td>
                  <td className="px-4 py-2.5 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${ESTADO_COLORS[n.estado] || 'bg-slate-700 text-slate-300'}`}>{n.estado}</span>
                  </td>
                </tr>
              ))}
              {notas.length === 0 && <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-500">{loading ? 'Cargando...' : 'Sin notas de gasto'}</td></tr>}
            </tbody>
          </table>
        </div>

        {/* Detail panel */}
        {selected && (
          <div className="w-[420px] shrink-0 bg-slate-800 rounded-xl border border-slate-700 overflow-auto flex flex-col">
            <div className="p-4 border-b border-slate-700">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-white font-bold text-lg">{selected.numero}</h3>
                <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${ESTADO_COLORS[selected.estado] || ''}`}>{selected.estado}</span>
              </div>
              <p className="text-slate-400 text-sm">{selected.empleado?.nombre} {selected.empleado?.apellidos || ''} &middot; {selected.periodo}</p>
              <p className="text-indigo-400 font-bold text-xl mt-1">{fmt(selected.totalImporte)}</p>

              {/* Actions */}
              <div className="flex gap-2 mt-3 flex-wrap">
                {selected.estado === 'BORRADOR' && (
                  <>
                    <button onClick={() => accion('enviar')} className="flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium"><Send className="w-3.5 h-3.5" />Enviar</button>
                    <button onClick={deleteNota} className="flex items-center gap-1 bg-red-900/40 hover:bg-red-800/60 text-red-400 px-3 py-1.5 rounded-lg text-xs font-medium"><Trash2 className="w-3.5 h-3.5" />Eliminar</button>
                  </>
                )}
                {selected.estado === 'PENDIENTE' && isAdmin && (
                  <>
                    <button onClick={() => accion('aprobar')} className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium"><CheckCircle className="w-3.5 h-3.5" />Aprobar</button>
                    <button onClick={() => { const m = prompt('Motivo del rechazo:'); if (m) accion('rechazar', { motivo: m }); }} className="flex items-center gap-1 bg-red-600 hover:bg-red-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium"><XCircle className="w-3.5 h-3.5" />Rechazar</button>
                  </>
                )}
                {selected.estado === 'APROBADA' && isAdmin && (
                  <button onClick={() => accion('pagar')} className="flex items-center gap-1 bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium"><CreditCard className="w-3.5 h-3.5" />Marcar pagada</button>
                )}
              </div>
            </div>

            {/* Lines */}
            <div className="flex-1 overflow-auto p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-slate-300 text-sm font-medium">Líneas de gasto</h4>
                {selected.estado === 'BORRADOR' && (
                  <button onClick={() => setShowAddLine(!showAddLine)} className="text-xs text-indigo-400 hover:text-indigo-300 font-medium">
                    {showAddLine ? 'Cancelar' : '+ Añadir'}
                  </button>
                )}
              </div>

              {showAddLine && selected.estado === 'BORRADOR' && (
                <div className="bg-slate-900/50 rounded-lg p-3 mb-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input type="date" value={newLine.fecha} onChange={e => setNewLine({ ...newLine, fecha: e.target.value })} className="bg-slate-700 border border-slate-600 rounded px-2 py-1.5 text-white text-xs" />
                    <select value={newLine.categoria} onChange={e => setNewLine({ ...newLine, categoria: e.target.value })} className="bg-slate-700 border border-slate-600 rounded px-2 py-1.5 text-white text-xs">
                      {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  </div>
                  <input placeholder="Concepto" value={newLine.concepto} onChange={e => setNewLine({ ...newLine, concepto: e.target.value })} className="w-full bg-slate-700 border border-slate-600 rounded px-2 py-1.5 text-white text-xs" />
                  <div className="grid grid-cols-2 gap-2">
                    <input type="number" step="0.01" placeholder="Importe" value={newLine.importe} onChange={e => setNewLine({ ...newLine, importe: e.target.value })} className="bg-slate-700 border border-slate-600 rounded px-2 py-1.5 text-white text-xs" />
                    <select value={newLine.tipoIva} onChange={e => setNewLine({ ...newLine, tipoIva: e.target.value })} className="bg-slate-700 border border-slate-600 rounded px-2 py-1.5 text-white text-xs">
                      <option value="21">21% IVA</option><option value="10">10% IVA</option><option value="4">4% IVA</option><option value="0">0% IVA</option>
                    </select>
                  </div>
                  <button onClick={addLinea} className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-1.5 rounded text-xs font-medium">Añadir línea</button>
                </div>
              )}

              <div className="space-y-2">
                {(selected.lineas || []).map((l: any) => (
                  <div key={l.id} className="bg-slate-900/30 rounded-lg p-3 border border-slate-700/50">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${CAT_COLORS[l.categoria] || CAT_COLORS.OTROS}`}>{l.categoria}</span>
                          <span className="text-slate-500 text-xs">{fmtDate(l.fecha)}</span>
                        </div>
                        <p className="text-slate-300 text-sm truncate">{l.concepto}</p>
                      </div>
                      <div className="text-right ml-2">
                        <p className="text-white font-medium text-sm">{fmt(l.importe)}</p>
                        <p className="text-slate-500 text-[10px]">{l.tipoIva}% IVA</p>
                      </div>
                    </div>
                    {selected.estado === 'BORRADOR' && (
                      <button onClick={() => deleteLinea(l.id)} className="text-red-400/60 hover:text-red-400 text-xs mt-1">Eliminar</button>
                    )}
                  </div>
                ))}
                {(!selected.lineas || selected.lineas.length === 0) && (
                  <p className="text-slate-500 text-sm text-center py-4">Sin líneas</p>
                )}
              </div>
            </div>

            {selected.aprobador && (
              <div className="p-3 border-t border-slate-700 text-xs text-slate-500">
                {selected.estado === 'APROBADA' || selected.estado === 'PAGADA' ? 'Aprobada' : 'Revisada'} por {selected.aprobador.nombre}
                {selected.fechaAprobacion && ` el ${fmtDate(selected.fechaAprobacion)}`}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
