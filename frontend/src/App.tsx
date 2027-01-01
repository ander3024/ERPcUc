import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import { Suspense, lazy } from 'react';
import { AuthProvider } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { EjercicioProvider } from './hooks/useEjercicio';
import { PrivateRoute } from './components/layout/PrivateRoute';
import { AppLayout } from './components/layout/AppLayout';
import { LoadingScreen } from './components/ui/LoadingScreen';
import { Onboarding } from './components/ui/Onboarding';
import { ErrorBoundary } from './components/ui/ErrorBoundary';

const LoginPage            = lazy(() => import('./pages/auth/LoginPage'));
const PortalClientePage    = lazy(() => import('./pages/portal/PortalClientePage'));
const PortalProveedorPage  = lazy(() => import('./pages/portal/PortalProveedorPage'));
const FirmarPresupuestoPage = lazy(() => import('./pages/portal/FirmarPresupuestoPage'));
const DashboardPage        = lazy(() => import('./pages/dashboard/DashboardPage'));
const CuadroMandoPage      = lazy(() => import('./pages/dashboard/CuadroMandoPage'));
const ClientesPage         = lazy(() => import('./pages/clientes/ClientesPage'));
const ClienteDetallePage   = lazy(() => import('./pages/clientes/ClienteDetallePage'));
const AlmacenPage          = lazy(() => import('./pages/almacen/AlmacenPage'));
const ArticuloDetallePage  = lazy(() => import('./pages/almacen/ArticuloDetallePage'));
const TarifasPage          = lazy(() => import('./pages/almacen/TarifasPage'));
const InventarioPage       = lazy(() => import('./pages/almacen/InventarioPage'));
const ReposicionPage       = lazy(() => import('./pages/almacen/ReposicionPage'));
const LotesPage            = lazy(() => import('./pages/almacen/LotesPage'));
const PickingPage          = lazy(() => import('./pages/almacen/PickingPage'));
const TraspasosPage        = lazy(() => import('./pages/almacen/TraspasosPage'));
const ValoracionPage       = lazy(() => import('./pages/almacen/ValoracionPage'));
const MultiAlmacenPage     = lazy(() => import('./pages/almacen/MultiAlmacenPage'));
const NuevoDocumentoVentaPage = lazy(() => import('./pages/ventas/NuevoDocumentoVentaPage'));
const PresupuestosPage     = lazy(() => import('./pages/ventas/PresupuestosPage'));
const PedidosVentaPage     = lazy(() => import('./pages/ventas/PedidosVentaPage'));
const AlbaranesPage        = lazy(() => import('./pages/ventas/AlbaranesPage'));
const FacturasVentaPage    = lazy(() => import('./pages/ventas/FacturasVentaPage'));
const CobrosPage           = lazy(() => import('./pages/ventas/CobrosPage'));
const RecurrentesPage      = lazy(() => import('./pages/ventas/RecurrentesPage'));
const RappelsPage          = lazy(() => import('./pages/ventas/RappelsPage'));
const NuevaRecurrentePage  = lazy(() => import('./pages/ventas/NuevaRecurrentePage'));
const FacturaDesdeAlbaranesPage = lazy(() => import('./pages/ventas/FacturaDesdeAlbaranesPage'));
const FacturasPage         = lazy(() => import('./pages/facturas/FacturasPage'));
const FacturaDetalleLegacy = lazy(() => import('./pages/facturas/FacturaDetallePage'));
const ProveedoresPage      = lazy(() => import('./pages/compras/ProveedoresPage'));
const ProveedorDetallePage = lazy(() => import('./pages/compras/ProveedorDetallePage'));
const PortalProveedoresAdminPage = lazy(() => import('./pages/compras/PortalProveedoresAdminPage'));
const PedidosCompraPage    = lazy(() => import('./pages/compras/PedidosCompraPage'));
const AlbaranesCompraPage  = lazy(() => import('./pages/compras/AlbaranesCompraPage'));
const FacturasCompraPage   = lazy(() => import('./pages/compras/FacturasCompraPage'));
const PagosCompraPage      = lazy(() => import('./pages/compras/PagosCompraPage'));
const NuevoDocumentoCompraPage = lazy(() => import('./pages/compras/NuevoDocumentoCompraPage'));
const InformesPage         = lazy(() => import('./pages/informes/InformesPage'));
const SituacionFinancieraPage = lazy(() => import('./pages/informes/SituacionFinancieraPage'));
const ResumenEjecutivoPage = lazy(() => import('./pages/informes/ResumenEjecutivoPage'));
const ContabilidadPage     = lazy(() => import('./pages/contabilidad/ContabilidadPage'));
const ConciliacionPage     = lazy(() => import('./pages/contabilidad/ConciliacionPage'));
const PresupuestosAnualesPage = lazy(() => import('./pages/contabilidad/PresupuestosAnualesPage'));
const SIIPage              = lazy(() => import('./pages/contabilidad/SIIPage'));
const ModelosFiscalesPage  = lazy(() => import('./pages/contabilidad/ModelosFiscalesPage'));
const CentrosCoste         = lazy(() => import('./pages/contabilidad/CentrosCoste'));
const TPVPage              = lazy(() => import('./pages/tpv/TPVPage'));
const RRHHPage             = lazy(() => import('./pages/rrhh/RRHHPage'));
const NominasPage          = lazy(() => import('./pages/rrhh/NominasPage'));
const ConfigPage           = lazy(() => import('./pages/config/ConfigPage'));
const UsuariosPage         = lazy(() => import('./pages/config/UsuariosPage'));
const EmailConfigPage      = lazy(() => import('./pages/config/EmailConfigPage'));
const PlantillasPage       = lazy(() => import('./pages/config/PlantillasPage'));
const AgentesPage          = lazy(() => import('./pages/config/AgentesPage'));
const AuditLogPage         = lazy(() => import('./pages/config/AuditLogPage'));
const ActividadPage        = lazy(() => import('./pages/config/ActividadPage'));
const DivisasPage          = lazy(() => import('./pages/config/DivisasPage'));
const FormasPagoPage       = lazy(() => import('./pages/config/FormasPagoPage'));
const SeriesPage           = lazy(() => import('./pages/config/SeriesPage'));
const CRMPage              = lazy(() => import('./pages/crm/CRMPage'));
const SatisfaccionPage     = lazy(() => import('./pages/crm/SatisfaccionPage'));
const PipelineCRMPage      = lazy(() => import('./pages/crm/PipelineCRMPage'));
const EmailPage            = lazy(() => import('./pages/EmailPage'));
const IntegracionesPage    = lazy(() => import('./pages/integraciones/IntegracionesPage'));
const MagentoPage          = lazy(() => import('./pages/integraciones/MagentoPage'));
const EcommercePage        = lazy(() => import('./pages/EcommercePage'));
const CashFlowPage         = lazy(() => import('./pages/tesoreria/CashFlowPage'));
const RemesasSEPAPage      = lazy(() => import('./pages/tesoreria/RemesasSEPAPage'));
const ImpagadosPage        = lazy(() => import('./pages/tesoreria/ImpagadosPage'));
const ComisionesPage       = lazy(() => import('./pages/config/ComisionesPage'));
const AutomatizacionesPage = lazy(() => import('./pages/config/AutomatizacionesPage'));
const AutopilotPage        = lazy(() => import('./pages/config/AutopilotPage'));
const TwoFactorSetupPage  = lazy(() => import('./pages/config/TwoFactorSetupPage'));
const ProyectosPage        = lazy(() => import('./pages/proyectos/ProyectosPage'));
const ProyectoDetallePage  = lazy(() => import('./pages/proyectos/ProyectoDetallePage'));
const FabricacionPage      = lazy(() => import('./pages/fabricacion/FabricacionPage'));
const NotificacionesPage   = lazy(() => import('./pages/notificaciones/NotificacionesPage'));
const CapturaGastoPage     = lazy(() => import('./pages/CapturaGastoPage'));
const GastosPage           = lazy(() => import('./pages/gastos/GastosPage'));
const GastosGestionPage    = lazy(() => import('./pages/gastos/GastosGestionPage'));
const ImportacionPage      = lazy(() => import('./pages/ImportacionPage'));
const BIPage               = lazy(() => import('./pages/BIPage'));
const AnalyticsPage        = lazy(() => import('./pages/AnalyticsPage'));
const EmpresasPage         = lazy(() => import('./pages/config/EmpresasPage'));
const CalendarioPage       = lazy(() => import('./pages/CalendarioPage'));
const MensajeriaPage       = lazy(() => import('./pages/mensajeria/MensajeriaPage'));
const TareasKanbanPage     = lazy(() => import('./pages/tareas/TareasKanbanPage'));
const GamificacionPage     = lazy(() => import('./pages/gamificacion/GamificacionPage'));
const FirmaElectronicaPage = lazy(() => import('./pages/firma/FirmaElectronicaPage'));
const WikiPage             = lazy(() => import('./pages/wiki/WikiPage'));
const EmailMarketingPage   = lazy(() => import('./pages/marketing/EmailMarketingPage'));
const PipelinePage         = lazy(() => import('./pages/crm/PipelinePage'));
const WhatsAppGestionPage  = lazy(() => import('./pages/whatsapp/WhatsAppGestionPage'));
const MonedasPage          = lazy(() => import('./pages/config/MonedasPage'));
const DocumentosPage       = lazy(() => import('./pages/DocumentosPage'));
const RecordatoriosPage    = lazy(() => import('./pages/RecordatoriosPage'));
const FichajePage          = lazy(() => import('./pages/FichajePage'));
const ContratosPage        = lazy(() => import('./pages/ContratosPage'));
const DashboardKPIPage     = lazy(() => import('./pages/DashboardKPIPage'));
const MapaClientesPage     = lazy(() => import('./pages/MapaClientesPage'));
const WhatsAppConfigPage   = lazy(() => import('./pages/WhatsAppConfigPage'));
const PlantillasEmailPage  = lazy(() => import('./pages/config/PlantillasEmailPage'));
const PlantillasDocumentoPage = lazy(() => import('./pages/config/PlantillasDocumentoPage'));
const IncidenciasPage      = lazy(() => import('./pages/incidencias/IncidenciasPage'));
const ObjetivosPage        = lazy(() => import('./pages/objetivos/ObjetivosPage'));
const BackupPage           = lazy(() => import('./pages/config/BackupPage'));
const AprobacionesPage     = lazy(() => import('./pages/config/AprobacionesPage'));
const APIPage              = lazy(() => import('./pages/config/APIPage'));
const InsightsPage         = lazy(() => import('./pages/insights/InsightsPage'));
const SchedulerPage        = lazy(() => import('./pages/config/SchedulerPage'));
const EstadoSistemaPage    = lazy(() => import('./pages/config/EstadoSistemaPage'));
const ForecastingPage      = lazy(() => import('./pages/forecasting/ForecastingPage'));
const ControlCenterPage    = lazy(() => import('./pages/ControlCenterPage'));
const AlertasPage          = lazy(() => import('./pages/alertas/AlertasPage'));
const ContratosAvanzadosPage = lazy(() => import('./pages/ventas/ContratosAvanzadosPage'));
const InformesCustomPage   = lazy(() => import('./pages/informes/InformesCustomPage'));
const AuditoriaAvanzadaPage = lazy(() => import('./pages/config/AuditoriaAvanzadaPage'));
const CLVPage              = lazy(() => import('./pages/crm/CLVPage'));
const ComprasDashboardPage = lazy(() => import('./pages/compras/ComprasDashboardPage'));

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30000 } } });

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<LoadingScreen />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/portal" element={<PortalClientePage />} />
              <Route path="/portal/:token" element={<PortalClientePage />} />
              <Route path="/portal-proveedor" element={<PortalProveedorPage />} />
              <Route path="/firmar/:firmaToken" element={<FirmarPresupuestoPage />} />
              <Route element={<PrivateRoute />}>
                <Route element={<EjercicioProvider><ErrorBoundary><AppLayout /></ErrorBoundary></EjercicioProvider>}>
                  <Route path="/" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/cuadro-mando" element={<CuadroMandoPage />} />
                  <Route path="/clientes" element={<ClientesPage />} />
                  <Route path="/clientes/:id" element={<ClienteDetallePage />} />
                  <Route path="/almacen" element={<AlmacenPage />} />
                  <Route path="/almacen/articulos/:id" element={<ArticuloDetallePage />} />
                  <Route path="/almacen/tarifas" element={<TarifasPage />} />
                  <Route path="/almacen/inventario" element={<InventarioPage />} />
                  <Route path="/almacen/reposicion" element={<ReposicionPage />} />
                  <Route path="/almacen/lotes" element={<LotesPage />} />
                  <Route path="/almacen/picking" element={<PickingPage />} />
                  <Route path="/almacen/traspasos" element={<TraspasosPage />} />
                  <Route path="/almacen/valoracion" element={<ValoracionPage />} />
                  <Route path="/almacen/multi" element={<MultiAlmacenPage />} />
                  <Route path="/ventas" element={<Navigate to="/ventas/presupuestos" replace />} />
                  <Route path="/ventas/nuevo/:tipo" element={<NuevoDocumentoVentaPage />} />
                  <Route path="/ventas/presupuestos" element={<PresupuestosPage />} />
                  <Route path="/ventas/pedidos" element={<PedidosVentaPage />} />
                  <Route path="/ventas/albaranes" element={<AlbaranesPage />} />
                  <Route path="/ventas/facturas" element={<FacturasVentaPage />} />
                  <Route path="/ventas/cobros" element={<CobrosPage />} />
                  <Route path="/ventas/recurrentes" element={<RecurrentesPage />} />
                  <Route path="/ventas/recurrentes/nuevo" element={<NuevaRecurrentePage />} />
                  <Route path="/ventas/rappels" element={<RappelsPage />} />
                  <Route path="/ventas/factura-agrupada" element={<FacturaDesdeAlbaranesPage />} />
                  <Route path="/facturas" element={<Navigate to="/ventas/facturas" replace />} />
                  <Route path="/facturas/:id" element={<FacturaDetalleLegacy />} />
                  <Route path="/compras" element={<Navigate to="/compras/pedidos" replace />} />
                  <Route path="/compras/nuevo/:tipo" element={<NuevoDocumentoCompraPage />} />
                  <Route path="/compras/proveedores" element={<ProveedoresPage />} />
                  <Route path="/compras/proveedores/:id" element={<ProveedorDetallePage />} />
                  <Route path="/compras/portal-proveedores" element={<PortalProveedoresAdminPage />} />
                  <Route path="/compras/pedidos" element={<PedidosCompraPage />} />
                  <Route path="/compras/albaranes" element={<AlbaranesCompraPage />} />
                  <Route path="/compras/facturas" element={<FacturasCompraPage />} />
                  <Route path="/compras/pagos" element={<PagosCompraPage />} />
                  <Route path="/informes" element={<InformesPage />} />
                  <Route path="/informes/situacion-financiera" element={<SituacionFinancieraPage />} />
                  <Route path="/informes/resumen-ejecutivo" element={<ResumenEjecutivoPage />} />
                  <Route path="/contabilidad" element={<ContabilidadPage />} />
                  <Route path="/contabilidad/conciliacion" element={<ConciliacionPage />} />
                  <Route path="/contabilidad/presupuestos-anuales" element={<PresupuestosAnualesPage />} />
                  <Route path="/contabilidad/sii" element={<SIIPage />} />
                  <Route path="/contabilidad/modelos-fiscales" element={<ModelosFiscalesPage />} />
                  <Route path="/contabilidad/centros-coste" element={<CentrosCoste />} />
                  <Route path="/tpv" element={<TPVPage />} />
                  <Route path="/crm" element={<CRMPage />} />
                  <Route path="/email" element={<EmailPage />} />
                  <Route path="/rrhh" element={<RRHHPage />} />
                  <Route path="/config" element={<ConfigPage />} />
                  <Route path="/config/usuarios" element={<UsuariosPage />} />
                  <Route path="/config/email" element={<EmailConfigPage />} />
                  <Route path="/config/plantillas" element={<PlantillasPage />} />
                  <Route path="/config/agentes" element={<AgentesPage />} />
                  <Route path="/config/audit" element={<AuditLogPage />} />
                  <Route path="/config/actividad" element={<ActividadPage />} />
                  <Route path="/config/divisas" element={<DivisasPage />} />
                  <Route path="/config/backup" element={<BackupPage />} />
                  <Route path="/config/aprobaciones" element={<AprobacionesPage />} />
                  <Route path="/config/api" element={<APIPage />} />
                  <Route path="/config/formas-pago" element={<FormasPagoPage />} />
                  <Route path="/config/series" element={<SeriesPage />} />
                  <Route path="/integraciones" element={<IntegracionesPage />} />
                  <Route path="/integraciones/magento" element={<Navigate to="/integraciones/ecommerce" replace />} />
                  <Route path="/integraciones/ecommerce" element={<EcommercePage />} />
                  <Route path="/tesoreria/cashflow" element={<CashFlowPage />} />
                  <Route path="/tesoreria/remesas" element={<RemesasSEPAPage />} />
                  <Route path="/tesoreria/impagados" element={<ImpagadosPage />} />
                  <Route path="/config/comisiones" element={<ComisionesPage />} />
                  <Route path="/config/automatizaciones" element={<AutomatizacionesPage />} />
                  <Route path="/config/autopilot" element={<AutopilotPage />} />
                  <Route path="/config/2fa" element={<TwoFactorSetupPage />} />
                  <Route path="/config/empresas" element={<EmpresasPage />} />
                  <Route path="/proyectos" element={<ProyectosPage />} />
                  <Route path="/proyectos/:id" element={<ProyectoDetallePage />} />
                  <Route path="/fabricacion" element={<FabricacionPage />} />
                  <Route path="/notificaciones" element={<NotificacionesPage />} />
                  <Route path="/gastos" element={<GastosPage />} />
                  <Route path="/gastos/captura" element={<CapturaGastoPage />} />
                  <Route path="/gastos/gestion" element={<GastosGestionPage />} />
                  <Route path="/importacion" element={<ImportacionPage />} />
                  <Route path="/informes/bi" element={<BIPage />} />
                  <Route path="/informes/analytics" element={<AnalyticsPage />} />
                  <Route path="/calendario" element={<CalendarioPage />} />
                  <Route path="/mensajeria" element={<MensajeriaPage />} />
                  <Route path="/tareas" element={<TareasKanbanPage />} />
                  <Route path="/gamificacion" element={<GamificacionPage />} />
                  <Route path="/firma-electronica" element={<FirmaElectronicaPage />} />
                  <Route path="/whatsapp/gestion" element={<WhatsAppGestionPage />} />
                  <Route path="/wiki" element={<WikiPage />} />
                  <Route path="/marketing/email" element={<EmailMarketingPage />} />
                  <Route path="/documentos" element={<DocumentosPage />} />
                  <Route path="/crm/recordatorios" element={<RecordatoriosPage />} />
                  <Route path="/crm/satisfaccion" element={<SatisfaccionPage />} />
                  <Route path="/crm/pipeline" element={<PipelinePage />} />
                  <Route path="/rrhh/nominas" element={<NominasPage />} />
                  <Route path="/rrhh/fichaje" element={<FichajePage />} />
                  <Route path="/ventas/contratos" element={<ContratosPage />} />
                  <Route path="/ventas/contratos-avanzados" element={<ContratosAvanzadosPage />} />
                  <Route path="/dashboard/kpi" element={<DashboardKPIPage />} />
                  <Route path="/dashboard/control" element={<ControlCenterPage />} />
                  <Route path="/clientes/mapa" element={<MapaClientesPage />} />
                  <Route path="/config/whatsapp" element={<WhatsAppConfigPage />} />
                  <Route path="/config/plantillas-email" element={<PlantillasEmailPage />} />
                  <Route path="/config/plantillas-documento" element={<PlantillasDocumentoPage />} />
                  <Route path="/config/monedas" element={<MonedasPage />} />
                  <Route path="/incidencias" element={<IncidenciasPage />} />
                  <Route path="/objetivos" element={<ObjetivosPage />} />
                  <Route path="/insights" element={<InsightsPage />} />
                  <Route path="/config/scheduler" element={<SchedulerPage />} />
                  <Route path="/config/sistema" element={<EstadoSistemaPage />} />
                  <Route path="/forecasting" element={<ForecastingPage />} />
                  <Route path="/alertas" element={<AlertasPage />} />
                  <Route path="/informes/custom" element={<InformesCustomPage />} />
                  <Route path="/config/auditoria-avanzada" element={<AuditoriaAvanzadaPage />} />
                  <Route path="/crm/clv" element={<CLVPage />} />
                  <Route path="/compras/dashboard" element={<ComprasDashboardPage />} />
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Route>
              </Route>
            </Routes>
          </Suspense>
          <Onboarding />
          <Toaster position="bottom-right" toastOptions={{
            duration: 3000,
            style: { background: '#0f172a', color: '#e2e8f0', border: '1px solid #334155', borderRadius: '12px', padding: '12px 16px', fontSize: '14px', maxWidth: '400px' },
            success: { iconTheme: { primary: '#22c55e', secondary: '#fff' } },
            error: { iconTheme: { primary: '#ef4444', secondary: '#fff' } },
          }} />
        </AuthProvider>
      </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
