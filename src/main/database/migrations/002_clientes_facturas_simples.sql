
-- ==========================================
-- PETUNIA PAPELERÍA POS
-- MIGRACIÓN 002
-- CLIENTES Y FACTURAS SIMPLES
--
-- Origen: esquema versión 1
-- Destino: esquema versión 2
--
-- Las facturas simples NO son CFDI.
-- ==========================================

BEGIN IMMEDIATE;

-- ==========================================
-- CLIENTES
-- ==========================================

CREATE TABLE clientes (
  id INTEGER PRIMARY KEY,

  nombre TEXT NOT NULL
    CHECK (
      length(trim(nombre)) BETWEEN 2 AND 150
    ),

  telefono TEXT NOT NULL DEFAULT '',
  correo TEXT NOT NULL DEFAULT '',
  direccion TEXT NOT NULL DEFAULT '',

  rfc TEXT NOT NULL DEFAULT '',

  observaciones TEXT NOT NULL DEFAULT '',

  activo INTEGER NOT NULL DEFAULT 1
    CHECK (activo IN (0, 1)),

  creado_en TEXT NOT NULL,
  actualizado_en TEXT NOT NULL
) STRICT;

CREATE INDEX idx_clientes_nombre
  ON clientes(nombre COLLATE NOCASE);

CREATE INDEX idx_clientes_rfc
  ON clientes(rfc)
  WHERE rfc <> '';

CREATE INDEX idx_clientes_activo
  ON clientes(activo);

-- ==========================================
-- CLIENTE ASOCIADO A UNA VENTA
-- ==========================================

-- Las ventas anteriores conservarán
-- cliente_id = NULL.
--
-- Una venta puede registrarse sin cliente.

ALTER TABLE ventas
  ADD COLUMN cliente_id INTEGER
  REFERENCES clientes(id)
  ON DELETE SET NULL;

CREATE INDEX idx_ventas_cliente
  ON ventas(cliente_id);

-- ==========================================
-- FACTURAS SIMPLES
-- ==========================================

CREATE TABLE facturas_simples (
  id INTEGER PRIMARY KEY,

  folio TEXT NOT NULL UNIQUE,

  -- Una factura simple por venta.
  venta_id INTEGER NOT NULL UNIQUE
    REFERENCES ventas(id)
    ON DELETE RESTRICT,

  -- La referencia al cliente es opcional.
  cliente_id INTEGER
    REFERENCES clientes(id)
    ON DELETE SET NULL,

  -- Usuario que generó el comprobante.
  usuario_id INTEGER NOT NULL
    REFERENCES usuarios(id)
    ON DELETE RESTRICT,

  fecha_emision TEXT NOT NULL,

  -- ========================================
  -- DATOS HISTÓRICOS DEL NEGOCIO
  -- ========================================

  emisor_nombre TEXT NOT NULL,
  emisor_rfc TEXT NOT NULL DEFAULT '',
  emisor_direccion TEXT NOT NULL DEFAULT '',
  emisor_telefono TEXT NOT NULL DEFAULT '',

  -- ========================================
  -- DATOS HISTÓRICOS DEL CLIENTE
  -- ========================================

  cliente_nombre TEXT NOT NULL,
  cliente_rfc TEXT NOT NULL DEFAULT '',
  cliente_correo TEXT NOT NULL DEFAULT '',
  cliente_direccion TEXT NOT NULL DEFAULT '',

  -- ========================================
  -- IMPORTE DE LA VENTA ORIGINAL
  -- ========================================

  total_centavos INTEGER NOT NULL
    CHECK (total_centavos >= 0),

  -- ========================================
  -- ESTADO DEL COMPROBANTE
  -- ========================================

  estado TEXT NOT NULL DEFAULT 'EMITIDA'
    CHECK (
      estado IN ('EMITIDA', 'ANULADA')
    ),

  fecha_anulacion TEXT,
  motivo_anulacion TEXT,

  -- ========================================
  -- CONSISTENCIA DE ANULACIONES
  -- ========================================

  CHECK (
    (
      estado = 'EMITIDA'
      AND fecha_anulacion IS NULL
      AND motivo_anulacion IS NULL
    )
    OR
    (
      estado = 'ANULADA'
      AND fecha_anulacion IS NOT NULL
      AND motivo_anulacion IS NOT NULL
      AND length(trim(motivo_anulacion)) >= 5
    )
  )
) STRICT;

-- ==========================================
-- ÍNDICES DE FACTURAS
-- ==========================================

CREATE INDEX idx_facturas_fecha
  ON facturas_simples(fecha_emision);

CREATE INDEX idx_facturas_cliente
  ON facturas_simples(cliente_id);

CREATE INDEX idx_facturas_estado
  ON facturas_simples(estado);

-- ==========================================
-- ACTUALIZAR VERSIÓN DE ESQUEMA
-- ==========================================

PRAGMA user_version = 2;

COMMIT;