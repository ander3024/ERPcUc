import { useState, useEffect } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { apiFetch, API, authHeaders } from '../../services/apiFetch';


interface Acceso {
  id: string;
  email: string;
  activo: boolean;
  ultimoAcceso: string | null;
  proveedor: { id: string; nombre: string; cifNif: string };
  createdAt: string;
}

export default function PortalProveedoresAdminPage() {
  const { token } = useAuth();
  const [accesos, setAccesos] = useState<Acceso[]>([]);
  const [proveedores, setProveedores] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ proveedorId: '', email: '', password: '' });
  const [error, setError] = useState('');

  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };

  const cargar = async () => {
    setLoading(true);
    try {
      const [acc, prov] = await Promise.all([
        apiFetch(`${API}/portal-proveedor/accesos`, { headers }).then(r => r.json()),
        apiFetch(`${API}/compras/proveedores?limit=500`, { headers }).then(r => r.json()),
      ]);
      setAccesos(Array.isArray(acc) ? acc : []);
      const provList = Array.isArray(prov) ? prov : (prov?.data || []);
      setProveedores(provList);
    } catch { /* ignore */ }
    setLoading(false);
  };

  useEffect(() => { cargar(); }, []);

  const crearAcceso = async () => {
    setError('');
    try {
      const r = await apiFetch(`${API}/portal-proveedor/crear-acceso`, {
        method: 'POST', headers, body: JSON.stringify(form),
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error);
      setShowModal(false);
      setForm({ proveedorId: '', email: '', password: '' });
      cargar();
    } catch (err: any) { setError(err.message); }
  };

  const toggleActivo = async (id: string) => {
    await apiFetch(`${API}/portal-proveedor/accesos/${id}/toggle`, { method: 'PATCH', headers });
    cargar();
  };

  const eliminar = async (id: string) => {
    if (!confirm('¿Eliminar este acceso al portal?')) return;
    await apiFetch(`${API}/portal-proveedor/accesos/${id}`, { method: 'DELETE', headers });
    cargar();
  };

  const proveedoresConAcceso = new Set(accesos.map(a => a.proveedor.id));
  const proveedoresSinAcceso = proveedores.filter(p => !proveedoresConAcceso.has(p.id));
  const fmtDate = (d: string | null) => d ? new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Nunca';

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Portal de Proveedores</h1>
          <p className="text-sm text-gray-500 mt-1">Gestión de accesos al portal de proveedores</p>
        </div>
        <div className="flex gap-3">
          <a href="/portal-proveedor" target="_blank" rel="noopener noreferrer"
            className="px-4 py-2 border rounded-lg text-sm hover:bg-gray-50 dark:hover:bg-gray-700 dark:border-gray-600">
            Ver Portal
          </a>
          <button onClick={() => setShowModal(true)}
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-700">
            + Nuevo Acceso
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
          <p className="text-sm text-gray-500">Total Accesos</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">{accesos.length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
          <p className="text-sm text-gray-500">Activos</p>
          <p className="text-2xl font-bold text-green-600">{accesos.filter(a => a.activo).length}</p>
        </div>
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow">
          <p className="text-sm text-gray-500">Proveedores Sin Acceso</p>
          <p className="text-2xl font-bold text-amber-600">{proveedoresSinAcceso.length}</p>
        </div>
      </div>

      {loading ? (
        <p className="text-center text-gray-500 py-8">Cargando...</p>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-xl shadow overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-900">
                <th className="py-3 px-4 text-left font-medium text-gray-500">Proveedor</th>
                <th className="py-3 px-4 text-left font-medium text-gray-500">CIF/NIF</th>
                <th className="py-3 px-4 text-left font-medium text-gray-500">Email</th>
                <th className="py-3 px-4 text-left font-medium text-gray-500">Último Acceso</th>
                <th className="py-3 px-4 text-center font-medium text-gray-500">Estado</th>
                <th className="py-3 px-4 text-right font-medium text-gray-500">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {accesos.map(a => (
                <tr key={a.id} className="border-t dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50">
                  <td className="py-3 px-4 font-medium text-gray-900 dark:text-white">{a.proveedor.nombre}</td>
                  <td className="py-3 px-4 text-gray-600 dark:text-gray-300">{a.proveedor.cifNif}</td>
                  <td className="py-3 px-4 text-gray-600 dark:text-gray-300">{a.email}</td>
                  <td className="py-3 px-4 text-gray-500">{fmtDate(a.ultimoAcceso)}</td>
                  <td className="py-3 px-4 text-center">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${a.activo ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}>
                      {a.activo ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-2">
                    <button onClick={() => toggleActivo(a.id)} className="text-xs text-blue-600 hover:underline">
                      {a.activo ? 'Desactivar' : 'Activar'}
                    </button>
                    <button onClick={() => eliminar(a.id)} className="text-xs text-red-600 hover:underline">Eliminar</button>
                  </td>
                </tr>
              ))}
              {accesos.length === 0 && (
                <tr><td colSpan={6} className="py-8 text-center text-gray-500">Sin accesos creados</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setShowModal(false)}>
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-4">Crear Acceso al Portal</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Proveedor</label>
                <select value={form.proveedorId} onChange={e => {
                  const prov = proveedores.find(p => p.id === e.target.value);
                  setForm({ ...form, proveedorId: e.target.value, email: prov?.email || '' });
                }} className="w-full px-3 py-2 border rounded-lg bg-white dark:bg-gray-700 dark:border-gray-600">
                  <option value="">Seleccionar proveedor...</option>
                  {proveedoresSinAcceso.map(p => (
                    <option key={p.id} value={p.id}>{p.nombre} ({p.cifNif})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Email de acceso</label>
                <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600" placeholder="email@proveedor.com" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Contraseña</label>
                <input type="text" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg dark:bg-gray-700 dark:border-gray-600" placeholder="Contraseña inicial" />
              </div>
              {error && <p className="text-sm text-red-500 bg-red-50 dark:bg-red-900/20 rounded-lg p-2">{error}</p>}
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowModal(false)} className="flex-1 py-2 border rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700">Cancelar</button>
                <button onClick={crearAcceso} disabled={!form.proveedorId || !form.email || !form.password}
                  className="flex-1 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50">Crear Acceso</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
