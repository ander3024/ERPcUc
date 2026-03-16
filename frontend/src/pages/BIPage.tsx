import { useState, useEffect } from 'react';
import { BarChart3, LineChart as LineIcon, PieChart as PieIcon, Table, Loader2, Save, Trash2, Play } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const COLORES = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#84cc16', '#6366f1'];
const CATEGORIA_COLORS: Record<string, string> = { ventas: 'text-green-400', tesoreria: 'text-blue-400', clientes: 'text-purple-400', compras: 'text-orange-400', almacen: 'text-yellow-400', proyectos: 'text-cyan-400', finanzas: 'text-red-400' };

export default function BIPage() {
  const [metricas, setMetricas] = useState<any[]>([]);
  const [dimensiones, setDimensiones] = useState<any[]>([]);
  const [metrica, setMetrica] = useState('');
  const [dimension, setDimension] = useState('mes');
  const [tipoGrafico, setTipoGrafico] = useState('barras');
  const [fechaInicio, setFechaInicio] = useState('');
  const [fechaFin, setFechaFin] = useState('');
  const [resultado, setResultado] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [informes, setInformes] = useState<any[]>([]);
  const [nombreInforme, setNombreInforme] = useState('');

  useEffect(() => {
    Promise.all([
      fetch(API + '/bi/metricas', { headers: hdrs() }).then(r => r.json()),
      fetch(API + '/bi/dimensiones', { headers: hdrs() }).then(r => r.json()),
      fetch(API + '/bi/informes', { headers: hdrs() }).then(r => r.json()),
    ]).then(([m, d, i]) => {
      setMetricas(m);
      setDimensiones(d);
      setInformes(i);
      if (m.length > 0) setMetrica(m[0].id);
    }).catch(() => {});
  }, []);

  const ejecutar = async () => {
    if (!metrica) return;
    setLoading(true);
    try {
      const r = await fetch(API + '/bi/ejecutar', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ metrica, dimension, fechaInicio: fechaInicio || undefined, fechaFin: fechaFin || undefined }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setResultado(d);
    } catch (e: any) {
      toast.error(e.message || 'Error');
    } finally { setLoading(false); }
  };

  const guardarInforme = async () => {
    if (!nombreInforme.trim()) return toast.error('Escribe un nombre');
    try {
      const r = await fetch(API + '/bi/informes', {
        method: 'POST', headers: hdrs(),
        body: JSON.stringify({ nombre: nombreInforme, config: { metrica, dimension, tipoGrafico, fechaInicio, fechaFin } }),
      });
      const d = await r.json();
      setInformes([d, ...informes]);
      setNombreInforme('');
      toast.success('Informe guardado');
    } catch { toast.error('Error al guardar'); }
  };

  const cargarInforme = (inf: any) => {
    const c = inf.config;
    setMetrica(c.metrica);
    setDimension(c.dimension);
    setTipoGrafico(c.tipoGrafico);
    setFechaInicio(c.fechaInicio || '');
    setFechaFin(c.fechaFin || '');
  };

  const eliminarInforme = async (id: string) => {
    await fetch(API + `/bi/informes/${id}`, { method: 'DELETE', headers: hdrs() });
    setInformes(informes.filter(i => i.id !== id));
  };

  const chartData = resultado ? resultado.labels.map((l: string, i: number) => ({ name: l, value: resultado.datos[i] })) : [];
  const metricaInfo = metricas.find(m => m.id === metrica);

  return (
    <div className="flex gap-4 h-[calc(100vh-120px)]">
      {/* Left panel */}
      <div className="w-72 bg-slate-900 border border-slate-700 rounded-xl p-4 overflow-y-auto shrink-0">
        <h3 className="text-sm font-semibold text-white mb-3">Metricas</h3>
        <div className="space-y-1 mb-6">
          {metricas.map(m => (
            <button key={m.id} onClick={() => setMetrica(m.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm transition-colors ${metrica === m.id ? 'bg-blue-500/10 text-blue-400 border border-blue-500/30' : 'text-slate-400 hover:bg-slate-800'}`}>
              <span className={CATEGORIA_COLORS[m.categoria] || 'text-slate-400'}>{m.nombre}</span>
            </button>
          ))}
        </div>

        <h3 className="text-sm font-semibold text-white mb-3">Agrupar por</h3>
        <div className="flex flex-wrap gap-2 mb-6">
          {dimensiones.map(d => (
            <button key={d.id} onClick={() => setDimension(d.id)}
              className={`px-3 py-1.5 rounded-full text-xs transition-colors ${dimension === d.id ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
              {d.nombre}
            </button>
          ))}
        </div>

        <h3 className="text-sm font-semibold text-white mb-3">Rango</h3>
        <div className="space-y-2 mb-6">
          <input type="date" value={fechaInicio} onChange={e => setFechaInicio(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
          <input type="date" value={fechaFin} onChange={e => setFechaFin(e.target.value)}
            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500" />
        </div>

        <h3 className="text-sm font-semibold text-white mb-3">Grafico</h3>
        <div className="flex gap-2 mb-6">
          {[{ id: 'barras', icon: BarChart3 }, { id: 'lineas', icon: LineIcon }, { id: 'circular', icon: PieIcon }, { id: 'tabla', icon: Table }].map(t => {
            const Icon = t.icon;
            return (
              <button key={t.id} onClick={() => setTipoGrafico(t.id)}
                className={`p-2 rounded-lg transition-colors ${tipoGrafico === t.id ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}>
                <Icon className="w-4 h-4" />
              </button>
            );
          })}
        </div>

        <button onClick={ejecutar} disabled={loading}
          className="w-full px-4 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl inline-flex items-center justify-center gap-2 text-sm transition-colors">
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          Generar informe
        </button>
      </div>

      {/* Center - Chart */}
      <div className="flex-1 bg-slate-900 border border-slate-700 rounded-xl p-6 overflow-y-auto">
        {!resultado ? (
          <div className="flex items-center justify-center h-full text-slate-500">
            <div className="text-center">
              <BarChart3 className="w-16 h-16 mx-auto mb-3 opacity-20" />
              <p className="text-sm">Configura tu informe en el panel izquierdo</p>
            </div>
          </div>
        ) : (
          <>
            <h2 className="text-lg font-semibold text-white mb-1">{metricaInfo?.nombre || metrica}</h2>
            <p className="text-sm text-slate-400 mb-4">{fechaInicio && fechaFin ? `${fechaInicio} - ${fechaFin}` : 'Todos los periodos'}</p>

            {resultado.metadatos && (
              <div className="grid grid-cols-4 gap-3 mb-6">
                {[{ label: 'Total', value: resultado.metadatos.total }, { label: 'Promedio', value: resultado.metadatos.promedio }, { label: 'Max', value: resultado.metadatos.max }, { label: 'Min', value: resultado.metadatos.min }].map(m => (
                  <div key={m.label} className="bg-slate-800 rounded-lg p-3 text-center">
                    <p className="text-xs text-slate-500">{m.label}</p>
                    <p className="text-lg font-semibold text-white">{typeof m.value === 'number' ? m.value.toLocaleString('es-ES', { maximumFractionDigits: 2 }) : m.value}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="h-80">
              {tipoGrafico === 'barras' && (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" stroke="#64748b" tick={{ fontSize: 12 }} />
                    <YAxis stroke="#64748b" tick={{ fontSize: 12 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
                    <Bar dataKey="value" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
              {tipoGrafico === 'lineas' && (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" stroke="#64748b" tick={{ fontSize: 12 }} />
                    <YAxis stroke="#64748b" tick={{ fontSize: 12 }} />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
                    <Line type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={2} dot={{ fill: '#3b82f6' }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
              {tipoGrafico === 'circular' && (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={chartData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={120} label>
                      {chartData.map((_: any, i: number) => <Cell key={i} fill={COLORES[i % COLORES.length]} />)}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: 8 }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
              {tipoGrafico === 'tabla' && (
                <div className="overflow-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-700">
                        <th className="text-left py-2 text-slate-400 font-medium">Periodo</th>
                        <th className="text-right py-2 text-slate-400 font-medium">Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {chartData.map((d: any, i: number) => (
                        <tr key={i} className="border-b border-slate-800">
                          <td className="py-2 text-slate-300">{d.name}</td>
                          <td className="py-2 text-right text-white font-medium">{d.value.toLocaleString('es-ES', { maximumFractionDigits: 2 })}</td>
                        </tr>
                      ))}
                      <tr className="font-semibold">
                        <td className="py-2 text-white">Total</td>
                        <td className="py-2 text-right text-blue-400">{chartData.reduce((s: number, d: any) => s + d.value, 0).toLocaleString('es-ES', { maximumFractionDigits: 2 })}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Right - Saved reports */}
      <div className="w-60 bg-slate-900 border border-slate-700 rounded-xl p-4 overflow-y-auto shrink-0">
        <h3 className="text-sm font-semibold text-white mb-3">Informes guardados</h3>

        {resultado && (
          <div className="mb-4">
            <input type="text" value={nombreInforme} onChange={e => setNombreInforme(e.target.value)}
              placeholder="Nombre del informe"
              className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500 mb-2" />
            <button onClick={guardarInforme}
              className="w-full px-3 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg inline-flex items-center justify-center gap-2 text-xs transition-colors">
              <Save className="w-3 h-3" /> Guardar informe
            </button>
          </div>
        )}

        {informes.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">Guarda tus informes favoritos para acceder rapido</p>
        ) : (
          <div className="space-y-2">
            {informes.map(inf => (
              <div key={inf.id} className="bg-slate-800 rounded-lg p-3">
                <button onClick={() => cargarInforme(inf)} className="text-sm text-white hover:text-blue-400 font-medium w-full text-left truncate">
                  {inf.nombre}
                </button>
                <div className="flex items-center justify-between mt-1">
                  <span className="text-xs text-slate-500">{new Date(inf.createdAt).toLocaleDateString()}</span>
                  <button onClick={(e) => { e.stopPropagation(); eliminarInforme(inf.id); }}
                    className="p-1 text-slate-600 hover:text-red-400 transition-colors">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
