import { app } from 'electron'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'

import migration001 from './migrations/001_inicial.sql?raw'
import migration002 from './migrations/002_clientes_facturas_simples.sql?raw'

let database: DatabaseSync | null = null

// ==========================================
// VERSIONES Y ESTRUCTURA
// ==========================================

const VERSION_ACTUAL = 2

const TABLAS_VERSION_1 = 22
const TABLAS_VERSION_2 = 24

// ==========================================
// UBICACIÓN PERMANENTE DE LA BASE
// ==========================================

export function getDatabasePath(): string {
  return join(
    app.getPath('userData'),
    'data',
    'papeleria.db'
  )
}

// ==========================================
// VERSIONADO DE ESQUEMA
// ==========================================

function versionActual(
  db: DatabaseSync
): number {
  const fila = db.prepare(`
    PRAGMA user_version
  `).get() as {
    user_version: number
  }

  return fila.user_version
}

function cantidadTablas(
  db: DatabaseSync
): number {
  const fila = db.prepare(`
    SELECT COUNT(*) AS total
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
  `).get() as {
    total: number
  }

  return fila.total
}

// ==========================================
// VERIFICAR CANTIDAD DE TABLAS
// ==========================================

function verificarTablas(
  db: DatabaseSync,
  esperadas: number
): void {
  const actuales = cantidadTablas(db)

  if (actuales !== esperadas) {
    throw new Error(
      `Estructura SQLite inesperada: ` +
      `${actuales} tablas encontradas, ` +
      `${esperadas} esperadas.`
    )
  }
}

// ==========================================
// APLICAR MIGRACIONES
// ==========================================

function aplicarMigraciones(
  db: DatabaseSync
): void {
  let version = versionActual(db)

  // ========================================
  // INSTALACIÓN DESDE CERO
  // ========================================

  if (version === 0) {
    if (cantidadTablas(db) !== 0) {
      throw new Error(
        'La base de datos contiene tablas sin una versión de esquema válida. Se requiere revisión manual.'
      )
    }

    // La migración 001 administra
    // su propia transacción.
    db.exec(migration001)

    version = versionActual(db)

    if (version !== 1) {
      throw new Error(
        'La migración inicial no estableció la versión 1.'
      )
    }
  }

  // ========================================
  // ACTUALIZACIÓN DE V1 A V2
  // ========================================

  if (version === 1) {
    verificarTablas(
      db,
      TABLAS_VERSION_1
    )

    // La migración 002 utiliza una
    // transacción BEGIN IMMEDIATE / COMMIT.
    db.exec(migration002)

    version = versionActual(db)

    if (version !== 2) {
      throw new Error(
        'La migración 002 no estableció la versión 2.'
      )
    }
  }

  // ========================================
  // VERSIÓN ACTUAL
  // ========================================

  if (version !== VERSION_ACTUAL) {
    throw new Error(
      `Versión de base de datos no compatible: ${version}.`
    )
  }

  verificarTablas(
    db,
    TABLAS_VERSION_2
  )
}

// ==========================================
// COMPROBAR INTEGRIDAD
// ==========================================

function verificarIntegridad(
  db: DatabaseSync
): void {
  const integridad = db.prepare(`
    PRAGMA quick_check
  `).get() as {
    quick_check: string
  }

  if (integridad.quick_check !== 'ok') {
    throw new Error(
      'SQLite detectó posibles daños en la base de datos.'
    )
  }

  const erroresRelaciones = db.prepare(`
    PRAGMA foreign_key_check
  `).all()

  if (erroresRelaciones.length > 0) {
    throw new Error(
      'La base de datos contiene relaciones inválidas.'
    )
  }
}

// ==========================================
// INICIALIZACIÓN
// ==========================================

export function initializeDatabase(): DatabaseSync {
  if (database) {
    return database
  }

  const ruta = getDatabasePath()

  mkdirSync(
    join(app.getPath('userData'), 'data'),
    { recursive: true }
  )

  const db = new DatabaseSync(ruta)

  try {
    db.exec('PRAGMA foreign_keys = ON;')
    db.exec('PRAGMA busy_timeout = 5000;')

    // Confirmar que la base existente
    // esté íntegra antes de migrarla.
    verificarIntegridad(db)

    aplicarMigraciones(db)

    // Confirmar integridad después
    // de aplicar las migraciones.
    verificarIntegridad(db)

    // ======================================
    // MODO WAL
    // ======================================

    db.exec('PRAGMA journal_mode = WAL;')

    database = db

    return db

  } catch (error) {
    db.close()
    throw error
  }
}

// ==========================================
// OBTENER CONEXIÓN
// ==========================================

export function getDatabase(): DatabaseSync {
  if (!database) {
    throw new Error(
      'SQLite todavía no está inicializado.'
    )
  }

  return database
}

// ==========================================
// CONSULTAR ESTADO
// ==========================================

export function getDatabaseStatus(): {
  ok: boolean
  version: number
  tablas: number
} {
  const db = getDatabase()

  return {
    ok: true,
    version: versionActual(db),
    tablas: cantidadTablas(db)
  }
}

// ==========================================
// CERRAR CONEXIÓN
// ==========================================

export function closeDatabase(): void {
  if (!database) return

  database.close()
  database = null
}