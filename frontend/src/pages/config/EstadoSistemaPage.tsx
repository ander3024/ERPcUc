import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Database, Server, HardDrive, Cpu, MemoryStick, RefreshCw, CheckCircle, XCircle, Clock, Package, Users, FileText, Building2 } from 'lucide-react';
import { api } from '../../services/api';
import clsx from 'clsx';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

export default function EstadoSistemaPage() {
  const [tab, setTab] = useState<'health' | 'info' | 'db'>('health');

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-1 flex items-center gap-2">
        <Activity className="w-6 h-6 text-indigo-400" />Estado del sistema
      </h1>
      <p className="text-slate-500 text-sm mb-6">Monitorización y diagnóstico del servidor ERP</p>

      <div className="flex gap-1 mb-6 bg-slate-900 rounded-xl p-1 w-fit">
        {([
          { id: 'health' as const, label: 'Salud', icon: CheckCircle },
          { id: 'info' as const, label: 'Información', icon: Server },
          { id: 'db' as const, label: 'Base de datos', icon: Database },
        ]).map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={clsx('flex items-center gap-1.5 px-4 py-2 text-sm rounded-lg transition-colors font-medium',
              tab === t.id ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-white hover:bg-slate-800')}>
            <t.icon className="w-4 h-4" />{t.label}
          </button>
        ))}
      </div>

      {tab === 'health' && <HealthPanel />}
      {tab === 'info' && <InfoPanel />}
      {tab === 'db' && <DbPanel />}
    </div>
  );
}

