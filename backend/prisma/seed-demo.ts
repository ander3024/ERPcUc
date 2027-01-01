import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding demo data...');

  // Admin user
  const hash = await bcrypt.hash('admin123', 10);
  const admin = await prisma.usuario.upsert({
    where: { email: 'admin@nexo.es' },
    update: { password: hash, rol: 'SUPERADMIN' },
    create: { email: 'admin@nexo.es', nombre: 'Admin', apellidos: 'NEXO', password: hash, rol: 'SUPERADMIN', activo: true },
  });

  // Empresa
  const empresa = await prisma.empresa.upsert({
    where: { id: 'empresa-demo' },
    update: {},
    create: {
      id: 'empresa-demo',
      nombre: 'NEXO Demo S.L.',
      cif: 'B12345678',
      direccion: 'Calle Gran Vía, 1',
      codigoPostal: '28001',
      ciudad: 'Madrid',
      provincia: 'Madrid',
      pais: 'España',
      telefono: '+34 91 000 0000',
      email: 'info@nexo-demo.es',
      web: 'https://nexo-demo.es',
      activa: true,
    },
  });

  // Ejercicio fiscal
  await prisma.ejercicioFiscal.upsert({
    where: { id: 'ej-2027' },
    update: {},
    create: {
      id: 'ej-2027',
      nombre: '2027',
      año: 2027,
      fechaInicio: new Date('2027-01-01'),
      fechaFin: new Date('2027-12-31'),
      activo: true,
      empresaId: empresa.id,
    },
  });

  // Serie facturación
  const serie = await prisma.serieFacturacion.upsert({
    where: { id: 'serie-a' },
    update: {},
    create: { id: 'serie-a', nombre: 'Serie A', prefijo: 'A', siguiente: 1, tipo: 'VENTAS', activa: true, empresaId: empresa.id },
  });

  // Forma de pago
  const formaPago = await prisma.formaPago.upsert({
    where: { id: 'fp-transferencia' },
    update: {},
    create: { id: 'fp-transferencia', nombre: 'Transferencia', tipo: 'TRANSFERENCIA', diasVencimiento: 30, activa: true },
  });

  // Clientes
  const clientes = [];
  const clienteNames = [
    { nombre: 'Empresa Tecnológica S.A.', cif: 'A11111111', email: 'tech@ejemplo.es', ciudad: 'Barcelona' },
    { nombre: 'Comercial del Sur S.L.', cif: 'B22222222', email: 'sur@ejemplo.es', ciudad: 'Sevilla' },
    { nombre: 'Industrias Norte S.A.', cif: 'A33333333', email: 'norte@ejemplo.es', ciudad: 'Bilbao' },
    { nombre: 'Distribuciones Levante', cif: 'B44444444', email: 'levante@ejemplo.es', ciudad: 'Valencia' },
    { nombre: 'Servicios Centrales S.L.', cif: 'B55555555', email: 'central@ejemplo.es', ciudad: 'Madrid' },
    { nombre: 'Construcciones Mediterráneas', cif: 'A66666666', email: 'med@ejemplo.es', ciudad: 'Málaga' },
    { nombre: 'Consulting Partners S.A.', cif: 'A77777777', email: 'partners@ejemplo.es', ciudad: 'Madrid' },
    { nombre: 'Logística Express S.L.', cif: 'B88888888', email: 'logistics@ejemplo.es', ciudad: 'Zaragoza' },
    { nombre: 'Alimentación Ibérica', cif: 'B99999999', email: 'iberia@ejemplo.es', ciudad: 'Valladolid' },
    { nombre: 'Software Solutions S.A.', cif: 'A10101010', email: 'solutions@ejemplo.es', ciudad: 'Madrid' },
    { nombre: 'Green Energy S.L.', cif: 'B20202020', email: 'green@ejemplo.es', ciudad: 'Murcia' },
    { nombre: 'AutoParts España S.A.', cif: 'A30303030', email: 'autoparts@ejemplo.es', ciudad: 'Toledo' },
    { nombre: 'Farmacia Global S.L.', cif: 'B40404040', email: 'farmacia@ejemplo.es', ciudad: 'Pamplona' },
    { nombre: 'Textil Europeo S.A.', cif: 'A50505050', email: 'textil@ejemplo.es', ciudad: 'Sabadell' },
    { nombre: 'Hostelería Premium S.L.', cif: 'B60606060', email: 'hotel@ejemplo.es', ciudad: 'Palma' },
  ];

  for (let i = 0; i < clienteNames.length; i++) {
    const c = clienteNames[i];
    const cliente = await prisma.cliente.upsert({
      where: { id: `cli-${i + 1}` },
      update: {},
      create: {
        id: `cli-${i + 1}`,
        nombre: c.nombre,
        cifNif: c.cif,
        email: c.email,
        telefono: `+34 9${i}0 ${100 + i * 11} ${200 + i * 7}`,
        direccion: `Calle Ejemplo ${i + 1}`,
        codigoPostal: `${28000 + i * 100}`,
        ciudad: c.ciudad,
        provincia: c.ciudad,
        pais: 'España',
        activo: true,
        empresaId: empresa.id,
      },
    });
    clientes.push(cliente);
  }

  // Proveedores
  const proveedorNames = [
    { nombre: 'Suministros Industriales S.A.', cif: 'A91919191' },
    { nombre: 'Materias Primas del Sur S.L.', cif: 'B82828282' },
    { nombre: 'Componentes Electrónicos S.A.', cif: 'A73737373' },
    { nombre: 'Embalajes Europa S.L.', cif: 'B64646464' },
    { nombre: 'Transporte Nacional S.A.', cif: 'A55555511' },
  ];

  for (let i = 0; i < proveedorNames.length; i++) {
    await prisma.proveedor.upsert({
      where: { id: `prov-${i + 1}` },
      update: {},
      create: {
        id: `prov-${i + 1}`,
        nombre: proveedorNames[i].nombre,
        cifNif: proveedorNames[i].cif,
        email: `proveedor${i + 1}@ejemplo.es`,
        activo: true,
        empresaId: empresa.id,
      },
    });
  }

  // Artículos
  const articulos = [];
  const articuloData = [
    { nombre: 'Servicio de Consultoría (hora)', ref: 'SERV-001', pv: 95, pc: 35, familia: 'SERVICIOS' },
    { nombre: 'Desarrollo Web - Paquete Básico', ref: 'DEV-001', pv: 2500, pc: 800, familia: 'DESARROLLO' },
    { nombre: 'Desarrollo Web - Paquete Premium', ref: 'DEV-002', pv: 5000, pc: 1500, familia: 'DESARROLLO' },
    { nombre: 'Hosting Anual', ref: 'HOST-001', pv: 240, pc: 60, familia: 'HOSTING' },
    { nombre: 'Certificado SSL', ref: 'SSL-001', pv: 80, pc: 15, familia: 'HOSTING' },
    { nombre: 'Licencia Software ERP', ref: 'LIC-001', pv: 1200, pc: 200, familia: 'LICENCIAS' },
    { nombre: 'Soporte Técnico Mensual', ref: 'SOP-001', pv: 350, pc: 120, familia: 'SERVICIOS' },
    { nombre: 'Formación Presencial (día)', ref: 'FORM-001', pv: 600, pc: 200, familia: 'FORMACION' },
    { nombre: 'Auditoría de Seguridad', ref: 'AUD-001', pv: 1800, pc: 500, familia: 'SERVICIOS' },
    { nombre: 'Migración de Datos', ref: 'MIG-001', pv: 900, pc: 300, familia: 'SERVICIOS' },
    { nombre: 'App Móvil - Desarrollo', ref: 'APP-001', pv: 8000, pc: 3000, familia: 'DESARROLLO' },
    { nombre: 'Diseño UX/UI', ref: 'DIS-001', pv: 1500, pc: 500, familia: 'DISEÑO' },
    { nombre: 'SEO - Pack Mensual', ref: 'SEO-001', pv: 450, pc: 150, familia: 'MARKETING' },
    { nombre: 'Campaña Google Ads', ref: 'ADS-001', pv: 800, pc: 250, familia: 'MARKETING' },
    { nombre: 'Servidor Dedicado', ref: 'SRV-001', pv: 500, pc: 150, familia: 'HOSTING' },
    { nombre: 'Backup Cloud 1TB', ref: 'BKP-001', pv: 120, pc: 30, familia: 'HOSTING' },
    { nombre: 'Integración API Terceros', ref: 'INT-001', pv: 1200, pc: 400, familia: 'DESARROLLO' },
    { nombre: 'Mantenimiento Web Mensual', ref: 'MAN-001', pv: 200, pc: 70, familia: 'SERVICIOS' },
    { nombre: 'Tóner Impresora', ref: 'MAT-001', pv: 45, pc: 18, familia: 'MATERIAL', stock: 50, stockMin: 10 },
    { nombre: 'Cable de Red Cat6 (metro)', ref: 'MAT-002', pv: 2.5, pc: 0.8, familia: 'MATERIAL', stock: 200, stockMin: 50 },
  ];

  for (let i = 0; i < articuloData.length; i++) {
    const a = articuloData[i];
    const art = await prisma.articulo.upsert({
      where: { id: `art-${i + 1}` },
      update: {},
      create: {
        id: `art-${i + 1}`,
        nombre: a.nombre,
        referencia: a.ref,
        precioVenta: a.pv,
        precioCoste: a.pc,
        tipoIva: 21,
        activo: true,
        stockActual: a.stock || 0,
        stockMinimo: a.stockMin || 0,
        empresaId: empresa.id,
      },
    });
    articulos.push(art);
  }

  // Generate invoices for the past 18 months
  const now = new Date();
  let facturaNum = 1;

  for (let monthsAgo = 18; monthsAgo >= 0; monthsAgo--) {
    const numFacturas = 5 + Math.floor(Math.random() * 10);
    for (let f = 0; f < numFacturas; f++) {
      const cliente = clientes[Math.floor(Math.random() * clientes.length)];
      const fecha = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1 + Math.floor(Math.random() * 28));
      const numLineas = 1 + Math.floor(Math.random() * 4);

      let baseImponible = 0;
      const lineasData = [];

      for (let l = 0; l < numLineas; l++) {
        const articulo = articulos[Math.floor(Math.random() * articulos.length)];
        const cantidad = 1 + Math.floor(Math.random() * 5);
        const precioUnitario = articulo.precioVenta;
        const totalLinea = cantidad * precioUnitario;
        baseImponible += totalLinea;

        lineasData.push({
          articuloId: articulo.id,
          descripcion: articulo.nombre,
          cantidad,
          precioUnitario,
          descuento: 0,
          tipoIva: 21,
          totalLinea,
        });
      }

      const totalIva = baseImponible * 0.21;
      const total = baseImponible + totalIva;
      const numCompleto = `A-${String(facturaNum).padStart(5, '0')}`;

      const estados = ['COBRADA', 'COBRADA', 'COBRADA', 'EMITIDA', 'PARCIALMENTE_COBRADA'];
      const estado = monthsAgo > 1 ? 'COBRADA' : estados[Math.floor(Math.random() * estados.length)];

      const fechaVenc = new Date(fecha);
      fechaVenc.setDate(fechaVenc.getDate() + 30);

      try {
        const factura = await prisma.factura.create({
          data: {
            numeroCompleto: numCompleto,
            numero: facturaNum,
            fecha,
            fechaVencimiento: fechaVenc,
            baseImponible,
            totalIva,
            total,
            estado,
            totalPagado: estado === 'COBRADA' ? total : estado === 'PARCIALMENTE_COBRADA' ? total * 0.5 : 0,
            clienteId: cliente.id,
            empresaId: empresa.id,
            serieId: serie.id,
            formaPagoId: formaPago.id,
            lineas: { create: lineasData },
          },
        });

        // Create cobro for paid invoices
        if (estado === 'COBRADA') {
          await prisma.cobro.create({
            data: {
              importe: total,
              fecha: new Date(fecha.getTime() + 15 * 86400000),
              metodoPago: 'TRANSFERENCIA',
              facturaId: factura.id,
              empresaId: empresa.id,
            },
          });
        }
      } catch (e) {
        // Skip duplicates
      }

      facturaNum++;
    }
  }

  // Create some presupuestos
  for (let i = 0; i < 20; i++) {
    const cliente = clientes[Math.floor(Math.random() * clientes.length)];
    const base = 500 + Math.random() * 5000;
    const iva = base * 0.21;
    await prisma.presupuesto.create({
      data: {
        numero: `P-${String(i + 1).padStart(4, '0')}`,
        fecha: new Date(now.getFullYear(), now.getMonth() - Math.floor(Math.random() * 6), 1 + Math.floor(Math.random() * 28)),
        fechaValidez: new Date(now.getFullYear(), now.getMonth() + 1, 28),
        estado: ['BORRADOR', 'ENVIADO', 'ACEPTADO', 'RECHAZADO'][Math.floor(Math.random() * 4)],
        baseImponible: Math.round(base * 100) / 100,
        totalIva: Math.round(iva * 100) / 100,
        total: Math.round((base + iva) * 100) / 100,
        clienteId: cliente.id,
        empresaId: empresa.id,
      },
    });
  }

  console.log(`Seeded: ${clientes.length} clientes, ${articulos.length} articulos, ${facturaNum - 1} facturas, 20 presupuestos`);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
