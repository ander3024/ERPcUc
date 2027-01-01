#!/bin/bash
# ============================================
# NEXO ERP — Importación desde Eneboo (v3)
# ============================================
# Corrected column mappings for bckCareucom2.sql
# Clients address from dirclientes, articulos.costemedio, etc.
set -e

ENEBOO_DUMP="${1:-/tmp/bckCareucom.sql}"
BACKUP_DIR="/opt/erp-web/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
DC="erp_postgres"; DU="erp_user"; DN="erp_db"

if [ ! -f "$ENEBOO_DUMP" ]; then echo "No se encontró: $ENEBOO_DUMP"; exit 1; fi
if [ "$2" != "--confirm" ]; then
  echo "Importación Eneboo → NEXO ERP"
  echo "Borrará datos de negocio actuales. Se crea backup antes."
  echo "Ejecutar: $0 $ENEBOO_DUMP --confirm"
  exit 0
fi

echo "[1/6] Preparando schema Eneboo..."
docker exec $DC psql -U $DU -d $DN -c "DROP SCHEMA IF EXISTS eneboo CASCADE; CREATE SCHEMA eneboo;" >/dev/null
sed 's/public\./eneboo./g; s/Schema: public/Schema: eneboo/g; s/SET search_path/-- SET search_path/g' "$ENEBOO_DUMP" | \
  docker exec -i $DC psql -U $DU -d $DN >/dev/null 2>&1
echo "  Schema eneboo cargado"

docker exec $DC psql -U $DU -d $DN -c "SELECT count(*) as facturas_eneboo FROM eneboo.facturascli;" 2>&1 | grep -v "row"

echo "[2/6] Backup del ERP actual..."
mkdir -p "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/erp_pre_import_$TIMESTAMP.sql"
docker exec $DC pg_dump -U $DU -d $DN -n public > "$BACKUP_FILE"
echo "  Backup: $BACKUP_FILE"

echo "[3/6] Limpiando datos de negocio..."
docker exec $DC psql -U $DU -d $DN << 'EOSQL'
SET session_replication_role = 'replica';
TRUNCATE TABLE facturas_albaranes, facturas_compra_albaranes,
  lineas_factura, lineas_factura_compra, lineas_albaran_venta, lineas_albaran_compra,
  lineas_pedido_venta, lineas_pedido_compra, lineas_presupuesto, lineas_recurrente,
  cobros, pagos, vencimientos, movimientos_stock, movimientos_bancarios,
  asientos_lineas, asientos_contables,
  facturas, facturas_compra, albaranes_venta, albaranes_compra,
  pedidos_venta, pedidos_compra, presupuestos,
  facturas_recurrentes, facturas_contrato, contratos,
  recordatorios_crm, recordatorios_cobro, oportunidades, actividades_crm,
  notas_cliente, contactos_cliente, documentos, notificaciones, auditoria_log,
  lotes_articulo,
  clientes, proveedores, articulos, familias_articulo, agentes, series_factura
  CASCADE;
SET session_replication_role = 'origin';
EOSQL
echo "  Datos limpiados"

echo "[4/6] Importando datos de Eneboo..."

ADMIN_ID=$(docker exec $DC psql -U $DU -d $DN -t -A -c "SELECT id FROM usuarios WHERE rol='SUPERADMIN' LIMIT 1;")

docker exec $DC psql -U $DU -d $DN << EOSQL

-- FORMAS DE PAGO
INSERT INTO formas_pago (id, nombre, "diasVto", "numVtos", tipo)
SELECT codpago, COALESCE(descripcion, 'Sin nombre'), 0, 1, 'CONTADO'
FROM eneboo.formaspago
ON CONFLICT (id) DO NOTHING;

-- FAMILIAS
INSERT INTO familias_articulo (id, codigo, nombre)
SELECT gen_random_uuid()::text, COALESCE(codfamilia, 'SIN'), COALESCE(descripcion, 'Sin nombre')
FROM eneboo.familias
ON CONFLICT (codigo) DO NOTHING;

-- SERIES
INSERT INTO series_factura (id, codigo, nombre, tipo, activa)
SELECT gen_random_uuid()::text, codserie, COALESCE(descripcion, codserie), 'VENTA', true
FROM eneboo.series
ON CONFLICT DO NOTHING;

-- CLIENTES (address from dirclientes with domfacturacion=true)
INSERT INTO clientes (id, codigo, nombre, "nombreComercial", "cifNif", email, telefono,
  direccion, "codigoPostal", ciudad, provincia, pais, "formaPagoId", "tipoIva", activo)
