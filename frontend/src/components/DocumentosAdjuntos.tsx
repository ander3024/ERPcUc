import { useState, useEffect, useRef } from 'react';
import { Paperclip, Upload, Download, Trash2, File, FileText, Image, FileSpreadsheet } from 'lucide-react';
import { api } from '../services/api';
import toast from 'react-hot-toast';

const ICON_MAP: Record<string, any> = {
  'application/pdf': FileText,
  'image/': Image,
  'application/vnd.openxmlformats': FileSpreadsheet,
  'application/vnd.ms-excel': FileSpreadsheet,
  'text/csv': FileSpreadsheet,
};

function getIcon(tipo: string) {
  for (const [prefix, Icon] of Object.entries(ICON_MAP)) {
    if (tipo.startsWith(prefix)) return Icon;
  }
  return File;
}

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DocumentosAdjuntos({ entidad, entidadId }: { entidad: string; entidadId: string }) {
  const [docs, setDocs] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () => {
    api.get(`/documentos-adjuntos?entidad=${entidad}&entidadId=${entidadId}`).then(r => setDocs(r.data)).catch(() => {});
  };

  useEffect(() => { if (entidadId) load(); }, [entidad, entidadId]);

  const upload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setLoading(true);
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append('archivo', file);
      fd.append('entidad', entidad);
      fd.append('entidadId', entidadId);
      try {
        await api.post('/documentos-adjuntos/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        toast.success(`${file.name} subido`);
      } catch {
        toast.error(`Error subiendo ${file.name}`);
      }
    }
    setLoading(false);
    load();
  };

  const descargar = (id: string, nombre: string) => {
    api.get(`/documentos-adjuntos/${id}/descargar`, { responseType: 'blob' }).then(r => {
      const url = URL.createObjectURL(r.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = nombre;
      a.click();
      URL.revokeObjectURL(url);
    }).catch(() => toast.error('Error descargando'));
  };

  const eliminar = async (id: string) => {
    if (!confirm('¿Eliminar este documento?')) return;
    try {
      await api.delete(`/documentos-adjuntos/${id}`);
      toast.success('Documento eliminado');
      load();
    } catch {
      toast.error('Error eliminando');
    }
  };

  return (
    <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-white font-medium flex items-center gap-2"><Paperclip size={16} /> Documentos adjuntos</h4>
        <span className="text-xs text-slate-500">{docs.length} archivo{docs.length !== 1 ? 's' : ''}</span>
      </div>

      <div
        className={`border-2 border-dashed rounded-lg p-4 text-center cursor-pointer transition-colors mb-3 ${dragging ? 'border-indigo-500 bg-indigo-500/10' : 'border-slate-600 hover:border-slate-500'}`}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={e => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files); }}
        onClick={() => fileRef.current?.click()}
      >
        <Upload size={20} className="mx-auto text-slate-400 mb-1" />
        <p className="text-xs text-slate-400">{loading ? 'Subiendo...' : 'Arrastra archivos o haz clic'}</p>
        <input ref={fileRef} type="file" multiple className="hidden" onChange={e => upload(e.target.files)} />
      </div>

      {docs.length > 0 && (
        <div className="space-y-1.5">
          {docs.map(d => {
            const Icon = getIcon(d.tipo);
            return (
              <div key={d.id} className="flex items-center gap-2 p-2 rounded-lg hover:bg-slate-700/50 group">
                <Icon size={16} className="text-slate-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-white truncate">{d.nombreOriginal}</div>
                  <div className="text-xs text-slate-500">{formatSize(d.tamano)} · {new Date(d.createdAt).toLocaleDateString('es-ES')} · {d.subidoPor?.nombre}</div>
                </div>
                <button onClick={() => descargar(d.id, d.nombreOriginal)} className="p-1 text-slate-400 hover:text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity"><Download size={14} /></button>
                <button onClick={() => eliminar(d.id)} className="p-1 text-slate-400 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"><Trash2 size={14} /></button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
