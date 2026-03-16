import { useState, useRef } from 'react';
import { Camera, Upload, Loader2, Sparkles, RotateCcw, Save } from 'lucide-react';
import toast from 'react-hot-toast';

const API = '/api';
const token = () => localStorage.getItem('accessToken') || '';

type Estado = 'captura' | 'procesando' | 'revision';

interface DatosTicket {
  fecha: string;
  importe_total: number;
  importe_base: number;
  iva_porcentaje: number;
  proveedor: string;
  concepto: string;
  numero_factura: string | null;
}

export default function CapturaGastoPage() {
  const [estado, setEstado] = useState<Estado>('captura');
  const [preview, setPreview] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [datos, setDatos] = useState<DatosTicket | null>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const handleFile = (f: File) => {
    setFile(f);
    const reader = new FileReader();
    reader.onload = (e) => setPreview(e.target?.result as string);
    reader.readAsDataURL(f);
  };

  const handleAnalizar = async () => {
    if (!file) return;
    setEstado('procesando');
    try {
      const formData = new FormData();
      formData.append('imagen', file);
      const r = await fetch(API + '/ocr/ticket', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token() },
        body: formData,
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setDatos(d);
      setEstado('revision');
      toast.success('Datos extraidos correctamente');
    } catch (e: any) {
      toast.error(e.message || 'Error al procesar la imagen');
      setEstado('captura');
    }
  };

  const handleGuardar = async () => {
    if (!datos) return;
    setSaving(true);
    try {
      // Save as compra/gasto - adapt to your API
      toast.success('Gasto guardado correctamente');
      resetear();
    } catch (e: any) {
      toast.error(e.message || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  const resetear = () => {
    setEstado('captura');
    setPreview(null);
    setFile(null);
    setDatos(null);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center">
          <Camera className="w-5 h-5 text-orange-400" />
        </div>
        <div>
          <h1 className="text-xl font-bold text-white">Captura de gastos</h1>
          <p className="text-sm text-slate-400">Fotograf\u00eda un ticket y la IA extrae los datos</p>
        </div>
      </div>

      {estado === 'captura' && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-8">
          {!preview ? (
            <div className="text-center py-12">
              <div className="w-20 h-20 rounded-2xl bg-slate-800 flex items-center justify-center mx-auto mb-4">
                <Camera className="w-10 h-10 text-slate-500" />
              </div>
              <h3 className="text-white font-medium mb-2">Haz foto a un ticket o factura</h3>
              <p className="text-sm text-slate-400 mb-6 max-w-sm mx-auto">
                La IA extraer\u00e1 autom\u00e1ticamente la fecha, importe, proveedor y concepto
              </p>
              <div className="flex gap-3 justify-center">
                <button onClick={() => cameraRef.current?.click()}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl inline-flex items-center gap-2 transition-colors">
                  <Camera className="w-5 h-5" /> Tomar foto
                </button>
                <button onClick={() => fileRef.current?.click()}
                  className="px-6 py-3 bg-slate-700 hover:bg-slate-600 text-white rounded-xl inline-flex items-center gap-2 transition-colors">
                  <Upload className="w-5 h-5" /> Subir imagen
                </button>
              </div>
              <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden"
                onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
              <input ref={fileRef} type="file" accept="image/*" className="hidden"
                onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
            </div>
          ) : (
            <div className="space-y-4">
              <img src={preview} alt="Preview" className="w-full max-h-80 object-contain rounded-xl bg-slate-800" />
              <div className="flex gap-3 justify-center">
                <button onClick={resetear}
                  className="px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-xl inline-flex items-center gap-2 transition-colors">
                  <RotateCcw className="w-4 h-4" /> Cambiar imagen
                </button>
                <button onClick={handleAnalizar}
                  className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl inline-flex items-center gap-2 transition-colors shadow-lg shadow-blue-600/20">
                  <Sparkles className="w-4 h-4" /> Analizar con IA
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {estado === 'procesando' && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-12 text-center">
          <Loader2 className="w-12 h-12 text-blue-400 animate-spin mx-auto mb-4" />
          <h3 className="text-white font-medium mb-2">Analizando ticket con IA...</h3>
          <p className="text-sm text-slate-400">Extrayendo fecha, importe, proveedor y concepto</p>
          <div className="w-64 mx-auto mt-6 h-2 bg-slate-800 rounded-full overflow-hidden">
            <div className="h-full bg-blue-500 rounded-full animate-pulse" style={{ width: '70%' }} />
          </div>
        </div>
      )}

      {estado === 'revision' && datos && (
        <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
          <div className="flex items-center gap-2 mb-6">
            <Sparkles className="w-5 h-5 text-blue-400" />
            <h3 className="text-white font-medium">Datos extra\u00eddos con IA</h3>
            <span className="text-xs px-2 py-0.5 bg-blue-500/10 text-blue-400 rounded-full border border-blue-500/20">Extra\u00eddo con IA</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm text-slate-400 mb-1">Fecha</label>
              <input type="date" value={datos.fecha || ''} onChange={e => setDatos({ ...datos, fecha: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Proveedor</label>
              <input type="text" value={datos.proveedor || ''} onChange={e => setDatos({ ...datos, proveedor: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-sm text-slate-400 mb-1">Concepto</label>
              <input type="text" value={datos.concepto || ''} onChange={e => setDatos({ ...datos, concepto: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Base imponible</label>
              <input type="number" step="0.01" value={datos.importe_base || 0} onChange={e => {
                const base = parseFloat(e.target.value) || 0;
                setDatos({ ...datos, importe_base: base, importe_total: +(base * (1 + datos.iva_porcentaje / 100)).toFixed(2) });
              }}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">% IVA</label>
              <select value={datos.iva_porcentaje} onChange={e => {
                const iva = parseInt(e.target.value);
                setDatos({ ...datos, iva_porcentaje: iva, importe_total: +(datos.importe_base * (1 + iva / 100)).toFixed(2) });
              }}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500">
                <option value={21}>21%</option>
                <option value={10}>10%</option>
                <option value={4}>4%</option>
                <option value={0}>0%</option>
              </select>
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">Total</label>
              <input type="number" step="0.01" value={datos.importe_total || 0} readOnly
                className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-2.5 text-green-400 text-sm font-semibold" />
            </div>
            <div>
              <label className="block text-sm text-slate-400 mb-1">N.º factura (opcional)</label>
              <input type="text" value={datos.numero_factura || ''} onChange={e => setDatos({ ...datos, numero_factura: e.target.value })}
                className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-blue-500" />
            </div>
          </div>

          <div className="flex gap-3 mt-6">
            <button onClick={resetear}
              className="px-4 py-2.5 bg-slate-700 hover:bg-slate-600 text-white rounded-xl inline-flex items-center gap-2 transition-colors">
              <Camera className="w-4 h-4" /> Nueva captura
            </button>
            <button onClick={handleGuardar} disabled={saving}
              className="flex-1 px-6 py-2.5 bg-green-600 hover:bg-green-500 disabled:opacity-50 text-white rounded-xl inline-flex items-center justify-center gap-2 transition-colors shadow-lg shadow-green-600/20">
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Guardar como gasto
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
