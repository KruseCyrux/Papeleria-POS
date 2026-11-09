-- POS Papelería | Migración 001 | SQLite 3.37+
-- Ejecutar desde la conexión de la aplicación con PRAGMA foreign_keys=ON.
-- Montos: centavos MXN. Costos: micro-MXN (1 MXN = 1,000,000 unidades).
-- Tiempo: texto ISO-8601 UTC, generado por la lógica nativa Tauri.
PRAGMA foreign_keys = ON;
BEGIN IMMEDIATE;

CREATE TABLE usuarios (
 id INTEGER PRIMARY KEY,
 nombre TEXT NOT NULL CHECK(length(trim(nombre))>0),
 correo TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(trim(correo))>0),
 username TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(trim(username))>0),
 password_hash TEXT NOT NULL CHECK(length(password_hash)>20),
 activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
 creado_en TEXT NOT NULL
) STRICT;
CREATE TABLE usuario_roles (
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 rol TEXT NOT NULL CHECK(rol IN ('ADMINISTRADOR','CAJERO')),
 PRIMARY KEY(usuario_id,rol)
) STRICT;
CREATE TABLE autorizaciones (
 id INTEGER PRIMARY KEY,
 solicitante_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 autorizador_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 operacion TEXT NOT NULL CHECK(length(trim(operacion))>0),
 motivo TEXT,
 fecha TEXT NOT NULL
) STRICT;
CREATE TABLE auditoria (
 id INTEGER PRIMARY KEY,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 autorizacion_id INTEGER REFERENCES autorizaciones(id) ON DELETE RESTRICT,
 accion TEXT NOT NULL,
 entidad TEXT NOT NULL,
 entidad_id INTEGER,
 datos_anteriores TEXT CHECK(datos_anteriores IS NULL OR json_valid(datos_anteriores)),
 datos_nuevos TEXT CHECK(datos_nuevos IS NULL OR json_valid(datos_nuevos)),
 fecha TEXT NOT NULL
) STRICT;

CREATE TABLE productos (
 id INTEGER PRIMARY KEY,
 codigo TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK(length(trim(codigo))>0),
 nombre TEXT NOT NULL CHECK(length(trim(nombre))>0),
 descripcion TEXT,
 tipo TEXT NOT NULL CHECK(tipo IN ('PRODUCTO','SERVICIO')),
 categoria TEXT,
 unidad_base TEXT,
 stock_base INTEGER,
 stock_minimo INTEGER,
 costo_promedio_micro INTEGER,
 costo_estimado_micro INTEGER,
 activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
 CHECK(
  (tipo='PRODUCTO' AND unidad_base IS NOT NULL AND length(trim(unidad_base))>0
    AND stock_base IS NOT NULL AND stock_base>=0 AND stock_minimo IS NOT NULL AND stock_minimo>=0
    AND costo_promedio_micro IS NOT NULL AND costo_promedio_micro>=0 AND costo_estimado_micro IS NULL)
  OR
  (tipo='SERVICIO' AND stock_base IS NULL AND stock_minimo IS NULL AND costo_promedio_micro IS NULL
    AND costo_estimado_micro IS NOT NULL AND costo_estimado_micro>=0)
 )
) STRICT;
CREATE TABLE presentaciones_producto (
 id INTEGER PRIMARY KEY,
 producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
 nombre TEXT NOT NULL CHECK(length(trim(nombre))>0),
 unidades_base INTEGER NOT NULL CHECK(unidades_base>0),
 precio_centavos INTEGER NOT NULL CHECK(precio_centavos>=0),
 codigo_barras TEXT COLLATE NOCASE UNIQUE,
 activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
 UNIQUE(producto_id,nombre)
) STRICT;
CREATE TABLE servicio_materiales (
 id INTEGER PRIMARY KEY,
 servicio_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
 material_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
 cantidad_base INTEGER NOT NULL CHECK(cantidad_base>0),
 activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1)),
 CHECK(servicio_id<>material_id),
 UNIQUE(servicio_id, material_id)
) STRICT;

