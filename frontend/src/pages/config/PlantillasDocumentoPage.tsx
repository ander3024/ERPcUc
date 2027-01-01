import { useState, useEffect, useCallback, useRef } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || localStorage.getItem('accessToken') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

const TIPOS = [
  { value: 'FACTURA', label: 'Factura' },
  { value: 'PRESUPUESTO', label: 'Presupuesto' },
  { value: 'ALBARAN', label: 'Albarán' },
  { value: 'PEDIDO', label: 'Pedido' },
  { value: 'RECIBO', label: 'Recibo' },
];

const ESTILOS = [
  { value: 'moderno', label: 'Moderno', desc: 'Filas alternadas, bordes redondeados' },
  { value: 'clasico', label: 'Clásico', desc: 'Bordes completos, estilo tradicional' },
  { value: 'minimalista', label: 'Minimalista', desc: 'Sin bordes, líneas sutiles' },
];

interface Plantilla {
  id: string;
  nombre: string;
  tipo: string;
  activa: boolean;
  porDefecto: boolean;
  logoUrl: string | null;
  colorPrimario: string;
  colorSecundario: string;
  mostrarLogo: boolean;
  mostrarDireccion: boolean;
  mostrarCIF: boolean;
  mostrarIBAN: boolean;
  mostrarNotas: boolean;
  piePagina: string | null;
  cabecera: string | null;
  estiloTabla: string;
  tamanoFuente: string;
  orientacion: string;
  margenes: string;
}

const defaultPlantilla: Omit<Plantilla, 'id'> = {
  nombre: '', tipo: 'FACTURA', activa: false, porDefecto: false, logoUrl: null,
  colorPrimario: '#1e40af', colorSecundario: '#64748b',
  mostrarLogo: true, mostrarDireccion: true, mostrarCIF: true, mostrarIBAN: true, mostrarNotas: true,
  piePagina: null, cabecera: null, estiloTabla: 'moderno', tamanoFuente: 'normal',
  orientacion: 'vertical', margenes: 'normal',
};

