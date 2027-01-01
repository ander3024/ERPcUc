import cron from 'node-cron';
import { prisma } from '../../config/database';
import { logger } from '../../utils/logger';

// ============================================
// Tipos de tareas disponibles
// ============================================
type TipoTarea = 'VENCIMIENTOS' | 'RECORDATORIOS' | 'FACTURACION_RECURRENTE' | 'STOCK_MINIMO' | 'RESUMEN_DIARIO';

interface TareaConfig {
  nombre: string;
  descripcion: string;
  tipo: TipoTarea;
  cronExpresion: string;
  ejecutar: () => Promise<any>;
}

// ============================================
// Map de cron jobs activos
// ============================================
const cronJobs: Map<string, any> = new Map();

// ============================================
// Funciones de ejecucion de tareas
// ============================================

async function ejecutarVencimientos(): Promise<any> {
  const ahora = new Date();
  const facturasVencidas = await prisma.factura.updateMany({
    where: {
      fechaVencimiento: { lt: ahora },
      estado: 'EMITIDA',
    },
    data: { estado: 'VENCIDA' },
  });

  return {
    facturasActualizadas: facturasVencidas.count,
    fecha: ahora.toISOString(),
  };
}

async function ejecutarRecordatorios(): Promise<any> {
  const ahora = new Date();
  const manana = new Date(ahora.getTime() + 24 * 60 * 60 * 1000);

  // Facturas pendientes de cobro
  const facturasPendientes = await prisma.factura.count({
    where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA'] } },
  });

  // Facturas vencidas
  const facturasVencidas = await prisma.factura.count({
    where: { estado: 'VENCIDA' },
  });

  // Articulos con stock bajo minimo
  const articulosBajoStockReal = await prisma.$queryRaw<{ count: bigint }[]>`
    SELECT COUNT(*) as count FROM articulos
    WHERE "stockMinimo" > 0 AND "stockActual" <= "stockMinimo"
  `.then(r => Number(r[0]?.count || 0)).catch(() => 0);

  // Facturas que vencen mañana
  const proximosVencimientos = await prisma.factura.count({
    where: {
      estado: 'EMITIDA',
      fechaVencimiento: { gte: ahora, lte: manana },
    },
  });

  // Crear notificacion para admins
  const admins = await prisma.usuario.findMany({
    where: { rol: { in: ['SUPERADMIN', 'ADMIN'] }, activo: true },
    select: { id: true },
  });

  const mensaje = [
    `Resumen diario ${ahora.toLocaleDateString('es-ES')}:`,
    `- ${facturasPendientes} facturas pendientes de cobro`,
    `- ${facturasVencidas} facturas vencidas`,
    `- ${articulosBajoStockReal} articulos bajo stock minimo`,
    proximosVencimientos > 0 ? `- ${proximosVencimientos} facturas vencen hoy/manana` : null,
  ].filter(Boolean).join('\n');

  for (const admin of admins) {
    await prisma.notificacion.create({
      data: {
        usuarioId: admin.id,
        tipo: 'resumen_diario',
        titulo: 'Resumen diario ERP',
        mensaje,
        enlace: '/dashboard',
      },
    }).catch(() => {});
  }

  return {
    facturasPendientes,
    facturasVencidas,
    articulosBajoStock: articulosBajoStockReal,
    proximosVencimientos,
    notificacionesEnviadas: admins.length,
  };
}

