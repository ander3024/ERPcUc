import { useState, useEffect } from 'react';
import { Bot, Loader2, Play, DollarSign, Package, ShieldAlert, PartyPopper, Clock } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const MISIONES = [
  { key: 'cobros', icon: DollarSign, color: 'yellow', nombre: 'Cobros vencidos', desc: 'Detecta facturas vencidas y crea alertas para el equipo de cobros' },
  { key: 'stock', icon: Package, color: 'orange', nombre: 'Stock bajo', desc: 'Alerta cuando un articulo tiene stock por debajo del minimo' },
  { key: 'pedidos', icon: ShieldAlert, color: 'red', nombre: 'Pedidos bloqueados', desc: 'Detecta clientes con multiples facturas vencidas y sugiere bloqueo' },
  { key: 'felicitaciones', icon: PartyPopper, color: 'green', nombre: 'Felicitaciones', desc: 'Detecta aniversarios de clientes para fidelizacion' },
];

const colorMap: Record<string, { bg: string; text: string }> = {
  yellow: { bg: 'bg-yellow-500/10', text: 'text-yellow-400' },
  orange: { bg: 'bg-orange-500/10', text: 'text-orange-400' },
  red: { bg: 'bg-red-500/10', text: 'text-red-400' },
  green: { bg: 'bg-green-500/10', text: 'text-green-400' },
};

export default function AutopilotPage() {
  const [estado, setEstado] = useState<any>(null);
  const [ejecutando, setEjecutando] = useState(false);
  const [resultados, setResultados] = useState<any[] | null>(null);
  const [config, setConfig] = useState<Record<string, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem('autopilot_config') || '{}');
    } catch {
      return {};
    }
  });

  useEffect(() => {
    fetch(API + '/autopilot/estado', { headers: hdrs() })
      .then(r => r.json())
      .then(d => setEstado(d))
      .catch(() => {});
  }, []);

  const toggleMision = (key: string) => {
    const next = { ...config, [key]: !config[key] };
    setConfig(next);
    localStorage.setItem('autopilot_config', JSON.stringify(next));
  };

  const ejecutar = async () => {
    setEjecutando(true);
    try {
      const r = await fetch(API + '/autopilot/ejecutar', { method: 'POST', headers: hdrs() });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setResultados(d.misiones);
      setEstado({ activo: true, ultimaEjecucion: new Date().toISOString() });
      const total = d.misiones.reduce((s: number, m: any) => s + m.notificacionesCreadas, 0);
      toast.success('Autopilot ejecutado: ' + total + ' notificaciones creadas');
    } catch (e: any) {
      toast.error(e.message || 'Error ejecutando autopilot');
    } finally {
      setEjecutando(false);
    }
  };

  const tiempoDesde = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const horas = Math.floor(diff / (1000 * 60 * 60));
    if (horas < 1) return 'hace menos de 1 hora';
    if (horas < 24) return 'hace ' + horas + ' horas';
    return 'hace ' + Math.floor(horas / 24) + ' dias';
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center ring-2 ring-purple-500/30">
            <Bot className="w-6 h-6 text-purple-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-white">NEXO Autopilot</h1>
              <span className="text-xs px-2 py-0.5 bg-green-500/10 text-green-400 rounded-full border border-green-500/20">ACTIVO</span>
            </div>
            <p className="text-sm text-slate-400">Motor de automatizaciones inteligentes</p>
          </div>
        </div>
        <button onClick={ejecutar} disabled={ejecutando}
          className="px-6 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white font-semibold rounded-xl inline-flex items-center gap-2 transition-colors shadow-lg shadow-purple-600/20">
          {ejecutando ? <Loader2 className="w-5 h-5 animate-spin" /> : <Play className="w-5 h-5" />}
          Ejecutar ahora
        </button>
      </div>

      {estado?.ultimaEjecucion && (
        <div className="flex items-center gap-2 mb-6 text-sm text-slate-400">
          <Clock className="w-4 h-4" />
          Ultima ejecucion: {tiempoDesde(estado.ultimaEjecucion)}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
        {MISIONES.map(m => {
          const Icon = m.icon;
          const c = colorMap[m.color];
          const misionResult = resultados?.find(r => r.nombre.toLowerCase().includes(m.key));
          return (
            <div key={m.key} className="bg-slate-900 border border-slate-700 rounded-xl p-5">
              <div className="flex items-start gap-3">
                <div className={'w-10 h-10 rounded-xl ' + c.bg + ' flex items-center justify-center shrink-0'}>
                  <Icon className={'w-5 h-5 ' + c.text} />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <h3 className="text-white font-medium">{m.nombre}</h3>
                    <button onClick={() => toggleMision(m.key)}
                      className={'w-10 h-5 rounded-full transition-colors relative ' + (config[m.key] !== false ? 'bg-blue-600' : 'bg-slate-700')}>
                      <div className={'w-4 h-4 rounded-full bg-white absolute top-0.5 transition-all ' + (config[m.key] !== false ? 'left-5' : 'left-0.5')} />
                    </button>
                  </div>
                  <p className="text-sm text-slate-400 mt-1">{m.desc}</p>
                  {misionResult && (
                    <div className="mt-2 text-xs">
                      <span className="text-green-400">{misionResult.notificacionesCreadas} notificaciones</span>
                      {misionResult.errores.length > 0 && <span className="text-red-400 ml-2">{misionResult.errores.length} errores</span>}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-slate-900 border border-slate-700 rounded-xl p-5">
        <h3 className="text-white font-medium mb-2">Proxima ejecucion automatica</h3>
        <p className="text-sm text-slate-400">Se ejecuta automaticamente cada 24 horas</p>
      </div>
    </div>
  );
}
