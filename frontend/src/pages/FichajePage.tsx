import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../services/api';
import toast from 'react-hot-toast';
import {
  Play, Square, Pause, Clock, Calendar, Timer,
  TrendingUp, ChevronLeft, ChevronRight, BarChart3,
  Coffee, LogIn, LogOut, AlertTriangle
} from 'lucide-react';

const DIAS_SEMANA = ['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'];
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

function formatTime(date: string | Date | null): string {
  if (!date) return '--:--';
  return new Date(date).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

function formatDuration(hours: number): string {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h}h ${m.toString().padStart(2, '0')}m`;
}

function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
}

export default function FichajePage() {
  const [hoy, setHoy] = useState<any>(null);
  const [semana, setSemana] = useState<any>(null);
  const [resumenMes, setResumenMes] = useState<any>(null);
  const [fichajes, setFichajes] = useState<any[]>([]);
  const [mes, setMes] = useState(new Date().toISOString().substring(0, 7));
  const [reloj, setReloj] = useState(new Date());
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'semana' | 'mes' | 'historial'>('semana');
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Live clock
  useEffect(() => {
    const t = setInterval(() => setReloj(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Elapsed timer when clocked in
  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (hoy?.estaFichado && hoy?.ultimoFichaje) {
      const entradaTime = new Date(hoy.ultimoFichaje.timestamp).getTime();
      const update = () => setElapsed(Date.now() - entradaTime);
      update();
      intervalRef.current = setInterval(update, 1000);
    } else {
      setElapsed(0);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [hoy?.estaFichado, hoy?.ultimoFichaje]);

  const fetchHoy = useCallback(async () => {
    try { const { data } = await api.get('/fichaje/hoy'); setHoy(data); } catch { /* ignore */ }
  }, []);

  const fetchSemana = useCallback(async () => {
    try { const { data } = await api.get('/fichaje/resumen-semanal'); setSemana(data); } catch { /* ignore */ }
  }, []);

  const fetchResumenMes = useCallback(async () => {
    try { const { data } = await api.get(`/fichaje/resumen-mensual?mes=${mes}`); setResumenMes(data); } catch { /* ignore */ }
  }, [mes]);

  const fetchFichajes = useCallback(async () => {
    try { const { data } = await api.get(`/fichaje/mis-fichajes?mes=${mes}`); setFichajes(data); } catch { /* ignore */ }
  }, [mes]);

  useEffect(() => { fetchHoy(); fetchSemana(); }, [fetchHoy, fetchSemana]);
  useEffect(() => { fetchResumenMes(); fetchFichajes(); }, [fetchResumenMes, fetchFichajes]);

  const fichar = async (tipo: string) => {
    if (loading) return;
    setLoading(true);
    try {
      await api.post('/fichaje/fichar', { tipo });
      toast.success(tipo === 'entrada' ? 'Entrada registrada' : tipo === 'salida' ? 'Salida registrada' : tipo === 'pausa_inicio' ? 'Pausa iniciada' : 'Pausa finalizada');
      await Promise.all([fetchHoy(), fetchSemana(), fetchResumenMes(), fetchFichajes()]);
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error al fichar');
    } finally {
      setLoading(false);
    }
  };

  const prevMonth = () => {
    const [y, m] = mes.split('-').map(Number);
    const d = new Date(y, m - 2, 1);
    setMes(d.toISOString().substring(0, 7));
  };

  const nextMonth = () => {
    const [y, m] = mes.split('-').map(Number);
    const d = new Date(y, m, 1);
    setMes(d.toISOString().substring(0, 7));
  };

  const mesLabel = (() => {
    const [y, m] = mes.split('-').map(Number);
    return `${MESES[m - 1]} ${y}`;
  })();

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold text-white flex items-center gap-3">
        <Clock className="text-blue-400" size={28} />
        Control Horario
      </h1>

      {/* Clock-in/out Section */}
      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row items-center justify-between gap-6">
          {/* Left: Clock + Status */}
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="text-center">
              <div className="text-5xl font-mono text-white tracking-wider">
                {reloj.toLocaleTimeString('es-ES')}
              </div>
              <div className="text-sm text-slate-400 mt-1">
                {reloj.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
              </div>
            </div>

            <div className="flex flex-col items-center gap-2">
              <div className={`px-4 py-2 rounded-full text-sm font-semibold ${
                hoy?.estaFichado
                  ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                  : hoy?.enPausa
                    ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30'
                    : 'bg-slate-700/50 text-slate-400 border border-slate-600'
              }`}>
                {hoy?.estaFichado ? 'TRABAJANDO' : hoy?.enPausa ? 'EN PAUSA' : 'SIN FICHAR'}
              </div>
              {hoy?.estaFichado && (
                <div className="text-xs text-slate-400 flex items-center gap-1">
                  <Timer size={12} />
                  Sesion: {formatElapsed(elapsed)}
                </div>
              )}
            </div>
          </div>

          {/* Right: Buttons */}
          <div className="flex flex-col items-center gap-3">
            {!hoy?.estaFichado && !hoy?.enPausa && (
              <button
                onClick={() => fichar('entrada')}
                disabled={loading}
                className="flex items-center gap-3 px-8 py-4 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-2xl text-lg font-bold transition-all shadow-lg shadow-green-600/20 hover:shadow-green-500/30"
              >
                <LogIn size={24} /> Fichar Entrada
              </button>
            )}
            {hoy?.estaFichado && (
              <div className="flex gap-3">
                <button
                  onClick={() => fichar('pausa_inicio')}
                  disabled={loading}
                  className="flex items-center gap-2 px-5 py-3 bg-yellow-600 hover:bg-yellow-500 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-all"
                >
                  <Coffee size={18} /> Pausa
                </button>
                <button
                  onClick={() => fichar('salida')}
                  disabled={loading}
                  className="flex items-center gap-3 px-8 py-3 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-xl text-lg font-bold transition-all shadow-lg shadow-red-600/20"
                >
                  <LogOut size={24} /> Fichar Salida
                </button>
              </div>
            )}
            {hoy?.enPausa && (
              <div className="flex gap-3">
                <button
                  onClick={() => fichar('pausa_fin')}
                  disabled={loading}
                  className="flex items-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-xl text-sm font-semibold transition-all"
                >
                  <Play size={18} /> Reanudar
                </button>
                <button
                  onClick={() => fichar('salida')}
                  disabled={loading}
                  className="flex items-center gap-3 px-6 py-3 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-xl text-sm font-bold transition-all"
                >
                  <Square size={18} /> Salida
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Today's Summary */}
        <div className="mt-6 pt-4 border-t border-slate-700 grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="text-center">
            <div className="text-xs text-slate-500 uppercase tracking-wider">Entrada</div>
            <div className="text-lg font-semibold text-white mt-1">{formatTime(hoy?.horaEntrada)}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-slate-500 uppercase tracking-wider">Salida</div>
            <div className="text-lg font-semibold text-white mt-1">{formatTime(hoy?.horaSalida)}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-slate-500 uppercase tracking-wider">Horas hoy</div>
            <div className="text-lg font-bold text-blue-400 mt-1">{formatDuration(hoy?.horasHoy || 0)}</div>
          </div>
          <div className="text-center">
            <div className="text-xs text-slate-500 uppercase tracking-wider">Objetivo 8h</div>
            <ProgressMini value={hoy?.horasHoy || 0} max={8} />
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-800/50 p-1 rounded-lg border border-slate-700 w-fit">
        {[
          { key: 'semana' as const, label: 'Semana', icon: Calendar },
          { key: 'mes' as const, label: 'Mes', icon: BarChart3 },
          { key: 'historial' as const, label: 'Historial', icon: Clock },
        ].map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
              tab === t.key
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-400 hover:text-white hover:bg-slate-700/50'
            }`}
          >
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </div>

      {/* Weekly View */}
      {tab === 'semana' && semana && (
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Calendar size={20} className="text-blue-400" />
              Semana actual
            </h3>
            <div className="text-sm text-slate-400">
              Total: <span className="text-white font-bold">{formatDuration(semana.totalHoras)}</span>
              {' / '}
              <span className="text-slate-500">40h</span>
            </div>
          </div>

          {/* Bar chart */}
          <div className="grid grid-cols-7 gap-2 mb-4">
            {semana.dias.map((d: any, i: number) => {
              const pct = Math.min((d.horas / 10) * 100, 100);
              const target8 = (8 / 10) * 100;
              const isToday = d.fecha === new Date().toISOString().substring(0, 10);
              const isWeekend = i >= 5;
              return (
                <div key={d.fecha} className="flex flex-col items-center gap-1">
                  <div className={`text-xs font-medium ${isToday ? 'text-blue-400' : isWeekend ? 'text-slate-600' : 'text-slate-400'}`}>
                    {DIAS_SEMANA[i]}
                  </div>
                  <div className="relative w-full h-32 bg-slate-900/50 rounded-lg overflow-hidden">
                    {/* 8h target line */}
                    <div className="absolute w-full border-t border-dashed border-slate-600" style={{ bottom: `${target8}%` }} />
                    {/* Bar */}
                    <div
                      className={`absolute bottom-0 left-1 right-1 rounded-t-md transition-all ${
                        d.horas > 8 ? 'bg-orange-500/80' : d.horas > 0 ? 'bg-blue-500/80' : 'bg-slate-800'
                      } ${isToday ? 'ring-2 ring-blue-400/50' : ''}`}
                      style={{ height: `${pct}%`, minHeight: d.horas > 0 ? '4px' : '0' }}
                    />
                  </div>
                  <div className={`text-xs font-semibold ${d.horas > 0 ? 'text-white' : 'text-slate-600'}`}>
                    {d.horas > 0 ? `${d.horas.toFixed(1)}h` : '-'}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {formatTime(d.horaEntrada)}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Weekly summary row */}
          <div className="grid grid-cols-3 gap-4 pt-4 border-t border-slate-700">
            <StatMini label="Dias trabajados" value={`${semana.diasTrabajados}`} />
            <StatMini label="Horas totales" value={formatDuration(semana.totalHoras)} color="blue" />
            <StatMini label="Horas restantes" value={formatDuration(Math.max(0, 40 - semana.totalHoras))} color={semana.totalHoras >= 40 ? 'green' : 'slate'} />
          </div>
        </div>
      )}

      {/* Monthly View */}
      {tab === 'mes' && (
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <BarChart3 size={20} className="text-blue-400" />
              Resumen mensual
            </h3>
            <div className="flex items-center gap-2">
              <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors">
                <ChevronLeft size={18} />
              </button>
              <span className="text-sm font-medium text-white min-w-[140px] text-center">{mesLabel}</span>
              <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          {resumenMes && (
            <>
              {/* KPI Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-6">
                <KpiCard label="Horas trabajadas" value={formatDuration(resumenMes.totalHoras)} icon={Clock} />
                <KpiCard label="Horas esperadas" value={`${resumenMes.horasEsperadas}h`} icon={Calendar} />
                <KpiCard label="Dias trabajados" value={`${resumenMes.diasTrabajados} / ${resumenMes.diasLaborables}`} icon={Calendar} />
                <KpiCard label="Media diaria" value={`${resumenMes.mediaHoras}h`} icon={TrendingUp} />
                <KpiCard
                  label="Balance"
                  value={`${resumenMes.balance > 0 ? '+' : ''}${formatDuration(Math.abs(resumenMes.balance))}`}
                  icon={resumenMes.balance >= 0 ? TrendingUp : AlertTriangle}
                  accent={resumenMes.balance >= 0 ? 'green' : 'red'}
                />
                <KpiCard label="Horas extra" value={formatDuration(resumenMes.horasExtra)} icon={Timer} accent={resumenMes.horasExtra > 0 ? 'orange' : 'slate'} />
              </div>

              {/* Weekly comparison */}
              {resumenMes.semanas && resumenMes.semanas.length > 0 && (
                <div className="mb-4">
                  <h4 className="text-sm font-medium text-slate-400 mb-3">Horas por semana</h4>
                  <div className="space-y-2">
                    {resumenMes.semanas.map((s: any) => (
                      <div key={s.semana} className="flex items-center gap-3">
                        <div className="text-xs text-slate-500 w-16">Sem {s.semana}</div>
                        <div className="flex-1 h-6 bg-slate-900/50 rounded-full overflow-hidden relative">
                          <div
                            className="h-full bg-blue-500/80 rounded-full transition-all"
                            style={{ width: `${Math.min((s.horas / 50) * 100, 100)}%` }}
                          />
                          {/* 40h line */}
                          <div className="absolute top-0 bottom-0 border-r border-dashed border-slate-500" style={{ left: `${(40 / 50) * 100}%` }} />
                          {s.extra > 0 && (
                            <div
                              className="absolute top-0 h-full bg-orange-500/80 rounded-r-full"
                              style={{ left: `${(40 / 50) * 100}%`, width: `${Math.min((s.extra / 50) * 100, 20)}%` }}
                            />
                          )}
                        </div>
                        <div className="text-xs text-white font-semibold w-14 text-right">{s.horas.toFixed(1)}h</div>
                        {s.extra > 0 && (
                          <div className="text-xs text-orange-400 w-16 text-right">+{s.extra.toFixed(1)}h</div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Monthly progress bar */}
              <div className="pt-4 border-t border-slate-700">
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Progreso mensual</span>
                  <span>{Math.round((resumenMes.totalHoras / resumenMes.horasEsperadas) * 100) || 0}%</span>
                </div>
                <div className="h-3 bg-slate-900/50 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      resumenMes.totalHoras >= resumenMes.horasEsperadas ? 'bg-green-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${Math.min((resumenMes.totalHoras / (resumenMes.horasEsperadas || 1)) * 100, 100)}%` }}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* History */}
      {tab === 'historial' && (
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-lg font-semibold text-white flex items-center gap-2">
              <Clock size={20} className="text-blue-400" />
              Historial de fichajes
            </h3>
            <div className="flex items-center gap-2">
              <button onClick={prevMonth} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors">
                <ChevronLeft size={18} />
              </button>
              <span className="text-sm font-medium text-white min-w-[140px] text-center">{mesLabel}</span>
              <button onClick={nextMonth} className="p-1.5 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors">
                <ChevronRight size={18} />
              </button>
            </div>
          </div>

          {/* Summary row */}
          <div className="grid grid-cols-3 gap-4 mb-4">
            <StatMini label="Dias trabajados" value={`${fichajes.length}`} />
            <StatMini label="Horas totales" value={formatDuration(fichajes.reduce((s, d) => s + (d.horas || 0), 0))} color="blue" />
            <StatMini label="Media diaria" value={fichajes.length > 0 ? `${(fichajes.reduce((s, d) => s + (d.horas || 0), 0) / fichajes.length).toFixed(1)}h` : '0h'} />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-400 border-b border-slate-700">
                  <th className="text-left py-2.5 px-3 font-medium">Fecha</th>
                  <th className="text-left py-2.5 px-3 font-medium">Entrada</th>
                  <th className="text-left py-2.5 px-3 font-medium">Salida</th>
                  <th className="text-left py-2.5 px-3 font-medium">Pausas</th>
                  <th className="text-right py-2.5 px-3 font-medium">Horas</th>
                  <th className="text-right py-2.5 px-3 font-medium">vs 8h</th>
                </tr>
              </thead>
              <tbody>
                {fichajes.map((d: any) => {
                  const entrada = d.fichajes?.find((f: any) => f.tipo === 'entrada');
                  const salida = [...(d.fichajes || [])].reverse().find((f: any) => f.tipo === 'salida');
                  const pausas = (d.fichajes || []).filter((f: any) => f.tipo === 'pausa_inicio').length;
                  const diff = d.horas - 8;
                  return (
                    <tr key={d.dia} className="border-b border-slate-700/50 hover:bg-slate-700/20 transition-colors">
                      <td className="py-2.5 px-3">
                        <span className="text-white font-medium">
                          {new Date(d.dia).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' })}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">
                        {entrada ? formatTime(entrada.timestamp) : '--:--'}
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">
                        {salida ? formatTime(salida.timestamp) : '--:--'}
                      </td>
                      <td className="py-2.5 px-3">
                        {pausas > 0 ? (
                          <span className="text-yellow-400 text-xs bg-yellow-500/10 px-2 py-0.5 rounded-full">
                            {pausas} pausa{pausas > 1 ? 's' : ''}
                          </span>
                        ) : (
                          <span className="text-slate-600">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className="text-white font-semibold">{d.horas?.toFixed(2)}h</span>
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <span className={`text-xs font-medium ${diff >= 0 ? 'text-green-400' : 'text-red-400'}`}>
                          {diff >= 0 ? '+' : ''}{diff.toFixed(1)}h
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {fichajes.length === 0 && (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-slate-500">
                      No hay fichajes en este periodo
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function ProgressMini({ value, max }: { value: number; max: number }) {
  const pct = Math.min((value / max) * 100, 100);
  return (
    <div className="mt-1">
      <div className="h-2 bg-slate-700 rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-green-500' : pct >= 75 ? 'bg-blue-500' : 'bg-blue-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="text-xs text-slate-500 mt-0.5">{Math.round(pct)}%</div>
    </div>
  );
}

function StatMini({ label, value, color = 'white' }: { label: string; value: string; color?: string }) {
  const colors: Record<string, string> = {
    white: 'text-white',
    blue: 'text-blue-400',
    green: 'text-green-400',
    red: 'text-red-400',
    orange: 'text-orange-400',
    slate: 'text-slate-400',
  };
  return (
    <div className="text-center p-3 bg-slate-900/50 rounded-lg">
      <div className={`text-lg font-bold ${colors[color] || 'text-white'}`}>{value}</div>
      <div className="text-xs text-slate-500">{label}</div>
    </div>
  );
}

function KpiCard({ label, value, icon: Icon, accent = 'blue' }: { label: string; value: string; icon: any; accent?: string }) {
  const accents: Record<string, string> = {
    blue: 'text-blue-400 bg-blue-500/10',
    green: 'text-green-400 bg-green-500/10',
    red: 'text-red-400 bg-red-500/10',
    orange: 'text-orange-400 bg-orange-500/10',
    slate: 'text-slate-400 bg-slate-700/30',
  };
  const [iconClass] = (accents[accent] || accents.blue).split(' ');
  const bgClass = (accents[accent] || accents.blue).split(' ')[1];
  return (
    <div className="p-3 bg-slate-900/50 rounded-lg border border-slate-700/50">
      <div className="flex items-center gap-2 mb-1.5">
        <div className={`p-1 rounded ${bgClass}`}>
          <Icon size={14} className={iconClass} />
        </div>
        <span className="text-xs text-slate-500 truncate">{label}</span>
      </div>
      <div className="text-sm font-bold text-white">{value}</div>
    </div>
  );
}
