import { Router, Response } from 'express';
import { ejecutarTodasLasMisiones } from '../services/autopilotService';
import { redis } from '../config/redis';

const router = Router();

router.post('/ejecutar', async (req: any, res: Response) => {
  try {
    const misiones = await ejecutarTodasLasMisiones();
    res.json({ misiones });
  } catch (error: any) {
    res.status(500).json({ error: error.message || 'Error ejecutando autopilot' });
  }
});

router.get('/estado', async (req: any, res: Response) => {
  try {
    const lastRun = await redis.get('autopilot:last_run');
    res.json({ activo: true, ultimaEjecucion: lastRun || null });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo estado' });
  }
});

export default router;
