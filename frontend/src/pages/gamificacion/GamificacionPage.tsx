import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const COLORES_PODIO = ['#fbbf24', '#9ca3af', '#cd7f32'];
const NIVEL_COLORES = ['#6b7280', '#3b82f6', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#ef4444'];

const ICONOS: Record<string, string> = {
  trophy: '🏆', star: '⭐', 'file-text': '📄', files: '📁', award: '🥇',
  'dollar-sign': '💰', users: '👥', zap: '⚡', crown: '👑'
};

export default function GamificacionPage() {
  const [tab, setTab] = useState<'leaderboard' | 'perfil' | 'logros'>('leaderboard');
  const [leaderboard, setLeaderboard] = useState<any[]>([]);
  const [perfil, setPerfil] = useState<any>(null);
  const [logros, setLogros] = useState<any[]>([]);
  const [equipoStats, setEquipoStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [recalculando, setRecalculando] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [r1, r2, r3, r4] = await Promise.all([
        fetch(`${API}/gamificacion/leaderboard`, { headers: headers() }),
        fetch(`${API}/gamificacion/mi-perfil`, { headers: headers() }),
        fetch(`${API}/gamificacion/logros`, { headers: headers() }),
        fetch(`${API}/gamificacion/estadisticas-equipo`, { headers: headers() })
      ]);
      setLeaderboard(await r1.json());
      setPerfil(await r2.json());
      setLogros(await r3.json());
      setEquipoStats(await r4.json());
    } catch (err) { console.error(err); }
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const recalcular = async () => {
    setRecalculando(true);
    try {
      await fetch(`${API}/gamificacion/recalcular`, { method: 'POST', headers: headers() });
      await cargar();
    } catch (err) { console.error(err); }
    setRecalculando(false);
  };

  const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);
  const nivelColor = (nivel: number) => NIVEL_COLORES[(nivel - 1) % NIVEL_COLORES.length];

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando...</div>;

  return (
    <div className="p-6 bg-gray-50 dark:bg-gray-900 min-h-screen">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Ranking del Equipo</h1>
          {equipoStats && (
            <p className="text-sm text-gray-500 mt-1">
              {equipoStats.totalUsuarios} miembros | Ventas mes: {fmt(equipoStats.ventasTotalesMes)} | {equipoStats.facturasMes} facturas
            </p>
          )}
        </div>
        <button onClick={recalcular} disabled={recalculando}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
          {recalculando ? 'Recalculando...' : 'Recalcular Puntos'}
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-white dark:bg-gray-800 rounded-lg p-1 w-fit">
        {[
          { id: 'leaderboard' as const, label: 'Leaderboard' },
          { id: 'perfil' as const, label: 'Mi Perfil' },
          { id: 'logros' as const, label: 'Logros' }
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === t.id ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Leaderboard Tab */}
      {tab === 'leaderboard' && (
        <div>
          {/* Podio Top 3 */}
          {leaderboard.length >= 3 && (
            <div className="flex items-end justify-center gap-4 mb-8">
              {[1, 0, 2].map(idx => {
                const u = leaderboard[idx];
                if (!u) return null;
                const height = idx === 0 ? 'h-32' : idx === 1 ? 'h-24' : 'h-20';
                return (
                  <div key={u.usuarioId} className="flex flex-col items-center">
                    <div className="relative mb-2">
                      <div className="w-16 h-16 rounded-full flex items-center justify-center text-white font-bold text-lg shadow-lg"
                        style={{ backgroundColor: COLORES_PODIO[idx] }}>
                        {u.initials || '??'}
                      </div>
                      <div className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-white dark:bg-gray-800 shadow flex items-center justify-center text-xs font-bold"
                        style={{ color: COLORES_PODIO[idx] }}>
                        #{u.rank}
                      </div>
                    </div>
                    <p className="font-semibold text-sm text-gray-900 dark:text-white text-center">{u.nombre}</p>
                    <p className="text-xs text-gray-500">Nivel {u.nivel}</p>
                    <p className="font-bold text-lg" style={{ color: COLORES_PODIO[idx] }}>{u.puntos} pts</p>
                    <div className={`${height} w-24 rounded-t-lg mt-2`} style={{ backgroundColor: COLORES_PODIO[idx] + '30' }} />
                  </div>
                );
              })}
            </div>
          )}

          {/* Tabla completa */}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b dark:border-gray-700 text-left text-xs text-gray-500 uppercase">
                  <th className="px-4 py-3 w-12">#</th>
                  <th className="px-4 py-3">Usuario</th>
                  <th className="px-4 py-3 text-center">Nivel</th>
                  <th className="px-4 py-3 text-right">Puntos</th>
                  <th className="px-4 py-3 text-right">Ventas Mes</th>
                  <th className="px-4 py-3 text-center">Facturas</th>
                  <th className="px-4 py-3 text-center">Racha</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map(u => (
                  <tr key={u.usuarioId} className="border-b dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                    <td className="px-4 py-3">
                      <span className={`font-bold ${u.rank <= 3 ? 'text-lg' : 'text-sm text-gray-400'}`}
                        style={u.rank <= 3 ? { color: COLORES_PODIO[u.rank - 1] } : {}}>
                        {u.rank}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
                          style={{ backgroundColor: nivelColor(u.nivel) }}>
                          {u.initials || '??'}
                        </div>
                        <div>
                          <p className="font-medium text-sm text-gray-900 dark:text-white">{u.nombre}</p>
                          <p className="text-xs text-gray-400">{u.rol}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: nivelColor(u.nivel) }}>
                        Nv.{u.nivel}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-sm">{u.puntos}</td>
                    <td className="px-4 py-3 text-right text-sm">{fmt(Number(u.ventasMes))}</td>
                    <td className="px-4 py-3 text-center text-sm">{u.facturasMes}</td>
                    <td className="px-4 py-3 text-center">
                      {u.rachaActual > 0 && (
                        <span className="text-orange-500 font-bold text-sm">{u.rachaActual}d 🔥</span>
                      )}
                    </td>
                  </tr>
                ))}
                {leaderboard.length === 0 && (
                  <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                    Sin datos. Pulsa "Recalcular Puntos" para generar el ranking.
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Mi Perfil Tab */}
      {tab === 'perfil' && perfil && (
        <div className="space-y-6">
          {/* Header Perfil */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-6">
              <div className="relative">
                <div className="w-20 h-20 rounded-full flex items-center justify-center text-white text-2xl font-bold"
                  style={{ backgroundColor: nivelColor(perfil.nivel) }}>
                  Nv.{perfil.nivel}
                </div>
                <div className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-yellow-400 flex items-center justify-center text-sm font-bold text-yellow-900">
                  #{perfil.rank}
                </div>
              </div>
              <div className="flex-1">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">Nivel {perfil.nivel}</h2>
                <p className="text-sm text-gray-500">Posición #{perfil.rank} de {perfil.totalUsuarios}</p>
                <div className="mt-2">
                  <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                    <span>{perfil.puntosTotal} pts</span>
                    <span>{perfil.puntosNivelSiguiente} pts (Nivel {perfil.nivel + 1})</span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-3">
                    <div className="h-3 rounded-full transition-all duration-500"
                      style={{ width: `${perfil.progresoNivel}%`, backgroundColor: nivelColor(perfil.nivel) }} />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">{perfil.progresoNivel}% hacia nivel {perfil.nivel + 1}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-4 gap-4">
            {[
              { label: 'Puntos Total', value: perfil.puntosTotal, color: 'bg-blue-500' },
              { label: 'Ventas del Mes', value: fmt(Number(perfil.ventasMes)), color: 'bg-green-500' },
              { label: 'Facturas del Mes', value: perfil.facturasMes, color: 'bg-purple-500' },
              { label: 'Clientes Nuevos', value: perfil.clientesNuevosMes, color: 'bg-orange-500' }
            ].map(s => (
              <div key={s.label} className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm">
                <div className={`w-10 h-10 ${s.color} rounded-lg flex items-center justify-center text-white text-lg mb-2`}>
                  {s.color.includes('blue') ? '🏆' : s.color.includes('green') ? '💰' : s.color.includes('purple') ? '📄' : '👥'}
                </div>
                <p className="text-2xl font-bold text-gray-900 dark:text-white">{s.value}</p>
                <p className="text-xs text-gray-500">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Logros Recientes */}
          <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm">
            <h3 className="font-bold text-gray-900 dark:text-white mb-4">Logros Obtenidos ({perfil.logros?.length || 0})</h3>
            {perfil.logros?.length > 0 ? (
              <div className="grid grid-cols-3 gap-3">
                {perfil.logros.map((l: any) => (
                  <div key={l.id} className="flex items-center gap-3 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg p-3 border border-yellow-200 dark:border-yellow-800">
                    <span className="text-2xl">{ICONOS[l.icono] || '🏆'}</span>
                    <div>
                      <p className="font-medium text-sm text-gray-900 dark:text-white">{l.nombre}</p>
                      <p className="text-xs text-gray-500">+{l.puntos} pts · {new Date(l.obtenidoAt).toLocaleDateString('es-ES')}</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-400 text-sm">Aún sin logros. ¡Recalcula los puntos para desbloquear!</p>
            )}
          </div>
        </div>
      )}

      {/* Logros Tab */}
      {tab === 'logros' && (
        <div className="grid grid-cols-3 gap-4">
          {logros.map(l => (
            <div key={l.nombre}
              className={`rounded-xl p-5 shadow-sm border transition-all ${l.obtenido
                ? 'bg-white dark:bg-gray-800 border-yellow-300 dark:border-yellow-700'
                : 'bg-gray-100 dark:bg-gray-800/50 border-gray-200 dark:border-gray-700 opacity-60'}`}>
              <div className="flex items-start gap-4">
                <div className={`text-4xl ${l.obtenido ? '' : 'grayscale'}`}>
                  {ICONOS[l.icono] || '🏆'}
                </div>
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className={`font-bold text-sm ${l.obtenido ? 'text-gray-900 dark:text-white' : 'text-gray-500'}`}>{l.nombre}</h3>
                    {l.obtenido && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Obtenido</span>}
                  </div>
                  <p className="text-xs text-gray-500 mt-1">{l.descripcion}</p>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-xs font-medium text-yellow-600">+{l.puntos} puntos</span>
                    <span className="text-xs bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded text-gray-500">{l.tipo}</span>
                  </div>
                  {l.obtenido && l.obtenidoAt && (
                    <p className="text-xs text-green-600 mt-1">Desbloqueado: {new Date(l.obtenidoAt).toLocaleDateString('es-ES')}</p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