SELECT gen_random_uuid()::text, c.codcliente, COALESCE(c.nombre, c.codcliente),
  c.nombrecomercial, c.cifnif, c.email, COALESCE(c.telefono1, c.telefono2),
  d.direccion, d.codpostal, d.ciudad, d.provincia,
  COALESCE(d.codpais, 'ES'), NULLIF(c.codpago, ''), 21,
  NOT COALESCE(c.debaja::boolean, false)
FROM eneboo.clientes c
LEFT JOIN (
  SELECT DISTINCT ON (codcliente) codcliente, direccion, codpostal, ciudad, provincia, codpais
  FROM eneboo.dirclientes
  ORDER BY codcliente, domfacturacion DESC, id
) d ON d.codcliente = c.codcliente
ON CONFLICT (codigo) DO NOTHING;

-- PROVEEDORES (address from dirproveedores)
INSERT INTO proveedores (id, codigo, nombre, "cifNif", email, telefono,
  direccion, "codigoPostal", ciudad, provincia, activo)
SELECT gen_random_uuid()::text, p.codproveedor, COALESCE(p.nombre, p.codproveedor),
  p.cifnif, p.email, p.telefono1,
  d.direccion, d.codpostal, d.ciudad, d.provincia,
  NOT COALESCE(p.debaja::boolean, false)
FROM eneboo.proveedores p
LEFT JOIN (
  SELECT DISTINCT ON (codproveedor) codproveedor, direccion, codpostal, ciudad, provincia
  FROM eneboo.dirproveedores
  ORDER BY codproveedor, id
) d ON d.codproveedor = p.codproveedor
ON CONFLICT (codigo) DO NOTHING;

-- ARTÍCULOS (costemedio instead of coste, no bloqueado column)
INSERT INTO articulos (id, referencia, nombre, "precioVenta", "precioCoste", "tipoIva",
  "stockActual", "stockMinimo", "unidadMedida", "codigoBarras", activo, "familiaId")
SELECT gen_random_uuid()::text,
  COALESCE(a.referencia, 'ART-' || ROW_NUMBER() OVER()),
  COALESCE(a.descripcion, a.referencia, 'Sin nombre'),
  COALESCE(a.pvp, 0), COALESCE(a.costemedio, 0),
  CASE WHEN a.codimpuesto = 'IVA21' THEN 21 WHEN a.codimpuesto = 'IVA10' THEN 10
       WHEN a.codimpuesto = 'IVA4' THEN 4 ELSE 21 END,
  COALESCE(a.stockfis, 0),
  COALESCE(a.stockmin, 0), 'UND', a.codbarras,
  true,
  (SELECT fa.id FROM familias_articulo fa WHERE fa.codigo = a.codfamilia LIMIT 1)
FROM eneboo.articulos a
ON CONFLICT (referencia) DO UPDATE SET
  nombre = EXCLUDED.nombre, "precioVenta" = EXCLUDED."precioVenta",
  "precioCoste" = EXCLUDED."precioCoste", "stockActual" = EXCLUDED."stockActual";

-- FACTURAS
INSERT INTO facturas (id, serie, numero, "numeroCompleto", "clienteId", "creadorId",
  fecha, estado, "baseImponible", "totalIva", total, "totalIrpf", "totalPagado",
  observaciones, "codigoEneboo")
SELECT gen_random_uuid()::text,
  f.codserie, f.numero::int,
  f.codserie || '/' || EXTRACT(YEAR FROM f.fecha)::text || '/' || f.numero,
  (SELECT c.id FROM clientes c WHERE c.codigo = f.codcliente LIMIT 1),
  '$ADMIN_ID', f.fecha,
  CASE WHEN EXISTS(SELECT 1 FROM eneboo.reciboscli r WHERE r.idfactura = f.idfactura AND r.estado = 'Pagado')
       THEN 'COBRADA' ELSE 'EMITIDA' END,
  COALESCE(f.neto, 0), COALESCE(f.totaliva, 0), COALESCE(f.total, 0),
  COALESCE(f.totalirpf, 0),
  CASE WHEN EXISTS(SELECT 1 FROM eneboo.reciboscli r WHERE r.idfactura = f.idfactura AND r.estado = 'Pagado')
       THEN COALESCE(f.total, 0) ELSE 0 END,
  f.observaciones, f.codigo
