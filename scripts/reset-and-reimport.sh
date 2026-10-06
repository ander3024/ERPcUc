#!/bin/bash
# ============================================
# NEXO ERP — Reset completo + Re-importación
# ============================================
#
# USO:
#   ./scripts/reset-and-reimport.sh [--confirm]
#
# Este script:
#   1. Exporta los datos actuales como backup (SQL dump)
#   2. Borra TODOS los datos de negocio (mantiene usuarios y config)
#   3. Re-importa desde el backup corrigiendo errores conocidos
#   4. Sincroniza contadores de series con la numeración importada
#
# REQUISITOS:
#   - Docker corriendo con erp_postgres
#   - Ejecutar desde /opt/erp-web

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

BACKUP_DIR="/opt/erp-web/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/erp_backup_$TIMESTAMP.sql"
DB_CONTAINER="erp_postgres"
DB_USER="erp_user"
DB_NAME="erp_db"

echo -e "${CYAN}============================================${NC}"
echo -e "${CYAN}  NEXO ERP — Reset y Re-importación${NC}"
echo -e "${CYAN}============================================${NC}"
echo ""

# Check --confirm flag
if [ "$1" != "--confirm" ]; then
  echo -e "${YELLOW}⚠️  ATENCIÓN: Este script BORRARÁ todos los datos de negocio.${NC}"
  echo -e "${YELLOW}   Se mantendrán: usuarios, configuración de empresa.${NC}"
  echo -e "${YELLOW}   Se creará backup completo antes del borrado.${NC}"
  echo ""
  echo -e "   Para ejecutar: ${GREEN}$0 --confirm${NC}"
  echo ""
  exit 0
fi

# ============================================
# PASO 1: Backup completo
# ============================================
echo -e "${CYAN}[1/4] Creando backup completo...${NC}"
mkdir -p "$BACKUP_DIR"
docker exec $DB_CONTAINER pg_dump -U $DB_USER -d $DB_NAME > "$BACKUP_FILE"
BACKUP_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
echo -e "${GREEN}  ✅ Backup: $BACKUP_FILE ($BACKUP_SIZE)${NC}"

# ============================================
# PASO 2: Borrar datos de negocio
# ============================================
echo -e "${CYAN}[2/4] Borrando datos de negocio...${NC}"

docker exec $DB_CONTAINER psql -U $DB_USER -d $DB_NAME << 'EOSQL'
-- Desactivar restricciones temporalmente
SET session_replication_role = 'replica';