CREATE TABLE proveedores (
 id INTEGER PRIMARY KEY,
 nombre TEXT NOT NULL CHECK(length(trim(nombre))>0),
 telefono TEXT, correo TEXT, direccion TEXT,
 activo INTEGER NOT NULL DEFAULT 1 CHECK(activo IN (0,1))
) STRICT;
CREATE TABLE compras (
 id INTEGER PRIMARY KEY,
 folio TEXT NOT NULL UNIQUE,
 proveedor_id INTEGER NOT NULL REFERENCES proveedores(id) ON DELETE RESTRICT,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 fecha_compra TEXT NOT NULL,
 fecha_recepcion TEXT,
 estado TEXT NOT NULL DEFAULT 'BORRADOR' CHECK(estado IN ('BORRADOR','RECIBIDA','ANULADA')),
 total_centavos INTEGER NOT NULL DEFAULT 0 CHECK(total_centavos>=0),
 CHECK(estado!='RECIBIDA' OR fecha_recepcion IS NOT NULL)
) STRICT;
CREATE TABLE compra_detalles (
 id INTEGER PRIMARY KEY,
 compra_id INTEGER NOT NULL REFERENCES compras(id) ON DELETE RESTRICT,
 producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
 cantidad_base INTEGER NOT NULL CHECK(cantidad_base>0),
 costo_total_centavos INTEGER NOT NULL CHECK(costo_total_centavos>=0),
 costo_unitario_micro INTEGER NOT NULL CHECK(costo_unitario_micro>=0)
) STRICT;

CREATE TABLE sesiones_caja (
 id INTEGER PRIMARY KEY,
 usuario_apertura_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 usuario_cierre_id INTEGER REFERENCES usuarios(id) ON DELETE RESTRICT,
 fecha_apertura TEXT NOT NULL,
 fecha_cierre TEXT,
 fondo_inicial_centavos INTEGER NOT NULL CHECK(fondo_inicial_centavos>=0),
 efectivo_esperado_centavos INTEGER CHECK(efectivo_esperado_centavos>=0),
 efectivo_contado_centavos INTEGER CHECK(efectivo_contado_centavos>=0),
 diferencia_centavos INTEGER,
 estado TEXT NOT NULL DEFAULT 'ABIERTA' CHECK(estado IN ('ABIERTA','CERRADA')),
 CHECK((estado='ABIERTA' AND fecha_cierre IS NULL AND usuario_cierre_id IS NULL AND efectivo_contado_centavos IS NULL)
       OR (estado='CERRADA' AND fecha_cierre IS NOT NULL AND usuario_cierre_id IS NOT NULL
        AND efectivo_esperado_centavos IS NOT NULL AND efectivo_contado_centavos IS NOT NULL
        AND diferencia_centavos=efectivo_contado_centavos-efectivo_esperado_centavos))
) STRICT;
CREATE UNIQUE INDEX uq_sesion_caja_abierta ON sesiones_caja(estado) WHERE estado='ABIERTA';

CREATE TABLE ventas (
 id INTEGER PRIMARY KEY,
 folio TEXT NOT NULL UNIQUE,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 sesion_caja_id INTEGER NOT NULL REFERENCES sesiones_caja(id) ON DELETE RESTRICT,
 fecha TEXT NOT NULL,
 estado TEXT NOT NULL DEFAULT 'BORRADOR' CHECK(estado IN ('BORRADOR','CONFIRMADA','CANCELADA')),
 total_centavos INTEGER NOT NULL DEFAULT 0 CHECK(total_centavos>=0)
) STRICT;
CREATE TABLE venta_detalles (
 id INTEGER PRIMARY KEY,
 venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE RESTRICT,
 presentacion_id INTEGER NOT NULL REFERENCES presentaciones_producto(id) ON DELETE RESTRICT,
 cantidad INTEGER NOT NULL CHECK(cantidad>0),
 unidades_base_historicas INTEGER CHECK(unidades_base_historicas IS NULL OR unidades_base_historicas>0),
 descripcion_historica TEXT NOT NULL,
 precio_unitario_centavos INTEGER NOT NULL CHECK(precio_unitario_centavos>=0),
 subtotal_centavos INTEGER NOT NULL CHECK(subtotal_centavos>=0),
 costo_total_micro INTEGER NOT NULL CHECK(costo_total_micro>=0),
 CHECK(subtotal_centavos=cantidad*precio_unitario_centavos)
) STRICT;
CREATE TABLE venta_pagos (
 id INTEGER PRIMARY KEY,
 venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE RESTRICT,
 metodo TEXT NOT NULL CHECK(metodo IN ('EFECTIVO','TARJETA','TRANSFERENCIA')),
 importe_centavos INTEGER NOT NULL CHECK(importe_centavos>0),
 recibido_centavos INTEGER,
 cambio_centavos INTEGER,
 CHECK((metodo='EFECTIVO' AND recibido_centavos IS NOT NULL AND cambio_centavos IS NOT NULL
        AND recibido_centavos>=importe_centavos AND cambio_centavos=recibido_centavos-importe_centavos)
      OR (metodo!='EFECTIVO' AND recibido_centavos IS NULL AND cambio_centavos IS NULL))
) STRICT;