FROM eneboo.facturascli f
WHERE (SELECT c.id FROM clientes c WHERE c.codigo = f.codcliente LIMIT 1) IS NOT NULL
ORDER BY f.fecha, f.numero::int
ON CONFLICT ("numeroCompleto") DO NOTHING;

-- LÍNEAS DE FACTURA
INSERT INTO lineas_factura (id, "facturaId", "articuloId", orden, referencia,
  descripcion, cantidad, "precioUnitario", descuento, "tipoIva",
  "baseLinea", "ivaLinea", "totalLinea")
SELECT gen_random_uuid()::text,
  (SELECT fv.id FROM facturas fv WHERE fv."codigoEneboo" = fc.codigo LIMIT 1),
  (SELECT ar.id FROM articulos ar WHERE ar.referencia = l.referencia LIMIT 1),
  l.numlinea::int, l.referencia,
  COALESCE(l.descripcion, 'Producto'),
  COALESCE(l.cantidad, 1), COALESCE(l.pvpunitario, 0), COALESCE(l.dtopor, 0),
  COALESCE(NULLIF(l.iva, 0), 0),
  COALESCE(l.pvptotal, 0),
  ROUND((COALESCE(l.pvptotal, 0) * COALESCE(NULLIF(l.iva, 0), 0) / 100)::numeric, 2),
  ROUND((COALESCE(l.pvptotal, 0) * (1 + COALESCE(NULLIF(l.iva, 0), 0) / 100))::numeric, 2)
FROM eneboo.lineasfacturascli l
JOIN eneboo.facturascli fc ON fc.idfactura = l.idfactura
WHERE (SELECT fv.id FROM facturas fv WHERE fv."codigoEneboo" = fc.codigo LIMIT 1) IS NOT NULL;

-- PRESUPUESTOS
INSERT INTO presupuestos (id, numero, "clienteId", "creadorId", fecha, estado,
  "baseImponible", "totalIva", total, observaciones, "codigoEneboo")
SELECT gen_random_uuid()::text,
  p.codserie || '/' || EXTRACT(YEAR FROM p.fecha)::text || '/' || p.numero,
  (SELECT c.id FROM clientes c WHERE c.codigo = p.codcliente LIMIT 1),
  '$ADMIN_ID', p.fecha,
  CASE p.estado WHEN 'Aceptado' THEN 'ACEPTADO' WHEN 'Rechazado' THEN 'RECHAZADO' ELSE 'BORRADOR' END,
  COALESCE(p.neto, 0), COALESCE(p.totaliva, 0), COALESCE(p.total, 0),
  p.observaciones, p.codigo
FROM eneboo.presupuestoscli p
WHERE (SELECT c.id FROM clientes c WHERE c.codigo = p.codcliente LIMIT 1) IS NOT NULL;

-- LÍNEAS DE PRESUPUESTO
INSERT INTO lineas_presupuesto (id, "presupuestoId", "articuloId", orden, referencia,
  descripcion, cantidad, "precioUnitario", descuento, "tipoIva", "baseLinea", "ivaLinea", "totalLinea")
SELECT gen_random_uuid()::text,
  (SELECT pv.id FROM presupuestos pv WHERE pv."codigoEneboo" = pc.codigo LIMIT 1),
  (SELECT ar.id FROM articulos ar WHERE ar.referencia = l.referencia LIMIT 1),
  l.numlinea::int, l.referencia, COALESCE(l.descripcion, 'Producto'),
  COALESCE(l.cantidad, 1), COALESCE(l.pvpunitario, 0), COALESCE(l.dtopor, 0),
  COALESCE(NULLIF(l.iva, 0), 0), COALESCE(l.pvptotal, 0),
  ROUND((COALESCE(l.pvptotal, 0) * COALESCE(NULLIF(l.iva, 0), 0) / 100)::numeric, 2),
  ROUND((COALESCE(l.pvptotal, 0) * (1 + COALESCE(NULLIF(l.iva, 0), 0) / 100))::numeric, 2)
FROM eneboo.lineaspresupuestoscli l
JOIN eneboo.presupuestoscli pc ON pc.idpresupuesto = l.idpresupuesto
WHERE (SELECT pv.id FROM presupuestos pv WHERE pv."codigoEneboo" = pc.codigo LIMIT 1) IS NOT NULL;

-- PEDIDOS
INSERT INTO pedidos_venta (id, numero, "clienteId", "creadorId", fecha, estado,
  "baseImponible", "totalIva", total, observaciones, "codigoEneboo")