export default function PlantillasDocumentoPage() {
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [editando, setEditando] = useState<Plantilla | null>(null);
  const [creando, setCreando] = useState(false);
  const [form, setForm] = useState<any>({ ...defaultPlantilla });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [filtroTipo, setFiltroTipo] = useState('');
  const previewRef = useRef<HTMLIFrameElement>(null);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const url = filtroTipo ? `${API}/plantillas?tipo=${filtroTipo}` : `${API}/plantillas`;
      const res = await fetch(url, { headers: headers() });
      const data = await res.json();
      setPlantillas(Array.isArray(data) ? data : []);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, [filtroTipo]);

  useEffect(() => { cargar(); }, [cargar]);

  const guardar = async () => {
    setSaving(true);
    try {
      const { id, createdAt, updatedAt, ...data } = form;
      if (editando) {
        await fetch(`${API}/plantillas/${editando.id}`, { method: 'PUT', headers: headers(), body: JSON.stringify(data) });
      } else {
        await fetch(`${API}/plantillas`, { method: 'POST', headers: headers(), body: JSON.stringify(data) });
      }
      setEditando(null);
      setCreando(false);
      cargar();
    } catch (err) { console.error(err); }
    setSaving(false);
  };

  const guardarYPreview = async () => {
    setSaving(true);
    try {
      const { id, createdAt, updatedAt, ...data } = form;
      let saved: Plantilla;
      if (editando) {
        const res = await fetch(`${API}/plantillas/${editando.id}`, { method: 'PUT', headers: headers(), body: JSON.stringify(data) });
        saved = await res.json();
      } else {
        const res = await fetch(`${API}/plantillas`, { method: 'POST', headers: headers(), body: JSON.stringify(data) });
        saved = await res.json();
        setCreando(false);
      }
      setEditando(saved);
      setForm(saved);
      cargar();
      setTimeout(() => {
        if (previewRef.current) {
          previewRef.current.src = `${API}/plantillas/preview/${saved.id}?t=${Date.now()}`;
        }
      }, 200);
    } catch (err) { console.error(err); }
    setSaving(false);
  };

  const eliminar = async (id: string) => {
    if (!confirm('¿Eliminar esta plantilla?')) return;
    await fetch(`${API}/plantillas/${id}`, { method: 'DELETE', headers: headers() });
    cargar();
  };

  const duplicar = async (id: string) => {
    await fetch(`${API}/plantillas/duplicar/${id}`, { method: 'POST', headers: headers() });
    cargar();
  };

  const setPorDefecto = async (id: string) => {
    await fetch(`${API}/plantillas/${id}/por-defecto`, { method: 'POST', headers: headers() });
    cargar();
  };

  const toggleActiva = async (id: string) => {
    await fetch(`${API}/plantillas/${id}/activar`, { method: 'POST', headers: headers() });
    cargar();
  };

  const abrirEditor = (p: Plantilla) => {
    setEditando(p);
    setCreando(false);
    setForm({ ...p });
  };

  const abrirNueva = () => {
    setEditando(null);
    setCreando(true);
    setForm({ ...defaultPlantilla, nombre: 'Nueva plantilla' });
  };

  if (editando || creando) {
    return (
      <div className="h-[calc(100vh-64px)] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b dark:border-gray-700 bg-white dark:bg-gray-800">
          <div className="flex items-center gap-3">
            <button onClick={() => { setEditando(null); setCreando(false); }} className="text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 text-xl">&larr;</button>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white">{editando ? 'Editar' : 'Nueva'} Plantilla</h2>
          </div>
          <div className="flex gap-2">
            <button onClick={guardarYPreview} disabled={saving} className="px-4 py-2 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-lg text-sm hover:bg-gray-200 dark:hover:bg-gray-600">
              {saving ? 'Guardando...' : 'Guardar y previsualizar'}
            </button>
            <button onClick={guardar} disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              {saving ? 'Guardando...' : 'Guardar y cerrar'}
            </button>
          </div>
        </div>
        <div className="flex flex-1 overflow-hidden">
          <div className="w-80 overflow-y-auto border-r dark:border-gray-700 bg-gray-50 dark:bg-gray-900 p-4 space-y-4">
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Nombre</label>
              <input value={form.nombre} onChange={e => setForm({ ...form, nombre: e.target.value })} className="w-full border dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-500 mb-1">Tipo de documento</label>
              <select value={form.tipo} onChange={e => setForm({ ...form, tipo: e.target.value })} className="w-full border dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
                {TIPOS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>

            <div className="border-t dark:border-gray-700 pt-3">
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Colores</p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Primario</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={form.colorPrimario} onChange={e => setForm({ ...form, colorPrimario: e.target.value })} className="w-8 h-8 rounded cursor-pointer border-0" />
                    <input value={form.colorPrimario} onChange={e => setForm({ ...form, colorPrimario: e.target.value })} className="flex-1 border dark:border-gray-600 rounded px-2 py-1 text-xs bg-white dark:bg-gray-800" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Secundario</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={form.colorSecundario} onChange={e => setForm({ ...form, colorSecundario: e.target.value })} className="w-8 h-8 rounded cursor-pointer border-0" />
                    <input value={form.colorSecundario} onChange={e => setForm({ ...form, colorSecundario: e.target.value })} className="flex-1 border dark:border-gray-600 rounded px-2 py-1 text-xs bg-white dark:bg-gray-800" />
                  </div>
                </div>
              </div>
            </div>

            <div className="border-t dark:border-gray-700 pt-3">
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Estilo de tabla</p>
              <div className="space-y-2">
                {ESTILOS.map(e => (
                  <label key={e.value} className={`flex items-start gap-2 p-2 rounded-lg cursor-pointer border transition-colors ${form.estiloTabla === e.value ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' : 'border-gray-200 dark:border-gray-700'}`}>
                    <input type="radio" checked={form.estiloTabla === e.value} onChange={() => setForm({ ...form, estiloTabla: e.value })} className="mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-gray-900 dark:text-white">{e.label}</p>
                      <p className="text-xs text-gray-500">{e.desc}</p>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div className="border-t dark:border-gray-700 pt-3">
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Visualización</p>
              <div className="space-y-2">
                {[
                  { key: 'mostrarLogo', label: 'Mostrar logo' },
                  { key: 'mostrarDireccion', label: 'Mostrar dirección' },
                  { key: 'mostrarCIF', label: 'Mostrar CIF/NIF' },
                  { key: 'mostrarIBAN', label: 'Mostrar datos bancarios' },
                  { key: 'mostrarNotas', label: 'Mostrar observaciones' },
                ].map(o => (
                  <label key={o.key} className="flex items-center gap-2 text-sm cursor-pointer text-gray-700 dark:text-gray-300">
                    <input type="checkbox" checked={form[o.key]} onChange={e => setForm({ ...form, [o.key]: e.target.checked })} className="rounded" />
                    {o.label}
                  </label>
                ))}
              </div>
            </div>

            <div className="border-t dark:border-gray-700 pt-3 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Tamaño de fuente</label>
                <select value={form.tamanoFuente} onChange={e => setForm({ ...form, tamanoFuente: e.target.value })} className="w-full border dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
                  <option value="pequeno">Pequeño</option>
                  <option value="normal">Normal</option>
                  <option value="grande">Grande</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Márgenes</label>
                <select value={form.margenes} onChange={e => setForm({ ...form, margenes: e.target.value })} className="w-full border dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
                  <option value="estrecho">Estrecho</option>
                  <option value="normal">Normal</option>
                  <option value="ancho">Ancho</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Orientación</label>
                <select value={form.orientacion} onChange={e => setForm({ ...form, orientacion: e.target.value })} className="w-full border dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
                  <option value="vertical">Vertical (retrato)</option>
                  <option value="horizontal">Horizontal (apaisado)</option>
                </select>
              </div>
            </div>

            <div className="border-t dark:border-gray-700 pt-3 space-y-3">
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Texto cabecera</label>
                <input value={form.cabecera || ''} onChange={e => setForm({ ...form, cabecera: e.target.value || null })} placeholder="Texto superior opcional" className="w-full border dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-500 mb-1">Pie de página</label>
                <input value={form.piePagina || ''} onChange={e => setForm({ ...form, piePagina: e.target.value || null })} placeholder="Texto inferior opcional" className="w-full border dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800" />
              </div>
            </div>
          </div>

          <div className="flex-1 bg-gray-200 dark:bg-gray-950 p-6 overflow-auto flex items-start justify-center">
            {editando ? (
              <iframe
                ref={previewRef}
                src={`${API}/plantillas/preview/${editando.id}`}
                className="bg-white shadow-xl rounded-lg"
                style={{ width: form.orientacion === 'horizontal' ? '842px' : '595px', height: form.orientacion === 'horizontal' ? '595px' : '842px', border: 'none' }}
                title="Preview"
              />
            ) : (
              <div className="text-center text-gray-500 mt-20">
                <p className="text-lg font-medium">Vista previa</p>
                <p className="text-sm mt-1">Guarda la plantilla para ver la previsualización</p>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-[1400px] mx-auto">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Plantillas de Documentos</h1>
          <p className="text-sm text-gray-500">Personaliza el aspecto de facturas, presupuestos, albaranes y más</p>
        </div>
        <div className="flex gap-3">
          <select value={filtroTipo} onChange={e => setFiltroTipo(e.target.value)} className="border dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800">
            <option value="">Todos los tipos</option>
            {TIPOS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
          <button onClick={abrirNueva} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">+ Nueva plantilla</button>
        </div>
      </div>

      {loading ? (
        <div className="text-center text-gray-500 py-12">Cargando plantillas...</div>
      ) : plantillas.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-xl shadow">
          <p className="text-4xl mb-4">📄</p>
          <p className="text-lg font-medium text-gray-900 dark:text-white">No hay plantillas</p>
          <p className="text-sm text-gray-500 mt-1">Crea tu primera plantilla para personalizar tus documentos</p>
          <button onClick={abrirNueva} className="mt-4 px-6 py-2 bg-blue-600 text-white rounded-lg text-sm">Crear plantilla</button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {plantillas.map(p => (
            <div key={p.id} className={`bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden border-2 transition-colors ${p.porDefecto ? 'border-blue-500' : 'border-transparent hover:border-gray-200 dark:hover:border-gray-700'}`}>
              <div className="h-36 bg-gray-100 dark:bg-gray-900 relative overflow-hidden cursor-pointer" onClick={() => abrirEditor(p)}>
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-[80%] h-[80%] bg-white rounded shadow-sm p-3 text-[6px] leading-tight overflow-hidden" style={{ borderTop: `3px solid ${p.colorPrimario}` }}>
                    <div className="flex justify-between mb-2">
                      <div>
                        {p.mostrarLogo && <div className="w-6 h-6 rounded" style={{ background: p.colorPrimario }} />}
                        <div className="mt-1 font-bold" style={{ color: p.colorPrimario }}>NEXO ERP S.L.</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[8px] font-bold" style={{ color: p.colorPrimario }}>{p.tipo}</div>
                        <div className="text-gray-400">Nº A/2027/001</div>
                      </div>
                    </div>
                    <div className="w-full h-1 rounded" style={{ background: p.colorPrimario, opacity: 0.2 }} />
                    <div className="mt-1 space-y-0.5">
                      {[1,2,3].map(i => <div key={i} className="flex justify-between"><span className="bg-gray-100 rounded w-3/5 h-1.5" /><span className="bg-gray-100 rounded w-1/5 h-1.5" /></div>)}
                    </div>
                  </div>
                </div>
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-900 dark:text-white">{p.nombre}</h3>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300">{TIPOS.find(t => t.value === p.tipo)?.label}</span>
                      {p.porDefecto && <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300">Predeterminada</span>}
                      {p.activa && <span className="text-xs px-2 py-0.5 rounded-full bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300">Activa</span>}
                    </div>
                  </div>
                  <div className="flex gap-1">
                    <div className="w-4 h-4 rounded-full border dark:border-gray-600" style={{ background: p.colorPrimario }} />
                    <div className="w-4 h-4 rounded-full border dark:border-gray-600" style={{ background: p.colorSecundario }} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t dark:border-gray-700">
                  <button onClick={() => abrirEditor(p)} className="text-xs py-1.5 px-3 rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300">Editar</button>
                  <button onClick={() => duplicar(p.id)} className="text-xs py-1.5 px-3 rounded bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300">Duplicar</button>
                  {!p.porDefecto && (
                    <button onClick={() => setPorDefecto(p.id)} className="text-xs py-1.5 px-3 rounded bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 text-blue-700 dark:text-blue-300">Predeterminada</button>
                  )}
                  <button onClick={() => toggleActiva(p.id)} className={`text-xs py-1.5 px-3 rounded ${p.activa ? 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300' : 'bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-300'}`}>
                    {p.activa ? 'Desactivar' : 'Activar'}
                  </button>
                  <button onClick={() => eliminar(p.id)} className="text-xs py-1.5 px-3 rounded bg-red-50 dark:bg-red-900/20 hover:bg-red-100 text-red-700 dark:text-red-300">Eliminar</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
