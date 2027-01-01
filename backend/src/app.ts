import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import { createServer } from 'http';
import { rateLimit } from 'express-rate-limit';

import { logger } from './utils/logger';
import { prisma } from './config/database';
import { redis } from './config/redis';
import { initSocket } from './config/socket';
import { errorHandler } from './middleware/errorHandler';
import { authMiddleware, requireRol } from './middleware/auth';

import informesRouter from './modules/informes/informes.router';
import authRouter from './modules/auth/auth.router';
import clientesRouter from './modules/clientes/clientes.router';
import articulosRouter from './modules/articulos/articulos.router';
import almacenRouter from './modules/almacen/almacen.router';
import multiAlmacenRouter from './modules/almacen/multi-almacen.router';
import ventasRouter from './modules/ventas/ventas.router';
import facturasRouter from './modules/facturas/facturas.router';
import comprasRouter from './modules/compras/compras.router';
import contabilidadRouter from './modules/contabilidad/contabilidad.router';
import tpvRouter from './modules/tpv/tpv.router';
import rrhhRouter from './modules/rrhh/rrhh.router';
import dashboardRouter from './modules/dashboard/dashboard.router';
import configRouter from './modules/config/config.router';
import usuariosRouter from './modules/usuarios/usuarios.router';
import notificacionesRouter from './modules/notificaciones/notificaciones.router';
import verifactuRouter from './modules/verifactu/verifactu.router';
import fiskalyRouter from './modules/fiskaly/fiskaly.router';
import remesasRouter from './modules/remesas/remesas.router';
import crmRouter from './modules/crm/crm.router';
import integracionesRouter from './modules/integraciones/integraciones.router';
import ejerciciosRouter from './modules/ejercicios/ejercicios.router';
import recurrentesRouter from './modules/ventas/recurrentes.router';
import recordatoriosRouter from './modules/ventas/recordatorios.router';
import twoFactorRouter from './modules/auth/twoFactor.router';
import portalRouter, { generarTokenPortal, generarFirmaToken } from './modules/portal/portal.router';
import tesoreriaRouter from './modules/tesoreria/tesoreria.router';
import comisionesRouter from './modules/comisiones/comisiones.router';
import bancoRouter from './modules/banco/banco.router';
import automatizacionesRouter from './modules/automatizaciones/automatizaciones.router';
import proyectosRouter from './modules/proyectos/proyectos.router';
import lotesRouter from './modules/almacen/lotes.router';
import pickingRouter from './modules/almacen/picking.router';
import fabricacionRouter from './modules/fabricacion/fabricacion.router';
import empresaRouter from './routers/empresaRouter';
import busquedaRouter from './routers/busquedaRouter';
import ocrRouter from './routers/ocrRouter';
import autopilotRouter from './routers/autopilotRouter';
import emailRouter from './routers/emailRouter';
import importacionRouter from './routers/importacionRouter';
import exportRouter from './routers/exportRouter';
import biRouter from './routers/biRouter';
import calendarioRouter from './routers/calendarioRouter';
import { ejecutarTodasLasMisiones } from './services/autopilotService';
import magentoRouter, { magentoWebhookHandler } from './routers/magentoRouter';
import ecommerceRouter, { ecommerceWebhookHandler } from './routers/ecommerceRouter';
import documentosRouter from './routers/documentosRouter';
import recordatoriosCRMRouter from './routers/recordatoriosCRMRouter';
import fichajeRouter from './routers/fichajeRouter';
import contratosRouter from './routers/contratosRouter';
import dashboardKpiRouter from './routers/dashboardKpiRouter';
import mapaRouter from './routers/mapaRouter';
import whatsappRouter, { whatsappWebhookHandler } from './routers/whatsappRouter';
import cron from 'node-cron';
import { MagentoSyncService } from './services/magentoSyncService';
import cierresTPVRouter from './modules/tpv/cierres.router';
import gastosRouter from './modules/gastos/gastos.router';
import traspasosRouter from './modules/almacen/traspasos.router';
import valoracionRouter from './modules/almacen/valoracion.router';
import conciliacionRouter from './modules/banco/conciliacion.router';
import auditRouter from './modules/audit/audit.router';
import divisasRouter from './modules/divisas/divisas.router';
import { checkVencimientos } from './services/alertas-vencimientos.service';
import { checkStockMinimos } from './services/auto-reposicion.service';
import backupRouter from './routers/backupRouter';
import { crearBackup } from './services/backup.service';
import documentosAdjuntosRouter from './modules/documentos/documentos-adjuntos.router';
import plantillasEmailRouter from './modules/email/plantillas.router';
import incidenciasRouter from './modules/incidencias/incidencias.router';
import objetivosRouter from './modules/objetivos/objetivos.router';
import aprobacionesRouter from './modules/aprobaciones/aprobaciones.router';
import presupuestosAnualesRouter from './routers/presupuestosAnualesRouter';
import siiRouter from './modules/sii/sii.router';
import preciosRouter from './modules/precios/precios.router';
import searchRouter from './modules/search/search.router';
import webhookRouter from './modules/webhooks/webhook.router';
import emailSenderRouter from './modules/email/email-sender.router';
import insightsRouter from './modules/insights/insights.router';
import forecastingRouter from './modules/forecasting/forecasting.router';
import centrosCosteRouter from './modules/contabilidad/centros-coste.router';
import agingRouter from './modules/informes/aging.router';
import nominasRouter from './modules/rrhh/nominas.router';
import schedulerRouter from './modules/scheduler/scheduler.router';
import { initScheduler } from './modules/scheduler/scheduler.service';
import gastosGestionRouter from './modules/gastos-gestion/gastos-gestion.router';
import cuadroMandoRouter from './modules/cuadro-mando/cuadro-mando.router';
import plantillasRouter from './modules/plantillas/plantillas.router';
import satisfaccionRouter from './modules/satisfaccion/satisfaccion.router';
import sistemaRouter from './modules/sistema/sistema.router';
import portalProveedorRouter from './modules/portal-proveedor/portal-proveedor.router';
import alertasRouter from './modules/alertas/alertas.router';
import contratosAvanzadosRouter from './modules/contratos/contratos-avanzados.router';
import mensajeriaRouter from './modules/mensajeria/mensajeria.router';
import tareasRouter from './modules/tareas/tareas.router';
import crmPipelineRouter from './modules/crm/crm-pipeline.router';
import fiscalRouter from './modules/fiscal/fiscal.router';
import firmaElectronicaRouter from './modules/firma-electronica/firma-electronica.router';
import gamificacionRouter from './modules/gamificacion/gamificacion.router';
import emailMarketingRouter from './modules/email-marketing/email-marketing.router';
import informesCustomRouter from './modules/informes-custom/informes-custom.router';
import auditoriaAvanzadaRouter from './modules/auditoria/auditoria-avanzada.router';
import monedasRouter from './modules/monedas/monedas.router';
import wikiRouter from './modules/wiki/wiki.router';
import whatsappGestionRouter from './modules/whatsapp/whatsapp-gestion.router';
import clvRouter from './modules/clv/clv.router';
import comprasDashboardRouter from './modules/compras-dashboard/compras-dashboard.router';