CREATE TABLE devoluciones (
 id INTEGER PRIMARY KEY,
 venta_id INTEGER NOT NULL REFERENCES ventas(id) ON DELETE RESTRICT,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 autorizacion_id INTEGER NOT NULL REFERENCES autorizaciones(id) ON DELETE RESTRICT,
 fecha TEXT NOT NULL,
 motivo TEXT NOT NULL CHECK(length(trim(motivo))>0),
 total_centavos INTEGER NOT NULL CHECK(total_centavos>=0)
) STRICT;
CREATE TABLE devolucion_detalles (
 id INTEGER PRIMARY KEY,
 devolucion_id INTEGER NOT NULL REFERENCES devoluciones(id) ON DELETE RESTRICT,
 venta_detalle_id INTEGER NOT NULL REFERENCES venta_detalles(id) ON DELETE RESTRICT,
 cantidad INTEGER NOT NULL CHECK(cantidad>0),
 reingresa_inventario INTEGER NOT NULL CHECK(reingresa_inventario IN (0,1)),
 importe_centavos INTEGER NOT NULL CHECK(importe_centavos>=0)
) STRICT;
CREATE TABLE reembolsos (
 id INTEGER PRIMARY KEY,
 devolucion_id INTEGER NOT NULL REFERENCES devoluciones(id) ON DELETE RESTRICT,
 metodo TEXT NOT NULL CHECK(metodo IN ('EFECTIVO','TARJETA','TRANSFERENCIA')),
 importe_centavos INTEGER NOT NULL CHECK(importe_centavos>0),
 fecha TEXT NOT NULL
) STRICT;

CREATE TABLE movimientos_inventario (
 id INTEGER PRIMARY KEY,
 producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 autorizacion_id INTEGER REFERENCES autorizaciones(id) ON DELETE RESTRICT,
 tipo TEXT NOT NULL CHECK(tipo IN ('INICIAL','COMPRA','VENTA','DEVOLUCION','CANCELACION',
  'AJUSTE_ENTRADA','AJUSTE_SALIDA','CONSUMO_SERVICIO','DESPERDICIO')),
 cantidad_delta INTEGER NOT NULL CHECK(cantidad_delta<>0),
 stock_anterior INTEGER NOT NULL CHECK(stock_anterior>=0),
 stock_nuevo INTEGER NOT NULL CHECK(stock_nuevo>=0 AND stock_nuevo=stock_anterior+cantidad_delta),
 costo_total_micro INTEGER CHECK(costo_total_micro IS NULL OR costo_total_micro>=0),
 venta_detalle_id INTEGER REFERENCES venta_detalles(id) ON DELETE RESTRICT,
 referencia_tipo TEXT,
 referencia_id INTEGER,
 motivo TEXT,
 fecha TEXT NOT NULL,
 CHECK((tipo IN ('INICIAL','COMPRA','DEVOLUCION','CANCELACION','AJUSTE_ENTRADA') AND cantidad_delta>0)
    OR (tipo IN ('VENTA','AJUSTE_SALIDA','CONSUMO_SERVICIO','DESPERDICIO') AND cantidad_delta<0))
) STRICT;
CREATE TABLE conteos_inventario (
 id INTEGER PRIMARY KEY,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 autorizacion_id INTEGER REFERENCES autorizaciones(id) ON DELETE RESTRICT,
 fecha_inicio TEXT NOT NULL,
 fecha_confirmacion TEXT,
 estado TEXT NOT NULL DEFAULT 'BORRADOR' CHECK(estado IN ('BORRADOR','CONFIRMADO','ANULADO')),
 observaciones TEXT,
 CHECK(estado!='CONFIRMADO' OR fecha_confirmacion IS NOT NULL)
) STRICT;
CREATE TABLE conteo_detalles (
 id INTEGER PRIMARY KEY,
 conteo_id INTEGER NOT NULL REFERENCES conteos_inventario(id) ON DELETE RESTRICT,
 producto_id INTEGER NOT NULL REFERENCES productos(id) ON DELETE RESTRICT,
 stock_sistema INTEGER NOT NULL CHECK(stock_sistema>=0),
 stock_contado INTEGER NOT NULL CHECK(stock_contado>=0),
 diferencia INTEGER NOT NULL CHECK(diferencia=stock_contado-stock_sistema),
 UNIQUE(conteo_id,producto_id)
) STRICT;

