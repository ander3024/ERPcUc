import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

const LOGROS_DEFINIDOS = [
  { nombre: 'Primera venta', tipo: 'VENTAS', icono: 'star', puntos: 20, descripcion: 'Crear tu primera factura', condicion: (stats: any) => stats.facturasTotal >= 1 },
  { nombre: '10 facturas', tipo: 'VENTAS', icono: 'file-text', puntos: 30, descripcion: 'Emitir 10 facturas', condicion: (stats: any) => stats.facturasTotal >= 10 },
  { nombre: '50 facturas', tipo: 'VENTAS', icono: 'files', puntos: 50, descripcion: 'Emitir 50 facturas', condicion: (stats: any) => stats.facturasTotal >= 50 },
  { nombre: '100 facturas', tipo: 'HITO', icono: 'award', puntos: 100, descripcion: 'Emitir 100 facturas', condicion: (stats: any) => stats.facturasTotal >= 100 },
  { nombre: 'Cerrador estrella', tipo: 'VENTAS', icono: 'trophy', puntos: 75, descripcion: 'Ser el que más facturas emitió en un mes', condicion: (stats: any) => stats.esTopFacturas },
  { nombre: 'Cobrador eficiente', tipo: 'COBROS', icono: 'dollar-sign', puntos: 50, descripcion: 'Tasa de cobro superior al 90%', condicion: (stats: any) => stats.tasaCobro > 90 },
  { nombre: 'Captador', tipo: 'CLIENTES', icono: 'users', puntos: 40, descripcion: 'Registrar 5+ clientes nuevos en un mes', condicion: (stats: any) => stats.clientesNuevosMes >= 5 },
  { nombre: 'Racha imparable', tipo: 'PRODUCTIVIDAD', icono: 'zap', puntos: 30, descripcion: '5+ días consecutivos con actividad', condicion: (stats: any) => stats.rachaActual >= 5 },
  { nombre: 'Top vendedor', tipo: 'VENTAS', icono: 'crown', puntos: 100, descripcion: 'Mayor volumen de ventas del mes', condicion: (stats: any) => stats.esTopVentas },
];

