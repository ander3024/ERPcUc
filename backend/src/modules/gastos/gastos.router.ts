import { Router, Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import * as svc from './gastos.service';

const router = Router();

const isAdmin = (req: AuthRequest) => ['SUPERADMIN', 'ADMIN', 'CONTABLE'].includes(req.user!.rol);

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { page, limit, estado, periodo } = req.query;
    const empleadoId = isAdmin(req) ? (req.query.empleadoId as string) : req.user!.id;
    const data = await svc.getNotas({
      page: page ? parseInt(page as string) : undefined,
      limit: limit ? parseInt(limit as string) : undefined,
      estado: estado as string,
      empleadoId: isAdmin(req) && !req.query.empleadoId ? undefined : empleadoId,
      periodo: periodo as string,
    });
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stats', async (req: AuthRequest, res: Response) => {
  try {
    const empleadoId = isAdmin(req) ? undefined : req.user!.id;
    const stats = await svc.getStats(empleadoId);
    res.json(stats);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const nota = await svc.getNota(req.params.id);
    if (!nota) return res.status(404).json({ error: 'Nota no encontrada' });
    if (!isAdmin(req) && nota.empleadoId !== req.user!.id) return res.status(403).json({ error: 'Sin permisos' });
    res.json(nota);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const nota = await svc.crearNota(req.user!.id, req.body.periodo);
    res.status(201).json(nota);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/lineas', async (req: AuthRequest, res: Response) => {
  try {
    const linea = await svc.addLinea(req.params.id, req.body);
    res.status(201).json(linea);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id/lineas/:lineaId', async (req: AuthRequest, res: Response) => {
  try {
    const linea = await svc.updateLinea(req.params.lineaId, req.body);
    res.json(linea);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id/lineas/:lineaId', async (req: AuthRequest, res: Response) => {
  try {
    await svc.deleteLinea(req.params.lineaId);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id/enviar', async (req: AuthRequest, res: Response) => {
  try {
    const nota = await svc.enviarAprobacion(req.params.id);
    res.json(nota);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id/aprobar', async (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) return res.status(403).json({ error: 'Solo administradores pueden aprobar' });
    const nota = await svc.aprobar(req.params.id, req.user!.id);
    res.json(nota);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id/rechazar', async (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) return res.status(403).json({ error: 'Solo administradores pueden rechazar' });
    const nota = await svc.rechazar(req.params.id, req.user!.id, req.body.motivo);
    res.json(nota);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.put('/:id/pagar', async (req: AuthRequest, res: Response) => {
  try {
    if (!isAdmin(req)) return res.status(403).json({ error: 'Solo administradores pueden marcar como pagada' });
    const nota = await svc.marcarPagada(req.params.id);
    res.json(nota);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await svc.deleteNota(req.params.id);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

export default router;
