import { Router, Response } from 'express';
import { prisma } from '../config/database';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';

const router = Router();

const UPLOAD_DIR = path.join(process.cwd(), 'uploads', 'documentos');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const now = new Date();
    const dir = path.join(UPLOAD_DIR, String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, '0'));
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  }
});

const ALLOWED = /pdf|jpe?g|png|gif|webp|docx?|xlsx?|csv|txt|zip/;
const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    cb(null, ALLOWED.test(ext));
  }
});

// POST /subir
router.post('/subir', upload.single('archivo'), async (req: any, res: Response) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No se recibio archivo' });
    const { entidadTipo, entidadId, descripcion, etiquetas } = req.body;
    if (!entidadTipo || !entidadId) return res.status(400).json({ error: 'entidadTipo y entidadId son obligatorios' });
    const doc = await prisma.documento.create({
      data: {
        nombre: req.file.filename,
        nombreOriginal: req.file.originalname,
        tipo: path.extname(req.file.originalname).toLowerCase().replace('.', ''),
        tamano: req.file.size,
        ruta: req.file.path,
        entidadTipo,
        entidadId,
        descripcion: descripcion || null,
        etiquetas: etiquetas ? (typeof etiquetas === 'string' ? JSON.parse(etiquetas) : etiquetas) : []
      }
    });
    res.status(201).json(doc);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /buscar
router.get('/buscar', async (req: any, res: Response) => {
  try {
    const { q, entidadTipo } = req.query;
    const where: any = {};
    if (q) where.OR = [
      { nombreOriginal: { contains: q, mode: 'insensitive' } },
      { descripcion: { contains: q, mode: 'insensitive' } }
    ];
    if (entidadTipo) where.entidadTipo = entidadTipo;
    const docs = await prisma.documento.findMany({ where, orderBy: { createdAt: 'desc' }, take: 100 });
    res.json(docs);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /entidad/:tipo/:id
router.get('/entidad/:tipo/:id', async (req: any, res: Response) => {
  try {
    const docs = await prisma.documento.findMany({
      where: { entidadTipo: req.params.tipo, entidadId: req.params.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json(docs);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /:id/descargar
router.get('/:id/descargar', async (req: any, res: Response) => {
  try {
    const doc = await prisma.documento.findUniqueOrThrow({ where: { id: req.params.id } });
    if (!fs.existsSync(doc.ruta)) return res.status(404).json({ error: 'Archivo no encontrado en disco' });
    res.setHeader('Content-Disposition', `attachment; filename="${doc.nombreOriginal}"`);
    fs.createReadStream(doc.ruta).pipe(res);
  } catch (e: any) {
    res.status(404).json({ error: 'Documento no encontrado' });
  }
});

// GET /:id/preview
router.get('/:id/preview', async (req: any, res: Response) => {
  try {
    const doc = await prisma.documento.findUniqueOrThrow({ where: { id: req.params.id } });
    if (!fs.existsSync(doc.ruta)) return res.status(404).json({ error: 'Archivo no encontrado' });
    res.setHeader('Content-Disposition', `inline; filename="${doc.nombreOriginal}"`);
    const mimeMap: Record<string, string> = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp' };
    if (mimeMap[doc.tipo]) res.setHeader('Content-Type', mimeMap[doc.tipo]);
    fs.createReadStream(doc.ruta).pipe(res);
  } catch (e: any) {
    res.status(404).json({ error: 'Documento no encontrado' });
  }
});

// PUT /:id
router.put('/:id', async (req: any, res: Response) => {
  try {
    const { descripcion, etiquetas } = req.body;
    const doc = await prisma.documento.update({
      where: { id: req.params.id },
      data: { descripcion, etiquetas: etiquetas || [] }
    });
    res.json(doc);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /:id
router.delete('/:id', async (req: any, res: Response) => {
  try {
    const doc = await prisma.documento.findUniqueOrThrow({ where: { id: req.params.id } });
    if (fs.existsSync(doc.ruta)) fs.unlinkSync(doc.ruta);
    await prisma.documento.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

export default router;
