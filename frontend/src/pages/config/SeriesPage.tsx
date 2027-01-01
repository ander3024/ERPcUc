import { useState, useEffect, useCallback } from 'react';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const TIPOS = ['FACTURA', 'ALBARAN', 'PEDIDO', 'PRESUPUESTO'];
const TIPO_LABEL: Record<string, string> = { FACTURA: 'Factura', ALBARAN: 'Albaran', PEDIDO: 'Pedido', PRESUPUESTO: 'Presupuesto' };

export default function SeriesPage() {
  const [series, setSeries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<'nuevo' | 'editar' | null>(null);
  const [editando, setEditando] = useState<any>(null);
  const [form, setForm] = useState({ nombre: '', prefijo: '', tipo: 'FACTURA', porDefecto: false, contador: 0 });
  const [saving, setSaving] = useState(false);

  const token = localStorage.getItem('accessToken');
  const headers: any = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };

  const fetchSeries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch(`${API}/series`, { headers });
      setSeries(await res.json());
    } catch {} finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchSeries(); }, [fetchSeries]);

  const openNuevo = () => {
    setForm({ nombre: '', prefijo: '', tipo: 'FACTURA', porDefecto: false, contador: 0 });
    setModal('nuevo');
  };

  const openEditar = (s: any) => {
    setEditando(s);
    setForm({ nombre: s.nombre, prefijo: s.prefijo, tipo: s.tipo, porDefecto: s.porDefecto, contador: s.contador });
    setModal('editar');
  };

  const handleGuardar = async () => {
    if (!form.nombre || !form.prefijo) return;
    setSaving(true);
    try {
      const url = modal === 'nuevo' ? `${API}/series` : `${API}/series/${editando.id}`;
      const method = modal === 'nuevo' ? 'POST' : 'PUT';
      await apiFetch(url, { method, headers, body: JSON.stringify(form) });
      setModal(null);
      fetchSeries();
    } catch {} finally { setSaving(false); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Eliminar esta serie?')) return;
    await apiFetch(`${API}/series/${id}`, { method: 'DELETE', headers });
    fetchSeries();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Series de Facturacion</h1>
          <p className="text-slate-500 text-sm mt-0.5">{series.length} series configuradas</p>
        </div>
        <button onClick={openNuevo} className="px-4 py-2 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700">+ Nueva serie</button>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-slate-800">
              {['Nombre', 'Prefijo', 'Tipo', 'Contador', 'Por defecto', 'Estado', 'Acciones'].map(h => (
                <th key={h} className="text-left px-4 py-3 text-xs font-medium text-slate-500 uppercase tracking-wide">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="py-12 text-center text-slate-500">Cargando...</td></tr>
            ) : series.length === 0 ? (
              <tr><td colSpan={7} className="py-12 text-center text-slate-500">No hay series. Crea una nueva.</td></tr>
            ) : series.map(s => (
              <tr key={s.id} className="border-b border-slate-800/50 hover:bg-slate-800/30">
                <td className="px-4 py-3 text-sm font-medium text-white">{s.nombre}</td>
                <td className="px-4 py-3 text-sm font-mono text-blue-400">{s.prefijo}</td>
                <td className="px-4 py-3 text-sm text-slate-400">{TIPO_LABEL[s.tipo] || s.tipo}</td>
                <td className="px-4 py-3 text-sm text-slate-400 font-mono">{s.contador}</td>
                <td className="px-4 py-3">
                  {s.porDefecto && <span className="text-xs px-2 py-1 rounded-full bg-green-500/20 text-green-300">Por defecto</span>}
                </td>
                <td className="px-4 py-3">
                  <span className={`text-xs px-2 py-1 rounded-full ${s.activa ? 'bg-green-500/10 text-green-400' : 'bg-slate-700 text-slate-500'}`}>
                    {s.activa ? 'Activa' : 'Inactiva'}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex gap-1">
                    <button onClick={() => openEditar(s)} className="px-2 py-1 text-xs bg-slate-800 text-slate-400 border border-slate-700 rounded-lg hover:text-white">Editar</button>
                    <button onClick={() => handleDelete(s.id)} className="px-2 py-1 text-xs bg-red-500/10 text-red-400 border border-red-500/20 rounded-lg hover:bg-red-500/20">Eliminar</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setModal(null)} />
          <div className="relative bg-slate-900 border border-slate-700 rounded-2xl p-6 w-full max-w-md shadow-2xl space-y-4">
            <h3 className="text-lg font-semibold text-white">{modal === 'nuevo' ? 'Nueva serie' : 'Editar serie'}</h3>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Nombre</label>
              <input value={form.nombre} onChange={e => setForm(p => ({ ...p, nombre: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Prefijo</label>
                <input value={form.prefijo} onChange={e => setForm(p => ({ ...p, prefijo: e.target.value }))} placeholder="F, R, A..." className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Tipo</label>
                <select value={form.tipo} onChange={e => setForm(p => ({ ...p, tipo: e.target.value }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white">
                  {TIPOS.map(t => <option key={t} value={t}>{TIPO_LABEL[t]}</option>)}
                </select>
              </div>
            </div>
            {modal === 'editar' && (
              <div>
                <label className="block text-xs text-slate-500 mb-1">Contador actual</label>
                <input type="number" value={form.contador} onChange={e => setForm(p => ({ ...p, contador: parseInt(e.target.value) || 0 }))} className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white font-mono" />
              </div>
            )}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={form.porDefecto} onChange={e => setForm(p => ({ ...p, porDefecto: e.target.checked }))} className="rounded" />
              <span className="text-sm text-slate-300">Serie por defecto para este tipo</span>
            </label>
            <div className="flex gap-2 pt-1">
              <button onClick={() => setModal(null)} className="flex-1 px-4 py-2.5 text-sm text-slate-400 border border-slate-700 rounded-xl hover:border-slate-600">Cancelar</button>
              <button onClick={handleGuardar} disabled={saving} className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50">{saving ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