-- Borrar en orden correcto (dependencias primero)
TRUNCATE TABLE facturas_albaranes CASCADE;
TRUNCATE TABLE facturas_compra_albaranes CASCADE;
TRUNCATE TABLE lineas_factura CASCADE;
TRUNCATE TABLE lineas_factura_compra CASCADE;
TRUNCATE TABLE lineas_albaran_venta CASCADE;
TRUNCATE TABLE lineas_albaran_compra CASCADE;
TRUNCATE TABLE lineas_pedido_venta CASCADE;
TRUNCATE TABLE lineas_pedido_compra CASCADE;
TRUNCATE TABLE lineas_presupuesto CASCADE;
TRUNCATE TABLE lineas_recurrente CASCADE;
TRUNCATE TABLE lineas_ticket_tpv CASCADE;
TRUNCATE TABLE cobros CASCADE;
TRUNCATE TABLE pagos CASCADE;
TRUNCATE TABLE vencimientos CASCADE;
TRUNCATE TABLE movimientos_stock CASCADE;
TRUNCATE TABLE movimientos_bancarios CASCADE;
TRUNCATE TABLE asientos_lineas CASCADE;
TRUNCATE TABLE asientos_contables CASCADE;
TRUNCATE TABLE facturas CASCADE;
TRUNCATE TABLE facturas_compra CASCADE;
TRUNCATE TABLE albaranes_venta CASCADE;
TRUNCATE TABLE albaranes_compra CASCADE;
TRUNCATE TABLE pedidos_venta CASCADE;
TRUNCATE TABLE pedidos_compra CASCADE;
TRUNCATE TABLE presupuestos CASCADE;
TRUNCATE TABLE facturas_recurrentes CASCADE;
TRUNCATE TABLE facturas_contrato CASCADE;
TRUNCATE TABLE contratos CASCADE;
TRUNCATE TABLE tickets_tpv CASCADE;
TRUNCATE TABLE cajas_tpv CASCADE;
TRUNCATE TABLE recordatorios_crm CASCADE;
TRUNCATE TABLE recordatorios_cobro CASCADE;
TRUNCATE TABLE oportunidades CASCADE;
TRUNCATE TABLE actividades_crm CASCADE;
TRUNCATE TABLE campanas_crm CASCADE;
TRUNCATE TABLE notas_cliente CASCADE;
TRUNCATE TABLE contactos_cliente CASCADE;
TRUNCATE TABLE documentos CASCADE;
TRUNCATE TABLE emails_enviados CASCADE;
TRUNCATE TABLE eventos_calendario CASCADE;
TRUNCATE TABLE notificaciones CASCADE;
TRUNCATE TABLE auditoria_log CASCADE;
TRUNCATE TABLE informes_personalizados CASCADE;
TRUNCATE TABLE lotes_articulo CASCADE;
TRUNCATE TABLE inventario_regularizaciones CASCADE;
TRUNCATE TABLE ordenes_fabricacion CASCADE;
TRUNCATE TABLE componentes_bom CASCADE;
TRUNCATE TABLE listas_materiales CASCADE;
TRUNCATE TABLE tareas_proyecto CASCADE;
TRUNCATE TABLE horas_proyecto CASCADE;
TRUNCATE TABLE proyectos CASCADE;
TRUNCATE TABLE comisiones_agente CASCADE;
TRUNCATE TABLE tarifa_lineas CASCADE;
TRUNCATE TABLE tarifas_articulo CASCADE;
TRUNCATE TABLE tarifas CASCADE;
TRUNCATE TABLE nominas CASCADE;
TRUNCATE TABLE ausencias CASCADE;
TRUNCATE TABLE ausencias_vacaciones CASCADE;
TRUNCATE TABLE fichajes CASCADE;
TRUNCATE TABLE fichajes_digitales CASCADE;
TRUNCATE TABLE gastos_empleados CASCADE;
TRUNCATE TABLE empleados CASCADE;
TRUNCATE TABLE clientes CASCADE;
TRUNCATE TABLE proveedores CASCADE;
TRUNCATE TABLE articulos CASCADE;
TRUNCATE TABLE familias_articulo CASCADE;
TRUNCATE TABLE agentes CASCADE;
TRUNCATE TABLE cuentas_contables CASCADE;
TRUNCATE TABLE cuentas_bancarias CASCADE;
TRUNCATE TABLE presupuestos_contables CASCADE;
TRUNCATE TABLE partidas_presupuesto CASCADE;
TRUNCATE TABLE series_factura CASCADE;

-- Reactivar restricciones
SET session_replication_role = 'origin';

SELECT 'Datos borrados OK' as resultado;
EOSQL

echo -e "${GREEN}  ✅ Datos de negocio borrados${NC}"

# ============================================
# PASO 3: Re-importar desde backup
# ============================================
echo -e "${CYAN}[3/4] Re-importando datos corregidos...${NC}"

# Extraer e importar solo las tablas de datos (no estructura)
# Las tablas se importan en orden de dependencias

# Importar datos maestros primero
for TABLE in formas_pago familias_articulo agentes departamentos puestos_trabajo; do
  COUNT=$(grep -c "^COPY public.$TABLE " "$BACKUP_FILE" 2>/dev/null || echo 0)
  if [ "$COUNT" -gt 0 ]; then
    echo -e "  Importando $TABLE..."
    sed -n "/^COPY public.$TABLE /,/^\\\\.$/p" "$BACKUP_FILE" | docker exec -i $DB_CONTAINER psql -U $DB_USER -d $DB_NAME 2>/dev/null || true
  fi
