
import { app } from 'electron'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'

import migration001 from './migrations/001_inicial.sql?raw'

let database: DatabaseSync | null = null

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

    const version = versionActual(db)

    // ======================================
    // PRIMERA INSTALACIÓN
    // ======================================

    if (version === 0) {
      if (cantidadTablas(db) !== 0) {
        throw new Error(
          'La base de datos contiene tablas sin una versión de esquema válida. Se requiere revisión manual.'
        )
      }

      // La migración 001 ya contiene
      // BEGIN IMMEDIATE y COMMIT.
      db.exec(migration001)
    }

    // ======================================
    // PROTECCIÓN DE VERSIONES
    // ======================================

    else if (version !== 1) {
      throw new Error(
        `Versión de base de datos no compatible: ${version}.`
      )
    }

    // ======================================
    // COMPROBAR INTEGRIDAD
    // ======================================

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

    // Cantidad esperada del esquema inicial.
    if (cantidadTablas(db) !== 22) {
      throw new Error(
        'La estructura de la base de datos está incompleta.'
      )
    }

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
