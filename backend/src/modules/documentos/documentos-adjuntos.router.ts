import { Router, Response } from 'express';
import multer from 'multer';
import { join } from 'path';
import { AuthRequest } from '../../middleware/auth';
import { subirDocumento, listarDocumentos, getDocumento, eliminarDocumento } from './documentos-adjuntos.service';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

router.post('/upload', upload.single('archivo'), async (req: AuthRequest, res: Response) => {
  try {
    const { entidad, entidadId, etiquetas } = req.body;
    if (!req.file || !entidad || !entidadId) return res.status(400).json({ error: 'Faltan campos requeridos' });
    const tags = etiquetas ? (typeof etiquetas === 'string' ? JSON.parse(etiquetas) : etiquetas) : [];
    const doc = await subirDocumento(req.file, entidad, entidadId, req.user!.id, tags);
    res.json(doc);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req: AuthRequest, res: Response) => {
  try {
    const { entidad, entidadId } = req.query;
    if (!entidad || !entidadId) return res.status(400).json({ error: 'entidad y entidadId son requeridos' });
    const docs = await listarDocumentos(entidad as string, entidadId as string);
    res.json(docs);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/:id/descargar', async (req: AuthRequest, res: Response) => {
  try {
    const doc = await getDocumento(req.params.id);
    if (!doc) return res.status(404).json({ error: 'No encontrado' });
    res.download(join(process.cwd(), doc.ruta), doc.nombreOriginal);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    await eliminarDocumento(req.params.id);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
