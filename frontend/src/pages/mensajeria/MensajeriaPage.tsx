import { useState, useEffect, useCallback, useRef } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

export default function MensajeriaPage() {
  const [conversaciones, setConversaciones] = useState<any[]>([]);
  const [convActiva, setConvActiva] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<any[]>([]);
  const [nuevoMsg, setNuevoMsg] = useState('');
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const [modalNueva, setModalNueva] = useState(false);
  const [selectedUsers, setSelectedUsers] = useState<string[]>([]);
  const [nombreGrupo, setNombreGrupo] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const msgsEndRef = useRef<HTMLDivElement>(null);
  const userId = JSON.parse(atob(token().split('.')[1] || 'e30=')).id;

  const cargarConversaciones = useCallback(async () => {
    try {
      const r = await fetch(`${API}/mensajeria/conversaciones`, { headers: headers() });
      setConversaciones(await r.json());
    } catch (err) { console.error(err); }
    setLoading(false);
  }, []);

  const cargarMensajes = useCallback(async (convId: string) => {
    try {
      const r = await fetch(`${API}/mensajeria/conversaciones/${convId}/mensajes`, { headers: headers() });
      setMensajes(await r.json());
      setTimeout(() => msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } catch (err) { console.error(err); }
  }, []);

  const cargarUsuarios = useCallback(async () => {
    try {
      const r = await fetch(`${API}/mensajeria/usuarios`, { headers: headers() });
      setUsuarios((await r.json()).filter((u: any) => u.id !== userId));
    } catch (err) { console.error(err); }
  }, [userId]);

  useEffect(() => { cargarConversaciones(); }, [cargarConversaciones]);

  useEffect(() => {
    if (convActiva) {
      cargarMensajes(convActiva);
      const interval = setInterval(() => cargarMensajes(convActiva), 5000);
      return () => clearInterval(interval);
    }
  }, [convActiva, cargarMensajes]);

  const enviarMensaje = async () => {
    if (!nuevoMsg.trim() || !convActiva || sending) return;
    setSending(true);
    try {
      await fetch(`${API}/mensajeria/conversaciones/${convActiva}/mensajes`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ contenido: nuevoMsg })
      });
      setNuevoMsg('');
      cargarMensajes(convActiva);
      cargarConversaciones();
    } catch (err) { console.error(err); }
    setSending(false);
  };

  const crearConversacion = async () => {
    if (selectedUsers.length === 0) return;
    try {
      const r = await fetch(`${API}/mensajeria/conversaciones`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ participanteIds: selectedUsers, nombre: nombreGrupo || undefined, tipo: selectedUsers.length > 1 ? 'GRUPO' : 'DIRECTA' })
      });
      const conv = await r.json();
      setModalNueva(false);
      setSelectedUsers([]);
      setNombreGrupo('');
      cargarConversaciones();
      setConvActiva(conv.id);
    } catch (err) { console.error(err); }
  };

  const convData = conversaciones.find(c => c.id === convActiva);

  const initials = (nombre: string) => nombre?.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase() || '??';
  const timeAgo = (date: string) => {
    const d = new Date(date);
    const now = new Date();
    const mins = Math.floor((now.getTime() - d.getTime()) / 60000);
    if (mins < 1) return 'ahora';
    if (mins < 60) return `${mins}m`;
    if (mins < 1440) return `${Math.floor(mins / 60)}h`;
    return d.toLocaleDateString('es-ES');
  };

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando...</div>;

  return (
    <div className="flex h-[calc(100vh-64px)] bg-gray-50 dark:bg-gray-900">
      {/* Sidebar conversaciones */}
      <div className="w-80 border-r dark:border-gray-700 bg-white dark:bg-gray-800 flex flex-col">
        <div className="p-4 border-b dark:border-gray-700 flex items-center justify-between">
          <h2 className="font-bold text-gray-900 dark:text-white">Mensajes</h2>
          <button onClick={() => { setModalNueva(true); cargarUsuarios(); }} className="w-8 h-8 bg-blue-600 text-white rounded-full text-lg flex items-center justify-center hover:bg-blue-700">+</button>
        </div>
        <div className="flex-1 overflow-y-auto">
          {conversaciones.length === 0 && <p className="p-4 text-sm text-gray-500 text-center">Sin conversaciones</p>}
          {conversaciones.map(c => (
            <button key={c.id} onClick={() => setConvActiva(c.id)}
              className={`w-full text-left p-3 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-gray-700 border-b dark:border-gray-700 ${convActiva === c.id ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}>
              <div className="w-10 h-10 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center text-sm font-bold text-blue-600 dark:text-blue-300 flex-shrink-0">
                {c.tipo === 'GRUPO' ? 'G' : initials(c.nombre)}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <p className="font-medium text-sm text-gray-900 dark:text-white truncate">{c.nombre}</p>
                  {c.ultimoMensaje && <span className="text-xs text-gray-400">{timeAgo(c.ultimoMensaje.createdAt)}</span>}
                </div>
                {c.ultimoMensaje && <p className="text-xs text-gray-500 truncate">{c.ultimoMensaje.contenido}</p>}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat area */}
      <div className="flex-1 flex flex-col">
        {convActiva && convData ? (
          <>
            <div className="p-4 border-b dark:border-gray-700 bg-white dark:bg-gray-800">
              <h3 className="font-semibold text-gray-900 dark:text-white">{convData.nombre}</h3>
              <p className="text-xs text-gray-500">{convData.participantes?.map((p: any) => p.nombre).join(', ')}</p>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {mensajes.map(m => {
                const esMio = m.autor?.id === userId || m.autorId === userId;
                return (
                  <div key={m.id} className={`flex ${esMio ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[70%] ${esMio ? 'order-2' : ''}`}>
                      {!esMio && <p className="text-xs text-gray-500 mb-1">{m.autor?.nombre}</p>}
                      <div className={`rounded-2xl px-4 py-2 ${esMio ? 'bg-blue-600 text-white' : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-white shadow'}`}>
                        <p className="text-sm whitespace-pre-wrap">{m.contenido}</p>
                      </div>
                      <p className={`text-xs mt-1 ${esMio ? 'text-right' : ''} text-gray-400`}>{timeAgo(m.createdAt)}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={msgsEndRef} />
            </div>
            <div className="p-4 border-t dark:border-gray-700 bg-white dark:bg-gray-800">
              <div className="flex gap-2">
                <input value={nuevoMsg} onChange={e => setNuevoMsg(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), enviarMensaje())}
                  placeholder="Escribe un mensaje..." className="flex-1 border dark:border-gray-600 rounded-full px-4 py-2 text-sm bg-gray-50 dark:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500" />
                <button onClick={enviarMensaje} disabled={sending || !nuevoMsg.trim()}
                  className="px-6 py-2 bg-blue-600 text-white rounded-full text-sm hover:bg-blue-700 disabled:opacity-50">
                  Enviar
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            <div className="text-center">
              <p className="text-4xl mb-3">💬</p>
              <p className="text-lg font-medium">Selecciona una conversación</p>
              <p className="text-sm">o inicia una nueva con el botón +</p>
            </div>
          </div>
        )}
      </div>

      {/* Modal nueva conversación */}
      {modalNueva && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Nueva Conversación</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Nombre del grupo (opcional)</label>
                <input value={nombreGrupo} onChange={e => setNombreGrupo(e.target.value)} placeholder="Solo para grupos" className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Participantes ({selectedUsers.length})</label>
                <div className="border rounded-lg max-h-48 overflow-y-auto">
                  {usuarios.map(u => (
                    <label key={u.id} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">
                      <input type="checkbox" checked={selectedUsers.includes(u.id)} onChange={e => {
                        if (e.target.checked) setSelectedUsers(prev => [...prev, u.id]);
                        else setSelectedUsers(prev => prev.filter(id => id !== u.id));
                      }} />
                      <span className="text-sm">{u.nombre}</span>
                      <span className="text-xs text-gray-400 ml-auto">{u.rol}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setModalNueva(false)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={crearConversacion} disabled={selectedUsers.length === 0} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
                Crear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
