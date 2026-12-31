import { Request, Response, NextFunction } from 'express';
import { registrarAudit } from '../services/audit.service';

export function auditMiddleware(entidad: string) {
  return (req: any, res: Response, next: NextFunction) => {
    const originalJson = res.json.bind(res);
    res.json = (body: any) => {
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const accion = req.method === 'POST' ? 'CREAR' :
                       req.method === 'PUT' || req.method === 'PATCH' ? 'MODIFICAR' :
                       req.method === 'DELETE' ? 'ELIMINAR' : null;
        if (accion) {
          registrarAudit({
            usuarioId: req.user?.id,
            accion: accion as any,
            entidad,
            entidadId: req.params.id || body?.id,
            datos: req.method !== 'DELETE' ? body : undefined,
            ip: req.ip,
            userAgent: req.headers['user-agent'],
          });
        }
      }
      return originalJson(body);
    };
    next();
  };
}
