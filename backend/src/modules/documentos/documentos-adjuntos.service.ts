import { prisma } from '../../config/database';
import { randomUUID } from 'crypto';
import { writeFileSync, mkdirSync, existsSync, unlinkSync } from 'fs';
import { join, extname } from 'path';

const UPLOAD_DIR = 'uploads/documentos';

try {
  if (!existsSync(UPLOAD_DIR)) mkdirSync(UPLOAD_DIR, { recursive: true });
} catch {}

export async function subirDocumento(
  file: { originalname: string; buffer: Buffer; mimetype: string; size: number },
  entidad: string,
  entidadId: string,
  userId: string,
  etiquetas: string[] = [],
) {
  const ext = extname(file.originalname);
  const nombre = `${randomUUID()}${ext}`;
  const ruta = join(UPLOAD_DIR, nombre);
  writeFileSync(ruta, file.buffer);

  return prisma.documentoAdjunto.create({
    data: {
      nombre,
      nombreOriginal: file.originalname,
      tipo: file.mimetype,
      tamano: file.size,
      ruta,
      entidad,
      entidadId,
      subidoPorId: userId,
      etiquetas,
    },
    include: { subidoPor: { select: { nombre: true } } },
  });
}

export async function listarDocumentos(entidad: string, entidadId: string) {
  return prisma.documentoAdjunto.findMany({
    where: { entidad, entidadId },
    orderBy: { createdAt: 'desc' },
    include: { subidoPor: { select: { nombre: true } } },
  });
}

export async function getDocumento(id: string) {
  return prisma.documentoAdjunto.findUnique({ where: { id } });
}

export async function eliminarDocumento(id: string) {
  const doc = await prisma.documentoAdjunto.findUnique({ where: { id } });
  if (!doc) throw new Error('Documento no encontrado');
  try { unlinkSync(doc.ruta); } catch {}
  return prisma.documentoAdjunto.delete({ where: { id } });
}