async function ejecutarFacturacionRecurrente(): Promise<any> {
  const ahora = new Date();
  let generadas = 0;
  let errores = 0;

  const recurrentes = await prisma.facturaRecurrente.findMany({
    where: { activa: true, proximaEmision: { lte: ahora } },
    include: { cliente: true, lineas: true },
  }).catch(() => []);

  for (const rec of recurrentes) {
    try {
      const config = await prisma.configEmpresa.findFirst();
      if (!config) continue;

      const contador = (config.contadorFactura || 0) + 1;
      const serie = config.serieFactura || 'F';
      const year = ahora.getFullYear();
      const numeroCompleto = `${serie}/${year}/${String(contador).padStart(4, '0')}`;
      const admin = await prisma.usuario.findFirst({ where: { rol: 'SUPERADMIN', activo: true } });

      // Calcular totales desde las lineas de la recurrente
      let baseTotal = 0;
      let ivaTotal = 0;
      const lineasFactura = (rec as any).lineas.map((linea: any, idx: number) => {
        const base = linea.cantidad * linea.precioUnitario * (1 - (linea.descuento || 0) / 100);
        const iva = base * (linea.iva / 100);
        baseTotal += base;
        ivaTotal += iva;
        return {
          orden: idx + 1,
          descripcion: linea.descripcion,
          cantidad: linea.cantidad,
          precioUnitario: linea.precioUnitario,
          tipoIva: linea.iva,
          baseLinea: base,
          ivaLinea: iva,
          totalLinea: base + iva,
        };
      });

      await prisma.factura.create({
        data: {
          serie,
          numero: contador,
          numeroCompleto,
          clienteId: rec.clienteId,
          creadorId: admin?.id || '',
          fecha: ahora,
          baseImponible: baseTotal,
          totalIva: ivaTotal,
          total: baseTotal + ivaTotal,
          estado: 'EMITIDA',
          nombreCliente: rec.cliente.nombre,
          cifNif: rec.cliente.cifNif,
          facturaRecurrenteId: rec.id,
          lineas: { create: lineasFactura },
        },
      });

      await prisma.configEmpresa.update({
        where: { id: config.id },
        data: { contadorFactura: contador },
      });

      // Calcular proxima emision
      const prox = new Date(ahora);
      switch (rec.periodicidad) {
        case 'SEMANAL': prox.setDate(prox.getDate() + 7); break;
        case 'QUINCENAL': prox.setDate(prox.getDate() + 15); break;
        case 'MENSUAL': prox.setMonth(prox.getMonth() + 1); break;
        case 'BIMESTRAL': prox.setMonth(prox.getMonth() + 2); break;
        case 'TRIMESTRAL': prox.setMonth(prox.getMonth() + 3); break;
        case 'SEMESTRAL': prox.setMonth(prox.getMonth() + 6); break;
        case 'ANUAL': prox.setFullYear(prox.getFullYear() + 1); break;
        default: prox.setMonth(prox.getMonth() + 1);
      }

      await prisma.facturaRecurrente.update({
        where: { id: rec.id },
        data: { proximaEmision: prox },
      });

      generadas++;
    } catch (err: any) {
      logger.error(`[Scheduler] Error facturacion recurrente ${rec.nombre}: ${err.message}`);
      errores++;
    }
  }

  return { recurrentesEvaluadas: recurrentes.length, generadas, errores };
}

async function ejecutarStockMinimo(): Promise<any> {
  const articulosBajos = await prisma.$queryRaw<any[]>`
    SELECT id, nombre, referencia, "stockActual", "stockMinimo"
    FROM articulos
    WHERE "stockMinimo" > 0 AND "stockActual" <= "stockMinimo"
    LIMIT 50
  `.catch(() => []);

  if (articulosBajos.length > 0) {
    const admins = await prisma.usuario.findMany({
      where: { rol: { in: ['SUPERADMIN', 'ADMIN', 'ALMACEN'] }, activo: true },
      select: { id: true },
    });

    for (const admin of admins) {
      await prisma.notificacion.create({
        data: {
          usuarioId: admin.id,
          tipo: 'stock_minimo',
          titulo: 'Alerta stock minimo',
          mensaje: `${articulosBajos.length} articulos con stock bajo minimo`,
          enlace: '/almacen/reposicion',
        },
      }).catch(() => {});
    }
  }

  return {
    articulosBajoMinimo: articulosBajos.length,
    articulos: articulosBajos.map((a: any) => ({
      referencia: a.referencia,
      nombre: a.nombre,
      stockActual: a.stockActual,
      stockMinimo: a.stockMinimo,
    })),
  };
}

async function ejecutarResumenDiario(): Promise<any> {
  return ejecutarRecordatorios();
}

