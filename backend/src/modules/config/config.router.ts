import { Router, Response } from 'express';

import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { getEmailConfig, saveEmailConfig, testEmail, enviarFactura, enviarDocumento, getPlantillas, getPlantillaTipo, savePlantillaTipo, getPlantilla, savePlantilla } from './email.controller';
import { redis } from '../../config/redis';

const router = Router();
const prisma = new PrismaClient();

// ── ONBOARDING ──────────────────────────────────────────────

// GET /config/onboarding-estado
router.get('/onboarding-estado', async (req: any, res: Response) => {
  try {
    const [empresa, clientes, articulos, facturas] = await Promise.all([
      prisma.configEmpresa.findFirst().catch(() => null),
      prisma.cliente.count(),
      prisma.articulo.count(),
      prisma.factura.count(),
    ]);

    const pasos = {
      empresa: !!empresa,
      primerCliente: clientes > 0,
      primerArticulo: articulos > 0,
      primeraFactura: facturas > 0,
    };

    const completados = Object.values(pasos).filter(Boolean).length;
    const porcentaje = Math.round((completados / Object.keys(pasos).length) * 100);

    res.json({
      completado: porcentaje === 100,
      pasos,
      porcentaje,
    });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo estado de onboarding' });
  }
});

// ── CONFIG EMPRESA ──────────────────────────────────────────

