import { Router, Response } from 'express';
import { prisma } from '../../config/database';
import { AuthRequest } from '../../middleware/auth';

const router = Router();

router.get('/', async (_req: AuthRequest, res: Response) => {
  try {
    const almacenes = await prisma.almacen.findMany({
      orderBy: [{ principal: 'desc' }, { nombre: 'asc' }],
      include: {
        responsable: { select: { id: true, nombre: true, apellidos: true } },
        _count: { select: { stocks: true, traspasosSalida: true, traspasosEntrada: true } },
      },
    });

    const conValoracion = await Promise.all(almacenes.map(async (a) => {
      const agg = await prisma.stockAlmacen.aggregate({
        where: { almacenId: a.id, cantidad: { gt: 0 } },
        _sum: { cantidad: true },
        _count: true,
      });
      const stockItems = await prisma.stockAlmacen.findMany({
        where: { almacenId: a.id, cantidad: { gt: 0 } },
        include: { articulo: { select: { precioCoste: true } } },
      });
      const valor = stockItems.reduce((s, si) => s + si.cantidad * (si.articulo.precioCoste || 0), 0);
      return {
        ...a,
        totalArticulos: agg._count,
        totalUnidades: agg._sum.cantidad || 0,
        valorStock: Math.round(valor * 100) / 100,
      };
    }));

    res.json(conValoracion);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo almacenes' });
  }
});

router.post('/', async (req: AuthRequest, res: Response) => {
  try {
    const { codigo, nombre, direccion, responsableId, principal } = req.body;
    if (!codigo || !nombre) return res.status(400).json({ error: 'Código y nombre son obligatorios' });

    if (principal) {
      await prisma.almacen.updateMany({ where: { principal: true }, data: { principal: false } });
    }

    const almacen = await prisma.almacen.create({
      data: { codigo, nombre, direccion, responsableId: responsableId || null, principal: !!principal },
    });
    res.status(201).json(almacen);
  } catch (error: any) {
    if (error.code === 'P2002') return res.status(400).json({ error: 'Ya existe un almacén con ese código' });
    res.status(500).json({ error: 'Error creando almacén' });
  }
});

router.put('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const { codigo, nombre, direccion, responsableId, activo, principal } = req.body;

    if (principal) {
      await prisma.almacen.updateMany({ where: { principal: true, id: { not: req.params.id } }, data: { principal: false } });
    }

    const almacen = await prisma.almacen.update({
      where: { id: req.params.id },
      data: { ...(codigo && { codigo }), ...(nombre && { nombre }), direccion, responsableId: responsableId || null, ...(activo !== undefined && { activo }), ...(principal !== undefined && { principal }) },
    });
    res.json(almacen);
  } catch (error: any) {
    if (error.code === 'P2002') return res.status(400).json({ error: 'Ya existe un almacén con ese código' });
    res.status(500).json({ error: 'Error actualizando almacén' });
  }
});

router.delete('/:id', async (req: AuthRequest, res: Response) => {
  try {
    const stockCount = await prisma.stockAlmacen.count({ where: { almacenId: req.params.id, cantidad: { gt: 0 } } });
    if (stockCount > 0) return res.status(400).json({ error: `El almacén tiene ${stockCount} artículos con stock. Traslade el stock antes de eliminar.` });
    await prisma.almacen.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  } catch (error) {
    res.status(500).json({ error: 'Error eliminando almacén' });
  }
});

router.get('/stock-global', async (_req: AuthRequest, res: Response) => {
  try {
    const almacenes = await prisma.almacen.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } });
    const stocks = await prisma.stockAlmacen.findMany({
      where: { cantidad: { gt: 0 } },
      include: {
        articulo: { select: { id: true, referencia: true, nombre: true, precioCoste: true, precioVenta: true, stockActual: true, stockMinimo: true, unidadMedida: true } },
        almacen: { select: { id: true, codigo: true, nombre: true } },
      },
    });

    const articuloMap: Record<string, any> = {};
    for (const s of stocks) {
      if (!articuloMap[s.articuloId]) {
        articuloMap[s.articuloId] = {
          ...s.articulo,
          almacenes: {},
          totalStock: 0,
        };
      }
      articuloMap[s.articuloId].almacenes[s.almacenId] = { cantidad: s.cantidad, ubicacion: s.ubicacion, stockMinimo: s.stockMinimo };
      articuloMap[s.articuloId].totalStock += s.cantidad;
    }

    res.json({ almacenes, articulos: Object.values(articuloMap) });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo stock global' });
  }
});

