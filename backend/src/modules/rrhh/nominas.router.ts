import { Router, Response } from 'express';
import { prisma } from '../../config/database';
import { generarNominaPDF } from './nomina-pdf.generator';
import { generarCertificadoRetencionesPDF } from './certificado-retenciones-pdf.generator';

const router = Router();

// ============================================================
// EMPLEADOS (vista nominas)
// ============================================================

// GET /nominas/empleados
router.get('/empleados', async (req: any, res: Response) => {
  try {
    const { page = '1', limit = '50', search = '', activo } = req.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const where: any = {};
    if (search) {
      where.OR = [
        { nombre: { contains: search, mode: 'insensitive' } },
        { apellidos: { contains: search, mode: 'insensitive' } },
        { nif: { contains: search, mode: 'insensitive' } },
        { numeroEmpleado: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (activo !== undefined) where.activo = activo === 'true';
    else where.activo = true;

    const [data, total] = await Promise.all([
      prisma.empleado.findMany({
        where,
        skip,
        take: parseInt(limit),
        orderBy: [{ apellidos: 'asc' }, { nombre: 'asc' }],
        include: {
          departamento: true,
          puesto: true,
        },
      }),
      prisma.empleado.count({ where }),
    ]);

    res.json({
      data,
      total,
      totalPages: Math.ceil(total / parseInt(limit)),
      page: parseInt(page),
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /nominas/empleados
router.post('/empleados', async (req: any, res: Response) => {
  try {
    const {
      usuarioId, nombre, apellidos, nif, nSS, categoria,
      salarioBruto, cuentaBancaria, tipoContrato, jornadaHoras,
      retencionIRPF, departamentoId, fechaAlta,
    } = req.body;

    if (!nombre || !apellidos || !nif) {
      return res.status(400).json({ error: 'Faltan campos obligatorios: nombre, apellidos, nif' });
    }

    const existingNif = await prisma.empleado.findUnique({ where: { nif } });
    if (existingNif) {
      return res.status(400).json({ error: 'Ya existe un empleado con ese NIF' });
    }

    // Auto-generate numeroEmpleado
    const lastEmpleado = await prisma.empleado.findFirst({
      orderBy: { numeroEmpleado: 'desc' },
      select: { numeroEmpleado: true },
    });
    let nextNum = 1;
    if (lastEmpleado?.numeroEmpleado) {
      const match = lastEmpleado.numeroEmpleado.match(/EMP(\d+)/);
      if (match) nextNum = parseInt(match[1]) + 1;
    }
    const numeroEmpleado = `EMP${String(nextNum).padStart(3, '0')}`;

    // Create or find usuario
    let resolvedUsuarioId = usuarioId;
    if (!resolvedUsuarioId) {
      const email = `${nif.toLowerCase()}@empleado.local`;
      const existingUsuario = await prisma.usuario.findFirst({ where: { email } });
      if (existingUsuario) {
        const linked = await prisma.empleado.findUnique({ where: { usuarioId: existingUsuario.id } });
        if (linked) {
          return res.status(400).json({ error: 'Este usuario ya tiene un empleado vinculado' });
        }
        resolvedUsuarioId = existingUsuario.id;
      } else {
        const nuevoUsuario = await prisma.usuario.create({
          data: {
            nombre,
            apellidos,
            email,
            password: 'changeme123',
            rol: 'EMPLEADO',
            activo: true,
          },
        });
        resolvedUsuarioId = nuevoUsuario.id;
      }
    }

    const empleado = await prisma.empleado.create({
      data: {
        usuarioId: resolvedUsuarioId,
        numeroEmpleado,
        nif,
        nombre,
        apellidos,
        nSS: nSS || undefined,
        categoria: categoria || undefined,
        salarioBruto: salarioBruto ?? 0,
        cuentaBancaria: cuentaBancaria || undefined,
        tipoContrato: tipoContrato || 'INDEFINIDO',
        jornadaHoras: jornadaHoras ?? 40,
        retencionIRPF: retencionIRPF ?? 15,
        departamentoId: departamentoId || undefined,
        fechaAlta: fechaAlta ? new Date(fechaAlta) : new Date(),
        activo: true,
      },
      include: { departamento: true, puesto: true },
    });

    res.status(201).json(empleado);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /nominas/empleados/:id
router.put('/empleados/:id', async (req: any, res: Response) => {
  try {
    const existing = await prisma.empleado.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'No encontrado' });

    const {
      nombre, apellidos, nif, nSS, categoria,
      salarioBruto, cuentaBancaria, tipoContrato, jornadaHoras,
      retencionIRPF, departamentoId,
    } = req.body;

    const data: any = {};
    if (nombre !== undefined) data.nombre = nombre;
    if (apellidos !== undefined) data.apellidos = apellidos;
    if (nif !== undefined) data.nif = nif;
    if (nSS !== undefined) data.nSS = nSS;
    if (categoria !== undefined) data.categoria = categoria;
    if (salarioBruto !== undefined) data.salarioBruto = salarioBruto;
    if (cuentaBancaria !== undefined) data.cuentaBancaria = cuentaBancaria;
    if (tipoContrato !== undefined) data.tipoContrato = tipoContrato;
    if (jornadaHoras !== undefined) data.jornadaHoras = jornadaHoras;
    if (retencionIRPF !== undefined) data.retencionIRPF = retencionIRPF;
    if (departamentoId !== undefined) data.departamentoId = departamentoId || null;

    const empleado = await prisma.empleado.update({
      where: { id: req.params.id },
      data,
      include: { departamento: true, puesto: true },
    });

    res.json(empleado);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /nominas/empleados/:id/nominas - historia de nominas de un empleado
router.get('/empleados/:id/nominas', async (req: any, res: Response) => {
  try {
    const nominas = await prisma.nomina.findMany({
      where: { empleadoId: req.params.id },
      orderBy: { periodo: 'desc' },
      include: {
        empleado: { select: { nombre: true, apellidos: true, numeroEmpleado: true } },
      },
    });
    res.json(nominas);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ============================================================
// CALCULO DE NOMINAS
// ============================================================

// Cuotas SS trabajador (Spain 2024)
const SS_CONTINGENCIAS_COMUNES = 0.047;  // 4.70%
const SS_DESEMPLEO = 0.0155;             // 1.55%
const SS_FORMACION = 0.001;              // 0.10%
const SS_HORAS_EXTRA_FM = 0.02;          // 2.00% horas extra fuerza mayor

function calcularNomina(empleado: any, conceptosDefault: any[]) {
  const salarioBrutoMensual = empleado.salarioBruto;

  // Devengos: salario base + complementos default tipo DEVENGO
  const complementos: { codigo: string; nombre: string; importe: number }[] = [];
  let totalComplementos = 0;

  for (const c of conceptosDefault) {
    if (c.tipo === 'DEVENGO' && c.esDefault) {
      const importe = c.porcentaje
        ? Math.round(salarioBrutoMensual * (c.porcentaje / 100) * 100) / 100
        : c.cantidad ?? 0;
      complementos.push({ codigo: c.codigo, nombre: c.nombre, importe });
      totalComplementos += importe;
    }
  }

  const totalDevengado = Math.round((salarioBrutoMensual + totalComplementos) * 100) / 100;

  // Base de contribucion = total devengado
  const baseContribucion = totalDevengado;

  // Cuotas SS trabajador
  const cuotaContingencias = Math.round(baseContribucion * SS_CONTINGENCIAS_COMUNES * 100) / 100;
  const cuotaDesempleo = Math.round(baseContribucion * SS_DESEMPLEO * 100) / 100;
  const cuotaFormacion = Math.round(baseContribucion * SS_FORMACION * 100) / 100;
  const cuotaSS = Math.round((cuotaContingencias + cuotaDesempleo + cuotaFormacion) * 100) / 100;

  // IRPF
  const pctIRPF = empleado.retencionIRPF || 15;
  const retencionIRPF = Math.round(totalDevengado * (pctIRPF / 100) * 100) / 100;

  // Deducciones adicionales por conceptos default
  const deduccionesExtra: { codigo: string; nombre: string; importe: number }[] = [];
  let totalDeduccionesExtra = 0;

  for (const c of conceptosDefault) {
    if (c.tipo === 'DEDUCCION' && c.esDefault) {
      const importe = c.porcentaje
        ? Math.round(totalDevengado * (c.porcentaje / 100) * 100) / 100
        : c.cantidad ?? 0;
      deduccionesExtra.push({ codigo: c.codigo, nombre: c.nombre, importe });
      totalDeduccionesExtra += importe;
    }
  }

  const totalDeducciones = Math.round((cuotaSS + retencionIRPF + totalDeduccionesExtra) * 100) / 100;
  const liquido = Math.round((totalDevengado - totalDeducciones) * 100) / 100;

  return {
    salarioBruto: salarioBrutoMensual,
    complementos: complementos.length > 0 ? complementos : null,
    deducciones: deduccionesExtra.length > 0 ? deduccionesExtra : null,
    baseContribucion,
    cuotaSS,
    irpf: pctIRPF,
    retencionIRPF,
    seguridadSocial: cuotaSS,
    totalDevengado,
    totalDeducciones,
    salarioNeto: liquido,
    liquido,
  };
}

// POST /nominas/calcular - calcular nominas de todos los empleados activos para un periodo
router.post('/calcular', async (req: any, res: Response) => {
  try {
    const { periodo } = req.body;
    if (!periodo) {
      return res.status(400).json({ error: 'El periodo es obligatorio (formato: YYYY-MM)' });
    }
    if (!/^\d{4}-\d{2}$/.test(periodo)) {
      return res.status(400).json({ error: 'Formato de periodo invalido. Use YYYY-MM (ej: 2027-01)' });
    }

    // Obtener empleados activos
    const empleados = await prisma.empleado.findMany({
      where: { activo: true },
    });

    if (empleados.length === 0) {
      return res.status(400).json({ error: 'No hay empleados activos' });
    }

    // Obtener conceptos default
    const conceptosDefault = await prisma.conceptoNomina.findMany({
      where: { esDefault: true, activo: true },
    });

    // Verificar nominas existentes para el periodo
    const existingNominas = await prisma.nomina.findMany({
      where: { periodo },
      select: { empleadoId: true, id: true, estado: true },
    });
    const existingMap = new Map(existingNominas.map(n => [n.empleadoId, n]));

    const nominasCreadas: any[] = [];
    const nominasActualizadas: any[] = [];
    let omitidas = 0;

    for (const emp of empleados) {
      const existing = existingMap.get(emp.id);
      const calculo = calcularNomina(emp, conceptosDefault);

      if (existing) {
        // Solo recalcular si esta en BORRADOR o CALCULADA
        if (existing.estado === 'BORRADOR' || existing.estado === 'CALCULADA') {
          const updated = await prisma.nomina.update({
            where: { id: existing.id },
            data: {
              ...calculo,
              estado: 'CALCULADA',
            },
            include: {
              empleado: { select: { nombre: true, apellidos: true, numeroEmpleado: true, nif: true } },
            },
          });
          nominasActualizadas.push(updated);
        } else {
          omitidas++;
        }
      } else {
        const created = await prisma.nomina.create({
          data: {
            empleadoId: emp.id,
            periodo,
            ...calculo,
            estado: 'CALCULADA',
          },
          include: {
            empleado: { select: { nombre: true, apellidos: true, numeroEmpleado: true, nif: true } },
          },
        });
        nominasCreadas.push(created);
      }
    }

    res.json({
      message: `Se procesaron ${nominasCreadas.length + nominasActualizadas.length} nominas para ${periodo}`,
      total: nominasCreadas.length + nominasActualizadas.length,
      creadas: nominasCreadas.length,
      actualizadas: nominasActualizadas.length,
      omitidas,
      nominas: [...nominasCreadas, ...nominasActualizadas],
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /nominas/periodo/:periodo - obtener todas las nominas de un periodo
router.get('/periodo/:periodo', async (req: any, res: Response) => {
  try {
    const { periodo } = req.params;

    const data = await prisma.nomina.findMany({
      where: { periodo },
      orderBy: { empleado: { apellidos: 'asc' } },
      include: {
        empleado: {
          select: {
            id: true, nombre: true, apellidos: true,
            numeroEmpleado: true, nif: true, nSS: true,
            tipoContrato: true, categoria: true,
            departamento: true,
          },
        },
      },
    });

    // Resumen del periodo
    const resumen = {
      totalBruto: 0,
      totalNeto: 0,
      totalSS: 0,
      totalIRPF: 0,
      totalDeducciones: 0,
      numNominas: data.length,
    };

    for (const n of data) {
      resumen.totalBruto += n.salarioBruto;
      resumen.totalNeto += n.liquido;
      resumen.totalSS += n.cuotaSS;
      resumen.totalIRPF += n.retencionIRPF;
      resumen.totalDeducciones += n.totalDeducciones;
    }

    // Round
    resumen.totalBruto = Math.round(resumen.totalBruto * 100) / 100;
    resumen.totalNeto = Math.round(resumen.totalNeto * 100) / 100;
    resumen.totalSS = Math.round(resumen.totalSS * 100) / 100;
    resumen.totalIRPF = Math.round(resumen.totalIRPF * 100) / 100;
    resumen.totalDeducciones = Math.round(resumen.totalDeducciones * 100) / 100;

    res.json({ data, total: data.length, resumen });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ============================================================
// CONCEPTOS DE NOMINA
// ============================================================

// GET /nominas/conceptos
router.get('/conceptos', async (req: any, res: Response) => {
  try {
    const conceptos = await prisma.conceptoNomina.findMany({
      orderBy: [{ tipo: 'asc' }, { nombre: 'asc' }],
    });
    res.json(conceptos);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /nominas/conceptos
router.post('/conceptos', async (req: any, res: Response) => {
  try {
    const { codigo, nombre, tipo, porcentaje, cantidad, esDefault } = req.body;
    if (!codigo || !nombre || !tipo) {
      return res.status(400).json({ error: 'Faltan campos obligatorios: codigo, nombre, tipo' });
    }
    if (!['DEVENGO', 'DEDUCCION'].includes(tipo)) {
      return res.status(400).json({ error: 'Tipo debe ser DEVENGO o DEDUCCION' });
    }

    const existing = await prisma.conceptoNomina.findUnique({ where: { codigo } });
    if (existing) {
      return res.status(400).json({ error: 'Ya existe un concepto con ese codigo' });
    }

    const concepto = await prisma.conceptoNomina.create({
      data: {
        codigo,
        nombre,
        tipo,
        porcentaje: porcentaje ?? null,
        cantidad: cantidad ?? null,
        esDefault: esDefault ?? false,
      },
    });
    res.status(201).json(concepto);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /nominas/conceptos/:id
router.put('/conceptos/:id', async (req: any, res: Response) => {
  try {
    const existing = await prisma.conceptoNomina.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'No encontrado' });

    const { codigo, nombre, tipo, porcentaje, cantidad, esDefault, activo } = req.body;
    const data: any = {};
    if (codigo !== undefined) data.codigo = codigo;
    if (nombre !== undefined) data.nombre = nombre;
    if (tipo !== undefined) data.tipo = tipo;
    if (porcentaje !== undefined) data.porcentaje = porcentaje;
    if (cantidad !== undefined) data.cantidad = cantidad;
    if (esDefault !== undefined) data.esDefault = esDefault;
    if (activo !== undefined) data.activo = activo;

    const concepto = await prisma.conceptoNomina.update({
      where: { id: req.params.id },
      data,
    });
    res.json(concepto);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// DELETE /nominas/conceptos/:id
router.delete('/conceptos/:id', async (req: any, res: Response) => {
  try {
    await prisma.conceptoNomina.delete({ where: { id: req.params.id } });
    res.json({ message: 'Concepto eliminado' });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ============================================================
// RESUMEN ANUAL
// ============================================================

// GET /nominas/resumen/:year
router.get('/resumen/:year', async (req: any, res: Response) => {
  try {
    const year = req.params.year;
    if (!/^\d{4}$/.test(year)) {
      return res.status(400).json({ error: 'Formato de ano invalido' });
    }

    const nominas = await prisma.nomina.findMany({
      where: {
        periodo: { startsWith: year },
      },
      select: {
        periodo: true,
        salarioBruto: true,
        cuotaSS: true,
        retencionIRPF: true,
        totalDeducciones: true,
        liquido: true,
        salarioNeto: true,
      },
    });

    // Agrupar por mes
    const mesMap: Record<string, {
      mes: string;
      totalBruto: number;
      totalNeto: number;
      totalSS: number;
      totalIRPF: number;
      numNominas: number;
    }> = {};

    for (let m = 1; m <= 12; m++) {
      const mesKey = `${year}-${String(m).padStart(2, '0')}`;
      mesMap[mesKey] = {
        mes: mesKey,
        totalBruto: 0,
        totalNeto: 0,
        totalSS: 0,
        totalIRPF: 0,
        numNominas: 0,
      };
    }

    for (const n of nominas) {
      const entry = mesMap[n.periodo];
      if (entry) {
        entry.totalBruto += n.salarioBruto;
        entry.totalNeto += n.liquido || n.salarioNeto;
        entry.totalSS += n.cuotaSS;
        entry.totalIRPF += n.retencionIRPF;
        entry.numNominas++;
      }
    }

    const meses = Object.values(mesMap).map(m => ({
      ...m,
      totalBruto: Math.round(m.totalBruto * 100) / 100,
      totalNeto: Math.round(m.totalNeto * 100) / 100,
      totalSS: Math.round(m.totalSS * 100) / 100,
      totalIRPF: Math.round(m.totalIRPF * 100) / 100,
    }));

    const totales = {
      totalBruto: meses.reduce((s, m) => s + m.totalBruto, 0),
      totalNeto: meses.reduce((s, m) => s + m.totalNeto, 0),
      totalSS: meses.reduce((s, m) => s + m.totalSS, 0),
      totalIRPF: meses.reduce((s, m) => s + m.totalIRPF, 0),
      totalNominas: meses.reduce((s, m) => s + m.numNominas, 0),
    };

    res.json({ meses, totales });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ============================================================
// INCIDENCIAS
// ============================================================

// GET /nominas/incidencias
router.get('/incidencias', async (req: any, res: Response) => {
  try {
    const { empleadoId, tipo, page = '1', limit = '50' } = req.query as any;
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const where: any = {};
    if (empleadoId) where.empleadoId = empleadoId;
    if (tipo) where.tipo = tipo;

    const [data, total] = await Promise.all([
      prisma.incidenciaNomina.findMany({
        where,
        skip,
        take: parseInt(limit),
        orderBy: { fechaInicio: 'desc' },
        include: {
          empleado: { select: { nombre: true, apellidos: true, numeroEmpleado: true } },
        },
      }),
      prisma.incidenciaNomina.count({ where }),
    ]);

    res.json({ data, total, totalPages: Math.ceil(total / parseInt(limit)), page: parseInt(page) });
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// POST /nominas/incidencias
router.post('/incidencias', async (req: any, res: Response) => {
  try {
    const { empleadoId, tipo, fechaInicio, fechaFin, observaciones } = req.body;
    if (!empleadoId || !tipo || !fechaInicio) {
      return res.status(400).json({ error: 'Faltan campos obligatorios' });
    }

    const incidencia = await prisma.incidenciaNomina.create({
      data: {
        empleadoId,
        tipo,
        fechaInicio: new Date(fechaInicio),
        fechaFin: fechaFin ? new Date(fechaFin) : null,
        observaciones,
      },
      include: {
        empleado: { select: { nombre: true, apellidos: true } },
      },
    });
    res.status(201).json(incidencia);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// ============================================================
// DETALLE / APROBAR / PAGAR (wildcard :id - debe ir al final)
// ============================================================

// GET /nominas/:id - obtener detalle de una nomina
router.get('/:id', async (req: any, res: Response) => {
  try {
    const nomina = await prisma.nomina.findUnique({
      where: { id: req.params.id },
      include: {
        empleado: {
          select: {
            id: true, nombre: true, apellidos: true,
            numeroEmpleado: true, nif: true, nSS: true,
            cuentaBancaria: true, tipoContrato: true,
            categoria: true, departamento: true, puesto: true,
          },
        },
      },
    });

    if (!nomina) return res.status(404).json({ error: 'Nomina no encontrada' });
    res.json(nomina);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /nominas/:id/aprobar
router.put('/:id/aprobar', async (req: any, res: Response) => {
  try {
    const existing = await prisma.nomina.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'No encontrada' });
    if (existing.estado !== 'CALCULADA' && existing.estado !== 'BORRADOR') {
      return res.status(400).json({ error: 'Solo se pueden aprobar nominas en estado BORRADOR o CALCULADA' });
    }

    const nomina = await prisma.nomina.update({
      where: { id: req.params.id },
      data: { estado: 'APROBADA' },
      include: {
        empleado: { select: { nombre: true, apellidos: true, numeroEmpleado: true } },
      },
    });
    res.json(nomina);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// PUT /nominas/:id/pagar
router.put('/:id/pagar', async (req: any, res: Response) => {
  try {
    const existing = await prisma.nomina.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'No encontrada' });
    if (existing.estado !== 'APROBADA') {
      return res.status(400).json({ error: 'Solo se pueden pagar nominas en estado APROBADA' });
    }

    const nomina = await prisma.nomina.update({
      where: { id: req.params.id },
      data: { estado: 'PAGADA', fechaPago: new Date() },
      include: {
        empleado: { select: { nombre: true, apellidos: true, numeroEmpleado: true } },
      },
    });
    res.json(nomina);
  } catch (e: any) {
    res.status(500).json({ error: e.message });
  }
});

// GET /nominas/:id/pdf
router.get('/:id/pdf', async (req: any, res: Response) => {
  try {
    const pdf = await generarNominaPDF(req.params.id);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="nomina-${req.params.id.slice(-6)}.pdf"`);
    res.send(pdf);
  } catch (e: any) { res.status(404).json({ error: e.message }); }
});

// GET /nominas/certificado-retenciones/:empleadoId?year=2027
router.get('/certificado-retenciones/:empleadoId', async (req: any, res: Response) => {
  try {
    const year = parseInt(req.query.year as string) || new Date().getFullYear();
    const pdf = await generarCertificadoRetencionesPDF(req.params.empleadoId, year);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="certificado-retenciones-${year}.pdf"`);
    res.send(pdf);
  } catch (e: any) { res.status(404).json({ error: e.message }); }
});

export default router;
