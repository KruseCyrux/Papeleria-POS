
import {
  randomBytes,
  scryptSync,
  timingSafeEqual
} from 'node:crypto'

import {
  ipcMain,
  webContents
} from 'electron'

import { getDatabase } from '../../database'

import {
  obtenerSesion,
  limpiarSesion
} from './session.service'

// ==========================================
// TIPOS
// ==========================================

interface UsuarioFila {
  id: number
  username: string
  password_hash: string
  activo: number
}

interface CambiarPasswordInput {
  actual: string
  nueva: string
  confirmacion: string
}

interface RecuperarPasswordInput {
  username: string
  adminUsername: string
  adminPassword: string
  nueva: string
  confirmacion: string
}

interface RegistroIntentos {
  fallos: number
  bloqueadoHasta: number
}

type ModoSalt = 'HEX_TEXTO' | 'HEX_BYTES'

// ==========================================
// CONFIGURACIÓN DE SEGURIDAD
// ==========================================

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const HASH_BYTES = 64

const MAX_INTENTOS = 5
const BLOQUEO_MS = 5 * 60 * 1000

const intentos = new Map<number, RegistroIntentos>()

function db() {
  return getDatabase()
}

// ==========================================
// VALIDACIONES
// ==========================================

function validarTexto(
  valor: unknown,
  campo: string
): string {
  if (typeof valor !== 'string') {
    throw new Error(`${campo} no es válido.`)
  }

  return valor
}

function validarNuevaPassword(
  nueva: unknown,
  confirmacion: unknown
): string {
  const password = validarTexto(
    nueva,
    'Contraseña nueva'
  )

  const repeticion = validarTexto(
    confirmacion,
    'Confirmación'
  )

  if (
    password.length < 8 ||
    password.length > 128
  ) {
    throw new Error(
      'La contraseña debe tener entre 8 y 128 caracteres.'
    )
  }

  if (password !== repeticion) {
    throw new Error(
      'Las contraseñas nuevas no coinciden.'
    )
  }

  return password
}

// ==========================================
// HASH DE CONTRASEÑA
// ==========================================

function derivarClave(
  password: string,
  salt: string,
  modo: ModoSalt
): Buffer {
  const saltValor = modo === 'HEX_BYTES'
    ? Buffer.from(salt, 'hex')
    : salt

  return scryptSync(
    password,
    saltValor,
    HASH_BYTES,
    {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
      maxmem: 64 * 1024 * 1024
    }
  )
}

function generarHash(
  password: string,
  modo: ModoSalt
): string {
  const salt = randomBytes(16).toString('hex')

  const hash = derivarClave(
    password,
    salt,
    modo
  )

  return [
    'scrypt',
    String(SCRYPT_N),
    String(SCRYPT_R),
    String(SCRYPT_P),
    salt,
    hash.toString('hex')
  ].join('$')
}

function verificarPassword(
  password: string,
  hashGuardado: string
): ModoSalt | null {
  const partes = hashGuardado.split('$')

  if (partes.length !== 6) {
    return null
  }

  const [
    algoritmo,
    nTexto,
    rTexto,
    pTexto,
    saltHex,
    hashHex
  ] = partes

  if (
    algoritmo !== 'scrypt' ||
    nTexto !== String(SCRYPT_N) ||
    rTexto !== String(SCRYPT_R) ||
    pTexto !== String(SCRYPT_P) ||
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !/^[a-f0-9]{128}$/i.test(hashHex)
  ) {
    return null
  }

  try {
    const esperado = Buffer.from(hashHex, 'hex')

    const modos: ModoSalt[] = [
      'HEX_TEXTO',
      'HEX_BYTES'
    ]

    for (const modo of modos) {
      const calculado = derivarClave(
        password,
        saltHex,
        modo
      )

      if (
        calculado.length === esperado.length &&
        timingSafeEqual(calculado, esperado)
      ) {
        return modo
      }
    }
  } catch {
    return null
  }

  return null
}

// ==========================================
// CONSULTAS DE USUARIOS
// ==========================================

function buscarUsuario(
  username: string
): UsuarioFila | undefined {
  return db().prepare(`
    SELECT
      id,
      username,
      password_hash,
      activo
    FROM usuarios
    WHERE username = ?
    LIMIT 1
  `).get(username) as UsuarioFila | undefined
}

function buscarUsuarioPorId(
  usuarioId: number
): UsuarioFila | undefined {
  return db().prepare(`
    SELECT
      id,
      username,
      password_hash,
      activo
    FROM usuarios
    WHERE id = ?
    LIMIT 1
  `).get(usuarioId) as UsuarioFila | undefined
}

