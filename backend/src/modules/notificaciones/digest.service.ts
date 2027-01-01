import { prisma } from '../../config/database';
import nodemailer from 'nodemailer';

interface DigestData {
  fecha: string;
  empresa: string;
  ventasHoy: { total: number; count: number };
  cobrosHoy: { total: number; count: number };
  facturasEmitidas: { total: number; count: number };
  facturasPendientes: { total: number; count: number };
  facturasVencidas: { total: number; count: number };
  comprasHoy: { total: number; count: number };
  pagosHoy: { total: number; count: number };
  stockBajo: { referencia: string; nombre: string; stockActual: number; stockMinimo: number }[];
  presupuestosPendientes: number;
  vencimientosProximos: { numero: string; cliente: string; importe: number; fecha: string }[];
}

export async function generarDigest(): Promise<DigestData> {
  const hoy = new Date();
  const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const finHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 23, 59, 59);
  const en7Dias = new Date(hoy.getTime() + 7 * 86400000);

  const empresa = await prisma.configEmpresa.findFirst();

  const [facturasHoy, cobros, factPendientes, factVencidas, comprasHoy, pagos, stockBajo, presupPend, vencimientos] = await Promise.all([
    prisma.factura.findMany({ where: { fecha: { gte: inicioHoy, lte: finHoy } } }),
    prisma.cobro.findMany({ where: { fecha: { gte: inicioHoy, lte: finHoy } } }),
    prisma.factura.findMany({ where: { estado: { in: ['EMITIDA', 'PARCIALMENTE_COBRADA'] } } }),
    prisma.factura.findMany({ where: { estado: 'VENCIDA' } }),
    prisma.facturaCompra.findMany({ where: { fecha: { gte: inicioHoy, lte: finHoy } } }),
    prisma.pago.findMany({ where: { fecha: { gte: inicioHoy, lte: finHoy } } }),
    prisma.$queryRaw<any[]>`
      SELECT referencia, nombre, "stockActual", "stockMinimo"
      FROM articulos
      WHERE "controlStock" = true AND activo = true AND "stockActual" <= "stockMinimo" AND "stockMinimo" > 0
      LIMIT 10
    `.catch(() => []),
    prisma.presupuesto.count({ where: { estado: 'BORRADOR' } }),
    prisma.vencimiento.findMany({
      where: { estado: 'PENDIENTE', fechaVencimiento: { lte: en7Dias } },
      include: { factura: { include: { cliente: { select: { nombre: true } } } } },
      orderBy: { fechaVencimiento: 'asc' },
      take: 10,
    }),
  ]);

  return {
    fecha: hoy.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    empresa: empresa?.nombre || 'NEXO ERP',
    ventasHoy: { total: facturasHoy.reduce((s, f) => s + f.total, 0), count: facturasHoy.length },
    cobrosHoy: { total: cobros.reduce((s, c) => s + c.importe, 0), count: cobros.length },
    facturasEmitidas: { total: facturasHoy.reduce((s, f) => s + f.total, 0), count: facturasHoy.length },
    facturasPendientes: { total: factPendientes.reduce((s, f) => s + (f.total - f.totalPagado), 0), count: factPendientes.length },
    facturasVencidas: { total: factVencidas.reduce((s, f) => s + (f.total - f.totalPagado), 0), count: factVencidas.length },
    comprasHoy: { total: comprasHoy.reduce((s, f) => s + f.total, 0), count: comprasHoy.length },
    pagosHoy: { total: pagos.reduce((s, p) => s + p.importe, 0), count: pagos.length },
    stockBajo: stockBajo as any[],
    presupuestosPendientes: presupPend,
    vencimientosProximos: vencimientos.map(v => ({
      numero: v.factura.numeroCompleto,
      cliente: v.factura.cliente?.nombre || '',
      importe: v.importe - v.importePagado,
      fecha: v.fechaVencimiento.toISOString().slice(0, 10),
    })),
  };
}

