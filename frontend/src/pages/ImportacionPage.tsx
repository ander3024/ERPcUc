import { useState, useRef } from 'react';
import { Upload, Loader2, CheckCircle, XCircle, AlertTriangle, ArrowRight, ArrowLeft, Sparkles, Table } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';
const hdrs = () => ({ 'Content-Type': 'application/json', Authorization: 'Bearer ' + token() });

const TIPOS = [
  { id: 'clientes', label: 'Clientes', icon: '👤', campos: ['nombre', 'email', 'cifNif', 'telefono', 'direccion', 'ciudad', 'codigoPostal', 'provincia', 'pais'] },
  { id: 'articulos', label: 'Articulos', icon: '📦', campos: ['nombre', 'referencia', 'pvp', 'coste', 'stockActual', 'iva', 'familia', 'descripcion'] },
];

export default function ImportacionPage() {
  const [paso, setPaso] = useState(1);
  const [tipo, setTipo] = useState('clientes');
  const [file, setFile] = useState<File | null>(null);
  const [analizando, setAnalizando] = useState(false);
  const [analisis, setAnalisis] = useState<any>(null);
  const [mapeo, setMapeo] = useState<Record<string, string | null>>({});
  const [importando, setImportando] = useState(false);
  const [resultado, setResultado] = useState<any>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const analizar = async () => {
    if (!file) return;
    setAnalizando(true);
    try {
      const formData = new FormData();
      formData.append('archivo', file);
      formData.append('tipo', tipo);
      const r = await fetch(API + '/importacion/analizar', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token() },
        body: formData,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setAnalisis(d);
      setMapeo(d.mapeo);
      setPaso(2);
    } catch (e: any) {
      toast.error(e.message || 'Error al analizar');
    } finally {
      setAnalizando(false);
    }
  };

  const ejecutar = async () => {
    if (!analisis) return;
    setImportando(true);
    try {
      // Build data array from preview/original data
      const datos = analisis.preview.map((row: any[]) => {
        const obj: any = {};
        analisis.cabeceras.forEach((cab: string, i: number) => {
          obj[cab] = row[i];
        });
        return obj;
      });

      const r = await fetch(API + '/importacion/ejecutar', {
        method: 'POST',
        headers: hdrs(),
        body: JSON.stringify({ tipo, mapeo, datos }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setResultado(d);
      setPaso(4);
    } catch (e: any) {
      toast.error(e.message || 'Error en importacion');
    } finally {
      setImportando(false);
    }
  };

  const tipoConfig = TIPOS.find(t => t.id === tipo) || TIPOS[0];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
          <Upload className="w-5 h-5 text-blue-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-white">Importar datos</h1>
          <p className="text-sm text-slate-400">Sube un Excel o CSV y la IA detecta las columnas</p>
        </div>
      </div>

      {/* Progress */}
      <div className="flex gap-2 mb-8">
        {[1, 2, 3, 4].map(p => (
          <div key={p} className={`h-1.5 flex-1 rounded-full transition-all ${p <= paso ? 'bg-blue-500' : 'bg-slate-700'}`} />
        ))}
      </div>

      {/* Step 1: Upload */}
      {paso === 1 && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
          <h3 className="text-white font-medium mb-4">Tipo de datos</h3>
          <div className="flex gap-3 mb-6">
            {TIPOS.map(t => (
              <button key={t.id} onClick={() => setTipo(t.id)}
                className={`flex-1 p-4 rounded-xl border text-center transition-colors ${tipo === t.id ? 'bg-blue-500/10 border-blue-500/50 text-white' : 'bg-slate-800 border-slate-700 text-slate-400 hover:bg-slate-700'}`}>
                <span className="text-2xl block mb-1">{t.icon}</span>
                <span className="text-sm font-medium">{t.label}</span>
              </button>
            ))}
          </div>

          <div
            onClick={() => fileRef.current?.click()}
            onDragOver={e => e.preventDefault()}
            onDrop={e => { e.preventDefault(); if (e.dataTransfer.files[0]) setFile(e.dataTransfer.files[0]); }}
            className="border-2 border-dashed border-slate-700 rounded-xl p-12 text-center cursor-pointer hover:border-blue-500/50 transition-colors">
            <Table className="w-12 h-12 text-slate-500 mx-auto mb-3" />
            <p className="text-white font-medium mb-1">{file ? file.name : 'Arrastra tu Excel o CSV aqui'}</p>
            <p className="text-sm text-slate-500">{file ? `${(file.size / 1024).toFixed(0)} KB` : 'o haz clic para seleccionar'}</p>
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={e => e.target.files?.[0] && setFile(e.target.files[0])} />
          </div>

          {file && (
            <button onClick={analizar} disabled={analizando}
              className="mt-4 w-full px-6 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-colors">
              {analizando ? <><Loader2 className="w-4 h-4 animate-spin" /> La IA esta analizando tu archivo...</> : <><Sparkles className="w-4 h-4" /> Analizar con IA</>}
            </button>
          )}
        </div>
      )}

      {/* Step 2: Review mapping */}
      {paso === 2 && analisis && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-white font-medium">Mapeo de columnas</h3>
            <span className={`text-xs px-2 py-1 rounded-full border ${analisis.confianza >= 80 ? 'bg-green-500/10 text-green-400 border-green-500/20' : analisis.confianza >= 50 ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20' : 'bg-red-500/10 text-red-400 border-red-500/20'}`}>
              Confianza IA: {analisis.confianza}%
            </span>
          </div>

          {analisis.advertencias?.length > 0 && (
            <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-xl p-3 mb-4">
              {analisis.advertencias.map((w: string, i: number) => (
                <p key={i} className="text-sm text-yellow-400 flex items-center gap-2"><AlertTriangle className="w-4 h-4 shrink-0" />{w}</p>
              ))}
            </div>
          )}

          <div className="space-y-2 mb-4">
            {analisis.cabeceras.map((cab: string) => (
              <div key={cab} className="flex items-center gap-3 bg-slate-800 rounded-xl p-3">
                <span className="text-sm text-slate-300 w-40 truncate">{cab}</span>
                <ArrowRight className="w-4 h-4 text-slate-600 shrink-0" />
                <select value={mapeo[cab] || ''} onChange={e => setMapeo({ ...mapeo, [cab]: e.target.value || null })}
                  className="flex-1 bg-slate-700 border border-slate-600 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500">
                  <option value="">-- No importar --</option>
                  {tipoConfig.campos.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex gap-3">
            <button onClick={() => setPaso(1)} className="px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-xl inline-flex items-center gap-2 text-sm"><ArrowLeft className="w-4 h-4" /> Atras</button>
            <button onClick={() => setPaso(3)} className="flex-1 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl inline-flex items-center justify-center gap-2 text-sm">Continuar <ArrowRight className="w-4 h-4" /></button>
          </div>
        </div>
      )}

      {/* Step 3: Confirm */}
      {paso === 3 && analisis && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6 text-center">
          <h3 className="text-white font-medium mb-4">Confirmar importacion</h3>
          <p className="text-slate-400 mb-6">Se van a importar <span className="text-white font-semibold">{analisis.totalFilas}</span> registros de tipo <span className="text-white font-semibold">{tipoConfig.label}</span></p>
          <div className="flex gap-3 justify-center">
            <button onClick={() => setPaso(2)} className="px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-xl inline-flex items-center gap-2 text-sm"><ArrowLeft className="w-4 h-4" /> Atras</button>
            <button onClick={ejecutar} disabled={importando}
              className="px-8 py-3 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white font-semibold rounded-xl inline-flex items-center gap-2 transition-colors">
              {importando ? <><Loader2 className="w-4 h-4 animate-spin" /> Importando...</> : 'Importar ahora'}
            </button>
          </div>
        </div>
      )}

      {/* Step 4: Result */}
      {paso === 4 && resultado && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
          <div className="text-center mb-6">
            <CheckCircle className="w-12 h-12 text-green-400 mx-auto mb-3" />
            <h3 className="text-white font-medium">Importacion completada</h3>
          </div>
          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-green-500/10 border border-green-500/20 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-green-400">{resultado.importados}</p>
              <p className="text-sm text-slate-400">Importados</p>
            </div>
            <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-blue-400">{resultado.actualizados}</p>
              <p className="text-sm text-slate-400">Actualizados</p>
            </div>
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl p-4 text-center">
              <p className="text-2xl font-bold text-red-400">{resultado.errores?.length || 0}</p>
              <p className="text-sm text-slate-400">Errores</p>
            </div>
          </div>
          {resultado.errores?.length > 0 && (
            <div className="bg-red-500/5 border border-red-500/20 rounded-xl p-4 mb-4 max-h-48 overflow-y-auto">
              {resultado.errores.map((e: any, i: number) => (
                <p key={i} className="text-sm text-red-400 flex items-center gap-2"><XCircle className="w-3 h-3 shrink-0" /> Fila {e.fila}: {e.motivo}</p>
              ))}
            </div>
          )}
          <button onClick={() => { setPaso(1); setFile(null); setAnalisis(null); setResultado(null); }}
            className="w-full px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-sm transition-colors">
            Nueva importacion
          </button>
        </div>
      )}
    </div>
  );
}
