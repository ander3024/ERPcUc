import { useState, useEffect } from 'react';
import { Bot, Loader2, Play, DollarSign, Package, ShieldAlert, PartyPopper, Clock, Plus, Trash2, X, Zap, ToggleLeft, ToggleRight, Mail, Bell, FileText, AlertTriangle } from 'lucide-react';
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

const EVENTOS = [
  { value: 'factura_vencida', label: 'Factura vence', icon: '📄' },
  { value: 'stock_minimo', label: 'Stock bajo mínimo', icon: '📦' },
  { value: 'presupuesto_sin_respuesta', label: 'Presupuesto sin respuesta', icon: '⏰' },
  { value: 'pedido_retrasado', label: 'Pedido retrasado', icon: '🚚' },
  { value: 'cobro_pendiente', label: 'Cobro pendiente', icon: '💰' },
  { value: 'cliente_inactivo', label: 'Cliente inactivo', icon: '👤' },
];

const ACCIONES = [
  { value: 'notificacion', label: 'Crear notificación', icon: Bell },
  { value: 'email', label: 'Enviar email', icon: Mail },
  { value: 'cambiar_estado', label: 'Cambiar estado', icon: FileText },
  { value: 'alerta', label: 'Alerta crítica', icon: AlertTriangle },
];

interface Regla {
  id: string;
  nombre: string;
  activa: boolean;
  evento: string;
  condicion: any;
  accion: any;
  ultimaEjec?: string;
}

type TabKey = 'misiones' | 'reglas';

