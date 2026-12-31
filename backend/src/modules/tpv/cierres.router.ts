import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { generarInformeX, generarInformeZ, getCierres, getCierre } from './cierres.service';

const router = Router();

router.get('/cierres', async (req: AuthRequest, res: Response) => {
  try {
    const { cajaId, limit } = req.query;
    const data = await getCierres(cajaId as string, limit ? parseInt(limit as string) : undefined);
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/cierres/:id', async (req: AuthRequest, res: Response) => {
  try {
    const cierre = await getCierre(req.params.id);
    if (!cierre) return res.status(404).json({ error: 'Cierre no encontrado' });
    res.json(cierre);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/informe-x/:cajaId', async (req: AuthRequest, res: Response) => {
  try {
    const informe = await generarInformeX(req.params.cajaId);
    res.json(informe);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.post('/informe-z/:cajaId', async (req: AuthRequest, res: Response) => {
  try {
    const { efectivoContado, observaciones } = req.body;
    const cierre = await generarInformeZ(req.params.cajaId, req.user!.id, efectivoContado);
    res.json(cierre);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
