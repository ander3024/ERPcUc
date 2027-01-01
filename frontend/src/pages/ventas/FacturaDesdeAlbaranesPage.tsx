import { useState, useEffect, useMemo } from 'react';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';

const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtDate = (d: string) => d ? new Date(d).toLocaleDateString('es-ES') : '—';

export default function FacturaDesdeAlbaranesPage() {
  const [albaranes, setAlbaranes] = useState<any[]>([]);
  const [loading, setLoading]     = useState(true);
  const [selected, setSelected]   = useState<Set<string>>(new Set());
  const [working, setWorking]     = useState(false);
  const [toast, setToast]         = useState('');
  const [filtroCliente, setFiltroCliente] = useState('');

  const token   = localStorage.getItem('accessToken');
  const headers = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  const showToast = (m: string) => { setToast(m); setTimeout(() => setToast(''), 4000); };

  const cargar = async () => {
    setLoading(true);
    try {
      const r = await apiFetch(`${API}/albaranes`, { headers });
      const data = await r.json();
      const items = Array.isArray(data) ? data : data.data || [];
      setAlbaranes(items.filter((a: any) => a.estado === 'PENDIENTE' && !a.facturado));
    } catch { showToast('Error al cargar albaranes'); }
    finally { setLoading(false); }
  };

  useEffect(() => { cargar(); }, []);

  const agrupados = useMemo(() => {
    const map = new Map<string, { cliente: any; albaranes: any[] }>();
    for (const alb of albaranes) {
      const cid = alb.clienteId;
      if (!map.has(cid)) map.set(cid, { cliente: alb.cliente, albaranes: [] });
      map.get(cid)!.albaranes.push(alb);
    }
    return Array.from(map.values()).filter(g =>
      !filtroCliente || g.cliente?.nombre?.toLowerCase().includes(filtroCliente.toLowerCase())
    );
  }, [albaranes, filtroCliente]);

  const seleccionados = albaranes.filter(a => selected.has(a.id));
  const totalSeleccionado = seleccionados.reduce((s, a) => s + Number(a.total), 0);
  const clienteIds = new Set(seleccionados.map(a => a.clienteId));
  const mismoCliente = clienteIds.size <= 1;

  const toggle = (id: string) => {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const toggleCliente = (albsCliente: any[]) => {
    const ids = albsCliente.map(a => a.id);
    const allSelected = ids.every(id => selected.has(id));
    setSelected(prev => {
      const next = new Set(prev);
      if (allSelected) ids.forEach(id => next.delete(id));
      else ids.forEach(id => next.add(id));
      return next;
    });
  };

  const crearFactura = async () => {
    if (!mismoCliente) { showToast('Todos los albaranes deben ser del mismo cliente'); return; }
    if (selected.size === 0) { showToast('Selecciona al menos un albarán'); return; }
    setWorking(true);
    try {
      const res = await apiFetch(`${API}/workflow/albaranes-a-factura`, {
        method: 'POST', headers,
        body: JSON.stringify({ albaranIds: Array.from(selected) }),
      });
      const data = await res.json();
      if (res.ok) {
        showToast(`${data.message || 'Factura creada'}`);
        setSelected(new Set());
        await cargar();
      } else {
        showToast(data.error || 'Error al crear factura');
      }
    } catch { showToast('Error de conexión'); }
    finally { setWorking(false); }
  };

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {toast && (
        <div className="fixed top-4 right-4 z-50 bg-slate-800 border border-slate-700 text-white text-sm px-4 py-2.5 rounded-xl shadow-2xl">{toast}</div>
      )}

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-white">Factura agrupada</h1>
          <p className="text-slate-500 text-sm mt-1">Selecciona albaranes del mismo cliente para crear una factura agrupada</p>
        </div>
      </div>

      {/* Barra selección */}
      {selected.size > 0 && (
        <div className={`mb-4 p-4 rounded-xl border ${mismoCliente ? 'bg-green-500/5 border-green-500/20' : 'bg-red-500/5 border-red-500/20'}`}>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <p className="text-white font-semibold">{selected.size} albarán{selected.size > 1 ? 'es' : ''} seleccionado{selected.size > 1 ? 's' : ''}</p>
              <p className="text-slate-400 text-sm">Total: <span className="text-white font-bold">{fmt(totalSeleccionado)}</span></p>
              {!mismoCliente && <p className="text-red-400 text-xs mt-1">Los albaranes deben ser del mismo cliente</p>}
            </div>
            <div className="flex gap-2">
              <button onClick={() => setSelected(new Set())} className="px-4 py-2 text-sm bg-slate-700 text-slate-300 rounded-lg hover:bg-slate-600 transition-colors">
                Deseleccionar
              </button>
              <button onClick={crearFactura} disabled={working || !mismoCliente}
                className="px-4 py-2 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-40 font-medium">
                {working ? 'Creando...' : 'Crear factura agrupada'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filtro */}
      <div className="mb-4">
        <input type="text" placeholder="Filtrar por cliente..." value={filtroCliente} onChange={e => setFiltroCliente(e.target.value)}
          className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-xl px-4 py-2.5 text-white text-sm placeholder-slate-600 focus:outline-none focus:border-blue-500 transition-colors" />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : albaranes.length === 0 ? (
        <div className="text-center py-20">
          <p className="text-slate-500 text-lg">No hay albaranes pendientes de facturar</p>
        </div>
      ) : (
        <div className="space-y-4">
          {agrupados.map(({ cliente, albaranes: albsCliente }) => {
            const allSel = albsCliente.every(a => selected.has(a.id));
            const someSel = albsCliente.some(a => selected.has(a.id));
            return (
              <div key={cliente?.id || 'unknown'} className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800 bg-slate-900/80">
                  <button onClick={() => toggleCliente(albsCliente)}
                    className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                      allSel ? 'bg-blue-600 border-blue-600' : someSel ? 'border-blue-400 bg-blue-600/30' : 'border-slate-600 hover:border-slate-400'
                    }`}>
                    {(allSel || someSel) && <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                  </button>
                  <div className="flex-1">
                    <p className="text-white font-semibold text-sm">{cliente?.nombre || 'Sin cliente'}</p>
                    {cliente?.cifNif && <span className="text-slate-500 text-xs font-mono ml-2">{cliente.cifNif}</span>}
                  </div>
                  <span className="text-slate-500 text-xs">{albsCliente.length} albarán{albsCliente.length > 1 ? 'es' : ''}</span>
                </div>

                {albsCliente.map(alb => (
                  <div key={alb.id} onClick={() => toggle(alb.id)}
                    className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors ${
                      selected.has(alb.id) ? 'bg-blue-500/5' : 'hover:bg-slate-800/50'
                    } border-b border-slate-800/50 last:border-0`}>
                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                      selected.has(alb.id) ? 'bg-blue-600 border-blue-600' : 'border-slate-600'
                    }`}>
                      {selected.has(alb.id) && <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-white text-sm font-mono">{alb.numero}</p>
                      <p className="text-slate-500 text-xs">{fmtDate(alb.fecha)} · {alb.lineas?.length || 0} líneas</p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-white font-semibold text-sm">{fmt(Number(alb.total))}</p>
                      <p className="text-slate-500 text-xs">Base: {fmt(Number(alb.baseImponible))}</p>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
