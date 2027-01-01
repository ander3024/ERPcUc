import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, X, Users, Package, FileText, FileBarChart,
  ShoppingCart, Truck, Clock, ChevronRight, ArrowUp,
  ArrowDown, CornerDownLeft, Plus, Building2, Receipt,
  FolderKanban, Zap,
} from 'lucide-react';
import { api } from '../../services/api';

interface ResultItem {
  tipo: string;
  id: string;
  titulo: string;
  subtitulo: string;
  url: string;
  icono: string;
}

interface BusquedaResponse {
  resultados: ResultItem[];
  acciones: { label: string; url: string; icono: string }[];
  total: number;
  tiempo: number;
}

interface QuickAction {
  label: string;
  path: string;
  icon: typeof FileText;
}

const CATEGORY_CONFIG: Record<string, { label: string; icon: typeof Users; color: string; badgeBg: string; badgeText: string }> = {
  cliente: { label: 'Clientes', icon: Users, color: 'text-blue-400', badgeBg: 'bg-blue-500/15', badgeText: 'text-blue-400' },
  articulo: { label: 'Articulos', icon: Package, color: 'text-orange-400', badgeBg: 'bg-orange-500/15', badgeText: 'text-orange-400' },
  factura: { label: 'Facturas', icon: FileText, color: 'text-green-400', badgeBg: 'bg-green-500/15', badgeText: 'text-green-400' },
  presupuesto: { label: 'Presupuestos', icon: FileBarChart, color: 'text-purple-400', badgeBg: 'bg-purple-500/15', badgeText: 'text-purple-400' },
  pedido: { label: 'Pedidos', icon: ShoppingCart, color: 'text-cyan-400', badgeBg: 'bg-cyan-500/15', badgeText: 'text-cyan-400' },
  albaran: { label: 'Albaranes', icon: Truck, color: 'text-teal-400', badgeBg: 'bg-teal-500/15', badgeText: 'text-teal-400' },
  proveedor: { label: 'Proveedores', icon: Building2, color: 'text-rose-400', badgeBg: 'bg-rose-500/15', badgeText: 'text-rose-400' },
  factura_compra: { label: 'Facturas compra', icon: Receipt, color: 'text-amber-400', badgeBg: 'bg-amber-500/15', badgeText: 'text-amber-400' },
  proyecto: { label: 'Proyectos', icon: FolderKanban, color: 'text-yellow-400', badgeBg: 'bg-yellow-500/15', badgeText: 'text-yellow-400' },
};

const CATEGORY_ORDER = ['cliente', 'articulo', 'factura', 'presupuesto', 'pedido', 'albaran', 'proveedor', 'factura_compra', 'proyecto'];

const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Nueva factura', path: '/ventas/nuevo/factura', icon: FileText },
  { label: 'Nuevo cliente', path: '/clientes', icon: Users },
  { label: 'Nuevo articulo', path: '/almacen', icon: Package },
  { label: 'Nuevo presupuesto', path: '/ventas/nuevo/presupuesto', icon: FileBarChart },
  { label: 'Nuevo pedido', path: '/ventas/nuevo/pedido', icon: ShoppingCart },
];

const RECENT_SEARCHES_KEY = 'nexo_cmd_recent_searches';
const MAX_RECENT = 8;

function getRecentSearches(): string[] {
  try { return JSON.parse(localStorage.getItem(RECENT_SEARCHES_KEY) || '[]'); } catch { return []; }
}

function saveRecentSearch(term: string) {
  try {
    const recent = getRecentSearches();
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify([term, ...recent.filter(r => r !== term)].slice(0, MAX_RECENT)));
  } catch {}
}

