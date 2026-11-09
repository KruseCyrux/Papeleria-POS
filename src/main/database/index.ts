import { app } from 'electron'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'

// Importar la migración SQL como texto
import migration001 from './migrations/001_inicial.sql?raw'

// Instancia global de la base de datos
let database: DatabaseSync | null = null

// ==========================================
// INICIALIZACIÓN DE SQLITE
// ==========================================

export function initializeDatabase(): DatabaseSync {
  // Evitar abrir dos conexiones innecesarias
  if (database) {
    return database
  }

  // Ubicación segura para los datos de la aplicación
  const dataDirectory = join(app.getPath('userData'), 'data')

  // Crear la carpeta si todavía no existe
  mkdirSync(dataDirectory, { recursive: true })

  // Ruta del archivo SQLite
  const databasePath = join(dataDirectory, 'papeleria.db')

  // Abrir o crear la base de datos
  const db = new DatabaseSync(databasePath)

  try {
    // Activar restricciones de integridad referencial
    db.exec('PRAGMA foreign_keys = ON;')

    // Tiempo de espera ante bloqueos
    db.exec('PRAGMA busy_timeout = 5000;')

    // Mejorar manejo de transacciones
    db.exec('PRAGMA journal_mode = WAL;')

    // Consultar versión actual de la base de datos
    const result = db
      .prepare('PRAGMA user_version')
      .get() as { user_version: number }

    const version = result.user_version

    // Primera ejecución: crear las tablas
    if (version === 0) {
      console.log('Inicializando base de datos SQLite...')

      // La migración ya incluye su propia transacción
      db.exec(migration001)

      console.log('Migración inicial ejecutada correctamente')
    } else if (version > 1) {
      throw new Error(
        `Versión de base de datos no compatible: ${version}`
      )
    }

    // Verificar las relaciones entre tablas
    const invalidReferences = db
      .prepare('PRAGMA foreign_key_check')
      .all()

    if (invalidReferences.length > 0) {
      throw new Error(
        'La base de datos contiene referencias inválidas'
      )
    }

    // Guardar conexión activa
    database = db

    console.log('SQLite inicializado correctamente')

    return database
  } catch (error) {
    console.error('Error al inicializar SQLite:', error)

    // Cerrar la conexión si algo falla
    db.close()

    throw error
  }
}

// ==========================================
// CONSULTAR ESTADO DE SQLITE
// ==========================================

export function getDatabaseStatus(): {
  ok: boolean
  version: number
  tablas: number
} {
  if (!database) {
    throw new Error('La base de datos no está inicializada')
  }

  // Consultar versión de la base de datos
  const versionResult = database
    .prepare('PRAGMA user_version')
    .get() as { user_version: number }

  // Contar tablas creadas
  const tablesResult = database
    .prepare(`
      SELECT COUNT(*) AS total
      FROM sqlite_master
      WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
    `)
    .get() as { total: number }

  return {
    ok: true,
    version: versionResult.user_version,
    tablas: tablesResult.total
  }
}

// ==========================================
// CERRAR CONEXIÓN SQLITE
// ==========================================

export function closeDatabase(): void {
  if (database) {
    database.close()
    database = null

    console.log('Conexión SQLite cerrada correctamente')
  }
}

export function getDatabase(): DatabaseSync {
  if (!database) {
    throw new Error('La base de datos no está inicializada')
  }

  return database
}