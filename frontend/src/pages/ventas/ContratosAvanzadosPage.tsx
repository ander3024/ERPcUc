import { useState, useEffect, useCallback } from 'react';
import {
  LineChart, Line, PieChart, Pie, Cell, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend
} from 'recharts';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n);

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];
const ESTADO_COLORS: Record<string, string> = { activo: '#10b981', cancelado: '#ef4444', finalizado: '#94a3b8', pausado: '#f59e0b' };

export default function ContratosAvanzadosPage() {
  const [tab, setTab] = useState<'dashboard' | 'contratos' | 'renovaciones'>('dashboard');
  const [dashboard, setDashboard] = useState<any>(null);
  const [mrr, setMrr] = useState<any[]>([]);
  const [contratos, setContratos] = useState<any[]>([]);
  const [proximas, setProximas] = useState<any[]>([]);
  const [churn, setChurn] = useState<any>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [detalle, setDetalle] = useState<any>(null);
  const [modalSLA, setModalSLA] = useState(false);
  const [slaForm, setSlaForm] = useState({ nombre: '', metrica: 'DISPONIBILIDAD', objetivo: 99.9, unidad: 'PORCENTAJE', penalizacion: 0 });
  const [modalRenovar, setModalRenovar] = useState<string | null>(null);
  const [renForm, setRenForm] = useState({ tipo: 'MANUAL', importeNuevo: 0, condiciones: '' });
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [d, m, c, p, ch] = await Promise.all([
        fetch(`${API}/contratos-avanzados/dashboard`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/contratos-avanzados/mrr`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/contratos-avanzados`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/contratos-avanzados/proximas-renovaciones`, { headers: headers() }).then(r => r.json()),
        fetch(`${API}/contratos-avanzados/churn`, { headers: headers() }).then(r => r.json()),
      ]);
      setDashboard(d);
      setMrr(Array.isArray(m) ? m : []);
      setContratos(Array.isArray(c) ? c : []);
      setProximas(Array.isArray(p) ? p : []);
      setChurn(ch);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const cargarDetalle = async (id: string) => {
    if (expandedId === id) { setExpandedId(null); setDetalle(null); return; }
    const r = await fetch(`${API}/contratos-avanzados/${id}`, { headers: headers() });
    setDetalle(await r.json());
    setExpandedId(id);
  };

  const crearSLA = async () => {
    if (!expandedId) return;
    await fetch(`${API}/contratos-avanzados/${expandedId}/sla`, {
      method: 'POST', headers: headers(), body: JSON.stringify(slaForm),
    });
    setModalSLA(false);
    setSlaForm({ nombre: '', metrica: 'DISPONIBILIDAD', objetivo: 99.9, unidad: 'PORCENTAJE', penalizacion: 0 });
    cargarDetalle(expandedId);
  };

  const eliminarSLA = async (slaId: string) => {
    await fetch(`${API}/contratos-avanzados/sla/${slaId}`, { method: 'DELETE', headers: headers() });
    if (expandedId) cargarDetalle(expandedId);
  };

  const renovar = async () => {
    if (!modalRenovar) return;
    await fetch(`${API}/contratos-avanzados/${modalRenovar}/renovar`, {
      method: 'POST', headers: headers(), body: JSON.stringify(renForm),
    });
    setModalRenovar(null);
    cargar();
  };

  const aprobarRenovacion = async (renId: string) => {
    await fetch(`${API}/contratos-avanzados/renovacion/${renId}/aprobar`, { method: 'POST', headers: headers() });
    cargar();
    if (expandedId) cargarDetalle(expandedId);
  };

  const rechazarRenovacion = async (renId: string) => {
    await fetch(`${API}/contratos-avanzados/renovacion/${renId}/rechazar`, { method: 'POST', headers: headers() });
    cargar();
    if (expandedId) cargarDetalle(expandedId);
  };

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando contratos avanzados...</div>;

  const d = dashboard || {};
  const statusData = contratos.reduce((acc: any[], c: any) => {
    const ex = acc.find((a: any) => a.name === c.estado);
    if (ex) ex.value++; else acc.push({ name: c.estado, value: 1 });
    return acc;
  }, []);

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1600px] mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Contratos Avanzados</h1>
          <p className="text-sm text-gray-500">SLA, renovaciones y MRR</p>
        </div>
        <button onClick={cargar} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Actualizar</button>
      </div>

      <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-lg p-1">
        {(['dashboard', 'contratos', 'renovaciones'] as const).map(t => (
          <button key={t} onClick={() => setTab(t)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium transition-colors ${tab === t ? 'bg-white dark:bg-gray-700 shadow text-blue-600' : 'text-gray-600'}`}>
            {t === 'dashboard' ? 'Dashboard' : t === 'contratos' ? 'Contratos' : 'Renovaciones'}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KPI label="MRR" value={fmt(d.mrr || 0)} color="blue" />
            <KPI label="Contratos Activos" value={String(d.activos || 0)} sub={`de ${d.totalContratos || 0}`} color="green" />
            <KPI label="Por Vencer (30d)" value={String(d.porVencer?.en30 || 0)} color="amber" />
            <KPI label="Tasa Renovación" value={`${d.tasaRenovacion || 0}%`} color="purple" />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Evolución MRR (12 meses)</h3>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={mrr}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="mes" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
                  <Tooltip formatter={(v: number) => fmt(v)} />
                  <Line type="monotone" dataKey="mrr" stroke="#3b82f6" strokeWidth={3} dot={{ fill: '#3b82f6', r: 4 }} name="MRR" />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Contratos por Estado</h3>
              <ResponsiveContainer width="100%" height={280}>
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} innerRadius={50}
                    label={({ name, percent }: any) => `${name} (${(percent*100).toFixed(0)}%)`}>
                    {statusData.map((e: any, i: number) => <Cell key={i} fill={ESTADO_COLORS[e.name] || COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          {proximas.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Próximos a Vencer</h3>
              <div className="space-y-2">
                {proximas.map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-700">
                    <div>
                      <span className="font-medium text-gray-900 dark:text-white">{c.nombre}</span>
                      <span className="text-sm text-gray-500 ml-2">({c.cliente?.nombre})</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-medium">{fmt(c.total)}</span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${c.urgencia === 'CRITICA' ? 'bg-red-100 text-red-700' : c.urgencia === 'ALTA' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                        {c.diasRestantes}d
                      </span>
                      <button onClick={() => { setModalRenovar(c.id); setRenForm({ tipo: 'MANUAL', importeNuevo: c.total, condiciones: '' }); }}
                        className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">Renovar</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {churn && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <KPI label="Retención" value={`${churn.retentionRate}%`} color="green" />
              <KPI label="Churn Rate" value={`${churn.churnRate}%`} color="red" />
              <KPI label="Cancelados" value={String(churn.cancelados)} color="amber" />
              <KPI label="Activos" value={String(churn.activos)} color="blue" />
            </div>
          )}
        </>
      )}

      {tab === 'contratos' && (
        <div className="space-y-3">
          {contratos.map((c: any) => (
            <div key={c.id} className="bg-white dark:bg-gray-800 rounded-xl shadow">
              <div className="flex items-center justify-between p-4 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700 rounded-xl" onClick={() => cargarDetalle(c.id)}>
                <div className="flex items-center gap-3">
                  <span className={`w-3 h-3 rounded-full`} style={{ backgroundColor: ESTADO_COLORS[c.estado] || '#94a3b8' }} />
                  <div>
                    <span className="font-medium text-gray-900 dark:text-white">{c.numero} - {c.nombre}</span>
                    <span className="text-sm text-gray-500 ml-2">{c.cliente?.nombre}</span>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  {c.slaCumplimiento !== null && (
                    <span className={`px-2 py-1 rounded text-xs font-medium ${c.slaCumplimiento >= 90 ? 'bg-green-100 text-green-700' : c.slaCumplimiento >= 70 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                      SLA {c.slaCumplimiento}%
                    </span>
                  )}
                  <span className="font-medium">{fmt(c.total)}</span>
                  <span className="text-sm text-gray-500">{c.periodicidad}</span>
                  <span className="text-gray-400">{expandedId === c.id ? '▲' : '▼'}</span>
                </div>
              </div>

              {expandedId === c.id && detalle && (
                <div className="border-t dark:border-gray-700 p-4 space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="font-semibold text-gray-900 dark:text-white">SLAs</h4>
                    <button onClick={() => setModalSLA(true)} className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">+ SLA</button>
                  </div>
                  {(detalle.slas || []).length === 0 && <p className="text-sm text-gray-500">Sin SLAs definidos</p>}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {(detalle.slas || []).map((s: any) => (
                      <div key={s.id} className="border dark:border-gray-600 rounded-lg p-3">
                        <div className="flex justify-between items-start">
                          <div>
                            <p className="font-medium text-sm">{s.nombre}</p>
                            <p className="text-xs text-gray-500">{s.metrica}</p>
                          </div>
                          <button onClick={() => eliminarSLA(s.id)} className="text-red-500 text-xs hover:text-red-700">×</button>
                        </div>
                        <div className="mt-2">
                          <div className="flex justify-between text-xs">
                            <span>Objetivo: {s.objetivo}{s.unidad === 'PORCENTAJE' ? '%' : ` ${s.unidad.toLowerCase()}`}</span>
                            <span className={s.cumplido ? 'text-green-600' : 'text-red-600'}>{s.cumplido ? 'Cumplido' : 'Incumplido'}</span>
                          </div>
                          {s.valorActual !== null && (
                            <div className="mt-1">
                              <div className="w-full bg-gray-200 dark:bg-gray-600 rounded-full h-2">
                                <div className={`h-2 rounded-full ${s.cumplido ? 'bg-green-500' : 'bg-red-500'}`}
                                  style={{ width: `${Math.min(100, (s.valorActual / s.objetivo) * 100)}%` }} />
                              </div>
                              <p className="text-xs text-gray-500 mt-1">Actual: {s.valorActual}</p>
                            </div>
                          )}
                          {s.penalizacion && <p className="text-xs text-red-500 mt-1">Penalización: {fmt(s.penalizacion)}</p>}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex justify-between items-center mt-4">
                    <h4 className="font-semibold text-gray-900 dark:text-white">Renovaciones</h4>
                    <button onClick={() => { setModalRenovar(c.id); setRenForm({ tipo: 'MANUAL', importeNuevo: c.total, condiciones: '' }); }}
                      className="px-3 py-1 bg-green-600 text-white rounded text-xs hover:bg-green-700">+ Renovar</button>
                  </div>
                  {(detalle.renovaciones || []).length === 0 && <p className="text-sm text-gray-500">Sin renovaciones</p>}
                  {(detalle.renovaciones || []).map((r: any) => (
                    <div key={r.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                      <div>
                        <span className="text-sm font-medium">{r.tipo}</span>
                        <span className="text-xs text-gray-500 ml-2">{new Date(r.fechaRenovacion).toLocaleDateString('es-ES')}</span>
                        <span className="text-xs text-gray-500 ml-2">{fmt(r.importeAnterior)} → {fmt(r.importeNuevo)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-1 rounded text-xs ${r.estado === 'APROBADA' ? 'bg-green-100 text-green-700' : r.estado === 'RECHAZADA' ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-700'}`}>
                          {r.estado}
                        </span>
                        {r.estado === 'PENDIENTE' && (
                          <>
                            <button onClick={() => aprobarRenovacion(r.id)} className="px-2 py-1 bg-green-600 text-white rounded text-xs">Aprobar</button>
                            <button onClick={() => rechazarRenovacion(r.id)} className="px-2 py-1 bg-red-600 text-white rounded text-xs">Rechazar</button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
          {contratos.length === 0 && <p className="text-center text-gray-500 py-8">No hay contratos</p>}
        </div>
      )}

      {tab === 'renovaciones' && (
        <>
          {churn && (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              <KPI label="Tasa Renovación" value={`${d.tasaRenovacion || 0}%`} color="green" />
              <KPI label="Retención" value={`${churn.retentionRate}%`} color="blue" />
              <KPI label="Churn" value={`${churn.churnRate}%`} color="red" />
            </div>
          )}
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
            <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Historial de Renovaciones</h3>
            {contratos.filter((c: any) => (c.slas || []).length > 0 || true).map((c: any) => {
              const rens = (detalle && expandedId === c.id) ? detalle.renovaciones : [];
              return null;
            })}
            <div className="space-y-3">
              {proximas.length > 0 ? proximas.map((c: any) => (
                <div key={c.id} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
                  <div>
                    <p className="font-medium">{c.nombre}</p>
                    <p className="text-sm text-gray-500">{c.cliente?.nombre} · Vence: {c.fechaFin ? new Date(c.fechaFin).toLocaleDateString('es-ES') : '-'}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-medium">{fmt(c.total)}</span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${c.urgencia === 'CRITICA' ? 'bg-red-100 text-red-700' : c.urgencia === 'ALTA' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>
                      {c.diasRestantes} días
                    </span>
                    <button onClick={() => { setModalRenovar(c.id); setRenForm({ tipo: 'MANUAL', importeNuevo: c.total, condiciones: '' }); }}
                      className="px-3 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700">Renovar</button>
                  </div>
                </div>
              )) : <p className="text-center text-gray-500 py-4">No hay contratos pendientes de renovación</p>}
            </div>
          </div>

          {churn && churn.canceladosRecientes && churn.canceladosRecientes.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow p-5">
              <h3 className="font-semibold text-gray-900 dark:text-white mb-4">Contratos Perdidos (Recientes)</h3>
              <div className="space-y-2">
                {churn.canceladosRecientes.map((c: any) => (
                  <div key={c.id} className="flex items-center justify-between p-3 bg-red-50 dark:bg-red-900/20 rounded-lg">
                    <div>
                      <p className="font-medium text-red-800 dark:text-red-300">{c.nombre}</p>
                      <p className="text-sm text-red-600 dark:text-red-400">{c.cliente}</p>
                    </div>
                    <span className="font-medium text-red-700">{fmt(c.total)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal SLA */}
      {modalSLA && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold mb-4">Nuevo SLA</h3>
            <div className="space-y-3">
              <input placeholder="Nombre" value={slaForm.nombre} onChange={e => setSlaForm(f => ({ ...f, nombre: e.target.value }))} className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700" />
              <select value={slaForm.metrica} onChange={e => setSlaForm(f => ({ ...f, metrica: e.target.value }))} className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700">
                <option value="DISPONIBILIDAD">Disponibilidad</option>
                <option value="TIEMPO_RESPUESTA">Tiempo de Respuesta</option>
                <option value="RESOLUCION">Resolución</option>
                <option value="SATISFACCION">Satisfacción</option>
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input type="number" placeholder="Objetivo" value={slaForm.objetivo} onChange={e => setSlaForm(f => ({ ...f, objetivo: Number(e.target.value) }))} className="border rounded-lg px-3 py-2 bg-white dark:bg-gray-700" />
                <select value={slaForm.unidad} onChange={e => setSlaForm(f => ({ ...f, unidad: e.target.value }))} className="border rounded-lg px-3 py-2 bg-white dark:bg-gray-700">
                  <option value="PORCENTAJE">%</option>
                  <option value="HORAS">Horas</option>
                  <option value="DIAS">Días</option>
                </select>
              </div>
              <input type="number" placeholder="Penalización (EUR)" value={slaForm.penalizacion} onChange={e => setSlaForm(f => ({ ...f, penalizacion: Number(e.target.value) }))} className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700" />
            </div>
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={() => setModalSLA(false)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={crearSLA} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Crear SLA</button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Renovar */}
      {modalRenovar && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-md p-6">
            <h3 className="text-lg font-bold mb-4">Renovar Contrato</h3>
            <div className="space-y-3">
              <select value={renForm.tipo} onChange={e => setRenForm(f => ({ ...f, tipo: e.target.value }))} className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700">
                <option value="MANUAL">Manual</option>
                <option value="AUTOMATICA">Automática</option>
                <option value="RENEGOCIACION">Renegociación</option>
              </select>
              <input type="number" placeholder="Nuevo Importe" value={renForm.importeNuevo} onChange={e => setRenForm(f => ({ ...f, importeNuevo: Number(e.target.value) }))} className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700" />
              <textarea placeholder="Condiciones..." value={renForm.condiciones} onChange={e => setRenForm(f => ({ ...f, condiciones: e.target.value }))} className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700" rows={3} />
            </div>
            <div className="flex justify-end gap-3 mt-4">
              <button onClick={() => setModalRenovar(null)} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={renovar} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700">Renovar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function KPI({ label, value, sub, color }: { label: string; value: string; sub?: string; color: string }) {
  const bg: Record<string, string> = { blue: 'bg-blue-50 dark:bg-blue-900/20', green: 'bg-green-50 dark:bg-green-900/20', amber: 'bg-amber-50 dark:bg-amber-900/20', red: 'bg-red-50 dark:bg-red-900/20', purple: 'bg-purple-50 dark:bg-purple-900/20' };
  const text: Record<string, string> = { blue: 'text-blue-600', green: 'text-green-600', amber: 'text-amber-600', red: 'text-red-600', purple: 'text-purple-600' };
  return (
    <div className={`${bg[color]} rounded-xl p-4`}>
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">{label}</p>
      <p className={`text-2xl font-bold mt-1 ${text[color]}`}>{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}