function HighlightText({ text, query }: { text: string; query: string }) {
  if (!query || query.length < 2) return <>{text}</>;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <span className="text-blue-400 font-semibold">{text.slice(idx, idx + query.length)}</span>
      {text.slice(idx + query.length)}
    </>
  );
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export default function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<ResultItem[]>([]);
  const [actions, setActions] = useState<BusquedaResponse['acciones']>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [searchTime, setSearchTime] = useState(0);
  const [totalResults, setTotalResults] = useState(0);

  const grouped = useMemo(() => {
    const map: Record<string, ResultItem[]> = {};
    results.forEach(r => {
      if (!map[r.tipo]) map[r.tipo] = [];
      map[r.tipo].push(r);
    });
    return map;
  }, [results]);

  const flatItems = useMemo(() => {
    const items: { link: string; label: string }[] = [];
    if (query.length >= 2 && results.length > 0) {
      for (const cat of CATEGORY_ORDER) {
        (grouped[cat] || []).forEach(r => items.push({ link: r.url, label: r.titulo }));
      }
    } else if (query.length < 2) {
      QUICK_ACTIONS.forEach(a => items.push({ link: a.path, label: a.label }));
    }
    return items;
  }, [query, results, grouped]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setResults([]);
      setActions([]);
      setSelectedIndex(0);
      setTotalResults(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.length < 2) {
      setResults([]);
      setActions([]);
      setLoading(false);
      setSelectedIndex(0);
      setTotalResults(0);
      return;
    }
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const { data } = await api.get<BusquedaResponse>(`/busqueda?q=${encodeURIComponent(query)}`);
        setResults(data.resultados || []);
        setActions(data.acciones || []);
        setTotalResults(data.total || 0);
        setSearchTime(data.tiempo || 0);
        setSelectedIndex(0);
      } catch {
        setResults([]);
        setActions([]);
      } finally {
        setLoading(false);
      }
    }, 250);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  useEffect(() => {
    if (selectedIndex >= flatItems.length) setSelectedIndex(Math.max(0, flatItems.length - 1));
  }, [flatItems.length, selectedIndex]);

  useEffect(() => {
    if (!listRef.current) return;
    const el = listRef.current.querySelector('[data-active="true"]');
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const handleNavigate = useCallback((link: string) => {
    if (query.length >= 2) saveRecentSearch(query);
    navigate(link);
    onClose();
  }, [navigate, onClose, query]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
    if (e.key === 'ArrowDown') { e.preventDefault(); setSelectedIndex(p => (p + 1) % Math.max(flatItems.length, 1)); return; }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSelectedIndex(p => (p - 1 + flatItems.length) % Math.max(flatItems.length, 1)); return; }
    if (e.key === 'Enter') { e.preventDefault(); if (flatItems[selectedIndex]) handleNavigate(flatItems[selectedIndex].link); return; }
  }, [flatItems, selectedIndex, handleNavigate, onClose]);

  if (!open) return null;

  const recentSearches = getRecentSearches();
  const hasResults = results.length > 0;
  const noResults = query.length >= 2 && !loading && results.length === 0;
  let itemCounter = 0;

  return (
    <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[12vh]">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-2xl mx-4 bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-800">
          <Search size={18} className="text-slate-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar clientes, facturas, articulos, proveedores..."
            className="flex-1 bg-transparent text-sm text-slate-200 placeholder-slate-600 outline-none"
            autoComplete="off"
            spellCheck={false}
          />
          {loading && <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin shrink-0" />}
          {query.length > 0 && !loading && (
            <button onClick={() => setQuery('')} className="p-1 text-slate-600 hover:text-slate-400 rounded transition-colors">
              <X size={14} />
            </button>
          )}
          <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] text-slate-500 bg-slate-800 rounded border border-slate-700">ESC</kbd>
        </div>

        <div ref={listRef} className="max-h-[60vh] overflow-y-auto">
          {query.length < 2 && (
            <div className="py-2">
              <div className="px-4 py-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Acciones rapidas</div>
              {QUICK_ACTIONS.map((action, i) => {
                const Icon = action.icon;
                const isActive = i === selectedIndex;
                return (
                  <button key={action.path} data-active={isActive} onClick={() => handleNavigate(action.path)}
                    onMouseEnter={() => setSelectedIndex(i)}
                    className={`w-full text-left px-4 py-2.5 transition-colors flex items-center gap-3 ${isActive ? 'bg-slate-800' : 'hover:bg-slate-800/50'}`}>
                    <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                      <Plus size={14} className="text-blue-400" />
                    </div>
                    <span className="text-sm text-slate-300 flex-1">{action.label}</span>
                    <Icon size={14} className="text-slate-600 shrink-0" />
                  </button>
                );
              })}
              {recentSearches.length > 0 && (
                <>
                  <div className="px-4 py-2 mt-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Busquedas recientes</div>
                  {recentSearches.slice(0, 5).map((term, i) => (
                    <button key={`recent-${i}`} onClick={() => setQuery(term)}
                      className="w-full text-left px-4 py-2 hover:bg-slate-800/50 transition-colors flex items-center gap-3">
                      <Clock size={14} className="text-slate-600 shrink-0" />
                      <span className="text-sm text-slate-400">{term}</span>
                    </button>
                  ))}
                </>
              )}
            </div>
          )}

          {noResults && (
            <div className="flex flex-col items-center py-14 text-slate-500">
              <Search size={28} className="mb-3 opacity-40" />
              <span className="text-sm">Sin resultados para "{query}"</span>
              <span className="text-xs mt-1 text-slate-600">Prueba con otro termino</span>
            </div>
          )}

          {hasResults && (
            <div className="py-1">
              {CATEGORY_ORDER.map(catKey => {
                const catResults = grouped[catKey];
                if (!catResults || catResults.length === 0) return null;
                const config = CATEGORY_CONFIG[catKey];
                if (!config) return null;
                const CategoryIcon = config.icon;

                return (
                  <div key={catKey} className="mb-1">
                    <div className="flex items-center gap-2 px-4 py-2">
                      <CategoryIcon size={13} className={config.color} />
                      <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">{config.label}</span>
                      <span className="text-[11px] text-slate-600">({catResults.length})</span>
                    </div>
                    {catResults.map(item => {
                      const currentIdx = itemCounter++;
                      const isActive = currentIdx === selectedIndex;
                      return (
                        <button key={`${catKey}-${item.id}`} data-active={isActive}
                          onClick={() => handleNavigate(item.url)}
                          onMouseEnter={() => setSelectedIndex(currentIdx)}
                          className={`w-full text-left px-4 py-2.5 transition-colors flex items-center gap-3 ${isActive ? 'bg-slate-800' : 'hover:bg-slate-800/50'}`}>
                          <div className={`w-8 h-8 rounded-lg ${config.badgeBg} flex items-center justify-center shrink-0`}>
                            <CategoryIcon size={14} className={config.color} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-slate-200 truncate">
                              <HighlightText text={item.titulo} query={query} />
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              <HighlightText text={item.subtitulo} query={query} />
                            </p>
                          </div>
                          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${config.badgeBg} ${config.badgeText}`}>
                            {config.label}
                          </span>
                          <ChevronRight size={14} className="text-slate-700 shrink-0" />
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {actions.length > 0 && query.length >= 2 && (
            <div className="py-2 border-t border-slate-800">
              <div className="px-4 py-2 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Acciones sugeridas</div>
              {actions.map((a, i) => (
                <button key={i} onClick={() => handleNavigate(a.url)}
                  className="w-full text-left px-4 py-2 hover:bg-slate-800/50 transition-colors flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                    <Zap size={14} className="text-blue-400" />
                  </div>
                  <span className="text-sm text-slate-400">{a.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between px-4 py-2.5 border-t border-slate-800 bg-slate-900/80">
          <div className="flex items-center gap-4 text-[11px] text-slate-600">
            <span className="flex items-center gap-1.5">
              <span className="flex items-center gap-0.5">
                <kbd className="inline-flex items-center justify-center w-5 h-5 bg-slate-800 rounded border border-slate-700 text-slate-500"><ArrowUp size={10} /></kbd>
                <kbd className="inline-flex items-center justify-center w-5 h-5 bg-slate-800 rounded border border-slate-700 text-slate-500"><ArrowDown size={10} /></kbd>
              </span>
              navegar
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="inline-flex items-center justify-center w-5 h-5 bg-slate-800 rounded border border-slate-700 text-slate-500"><CornerDownLeft size={10} /></kbd>
              abrir
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-slate-500">Esc</kbd>
              cerrar
            </span>
          </div>
          <div className="flex items-center gap-3">
            {searchTime > 0 && <span className="text-[11px] text-slate-600">{searchTime}ms</span>}
            {totalResults > 0 && <span className="text-[11px] text-slate-600">{totalResults} resultado{totalResults !== 1 ? 's' : ''}</span>}
          </div>
        </div>
      </div>
    </div>
  );
}
