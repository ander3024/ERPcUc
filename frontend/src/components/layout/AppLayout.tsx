import { useState, useEffect, useRef, useCallback } from 'react';
import { Outlet, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Users, ShoppingCart, FileText,
  BookOpen, Monitor, UserCheck, Settings, Target,
  ChevronDown, ChevronRight, LogOut, Bell, Menu,
  BarChart3, FileBarChart, Warehouse, Building2, Search, TruckIcon,
  Package, X, AlertTriangle, Info, Sun, Moon, Star, Keyboard, Plug, Calendar, Clock,
  Wallet, FolderKanban, Factory, Zap, ShieldCheck, Mail, Check, Plus, Lightbulb, TrendingUp, Phone
} from 'lucide-react';
import AIAssistantDrawer from '../AIAssistant/AIAssistantDrawer';
import CommandPalette from '../ui/CommandPalette';
import LanguageSwitcher from '../ui/LanguageSwitcher';
import { useAuth } from '../../hooks/useAuth';
import { useAlerts } from '../../hooks/useAlerts';
import { useTheme } from '../../hooks/useTheme';
import { useFavoritos } from '../../hooks/useFavoritos';
import { useEjercicio } from '../../hooks/useEjercicio';
import { api } from '../../services/api';
import clsx from 'clsx';

// ============================================
// Types
// ============================================
interface NavItem {
  label: string;
  icon: any;
  path?: string;
  children?: { label: string; path: string }[];
  roles?: string[];
}

interface Notificacion {
  id: string;
  tipo: string;
  severity: 'alta' | 'media' | 'info';
  mensaje: string;
  link: string;
}

interface NotificacionesResponse {
  notificaciones: Notificacion[];
  resumen: { total: number; alta: number; media: number; info: number };
}

interface SearchResult {
  id: string;
  nombre?: string;
  cifNif?: string;
  referencia?: string;
  numero?: string;
  clienteNombre?: string;
  total?: number;
  nif?: string;
  tipo: string;
  link: string;
}

interface SearchResponse {
  clientes: SearchResult[];
  articulos: SearchResult[];
  facturas: SearchResult[];
  proveedores: SearchResult[];
  presupuestos: SearchResult[];
  empleados: SearchResult[];
  total: number;
}

interface GlobalSearchResult {
  tipo: string;
  id: string;
  titulo: string;
  subtitulo: string;
  url: string;
  icono: string;
}

interface GlobalSearchAction {
  label: string;
  url: string;
  icono: string;
}

interface GlobalSearchResponse {
  resultados: GlobalSearchResult[];
  acciones: GlobalSearchAction[];
}