export default function AutopilotPage() {
  const [estado, setEstado] = useState<any>(null);
  const [ejecutando, setEjecutando] = useState(false);
  const [resultados, setResultados] = useState<any[] | null>(null);
  const [config, setConfig] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('autopilot_config') || '{}'); } catch { return {}; }
  });
  const [tab, setTab] = useState<TabKey>('misiones');
  const [reglas, setReglas] = useState<Regla[]>([]);
  const [loadingReglas, setLoadingReglas] = useState(false);
  const [showNewRule, setShowNewRule] = useState(false);
  const [ruleForm, setRuleForm] = useState({ nombre: '', evento: 'factura_vencida', condicionDias: '7', accionTipo: 'notificacion', accionMensaje: '' });
  const [savingRule, setSavingRule] = useState(false);

  useEffect(() => {
    fetch(API + '/autopilot/estado', { headers: hdrs() }).then(r => r.json()).then(d => setEstado(d)).catch(() => {});
    cargarReglas();
  }, []);

  const cargarReglas = async () => {
    setLoadingReglas(true);
    try {
      const r = await fetch(API + '/automatizaciones', { headers: hdrs() });
      if (r.ok) setReglas(await r.json());
    } catch {} finally { setLoadingReglas(false); }
  };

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
    } finally { setEjecutando(false); }
  };

  const guardarRegla = async () => {
    if (!ruleForm.nombre.trim()) return toast.error('Nombre requerido');
    setSavingRule(true);
    try {
      const body = {
        nombre: ruleForm.nombre,
        evento: ruleForm.evento,
        condicion: { dias: parseInt(ruleForm.condicionDias) || 7 },
        accion: { tipo: ruleForm.accionTipo, mensaje: ruleForm.accionMensaje || ruleForm.nombre },
      };
      const r = await fetch(API + '/automatizaciones', { method: 'POST', headers: hdrs(), body: JSON.stringify(body) });
      if (!r.ok) throw new Error();
      toast.success('Regla creada');
      setShowNewRule(false);
      setRuleForm({ nombre: '', evento: 'factura_vencida', condicionDias: '7', accionTipo: 'notificacion', accionMensaje: '' });
      cargarReglas();
    } catch { toast.error('Error al crear regla'); }
    finally { setSavingRule(false); }
  };

  const toggleRegla = async (regla: Regla) => {
    try {
      await fetch(API + '/automatizaciones/' + regla.id, {
        method: 'PUT', headers: hdrs(), body: JSON.stringify({ activa: !regla.activa }),
      });
      setReglas(prev => prev.map(r => r.id === regla.id ? { ...r, activa: !r.activa } : r));
    } catch { toast.error('Error al cambiar estado'); }
  };

  const eliminarRegla = async (id: string) => {
    try {
      await fetch(API + '/automatizaciones/' + id, { method: 'DELETE', headers: hdrs() });
      setReglas(prev => prev.filter(r => r.id !== id));
      toast.success('Regla eliminada');
    } catch { toast.error('Error al eliminar'); }
  };

  const tiempoDesde = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const horas = Math.floor(diff / (1000 * 60 * 60));
    if (horas < 1) return 'hace menos de 1 hora';
    if (horas < 24) return 'hace ' + horas + ' horas';
    return 'hace ' + Math.floor(horas / 24) + ' dias';
  };

  return (
    <div className="max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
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
        <div className="flex items-center gap-2 mb-4 text-sm text-slate-400">
          <Clock className="w-4 h-4" />
          Ultima ejecucion: {tiempoDesde(estado.ultimaEjecucion)}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-slate-700">
        <button onClick={() => setTab('misiones')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 flex items-center gap-2 transition-colors ${tab === 'misiones' ? 'border-purple-500 text-purple-400' : 'border-transparent text-slate-400 hover:text-white'}`}>
          <Bot className="w-4 h-4" />Misiones predefinidas
        </button>
        <button onClick={() => setTab('reglas')}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 flex items-center gap-2 transition-colors ${tab === 'reglas' ? 'border-purple-500 text-purple-400' : 'border-transparent text-slate-400 hover:text-white'}`}>
          <Zap className="w-4 h-4" />Reglas personalizadas
          {reglas.length > 0 && <span className="text-xs bg-slate-800 px-1.5 py-0.5 rounded">{reglas.length}</span>}
        </button>
      </div>

      {/* Misiones Tab */}
      {tab === 'misiones' && (
        <>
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
        </>
      )}

      {/* Reglas Tab */}
      {tab === 'reglas' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-slate-400">Define reglas que se ejecutan cuando ocurren eventos en tu ERP</p>
            <button onClick={() => setShowNewRule(true)}
              className="px-4 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded-lg inline-flex items-center gap-2 text-sm transition-colors">
              <Plus className="w-4 h-4" />Nueva regla
            </button>
          </div>

          {loadingReglas ? (
            <div className="flex justify-center py-12"><Loader2 className="w-6 h-6 text-purple-400 animate-spin" /></div>
          ) : reglas.length === 0 ? (
            <div className="bg-slate-900 border border-slate-700 border-dashed rounded-xl p-12 text-center">
              <Zap className="w-10 h-10 text-slate-600 mx-auto mb-3" />
              <p className="text-slate-400">No hay reglas personalizadas</p>
              <p className="text-sm text-slate-500 mt-1">Crea tu primera regla de automatización</p>
              <button onClick={() => setShowNewRule(true)}
                className="mt-4 px-4 py-2 bg-purple-600/20 text-purple-400 rounded-lg text-sm hover:bg-purple-600/30 transition-colors">
                <Plus className="w-4 h-4 inline mr-1" />Crear regla
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {reglas.map(regla => {
                const evento = EVENTOS.find(e => e.value === regla.evento);
                const accion = ACCIONES.find(a => a.value === regla.accion?.tipo);
                const AccIcon = accion?.icon || Bell;
                return (
                  <div key={regla.id} className={`bg-slate-900 border rounded-xl p-4 transition-colors ${regla.activa ? 'border-slate-700' : 'border-slate-800 opacity-60'}`}>
                    <div className="flex items-center gap-4">
                      <button onClick={() => toggleRegla(regla)} className="shrink-0">
                        {regla.activa
                          ? <ToggleRight className="w-8 h-8 text-green-400" />
                          : <ToggleLeft className="w-8 h-8 text-slate-600" />
                        }
                      </button>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="text-white font-medium truncate">{regla.nombre}</h3>
                          {regla.activa && <span className="text-[10px] px-1.5 py-0.5 bg-green-500/10 text-green-400 rounded-full">Activa</span>}
                        </div>
                        <div className="flex items-center gap-3 mt-1 text-xs text-slate-500">
                          <span className="flex items-center gap-1">
                            <span>{evento?.icon || '⚡'}</span>{evento?.label || regla.evento}
                          </span>
                          <span className="text-slate-700">→</span>
                          <span className="flex items-center gap-1">
                            <AccIcon className="w-3 h-3" />{accion?.label || regla.accion?.tipo}
                          </span>
                          {regla.condicion?.dias && <span className="text-slate-600">({regla.condicion.dias} días)</span>}
                        </div>
                        {regla.ultimaEjec && (
                          <div className="text-[10px] text-slate-600 mt-1">Última: {tiempoDesde(regla.ultimaEjec)}</div>
                        )}
                      </div>
                      <button onClick={() => eliminarRegla(regla.id)}
                        className="p-2 text-slate-600 hover:text-red-400 transition-colors shrink-0">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* New Rule Modal */}
      {showNewRule && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowNewRule(false)} />
          <div className="relative w-full max-w-lg mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
              <h3 className="text-white font-semibold flex items-center gap-2"><Zap className="w-5 h-5 text-purple-400" />Nueva regla</h3>
              <button onClick={() => setShowNewRule(false)} className="p-1 text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Nombre de la regla</label>
                <input type="text" value={ruleForm.nombre} onChange={e => setRuleForm({ ...ruleForm, nombre: e.target.value })}
                  placeholder="Ej: Recordar facturas a 7 días" autoFocus
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Cuando ocurra...</label>
                <select value={ruleForm.evento} onChange={e => setRuleForm({ ...ruleForm, evento: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500">
                  {EVENTOS.map(e => <option key={e.value} value={e.value}>{e.icon} {e.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Condición (días)</label>
                <input type="number" min="1" value={ruleForm.condicionDias} onChange={e => setRuleForm({ ...ruleForm, condicionDias: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500" />
                <p className="text-xs text-slate-500 mt-1">Ej: disparar cuando falten X días para el vencimiento</p>
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Acción a ejecutar</label>
                <div className="grid grid-cols-2 gap-2">
                  {ACCIONES.map(a => {
                    const Icon = a.icon;
                    return (
                      <button key={a.value} onClick={() => setRuleForm({ ...ruleForm, accionTipo: a.value })}
                        className={`p-3 rounded-xl border text-left flex items-center gap-2 text-sm transition-all ${
                          ruleForm.accionTipo === a.value
                            ? 'border-purple-500 bg-purple-500/10 text-purple-400'
                            : 'border-slate-700 bg-slate-800 text-slate-400 hover:border-slate-600'
                        }`}>
                        <Icon className="w-4 h-4" />{a.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Mensaje (opcional)</label>
                <input type="text" value={ruleForm.accionMensaje} onChange={e => setRuleForm({ ...ruleForm, accionMensaje: e.target.value })}
                  placeholder="Mensaje personalizado"
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-purple-500" />
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-700 flex justify-end gap-2">
              <button onClick={() => setShowNewRule(false)} className="px-4 py-2 text-slate-400 hover:text-white text-sm">Cancelar</button>
              <button onClick={guardarRegla} disabled={savingRule}
                className="px-6 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-xl text-sm inline-flex items-center gap-2">
                {savingRule ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}Crear regla
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
