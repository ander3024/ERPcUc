import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import toast from 'react-hot-toast';
import { Plus, FileText, Pause, Play, X, RefreshCw } from 'lucide-react';

export default function ContratosPage() {
  const [contratos, setContratos] = useState<any[]>([]);
  const [filtroEstado, setFiltroEstado] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [detalle, setDetalle] = useState<any>(null);

  const fetchContratos = useCallback(async () => {
    try {
      const params = filtroEstado ? `?estado=${filtroEstado}` : '';
      const { data } = await api.get(`/contratos${params}`);
      setContratos(data);
    } catch {}
  }, [filtroEstado]);

  useEffect(() => { fetchContratos(); }, [fetchContratos]);

  const activos = contratos.filter(c => c.estado === 'activo');
  const mrr = activos.reduce((s, c) => {
    const mensual = c.periodicidad === 'mensual' ? c.total : c.periodicidad === 'trimestral' ? c.total / 3 : c.periodicidad === 'semestral' ? c.total / 6 : c.total / 12;
    return s + mensual;
  }, 0);

  const handleFacturar = async (id: string) => {
    try {
      const { data } = await api.post(`/contratos/${id}/facturar-ahora`);
      toast.success(`Factura ${data.numeroCompleto} generada`);
      fetchContratos();
      if (detalle?.id === id) {
        const { data: d } = await api.get(`/contratos/${id}`);
        setDetalle(d);
      }
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error');
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Contratos y Suscripciones</h1>
        <button onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium">
          <Plus size={16} /> Nuevo contrato
        </button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        {[
          { label: 'MRR', value: `${mrr.toFixed(0)}E`, color: 'text-green-400' },
          { label: 'ARR', value: `${(mrr * 12).toFixed(0)}E`, color: 'text-blue-400' },
          { label: 'Activos', value: activos.length, color: 'text-white' },
          { label: 'Prox. 7 dias', value: contratos.filter(c => c.estado === 'activo' && new Date(c.proximaFactura) <= new Date(Date.now() + 7 * 86400000)).length, color: 'text-orange-400' },
        ].map((k, i) => (
          <div key={i} className="bg-slate-800/50 border border-slate-700 rounded-xl p-4 text-center">
            <div className={`text-2xl font-bold ${k.color}`}>{k.value}</div>
            <div className="text-xs text-slate-400 mt-1">{k.label}</div>
          </div>
        ))}
      </div>

      <div className="flex gap-2 mb-4">
        {['', 'activo', 'pausado', 'cancelado'].map(e => (
          <button key={e} onClick={() => setFiltroEstado(e)}
            className={`px-3 py-1.5 rounded-lg text-sm ${filtroEstado === e ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}>
            {e || 'Todos'}
          </button>
        ))}
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700 bg-slate-800/80">
              <th className="text-left py-3 px-4">Numero</th>
              <th className="text-left py-3 px-4">Cliente</th>
              <th className="text-left py-3 px-4">Nombre</th>
              <th className="text-left py-3 px-4">Periodicidad</th>
              <th className="text-right py-3 px-4">Total</th>
              <th className="text-left py-3 px-4">Estado</th>
              <th className="text-left py-3 px-4">Prox. factura</th>
              <th className="text-right py-3 px-4">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {contratos.map(c => (
              <tr key={c.id} className="border-b border-slate-700/50 text-white hover:bg-slate-700/30 cursor-pointer"
                onClick={() => api.get(`/contratos/${c.id}`).then(r => setDetalle(r.data))}>
                <td className="py-3 px-4 font-mono text-xs">{c.numero}</td>
                <td className="py-3 px-4">{c.cliente?.nombre}</td>
                <td className="py-3 px-4">{c.nombre}</td>
                <td className="py-3 px-4 text-xs text-slate-400 capitalize">{c.periodicidad}</td>
                <td className="py-3 px-4 text-right font-medium">{c.total?.toFixed(2)}E</td>
                <td className="py-3 px-4">
                  <span className={`px-2 py-0.5 text-xs rounded-full ${c.estado === 'activo' ? 'bg-green-500/20 text-green-400' : c.estado === 'pausado' ? 'bg-yellow-500/20 text-yellow-400' : 'bg-red-500/20 text-red-400'}`}>
                    {c.estado}
                  </span>
                </td>
                <td className="py-3 px-4 text-xs text-slate-400">{new Date(c.proximaFactura).toLocaleDateString('es-ES')}</td>
                <td className="py-3 px-4 text-right">
                  <button onClick={(e) => { e.stopPropagation(); handleFacturar(c.id); }}
                    className="p-1.5 text-slate-400 hover:text-green-400 hover:bg-slate-700 rounded" title="Facturar ahora">
                    <FileText size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {contratos.length === 0 && (
              <tr><td colSpan={8} className="py-8 text-center text-slate-400">Sin contratos</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {showModal && <ModalContrato onClose={() => setShowModal(false)} onSaved={() => { setShowModal(false); fetchContratos(); }} />}

      {detalle && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setDetalle(null)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-5 border-b border-slate-700">
              <h2 className="text-lg font-semibold text-white">Contrato {detalle.numero}</h2>
              <button onClick={() => setDetalle(null)} className="text-slate-400 hover:text-white">X</button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div><span className="text-slate-400">Cliente:</span> <span className="text-white ml-2">{detalle.cliente?.nombre}</span></div>
                <div><span className="text-slate-400">Periodicidad:</span> <span className="text-white ml-2 capitalize">{detalle.periodicidad}</span></div>
                <div><span className="text-slate-400">Total:</span> <span className="text-white ml-2">{detalle.total?.toFixed(2)}E</span></div>
                <div><span className="text-slate-400">Proxima factura:</span> <span className="text-white ml-2">{new Date(detalle.proximaFactura).toLocaleDateString('es-ES')}</span></div>
              </div>
              <h3 className="text-sm font-semibold text-slate-300">Facturas generadas</h3>
              {(detalle.facturas || []).length > 0 ? (
                <div className="space-y-2">
                  {detalle.facturas.map((f: any) => (
                    <div key={f.id} className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg text-sm">
                      <span className="text-white">{f.periodo}</span>
                      <span className={`px-2 py-0.5 text-xs rounded-full ${f.estado === 'generada' ? 'bg-green-500/20 text-green-400' : 'bg-yellow-500/20 text-yellow-400'}`}>{f.estado}</span>
                      <span className="text-slate-400">{f.fechaGeneracion ? new Date(f.fechaGeneracion).toLocaleDateString('es-ES') : '---'}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="text-slate-400 text-sm">Sin facturas aun</p>}
              <div className="flex gap-2">
                <button onClick={() => handleFacturar(detalle.id)}
                  className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm">Generar factura ahora</button>
                {detalle.estado === 'activo' && (
                  <button onClick={async () => { await api.post(`/contratos/${detalle.id}/pausar`); setDetalle(null); fetchContratos(); }}
                    className="px-4 py-2 bg-yellow-600 hover:bg-yellow-700 text-white rounded-lg text-sm">Pausar</button>
                )}
                {detalle.estado === 'pausado' && (
                  <button onClick={async () => { await api.post(`/contratos/${detalle.id}/reactivar`); setDetalle(null); fetchContratos(); }}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">Reactivar</button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ModalContrato({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ clienteId: '', nombre: '', descripcion: '', periodicidad: 'mensual', importeBase: '', iva: 21, fechaInicio: new Date().toISOString().substring(0, 10), autoFacturar: true });
  const [clientes, setClientes] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/clientes?limit=200').then(r => setClientes(Array.isArray(r.data) ? r.data : r.data.clientes || [])).catch(() => {});
  }, []);

  const handleSave = async () => {
    if (!form.clienteId || !form.nombre || !form.importeBase) { toast.error('Completa los campos obligatorios'); return; }
    setSaving(true);
    try {
      await api.post('/contratos', { ...form, importeBase: parseFloat(form.importeBase) });
      toast.success('Contrato creado');
      onSaved();
    } catch (e: any) { toast.error(e.response?.data?.error || 'Error'); }
    setSaving(false);
  };

  const total = parseFloat(form.importeBase || '0') * (1 + form.iva / 100);

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={onClose}>
      <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-lg" onClick={e => e.stopPropagation()}>
        <div className="p-5 border-b border-slate-700"><h2 className="text-lg font-semibold text-white">Nuevo contrato</h2></div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-sm text-slate-400 mb-1">Cliente</label>
            <select value={form.clienteId} onChange={e => setForm(p => ({ ...p, clienteId: e.target.value }))}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
              <option value="">Seleccionar...</option>
              {clientes.map((c: any) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </select>
          </div>
          <div><label className="block text-sm text-slate-400 mb-1">Nombre</label>
            <input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" /></div>
          <div className="grid grid-cols-3 gap-4">
            <div><label className="block text-sm text-slate-400 mb-1">Importe base</label>
              <input type="number" value={form.importeBase} onChange={e => setForm(p => ({ ...p, importeBase: e.target.value }))} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" /></div>
            <div><label className="block text-sm text-slate-400 mb-1">IVA %</label>
              <select value={form.iva} onChange={e => setForm(p => ({ ...p, iva: parseInt(e.target.value) }))} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                <option value={21}>21%</option><option value={10}>10%</option><option value={4}>4%</option><option value={0}>0%</option>
              </select></div>
            <div><label className="block text-sm text-slate-400 mb-1">Total</label>
              <div className="px-3 py-2 bg-slate-900 border border-slate-700 rounded-lg text-white text-sm font-semibold">{total.toFixed(2)}E</div></div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-sm text-slate-400 mb-1">Periodicidad</label>
              <select value={form.periodicidad} onChange={e => setForm(p => ({ ...p, periodicidad: e.target.value }))} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                <option value="mensual">Mensual</option><option value="trimestral">Trimestral</option><option value="semestral">Semestral</option><option value="anual">Anual</option>
              </select></div>
            <div><label className="block text-sm text-slate-400 mb-1">Fecha inicio</label>
              <input type="date" value={form.fechaInicio} onChange={e => setForm(p => ({ ...p, fechaInicio: e.target.value }))} className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" /></div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.autoFacturar} onChange={e => setForm(p => ({ ...p, autoFacturar: e.target.checked }))} className="rounded border-slate-600" />
            <span className="text-sm text-slate-300">Facturar automaticamente</span>
          </label>
        </div>
        <div className="flex justify-end gap-2 p-5 border-t border-slate-700">
          <button onClick={onClose} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">Cancelar</button>
          <button onClick={handleSave} disabled={saving} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">{saving ? 'Guardando...' : 'Crear contrato'}</button>
        </div>
      </div>
    </div>
  );
}