function generarHTMLDigest(d: DigestData): string {
  const fmt = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';

  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;background:#f8fafc;padding:20px;margin:0">
  <div style="max-width:600px;margin:0 auto;background:#fff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0">
    <div style="background:#1e3a5f;padding:20px 24px;color:#fff">
      <h1 style="margin:0;font-size:18px">${d.empresa} — Resumen diario</h1>
      <p style="margin:4px 0 0;opacity:0.8;font-size:13px">${d.fecha}</p>
    </div>

    <div style="padding:20px 24px">
      <h2 style="font-size:14px;color:#1e3a5f;margin:0 0 12px;border-bottom:2px solid #1e3a5f;padding-bottom:6px">Ventas del día</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <tr><td style="padding:6px 0;color:#64748b">Facturas emitidas</td><td style="text-align:right;font-weight:600">${d.ventasHoy.count} — ${fmt(d.ventasHoy.total)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b">Cobros registrados</td><td style="text-align:right;font-weight:600;color:#16a34a">${d.cobrosHoy.count} — ${fmt(d.cobrosHoy.total)}</td></tr>
      </table>

      <h2 style="font-size:14px;color:#dc2626;margin:20px 0 12px;border-bottom:2px solid #dc2626;padding-bottom:6px">Pendiente de cobro</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <tr><td style="padding:6px 0;color:#64748b">Facturas pendientes</td><td style="text-align:right;font-weight:600">${d.facturasPendientes.count} — ${fmt(d.facturasPendientes.total)}</td></tr>
        <tr style="color:#dc2626"><td style="padding:6px 0">Facturas vencidas</td><td style="text-align:right;font-weight:600">${d.facturasVencidas.count} — ${fmt(d.facturasVencidas.total)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b">Presupuestos pendientes</td><td style="text-align:right;font-weight:600">${d.presupuestosPendientes}</td></tr>
      </table>

      <h2 style="font-size:14px;color:#7c3aed;margin:20px 0 12px;border-bottom:2px solid #7c3aed;padding-bottom:6px">Compras del día</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px">
        <tr><td style="padding:6px 0;color:#64748b">Facturas de compra</td><td style="text-align:right;font-weight:600">${d.comprasHoy.count} — ${fmt(d.comprasHoy.total)}</td></tr>
        <tr><td style="padding:6px 0;color:#64748b">Pagos realizados</td><td style="text-align:right;font-weight:600;color:#dc2626">${d.pagosHoy.count} — ${fmt(d.pagosHoy.total)}</td></tr>
      </table>

      ${d.vencimientosProximos.length > 0 ? `
      <h2 style="font-size:14px;color:#f59e0b;margin:20px 0 12px;border-bottom:2px solid #f59e0b;padding-bottom:6px">Vencimientos próximos (7 días)</h2>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <tr style="background:#f8fafc"><th style="text-align:left;padding:6px;color:#64748b">Factura</th><th style="text-align:left;padding:6px;color:#64748b">Cliente</th><th style="text-align:right;padding:6px;color:#64748b">Importe</th><th style="text-align:right;padding:6px;color:#64748b">Vence</th></tr>
        ${d.vencimientosProximos.map(v => `<tr><td style="padding:6px">${v.numero}</td><td style="padding:6px;color:#475569">${v.cliente}</td><td style="padding:6px;text-align:right;font-weight:600">${fmt(v.importe)}</td><td style="padding:6px;text-align:right;color:#f59e0b">${v.fecha}</td></tr>`).join('')}
      </table>` : ''}

      ${d.stockBajo.length > 0 ? `
      <h2 style="font-size:14px;color:#ef4444;margin:20px 0 12px;border-bottom:2px solid #ef4444;padding-bottom:6px">Alertas de stock bajo</h2>
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        ${d.stockBajo.map(s => `<tr><td style="padding:4px 0;color:#64748b">${s.referencia}</td><td style="padding:4px">${s.nombre}</td><td style="text-align:right;color:#ef4444;font-weight:600">${s.stockActual}/${s.stockMinimo}</td></tr>`).join('')}
      </table>` : ''}
    </div>

    <div style="background:#f8fafc;padding:12px 24px;text-align:center;font-size:11px;color:#94a3b8;border-top:1px solid #e2e8f0">
      Generado automáticamente por NEXO ERP
    </div>
  </div>
</body>
</html>`;
}

export async function enviarDigest(destinatarios: string[]): Promise<{ enviado: boolean; error?: string }> {
  try {
    const config = await prisma.configEmpresa.findFirst() as any;
    if (!config?.smtpHost) return { enviado: false, error: 'SMTP no configurado' };

    const digest = await generarDigest();
    const html = generarHTMLDigest(digest);

    const transporter = nodemailer.createTransport({
      host: config.smtpHost,
      port: config.smtpPort || 587,
      secure: config.smtpPort === 465,
      auth: config.smtpUser ? { user: config.smtpUser, pass: config.smtpPass || '' } : undefined,
    });

    await transporter.sendMail({
      from: config.smtpFrom || config.email || 'noreply@nexo.es',
      to: destinatarios.join(','),
      subject: `[${digest.empresa}] Resumen diario — ${digest.fecha}`,
      html,
    });

    return { enviado: true };
  } catch (e: any) {
    return { enviado: false, error: e.message };
  }
}
