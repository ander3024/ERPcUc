import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);

const TIPOS = [
  { tipo: 'ventas', label: 'Ventas', filtros: ['fechaDesde', 'fechaHasta', 'clienteId', 'estado', 'importeMin', 'importeMax'] },
  { tipo: 'compras', label: 'Compras', filtros: ['fechaDesde', 'fechaHasta', 'proveedorId', 'estado', 'importeMin', 'importeMax'] },
  { tipo: 'clientes', label: 'Clientes', filtros: ['provincia', 'ciudad'] },
  { tipo: 'articulos', label: 'Artículos', filtros: ['familia', 'stockMin', 'stockMax'] },
  { tipo: 'financiero', label: 'Financiero', filtros: ['fechaDesde', 'fechaHasta'] },
];

const FILTRO_LABELS: Record<string, string> = {
  fechaDesde: 'Desde', fechaHasta: 'Hasta', clienteId: 'Cliente ID', proveedorId: 'Proveedor ID',
  estado: 'Estado', importeMin: 'Importe mín.', importeMax: 'Importe máx.',
  provincia: 'Provincia', ciudad: 'Ciudad', familia: 'Familia', stockMin: 'Stock mín.', stockMax: 'Stock máx.',
};

export default function InformesCustomPage() {
  const [tipo, setTipo] = useState('ventas');
  const [filtros, setFiltros] = useState<Record<string, string>>({});
  const [resultado, setResultado] = useState<{ columnas: string[]; datos: any[]; total: number } | null>(null);
  const [guardados, setGuardados] = useState<any[]>([]);
  const [nombre, setNombre] = useState('');
  const [loading, setLoading] = useState(false);
  const [showSaved, setShowSaved] = useState(false);

  const cargarGuardados = useCallback(async () => {
    try {
      const r = await fetch(`${API}/informes-custom`, { headers: headers() });
      setGuardados(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => { cargarGuardados(); }, [cargarGuardados]);

  const tipoConfig = TIPOS.find(t => t.tipo === tipo);

  const ejecutar = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/informes-custom/preview`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ tipo, filtros: Object.fromEntries(Object.entries(filtros).filter(([, v]) => v)) }),
      });
      setResultado(await r.json());
    } catch (err) { console.error(err); }
    setLoading(false);
  };

  const guardar = async () => {
    if (!nombre.trim()) return;
    await fetch(`${API}/informes-custom`, {
      method: 'POST', headers: headers(),
      body: JSON.stringify({ nombre, tipo, filtros, compartido: false }),
    });
    setNombre('');
    cargarGuardados();
  };

  const cargarInforme = async (id: string) => {
    const r = await fetch(`${API}/informes-custom/${id}/ejecutar`, { method: 'POST', headers: headers() });
    const data = await r.json();
    setResultado(data);
    const inf = guardados.find(g => g.id === id);
    if (inf) { setTipo(inf.tipo); setFiltros(inf.filtros || {}); }
  };

  const eliminar = async (id: string) => {
    await fetch(`${API}/informes-custom/${id}`, { method: 'DELETE', headers: headers() });
    cargarGuardados();
  };

  const exportarCSV = () => {
    if (!resultado || resultado.datos.length === 0) return;
    const cols = resultado.columnas;
    const rows = resultado.datos.map(r => cols.map(c => {
      const v = r[c]; return typeof v === 'object' ? JSON.stringify(v) : String(v ?? '');
    }).join(';'));
    const csv = [cols.join(';'), ...rows].join('\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = `informe_${tipo}_${Date.now()}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const formatValue = (val: any, col: string) => {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'object') return JSON.stringify(val);
    if (typeof val === 'number' && (col.includes('total') || col.includes('importe') || col.includes('pvp') || col.includes('coste') || col.includes('ingreso')))
      return fmt(val);
    return String(val);
  };

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Constructor de Informes</h1>
          <p className="text-sm text-gray-500">Crea informes personalizados con filtros</p>
        </div>
        <button onClick={() => setShowSaved(!showSaved)} className="px-4 py-2 border rounded-lg text-sm hover:bg-gray-50 dark:hover:bg-gray-700">
          {showSaved ? 'Ocultar guardados' : `Guardados (${guardados.length})`}
        </button>
      </div>

      {showSaved && guardados.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-4">
          <h3 className="font-semibold mb-3">Informes guardados</h3>
          <div className="space-y-2">
            {guardados.map(g => (
              <div key={g.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                <div className="cursor-pointer" onClick={() => cargarInforme(g.id)}>
                  <span className="font-medium">{g.nombre}</span>
                  <span className="text-sm text-gray-500 ml-2">({g.tipo})</span>
                </div>
                <button onClick={() => eliminar(g.id)} className="text-red-500 text-sm hover:text-red-700">Eliminar</button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-2">Tipo de informe</label>
            <div className="flex gap-2 flex-wrap">
              {TIPOS.map(t => (
                <button key={t.tipo} onClick={() => { setTipo(t.tipo); setFiltros({}); setResultado(null); }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${tipo === t.tipo ? 'bg-blue-600 text-white' : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200'}`}>
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {tipoConfig && (
            <div>
              <label className="block text-sm font-medium mb-2">Filtros</label>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                {tipoConfig.filtros.map(f => (
                  <div key={f}>
                    <label className="block text-xs text-gray-500 mb-1">{FILTRO_LABELS[f] || f}</label>
                    <input
                      type={f.includes('fecha') ? 'date' : f.includes('Min') || f.includes('Max') || f.includes('stock') ? 'number' : 'text'}
                      value={filtros[f] || ''}
                      onChange={e => setFiltros(prev => ({ ...prev, [f]: e.target.value }))}
                      className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center gap-3">
            <button onClick={ejecutar} disabled={loading}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
              {loading ? 'Ejecutando...' : 'Ejecutar'}
            </button>
            {resultado && resultado.datos.length > 0 && (
              <button onClick={exportarCSV} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700">Exportar CSV</button>
            )}
            <div className="flex-1" />
            <input placeholder="Nombre del informe" value={nombre} onChange={e => setNombre(e.target.value)}
              className="border rounded-lg px-3 py-2 text-sm w-48 bg-white dark:bg-gray-700" />
            <button onClick={guardar} disabled={!nombre.trim()} className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700 disabled:opacity-50">Guardar</button>
          </div>
        </div>
      </div>

      {resultado && (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-gray-900 dark:text-white">Resultados ({resultado.total} registros)</h3>
          </div>
          {resultado.datos.length === 0 ? (
            <p className="text-center text-gray-500 py-8">Sin resultados para los filtros seleccionados</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b dark:border-gray-700">
                    {resultado.columnas.filter(c => c !== 'id' && !c.endsWith('Id')).map(c => (
                      <th key={c} className="text-left px-3 py-2 font-medium text-gray-600 dark:text-gray-400 whitespace-nowrap">{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {resultado.datos.slice(0, 100).map((row, i) => (
                    <tr key={i} className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700">
                      {resultado.columnas.filter(c => c !== 'id' && !c.endsWith('Id')).map(c => (
                        <td key={c} className="px-3 py-2 whitespace-nowrap">{formatValue(row[c], c)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {resultado.datos.length > 100 && <p className="text-sm text-gray-500 mt-2 text-center">Mostrando 100 de {resultado.total}</p>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
