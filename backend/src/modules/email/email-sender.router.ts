import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { enviarFactura, enviarPresupuesto, enviarRecordatorioCobro, getHistorial } from './email-sender.service';

const router = Router();

router.post('/enviar-factura', async (req: AuthRequest, res: Response) => {
  try {
    const { facturaId } = req.body;
    if (!facturaId) return res.status(400).json({ error: 'facturaId es obligatorio' });
    const result = await enviarFactura(facturaId);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error enviando factura' });
  }
});

router.post('/enviar-presupuesto', async (req: AuthRequest, res: Response) => {
  try {
    const { presupuestoId } = req.body;
    if (!presupuestoId) return res.status(400).json({ error: 'presupuestoId es obligatorio' });
    const result = await enviarPresupuesto(presupuestoId);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error enviando presupuesto' });
  }
});

router.post('/recordatorio-cobro', async (req: AuthRequest, res: Response) => {
  try {
    const { facturaId } = req.body;
    if (!facturaId) return res.status(400).json({ error: 'facturaId es obligatorio' });
    const result = await enviarRecordatorioCobro(facturaId);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error enviando recordatorio' });
  }
});

router.post('/enviar-factura/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await enviarFactura(req.params.id);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error enviando factura' });
  }
});

router.post('/enviar-presupuesto/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await enviarPresupuesto(req.params.id);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error enviando presupuesto' });
  }
});

router.post('/recordatorio-cobro/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await enviarRecordatorioCobro(req.params.id);
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error enviando recordatorio' });
  }
});

router.post('/enviar-masivo', async (req: AuthRequest, res: Response) => {
  try {
    const { tipo, ids } = req.body;
    if (!tipo || !ids?.length) return res.status(400).json({ error: 'tipo e ids son obligatorios' });
    if (ids.length > 50) return res.status(400).json({ error: 'Máximo 50 envíos' });

    const resultados: { id: string; ok: boolean; error?: string }[] = [];
    for (const id of ids) {
      try {
        if (tipo === 'factura') await enviarFactura(id);
        else if (tipo === 'presupuesto') await enviarPresupuesto(id);
        else if (tipo === 'recordatorio') await enviarRecordatorioCobro(id);
        resultados.push({ id, ok: true });
      } catch (err: any) {
        resultados.push({ id, ok: false, error: err.message });
      }
    }
    res.json({ total: ids.length, enviados: resultados.filter(r => r.ok).length, errores: resultados.filter(r => !r.ok).length, detalle: resultados });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error en envío masivo' });
  }
});

router.get('/historial', async (req: AuthRequest, res: Response) => {
  try {
    const { tipo, documentoId } = req.query;
    const logs = await getHistorial(tipo as string, documentoId as string);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo historial' });
  }
});

export default router;
