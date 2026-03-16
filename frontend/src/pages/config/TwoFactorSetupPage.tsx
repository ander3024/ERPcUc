import { useState, useEffect } from 'react';
import { ShieldCheck, ShieldOff, Loader2, Copy, Check } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

export default function TwoFactorSetupPage() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [qrCode, setQrCode] = useState('');
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [copied, setCopied] = useState(false);
  const [disableCode, setDisableCode] = useState('');

  const fetchStatus = async () => {
    try {
      const r = await fetch(API + '/auth/2fa/status', { headers: hdrs() });
      const d = await r.json();
      setEnabled(d.enabled);
    } catch {} finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchStatus(); }, []);

  const handleSetup = async () => {
    try {
      setLoading(true);
      const r = await fetch(API + '/auth/2fa/setup', { method: 'POST', headers: hdrs() });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setQrCode(d.qrCode);
      setSecret(d.secret);
    } catch (e: any) {
      toast.error(e.message || 'Error configurando 2FA');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    try {
      const r = await fetch(API + '/auth/2fa/verify', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ code }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      toast.success('2FA activado correctamente');
      setEnabled(true);
      setQrCode('');
      setSecret('');
      setCode('');
    } catch (e: any) {
      toast.error(e.message || 'Código incorrecto');
    } finally {
      setVerifying(false);
    }
  };

  const handleDisable = async () => {
    setVerifying(true);
    try {
      const r = await fetch(API + '/auth/2fa/disable', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ code: disableCode }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      toast.success('2FA desactivado');
      setEnabled(false);
      setDisableCode('');
    } catch (e: any) {
      toast.error(e.message || 'Código incorrecto');
    } finally {
      setVerifying(false);
    }
  };

  const copySecret = () => {
    navigator.clipboard.writeText(secret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto p-6">
      <div className="flex items-center gap-3 mb-8">
        <div className="w-12 h-12 rounded-xl bg-blue-500/10 flex items-center justify-center ring-2 ring-blue-500/30">
          <ShieldCheck className="w-6 h-6 text-blue-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">Autenticación de dos factores</h1>
          <p className="text-sm text-slate-400">Protege tu cuenta con un código temporal (TOTP)</p>
        </div>
      </div>

      {enabled ? (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-green-400" />
            </div>
            <div>
              <p className="text-white font-medium">2FA activado</p>
              <p className="text-sm text-slate-400">Tu cuenta está protegida con autenticación de dos factores</p>
            </div>
          </div>
          <div className="mt-6 pt-6 border-t border-slate-700">
            <p className="text-sm text-slate-400 mb-3">Para desactivar 2FA, introduce tu código actual:</p>
            <div className="flex gap-3">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={disableCode}
                onChange={e => setDisableCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-center font-mono tracking-widest focus:outline-none focus:border-red-500"
              />
              <button
                onClick={handleDisable}
                disabled={disableCode.length !== 6 || verifying}
                className="px-4 py-2.5 bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white rounded-xl flex items-center gap-2 transition-colors"
              >
                <ShieldOff className="w-4 h-4" />
                Desactivar
              </button>
            </div>
          </div>
        </div>
      ) : qrCode ? (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
          <div className="space-y-6">
            <div>
              <h3 className="text-white font-medium mb-1">Paso 1: Escanea el código QR</h3>
              <p className="text-sm text-slate-400 mb-4">
                Abre tu aplicación de autenticación (Google Authenticator, Authy, etc.) y escanea este código:
              </p>
              <div className="flex justify-center">
                <div className="bg-white p-4 rounded-xl">
                  <img src={qrCode} alt="QR Code" className="w-48 h-48" />
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-white font-medium mb-1">O introduce la clave manualmente:</h3>
              <div className="flex items-center gap-2 mt-2">
                <code className="flex-1 bg-slate-800 border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-blue-400 font-mono break-all">
                  {secret}
                </code>
                <button onClick={copySecret} className="p-2.5 bg-slate-800 border border-slate-700 rounded-lg hover:bg-slate-700 text-slate-400 hover:text-white transition-colors">
                  {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <h3 className="text-white font-medium mb-1">Paso 2: Introduce el código de verificación</h3>
              <p className="text-sm text-slate-400 mb-3">
                Escribe el código de 6 dígitos que muestra tu aplicación:
              </p>
              <div className="flex gap-3">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={code}
                  onChange={e => setCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-white text-center text-xl font-mono tracking-[0.5em] focus:outline-none focus:border-blue-500"
                />
                <button
                  onClick={handleVerify}
                  disabled={code.length !== 6 || verifying}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold rounded-xl flex items-center gap-2 transition-colors"
                >
                  {verifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  Activar
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center">
          <div className="w-20 h-20 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-4">
            <ShieldOff className="w-10 h-10 text-slate-500" />
          </div>
          <h3 className="text-white font-medium mb-2">2FA no activado</h3>
          <p className="text-sm text-slate-400 mb-6 max-w-sm mx-auto">
            Activa la autenticación de dos factores para añadir una capa extra de seguridad a tu cuenta.
          </p>
          <button
            onClick={handleSetup}
            className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold rounded-xl inline-flex items-center gap-2 transition-colors shadow-lg shadow-blue-600/20"
          >
            <ShieldCheck className="w-5 h-5" />
            Configurar 2FA
          </button>
        </div>
      )}
    </div>
  );
}