function esAdministradorActivo(
  usuarioId: number
): boolean {
  const resultado = db().prepare(`
    SELECT 1 AS autorizado
    FROM usuarios u
    INNER JOIN usuario_roles ur
      ON ur.usuario_id = u.id
    WHERE u.id = ?
      AND u.activo = 1
      AND ur.rol = 'ADMINISTRADOR'
    LIMIT 1
  `).get(usuarioId) as {
    autorizado: number
  } | undefined

  return Boolean(resultado)
}

// ==========================================
// CONTROL DE INTENTOS
// ==========================================

function revisarBloqueo(
  webContentsId: number
): void {
  const registro = intentos.get(webContentsId)

  if (!registro) return

  if (registro.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos. Intenta nuevamente más tarde.'
    )
  }

  if (
    registro.bloqueadoHasta !== 0 &&
    registro.bloqueadoHasta <= Date.now()
  ) {
    intentos.delete(webContentsId)
  }
}

function registrarFallo(
  webContentsId: number
): void {
  const anterior = intentos.get(webContentsId)

  const fallos = (anterior?.fallos ?? 0) + 1

  intentos.set(webContentsId, {
    fallos,
    bloqueadoHasta: fallos >= MAX_INTENTOS
      ? Date.now() + BLOQUEO_MS
      : 0
  })
}

function limpiarIntentos(
  webContentsId: number
): void {
  intentos.delete(webContentsId)
}

// ==========================================
// TRANSACCIONES
// ==========================================

