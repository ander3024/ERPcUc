interface N43Movimiento {
  fecha: string;
  concepto: string;
  importe: number;
  referencia: string;
  oficina?: string;
  claveOperacion?: string;
}

interface N43Resultado {
  cuentaIBAN?: string;
  nombreEntidad?: string;
  fechaInicial?: string;
  fechaFinal?: string;
  saldoInicial?: number;
  saldoFinal?: number;
  movimientos: N43Movimiento[];
}

const conceptosClave: Record<string, string> = {
  '01': 'Reintegros',
  '02': 'Ingresos',
  '03': 'Domiciliaciones',
  '04': 'Giros y letras',
  '05': 'Efectos',
  '06': 'Remesas',
  '07': 'Transferencias',
  '08': 'Traspasos',
  '09': 'Cheques',
  '10': 'Recibos',
  '11': 'Tarjetas',
  '12': 'Operaciones extranjero',
  '13': 'Valores',
  '14': 'Impuestos',
  '15': 'Nóminas',
  '16': 'SS',
  '17': 'Comisiones',
  '99': 'Varios',
};

function parseDate(yymmdd: string): string {
  const yy = parseInt(yymmdd.substring(0, 2));
  const mm = yymmdd.substring(2, 4);
  const dd = yymmdd.substring(4, 6);
  const year = yy > 50 ? 1900 + yy : 2000 + yy;
  return `${year}-${mm}-${dd}`;
}

function parseImporte(raw: string, signo: string): number {
  const entero = parseInt(raw.substring(0, raw.length - 2)) || 0;
  const decimal = parseInt(raw.substring(raw.length - 2)) || 0;
  const valor = entero + decimal / 100;
  return signo === '1' ? -valor : valor;
}

export function parseNorma43(contenido: string): N43Resultado {
  const lines = contenido.split(/\r?\n/).filter(l => l.trim().length >= 2);
  const resultado: N43Resultado = { movimientos: [] };
  let movActual: N43Movimiento | null = null;
  let conceptoAcumulado: string[] = [];

  for (const line of lines) {
    const tipo = line.substring(0, 2);

    switch (tipo) {
      case '11': {
        // Registro cabecera de cuenta
        const entidad = line.substring(2, 6);
        const oficina = line.substring(6, 10);
        const numCuenta = line.substring(10, 20);
        const fechaInicio = line.substring(20, 26);
        const fechaFin = line.substring(26, 32);
        const signoSaldoIni = line.substring(32, 33);
        const saldoIni = line.substring(33, 47);
        const divisa = line.substring(47, 50);

        resultado.fechaInicial = parseDate(fechaInicio);
        resultado.fechaFinal = parseDate(fechaFin);
        resultado.saldoInicial = parseImporte(saldoIni, signoSaldoIni);
        resultado.nombreEntidad = `Entidad ${entidad} Oficina ${oficina}`;
        resultado.cuentaIBAN = numCuenta.trim();
        break;
      }

      case '22': {
        // Registro principal de movimiento
        if (movActual) {
          if (conceptoAcumulado.length) movActual.concepto += ' ' + conceptoAcumulado.join(' ');
          resultado.movimientos.push(movActual);
        }
        conceptoAcumulado = [];

        const oficina = line.substring(6, 10);
        const fechaOp = line.substring(10, 16);
        const fechaValor = line.substring(16, 22);
        const signo = line.substring(27, 28);
        const importe = line.substring(28, 42);
        const claveOp = line.substring(22, 24);
        const concepto1 = line.substring(52, 72)?.trim() || '';
        const referencia = line.substring(42, 52)?.trim() || '';

        const desc = conceptosClave[claveOp] || '';

        movActual = {
          fecha: parseDate(fechaValor || fechaOp),
          concepto: desc ? `${desc}: ${concepto1}` : concepto1,
          importe: parseImporte(importe, signo),
          referencia,
          oficina,
          claveOperacion: claveOp,
        };
        break;
      }

      case '23': {
        // Registro complementario de concepto
        const concepto2 = line.substring(4, 42)?.trim();
        const concepto3 = line.substring(42, 80)?.trim();
        if (concepto2) conceptoAcumulado.push(concepto2);
        if (concepto3) conceptoAcumulado.push(concepto3);
        break;
      }

      case '24': {
        // Registro complementario de equivalencia
        break;
      }

      case '33': {
        // Registro final de cuenta
        if (movActual) {
          if (conceptoAcumulado.length) movActual.concepto += ' ' + conceptoAcumulado.join(' ');
          resultado.movimientos.push(movActual);
          movActual = null;
          conceptoAcumulado = [];
        }
        const signoSaldo = line.substring(20, 21);
        const saldoFinal = line.substring(21, 35);
        resultado.saldoFinal = parseImporte(saldoFinal, signoSaldo);
        break;
      }

      case '88': {
        // Registro fin de fichero
        break;
      }
    }
  }

  if (movActual) {
    if (conceptoAcumulado.length) movActual.concepto += ' ' + conceptoAcumulado.join(' ');
    resultado.movimientos.push(movActual);
  }

  return resultado;
}

export function parseOFX(contenido: string): N43Resultado {
  const resultado: N43Resultado = { movimientos: [] };

  const acctIdMatch = contenido.match(/<ACCTID>([^<\n]+)/);
  if (acctIdMatch) resultado.cuentaIBAN = acctIdMatch[1].trim();

  const stmtTrnRegex = /<STMTTRN>([\s\S]*?)<\/STMTTRN>/gi;
  let match;
  while ((match = stmtTrnRegex.exec(contenido)) !== null) {
    const block = match[1];
    const trnType = block.match(/<TRNTYPE>([^<\n]+)/)?.[1]?.trim() || '';
    const dtPosted = block.match(/<DTPOSTED>([^<\n]+)/)?.[1]?.trim() || '';
    const trnAmt = block.match(/<TRNAMT>([^<\n]+)/)?.[1]?.trim() || '0';
    const name = block.match(/<NAME>([^<\n]+)/)?.[1]?.trim() || '';
    const memo = block.match(/<MEMO>([^<\n]+)/)?.[1]?.trim() || '';
    const fitId = block.match(/<FITID>([^<\n]+)/)?.[1]?.trim() || '';

    let fecha = '';
    if (dtPosted.length >= 8) {
      fecha = `${dtPosted.substring(0, 4)}-${dtPosted.substring(4, 6)}-${dtPosted.substring(6, 8)}`;
    }

    resultado.movimientos.push({
      fecha,
      concepto: [name, memo].filter(Boolean).join(' - ') || trnType,
      importe: parseFloat(trnAmt),
      referencia: fitId,
    });
  }

  const balAmtMatch = contenido.match(/<BALAMT>([^<\n]+)/);
  if (balAmtMatch) resultado.saldoFinal = parseFloat(balAmtMatch[1].trim());

  return resultado;
}
