import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';
const fmtMoney = (n: number) => Number(n).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' EUR';

export default function FirmarPresupuestoPage() {
  const { firmaToken } = useParams<{ firmaToken: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nombre, setNombre] = useState('');
  const [acepto, setAcepto] = useState(false);
  const [firmando, setFirmando] = useState(false);
  const [firmado, setFirmado] = useState(false);

  useEffect(() => {
    apiFetch(`${API}/firmar/${firmaToken}`)
      .then(r => r.ok ? r.json() : Promise.reject('No encontrado'))
      .then(setData)
      .catch(() => setError('Presupuesto no encontrado o enlace invalido'))
      .finally(() => setLoading(false));
  }, [firmaToken]);

  const handleFirmar = async () => {
    if (!nombre.trim() || !acepto) return;
    setFirmando(true);
    try {
      const res = await apiFetch(`${API}/firmar/${firmaToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nombre }),
      });
      if (res.ok) {
        setFirmado(true);
        setData((prev: any) => ({ ...prev, estado: 'ACEPTADO', firmaNombre: nombre, firmaFecha: new Date().toISOString() }));
      } else {
        const d = await res.json();
        alert(d.error || 'Error al firmar');
      }
    } catch { alert('Error de conexion'); }
    finally { setFirmando(false); }
  };

  if (loading) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="text-slate-400">Cargando presupuesto...</div>
    </div>
  );

  if (error) return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 text-center max-w-md">
        <div className="text-4xl mb-4">🔒</div>
        <h1 className="text-xl font-bold text-white mb-2">No encontrado</h1>
        <p className="text-slate-400">{error}</p>
      </div>
    </div>
  );

  const yaFirmado = data.estado === 'ACEPTADO' || firmado;

  return (
    <div className="min-h-screen bg-slate-950">
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4">
        <div className="max-w-3xl mx-auto">
          <h1 className="text-lg font-bold text-white">Firma de Presupuesto</h1>
          <p className="text-sm text-slate-400">Presupuesto {data.numero} - {data.cliente?.nombre}</p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-6 space-y-6">
        {/* Info */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 grid grid-cols-2 gap-4">
          <div>
            <span className="text-xs text-slate-500">Numero</span>
            <p className="text-white font-medium">{data.numero}</p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Fecha</span>
            <p className="text-white">{fmtDate(data.fecha)}</p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Cliente</span>
            <p className="text-white">{data.cliente?.nombre}</p>
          </div>
          <div>
            <span className="text-xs text-slate-500">Total</span>
            <p className="text-white font-bold text-lg">{fmtMoney(data.total)}</p>
          </div>
        </div>

        {/* Lines */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-800">
                {['Descripcion', 'Cant.', 'Precio', 'Total'].map(h => (
                  <th key={h} className="text-left px-4 py-2 text-xs text-slate-500 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.lineas?.map((l: any) => (
                <tr key={l.id} className="border-b border-slate-800/50">
                  <td className="px-4 py-2 text-sm text-white">{l.descripcion}</td>
                  <td className="px-4 py-2 text-sm text-slate-400">{l.cantidad}</td>
                  <td className="px-4 py-2 text-sm text-slate-400">{fmtMoney(l.precioUnitario)}</td>
                  <td className="px-4 py-2 text-sm text-white">{fmtMoney(l.totalLinea)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-slate-800 px-4 py-3 flex justify-end gap-6">
            <div className="text-right">
              <span className="text-xs text-slate-500">Base imponible</span>
              <p className="text-sm text-white">{fmtMoney(data.baseImponible)}</p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">IVA</span>
              <p className="text-sm text-white">{fmtMoney(data.totalIva)}</p>
            </div>
            <div className="text-right">
              <span className="text-xs text-slate-500">Total</span>
              <p className="text-lg font-bold text-white">{fmtMoney(data.total)}</p>
            </div>
          </div>
        </div>

        {/* Firma section */}
        {yaFirmado ? (
          <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-6 text-center">
            <div className="text-3xl mb-2">✓</div>
            <h2 className="text-lg font-bold text-green-400 mb-1">Presupuesto firmado y aceptado</h2>
            <p className="text-sm text-slate-400">
              Firmado digitalmente por <strong className="text-white">{data.firmaNombre}</strong> el {fmtDate(data.firmaFecha)}
            </p>
          </div>
        ) : (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-white">Firmar presupuesto</h2>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Nombre del firmante</label>
              <input
                value={nombre}
                onChange={e => setNombre(e.target.value)}
                placeholder="Nombre y apellidos"
                className="w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-lg text-white focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={acepto}
                onChange={e => setAcepto(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600"
              />
              <span className="text-sm text-slate-300">Acepto este presupuesto y las condiciones indicadas</span>
            </label>
            <button
              onClick={handleFirmar}
              disabled={!nombre.trim() || !acepto || firmando}
              className="w-full px-4 py-3 text-sm font-bold text-white bg-blue-600 rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {firmando ? 'Firmando...' : 'Firmar y aceptar'}
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