// ============================================
// NAV_ITEMS - Exact same structure
// ============================================
const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard', icon: LayoutDashboard,
    children: [
      { label: 'General', path: '/dashboard' },
      { label: 'Mi KPI', path: '/dashboard/kpi' },
      { label: 'Centro de Control', path: '/dashboard/control' },
      { label: 'Cuadro de Mando', path: '/cuadro-mando' },
    ],
  },
  {
    label: 'Clientes', icon: Users,
    roles: ['SUPERADMIN', 'ADMIN', 'COMERCIAL', 'CONTABLE'],
    children: [
      { label: 'Listado', path: '/clientes' },
      { label: 'Mapa de clientes', path: '/clientes/mapa' },
    ],
  },
  {
    label: 'Ventas', icon: BarChart3,
    roles: ['SUPERADMIN', 'ADMIN', 'COMERCIAL'],
    children: [
      { label: 'Presupuestos', path: '/ventas/presupuestos' },
      { label: 'Pedidos', path: '/ventas/pedidos' },
      { label: 'Albaranes', path: '/ventas/albaranes' },
      { label: 'Facturas', path: '/ventas/facturas' },
      { label: 'Cobros', path: '/ventas/cobros' },
      { label: 'Recurrentes', path: '/ventas/recurrentes' },
      { label: 'Rappels', path: '/ventas/rappels' },
      { label: 'Contratos', path: '/ventas/contratos' },
      { label: 'SLA y Renovaciones', path: '/ventas/contratos-avanzados' },
    ],
  },
  {
    label: 'Almacen', icon: Warehouse,
    roles: ['SUPERADMIN', 'ADMIN', 'ALMACEN'],
    children: [
      { label: 'Articulos', path: '/almacen' },
      { label: 'Tarifas', path: '/almacen/tarifas' },
      { label: 'Inventario', path: '/almacen/inventario' },
      { label: 'Reposicion', path: '/almacen/reposicion' },
      { label: 'Lotes / Trazabilidad', path: '/almacen/lotes' },
      { label: 'Picking', path: '/almacen/picking' },
      { label: 'Traspasos', path: '/almacen/traspasos' },
      { label: 'Valoracion stock', path: '/almacen/valoracion' },
      { label: 'Familias', path: '/almacen?tab=familias' },
      { label: 'Movimientos', path: '/almacen?tab=movimientos' },
      { label: 'Multi-Almacén', path: '/almacen/multi' },
      { label: 'Fabricacion', path: '/fabricacion' },
    ],
  },
  {
    label: 'Compras', icon: TruckIcon,
    roles: ['SUPERADMIN', 'ADMIN', 'ALMACEN'],
    children: [
      { label: 'Proveedores', path: '/compras/proveedores' },
      { label: 'Pedidos', path: '/compras/pedidos' },
      { label: 'Albaranes', path: '/compras/albaranes' },
      { label: 'Facturas', path: '/compras/facturas' },
      { label: 'Pagos', path: '/compras/pagos' },
      { label: 'Notas de gasto', path: '/gastos' },
      { label: 'Captura de gastos', path: '/gastos/captura' },
      { label: 'Gestión gastos', path: '/gastos/gestion' },
      { label: 'Portal Proveedores', path: '/compras/portal-proveedores' },
      { label: 'Dashboard Compras', path: '/compras/dashboard' },
    ],
  },
  {
    label: 'Informes', icon: FileBarChart,
    roles: ['SUPERADMIN', 'ADMIN', 'CONTABLE'],
    children: [
      { label: 'Cuenta de Resultados', path: '/informes?tab=cuenta-resultados' },
      { label: 'Ventas por Periodo', path: '/informes?tab=ventas-periodo' },
      { label: 'Antiguedad de Deuda', path: '/informes?tab=aging' },
      { label: 'Rankings', path: '/informes?tab=rankings' },
      { label: 'Impuestos', path: '/informes?tab=impuestos' },
      { label: 'Constructor BI', path: '/informes/bi' },
      { label: 'Analytics', path: '/informes/analytics' },
      { label: 'Situación Financiera', path: '/informes/situacion-financiera' },
      { label: 'Resumen Ejecutivo', path: '/informes/resumen-ejecutivo' },
      { label: 'Constructor Informes', path: '/informes/custom' },
    ],
  },
  {
    label: 'Contabilidad', icon: BookOpen,
    roles: ['SUPERADMIN', 'ADMIN', 'CONTABLE'],
    children: [
      { label: 'Plan contable', path: '/contabilidad' },
      { label: 'Conciliación', path: '/contabilidad/conciliacion' },
      { label: 'Presupuestos anuales', path: '/contabilidad/presupuestos-anuales' },
      { label: 'Cash Flow', path: '/tesoreria/cashflow' },
      { label: 'Remesas SEPA', path: '/tesoreria/remesas' },
      { label: 'Impagados', path: '/tesoreria/impagados' },
      { label: 'SII (AEAT)', path: '/contabilidad/sii' },
      { label: 'Modelos fiscales', path: '/contabilidad/modelos-fiscales' },
      { label: 'Centros de Coste', path: '/contabilidad/centros-coste' },
    ],
  },
  { label: 'Proyectos', icon: FolderKanban, path: '/proyectos', roles: ['SUPERADMIN', 'ADMIN', 'COMERCIAL'] },
  {
    label: 'CRM', icon: Target,
    roles: ['SUPERADMIN', 'ADMIN', 'COMERCIAL'],
    children: [
      { label: 'Pipeline', path: '/crm' },
      { label: 'Pipeline Ventas', path: '/crm/pipeline' },
      { label: 'Email', path: '/email' },
      { label: 'Recordatorios', path: '/crm/recordatorios' },
      { label: 'Satisfacción NPS', path: '/crm/satisfaccion' },
      { label: 'Valor Cliente (CLV)', path: '/crm/clv' },
    ],
  },
  { label: 'Incidencias', icon: AlertTriangle, path: '/incidencias' },
  { label: 'Objetivos', icon: Zap, path: '/objetivos', roles: ['SUPERADMIN', 'ADMIN', 'COMERCIAL'] },
  { label: 'Insights', icon: Lightbulb, path: '/insights', roles: ['SUPERADMIN', 'ADMIN'] },
  { label: 'Forecasting', icon: TrendingUp, path: '/forecasting', roles: ['SUPERADMIN', 'ADMIN'] },
  { label: 'Alertas', icon: Bell, path: '/alertas', roles: ['SUPERADMIN', 'ADMIN'] },
  { label: 'Calendario', icon: Calendar, path: '/calendario' },
  { label: 'Mensajería', icon: Mail, path: '/mensajeria' },
  { label: 'Tareas', icon: Check, path: '/tareas' },
  { label: 'Ranking', icon: Star, path: '/gamificacion' },
  { label: 'Firma Electrónica', icon: ShieldCheck, path: '/firma-electronica' },
  { label: 'Wiki', icon: FileText, path: '/wiki' },
  { label: 'Email Marketing', icon: Target, path: '/marketing/email', roles: ['SUPERADMIN', 'ADMIN', 'COMERCIAL'] },
  { label: 'WhatsApp', icon: Phone, path: '/whatsapp/gestion' },
  { label: 'TPV', icon: Monitor, path: '/tpv' },
  {
    label: 'RRHH', icon: UserCheck,
    roles: ['SUPERADMIN', 'ADMIN', 'RRHH'],
    children: [
      { label: 'General', path: '/rrhh' },
      { label: 'Nominas', path: '/rrhh/nominas' },
      { label: 'Control Horario', path: '/rrhh/fichaje' },
    ],
  },
  {
    label: 'Configuracion', icon: Settings,
    children: [
      { label: 'Empresa', path: '/config' },
      { label: 'Usuarios', path: '/config/usuarios' },
      { label: 'Agentes', path: '/config/agentes' },
      { label: 'Formas de Pago', path: '/config/formas-pago' },
      { label: 'Series Facturacion', path: '/config/series' },
      { label: 'Email / SMTP', path: '/config/email' },
      { label: 'Plantillas', path: '/config/plantillas' },
      { label: 'Plantillas Documento', path: '/config/plantillas-documento' },
      { label: 'Comisiones', path: '/config/comisiones' },
      { label: 'Automatizaciones', path: '/config/automatizaciones' },
      { label: 'NEXO Autopilot', path: '/config/autopilot' },
      { label: 'Seguridad 2FA', path: '/config/2fa' },
      { label: 'Auditoría', path: '/config/audit' },
      { label: 'Auditoría Avanzada', path: '/config/auditoria-avanzada' },
      { label: 'Registro Actividad', path: '/config/actividad' },
      { label: 'Copias de seguridad', path: '/config/backup' },
      { label: 'Aprobaciones', path: '/config/aprobaciones' },
      { label: 'Divisas', path: '/config/divisas' },
      { label: 'Monedas / Tasas', path: '/config/monedas' },
      { label: 'Mis empresas', path: '/config/empresas' },
      { label: 'Importar datos', path: '/importacion' },
      { label: 'Notificaciones', path: '/notificaciones' },
      { label: 'Documentos', path: '/documentos' },
      { label: 'WhatsApp Business', path: '/config/whatsapp' },
      { label: 'Plantillas email', path: '/config/plantillas-email' },
      { label: 'Tareas programadas', path: '/config/scheduler' },
      { label: 'Estado del sistema', path: '/config/sistema' },
    ],
    roles: ['SUPERADMIN', 'ADMIN'],
  },
  {
    label: 'Integraciones', icon: Plug,
    roles: ['SUPERADMIN', 'ADMIN'],
    children: [
      { label: 'General', path: '/integraciones' },
      { label: 'eCommerce', path: '/integraciones/ecommerce' },
    ],
  },
];