function HealthPanel() {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['system-health'],
    queryFn: () => api.get('/sistema/health').then(r => r.data),
    refetchInterval: 30000,
  });

  if (isLoading) return <Spinner />;
  if (!data) return null;

  const isHealthy = data.status === 'healthy';

  return (
    <div className="space-y-6">
      <div className={clsx('rounded-xl border p-6 flex items-center justify-between',
        isHealthy ? 'bg-green-500/10 border-green-500/20' : 'bg-red-500/10 border-red-500/20')}>
        <div className="flex items-center gap-4">
          {isHealthy
            ? <CheckCircle className="w-10 h-10 text-green-400" />
            : <XCircle className="w-10 h-10 text-red-400" />}
          <div>
            <p className={clsx('text-2xl font-bold', isHealthy ? 'text-green-400' : 'text-red-400')}>
              {isHealthy ? 'Sistema operativo' : 'Sistema degradado'}
            </p>
            <p className="text-slate-500 text-sm">{new Date(data.timestamp).toLocaleString('es-ES')}</p>
          </div>
        </div>
        <button onClick={() => refetch()} disabled={isFetching}
          className="flex items-center gap-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-white rounded-lg text-sm disabled:opacity-50">
          <RefreshCw className={clsx('w-4 h-4', isFetching && 'animate-spin')} />Comprobar
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Object.entries(data.checks || {}).map(([name, check]: [string, any]) => (
          <div key={name} className={clsx('rounded-xl border p-5',
            check.ok ? 'bg-slate-900 border-slate-800' : 'bg-red-500/10 border-red-500/30')}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                {name === 'database' ? <Database className="w-5 h-5 text-blue-400" /> : <HardDrive className="w-5 h-5 text-purple-400" />}
                <span className="text-white font-medium capitalize">{name === 'database' ? 'PostgreSQL' : 'Redis'}</span>
              </div>
              {check.ok
                ? <span className="text-xs px-2 py-1 rounded-full bg-green-500/20 text-green-300 border border-green-500/30">Conectado</span>
                : <span className="text-xs px-2 py-1 rounded-full bg-red-500/20 text-red-300 border border-red-500/30">Error</span>}
            </div>
            <div className="flex items-center gap-2 text-sm">
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span className="text-slate-400">Latencia: <span className="text-white font-mono">{check.ms}ms</span></span>
            </div>
            {check.error && <p className="text-red-400 text-xs mt-2 font-mono">{check.error}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

function InfoPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['system-info'],
    queryFn: () => api.get('/sistema/info').then(r => r.data),
  });

  if (isLoading) return <Spinner />;
  if (!data) return null;

  const statsCards = [
    { label: 'Clientes', value: data.datos.clientes, icon: Users, color: 'text-blue-400' },
    { label: 'Artículos', value: data.datos.articulos, icon: Package, color: 'text-emerald-400' },
    { label: 'Facturas', value: data.datos.facturas, icon: FileText, color: 'text-amber-400' },
    { label: 'Proveedores', value: data.datos.proveedores, icon: Building2, color: 'text-purple-400' },
    { label: 'Presupuestos', value: data.datos.presupuestos, icon: FileText, color: 'text-cyan-400' },
    { label: 'Pedidos', value: data.datos.pedidos, icon: FileText, color: 'text-indigo-400' },
    { label: 'Albaranes', value: data.datos.albaranes, icon: FileText, color: 'text-pink-400' },
    { label: 'Usuarios', value: data.datos.usuarios, icon: Users, color: 'text-orange-400' },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card title="Aplicación">
          <Row label="Nombre" value={data.nombre} />
          <Row label="Versión" value={data.version} />
          <Row label="Entorno" value={data.entorno} />
          <Row label="Uptime" value={data.uptime.formatted} />
        </Card>
        <Card title="Servidor">
          <Row label="Plataforma" value={`${data.sistema.plataforma} (${data.sistema.arch})`} />
          <Row label="CPUs" value={data.sistema.cpus} />
          <Row label="Memoria total" value={data.sistema.memoriaTotal} />
          <Row label="Memoria libre" value={data.sistema.memoriaLibre} />
          <Row label="Node.js" value={data.sistema.nodeVersion} />
        </Card>
        <Card title="Proceso">
          <Row label="Heap usado" value={data.proceso.heapUsed} />
          <Row label="Heap total" value={data.proceso.heapTotal} />
          <Row label="RSS" value={data.proceso.rss} />
        </Card>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-white mb-3">Datos registrados</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {statsCards.map(s => (
            <div key={s.label} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex items-center gap-3">
              <s.icon className={clsx('w-5 h-5', s.color)} />
              <div>
                <p className="text-lg font-bold text-white">{s.value.toLocaleString('es-ES')}</p>
                <p className="text-xs text-slate-500">{s.label}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function DbPanel() {
  const { data, isLoading } = useQuery({
    queryKey: ['system-db'],
    queryFn: () => api.get('/sistema/estadisticas-bd').then(r => r.data),
  });

  if (isLoading) return <Spinner />;
  if (!data) return null;

  const maxBytes = Math.max(...data.tablas.map((t: any) => t.bytes), 1);

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
        <div className="flex items-center gap-3 mb-2">
          <Database className="w-6 h-6 text-blue-400" />
          <div>
            <p className="text-white font-semibold">Tamaño total de la base de datos</p>
            <p className="text-2xl font-bold text-blue-400">{data.tamanoTotal}</p>
          </div>
        </div>
      </div>

      <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800">
          <h3 className="text-sm font-semibold text-white">Tablas por tamaño</h3>
        </div>
        <div className="divide-y divide-slate-800/50">
          {data.tablas.map((t: any, i: number) => (
            <div key={i} className="px-4 py-2.5 hover:bg-slate-800/30">
              <div className="flex items-center justify-between mb-1">
                <span className="text-sm text-white font-mono">{t.tabla}</span>
                <span className="text-sm text-slate-400">{t.tamano}</span>
              </div>
              <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-blue-500/60 rounded-full transition-all"
                  style={{ width: `${Math.max(2, (t.bytes / maxBytes) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
      <h3 className="text-sm font-semibold text-white mb-3">{title}</h3>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-slate-400">{label}</span>
      <span className="text-white font-mono">{String(value)}</span>
    </div>
  );
}

function Spinner() {
  return (
    <div className="flex justify-center py-20">
      <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );
}
