import { useState, useEffect } from 'react';
import { Coins, Plus, RefreshCw, ArrowRightLeft, TrendingUp, X, ToggleLeft, ToggleRight } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

interface Divisa { id: string; codigo: string; nombre: string; simbolo: string; tasaCambio: number; activa: boolean; updatedAt: string; }

export default function DivisasPage() {
  const [divisas, setDivisas] = useState<Divisa[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showConvert, setShowConvert] = useState(false);
  const [form, setForm] = useState({ codigo: '', nombre: '', simbolo: '', tasaCambio: '1' });
  const [editId, setEditId] = useState<string | null>(null);
  const [editTasa, setEditTasa] = useState('');
  const [conv, setConv] = useState({ importe: '100', de: 'EUR', a: 'USD', resultado: '' });

  const cargar = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/divisas/all`, { headers: hdrs() });
      if (r.ok) setDivisas(await r.json());
    } catch { toast.error('Error al cargar'); }
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const crear = async () => {
    try {
      const r = await fetch(`${API}/divisas`, { method: 'POST', headers: hdrs(),
        body: JSON.stringify({ ...form, tasaCambio: parseFloat(form.tasaCambio) }) });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Divisa creada');
      setShowCreate(false); setForm({ codigo: '', nombre: '', simbolo: '', tasaCambio: '1' });
      cargar();
    } catch (e: any) { toast.error(e.message); }
  };

  const actualizarTasa = async (id: string) => {
    try {
      const r = await fetch(`${API}/divisas/${id}/tasa`, { method: 'PUT', headers: hdrs(),
        body: JSON.stringify({ tasaCambio: parseFloat(editTasa) }) });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Tasa actualizada');
      setEditId(null);
      cargar();
    } catch (e: any) { toast.error(e.message); }
  };

  const toggle = async (id: string) => {
    try {
      await fetch(`${API}/divisas/${id}/toggle`, { method: 'PUT', headers: hdrs() });
      cargar();
    } catch {}
  };

  const convertir = async () => {
    try {
      const r = await fetch(`${API}/divisas/convertir`, { method: 'POST', headers: hdrs(),
        body: JSON.stringify({ importe: parseFloat(conv.importe), deDivisa: conv.de, aDivisa: conv.a }) });
      if (!r.ok) throw new Error((await r.json()).error);
      const d = await r.json();
      const destino = divisas.find(dd => dd.codigo === conv.a);
      setConv(c => ({ ...c, resultado: `${d.importe} ${destino?.simbolo || conv.a} (tasa: ${d.tasa})` }));
    } catch (e: any) { toast.error(e.message); }
  };

  const seed = async () => {
    try {
      await fetch(`${API}/divisas/seed`, { method: 'POST', headers: hdrs() });
      toast.success('Divisas predeterminadas creadas');
      cargar();
    } catch {}
  };

  return (
    <div className="flex flex-col h-full p-6 gap-5 overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Coins className="w-6 h-6 text-yellow-400" />Divisas y tipos de cambio
          </h1>
          <p className="text-slate-400 text-sm mt-1">Gestión multimoneda para operaciones internacionales</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setShowConvert(true)} className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <ArrowRightLeft className="w-4 h-4" />Conversor
          </button>
          <button onClick={seed} className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <RefreshCw className="w-4 h-4" />Seed default
          </button>
          <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 px-4 py-2 bg-yellow-600 hover:bg-yellow-500 text-white rounded-lg text-sm">
            <Plus className="w-4 h-4" />Nueva divisa
          </button>
        </div>
      </div>

      {/* Currencies grid */}
      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-yellow-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : divisas.length === 0 ? (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-12 text-center">
          <Coins className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <p className="text-slate-400 mb-3">No hay divisas configuradas</p>
          <button onClick={seed} className="px-4 py-2 bg-yellow-600 hover:bg-yellow-500 text-white rounded-lg text-sm">
            Crear divisas predeterminadas (EUR, USD, GBP, CHF)
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {divisas.map(d => (
            <div key={d.id} className={`bg-slate-800 border rounded-xl p-5 ${d.activa ? 'border-slate-700' : 'border-red-900/30 opacity-60'}`}>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                  <span className="text-3xl">{d.simbolo}</span>
                  <div>
                    <div className="text-white font-bold">{d.codigo}</div>
                    <div className="text-slate-400 text-xs">{d.nombre}</div>
                  </div>
                </div>
                <button onClick={() => toggle(d.id)} className="text-slate-500 hover:text-white">
                  {d.activa ? <ToggleRight className="w-6 h-6 text-green-400" /> : <ToggleLeft className="w-6 h-6" />}
                </button>
              </div>
              <div className="flex items-center justify-between">
                {editId === d.id ? (
                  <div className="flex items-center gap-2">
                    <input type="number" step="0.0001" value={editTasa} onChange={e => setEditTasa(e.target.value)}
                      className="w-24 bg-slate-900 border border-slate-600 rounded px-2 py-1 text-white text-sm" autoFocus />
                    <button onClick={() => actualizarTasa(d.id)} className="text-green-400 text-xs hover:underline">OK</button>
                    <button onClick={() => setEditId(null)} className="text-slate-500 text-xs hover:underline">X</button>
                  </div>
                ) : (
                  <div className="cursor-pointer" onClick={() => { setEditId(d.id); setEditTasa(String(d.tasaCambio)); }}>
                    <span className="text-xs text-slate-500">1 EUR =</span>
                    <span className="text-lg font-bold text-yellow-400 ml-1">{d.tasaCambio}</span>
                    <span className="text-xs text-slate-500 ml-1">{d.codigo}</span>
                  </div>
                )}
                <div className="text-[10px] text-slate-600">
                  {new Date(d.updatedAt).toLocaleDateString('es-ES')}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowCreate(false)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-white">Nueva divisa</h3>
              <button onClick={() => setShowCreate(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input value={form.codigo} onChange={e => setForm(f => ({ ...f, codigo: e.target.value.toUpperCase() }))}
                  placeholder="Código (USD)" maxLength={3} className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
                <input value={form.simbolo} onChange={e => setForm(f => ({ ...f, simbolo: e.target.value }))}
                  placeholder="Símbolo ($)" className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
                placeholder="Nombre completo" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Tasa de cambio (1 EUR = ?)</label>
                <input type="number" step="0.0001" value={form.tasaCambio} onChange={e => setForm(f => ({ ...f, tasaCambio: e.target.value }))}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              </div>
              <button onClick={crear} className="w-full py-2.5 bg-yellow-600 hover:bg-yellow-500 text-white font-medium rounded-lg text-sm">
                Crear divisa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Converter modal */}
      {showConvert && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowConvert(false)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-bold text-white flex items-center gap-2"><ArrowRightLeft className="w-5 h-5 text-yellow-400" />Conversor</h3>
              <button onClick={() => setShowConvert(false)} className="text-slate-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3">
              <input type="number" value={conv.importe} onChange={e => setConv(c => ({ ...c, importe: e.target.value, resultado: '' }))}
                placeholder="Importe" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
              <div className="grid grid-cols-2 gap-3">
                <select value={conv.de} onChange={e => setConv(c => ({ ...c, de: e.target.value, resultado: '' }))}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                  {divisas.filter(d => d.activa).map(d => <option key={d.codigo} value={d.codigo}>{d.codigo} ({d.simbolo})</option>)}
                </select>
                <select value={conv.a} onChange={e => setConv(c => ({ ...c, a: e.target.value, resultado: '' }))}
                  className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
                  {divisas.filter(d => d.activa).map(d => <option key={d.codigo} value={d.codigo}>{d.codigo} ({d.simbolo})</option>)}
                </select>
              </div>
              <button onClick={convertir} className="w-full py-2.5 bg-yellow-600 hover:bg-yellow-500 text-white font-medium rounded-lg text-sm">
                Convertir
              </button>
              {conv.resultado && (
                <div className="bg-slate-900 rounded-lg p-4 text-center">
                  <div className="text-2xl font-bold text-yellow-400">{conv.resultado}</div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
