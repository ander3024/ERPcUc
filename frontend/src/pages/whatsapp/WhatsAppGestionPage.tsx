import { useState, useEffect, useCallback, useRef } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const CATEGORIAS = ['GENERAL', 'COBRO', 'FACTURA', 'RECORDATORIO', 'BIENVENIDA'];

export default function WhatsAppGestionPage() {
  const [tab, setTab] = useState<'chat' | 'plantillas' | 'stats'>('chat');
  const [conversaciones, setConversaciones] = useState<any[]>([]);
  const [convActiva, setConvActiva] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<any[]>([]);
  const [nuevoMsg, setNuevoMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState('');
  const [plantillas, setPlantillas] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [showPlantillaSelector, setShowPlantillaSelector] = useState(false);
  const [modalPlantilla, setModalPlantilla] = useState(false);
  const [editPlantilla, setEditPlantilla] = useState<any>(null);
  const [formPlantilla, setFormPlantilla] = useState({ nombre: '', contenido: '', tipo: 'TEXTO', categoria: 'GENERAL', variables: '' });
  const [modalNuevaConv, setModalNuevaConv] = useState(false);
  const [formConv, setFormConv] = useState({ telefono: '', nombreContacto: '' });
  const msgsEndRef = useRef<HTMLDivElement>(null);

  const cargarConversaciones = useCallback(async () => {
    try {
      const r = await fetch(`${API}/whatsapp-gestion/conversaciones${search ? `?search=${encodeURIComponent(search)}` : ''}`, { headers: headers() });
      if (r.ok) setConversaciones(await r.json());
    } catch (err) { console.error(err); }
  }, [search]);

  const cargarMensajes = useCallback(async (convId: string) => {
    try {
      const r = await fetch(`${API}/whatsapp-gestion/conversaciones/${convId}/mensajes`, { headers: headers() });
      if (r.ok) {
        setMensajes(await r.json());
        setTimeout(() => msgsEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
      }
    } catch (err) { console.error(err); }
  }, []);

  const cargarPlantillas = useCallback(async () => {
    try {
      const r = await fetch(`${API}/whatsapp-gestion/plantillas`, { headers: headers() });
      if (r.ok) setPlantillas(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  const cargarStats = useCallback(async () => {
    try {
      const r = await fetch(`${API}/whatsapp-gestion/estadisticas`, { headers: headers() });
      if (r.ok) setStats(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => { cargarConversaciones(); cargarPlantillas(); }, [cargarConversaciones, cargarPlantillas]);

  useEffect(() => {
    if (convActiva) {
      cargarMensajes(convActiva);
      const interval = setInterval(() => cargarMensajes(convActiva), 5000);
      return () => clearInterval(interval);
    }
  }, [convActiva, cargarMensajes]);

  useEffect(() => { if (tab === 'stats') cargarStats(); }, [tab, cargarStats]);

  const enviarMensaje = async (plantillaId?: string) => {
    if ((!nuevoMsg.trim() && !plantillaId) || !convActiva || sending) return;
    setSending(true);
    try {
      await fetch(`${API}/whatsapp-gestion/conversaciones/${convActiva}/enviar`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ contenido: nuevoMsg || undefined, plantillaId })
      });
      setNuevoMsg('');
      setShowPlantillaSelector(false);
      cargarMensajes(convActiva);
      cargarConversaciones();
    } catch (err) { console.error(err); }
    setSending(false);
  };

  const guardarPlantilla = async () => {
    if (!formPlantilla.nombre.trim() || !formPlantilla.contenido.trim()) return;
    try {
      const url = editPlantilla ? `${API}/whatsapp-gestion/plantillas/${editPlantilla.id}` : `${API}/whatsapp-gestion/plantillas`;
      const vars = formPlantilla.variables.split(',').map(v => v.trim()).filter(Boolean);
      await fetch(url, {
        method: editPlantilla ? 'PUT' : 'POST', headers: headers(),
        body: JSON.stringify({ ...formPlantilla, variables: vars.length ? vars : null })
      });
      setModalPlantilla(false);
      setEditPlantilla(null);
      setFormPlantilla({ nombre: '', contenido: '', tipo: 'TEXTO', categoria: 'GENERAL', variables: '' });
      cargarPlantillas();
    } catch (err) { console.error(err); }
  };

  const eliminarPlantilla = async (id: string) => {
    try {
      await fetch(`${API}/whatsapp-gestion/plantillas/${id}`, { method: 'DELETE', headers: headers() });
      cargarPlantillas();
    } catch (err) { console.error(err); }
  };

  const crearConversacion = async () => {
    if (!formConv.telefono.trim()) return;
    try {
      const r = await fetch(`${API}/whatsapp-gestion/conversaciones`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify(formConv)
      });
      const conv = await r.json();
      setModalNuevaConv(false);
      setFormConv({ telefono: '', nombreContacto: '' });
      cargarConversaciones();
      setConvActiva(conv.id);
    } catch (err) { console.error(err); }
  };

  const cerrarConv = async (id: string) => {
    try {
      await fetch(`${API}/whatsapp-gestion/conversaciones/${id}/cerrar`, { method: 'PUT', headers: headers() });
      cargarConversaciones();
    } catch (err) { console.error(err); }
  };

  const convData = conversaciones.find(c => c.id === convActiva);

  const timeAgo = (date: string) => {
    if (!date) return '';
    const mins = Math.floor((Date.now() - new Date(date).getTime()) / 60000);
    if (mins < 1) return 'ahora';
    if (mins < 60) return `${mins}m`;
    if (mins < 1440) return `${Math.floor(mins / 60)}h`;
    return new Date(date).toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
  };

  return (
    <div className="flex h-[calc(100vh-64px)] bg-gray-100 dark:bg-gray-900">
      {/* Sidebar */}
      <div className="w-80 flex flex-col bg-white dark:bg-gray-800 border-r dark:border-gray-700">
        {/* Tabs */}
        <div className="flex border-b dark:border-gray-700">
          {(['chat', 'plantillas', 'stats'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`flex-1 py-3 text-xs font-medium ${tab === t ? 'text-green-600 border-b-2 border-green-600' : 'text-gray-500'}`}>
              {t === 'chat' ? 'Chats' : t === 'plantillas' ? 'Plantillas' : 'Estadísticas'}
            </button>
          ))}
        </div>

        {tab === 'chat' && (
          <>
            <div className="p-2 border-b dark:border-gray-700 flex gap-2">
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar..."
                className="flex-1 bg-gray-100 dark:bg-gray-700 rounded-full px-3 py-1.5 text-sm outline-none" />
              <button onClick={() => setModalNuevaConv(true)} className="w-8 h-8 bg-green-600 text-white rounded-full text-lg flex items-center justify-center hover:bg-green-700">+</button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {conversaciones.map(c => (
                <button key={c.id} onClick={() => setConvActiva(c.id)}
                  className={`w-full text-left p-3 flex items-center gap-3 hover:bg-gray-50 dark:hover:bg-gray-700 border-b dark:border-gray-700/50 ${convActiva === c.id ? 'bg-green-50 dark:bg-green-900/20' : ''}`}>
                  <div className="w-10 h-10 rounded-full bg-green-100 dark:bg-green-900 flex items-center justify-center text-sm font-bold text-green-700 dark:text-green-300 flex-shrink-0">
                    {(c.nombreContacto || c.cliente?.nombre || c.telefono)?.[0]?.toUpperCase() || '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <p className="font-medium text-sm text-gray-900 dark:text-white truncate">
                        {c.nombreContacto || c.cliente?.nombre || c.telefono}
                      </p>
                      <span className="text-xs text-gray-400">{timeAgo(c.ultimoMensajeObj?.createdAt || c.updatedAt)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <p className="text-xs text-gray-500 truncate">{c.ultimoMensaje || 'Sin mensajes'}</p>
                      {c.noLeidos > 0 && (
                        <span className="ml-1 px-1.5 py-0.5 bg-green-500 text-white text-[10px] rounded-full font-bold">{c.noLeidos}</span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
              {conversaciones.length === 0 && <p className="p-4 text-sm text-gray-400 text-center">Sin conversaciones</p>}
            </div>
          </>
        )}

        {tab === 'plantillas' && (
          <div className="flex-1 overflow-y-auto p-3 space-y-2">
            <button onClick={() => { setEditPlantilla(null); setFormPlantilla({ nombre: '', contenido: '', tipo: 'TEXTO', categoria: 'GENERAL', variables: '' }); setModalPlantilla(true); }}
              className="w-full py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 mb-3">
              + Nueva Plantilla
            </button>
            {plantillas.map(p => (
              <div key={p.id} className="bg-gray-50 dark:bg-gray-700 rounded-lg p-3">
                <div className="flex items-center justify-between mb-1">
                  <p className="font-medium text-sm">{p.nombre}</p>
                  <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${p.activo ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-500'}`}>
                    {p.activo ? 'Activa' : 'Inactiva'}
                  </span>
                </div>
                <p className="text-xs text-gray-500 mb-1 line-clamp-2">{p.contenido}</p>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-gray-400">{p.categoria} | {p.usosTotal} usos</span>
                  <div className="flex gap-1">
                    <button onClick={() => {
                      setEditPlantilla(p);
                      setFormPlantilla({ nombre: p.nombre, contenido: p.contenido, tipo: p.tipo, categoria: p.categoria, variables: p.variables ? JSON.parse(p.variables).join(', ') : '' });
                      setModalPlantilla(true);
                    }} className="text-xs text-blue-500 hover:underline">Editar</button>
                    <button onClick={() => eliminarPlantilla(p.id)} className="text-xs text-red-500 hover:underline">Eliminar</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'stats' && stats && (
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'Conversaciones', value: stats.totalConversaciones, color: 'text-green-600' },
                { label: 'Activas', value: stats.activas, color: 'text-blue-600' },
                { label: 'Mensajes', value: stats.totalMensajes, color: 'text-purple-600' },
                { label: 'No leídos', value: stats.noLeidos, color: 'text-orange-600' },
                { label: 'Enviados', value: stats.enviados, color: 'text-green-600' },
                { label: 'Recibidos', value: stats.recibidos, color: 'text-blue-600' }
              ].map(s => (
                <div key={s.label} className="bg-gray-50 dark:bg-gray-700 rounded-lg p-2 text-center">
                  <p className={`text-lg font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-[10px] text-gray-500">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Chat panel */}
      <div className="flex-1 flex flex-col" style={{ backgroundImage: 'url("data:image/svg+xml,%3Csvg width=\'200\' height=\'200\' xmlns=\'http://www.w3.org/2000/svg\'%3E%3Cdefs%3E%3Cpattern id=\'a\' width=\'40\' height=\'40\' patternUnits=\'userSpaceOnUse\'%3E%3Cpath d=\'M0 20h40M20 0v40\' fill=\'none\' stroke=\'%23e5e7eb\' stroke-width=\'.5\'/%3E%3C/pattern%3E%3C/defs%3E%3Crect width=\'200\' height=\'200\' fill=\'%23f0f2f5\' /%3E%3Crect width=\'200\' height=\'200\' fill=\'url(%23a)\' /%3E%3C/svg%3E")' }}>
        {convActiva && convData ? (
          <>
            {/* Header */}
            <div className="px-4 py-3 bg-green-700 text-white flex items-center gap-3 shadow">
              <div className="w-10 h-10 rounded-full bg-green-600 flex items-center justify-center text-sm font-bold">
                {(convData.nombreContacto || convData.cliente?.nombre || convData.telefono)?.[0]?.toUpperCase() || '?'}
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-sm">{convData.nombreContacto || convData.cliente?.nombre || convData.telefono}</h3>
                <p className="text-xs text-green-200">{convData.telefono} {convData.estado !== 'ACTIVA' ? `| ${convData.estado}` : ''}</p>
              </div>
              <div className="flex gap-2">
                {convData.estado === 'ACTIVA' && (
                  <button onClick={() => cerrarConv(convData.id)} className="text-xs bg-green-600 hover:bg-green-500 px-3 py-1 rounded">Cerrar</button>
                )}
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2">
              {mensajes.map(m => {
                const esSaliente = m.direccion === 'SALIENTE';
                return (
                  <div key={m.id} className={`flex ${esSaliente ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-[70%] rounded-lg px-3 py-2 shadow-sm ${esSaliente ? 'bg-green-200 dark:bg-green-800' : 'bg-white dark:bg-gray-800'}`}>
                      <p className="text-sm whitespace-pre-wrap text-gray-900 dark:text-white">{m.contenido}</p>
                      <div className="flex items-center justify-end gap-1 mt-1">
                        <span className="text-[10px] text-gray-500">{new Date(m.createdAt).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}</span>
                        {esSaliente && (
                          <span className="text-[10px]">{m.estado === 'LEIDO' ? '✓✓' : m.estado === 'ENTREGADO' ? '✓✓' : '✓'}</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={msgsEndRef} />
            </div>

            {/* Input */}
            <div className="p-3 bg-gray-200 dark:bg-gray-800">
              {showPlantillaSelector && (
                <div className="mb-2 bg-white dark:bg-gray-700 rounded-lg shadow p-2 max-h-40 overflow-y-auto">
                  {plantillas.filter(p => p.activo).map(p => (
                    <button key={p.id} onClick={() => enviarMensaje(p.id)}
                      className="w-full text-left p-2 hover:bg-gray-100 dark:hover:bg-gray-600 rounded text-sm">
                      <p className="font-medium">{p.nombre}</p>
                      <p className="text-xs text-gray-500 truncate">{p.contenido}</p>
                    </button>
                  ))}
                  {plantillas.filter(p => p.activo).length === 0 && <p className="text-xs text-gray-400 p-2">No hay plantillas activas</p>}
                </div>
              )}
              <div className="flex gap-2 items-center">
                <button onClick={() => setShowPlantillaSelector(!showPlantillaSelector)}
                  title="Plantillas" className="w-9 h-9 rounded-full bg-gray-300 dark:bg-gray-600 flex items-center justify-center hover:bg-gray-400 text-sm">
                  T
                </button>
                <input value={nuevoMsg} onChange={e => setNuevoMsg(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), enviarMensaje())}
                  placeholder="Escribe un mensaje..."
                  className="flex-1 rounded-full px-4 py-2 text-sm bg-white dark:bg-gray-700 outline-none" />
                <button onClick={() => enviarMensaje()} disabled={sending || !nuevoMsg.trim()}
                  className="w-9 h-9 rounded-full bg-green-600 text-white flex items-center justify-center hover:bg-green-700 disabled:opacity-50">
                  &gt;
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col">
            {tab === 'stats' && stats ? (
              <div className="p-6 flex-1 overflow-y-auto">
                <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">Estadísticas WhatsApp</h2>
                <div className="grid grid-cols-4 gap-4 mb-6">
                  {[
                    { label: 'Conversaciones', value: stats.totalConversaciones, color: 'bg-green-500' },
                    { label: 'Mensajes totales', value: stats.totalMensajes, color: 'bg-blue-500' },
                    { label: 'Plantillas activas', value: stats.plantillasActivas, color: 'bg-purple-500' },
                    { label: 'No leídos', value: stats.noLeidos, color: 'bg-orange-500' }
                  ].map(s => (
                    <div key={s.label} className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm">
                      <div className={`w-10 h-10 ${s.color} rounded-lg flex items-center justify-center text-white font-bold text-lg mb-2`}>{s.value}</div>
                      <p className="text-sm text-gray-600 dark:text-gray-400">{s.label}</p>
                    </div>
                  ))}
                </div>
                {stats.mensajesPorDia?.length > 0 && (
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm">
                    <h3 className="font-semibold mb-3">Volumen de mensajes diario</h3>
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={stats.mensajesPorDia}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="fecha" tick={{ fontSize: 11 }} />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Bar dataKey="enviados" fill="#22c55e" name="Enviados" />
                        <Bar dataKey="recibidos" fill="#3b82f6" name="Recibidos" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex-1 flex items-center justify-center">
                <div className="text-center text-gray-400">
                  <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                    <span className="text-3xl">📱</span>
                  </div>
                  <p className="text-lg font-medium">WhatsApp Business</p>
                  <p className="text-sm">Selecciona una conversación para empezar</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal nueva conversación */}
      {modalNuevaConv && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-sm p-6">
            <h3 className="text-lg font-bold mb-4">Nueva Conversación</h3>
            <div className="space-y-3">
              <input value={formConv.telefono} onChange={e => setFormConv(f => ({ ...f, telefono: e.target.value }))} placeholder="Teléfono *"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <input value={formConv.nombreContacto} onChange={e => setFormConv(f => ({ ...f, nombreContacto: e.target.value }))} placeholder="Nombre contacto"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
            </div>
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={() => setModalNuevaConv(false)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={crearConversacion} disabled={!formConv.telefono.trim()} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50">Crear</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal plantilla */}
      {modalPlantilla && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold mb-4">{editPlantilla ? 'Editar Plantilla' : 'Nueva Plantilla'}</h3>
            <div className="space-y-3">
              <input value={formPlantilla.nombre} onChange={e => setFormPlantilla(f => ({ ...f, nombre: e.target.value }))} placeholder="Nombre *"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <textarea value={formPlantilla.contenido} onChange={e => setFormPlantilla(f => ({ ...f, contenido: e.target.value }))} placeholder="Contenido del mensaje *" rows={4}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <div className="grid grid-cols-2 gap-3">
                <select value={formPlantilla.tipo} onChange={e => setFormPlantilla(f => ({ ...f, tipo: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  <option value="TEXTO">Texto</option>
                  <option value="IMAGEN">Imagen</option>
                  <option value="DOCUMENTO">Documento</option>
                  <option value="PLANTILLA_HSM">HSM</option>
                </select>
                <select value={formPlantilla.categoria} onChange={e => setFormPlantilla(f => ({ ...f, categoria: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  {CATEGORIAS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <input value={formPlantilla.variables} onChange={e => setFormPlantilla(f => ({ ...f, variables: e.target.value }))} placeholder="Variables: nombre, factura, importe"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              {formPlantilla.contenido && (
                <div className="bg-green-50 dark:bg-green-900/20 rounded-lg p-3">
                  <p className="text-xs font-medium text-green-700 dark:text-green-300 mb-1">Vista previa:</p>
                  <p className="text-sm">{formPlantilla.contenido}</p>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={() => { setModalPlantilla(false); setEditPlantilla(null); }} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={guardarPlantilla} disabled={!formPlantilla.nombre.trim() || !formPlantilla.contenido.trim()}
                className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50">
                {editPlantilla ? 'Guardar' : 'Crear'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
