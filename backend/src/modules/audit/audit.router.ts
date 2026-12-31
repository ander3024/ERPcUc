import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { getAuditLogs, getAuditStats } from '../../services/audit.service';

const router = Router();

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { entidad, entidadId, usuarioId, accion, desde, hasta, page, limit } = req.query;
    const result = await getAuditLogs({
      entidad: entidad as string,
      entidadId: entidadId as string,
      usuarioId: usuarioId as string,
      accion: accion as string,
      desde: desde as string,
      hasta: hasta as string,
      page: page ? parseInt(page as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
    });
    res.json(result);
  } catch (e: any) { res.status(500).json({ error: e.message }); }
});

router.get('/stats', async (_req: AuthRequest, res: Response) => {
  try { res.json(await getAuditStats()); }
  catch (e: any) { res.status(500).json({ error: e.message }); }
});

export default router;
