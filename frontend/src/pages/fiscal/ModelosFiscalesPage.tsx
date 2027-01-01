import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);

export default function ModelosFiscalesPage() {
  const [tab, setTab] = useState<'303' | '347'>('303');
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Modelos Fiscales</h1>
        <p className="text-sm text-gray-500 mt-1">Declaraciones de IVA y operaciones con terceros</p>
      </div>
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1 w-fit">
        {(['303', '347'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-gray-900 dark:text-white' : 'text-gray-500 hover:text-gray-700'}`}>
            Modelo {t}
          </button>
        ))}
      </div>
      {tab === '303' ? <Modelo303 /> : <Modelo347 />}
    </div>
  );
}

function Modelo303() {
  const { token } = useAuth();
  const [year, setYear] = useState(new Date().getFullYear());
  const [trimestre, setTrimestre] = useState(Math.ceil((new Date().getMonth() + 1) / 3));
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const headers = useCallback(() => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }), [token]);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch(`${API}/fiscal/modelo-303?trimestre=${trimestre}&year=${year}`, { headers: authHeaders() });
      setData(await r.json());
    } catch { /* ignore */ }
    setLoading(false);
  }, [trimestre, year, headers]);

  useEffect(() => { cargar(); }, [cargar]);

  const tipos = [21, 10, 4];

  return (
    <div className="space-y-6">
      <div className="flex gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Ejercicio</label>
          <select value={year} onChange={e => setYear(+e.target.value)} className="px-3 py-2 border rounded-lg bg-white dark:bg-gray-700 dark:border-gray-600">
            {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Trimestre</label>
          <div className="flex gap-1">
            {[1, 2, 3, 4].map(t => (
              <button key={t} onClick={() => setTrimestre(t)}
                className={`w-10 h-10 rounded-lg text-sm font-medium ${trimestre === t ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200'}`}>
                {t}T
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? <p className="text-center text-gray-500 py-12">Calculando...</p> : data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4">
              <p className="text-xs text-gray-500">Facturas Emitidas</p>
              <p className="text-xl font-bold text-blue-600">{data.numFacturasEmitidas}</p>
            </div>
            <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4">
              <p className="text-xs text-gray-500">IVA Repercutido</p>
              <p className="text-xl font-bold text-green-600">{fmt(data.totalIvaRepercutido)}</p>
            </div>
            <div className="bg-amber-50 dark:bg-amber-900/20 rounded-xl p-4">
              <p className="text-xs text-gray-500">IVA Soportado</p>
              <p className="text-xl font-bold text-amber-600">{fmt(data.totalIvaSoportado)}</p>
            </div>
            <div className={`${data.cuotaDiferencial >= 0 ? 'bg-red-50 dark:bg-red-900/20' : 'bg-green-50 dark:bg-green-900/20'} rounded-xl p-4`}>
              <p className="text-xs text-gray-500">Cuota Diferencial</p>
              <p className={`text-xl font-bold ${data.cuotaDiferencial >= 0 ? 'text-red-600' : 'text-green-600'}`}>{fmt(data.cuotaDiferencial)}</p>
              <p className="text-xs text-gray-500 mt-0.5">{data.cuotaDiferencial >= 0 ? 'A ingresar' : 'A compensar'}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden">
            <div className="px-5 py-4 border-b dark:border-gray-700">
              <h3 className="font-semibold text-gray-900 dark:text-white">IVA Repercutido (Ventas)</h3>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 dark:bg-gray-900">
                  <th className="py-3 px-4 text-left font-medium text-gray-500">Tipo IVA</th>
                  <th className="py-3 px-4 text-right font-medium text-gray-500">Base Imponible</th>
                  <th className="py-3 px-4 text-right font-medium text-gray-500">Cuota IVA</th>
                </tr>
              </thead>
              <tbody>
                {tipos.map(t => (
                  <tr key={t} className="border-t dark:border-gray-700">
                    <td className="py-3 px-4 font-medium">{t}%</td>
                    <td className="py-3 px-4 text-right">{fmt(data.repercutido?.[t]?.base || 0)}</td>
                    <td className="py-3 px-4 text-right">{fmt(data.repercutido?.[t]?.cuota || 0)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 dark:border-gray-600 font-bold bg-gray-50 dark:bg-gray-900">
                  <td className="py-3 px-4">TOTAL</td>
                  <td className="py-3 px-4 text-right">{fmt(data.totalBaseRepercutido)}</td>
                  <td className="py-3 px-4 text-right text-green-600">{fmt(data.totalIvaRepercutido)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden">
            <div className="px-5 py-4 border-b dark:border-gray-700">
              <h3 className="font-semibold text-gray-900 dark:text-white">IVA Soportado (Compras)</h3>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 dark:bg-gray-900">
                  <th className="py-3 px-4 text-left font-medium text-gray-500">Tipo IVA</th>
                  <th className="py-3 px-4 text-right font-medium text-gray-500">Base Imponible</th>
                  <th className="py-3 px-4 text-right font-medium text-gray-500">Cuota IVA</th>
                </tr>
              </thead>
              <tbody>
                {tipos.map(t => (
                  <tr key={t} className="border-t dark:border-gray-700">
                    <td className="py-3 px-4 font-medium">{t}%</td>
                    <td className="py-3 px-4 text-right">{fmt(data.soportado?.[t]?.base || 0)}</td>
                    <td className="py-3 px-4 text-right">{fmt(data.soportado?.[t]?.cuota || 0)}</td>
                  </tr>
                ))}
                <tr className="border-t-2 dark:border-gray-600 font-bold bg-gray-50 dark:bg-gray-900">
                  <td className="py-3 px-4">TOTAL</td>
                  <td className="py-3 px-4 text-right">{fmt(data.totalBaseSoportado)}</td>
                  <td className="py-3 px-4 text-right text-amber-600">{fmt(data.totalIvaSoportado)}</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="bg-indigo-50 dark:bg-indigo-900/20 rounded-xl p-6 text-center">
            <p className="text-sm text-gray-500 mb-1">Resultado del {trimestre}T {year}</p>
            <p className={`text-3xl font-bold ${data.cuotaDiferencial >= 0 ? 'text-red-600' : 'text-green-600'}`}>{fmt(data.cuotaDiferencial)}</p>
            <p className="text-sm text-gray-500 mt-2">{data.totalIvaRepercutido.toFixed(2)} - {data.totalIvaSoportado.toFixed(2)} = {data.cuotaDiferencial.toFixed(2)}</p>
          </div>
        </>
      )}
    </div>
  );
}

function Modelo347() {
  const { token } = useAuth();
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const headers = useCallback(() => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }), [token]);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch(`${API}/fiscal/modelo-347?year=${year}`, { headers: authHeaders() });
      setData(await r.json());
    } catch { /* ignore */ }
    setLoading(false);
  }, [year, headers]);

  useEffect(() => { cargar(); }, [cargar]);

  return (
    <div className="space-y-6">
      <div className="flex gap-3 items-end">
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">Ejercicio</label>
          <select value={year} onChange={e => setYear(+e.target.value)} className="px-3 py-2 border rounded-lg bg-white dark:bg-gray-700 dark:border-gray-600">
            {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      </div>

      {loading ? <p className="text-center text-gray-500 py-12">Calculando...</p> : data && (
        <>
          <div className="grid grid-cols-3 gap-4">
            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-xl p-4">
              <p className="text-xs text-gray-500">Declarables</p>
              <p className="text-xl font-bold text-blue-600">{data.totalDeclarables}</p>
              <p className="text-xs text-gray-500 mt-0.5">Umbral: {fmt(data.umbral)}</p>
            </div>
            <div className="bg-green-50 dark:bg-green-900/20 rounded-xl p-4">
              <p className="text-xs text-gray-500">Importe Total</p>
              <p className="text-xl font-bold text-green-600">{fmt(data.importeTotal)}</p>
            </div>
            <div className="bg-purple-50 dark:bg-purple-900/20 rounded-xl p-4">
              <p className="text-xs text-gray-500">Ejercicio</p>
              <p className="text-xl font-bold text-purple-600">{year}</p>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden">
            <div className="px-5 py-4 border-b dark:border-gray-700 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900 dark:text-white">Operaciones Declarables</h3>
                <p className="text-xs text-gray-500">Operaciones con terceros superiores a {fmt(data.umbral)}</p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-900">
                    <th className="py-3 px-4 text-left font-medium text-gray-500">Tipo</th>
                    <th className="py-3 px-4 text-left font-medium text-gray-500">Nombre</th>
                    <th className="py-3 px-4 text-left font-medium text-gray-500">CIF/NIF</th>
                    <th className="py-3 px-4 text-right font-medium text-gray-500">1T</th>
                    <th className="py-3 px-4 text-right font-medium text-gray-500">2T</th>
                    <th className="py-3 px-4 text-right font-medium text-gray-500">3T</th>
                    <th className="py-3 px-4 text-right font-medium text-gray-500">4T</th>
                    <th className="py-3 px-4 text-right font-medium text-gray-500">Total Anual</th>
                  </tr>
                </thead>
                <tbody>
                  {data.declarables?.map((d: any, i: number) => (
                    <tr key={i} className="border-t dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${d.tipo === 'CLIENTE' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'}`}>
                          {d.tipo === 'CLIENTE' ? 'Cliente' : 'Proveedor'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-medium text-gray-900 dark:text-white">{d.nombre}</td>
                      <td className="py-3 px-4 text-gray-600 dark:text-gray-300">{d.cifNif || '-'}</td>
                      <td className="py-3 px-4 text-right">{d.trimestres?.['1'] ? fmt(d.trimestres['1']) : '-'}</td>
                      <td className="py-3 px-4 text-right">{d.trimestres?.['2'] ? fmt(d.trimestres['2']) : '-'}</td>
                      <td className="py-3 px-4 text-right">{d.trimestres?.['3'] ? fmt(d.trimestres['3']) : '-'}</td>
                      <td className="py-3 px-4 text-right">{d.trimestres?.['4'] ? fmt(d.trimestres['4']) : '-'}</td>
                      <td className="py-3 px-4 text-right font-bold text-gray-900 dark:text-white">{fmt(d.total)}</td>
                    </tr>
                  ))}
                  {(!data.declarables || data.declarables.length === 0) && (
                    <tr><td colSpan={8} className="py-8 text-center text-gray-500">Sin operaciones declarables para este ejercicio</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