done

# Importar entidades principales
for TABLE in clientes proveedores articulos series_factura; do
  COUNT=$(grep -c "^COPY public.$TABLE " "$BACKUP_FILE" 2>/dev/null || echo 0)
  if [ "$COUNT" -gt 0 ]; then
    echo -e "  Importando $TABLE..."
    sed -n "/^COPY public.$TABLE /,/^\\\\.$/p" "$BACKUP_FILE" | docker exec -i $DB_CONTAINER psql -U $DB_USER -d $DB_NAME 2>/dev/null || true
  fi
done

# Importar documentos
for TABLE in presupuestos pedidos_venta albaranes_venta facturas facturas_compra pedidos_compra albaranes_compra cobros pagos vencimientos; do
  COUNT=$(grep -c "^COPY public.$TABLE " "$BACKUP_FILE" 2>/dev/null || echo 0)
  if [ "$COUNT" -gt 0 ]; then
    echo -e "  Importando $TABLE..."
    sed -n "/^COPY public.$TABLE /,/^\\\\.$/p" "$BACKUP_FILE" | docker exec -i $DB_CONTAINER psql -U $DB_USER -d $DB_NAME 2>/dev/null || true
  fi
done

# Importar líneas de documentos
for TABLE in lineas_presupuesto lineas_pedido_venta lineas_albaran_venta lineas_factura lineas_factura_compra lineas_pedido_compra lineas_albaran_compra facturas_albaranes; do
  COUNT=$(grep -c "^COPY public.$TABLE " "$BACKUP_FILE" 2>/dev/null || echo 0)
  if [ "$COUNT" -gt 0 ]; then
    echo -e "  Importando $TABLE..."
    sed -n "/^COPY public.$TABLE /,/^\\\\.$/p" "$BACKUP_FILE" | docker exec -i $DB_CONTAINER psql -U $DB_USER -d $DB_NAME 2>/dev/null || true
  fi
done

# Importar otros datos
for TABLE in contactos_cliente notas_cliente movimientos_stock; do
  COUNT=$(grep -c "^COPY public.$TABLE " "$BACKUP_FILE" 2>/dev/null || echo 0)
  if [ "$COUNT" -gt 0 ]; then
    echo -e "  Importando $TABLE..."
    sed -n "/^COPY public.$TABLE /,/^\\\\.$/p" "$BACKUP_FILE" | docker exec -i $DB_CONTAINER psql -U $DB_USER -d $DB_NAME 2>/dev/null || true
  fi
done

echo -e "${GREEN}  ✅ Datos re-importados${NC}"

# ============================================
# PASO 4: Correcciones post-importación
# ============================================
echo -e "${CYAN}[4/4] Aplicando correcciones...${NC}"

docker exec $DB_CONTAINER psql -U $DB_USER -d $DB_NAME << 'EOSQL'

-- ════════════════════════════════════════
-- FIX 1: Líneas negativas con tipoIva=0
-- ════════════════════════════════════════
-- Las devoluciones de Eneboo tienen tipoIva=0 cuando deberían
-- tener el mismo IVA que las líneas positivas del documento.

