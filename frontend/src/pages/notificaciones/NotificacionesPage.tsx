import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell, BellOff, CheckCheck, Check, Filter, Loader2,
  ChevronDown, ExternalLink, Trash2, Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

function tiempoRelativo(fecha: string): string {
  const ahora = Date.now();
  const diff = ahora - new Date(fecha).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Ahora mismo';
  if (mins < 60) return `Hace ${mins} min`;
  const horas = Math.floor(mins / 60);
  if (horas < 24) return `Hace ${horas}h`;
  const dias = Math.floor(horas / 24);
  if (dias < 7) return `Hace ${dias}d`;
  if (dias < 30) return `Hace ${Math.floor(dias / 7)} sem`;
  return new Date(fecha).toLocaleDateString('es-ES');
}

interface Notificacion {
  id: string;
  titulo: string;
  mensaje: string;
  leida: boolean;
  createdAt: string;
  enlace?: string;
  tipo?: string;
}

type Filtro = 'todas' | 'no_leidas' | 'leidas';

export default function NotificacionesPage() {
  const navigate = useNavigate();
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [pagina, setPagina] = useState(1);
  const [hayMas, setHayMas] = useState(true);
  const [marcandoTodas, setMarcandoTodas] = useState(false);
  const LIMITE = 20;

  const cargar = useCallback(async (pag = 1, append = false) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(pag), limit: String(LIMITE) });
      if (filtro === 'no_leidas') params.set('leida', 'false');
      if (filtro === 'leidas') params.set('leida', 'true');
      const r = await fetch(API + '/notificaciones/persistentes?' + params.toString(), { headers: hdrs() });
      const data = await r.json();
      const items: Notificacion[] = Array.isArray(data) ? data : data.data || [];
      if (append) {
        setNotificaciones(prev => [...prev, ...items]);
      } else {
        setNotificaciones(items);
      }
      setHayMas(items.length >= LIMITE);
    } catch { toast.error('Error al cargar notificaciones'); }
    setLoading(false);
  }, [filtro]);

  useEffect(() => { setPagina(1); cargar(1); }, [filtro, cargar]);

  const cargarMas = () => {
    const sig = pagina + 1;
    setPagina(sig);
    cargar(sig, true);
  };

  const marcarLeida = async (id: string) => {
    try {
      await fetch(API + '/notificaciones/' + id + '/leer', { method: 'PUT', headers: hdrs() });
      setNotificaciones(prev => prev.map(n => n.id === id ? { ...n, leida: true } : n));
    } catch {}
  };

  const marcarTodasLeidas = async () => {
    setMarcandoTodas(true);
    try {
      await fetch(API + '/notificaciones/leer-todas', { method: 'PUT', headers: hdrs() });
      setNotificaciones(prev => prev.map(n => ({ ...n, leida: true })));
      toast.success('Todas las notificaciones marcadas como leidas');
    } catch { toast.error('Error al marcar'); }
    setMarcandoTodas(false);
  };

  const handleClick = async (n: Notificacion) => {
    if (!n.leida) await marcarLeida(n.id);
    if (n.enlace) navigate(n.enlace);
  };

  const noLeidas = notificaciones.filter(n => !n.leida).length;

  const filtradas = notificaciones;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-3">
            <Bell size={24} className="text-blue-400" />
            Notificaciones
          </h1>
          <p className="text-slate-400 text-sm mt-1">
            {noLeidas > 0 ? `${noLeidas} sin leer` : 'Todo al dia'}
          </p>
        </div>
        <button onClick={marcarTodasLeidas} disabled={marcandoTodas || noLeidas === 0}
          className="flex items-center gap-2 px-4 py-2.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white rounded-lg transition-colors text-sm font-medium border border-slate-700">
          {marcandoTodas ? <Loader2 size={14} className="animate-spin" /> : <CheckCheck size={14} />}
          Marcar todas como leidas
        </button>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 bg-slate-900 border border-slate-800 rounded-lg p-1 w-fit">
        {([
          { key: 'todas' as Filtro, label: 'Todas' },
          { key: 'no_leidas' as Filtro, label: 'No leidas' },
          { key: 'leidas' as Filtro, label: 'Leidas' },
        ]).map(f => (
          <button key={f.key} onClick={() => setFiltro(f.key)}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${filtro === f.key ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'}`}>
            {f.label}
            {f.key === 'no_leidas' && noLeidas > 0 && (
              <span className="ml-1.5 text-[10px] bg-blue-500/30 text-blue-300 px-1.5 py-0.5 rounded-full">{noLeidas}</span>
            )}
          </button>
        ))}
      </div>

      {/* Notification List */}
      <div className="space-y-2">
        {filtradas.length === 0 && !loading && (
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-12 text-center">
            <BellOff size={40} className="text-slate-700 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">
              {filtro === 'no_leidas' ? 'No hay notificaciones sin leer' : filtro === 'leidas' ? 'No hay notificaciones leidas' : 'No hay notificaciones'}
            </p>
          </div>
        )}

        {filtradas.map(n => (
          <div key={n.id} onClick={() => handleClick(n)}
            className={`flex items-start gap-4 p-4 rounded-xl border transition-all cursor-pointer group ${
              n.leida
                ? 'bg-slate-900 border-slate-800 hover:border-slate-700'
                : 'bg-slate-900/80 border-blue-500/30 hover:border-blue-500/50'
            }`}>
            {/* Unread dot */}
            <div className="pt-1 shrink-0">
              {!n.leida ? (
                <div className="w-2.5 h-2.5 rounded-full bg-blue-500 animate-pulse" />
              ) : (
                <div className="w-2.5 h-2.5 rounded-full bg-slate-700" />
              )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-3">
                <h3 className={`text-sm font-medium truncate ${n.leida ? 'text-slate-300' : 'text-white'}`}>
                  {n.titulo}
                </h3>
                <span className="text-[10px] text-slate-600 shrink-0 flex items-center gap-1">
                  <Clock size={10} />
                  {tiempoRelativo(n.createdAt)}
                </span>
              </div>
              <p className={`text-sm mt-1 line-clamp-2 ${n.leida ? 'text-slate-500' : 'text-slate-400'}`}>
                {n.mensaje}
              </p>
              {n.enlace && (
                <span className="inline-flex items-center gap-1 text-[10px] text-blue-400 mt-2 opacity-0 group-hover:opacity-100 transition-opacity">
                  <ExternalLink size={10} /> Ver detalle
                </span>
              )}
            </div>

            {/* Actions */}
            <div className="shrink-0 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
              {!n.leida && (
                <button onClick={() => marcarLeida(n.id)} title="Marcar como leida"
                  className="p-1.5 text-slate-500 hover:text-green-400 rounded transition-colors">
                  <Check size={14} />
                </button>
              )}
            </div>
          </div>
        ))}

        {/* Loading */}
        {loading && (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={20} className="animate-spin text-blue-400" />
          </div>
        )}

        {/* Load more */}
        {!loading && hayMas && filtradas.length > 0 && (
          <button onClick={cargarMas}
            className="w-full flex items-center justify-center gap-2 py-3 text-sm text-slate-400 hover:text-white bg-slate-900 border border-slate-800 rounded-xl hover:border-slate-700 transition-colors">
            <ChevronDown size={16} /> Cargar mas
          </button>
        )}
      </div>
    </div>
  );
}
