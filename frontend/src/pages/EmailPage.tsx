import { useState, useEffect } from 'react';
import { Mail, Send, Inbox, Loader2, RefreshCw, X } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

interface Email {
  id: string;
  para: string;
  asunto: string;
  cuerpo: string;
  fecha: string;
  cliente?: { nombre: string };
}

export default function EmailPage() {
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Email | null>(null);
  const [showCompose, setShowCompose] = useState(false);
  const [form, setForm] = useState({ para: '', asunto: '', cuerpo: '' });
  const [sending, setSending] = useState(false);
  const [configOk, setConfigOk] = useState<boolean | null>(null);

  useEffect(() => {
    fetch(API + '/email/config', { headers: hdrs() })
      .then(r => r.json())
      .then(d => setConfigOk(d.configurado))
      .catch(() => setConfigOk(false));
    fetchEmails();
  }, []);

  const fetchEmails = async () => {
    setLoading(true);
    try {
      const r = await fetch(API + '/email/bandeja?limite=30', { headers: hdrs() });
      const d = await r.json();
      setEmails(Array.isArray(d) ? d : []);
    } catch {} finally { setLoading(false); }
  };

  const enviar = async () => {
    if (!form.para || !form.asunto) return toast.error('Completa los campos obligatorios');
    setSending(true);
    try {
      const r = await fetch(API + '/email/enviar', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ para: form.para, asunto: form.asunto, cuerpo_html: form.cuerpo }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      toast.success('Email enviado');
      setShowCompose(false);
      setForm({ para: '', asunto: '', cuerpo: '' });
      fetchEmails();
    } catch (e: any) {
      toast.error(e.message || 'Error al enviar');
    } finally { setSending(false); }
  };

  return (
    <div className="h-[calc(100vh-120px)] flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <Mail className="w-6 h-6 text-blue-400" />
          <h1 className="text-xl font-bold text-white">Email</h1>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchEmails} className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-400 rounded-lg transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button onClick={() => setShowCompose(true)}
            className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg inline-flex items-center gap-2 text-sm transition-colors">
            <Send className="w-4 h-4" /> Redactar
          </button>
        </div>
      </div>

      {configOk === false && (
        <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-4 mb-4 text-sm text-yellow-400">
          {"Email no configurado. Ve a Configuracion > Email para conectar tu cuenta."}
        </div>
      )}

      <div className="flex-1 flex gap-4 min-h-0">
        {/* Email list */}
        <div className="w-96 bg-slate-900 border border-slate-700 rounded-xl overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-700/50 flex items-center gap-2">
            <Inbox className="w-4 h-4 text-slate-400" />
            <span className="text-sm font-medium text-white">Bandeja</span>
            <span className="text-xs text-slate-500 ml-auto">{emails.length}</span>
          </div>
          <div className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 text-blue-400 animate-spin" />
              </div>
            ) : emails.length === 0 ? (
              <div className="text-center py-12 text-slate-500 text-sm">No hay emails</div>
            ) : (
              emails.map(e => (
                <button key={e.id} onClick={() => setSelected(e)}
                  className={`w-full text-left px-4 py-3 border-b border-slate-800 hover:bg-slate-800/50 transition-colors ${selected?.id === e.id ? 'bg-slate-800' : ''}`}>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center shrink-0">
                      <span className="text-xs font-semibold text-blue-400">{e.para[0]?.toUpperCase()}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-white truncate">{e.asunto || '(Sin asunto)'}</p>
                      <p className="text-xs text-slate-500 truncate">{e.para} {e.cliente ? `- ${e.cliente.nombre}` : ''}</p>
                    </div>
                    <span className="text-xs text-slate-600 shrink-0">{new Date(e.fecha).toLocaleDateString()}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Email detail */}
        <div className="flex-1 bg-slate-900 border border-slate-700 rounded-xl overflow-hidden flex flex-col">
          {selected ? (
            <>
              <div className="px-6 py-4 border-b border-slate-700/50">
                <h2 className="text-lg font-semibold text-white">{selected.asunto}</h2>
                <p className="text-sm text-slate-400 mt-1">Para: {selected.para}</p>
                <p className="text-xs text-slate-500">{new Date(selected.fecha).toLocaleString()}</p>
              </div>
              <div className="flex-1 overflow-y-auto p-6">
                <div className="text-sm text-slate-300 whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: selected.cuerpo }} />
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-500">
              <div className="text-center">
                <Mail className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p className="text-sm">Selecciona un email para ver su contenido</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Compose modal */}
      {showCompose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowCompose(false)} />
          <div className="relative w-full max-w-lg mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
              <h3 className="text-white font-semibold">Nuevo email</h3>
              <button onClick={() => setShowCompose(false)} className="p-1 text-slate-500 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm text-slate-400 mb-1">Para</label>
                <input type="email" value={form.para} onChange={e => setForm({ ...form, para: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Asunto</label>
                <input type="text" value={form.asunto} onChange={e => setForm({ ...form, asunto: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
              </div>
              <div>
                <label className="block text-sm text-slate-400 mb-1">Mensaje</label>
                <textarea rows={6} value={form.cuerpo} onChange={e => setForm({ ...form, cuerpo: e.target.value })}
                  className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500 resize-none" />
              </div>
            </div>
            <div className="px-5 py-4 border-t border-slate-700 flex justify-end">
              <button onClick={enviar} disabled={sending}
                className="px-6 py-2.5 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-xl inline-flex items-center gap-2 text-sm transition-colors">
                {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                Enviar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
