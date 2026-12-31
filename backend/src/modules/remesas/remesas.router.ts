import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import * as svc from './remesas.service';

const router = Router();

router.get('/stats', async (_req: AuthRequest, res: Response) => {
  try {
    const stats = await svc.getStats();
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit, estado, desde, hasta } = req.query as any;
    const result = await svc.getRemesas({
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      estado,
      desde,
      hasta,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const remesa = await svc.getRemesa(req.params.id);
    if (!remesa) return res.status(404).json({ error: 'Remesa no encontrada' });
    res.json(remesa);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { fechaCobro, cuentaBancariaId, observaciones } = req.body;
    if (!fechaCobro || !cuentaBancariaId) {
      return res.status(400).json({ error: 'Se requieren fechaCobro y cuentaBancariaId' });
    }
    const remesa = await svc.createRemesa({
      fechaCobro,
      cuentaBancariaId,
      observaciones,
      creadorId: req.user!.id,
    });
    res.status(201).json(remesa);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/facturas', async (req: AuthRequest, res: Response) => {
  try {
    const { facturaIds } = req.body;
    if (!Array.isArray(facturaIds) || facturaIds.length === 0) {
      return res.status(400).json({ error: 'Se requiere un array de facturaIds' });
    }
    const result = await svc.addFacturas(req.params.id, facturaIds);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/vencimientos', async (req: AuthRequest, res: Response) => {
  try {
    const { vencimientoIds } = req.body;
    if (!Array.isArray(vencimientoIds) || vencimientoIds.length === 0) {
      return res.status(400).json({ error: 'Se requiere un array de vencimientoIds' });
    }
    const result = await svc.addVencimientos(req.params.id, vencimientoIds);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id/recibos/:reciboId', async (req: AuthRequest, res: Response) => {
  try {
    await svc.removeRecibo(req.params.reciboId);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/:id/generar-xml', async (req: AuthRequest, res: Response) => {
  try {
    const result = await svc.generarXML(req.params.id);
    res.json({ ok: true, filename: result.filename });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/:id/descargar-xml', async (req: AuthRequest, res: Response) => {
  try {
    const remesa = await svc.getRemesa(req.params.id);
    if (!remesa || !remesa.xmlGenerado) {
      return res.status(404).json({ error: 'XML no generado' });
    }
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${remesa.xmlFilename || 'remesa.xml'}"`);
    res.send(remesa.xmlGenerado);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id/enviar', async (req: AuthRequest, res: Response) => {
  try {
    const remesa = await svc.marcarEnviada(req.params.id);
    res.json(remesa);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/recibos/:id/devolucion', async (req: AuthRequest, res: Response) => {
  try {
    const { motivo } = req.body;
    if (!motivo) return res.status(400).json({ error: 'Se requiere motivo de devolucion' });
    await svc.registrarDevolucion(req.params.id, motivo);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