function transaccion<T>(
  operacion: () => T
): T {
  const database = db()

  database.exec('BEGIN IMMEDIATE')

  try {
    const resultado = operacion()

    database.exec('COMMIT')

    return resultado
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

// ==========================================
// AUDITORÍA
// ==========================================

function auditarCambio(
  usuarioResponsableId: number,
  usuarioAfectadoId: number,
  accion: string,
  autorizacionId: number | null
): void {
  db().prepare(`
    INSERT INTO auditoria (
      usuario_id,
      autorizacion_id,
      accion,
      entidad,
      entidad_id,
      datos_anteriores,
      datos_nuevos,
      fecha
    )
    VALUES (
      ?, ?, ?, 'usuarios', ?, NULL, ?, ?
    )
  `).run(
    usuarioResponsableId,
    autorizacionId,
    accion,
    usuarioAfectadoId,
    JSON.stringify({
      passwordActualizado: true,
      usuarioAfectadoId
    }),
    new Date().toISOString()
  )
}

// ==========================================
// INVALIDACIÓN DE SESIONES
// ==========================================

function invalidarSesionesUsuario(
  usuarioId: number
): void {
  for (
    const contenido
    of webContents.getAllWebContents()
  ) {
    const sesion = obtenerSesion(contenido.id)

    if (sesion?.id === usuarioId) {
      limpiarSesion(contenido.id)
    }
  }
}

// ==========================================
// CAMBIAR MI CONTRASEÑA
// ==========================================

function cambiarMiPassword(
  webContentsId: number,
  entrada: CambiarPasswordInput
): { ok: true } {
  revisarBloqueo(webContentsId)

  if (
    !entrada ||
    typeof entrada !== 'object'
  ) {
    throw new Error('Datos inválidos.')
  }

  const sesion = obtenerSesion(webContentsId)

  if (!sesion) {
    throw new Error(
      'Debes iniciar sesión para cambiar tu contraseña.'
    )
  }

  const actual = validarTexto(
    entrada.actual,
    'Contraseña actual'
  )

  const nueva = validarNuevaPassword(
    entrada.nueva,
    entrada.confirmacion
  )

  const usuario = buscarUsuarioPorId(
    sesion.id
  )

  if (
    !usuario ||
    usuario.activo !== 1
  ) {
    throw new Error(
      'La cuenta no está disponible.'
    )
  }

  // Verificar la contraseña actual
  const modoActual = verificarPassword(
    actual,
    usuario.password_hash
  )

  if (!modoActual) {
    registrarFallo(webContentsId)

    throw new Error(
      'La contraseña actual es incorrecta.'
    )
  }

  // Impedir reutilizar la misma contraseña
  if (
    verificarPassword(
      nueva,
      usuario.password_hash
    )
  ) {
    throw new Error(
      'La contraseña nueva debe ser diferente de la actual.'
    )
  }

  const nuevoHash = generarHash(
    nueva,
    modoActual
  )

  transaccion(() => {
    const resultado = db().prepare(`
      UPDATE usuarios
      SET password_hash = ?
      WHERE id = ?
        AND activo = 1
    `).run(
      nuevoHash,
      usuario.id
    )

    if (resultado.changes !== 1) {
      throw new Error(
        'No se pudo actualizar la contraseña.'
      )
    }

    auditarCambio(
      usuario.id,
      usuario.id,
      'CAMBIAR_PASSWORD_PROPIA',
      null
    )
  })

  limpiarIntentos(webContentsId)

  // Cerrar las sesiones de la cuenta
  invalidarSesionesUsuario(usuario.id)

  return { ok: true }
}

// ==========================================
// RECUPERAR CONTRASEÑA OLVIDADA
// ==========================================

function recuperarPassword(
  webContentsId: number,
  entrada: RecuperarPasswordInput
): { ok: true } {
  revisarBloqueo(webContentsId)

  if (
    !entrada ||
    typeof entrada !== 'object'
  ) {
    throw new Error('Datos inválidos.')
  }

  const username = validarTexto(
    entrada.username,
    'Nombre de usuario'
  ).trim()

  const adminUsername = validarTexto(
    entrada.adminUsername,
    'Usuario Administrador'
  ).trim()

  const adminPassword = validarTexto(
    entrada.adminPassword,
    'Contraseña del Administrador'
  )

  const nueva = validarNuevaPassword(
    entrada.nueva,
    entrada.confirmacion
  )

  if (
    !username ||
    !adminUsername ||
    username.length > 100 ||
    adminUsername.length > 100
  ) {
    throw new Error(
      'Los nombres de usuario no son válidos.'
    )
  }

  // ========================================
  // VALIDAR ADMINISTRADOR
  // ========================================

  const administrador = buscarUsuario(
    adminUsername
  )

  if (
    !administrador ||
    administrador.activo !== 1 ||
    !esAdministradorActivo(
      administrador.id
    )
  ) {
    registrarFallo(webContentsId)

    throw new Error(
      'No se pudo verificar la autorización administrativa.'
    )
  }

  const modoAdministrador = verificarPassword(
    adminPassword,
    administrador.password_hash
  )

  if (!modoAdministrador) {
    registrarFallo(webContentsId)

    throw new Error(
      'No se pudo verificar la autorización administrativa.'
    )
  }

  // ========================================
  // VALIDAR CUENTA AFECTADA
  // ========================================

  const usuario = buscarUsuario(
    username
  )

  if (
    !usuario ||
    usuario.activo !== 1
  ) {
    throw new Error(
      'No se puede restablecer la cuenta solicitada.'
    )
  }

  if (
    verificarPassword(
      nueva,
      usuario.password_hash
    )
  ) {
    throw new Error(
      'La nueva contraseña debe ser diferente de la anterior.'
    )
  }

  // Reutilizar el formato del Administrador
  // que acaba de autenticarse correctamente.
  const nuevoHash = generarHash(
    nueva,
    modoAdministrador
  )

  // ========================================
  // ACTUALIZAR Y AUDITAR
  // ========================================

  transaccion(() => {
    const fecha = new Date().toISOString()

    const autorizacion = db().prepare(`
      INSERT INTO autorizaciones (
        solicitante_id,
        autorizador_id,
        operacion,
        motivo,
        fecha
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      usuario.id,
      administrador.id,
      'RESTABLECER_PASSWORD',
      'Recuperación de acceso por contraseña olvidada',
      fecha
    )

    const autorizacionId = Number(
      autorizacion.lastInsertRowid
    )

    const resultado = db().prepare(`
      UPDATE usuarios
      SET password_hash = ?
      WHERE id = ?
        AND activo = 1
    `).run(
      nuevoHash,
      usuario.id
    )

    if (resultado.changes !== 1) {
      throw new Error(
        'No se pudo restablecer la contraseña.'
      )
    }

    auditarCambio(
      administrador.id,
      usuario.id,
      'RESTABLECER_PASSWORD_USUARIO',
      autorizacionId
    )
  })

  limpiarIntentos(webContentsId)

  // Invalidar sesiones anteriores de la cuenta.
  invalidarSesionesUsuario(usuario.id)

  return { ok: true }
}

// ==========================================
// REGISTRAR CANALES IPC
// ==========================================

export function registrarIpcRecuperacionPassword(): void {
  ipcMain.handle(
    'auth:change-password',
    (
      event,
      entrada: CambiarPasswordInput
    ) => {
      return cambiarMiPassword(
        event.sender.id,
        entrada
      )
    }
  )

  ipcMain.handle(
    'auth:reset-password',
    (
      event,
      entrada: RecuperarPasswordInput
    ) => {
      return recuperarPassword(
        event.sender.id,
        entrada
      )
    }
  )
}