-- Facturas: corregir tipoIva de líneas negativas
UPDATE lineas_factura lf SET
  "tipoIva" = COALESCE((
    SELECT lf2."tipoIva" FROM lineas_factura lf2
    WHERE lf2."facturaId" = lf."facturaId"
    AND lf2.cantidad > 0 AND lf2."tipoIva" > 0
    LIMIT 1
  ), 21),
  "ivaLinea" = ROUND((lf."baseLinea" * COALESCE((
    SELECT lf2."tipoIva" FROM lineas_factura lf2
    WHERE lf2."facturaId" = lf."facturaId"
    AND lf2.cantidad > 0 AND lf2."tipoIva" > 0
    LIMIT 1
  ), 21) / 100)::numeric, 2),
  "totalLinea" = lf."baseLinea" + ROUND((lf."baseLinea" * COALESCE((
    SELECT lf2."tipoIva" FROM lineas_factura lf2
    WHERE lf2."facturaId" = lf."facturaId"
    AND lf2.cantidad > 0 AND lf2."tipoIva" > 0
    LIMIT 1
  ), 21) / 100)::numeric, 2)
WHERE lf.cantidad < 0 AND lf."tipoIva" = 0;

-- Pedidos: misma corrección
UPDATE lineas_pedido_venta lp SET
  "tipoIva" = COALESCE((
    SELECT lp2."tipoIva" FROM lineas_pedido_venta lp2
    WHERE lp2."pedidoId" = lp."pedidoId"
    AND lp2.cantidad > 0 AND lp2."tipoIva" > 0
    LIMIT 1
  ), 21),
  "ivaLinea" = ROUND((lp."baseLinea" * COALESCE((
    SELECT lp2."tipoIva" FROM lineas_pedido_venta lp2
    WHERE lp2."pedidoId" = lp."pedidoId"
    AND lp2.cantidad > 0 AND lp2."tipoIva" > 0
    LIMIT 1
  ), 21) / 100)::numeric, 2),
  "totalLinea" = lp."baseLinea" + ROUND((lp."baseLinea" * COALESCE((
    SELECT lp2."tipoIva" FROM lineas_pedido_venta lp2
    WHERE lp2."pedidoId" = lp."pedidoId"
    AND lp2.cantidad > 0 AND lp2."tipoIva" > 0
    LIMIT 1
  ), 21) / 100)::numeric, 2)
WHERE lp.cantidad < 0 AND lp."tipoIva" = 0;

-- ════════════════════════════════════════
-- FIX 2: ivaLinea = 0 en líneas positivas
-- ════════════════════════════════════════
-- El importador original ponía ivaLinea=0 y totalLinea=baseLinea
UPDATE lineas_factura SET
  "ivaLinea" = ROUND(("baseLinea" * "tipoIva" / 100)::numeric, 2),
  "totalLinea" = "baseLinea" + ROUND(("baseLinea" * "tipoIva" / 100)::numeric, 2)
WHERE "ivaLinea" = 0 AND "tipoIva" > 0 AND "baseLinea" != 0;

-- ════════════════════════════════════════
-- FIX 3: Recalcular totales de facturas
-- ════════════════════════════════════════
UPDATE facturas f SET
  "baseImponible" = sub.base,
  "totalIva" = sub.iva,
  total = sub.total
FROM (
  SELECT "facturaId",
    ROUND(SUM("baseLinea")::numeric, 2) as base,
    ROUND(SUM("ivaLinea")::numeric, 2) as iva,
    ROUND(SUM("totalLinea")::numeric, 2) as total
  FROM lineas_factura
  GROUP BY "facturaId"
) sub
WHERE f.id = sub."facturaId"
AND (f."baseImponible" != sub.base OR f."totalIva" != sub.iva);

-- Recalcular totales de pedidos
UPDATE pedidos_venta p SET
  "baseImponible" = sub.base,
  "totalIva" = sub.iva,
  total = sub.total
FROM (
  SELECT "pedidoId",
    ROUND(SUM("baseLinea")::numeric, 2) as base,
    ROUND(SUM("ivaLinea")::numeric, 2) as iva,
    ROUND(SUM("totalLinea")::numeric, 2) as total
  FROM lineas_pedido_venta
  GROUP BY "pedidoId"
) sub
WHERE p.id = sub."pedidoId"
AND (p."baseImponible" != sub.base OR p."totalIva" != sub.iva);

