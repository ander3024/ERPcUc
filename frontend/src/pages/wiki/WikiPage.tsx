import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });

export default function WikiPage() {
  const [articulos, setArticulos] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<any[]>([]);
  const [seleccionado, setSeleccionado] = useState<any>(null);
  const [editando, setEditando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [catFiltro, setCatFiltro] = useState('');
  const [form, setForm] = useState({ titulo: '', contenido: '', categoria: 'General', etiquetas: '', fijado: false });

  const cargar = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (busqueda) params.set('buscar', busqueda);
      if (catFiltro) params.set('categoria', catFiltro);
      const [r1, r2] = await Promise.all([
        fetch(`${API}/wiki?${params}`, { headers: headers() }),
        fetch(`${API}/wiki/categorias`, { headers: headers() })
      ]);
      setArticulos(await r1.json());
      setCategorias(await r2.json());
    } catch (err) { console.error(err); }
  }, [busqueda, catFiltro]);

  useEffect(() => { cargar(); }, [cargar]);

  const verArticulo = async (id: string) => {
    try {
      const r = await fetch(`${API}/wiki/${id}`, { headers: headers() });
      setSeleccionado(await r.json());
      setEditando(false);
    } catch (err) { console.error(err); }
  };

  const guardar = async () => {
    if (!form.titulo.trim() || !form.contenido.trim()) return;
    try {
      const url = seleccionado && editando ? `${API}/wiki/${seleccionado.id}` : `${API}/wiki`;
      await fetch(url, {
        method: seleccionado && editando ? 'PUT' : 'POST',
        headers: headers(),
        body: JSON.stringify(form)
      });
      setEditando(false);
      setSeleccionado(null);
      setForm({ titulo: '', contenido: '', categoria: 'General', etiquetas: '', fijado: false });
      cargar();
    } catch (err) { console.error(err); }
  };

  const eliminar = async (id: string) => {
    try {
      await fetch(`${API}/wiki/${id}`, { method: 'DELETE', headers: headers() });
      setSeleccionado(null);
      cargar();
    } catch (err) { console.error(err); }
  };

  const iniciarEdicion = (art: any) => {
    setForm({ titulo: art.titulo, contenido: art.contenido, categoria: art.categoria, etiquetas: art.etiquetas || '', fijado: art.fijado });
    setEditando(true);
  };

  const fijados = articulos.filter(a => a.fijado);
  const noFijados = articulos.filter(a => !a.fijado);

  return (
    <div className="flex h-[calc(100vh-64px)] bg-gray-50 dark:bg-gray-900">
      {/* Sidebar */}
      <div className="w-72 border-r dark:border-gray-700 bg-white dark:bg-gray-800 flex flex-col">
        <div className="p-4 border-b dark:border-gray-700">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-bold text-gray-900 dark:text-white">Wiki</h2>
            <button onClick={() => { setSeleccionado(null); setEditando(true); setForm({ titulo: '', contenido: '', categoria: 'General', etiquetas: '', fijado: false }); }}
              className="w-7 h-7 bg-blue-600 text-white rounded-full text-sm flex items-center justify-center hover:bg-blue-700">+</button>
          </div>
          <input value={busqueda} onChange={e => setBusqueda(e.target.value)} placeholder="Buscar..."
            className="w-full border rounded-lg px-3 py-1.5 text-sm bg-gray-50 dark:bg-gray-700 dark:border-gray-600" />
          <select value={catFiltro} onChange={e => setCatFiltro(e.target.value)}
            className="w-full border rounded-lg px-3 py-1.5 text-sm mt-2 bg-gray-50 dark:bg-gray-700 dark:border-gray-600">
            <option value="">Todas las categorías</option>
            {categorias.map(c => <option key={c.categoria} value={c.categoria}>{c.categoria} ({c._count})</option>)}
          </select>
        </div>
        <div className="flex-1 overflow-y-auto">
          {fijados.length > 0 && (
            <>
              <p className="px-4 pt-3 text-xs font-semibold text-gray-400 uppercase">Fijados</p>
              {fijados.map(a => (
                <button key={a.id} onClick={() => verArticulo(a.id)}
                  className={`w-full text-left px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 border-b dark:border-gray-700 ${seleccionado?.id === a.id ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}>
                  <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{a.titulo}</p>
                  <p className="text-xs text-gray-400">{a.categoria} | {a.visitas || 0} visitas</p>
                </button>
              ))}
            </>
          )}
          <p className="px-4 pt-3 text-xs font-semibold text-gray-400 uppercase">Artículos</p>
          {noFijados.map(a => (
            <button key={a.id} onClick={() => verArticulo(a.id)}
              className={`w-full text-left px-4 py-2 hover:bg-gray-50 dark:hover:bg-gray-700 border-b dark:border-gray-700 ${seleccionado?.id === a.id ? 'bg-blue-50 dark:bg-blue-900/20' : ''}`}>
              <p className="text-sm font-medium text-gray-900 dark:text-white truncate">{a.titulo}</p>
              <p className="text-xs text-gray-400">{a.categoria} | {new Date(a.updatedAt).toLocaleDateString('es-ES')}</p>
            </button>
          ))}
          {articulos.length === 0 && <p className="px-4 py-6 text-sm text-gray-400 text-center">Sin artículos</p>}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto">
        {editando ? (
          <div className="max-w-3xl mx-auto p-6">
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">{seleccionado ? 'Editar Artículo' : 'Nuevo Artículo'}</h2>
            <div className="space-y-4">
              <input value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))} placeholder="Título *"
                className="w-full border rounded-lg px-4 py-2 text-lg bg-white dark:bg-gray-700 dark:border-gray-600 font-semibold" />
              <div className="grid grid-cols-3 gap-3">
                <input value={form.categoria} onChange={e => setForm(f => ({ ...f, categoria: e.target.value }))} placeholder="Categoría"
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
                <input value={form.etiquetas} onChange={e => setForm(f => ({ ...f, etiquetas: e.target.value }))} placeholder="Etiquetas"
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.fijado} onChange={e => setForm(f => ({ ...f, fijado: e.target.checked }))} />
                  Fijar artículo
                </label>
              </div>
              <textarea value={form.contenido} onChange={e => setForm(f => ({ ...f, contenido: e.target.value }))} placeholder="Contenido (Markdown soportado)" rows={20}
                className="w-full border rounded-lg px-4 py-3 text-sm bg-white dark:bg-gray-700 dark:border-gray-600 font-mono" />
              <div className="flex gap-3">
                <button onClick={guardar} className="px-6 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">Guardar</button>
                <button onClick={() => { setEditando(false); if (!seleccionado) setSeleccionado(null); }} className="px-6 py-2 border rounded-lg text-sm">Cancelar</button>
              </div>
            </div>
          </div>
        ) : seleccionado ? (
          <div className="max-w-3xl mx-auto p-6">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{seleccionado.titulo}</h1>
                <p className="text-sm text-gray-500 mt-1">
                  Por {seleccionado.autor?.nombre} | {new Date(seleccionado.updatedAt).toLocaleDateString('es-ES')} | {seleccionado.visitas || 0} visitas
                  {seleccionado.categoria && <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full text-xs">{seleccionado.categoria}</span>}
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => iniciarEdicion(seleccionado)} className="px-3 py-1 border rounded text-sm hover:bg-gray-50">Editar</button>
                <button onClick={() => eliminar(seleccionado.id)} className="px-3 py-1 border border-red-200 text-red-600 rounded text-sm hover:bg-red-50">Eliminar</button>
              </div>
            </div>
            <div className="prose dark:prose-invert max-w-none">
              {seleccionado.contenido.split('\n').map((line: string, i: number) => {
                if (line.startsWith('# ')) return <h1 key={i} className="text-2xl font-bold mt-6 mb-3">{line.slice(2)}</h1>;
                if (line.startsWith('## ')) return <h2 key={i} className="text-xl font-bold mt-5 mb-2">{line.slice(3)}</h2>;
                if (line.startsWith('### ')) return <h3 key={i} className="text-lg font-bold mt-4 mb-2">{line.slice(4)}</h3>;
                if (line.startsWith('- ')) return <li key={i} className="ml-4">{line.slice(2)}</li>;
                if (line.startsWith('```')) return <pre key={i} className="bg-gray-100 dark:bg-gray-900 rounded p-3 my-2 text-sm font-mono overflow-x-auto">{line.slice(3)}</pre>;
                if (line.trim() === '') return <br key={i} />;
                return <p key={i} className="my-1">{line}</p>;
              })}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-400">
            <div className="text-center">
              <p className="text-4xl mb-3">📚</p>
              <p className="text-lg font-medium">Base de Conocimiento</p>
              <p className="text-sm">Selecciona un artículo o crea uno nuevo</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