const app = express();
app.set('trust proxy', 1);
const httpServer = createServer(app);
initSocket(httpServer);

app.use(helmet());
app.use(compression());
app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:5173'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos de login. Inténtalo en unos minutos.' },
});

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 3000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: any) => {
    return req.user?.id || req.ip || 'unknown';
  },
  message: { error: 'Demasiadas peticiones. Inténtalo en unos minutos.' },
});
app.use('/auth/login', loginLimiter);
app.use(apiLimiter);
app.use('/uploads', express.static('uploads'));

// RUTAS PUBLICAS
app.get('/health', (_, res) => res.json({ status: 'ok', version: '2.0.0' }));
app.use('/auth', authRouter);
app.use('/auth/2fa', twoFactorRouter);
app.use('/portal', portalRouter);
app.use('/portal-proveedor', portalProveedorRouter);
// Webhook Magento - sin auth (es llamado desde Magento)
app.post('/magento/webhook/:conexionId', magentoWebhookHandler);
app.post('/ecommerce/webhook/:plataforma/:integracionId', ecommerceWebhookHandler);
// WhatsApp webhook - sin auth
app.get('/whatsapp/webhook/:dummy', whatsappWebhookHandler);
app.post('/whatsapp/webhook/:dummy', whatsappWebhookHandler);

