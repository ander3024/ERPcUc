import { Router, Response } from 'express';
import { prisma } from '../config/database';
import { redis } from '../config/redis';

const router = Router();

// GET /empresas/activa
router.get('/activa', async (req: any, res: Response) => {
  try {
    const empresaId = await redis.get(`user:${req.user.id}:empresa_activa`);
    if (!empresaId) return res.json(null);
    const empresa = await prisma.empresa.findUnique({ where: { id: empresaId } });
    res.json(empresa);
  } catch {
    res.status(500).json({ error: 'Error obteniendo empresa activa' });
  }
});

// GET /empresas/mis-empresas
router.get('/mis-empresas', async (req: any, res: Response) => {
  try {
    const empresaUsuarios = await prisma.empresaUsuario.findMany({
      where: { usuarioId: req.user.id, activo: true },
      include: { empresa: true },
    });
    const empresaActiva = await redis.get(`user:${req.user.id}:empresa_activa`);
    const result = empresaUsuarios.map(eu => ({
      ...eu.empresa,
      rol: eu.rol,
      esActiva: eu.empresa.id === empresaActiva,
    }));
    res.json(result);
  } catch {
    res.status(500).json({ error: 'Error obteniendo empresas' });
  }
});

// POST /empresas
router.post('/', async (req: any, res: Response) => {
  try {
    const { nombre, nif, email, telefono, direccion } = req.body;
    if (!nombre || !nif) return res.status(400).json({ error: 'Nombre y NIF requeridos' });

    const empresa = await prisma.empresa.create({
      data: { nombre, nif, email, telefono, direccion },
    });

    await prisma.empresaUsuario.create({
      data: { empresaId: empresa.id, usuarioId: req.user.id, rol: 'admin' },
    });

    await redis.set(`user:${req.user.id}:empresa_activa`, empresa.id);

    res.json(empresa);
  } catch (e: any) {
    if (e.code === 'P2002') return res.status(400).json({ error: 'Ya existe una empresa con ese NIF' });
    res.status(500).json({ error: 'Error creando empresa' });
  }
});

// PUT /empresas/:id
router.put('/:id', async (req: any, res: Response) => {
  try {
    const eu = await prisma.empresaUsuario.findUnique({
      where: { empresaId_usuarioId: { empresaId: req.params.id, usuarioId: req.user.id } },
    });
    if (!eu || eu.rol !== 'admin') return res.status(403).json({ error: 'No tienes permisos' });

    const { nombre, nif, email, telefono, direccion } = req.body;
    const empresa = await prisma.empresa.update({
      where: { id: req.params.id },
      data: { nombre, nif, email, telefono, direccion },
    });
    res.json(empresa);
  } catch {
    res.status(500).json({ error: 'Error actualizando empresa' });
  }
});

// POST /empresas/:id/usuarios
router.post('/:id/usuarios', async (req: any, res: Response) => {
  try {
    const eu = await prisma.empresaUsuario.findUnique({
      where: { empresaId_usuarioId: { empresaId: req.params.id, usuarioId: req.user.id } },
    });
    if (!eu || eu.rol !== 'admin') return res.status(403).json({ error: 'No tienes permisos' });

    const { email, rol } = req.body;
    const usuario = await prisma.usuario.findUnique({ where: { email } });
    if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });

    const created = await prisma.empresaUsuario.create({
      data: { empresaId: req.params.id, usuarioId: usuario.id, rol: rol || 'usuario' },
    });
    res.json(created);
  } catch (e: any) {
    if (e.code === 'P2002') return res.status(400).json({ error: 'El usuario ya pertenece a esta empresa' });
    res.status(500).json({ error: 'Error anadiendo usuario' });
  }
});

// DELETE /empresas/:id/usuarios/:usuarioId
router.delete('/:id/usuarios/:usuarioId', async (req: any, res: Response) => {
  try {
    const eu = await prisma.empresaUsuario.findUnique({
      where: { empresaId_usuarioId: { empresaId: req.params.id, usuarioId: req.user.id } },
    });
    if (!eu || eu.rol !== 'admin') return res.status(403).json({ error: 'No tienes permisos' });

    await prisma.empresaUsuario.delete({
      where: { empresaId_usuarioId: { empresaId: req.params.id, usuarioId: req.params.usuarioId } },
    });
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Error eliminando usuario' });
  }
});

// PUT /empresas/:id/seleccionar
router.put('/:id/seleccionar', async (req: any, res: Response) => {
  try {
    const eu = await prisma.empresaUsuario.findUnique({
      where: { empresaId_usuarioId: { empresaId: req.params.id, usuarioId: req.user.id } },
    });
    if (!eu) return res.status(403).json({ error: 'No perteneces a esta empresa' });

    await redis.set(`user:${req.user.id}:empresa_activa`, req.params.id);

    const empresa = await prisma.empresa.findUnique({ where: { id: req.params.id } });
    res.json({ ok: true, empresa });
  } catch {
    res.status(500).json({ error: 'Error seleccionando empresa' });
  }
});

export default router;