router.get('/leaderboard', async (_req: Request, res: Response) => {
  try {
    const puntuaciones = await prisma.puntuacionUsuario.findMany({
      include: { usuario: { select: { id: true, nombre: true, apellidos: true, email: true, rol: true } } },
      orderBy: { puntosTotal: 'desc' }
    });

    const leaderboard = puntuaciones.map((p, i) => ({
      rank: i + 1,
      usuarioId: p.usuarioId,
      nombre: p.usuario.nombre + (p.usuario.apellidos ? ' ' + p.usuario.apellidos : ''),
      email: p.usuario.email,
      rol: p.usuario.rol,
      puntos: p.puntosTotal,
      nivel: p.nivel,
      rachaActual: p.rachaActual,
      mejorRacha: p.mejorRacha,
      ventasMes: p.ventasMes,
      facturasMes: p.facturasMes,
      clientesNuevosMes: p.clientesNuevosMes,
      initials: (p.usuario.nombre?.[0] || '') + (p.usuario.apellidos?.[0] || '')
    }));

    res.json(leaderboard);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/mi-perfil', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) return res.status(401).json({ error: 'No autenticado' });

    let puntuacion = await prisma.puntuacionUsuario.findUnique({ where: { usuarioId: userId } });
    if (!puntuacion) {
      puntuacion = await prisma.puntuacionUsuario.create({ data: { usuarioId: userId } });
    }

    const logros = await prisma.logroUsuario.findMany({
      where: { usuarioId: userId },
      orderBy: { obtenidoAt: 'desc' }
    });

    const nivel = puntuacion.nivel;
    const puntosParaNivel = (n: number) => n * n * 10;
    const puntosNivelActual = puntosParaNivel(nivel);
    const puntosNivelSiguiente = puntosParaNivel(nivel + 1);
    const progresoNivel = puntosNivelSiguiente > puntosNivelActual
      ? Math.min(100, Math.round((puntuacion.puntosTotal - puntosNivelActual) / (puntosNivelSiguiente - puntosNivelActual) * 100))
      : 100;

    const allPuntuaciones = await prisma.puntuacionUsuario.findMany({ orderBy: { puntosTotal: 'desc' } });
    const rank = allPuntuaciones.findIndex(p => p.usuarioId === userId) + 1;

    res.json({
      ...puntuacion,
      logros,
      progresoNivel,
      puntosNivelSiguiente,
      rank,
      totalUsuarios: allPuntuaciones.length
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/logros', async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    const obtenidos = await prisma.logroUsuario.findMany({
      where: { usuarioId: userId },
      select: { nombre: true, obtenidoAt: true }
    });

    const obtenidosMap = new Map(obtenidos.map(l => [l.nombre, l.obtenidoAt]));

    const todosLogros = LOGROS_DEFINIDOS.map(l => ({
      nombre: l.nombre,
      tipo: l.tipo,
      icono: l.icono,
      puntos: l.puntos,
      descripcion: l.descripcion,
      obtenido: obtenidosMap.has(l.nombre),
      obtenidoAt: obtenidosMap.get(l.nombre) || null
    }));

    res.json(todosLogros);
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.post('/recalcular', async (_req: Request, res: Response) => {
  try {
    const usuarios = await prisma.usuario.findMany({ where: { activo: true }, select: { id: true } });
    const ahora = new Date();
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0, 23, 59, 59);

    const statsUsuarios: any[] = [];

    for (const u of usuarios) {
      const [facturasTotal, facturasMes, ventasMes, cobrosTotal, cobrosMes, clientesNuevosMes] = await Promise.all([
        prisma.factura.count({ where: { creadorId: u.id, estado: { not: 'ANULADA' } } }),
        prisma.factura.count({ where: { creadorId: u.id, estado: { not: 'ANULADA' }, fecha: { gte: inicioMes, lte: finMes } } }),
        prisma.factura.aggregate({ where: { creadorId: u.id, estado: { not: 'ANULADA' }, fecha: { gte: inicioMes, lte: finMes } }, _sum: { total: true } }),
        prisma.cobro.count({ where: { estado: 'PAGADO' } }),
        prisma.cobro.count({ where: { estado: 'PAGADO', fecha: { gte: inicioMes, lte: finMes } } }),
        prisma.cliente.count({ where: { createdAt: { gte: inicioMes, lte: finMes } } })
      ]);

      const totalFacturasUsuario = await prisma.factura.aggregate({
        where: { creadorId: u.id, estado: { not: 'ANULADA' } },
        _sum: { total: true, totalPagado: true }
      });

      const totalVentas = Number(totalFacturasUsuario._sum.total || 0);
      const totalPagado = Number(totalFacturasUsuario._sum.totalPagado || 0);
      const tasaCobro = totalVentas > 0 ? (totalPagado / totalVentas * 100) : 0;

      const puntos = facturasTotal * 5 + cobrosTotal * 3 + clientesNuevosMes * 10;
      const nivel = Math.max(1, Math.floor(Math.sqrt(puntos / 10)));

      statsUsuarios.push({
        usuarioId: u.id,
        facturasTotal,
        facturasMes,
        ventasMes: Number(ventasMes._sum.total || 0),
        cobrosMes,
        clientesNuevosMes,
        tasaCobro,
        puntos,
        nivel,
        rachaActual: 0,
        mejorRacha: 0
      });
    }

    const maxFacturasMes = Math.max(...statsUsuarios.map(s => s.facturasMes));
    const maxVentasMes = Math.max(...statsUsuarios.map(s => s.ventasMes));

    for (const stats of statsUsuarios) {
      stats.esTopFacturas = stats.facturasMes > 0 && stats.facturasMes === maxFacturasMes;
      stats.esTopVentas = stats.ventasMes > 0 && stats.ventasMes === maxVentasMes;

      await prisma.puntuacionUsuario.upsert({
        where: { usuarioId: stats.usuarioId },
        create: {
          usuarioId: stats.usuarioId,
          puntosTotal: stats.puntos,
          nivel: stats.nivel,
          rachaActual: stats.rachaActual,
          mejorRacha: stats.mejorRacha,
          ventasMes: stats.ventasMes,
          facturasMes: stats.facturasMes,
          clientesNuevosMes: stats.clientesNuevosMes
        },
        update: {
          puntosTotal: stats.puntos,
          nivel: stats.nivel,
          ventasMes: stats.ventasMes,
          facturasMes: stats.facturasMes,
          clientesNuevosMes: stats.clientesNuevosMes
        }
      });

      const logrosExistentes = await prisma.logroUsuario.findMany({
        where: { usuarioId: stats.usuarioId },
        select: { nombre: true }
      });
      const logrosSet = new Set(logrosExistentes.map(l => l.nombre));

      for (const logro of LOGROS_DEFINIDOS) {
        if (!logrosSet.has(logro.nombre) && logro.condicion(stats)) {
          await prisma.logroUsuario.create({
            data: {
              usuarioId: stats.usuarioId,
              tipo: logro.tipo,
              nombre: logro.nombre,
              descripcion: logro.descripcion,
              icono: logro.icono,
              puntos: logro.puntos
            }
          });
          await prisma.puntuacionUsuario.update({
            where: { usuarioId: stats.usuarioId },
            data: { puntosTotal: { increment: logro.puntos } }
          });
        }
      }
    }

    res.json({ ok: true, recalculados: statsUsuarios.length });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

router.get('/estadisticas-equipo', async (_req: Request, res: Response) => {
  try {
    const ahora = new Date();
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1);
    const finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0, 23, 59, 59);

    const [ventasTotales, totalUsuarios, puntuaciones] = await Promise.all([
      prisma.factura.aggregate({
        where: { estado: { not: 'ANULADA' }, fecha: { gte: inicioMes, lte: finMes } },
        _sum: { total: true },
        _count: true
      }),
      prisma.usuario.count({ where: { activo: true } }),
      prisma.puntuacionUsuario.findMany({
        include: { usuario: { select: { nombre: true, apellidos: true } } },
        orderBy: { puntosTotal: 'desc' },
        take: 1
      })
    ]);

    const totalVentas = Number(ventasTotales._sum.total || 0);
    const mejor = puntuaciones[0];

    res.json({
      ventasTotalesMes: totalVentas,
      facturasMes: ventasTotales._count,
      totalUsuarios,
      promedioVentasPorPersona: totalUsuarios > 0 ? totalVentas / totalUsuarios : 0,
      mejorPerformance: mejor ? {
        nombre: mejor.usuario.nombre + (mejor.usuario.apellidos ? ' ' + mejor.usuario.apellidos : ''),
        puntos: mejor.puntosTotal,
        nivel: mejor.nivel
      } : null
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