// ============================================
// Configuracion de tareas por defecto
// ============================================
const TAREAS_DEFAULT: TareaConfig[] = [
  {
    nombre: 'Control de vencimientos',
    descripcion: 'Marca como VENCIDA las facturas emitidas cuya fecha de vencimiento ha pasado',
    tipo: 'VENCIMIENTOS',
    cronExpresion: '0 * * * *', // Cada hora
    ejecutar: ejecutarVencimientos,
  },
  {
    nombre: 'Recordatorios pendientes',
    descripcion: 'Envia recordatorios sobre facturas pendientes, vencidas y proximos vencimientos',
    tipo: 'RECORDATORIOS',
    cronExpresion: '0 8 * * *', // Cada dia a las 8:00
    ejecutar: ejecutarRecordatorios,
  },
  {
    nombre: 'Facturacion recurrente',
    descripcion: 'Genera automaticamente facturas para las recurrentes configuradas',
    tipo: 'FACTURACION_RECURRENTE',
    cronExpresion: '0 6 * * *', // Cada dia a las 6:00
    ejecutar: ejecutarFacturacionRecurrente,
  },
  {
    nombre: 'Alerta stock minimo',
    descripcion: 'Revisa articulos con stock por debajo del minimo y notifica al equipo',
    tipo: 'STOCK_MINIMO',
    cronExpresion: '0 7 * * *', // Cada dia a las 7:00
    ejecutar: ejecutarStockMinimo,
  },
  {
    nombre: 'Resumen diario',
    descripcion: 'Genera un resumen diario con metricas clave del ERP para administradores',
    tipo: 'RESUMEN_DIARIO',
    cronExpresion: '0 8 * * 1-5', // Lunes a viernes a las 8:00
    ejecutar: ejecutarResumenDiario,
  },
];

// ============================================
// Map de funciones ejecutoras por tipo
// ============================================
const ejecutores: Record<string, () => Promise<any>> = {
  VENCIMIENTOS: ejecutarVencimientos,
  RECORDATORIOS: ejecutarRecordatorios,
  FACTURACION_RECURRENTE: ejecutarFacturacionRecurrente,
  STOCK_MINIMO: ejecutarStockMinimo,
  RESUMEN_DIARIO: ejecutarResumenDiario,
};

// ============================================
// Calcular proxima ejecucion basada en cron
// ============================================
function calcularProximaEjecucion(cronExpresion: string): Date | null {
  try {
    // Calcular basado en el patron cron
    const partes = cronExpresion.split(' ');
    if (partes.length !== 5) return null;

    const ahora = new Date();
    const proxima = new Date(ahora);

    const [minuto, hora] = partes;

    if (hora !== '*') {
      proxima.setHours(parseInt(hora), minuto !== '*' ? parseInt(minuto) : 0, 0, 0);
      if (proxima <= ahora) proxima.setDate(proxima.getDate() + 1);
    } else if (minuto !== '*') {
      proxima.setMinutes(parseInt(minuto), 0, 0);
      if (proxima <= ahora) proxima.setHours(proxima.getHours() + 1);
    } else {
      proxima.setMinutes(proxima.getMinutes() + 1, 0, 0);
    }

    return proxima;
  } catch {
    return null;
  }
}

// ============================================
// Iniciar un cron job para una tarea
// ============================================
function iniciarCronJob(tarea: { id: string; tipo: string; cronExpresion: string; nombre: string }) {
  // Detener job anterior si existe
  const existente = cronJobs.get(tarea.id);
  if (existente) {
    existente.stop();
    cronJobs.delete(tarea.id);
  }

  const ejecutor = ejecutores[tarea.tipo];
  if (!ejecutor) {
    logger.warn(`[Scheduler] Tipo de tarea desconocido: ${tarea.tipo}`);
    return;
  }

  if (!cron.validate(tarea.cronExpresion)) {
    logger.error(`[Scheduler] Expresion cron invalida para ${tarea.nombre}: ${tarea.cronExpresion}`);
    return;
  }

  const job = cron.schedule(tarea.cronExpresion, async () => {
    await ejecutarTarea(tarea.id);
  });

  cronJobs.set(tarea.id, job);
  logger.info(`[Scheduler] Cron programado: ${tarea.nombre} (${tarea.cronExpresion})`);
}

