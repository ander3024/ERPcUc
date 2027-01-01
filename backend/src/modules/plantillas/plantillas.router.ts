import { Router, Request, Response } from 'express';
import { prisma } from '../../config/database';

const router = Router();

const TIPOS_DOCUMENTO = ['FACTURA', 'PRESUPUESTO', 'ALBARAN', 'PEDIDO', 'RECIBO'];

router.get('/tipos', (_req: Request, res: Response) => {
  res.json(TIPOS_DOCUMENTO.map(t => ({ value: t, label: t.charAt(0) + t.slice(1).toLowerCase() })));
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const { tipo } = req.query;
    const where: any = {};
    if (tipo) where.tipo = tipo;
    const plantillas = await (prisma as any).plantillaDocumento.findMany({ where, orderBy: { createdAt: 'desc' } });
    res.json(plantillas);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/activa/:tipo', async (req: Request, res: Response) => {
  try {
    const plantilla = await (prisma as any).plantillaDocumento.findFirst({
      where: { tipo: req.params.tipo.toUpperCase(), porDefecto: true, activa: true }
    });
    if (!plantilla) {
      const fallback = await (prisma as any).plantillaDocumento.findFirst({
        where: { tipo: req.params.tipo.toUpperCase(), activa: true }
      });
      return res.json(fallback || null);
    }
    res.json(plantilla);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/preview/:id', async (req: Request, res: Response) => {
  try {
    const plantilla = await (prisma as any).plantillaDocumento.findUnique({ where: { id: req.params.id } });
    if (!plantilla) return res.status(404).json({ error: 'Plantilla no encontrada' });
    const html = generarPreviewHTML(plantilla);
    res.setHeader('Content-Type', 'text/html');
    res.send(html);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req: Request, res: Response) => {
  try {
    const plantilla = await (prisma as any).plantillaDocumento.findUnique({ where: { id: req.params.id } });
    if (!plantilla) return res.status(404).json({ error: 'No encontrada' });
    res.json(plantilla);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req: Request, res: Response) => {
  try {
    const plantilla = await (prisma as any).plantillaDocumento.create({ data: req.body });
    res.status(201).json(plantilla);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id', async (req: Request, res: Response) => {
  try {
    const plantilla = await (prisma as any).plantillaDocumento.update({ where: { id: req.params.id }, data: req.body });
    res.json(plantilla);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    await (prisma as any).plantillaDocumento.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/activar', async (req: Request, res: Response) => {
  try {
    const p = await (prisma as any).plantillaDocumento.findUnique({ where: { id: req.params.id } });
    if (!p) return res.status(404).json({ error: 'No encontrada' });
    const updated = await (prisma as any).plantillaDocumento.update({ where: { id: req.params.id }, data: { activa: !p.activa } });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/por-defecto', async (req: Request, res: Response) => {
  try {
    const p = await (prisma as any).plantillaDocumento.findUnique({ where: { id: req.params.id } });
    if (!p) return res.status(404).json({ error: 'No encontrada' });
    await (prisma as any).plantillaDocumento.updateMany({ where: { tipo: p.tipo, porDefecto: true }, data: { porDefecto: false } });
    const updated = await (prisma as any).plantillaDocumento.update({ where: { id: req.params.id }, data: { porDefecto: true, activa: true } });
    res.json(updated);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/duplicar/:id', async (req: Request, res: Response) => {
  try {
    const p = await (prisma as any).plantillaDocumento.findUnique({ where: { id: req.params.id } });
    if (!p) return res.status(404).json({ error: 'No encontrada' });
    const { id, createdAt, updatedAt, ...data } = p;
    const copia = await (prisma as any).plantillaDocumento.create({
      data: { ...data, nombre: `${data.nombre} (copia)`, porDefecto: false }
    });
    res.status(201).json(copia);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

function generarPreviewHTML(p: any): string {
  const fontSize = p.tamanoFuente === 'pequeno' ? '12px' : p.tamanoFuente === 'grande' ? '16px' : '14px';
  const margin = p.margenes === 'estrecho' ? '15px' : p.margenes === 'ancho' ? '50px' : '30px';
  const tipoLabel = p.tipo === 'FACTURA' ? 'Factura' : p.tipo === 'PRESUPUESTO' ? 'Presupuesto' : p.tipo === 'ALBARAN' ? 'Albarán' : p.tipo === 'PEDIDO' ? 'Pedido' : 'Recibo';

  const lineas = [
    { desc: 'Servicio de consultoría IT mensual', cant: 1, precio: 1200, iva: 21 },
    { desc: 'Licencia software ERP (anual)', cant: 1, precio: 3500, iva: 21 },
    { desc: 'Soporte técnico premium', cant: 10, precio: 85, iva: 21 },
    { desc: 'Migración de datos legacy', cant: 1, precio: 750, iva: 21 },
  ];

  const base = lineas.reduce((s, l) => s + l.cant * l.precio, 0);
  const iva = base * 0.21;
  const total = base + iva;

  let tableStyle = '';
  let thStyle = '';
  let tdStyle = '';
  let trAlt = '';

  if (p.estiloTabla === 'moderno') {
    tableStyle = 'width:100%;border-collapse:separate;border-spacing:0;border-radius:8px;overflow:hidden;';
    thStyle = `background:${p.colorPrimario};color:#fff;padding:10px 12px;text-align:left;font-weight:600;font-size:${fontSize};`;
    tdStyle = `padding:10px 12px;border-bottom:1px solid #e5e7eb;font-size:${fontSize};`;
    trAlt = 'background:#f9fafb;';
  } else if (p.estiloTabla === 'clasico') {
    tableStyle = 'width:100%;border-collapse:collapse;border:2px solid #374151;';
    thStyle = `background:${p.colorPrimario};color:#fff;padding:8px 10px;text-align:left;font-weight:bold;border:1px solid #374151;font-size:${fontSize};`;
    tdStyle = `padding:8px 10px;border:1px solid #d1d5db;font-size:${fontSize};`;
    trAlt = '';
  } else {
    tableStyle = 'width:100%;border-collapse:collapse;';
    thStyle = `color:${p.colorPrimario};padding:8px 0;text-align:left;font-weight:600;border-bottom:2px solid ${p.colorPrimario};font-size:${fontSize};`;
    tdStyle = `padding:8px 0;border-bottom:1px solid #f3f4f6;font-size:${fontSize};`;
    trAlt = '';
  }

  const lineasHTML = lineas.map((l, i) => {
    const lineTotal = l.cant * l.precio;
    const alt = p.estiloTabla === 'moderno' && i % 2 === 1 ? ` style="${trAlt}"` : '';
    return `<tr${alt}>
      <td style="${tdStyle}">${l.desc}</td>
      <td style="${tdStyle}text-align:center;">${l.cant}</td>
      <td style="${tdStyle}text-align:right;">${l.precio.toFixed(2)} €</td>
      <td style="${tdStyle}text-align:center;">${l.iva}%</td>
      <td style="${tdStyle}text-align:right;font-weight:600;">${lineTotal.toFixed(2)} €</td>
    </tr>`;
  }).join('');

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><style>
  * { margin:0; padding:0; box-sizing:border-box; }
  body { font-family: 'Segoe UI', system-ui, sans-serif; font-size:${fontSize}; color:#1f2937; padding:${margin}; }
</style></head><body>
  ${p.cabecera ? `<div style="text-align:center;margin-bottom:20px;color:${p.colorSecundario};font-size:${fontSize};">${p.cabecera}</div>` : ''}

  <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:30px;">
    <div>
      ${p.mostrarLogo ? `<div style="width:60px;height:60px;background:${p.colorPrimario};border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-weight:bold;font-size:24px;margin-bottom:8px;">N</div>` : ''}
      <h2 style="color:${p.colorPrimario};margin:0;font-size:18px;">NEXO ERP S.L.</h2>
      ${p.mostrarCIF ? '<p style="color:#6b7280;margin-top:2px;">CIF: B12345678</p>' : ''}
      ${p.mostrarDireccion ? '<p style="color:#6b7280;">C/ Gran Vía 42, 28013 Madrid</p>' : ''}
    </div>
    <div style="text-align:right;">
      <h1 style="color:${p.colorPrimario};font-size:28px;margin:0;">${tipoLabel}</h1>
      <p style="color:${p.colorSecundario};font-size:16px;margin-top:4px;">Nº A/2027/0042</p>
      <p style="color:#6b7280;margin-top:4px;">Fecha: 01/01/2027</p>
      <p style="color:#6b7280;">Vencimiento: 31/01/2027</p>
    </div>
  </div>

  <div style="background:#f9fafb;border-radius:8px;padding:16px;margin-bottom:24px;border-left:4px solid ${p.colorPrimario};">
    <p style="font-weight:600;color:${p.colorPrimario};margin-bottom:4px;">Cliente</p>
    <p style="font-weight:600;">Empresa Ejemplo S.A.</p>
    ${p.mostrarCIF ? '<p style="color:#6b7280;">CIF: A87654321</p>' : ''}
    ${p.mostrarDireccion ? '<p style="color:#6b7280;">Avda. de la Constitución 15, 41001 Sevilla</p>' : ''}
  </div>

  <table style="${tableStyle}">
    <thead>
      <tr>
        <th style="${thStyle}">Descripción</th>
        <th style="${thStyle}text-align:center;">Cant.</th>
        <th style="${thStyle}text-align:right;">Precio</th>
        <th style="${thStyle}text-align:center;">IVA</th>
        <th style="${thStyle}text-align:right;">Total</th>
      </tr>
    </thead>
    <tbody>${lineasHTML}</tbody>
  </table>

  <div style="display:flex;justify-content:flex-end;margin-top:20px;">
    <div style="width:250px;">
      <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #e5e7eb;">
        <span style="color:#6b7280;">Base Imponible</span>
        <span style="font-weight:500;">${base.toFixed(2)} €</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid #e5e7eb;">
        <span style="color:#6b7280;">IVA (21%)</span>
        <span style="font-weight:500;">${iva.toFixed(2)} €</span>
      </div>
      <div style="display:flex;justify-content:space-between;padding:10px 0;font-size:18px;">
        <span style="font-weight:700;color:${p.colorPrimario};">TOTAL</span>
        <span style="font-weight:700;color:${p.colorPrimario};">${total.toFixed(2)} €</span>
      </div>
    </div>
  </div>

  ${p.mostrarIBAN ? `<div style="margin-top:24px;padding:12px;background:#f0f9ff;border-radius:6px;border:1px solid #bae6fd;">
    <p style="font-weight:600;color:${p.colorPrimario};font-size:12px;">DATOS BANCARIOS</p>
    <p style="color:#374151;">IBAN: ES12 1234 5678 9012 3456 7890</p>
  </div>` : ''}

  ${p.mostrarNotas ? `<div style="margin-top:16px;padding:12px;background:#fefce8;border-radius:6px;border:1px solid #fde68a;">
    <p style="font-weight:600;color:#92400e;font-size:12px;">OBSERVACIONES</p>
    <p style="color:#78350f;">Pago a 30 días desde la fecha de emisión. Gracias por confiar en nosotros.</p>
  </div>` : ''}

  ${p.piePagina ? `<div style="margin-top:30px;padding-top:12px;border-top:1px solid #e5e7eb;text-align:center;color:${p.colorSecundario};font-size:11px;">${p.piePagina}</div>` : ''}
</body></html>`;
}

export default router;