CREATE TABLE movimientos_caja (
 id INTEGER PRIMARY KEY,
 sesion_caja_id INTEGER NOT NULL REFERENCES sesiones_caja(id) ON DELETE RESTRICT,
 usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE RESTRICT,
 tipo TEXT NOT NULL CHECK(tipo IN ('VENTA','REEMBOLSO','APORTACION','RETIRO','OTRA_ENTRADA','OTRA_SALIDA')),
 metodo TEXT NOT NULL CHECK(metodo IN ('EFECTIVO','TARJETA','TRANSFERENCIA')),
 importe_centavos INTEGER NOT NULL CHECK(importe_centavos>0),
 referencia_tipo TEXT,
 referencia_id INTEGER,
 motivo TEXT,
 fecha TEXT NOT NULL
) STRICT;
CREATE TABLE configuracion (
 clave TEXT PRIMARY KEY,
 valor TEXT NOT NULL CHECK(json_valid(valor)),
 actualizado_en TEXT NOT NULL
) STRICT;

-- Verificaciones de tipo en relaciones servicio ↔ inventario.
CREATE TRIGGER trg_servicio_material_validar_insert BEFORE INSERT ON servicio_materiales
BEGIN
 SELECT RAISE(ABORT,'servicio_id debe referir a SERVICIO')
 WHERE NOT EXISTS (SELECT 1 FROM productos WHERE id=NEW.servicio_id AND tipo='SERVICIO');
 SELECT RAISE(ABORT,'material_id debe referir a PRODUCTO')
 WHERE NOT EXISTS (SELECT 1 FROM productos WHERE id=NEW.material_id AND tipo='PRODUCTO');
END;
CREATE TRIGGER trg_servicio_material_validar_update BEFORE UPDATE ON servicio_materiales
BEGIN
 SELECT RAISE(ABORT,'servicio_id debe referir a SERVICIO')
 WHERE NOT EXISTS (SELECT 1 FROM productos WHERE id=NEW.servicio_id AND tipo='SERVICIO');
 SELECT RAISE(ABORT,'material_id debe referir a PRODUCTO')
 WHERE NOT EXISTS (SELECT 1 FROM productos WHERE id=NEW.material_id AND tipo='PRODUCTO');
END;
CREATE TRIGGER trg_presentacion_tipo_insert BEFORE INSERT ON presentaciones_producto
BEGIN
 SELECT RAISE(ABORT,'servicio requiere unidades_base=1')
 WHERE (SELECT tipo FROM productos WHERE id=NEW.producto_id)='SERVICIO' AND NEW.unidades_base<>1;
END;
CREATE TRIGGER trg_presentacion_tipo_update BEFORE UPDATE ON presentaciones_producto
BEGIN
 SELECT RAISE(ABORT,'servicio requiere unidades_base=1')
 WHERE (SELECT tipo FROM productos WHERE id=NEW.producto_id)='SERVICIO' AND NEW.unidades_base<>1;
END;
CREATE TRIGGER trg_proteger_tipo_producto BEFORE UPDATE OF tipo ON productos
WHEN OLD.tipo<>NEW.tipo
BEGIN
 SELECT RAISE(ABORT,'tipo de producto/servicio inmutable');
END;

