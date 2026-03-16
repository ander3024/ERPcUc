import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Users, Package, FileText, Building2,
  ArrowRight, ArrowLeft, CheckCircle, X, Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';

const ONBOARDING_KEY = 'nexo_onboarding_done';
const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

interface OnboardingState {
  completado: boolean;
  pasos: {
    empresa: boolean;
    primerCliente: boolean;
    primerArticulo: boolean;
    primeraFactura: boolean;
  };
  porcentaje: number;
}

export function Onboarding() {
  const [visible, setVisible] = useState(false);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(true);
  const [estado, setEstado] = useState<OnboardingState | null>(null);
  const [saving, setSaving] = useState(false);
  const navigate = useNavigate();

  // Form states
  const [empresa, setEmpresa] = useState({ nombre: '', nif: '', email: '', telefono: '', direccion: '', ciudad: '', codigoPostal: '' });
  const [cliente, setCliente] = useState({ nombre: '', email: '', telefono: '', cifNif: '' });
  const [articulo, setArticulo] = useState({ nombre: '', pvp: '', tipo: 'producto' });

  useEffect(() => {
    if (localStorage.getItem(ONBOARDING_KEY) === 'true') return;

    fetch(API + '/config/onboarding-estado', { headers: hdrs() })
      .then(r => r.json())
      .then(d => {
        setEstado(d);
        if (!d.completado) setVisible(true);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const close = (force?: boolean) => {
    if (force) {
      localStorage.setItem(ONBOARDING_KEY, 'true');
      setVisible(false);
    }
  };

  const confirmarCerrar = () => {
    if (confirm('Seguro? Puedes completar el onboarding mas tarde en Configuracion.')) {
      close(true);
    }
  };

  const guardarEmpresa = async () => {
    if (!empresa.nombre) return toast.error('Nombre de empresa requerido');
    setSaving(true);
    try {
      await fetch(API + '/config', {
        method: 'PUT',
        headers: hdrs(),
        body: JSON.stringify({
          nombre: empresa.nombre,
          cif: empresa.nif,
          email: empresa.email,
          telefono: empresa.telefono,
          direccion: empresa.direccion,
          ciudad: empresa.ciudad,
          codigoPostal: empresa.codigoPostal,
        }),
      });
      toast.success('Datos de empresa guardados');
      setStep(1);
    } catch { toast.error('Error al guardar'); }
    finally { setSaving(false); }
  };

  const guardarCliente = async () => {
    if (!cliente.nombre) return toast.error('Nombre de cliente requerido');
    setSaving(true);
    try {
      await fetch(API + '/clientes', { method: 'POST', headers: hdrs(), body: JSON.stringify(cliente) });
      toast.success('Cliente creado');
      setStep(2);
    } catch { toast.error('Error al guardar'); }
    finally { setSaving(false); }
  };

  const guardarArticulo = async () => {
    if (!articulo.nombre) return toast.error('Nombre de articulo requerido');
    setSaving(true);
    try {
      await fetch(API + '/articulos', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ nombre: articulo.nombre, precioVenta: parseFloat(articulo.pvp) || 0, tipo: articulo.tipo === 'servicio' ? 'SERVICIO' : 'PRODUCTO' }),
      });
      toast.success('Articulo creado');
      setStep(3);
    } catch { toast.error('Error al guardar'); }
    finally { setSaving(false); }
  };

  const finalizar = () => {
    localStorage.setItem(ONBOARDING_KEY, 'true');
    setVisible(false);
    navigate('/dashboard');
  };

  if (!visible) return null;

  const STEPS = [
    { icon: Building2, color: 'blue', title: 'Datos de tu empresa' },
    { icon: Users, color: 'green', title: 'Tu primer cliente' },
    { icon: Package, color: 'orange', title: 'Tu primer articulo' },
    { icon: FileText, color: 'purple', title: 'Casi listo' },
    { icon: CheckCircle, color: 'yellow', title: 'Listo!' },
  ];

  const current = STEPS[step];
  const Icon = current.icon;
  const porcentaje = Math.round(((step) / (STEPS.length - 1)) * 100);

  const colorClasses: Record<string, { bg: string; icon: string; ring: string }> = {
    blue: { bg: 'bg-blue-500/10', icon: 'text-blue-400', ring: 'ring-blue-500/30' },
    green: { bg: 'bg-green-500/10', icon: 'text-green-400', ring: 'ring-green-500/30' },
    orange: { bg: 'bg-orange-500/10', icon: 'text-orange-400', ring: 'ring-orange-500/30' },
    purple: { bg: 'bg-purple-500/10', icon: 'text-purple-400', ring: 'ring-purple-500/30' },
    yellow: { bg: 'bg-yellow-500/10', icon: 'text-yellow-400', ring: 'ring-yellow-500/30' },
  };
  const c = colorClasses[current.color];

  const inputClass = 'w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 placeholder-slate-500';

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div className="relative w-full max-w-2xl mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-700/50">
          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="NEXO" className="w-6 h-6" />
            <span className="text-sm font-semibold text-white">Bienvenido a NEXO</span>
          </div>
          <button onClick={confirmarCerrar} className="p-1 text-slate-500 hover:text-white rounded"><X size={16} /></button>
        </div>

        {/* Progress */}
        <div className="flex gap-1.5 px-6 pt-4">
          {STEPS.map((_, i) => (
            <div key={i} className={`h-1.5 flex-1 rounded-full transition-all ${i <= step ? 'bg-blue-500' : 'bg-slate-700'}`} />
          ))}
        </div>
        <div className="px-6 mt-2 text-xs text-slate-500">{porcentaje}% completado</div>

        {/* Content */}
        <div className="px-6 py-6">
          <div className="text-center mb-6">
            <div className={`w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center ring-2 ${c.bg} ${c.ring}`}>
              <Icon size={28} className={c.icon} />
            </div>
            <h2 className="text-xl font-bold text-white">{current.title}</h2>
          </div>

          {/* Step 0: Empresa */}
          {step === 0 && (
            <div className="grid grid-cols-2 gap-4 max-w-lg mx-auto">
              <div className="col-span-2">
                <label className="block text-sm text-slate-400 mb-1">Nombre de empresa</label>
                <input type="text" value={empresa.nombre} onChange={e => setEmpresa({ ...empresa, nombre: e.target.value })} placeholder="Mi Empresa S.L." className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">NIF/CIF</label>
                <input type="text" value={empresa.nif} onChange={e => setEmpresa({ ...empresa, nif: e.target.value })} placeholder="B12345678" className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Email</label>
                <input type="email" value={empresa.email} onChange={e => setEmpresa({ ...empresa, email: e.target.value })} placeholder="info@empresa.com" className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Telefono</label>
                <input type="text" value={empresa.telefono} onChange={e => setEmpresa({ ...empresa, telefono: e.target.value })} placeholder="912345678" className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Ciudad</label>
                <input type="text" value={empresa.ciudad} onChange={e => setEmpresa({ ...empresa, ciudad: e.target.value })} placeholder="Madrid" className={inputClass} />
              </div>
            </div>
          )}

          {/* Step 1: Cliente */}
          {step === 1 && (
            <div className="grid grid-cols-2 gap-4 max-w-lg mx-auto">
              <div className="col-span-2">
                <label className="block text-sm text-slate-400 mb-1">Nombre del cliente</label>
                <input type="text" value={cliente.nombre} onChange={e => setCliente({ ...cliente, nombre: e.target.value })} placeholder="Empresa Cliente S.A." className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Email</label>
                <input type="email" value={cliente.email} onChange={e => setCliente({ ...cliente, email: e.target.value })} placeholder="cliente@email.com" className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Telefono</label>
                <input type="text" value={cliente.telefono} onChange={e => setCliente({ ...cliente, telefono: e.target.value })} placeholder="912345678" className={inputClass} />
              </div>
              <div className="col-span-2">
                <label className="block text-sm text-slate-400 mb-1">NIF/CIF</label>
                <input type="text" value={cliente.cifNif} onChange={e => setCliente({ ...cliente, cifNif: e.target.value })} placeholder="B12345678" className={inputClass} />
              </div>
            </div>
          )}

          {/* Step 2: Articulo */}
          {step === 2 && (
            <div className="max-w-lg mx-auto space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Nombre del articulo o servicio</label>
                <input type="text" value={articulo.nombre} onChange={e => setArticulo({ ...articulo, nombre: e.target.value })} placeholder="Servicio de consultoria" className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Precio de venta</label>
                <input type="number" step="0.01" value={articulo.pvp} onChange={e => setArticulo({ ...articulo, pvp: e.target.value })} placeholder="100.00" className={inputClass} />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-2">Tipo</label>
                <div className="flex gap-3">
                  {['producto', 'servicio'].map(t => (
                    <button key={t} onClick={() => setArticulo({ ...articulo, tipo: t })}
                      className={`flex-1 p-3 rounded-xl border text-center text-sm transition-colors capitalize ${articulo.tipo === t ? 'bg-blue-500/10 border-blue-500/50 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700'}`}>
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Almost done */}
          {step === 3 && (
            <div className="text-center max-w-md mx-auto">
              <p className="text-slate-400 mb-6">Ya tienes los datos basicos configurados. Puedes crear tu primera factura desde el modulo de Ventas.</p>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <button onClick={() => { close(true); navigate('/ventas/facturas'); }}
                  className="p-3 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-300 transition-colors">
                  Crear factura ahora
                </button>
                <button onClick={() => setStep(4)}
                  className="p-3 bg-blue-600 hover:bg-blue-500 rounded-xl text-white transition-colors">
                  Continuar
                </button>
              </div>
            </div>
          )}

          {/* Step 4: Done! */}
          {step === 4 && (
            <div className="text-center max-w-md mx-auto">
              <p className="text-slate-400 mb-6">NEXO esta listo para tu empresa. Tienes acceso a todas las funcionalidades.</p>
              <div className="grid grid-cols-2 gap-3 text-sm mb-4">
                {[
                  { label: 'Dashboard', path: '/dashboard' },
                  { label: 'Clientes', path: '/clientes' },
                  { label: 'Facturas', path: '/ventas/facturas' },
                  { label: 'Configuracion', path: '/config' },
                ].map(l => (
                  <button key={l.path} onClick={() => { close(true); navigate(l.path); }}
                    className="p-3 bg-slate-800 hover:bg-slate-700 rounded-xl text-slate-300 transition-colors">
                    {l.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-slate-700/50 bg-slate-800/30">
          <div className="text-xs text-slate-500">Paso {step + 1} de {STEPS.length}</div>
          <div className="flex gap-2">
            {step > 0 && step < 4 && (
              <button onClick={() => setStep(s => s - 1)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">
                <ArrowLeft size={14} className="inline mr-1" /> Anterior
              </button>
            )}
            {step === 0 && (
              <button onClick={guardarEmpresa} disabled={saving}
                className="flex items-center gap-2 px-5 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-500 transition-colors disabled:opacity-50">
                {saving ? <Loader2 size={14} className="animate-spin" /> : null} Guardar y continuar <ArrowRight size={14} />
              </button>
            )}
            {step === 1 && (
              <>
                <button onClick={() => setStep(2)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">Lo hare despues</button>
                <button onClick={guardarCliente} disabled={saving}
                  className="flex items-center gap-2 px-5 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-500 transition-colors disabled:opacity-50">
                  {saving ? <Loader2 size={14} className="animate-spin" /> : null} Crear cliente <ArrowRight size={14} />
                </button>
              </>
            )}
            {step === 2 && (
              <>
                <button onClick={() => setStep(3)} className="px-4 py-2 text-sm text-slate-400 hover:text-white transition-colors">Lo hare despues</button>
                <button onClick={guardarArticulo} disabled={saving}
                  className="flex items-center gap-2 px-5 py-2 text-sm bg-orange-600 text-white rounded-lg hover:bg-orange-500 transition-colors disabled:opacity-50">
                  {saving ? <Loader2 size={14} className="animate-spin" /> : null} Crear articulo <ArrowRight size={14} />
                </button>
              </>
            )}
            {step === 4 && (
              <button onClick={finalizar}
                className="flex items-center gap-2 px-6 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-500 transition-colors">
                <CheckCircle size={14} /> Entrar al dashboard
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ResetOnboarding() {
  return (
    <button
      onClick={() => { localStorage.removeItem('nexo_onboarding_done'); window.location.reload(); }}
      className="text-sm text-blue-400 hover:text-blue-300 transition-colors"
    >
      Volver a ver el onboarding
    </button>
  );
}
