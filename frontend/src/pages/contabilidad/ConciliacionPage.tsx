import { useState, useEffect, useRef } from 'react';
import { Landmark, Upload, Zap, CheckCircle2, XCircle, ArrowUpRight, ArrowDownRight, Link2, Unlink, Search, RefreshCw, ChevronDown, FileText, Building2, Calendar, Filter, Download, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';

interface CuentaBancaria { id: string; nombre: string; iban?: string; saldoActual: number; }
interface Movimiento {
  id: string; fecha: string; concepto: string; importe: number; referencia?: string;
  conciliado: boolean; facturaId?: string; facturaCompraId?: string; cobroId?: string; pagoId?: string;
}
interface Resumen { pendientes: number; conciliados: number; total: number; porcentaje: number; importePendiente: number; cuenta: CuentaBancaria; }
interface Sugerencia { tipo: string; facturas: any[]; pagos: any[]; }

type FiltroEstado = 'pendientes' | 'conciliados' | 'todos';
type FiltroTipo = 'todos' | 'ingresos' | 'gastos';

export default function ConciliacionPage() {
  const [cuentas, setCuentas] = useState<CuentaBancaria[]>([]);
  const [cuentaId, setCuentaId] = useState('');
  const [resumen, setResumen] = useState<Resumen | null>(null);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [movConciliados, setMovConciliados] = useState<Movimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoLoading, setAutoLoading] = useState(false);
  const [sugerencias, setSugerencias] = useState<Record<string, Sugerencia>>({});
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('pendientes');
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>('todos');
  const [busqueda, setBusqueda] = useState('');
  const [showImportModal, setShowImportModal] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [seleccionados, setSeleccionados] = useState<Set<string>>(new Set());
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

  const detectFormat = (filename: string, content: string): string => {
    const ext = filename.toLowerCase().split('.').pop() || '';
    if (ext === 'n43' || ext === 'q43' || ext === 'aeb') return 'norma43';
    if (ext === 'ofx' || ext === 'qfx') return 'ofx';
    if (ext === 'csv' || ext === 'txt') {
      if (content.substring(0, 2) === '11' && /^\d{2}/.test(content)) return 'norma43';
      if (content.includes('<OFX>') || content.includes('<ofx>')) return 'ofx';
      return 'csv';
    }
    if (content.includes('<OFX>') || content.includes('<ofx>')) return 'ofx';
    if (/^11\d{4}/.test(content.trim())) return 'norma43';
    return 'csv';
  };

  const importarFichero = async (file: File) => {
    const text = await file.text();
    const formato = detectFormat(file.name, text);

    if (formato === 'csv') {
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
        setImportResult({ ...d, formato: 'CSV' });
        setShowImportModal(true);
        cargar();
      } catch (e: any) { toast.error(e.message); }
    } else {
      try {
        const r = await fetch(`${API}/banco/conciliacion/importar-fichero/${cuentaId}`, {
          method: 'POST', headers: hdrs(), body: JSON.stringify({ contenido: text, formato }),
        });
        if (!r.ok) throw new Error((await r.json()).error);
        const d = await r.json();
        setImportResult(d);
        setShowImportModal(true);
        cargar();
      } catch (e: any) { toast.error(e.message); }
    }
  };

  const autoConciliar = async () => {
    setAutoLoading(true);
    try {
      const r = await fetch(`${API}/banco/conciliacion/auto/${cuentaId}`, { method: 'POST', headers: hdrs() });
      if (!r.ok) throw new Error((await r.json()).error);
      const d = await r.json();
      toast.success(`${d.conciliados} movimientos conciliados automáticamente`);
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

  const toggleSelect = (id: string) => {
    setSeleccionados(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  };

  const conciliarSeleccion = async () => {
    let ok = 0;
    for (const id of seleccionados) {
      try {
        const r = await fetch(`${API}/banco/conciliacion/${id}/conciliar`, { method: 'PUT', headers: hdrs(), body: JSON.stringify({}) });
        if (r.ok) ok++;
      } catch {}
    }
    toast.success(`${ok} movimientos conciliados`);
    setSeleccionados(new Set());
    cargar();
  };

  const movsFiltrados = movimientos.filter(m => {
    if (filtroTipo === 'ingresos' && m.importe < 0) return false;
    if (filtroTipo === 'gastos' && m.importe >= 0) return false;
    if (busqueda) {
      const q = busqueda.toLowerCase();
      return m.concepto.toLowerCase().includes(q) || (m.referencia || '').toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="flex flex-col h-full p-6 gap-5 overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <Landmark className="w-6 h-6 text-violet-400" />Conciliación bancaria
          </h1>
          <p className="text-slate-400 text-sm mt-1">Importa extractos bancarios (Norma 43, OFX, CSV) y concilia automáticamente</p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          <select value={cuentaId} onChange={e => setCuentaId(e.target.value)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
            {cuentas.map(c => <option key={c.id} value={c.id}>{c.nombre} {c.iban ? `(${c.iban.slice(-8)})` : ''}</option>)}
          </select>
          <input ref={fileRef} type="file" accept=".csv,.n43,.q43,.aeb,.ofx,.qfx,.txt" className="hidden"
            onChange={e => { if (e.target.files?.[0]) importarFichero(e.target.files[0]); e.target.value = ''; }} />
          <button onClick={() => fileRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <Upload className="w-4 h-4" />Importar extracto
          </button>
          <button onClick={autoConciliar} disabled={autoLoading}
            className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm disabled:opacity-50">
            <Zap className={'w-4 h-4 ' + (autoLoading ? 'animate-pulse' : '')} />Auto-conciliar
          </button>
        </div>
      </div>

      {/* Supported formats banner */}
      <div className="flex items-center gap-4 bg-slate-800/60 border border-slate-700/50 rounded-xl px-4 py-3 text-xs text-slate-400">
        <FileText className="w-4 h-4 text-violet-400 shrink-0" />
        <span><strong className="text-slate-300">Formatos soportados:</strong>{' '}
          <span className="text-violet-400">Norma 43 (AEB)</span> — estándar bancario español{' | '}
          <span className="text-blue-400">OFX/QFX</span> — estándar internacional{' | '}
          <span className="text-green-400">CSV</span> — Fecha;Concepto;Importe;Referencia
        </span>
      </div>

      {/* KPIs */}
      {resumen && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-slate-800 border border-violet-500/20 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2 flex items-center gap-1"><Building2 className="w-3 h-3" />Saldo cuenta</div>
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
          <div className="bg-slate-800 border border-slate-600/30 rounded-xl p-5">
            <div className="text-xs text-slate-500 mb-2">Total movimientos</div>
            <div className="text-2xl font-bold text-slate-300">{resumen.total}</div>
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
            <div className="bg-gradient-to-r from-violet-500 to-green-500 rounded-full h-3 transition-all duration-500" style={{ width: `${resumen.porcentaje}%` }} />
          </div>
        </div>
      )}

      {/* Filters bar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex bg-slate-800 border border-slate-700 rounded-lg overflow-hidden text-sm">
          {(['pendientes', 'conciliados', 'todos'] as FiltroEstado[]).map(f => (
            <button key={f} onClick={() => setFiltroEstado(f)}
              className={`px-4 py-2 capitalize transition ${filtroEstado === f ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}`}>
              {f}
            </button>
          ))}
        </div>
        <div className="flex bg-slate-800 border border-slate-700 rounded-lg overflow-hidden text-sm">
          {(['todos', 'ingresos', 'gastos'] as FiltroTipo[]).map(f => (
            <button key={f} onClick={() => setFiltroTipo(f)}
              className={`px-3 py-2 capitalize transition ${filtroTipo === f ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'}`}>
              {f === 'ingresos' && <ArrowUpRight className="w-3 h-3 inline mr-1" />}
              {f === 'gastos' && <ArrowDownRight className="w-3 h-3 inline mr-1" />}
              {f}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input type="text" placeholder="Buscar por concepto o referencia..." value={busqueda} onChange={e => setBusqueda(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white text-sm placeholder-slate-500" />
        </div>
        {seleccionados.size > 0 && (
          <button onClick={conciliarSeleccion}
            className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg text-sm">
            <CheckCircle2 className="w-4 h-4" />Conciliar {seleccionados.size} seleccionados
          </button>
        )}
      </div>

      {/* Movements table */}
      {loading ? (
        <div className="flex items-center justify-center h-40">
          <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-700 flex items-center justify-between">
            <h3 className="text-white font-semibold text-sm">
              {filtroEstado === 'pendientes' ? 'Movimientos pendientes' : filtroEstado === 'conciliados' ? 'Movimientos conciliados' : 'Todos los movimientos'}
              <span className="text-slate-500 font-normal ml-2">({movsFiltrados.length})</span>
            </h3>
            <button onClick={cargar} className="text-slate-400 hover:text-white"><RefreshCw className="w-4 h-4" /></button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-700 bg-slate-700/30">
                  {filtroEstado === 'pendientes' && <th className="px-4 py-3 w-10"><input type="checkbox" className="accent-violet-500" onChange={e => {
                    if (e.target.checked) setSeleccionados(new Set(movsFiltrados.map(m => m.id)));
                    else setSeleccionados(new Set());
                  }} /></th>}
                  {['Fecha', 'Concepto', 'Referencia', 'Importe', 'Estado', 'Acciones'].map(h => (
                    <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {movsFiltrados.map(m => (
                  <>
                    <tr key={m.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                      {filtroEstado === 'pendientes' && (
                        <td className="px-4 py-3"><input type="checkbox" checked={seleccionados.has(m.id)} onChange={() => toggleSelect(m.id)} className="accent-violet-500" /></td>
                      )}
                      <td className="px-4 py-3 text-slate-400 whitespace-nowrap">{fmtDate(m.fecha)}</td>
                      <td className="px-4 py-3 text-white max-w-xs truncate" title={m.concepto}>{m.concepto}</td>
                      <td className="px-4 py-3 text-slate-500 font-mono text-xs">{m.referencia || '-'}</td>
                      <td className={`px-4 py-3 font-semibold whitespace-nowrap ${m.importe >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                        <span className="flex items-center gap-1">
                          {m.importe >= 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                          {fmt(m.importe)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {m.conciliado ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-green-500/10 text-green-400 border border-green-500/20">
                            <CheckCircle2 className="w-3 h-3" />Conciliado
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-amber-500/10 text-amber-400 border border-amber-500/20">
                            <XCircle className="w-3 h-3" />Pendiente
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1">
                          {!m.conciliado ? (
                            <>
                              <button onClick={() => verSugerencias(m.id)}
                                className="p-1.5 bg-violet-600/20 text-violet-400 rounded hover:bg-violet-600/30" title="Sugerencias">
                                <Search className="w-3.5 h-3.5" />
                              </button>
                              <button onClick={() => conciliar(m.id, {})}
                                className="p-1.5 bg-green-600/20 text-green-400 rounded hover:bg-green-600/30" title="Conciliar sin enlace">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <button onClick={() => desconciliar(m.id)}
                              className="p-1.5 bg-red-600/20 text-red-400 rounded hover:bg-red-600/30" title="Desconciliar">
                              <Unlink className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    {sugerencias[m.id] && (
                      <tr key={m.id + '-sug'} className="bg-slate-900/60">
                        <td colSpan={filtroEstado === 'pendientes' ? 7 : 6} className="px-6 py-3">
                          <div className="text-xs text-violet-400 font-semibold mb-2">Sugerencias de conciliación</div>
                          {sugerencias[m.id].facturas.length === 0 && sugerencias[m.id].pagos.length === 0 ? (
                            <p className="text-xs text-slate-500">No se encontraron coincidencias por importe/fecha</p>
                          ) : (
                            <div className="space-y-1">
                              {sugerencias[m.id].facturas.map((f: any) => (
                                <div key={f.id} className="flex items-center justify-between bg-slate-800 rounded px-3 py-2">
                                  <div className="flex items-center gap-3">
                                    <span className="text-xs text-slate-500">Factura</span>
                                    <span className="text-white text-xs font-medium">{f.numero}</span>
                                    <span className="text-slate-500 text-xs">{f.cliente?.nombre}</span>
                                    <span className="text-slate-600 text-xs">{fmtDate(f.fecha)}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-green-400 text-xs font-medium">{fmt(f.total)}</span>
                                    <button onClick={() => conciliar(m.id, { facturaId: f.id })}
                                      className="p-1.5 bg-green-600/20 text-green-400 rounded hover:bg-green-600/30 flex items-center gap-1">
                                      <Link2 className="w-3 h-3" /><span className="text-xs">Enlazar</span>
                                    </button>
                                  </div>
                                </div>
                              ))}
                              {sugerencias[m.id].pagos.map((p: any) => (
                                <div key={p.id} className="flex items-center justify-between bg-slate-800 rounded px-3 py-2">
                                  <div className="flex items-center gap-3">
                                    <span className="text-xs text-slate-500">Factura compra</span>
                                    <span className="text-white text-xs font-medium">{p.numero}</span>
                                    <span className="text-slate-500 text-xs">{p.proveedor?.nombre}</span>
                                    <span className="text-slate-600 text-xs">{fmtDate(p.fecha)}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-red-400 text-xs font-medium">{fmt(p.total)}</span>
                                    <button onClick={() => conciliar(m.id, { facturaCompraId: p.id })}
                                      className="p-1.5 bg-green-600/20 text-green-400 rounded hover:bg-green-600/30 flex items-center gap-1">
                                      <Link2 className="w-3 h-3" /><span className="text-xs">Enlazar</span>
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
                {!movsFiltrados.length && (
                  <tr><td colSpan={filtroEstado === 'pendientes' ? 7 : 6} className="px-4 py-12 text-center text-slate-500">
                    {busqueda ? 'No se encontraron movimientos con esa búsqueda' :
                     filtroEstado === 'pendientes' && resumen?.pendientes === 0 ? '¡Todos los movimientos conciliados!' :
                     'No hay movimientos. Importa un extracto bancario.'}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Format help */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-800/50 border border-violet-500/20 rounded-xl p-4">
          <h4 className="text-violet-400 text-sm font-semibold mb-2 flex items-center gap-2"><FileText className="w-4 h-4" />Norma 43 (AEB)</h4>
          <p className="text-xs text-slate-500">Estándar bancario español. Descargable desde la banca online de cualquier banco español. Extensiones: .n43, .q43, .aeb</p>
        </div>
        <div className="bg-slate-800/50 border border-blue-500/20 rounded-xl p-4">
          <h4 className="text-blue-400 text-sm font-semibold mb-2 flex items-center gap-2"><FileText className="w-4 h-4" />OFX / QFX</h4>
          <p className="text-xs text-slate-500">Open Financial Exchange. Estándar internacional usado por la mayoría de bancos del mundo. Extensiones: .ofx, .qfx</p>
        </div>
        <div className="bg-slate-800/50 border border-green-500/20 rounded-xl p-4">
          <h4 className="text-green-400 text-sm font-semibold mb-2 flex items-center gap-2"><FileText className="w-4 h-4" />CSV</h4>
          <p className="text-xs text-slate-500">Formato libre. Separador: punto y coma. Columnas: Fecha;Concepto;Importe;Referencia. Primera fila = cabecera.</p>
        </div>
      </div>

      {/* Import result modal */}
      {showImportModal && importResult && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50" onClick={() => setShowImportModal(false)}>
          <div className="bg-slate-800 border border-slate-700 rounded-2xl p-6 w-full max-w-md shadow-2xl" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-green-400" />Importación completada
            </h3>
            <div className="space-y-3 text-sm">
              <div className="flex justify-between py-2 border-b border-slate-700">
                <span className="text-slate-400">Formato</span>
                <span className="text-white font-medium">{importResult.formato?.toUpperCase()}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-700">
                <span className="text-slate-400">Movimientos importados</span>
                <span className="text-green-400 font-medium">{importResult.importados}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-slate-700">
                <span className="text-slate-400">Duplicados ignorados</span>
                <span className="text-slate-500">{importResult.duplicados}</span>
              </div>
              {importResult.cuentaDetectada && (
                <div className="flex justify-between py-2 border-b border-slate-700">
                  <span className="text-slate-400">Cuenta detectada</span>
                  <span className="text-white font-mono text-xs">{importResult.cuentaDetectada}</span>
                </div>
              )}
              {importResult.periodo && (
                <div className="flex justify-between py-2 border-b border-slate-700">
                  <span className="text-slate-400">Periodo</span>
                  <span className="text-white">{importResult.periodo}</span>
                </div>
              )}
              {importResult.saldoFinal !== undefined && (
                <div className="flex justify-between py-2 border-b border-slate-700">
                  <span className="text-slate-400">Saldo final extracto</span>
                  <span className="text-blue-400 font-medium">{fmt(importResult.saldoFinal)}</span>
                </div>
              )}
            </div>
            <button onClick={() => setShowImportModal(false)}
              className="mt-6 w-full py-2.5 bg-violet-600 hover:bg-violet-500 text-white rounded-lg text-sm font-medium">
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