-- Un movimiento es la puerta normal para cambiar stock. El trigger exige stock actual
-- coincidente con la instantánea y actualiza existencias de manera atómica.
CREATE TRIGGER trg_movimiento_validar BEFORE INSERT ON movimientos_inventario
BEGIN
 SELECT RAISE(ABORT,'solo productos fisicos tienen movimientos')
 WHERE NOT EXISTS (SELECT 1 FROM productos WHERE id=NEW.producto_id AND tipo='PRODUCTO');
 SELECT RAISE(ABORT,'stock anterior no coincide con inventario')
 WHERE (SELECT stock_base FROM productos WHERE id=NEW.producto_id)<>NEW.stock_anterior;
 SELECT RAISE(ABORT,'autorizacion requerida para ajuste/desperdicio')
 WHERE NEW.tipo IN ('AJUSTE_ENTRADA','AJUSTE_SALIDA','DESPERDICIO') AND NEW.autorizacion_id IS NULL;
END;
CREATE TRIGGER trg_movimiento_aplicar AFTER INSERT ON movimientos_inventario
BEGIN
 UPDATE productos SET stock_base=NEW.stock_nuevo WHERE id=NEW.producto_id;
END;
CREATE TRIGGER trg_movimiento_inmutable_update BEFORE UPDATE ON movimientos_inventario
BEGIN SELECT RAISE(ABORT,'movimiento de inventario inmutable'); END;
CREATE TRIGGER trg_movimiento_inmutable_delete BEFORE DELETE ON movimientos_inventario
BEGIN SELECT RAISE(ABORT,'movimiento de inventario inmutable'); END;
CREATE TRIGGER trg_auditoria_inmutable_update BEFORE UPDATE ON auditoria
BEGIN SELECT RAISE(ABORT,'auditoria inmutable'); END;
CREATE TRIGGER trg_auditoria_inmutable_delete BEFORE DELETE ON auditoria
BEGIN SELECT RAISE(ABORT,'auditoria inmutable'); END;
CREATE TRIGGER trg_autorizacion_administrador BEFORE INSERT ON autorizaciones
BEGIN
 SELECT RAISE(ABORT,'autorizador no tiene rol administrador') WHERE NOT EXISTS
  (SELECT 1 FROM usuario_roles ur JOIN usuarios u ON u.id=ur.usuario_id
   WHERE ur.usuario_id=NEW.autorizador_id AND ur.rol='ADMINISTRADOR' AND u.activo=1);
END;

CREATE INDEX idx_auditoria_fecha ON auditoria(fecha);
CREATE INDEX idx_auditoria_entidad ON auditoria(entidad,entidad_id);
CREATE INDEX idx_autorizaciones_fecha ON autorizaciones(fecha);
CREATE INDEX idx_presentaciones_producto ON presentaciones_producto(producto_id);
CREATE INDEX idx_servicio_materiales_material ON servicio_materiales(material_id);
CREATE INDEX idx_compras_proveedor_fecha ON compras(proveedor_id,fecha_compra);
CREATE INDEX idx_compra_detalles_compra ON compra_detalles(compra_id);
CREATE INDEX idx_compras_fecha ON compras(fecha_compra);
CREATE INDEX idx_ventas_fecha ON ventas(fecha);
CREATE INDEX idx_ventas_sesion ON ventas(sesion_caja_id);
CREATE INDEX idx_ventas_usuario_fecha ON ventas(usuario_id,fecha);
CREATE INDEX idx_venta_detalles_venta ON venta_detalles(venta_id);
CREATE INDEX idx_venta_pagos_venta ON venta_pagos(venta_id);
CREATE INDEX idx_devoluciones_venta ON devoluciones(venta_id);
CREATE INDEX idx_devolucion_detalles_devolucion ON devolucion_detalles(devolucion_id);
CREATE INDEX idx_devolucion_detalles_venta_detalle ON devolucion_detalles(venta_detalle_id);
CREATE INDEX idx_reembolsos_devolucion ON reembolsos(devolucion_id);
CREATE INDEX idx_mov_inv_producto_fecha ON movimientos_inventario(producto_id,fecha);
CREATE INDEX idx_mov_inv_venta_detalle ON movimientos_inventario(venta_detalle_id);
CREATE INDEX idx_conteo_detalles_conteo ON conteo_detalles(conteo_id);
CREATE INDEX idx_mov_caja_sesion_fecha ON movimientos_caja(sesion_caja_id,fecha);

INSERT INTO configuracion(clave,valor,actualizado_en) VALUES
 ('lector_codigo_barras','false','2026-11-09T00:00:00Z'),
 ('impresion_tickets','false','2026-11-09T00:00:00Z');
PRAGMA user_version=1;
COMMIT;
