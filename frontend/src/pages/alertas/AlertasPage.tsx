import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const PRIORIDAD_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  CRITICA: { bg: 'bg-red-100 dark:bg-red-900/30', text: 'text-red-700 dark:text-red-300', dot: 'bg-red-500' },
  ALTA: { bg: 'bg-orange-100 dark:bg-orange-900/30', text: 'text-orange-700 dark:text-orange-300', dot: 'bg-orange-500' },
  MEDIA: { bg: 'bg-blue-100 dark:bg-blue-900/30', text: 'text-blue-700 dark:text-blue-300', dot: 'bg-blue-500' },
  BAJA: { bg: 'bg-gray-100 dark:bg-gray-700', text: 'text-gray-700 dark:text-gray-300', dot: 'bg-gray-400' },
};

const TIPO_LABELS: Record<string, string> = {
  VENCIMIENTO: 'Vencimiento',
  STOCK: 'Stock',
  COBRO: 'Cobro',
  PRESUPUESTO: 'Presupuesto',
  OBJETIVO: 'Objetivo',
  PERSONALIZADA: 'Personalizada',
};

export default function AlertasPage() {
  const [tab, setTab] = useState<'alertas' | 'reglas'>('alertas');
  const [alertas, setAlertas] = useState<any[]>([]);
  const [totalAlertas, setTotalAlertas] = useState(0);
  const [page, setPage] = useState(1);
  const [resumen, setResumen] = useState<any>(null);
  const [reglas, setReglas] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState({ prioridad: '', leida: '', resuelta: '' });
  const [modalRegla, setModalRegla] = useState(false);
  const [reglaForm, setReglaForm] = useState({ nombre: '', descripcion: '', tipo: 'VENCIMIENTO', condicion: '{}', accion: 'NOTIFICACION', prioridad: 'MEDIA' });
  const [editingReglaId, setEditingReglaId] = useState<string | null>(null);
  const [evaluando, setEvaluando] = useState(false);

  const cargarAlertas = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), limit: '25' });
      if (filtro.prioridad) params.set('prioridad', filtro.prioridad);
      if (filtro.leida) params.set('leida', filtro.leida);
      if (filtro.resuelta) params.set('resuelta', filtro.resuelta);
      const r = await fetch(`${API}/alertas?${params}`, { headers: headers() });
      const data = await r.json();
      setAlertas(data.alertas || []);
      setTotalAlertas(data.total || 0);
    } catch (err) { console.error(err); }
  }, [page, filtro]);

  const cargarResumen = useCallback(async () => {
    try {
      const r = await fetch(`${API}/alertas/resumen`, { headers: headers() });
      setResumen(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  const cargarReglas = useCallback(async () => {
    try {
      const r = await fetch(`${API}/alertas/reglas`, { headers: headers() });
      setReglas(await r.json());
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => {
    Promise.all([cargarAlertas(), cargarResumen(), cargarReglas()]).then(() => setLoading(false));
  }, [cargarAlertas, cargarResumen, cargarReglas]);

  const marcarLeida = async (id: string) => {
    await fetch(`${API}/alertas/${id}/leer`, { method: 'POST', headers: headers() });
    cargarAlertas(); cargarResumen();
  };

  const resolver = async (id: string) => {
    await fetch(`${API}/alertas/${id}/resolver`, { method: 'POST', headers: headers() });
    cargarAlertas(); cargarResumen();
  };

  const leerTodas = async () => {
    await fetch(`${API}/alertas/leer-todas`, { method: 'POST', headers: headers() });
    cargarAlertas(); cargarResumen();
  };

  const evaluarTodas = async () => {
    setEvaluando(true);
    try {
      const r = await fetch(`${API}/alertas/evaluar-todas`, { method: 'POST', headers: headers() });
      const data = await r.json();
      alert(`Evaluadas ${data.reglasEvaluadas} reglas. ${data.alertasGeneradas} alertas generadas.`);
      cargarAlertas(); cargarResumen();
    } catch (err) { console.error(err); }
    setEvaluando(false);
  };

  const guardarRegla = async () => {
    try {
      const body = { ...reglaForm };
      if (editingReglaId) {
        await fetch(`${API}/alertas/reglas/${editingReglaId}`, { method: 'PUT', headers: headers(), body: JSON.stringify(body) });
      } else {
        await fetch(`${API}/alertas/reglas`, { method: 'POST', headers: headers(), body: JSON.stringify(body) });
      }
      setModalRegla(false);
      setEditingReglaId(null);
      setReglaForm({ nombre: '', descripcion: '', tipo: 'VENCIMIENTO', condicion: '{}', accion: 'NOTIFICACION', prioridad: 'MEDIA' });
      cargarReglas();
    } catch (err) { console.error(err); }
  };

  const eliminarRegla = async (id: string) => {
    if (!confirm('¿Eliminar esta regla y sus alertas?')) return;
    await fetch(`${API}/alertas/reglas/${id}`, { method: 'DELETE', headers: headers() });
    cargarReglas(); cargarAlertas(); cargarResumen();
  };

  const toggleRegla = async (id: string, activa: boolean) => {
    await fetch(`${API}/alertas/reglas/${id}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ activa: !activa }) });
    cargarReglas();
  };

  const ejecutarRegla = async (id: string) => {
    const r = await fetch(`${API}/alertas/reglas/${id}/ejecutar`, { method: 'POST', headers: headers() });
    const data = await r.json();
    alert(`${data.alertasGeneradas} alertas generadas para "${data.regla}"`);
    cargarAlertas(); cargarResumen(); cargarReglas();
  };

  const cargarPredefinidas = async () => {
    try {
      const r = await fetch(`${API}/alertas/reglas/predefinidas`, { headers: headers() });
      const plantillas = await r.json();
      for (const p of plantillas) {
        await fetch(`${API}/alertas/reglas`, { method: 'POST', headers: headers(), body: JSON.stringify(p) });
      }
      alert(`${plantillas.length} reglas predefinidas creadas`);
      cargarReglas();
    } catch (err) { console.error(err); }
  };

  const editarRegla = (regla: any) => {
    setReglaForm({ nombre: regla.nombre, descripcion: regla.descripcion || '', tipo: regla.tipo, condicion: regla.condicion, accion: regla.accion, prioridad: regla.prioridad });
    setEditingReglaId(regla.id);
    setModalRegla(true);
  };

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando alertas...</div>;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Alertas Inteligentes</h1>
          <p className="text-sm text-gray-500">Sistema de alertas configurables por reglas</p>
        </div>
        <div className="flex gap-2">
          <button onClick={evaluarTodas} disabled={evaluando} className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700 disabled:opacity-50">
            {evaluando ? 'Evaluando...' : 'Evaluar Reglas'}
          </button>
          <button onClick={leerTodas} className="px-4 py-2 border rounded-lg text-sm hover:bg-gray-50 dark:hover:bg-gray-700">
            Marcar Todas Leídas
          </button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard label="Total Alertas" value={resumen?.totalAlertas || 0} color="blue" />
        <SummaryCard label="Sin Leer" value={resumen?.noLeidas || 0} color="amber" />
        <SummaryCard label="Críticas sin Resolver" value={resumen?.criticasSinResolver || 0} color="red" />
        <SummaryCard label="Reglas Activas" value={resumen?.reglasActivas || 0} color="green" />
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {(['alertas', 'reglas'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-blue-600' : 'text-gray-600 hover:text-gray-900'}`}>
            {t === 'alertas' ? `Alertas Activas (${resumen?.noLeidas || 0})` : `Configurar Reglas (${reglas.length})`}
          </button>
        ))}
      </div>

      {/* Alertas Tab */}
      {tab === 'alertas' && (
        <>
          <div className="flex flex-wrap gap-3">
            <select value={filtro.prioridad} onChange={e => { setFiltro(f => ({ ...f, prioridad: e.target.value })); setPage(1); }}
              className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
              <option value="">Todas las prioridades</option>
              <option value="CRITICA">Crítica</option>
              <option value="ALTA">Alta</option>
              <option value="MEDIA">Media</option>
              <option value="BAJA">Baja</option>
            </select>
            <select value={filtro.leida} onChange={e => { setFiltro(f => ({ ...f, leida: e.target.value })); setPage(1); }}
              className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
              <option value="">Todas</option>
              <option value="false">Sin leer</option>
              <option value="true">Leídas</option>
            </select>
            <select value={filtro.resuelta} onChange={e => { setFiltro(f => ({ ...f, resuelta: e.target.value })); setPage(1); }}
              className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
              <option value="">Todas</option>
              <option value="false">Sin resolver</option>
              <option value="true">Resueltas</option>
            </select>
          </div>

          <div className="space-y-3">
            {alertas.map(a => {
              const pc = PRIORIDAD_COLORS[a.prioridad] || PRIORIDAD_COLORS.MEDIA;
              return (
                <div key={a.id} className={`bg-white dark:bg-gray-800 rounded-xl shadow p-4 border-l-4 ${a.resuelta ? 'border-green-400 opacity-60' : a.leida ? 'border-gray-300' : `border-l-4`} ${!a.leida ? 'ring-1 ring-blue-200 dark:ring-blue-800' : ''}`}
                  style={{ borderLeftColor: a.resuelta ? undefined : a.prioridad === 'CRITICA' ? '#ef4444' : a.prioridad === 'ALTA' ? '#f97316' : a.prioridad === 'MEDIA' ? '#3b82f6' : '#9ca3af' }}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${pc.bg} ${pc.text}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${pc.dot}`}></span>
                          {a.prioridad}
                        </span>
                        {a.regla && <span className="text-xs text-gray-500 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded">{TIPO_LABELS[a.regla.tipo] || a.regla.tipo}</span>}
                        {!a.leida && <span className="w-2 h-2 rounded-full bg-blue-500"></span>}
                        {a.resuelta && <span className="text-xs text-green-600 font-medium">Resuelta</span>}
                      </div>
                      <h4 className="font-semibold text-gray-900 dark:text-white mt-1">{a.titulo}</h4>
                      <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">{a.mensaje}</p>
                      <p className="text-xs text-gray-400 mt-1">{new Date(a.createdAt).toLocaleString('es-ES')}</p>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      {!a.leida && (
                        <button onClick={() => marcarLeida(a.id)} className="px-3 py-1.5 text-xs border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">Leída</button>
                      )}
                      {!a.resuelta && (
                        <button onClick={() => resolver(a.id)} className="px-3 py-1.5 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700">Resolver</button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            {alertas.length === 0 && (
              <div className="text-center py-12 text-gray-500">
                <p className="text-lg">No hay alertas</p>
                <p className="text-sm mt-1">Configura reglas y ejecuta la evaluación para generar alertas</p>
              </div>
            )}
          </div>

          {totalAlertas > 25 && (
            <div className="flex justify-center gap-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page <= 1} className="px-3 py-1 rounded border text-sm disabled:opacity-50">Anterior</button>
              <span className="px-3 py-1 text-sm text-gray-500">Página {page} de {Math.ceil(totalAlertas / 25)}</span>
              <button onClick={() => setPage(p => p + 1)} disabled={page >= Math.ceil(totalAlertas / 25)} className="px-3 py-1 rounded border text-sm disabled:opacity-50">Siguiente</button>
            </div>
          )}
        </>
      )}

      {/* Reglas Tab */}
      {tab === 'reglas' && (
        <>
          <div className="flex gap-2">
            <button onClick={() => { setReglaForm({ nombre: '', descripcion: '', tipo: 'VENCIMIENTO', condicion: '{}', accion: 'NOTIFICACION', prioridad: 'MEDIA' }); setEditingReglaId(null); setModalRegla(true); }}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Nueva Regla</button>
            <button onClick={cargarPredefinidas} className="px-4 py-2 border rounded-lg text-sm hover:bg-gray-50 dark:hover:bg-gray-700">
              Cargar Predefinidas
            </button>
          </div>

          <div className="space-y-3">
            {reglas.map(r => {
              const pc = PRIORIDAD_COLORS[r.prioridad] || PRIORIDAD_COLORS.MEDIA;
              return (
                <div key={r.id} className={`bg-white dark:bg-gray-800 rounded-xl shadow p-4 ${!r.activa ? 'opacity-50' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h4 className="font-semibold text-gray-900 dark:text-white">{r.nombre}</h4>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${pc.bg} ${pc.text}`}>{r.prioridad}</span>
                        <span className="text-xs text-gray-500 bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded">{TIPO_LABELS[r.tipo] || r.tipo}</span>
                        <span className={`text-xs px-2 py-0.5 rounded ${r.activa ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' : 'bg-gray-100 text-gray-500'}`}>
                          {r.activa ? 'Activa' : 'Inactiva'}
                        </span>
                      </div>
                      {r.descripcion && <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">{r.descripcion}</p>}
                      <div className="flex gap-4 mt-2 text-xs text-gray-500">
                        <span>Disparada: {r.vecesDisparada}x</span>
                        <span>Alertas: {r._count?.alertasGeneradas || 0}</span>
                        {r.ultimaEjecucion && <span>Última: {new Date(r.ultimaEjecucion).toLocaleString('es-ES')}</span>}
                        <span>Acción: {r.accion}</span>
                      </div>
                    </div>
                    <div className="flex gap-2 shrink-0">
                      <button onClick={() => ejecutarRegla(r.id)} className="px-3 py-1.5 text-xs bg-purple-600 text-white rounded-lg hover:bg-purple-700">Ejecutar</button>
                      <button onClick={() => toggleRegla(r.id, r.activa)} className="px-3 py-1.5 text-xs border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">
                        {r.activa ? 'Desactivar' : 'Activar'}
                      </button>
                      <button onClick={() => editarRegla(r)} className="px-3 py-1.5 text-xs border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">Editar</button>
                      <button onClick={() => eliminarRegla(r.id)} className="px-3 py-1.5 text-xs text-red-600 border border-red-200 rounded-lg hover:bg-red-50">Eliminar</button>
                    </div>
                  </div>
                </div>
              );
            })}
            {reglas.length === 0 && (
              <div className="text-center py-12 text-gray-500">
                <p className="text-lg">No hay reglas configuradas</p>
                <p className="text-sm mt-1">Crea una nueva regla o carga las predefinidas</p>
              </div>
            )}
          </div>
        </>
      )}

      {/* Modal Regla */}
      {modalRegla && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg p-6">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{editingReglaId ? 'Editar Regla' : 'Nueva Regla'}</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1">Nombre</label>
                <input value={reglaForm.nombre} onChange={e => setReglaForm(f => ({ ...f, nombre: e.target.value }))}
                  className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700" placeholder="Nombre de la regla" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Descripción</label>
                <textarea value={reglaForm.descripcion} onChange={e => setReglaForm(f => ({ ...f, descripcion: e.target.value }))}
                  className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700" rows={2} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Tipo</label>
                  <select value={reglaForm.tipo} onChange={e => setReglaForm(f => ({ ...f, tipo: e.target.value }))}
                    className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700">
                    <option value="VENCIMIENTO">Vencimiento</option>
                    <option value="STOCK">Stock</option>
                    <option value="COBRO">Cobro</option>
                    <option value="PRESUPUESTO">Presupuesto</option>
                    <option value="PERSONALIZADA">Personalizada</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Prioridad</label>
                  <select value={reglaForm.prioridad} onChange={e => setReglaForm(f => ({ ...f, prioridad: e.target.value }))}
                    className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700">
                    <option value="BAJA">Baja</option>
                    <option value="MEDIA">Media</option>
                    <option value="ALTA">Alta</option>
                    <option value="CRITICA">Crítica</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Acción</label>
                <select value={reglaForm.accion} onChange={e => setReglaForm(f => ({ ...f, accion: e.target.value }))}
                  className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700">
                  <option value="NOTIFICACION">Solo Notificación</option>
                  <option value="EMAIL">Solo Email</option>
                  <option value="AMBAS">Notificación + Email</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Condición (JSON)</label>
                <textarea value={reglaForm.condicion} onChange={e => setReglaForm(f => ({ ...f, condicion: e.target.value }))}
                  className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700 font-mono text-xs" rows={3}
                  placeholder='{"entidad":"factura","campo":"diasPendiente","operador":"mayor_que","valor":30}' />
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => { setModalRegla(false); setEditingReglaId(null); }} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={guardarRegla} disabled={!reglaForm.nombre} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
                {editingReglaId ? 'Guardar' : 'Crear'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SummaryCard({ label, value, color }: { label: string; value: number; color: string }) {
  const colors: Record<string, string> = {
    blue: 'bg-blue-50 dark:bg-blue-900/20 text-blue-600',
    amber: 'bg-amber-50 dark:bg-amber-900/20 text-amber-600',
    red: 'bg-red-50 dark:bg-red-900/20 text-red-600',
    green: 'bg-green-50 dark:bg-green-900/20 text-green-600',
  };
  return (
    <div className={`${colors[color] || colors.blue} rounded-xl p-4`}>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
    </div>
  );
}