// RUTAS PROTEGIDAS
const ALL_ROLES = ['SUPERADMIN', 'ADMIN', 'COMERCIAL', 'ALMACEN', 'CONTABLE', 'RRHH', 'EMPLEADO'];
app.use('/dashboard', authMiddleware, dashboardRouter);
app.use('/empresas', authMiddleware, empresaRouter);
app.use('/busqueda', authMiddleware, busquedaRouter);
app.use('/clientes', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL', 'CONTABLE'), clientesRouter);
app.post('/clientes/:id/portal-token', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), generarTokenPortal);
app.use('/articulos', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN', 'COMERCIAL'), articulosRouter);
app.use('/almacen', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN'), almacenRouter);
app.use('/almacen', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN'), pickingRouter);
app.use('/almacen', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN'), traspasosRouter);
app.use('/almacen', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN'), valoracionRouter);
app.use('/almacenes', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN'), multiAlmacenRouter);
app.post('/ventas/presupuestos/:id/generar-firma', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), generarFirmaToken);
app.use('/ventas/recurrentes', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), recurrentesRouter);
app.use('/ventas/recordatorios', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), recordatoriosRouter);
app.use('/ventas', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), ventasRouter);
app.use('/facturas', authMiddleware, facturasRouter);
app.use('/informes', authMiddleware, informesRouter);
app.use('/informes/financiero', authMiddleware, agingRouter);
app.use('/notificaciones', authMiddleware, notificacionesRouter);
app.use('/compras', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN'), comprasRouter);
app.use('/contabilidad', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), contabilidadRouter);
app.use('/contabilidad/centros-coste', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), centrosCosteRouter);
app.use('/tpv', authMiddleware, tpvRouter);
app.use('/tpv', authMiddleware, cierresTPVRouter);
app.use('/rrhh', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'RRHH'), rrhhRouter);
app.use('/nominas', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'RRHH'), nominasRouter);
// Para /config/documentos/preview, inyectar token de query string en header Authorization
app.use('/config/documentos/preview', (req: any, _res, next) => {
  if (req.query.token && !req.headers.authorization) {
    req.headers.authorization = 'Bearer ' + req.query.token;
  }
  next();
});
app.use('/config', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), configRouter);
app.use('/usuarios', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), usuariosRouter);
app.use('/verifactu', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), verifactuRouter);
app.use('/sii', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), siiRouter);
app.use('/fiskaly', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), fiskalyRouter);
app.use('/remesas', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), remesasRouter);
app.use('/crm', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), crmRouter);
app.use('/integraciones', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), integracionesRouter);
app.use('/ejercicios', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), ejerciciosRouter);
app.use('/tesoreria', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), tesoreriaRouter);
app.use('/comisiones', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), comisionesRouter);
app.use('/banco', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), bancoRouter);
app.use('/banco', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), conciliacionRouter);
app.use('/audit', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), auditRouter);
app.use('/divisas', authMiddleware, divisasRouter);
app.use('/automatizaciones', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), automatizacionesRouter);
app.use('/proyectos', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), proyectosRouter);
app.use('/lotes', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN'), lotesRouter);
app.use('/fabricacion', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'ALMACEN'), fabricacionRouter);
app.use('/ocr', authMiddleware, ocrRouter);
app.use('/autopilot', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), autopilotRouter);
app.use('/email', authMiddleware, emailRouter);
app.use('/importacion', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), importacionRouter);
app.use('/exportar', authMiddleware, exportRouter);
app.use('/bi', authMiddleware, biRouter);
app.use('/calendario', authMiddleware, calendarioRouter);
app.use('/magento', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), magentoRouter);
app.use('/ecommerce', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), ecommerceRouter);
app.use('/documentos', authMiddleware, documentosRouter);
app.use('/recordatorios-crm', authMiddleware, recordatoriosCRMRouter);
app.use('/fichaje', authMiddleware, fichajeRouter);
app.use('/contratos', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), contratosRouter);
app.use('/dashboard-kpi', authMiddleware, dashboardKpiRouter);
app.use('/mapa', authMiddleware, mapaRouter);
app.use('/whatsapp', authMiddleware, whatsappRouter);
app.use('/gastos', authMiddleware, gastosRouter);
app.use('/documentos-adjuntos', authMiddleware, documentosAdjuntosRouter);
app.use('/plantillas-email', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), plantillasEmailRouter);
app.use('/incidencias', authMiddleware, incidenciasRouter);
app.use('/objetivos', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), objetivosRouter);
app.use('/aprobaciones', authMiddleware, aprobacionesRouter);
app.use('/presupuestos-anuales', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), presupuestosAnualesRouter);
app.use('/precios', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), preciosRouter);
app.use('/search', authMiddleware, searchRouter);
app.use('/webhooks', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), webhookRouter);
app.use('/email-sender', authMiddleware, emailSenderRouter);
app.use('/insights', authMiddleware, insightsRouter);
app.use('/forecasting', authMiddleware, forecastingRouter);
app.use('/backup/descargar', (req: any, _res: any, next: any) => {
  if (req.query.token && !req.headers.authorization) {
    req.headers.authorization = 'Bearer ' + req.query.token;
  }
  next();
});
app.use('/backup', authMiddleware, requireRol('SUPERADMIN'), backupRouter);
app.use('/scheduler', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), schedulerRouter);
app.use('/gastos-gestion', authMiddleware, gastosGestionRouter);
app.use('/cuadro-mando', authMiddleware, cuadroMandoRouter);
app.use('/plantillas', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), plantillasRouter);
app.use('/satisfaccion', authMiddleware, satisfaccionRouter);
app.use('/sistema', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), sistemaRouter);
app.use('/alertas', authMiddleware, alertasRouter);
app.use('/contratos-avanzados', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), contratosAvanzadosRouter);
app.use('/mensajeria', authMiddleware, mensajeriaRouter);
app.use('/tareas', authMiddleware, tareasRouter);
app.use('/crm/pipeline', authMiddleware, crmPipelineRouter);
app.use('/fiscal', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'CONTABLE'), fiscalRouter);
app.use('/firma-electronica', authMiddleware, firmaElectronicaRouter);
app.use('/gamificacion', authMiddleware, gamificacionRouter);
app.use('/email-marketing', authMiddleware, requireRol('SUPERADMIN', 'ADMIN', 'COMERCIAL'), emailMarketingRouter);
app.use('/informes-custom', authMiddleware, informesCustomRouter);
app.use('/auditoria-avanzada', authMiddleware, requireRol('SUPERADMIN', 'ADMIN'), auditoriaAvanzadaRouter);
app.use('/monedas', authMiddleware, monedasRouter);
app.use('/wiki', authMiddleware, wikiRouter);
app.use('/whatsapp-gestion', authMiddleware, whatsappGestionRouter);
app.use('/clv', authMiddleware, clvRouter);
app.use('/compras-dashboard', authMiddleware, comprasDashboardRouter);