SELECT gen_random_uuid()::text,
  p.codserie || '/' || EXTRACT(YEAR FROM p.fecha)::text || '/' || p.numero,
  (SELECT c.id FROM clientes c WHERE c.codigo = p.codcliente LIMIT 1),
  '$ADMIN_ID', p.fecha,
  CASE WHEN p.servido = 'Sí' THEN 'SERVIDO'
       WHEN p.servido = 'Parcial' THEN 'PARCIALMENTE_SERVIDO' ELSE 'PENDIENTE' END,
  COALESCE(p.neto, 0), COALESCE(p.totaliva, 0), COALESCE(p.total, 0),
  p.observaciones, p.codigo
FROM eneboo.pedidoscli p
WHERE (SELECT c.id FROM clientes c WHERE c.codigo = p.codcliente LIMIT 1) IS NOT NULL;

-- LÍNEAS DE PEDIDO
INSERT INTO lineas_pedido_venta (id, "pedidoId", "articuloId", orden, referencia,
  descripcion, cantidad, "cantidadServida", "precioUnitario", descuento, "tipoIva",
  "baseLinea", "ivaLinea", "totalLinea")
SELECT gen_random_uuid()::text,
  (SELECT pv.id FROM pedidos_venta pv WHERE pv."codigoEneboo" = pc.codigo LIMIT 1),
  (SELECT ar.id FROM articulos ar WHERE ar.referencia = l.referencia LIMIT 1),
  l.numlinea::int, l.referencia, COALESCE(l.descripcion, 'Producto'),
  COALESCE(l.cantidad, 1), COALESCE(l.totalenalbaran, 0),
  COALESCE(l.pvpunitario, 0), COALESCE(l.dtopor, 0),
  COALESCE(NULLIF(l.iva, 0), 0), COALESCE(l.pvptotal, 0),
  ROUND((COALESCE(l.pvptotal, 0) * COALESCE(NULLIF(l.iva, 0), 0) / 100)::numeric, 2),
  ROUND((COALESCE(l.pvptotal, 0) * (1 + COALESCE(NULLIF(l.iva, 0), 0) / 100))::numeric, 2)
FROM eneboo.lineaspedidoscli l
JOIN eneboo.pedidoscli pc ON pc.idpedido = l.idpedido
WHERE (SELECT pv.id FROM pedidos_venta pv WHERE pv."codigoEneboo" = pc.codigo LIMIT 1) IS NOT NULL;

-- ALBARANES (no creadorId column in target)
INSERT INTO albaranes_venta (id, numero, "clienteId", fecha, estado,
  "baseImponible", "totalIva", total, observaciones, "codigoEneboo")
SELECT gen_random_uuid()::text,
  a.codserie || '/' || EXTRACT(YEAR FROM a.fecha)::text || '/' || a.numero,
  (SELECT c.id FROM clientes c WHERE c.codigo = a.codcliente LIMIT 1),
  a.fecha,
  CASE WHEN a.ptefactura = false THEN 'FACTURADO' ELSE 'PENDIENTE' END,
  COALESCE(a.neto, 0), COALESCE(a.totaliva, 0), COALESCE(a.total, 0),
  a.observaciones, a.codigo
FROM eneboo.albaranescli a
WHERE (SELECT c.id FROM clientes c WHERE c.codigo = a.codcliente LIMIT 1) IS NOT NULL;

-- LÍNEAS DE ALBARÁN
INSERT INTO lineas_albaran_venta (id, "albaranId", "articuloId", orden, referencia,
  descripcion, cantidad, "precioUnitario", descuento, "tipoIva",
  "baseLinea", "ivaLinea", "totalLinea")
SELECT gen_random_uuid()::text,
  (SELECT av.id FROM albaranes_venta av WHERE av."codigoEneboo" = ac.codigo LIMIT 1),
  (SELECT ar.id FROM articulos ar WHERE ar.referencia = l.referencia LIMIT 1),
  l.numlinea::int, l.referencia, COALESCE(l.descripcion, 'Producto'),
  COALESCE(l.cantidad, 1), COALESCE(l.pvpunitario, 0), COALESCE(l.dtopor, 0),
  COALESCE(NULLIF(l.iva, 0), 0), COALESCE(l.pvptotal, 0),
  ROUND((COALESCE(l.pvptotal, 0) * COALESCE(NULLIF(l.iva, 0), 0) / 100)::numeric, 2),
  ROUND((COALESCE(l.pvptotal, 0) * (1 + COALESCE(NULLIF(l.iva, 0), 0) / 100))::numeric, 2)
