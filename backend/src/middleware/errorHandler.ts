import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { logger } from '../utils/logger';

export const errorHandler = (err: any, req: Request, res: Response, _: NextFunction) => {
  const errorId = randomUUID().slice(0, 8);
  logger.error(`[${errorId}] ${err.message}`, { stack: err.stack, path: req.path, method: req.method });

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'Ya existe un registro con esos datos.', errorId });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ error: 'Registro no encontrado.', errorId });
    }
    return res.status(400).json({ error: 'Error en los datos enviados.', errorId });
  }

  if (err instanceof Prisma.PrismaClientValidationError) {
    return res.status(400).json({ error: 'Datos inválidos.', errorId });
  }

  const status = err.status || err.statusCode || 500;
  const isInternal = status >= 500;
  const message = isInternal ? 'Error interno del servidor' : (err.message || 'Error desconocido');
  res.status(status).json({ error: message, errorId });
};