// Catch-all 404 para rutas API no encontradas (evita devolver HTML)
app.use((_req, res) => {
  res.status(404).json({ error: 'Ruta no encontrada' });
});

app.use(errorHandler);

const PORT = process.env.PORT || 3001;

async function bootstrap() {
  try {
    await prisma.$connect();
    logger.info('✅ PostgreSQL conectado');
    await redis.ping();
    logger.info('✅ Redis conectado');
    httpServer.listen(PORT, () => logger.info(`🚀 ERP Web API corriendo en puerto ${PORT}`));
  } catch (error) {
    logger.error('❌ Error iniciando servidor:', error);
    process.exit(1);
  }
}

process.on('SIGTERM', async () => {
  await prisma.$disconnect();
  redis.disconnect();
  process.exit(0);
});

bootstrap();

// Scheduler: inicializar tareas programadas tras 15s
setTimeout(() => {
  initScheduler().catch(err => logger.error('[Scheduler] Init error:', err));
}, 15000);

// Autopilot: ejecutar cada 24 horas
setTimeout(() => {
  ejecutarTodasLasMisiones().catch(err => logger.error('Autopilot error:', err));
}, 30000);
setInterval(() => {
  ejecutarTodasLasMisiones().catch(err => logger.error('Autopilot error:', err));
}, 24 * 60 * 60 * 1000);