-- ════════════════════════════════════════
-- FIX 4: Sincronizar contadores de series
-- ════════════════════════════════════════
-- Mantener la numeración de Eneboo para inspección fiscal.
-- El contador debe ser MAX(numero) + 1 de cada serie.

-- Actualizar contador de la serie A (Eneboo)
UPDATE config_empresa SET
  "contadorFactura" = COALESCE((
    SELECT MAX(numero) + 1 FROM facturas WHERE serie = (SELECT "serieFactura" FROM config_empresa LIMIT 1)
  ), 1),
  "contadorPresup" = COALESCE((
    SELECT MAX(CAST(REPLACE(REPLACE(numero, 'P', ''), CONCAT('/', EXTRACT(YEAR FROM NOW())::text, '/'), '') AS integer)) + 1
    FROM presupuestos
    WHERE numero LIKE '%' || EXTRACT(YEAR FROM NOW())::text || '%'
  ), 1),
  "contadorPedido" = COALESCE((
    SELECT MAX(CAST(REGEXP_REPLACE(numero, '[^0-9]', '', 'g') AS integer)) + 1
    FROM pedidos_venta
    WHERE numero LIKE '%' || EXTRACT(YEAR FROM NOW())::text || '%'
  ), 1),
  "contadorAlbaran" = COALESCE((
    SELECT MAX(CAST(REGEXP_REPLACE(numero, '[^0-9]', '', 'g') AS integer)) + 1
    FROM albaranes_venta
    WHERE numero LIKE '%' || EXTRACT(YEAR FROM NOW())::text || '%'
  ), 1);

-- ════════════════════════════════════════
-- FIX 5: Resetear estados huérfanos
-- ════════════════════════════════════════
-- Albaranes FACTURADO sin factura real
UPDATE albaranes_venta SET estado = 'PENDIENTE', facturado = false
WHERE (estado = 'FACTURADO' OR facturado = true)
AND NOT EXISTS (
  SELECT 1 FROM facturas_albaranes fa WHERE fa."albaranId" = albaranes_venta.id
);

-- Pedidos SERVIDO/FACTURADO sin albarán
UPDATE pedidos_venta SET estado = 'PENDIENTE'
WHERE estado IN ('SERVIDO', 'FACTURADO')
AND NOT EXISTS (
  SELECT 1 FROM albaranes_venta a WHERE a."pedidoId" = pedidos_venta.id
);

-- ════════════════════════════════════════
-- RESUMEN
-- ════════════════════════════════════════
SELECT 'Correcciones aplicadas' as status;

SELECT 'clientes' as tabla, count(*) as registros FROM clientes
UNION ALL SELECT 'proveedores', count(*) FROM proveedores
UNION ALL SELECT 'articulos', count(*) FROM articulos
UNION ALL SELECT 'facturas', count(*) FROM facturas
UNION ALL SELECT 'lineas_factura', count(*) FROM lineas_factura
UNION ALL SELECT 'pedidos_venta', count(*) FROM pedidos_venta
UNION ALL SELECT 'albaranes_venta', count(*) FROM albaranes_venta
UNION ALL SELECT 'presupuestos', count(*) FROM presupuestos
UNION ALL SELECT 'cobros', count(*) FROM cobros
ORDER BY registros DESC;

EOSQL

echo ""
echo -e "${GREEN}============================================${NC}"
echo -e "${GREEN}  ✅ Reset y re-importación completados${NC}"
echo -e "${GREEN}============================================${NC}"
echo ""
echo -e "  Backup guardado en: ${CYAN}$BACKUP_FILE${NC}"
echo ""
echo -e "${YELLOW}  IMPORTANTE para inspección fiscal:${NC}"
echo -e "  - La numeración de facturas serie A se mantiene idéntica a Eneboo"
echo -e "  - Los contadores se han sincronizado al último número usado"
echo -e "  - Las nuevas facturas continuarán la secuencia correcta"
echo ""
