import { Router, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

router.get('/resumen', async (req: any, res: Response) => {
  try {
    const hoy = new Date();
    const hace30d = new Date(hoy.getTime() - 30 * 86400000);
    const hace60d = new Date(hoy.getTime() - 60 * 86400000);
    const hace90d = new Date(hoy.getTime() - 90 * 86400000);
    const inicioAño = new Date(hoy.getFullYear(), 0, 1);

    const [
      ventasUlt30,
      ventasPrev30,
      facturasPendientes,
      clientesConFacturas,
      clientesSinActividad90d,
      articulosSinVender90d,
      cobrosMes,
      topClientesMes,
      margenData,
    ] = await Promise.all([
      prisma.factura.aggregate({
        where: { fecha: { gte: hace30d }, estado: { not: 'ANULADA' } },
        _sum: { total: true },
        _count: true,
      }),
      prisma.factura.aggregate({
        where: { fecha: { gte: hace60d, lt: hace30d }, estado: { not: 'ANULADA' } },
        _sum: { total: true },
        _count: true,
      }),
      prisma.factura.findMany({
        where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA', 'VENCIDA'] } },
        select: { id: true, total: true, totalPagado: true, fechaVencimiento: true, estado: true, cliente: { select: { nombre: true } } },
      }),
      prisma.factura.groupBy({
        by: ['clienteId'],
        where: { fecha: { gte: inicioAño }, estado: { not: 'ANULADA' } },
        _sum: { total: true },
        _count: true,
      }),
      prisma.cliente.findMany({
        where: {
          activo: true,
          facturas: { none: { fecha: { gte: hace90d }, estado: { not: 'ANULADA' } } },
        },
        select: { id: true, nombre: true },
        take: 20,
      }),
      prisma.articulo.findMany({
        where: {
          activo: true,
          lineasFactura: { none: { factura: { fecha: { gte: hace90d } } } },
        },
        select: { id: true, nombre: true, referencia: true, stockActual: true, precioVenta: true },
        take: 20,
      }),
      prisma.cobro.aggregate({
        where: { fecha: { gte: hace30d } },
        _sum: { importe: true },
        _count: true,
      }),
      prisma.factura.groupBy({
        by: ['clienteId'],
        where: { fecha: { gte: hace30d }, estado: { not: 'ANULADA' } },
        _sum: { total: true },
        orderBy: { _sum: { total: 'desc' } },
        take: 5,
      }),
      prisma.factura.findMany({
        where: { fecha: { gte: inicioAño }, estado: { not: 'ANULADA' } },
        include: { lineas: { include: { articulo: { select: { precioCoste: true } } } } },
        select: { baseImponible: true, lineas: { select: { cantidad: true, articulo: { select: { precioCoste: true } } } } },
      }),
    ]);

    const ventasActual = Number(ventasUlt30._sum.total || 0);
    const ventasAnterior = Number(ventasPrev30._sum.total || 0);
    const tendenciaVentas = ventasAnterior > 0 ? ((ventasActual - ventasAnterior) / ventasAnterior) * 100 : 0;

    const totalPendiente = facturasPendientes.reduce((s, f) => s + Number(f.total) - Number(f.totalPagado || 0), 0);
    const vencidas = facturasPendientes.filter(f => f.estado === 'VENCIDA' || (f.fechaVencimiento && new Date(f.fechaVencimiento) < hoy));
    const totalVencido = vencidas.reduce((s, f) => s + Number(f.total) - Number(f.totalPagado || 0), 0);

    let costeTotalAño = 0;
    let ventasTotalAño = 0;
    for (const f of margenData) {
      ventasTotalAño += Number(f.baseImponible || 0);
      for (const l of f.lineas) {
        costeTotalAño += (l.articulo?.precioCoste || 0) * Number(l.cantidad);
      }
    }
    const margenBruto = ventasTotalAño > 0 ? ((ventasTotalAño - costeTotalAño) / ventasTotalAño) * 100 : 0;

    const insights: { tipo: string; prioridad: 'alta' | 'media' | 'baja'; titulo: string; descripcion: string; accion?: string; valor?: string }[] = [];

    if (tendenciaVentas < -10) {
      insights.push({
        tipo: 'alerta',
        prioridad: 'alta',
        titulo: 'Ventas en descenso',
        descripcion: `Las ventas han caído un ${Math.abs(tendenciaVentas).toFixed(1)}% respecto al mes anterior (${formatCurrency(ventasActual)} vs ${formatCurrency(ventasAnterior)}).`,
        accion: 'Revisar actividad comercial y campañas de CRM',
        valor: formatCurrency(ventasActual - ventasAnterior),
      });
    } else if (tendenciaVentas > 20) {
      insights.push({
        tipo: 'positivo',
        prioridad: 'baja',
        titulo: 'Crecimiento destacado',
        descripcion: `Las ventas han subido un ${tendenciaVentas.toFixed(1)}% respecto al mes anterior.`,
        valor: `+${formatCurrency(ventasActual - ventasAnterior)}`,
      });
    }

    if (totalVencido > 0) {
      insights.push({
        tipo: 'alerta',
        prioridad: 'alta',
        titulo: `${vencidas.length} facturas vencidas sin cobrar`,
        descripcion: `Hay ${formatCurrency(totalVencido)} en facturas vencidas. Los principales morosos: ${vencidas.slice(0, 3).map(f => f.cliente?.nombre).join(', ')}.`,
        accion: 'Enviar recordatorios de cobro desde Facturas → Recordatorios',
        valor: formatCurrency(totalVencido),
      });
    }

    if (totalPendiente > ventasActual * 2) {
      insights.push({
        tipo: 'advertencia',
        prioridad: 'media',
        titulo: 'Cobros pendientes elevados',
        descripcion: `El total pendiente de cobro (${formatCurrency(totalPendiente)}) supera el doble de las ventas del mes. Esto puede indicar problemas de liquidez.`,
        accion: 'Gestionar cobros activamente o considerar remesas SEPA',
        valor: formatCurrency(totalPendiente),
      });
    }

    if (clientesSinActividad90d.length > 5) {
      insights.push({
        tipo: 'oportunidad',
        prioridad: 'media',
        titulo: `${clientesSinActividad90d.length} clientes inactivos (+90 días)`,
        descripcion: `Hay ${clientesSinActividad90d.length} clientes activos sin facturas en los últimos 90 días: ${clientesSinActividad90d.slice(0, 5).map(c => c.nombre).join(', ')}${clientesSinActividad90d.length > 5 ? '...' : ''}.`,
        accion: 'Crear oportunidades CRM para reactivar estos clientes',
      });
    }

    if (articulosSinVender90d.length > 10) {
      const stockMuerto = articulosSinVender90d.filter(a => (a.stockActual || 0) > 0);
      if (stockMuerto.length > 0) {
        const valorStock = stockMuerto.reduce((s, a) => s + (a.stockActual || 0) * (a.precioVenta || 0), 0);
        insights.push({
          tipo: 'advertencia',
          prioridad: 'media',
          titulo: `${stockMuerto.length} artículos con stock sin vender en 90 días`,
          descripcion: `Stock valorado en ${formatCurrency(valorStock)} sin rotación. Considerar promociones o ajuste de precios.`,
          accion: 'Crear promociones en Almacén → Tarifas',
          valor: formatCurrency(valorStock),
        });
      }
    }

    if (margenBruto < 20 && ventasTotalAño > 0) {
      insights.push({
        tipo: 'alerta',
        prioridad: 'alta',
        titulo: 'Margen bruto bajo',
        descripcion: `El margen bruto del ejercicio es del ${margenBruto.toFixed(1)}%. Se recomienda revisar precios de venta o negociar mejores costes con proveedores.`,
        valor: `${margenBruto.toFixed(1)}%`,
      });
    } else if (margenBruto > 40) {
      insights.push({
        tipo: 'positivo',
        prioridad: 'baja',
        titulo: 'Margen bruto saludable',
        descripcion: `El margen bruto es del ${margenBruto.toFixed(1)}%, por encima de la media del sector.`,
        valor: `${margenBruto.toFixed(1)}%`,
      });
    }

    const concentracion = clientesConFacturas.length > 0
      ? (Number(clientesConFacturas[0]?._sum?.total || 0) / clientesConFacturas.reduce((s, c) => s + Number(c._sum.total || 0), 0)) * 100
      : 0;
    if (concentracion > 40) {
      insights.push({
        tipo: 'advertencia',
        prioridad: 'media',
        titulo: 'Alta concentración en pocos clientes',
        descripcion: `El principal cliente representa el ${concentracion.toFixed(0)}% de la facturación. Diversificar la cartera reduciría el riesgo.`,
        accion: 'Invertir en captación de nuevos clientes vía CRM',
        valor: `${concentracion.toFixed(0)}%`,
      });
    }

    insights.sort((a, b) => {
      const p = { alta: 0, media: 1, baja: 2 };
      return p[a.prioridad] - p[b.prioridad];
    });

    res.json({
      kpis: {
        ventasMes: ventasActual,
        tendencia: tendenciaVentas,
        pendienteCobro: totalPendiente,
        vencido: totalVencido,
        margenBruto,
        clientesActivos: clientesConFacturas.length,
        clientesInactivos: clientesSinActividad90d.length,
        cobrosDelMes: Number(cobrosMes._sum.importe || 0),
      },
      insights,
      clientesSinActividad: clientesSinActividad90d.slice(0, 10),
      articulosSinRotacion: articulosSinVender90d.slice(0, 10),
    });
  } catch (error: any) {
    res.status(500).json({ error: 'Error generando insights: ' + error.message });
  }
});

function formatCurrency(n: number) {
  return new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(n);
}

export default router;
