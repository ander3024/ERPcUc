import { useState, useEffect, useCallback } from 'react';
import { FileText, Calculator, Download, RefreshCw, Loader2, ChevronDown, ChevronRight, Euro, TrendingUp, TrendingDown, Minus, BookOpen } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmtNum = (n: number) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

interface ModeloFiscal {
  id: string;
  tipo: string;
  ejercicio: number;
  periodo: string;
  baseImponibleRepercutido: number;
  cuotaRepercutida: number;
  baseImponibleSoportado: number;
  cuotaSoportada: number;
  resultado: number;
  datosJson: any;
  presentado: boolean;
  fechaPresentacion?: string;
}

interface LibroIVA {
  ejercicio: number;
  trimestre: number | string;
  repercutido: { registros: any[]; totalBase: number; totalIva: number; total: number };
  soportado: { registros: any[]; totalBase: number; totalIva: number; total: number };
  liquidacion: number;
}

type Tab = 'modelos' | 'libro';

export default function ModelosFiscalesPage() {
  const currentYear = new Date().getFullYear();
  const [tab, setTab] = useState<Tab>('modelos');
  const [ejercicio, setEjercicio] = useState(currentYear);
  const [modelos, setModelos] = useState<ModeloFiscal[]>([]);
  const [loading, setLoading] = useState(true);
  const [calculating, setCalculating] = useState<string | null>(null);
  const [libroTrimestre, setLibroTrimestre] = useState(0);
  const [libro, setLibro] = useState<LibroIVA | null>(null);
  const [libroLoading, setLibroLoading] = useState(false);
  const [expandedLibro, setExpandedLibro] = useState<'rep' | 'sop' | null>(null);

  const fetchModelos = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(API + `/contabilidad/modelos-fiscales?ejercicio=${ejercicio}`, { headers: hdrs() });
      setModelos(await r.json());
    } catch {} finally { setLoading(false); }
  }, [ejercicio]);

  const fetchLibro = useCallback(async () => {
    setLibroLoading(true);
    try {
      const r = await fetch(API + `/contabilidad/libro-iva?ejercicio=${ejercicio}&trimestre=${libroTrimestre}`, { headers: hdrs() });
      setLibro(await r.json());
    } catch {} finally { setLibroLoading(false); }
  }, [ejercicio, libroTrimestre]);

  useEffect(() => { fetchModelos(); }, [fetchModelos]);
  useEffect(() => { if (tab === 'libro') fetchLibro(); }, [tab, fetchLibro]);

  const calcular303 = async (trimestre: number) => {
    setCalculating(`303-${trimestre}`);
    try {
      const r = await fetch(API + '/contabilidad/modelos-fiscales/calcular-303', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ ejercicio, trimestre }),
      });
      if (!r.ok) throw new Error('Error al calcular');
      toast.success(`Modelo 303 ${trimestre}T calculado`);
      fetchModelos();
    } catch (e: any) { toast.error(e.message); }
    finally { setCalculating(null); }
  };

  const calcular390 = async () => {
    setCalculating('390');
    try {
      const r = await fetch(API + '/contabilidad/modelos-fiscales/calcular-390', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ ejercicio }),
      });
      if (!r.ok) throw new Error('Error al calcular');
      toast.success('Modelo 390 calculado');
      fetchModelos();
    } catch (e: any) { toast.error(e.message); }
    finally { setCalculating(null); }
  };

  const calcularTodos = async () => {
    setCalculating('todos');
    try {
      for (let t = 1; t <= 4; t++) {
        await fetch(API + '/contabilidad/modelos-fiscales/calcular-303', {
          method: 'POST', headers: hdrs(),
          body: JSON.stringify({ ejercicio, trimestre: t }),
        });
      }
      await fetch(API + '/contabilidad/modelos-fiscales/calcular-390', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ ejercicio }),
      });
      toast.success('Todos los modelos calculados');
      fetchModelos();
    } catch (e: any) { toast.error(e.message); }
    finally { setCalculating(null); }
  };

  const exportCSV = () => {
    if (!libro) return;
    const section = (title: string, regs: any[]) => {
      let csv = `\n${title}\nFecha,Numero,Tercero,CIF,Base,Tipo IVA,Cuota IVA,Total\n`;
      csv += regs.map(r =>
        [new Date(r.fecha).toLocaleDateString('es-ES'), r.numero, `"${r.tercero}"`, r.cif,
         fmtNum(r.base), r.tipoIva + '%', fmtNum(r.cuotaIva), fmtNum(r.total)].join(',')
      ).join('\n');
      return csv;
    };
    const csv = `Libro IVA - Ejercicio ${ejercicio} - ${libroTrimestre ? libroTrimestre + 'T' : 'Anual'}`
      + section('IVA REPERCUTIDO (Ventas)', libro.repercutido.registros)
      + section('\nIVA SOPORTADO (Compras)', libro.soportado.registros);
    const blob = new Blob([csv], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `libro_iva_${ejercicio}_${libroTrimestre || 'anual'}.csv`;
    a.click();
  };

  const m303 = modelos.filter(m => m.tipo === '303').sort((a, b) => a.periodo.localeCompare(b.periodo));
  const m390 = modelos.find(m => m.tipo === '390');
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">Modelos Fiscales</h1>
          <p className="text-sm text-slate-500 mt-1">Modelo 303 (IVA trimestral), 390 (resumen anual) y Libro IVA</p>
        </div>
        <div className="flex items-center gap-3">
          <select value={ejercicio} onChange={e => setEjercicio(Number(e.target.value))}
            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-700 dark:text-slate-300">
            {years.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        {([['modelos', 'Modelos 303/390'], ['libro', 'Libro IVA']] as const).map(([key, label]) => (
          <button key={key} onClick={() => setTab(key as Tab)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === key ? 'border-blue-500 text-blue-500' : 'border-transparent text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
            }`}>{label}</button>
        ))}
      </div>

      {tab === 'modelos' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <FileText size={20} className="text-blue-400" /> Modelo 303 — IVA Trimestral
            </h2>
            <button onClick={calcularTodos} disabled={!!calculating}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors">
              {calculating === 'todos' ? <Loader2 size={14} className="animate-spin" /> : <Calculator size={14} />}
              Calcular todo {ejercicio}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map(t => {
              const m = m303.find(m => m.periodo === `${t}T`);
              const meses = ['Ene-Mar', 'Abr-Jun', 'Jul-Sep', 'Oct-Dic'];
              return (
                <div key={t} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-white">{t}T — {meses[t - 1]}</h3>
                      {m && <span className="text-xs text-slate-500">Calculado</span>}
                    </div>
                    <button onClick={() => calcular303(t)} disabled={!!calculating}
                      className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-medium transition-colors text-slate-600 dark:text-slate-400">
                      {calculating === `303-${t}` ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                      Calcular
                    </button>
                  </div>
                  {m ? (
                    <div className="p-5 space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <p className="text-xs text-slate-500 mb-1">IVA Repercutido</p>
                          <div className="flex items-center gap-2">
                            <TrendingUp size={14} className="text-red-400" />
                            <div>
                              <p className="text-sm text-slate-500">Base: {fmtNum(m.baseImponibleRepercutido)} €</p>
                              <p className="text-base font-bold text-red-400">{fmtNum(m.cuotaRepercutida)} €</p>
                            </div>
                          </div>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500 mb-1">IVA Soportado</p>
                          <div className="flex items-center gap-2">
                            <TrendingDown size={14} className="text-green-400" />
                            <div>
                              <p className="text-sm text-slate-500">Base: {fmtNum(m.baseImponibleSoportado)} €</p>
                              <p className="text-base font-bold text-green-400">{fmtNum(m.cuotaSoportada)} €</p>
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                        <div className="flex items-center justify-between">
                          <p className="text-sm text-slate-500">Resultado (a ingresar/devolver)</p>
                          <p className={`text-xl font-bold ${m.resultado >= 0 ? 'text-red-400' : 'text-green-400'}`}>
                            {m.resultado >= 0 ? '+' : ''}{fmtNum(m.resultado)} €
                          </p>
                        </div>
                        <p className="text-xs text-slate-500 mt-1">
                          {m.datosJson?.numFacturasVenta || 0} fact. venta, {m.datosJson?.numFacturasCompra || 0} fact. compra
                        </p>
                        <button onClick={() => window.open(`/api/informes/modelo-303/pdf?year=${ejercicio}&trimestre=${t}`, '_blank')}
                          className="mt-3 w-full flex items-center justify-center gap-2 px-3 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg text-xs font-medium transition-colors">
                          <Download size={12} />Descargar PDF Modelo 303
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-5 text-center text-slate-500 text-sm">
                      <Calculator className="w-8 h-8 mx-auto mb-2 opacity-30" />
                      Sin calcular
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <FileText size={18} className="text-purple-400" /> Modelo 390 — Resumen Anual IVA
                </h3>
              </div>
              <button onClick={calcular390} disabled={!!calculating}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-xs font-medium transition-colors text-slate-600 dark:text-slate-400">
                {calculating === '390' ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                Calcular
              </button>
            </div>
            {m390 ? (
              <div className="p-5">
                <div className="grid grid-cols-3 gap-6">
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Total IVA Repercutido</p>
                    <p className="text-sm text-slate-500">Base: {fmtNum(m390.baseImponibleRepercutido)} €</p>
                    <p className="text-lg font-bold text-red-400">{fmtNum(m390.cuotaRepercutida)} €</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Total IVA Soportado</p>
                    <p className="text-sm text-slate-500">Base: {fmtNum(m390.baseImponibleSoportado)} €</p>
                    <p className="text-lg font-bold text-green-400">{fmtNum(m390.cuotaSoportada)} €</p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500 mb-1">Resultado Anual</p>
                    <p className={`text-2xl font-bold ${m390.resultado >= 0 ? 'text-red-400' : 'text-green-400'}`}>
                      {m390.resultado >= 0 ? '+' : ''}{fmtNum(m390.resultado)} €
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {m390.datosJson?.numFacturasVenta || 0} facturas venta, {m390.datosJson?.numFacturasCompra || 0} facturas compra
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 text-center text-slate-500 text-sm">Sin calcular</div>
            )}
          </div>
        </div>
      )}

      {tab === 'libro' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <BookOpen size={20} className="text-indigo-400" />
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Libro Registro IVA</h2>
              <select value={libroTrimestre} onChange={e => setLibroTrimestre(Number(e.target.value))}
                className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 text-sm text-slate-700 dark:text-slate-300">
                <option value={0}>Anual</option>
                <option value={1}>1T (Ene-Mar)</option>
                <option value={2}>2T (Abr-Jun)</option>
                <option value={3}>3T (Jul-Sep)</option>
                <option value={4}>4T (Oct-Dic)</option>
              </select>
            </div>
            <button onClick={exportCSV} disabled={!libro}
              className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-sm transition-colors text-slate-600 dark:text-slate-400 disabled:opacity-50">
              <Download size={14} /> Exportar CSV
            </button>
          </div>

          {libroLoading ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-blue-400 animate-spin" /></div>
          ) : libro ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-xs text-slate-500 mb-1">IVA Repercutido</p>
                  <p className="text-xl font-bold text-red-400">{fmtNum(libro.repercutido.totalIva)} €</p>
                  <p className="text-xs text-slate-500">{libro.repercutido.registros.length} facturas · Base: {fmtNum(libro.repercutido.totalBase)} €</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-xs text-slate-500 mb-1">IVA Soportado</p>
                  <p className="text-xl font-bold text-green-400">{fmtNum(libro.soportado.totalIva)} €</p>
                  <p className="text-xs text-slate-500">{libro.soportado.registros.length} facturas · Base: {fmtNum(libro.soportado.totalBase)} €</p>
                </div>
                <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                  <p className="text-xs text-slate-500 mb-1">Liquidación</p>
                  <p className={`text-xl font-bold ${libro.liquidacion >= 0 ? 'text-red-400' : 'text-green-400'}`}>
                    {libro.liquidacion >= 0 ? '+' : ''}{fmtNum(libro.liquidacion)} €
                  </p>
                  <p className="text-xs text-slate-500">{libro.liquidacion >= 0 ? 'A ingresar' : 'A devolver'}</p>
                </div>
              </div>

              {/* IVA Repercutido section */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button onClick={() => setExpandedLibro(expandedLibro === 'rep' ? null : 'rep')}
                  className="w-full px-5 py-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <span className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                    <TrendingUp size={16} className="text-red-400" />
                    IVA Repercutido — Facturas emitidas ({libro.repercutido.registros.length})
                  </span>
                  {expandedLibro === 'rep' ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
                </button>
                {expandedLibro === 'rep' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-t border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30">
                          <th className="p-3 text-left text-slate-500 font-medium">Fecha</th>
                          <th className="p-3 text-left text-slate-500 font-medium">Factura</th>
                          <th className="p-3 text-left text-slate-500 font-medium">Cliente</th>
                          <th className="p-3 text-left text-slate-500 font-medium">CIF/NIF</th>
                          <th className="p-3 text-right text-slate-500 font-medium">Base</th>
                          <th className="p-3 text-right text-slate-500 font-medium">% IVA</th>
                          <th className="p-3 text-right text-slate-500 font-medium">Cuota</th>
                          <th className="p-3 text-right text-slate-500 font-medium">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {libro.repercutido.registros.map((r: any, i: number) => (
                          <tr key={i} className="border-b border-slate-50 dark:border-slate-800/50">
                            <td className="p-3 text-slate-500">{new Date(r.fecha).toLocaleDateString('es-ES')}</td>
                            <td className="p-3 font-medium text-slate-900 dark:text-white">{r.numero}</td>
                            <td className="p-3 text-slate-600 dark:text-slate-400 max-w-[200px] truncate">{r.tercero}</td>
                            <td className="p-3 text-slate-500 font-mono text-xs">{r.cif}</td>
                            <td className="p-3 text-right font-mono text-slate-700 dark:text-slate-300">{fmtNum(r.base)}</td>
                            <td className="p-3 text-right text-slate-500">{r.tipoIva}%</td>
                            <td className="p-3 text-right font-mono text-red-400">{fmtNum(r.cuotaIva)}</td>
                            <td className="p-3 text-right font-mono font-medium text-slate-900 dark:text-white">{fmtNum(r.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/30">
                          <td colSpan={4} className="p-3 font-semibold text-slate-900 dark:text-white">TOTAL</td>
                          <td className="p-3 text-right font-mono font-semibold text-slate-900 dark:text-white">{fmtNum(libro.repercutido.totalBase)}</td>
                          <td className="p-3"></td>
                          <td className="p-3 text-right font-mono font-semibold text-red-400">{fmtNum(libro.repercutido.totalIva)}</td>
                          <td className="p-3 text-right font-mono font-semibold text-slate-900 dark:text-white">{fmtNum(libro.repercutido.total)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>

              {/* IVA Soportado section */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                <button onClick={() => setExpandedLibro(expandedLibro === 'sop' ? null : 'sop')}
                  className="w-full px-5 py-3 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors">
                  <span className="font-medium text-slate-900 dark:text-white flex items-center gap-2">
                    <TrendingDown size={16} className="text-green-400" />
                    IVA Soportado — Facturas recibidas ({libro.soportado.registros.length})
                  </span>
                  {expandedLibro === 'sop' ? <ChevronDown size={16} className="text-slate-400" /> : <ChevronRight size={16} className="text-slate-400" />}
                </button>
                {expandedLibro === 'sop' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-t border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/30">
                          <th className="p-3 text-left text-slate-500 font-medium">Fecha</th>
                          <th className="p-3 text-left text-slate-500 font-medium">Factura</th>
                          <th className="p-3 text-left text-slate-500 font-medium">Proveedor</th>
                          <th className="p-3 text-left text-slate-500 font-medium">CIF/NIF</th>
                          <th className="p-3 text-right text-slate-500 font-medium">Base</th>
                          <th className="p-3 text-right text-slate-500 font-medium">% IVA</th>
                          <th className="p-3 text-right text-slate-500 font-medium">Cuota</th>
                          <th className="p-3 text-right text-slate-500 font-medium">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {libro.soportado.registros.map((r: any, i: number) => (
                          <tr key={i} className="border-b border-slate-50 dark:border-slate-800/50">
                            <td className="p-3 text-slate-500">{new Date(r.fecha).toLocaleDateString('es-ES')}</td>
                            <td className="p-3 font-medium text-slate-900 dark:text-white">{r.numero}</td>
                            <td className="p-3 text-slate-600 dark:text-slate-400 max-w-[200px] truncate">{r.tercero}</td>
                            <td className="p-3 text-slate-500 font-mono text-xs">{r.cif}</td>
                            <td className="p-3 text-right font-mono text-slate-700 dark:text-slate-300">{fmtNum(r.base)}</td>
                            <td className="p-3 text-right text-slate-500">{r.tipoIva}%</td>
                            <td className="p-3 text-right font-mono text-green-400">{fmtNum(r.cuotaIva)}</td>
                            <td className="p-3 text-right font-mono font-medium text-slate-900 dark:text-white">{fmtNum(r.total)}</td>
                          </tr>
                        ))}
                        {!libro.soportado.registros.length && (
                          <tr><td colSpan={8} className="p-8 text-center text-slate-500">Sin facturas de compra en este periodo</td></tr>
                        )}
                      </tbody>
                      {libro.soportado.registros.length > 0 && (
                        <tfoot>
                          <tr className="border-t-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/30">
                            <td colSpan={4} className="p-3 font-semibold text-slate-900 dark:text-white">TOTAL</td>
                            <td className="p-3 text-right font-mono font-semibold text-slate-900 dark:text-white">{fmtNum(libro.soportado.totalBase)}</td>
                            <td className="p-3"></td>
                            <td className="p-3 text-right font-mono font-semibold text-green-400">{fmtNum(libro.soportado.totalIva)}</td>
                            <td className="p-3 text-right font-mono font-semibold text-slate-900 dark:text-white">{fmtNum(libro.soportado.total)}</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
