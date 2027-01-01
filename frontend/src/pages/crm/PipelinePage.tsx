import { useState, useEffect, useCallback } from 'react';

const API = import.meta.env.VITE_API_URL || '/api';
const token = () => localStorage.getItem('token') || '';
const headers = () => ({ Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' });
const fmt = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 }).format(n);

interface Etapa { key: string; label: string; color: string; probabilidad: number; orden: number }
interface Oportunidad {
  id: string; titulo: string; importe: number; probabilidad: number; etapa: string;
  prioridad?: string; origen?: string; contactoNombre?: string; contactoEmail?: string; contactoTelefono?: string;
  observaciones?: string; fechaCierre?: string; responsableId?: string; clienteId?: string;
  cliente?: { id: string; nombre: string; email?: string };
  responsable?: { id: string; nombre: string };
  createdAt: string; updatedAt: string;
  _count?: { actividades: number; historial: number };
  ganada?: boolean; motivoPerdida?: string;
}

const PRIORIDADES: Record<string, { label: string; color: string }> = {
  URGENTE: { label: 'Urgente', color: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300' },
  ALTA: { label: 'Alta', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' },
  MEDIA: { label: 'Media', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  BAJA: { label: 'Baja', color: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300' }
};

export default function PipelinePage() {
  const [etapas, setEtapas] = useState<Etapa[]>([]);
  const [oportunidades, setOportunidades] = useState<Oportunidad[]>([]);
  const [dashboard, setDashboard] = useState<any>(null);
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const [clientes, setClientes] = useState<any[]>([]);
  const [modal, setModal] = useState(false);
  const [detalle, setDetalle] = useState<Oportunidad | null>(null);
  const [actividades, setActividades] = useState<any[]>([]);
  const [historial, setHistorial] = useState<any[]>([]);
  const [editando, setEditando] = useState<Oportunidad | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [filtroResponsable, setFiltroResponsable] = useState('');
  const [filtroPrioridad, setFiltroPrioridad] = useState('');
  const [modalPerder, setModalPerder] = useState<string | null>(null);
  const [motivoPerdida, setMotivoPerdida] = useState('');
  const [nuevaActividad, setNuevaActividad] = useState({ tipo: 'NOTA', titulo: '', descripcion: '' });

  const [form, setForm] = useState({
    titulo: '', clienteId: '', responsableId: '', importe: '', probabilidad: '',
    etapa: 'NUEVA', fechaCierre: '', observaciones: '', contactoNombre: '',
    contactoEmail: '', contactoTelefono: '', origen: '', prioridad: 'MEDIA'
  });

  const cargar = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (filtroResponsable) params.set('responsableId', filtroResponsable);
      if (filtroPrioridad) params.set('prioridad', filtroPrioridad);
      const [r1, r2, r3] = await Promise.all([
        fetch(`${API}/crm/pipeline/etapas`, { headers: headers() }),
        fetch(`${API}/crm/pipeline/oportunidades?${params}`, { headers: headers() }),
        fetch(`${API}/crm/pipeline/dashboard`, { headers: headers() })
      ]);
      setEtapas(await r1.json());
      setOportunidades(await r2.json());
      setDashboard(await r3.json());
    } catch (err) { console.error(err); }
  }, [filtroResponsable, filtroPrioridad]);

  const cargarAux = useCallback(async () => {
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${API}/mensajeria/usuarios`, { headers: headers() }),
        fetch(`${API}/clientes?limit=500`, { headers: headers() })
      ]);
      setUsuarios(await r1.json());
      const cData = await r2.json();
      setClientes(cData.clientes || cData || []);
    } catch (err) { console.error(err); }
  }, []);

  useEffect(() => { cargar(); cargarAux(); }, [cargar, cargarAux]);

  const cargarDetalle = async (op: Oportunidad) => {
    setDetalle(op);
    try {
      const [r1, r2] = await Promise.all([
        fetch(`${API}/crm/pipeline/oportunidades/${op.id}/actividades`, { headers: headers() }),
        fetch(`${API}/crm/pipeline/oportunidades/${op.id}/historial`, { headers: headers() })
      ]);
      setActividades(await r1.json());
      setHistorial(await r2.json());
    } catch (err) { console.error(err); }
  };

  const guardar = async () => {
    if (!form.titulo.trim()) return;
    try {
      const url = editando ? `${API}/crm/pipeline/oportunidades/${editando.id}` : `${API}/crm/pipeline/oportunidades`;
      await fetch(url, {
        method: editando ? 'PUT' : 'POST', headers: headers(),
        body: JSON.stringify({
          ...form,
          importe: parseFloat(form.importe) || 0,
          probabilidad: parseInt(form.probabilidad) || undefined,
          fechaCierre: form.fechaCierre || null,
          clienteId: form.clienteId || null,
          responsableId: form.responsableId || null
        })
      });
      cerrarModal();
      cargar();
    } catch (err) { console.error(err); }
  };

  const moverEtapa = async (opId: string, etapa: string) => {
    try {
      await fetch(`${API}/crm/pipeline/oportunidades/${opId}/mover`, {
        method: 'POST', headers: headers(), body: JSON.stringify({ etapa })
      });
      cargar();
    } catch (err) { console.error(err); }
  };

  const ganar = async (id: string) => {
    await fetch(`${API}/crm/pipeline/oportunidades/${id}/ganar`, { method: 'PUT', headers: headers() });
    cargar(); setDetalle(null);
  };

  const perder = async () => {
    if (!modalPerder) return;
    await fetch(`${API}/crm/pipeline/oportunidades/${modalPerder}/perder`, {
      method: 'PUT', headers: headers(), body: JSON.stringify({ motivoPerdida })
    });
    setModalPerder(null); setMotivoPerdida(''); cargar(); setDetalle(null);
  };

  const eliminar = async (id: string) => {
    await fetch(`${API}/crm/pipeline/oportunidades/${id}`, { method: 'DELETE', headers: headers() });
    cargar(); setDetalle(null);
  };

  const agregarActividad = async () => {
    if (!detalle || !nuevaActividad.titulo.trim()) return;
    await fetch(`${API}/crm/pipeline/oportunidades/${detalle.id}/actividades`, {
      method: 'POST', headers: headers(), body: JSON.stringify(nuevaActividad)
    });
    setNuevaActividad({ tipo: 'NOTA', titulo: '', descripcion: '' });
    cargarDetalle(detalle);
  };

  const abrirEdicion = (op: Oportunidad) => {
    setEditando(op);
    setForm({
      titulo: op.titulo, clienteId: op.clienteId || '', responsableId: op.responsableId || '',
      importe: String(op.importe || ''), probabilidad: String(op.probabilidad || ''),
      etapa: op.etapa, fechaCierre: op.fechaCierre?.substring(0, 10) || '',
      observaciones: op.observaciones || '', contactoNombre: op.contactoNombre || '',
      contactoEmail: op.contactoEmail || '', contactoTelefono: op.contactoTelefono || '',
      origen: op.origen || '', prioridad: op.prioridad || 'MEDIA'
    });
    setModal(true);
  };

  const cerrarModal = () => {
    setModal(false); setEditando(null);
    setForm({ titulo: '', clienteId: '', responsableId: '', importe: '', probabilidad: '', etapa: 'NUEVA', fechaCierre: '', observaciones: '', contactoNombre: '', contactoEmail: '', contactoTelefono: '', origen: '', prioridad: 'MEDIA' });
  };

  const diasEnEtapa = (op: Oportunidad) => Math.floor((Date.now() - new Date(op.updatedAt).getTime()) / 86400000);

  const etapasAbiertas = etapas.filter(e => !['CERRADA_GANADA', 'CERRADA_PERDIDA'].includes(e.key));

  return (
    <div className="p-4 bg-gray-50 dark:bg-gray-900 min-h-screen">
      {/* Stats */}
      {dashboard && (
        <div className="grid grid-cols-5 gap-3 mb-4">
          {[
            { label: 'Pipeline Total', value: fmt(dashboard.valorAbiertas), sub: `${dashboard.totalAbiertas} deals` },
            { label: 'Forecast Ponderado', value: fmt(dashboard.forecastPonderado), sub: 'por probabilidad' },
            { label: 'Tasa Conversión', value: `${dashboard.tasaConversion}%`, sub: `${dashboard.totalGanadas} ganadas` },
            { label: 'Ticket Medio', value: fmt(dashboard.ticketMedio), sub: 'deals cerrados' },
            { label: 'Valor Ganado', value: fmt(dashboard.valorGanado), sub: `${dashboard.totalPerdidas} perdidas` }
          ].map((kpi, i) => (
            <div key={i} className="bg-white dark:bg-gray-800 rounded-lg p-3 shadow-sm border dark:border-gray-700">
              <p className="text-xs text-gray-500 uppercase">{kpi.label}</p>
              <p className="text-lg font-bold text-gray-900 dark:text-white">{kpi.value}</p>
              <p className="text-xs text-gray-400">{kpi.sub}</p>
            </div>
          ))}
        </div>
      )}

      {/* Toolbar */}
      <div className="flex items-center gap-3 mb-4">
        <button onClick={() => { cerrarModal(); setModal(true); }} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">+ Nueva Oportunidad</button>
        <select value={filtroResponsable} onChange={e => setFiltroResponsable(e.target.value)}
          className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:border-gray-600">
          <option value="">Todos los responsables</option>
          {usuarios.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
        </select>
        <select value={filtroPrioridad} onChange={e => setFiltroPrioridad(e.target.value)}
          className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 dark:border-gray-600">
          <option value="">Todas las prioridades</option>
          {Object.entries(PRIORIDADES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
      </div>

      {/* Kanban Board */}
      <div className="flex gap-3 overflow-x-auto pb-4" style={{ minHeight: '60vh' }}>
        {etapasAbiertas.map(etapa => {
          const ops = oportunidades.filter(o => o.etapa === etapa.key);
          const totalValor = ops.reduce((s, o) => s + (o.importe || 0), 0);
          return (
            <div key={etapa.key} className="flex-shrink-0 w-72 bg-gray-100 dark:bg-gray-800 rounded-xl flex flex-col"
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); if (dragging) moverEtapa(dragging, etapa.key); setDragging(null); }}>
              <div className="p-3 rounded-t-xl" style={{ borderTop: `3px solid ${etapa.color}` }}>
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-sm text-gray-700 dark:text-gray-300">{etapa.label}</h3>
                  <span className="text-xs bg-white dark:bg-gray-700 rounded-full px-2 py-0.5 text-gray-500">{ops.length}</span>
                </div>
                <p className="text-xs text-gray-400 mt-0.5">{fmt(totalValor)} | {etapa.probabilidad}%</p>
              </div>
              <div className="flex-1 p-2 space-y-2 overflow-y-auto">
                {ops.map(op => (
                  <div key={op.id} draggable onDragStart={() => setDragging(op.id)} onDragEnd={() => setDragging(null)}
                    onClick={() => cargarDetalle(op)}
                    className="bg-white dark:bg-gray-900 rounded-lg p-3 shadow-sm border dark:border-gray-700 cursor-pointer hover:shadow-md transition-shadow">
                    <div className="flex items-start justify-between mb-1">
                      <p className="font-medium text-sm text-gray-900 dark:text-white leading-tight">{op.titulo}</p>
                    </div>
                    {op.cliente && <p className="text-xs text-gray-500 mb-1">{op.cliente.nombre}</p>}
                    <p className="text-sm font-bold text-gray-900 dark:text-white">{fmt(op.importe || 0)}</p>
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {op.prioridad && (
                        <span className={`text-[10px] px-1.5 py-0.5 rounded ${PRIORIDADES[op.prioridad]?.color || ''}`}>
                          {PRIORIDADES[op.prioridad]?.label || op.prioridad}
                        </span>
                      )}
                      <span className="text-[10px] text-gray-400">{diasEnEtapa(op)}d</span>
                      {op.responsable && (
                        <span className="text-[10px] text-gray-400 ml-auto">{op.responsable.nombre?.split(' ')[0]}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {/* Cerradas */}
        {['CERRADA_GANADA', 'CERRADA_PERDIDA'].map(key => {
          const etapa = etapas.find(e => e.key === key);
          if (!etapa) return null;
          const ops = oportunidades.filter(o => o.etapa === key).slice(0, 5);
          return (
            <div key={key} className="flex-shrink-0 w-56 bg-gray-100 dark:bg-gray-800 rounded-xl opacity-75"
              onDragOver={e => e.preventDefault()}
              onDrop={e => { e.preventDefault(); if (dragging) { key === 'CERRADA_GANADA' ? ganar(dragging) : (setModalPerder(dragging), setDragging(null)); } }}>
              <div className="p-3" style={{ borderTop: `3px solid ${etapa.color}` }}>
                <h3 className="font-semibold text-sm" style={{ color: etapa.color }}>{etapa.label}</h3>
              </div>
              <div className="p-2 space-y-1">
                {ops.map(op => (
                  <div key={op.id} className="bg-white dark:bg-gray-900 rounded p-2 text-xs border dark:border-gray-700">
                    <p className="font-medium text-gray-700 dark:text-gray-300">{op.titulo}</p>
                    <p className="text-gray-400">{fmt(op.importe)}</p>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Detail Sidebar */}
      {detalle && (
        <div className="fixed inset-0 z-40 flex justify-end" onClick={() => setDetalle(null)}>
          <div className="bg-black/30 absolute inset-0" />
          <div className="relative bg-white dark:bg-gray-800 w-[450px] h-full shadow-xl overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="p-4 border-b dark:border-gray-700 flex items-center justify-between">
              <h3 className="font-bold text-gray-900 dark:text-white">{detalle.titulo}</h3>
              <button onClick={() => setDetalle(null)} className="text-gray-400 hover:text-gray-600 text-lg">×</button>
            </div>
            <div className="p-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div><p className="text-xs text-gray-500">Valor</p><p className="font-bold text-lg">{fmt(detalle.importe || 0)}</p></div>
                <div><p className="text-xs text-gray-500">Probabilidad</p><p className="font-bold text-lg">{detalle.probabilidad}%</p></div>
                <div><p className="text-xs text-gray-500">Etapa</p><p className="text-sm font-medium">{etapas.find(e => e.key === detalle.etapa)?.label || detalle.etapa}</p></div>
                <div><p className="text-xs text-gray-500">Prioridad</p><p className="text-sm">{PRIORIDADES[detalle.prioridad || '']?.label || detalle.prioridad}</p></div>
                {detalle.cliente && <div><p className="text-xs text-gray-500">Cliente</p><p className="text-sm">{detalle.cliente.nombre}</p></div>}
                {detalle.responsable && <div><p className="text-xs text-gray-500">Responsable</p><p className="text-sm">{detalle.responsable.nombre}</p></div>}
                {detalle.contactoNombre && <div><p className="text-xs text-gray-500">Contacto</p><p className="text-sm">{detalle.contactoNombre}</p></div>}
                {detalle.origen && <div><p className="text-xs text-gray-500">Origen</p><p className="text-sm">{detalle.origen}</p></div>}
              </div>
              {detalle.observaciones && <div><p className="text-xs text-gray-500 mb-1">Observaciones</p><p className="text-sm bg-gray-50 dark:bg-gray-700 p-2 rounded">{detalle.observaciones}</p></div>}

              <div className="flex gap-2">
                <button onClick={() => abrirEdicion(detalle)} className="flex-1 px-3 py-1.5 border rounded text-sm hover:bg-gray-50 dark:hover:bg-gray-700">Editar</button>
                {!detalle.ganada && detalle.etapa !== 'CERRADA_GANADA' && detalle.etapa !== 'CERRADA_PERDIDA' && (
                  <>
                    <button onClick={() => ganar(detalle.id)} className="px-3 py-1.5 bg-green-600 text-white rounded text-sm hover:bg-green-700">Ganar</button>
                    <button onClick={() => { setModalPerder(detalle.id); }} className="px-3 py-1.5 bg-red-600 text-white rounded text-sm hover:bg-red-700">Perder</button>
                  </>
                )}
                <button onClick={() => eliminar(detalle.id)} className="px-3 py-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded text-sm">Eliminar</button>
              </div>

              {/* Actividades */}
              <div>
                <h4 className="font-semibold text-sm mb-2 text-gray-700 dark:text-gray-300">Actividades ({actividades.length})</h4>
                <div className="space-y-2 mb-3 max-h-40 overflow-y-auto">
                  {actividades.map(a => (
                    <div key={a.id} className="flex gap-2 text-xs border-l-2 border-blue-400 pl-2">
                      <span className="font-medium text-gray-600 dark:text-gray-400">{a.tipo}</span>
                      <span className="text-gray-500">{a.titulo}</span>
                      <span className="text-gray-400 ml-auto">{new Date(a.fecha).toLocaleDateString('es-ES')}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2">
                  <select value={nuevaActividad.tipo} onChange={e => setNuevaActividad(p => ({ ...p, tipo: e.target.value }))}
                    className="border rounded px-2 py-1 text-xs bg-white dark:bg-gray-700 dark:border-gray-600">
                    {['NOTA', 'LLAMADA', 'EMAIL', 'REUNION', 'TAREA', 'SEGUIMIENTO'].map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <input value={nuevaActividad.titulo} onChange={e => setNuevaActividad(p => ({ ...p, titulo: e.target.value }))}
                    placeholder="Descripción..." className="flex-1 border rounded px-2 py-1 text-xs bg-white dark:bg-gray-700 dark:border-gray-600" />
                  <button onClick={agregarActividad} disabled={!nuevaActividad.titulo.trim()}
                    className="px-2 py-1 bg-blue-600 text-white rounded text-xs hover:bg-blue-700 disabled:opacity-50">+</button>
                </div>
              </div>

              {/* Historial */}
              {historial.length > 0 && (
                <div>
                  <h4 className="font-semibold text-sm mb-2 text-gray-700 dark:text-gray-300">Historial</h4>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {historial.map(h => (
                      <div key={h.id} className="text-xs text-gray-500 flex gap-2">
                        <span className="text-gray-400">{new Date(h.createdAt).toLocaleDateString('es-ES')}</span>
                        <span>{h.etapaAnterior || '—'} → {h.etapaNueva}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Nueva/Editar */}
      {modal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">{editando ? 'Editar Oportunidad' : 'Nueva Oportunidad'}</h3>
            <div className="space-y-3">
              <input value={form.titulo} onChange={e => setForm(f => ({ ...f, titulo: e.target.value }))} placeholder="Título *"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <div className="grid grid-cols-2 gap-3">
                <select value={form.clienteId} onChange={e => setForm(f => ({ ...f, clienteId: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  <option value="">Sin cliente</option>
                  {clientes.map((c: any) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
                </select>
                <select value={form.responsableId} onChange={e => setForm(f => ({ ...f, responsableId: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  <option value="">Asignarme a mí</option>
                  {usuarios.map(u => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                </select>
                <input type="number" value={form.importe} onChange={e => setForm(f => ({ ...f, importe: e.target.value }))} placeholder="Importe (EUR)"
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
                <select value={form.prioridad} onChange={e => setForm(f => ({ ...f, prioridad: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  {Object.entries(PRIORIDADES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <select value={form.etapa} onChange={e => setForm(f => ({ ...f, etapa: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  {etapas.filter(e => !['CERRADA_GANADA', 'CERRADA_PERDIDA'].includes(e.key)).map(e => <option key={e.key} value={e.key}>{e.label}</option>)}
                </select>
                <select value={form.origen} onChange={e => setForm(f => ({ ...f, origen: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600">
                  <option value="">Origen</option>
                  {['WEB', 'REFERIDO', 'LLAMADA', 'EMAIL', 'FERIA', 'REDES_SOCIALES'].map(o => <option key={o} value={o}>{o}</option>)}
                </select>
                <input type="date" value={form.fechaCierre} onChange={e => setForm(f => ({ ...f, fechaCierre: e.target.value }))}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
                <input type="number" value={form.probabilidad} onChange={e => setForm(f => ({ ...f, probabilidad: e.target.value }))}
                  placeholder="Probabilidad %" min={0} max={100}
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              </div>
              <input value={form.contactoNombre} onChange={e => setForm(f => ({ ...f, contactoNombre: e.target.value }))} placeholder="Nombre contacto"
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              <div className="grid grid-cols-2 gap-3">
                <input value={form.contactoEmail} onChange={e => setForm(f => ({ ...f, contactoEmail: e.target.value }))} placeholder="Email contacto"
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
                <input value={form.contactoTelefono} onChange={e => setForm(f => ({ ...f, contactoTelefono: e.target.value }))} placeholder="Teléfono contacto"
                  className="border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
              </div>
              <textarea value={form.observaciones} onChange={e => setForm(f => ({ ...f, observaciones: e.target.value }))} placeholder="Observaciones" rows={2}
                className="w-full border rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-700 dark:border-gray-600" />
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={cerrarModal} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={guardar} disabled={!form.titulo.trim()} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50">
                {editando ? 'Guardar' : 'Crear'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Perder */}
      {modalPerder && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-sm p-6">
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Marcar como Perdida</h3>
            <textarea value={motivoPerdida} onChange={e => setMotivoPerdida(e.target.value)} placeholder="Motivo de pérdida..." rows={3}
              className="w-full border rounded-lg px-3 py-2 text-sm mb-4 bg-white dark:bg-gray-700 dark:border-gray-600" />
            <div className="flex justify-end gap-3">
              <button onClick={() => { setModalPerder(null); setMotivoPerdida(''); }} className="px-4 py-2 border rounded-lg text-sm">Cancelar</button>
              <button onClick={perder} className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700">Confirmar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
