import { useState, useEffect, useCallback } from 'react';
import { api } from '../services/api';
import toast from 'react-hot-toast';
import { Play, Pause, Square, Clock, Calendar, Download } from 'lucide-react';

export default function FichajePage() {
  const [estado, setEstado] = useState<any>(null);
  const [mes, setMes] = useState(new Date().toISOString().substring(0, 7));
  const [fichajes, setFichajes] = useState<any[]>([]);
  const [reloj, setReloj] = useState(new Date());

  useEffect(() => { const t = setInterval(() => setReloj(new Date()), 1000); return () => clearInterval(t); }, []);

  const fetchEstado = useCallback(async () => {
    try { const { data } = await api.get('/fichaje/estado'); setEstado(data); } catch {}
  }, []);

  const fetchFichajes = useCallback(async () => {
    try { const { data } = await api.get(`/fichaje/mis-fichajes?mes=${mes}`); setFichajes(data); } catch {}
  }, [mes]);

  useEffect(() => { fetchEstado(); fetchFichajes(); }, [fetchEstado, fetchFichajes]);

  const fichar = async (tipo: string) => {
    try {
      const { data } = await api.post('/fichaje/fichar', { tipo });
      toast.success(`${tipo.charAt(0).toUpperCase() + tipo.slice(1)} registrada`);
      fetchEstado();
      fetchFichajes();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error');
    }
  };

  const totalHorasMes = fichajes.reduce((s, d) => s + (d.horas || 0), 0);

  return (
    <div className="p-6 space-y-6">
      <h1 className="text-2xl font-bold text-white">Control Horario</h1>

      {/* Fichaje */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="text-4xl font-mono text-white">{reloj.toLocaleTimeString('es-ES')}</div>
            <div className={`px-4 py-2 rounded-full text-sm font-semibold ${estado?.estaFichado ? 'bg-green-500/20 text-green-400' : estado?.enPausa ? 'bg-yellow-500/20 text-yellow-400' : 'bg-slate-700 text-slate-400'}`}>
              {estado?.estaFichado ? 'FICHADO' : estado?.enPausa ? 'EN PAUSA' : 'SIN FICHAR'}
            </div>
            <div className="text-sm text-slate-400">
              Hoy: <strong className="text-white">{(estado?.horasHoy || 0).toFixed(2)}h</strong>
            </div>
          </div>
          <div className="flex gap-3">
            {!estado?.estaFichado && !estado?.enPausa && (
              <button onClick={() => fichar('entrada')} className="flex items-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl text-sm font-semibold">
                <Play size={18} /> Entrada
              </button>
            )}
            {estado?.estaFichado && (
              <>
                <button onClick={() => fichar('pausa_inicio')} className="flex items-center gap-2 px-4 py-3 bg-yellow-600 hover:bg-yellow-700 text-white rounded-xl text-sm font-semibold">
                  <Pause size={18} /> Pausa
                </button>
                <button onClick={() => fichar('salida')} className="flex items-center gap-2 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold">
                  <Square size={18} /> Salida
                </button>
              </>
            )}
            {estado?.enPausa && (
              <>
                <button onClick={() => fichar('pausa_fin')} className="flex items-center gap-2 px-4 py-3 bg-green-600 hover:bg-green-700 text-white rounded-xl text-sm font-semibold">
                  <Play size={18} /> Reanudar
                </button>
                <button onClick={() => fichar('salida')} className="flex items-center gap-2 px-4 py-3 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-semibold">
                  <Square size={18} /> Salida
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Resumen mes */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-white">Resumen mensual</h3>
          <input type="month" value={mes} onChange={e => setMes(e.target.value)}
            className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
        </div>
        <div className="grid grid-cols-3 gap-4 mb-4">
          <div className="text-center p-3 bg-slate-900/50 rounded-lg">
            <div className="text-2xl font-bold text-white">{fichajes.length}</div>
            <div className="text-xs text-slate-400">Dias trabajados</div>
          </div>
          <div className="text-center p-3 bg-slate-900/50 rounded-lg">
            <div className="text-2xl font-bold text-white">{totalHorasMes.toFixed(1)}h</div>
            <div className="text-xs text-slate-400">Horas totales</div>
          </div>
          <div className="text-center p-3 bg-slate-900/50 rounded-lg">
            <div className="text-2xl font-bold text-white">{fichajes.length > 0 ? (totalHorasMes / fichajes.length).toFixed(1) : '0'}h</div>
            <div className="text-xs text-slate-400">Media diaria</div>
          </div>
        </div>

        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700">
              <th className="text-left py-2 px-3">Fecha</th>
              <th className="text-left py-2 px-3">Entrada</th>
              <th className="text-left py-2 px-3">Salida</th>
              <th className="text-right py-2 px-3">Horas</th>
            </tr>
          </thead>
          <tbody>
            {fichajes.map((d: any) => {
              const entrada = d.fichajes?.find((f: any) => f.tipo === 'entrada');
              const salida = [...(d.fichajes || [])].reverse().find((f: any) => f.tipo === 'salida');
              return (
                <tr key={d.dia} className="border-b border-slate-700/50 text-white">
                  <td className="py-2 px-3">{new Date(d.dia).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                  <td className="py-2 px-3 text-slate-300">{entrada ? new Date(entrada.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '---'}</td>
                  <td className="py-2 px-3 text-slate-300">{salida ? new Date(salida.timestamp).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : '---'}</td>
                  <td className="py-2 px-3 text-right font-medium">{d.horas?.toFixed(2)}h</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}