// ============================================
// Severity helpers
// ============================================
const severityBorderColor: Record<string, string> = {
  alta: 'border-l-red-500',
  media: 'border-l-orange-400',
  info: 'border-l-blue-400',
};

const severityBgHover: Record<string, string> = {
  alta: 'hover:bg-red-500/5',
  media: 'hover:bg-orange-400/5',
  info: 'hover:bg-blue-400/5',
};

const CATEGORY_CONFIG: Record<string, { label: string; icon: any }> = {
  clientes: { label: 'Clientes', icon: Users },
  articulos: { label: 'Articulos', icon: Package },
  facturas: { label: 'Facturas', icon: FileText },
  proveedores: { label: 'Proveedores', icon: TruckIcon },
  presupuestos: { label: 'Presupuestos', icon: FileBarChart },
  empleados: { label: 'Empleados', icon: UserCheck },
};

const SEARCH_CATEGORY_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  cliente: { bg: 'bg-blue-500/15', text: 'text-blue-400', label: 'Clientes' },
  factura: { bg: 'bg-green-500/15', text: 'text-green-400', label: 'Facturas' },
  articulo: { bg: 'bg-orange-500/15', text: 'text-orange-400', label: 'Articulos' },
  presupuesto: { bg: 'bg-purple-500/15', text: 'text-purple-400', label: 'Presupuestos' },
  pedido: { bg: 'bg-cyan-500/15', text: 'text-cyan-400', label: 'Pedidos' },
  proyecto: { bg: 'bg-yellow-500/15', text: 'text-yellow-400', label: 'Proyectos' },
};

const SEARCH_CATEGORY_EMOJI: Record<string, string> = {
  cliente: '\uD83D\uDC64',
  factura: '\uD83E\uDDFE',
  articulo: '\uD83D\uDCE6',
  presupuesto: '\uD83D\uDCCB',
  pedido: '\uD83D\uDED2',
  proyecto: '\uD83D\uDCC1',
};

const QUICK_ACTIONS = [
  { label: 'Nueva factura', path: '/ventas/nuevo/factura', icon: FileText },
  { label: 'Nuevo cliente', path: '/clientes', icon: Users },
  { label: 'Nuevo articulo', path: '/almacen', icon: Package },
  { label: 'Nuevo presupuesto', path: '/ventas/nuevo/presupuesto', icon: FileBarChart },
  { label: 'Nuevo pedido', path: '/ventas/nuevo/pedido', icon: ShoppingCart },
];

