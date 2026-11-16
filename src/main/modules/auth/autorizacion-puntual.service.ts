import type { DatabaseSync } from 'node:sqlite'
import { getDatabase } from '../../database'
import { iniciarSesion } from './auth.service'
import { exigirRol } from './session.service'

export type OperacionRestringida =
  | 'CANCELAR_VENTA'
  | 'DEVOLVER_VENTA'
  | 'AJUSTAR_INVENTARIO'
  | 'CAMBIAR_PRECIO'
  | 'CANCELAR_COMPRA'
  | 'ANULAR_CIERRE_CAJA'

export interface CredencialesAdministrador {
  username: string
  password: string
}

interface SolicitudAutorizacion {
  webContentsId: number
  operacion: OperacionRestringida
  motivo: string
  credenciales: CredencialesAdministrador
}

interface ContextoOperacion {
  db: DatabaseSync
  solicitanteId: number
  autorizadorId: number
  autorizacionId: number
}

interface EstadoIntentos {
  fallos: number
  bloqueadoHasta: number
}

const intentos = new Map<number, EstadoIntentos>()
const LIMITE = 5
const BLOQUEO_MS = 5 * 60_000

function comprobarIntentos(id: number): void {
  const estado = intentos.get(id)

  if (!estado) return

  if (estado.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos de autorización. Intenta más tarde.'
    )
  }

  if (
    estado.bloqueadoHasta !== 0 &&
    estado.bloqueadoHasta <= Date.now()
  ) {
    intentos.delete(id)
  }
}

function registrarFallo(id: number): void {
  const estado = intentos.get(id)
  const fallos = (estado?.fallos ?? 0) + 1

  intentos.set(id, {
    fallos: fallos >= LIMITE ? 0 : fallos,
    bloqueadoHasta:
      fallos >= LIMITE
        ? Date.now() + BLOQUEO_MS
        : 0
  })
}

export async function ejecutarConAutorizacionPuntual<T>(
  solicitud: SolicitudAutorizacion,
  operacion: (contexto: ContextoOperacion) => T
): Promise<T> {
  // La operación solo puede ser solicitada por
  // una sesión que trabaje como Cajero.
  const solicitante = exigirRol(
    solicitud.webContentsId,
    'CAJERO'
  )

  const motivo =
  typeof solicitud.motivo === 'string'
    ? solicitud.motivo.trim()
    : ''

  if (
    typeof motivo !== 'string' ||
    motivo.length < 5 ||
    motivo.length > 500
  ) {
    throw new Error(
      'El motivo debe tener entre 5 y 500 caracteres.'
    )
  }

  const credenciales = solicitud.credenciales

  if (
    !credenciales ||
    typeof credenciales.username !== 'string' ||
    typeof credenciales.password !== 'string' ||
    !credenciales.username.trim() ||
    !credenciales.password ||
    Buffer.byteLength(credenciales.password, 'utf8') > 1024
  ) {
    throw new Error(
      'Introduce las credenciales del Administrador.'
    )
  }

  comprobarIntentos(solicitud.webContentsId)

  let autorizadorId: number

  try {
    const verificado = await iniciarSesion({
      username: credenciales.username.trim(),
      password: credenciales.password
    })

    if (!verificado.roles.includes('ADMINISTRADOR')) {
      throw new Error('Se requiere un Administrador.')
    }

    autorizadorId = verificado.id
    intentos.delete(solicitud.webContentsId)
  } catch {
    registrarFallo(solicitud.webContentsId)
    throw new Error(
      'No se pudo verificar al Administrador autorizador.'
    )
  }

  const db = getDatabase()
  db.exec('BEGIN IMMEDIATE')

  try {
    // Revalidar los permisos del solicitante después
    // de la verificación asíncrona de credenciales.
    const sesionVigente = exigirRol(
      solicitud.webContentsId,
      'CAJERO'
    )

    if (sesionVigente.id !== solicitante.id) {
      throw new Error('La sesión cambió durante la autorización.')
    }

    // El autorizador debe continuar activo y conservar
    // su rol en el momento de ejecutar la operación.
    const administradorActivo = db.prepare(`
      SELECT u.id
      FROM usuarios u
      INNER JOIN usuario_roles ur
        ON ur.usuario_id = u.id
      WHERE u.id = ?
        AND u.activo = 1
        AND ur.rol = 'ADMINISTRADOR'
      LIMIT 1
    `).get(autorizadorId)

    if (!administradorActivo) {
      throw new Error(
        'El Administrador ya no está autorizado.'
      )
    }

    const fecha = new Date().toISOString()

    const resultado = db.prepare(`
      INSERT INTO autorizaciones (
        solicitante_id,
        autorizador_id,
        operacion,
        motivo,
        fecha
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      solicitante.id,
      autorizadorId,
      solicitud.operacion,
      motivo,
      fecha
    )

    const autorizacionId = Number(resultado.lastInsertRowid)

    // Ejecutar la operación autorizada dentro
    // de la misma transacción de SQLite.
    const valor = operacion({
      db,
      solicitanteId: solicitante.id,
      autorizadorId,
      autorizacionId
    })

    db.exec('COMMIT')
    return valor
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}