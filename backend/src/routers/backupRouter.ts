import { Router, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { crearBackup, listarBackups, getBackupPath, eliminarBackup } from '../services/backup.service';

const router = Router();

router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const backups = listarBackups();
    const totalSize = backups.reduce((s, b) => s + b.size, 0);
    res.json({
      backups,
      stats: {
        total: backups.length,
        manuales: backups.filter(b => b.type === 'manual').length,
        automaticos: backups.filter(b => b.type === 'auto').length,
        ultimoBackup: backups[0]?.date || null,
        tamanoTotal: totalSize > 1024 * 1024
          ? `${(totalSize / (1024 * 1024)).toFixed(1)} MB`
          : `${(totalSize / 1024).toFixed(0)} KB`,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/crear', async (_req: AuthRequest, res: Response) => {
  try {
    const backup = await crearBackup('manual');
    res.json(backup);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/descargar/:filename', (req: any, res: Response) => {
  if (req.query.token && !req.headers.authorization) {
    req.headers.authorization = 'Bearer ' + req.query.token;
  }
  const filepath = getBackupPath(req.params.filename);
  if (!filepath) return res.status(404).json({ error: 'Backup no encontrado' });
  res.download(filepath, req.params.filename);
});

router.delete('/:filename', async (req: AuthRequest, res: Response) => {
  try {
    const ok = eliminarBackup(req.params.filename);
    if (!ok) return res.status(404).json({ error: 'Backup no encontrado' });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
