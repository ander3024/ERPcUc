import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [needs2FA, setNeeds2FA] = useState(false);
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password, needs2FA ? twoFactorCode : undefined);
      navigate('/dashboard');
    } catch (err: any) {
      if (err.requiresTwoFactor) {
        setNeeds2FA(true);
        toast('Introduce el código de tu app de autenticación', { icon: '🔐' });
      } else {
        toast.error(err.response?.data?.error || 'Credenciales incorrectas');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[linear-gradient(rgba(59,130,246,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(59,130,246,0.03)_1px,transparent_1px)] bg-[size:64px_64px]" />
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="relative w-full max-w-md">
        <div className="text-center mb-8">
          <img src="/logo.svg" alt="NEXO" className="w-16 h-16 mx-auto mb-4" />
          <h1 className="text-3xl font-bold text-white tracking-tight">NEXO</h1>
          <p className="text-slate-500 mt-1 text-sm">Sistema de Gestion</p>
        </div>
        <div className="bg-slate-900/80 backdrop-blur border border-slate-800 rounded-2xl p-8 shadow-2xl">
          <h2 className="text-xl font-semibold text-white mb-6">
            {needs2FA ? 'Verificación 2FA' : 'Iniciar sesión'}
          </h2>
          <form onSubmit={handleSubmit} className="space-y-5">
            {!needs2FA ? (
              <>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">Correo electrónico</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoFocus
                    placeholder="admin@miempresa.com"
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-400 mb-2">Contraseña</label>
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
                    placeholder="••••••••"
                    className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors text-sm" />
                </div>
              </>
            ) : (
              <div>
                <div className="flex items-center justify-center mb-4">
                  <div className="w-16 h-16 rounded-2xl bg-blue-500/10 flex items-center justify-center ring-2 ring-blue-500/30">
                    <ShieldCheck className="w-8 h-8 text-blue-400" />
                  </div>
                </div>
                <p className="text-sm text-slate-400 text-center mb-4">
                  Introduce el código de 6 dígitos de tu aplicación de autenticación
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={twoFactorCode}
                  onChange={e => setTwoFactorCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  autoFocus
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-4 text-white text-center text-2xl tracking-[0.5em] font-mono placeholder-slate-600 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => { setNeeds2FA(false); setTwoFactorCode(''); }}
                  className="w-full text-sm text-slate-500 hover:text-slate-300 mt-3 transition-colors"
                >
                  Volver al inicio de sesión
                </button>
              </div>
            )}
            <button type="submit" disabled={loading || (needs2FA && twoFactorCode.length !== 6)}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 text-white font-semibold py-3 rounded-xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 mt-2">
              {loading ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Verificando...</> : needs2FA ? 'Verificar código' : 'Entrar al sistema'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
