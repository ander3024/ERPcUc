const STORAGE_KEY = 'erp-recently-visited';
const MAX_ITEMS = 5;

export interface RecentItem {
  id: string;
  tipo: 'factura' | 'presupuesto' | 'pedido' | 'albaran' | 'cobro' | 'cliente';
  titulo: string;
  subtitulo?: string;
  estado?: string;
  link: string;
  timestamp: number;
}

export function getRecentItems(): RecentItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}

export function addRecentItem(item: Omit<RecentItem, 'timestamp'>) {
  const items = getRecentItems().filter(i => !(i.id === item.id && i.tipo === item.tipo));
  items.unshift({ ...item, timestamp: Date.now() });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
}