router.get('/:id/stock', async (req: AuthRequest, res: Response) => {
  try {
    const stocks = await prisma.stockAlmacen.findMany({
      where: { almacenId: req.params.id },
      include: {
        articulo: { select: { id: true, referencia: true, nombre: true, precioCoste: true, precioVenta: true, unidadMedida: true, stockMinimo: true, imagen: true } },
      },
      orderBy: { articulo: { nombre: 'asc' } },
    });

    const valor = stocks.reduce((s, si) => s + si.cantidad * (si.articulo.precioCoste || 0), 0);

    res.json({
      stocks,
      resumen: {
        totalArticulos: stocks.filter(s => s.cantidad > 0).length,
        totalUnidades: stocks.reduce((s, si) => s + si.cantidad, 0),
        valorTotal: Math.round(valor * 100) / 100,
        bajosStock: stocks.filter(s => s.stockMinimo > 0 && s.cantidad <= s.stockMinimo).length,
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo stock del almacén' });
  }
});

router.post('/movimiento', async (req: AuthRequest, res: Response) => {
  try {
    const { articuloId, almacenOrigenId, almacenDestinoId, cantidad, tipo, motivo, documentoTipo, documentoId } = req.body;
    if (!articuloId || !cantidad || cantidad <= 0) return res.status(400).json({ error: 'Artículo y cantidad positiva son obligatorios' });
    if (!['ENTRADA', 'SALIDA', 'TRASPASO', 'AJUSTE'].includes(tipo)) return res.status(400).json({ error: 'Tipo inválido' });

    if (tipo === 'TRASPASO' && (!almacenOrigenId || !almacenDestinoId)) {
      return res.status(400).json({ error: 'Traspaso requiere almacén origen y destino' });
    }
    if (tipo === 'ENTRADA' && !almacenDestinoId) {
      return res.status(400).json({ error: 'Entrada requiere almacén destino' });
    }
    if (tipo === 'SALIDA' && !almacenOrigenId) {
      return res.status(400).json({ error: 'Salida requiere almacén origen' });
    }

    await prisma.$transaction(async (tx) => {
      if (almacenOrigenId && (tipo === 'SALIDA' || tipo === 'TRASPASO')) {
        const stockOrigen = await tx.stockAlmacen.findUnique({ where: { articuloId_almacenId: { articuloId, almacenId: almacenOrigenId } } });
        if (!stockOrigen || stockOrigen.cantidad < cantidad) {
          throw new Error(`Stock insuficiente en almacén origen (disponible: ${stockOrigen?.cantidad || 0})`);
        }
        await tx.stockAlmacen.update({ where: { articuloId_almacenId: { articuloId, almacenId: almacenOrigenId } }, data: { cantidad: { decrement: cantidad } } });
      }

      if (almacenDestinoId && (tipo === 'ENTRADA' || tipo === 'TRASPASO')) {
        await tx.stockAlmacen.upsert({
          where: { articuloId_almacenId: { articuloId, almacenId: almacenDestinoId } },
          create: { articuloId, almacenId: almacenDestinoId, cantidad },
          update: { cantidad: { increment: cantidad } },
        });
      }

      if (tipo === 'AJUSTE') {
        const almacenId = almacenDestinoId || almacenOrigenId;
        if (!almacenId) throw new Error('Ajuste requiere un almacén');
        await tx.stockAlmacen.upsert({
          where: { articuloId_almacenId: { articuloId, almacenId } },
          create: { articuloId, almacenId, cantidad },
          update: { cantidad },
        });
      }

      await tx.movimientoAlmacen.create({
        data: { articuloId, almacenOrigenId: almacenOrigenId || null, almacenDestinoId: almacenDestinoId || null, cantidad, tipo, motivo: motivo || null, documentoTipo: documentoTipo || null, documentoId: documentoId || null, usuarioId: req.user?.id || null },
      });
    });

    res.status(201).json({ ok: true });
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Error creando movimiento' });
  }
});

router.post('/traspaso', async (req: AuthRequest, res: Response) => {
  try {
    const { almacenOrigenId, almacenDestinoId, lineas } = req.body;
    if (!almacenOrigenId || !almacenDestinoId || !lineas?.length) {
      return res.status(400).json({ error: 'Almacén origen, destino y líneas son obligatorios' });
    }

    const counter = await prisma.traspasoStock.count();
    const numero = `TR-${String(counter + 1).padStart(5, '0')}`;

    const traspaso = await prisma.$transaction(async (tx) => {
      const t = await tx.traspasoStock.create({
        data: {
          numero,
          almacenOrigenId,
          almacenDestinoId,
          creadoPorId: req.user?.id || '',
          lineas: {
            create: lineas.map((l: any) => ({ articuloId: l.articuloId, cantidad: l.cantidad, observaciones: l.observaciones || null })),
          },
        },
        include: { lineas: true },
      });

      for (const l of lineas) {
        const stockOrigen = await tx.stockAlmacen.findUnique({ where: { articuloId_almacenId: { articuloId: l.articuloId, almacenId: almacenOrigenId } } });
        if (!stockOrigen || stockOrigen.cantidad < l.cantidad) {
          throw new Error(`Stock insuficiente para artículo ${l.articuloId}`);
        }
        await tx.stockAlmacen.update({ where: { articuloId_almacenId: { articuloId: l.articuloId, almacenId: almacenOrigenId } }, data: { cantidad: { decrement: l.cantidad } } });
        await tx.stockAlmacen.upsert({
          where: { articuloId_almacenId: { articuloId: l.articuloId, almacenId: almacenDestinoId } },
          create: { articuloId: l.articuloId, almacenId: almacenDestinoId, cantidad: l.cantidad },
          update: { cantidad: { increment: l.cantidad } },
        });
        await tx.movimientoAlmacen.create({
          data: { articuloId: l.articuloId, almacenOrigenId, almacenDestinoId, cantidad: l.cantidad, tipo: 'TRASPASO', motivo: `Traspaso ${numero}`, usuarioId: req.user?.id || null },
        });
      }

      return t;
    });

    res.status(201).json(traspaso);
  } catch (error: any) {
    res.status(400).json({ error: error.message || 'Error creando traspaso' });
  }
});

router.get('/:id/movimientos', async (req: AuthRequest, res: Response) => {
  try {
    const { tipo, desde, hasta } = req.query;
    const where: any = { OR: [{ almacenOrigenId: req.params.id }, { almacenDestinoId: req.params.id }] };
    if (tipo) where.tipo = tipo;
    if (desde || hasta) {
      where.createdAt = {};
      if (desde) where.createdAt.gte = new Date(desde as string);
      if (hasta) where.createdAt.lte = new Date(hasta as string + 'T23:59:59');
    }

    const movimientos = await prisma.movimientoAlmacen.findMany({
      where,
      include: {
        articulo: { select: { id: true, referencia: true, nombre: true } },
        almacenOrigen: { select: { id: true, codigo: true, nombre: true } },
        almacenDestino: { select: { id: true, codigo: true, nombre: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    res.json(movimientos);
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo movimientos' });
  }
});

router.get('/:id/valoracion', async (req: AuthRequest, res: Response) => {
  try {
    const stocks = await prisma.stockAlmacen.findMany({
      where: { almacenId: req.params.id, cantidad: { gt: 0 } },
      include: { articulo: { select: { id: true, referencia: true, nombre: true, precioCoste: true, precioVenta: true, unidadMedida: true } } },
      orderBy: { articulo: { nombre: 'asc' } },
    });

    const lineas = stocks.map(s => ({
      articuloId: s.articulo.id,
      referencia: s.articulo.referencia,
      nombre: s.articulo.nombre,
      cantidad: s.cantidad,
      precioCoste: s.articulo.precioCoste || 0,
      precioVenta: s.articulo.precioVenta || 0,
      valorCoste: Math.round(s.cantidad * (s.articulo.precioCoste || 0) * 100) / 100,
      valorVenta: Math.round(s.cantidad * (s.articulo.precioVenta || 0) * 100) / 100,
      unidad: s.articulo.unidadMedida,
    }));

    res.json({
      lineas,
      totales: {
        articulos: lineas.length,
        unidades: lineas.reduce((s, l) => s + l.cantidad, 0),
        valorCoste: lineas.reduce((s, l) => s + l.valorCoste, 0),
        valorVenta: lineas.reduce((s, l) => s + l.valorVenta, 0),
      },
    });
  } catch (error) {
    res.status(500).json({ error: 'Error obteniendo valoración' });
  }
});

router.post('/seed-principal', async (_req: AuthRequest, res: Response) => {
  try {
    const existing = await prisma.almacen.findFirst({ where: { principal: true } });
    if (existing) return res.json({ ok: true, message: 'Ya existe almacén principal', id: existing.id });

    const almacen = await prisma.almacen.create({
      data: { codigo: 'PRINCIPAL', nombre: 'Almacén Principal', principal: true },
    });

    const articulos = await prisma.articulo.findMany({ where: { activo: true, controlStock: true }, select: { id: true, stockActual: true, stockMinimo: true } });
    if (articulos.length > 0) {
      await prisma.stockAlmacen.createMany({
        data: articulos.map(a => ({ articuloId: a.id, almacenId: almacen.id, cantidad: a.stockActual, stockMinimo: a.stockMinimo })),
        skipDuplicates: true,
      });
    }

    res.json({ ok: true, id: almacen.id, articulosMigrados: articulos.length });
  } catch (error) {
    res.status(500).json({ error: 'Error creando almacén principal' });
  }
});

export default router;
