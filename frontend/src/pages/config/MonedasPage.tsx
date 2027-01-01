import { useState, useEffect, useCallback } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const FLAGS: Record<string, string> = {
  EUR: '🇪🇺', USD: '🇺🇸', GBP: '🇬🇧', CHF: '🇨🇭', JPY: '🇯🇵',
  CNY: '🇨🇳', MXN: '🇲🇽', ARS: '🇦🇷', COP: '🇨🇴', BRL: '🇧🇷',
  CAD: '🇨🇦', AUD: '🇦🇺', SEK: '🇸🇪', NOK: '🇳🇴', DKK: '🇩🇰',
  PLN: '🇵🇱', CZK: '🇨🇿', HUF: '🇭🇺', TRY: '🇹🇷', INR: '🇮🇳',
  KRW: '🇰🇷', ZAR: '🇿🇦', SGD: '🇸🇬', HKD: '🇭🇰', NZD: '🇳🇿',
};

export default function MonedasPage() {
  const [tab, setTab] = useState<'conversor' | 'monedas' | 'historico'>('conversor');
  const [monedas, setMonedas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Conversor state
  const [fromCode, setFromCode] = useState('EUR');
  const [toCode, setToCode] = useState('USD');
  const [amount, setAmount] = useState('1000');
  const [resultado, setResultado] = useState<any>(null);

  // Histórico state
  const [histMoneda, setHistMoneda] = useState('');
  const [histDias, setHistDias] = useState('90');
  const [histData, setHistData] = useState<any[]>([]);

  // Edit state
  const [editando, setEditando] = useState<any>(null);
  const [formMoneda, setFormMoneda] = useState({ codigo: '', nombre: '', simbolo: '', decimales: 2 });
  const [actualizando, setActualizando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const r = await fetch(`${API}/monedas`, { headers: headers() });
      const data = await r.json();
      setMonedas(data);
      if (!histMoneda && data.length > 1) setHistMoneda(data.find((m: any) => !m.esPrincipal)?.id || '');
    } catch (err) { console.error(err); }
    setLoading(false);
  }, [histMoneda]);

  useEffect(() => { cargar(); }, [cargar]);

  const convertir = async () => {
    if (!amount || !fromCode || !toCode) return;
    try {
      const r = await fetch(`${API}/monedas/convertir?from=${fromCode}&to=${toCode}&amount=${amount}`, { headers: headers() });
      setResultado(await r.json());
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    if (fromCode && toCode && amount) convertir();
  }, [fromCode, toCode, amount]);

  const cargarHistorico = useCallback(async () => {
    if (!histMoneda) return;
    try {
      const r = await fetch(`${API}/monedas/historico/${histMoneda}?dias=${histDias}`, { headers: headers() });
      const data = await r.json();
      setHistData(data.map((d: any) => ({ ...d, tasa: Number(d.tasa), fecha: new Date(d.fecha).toLocaleDateString('es-ES') })));
    } catch (err) { console.error(err); }
  }, [histMoneda, histDias]);

  useEffect(() => { if (tab === 'historico') cargarHistorico(); }, [tab, cargarHistorico]);

  const actualizarTasas = async () => {
    setActualizando(true);
    try {
      const r = await fetch(`${API}/monedas/actualizar-tasas`, { method: 'POST', headers: headers() });
      const data = await r.json();
      alert(`Tasas actualizadas: ${data.actualizadas} monedas desde el BCE`);
      cargar();
    } catch (err) { console.error(err); }
    setActualizando(false);
  };

  const toggleActiva = async (id: string, activa: boolean) => {
    await fetch(`${API}/monedas/${id}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ activa: !activa }) });
    cargar();
  };

  const setPrincipal = async (id: string) => {
    await fetch(`${API}/monedas/${id}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ esPrincipal: true }) });
    cargar();
  };

  const guardarTasa = async (monedaId: string, tasa: string) => {
    if (!tasa) return;
    await fetch(`${API}/monedas/tasas`, { method: 'POST', headers: headers(), body: JSON.stringify({ monedaId, tasa: Number(tasa), fuente: 'MANUAL' }) });
    cargar();
  };

  const eliminarMoneda = async (id: string) => {
    if (!confirm('¿Eliminar esta moneda y su historial de tasas?')) return;
    await fetch(`${API}/monedas/${id}`, { method: 'DELETE', headers: headers() });
    cargar();
  };

  const crearMoneda = async () => {
    if (!formMoneda.codigo || !formMoneda.nombre || !formMoneda.simbolo) return;
    await fetch(`${API}/monedas`, { method: 'POST', headers: headers(), body: JSON.stringify(formMoneda) });
    setFormMoneda({ codigo: '', nombre: '', simbolo: '', decimales: 2 });
    setEditando(null);
    cargar();
  };

  const swapMonedas = () => {
    setFromCode(toCode);
    setToCode(fromCode);
  };

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando...</div>;

  const activeMonedas = monedas.filter(m => m.activa);

  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Gestión de Monedas</h1>
        <button onClick={actualizarTasas} disabled={actualizando}
          className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50">
          {actualizando ? 'Actualizando...' : 'Actualizar tasas BCE'}
        </button>
      </div>

      <div className="flex gap-2 mb-6 border-b dark:border-gray-700">
        {(['conversor', 'monedas', 'historico'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t === 'conversor' ? 'Conversor' : t === 'monedas' ? 'Monedas' : 'Histórico'}
          </button>
        ))}
      </div>

      {tab === 'conversor' && (
        <div className="max-w-lg mx-auto">
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8">
            <div className="space-y-6">
              <div>
                <label className="block text-sm text-gray-500 mb-1">Cantidad</label>
                <input type="number" value={amount} onChange={e => setAmount(e.target.value)}
                  className="w-full text-3xl font-bold border-0 border-b-2 border-gray-200 dark:border-gray-600 bg-transparent focus:outline-none focus:border-blue-500 pb-2" />
              </div>

              <div className="flex items-center gap-4">
                <div className="flex-1">
                  <label className="block text-sm text-gray-500 mb-1">De</label>
                  <select value={fromCode} onChange={e => setFromCode(e.target.value)}
                    className="w-full text-lg font-semibold border rounded-lg px-3 py-3 bg-gray-50 dark:bg-gray-700 dark:border-gray-600">
                    {activeMonedas.map(m => (
                      <option key={m.id} value={m.codigo}>{FLAGS[m.codigo] || '🌐'} {m.codigo} - {m.nombre}</option>
                    ))}
                  </select>
                </div>

                <button onClick={swapMonedas} className="mt-6 w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-blue-600 hover:bg-blue-200 transition-colors text-lg">
                  ⇄
                </button>

                <div className="flex-1">
                  <label className="block text-sm text-gray-500 mb-1">A</label>
                  <select value={toCode} onChange={e => setToCode(e.target.value)}
                    className="w-full text-lg font-semibold border rounded-lg px-3 py-3 bg-gray-50 dark:bg-gray-700 dark:border-gray-600">
                    {activeMonedas.map(m => (
                      <option key={m.id} value={m.codigo}>{FLAGS[m.codigo] || '🌐'} {m.codigo} - {m.nombre}</option>
                    ))}
                  </select>
                </div>
              </div>

              {resultado && (
                <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-xl p-6 text-center">
                  <p className="text-sm text-gray-500 mb-1">
                    {FLAGS[resultado.from] || ''} {Number(amount).toLocaleString('es-ES')} {resultado.from}
                  </p>
                  <p className="text-3xl font-bold text-blue-700 dark:text-blue-300">
                    {FLAGS[resultado.to] || ''} {resultado.resultado?.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {resultado.to}
                  </p>
                  <div className="mt-3 text-xs text-gray-500 space-y-1">
                    <p>1 {resultado.from} = {resultado.tasa?.toFixed(4)} {resultado.to}</p>
                    <p>1 {resultado.to} = {resultado.tasaInversa?.toFixed(4)} {resultado.from}</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'monedas' && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl border dark:border-gray-700 overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-900">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Moneda</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 uppercase">Símbolo</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 uppercase">Última Tasa</th>
                  <th className="text-center px-4 py-3 text-xs font-medium text-gray-500 uppercase">Estado</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 uppercase">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y dark:divide-gray-700">
                {monedas.map(m => (
                  <tr key={m.id} className={`hover:bg-gray-50 dark:hover:bg-gray-700/50 ${!m.activa ? 'opacity-50' : ''}`}>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="text-xl">{FLAGS[m.codigo] || '🌐'}</span>
                        <div>
                          <p className="font-semibold text-gray-900 dark:text-white">{m.codigo}</p>
                          <p className="text-xs text-gray-500">{m.nombre}</p>
                        </div>
                        {m.esPrincipal && <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded-full text-xs font-medium">Principal</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-lg font-mono">{m.simbolo}</td>
                    <td className="px-4 py-3 text-right">
                      {m.esPrincipal ? (
                        <span className="text-gray-400">1.000000</span>
                      ) : (
                        <div className="flex items-center justify-end gap-2">
                          <span className="font-mono">{m.tasasCambio?.[0] ? Number(m.tasasCambio[0].tasa).toFixed(4) : '—'}</span>
                          <button onClick={() => {
                            const tasa = prompt(`Nueva tasa para ${m.codigo} (vs moneda principal):`, m.tasasCambio?.[0]?.tasa?.toString() || '');
                            if (tasa) guardarTasa(m.id, tasa);
                          }} className="text-xs text-blue-600 hover:underline">Editar</button>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <button onClick={() => toggleActiva(m.id, m.activa)}
                        className={`px-2 py-1 rounded-full text-xs font-medium ${m.activa ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                        {m.activa ? 'Activa' : 'Inactiva'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2">
                      {!m.esPrincipal && (
                        <>
                          <button onClick={() => setPrincipal(m.id)} className="text-xs text-yellow-600 hover:underline">Principal</button>
                          <button onClick={() => eliminarMoneda(m.id)} className="text-xs text-red-600 hover:underline">Eliminar</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border dark:border-gray-700 p-4">
            <h3 className="font-semibold mb-3 text-gray-900 dark:text-white">Añadir Moneda</h3>
            <div className="flex gap-3 items-end">
              <div>
                <label className="block text-xs text-gray-500 mb-1">Código</label>
                <input value={formMoneda.codigo} onChange={e => setFormMoneda(f => ({ ...f, codigo: e.target.value.toUpperCase() }))}
                  maxLength={3} placeholder="USD" className="w-20 border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600 font-mono" />
              </div>
              <div className="flex-1">
                <label className="block text-xs text-gray-500 mb-1">Nombre</label>
                <input value={formMoneda.nombre} onChange={e => setFormMoneda(f => ({ ...f, nombre: e.target.value }))}
                  placeholder="Dólar estadounidense" className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Símbolo</label>
                <input value={formMoneda.simbolo} onChange={e => setFormMoneda(f => ({ ...f, simbolo: e.target.value }))}
                  placeholder="$" className="w-16 border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              </div>
              <div>
                <label className="block text-xs text-gray-500 mb-1">Decimales</label>
                <input type="number" value={formMoneda.decimales} onChange={e => setFormMoneda(f => ({ ...f, decimales: Number(e.target.value) }))}
                  min={0} max={4} className="w-16 border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              </div>
              <button onClick={crearMoneda} disabled={!formMoneda.codigo || !formMoneda.nombre || !formMoneda.simbolo}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
                Añadir
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'historico' && (
        <div className="space-y-4">
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <label className="block text-sm font-medium mb-1">Moneda</label>
              <select value={histMoneda} onChange={e => setHistMoneda(e.target.value)}
                className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700 dark:border-gray-600">
                {monedas.filter(m => !m.esPrincipal).map(m => (
                  <option key={m.id} value={m.id}>{FLAGS[m.codigo] || '🌐'} {m.codigo} - {m.nombre}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Periodo</label>
              <select value={histDias} onChange={e => setHistDias(e.target.value)}
                className="border rounded-lg px-3 py-2 bg-white dark:bg-gray-700 dark:border-gray-600">
                <option value="30">30 días</option>
                <option value="90">90 días</option>
                <option value="180">6 meses</option>
                <option value="365">1 año</option>
              </select>
            </div>
            <button onClick={cargarHistorico} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              Cargar
            </button>
          </div>

          <div className="bg-white dark:bg-gray-800 rounded-xl border dark:border-gray-700 p-6">
            {histData.length === 0 ? (
              <p className="text-center text-gray-500 py-12">No hay datos históricos. Actualiza las tasas desde el BCE para generar historial.</p>
            ) : (
              <>
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-semibold text-gray-900 dark:text-white">
                    Evolución {monedas.find(m => m.id === histMoneda)?.codigo || ''}
                  </h3>
                  <div className="text-sm text-gray-500">
                    {histData.length} registros | Última: {histData[histData.length - 1]?.tasa?.toFixed(4)}
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={350}>
                  <LineChart data={histData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
                    <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: any) => [Number(v).toFixed(4), 'Tasa']} />
                    <Line type="monotone" dataKey="tasa" stroke="#3b82f6" strokeWidth={2} dot={{ r: 3 }} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
