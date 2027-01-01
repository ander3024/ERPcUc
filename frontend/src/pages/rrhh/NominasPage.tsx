import { useState, useEffect, useCallback } from 'react';
import {
  Users, DollarSign, Calculator, FileText, Plus, Search, X, Save, Check,
  ChevronRight, Calendar, BarChart3, Trash2, Edit3, CreditCard, RefreshCw,
  AlertCircle, CheckCircle, Clock, Briefcase, Hash, Percent, ArrowRight,
} from 'lucide-react';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const fmtNum = (n: number) => new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '-';
const inp = 'w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500';
const btnPrimary = 'px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700';
const btnSecondary = 'px-4 py-2 text-sm font-medium text-slate-300 bg-slate-800 rounded-lg hover:bg-slate-700 border border-slate-700';
const getHeaders = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.getItem('accessToken') || '') });

const ESTADO_NOM: Record<string, { label: string; cls: string }> = {
  BORRADOR: { label: 'Borrador', cls: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20' },
  CALCULADA: { label: 'Calculada', cls: 'bg-blue-500/10 text-blue-400 border border-blue-500/20' },
  APROBADA: { label: 'Aprobada', cls: 'bg-green-500/10 text-green-400 border border-green-500/20' },
  PAGADA: { label: 'Pagada', cls: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' },
};

const CONTRATOS: Record<string, { label: string; cls: string }> = {
  INDEFINIDO: { label: 'Indefinido', cls: 'bg-blue-500/10 text-blue-300 border border-blue-500/20' },
  TEMPORAL: { label: 'Temporal', cls: 'bg-orange-500/10 text-orange-300 border border-orange-500/20' },
  PRACTICAS: { label: 'Practicas', cls: 'bg-purple-500/10 text-purple-300 border border-purple-500/20' },
  FORMACION: { label: 'Formacion', cls: 'bg-cyan-500/10 text-cyan-300 border border-cyan-500/20' },
};

const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// ============================================================
// EMPLEADOS TAB
// ============================================================
function TabEmpleados() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<any | null>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(''), 3000); };

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ search: debouncedSearch, limit: '50' });
      const r = await apiFetch(`${API}/empleados?${params}`, { headers: getHeaders() }).then(r => r.json());
      setData(r.data || []);
    } catch { setData([]); }
    setLoading(false);
  }, [debouncedSearch]);

  useEffect(() => { cargar(); }, [cargar]);

  const openNew = () => {
    setEditItem(null);
    setForm({ nombre: '', apellidos: '', nif: '', nSS: '', categoria: '', departamento: '', salarioBruto: 0, cuentaBancaria: '', tipoContrato: 'INDEFINIDO', jornadaHoras: 40, retencionIRPF: 15 });
    setShowModal(true);
  };

  const openEdit = (emp: any) => {
    setEditItem(emp);
    setForm({
      nombre: emp.nombre || '', apellidos: emp.apellidos || '', nif: emp.nif || '', nSS: emp.nSS || '',
      categoria: emp.categoria || '', departamento: emp.departamento?.nombre || '',
      salarioBruto: emp.salarioBruto || 0, cuentaBancaria: emp.cuentaBancaria || '',
      tipoContrato: emp.tipoContrato || 'INDEFINIDO', jornadaHoras: emp.jornadaHoras || 40,
      retencionIRPF: emp.retencionIRPF ?? 15,
    });
    setShowModal(true);
  };

  const guardar = async () => {
    setSaving(true);
    try {
      const url = editItem ? `${API}/empleados/${editItem.id}` : `${API}/empleados`;
      const method = editItem ? 'PUT' : 'POST';
      const body = { ...form, salarioBruto: Number(form.salarioBruto), jornadaHoras: Number(form.jornadaHoras), retencionIRPF: Number(form.retencionIRPF) };
      const r = await apiFetch(url, { method, headers: getHeaders(), body: JSON.stringify(body) });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error || 'Error'); }
      showToast(editItem ? 'Empleado actualizado' : 'Empleado creado');
      setShowModal(false);
      cargar();
    } catch (e: any) { showToast(e.message); }
    setSaving(false);
  };

  const initials = (n: string, a: string) => ((n?.[0] || '') + (a?.[0] || '')).toUpperCase();

  return (
    <div>
      {toast && <div className="fixed top-4 right-4 z-50 bg-blue-600 text-white px-4 py-2 rounded-lg shadow-lg text-sm">{toast}</div>}

      <div className="flex items-center justify-between mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
          <input className={inp + ' pl-9'} placeholder="Buscar empleado..." value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <button onClick={openNew} className={btnPrimary + ' flex items-center gap-2 ml-4'}>
          <Plus className="w-4 h-4" /> Nuevo empleado
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><RefreshCw className="w-6 h-6 text-slate-500 animate-spin" /></div>
      ) : data.length === 0 ? (
        <div className="text-center py-12 text-slate-500">No hay empleados</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-700">
                <th className="pb-3 pl-4">Empleado</th>
                <th className="pb-3">DNI</th>
                <th className="pb-3">Categoria</th>
                <th className="pb-3 text-right">Salario bruto</th>
                <th className="pb-3">Contrato</th>
                <th className="pb-3 text-right">IRPF %</th>
                <th className="pb-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {data.map((emp: any) => {
                const ct = CONTRATOS[emp.tipoContrato] || { label: emp.tipoContrato || '-', cls: 'bg-slate-500/10 text-slate-300 border border-slate-500/20' };
                return (
                  <tr key={emp.id} className="border-b border-slate-800 hover:bg-slate-800/50 cursor-pointer" onClick={() => openEdit(emp)}>
                    <td className="py-3 pl-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-blue-600/20 text-blue-400 flex items-center justify-center text-xs font-bold">
                          {initials(emp.nombre, emp.apellidos)}
                        </div>
                        <div>
                          <div className="text-white font-medium">{emp.nombre} {emp.apellidos}</div>
                          <div className="text-slate-500 text-xs">{emp.numeroEmpleado}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 text-slate-300">{emp.nif || '-'}</td>
                    <td className="py-3 text-slate-300">{emp.categoria || '-'}</td>
                    <td className="py-3 text-right text-white font-medium">{fmtNum(emp.salarioBruto || 0)} &euro;</td>
                    <td className="py-3">
                      <span className={`text-xs px-2 py-0.5 rounded-full ${ct.cls}`}>{ct.label}</span>
                    </td>
                    <td className="py-3 text-right text-slate-300">{emp.retencionIRPF ?? 15}%</td>
                    <td className="py-3 text-right">
                      <button onClick={e => { e.stopPropagation(); openEdit(emp); }} className="p-1 hover:bg-slate-700 rounded">
                        <Edit3 className="w-4 h-4 text-slate-400" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal empleado */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowModal(false)}>
          <div className="bg-slate-900 rounded-xl border border-slate-700 w-full max-w-lg p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">{editItem ? 'Editar empleado' : 'Nuevo empleado'}</h3>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="grid grid-cols-2 gap-3 max-h-[60vh] overflow-y-auto pr-1">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Nombre *</label>
                <input className={inp} value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Apellidos *</label>
                <input className={inp} value={form.apellidos} onChange={e => setForm({ ...form, apellidos: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">DNI / NIF *</label>
                <input className={inp} value={form.nif} onChange={e => setForm({ ...form, nif: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">N. Seg. Social</label>
                <input className={inp} value={form.nSS} onChange={e => setForm({ ...form, nSS: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Categoria</label>
                <input className={inp} value={form.categoria} onChange={e => setForm({ ...form, categoria: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Departamento</label>
                <input className={inp} value={form.departamento} onChange={e => setForm({ ...form, departamento: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Salario bruto mensual</label>
                <input className={inp} type="number" step="0.01" value={form.salarioBruto} onChange={e => setForm({ ...form, salarioBruto: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Cuenta bancaria</label>
                <input className={inp} value={form.cuentaBancaria} onChange={e => setForm({ ...form, cuentaBancaria: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Tipo contrato</label>
                <select className={inp} value={form.tipoContrato} onChange={e => setForm({ ...form, tipoContrato: e.target.value })}>
                  <option value="INDEFINIDO">Indefinido</option>
                  <option value="TEMPORAL">Temporal</option>
                  <option value="PRACTICAS">Practicas</option>
                  <option value="FORMACION">Formacion</option>
                </select>
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Jornada (horas)</label>
                <input className={inp} type="number" value={form.jornadaHoras} onChange={e => setForm({ ...form, jornadaHoras: e.target.value })} />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Retencion IRPF %</label>
                <input className={inp} type="number" step="0.01" value={form.retencionIRPF} onChange={e => setForm({ ...form, retencionIRPF: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowModal(false)} className={btnSecondary}>Cancelar</button>
              <button onClick={guardar} disabled={saving} className={btnPrimary + ' flex items-center gap-2'}>
                <Save className="w-4 h-4" /> {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// NOMINAS DEL MES TAB
// ============================================================
function TabNominas() {
  const [periodo, setPeriodo] = useState(currentPeriod());
  const [nominas, setNominas] = useState<any[]>([]);
  const [resumen, setResumen] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [selected, setSelected] = useState<any | null>(null);
  const [toast, setToast] = useState('');

  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(''), 3000); };

  const cargar = useCallback(async () => {
    if (!periodo) return;
    setLoading(true);
    try {
      const r = await apiFetch(`${API}/periodo/${periodo}`, { headers: getHeaders() }).then(r => r.json());
      setNominas(r.data || []);
      setResumen(r.resumen || null);
    } catch { setNominas([]); }
    setLoading(false);
  }, [periodo]);

  useEffect(() => { cargar(); }, [cargar]);

  const calcular = async () => {
    setCalculating(true);
    try {
      const r = await apiFetch(`${API}/calcular`, {
        method: 'POST', headers: getHeaders(), body: JSON.stringify({ periodo }),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Error');
      showToast(data.message || `${data.total} nominas calculadas`);
      cargar();
    } catch (e: any) { showToast(e.message); }
    setCalculating(false);
  };

  const aprobar = async (id: string) => {
    try {
      const r = await apiFetch(`${API}/${id}/aprobar`, { method: 'PUT', headers: getHeaders() });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error); }
      showToast('Nomina aprobada');
      cargar();
      if (selected?.id === id) {
        const updated = await apiFetch(`${API}/${id}`, { headers: getHeaders() }).then(r => r.json());
        setSelected(updated);
      }
    } catch (e: any) { showToast(e.message); }
  };

  const pagar = async (id: string) => {
    try {
      const r = await apiFetch(`${API}/${id}/pagar`, { method: 'PUT', headers: getHeaders() });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error); }
      showToast('Nomina marcada como pagada');
      cargar();
      if (selected?.id === id) {
        const updated = await apiFetch(`${API}/${id}`, { headers: getHeaders() }).then(r => r.json());
        setSelected(updated);
      }
    } catch (e: any) { showToast(e.message); }
  };

  const openDetail = async (nom: any) => {
    try {
      const r = await apiFetch(`${API}/${nom.id}`, { headers: getHeaders() }).then(r => r.json());
      setSelected(r);
    } catch { setSelected(nom); }
  };

  return (
    <div className="flex gap-4">
      {toast && <div className="fixed top-4 right-4 z-50 bg-blue-600 text-white px-4 py-2 rounded-lg shadow-lg text-sm">{toast}</div>}

      <div className={selected ? 'flex-1 min-w-0' : 'w-full'}>
        {/* Header */}
        <div className="flex items-center gap-3 mb-4 flex-wrap">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input type="month" className={inp + ' w-44'} value={periodo} onChange={e => setPeriodo(e.target.value)} />
          </div>
          <button onClick={calcular} disabled={calculating} className={btnPrimary + ' flex items-center gap-2'}>
            <Calculator className="w-4 h-4" /> {calculating ? 'Calculando...' : 'Calcular nominas'}
          </button>
          <button onClick={cargar} className={btnSecondary + ' flex items-center gap-2'}>
            <RefreshCw className="w-4 h-4" /> Actualizar
          </button>
        </div>

        {/* Summary cards */}
        {resumen && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
            <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
              <div className="text-xs text-slate-400 mb-1">Total bruto</div>
              <div className="text-lg font-bold text-white">{fmtNum(resumen.totalBruto || 0)} &euro;</div>
            </div>
            <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
              <div className="text-xs text-slate-400 mb-1">Total deducciones</div>
              <div className="text-lg font-bold text-red-400">{fmtNum(resumen.totalDeducciones || 0)} &euro;</div>
            </div>
            <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
              <div className="text-xs text-slate-400 mb-1">Total liquido</div>
              <div className="text-lg font-bold text-green-400">{fmtNum(resumen.totalLiquido || 0)} &euro;</div>
            </div>
            <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
              <div className="text-xs text-slate-400 mb-1">Nominas</div>
              <div className="text-lg font-bold text-blue-400">{resumen.count || nominas.length}</div>
            </div>
          </div>
        )}

        {/* Table */}
        {loading ? (
          <div className="flex justify-center py-12"><RefreshCw className="w-6 h-6 text-slate-500 animate-spin" /></div>
        ) : nominas.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            <Calculator className="w-10 h-10 mx-auto mb-2 opacity-50" />
            <p>No hay nominas para este periodo</p>
            <p className="text-xs mt-1">Pulse "Calcular nominas" para generar</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-400 border-b border-slate-700">
                  <th className="pb-3 pl-4">Empleado</th>
                  <th className="pb-3 text-right">Bruto</th>
                  <th className="pb-3 text-right">Cuota SS</th>
                  <th className="pb-3 text-right">IRPF</th>
                  <th className="pb-3 text-right">Devengado</th>
                  <th className="pb-3 text-right">Deducciones</th>
                  <th className="pb-3 text-right">Liquido</th>
                  <th className="pb-3">Estado</th>
                  <th className="pb-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {nominas.map((nom: any) => {
                  const est = ESTADO_NOM[nom.estado] || { label: nom.estado, cls: 'bg-slate-500/10 text-slate-300' };
                  return (
                    <tr key={nom.id} className={`border-b border-slate-800 hover:bg-slate-800/50 cursor-pointer ${selected?.id === nom.id ? 'bg-slate-800/80' : ''}`} onClick={() => openDetail(nom)}>
                      <td className="py-3 pl-4">
                        <div className="text-white font-medium">{nom.empleado?.nombre} {nom.empleado?.apellidos}</div>
                        <div className="text-xs text-slate-500">{nom.empleado?.numeroEmpleado}</div>
                      </td>
                      <td className="py-3 text-right text-white">{fmtNum(nom.salarioBruto)}</td>
                      <td className="py-3 text-right text-slate-300">{fmtNum(nom.cuotaSS || 0)}</td>
                      <td className="py-3 text-right text-slate-300">{fmtNum(nom.retencionIRPF || 0)}</td>
                      <td className="py-3 text-right text-white">{fmtNum(nom.totalDevengado || 0)}</td>
                      <td className="py-3 text-right text-red-400">{fmtNum(nom.totalDeducciones || 0)}</td>
                      <td className="py-3 text-right font-bold text-green-400">{fmtNum(nom.liquido || nom.salarioNeto || 0)}</td>
                      <td className="py-3">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${est.cls}`}>{est.label}</span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="flex items-center gap-1 justify-end" onClick={e => e.stopPropagation()}>
                          {(nom.estado === 'BORRADOR' || nom.estado === 'CALCULADA') && (
                            <button onClick={() => aprobar(nom.id)} className="p-1 hover:bg-green-500/10 rounded" title="Aprobar">
                              <Check className="w-4 h-4 text-green-400" />
                            </button>
                          )}
                          {nom.estado === 'APROBADA' && (
                            <button onClick={() => pagar(nom.id)} className="p-1 hover:bg-emerald-500/10 rounded" title="Marcar como pagada">
                              <CreditCard className="w-4 h-4 text-emerald-400" />
                            </button>
                          )}
                          <button onClick={() => window.open(`/api/nominas/${nom.id}/pdf`, '_blank')} className="p-1 hover:bg-blue-500/10 rounded" title="Descargar PDF">
                            <FileText className="w-4 h-4 text-blue-400" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Detail side panel */}
      {selected && (
        <div className="w-96 bg-slate-900 border border-slate-700 rounded-xl p-4 flex-shrink-0 overflow-y-auto max-h-[80vh]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-semibold text-white">Detalle de nomina</h3>
            <button onClick={() => setSelected(null)} className="p-1 hover:bg-slate-800 rounded"><X className="w-4 h-4 text-slate-400" /></button>
          </div>

          {/* Employee info */}
          <div className="bg-slate-800 rounded-lg p-3 mb-4 border border-slate-700">
            <div className="text-white font-medium">{selected.empleado?.nombre} {selected.empleado?.apellidos}</div>
            <div className="text-xs text-slate-400 mt-1">
              {selected.empleado?.nif && <span>DNI: {selected.empleado.nif} | </span>}
              {selected.empleado?.nSS && <span>NSS: {selected.empleado.nSS} | </span>}
              Periodo: {selected.periodo}
            </div>
          </div>

          {/* Devengos */}
          <div className="mb-4">
            <h4 className="text-sm font-medium text-green-400 mb-2 flex items-center gap-2">
              <ArrowRight className="w-3 h-3" /> Devengos
            </h4>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Salario base</span>
                <span className="text-white">{fmtNum(selected.salarioBruto)} &euro;</span>
              </div>
              {selected.complementos && typeof selected.complementos === 'object' && Object.entries(selected.complementos).map(([k, v]: any) => (
                <div key={k} className="flex justify-between text-slate-300">
                  <span className="capitalize">{k.replace(/_/g, ' ')}</span>
                  <span className="text-white">{fmtNum(v)} &euro;</span>
                </div>
              ))}
              <div className="flex justify-between font-medium text-white pt-1 border-t border-slate-700">
                <span>Total devengado</span>
                <span>{fmtNum(selected.totalDevengado || selected.salarioBruto)} &euro;</span>
              </div>
            </div>
          </div>

          {/* Deducciones */}
          <div className="mb-4">
            <h4 className="text-sm font-medium text-red-400 mb-2 flex items-center gap-2">
              <ArrowRight className="w-3 h-3" /> Deducciones
            </h4>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Cuota Seg. Social</span>
                <span className="text-white">{fmtNum(selected.cuotaSS || selected.seguridadSocial || 0)} &euro;</span>
              </div>
              <div className="flex justify-between text-slate-300">
                <span>Retencion IRPF</span>
                <span className="text-white">{fmtNum(selected.retencionIRPF || selected.irpf || 0)} &euro;</span>
              </div>
              {selected.deducciones && typeof selected.deducciones === 'object' && Object.entries(selected.deducciones).map(([k, v]: any) => (
                <div key={k} className="flex justify-between text-slate-300">
                  <span className="capitalize">{k.replace(/_/g, ' ')}</span>
                  <span className="text-white">{fmtNum(v)} &euro;</span>
                </div>
              ))}
              <div className="flex justify-between font-medium text-white pt-1 border-t border-slate-700">
                <span>Total deducciones</span>
                <span className="text-red-400">{fmtNum(selected.totalDeducciones)} &euro;</span>
              </div>
            </div>
          </div>

          {/* Bases */}
          <div className="mb-4">
            <h4 className="text-sm font-medium text-blue-400 mb-2 flex items-center gap-2">
              <ArrowRight className="w-3 h-3" /> Bases de cotizacion
            </h4>
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-slate-300">
                <span>Base contribucion</span>
                <span className="text-white">{fmtNum(selected.baseContribucion || 0)} &euro;</span>
              </div>
            </div>
          </div>

          {/* Liquido */}
          <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
            <div className="flex justify-between items-center">
              <span className="text-sm font-medium text-slate-300">LIQUIDO A PERCIBIR</span>
              <span className="text-xl font-bold text-green-400">{fmtNum(selected.liquido || selected.salarioNeto || 0)} &euro;</span>
            </div>
          </div>

          {/* Status and actions */}
          <div className="mt-4 flex items-center justify-between">
            <span className={`text-xs px-3 py-1 rounded-full ${(ESTADO_NOM[selected.estado] || { cls: '' }).cls}`}>
              {(ESTADO_NOM[selected.estado] || { label: selected.estado }).label}
            </span>
            <div className="flex gap-2">
              {(selected.estado === 'BORRADOR' || selected.estado === 'CALCULADA') && (
                <button onClick={() => aprobar(selected.id)} className="px-3 py-1 text-xs bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-1">
                  <Check className="w-3 h-3" /> Aprobar
                </button>
              )}
              {selected.estado === 'APROBADA' && (
                <button onClick={() => pagar(selected.id)} className="px-3 py-1 text-xs bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 flex items-center gap-1">
                  <CreditCard className="w-3 h-3" /> Pagar
                </button>
              )}
              <button onClick={() => window.open(`/api/nominas/${selected.id}/pdf`, '_blank')} className="px-3 py-1 text-xs bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-1">
                <FileText className="w-3 h-3" /> PDF
              </button>
            </div>
          </div>
          {selected.fechaPago && (
            <div className="mt-2 text-xs text-slate-500">Fecha de pago: {fmtDate(selected.fechaPago)}</div>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================
// HISTORICO TAB
// ============================================================
function TabHistorico() {
  const [year, setYear] = useState(new Date().getFullYear());
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch(`${API}/resumen/${year}`, { headers: getHeaders() }).then(r => r.json());
      setData(r);
    } catch { setData(null); }
    setLoading(false);
  }, [year]);

  useEffect(() => { cargar(); }, [cargar]);

  const meses = data?.meses || [];
  const totales = data?.totales || {};
  const maxBruto = Math.max(...meses.map((m: any) => m.totalBruto || 0), 1);

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <Calendar className="w-4 h-4 text-slate-400" />
        <select className={inp + ' w-32'} value={year} onChange={e => setYear(Number(e.target.value))}>
          {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map(y => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </div>

      {/* Summary stats */}
      {totales && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-6">
          <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
            <div className="text-xs text-slate-400 mb-1">Total bruto anual</div>
            <div className="text-lg font-bold text-white">{fmtNum(totales.totalBruto || 0)} &euro;</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
            <div className="text-xs text-slate-400 mb-1">Total neto anual</div>
            <div className="text-lg font-bold text-green-400">{fmtNum(totales.totalNeto || 0)} &euro;</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
            <div className="text-xs text-slate-400 mb-1">Total Seg. Social</div>
            <div className="text-lg font-bold text-orange-400">{fmtNum(totales.totalSS || 0)} &euro;</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
            <div className="text-xs text-slate-400 mb-1">Total IRPF</div>
            <div className="text-lg font-bold text-red-400">{fmtNum(totales.totalIRPF || 0)} &euro;</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 border border-slate-700">
            <div className="text-xs text-slate-400 mb-1">Nominas emitidas</div>
            <div className="text-lg font-bold text-blue-400">{totales.numNominas || 0}</div>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12"><RefreshCw className="w-6 h-6 text-slate-500 animate-spin" /></div>
      ) : meses.length === 0 ? (
        <div className="text-center py-12 text-slate-500">
          <BarChart3 className="w-10 h-10 mx-auto mb-2 opacity-50" />
          <p>No hay datos para {year}</p>
        </div>
      ) : (
        <>
          {/* Bar chart */}
          <div className="bg-slate-800 rounded-xl border border-slate-700 p-4 mb-6">
            <h4 className="text-sm font-medium text-slate-300 mb-4">Costes mensuales de nomina - {year}</h4>
            <div className="flex items-end gap-2 h-48">
              {MESES.map((mesLabel, i) => {
                const mesNum = String(i + 1).padStart(2, '0');
                const mesData = meses.find((m: any) => m.mes === `${year}-${mesNum}` || m.mes === mesNum);
                const bruto = mesData?.totalBruto || 0;
                const neto = mesData?.totalNeto || 0;
                const ss = mesData?.totalSS || 0;
                const pctBruto = maxBruto > 0 ? (bruto / maxBruto) * 100 : 0;
                const pctNeto = maxBruto > 0 ? (neto / maxBruto) * 100 : 0;
                const pctSS = maxBruto > 0 ? (ss / maxBruto) * 100 : 0;
                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1 group relative">
                    {/* Tooltip */}
                    <div className="absolute bottom-full mb-2 hidden group-hover:block bg-slate-900 border border-slate-600 rounded-lg p-2 text-xs z-10 whitespace-nowrap shadow-xl">
                      <div className="text-white font-medium mb-1">{mesLabel} {year}</div>
                      <div className="text-blue-400">Bruto: {fmtNum(bruto)} &euro;</div>
                      <div className="text-green-400">Neto: {fmtNum(neto)} &euro;</div>
                      <div className="text-orange-400">SS: {fmtNum(ss)} &euro;</div>
                    </div>
                    <div className="w-full flex gap-px items-end h-36">
                      <div className="flex-1 bg-blue-500/60 rounded-t transition-all" style={{ height: `${pctBruto}%`, minHeight: bruto > 0 ? '2px' : '0' }} />
                      <div className="flex-1 bg-green-500/60 rounded-t transition-all" style={{ height: `${pctNeto}%`, minHeight: neto > 0 ? '2px' : '0' }} />
                      <div className="flex-1 bg-orange-500/60 rounded-t transition-all" style={{ height: `${pctSS}%`, minHeight: ss > 0 ? '2px' : '0' }} />
                    </div>
                    <span className="text-[10px] text-slate-500">{mesLabel}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 mt-3 text-xs text-slate-400 justify-center">
              <div className="flex items-center gap-1"><div className="w-3 h-3 bg-blue-500/60 rounded" /> Bruto</div>
              <div className="flex items-center gap-1"><div className="w-3 h-3 bg-green-500/60 rounded" /> Neto</div>
              <div className="flex items-center gap-1"><div className="w-3 h-3 bg-orange-500/60 rounded" /> Seg. Social</div>
            </div>
          </div>

          {/* Monthly detail table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-slate-400 border-b border-slate-700">
                  <th className="pb-3 pl-4">Mes</th>
                  <th className="pb-3 text-right">Bruto</th>
                  <th className="pb-3 text-right">Neto</th>
                  <th className="pb-3 text-right">Seg. Social</th>
                  <th className="pb-3 text-right">IRPF</th>
                  <th className="pb-3 text-right">Nominas</th>
                </tr>
              </thead>
              <tbody>
                {meses.map((m: any, i: number) => (
                  <tr key={i} className="border-b border-slate-800 hover:bg-slate-800/50">
                    <td className="py-3 pl-4 text-white">{m.mes}</td>
                    <td className="py-3 text-right text-white">{fmtNum(m.totalBruto || 0)} &euro;</td>
                    <td className="py-3 text-right text-green-400">{fmtNum(m.totalNeto || 0)} &euro;</td>
                    <td className="py-3 text-right text-orange-400">{fmtNum(m.totalSS || 0)} &euro;</td>
                    <td className="py-3 text-right text-red-400">{fmtNum(m.totalIRPF || 0)} &euro;</td>
                    <td className="py-3 text-right text-slate-300">{m.numNominas || 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================
// CONCEPTOS TAB
// ============================================================
function TabConceptos() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<any | null>(null);
  const [form, setForm] = useState<any>({});
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(''), 3000); };

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await apiFetch(`${API}/conceptos`, { headers: getHeaders() }).then(r => r.json());
      setData(Array.isArray(r) ? r : (r.data || []));
    } catch { setData([]); }
    setLoading(false);
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const openNew = () => {
    setEditItem(null);
    setForm({ codigo: '', nombre: '', tipo: 'DEVENGO', porcentaje: '', cantidad: '', esDefault: false });
    setShowModal(true);
  };

  const openEdit = (item: any) => {
    setEditItem(item);
    setForm({
      codigo: item.codigo || '', nombre: item.nombre || '', tipo: item.tipo || 'DEVENGO',
      porcentaje: item.porcentaje ?? '', cantidad: item.cantidad ?? '', esDefault: item.esDefault || false,
    });
    setShowModal(true);
  };

  const guardar = async () => {
    setSaving(true);
    try {
      const url = editItem ? `${API}/conceptos/${editItem.id}` : `${API}/conceptos`;
      const method = editItem ? 'PUT' : 'POST';
      const body = {
        ...form,
        porcentaje: form.porcentaje !== '' ? Number(form.porcentaje) : null,
        cantidad: form.cantidad !== '' ? Number(form.cantidad) : null,
      };
      const r = await apiFetch(url, { method, headers: getHeaders(), body: JSON.stringify(body) });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error || 'Error'); }
      showToast(editItem ? 'Concepto actualizado' : 'Concepto creado');
      setShowModal(false);
      cargar();
    } catch (e: any) { showToast(e.message); }
    setSaving(false);
  };

  const eliminar = async (id: string) => {
    if (!confirm('Eliminar este concepto?')) return;
    try {
      const r = await apiFetch(`${API}/conceptos/${id}`, { method: 'DELETE', headers: getHeaders() });
      if (!r.ok) { const e = await r.json(); throw new Error(e.error || 'Error'); }
      showToast('Concepto eliminado');
      cargar();
    } catch (e: any) { showToast(e.message); }
  };

  return (
    <div>
      {toast && <div className="fixed top-4 right-4 z-50 bg-blue-600 text-white px-4 py-2 rounded-lg shadow-lg text-sm">{toast}</div>}

      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-slate-400">Conceptos por defecto de nomina (devengos y deducciones)</p>
        <button onClick={openNew} className={btnPrimary + ' flex items-center gap-2'}>
          <Plus className="w-4 h-4" /> Nuevo concepto
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12"><RefreshCw className="w-6 h-6 text-slate-500 animate-spin" /></div>
      ) : data.length === 0 ? (
        <div className="text-center py-12 text-slate-500">No hay conceptos definidos</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-700">
                <th className="pb-3 pl-4">Codigo</th>
                <th className="pb-3">Nombre</th>
                <th className="pb-3">Tipo</th>
                <th className="pb-3 text-right">Porcentaje</th>
                <th className="pb-3 text-right">Cantidad</th>
                <th className="pb-3 text-center">Por defecto</th>
                <th className="pb-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {data.map((c: any) => (
                <tr key={c.id} className="border-b border-slate-800 hover:bg-slate-800/50">
                  <td className="py-3 pl-4 font-mono text-slate-300">{c.codigo}</td>
                  <td className="py-3 text-white">{c.nombre}</td>
                  <td className="py-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${c.tipo === 'DEVENGO' ? 'bg-green-500/10 text-green-400 border border-green-500/20' : 'bg-red-500/10 text-red-400 border border-red-500/20'}`}>
                      {c.tipo === 'DEVENGO' ? 'Devengo' : 'Deduccion'}
                    </span>
                  </td>
                  <td className="py-3 text-right text-slate-300">{c.porcentaje != null ? `${c.porcentaje}%` : '-'}</td>
                  <td className="py-3 text-right text-slate-300">{c.cantidad != null ? fmtNum(c.cantidad) : '-'}</td>
                  <td className="py-3 text-center">
                    {c.esDefault ? <CheckCircle className="w-4 h-4 text-green-400 mx-auto" /> : <span className="text-slate-600">-</span>}
                  </td>
                  <td className="py-3 text-right">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => openEdit(c)} className="p-1 hover:bg-slate-700 rounded">
                        <Edit3 className="w-4 h-4 text-slate-400" />
                      </button>
                      <button onClick={() => eliminar(c.id)} className="p-1 hover:bg-red-500/10 rounded">
                        <Trash2 className="w-4 h-4 text-red-400" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal concepto */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowModal(false)}>
          <div className="bg-slate-900 rounded-xl border border-slate-700 w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-white">{editItem ? 'Editar concepto' : 'Nuevo concepto'}</h3>
              <button onClick={() => setShowModal(false)}><X className="w-5 h-5 text-slate-400" /></button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Codigo *</label>
                <input className={inp} value={form.codigo} onChange={e => setForm({ ...form, codigo: e.target.value })} placeholder="Ej: CC001" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Nombre *</label>
                <input className={inp} value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} placeholder="Ej: Contingencias comunes" />
              </div>
              <div>
                <label className="text-xs text-slate-400 mb-1 block">Tipo *</label>
                <select className={inp} value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })}>
                  <option value="DEVENGO">Devengo</option>
                  <option value="DEDUCCION">Deduccion</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Porcentaje (%)</label>
                  <input className={inp} type="number" step="0.01" value={form.porcentaje} onChange={e => setForm({ ...form, porcentaje: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs text-slate-400 mb-1 block">Cantidad fija</label>
                  <input className={inp} type="number" step="0.01" value={form.cantidad} onChange={e => setForm({ ...form, cantidad: e.target.value })} />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                <input type="checkbox" className="rounded bg-slate-800 border-slate-600 text-blue-600" checked={form.esDefault} onChange={e => setForm({ ...form, esDefault: e.target.checked })} />
                Aplicar por defecto en todas las nominas
              </label>
            </div>
            <div className="flex justify-end gap-2 mt-4">
              <button onClick={() => setShowModal(false)} className={btnSecondary}>Cancelar</button>
              <button onClick={guardar} disabled={saving} className={btnPrimary + ' flex items-center gap-2'}>
                <Save className="w-4 h-4" /> {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// MAIN PAGE
// ============================================================
const TABS = [
  { key: 'empleados', label: 'Empleados', icon: Users },
  { key: 'nominas', label: 'Nominas del mes', icon: DollarSign },
  { key: 'historico', label: 'Historico', icon: BarChart3 },
  { key: 'conceptos', label: 'Conceptos', icon: FileText },
] as const;

type TabKey = typeof TABS[number]['key'];

export default function NominasPage() {
  const [tab, setTab] = useState<TabKey>('nominas');

  return (
    <div className="p-4 md:p-6 max-w-[1400px] mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white flex items-center gap-3">
          <DollarSign className="w-7 h-7 text-blue-400" />
          Nominas
        </h1>
        <p className="text-sm text-slate-400 mt-1">Gestion de nominas y retribuciones de empleados</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 border-b border-slate-700 overflow-x-auto">
        {TABS.map(t => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap border-b-2 -mb-px ${active ? 'text-blue-400 border-blue-400' : 'text-slate-400 border-transparent hover:text-slate-300 hover:border-slate-600'}`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Tab content */}
      {tab === 'empleados' && <TabEmpleados />}
      {tab === 'nominas' && <TabNominas />}
      {tab === 'historico' && <TabHistorico />}
      {tab === 'conceptos' && <TabConceptos />}
    </div>
  );
}
