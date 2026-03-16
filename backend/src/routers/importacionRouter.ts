import { Router, Response } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { prisma } from '../config/database';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

const CAMPOS_POR_TIPO: Record<string, string[]> = {
  clientes: ['nombre', 'email', 'cifNif', 'telefono', 'direccion', 'ciudad', 'codigoPostal', 'provincia', 'pais'],
  articulos: ['nombre', 'referencia', 'pvp', 'coste', 'stockActual', 'iva', 'familia', 'descripcion'],
};

router.post('/analizar', upload.single('archivo'), async (req: any, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No se ha enviado ningun archivo' });
    const tipo = req.body.tipo || 'clientes';

    const workbook = XLSX.read(req.file.buffer);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const data = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][];

    if (data.length < 2) return res.status(400).json({ error: 'El archivo no tiene suficientes filas' });

    const cabeceras = data[0].map((h: any) => String(h || '').trim());
    const preview = data.slice(1, 6);
    const totalFilas = data.length - 1;

    // Try AI mapping if API key available
    const apiKey = process.env.ANTHROPIC_API_KEY;
    let mapeo: Record<string, string | null> = {};
    let confianza = 0;
    let advertencias: string[] = [];

    if (apiKey) {
      try {
        const campos = CAMPOS_POR_TIPO[tipo] || CAMPOS_POR_TIPO.clientes;
        const response = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: 'claude-sonnet-4-20250514',
            max_tokens: 1024,
            system: 'Eres un experto en migracion de datos ERP. Analiza las cabeceras de un Excel y mapealas a campos conocidos. Devuelve SOLO JSON valido sin markdown.',
            messages: [{
              role: 'user',
              content: `Cabeceras del Excel: ${JSON.stringify(cabeceras)}. Primeras filas de muestra: ${JSON.stringify(preview.slice(0, 3))}. Tipo de datos: ${tipo}. Mapea cada cabecera a uno de estos campos: ${JSON.stringify(campos)}. Si no hay match claro, pon null. Devuelve JSON: { "mapeo": { "cabecera_original": "campo_destino" }, "confianza": 0-100, "advertencias": [] }`
            }],
          }),
        });

        if (response.ok) {
          const aiData: any = await response.json();
          const text = aiData.content?.[0]?.text || '';
          const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
          const parsed = JSON.parse(cleaned);
          mapeo = parsed.mapeo || {};
          confianza = parsed.confianza || 70;
          advertencias = parsed.advertencias || [];
        }
      } catch (e) {
        console.error('AI mapping failed, using fallback');
      }
    }

    // Fallback: simple name matching
    if (Object.keys(mapeo).length === 0) {
      const campos = CAMPOS_POR_TIPO[tipo] || [];
      for (const cab of cabeceras) {
        const lower = cab.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        const match = campos.find(c => lower.includes(c.toLowerCase()) || c.toLowerCase().includes(lower));
        mapeo[cab] = match || null;
      }
      confianza = 50;
      advertencias = ['Mapeo automatico sin IA. Revisa las asignaciones.'];
    }

    res.json({ cabeceras, mapeo, confianza, advertencias, totalFilas, preview });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error al analizar archivo' });
  }
});

router.post('/ejecutar', async (req: any, res: Response) => {
  try {
    const { tipo, mapeo, datos } = req.body;
    if (!tipo || !mapeo || !datos || !Array.isArray(datos)) {
      return res.status(400).json({ error: 'Datos incompletos' });
    }

    let importados = 0, actualizados = 0;
    const errores: { fila: number; motivo: string }[] = [];

    for (let i = 0; i < datos.length; i++) {
      try {
        const fila = datos[i];
        const mapped: any = {};
        for (const [cabecera, campo] of Object.entries(mapeo)) {
          if (campo && fila[cabecera] !== undefined) {
            mapped[campo as string] = fila[cabecera];
          }
        }

        if (tipo === 'clientes') {
          if (!mapped.nombre) { errores.push({ fila: i + 2, motivo: 'Nombre requerido' }); continue; }
          // Check duplicate by NIF
          if (mapped.cifNif) {
            const existing = await prisma.cliente.findFirst({ where: { cifNif: mapped.cifNif } });
            if (existing) {
              await prisma.cliente.update({ where: { id: existing.id }, data: mapped });
              actualizados++;
              continue;
            }
          }
          await prisma.cliente.create({ data: mapped });
          importados++;
        } else if (tipo === 'articulos') {
          if (!mapped.nombre) { errores.push({ fila: i + 2, motivo: 'Nombre requerido' }); continue; }
          if (mapped.pvp) mapped.pvp = parseFloat(mapped.pvp) || 0;
          if (mapped.coste) mapped.coste = parseFloat(mapped.coste) || 0;
          if (mapped.stockActual) mapped.stockActual = parseFloat(mapped.stockActual) || 0;
          // Check duplicate by referencia
          if (mapped.referencia) {
            const existing = await prisma.articulo.findFirst({ where: { referencia: mapped.referencia } });
            if (existing) {
              await prisma.articulo.update({ where: { id: existing.id }, data: mapped });
              actualizados++;
              continue;
            }
          }
          await prisma.articulo.create({ data: mapped });
          importados++;
        }
      } catch (e: any) {
        errores.push({ fila: i + 2, motivo: e.message || 'Error desconocido' });
      }
    }

    res.json({ importados, actualizados, errores });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error en importacion' });
  }
});

export default router;