// Magento Cron: sync cada 15 minutos
setTimeout(() => {
  cron.schedule('*/15 * * * *', async () => {
    const magentoSync = new MagentoSyncService();
    logger.info('[Magento Cron] Iniciando sincronizacion automatica');
    try {
      const conexionesPedidos = await prisma.magentoConexion.findMany({
        where: { activa: true, syncPedidos: true }
      });
      for (const con of conexionesPedidos) {
        try {
          const res = await magentoSync.importarPedidos(con.id, { soloNuevos: true });
          logger.info(`[Magento Cron] Pedidos ${con.nombre}: ${res.importados} importados, ${res.errores.length} errores`);
        } catch (err: any) {
          logger.error(`[Magento Cron] Error pedidos ${con.nombre}: ${err.message}`);
        }
      }

      const conexionesStock = await prisma.magentoConexion.findMany({
        where: { activa: true, syncStock: true }
      });
      for (const con of conexionesStock) {
        try {
          const res = await magentoSync.sincronizarStockHaciaMagento(con.id);
          logger.info(`[Magento Cron] Stock ${con.nombre}: ${res.actualizados} actualizados, ${res.errores.length} errores`);
        } catch (err: any) {
          logger.error(`[Magento Cron] Error stock ${con.nombre}: ${err.message}`);
        }
      }
      logger.info('[Magento Cron] Sincronizacion completada');
    } catch (err: any) {
      logger.error('[Magento Cron] Error general:', err.message);
    }
  });
  logger.info('[Magento Cron] Cron de sincronizacion programado (cada 15 min)');
}, 60000);

// Recordatorios CRM: check cada hora
setInterval(async () => {
  try {
    const en2h = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const ahora = new Date();
    const proximos = await prisma.recordatorioCRM.findMany({
      where: { completado: false, fechaVence: { gte: ahora, lte: en2h } }
    });
    for (const r of proximos) {
      if (r.asignadoAId) {
        await prisma.notificacion.create({
          data: { usuarioId: r.asignadoAId, tipo: 'recordatorio', titulo: 'Recordatorio proximo', mensaje: r.titulo, enlace: '/crm/recordatorios' }
        }).catch(() => {});
      }
    }
    if (proximos.length > 0) logger.info(`[Recordatorios] ${proximos.length} recordatorios proximos notificados`);
  } catch (err: any) {
    logger.error('[Recordatorios] Error:', err.message);
  }
}, 3600000);

