import { prisma } from '../config/database';
import { redis } from '../config/redis';
import { logger } from '../utils/logger';

interface MisionResult {
  nombre: string;
  ejecutada: boolean;
  notificacionesCreadas: number;
  errores: string[];
}

async function crearNotificacion(tipo: string, titulo: string, mensaje: string, enlace?: string) {
  // Get first admin user to assign notification to
  const admin = await prisma.usuario.findFirst({ where: { rol: 'SUPERADMIN' }, select: { id: true } });
  if (!admin) return;
  await prisma.notificacion.create({
    data: { usuarioId: admin.id, tipo, titulo, mensaje, enlace: enlace || null, leida: false },
  });
}

export async function misionCobrosVencidos(): Promise<MisionResult> {
  const result: MisionResult = { nombre: 'Cobros vencidos', ejecutada: true, notificacionesCreadas: 0, errores: [] };
  try {
    const hoy = new Date();
    const facturasVencidas = await prisma.factura.findMany({
      where: {
        estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA'] },
        fechaVencimiento: { lt: hoy },
      },
      include: { cliente: { select: { nombre: true } } },
      take: 50,
    });

    for (const f of facturasVencidas) {
      const dias = Math.floor((hoy.getTime() - new Date(f.fechaVencimiento!).getTime()) / (1000 * 60 * 60 * 24));
      await crearNotificacion(
        'alerta',
        'Factura vencida',
        `La factura ${f.numeroCompleto} de ${f.cliente?.nombre || 'N/A'} lleva ${dias} dias vencida. Importe: ${f.total.toFixed(2)}EUR`,
        '/ventas/facturas'
      );
      result.notificacionesCreadas++;

      // If overdue > 30 days, mark as VENCIDA
      if (dias > 30) {
        await prisma.factura.update({
          where: { id: f.id },
          data: { estado: 'VENCIDA' },
        }).catch(() => {});
      }
    }
  } catch (e: any) {
    result.errores.push(e.message);
  }
  return result;
}

export async function misionStockBajo(): Promise<MisionResult> {
  const result: MisionResult = { nombre: 'Stock bajo', ejecutada: true, notificacionesCreadas: 0, errores: [] };
  try {
    // Fetch articles with low stock - filter in JS since Prisma can't compare two columns
    const articulos = await prisma.articulo.findMany({
      where: {
        activo: true,
        controlStock: true,
      },
      take: 200,
    });

    const articulosBajos = articulos.filter(a => a.stockActual <= Math.max(a.stockMinimo, 5)).slice(0, 20);

    for (const a of articulosBajos) {
      await crearNotificacion(
        'stock',
        'Stock bajo',
        `El articulo ${a.nombre} (${a.referencia}) tiene solo ${a.stockActual} unidades en stock (minimo: ${a.stockMinimo})`,
        '/almacen'
      );
      result.notificacionesCreadas++;
    }
  } catch (e: any) {
    result.errores.push(e.message);
  }
  return result;
}

export async function misionPedidosBloqueados(): Promise<MisionResult> {
  const result: MisionResult = { nombre: 'Pedidos bloqueados', ejecutada: true, notificacionesCreadas: 0, errores: [] };
  try {
    const clientesConVencidas = await prisma.factura.groupBy({
      by: ['clienteId'],
      where: { estado: 'VENCIDA' },
      _count: true,
      _sum: { total: true },
      having: { clienteId: { _count: { gt: 2 } } },
    });

    for (const grupo of clientesConVencidas) {
      const cliente = await prisma.cliente.findUnique({ where: { id: grupo.clienteId } });
      if (cliente) {
        await crearNotificacion(
          'alerta',
          'Cliente con facturas vencidas',
          `El cliente ${cliente.nombre} tiene ${grupo._count} facturas vencidas por ${(grupo._sum.total || 0).toFixed(2)}EUR. Considerar bloquear nuevos pedidos.`,
          `/clientes/${cliente.id}`
        );
        result.notificacionesCreadas++;
      }
    }
  } catch (e: any) {
    result.errores.push(e.message);
  }
  return result;
}

export async function misionFelicitaciones(): Promise<MisionResult> {
  const result: MisionResult = { nombre: 'Felicitaciones', ejecutada: true, notificacionesCreadas: 0, errores: [] };
  try {
    const hoy = new Date();
    const haceUnAno = new Date(hoy.getFullYear() - 1, hoy.getMonth(), hoy.getDate());
    const haceUnAnoPlusDay = new Date(hoy.getFullYear() - 1, hoy.getMonth(), hoy.getDate() + 1);

    const clientesAniversario = await prisma.cliente.findMany({
      where: {
        createdAt: { gte: haceUnAno, lt: haceUnAnoPlusDay },
      },
    });

    for (const c of clientesAniversario) {
      await crearNotificacion(
        'info',
        'Aniversario de cliente',
        `El cliente ${c.nombre} lleva exactamente 1 ano con vosotros. Buen momento para contactarle!`,
        `/clientes/${c.id}`
      );
      result.notificacionesCreadas++;
    }
  } catch (e: any) {
    result.errores.push(e.message);
  }
  return result;
}

export async function ejecutarTodasLasMisiones(): Promise<MisionResult[]> {
  logger.info('Autopilot: ejecutando misiones...');
  const resultados = await Promise.all([
    misionCobrosVencidos(),
    misionStockBajo(),
    misionPedidosBloqueados(),
    misionFelicitaciones(),
  ]);
  await redis.set('autopilot:last_run', new Date().toISOString());
  logger.info('Autopilot: misiones completadas', { resultados });
  return resultados;
}
