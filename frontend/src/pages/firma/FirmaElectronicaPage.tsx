import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const ESTADOS: Record<string, { label: string; color: string }> = {
  PENDIENTE: { label: 'Pendiente', color: 'bg-yellow-100 text-yellow-700' },
  EN_PROCESO: { label: 'En proceso', color: 'bg-blue-100 text-blue-700' },
  COMPLETADO: { label: 'Completado', color: 'bg-green-100 text-green-700' },
  RECHAZADO: { label: 'Rechazado', color: 'bg-red-100 text-red-700' },
  CANCELADO: { label: 'Cancelado', color: 'bg-gray-100 text-gray-700' }
};

export default function FirmaElectronicaPage() {
  const [tab, setTab] = useState<'documentos' | 'pendientes' | 'nuevo'>('documentos');
  const [documentos, setDocumentos] = useState<any[]>([]);
  const [pendientes, setPendientes] = useState<any[]>([]);
  const [docDetalle, setDocDetalle] = useState<any>(null);
  const [auditoria, setAuditoria] = useState<any[]>([]);
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const [form, setForm] = useState({ titulo: '', descripcion: '', contenido: '', tipo: 'CONTRATO', firmanteIds: [] as string[], fechaExpiracion: '' });
  const [loading, setLoading] = useState(true);

  const userId = (() => { try { return JSON.parse(atob(token().split('.')[1] || 'e30=')).id; } catch { return ''; } })();

  const cargar = useCallback(async () => {
    try {
      const [r1, r2, r3] = await Promise.all([
        fetch(`${API}/firma-electronica`, { headers: headers() }),
        fetch(`${API}/firma-electronica/pendientes/mias`, { headers: headers() }),
        fetch(`${API}/mensajeria/usuarios`, { headers: headers() })
      ]);
      const d1 = await r1.json();
      setDocumentos(d1.documentos || []);
      setPendientes(await r2.json());
      setUsuarios((await r3.json()).filter((u: any) => u.id !== userId));
    } catch (err) { console.error(err); }
    setLoading(false);
  }, [userId]);

  useEffect(() => { cargar(); }, [cargar]);

  const verDetalle = async (id: string) => {
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${API}/firma-electronica/${id}`, { headers: headers() }),
        fetch(`${API}/firma-electronica/${id}/auditoria`, { headers: headers() })
      ]);
      setDocDetalle(await r1.json());
      setAuditoria(await r2.json());
    } catch (err) { console.error(err); }
  };

  const firmar = async (docId: string) => {
    try {
      await fetch(`${API}/firma-electronica/${docId}/firmar`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ ip: 'web-client', userAgent: navigator.userAgent })
      });
      cargar();
      if (docDetalle?.id === docId) verDetalle(docId);
    } catch (err) { console.error(err); }
  };

  const rechazar = async (docId: string) => {
    const motivo = prompt('Motivo del rechazo:');
    if (motivo === null) return;
    try {
      await fetch(`${API}/firma-electronica/${docId}/rechazar`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ motivo })
      });
      cargar();
    } catch (err) { console.error(err); }
  };

  const crear = async () => {
    if (!form.titulo.trim() || form.firmanteIds.length === 0) return;
    try {
      await fetch(`${API}/firma-electronica`, {
        method: 'POST', headers: headers(),
        body: JSON.stringify({ ...form, fechaExpiracion: form.fechaExpiracion || null })
      });
      setForm({ titulo: '', descripcion: '', contenido: '', tipo: 'CONTRATO', firmanteIds: [], fechaExpiracion: '' });
      setTab('documentos');
      cargar();
    } catch (err) { console.error(err); }
  };

  if (loading) return <div className="p-6 text-center text-gray-500">Cargando...</div>;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Firma Electrónica</h1>
        <div className="flex items-center gap-2">
          {pendientes.length > 0 && (
            <span className="px-3 py-1 bg-orange-100 text-orange-700 rounded-full text-sm font-medium">
              {pendientes.length} pendientes de firma
            </span>
          )}
        </div>
      </div>

      <div className="flex gap-2 mb-6 border-b dark:border-gray-700">
        {(['documentos', 'pendientes', 'nuevo'] as const).map(t => (
          <button key={t} onClick={() => { setTab(t); setDocDetalle(null); }}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px ${tab === t ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t === 'documentos' ? 'Documentos' : t === 'pendientes' ? `Pendientes (${pendientes.length})` : '+ Nuevo'}
          </button>
        ))}
      </div>

      {tab === 'documentos' && !docDetalle && (
        <div className="space-y-3">
          {documentos.length === 0 && <p className="text-center text-gray-500 py-8">No hay documentos de firma</p>}
          {documentos.map(doc => (
            <div key={doc.id} onClick={() => verDetalle(doc.id)}
              className="bg-white dark:bg-gray-800 rounded-xl border dark:border-gray-700 p-4 cursor-pointer hover:shadow-md transition-shadow">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-white">{doc.titulo}</h3>
                  <p className="text-sm text-gray-500">{doc.tipo} | Creado por {doc.creador?.nombre} | {new Date(doc.createdAt).toLocaleDateString('es-ES')}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-400">{doc.firmantes?.filter((f: any) => f.estado === 'FIRMADO').length}/{doc.firmantes?.length} firmas</span>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${ESTADOS[doc.estado]?.color || 'bg-gray-100'}`}>
                    {ESTADOS[doc.estado]?.label || doc.estado}
                  </span>
                </div>
              </div>
              {doc.firmantes && (
                <div className="flex gap-1 mt-2">
                  {doc.firmantes.map((f: any) => (
                    <div key={f.id} title={`${f.usuario?.nombre}: ${f.estado}`}
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                        f.estado === 'FIRMADO' ? 'bg-green-100 text-green-700 ring-2 ring-green-500' :
                        f.estado === 'RECHAZADO' ? 'bg-red-100 text-red-700 ring-2 ring-red-500' :
                        'bg-gray-100 text-gray-500'
                      }`}>
                      {f.usuario?.nombre?.[0] || '?'}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'documentos' && docDetalle && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border dark:border-gray-700 p-6">
          <button onClick={() => setDocDetalle(null)} className="text-sm text-blue-600 hover:underline mb-4">&larr; Volver</button>
          <div className="flex items-start justify-between mb-4">
            <div>
              <h2 className="text-xl font-bold text-gray-900 dark:text-white">{docDetalle.titulo}</h2>
              <p className="text-sm text-gray-500">{docDetalle.tipo} | {docDetalle.descripcion}</p>
            </div>
            <span className={`px-3 py-1 rounded-full text-sm font-medium ${ESTADOS[docDetalle.estado]?.color || ''}`}>
              {ESTADOS[docDetalle.estado]?.label || docDetalle.estado}
            </span>
          </div>

          {docDetalle.contenido && (
            <div className="border dark:border-gray-600 rounded-lg p-4 mb-6 bg-gray-50 dark:bg-gray-900 max-h-64 overflow-y-auto">
              <div dangerouslySetInnerHTML={{ __html: docDetalle.contenido }} />
            </div>
          )}

          <h3 className="font-semibold mb-3 text-gray-900 dark:text-white">Firmantes</h3>
          <div className="space-y-2 mb-6">
            {docDetalle.firmantes?.map((f: any, i: number) => (
              <div key={f.id} className="flex items-center justify-between p-3 rounded-lg bg-gray-50 dark:bg-gray-900">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold">{i + 1}</span>
                  <div>
                    <p className="font-medium text-sm">{f.usuario?.nombre}</p>
                    <p className="text-xs text-gray-400">{f.usuario?.email}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {f.estado === 'FIRMADO' && <span className="text-xs text-green-600">{new Date(f.firmadoAt).toLocaleString('es-ES')}</span>}
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                    f.estado === 'FIRMADO' ? 'bg-green-100 text-green-700' :
                    f.estado === 'RECHAZADO' ? 'bg-red-100 text-red-700' :
                    'bg-yellow-100 text-yellow-700'
                  }`}>{f.estado}</span>
                  {f.estado === 'PENDIENTE' && f.usuarioId === userId && (
                    <div className="flex gap-1 ml-2">
                      <button onClick={() => firmar(docDetalle.id)} className="px-3 py-1 bg-green-600 text-white rounded text-xs hover:bg-green-700">Firmar</button>
                      <button onClick={() => rechazar(docDetalle.id)} className="px-3 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700">Rechazar</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          <h3 className="font-semibold mb-3 text-gray-900 dark:text-white">Pista de Auditoría</h3>
          <div className="space-y-2">
            {auditoria.map((a, i) => (
              <div key={i} className="flex items-start gap-3 text-sm">
                <div className="w-2 h-2 rounded-full mt-1.5 bg-blue-500 flex-shrink-0" />
                <div>
                  <p className="text-gray-900 dark:text-white"><span className="font-medium">{a.accion}</span> — {a.usuario}</p>
                  {a.fecha && <p className="text-xs text-gray-400">{new Date(a.fecha).toLocaleString('es-ES')}</p>}
                  {a.detalle && <p className="text-xs text-gray-500">{a.detalle}</p>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'pendientes' && (
        <div className="space-y-3">
          {pendientes.length === 0 && <p className="text-center text-gray-500 py-8">No tienes documentos pendientes de firma</p>}
          {pendientes.map(p => (
            <div key={p.id} className="bg-white dark:bg-gray-800 rounded-xl border dark:border-gray-700 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900 dark:text-white">{p.documento?.titulo}</h3>
                  <p className="text-sm text-gray-500">{p.documento?.tipo} | De: {p.documento?.creador?.nombre} | {new Date(p.documento?.createdAt).toLocaleDateString('es-ES')}</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => firmar(p.documentoId)} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700">Firmar</button>
                  <button onClick={() => rechazar(p.documentoId)} className="px-4 py-2 bg-red-100 text-red-700 rounded-lg text-sm hover:bg-red-200">Rechazar</button>
                  <button onClick={() => { verDetalle(p.documentoId); setTab('documentos'); }} className="px-4 py-2 border rounded-lg text-sm">Ver</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'nuevo' && (
        <div className="bg-white dark:bg-gray-800 rounded-xl border dark:border-gray-700 p-6 max-w-2xl">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Nuevo Documento para Firma</h2>
          <div className="space-y-4">
            <input value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))} placeholder="Título del documento *"
              className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700 dark:border-gray-600" />
            <input value={form.descripcion} onChange={e => setForm(f => ({ ...f, descripcion: e.target.value }))} placeholder="Descripción"
              className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700 dark:border-gray-600" />
            <div className="grid grid-cols-2 gap-4">
              <select value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value }))}
                className="border rounded-lg px-3 py-2 bg-white dark:bg-gray-700 dark:border-gray-600">
                <option value="CONTRATO">Contrato</option>
                <option value="PRESUPUESTO">Presupuesto</option>
                <option value="ACUERDO">Acuerdo</option>
                <option value="NDA">NDA</option>
                <option value="OTRO">Otro</option>
              </select>
              <input type="date" value={form.fechaExpiracion} onChange={e => setForm(f => ({ ...f, fechaExpiracion: e.target.value }))} placeholder="Fecha expiración"
                className="border rounded-lg px-3 py-2 bg-white dark:bg-gray-700 dark:border-gray-600" />
            </div>
            <textarea value={form.contenido} onChange={e => setForm(f => ({ ...f, contenido: e.target.value }))} placeholder="Contenido del documento (HTML o texto)" rows={6}
              className="w-full border rounded-lg px-3 py-2 bg-white dark:bg-gray-700 dark:border-gray-600 font-mono text-sm" />
            <div>
              <label className="block text-sm font-medium mb-2">Firmantes *</label>
              <div className="border rounded-lg max-h-48 overflow-y-auto">
                {usuarios.map(u => (
                  <label key={u.id} className="flex items-center gap-2 px-3 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 cursor-pointer">
                    <input type="checkbox" checked={form.firmanteIds.includes(u.id)} onChange={e => {
                      if (e.target.checked) setForm(f => ({ ...f, firmanteIds: [...f.firmanteIds, u.id] }));
                      else setForm(f => ({ ...f, firmanteIds: f.firmanteIds.filter(id => id !== u.id) }));
                    }} />
                    <span className="text-sm">{u.nombre}</span>
                    <span className="text-xs text-gray-400 ml-auto">{u.email}</span>
                  </label>
                ))}
              </div>
            </div>
            <button onClick={crear} disabled={!form.titulo.trim() || form.firmanteIds.length === 0}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
              Crear Documento
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