// Contratos: facturacion automatica cada 24h (ejecutar tras 30s)
setTimeout(async () => {
  const facturarContratos = async () => {
    try {
      const ahora = new Date();
      const contratos = await prisma.contrato.findMany({
        where: {
          estado: 'activo',
          autoFacturar: true,
          proximaFactura: { lte: new Date(ahora.getTime() + 7 * 24 * 60 * 60 * 1000) }
        },
        include: { cliente: true }
      });
      for (const c of contratos) {
        if (new Date(c.proximaFactura) > ahora) continue;
        try {
          const config = await prisma.configEmpresa.findFirst();
          const contador = (config?.contadorFactura || 0) + 1;
          const serie = config?.serieFactura || 'F';
          const year = ahora.getFullYear();
          const numeroCompleto = `${serie}/${year}/${String(contador).padStart(4, '0')}`;
          const adminU = await prisma.usuario.findFirst({ where: { rol: 'SUPERADMIN', activo: true } });
          await prisma.factura.create({
            data: {
              serie, numero: contador, numeroCompleto, clienteId: c.clienteId, creadorId: adminU?.id || '', fecha: ahora,
              baseImponible: c.importeBase, totalIva: c.importeBase * (c.iva / 100), total: c.total,
              estado: 'EMITIDA', nombreCliente: c.cliente.nombre, cifNif: c.cliente.cifNif,
              lineas: { create: [{ orden: 1, descripcion: `${c.nombre} - ${c.periodicidad}`, cantidad: 1, precioUnitario: c.importeBase, tipoIva: c.iva, baseLinea: c.importeBase, ivaLinea: c.importeBase * (c.iva / 100), totalLinea: c.total }] }
            }
          });
          if (config) await prisma.configEmpresa.update({ where: { id: config.id }, data: { contadorFactura: contador } });
          const periodo = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, '0')}`;
          await prisma.facturaContrato.create({ data: { contratoId: c.id, periodo, estado: 'generada', fechaGeneracion: ahora } });
          const prox = new Date(ahora);
          if (c.periodicidad === 'mensual') prox.setMonth(prox.getMonth() + 1);
          else if (c.periodicidad === 'trimestral') prox.setMonth(prox.getMonth() + 3);
          else if (c.periodicidad === 'semestral') prox.setMonth(prox.getMonth() + 6);
          else prox.setFullYear(prox.getFullYear() + 1);
          await prisma.contrato.update({ where: { id: c.id }, data: { ultimaFactura: ahora, proximaFactura: prox } });
          logger.info(`[Contratos] Factura auto generada: ${numeroCompleto} para contrato ${c.numero}`);
        } catch (err: any) {
          logger.error(`[Contratos] Error facturando ${c.numero}: ${err.message}`);
        }
      }
    } catch (err: any) {
      logger.error('[Contratos] Error general:', err.message);
    }
  };
  facturarContratos();
  setInterval(facturarContratos, 24 * 60 * 60 * 1000);
}, 30000);

// Backup automático: diario a las 3:00
cron.schedule('0 3 * * *', async () => {
  try {
    const result = await crearBackup('auto');
    logger.info(`[Backup Auto] ${result.filename} (${result.sizeFormatted})`);
  } catch (err: any) {
    logger.error(`[Backup Auto] Error: ${err.message}`);
  }
});

// Stock mínimos: diario a las 7:00
cron.schedule('0 7 * * *', async () => {
  try {
    const result = await checkStockMinimos();
    logger.info(`[Auto-reposición] ${result.alertas} artículos bajo mínimo`);
  } catch (err: any) {
    logger.error(`[Auto-reposición] Error: ${err.message}`);
  }
});

// Alertas de vencimientos: diario a las 8:00
cron.schedule('0 8 * * *', async () => {
  try {
    const result = await checkVencimientos();
    logger.info(`[Alertas Vencimientos] ${result.proximosNotificados} próximos, ${result.vencidosNotificados} vencidos, ${result.emailsEnviados} emails`);
  } catch (err: any) {
    logger.error(`[Alertas Vencimientos] Error: ${err.message}`);
  }
});
setTimeout(async () => {
  try {
    const result = await checkVencimientos();
    logger.info(`[Alertas Vencimientos] Startup: ${result.proximosNotificados} próximos, ${result.vencidosNotificados} vencidos`);
  } catch (err: any) {
    logger.error(`[Alertas Vencimientos] Startup error: ${err.message}`);
  }
}, 60000);
