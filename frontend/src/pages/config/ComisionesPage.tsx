import { useState, useEffect, useCallback } from 'react';
import { DollarSign, Calculator, Download, UserCheck, Save, CheckCircle, Clock, Pencil } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);

interface Comision {
  id: string;
  agente: { id: string; nombre: string };
  baseCalculo: number;
  porcentaje: number;
  importe: number;
  estado: string;
  mes: number;
  anio: number;
}

interface Agente {
  id: string;
  nombre: string;
  email: string | null;
  telefono: string | null;
  comision: number;
  activo: boolean;
}

const MESES_NOMBRES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

export default function ComisionesPage() {
  const [tab, setTab] = useState<'comisiones' | 'agentes'>('comisiones');
  const [comisiones, setComisiones] = useState<Comision[]>([]);
  const [agentes, setAgentes] = useState<Agente[]>([]);
  const [loading, setLoading] = useState(false);
  const [mes, setMes] = useState(new Date().getMonth() + 1);
  const [anio, setAnio] = useState(new Date().getFullYear());
  const [calculando, setCalculando] = useState(false);
  const [editComision, setEditComision] = useState<Record<string, number>>({});
  const [savingAgente, setSavingAgente] = useState<string | null>(null);

  const cargarComisiones = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/comisiones?mes=${mes}&anio=${anio}`, { headers: hdrs() });
      const json = await r.json();
      setComisiones(Array.isArray(json) ? json : json.data || []);
    } catch {
      toast.error('Error al cargar comisiones');
    }
    setLoading(false);
  }, [mes, anio]);

  const cargarAgentes = useCallback(async () => {
    try {
      const r = await fetch(`${API}/config/agentes`, { headers: hdrs() });
      const json = await r.json();
      setAgentes(Array.isArray(json) ? json : json.data || []);
    } catch {
      toast.error('Error al cargar agentes');
    }
  }, []);

  useEffect(() => { cargarComisiones(); }, [cargarComisiones]);
  useEffect(() => { cargarAgentes(); }, [cargarAgentes]);

  const calcular = async () => {
    setCalculando(true);
    try {
      const r = await fetch(`${API}/comisiones/calcular?mes=${mes}&anio=${anio}`, { method: 'POST', headers: hdrs() });
      if (!r.ok) throw new Error('Error al calcular');
      toast.success('Comisiones calculadas correctamente');
      cargarComisiones();
    } catch (e: any) {
      toast.error(e.message || 'Error al calcular comisiones');
    }
    setCalculando(false);
  };

  const marcarPagada = async (id: string) => {
    try {
      await fetch(`${API}/comisiones/${id}/pagar`, { method: 'PUT', headers: hdrs() });
      toast.success('Comision marcada como pagada');
      cargarComisiones();
    } catch {
      toast.error('Error al marcar como pagada');
    }
  };

  const guardarComisionAgente = async (agente: Agente) => {
    const nuevaComision = editComision[agente.id];
    if (nuevaComision === undefined || nuevaComision === agente.comision) return;
    setSavingAgente(agente.id);
    try {
      await fetch(`${API}/config/agentes/${agente.id}`, {
        method: 'PUT', headers: hdrs(),
        body: JSON.stringify({ ...agente, comision: nuevaComision })
      });
      toast.success('Comision actualizada');
      cargarAgentes();
    } catch {
      toast.error('Error al guardar');
    }
    setSavingAgente(null);
  };

  const exportarCSV = () => {
    const headers = ['Agente', 'Base calculo', 'Porcentaje', 'Importe', 'Estado'];
    const rows = comisiones.map(c => [
      c.agente?.nombre || '-',
      c.baseCalculo?.toFixed(2) || '0',
      c.porcentaje?.toFixed(2) || '0',
      c.importe?.toFixed(2) || '0',
      c.estado
    ]);
    const csv = [headers.join(';'), ...rows.map(r => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comisiones_${MESES_NOMBRES[mes - 1]}_${anio}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const years = Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i);
  const totalImporte = comisiones.reduce((s, c) => s + (c.importe || 0), 0);
  const pendientes = comisiones.filter(c => c.estado === 'PENDIENTE').length;

  return (
    <div className="flex flex-col h-full p-6 gap-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <DollarSign className="w-6 h-6 text-emerald-400" />Comisiones
          </h1>
          <p className="text-slate-400 text-sm mt-1">Gestion de comisiones de agentes comerciales</p>
        </div>
      </div>

      <div className="flex gap-1 bg-slate-800 rounded-xl p-1 border border-slate-700 w-fit">
        {[
          { id: 'comisiones' as const, label: 'Comisiones', icon: DollarSign },
          { id: 'agentes' as const, label: 'Agentes', icon: UserCheck },
        ].map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={"flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all " + (tab === t.id ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white')}>
            <t.icon className="w-4 h-4" />{t.label}
          </button>
        ))}
      </div>

      {tab === 'comisiones' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <select value={mes} onChange={e => setMes(parseInt(e.target.value))}
              className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none">
              {MESES_NOMBRES.map((m, i) => <option key={i} value={i + 1}>{m}</option>)}
            </select>
            <select value={anio} onChange={e => setAnio(parseInt(e.target.value))}
              className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none">
              {years.map(y => <option key={y} value={y}>{y}</option>)}
            </select>
            <button onClick={calcular} disabled={calculando}
              className="flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-sm font-medium disabled:opacity-50">
              <Calculator className={"w-4 h-4 " + (calculando ? 'animate-spin' : '')} />
              {calculando ? 'Calculando...' : 'Calcular comisiones'}
            </button>
            <div className="flex-1" />
            <button onClick={exportarCSV} disabled={comisiones.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm disabled:opacity-50">
              <Download className="w-4 h-4" />Exportar CSV
            </button>
          </div>

          <div className="grid grid-cols-3 gap-4">
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
              <div className="text-xs text-slate-500 mb-1">Total comisiones</div>
              <div className="text-2xl font-bold text-emerald-400">{fmt(totalImporte)}</div>
            </div>
            <div className="bg-slate-800 border border-slate-700 rounded-xl p-4">
              <div className="text-xs text-slate-500 mb-1">Agentes con comision</div>
              <div className="text-2xl font-bold text-white">{comisiones.length}</div>
            </div>
            <div className="bg-slate-800 border border-orange-500/20 rounded-xl p-4">
              <div className="text-xs text-slate-500 mb-1">Pendientes de pago</div>
              <div className="text-2xl font-bold text-orange-400">{pendientes}</div>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center h-40">
              <div className="w-8 h-8 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : comisiones.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <DollarSign className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No hay comisiones para {MESES_NOMBRES[mes - 1]} {anio}</p>
              <p className="text-sm mt-1">Pulsa "Calcular comisiones" para generar el calculo</p>
            </div>
          ) : (
            <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700 bg-slate-700/30">
                    {['Agente', 'Base calculo', '%', 'Importe', 'Estado', 'Acciones'].map(h => (
                      <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {comisiones.map(c => (
                    <tr key={c.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                      <td className="px-4 py-3 text-white font-medium">{c.agente?.nombre || '-'}</td>
                      <td className="px-4 py-3 text-slate-300">{fmt(c.baseCalculo)}</td>
                      <td className="px-4 py-3 text-slate-300">{(c.porcentaje || 0).toFixed(2)}%</td>
                      <td className="px-4 py-3 text-emerald-400 font-semibold">{fmt(c.importe)}</td>
                      <td className="px-4 py-3">
                        <span className={"inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium " +
                          (c.estado === 'PAGADA'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-orange-500/20 text-orange-400')}>
                          {c.estado === 'PAGADA' ? <CheckCircle className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {c.estado}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {c.estado === 'PENDIENTE' && (
                          <button onClick={() => marcarPagada(c.id)}
                            className="text-xs px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg">
                            Marcar pagada
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-slate-600">
                  <tr>
                    <td className="px-4 py-3 text-white font-bold">TOTAL</td>
                    <td className="px-4 py-3" />
                    <td className="px-4 py-3" />
                    <td className="px-4 py-3 text-emerald-400 font-bold">{fmt(totalImporte)}</td>
                    <td className="px-4 py-3" />
                    <td className="px-4 py-3" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'agentes' && (
        <div className="space-y-4">
          {agentes.length === 0 ? (
            <div className="text-center py-12 text-slate-500">
              <UserCheck className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>No hay agentes configurados</p>
            </div>
          ) : (
            <div className="bg-slate-800 border border-slate-700 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700 bg-slate-700/30">
                    {['Nombre', 'Email', 'Telefono', '% Comision', 'Acciones'].map(h => (
                      <th key={h} className="text-left text-slate-400 text-xs font-medium px-4 py-3 uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {agentes.map(a => (
                    <tr key={a.id} className="border-b border-slate-700/50 hover:bg-slate-700/20">
                      <td className="px-4 py-3 text-white font-medium">{a.nombre}</td>
                      <td className="px-4 py-3 text-slate-400">{a.email || '-'}</td>
                      <td className="px-4 py-3 text-slate-400">{a.telefono || '-'}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            step="0.5"
                            min="0"
                            max="100"
                            value={editComision[a.id] !== undefined ? editComision[a.id] : a.comision}
                            onChange={e => setEditComision({ ...editComision, [a.id]: parseFloat(e.target.value) || 0 })}
                            className="w-20 bg-slate-700 border border-slate-600 rounded px-2 py-1.5 text-sm text-white text-right focus:outline-none focus:border-blue-500"
                          />
                          <span className="text-slate-400">%</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => guardarComisionAgente(a)}
                          disabled={savingAgente === a.id || (editComision[a.id] === undefined || editComision[a.id] === a.comision)}
                          className="flex items-center gap-1 text-xs px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-30 text-white rounded-lg">
                          <Save className="w-3 h-3" />
                          {savingAgente === a.id ? 'Guardando...' : 'Guardar'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
