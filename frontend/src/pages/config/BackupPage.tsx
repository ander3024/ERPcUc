import { useState, useEffect } from 'react';
import { Database, Download, Trash2, Plus, HardDrive, Clock, Shield, RefreshCw } from 'lucide-react';
import { api } from '../../services/api';
import toast from 'react-hot-toast';

interface BackupInfo {
  filename: string;
  size: number;
  sizeFormatted: string;
  date: string;
  type: 'manual' | 'auto';
}

interface BackupStats {
  total: number;
  manuales: number;
  automaticos: number;
  ultimoBackup: string | null;
  tamanoTotal: string;
}

export default function BackupPage() {
  const [backups, setBackups] = useState<BackupInfo[]>([]);
  const [stats, setStats] = useState<BackupStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const fetchBackups = async () => {
    try {
      const { data } = await api.get('/backup');
      setBackups(data.backups);
      setStats(data.stats);
    } catch {
      toast.error('Error al cargar backups');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchBackups(); }, []);

  const crearBackup = async () => {
    setCreating(true);
    try {
      await api.post('/backup/crear');
      toast.success('Backup creado correctamente');
      fetchBackups();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Error al crear backup');
    } finally {
      setCreating(false);
    }
  };

  const descargar = (filename: string) => {
    const token = localStorage.getItem('accessToken');
    window.open(`/api/backup/descargar/${encodeURIComponent(filename)}?token=${token}`, '_blank');
  };

  const eliminar = async (filename: string) => {
    if (!confirm(`¿Eliminar backup "${filename}"?`)) return;
    setDeleting(filename);
    try {
      await api.delete(`/backup/${encodeURIComponent(filename)}`);
      toast.success('Backup eliminado');
      fetchBackups();
    } catch {
      toast.error('Error al eliminar');
    } finally {
      setDeleting(null);
    }
  };

  const formatDate = (d: string) => {
    const date = new Date(d);
    return date.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
            <Database size={20} className="text-emerald-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Copias de seguridad</h1>
            <p className="text-sm text-slate-500">Gestiona los backups de la base de datos</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={fetchBackups} className="px-3 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-lg text-sm transition-colors flex items-center gap-2">
            <RefreshCw size={14} /> Actualizar
          </button>
          <button onClick={crearBackup} disabled={creating} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors flex items-center gap-2">
            {creating ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <Plus size={16} />}
            {creating ? 'Creando...' : 'Crear backup'}
          </button>
        </div>
      </div>

      <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 flex items-start gap-3">
        <Shield size={18} className="text-blue-400 mt-0.5 shrink-0" />
        <div>
          <p className="text-sm text-blue-600 dark:text-blue-300 font-medium">Backup automatico activo</p>
          <p className="text-xs text-blue-500/70 dark:text-blue-400/70 mt-1">Se ejecuta diariamente a las 3:00 AM. Se conservan las ultimas 10 copias automaticas.</p>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total backups', value: stats.total, icon: Database, color: 'text-blue-400' },
            { label: 'Manuales', value: stats.manuales, icon: Plus, color: 'text-emerald-400' },
            { label: 'Automaticos', value: stats.automaticos, icon: Clock, color: 'text-purple-400' },
            { label: 'Tamano total', value: stats.tamanoTotal, icon: HardDrive, color: 'text-orange-400' },
          ].map(kpi => (
            <div key={kpi.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-2 mb-2">
                <kpi.icon size={14} className={kpi.color} />
                <span className="text-xs text-slate-500">{kpi.label}</span>
              </div>
              <p className="text-lg font-bold text-slate-900 dark:text-white">{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Historial de backups</h2>
        </div>

        {backups.length === 0 ? (
          <div className="flex flex-col items-center py-12 text-slate-500">
            <Database size={32} className="mb-3 opacity-40" />
            <p className="text-sm">No hay backups todavia</p>
            <p className="text-xs mt-1">Crea uno manualmente o espera al backup automatico</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <th className="text-left px-4 py-2 font-medium">Archivo</th>
                  <th className="text-left px-4 py-2 font-medium">Tipo</th>
                  <th className="text-left px-4 py-2 font-medium">Fecha</th>
                  <th className="text-left px-4 py-2 font-medium">Tamano</th>
                  <th className="text-right px-4 py-2 font-medium">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {backups.map(b => (
                  <tr key={b.filename} className="border-b border-slate-100 dark:border-slate-800/50 hover:bg-slate-50 dark:hover:bg-slate-800/30 transition-colors">
                    <td className="px-4 py-3">
                      <span className="text-slate-900 dark:text-slate-200 font-mono text-xs">{b.filename}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${b.type === 'auto' ? 'bg-purple-500/15 text-purple-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                        {b.type === 'auto' ? 'Automatico' : 'Manual'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{formatDate(b.date)}</td>
                    <td className="px-4 py-3 text-slate-500 text-xs">{b.sizeFormatted}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => descargar(b.filename)} className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-blue-500/10 rounded-lg transition-colors" title="Descargar">
                          <Download size={14} />
                        </button>
                        <button onClick={() => eliminar(b.filename)} disabled={deleting === b.filename} className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors disabled:opacity-50" title="Eliminar">
                          {deleting === b.filename ? <div className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin" /> : <Trash2 size={14} />}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