// ============================================
// AppLayout
// ============================================
export function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedItems, setExpandedItems] = useState<string[]>([]);
  const { user, logout } = useAuth();
  const { alertCount } = useAlerts();
  const { theme, toggle: toggleTheme } = useTheme();
  const { favoritos, toggle: toggleFav, isFav } = useFavoritos();
  const { ejercicioActivo, setEjercicio, esSoloLectura, ejercicios } = useEjercicio();
  const location = useLocation();
  const navigate = useNavigate();
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [ejercicioOpen, setEjercicioOpen] = useState(false);
  const ejercicioRef = useRef<HTMLDivElement>(null);

  // Notification panel state
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifData, setNotifData] = useState<NotificacionesResponse | null>(null);
  const [notifLoading, setNotifLoading] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  // Search modal state
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResponse | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [globalResults, setGlobalResults] = useState<GlobalSearchResponse | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Empresa selector state
  const [empresaActiva, setEmpresaActiva] = useState<any>(null);
  const [empresas, setEmpresas] = useState<any[]>([]);
  const [empresaOpen, setEmpresaOpen] = useState(false);
  const empresaRef = useRef<HTMLDivElement>(null);

  // ---- Sidebar auto-expand ----
  useEffect(() => {
    NAV_ITEMS.forEach(item => {
      if (item.children?.some(c => location.pathname.startsWith(c.path.split('?')[0]))) {
        setExpandedItems(prev => prev.includes(item.label) ? prev : [...prev, item.label]);
      }
    });
  }, [location.pathname]);

  // ---- Fetch empresas ----
  useEffect(() => {
    api.get('/empresas/activa').then(r => setEmpresaActiva(r.data)).catch(() => {});
    api.get('/empresas/mis-empresas').then(r => setEmpresas(r.data)).catch(() => {});
  }, []);

  // ---- Close empresa dropdown on outside click ----
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (empresaRef.current && !empresaRef.current.contains(e.target as Node)) {
        setEmpresaOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const toggleExpand = (label: string) => {
    setExpandedItems(prev =>
      prev.includes(label) ? prev.filter(l => l !== label) : [...prev, label]
    );
  };

  const filteredItems = NAV_ITEMS.filter(item =>
    !item.roles || (user && item.roles.includes(user.rol))
  );

  // ---- Notification panel ----
  const fetchNotificaciones = useCallback(async () => {
    setNotifLoading(true);
    try {
      const { data } = await api.get('/notificaciones');
      setNotifData(data);
    } catch (err) {
      console.error('Error fetching notificaciones:', err);
    } finally {
      setNotifLoading(false);
    }
  }, []);

  const toggleNotifPanel = useCallback(() => {
    setNotifOpen(prev => {
      const next = !prev;
      if (next) fetchNotificaciones();
      return next;
    });
  }, [fetchNotificaciones]);

  // Track recent pages
  useEffect(() => {
    const pathMap: Record<string, string> = {
      '/dashboard': 'Dashboard',
      '/clientes': 'Clientes',
      '/almacen': 'Almacen',
      '/ventas/facturas': 'Facturas',
      '/ventas/presupuestos': 'Presupuestos',
      '/ventas/pedidos': 'Pedidos',
      '/compras': 'Compras',
      '/contabilidad': 'Contabilidad',
      '/proyectos': 'Proyectos',
      '/tpv': 'TPV',
      '/crm': 'CRM',
      '/rrhh': 'RRHH',
    };
    const label = pathMap[location.pathname];
    if (label) {
      try {
        const recent = JSON.parse(localStorage.getItem('nexo_recent') || '[]') as { label: string; path: string }[];
        const updated = [{ label, path: location.pathname }, ...recent.filter(r => r.path !== location.pathname)].slice(0, 10);
        localStorage.setItem('nexo_recent', JSON.stringify(updated));
      } catch {}
    }
  }, [location.pathname]);

  // Close notification panel on click outside
  useEffect(() => {
    if (!notifOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [notifOpen]);

  // Close ejercicio dropdown on outside click
  useEffect(() => {
    if (!ejercicioOpen) return;
    const h = (e: MouseEvent) => { if (ejercicioRef.current && !ejercicioRef.current.contains(e.target as Node)) setEjercicioOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, [ejercicioOpen]);

  // ---- Global search (Ctrl+K) ----
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Focus search input when modal opens
  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    } else {
      setSearchQuery('');
      setSearchResults(null);
      setGlobalResults(null);
    }
  }, [searchOpen]);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (searchQuery.length < 2) {
      setSearchResults(null);
      setSearchLoading(false);
      return;
    }

    setSearchLoading(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const [legacy, global] = await Promise.allSettled([
          api.get(`/notificaciones/busqueda?q=${encodeURIComponent(searchQuery)}`),
          api.get(`/busqueda?q=${encodeURIComponent(searchQuery)}`),
        ]);
        if (legacy.status === 'fulfilled') setSearchResults(legacy.value.data);
        if (global.status === 'fulfilled') setGlobalResults(global.value.data);
        else setGlobalResults(null);
      } catch (err) {
        console.error('Error en busqueda:', err);
      } finally {
        setSearchLoading(false);
      }
    }, 300);

    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [searchQuery]);

  const handleSearchNavigate = (link: string) => {
    if (searchQuery.length >= 2) {
      try {
        const history = JSON.parse(localStorage.getItem('searchHistory') || '[]') as string[];
        const updated = [searchQuery, ...history.filter(h => h !== searchQuery)].slice(0, 10);
        localStorage.setItem('searchHistory', JSON.stringify(updated));
      } catch {}
    }
    navigate(link);
    setSearchOpen(false);
  };

  const handleNotifNavigate = (link: string) => {
    navigate(link);
    setNotifOpen(false);
  };

  // ---- Keyboard shortcuts ----
  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      // Escape closes modals/panels
      if (e.key === 'Escape') {
        if (searchOpen) { setSearchOpen(false); e.preventDefault(); return; }
        if (notifOpen) { setNotifOpen(false); e.preventDefault(); return; }
        if (showShortcuts) { setShowShortcuts(false); e.preventDefault(); return; }
        return;
      }

      // Ctrl+N: new document based on current page
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        const path = location.pathname;
        if (path.includes('/ventas/facturas')) navigate('/ventas/nuevo/factura');
        else if (path.includes('/ventas/presupuestos')) navigate('/ventas/nuevo/presupuesto');
        else if (path.includes('/ventas/pedidos')) navigate('/ventas/nuevo/pedido');
        else if (path.includes('/ventas/albaranes')) navigate('/ventas/nuevo/albaran');
        else if (path.includes('/compras')) navigate('/compras/nuevo/pedido');
        else navigate('/ventas/nuevo/factura');
        return;
      }

      if (!e.altKey) return;
      const map: Record<string, string> = {
        d: '/dashboard', c: '/clientes', v: '/ventas/presupuestos', a: '/almacen',
        f: '/ventas/facturas', p: '/compras/pedidos', i: '/informes', t: '/tpv',
        r: '/crm', h: '/rrhh', s: '/config',
      };
      const path = map[e.key.toLowerCase()];
      if (path) { e.preventDefault(); navigate(path); }
      if (e.key === '?') { e.preventDefault(); setShowShortcuts(true); }
    };
    document.addEventListener('keydown', handleShortcut);
    return () => document.removeEventListener('keydown', handleShortcut);
  }, [navigate, searchOpen, notifOpen, showShortcuts]);

  // ---- SidebarContent ----
  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-3 px-4 py-5 border-b border-slate-200 dark:border-slate-700/50">
        {sidebarOpen ? (
          <>
            <img src="/logo-full.svg" alt="NEXO" className="h-10 hidden dark:block" />
            <img src="/logo-full-dark.svg" alt="NEXO" className="h-10 block dark:hidden" />
          </>
        ) : (
          <img src="/logo.svg" alt="NEXO" className="w-8 h-8 shrink-0" />
        )}
      </div>

      <nav className="flex-1 py-3 px-2 overflow-y-auto">
        {/* Favoritos */}
        {sidebarOpen && favoritos.length > 0 && (
          <div className="mb-2 pb-2 border-b border-slate-200 dark:border-slate-700">
            <p className="px-3 py-1 text-xs font-semibold text-slate-400 dark:text-slate-400 uppercase tracking-wider">Favoritos</p>
            {favoritos.map(fav => {
              const item = NAV_ITEMS.find(n => n.path === fav);
              if (!item) return null;
              return (
                <NavLink key={fav} to={fav}
                  className={({ isActive }) => clsx(
                    'flex items-center gap-3 px-3 py-1.5 rounded-lg mb-0.5 text-sm transition-all',
                    isActive ? 'bg-yellow-500/10 text-yellow-400' : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                  )}
                  onClick={() => setMobileOpen(false)}
                >
                  <Star size={13} className="text-yellow-400 fill-yellow-400 shrink-0" />
                  <span className="font-medium">{item.label}</span>
                </NavLink>
              );
            })}
          </div>
        )}
        {filteredItems.map(item => (
          <div key={item.label}>
            {item.path && !item.children ? (
              <div className="flex items-center group">
                <NavLink
                  to={item.path}
                  className={({ isActive }) => clsx(
                    'flex-1 flex items-center gap-3 px-3 py-2 rounded-lg mb-0.5 text-sm transition-all',
                    isActive
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                  )}
                  onClick={() => setMobileOpen(false)}
                >
                  <item.icon size={17} className="shrink-0" />
                  {sidebarOpen && <span className="font-medium">{item.label}</span>}
                </NavLink>
                {sidebarOpen && (
                  <button onClick={() => toggleFav(item.path!)} className="p-1 opacity-0 group-hover:opacity-100 transition-opacity" title="Favorito">
                    <Star size={12} className={isFav(item.path!) ? 'text-yellow-400 fill-yellow-400' : 'text-slate-300 dark:text-slate-600'} />
                  </button>
                )}
              </div>
            ) : (
              <div>
                <button
                  onClick={() => sidebarOpen && toggleExpand(item.label)}
                  className={clsx(
                    'w-full flex items-center gap-3 px-3 py-2 rounded-lg mb-0.5 text-sm transition-all',
                    item.children?.some(c => location.pathname.startsWith(c.path.split('?')[0]))
                      ? 'text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 font-semibold'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
                  )}
                >
                  <item.icon size={17} className="shrink-0" />
                  {sidebarOpen && (
                    <>
                      <span className="flex-1 font-medium text-left">{item.label}</span>
                      {expandedItems.includes(item.label)
                        ? <ChevronDown size={14} className="text-slate-400 dark:text-slate-400" />
                        : <ChevronRight size={14} className="text-slate-400 dark:text-slate-400" />
                      }
                    </>
                  )}
                </button>
                {sidebarOpen && expandedItems.includes(item.label) && (
                  <div className="ml-3 pl-3 border-l border-slate-200 dark:border-slate-700 mb-1 mt-0.5">
                    {item.children!.map(child => {
                      const [childPath, childQuery] = child.path.split('?');
                      const childActive = childQuery
                        ? location.pathname === childPath && location.search === `?${childQuery}`
                        : location.pathname === childPath && !location.search;
                      return (
                        <NavLink
                          key={child.path}
                          to={child.path}
                          className={clsx(
                            'flex items-center gap-2 px-3 py-1.5 rounded-lg mb-0.5 text-sm transition-all',
                            childActive
                              ? 'text-blue-600 dark:text-white bg-blue-50 dark:bg-blue-500/15 font-medium'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700'
                          )}
                          onClick={() => setMobileOpen(false)}
                        >
                          <span className={clsx('w-1.5 h-1.5 rounded-full shrink-0', childActive ? 'bg-blue-500 dark:bg-blue-400' : 'bg-slate-300 dark:bg-slate-400')} />
                          {child.label}
                        </NavLink>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </nav>

      <div className="border-t border-slate-200 dark:border-slate-700/50 p-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-500 to-purple-500 flex items-center justify-center text-white text-xs font-bold shrink-0">
            {user?.nombre?.[0]?.toUpperCase()}
          </div>
          {sidebarOpen && (
            <>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{user?.nombre}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{user?.rol}</p>
              </div>
              <button onClick={logout}
                className="p-1.5 text-slate-400 dark:text-slate-400 hover:text-red-400 rounded transition-colors"
                title="Cerrar sesion">
                <LogOut size={16} />
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );

  // ---- Render ----
  return (
    <div className="flex h-screen bg-slate-100 dark:bg-slate-950 overflow-hidden">
      {/* Desktop sidebar */}
      <aside className={clsx(
        'hidden lg:flex flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-300 shrink-0',
        sidebarOpen ? 'w-56' : 'w-14'
      )}>
        <SidebarContent />
      </aside>

      {/* Mobile sidebar overlay */}
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-56 bg-white dark:bg-slate-900 flex flex-col z-10">
            <SidebarContent />
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="h-13 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 shrink-0" style={{height: '52px'}}>
          <div className="flex items-center gap-3">
            <button
              onClick={() => { setSidebarOpen(p => !p); setMobileOpen(p => !p); }}
              className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors">
              <Menu size={17} />
            </button>
            {/* Empresa selector */}
            {empresaActiva && (
              <div className="relative" ref={empresaRef}>
                <button onClick={() => setEmpresaOpen(!empresaOpen)}
                  className="flex items-center gap-2 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-sm transition-colors">
                  <div className="w-6 h-6 rounded bg-blue-500/20 flex items-center justify-center">
                    <span className="text-xs font-bold text-blue-400">{empresaActiva.nombre?.[0]}</span>
                  </div>
                  <span className="text-slate-700 dark:text-slate-300 max-w-[120px] truncate">{empresaActiva.nombre}</span>
                  <ChevronDown size={14} className="text-slate-500" />
                </button>
                {empresaOpen && (
                  <div className="absolute top-full left-0 mt-1 w-64 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-50 py-1">
                    {empresas.map((e: any) => (
                      <button key={e.id} onClick={() => {
                        api.put(`/empresas/${e.id}/seleccionar`).then(() => window.location.reload());
                        setEmpresaOpen(false);
                      }}
                        className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-2 text-sm">
                        <div className="w-7 h-7 rounded bg-blue-500/10 flex items-center justify-center shrink-0">
                          <span className="text-xs font-bold text-blue-400">{e.nombre[0]}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-slate-900 dark:text-white truncate">{e.nombre}</p>
                          <p className="text-xs text-slate-500">{e.rol}</p>
                        </div>
                        {e.esActiva && <Check size={14} className="text-green-400 shrink-0" />}
                      </button>
                    ))}
                    <button onClick={() => { navigate('/config/empresas'); setEmpresaOpen(false); }}
                      className="w-full text-left px-3 py-2 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm text-blue-400 border-t border-slate-200 dark:border-slate-700 flex items-center gap-2">
                      <Plus size={14} /> Nueva empresa
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Search bar - opens search modal on click */}
            <div
              className="hidden md:flex items-center gap-2 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-transparent rounded-lg px-3 py-2 w-60 cursor-pointer"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={14} className="text-slate-500" />
              <span className="text-sm text-slate-600 select-none">Buscar... (Ctrl+K)</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language switcher */}
            <LanguageSwitcher />
            {/* Ejercicio fiscal selector */}
            <div className="relative" ref={ejercicioRef}>
              <button onClick={() => setEjercicioOpen(p => !p)}
                className={clsx('flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors border',
                  esSoloLectura ? 'bg-amber-500/10 border-amber-500/30 text-amber-400' : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-slate-600')}>
                <Calendar size={14} />
                <span>{ejercicioActivo}</span>
                <ChevronDown size={12} />
              </button>
              {ejercicioOpen && (
                <div className="absolute right-0 top-full mt-1 w-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden">
                  <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-700/50">
                    <span className="text-xs font-semibold text-slate-500 uppercase">Ejercicio fiscal</span>
                  </div>
                  <div className="max-h-60 overflow-y-auto py-1">
                    {ejercicios.map(ej => (
                      <button key={ej.anio} onClick={() => { setEjercicio(ej.anio); setEjercicioOpen(false); }}
                        className={clsx('w-full text-left px-3 py-2 flex items-center justify-between text-sm transition-colors',
                          ej.anio === ejercicioActivo ? 'bg-blue-600/20 text-blue-400' : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800')}>
                        <span className="font-medium">{ej.anio}</span>
                        <span className={clsx('text-[10px] px-2 py-0.5 rounded-full font-medium',
                          ej.estado === 'ABIERTO' ? 'bg-green-500/20 text-green-400' :
                          ej.estado === 'EN_CIERRE' ? 'bg-amber-500/20 text-amber-400' :
                          'bg-slate-600/20 text-slate-400')}>
                          {ej.estado === 'ABIERTO' ? 'Abierto' : ej.estado === 'EN_CIERRE' ? 'En cierre' : 'Cerrado'}
                        </span>
                      </button>
                    ))}
                    {ejercicios.length === 0 && <p className="px-3 py-2 text-xs text-slate-500">Sin ejercicios</p>}
                  </div>
                </div>
              )}
            </div>
            {/* Theme toggle */}
            <button onClick={toggleTheme} className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors" title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}>
              {theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}
            </button>
            {/* Keyboard shortcuts */}
            <button onClick={() => setShowShortcuts(true)} className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors" title="Atajos de teclado">
              <Keyboard size={17}/>
            </button>
            {/* Bell / Notifications button */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={toggleNotifPanel}
                className="relative p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
              >
                <Bell size={17} />
                {alertCount > 0 && (
                  <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                    {alertCount > 9 ? '9+' : alertCount}
                  </span>
                )}
              </button>

              {/* Notification dropdown panel */}
              {notifOpen && (
                <div className="absolute right-0 top-full mt-2 w-96 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-50 overflow-hidden">
                  {/* Header */}
                  <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-700/50 bg-slate-50 dark:bg-slate-800/50">
                    <div className="flex items-center gap-2">
                      <Bell size={15} className="text-slate-400" />
                      <span className="text-sm font-semibold text-white">Notificaciones</span>
                      {notifData && notifData.resumen.total > 0 && (
                        <span className="ml-1 px-2 py-0.5 text-xs font-bold rounded-full bg-red-500/20 text-red-400">
                          {notifData.resumen.total}
                        </span>
                      )}
                    </div>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="p-1 text-slate-500 hover:text-white rounded transition-colors"
                    >
                      <X size={14} />
                    </button>
                  </div>

                  {/* Content */}
                  <div className="max-h-96 overflow-y-auto">
                    {notifLoading && (
                      <div className="flex items-center justify-center py-8">
                        <div className="w-5 h-5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                        <span className="ml-2 text-sm text-slate-400">Cargando...</span>
                      </div>
                    )}

                    {!notifLoading && notifData && notifData.notificaciones.length === 0 && (
                      <div className="flex flex-col items-center py-8 text-slate-500">
                        <Bell size={24} className="mb-2 opacity-50" />
                        <span className="text-sm">Sin notificaciones</span>
                      </div>
                    )}

                    {!notifLoading && notifData && notifData.notificaciones.map(notif => (
                      <button
                        key={`${notif.tipo}-${notif.id}`}
                        onClick={() => handleNotifNavigate(notif.link)}
                        className={clsx(
                          'w-full text-left px-4 py-3 border-l-4 border-b border-b-slate-800/50 transition-colors',
                          severityBorderColor[notif.severity],
                          severityBgHover[notif.severity]
                        )}
                      >
                        <p className="text-sm text-slate-300 leading-snug">{notif.mensaje}</p>
                        <p className="text-xs text-slate-600 mt-1 capitalize">{notif.tipo.replace(/_/g, ' ')}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Read-only banner for closed ejercicios */}
        {esSoloLectura && (
          <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-2 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle size={15} className="text-amber-400" />
              <span className="text-sm text-amber-300">Modo solo lectura — Ejercicio {ejercicioActivo} (cerrado)</span>
            </div>
            <button onClick={() => { const abierto = ejercicios.find(e => e.estado === 'ABIERTO'); if (abierto) setEjercicio(abierto.anio); }}
              className="text-xs bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 px-3 py-1 rounded-lg transition-colors">
              Ver ejercicio actual
            </button>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 overflow-y-auto bg-slate-100 dark:bg-slate-950 p-6">
          <Outlet />
        </main>
      </div>

      {/* AI Assistant */}
      <AIAssistantDrawer />

      {/* Command Palette (Cmd+K / Ctrl+K) */}
      <CommandPalette open={searchOpen} onClose={() => setSearchOpen(false)} />

      {/* ============================================
          Legacy Global Search Modal (Ctrl+K) - Replaced by CommandPalette
          ============================================ */}
      {false && searchOpen && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setSearchOpen(false)}
          />

          {/* Modal */}
          <div className="relative w-full max-w-2xl mx-4 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
            {/* Search input */}
            <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-700/50">
              <Search size={18} className="text-slate-500 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Escape') setSearchOpen(false);
                  if (e.key === 'Enter' && searchResults && searchResults.total > 0) {
                    const categories = ['clientes', 'articulos', 'facturas', 'proveedores', 'presupuestos', 'empleados'] as const;
                    for (const cat of categories) {
                      const items = searchResults[cat];
                      if (items?.length > 0) { handleSearchNavigate(items[0].link); break; }
                    }
                  }
                }}
                placeholder="Buscar clientes, articulos, facturas, proveedores..."
                className="flex-1 bg-transparent text-sm text-slate-200 placeholder-slate-600 outline-none"
                autoComplete="off"
              />
              {searchLoading && (
                <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin shrink-0" />
              )}
              <kbd className="hidden sm:inline-flex items-center px-2 py-0.5 text-xs text-slate-500 bg-slate-800 rounded border border-slate-700">
                ESC
              </kbd>
            </div>

            {/* Results */}
            <div className="max-h-[60vh] overflow-y-auto">
              {/* Empty state with quick actions */}
              {searchQuery.length < 2 && (
                <div className="py-3">
                  <div className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Acciones rapidas</div>
                  {QUICK_ACTIONS.filter(a => !searchQuery || a.label.toLowerCase().includes(searchQuery.toLowerCase())).map(a => {
                    const Icon = a.icon;
                    return (
                      <button key={a.path} onClick={() => handleSearchNavigate(a.path)}
                        className="w-full text-left px-4 py-2.5 hover:bg-slate-800 transition-colors flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                          <Icon size={14} className="text-blue-400" />
                        </div>
                        <span className="text-sm text-slate-300">{a.label}</span>
                      </button>
                    );
                  })}
                  {(() => {
                    try {
                      const history = JSON.parse(localStorage.getItem('searchHistory') || '[]') as string[];
                      if (history.length === 0) return null;
                      return (
                        <>
                          <div className="px-4 py-2 mt-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Busquedas recientes</div>
                          {history.slice(0, 5).map((h, i) => (
                            <button key={i} onClick={() => setSearchQuery(h)}
                              className="w-full text-left px-4 py-2 hover:bg-slate-800 transition-colors flex items-center gap-3 text-sm text-slate-400">
                              <Clock size={14} className="text-slate-600" />
                              {h}
                            </button>
                          ))}
                        </>
                      );
                    } catch { return null; }
                  })()}
                  {(() => {
                    try {
                      const recent = JSON.parse(localStorage.getItem('nexo_recent') || '[]') as { label: string; path: string }[];
                      if (recent.length === 0) return null;
                      return (
                        <>
                          <div className="px-4 py-2 mt-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Visitados recientemente</div>
                          {recent.slice(0, 5).map((r, i) => (
                            <button key={i} onClick={() => handleSearchNavigate(r.path)}
                              className="w-full text-left px-4 py-2 hover:bg-slate-800 transition-colors flex items-center gap-3 text-sm text-slate-400">
                              <Clock size={14} className="text-slate-600" />
                              {r.label}
                            </button>
                          ))}
                        </>
                      );
                    } catch { return null; }
                  })()}
                </div>
              )}

              {/* No results */}
              {searchQuery.length >= 2 && !searchLoading && searchResults && searchResults.total === 0 && (
                <div className="flex flex-col items-center py-12 text-slate-500">
                  <Search size={28} className="mb-3 opacity-40" />
                  <span className="text-sm">Sin resultados para "{searchQuery}"</span>
                </div>
              )}

              {/* Results by category */}
              {searchResults && searchResults.total > 0 && (
                <div className="py-2">
                  {(['clientes', 'articulos', 'facturas', 'presupuestos', 'proveedores', 'empleados'] as const).map(category => {
                    const items = searchResults[category];
                    if (!items || items.length === 0) return null;
                    const config = CATEGORY_CONFIG[category];
                    const CategoryIcon = config.icon;

                    return (
                      <div key={category} className="mb-1">
                        {/* Category header */}
                        <div className="flex items-center gap-2 px-4 py-2">
                          <CategoryIcon size={13} className="text-slate-500" />
                          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                            {config.label}
                          </span>
                          <span className="text-xs text-slate-600">({items.length})</span>
                        </div>

                        {/* Category items */}
                        {items.map(item => (
                          <button
                            key={`${category}-${item.id}`}
                            onClick={() => handleSearchNavigate(item.link)}
                            className="w-full text-left px-4 py-2.5 hover:bg-slate-800 transition-colors flex items-center gap-3"
                          >
                            <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center shrink-0">
                              <CategoryIcon size={14} className="text-slate-400" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm text-slate-300 truncate">
                                {item.nombre || item.numero}
                              </p>
                              <p className="text-xs text-slate-500 truncate">
                                {category === 'clientes' && item.cifNif && `CIF/NIF: ${item.cifNif}`}
                                {category === 'articulos' && item.referencia && `Ref: ${item.referencia}`}
                                {category === 'facturas' && (
                                  <>
                                    {item.clienteNombre}
                                    {item.total !== undefined && ` - ${item.total.toFixed(2)}\u20AC`}
                                  </>
                                )}
                                {category === 'proveedores' && 'Proveedor'}
                                {category === 'presupuestos' && (
                                  <>
                                    {item.clienteNombre}
                                    {item.total !== undefined && ` - ${item.total.toFixed(2)}\u20AC`}
                                  </>
                                )}
                                {category === 'empleados' && item.nif && `NIF: ${item.nif}`}
                              </p>
                            </div>
                            <ChevronRight size={14} className="text-slate-600 shrink-0" />
                          </button>
                        ))}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Global search results */}
              {globalResults && globalResults.resultados.length > 0 && (
                <div className="py-2 border-t border-slate-700/50">
                  <div className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Resultados globales</div>
                  {(() => {
                    const grouped: Record<string, GlobalSearchResult[]> = {};
                    globalResults.resultados.forEach(r => {
                      if (!grouped[r.tipo]) grouped[r.tipo] = [];
                      grouped[r.tipo].push(r);
                    });
                    return Object.entries(grouped).map(([tipo, items]) => {
                      const style = SEARCH_CATEGORY_STYLE[tipo] || { bg: 'bg-slate-500/15', text: 'text-slate-400', label: tipo };
                      const emoji = SEARCH_CATEGORY_EMOJI[tipo] || '';
                      return (
                        <div key={tipo} className="mb-1">
                          <div className="flex items-center gap-2 px-4 py-1.5">
                            <span className="text-xs">{emoji}</span>
                            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{style.label}</span>
                            <span className="text-xs text-slate-600">({items.length})</span>
                          </div>
                          {items.map(item => (
                            <button key={`g-${item.tipo}-${item.id}`} onClick={() => handleSearchNavigate(item.url)}
                              className="w-full text-left px-4 py-2.5 hover:bg-slate-800 transition-colors flex items-center gap-3">
                              <div className={`w-8 h-8 rounded-lg ${style.bg} flex items-center justify-center shrink-0`}>
                                <span className="text-sm">{emoji}</span>
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-slate-300 truncate">{item.titulo}</p>
                                <p className="text-xs text-slate-500 truncate">{item.subtitulo}</p>
                              </div>
                              <ChevronRight size={14} className="text-slate-600 shrink-0" />
                            </button>
                          ))}
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* Smart actions */}
              {globalResults && globalResults.acciones.length > 0 && searchQuery.length >= 2 && (
                <div className="py-2 border-t border-slate-700/50">
                  <div className="px-4 py-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Acciones sugeridas</div>
                  {globalResults.acciones.map((a, i) => (
                    <button key={i} onClick={() => handleSearchNavigate(a.url)}
                      className="w-full text-left px-4 py-2 hover:bg-slate-800 transition-colors flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                        <Zap size={14} className="text-blue-400" />
                      </div>
                      <span className="text-sm text-slate-400">{a.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Footer hint */}
            <div className="flex items-center justify-between px-4 py-2 border-t border-slate-700/50 bg-slate-800/30">
              <div className="flex items-center gap-3 text-xs text-slate-600">
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-slate-500">
                    &uarr;&darr;
                  </kbd>
                  navegar
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-slate-500">
                    Enter
                  </kbd>
                  abrir
                </span>
                <span className="flex items-center gap-1">
                  <kbd className="px-1.5 py-0.5 bg-slate-800 rounded border border-slate-700 text-slate-500">
                    Esc
                  </kbd>
                  cerrar
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Keyboard Shortcuts Modal */}
      {showShortcuts && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowShortcuts(false)} />
          <div className="relative w-full max-w-md mx-4 bg-slate-900 border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-700/50">
              <div className="flex items-center gap-2">
                <Keyboard size={16} className="text-slate-400" />
                <span className="text-sm font-semibold text-white">Atajos de teclado</span>
              </div>
              <button onClick={() => setShowShortcuts(false)} className="p-1 text-slate-500 hover:text-white rounded"><X size={14} /></button>
            </div>
            <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
              {[
                { section: 'General', shortcuts: [
                  { keys: 'Ctrl + K', desc: 'Busqueda global' },
                  { keys: 'Ctrl + N', desc: 'Nuevo documento (contextual)' },
                  { keys: 'Escape', desc: 'Cerrar panel/modal' },
                  { keys: 'Enter', desc: 'Ir al primer resultado (buscador)' },
                  { keys: 'Alt + ?', desc: 'Mostrar atajos' },
                ]},
                { section: 'Navegacion', shortcuts: [
                  { keys: 'Alt + D', desc: 'Dashboard' },
                  { keys: 'Alt + C', desc: 'Clientes' },
                  { keys: 'Alt + V', desc: 'Ventas' },
                  { keys: 'Alt + A', desc: 'Almacén' },
                  { keys: 'Alt + F', desc: 'Facturas Venta' },
                  { keys: 'Alt + P', desc: 'Compras' },
                  { keys: 'Alt + I', desc: 'Informes' },
                  { keys: 'Alt + T', desc: 'TPV' },
                  { keys: 'Alt + R', desc: 'CRM' },
                  { keys: 'Alt + H', desc: 'RRHH' },
                  { keys: 'Alt + S', desc: 'Configuración' },
                ]},
              ].map(group => (
                <div key={group.section}>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">{group.section}</p>
                  <div className="space-y-1">
                    {group.shortcuts.map(s => (
                      <div key={s.keys} className="flex items-center justify-between py-1.5 px-2 rounded hover:bg-slate-800/50">
                        <span className="text-sm text-slate-300">{s.desc}</span>
                        <kbd className="px-2 py-0.5 text-xs text-slate-400 bg-slate-800 rounded border border-slate-700">{s.keys}</kbd>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
