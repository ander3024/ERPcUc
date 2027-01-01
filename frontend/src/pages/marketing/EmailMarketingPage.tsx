import { useState, useEffect, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const ESTADOS: Record<string, { label: string; color: string }> = {
  BORRADOR: { label: 'Borrador', color: 'bg-gray-100 text-gray-700' },
  PROGRAMADA: { label: 'Programada', color: 'bg-blue-100 text-blue-700' },
  ENVIANDO: { label: 'Enviando', color: 'bg-yellow-100 text-yellow-700' },
  ENVIADA: { label: 'Enviada', color: 'bg-green-100 text-green-700' },
  CANCELADA: { label: 'Cancelada', color: 'bg-red-100 text-red-700' }
};

const CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function EmailMarketingPage() {
  const [tab, setTab] = useState<'campanias' | 'crear' | 'estadisticas'>('campanias');
  const [campanias, setCampanias] = useState<any[]>([]);
  const [plantillas, setPlantillas] = useState<any[]>([]);
  const [clientes, setClientes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editando, setEditando] = useState<any>(null);
  const [statsGlobal, setStatsGlobal] = useState<any>(null);
  const [statsCampania, setStatsCampania] = useState<any>(null);
  const [statsId, setStatsId] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [msg, setMsg] = useState('');

  const [form, setForm] = useState({
    nombre: '', asunto: '', contenidoHtml: '', tipo: 'MARKETING',
    segmento: 'todos' as 'todos' | 'seleccion',
    clienteIds: [] as string[]
  });

  const cargarCampanias = useCallback(async () => {
    try {
      const r = await fetch(`${API}/email-marketing`, { headers: headers() });
      const data = await r.json();
      setCampanias(data.campanias || []);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, []);

  const cargarPlantillas = useCallback(async () => {
    try {
      const r = await fetch(`${API}/email-marketing/plantillas`, { headers: headers() });
      setPlantillas(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  const cargarClientes = useCallback(async () => {
    try {
      const r = await fetch(`${API}/clientes?limit=500`, { headers: headers() });
      const data = await r.json();
      setClientes((data.clientes || data || []).filter((c: any) => c.email));
    } catch (err) { console.error(err); }
  }, []);

  const cargarStatsGlobal = useCallback(async () => {
    try {
      const r = await fetch(`${API}/email-marketing/dashboard/global`, { headers: headers() });
      setStatsGlobal(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  const cargarStatsCampania = useCallback(async (id: string) => {
    try {
      const r = await fetch(`${API}/email-marketing/${id}/estadisticas`, { headers: headers() });
      setStatsCampania(await r.json());
      setStatsId(id);
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => { cargarCampanias(); }, [cargarCampanias]);
  useEffect(() => { if (tab === 'crear') { cargarPlantillas(); cargarClientes(); } }, [tab, cargarPlantillas, cargarClientes]);
  useEffect(() => { if (tab === 'estadisticas') cargarStatsGlobal(); }, [tab, cargarStatsGlobal]);

  const guardar = async () => {
    if (!form.nombre.trim() || !form.asunto.trim()) { setMsg('Nombre y asunto requeridos'); return; }
    setSending(true);
    try {
      const dest = form.segmento === 'seleccion' ? { clienteIds: form.clienteIds } : null;
      const url = editando ? `${API}/email-marketing/${editando.id}` : `${API}/email-marketing`;
      const r = await fetch(url, {
        method: editando ? 'PUT' : 'POST', headers: headers(),
        body: JSON.stringify({ nombre: form.nombre, asunto: form.asunto, contenidoHtml: form.contenidoHtml, tipo: form.tipo, destinatarios: dest })
      });
      if (r.ok) {
        setMsg(editando ? 'Campaña actualizada' : 'Campaña creada');
        setEditando(null);
        setForm({ nombre: '', asunto: '', contenidoHtml: '', tipo: 'MARKETING', segmento: 'todos', clienteIds: [] });
        cargarCampanias();
        setTimeout(() => setTab('campanias'), 1000);
      } else {
        const e = await r.json();
        setMsg(e.error || 'Error');
      }
    } catch (err: any) { setMsg(err.message); }
    setSending(false);
    setTimeout(() => setMsg(''), 3000);
  };

  const enviar = async (id: string) => {
    if (!confirm('¿Enviar esta campaña a todos los destinatarios?')) return;
    try {
      const r = await fetch(`${API}/email-marketing/${id}/enviar`, { method: 'POST', headers: headers() });
      const data = await r.json();
      setMsg(data.message || data.error || 'Enviando...');
      setTimeout(() => { cargarCampanias(); setMsg(''); }, 3000);
    } catch (err: any) { setMsg(err.message); }
  };

  const enviarTest = async (id: string) => {
    if (!testEmail) return;
    try {
      const r = await fetch(`${API}/email-marketing/${id}/test`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ email: testEmail })
      });
      const data = await r.json();
      setMsg(data.message || data.error);
      setTestEmail('');
      setTimeout(() => setMsg(''), 3000);
    } catch (err: any) { setMsg(err.message); }
  };

  const eliminar = async (id: string) => {
    if (!confirm('¿Eliminar esta campaña?')) return;
    try {
      await fetch(`${API}/email-marketing/${id}`, { method: 'DELETE', headers: headers() });
      cargarCampanias();
    } catch (err) { console.error(err); }
  };

  const abrirEdicion = (c: any) => {
    const dest = c.destinatarios ? JSON.parse(c.destinatarios) : null;
    setEditando(c);
    setForm({
      nombre: c.nombre, asunto: c.asunto, contenidoHtml: c.contenidoHtml || '',
      tipo: c.tipo, segmento: dest?.clienteIds ? 'seleccion' : 'todos',
      clienteIds: dest?.clienteIds || []
    });
    setTab('crear');
    cargarPlantillas();
    cargarClientes();
  };

  const tabs = [
    { id: 'campanias' as const, label: 'Campañas' },
    { id: 'crear' as const, label: editando ? 'Editar Campaña' : 'Crear Campaña' },
    { id: 'estadisticas' as const, label: 'Estadísticas' }
  ];

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando...</div>;

  return (
    <div className="p-6 bg-gray-50 dark:bg-gray-900 min-h-screen">
      <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-1">Email Marketing</h1>
      <p className="text-sm text-gray-500 mb-6">Campañas de email, seguimiento y análisis</p>

      {msg && (
        <div className="mb-4 p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 rounded-lg text-sm">{msg}</div>
      )}

      <div className="flex gap-1 mb-6 bg-white dark:bg-gray-800 rounded-lg p-1 w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${tab === t.id ? 'bg-blue-600 text-white' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: CAMPAÑAS */}
      {tab === 'campanias' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button onClick={() => { setEditando(null); setForm({ nombre: '', asunto: '', contenidoHtml: '', tipo: 'MARKETING', segmento: 'todos', clienteIds: [] }); setTab('crear'); }}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              + Nueva Campaña
            </button>
          </div>
          {campanias.length === 0 && <p className="text-center text-gray-500 py-12">No hay campañas creadas</p>}
          {campanias.map(c => (
            <div key={c.id} className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border dark:border-gray-700">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-gray-900 dark:text-white">{c.nombre}</h3>
                    <span className={`text-xs px-2 py-0.5 rounded-full ${ESTADOS[c.estado]?.color || 'bg-gray-100'}`}>
                      {ESTADOS[c.estado]?.label || c.estado}
                    </span>
                    <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">{c.tipo}</span>
                  </div>
                  <p className="text-sm text-gray-500">Asunto: {c.asunto}</p>
                  <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
                    <span>Creada: {new Date(c.createdAt).toLocaleDateString('es-ES')}</span>
                    {c.enviadaAt && <span>Enviada: {new Date(c.enviadaAt).toLocaleDateString('es-ES')}</span>}
                    {c.estado === 'ENVIADA' && (
                      <>
                        <span className="text-blue-600">{c.totalEnviados} enviados</span>
                        <span className="text-green-600">{c.totalAbiertos} abiertos</span>
                        <span className="text-purple-600">{c.totalClicks} clicks</span>
                        {c.totalRebotes > 0 && <span className="text-red-600">{c.totalRebotes} rebotes</span>}
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {c.estado === 'BORRADOR' && (
                    <>
                      <button onClick={() => abrirEdicion(c)} className="text-xs px-3 py-1.5 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">Editar</button>
                      <button onClick={() => enviar(c.id)} className="text-xs px-3 py-1.5 bg-green-600 text-white rounded-lg hover:bg-green-700">Enviar</button>
                    </>
                  )}
                  {c.estado === 'ENVIADA' && (
                    <button onClick={() => { cargarStatsCampania(c.id); setTab('estadisticas'); }}
                      className="text-xs px-3 py-1.5 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">Ver Stats</button>
                  )}
                  <button onClick={() => eliminar(c.id)} className="text-xs px-3 py-1.5 text-red-600 border border-red-200 rounded-lg hover:bg-red-50">Eliminar</button>
                </div>
              </div>
              {c.estado === 'BORRADOR' && (
                <div className="mt-3 pt-3 border-t dark:border-gray-700 flex items-center gap-2">
                  <input value={testEmail} onChange={e => setTestEmail(e.target.value)} placeholder="Email de prueba"
                    className="border rounded-lg px-3 py-1.5 text-xs bg-white dark:bg-gray-700 dark:border-gray-600 w-60" />
                  <button onClick={() => enviarTest(c.id)} disabled={!testEmail}
                    className="text-xs px-3 py-1.5 bg-gray-600 text-white rounded-lg hover:bg-gray-700 disabled:opacity-50">Enviar Test</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB: CREAR/EDITAR */}
      {tab === 'crear' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl p-6 shadow-sm border dark:border-gray-700 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Nombre de la campaña *</label>
              <input value={form.nombre} onChange={e => setForm(f => ({ ...f, nombre: e.target.value }))}
                placeholder="Ej: Newsletter Enero 2027" className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Asunto del email *</label>
              <input value={form.asunto} onChange={e => setForm(f => ({ ...f, asunto: e.target.value }))}
                placeholder="Ej: Novedades y ofertas de enero" className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Tipo</label>
              <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                <option value="MARKETING">Marketing</option>
                <option value="INFORMATIVA">Informativa</option>
                <option value="TRANSACCIONAL">Transaccional</option>
                <option value="SEGUIMIENTO">Seguimiento</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Destinatarios</label>
              <select value={form.segmento} onChange={e => setForm(f => ({ ...f, segmento: e.target.value as any }))}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                <option value="todos">Todos los clientes con email</option>
                <option value="seleccion">Selección manual</option>
              </select>
            </div>
          </div>

          {form.segmento === 'seleccion' && (
            <div>
              <label className="block text-sm font-medium mb-1">Seleccionar clientes ({form.clienteIds.length})</label>
              <div className="border rounded-lg max-h-40 overflow-y-auto dark:border-gray-600">
                {clientes.map(c => (
                  <label key={c.id} className="flex items-center gap-2 px-3 py-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer text-sm">
                    <input type="checkbox" checked={form.clienteIds.includes(c.id)}
                      onChange={e => {
                        if (e.target.checked) setForm(f => ({ ...f, clienteIds: [...f.clienteIds, c.id] }));
                        else setForm(f => ({ ...f, clienteIds: f.clienteIds.filter(id => id !== c.id) }));
                      }} />
                    <span>{c.nombre}</span>
                    <span className="text-xs text-gray-400 ml-auto">{c.email}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1">Plantilla</label>
            <div className="flex gap-2 flex-wrap">
              {plantillas.map(p => (
                <button key={p.id} onClick={() => setForm(f => ({ ...f, contenidoHtml: p.html }))}
                  className="text-xs px-3 py-1.5 border rounded-lg hover:bg-blue-50 dark:hover:bg-blue-900/20 hover:border-blue-300">
                  {p.nombre}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Contenido HTML</label>
            <textarea value={form.contenidoHtml} onChange={e => setForm(f => ({ ...f, contenidoHtml: e.target.value }))}
              rows={12} className="w-full border rounded-lg px-3 py-2 text-sm font-mono bg-white dark:bg-gray-700 dark:border-gray-600" />
          </div>

          {form.contenidoHtml && (
            <div>
              <label className="block text-sm font-medium mb-1">Vista previa</label>
              <div className="border rounded-lg p-4 bg-white dark:border-gray-600 max-h-96 overflow-y-auto">
                <div dangerouslySetInnerHTML={{ __html: form.contenidoHtml }} />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t dark:border-gray-700">
            <button onClick={() => { setTab('campanias'); setEditando(null); }} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
            <button onClick={guardar} disabled={sending || !form.nombre.trim() || !form.asunto.trim()}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
              {sending ? 'Guardando...' : editando ? 'Actualizar' : 'Crear Campaña'}
            </button>
          </div>
        </div>
      )}

      {/* TAB: ESTADÍSTICAS */}
      {tab === 'estadisticas' && (
        <div className="space-y-6">
          {/* Global stats */}
          {statsGlobal && (
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">Resumen Global</h2>
              <div className="grid grid-cols-4 gap-4 mb-6">
                {[
                  { label: 'Campañas', value: statsGlobal.totalCampanias, sub: `${statsGlobal.enviadas} enviadas` },
                  { label: 'Emails enviados', value: statsGlobal.totalEnvios },
                  { label: 'Tasa apertura', value: `${statsGlobal.tasaAperturaGlobal}%`, color: 'text-green-600' },
                  { label: 'Tasa click', value: `${statsGlobal.tasaClickGlobal}%`, color: 'text-purple-600' }
                ].map((kpi, i) => (
                  <div key={i} className="bg-white dark:bg-gray-800 rounded-xl p-4 border dark:border-gray-700">
                    <p className="text-xs text-gray-500 mb-1">{kpi.label}</p>
                    <p className={`text-2xl font-bold ${kpi.color || 'text-gray-900 dark:text-white'}`}>{kpi.value}</p>
                    {kpi.sub && <p className="text-xs text-gray-400 mt-1">{kpi.sub}</p>}
                  </div>
                ))}
              </div>

              {statsGlobal.recientes?.length > 0 && (
                <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border dark:border-gray-700">
                  <h3 className="font-medium text-sm mb-3">Rendimiento por Campaña</h3>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={statsGlobal.recientes.map((c: any) => ({
                      nombre: c.nombre.substring(0, 20),
                      enviados: Number(c.totalEnviados),
                      abiertos: Number(c.totalAbiertos),
                      clicks: Number(c.totalClicks)
                    }))}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="nombre" fontSize={11} />
                      <YAxis fontSize={11} />
                      <Tooltip />
                      <Bar dataKey="enviados" fill="#3b82f6" name="Enviados" />
                      <Bar dataKey="abiertos" fill="#10b981" name="Abiertos" />
                      <Bar dataKey="clicks" fill="#8b5cf6" name="Clicks" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          )}

          {/* Campaign-specific stats */}
          {statsCampania && (
            <div>
              <h2 className="text-lg font-semibold text-gray-900 dark:text-white mb-3">
                Estadísticas: {statsCampania.campania?.nombre}
              </h2>
              <div className="grid grid-cols-5 gap-4 mb-6">
                {[
                  { label: 'Enviados', value: statsCampania.enviados, color: 'text-blue-600' },
                  { label: 'Abiertos', value: statsCampania.abiertos, color: 'text-green-600' },
                  { label: 'Clicks', value: statsCampania.clicks, color: 'text-purple-600' },
                  { label: 'Tasa apertura', value: `${statsCampania.tasaApertura}%`, color: 'text-green-600' },
                  { label: 'Tasa click', value: `${statsCampania.tasaClick}%`, color: 'text-purple-600' }
                ].map((kpi, i) => (
                  <div key={i} className="bg-white dark:bg-gray-800 rounded-xl p-4 border dark:border-gray-700 text-center">
                    <p className="text-xs text-gray-500 mb-1">{kpi.label}</p>
                    <p className={`text-2xl font-bold ${kpi.color}`}>{kpi.value}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-6">
                <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border dark:border-gray-700">
                  <h3 className="font-medium text-sm mb-3">Distribución de Estados</h3>
                  <ResponsiveContainer width="100%" height={250}>
                    <PieChart>
                      <Pie data={[
                        { name: 'Enviados', value: Math.max(0, statsCampania.enviados - statsCampania.abiertos) },
                        { name: 'Abiertos', value: Math.max(0, statsCampania.abiertos - statsCampania.clicks) },
                        { name: 'Clicks', value: statsCampania.clicks },
                        { name: 'Errores', value: statsCampania.errores }
                      ].filter(d => d.value > 0)} dataKey="value" cx="50%" cy="50%" outerRadius={80} label={({ name, value }) => `${name}: ${value}`}>
                        {CHART_COLORS.map((c, i) => <Cell key={i} fill={c} />)}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                {statsCampania.enviosPorHora?.length > 0 && (
                  <div className="bg-white dark:bg-gray-800 rounded-xl p-4 border dark:border-gray-700">
                    <h3 className="font-medium text-sm mb-3">Envíos por Hora</h3>
                    <ResponsiveContainer width="100%" height={250}>
                      <BarChart data={statsCampania.enviosPorHora}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="hora" fontSize={11} />
                        <YAxis fontSize={11} />
                        <Tooltip />
                        <Bar dataKey="total" fill="#3b82f6" name="Envíos" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>

              {/* Campaign selector */}
              <div className="mt-4">
                <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Ver otra campaña:</label>
                <div className="flex gap-2 mt-2 flex-wrap">
                  {campanias.filter(c => c.estado === 'ENVIADA').map(c => (
                    <button key={c.id} onClick={() => cargarStatsCampania(c.id)}
                      className={`text-xs px-3 py-1.5 border rounded-lg ${statsId === c.id ? 'bg-blue-600 text-white border-blue-600' : 'hover:bg-gray-50 dark:hover:bg-gray-700'}`}>
                      {c.nombre}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {!statsGlobal && !statsCampania && <p className="text-center text-gray-500 py-12">Cargando estadísticas...</p>}
        </div>
      )}
    </div>
  );
}