FROM eneboo.lineasalbaranescli l
JOIN eneboo.albaranescli ac ON ac.idalbaran = l.idalbaran
WHERE (SELECT av.id FROM albaranes_venta av WHERE av."codigoEneboo" = ac.codigo LIMIT 1) IS NOT NULL;

-- COBROS (from reciboscli)
INSERT INTO cobros (id, "facturaId", "clienteId", importe, fecha, estado, "formaPago", referencia)
SELECT gen_random_uuid()::text,
  (SELECT fv.id FROM facturas fv
   JOIN eneboo.facturascli fc2 ON fc2.codigo = fv."codigoEneboo"
   WHERE fc2.idfactura = r.idfactura LIMIT 1),
  (SELECT c.id FROM clientes c WHERE c.codigo = r.codcliente LIMIT 1),
  COALESCE(r.importe, 0), COALESCE(r.fecha, NOW()),
  CASE WHEN r.estado = 'Pagado' THEN 'PAGADO' WHEN r.estado = 'Devuelto' THEN 'DEVUELTO' ELSE 'PENDIENTE' END,
  'Transferencia', r.codigo
FROM eneboo.reciboscli r
WHERE (SELECT fv.id FROM facturas fv
       JOIN eneboo.facturascli fc2 ON fc2.codigo = fv."codigoEneboo"
       WHERE fc2.idfactura = r.idfactura LIMIT 1) IS NOT NULL;

-- CONTACTOS
INSERT INTO contactos_cliente (id, "clienteId", nombre, email, telefono, cargo)
SELECT gen_random_uuid()::text,
  (SELECT c.id FROM clientes c WHERE c.codigo = cc.codcliente LIMIT 1),
  COALESCE(cc.nombre, 'Contacto'), cc.email, cc.telefono, cc.cargo
FROM eneboo.contactosclientes cc
WHERE (SELECT c.id FROM clientes c WHERE c.codigo = cc.codcliente LIMIT 1) IS NOT NULL;

EOSQL

echo "  Datos importados"

echo "[5/6] Correcciones post-importación..."

docker exec $DC psql -U $DU -d $DN << 'EOSQL'
-- FIX: negative lines with tipoIva=0 inherit from positive lines
UPDATE lineas_factura lf SET
  "tipoIva" = COALESCE((SELECT lf2."tipoIva" FROM lineas_factura lf2 WHERE lf2."facturaId" = lf."facturaId" AND lf2.cantidad > 0 AND lf2."tipoIva" > 0 LIMIT 1), 21),
  "ivaLinea" = ROUND(("baseLinea" * COALESCE((SELECT lf2."tipoIva" FROM lineas_factura lf2 WHERE lf2."facturaId" = lf."facturaId" AND lf2.cantidad > 0 AND lf2."tipoIva" > 0 LIMIT 1), 21) / 100)::numeric, 2),
  "totalLinea" = "baseLinea" + ROUND(("baseLinea" * COALESCE((SELECT lf2."tipoIva" FROM lineas_factura lf2 WHERE lf2."facturaId" = lf."facturaId" AND lf2.cantidad > 0 AND lf2."tipoIva" > 0 LIMIT 1), 21) / 100)::numeric, 2)
WHERE cantidad < 0 AND "tipoIva" = 0;

UPDATE lineas_pedido_venta lp SET
  "tipoIva" = COALESCE((SELECT lp2."tipoIva" FROM lineas_pedido_venta lp2 WHERE lp2."pedidoId" = lp."pedidoId" AND lp2.cantidad > 0 AND lp2."tipoIva" > 0 LIMIT 1), 21),
  "ivaLinea" = ROUND(("baseLinea" * COALESCE((SELECT lp2."tipoIva" FROM lineas_pedido_venta lp2 WHERE lp2."pedidoId" = lp."pedidoId" AND lp2.cantidad > 0 AND lp2."tipoIva" > 0 LIMIT 1), 21) / 100)::numeric, 2),
  "totalLinea" = "baseLinea" + ROUND(("baseLinea" * COALESCE((SELECT lp2."tipoIva" FROM lineas_pedido_venta lp2 WHERE lp2."pedidoId" = lp."pedidoId" AND lp2.cantidad > 0 AND lp2."tipoIva" > 0 LIMIT 1), 21) / 100)::numeric, 2)
WHERE cantidad < 0 AND "tipoIva" = 0;

