import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { fiskalyService } from './fiskaly.service';

const router = Router();

// POST /fiskaly/setup - Initial Fiskaly setup (taxpayer + signer + client)
router.post('/setup', async (req: AuthRequest, res: Response) => {
  try {
    const { apiKey, apiSecret, entorno } = req.body;
    if (!apiKey || !apiSecret) {
      return res.status(400).json({ error: 'Se requieren apiKey y apiSecret' });
    }
    const result = await fiskalyService.setup(apiKey, apiSecret, entorno || 'TEST');
    res.json({ ok: true, ...result });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /fiskaly/enabled - Check if Fiskaly is configured
router.get('/enabled', async (_req: AuthRequest, res: Response) => {
  try {
    const enabled = await fiskalyService.isEnabled();
    res.json({ enabled });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /fiskaly/firmar/:id - Sign a single invoice
router.post('/firmar/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await fiskalyService.signInvoice(req.params.id);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /fiskaly/firmar-lote - Sign a batch of invoices
router.post('/firmar-lote', async (req: AuthRequest, res: Response) => {
  try {
    const { facturaIds } = req.body;
    const result = await fiskalyService.signBatch(facturaIds);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /fiskaly/consultar/:id - Query signing status for an invoice
router.get('/consultar/:id', async (req: AuthRequest, res: Response) => {
  try {
    const result = await fiskalyService.queryInvoiceStatus(req.params.id);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// POST /fiskaly/consultar-pendientes - Query all pending signatures
router.post('/consultar-pendientes', async (_req: AuthRequest, res: Response) => {
  try {
    const result = await fiskalyService.queryPending();
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /fiskaly/estado/:id - Get stored signing status for an invoice
router.get('/estado/:id', async (req: AuthRequest, res: Response) => {
  try {
    const status = await fiskalyService.getSigningStatus(req.params.id);
    if (!status) return res.json({ firmada: false, estado: 'SIN_FIRMA' });
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