// GET /config
router.get('/', async (req: any, res: Response) => {
  try {
    let config = await prisma.configEmpresa.findFirst();
    if (!config) {
      config = await prisma.configEmpresa.create({
        data: { nombre: 'Mi Empresa', cif: 'B00000000', ejercicioActual: new Date().getFullYear() },
      });
    }
    res.json(config);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /config
router.put('/', async (req: any, res: Response) => {
  try {
    if (!['SUPERADMIN', 'ADMIN'].includes(req.user?.rol)) {
      return res.status(403).json({ error: 'Sin permisos' });
    }
    let config = await prisma.configEmpresa.findFirst();
    const data = { ...req.body };
    delete data.id; delete data.createdAt; delete data.updatedAt;
    if (data.contadorFactura) data.contadorFactura = parseInt(data.contadorFactura);
    if (data.contadorPresup) data.contadorPresup = parseInt(data.contadorPresup);
    if (data.contadorPedido) data.contadorPedido = parseInt(data.contadorPedido);
    if (data.ejercicioActual) data.ejercicioActual = parseInt(data.ejercicioActual);

    if (config) {
      config = await prisma.configEmpresa.update({ where: { id: config.id }, data });
    } else {
      config = await prisma.configEmpresa.create({ data });
    }
    res.json(config);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── USUARIOS ────────────────────────────────────────────────

// GET /config/usuarios
router.get('/usuarios', async (req: any, res: Response) => {
  try {
    if (!['SUPERADMIN', 'ADMIN'].includes(req.user?.rol)) {
      return res.status(403).json({ error: 'Sin permisos' });
    }
    const usuarios = await prisma.usuario.findMany({
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
      select: {
        id: true, email: true, nombre: true, apellidos: true,
        telefono: true, rol: true, activo: true, createdAt: true,
        ultimoAcceso: true,
      },
    });
    res.json(usuarios);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /config/usuarios
router.post('/usuarios', async (req: any, res: Response) => {
  try {
    if (!['SUPERADMIN', 'ADMIN'].includes(req.user?.rol)) {
      return res.status(403).json({ error: 'Sin permisos' });
    }
    const { email, password, nombre, apellidos, rol, telefono } = req.body;
    if (!email || !password || !nombre) {
      return res.status(400).json({ error: 'Email, contraseña y nombre son obligatorios' });
    }
    const existe = await prisma.usuario.findUnique({ where: { email } });
    if (existe) return res.status(400).json({ error: 'El email ya está registrado' });

    const hash = await bcrypt.hash(password, 12);
    const usuario = await prisma.usuario.create({
      data: { email, password: hash, nombre, apellidos: apellidos || '', rol: rol || 'EMPLEADO', telefono },
      select: { id: true, email: true, nombre: true, apellidos: true, rol: true, activo: true },
    });
    res.status(201).json(usuario);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /config/usuarios/:id
router.put('/usuarios/:id', async (req: any, res: Response) => {
  try {
    if (!['SUPERADMIN', 'ADMIN'].includes(req.user?.rol)) {
      return res.status(403).json({ error: 'Sin permisos' });
    }
    const { password, ...rest } = req.body;
    const data: any = { ...rest };
    delete data.id; delete data.createdAt; delete data.email;

    if (password && password.length >= 6) {
      data.password = await bcrypt.hash(password, 12);
    }

    const usuario = await prisma.usuario.update({
      where: { id: req.params.id },
      data,
      select: { id: true, email: true, nombre: true, apellidos: true, rol: true, activo: true },
    });
    res.json(usuario);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PATCH /config/usuarios/:id/toggle
router.patch('/usuarios/:id/toggle', async (req: any, res: Response) => {
  try {
    if (!['SUPERADMIN', 'ADMIN'].includes(req.user?.rol)) {
      return res.status(403).json({ error: 'Sin permisos' });
    }
    const u = await prisma.usuario.findUnique({ where: { id: req.params.id } });
    if (!u) return res.status(404).json({ error: 'No encontrado' });
    if (u.id === req.user?.id) return res.status(400).json({ error: 'No puedes desactivarte a ti mismo' });

    const updated = await prisma.usuario.update({
      where: { id: req.params.id },
      data: { activo: !u.activo },
      select: { id: true, activo: true, nombre: true },
    });
    res.json(updated);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── EMAIL / SMTP ──────────────────────────────────────────
router.get('/email', getEmailConfig);
router.put('/email', saveEmailConfig);
router.post('/email/test', testEmail);
router.post('/facturas/:id/enviar', enviarFactura);
router.post('/documentos/:tipo/:id/enviar', enviarDocumento);

// ── PLANTILLAS (multi-tipo) ──────────────────────────────
router.get('/plantillas', getPlantillas);       // GET all types
router.get('/plantillas/:tipo', getPlantillaTipo);  // GET specific type
router.put('/plantillas/:tipo', savePlantillaTipo); // PUT specific type

// ── PREVIEW DOCUMENTO (HTML para impresión) ─────────────────

const fmtEur = (n: number) => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' }).format(n || 0);
const fmtFecha = (d: any) => d ? new Date(d).toLocaleDateString('es-ES') : '—';
const TIPO_LABELS: Record<string, string> = { factura: 'FACTURA', presupuesto: 'PRESUPUESTO', pedido: 'PEDIDO DE VENTA', albaran: 'ALBARÁN DE ENTREGA' };
const PLANTILLA_KEY_PREFIX = 'erp:plantilla:';

function generarHTMLDocumento(cfg: any, tipo: string, doc: any): string {
  const tipoLabel = TIPO_LABELS[tipo] || tipo.toUpperCase();
  const num = doc.numeroCompleto || doc.numero || '---';
  const lineas = doc.lineas || [];

  const en = cfg.nombre || 'Mi Empresa';
  const ec = cfg.cif || '';
  const ed = cfg.direccion || '';
  const ecp = cfg.codigoPostal || '';
  const eci = cfg.ciudad || '';
  const et = cfg.telefono || '';
  const ee = cfg.email || '';

  const logo = cfg.logo || '';
  const cp = cfg.colorPrimario || '#1e3a5f';
  const ca = cfg.colorSecundario || '#2563eb';
  const ct = cfg.colorTexto || '#1a1a2e';
  const fuente = cfg.fuente || 'Helvetica Neue';
  const textoPie = cfg.textoPie || '';
  const textoCabecera = cfg.textoCabecera || '';
  const textoLegal = cfg.textoLegal || '';
  const iban = cfg.iban || '';
  const mostrarIban = cfg.mostrarIban !== false;
  const mostrarNotas = cfg.mostrarNotas !== false;
  const mostrarCondicionesPago = cfg.mostrarCondicionesPago !== false;

  const base = doc.baseImponible || lineas.reduce((s: number, l: any) => s + Number(l.baseLinea || 0), 0);
  const irpf = Number(doc.totalIrpf || 0);
  const retencion = Number(doc.retencion || 0);
  const importeRetencion = Number(doc.importeRetencion || 0);
  const total = Number(doc.total || 0);

  const ivaMap: Record<number, { base: number; cuota: number }> = {};
  lineas.forEach((l: any) => {
    const rate = l.tipoIva !== undefined && l.tipoIva !== null ? Number(l.tipoIva) : 21;
    if (!ivaMap[rate]) ivaMap[rate] = { base: 0, cuota: 0 };
    ivaMap[rate].base += Number(l.baseLinea || 0);
    ivaMap[rate].cuota += Number(l.ivaLinea || 0);
  });
  const ivaRates = Object.entries(ivaMap).filter(([rate]) => Number(rate) > 0).sort((a, b) => Number(a[0]) - Number(b[0]));
  const fechaPrincipal = doc.fecha || doc.fechaEmision || doc.createdAt;

  const logoHtml = logo
    ? `<img class="company-logo" src="${logo}" alt="Logo">`
    : '';

  const lineasHtml = lineas.map((l: any, idx: number) => {
    const desc = l.descripcion || l.articulo?.nombre || '---';
    const ref = l.articulo?.referencia || l.referencia || '';
    const qty = Number(l.cantidad || 0);
    const precio = Number(l.precioUnitario || 0);
    const dto = Number(l.descuento || 0);
    const iva = l.tipoIva || 21;
    const totalL = Number(l.totalLinea || 0);
    return `<tr style="${idx % 2 === 1 ? 'background:#f9fafc;' : ''}">
      <td style="padding:8px 10px;border-bottom:1px solid #d1dbe8;vertical-align:top"><div class="line-description">${desc}</div>${ref ? '<div class="line-ref">' + ref + '</div>' : ''}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #d1dbe8;text-align:right;font-size:9pt">${ref}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #d1dbe8;text-align:right;font-size:9pt">${qty.toLocaleString('es-ES')}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #d1dbe8;text-align:right;font-size:9pt">${fmtEur(precio)}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #d1dbe8;text-align:right;font-size:9pt">${dto > 0 ? dto + '%' : '---'}</td>
      <td style="padding:8px 10px;border-bottom:1px solid #d1dbe8;text-align:right;font-size:9pt">${iva}%</td>
      <td style="padding:8px 10px;border-bottom:1px solid #d1dbe8;text-align:right;font-size:9pt;font-weight:600">${fmtEur(totalL)}</td>
    </tr>`;
  }).join('');

  const ivaHtml = ivaRates.map(([rate, g]) =>
    `<div class="totals-row"><span class="totals-label">IVA ${rate}% s/ ${fmtEur(g.base)}</span><span>${fmtEur(g.cuota)}</span></div>`
  ).join('');

  let extraDates = '';
  if (tipo === 'factura' && doc.fechaVencimiento) extraDates += `<br><strong>Vencimiento:</strong> ${fmtFecha(doc.fechaVencimiento)}`;
  if (tipo === 'presupuesto' && doc.fechaValidez) extraDates += `<br><strong>Valido hasta:</strong> ${fmtFecha(doc.fechaValidez)}`;
  if (tipo === 'pedido' && doc.fechaEntrega) extraDates += `<br><strong>Entrega:</strong> ${fmtFecha(doc.fechaEntrega)}`;

  let bottomLeft = '';
  if (mostrarNotas && doc.observaciones) {
    bottomLeft = `<div class="info-box"><div class="info-box-label">Observaciones</div><div class="info-box-content">${doc.observaciones}</div></div>`;
  } else {
    bottomLeft = `<div class="info-box"><div class="info-box-label">Observaciones</div><div class="info-box-content" style="color:#94a3b8">---</div></div>`;
  }

  let bottomRight = '';
  if (mostrarIban && iban) {
    bottomRight = `<div class="info-box"><div class="info-box-label">Datos bancarios</div><div class="info-box-content"><strong>Titular:</strong> ${en}<br><span class="iban">${iban}</span></div></div>`;
  } else if (mostrarCondicionesPago && doc.formaPago?.nombre) {
    bottomRight = `<div class="info-box"><div class="info-box-label">Condiciones de pago</div><div class="info-box-content"><strong>Forma de pago:</strong> ${doc.formaPago.nombre}</div></div>`;
  } else {
    bottomRight = `<div class="info-box"><div class="info-box-label">Informacion</div><div class="info-box-content" style="color:#94a3b8">---</div></div>`;
  }

  const firmaHtml = tipo === 'albaran' ? `
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:32px;padding:0 32px;margin:30px 0 20px 0">
      <div style="border-top:2px solid #d1dbe8;padding-top:8px;text-align:center"><div style="height:60px"></div><div style="font-size:8pt;color:#64748b">Firma y sello del emisor</div></div>
      <div style="border-top:2px solid #d1dbe8;padding-top:8px;text-align:center"><div style="height:60px"></div><div style="font-size:8pt;color:#64748b">Firma y sello del receptor - Fecha: ___/___/______</div></div>
    </div>` : '';

  const presupuestoNote = tipo === 'presupuesto'
    ? `<div style="padding:0 32px;margin-bottom:16px"><div style="background:#fffbeb;border-left:4px solid #f59e0b;border-radius:0 6px 6px 0;padding:10px 14px;font-size:8.5pt;color:#78350f">Este presupuesto tiene caracter orientativo y no constituye compromiso de venta hasta su aceptacion por escrito.</div></div>`
    : '';

  const docId = doc.id || '';
  const clienteNombre = doc.cliente?.nombre || doc.nombreCliente || '---';

  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
<title>${tipoLabel} ${num} - ${clienteNombre}</title>
<style>
  @page { size: A4; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: '${fuente}', 'Helvetica Neue', Arial, sans-serif; font-size: 10pt; color: ${ct}; background: white; line-height: 1.5; }
  :root { --cp: ${cp}; --ca: ${ca}; --cl: #f0f4f8; --cb: #d1dbe8; }

  .toolbar { position:fixed;top:0;right:0;left:0;background:#1e293b;color:#fff;padding:10px 24px;display:flex;align-items:center;gap:12px;z-index:1000;box-shadow:0 2px 8px rgba(0,0,0,0.3) }
  .toolbar-title { font-weight:600;flex:1;font-size:13px }
  .toolbar-btn { padding:7px 18px;border-radius:5px;border:none;cursor:pointer !important;font-size:13px;font-weight:600;transition:opacity 0.15s,transform 0.1s;display:inline-flex;align-items:center;gap:6px;color:#fff }
  .toolbar-btn:hover { opacity:0.85;transform:translateY(-1px) }
  .toolbar-btn:active { transform:translateY(0) }
  .toolbar-btn:disabled { opacity:0.5;cursor:not-allowed !important }
  .btn-print { background:#2563eb }
  .btn-email { background:#16a34a }
  .btn-download { background:#7c3aed }
  .btn-close { background:#374151 }
  @media print { .toolbar { display:none !important } }

  .document-wrapper { padding-top:52px }
  @media print { .document-wrapper { padding-top:0 } }

  .header { display:flex;justify-content:space-between;align-items:flex-start;padding:28px 32px 20px 32px;border-bottom:3px solid var(--cp);margin-bottom:0 }
  .header-left { flex:1 }
  .company-logo { max-height:55px;max-width:180px;margin-bottom:10px;object-fit:contain;display:block }
  .company-name { font-size:14pt;font-weight:700;color:var(--cp);margin-bottom:2px }
  .company-info { font-size:8.5pt;color:#64748b;line-height:1.6 }
  .header-right { text-align:right }
  .doc-type { font-size:22pt;font-weight:800;color:var(--cp);letter-spacing:-0.5px;text-transform:uppercase }
  .doc-number { font-size:12pt;color:var(--ca);font-weight:600;margin-top:2px;font-family:'Courier New',monospace }
  .doc-meta { font-size:8.5pt;color:#64748b;margin-top:6px;line-height:1.7 }

  .doc-banner { background:var(--cp);color:#fff;padding:8px 32px;display:flex;justify-content:space-between;font-size:8.5pt;margin-bottom:20px;-webkit-print-color-adjust:exact;print-color-adjust:exact }
  .doc-banner span { opacity:0.85 }
  .doc-banner strong { opacity:1 }

  .parties-grid { display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:0 32px;margin-bottom:20px }
  .party-box { border:1px solid var(--cb);border-radius:6px;padding:14px 16px;background:var(--cl) }
  .party-box-label { font-size:7pt;text-transform:uppercase;letter-spacing:1px;color:var(--ca);font-weight:700;margin-bottom:8px }
  .party-name { font-size:11pt;font-weight:700;color:var(--cp);margin-bottom:4px }
  .party-info { font-size:8.5pt;color:${ct};line-height:1.6 }
  .party-nif { font-size:8pt;color:#64748b;margin-top:4px }

  .lines-section { padding:0 32px;margin-bottom:20px }
  .lines-table { width:100%;border-collapse:collapse;font-size:9pt }
  .lines-table thead tr { background:var(--cp);-webkit-print-color-adjust:exact;print-color-adjust:exact }
  .lines-table thead th { padding:9px 10px;text-align:left;font-weight:600;font-size:8pt;text-transform:uppercase;letter-spacing:0.5px;color:#fff }
  .lines-table thead th:not(:first-child) { text-align:right }
  .line-description { font-weight:500;color:${ct} }
  .line-ref { font-size:7.5pt;color:#64748b;font-family:monospace }

  .totals-section { padding:0 32px;display:flex;justify-content:flex-end;margin-bottom:20px }
  .totals-box { width:300px;border:1px solid var(--cb);border-radius:6px;overflow:hidden }
  .totals-row { display:flex;justify-content:space-between;padding:7px 16px;font-size:9pt;border-bottom:1px solid var(--cb) }
  .totals-row:last-child { border-bottom:none }
  .totals-row.total-final { background:var(--cp);color:#fff;font-weight:700;font-size:11pt;padding:10px 16px;-webkit-print-color-adjust:exact;print-color-adjust:exact }
  .totals-label { color:#64748b }
  .totals-row.total-final .totals-label { color:rgba(255,255,255,0.8) }

  .bottom-section { display:grid;grid-template-columns:1fr 1fr;gap:16px;padding:0 32px;margin-bottom:20px }
  .info-box { border:1px solid var(--cb);border-radius:6px;padding:12px 14px }
  .info-box-label { font-size:7pt;text-transform:uppercase;letter-spacing:1px;color:var(--ca);font-weight:700;margin-bottom:6px }
  .info-box-content { font-size:9pt;line-height:1.6 }
  .iban { font-family:'Courier New',monospace;font-size:9.5pt;font-weight:600 }

  .footer { padding:10px 32px;border-top:2px solid var(--cp);display:flex;justify-content:space-between;align-items:center;font-size:7.5pt;color:#64748b;background:#fff;margin-top:auto }
  .footer-company { font-weight:600;color:var(--cp) }

  @media print {
    body { print-color-adjust:exact;-webkit-print-color-adjust:exact }
    .no-print { display:none !important }
  }
</style>
</head><body>

<div class="toolbar no-print">
  <span class="toolbar-title">${tipoLabel} ${num} - ${clienteNombre}</span>
  <button class="toolbar-btn btn-print" onclick="doImprimir()">Imprimir</button>
  <button class="toolbar-btn btn-email" onclick="doEnviarEmail()">Enviar por email</button>
  <button class="toolbar-btn btn-download" onclick="doDescargar()">Descargar PDF</button>
  <button class="toolbar-btn btn-close" onclick="doCerrar()">Cerrar</button>
</div>

<div class="document-wrapper">

<div class="header">
  <div class="header-left">
    ${logoHtml}
    <div class="company-name">${en}</div>
    <div class="company-info">
      ${ec ? 'CIF: ' + ec + '<br>' : ''}${ed ? ed + '<br>' : ''}${ecp || eci ? (ecp + ' ' + eci).trim() + '<br>' : ''}${et ? 'Tel: ' + et : ''}${et && ee ? ' - ' : ''}${ee}
    </div>
  </div>
  <div class="header-right">
    <div class="doc-type">${tipoLabel}</div>
    <div class="doc-number">${num}</div>
    ${textoCabecera ? `<div style="margin-top:4px;font-size:8pt;color:#94a3b8;max-width:220px">${textoCabecera}</div>` : ''}
    <div class="doc-meta">
      Fecha: ${fmtFecha(fechaPrincipal)}
      ${extraDates}
    </div>
  </div>
</div>

<div class="doc-banner">
  <span>Documento emitido por <strong>${en}</strong></span>
  <span>Fecha emision: <strong>${fmtFecha(fechaPrincipal)}</strong></span>
</div>

<div class="parties-grid">
  <div class="party-box">
    <div class="party-box-label">Cliente / Destinatario</div>
    <div class="party-name">${clienteNombre}</div>
    <div class="party-info">
      ${doc.cliente?.direccion ? doc.cliente.direccion + '<br>' : ''}
      ${doc.cliente?.codigoPostal || doc.cliente?.ciudad ? ((doc.cliente?.codigoPostal || '') + ' ' + (doc.cliente?.ciudad || '')).trim() + '<br>' : ''}
      ${doc.cliente?.email ? doc.cliente.email : ''}${doc.cliente?.telefono ? '<br>Tel: ' + doc.cliente.telefono : ''}
    </div>
    ${doc.cliente?.cifNif || doc.cifNif ? '<div class="party-nif">NIF/CIF: ' + (doc.cliente?.cifNif || doc.cifNif) + '</div>' : ''}
  </div>
  <div class="party-box">
    <div class="party-box-label">Datos del documento</div>
    <div class="party-info">
      <strong>N.:</strong> ${num}<br>
      <strong>Fecha:</strong> ${fmtFecha(fechaPrincipal)}<br>
      ${doc.formaPago?.nombre ? '<strong>Forma de pago:</strong> ' + doc.formaPago.nombre + '<br>' : ''}
      ${doc.agente?.nombre ? '<strong>Agente:</strong> ' + doc.agente.nombre + '<br>' : ''}
      ${tipo === 'factura' && doc.fechaVencimiento ? '<strong>Vencimiento:</strong> ' + fmtFecha(doc.fechaVencimiento) + '<br>' : ''}
      ${tipo === 'presupuesto' && doc.fechaValidez ? '<strong>Valido hasta:</strong> ' + fmtFecha(doc.fechaValidez) + '<br>' : ''}
      ${tipo === 'pedido' && doc.fechaEntrega ? '<strong>Fecha entrega:</strong> ' + fmtFecha(doc.fechaEntrega) + '<br>' : ''}
    </div>
  </div>
</div>

${presupuestoNote}

<div class="lines-section">
  <table class="lines-table">
    <thead><tr>
      <th style="width:36%">Descripcion</th>
      <th style="width:9%;text-align:right">Ref./SKU</th>
      <th style="width:8%;text-align:right">Cant.</th>
      <th style="width:12%;text-align:right">Precio unit.</th>
      <th style="width:9%;text-align:right">Dto.</th>
      <th style="width:9%;text-align:right">IVA</th>
      <th style="width:13%;text-align:right">Total</th>
    </tr></thead>
    <tbody>${lineasHtml}</tbody>
  </table>
</div>

<div class="totals-section">
  <div class="totals-box">
    <div class="totals-row"><span class="totals-label">Base imponible</span><span>${fmtEur(base)}</span></div>
    ${ivaHtml}
    ${irpf > 0 ? `<div class="totals-row"><span class="totals-label">IRPF</span><span style="color:#dc2626">-${fmtEur(irpf)}</span></div>` : ''}
    ${retencion > 0 ? `<div class="totals-row"><span class="totals-label">Retencion IRPF (${retencion}%)</span><span style="color:#dc2626">-${fmtEur(importeRetencion)}</span></div>` : ''}
    <div class="totals-row total-final"><span class="totals-label">${retencion > 0 ? 'TOTAL A PAGAR' : 'TOTAL'}</span><span>${fmtEur(total)}</span></div>
  </div>
</div>

<div class="bottom-section">
  ${bottomLeft}
  ${bottomRight}
</div>

${firmaHtml}
${textoPie ? `<div style="text-align:center;padding:0 32px;margin-bottom:16px;font-size:8pt;color:#94a3b8;line-height:1.6">${textoPie}</div>` : ''}

<div class="footer">
  <span class="footer-company">${en}</span>
  <span>${textoLegal || (ec ? 'CIF: ' + ec + ' - ' : '') + (ed ? ed : '')}</span>
  <span>${tipoLabel} n. ${num}</span>
</div>

</div>

<script>
function doImprimir() {
  window.print();
}

function doDescargar() {
  var tituloOriginal = document.title;
  window.print();
  setTimeout(function() { document.title = tituloOriginal; }, 1000);
}

function doEnviarEmail() {
  var urlParams = new URLSearchParams(window.location.search);
  var token = urlParams.get('token');
  if (!token) {
    alert('Error: no se encontro el token de autenticacion. Abre de nuevo la vista previa desde NEXO.');
    return;
  }
  var pathParts = window.location.pathname.split('/');
  var tipo = pathParts[pathParts.length - 2];
  var id = pathParts[pathParts.length - 1];

  var btnEmail = document.querySelector('.btn-email');
  var textoOriginal = btnEmail.innerHTML;
  btnEmail.innerHTML = 'Enviando...';
  btnEmail.disabled = true;

  fetch('/api/config/documentos/' + tipo + '/' + id + '/enviar', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + token,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({})
  })
  .then(function(r) { return r.json(); })
  .then(function(data) {
    if (data.ok || data.success) {
      btnEmail.innerHTML = 'Enviado';
      btnEmail.style.background = '#16a34a';
      setTimeout(function() {
        btnEmail.innerHTML = textoOriginal;
        btnEmail.disabled = false;
        btnEmail.style.background = '';
      }, 3000);
      alert('Email enviado correctamente a: ' + (data.enviado_a || data.message || 'el cliente'));
    } else {
      btnEmail.innerHTML = textoOriginal;
      btnEmail.disabled = false;
      var msg = data.error || data.message || 'Error desconocido';
      if (msg.indexOf('SMTP') >= 0 || msg.indexOf('config') >= 0) {
        alert('Para enviar emails configura el servidor SMTP en:\\nNEXO > Configuracion > Email');
      } else {
        alert('Error al enviar: ' + msg);
      }
    }
  })
  .catch(function(err) {
    btnEmail.innerHTML = textoOriginal;
    btnEmail.disabled = false;
    alert('Error de conexion: ' + err.message);
  });
}

function doCerrar() {
  window.close();
  setTimeout(function() { window.location.href = '/'; }, 300);
}

document.addEventListener('keydown', function(e) {
  if (e.key === 'Escape') doCerrar();
  if (e.ctrlKey && e.key === 'p') { e.preventDefault(); doImprimir(); }
  if (e.ctrlKey && e.key === 's') { e.preventDefault(); doDescargar(); }
});
</script>
</body></html>`;
}

const LINEAS_INCLUDE = { articulo: { select: { id: true, referencia: true, nombre: true } } };

router.get('/documentos/preview/:tipo/:id', async (req: any, res: Response) => {
  const { tipo, id } = req.params;
  try {
    // Cargar config empresa
    const configEmpresa = await prisma.configEmpresa.findFirst();

    // Cargar plantilla del tipo desde Redis
    const plantillaRaw = await redis.get(PLANTILLA_KEY_PREFIX + tipo);
    const plantilla = plantillaRaw ? JSON.parse(plantillaRaw) : {};

    // Combinar: plantilla tiene prioridad, empresa como fallback
    const config = {
      nombre: configEmpresa?.nombre || '',
      cif: configEmpresa?.cif || '',
      direccion: configEmpresa?.direccion || '',
      codigoPostal: configEmpresa?.codigoPostal || '',
      ciudad: configEmpresa?.ciudad || '',
      telefono: configEmpresa?.telefono || '',
      email: configEmpresa?.email || '',
      logo: plantilla.logo || configEmpresa?.logo || '',
      colorPrimario: plantilla.colorPrimario || '#1e3a5f',
      colorSecundario: plantilla.colorSecundario || '#10b981',
      colorTexto: plantilla.colorTexto || '#1a1a2e',
      fuente: plantilla.fuente || 'Arial',
      textoPie: plantilla.textoPie || '',
      textoCabecera: plantilla.textoCabecera || '',
      notasDefecto: plantilla.notasDefecto || '',
      mostrarNotas: plantilla.mostrarNotas !== false,
      mostrarIban: plantilla.mostrarIban !== false,
      iban: plantilla.iban || '',
      textoLegal: plantilla.textoLegal || '',
      mostrarCondicionesPago: plantilla.mostrarCondicionesPago !== false,
    };

    // Cargar documento según tipo
    let doc: any = null;
    if (tipo === 'presupuesto') {
      doc = await prisma.presupuesto.findUnique({ where: { id }, include: { cliente: true, lineas: { include: LINEAS_INCLUDE, orderBy: { orden: 'asc' } }, formaPago: true } });
    } else if (tipo === 'pedido') {
      doc = await prisma.pedidoVenta.findUnique({ where: { id }, include: { cliente: true, lineas: { include: LINEAS_INCLUDE, orderBy: { orden: 'asc' } }, formaPago: true } });
    } else if (tipo === 'albaran') {
      doc = await prisma.albaranVenta.findUnique({ where: { id }, include: { cliente: true, lineas: { include: LINEAS_INCLUDE, orderBy: { orden: 'asc' } } } });
    } else if (tipo === 'factura') {
      doc = await prisma.factura.findUnique({ where: { id }, include: { cliente: true, lineas: { include: LINEAS_INCLUDE, orderBy: { orden: 'asc' } }, formaPago: true } });
    } else {
      return res.status(400).send('Tipo no válido');
    }

    if (!doc) return res.status(404).send('Documento no encontrado');

    const html = generarHTMLDocumento(config, tipo, doc);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; script-src-attr 'unsafe-inline'; style-src 'self' 'unsafe-inline' https:; img-src 'self' data:;");
    res.send(html);
  } catch (e: any) {
    res.status(500).send('Error: ' + e.message);
  }
});

// ── AGENTES COMERCIALES ─────────────────────────────────────

// GET /config/agentes
router.get('/agentes', async (req: any, res: Response) => {
  try {
    const { search } = req.query;
    const where: any = {};
    if (search) {
      where.OR = [
        { nombre: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }
    const agentes = await prisma.agente.findMany({
      where,
      orderBy: [{ activo: 'desc' }, { nombre: 'asc' }],
      include: { _count: { select: { clientes: true, facturas: true } } },
    });
    res.json(agentes);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /config/agentes
router.post('/agentes', async (req: any, res: Response) => {
  try {
    const { nombre, email, telefono, comision, activo } = req.body;
    if (!nombre) return res.status(400).json({ error: 'Nombre es obligatorio' });
    const agente = await prisma.agente.create({
      data: { nombre, email: email || null, telefono: telefono || null, comision: comision || 0, activo: activo !== false },
    });
    res.status(201).json(agente);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /config/agentes/:id
router.put('/agentes/:id', async (req: any, res: Response) => {
  try {
    const data: any = { ...req.body };
    delete data.id; delete data.createdAt; delete data.updatedAt; delete data._count;
    const agente = await prisma.agente.update({ where: { id: req.params.id }, data });
    res.json(agente);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /config/agentes/:id
router.delete('/agentes/:id', async (req: any, res: Response) => {
  try {
    await prisma.agente.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── TARIFAS DE PRECIOS ──────────────────────────────────────

// GET /config/tarifas
router.get('/tarifas', async (req: any, res: Response) => {
  try {
    const { search } = req.query;
    const where: any = {};
    if (search) {
      where.nombre = { contains: search, mode: 'insensitive' };
    }
    const tarifas = await prisma.tarifa.findMany({
      where,
      orderBy: { nombre: 'asc' },
      include: { _count: { select: { lineas: true, clientes: true } } },
    });
    res.json(tarifas);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /config/tarifas
router.post('/tarifas', async (req: any, res: Response) => {
  try {
    const { nombre, descripcion, tipo, activa } = req.body;
    if (!nombre) return res.status(400).json({ error: 'Nombre es obligatorio' });
    const tarifa = await prisma.tarifa.create({
      data: { nombre, descripcion: descripcion || null, tipo: tipo || 'PORCENTAJE_DESCUENTO', activa: activa !== false },
    });
    res.status(201).json(tarifa);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /config/tarifas/:id
router.put('/tarifas/:id', async (req: any, res: Response) => {
  try {
    const data: any = { ...req.body };
    delete data.id; delete data.createdAt; delete data.updatedAt; delete data._count;
    const tarifa = await prisma.tarifa.update({ where: { id: req.params.id }, data });
    res.json(tarifa);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /config/tarifas/:id
router.delete('/tarifas/:id', async (req: any, res: Response) => {
  try {
    await prisma.tarifa.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /config/tarifas/:id/lineas
router.get('/tarifas/:id/lineas', async (req: any, res: Response) => {
  try {
    const lineas = await prisma.tarifaLinea.findMany({
      where: { tarifaId: req.params.id },
      include: { articulo: { select: { id: true, referencia: true, nombre: true, precioVenta: true } } },
      orderBy: { articulo: { nombre: 'asc' } },
    });
    res.json(lineas);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /config/tarifas/:id/lineas
router.post('/tarifas/:id/lineas', async (req: any, res: Response) => {
  try {
    const { articuloId, precio, descuento } = req.body;
    if (!articuloId) return res.status(400).json({ error: 'articuloId es obligatorio' });
    const linea = await prisma.tarifaLinea.create({
      data: { tarifaId: req.params.id, articuloId, precio: precio || null, descuento: descuento || 0 },
      include: { articulo: { select: { id: true, referencia: true, nombre: true, precioVenta: true } } },
    });
    res.status(201).json(linea);
  } catch (e: any) {
    if (e.code === 'P2002') return res.status(400).json({ error: 'Artículo ya existe en esta tarifa' });
    res.status(500).json({ error: e.message });
  }
});

// DELETE /config/tarifas/:id/lineas/:lineaId
router.delete('/tarifas/:id/lineas/:lineaId', async (req: any, res: Response) => {
  try {
    await prisma.tarifaLinea.delete({ where: { id: req.params.lineaId } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── FORMAS DE PAGO ──────────────────────────────────────────

// GET /config/formas-pago
router.get('/formas-pago', async (_req: any, res: Response) => {
  try {
    const formas = await prisma.formaPago.findMany({
      orderBy: { nombre: 'asc' },
      include: { _count: { select: { clientes: true, facturas: true } } },
    });
    res.json(formas);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /config/formas-pago
router.post('/formas-pago', async (req: any, res: Response) => {
  try {
    const { nombre, diasVto, numVtos, tipo } = req.body;
    if (!nombre) return res.status(400).json({ error: 'Nombre es obligatorio' });
    const fp = await prisma.formaPago.create({
      data: { nombre, diasVto: diasVto || 0, numVtos: numVtos || 1, tipo: tipo || 'CONTADO' },
    });
    res.status(201).json(fp);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /config/formas-pago/:id
router.put('/formas-pago/:id', async (req: any, res: Response) => {
  try {
    const data: any = { ...req.body };
    delete data.id; delete data._count; delete data.codigoEneboo;
    const fp = await prisma.formaPago.update({ where: { id: req.params.id }, data });
    res.json(fp);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /config/formas-pago/:id
router.delete('/formas-pago/:id', async (req: any, res: Response) => {
  try {
    await prisma.formaPago.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ── SERIES DE FACTURACION ──────────────────────────────

router.get('/series', async (_req: any, res: Response) => {
  try {
    const series = await prisma.serieFactura.findMany({ orderBy: { nombre: 'asc' } });
    res.json(series);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.post('/series', async (req: any, res: Response) => {
  try {
    const { nombre, prefijo, tipo, porDefecto } = req.body;
    if (porDefecto) {
      await prisma.serieFactura.updateMany({ where: { tipo, porDefecto: true }, data: { porDefecto: false } });
    }
    const serie = await prisma.serieFactura.create({
      data: { nombre, prefijo, tipo: tipo || 'FACTURA', porDefecto: !!porDefecto },
    });
    res.status(201).json(serie);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/series/:id', async (req: any, res: Response) => {
  try {
    const { nombre, prefijo, tipo, porDefecto, activa, contador } = req.body;
    if (porDefecto) {
      const current = await prisma.serieFactura.findUnique({ where: { id: req.params.id } });
      await prisma.serieFactura.updateMany({ where: { tipo: tipo || current?.tipo, porDefecto: true }, data: { porDefecto: false } });
    }
    const serie = await prisma.serieFactura.update({
      where: { id: req.params.id },
      data: { nombre, prefijo, tipo, porDefecto, activa, contador: contador !== undefined ? Number(contador) : undefined },
    });
    res.json(serie);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.delete('/series/:id', async (req: any, res: Response) => {
  try {
    await prisma.serieFactura.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

// ── MONEDAS ──────────────────────────────────────────

router.get('/monedas', async (_req: any, res: Response) => {
  try {
    const monedas = await prisma.moneda.findMany({ orderBy: { codigo: 'asc' } });
    if (monedas.length === 0) {
      // Seed default currencies
      const seeds = [
        { codigo: 'EUR', nombre: 'Euro', simbolo: '\u20AC', tasaCambio: 1, activa: true },
        { codigo: 'USD', nombre: 'Dolar estadounidense', simbolo: '$', tasaCambio: 1.08, activa: true },
        { codigo: 'GBP', nombre: 'Libra esterlina', simbolo: '\u00A3', tasaCambio: 0.86, activa: true },
        { codigo: 'CHF', nombre: 'Franco suizo', simbolo: 'CHF', tasaCambio: 0.97, activa: true },
        { codigo: 'MXN', nombre: 'Peso mexicano', simbolo: '$', tasaCambio: 18.5, activa: true },
        { codigo: 'COP', nombre: 'Peso colombiano', simbolo: '$', tasaCambio: 4200, activa: true },
      ];
      for (const s of seeds) {
        await prisma.moneda.create({ data: s });
      }
      const all = await prisma.moneda.findMany({ orderBy: { codigo: 'asc' } });
      return res.json(all);
    }
    res.json(monedas);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.put('/monedas/:id', async (req: any, res: Response) => {
  try {
    const { nombre, simbolo, tasaCambio, activa } = req.body;
    const moneda = await prisma.moneda.update({
      where: { id: req.params.id },
      data: { nombre, simbolo, tasaCambio: Number(tasaCambio), activa },
    });
    res.json(moneda);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
