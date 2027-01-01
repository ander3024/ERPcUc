import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import os from 'os';

const router = Router();
const prisma = new PrismaClient();

router.get('/health', async (_req: Request, res: Response) => {
  const checks: Record<string, { ok: boolean; ms?: number; error?: string }> = {};

  const t0 = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    checks.database = { ok: true, ms: Date.now() - t0 };
  } catch (e: any) {
    checks.database = { ok: false, ms: Date.now() - t0, error: e.message };
  }

  const t1 = Date.now();
  try {
    const { redis } = require('../../config/redis');
    await redis.ping();
    checks.redis = { ok: true, ms: Date.now() - t1 };
  } catch (e: any) {
    checks.redis = { ok: false, ms: Date.now() - t1, error: e.message };
  }

  const allOk = Object.values(checks).every(c => c.ok);
  res.status(allOk ? 200 : 503).json({
    status: allOk ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    checks,
  });
});

router.get('/info', async (_req: Request, res: Response) => {
  try {
    const [
      totalClientes, totalArticulos, totalFacturas, totalUsuarios,
      totalPresupuestos, totalPedidos, totalAlbaranes, totalProveedores,
    ] = await Promise.all([
      prisma.cliente.count(),
      prisma.articulo.count(),
      prisma.factura.count(),
      prisma.usuario.count(),
      prisma.presupuesto.count(),
      prisma.pedidoVenta.count(),
      prisma.albaranVenta.count(),
      prisma.proveedor.count(),
    ]);

    const uptime = process.uptime();
    const memoria = process.memoryUsage();

    res.json({
      version: '2.0.0',
      nombre: 'NEXO ERP',
      entorno: process.env.NODE_ENV || 'production',
      uptime: {
        seconds: Math.floor(uptime),
        formatted: `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m`,
      },
      sistema: {
        plataforma: os.platform(),
        arch: os.arch(),
        cpus: os.cpus().length,
        memoriaTotal: `${Math.round(os.totalmem() / 1024 / 1024)}MB`,
        memoriaLibre: `${Math.round(os.freemem() / 1024 / 1024)}MB`,
        nodeVersion: process.version,
      },
      proceso: {
        heapUsed: `${Math.round(memoria.heapUsed / 1024 / 1024)}MB`,
        heapTotal: `${Math.round(memoria.heapTotal / 1024 / 1024)}MB`,
        rss: `${Math.round(memoria.rss / 1024 / 1024)}MB`,
      },
      datos: {
        clientes: totalClientes,
        articulos: totalArticulos,
        facturas: totalFacturas,
        presupuestos: totalPresupuestos,
        pedidos: totalPedidos,
        albaranes: totalAlbaranes,
        proveedores: totalProveedores,
        usuarios: totalUsuarios,
      },
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/estadisticas-bd', async (_req: Request, res: Response) => {
  try {
    const tablas = await prisma.$queryRaw<any[]>`
      SELECT schemaname, tablename,
        pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) as tamano,
        pg_total_relation_size(schemaname || '.' || tablename) as bytes
      FROM pg_tables
      WHERE schemaname = 'public'
      ORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC
      LIMIT 30
    `;

    const dbSize = await prisma.$queryRaw<[{ size: string }]>`
      SELECT pg_size_pretty(pg_database_size(current_database())) as size
    `;

    res.json({
      tamanoTotal: (dbSize as any)[0]?.size || 'N/A',
      tablas: tablas.map((t: any) => ({
        tabla: t.tablename,
        tamano: t.tamano,
        bytes: Number(t.bytes),
      })),
    });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
