import { useState, useRef, useEffect } from 'react';
import { X, Send, Sparkles, Loader2 } from 'lucide-react';

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const QUICK_QUESTIONS = [
  { label: 'Cobros pendientes este mes', endpoint: '/ventas/cobros/stats' },
  { label: 'Facturas vencidas +60 dias', endpoint: '/ventas/facturas/stats' },
  { label: 'Mejores clientes', endpoint: '/dashboard' },
  { label: 'Resumen del mes', endpoint: '/dashboard' },
];

async function fetchContext(endpoint: string): Promise<string> {
  try {
    const r = await fetch(API + endpoint, { headers: hdrs() });
    if (!r.ok) return '(No se pudieron obtener datos del ERP)';
    const data = await r.json();
    return 'Datos del ERP:\n```json\n' + JSON.stringify(data, null, 2) + '\n```';
  } catch {
    return '(Error al consultar datos del ERP)';
  }
}

async function sendToAI(
  messages: { role: string; content: string }[],
  contextData: string,
  userMessage: string
): Promise<string> {
  const apiKey = import.meta.env.VITE_ANTHROPIC_KEY || '';
  if (!apiKey) {
    return 'Configura VITE_ANTHROPIC_KEY en .env para usar el asistente IA';
  }

  const currentPath = window.location.pathname;
  const fullContent = `Pagina actual del usuario: ${currentPath}\n\n${contextData}\n\nPregunta: ${userMessage}`;

  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      system:
        'Eres el asistente IA de NEXO, un sistema de gestion empresarial. Responde en espanol, se conciso y util. Analiza los datos que se te proporcionan del sistema.',
      messages: [
        ...messages.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: fullContent },
      ],
    }),
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Error al contactar la IA');
  }

  const data = await resp.json();
  const text = data.content?.[0]?.text || 'Sin respuesta';
  return text;
}

export default function AIAssistantDrawer() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const chatRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [messages]);

  const handleClose = () => {
    setOpen(false);
    setMessages([]);
    setInput('');
  };

  const handleSend = async (text: string, contextEndpoint?: string) => {
    if (!text.trim() || loading) return;

    const userMsg: Message = { role: 'user', content: text };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      let contextData = '';
      if (contextEndpoint) {
        contextData = await fetchContext(contextEndpoint);
      }

      const history = messages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const aiResponse = await sendToAI(history, contextData, text);

      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: aiResponse },
      ]);
    } catch (e: any) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Error: ${e.message || 'No se pudo obtener respuesta'}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleQuickQuestion = (q: (typeof QUICK_QUESTIONS)[number]) => {
    handleSend(q.label, q.endpoint);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSend(input);
  };

  return (
    <>
      {/* Floating button */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="fixed bottom-20 right-6 z-50 w-14 h-14 rounded-full bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-600/30 flex items-center justify-center transition-all hover:scale-110"
          title="Asistente IA"
        >
          <Sparkles className="w-6 h-6" />
        </button>
      )}

      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 bg-black/30 z-40"
          onClick={handleClose}
        />
      )}

      {/* Drawer */}
      {open && (
        <div className="fixed right-0 top-0 h-full w-[400px] bg-slate-900 border-l border-slate-700 z-50 flex flex-col shadow-2xl">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700 shrink-0">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-400" />
              <h2 className="text-lg font-semibold text-white">Asistente IA</h2>
            </div>
            <button
              onClick={handleClose}
              className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Chat area */}
          <div ref={chatRef} className="flex-1 overflow-y-auto p-4 space-y-3">
            {messages.length === 0 && (
              <div className="text-center py-12">
                <Sparkles className="w-10 h-10 text-blue-400/50 mx-auto mb-3" />
                <p className="text-slate-400 text-sm">
                  Pregunta lo que necesites sobre tu ERP
                </p>
              </div>
            )}
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white rounded-br-md'
                      : 'bg-slate-800 text-slate-200 rounded-bl-md border border-slate-700'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{msg.content}</div>
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-800 border border-slate-700 rounded-2xl rounded-bl-md px-4 py-3">
                  <Loader2 className="w-5 h-5 text-blue-400 animate-spin" />
                </div>
              </div>
            )}
          </div>

          {/* Quick questions */}
          <div className="px-4 py-2 border-t border-slate-700/50 shrink-0">
            <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-thin">
              {QUICK_QUESTIONS.map((q) => (
                <button
                  key={q.label}
                  onClick={() => handleQuickQuestion(q)}
                  disabled={loading}
                  className="shrink-0 text-xs px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 rounded-full transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Input area */}
          <form
            onSubmit={handleSubmit}
            className="px-4 py-3 border-t border-slate-700 shrink-0 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe tu pregunta..."
              disabled={loading}
              className="flex-1 bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:hover:bg-blue-600 text-white rounded-xl transition-colors"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
