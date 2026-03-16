import { Router, Response } from 'express';
import multer from 'multer';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

router.post('/ticket', upload.single('imagen'), async (req: any, res: Response) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No se ha enviado ninguna imagen' });
    }

    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'ANTHROPIC_API_KEY no configurada en el servidor' });
    }

    const base64 = req.file.buffer.toString('base64');
    const mediaType = req.file.mimetype || 'image/jpeg';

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
        system: 'Eres un asistente OCR especializado en tickets y facturas espa\u00f1olas. Extrae datos y devuelve SOLO JSON valido sin markdown.',
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: mediaType, data: base64 } },
            { type: 'text', text: 'Extrae de este ticket/factura: fecha (formato YYYY-MM-DD), importe_total (numero decimal), importe_base (numero decimal), iva_porcentaje (numero: 21, 10, 4 o 0), proveedor (nombre empresa o comercio), concepto (descripcion breve del gasto), numero_factura (si aparece, sino null). Devuelve SOLO el JSON.' }
          ]
        }],
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error((err as any).error?.message || 'Error al contactar la IA');
    }

    const data = await response.json() as any;
    const text = data.content?.[0]?.text || '';

    // Try to parse the JSON from the response
    let parsed;
    try {
      // Remove possible markdown fences
      const cleaned = text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch {
      return res.status(422).json({ error: 'No se pudo procesar la imagen', raw: text });
    }

    res.json(parsed);
  } catch (error: any) {
    console.error('Error OCR:', error);
    res.status(422).json({ error: error.message || 'No se pudo procesar la imagen' });
  }
});

export default router;