// ============================================
// Ejecutar una tarea y registrar la ejecucion
// ============================================
export async function ejecutarTarea(tareaId: string): Promise<any> {
  const tarea = await prisma.tareaProgramada.findUnique({ where: { id: tareaId } });
  if (!tarea) throw new Error('Tarea no encontrada');

  const ejecutor = ejecutores[tarea.tipo];
  if (!ejecutor) throw new Error(`Tipo de tarea desconocido: ${tarea.tipo}`);

  // Crear registro de ejecucion
  const ejecucion = await prisma.ejecucionTarea.create({
    data: { tareaId: tarea.id },
  });

  const inicio = Date.now();

  try {
    const resultado = await ejecutor();
    const fin = new Date();
    const duracion = Date.now() - inicio;

    await prisma.ejecucionTarea.update({
      where: { id: ejecucion.id },
      data: {
        fin,
        estado: 'COMPLETADA',
        resultado: resultado || {},
      },
    });

    const proximaEjecucion = calcularProximaEjecucion(tarea.cronExpresion);
    await prisma.tareaProgramada.update({
      where: { id: tarea.id },
      data: {
        ultimaEjecucion: new Date(),
        proximaEjecucion,
        resultado: `OK - ${duracion}ms`,
      },
    });

    logger.info(`[Scheduler] ${tarea.nombre} completada en ${duracion}ms`);
    return { estado: 'COMPLETADA', resultado, duracion };
  } catch (err: any) {
    const fin = new Date();

    await prisma.ejecucionTarea.update({
      where: { id: ejecucion.id },
      data: {
        fin,
        estado: 'ERROR',
        error: err.message,
      },
    });

    await prisma.tareaProgramada.update({
      where: { id: tarea.id },
      data: {
        ultimaEjecucion: new Date(),
        resultado: `ERROR: ${err.message}`,
      },
    });

    logger.error(`[Scheduler] Error en ${tarea.nombre}: ${err.message}`);
    throw err;
  }
}

// ============================================
// Listar tareas
// ============================================
export async function listarTareas() {
  return prisma.tareaProgramada.findMany({
    orderBy: { createdAt: 'asc' },
    include: {
      ejecuciones: {
        orderBy: { inicio: 'desc' },
        take: 1,
      },
    },
  });
}

// ============================================
// Activar/Desactivar tarea
// ============================================
export async function toggleTarea(tareaId: string, activa: boolean) {
  const tarea = await prisma.tareaProgramada.update({
    where: { id: tareaId },
    data: { activa },
  });

  if (activa) {
    iniciarCronJob(tarea);
  } else {
    const job = cronJobs.get(tareaId);
    if (job) {
      job.stop();
      cronJobs.delete(tareaId);
    }
  }

  return tarea;
}

// ============================================
// Historial de ejecuciones
// ============================================
export async function obtenerHistorial(params: {
  tareaId?: string;
  estado?: string;
  page?: number;
  limit?: number;
}) {
  const { tareaId, estado, page = 1, limit = 50 } = params;
  const where: any = {};
  if (tareaId) where.tareaId = tareaId;
  if (estado) where.estado = estado;

  const [ejecuciones, total] = await Promise.all([
    prisma.ejecucionTarea.findMany({
      where,
      orderBy: { inicio: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
      include: { tarea: { select: { nombre: true, tipo: true } } },
    }),
    prisma.ejecucionTarea.count({ where }),
  ]);

  return { ejecuciones, total, page, totalPages: Math.ceil(total / limit) };
}

// ============================================
// Inicializar scheduler al arrancar
// ============================================
export async function initScheduler() {
  logger.info('[Scheduler] Inicializando sistema de tareas programadas...');

  try {
    // Sembrar tareas por defecto si no existen
    for (const config of TAREAS_DEFAULT) {
      const existente = await prisma.tareaProgramada.findFirst({
        where: { tipo: config.tipo },
      });

      if (!existente) {
        await prisma.tareaProgramada.create({
          data: {
            nombre: config.nombre,
            descripcion: config.descripcion,
            tipo: config.tipo,
            cronExpresion: config.cronExpresion,
            activa: true,
            proximaEjecucion: calcularProximaEjecucion(config.cronExpresion),
          },
        });
        logger.info(`[Scheduler] Tarea creada: ${config.nombre}`);
      }
    }

    // Programar todas las tareas activas
    const tareasActivas = await prisma.tareaProgramada.findMany({
      where: { activa: true },
    });

    for (const tarea of tareasActivas) {
      iniciarCronJob(tarea);
    }

    logger.info(`[Scheduler] ${tareasActivas.length} tareas programadas activas`);
  } catch (err: any) {
    logger.error(`[Scheduler] Error inicializando: ${err.message}`);
  }
}