-- Recalculate totals from lines
UPDATE facturas f SET "baseImponible" = s.b, "totalIva" = s.i, total = s.t
FROM (SELECT "facturaId", ROUND(SUM("baseLinea")::numeric,2) b, ROUND(SUM("ivaLinea")::numeric,2) i, ROUND(SUM("totalLinea")::numeric,2) t FROM lineas_factura GROUP BY "facturaId") s
WHERE f.id = s."facturaId";

UPDATE pedidos_venta p SET "baseImponible" = s.b, "totalIva" = s.i, total = s.t
FROM (SELECT "pedidoId", ROUND(SUM("baseLinea")::numeric,2) b, ROUND(SUM("ivaLinea")::numeric,2) i, ROUND(SUM("totalLinea")::numeric,2) t FROM lineas_pedido_venta GROUP BY "pedidoId") s
WHERE p.id = s."pedidoId";

UPDATE albaranes_venta a SET "baseImponible" = s.b, "totalIva" = s.i, total = s.t
FROM (SELECT "albaranId", ROUND(SUM("baseLinea")::numeric,2) b, ROUND(SUM("ivaLinea")::numeric,2) i, ROUND(SUM("totalLinea")::numeric,2) t FROM lineas_albaran_venta GROUP BY "albaranId") s
WHERE a.id = s."albaranId";

UPDATE presupuestos p SET "baseImponible" = s.b, "totalIva" = s.i, total = s.t
FROM (SELECT "presupuestoId", ROUND(SUM("baseLinea")::numeric,2) b, ROUND(SUM("ivaLinea")::numeric,2) i, ROUND(SUM("totalLinea")::numeric,2) t FROM lineas_presupuesto GROUP BY "presupuestoId") s
WHERE p.id = s."presupuestoId";

-- Remove orphan lines
DELETE FROM lineas_factura WHERE "facturaId" IS NULL;
DELETE FROM lineas_pedido_venta WHERE "pedidoId" IS NULL;
DELETE FROM lineas_presupuesto WHERE "presupuestoId" IS NULL;
DELETE FROM lineas_albaran_venta WHERE "albaranId" IS NULL;
EOSQL
echo "  Correcciones aplicadas"

echo "[6/6] Sincronizando contadores..."
docker exec $DC psql -U $DU -d $DN << 'EOSQL'
UPDATE config_empresa SET
  "serieFactura" = 'A',
  "contadorFactura" = COALESCE((SELECT MAX(numero)+1 FROM facturas WHERE serie='A' AND fecha >= DATE_TRUNC('year', NOW())), 1),
  "contadorPresup" = COALESCE((SELECT MAX(NULLIF(SPLIT_PART(numero,'/',3),'')::int)+1 FROM presupuestos WHERE numero LIKE '%/'||EXTRACT(YEAR FROM NOW())::text||'/%'), 1),
  "contadorPedido" = COALESCE((SELECT MAX(NULLIF(SPLIT_PART(numero,'/',3),'')::int)+1 FROM pedidos_venta WHERE numero LIKE '%/'||EXTRACT(YEAR FROM NOW())::text||'/%'), 1),
  "contadorAlbaran" = COALESCE((SELECT MAX(NULLIF(SPLIT_PART(numero,'/',3),'')::int)+1 FROM albaranes_venta WHERE numero LIKE '%/'||EXTRACT(YEAR FROM NOW())::text||'/%'), 1);

SELECT "serieFactura" as serie, "contadorFactura" as prox_fact, "contadorPresup" as prox_pres,
  "contadorPedido" as prox_ped, "contadorAlbaran" as prox_alb FROM config_empresa;
EOSQL

# Cleanup
docker exec $DC psql -U $DU -d $DN -c "DROP SCHEMA IF EXISTS eneboo CASCADE;" >/dev/null 2>&1

echo ""
echo "============================================"
echo "  Importación completada"
echo "============================================"

docker exec $DC psql -U $DU -d $DN -c "
  SELECT 'clientes' as tabla, count(*) FROM clientes
  UNION ALL SELECT 'proveedores', count(*) FROM proveedores
  UNION ALL SELECT 'articulos', count(*) FROM articulos
  UNION ALL SELECT 'facturas', count(*) FROM facturas
  UNION ALL SELECT 'lineas_factura', count(*) FROM lineas_factura
  UNION ALL SELECT 'pedidos', count(*) FROM pedidos_venta
  UNION ALL SELECT 'presupuestos', count(*) FROM presupuestos
  UNION ALL SELECT 'albaranes', count(*) FROM albaranes_venta
  UNION ALL SELECT 'cobros', count(*) FROM cobros
  ORDER BY 2 DESC;
"
echo "Backup: $BACKUP_FILE"
