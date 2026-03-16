import { Router, Response } from 'express';
import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import { prisma } from '../../config/database';
import { authMiddleware, AuthRequest } from '../../middleware/auth';

const router = Router();

// All routes require authentication
router.use(authMiddleware);

// GET /auth/2fa/status
router.get('/status', async (req: AuthRequest, res: Response) => {
  try {
    const usuario = await prisma.usuario.findUnique({ where: { id: req.user!.id } });
    res.json({ enabled: usuario?.twoFactorEnabled || false });
  } catch {
    res.status(500).json({ error: 'Error obteniendo estado 2FA' });
  }
});

// POST /auth/2fa/setup — Generate secret + QR
router.post('/setup', async (req: AuthRequest, res: Response) => {
  try {
    const usuario = await prisma.usuario.findUnique({ where: { id: req.user!.id } });
    if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' });
    if (usuario.twoFactorEnabled) return res.status(400).json({ error: '2FA ya está activado' });

    const secret = speakeasy.generateSecret({
      name: `NEXO ERP (${usuario.email})`,
      issuer: 'NEXO ERP',
    });

    // Save secret temporarily (not enabled yet until verified)
    await prisma.usuario.update({
      where: { id: usuario.id },
      data: { twoFactorSecret: secret.base32 },
    });

    const qrDataUrl = await QRCode.toDataURL(secret.otpauth_url!);

    res.json({
      secret: secret.base32,
      qrCode: qrDataUrl,
    });
  } catch (error) {
    res.status(500).json({ error: 'Error configurando 2FA' });
  }
});

// POST /auth/2fa/verify — Verify code and enable 2FA
router.post('/verify', async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ error: 'Código requerido' });

    const usuario = await prisma.usuario.findUnique({ where: { id: req.user!.id } });
    if (!usuario || !usuario.twoFactorSecret) {
      return res.status(400).json({ error: 'Primero ejecuta /setup' });
    }

    const verified = speakeasy.totp.verify({
      secret: usuario.twoFactorSecret,
      encoding: 'base32',
      token: code,
      window: 2,
    });

    if (!verified) {
      return res.status(400).json({ error: 'Código incorrecto' });
    }

    await prisma.usuario.update({
      where: { id: usuario.id },
      data: { twoFactorEnabled: true },
    });

    res.json({ message: '2FA activado correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'Error verificando código' });
  }
});

// POST /auth/2fa/disable
router.post('/disable', async (req: AuthRequest, res: Response) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ error: 'Código requerido para desactivar' });

    const usuario = await prisma.usuario.findUnique({ where: { id: req.user!.id } });
    if (!usuario || !usuario.twoFactorSecret) {
      return res.status(400).json({ error: '2FA no está configurado' });
    }

    const verified = speakeasy.totp.verify({
      secret: usuario.twoFactorSecret,
      encoding: 'base32',
      token: code,
      window: 2,
    });

    if (!verified) {
      return res.status(400).json({ error: 'Código incorrecto' });
    }

    await prisma.usuario.update({
      where: { id: usuario.id },
      data: { twoFactorEnabled: false, twoFactorSecret: null },
    });

    res.json({ message: '2FA desactivado' });
  } catch (error) {
    res.status(500).json({ error: 'Error desactivando 2FA' });
  }
});

export default router;
