import { useEffect, useRef, useState } from 'react';
import { apiFetch, API, authHeaders } from '../services/apiFetch';

interface ClienteMapa {
  clienteId: string;
  nombre: string;
  ciudad: string;
  provincia: string;
  lat: number;
  lng: number;
  totalFacturas: number;
  numFacturas: number;
  ultimaCompra: string | null;
}

interface EstadisticaProvincia {
  provincia: string;
  numClientes: number;
  totalVentas: number;
  ticketMedio: number;
}

export default function MapaClientesPage() {
  const mapRef = useRef<HTMLDivElement>(null);
  const leafletMapRef = useRef<any>(null);
  const [clientes, setClientes] = useState<ClienteMapa[]>([]);
  const [provincias, setProvincias] = useState<EstadisticaProvincia[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('accessToken');
    Promise.all([
      apiFetch('/api/mapa/clientes', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json()),
      apiFetch('/api/mapa/estadisticas-provincia', { headers: { Authorization: `Bearer ${token}` } }).then(r => r.json())
    ])
    .then(([clientesData, provinciasData]) => {
      setClientes(Array.isArray(clientesData) ? clientesData : []);
      setProvincias(Array.isArray(provinciasData) ? provinciasData : []);
    })
    .catch(e => setError(e.message))
    .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (loading || !mapRef.current || clientes.length === 0) return;
    if (leafletMapRef.current) {
      leafletMapRef.current.remove();
      leafletMapRef.current = null;
    }

    const linkEl = document.createElement('link');
    linkEl.rel = 'stylesheet';
    linkEl.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(linkEl);

    const script = document.createElement('script');
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.onload = () => {
      const L = (window as any).L;
      if (!mapRef.current || !L) return;

      const map = L.map(mapRef.current).setView([40.4168, -3.0], 6);
      leafletMapRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: 'OpenStreetMap',
        maxZoom: 18
      }).addTo(map);

      clientes.forEach(cliente => {
        if (!cliente.lat || !cliente.lng) return;
        const color = cliente.totalFacturas > 10000 ? '#16a34a'
          : cliente.totalFacturas > 1000 ? '#2563eb' : '#f59e0b';
        const radius = Math.min(20, Math.max(6, Math.log10(cliente.totalFacturas + 1) * 5));

        const marker = L.circleMarker([cliente.lat, cliente.lng], {
          radius, fillColor: color, color: 'white', weight: 2, opacity: 1, fillOpacity: 0.85
        }).addTo(map);

        const fmt = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(cliente.totalFacturas);
        marker.bindPopup(`
          <div style="font-family:Arial,sans-serif;min-width:200px">
            <div style="font-weight:700;font-size:14px;margin-bottom:4px;color:#1e3a5f">${cliente.nombre}</div>
            <div style="color:#64748b;font-size:12px;margin-bottom:8px">${cliente.ciudad || ''} ${cliente.provincia ? '(' + cliente.provincia + ')' : ''}</div>
            <div style="display:flex;gap:12px;font-size:12px">
              <div><span style="color:#64748b">Facturas:</span> <strong>${cliente.numFacturas}</strong></div>
              <div><span style="color:#64748b">Total:</span> <strong>${fmt}</strong></div>
            </div>
            ${cliente.ultimaCompra ? '<div style="color:#64748b;font-size:11px;margin-top:6px">Ultima compra: ' + new Date(cliente.ultimaCompra).toLocaleDateString('es-ES') + '</div>' : ''}
            <div style="margin-top:8px"><a href="/clientes/${cliente.clienteId}" style="color:#2563eb;font-size:12px;text-decoration:none">Ver ficha</a></div>
          </div>
        `);
      });
    };
    document.head.appendChild(script);

    return () => {
      if (leafletMapRef.current) {
        leafletMapRef.current.remove();
        leafletMapRef.current = null;
      }
    };
  }, [loading, clientes]);

  const maxVentas = provincias[0]?.totalVentas || 1;
  const fmtEur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);

  return (
    <div className="flex h-full" style={{ minHeight: '600px' }}>
      <div className="w-72 flex-shrink-0 bg-slate-900 border-r border-slate-700 overflow-y-auto p-4">
        <h2 className="text-white font-bold text-lg mb-4">Mapa de Clientes</h2>
        <div className="grid grid-cols-2 gap-2 mb-4">
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-blue-400">{clientes.length}</div>
            <div className="text-xs text-slate-400">En mapa</div>
          </div>
          <div className="bg-slate-800 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold text-green-400">{provincias.length}</div>
            <div className="text-xs text-slate-400">Provincias</div>
          </div>
        </div>
        <div className="bg-slate-800 rounded-lg p-3 mb-4">
          <div className="text-xs text-slate-400 font-semibold mb-2 uppercase tracking-wide">Leyenda</div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-3 h-3 rounded-full bg-green-500 flex-shrink-0"></div><span>{">"} 10.000</span></div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-3 h-3 rounded-full bg-blue-500 flex-shrink-0"></div><span>1.000 - 10.000</span></div>
            <div className="flex items-center gap-2 text-xs text-slate-300"><div className="w-3 h-3 rounded-full bg-yellow-500 flex-shrink-0"></div><span>{"<"} 1.000</span></div>
          </div>
        </div>
        <div className="text-xs text-slate-400 font-semibold mb-2 uppercase tracking-wide">Por provincia</div>
        <div className="space-y-2">
          {provincias.slice(0, 15).map((p, i) => (
            <div key={p.provincia}>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300 truncate">{i + 1}. {p.provincia}</span>
                <span className="text-slate-400 ml-2 flex-shrink-0">{fmtEur(p.totalVentas)}</span>
              </div>
              <div className="w-full bg-slate-700 rounded-full h-1.5">
                <div className="bg-blue-500 h-1.5 rounded-full" style={{ width: `${Math.min(100, (p.totalVentas / maxVentas) * 100)}%` }} />
              </div>
            </div>
          ))}
          {provincias.length === 0 && !loading && (
            <div className="text-slate-500 text-xs">Sin datos</div>
          )}
        </div>
      </div>
      <div className="flex-1 relative">
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900 z-10">
            <div className="text-white text-center">
              <div className="text-lg font-semibold">Cargando mapa...</div>
              <div className="text-slate-400 text-sm mt-1">Obteniendo ubicaciones de clientes</div>
            </div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900 z-10">
            <div className="text-red-400 text-center">Error: {error}</div>
          </div>
        )}
        {!loading && clientes.length === 0 && !error && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-900 z-10">
            <div className="text-slate-400 text-center">
              <div className="text-lg">Sin clientes con ubicacion</div>
              <div className="text-sm mt-1">Anade ciudad o provincia a tus clientes para verlos en el mapa</div>
            </div>
          </div>
        )}
        <div ref={mapRef} style={{ width: '100%', height: '100%', minHeight: '600px' }} />
      </div>
    </div>
  );
}
