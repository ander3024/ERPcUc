import { useState, useEffect } from 'react';
import { api } from '../services/api';
import toast from 'react-hot-toast';
import { Search, Download, Eye, Trash2, FileText, Image, FileSpreadsheet, File, Archive } from 'lucide-react';

function fmtSize(bytes: number): string {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function tipoIcon(tipo: string) {
  if (tipo === 'pdf') return <FileText size={16} className="text-red-400" />;
  if (['jpg', 'jpeg', 'png', 'gif', 'webp'].includes(tipo)) return <Image size={16} className="text-green-400" />;
  if (['xls', 'xlsx', 'csv'].includes(tipo)) return <FileSpreadsheet size={16} className="text-emerald-400" />;
  if (['doc', 'docx'].includes(tipo)) return <FileText size={16} className="text-blue-400" />;
  if (tipo === 'zip') return <Archive size={16} className="text-orange-400" />;
  return <File size={16} className="text-slate-400" />;
}

export default function DocumentosPage() {
  const [docs, setDocs] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [filtroTipo, setFiltroTipo] = useState('');
  const [preview, setPreview] = useState<any>(null);

  const fetch_ = async () => {
    try {
      const params = new URLSearchParams();
      if (q) params.set('q', q);
      if (filtroTipo) params.set('entidadTipo', filtroTipo);
      const { data } = await api.get(`/documentos/buscar?${params}`);
      setDocs(data);
    } catch {}
  };

  useEffect(() => { fetch_(); }, [filtroTipo]);

  const handleDelete = async (id: string) => {
    if (!confirm('Eliminar este documento?')) return;
    try {
      await api.delete(`/documentos/${id}`);
      toast.success('Documento eliminado');
      fetch_();
    } catch (e: any) {
      toast.error(e.response?.data?.error || 'Error');
    }
  };

  const token = localStorage.getItem('accessToken') || '';

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Gestor Documental</h1>
      </div>

      <div className="flex gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={q} onChange={e => setQ(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && fetch_()}
            placeholder="Buscar documentos..."
            className="w-full bg-slate-800 border border-slate-700 rounded-lg pl-10 pr-3 py-2 text-white text-sm" />
        </div>
        <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white text-sm">
          <option value="">Todas las entidades</option>
          <option value="cliente">Clientes</option>
          <option value="factura">Facturas</option>
          <option value="presupuesto">Presupuestos</option>
          <option value="pedido">Pedidos</option>
        </select>
        <button onClick={fetch_} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm">Buscar</button>
      </div>

      <div className="bg-slate-800/50 border border-slate-700 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-slate-400 border-b border-slate-700 bg-slate-800/80">
              <th className="text-left py-3 px-4">Documento</th>
              <th className="text-left py-3 px-4">Entidad</th>
              <th className="text-left py-3 px-4">Tipo</th>
              <th className="text-right py-3 px-4">Tamano</th>
              <th className="text-left py-3 px-4">Fecha</th>
              <th className="text-right py-3 px-4">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {docs.map(d => (
              <tr key={d.id} className="border-b border-slate-700/50 text-white hover:bg-slate-700/30">
                <td className="py-3 px-4 flex items-center gap-2">
                  {tipoIcon(d.tipo)}
                  <div>
                    <div className="text-sm">{d.nombreOriginal}</div>
                    {d.descripcion && <div className="text-xs text-slate-400">{d.descripcion}</div>}
                  </div>
                </td>
                <td className="py-3 px-4 text-slate-300 text-xs">{d.entidadTipo} / {d.entidadId?.substring(0, 8)}</td>
                <td className="py-3 px-4 text-xs text-slate-400 uppercase">{d.tipo}</td>
                <td className="py-3 px-4 text-right text-xs text-slate-400">{fmtSize(d.tamano)}</td>
                <td className="py-3 px-4 text-xs text-slate-400">{new Date(d.createdAt).toLocaleDateString('es-ES')}</td>
                <td className="py-3 px-4 text-right">
                  <div className="flex justify-end gap-1">
                    {['pdf', 'jpg', 'jpeg', 'png', 'gif', 'webp'].includes(d.tipo) && (
                      <button onClick={(e) => { e.stopPropagation(); setPreview(d); }}
                        className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded" title="Preview">
                        <Eye size={14} />
                      </button>
                    )}
                    <button onClick={(e) => { e.stopPropagation(); window.open(`/api/documentos/${d.id}/descargar`, '_blank'); }}
                      className="p-1.5 text-slate-400 hover:text-blue-400 hover:bg-slate-700 rounded" title="Descargar">
                      <Download size={14} />
                    </button>
                    <button onClick={(e) => { e.stopPropagation(); handleDelete(d.id); }}
                      className="p-1.5 text-slate-400 hover:text-red-400 hover:bg-slate-700 rounded" title="Eliminar">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {docs.length === 0 && (
              <tr><td colSpan={6} className="py-8 text-center text-slate-400">Sin documentos</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {preview && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4" onClick={() => setPreview(null)}>
          <div className="bg-slate-800 border border-slate-700 rounded-xl w-full max-w-4xl max-h-[90vh] overflow-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between p-4 border-b border-slate-700">
              <span className="text-white font-medium">{preview.nombreOriginal}</span>
              <button onClick={() => setPreview(null)} className="text-slate-400 hover:text-white text-xl">X</button>
            </div>
            <div className="p-4">
              {preview.tipo === 'pdf' ? (
                <iframe src={`/api/documentos/${preview.id}/preview`} className="w-full h-[70vh] rounded" />
              ) : (
                <img src={`/api/documentos/${preview.id}/preview`} className="max-w-full mx-auto rounded" alt={preview.nombreOriginal} />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}