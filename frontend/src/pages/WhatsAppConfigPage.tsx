import { useState, useEffect } from 'react';
import { api } from '../services/api';
import toast from 'react-hot-toast';
import { CheckCircle, XCircle, Eye, EyeOff, Copy, MessageCircle } from 'lucide-react';

export default function WhatsAppConfigPage() {
  const [config, setConfig] = useState<any>(null);
  const [form, setForm] = useState({ phoneNumberId: '', accessToken: '', businessAccountId: '' });
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<any>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/whatsapp/config').then(r => {
      setConfig(r.data);
      if (r.data.phoneNumberId) setForm(p => ({ ...p, phoneNumberId: r.data.phoneNumberId, businessAccountId: r.data.businessAccountId || '' }));
    }).catch(() => {});
  }, []);

  const handleTest = async () => {
    setTesting(true);
    try {
      const { data } = await api.post('/whatsapp/test');
      setTestResult(data);
      if (data.ok) toast.success('Conexion WhatsApp OK');
      else toast.error(data.error || 'Error');
    } catch (e: any) {
      setTestResult({ ok: false, error: e.message });
    }
    setTesting(false);
  };

  const handleSave = async () => {
    if (!form.phoneNumberId || !form.accessToken) { toast.error('Phone Number ID y Access Token son obligatorios'); return; }
    setSaving(true);
    try {
      await api.post('/whatsapp/config', form);
      toast.success('Configuracion guardada');
      setConfig({ configurado: true, phoneNumberId: form.phoneNumberId });
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error');
    }
    setSaving(false);
  };

  const webhookUrl = `${window.location.origin}/api/whatsapp/webhook/nexo`;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-green-500/20 flex items-center justify-center">
          <MessageCircle size={20} className="text-green-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-white">WhatsApp Business</h1>
          <p className="text-sm text-slate-400">Envia facturas y presupuestos por WhatsApp</p>
        </div>
        <div className="ml-auto">
          {config?.configurado ? (
            <span className="flex items-center gap-2 px-3 py-1.5 bg-green-500/20 text-green-400 rounded-full text-sm"><CheckCircle size={14} /> Conectado</span>
          ) : (
            <span className="flex items-center gap-2 px-3 py-1.5 bg-red-500/20 text-red-400 rounded-full text-sm"><XCircle size={14} /> No configurado</span>
          )}
        </div>
      </div>

      {!config?.configurado && (
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
          <h3 className="text-lg font-semibold text-white mb-4">Como configurar WhatsApp Business API</h3>
          <ol className="space-y-3 text-sm text-slate-300 list-decimal list-inside">
            <li>Crear cuenta en <strong>business.facebook.com</strong></li>
            <li>Ir a <strong>developers.facebook.com</strong> &gt; Mis apps &gt; Crear app &gt; WhatsApp</li>
            <li>Anadir numero de telefono y verificarlo</li>
            <li>Copiar el <strong>Phone Number ID</strong> y <strong>Access Token</strong></li>
            <li>Pegarlos en el formulario de abajo</li>
          </ol>
        </div>
      )}

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5 space-y-4">
        <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Configuracion API</h3>
        <div>
          <label className="block text-sm text-slate-400 mb-1">Phone Number ID</label>
          <input value={form.phoneNumberId} onChange={e => setForm(p => ({ ...p, phoneNumberId: e.target.value }))}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
        </div>
        <div>
          <label className="block text-sm text-slate-400 mb-1">Access Token</label>
          <div className="relative">
            <input type={showToken ? 'text' : 'password'} value={form.accessToken}
              onChange={e => setForm(p => ({ ...p, accessToken: e.target.value }))}
              placeholder={config?.configurado ? 'Dejar vacio para mantener el actual' : ''}
              className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 pr-10 text-white text-sm" />
            <button onClick={() => setShowToken(!showToken)} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white">
              {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        <div>
          <label className="block text-sm text-slate-400 mb-1">Business Account ID (opcional)</label>
          <input value={form.businessAccountId} onChange={e => setForm(p => ({ ...p, businessAccountId: e.target.value }))}
            className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm" />
        </div>

        {testResult && (
          <div className={`flex items-center gap-2 p-3 rounded-lg ${testResult.ok ? 'bg-green-500/10 text-green-400' : 'bg-red-500/10 text-red-400'}`}>
            {testResult.ok ? <CheckCircle size={16} /> : <XCircle size={16} />}
            <span className="text-sm">{testResult.ok ? `Conectado: ${testResult.phone}` : testResult.error}</span>
          </div>
        )}

        <div className="flex gap-2">
          <button onClick={handleSave} disabled={saving}
            className="px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium">
            {saving ? 'Guardando...' : 'Guardar configuracion'}
          </button>
          <button onClick={handleTest} disabled={testing}
            className="px-4 py-2 bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white rounded-lg text-sm">
            {testing ? 'Probando...' : 'Probar conexion'}
          </button>
        </div>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-300 uppercase tracking-wider mb-3">URL del Webhook</h3>
        <p className="text-sm text-slate-400 mb-2">Configura esta URL en Meta Developers &gt; Webhooks &gt; messages</p>
        <div className="flex gap-2">
          <input readOnly value={webhookUrl}
            className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm font-mono" />
          <button onClick={() => { navigator.clipboard.writeText(webhookUrl); toast.success('URL copiada'); }}
            className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm">
            <Copy size={14} /> Copiar
          </button>
        </div>
        <p className="text-xs text-slate-500 mt-2">Verify Token: <code className="text-slate-300">nexo_erp_verify</code></p>
      </div>
    </div>
  );
}