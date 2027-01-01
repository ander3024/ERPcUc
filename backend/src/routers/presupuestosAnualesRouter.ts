import { Router, Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import {
  getPresupuestoAnual,
  crearOActualizarPresupuesto,
  aprobarPresupuesto,
  getDesviaciones,
} from '../services/presupuestos-anuales.service';
import { prisma } from '../config/database';

const router = Router();

router.get('/:year', async (req: AuthRequest, res: Response) => {
  try {
    const year = parseInt(req.params.year);
    if (isNaN(year)) return res.status(400).json({ error: 'Año inválido' });
    const data = await getPresupuestoAnual(year);
    if (!data) return res.json({ ejercicio: year, estado: null, partidas: [], totalPresupuesto: 0, totalGastado: 0, desviacionGlobal: 0 });
    res.json(data);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { ejercicio, notas, partidas } = req.body;
    if (!ejercicio || !partidas) return res.status(400).json({ error: 'Se requieren ejercicio y partidas' });
    const result = await crearOActualizarPresupuesto(ejercicio, { notas, partidas });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:year/desviaciones', async (req: AuthRequest, res: Response) => {
  try {
    const year = parseInt(req.params.year);
    const desv = await getDesviaciones(year);
    res.json(desv);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:year/aprobar', async (req: AuthRequest, res: Response) => {
  try {
    const year = parseInt(req.params.year);
    const result = await aprobarPresupuesto(year);
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:year/partidas/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { nombre, categoria, importes } = req.body;
    const data: any = {};
    if (nombre) data.nombre = nombre;
    if (categoria) data.categoria = categoria;
    if (importes && importes.length === 12) {
      const campos = ['importeEnero','importeFebrero','importeMarzo','importeAbril','importeMayo','importeJunio','importeJulio','importeAgosto','importeSeptiembre','importeOctubre','importeNoviembre','importeDiciembre'];
      campos.forEach((c, i) => { data[c] = importes[i]; });
      data.totalAnual = Math.round(importes.reduce((s: number, v: number) => s + v, 0) * 100) / 100;
    }
    const result = await prisma.partidaPresupuestoAnual.update({
      where: { id: req.params.id },
      data,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:year/partidas/:id', async (req: AuthRequest, res: Response) => {
  try {
    await prisma.partidaPresupuestoAnual.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
