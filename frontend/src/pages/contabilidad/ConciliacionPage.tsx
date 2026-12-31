import { useState, useEffect, useRef } from 'react';
import { Landmark, Upload, Zap, CheckCircle2, XCircle, ArrowUpRight, ArrowDownRight, Link2, Unlink, Search, RefreshCw, ChevronDown } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);

interface CuentaBancaria { id: string; nombre: string; iban?: string; saldoActual: number; }
interface Movimiento {
  id: string; fecha: string; concepto: string; importe: number; referencia?: string;
  conciliado: boolean; facturaId?: string; facturaCompraId?: string; cobroId?: string; pagoId?: string;
}
interface Resumen { pendientes: number; conciliados: number; total: number; porcentaje: number; importePendiente: number; cuenta: CuentaBancaria; }
interface Sugerencia { tipo: string; facturas: any[]; pagos: any[]; }

export default function ConciliacionPage() {
  const [cuentas, setCuentas] = useState<CuentaBancaria[]>([]);
  const [cuentaId, setCuentaId] = useState('');
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoLoading, setAutoLoading] = useState(false);
  const [sugerencias, setSugerencias] = useState<Record<string, Sugerencia>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch(`${API}/banco/cuentas`, { headers: hdrs() })
      .then(r => r.json())
      .then(d => { const arr = Array.isArray(d) ? d : d.cuentas || []; setCuentas(arr); if (arr.length) setCuentaId(arr[0].id); })
      .catch(() => {});
  }, []);

  const cargar = async () => {
    if (!cuentaId) return;
    setLoading(true);
    try {
      const [rRes, mRes] = await Promise.all([
        fetch(`${API}/banco/conciliacion/resumen/${cuentaId}`, { headers: hdrs() }),
        fetch(`${API}/banco/conciliacion/pendientes/${cuentaId}`, { headers: hdrs() }),
      ]);
      if (rRes.ok) setResumen(await rRes.json());
      if (mRes.ok) { const d = await mRes.json(); setMovimientos(d.movimientos || []); }
    } catch { toast.error('Error al cargar'); }
    setLoading(false);
  };

  useEffect(() => { cargar(); }, [cuentaId]);

  const importarCSV = async (file: File) => {
    const text = await file.text();
    const lines = text.split('\n').filter(l => l.trim());
    if (lines.length < 2) { toast.error('CSV vacío'); return; }

    const movimientos = lines.slice(1).map(line => {
      const cols = line.split(';').map(c => c.replace(/"/g, '').trim());
      return { fecha: cols[0], concepto: cols[1] || '', importe: parseFloat(cols[2]?.replace(',', '.') || '0'), referencia: cols[3] || '' };
    }).filter(m => m.fecha && !isNaN(m.importe));

    try {
      const r = await fetch(`${API}/banco/conciliacion/importar/${cuentaId}`, {
        method: 'POST', headers: hdrs(), body: JSON.stringify({ movimientos }),
      });
      if (!r.ok) throw new Error((await r.json()).error);
      const d = await r.json();
      toast.success(`${d.importados} movimientos importados, ${d.duplicados} duplicados`);
      cargar();
    } catch (e: any) { toast.error(e.message); }
  };

  const autoConciliar = async () => {
    setAutoLoading(true);
    try {
      const r = await fetch(`${API}/banco/conciliacion/auto/${cuentaId}`, { method: 'POST', headers: hdrs() });
      if (!r.ok) throw new Error((await r.json()).error);
      const d = await r.json();
      toast.success(`${d.conciliados} movimientos conciliados automáticamente, ${d.restantes} pendientes`);
      cargar();
    } catch (e: any) { toast.error(e.message); }
    setAutoLoading(false);
  };

  const verSugerencias = async (movId: string) => {
    if (sugerencias[movId]) { setSugerencias(s => { const n = { ...s }; delete n[movId]; return n; }); return; }
    try {
      const r = await fetch(`${API}/banco/conciliacion/${movId}/sugerencias`, { headers: hdrs() });
      if (r.ok) { const data = await r.json(); setSugerencias(s => ({ ...s, [movId]: data })); }
    } catch {}
  };

  const conciliar = async (movId: string, data: any) => {
    try {
      const r = await fetch(`${API}/banco/conciliacion/${movId}/conciliar`, { method: 'PUT', headers: hdrs(), body: JSON.stringify(data) });
      if (!r.ok) throw new Error((await r.json()).error);
      toast.success('Conciliado');
      setSugerencias(s => { const n = { ...s }; delete n[movId]; return n; });
      cargar();
    } catch (e: any) { toast.error(e.message); }
  };

  const desconciliar = async (movId: string) => {
    try {
      await fetch(`${API}/banco/conciliacion/${movId}/desconciliar`, { method: 'PUT', headers: hdrs() });
      toast.success('Desconciliado');
      cargar();
    } catch {}
  };

  return (
    <div className="flex flex-col h-full p-6 gap-5 overflow-y-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Landmark className="w-6 h-6 text-violet-400" />Conciliación bancaria
          </h1>
          <p className="text-slate-400 text-sm mt-1">Importa y concilia movimientos bancarios con facturas y cobros/pagos</p>
        </div>
        <div className="flex items-center gap-3">
          <select value={cuentaId} onChange={e => setCuentaId(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
            {cuentas.map(c => <option key={c.id} value={c.id}>{c.nombre} {c.iban ? `(${c.iban.slice(-8)})` : ''}</option>)}
          </select>
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={e => { if (e.target.files?.[0]) importarCSV(e.target.files[0]); }} />
          <button onClick={() => fileRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <Upload className="w-4 h-4" />Importar CSV
          </button>
          <button onClick={autoConciliar} disabled={autoLoading}
            className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm">
            <Zap className={'w-4 h-4 ' + (autoLoading ? 'animate-pulse' : '')} />Auto-conciliar
          </button>
        </div>
      </div>

      {/* KPIs */}
      {resumen && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-800 border border-violet-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Saldo cuenta</div>
            <div className={`text-2xl font-bold ${(resumen.cuenta?.saldoActual || 0) >= 0 ? 'text-blue-400' : 'text-red-400'}`}>
              {fmt(resumen.cuenta?.saldoActual || 0)}
            </div>
          </div>
          <div className="bg-slate-800 border border-green-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Conciliados</div>
            <div className="text-2xl font-bold text-green-400">{resumen.conciliados}</div>
            <div className="text-xs text-slate-500 mt-1">{resumen.porcentaje}% del total</div>
          </div>
          <div className="bg-slate-800 border border-amber-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Pendientes</div>
            <div className="text-2xl font-bold text-amber-400">{resumen.pendientes}</div>
          </div>
          <div className="bg-slate-800 border border-red-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Importe pendiente</div>
            <div className="text-2xl font-bold text-red-400">{fmt(resumen.importePendiente)}</div>
          </div>
        </div>
      )}

      {/* Progress bar */}
      {resumen && resumen.total > 0 && (
        <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
          <div className="flex justify-between text-sm mb-2">
            <span className="text-slate-400">Progreso de conciliación</span>
            <span className="text-white font-medium">{resumen.porcentaje}%</span>
          </div>
          <div className="w-full bg-slate-700 rounded-full h-3">
            <div className="bg-gradient-to-r from-violet-500 to-green-500 rounded-full h-3 transition-all" style={{ width: `${resumen.porcentaje}%` }} />
          </div>
        </div>
      )}

      {/* Movements table */}
      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
            <h3 className="text-white font-semibold text-sm">Movimientos pendientes de conciliar</h3>
            <button onClick={cargar} className="text-slate-400 hover:text-white"><RefreshCw className="w-4 h-4" /></button>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-700/30">
                {['Fecha', 'Concepto', 'Referencia', 'Importe', 'Acciones'].map(h => (
                  <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {movimientos.map(m => (
                <>
                  <tr key={m.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                    <td className="px-4 py-3 text-slate-400">{new Date(m.fecha).toLocaleDateString('es-ES')}</td>
                    <td className="px-4 py-3 text-white max-w-xs truncate">{m.concepto}</td>
                    <td className="px-4 py-3 text-slate-500 font-mono text-xs">{m.referencia || '-'}</td>
                    <td className={`px-4 py-3 font-semibold ${m.importe >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                      <span className="flex items-center gap-1">
                        {m.importe >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                        {fmt(m.importe)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1">
                        <button onClick={() => verSugerencias(m.id)}
                          className="p-1.5 bg-violet-600/20 text-violet-400 rounded hover:bg-violet-600/30" title="Sugerencias">
                          <Search className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => conciliar(m.id, {})}
                          className="p-1.5 bg-green-600/20 text-green-400 rounded hover:bg-green-600/30" title="Conciliar sin enlace">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {sugerencias[m.id] && (
                    <tr key={m.id + '-sug'} className="bg-slate-900/60">
                      <td colSpan={5} className="px-6 py-3">
                        <div className="text-xs text-violet-400 font-semibold mb-2">Sugerencias de conciliación</div>
                        {sugerencias[m.id].facturas.length === 0 && sugerencias[m.id].pagos.length === 0 ? (
                          <p className="text-xs text-slate-500">No se encontraron coincidencias</p>
                        ) : (
                          <div className="space-y-1">
                            {sugerencias[m.id].facturas.map((f: any) => (
                              <div key={f.id} className="flex items-center justify-between bg-slate-800 rounded px-3 py-2">
                                <div>
                                  <span className="text-white text-xs font-medium">{f.numero}</span>
                                  <span className="text-slate-500 text-xs ml-2">{f.cliente?.nombre}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-green-400 text-xs font-medium">{fmt(f.total)}</span>
                                  <button onClick={() => conciliar(m.id, { facturaId: f.id })}
                                    className="p-1 bg-green-600/20 text-green-400 rounded hover:bg-green-600/30">
                                    <Link2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                            {sugerencias[m.id].pagos.map((p: any) => (
                              <div key={p.id} className="flex items-center justify-between bg-slate-800 rounded px-3 py-2">
                                <div>
                                  <span className="text-white text-xs font-medium">{p.numero}</span>
                                  <span className="text-slate-500 text-xs ml-2">{p.proveedor?.nombre}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="text-red-400 text-xs font-medium">{fmt(p.total)}</span>
                                  <button onClick={() => conciliar(m.id, { facturaCompraId: p.id })}
                                    className="p-1 bg-green-600/20 text-green-400 rounded hover:bg-green-600/30">
                                    <Link2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  )}
                </>
              ))}
              {!movimientos.length && (
                <tr><td colSpan={5} className="px-4 py-12 text-center text-slate-500">
                  {resumen?.pendientes === 0 ? 'Todos los movimientos conciliados' : 'No hay movimientos. Importa un extracto CSV.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* CSV format help */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4 text-xs text-slate-500">
        <strong className="text-slate-400">Formato CSV:</strong> Fecha;Concepto;Importe;Referencia (separador: punto y coma, decimal: coma). Primera fila = cabecera.
      </div>
    </div>
  );
}
