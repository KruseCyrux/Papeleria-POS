
import { getDatabase } from '../../database'
import {
  verificarCredencialesAdministrador
} from '../auth/auth.service'

import {
  obtenerSesion,
  obtenerVersionSesion,
  type RolUsuario
} from '../auth/session.service'

// ==========================================
// INTERFACES
// ==========================================

interface Credenciales {
  username: string
  password: string
}

export interface AutorizacionVerificada {
  solicitanteId: number
  rolActivo: RolUsuario
  administradorId: number
  validarVigencia: () => void
}

interface Intentos {
  fallos: number
  bloqueadoHasta: number
}

// ==========================================
// CONSTANTES DE SEGURIDAD
// ==========================================

const intentos = new Map<number, Intentos>()

const operacionesEnCurso = new Set<number>()

const MAX_FALLOS = 5
const BLOQUEO_MS = 5 * 60_000

// ==========================================
// COMPROBAR BLOQUEO
// ==========================================

function comprobarBloqueo(
  webContentsId: number
): void {
  const actual = intentos.get(webContentsId)

  if (!actual) return

  if (actual.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos de autorización. Intenta más tarde.'
    )
  }

  if (actual.bloqueadoHasta !== 0) {
    intentos.delete(webContentsId)
  }
}

// ==========================================
// REGISTRAR INTENTO FALLIDO
// ==========================================

function registrarFallo(
  webContentsId: number
): void {
  const anterior = intentos.get(webContentsId)

  const fallos =
    (anterior?.fallos ?? 0) + 1

  intentos.set(webContentsId, {
    fallos:
      fallos >= MAX_FALLOS
        ? 0
        : fallos,

    bloqueadoHasta:
      fallos >= MAX_FALLOS
        ? Date.now() + BLOQUEO_MS
        : 0
  })
}

// ==========================================
// AUTORIZACIÓN ADMINISTRATIVA
// ==========================================

/**
 * El candado se comparte entre
 * Cancelaciones y Devoluciones.
 *
 * No entrega privilegios ni tokens al renderer.
 *
 * La operación recibida debe ejecutar una
 * transacción síncrona e invocar
 * validarVigencia() antes de escribir.
 */

export async function ejecutarConAutorizacion<T>(
  webContentsId: number,
  credenciales: Credenciales,
  ejecutar: (
    contexto: AutorizacionVerificada
  ) => T
): Promise<T> {

  // ========================================
  // VALIDAR SESIÓN DEL SOLICITANTE
  // ========================================

  const sesion = obtenerSesion(webContentsId)

  if (!sesion) {
    throw new Error(
      'Debes iniciar sesión.'
    )
  }

  // Guardamos los datos de la sesión inicial
  // en constantes para evitar los errores
  // TS18047 dentro de funciones internas.

  const solicitanteId = sesion.id
  const rolSolicitante = sesion.rolActivo

  // ========================================
  // COMPROBAR BLOQUEO
  // ========================================

  comprobarBloqueo(webContentsId)

  if (
    operacionesEnCurso.has(webContentsId)
  ) {
    throw new Error(
      'Hay una autorización administrativa en proceso.'
    )
  }

  operacionesEnCurso.add(webContentsId)

  // Versión de la sesión en el momento
  // de solicitar la autorización.

  const version = obtenerVersionSesion(
    webContentsId
  )

  // ========================================
  // VALIDAR VIGENCIA DE LA SESIÓN
  // ========================================

  function validarVigencia(): void {
    const actual = obtenerSesion(
      webContentsId
    )

    if (
      obtenerVersionSesion(webContentsId) !==
        version ||
      !actual ||
      actual.id !== solicitanteId ||
      actual.rolActivo !== rolSolicitante
    ) {
      throw new Error(
        'La sesión cambió durante la autorización.'
      )
    }
  }

  try {

    // ======================================
    // VALIDAR CREDENCIALES
    // ======================================

    if (
      !credenciales ||
      typeof credenciales.username !==
        'string' ||
      typeof credenciales.password !==
        'string' ||
      !credenciales.username.trim() ||
      credenciales.username.length > 100 ||
      !credenciales.password ||
      Buffer.byteLength(
        credenciales.password,
        'utf8'
      ) > 1024
    ) {
      registrarFallo(
        webContentsId
      )

      throw new Error(
        'Credenciales de autorización inválidas.'
      )
    }

    // ======================================
    // VERIFICAR ADMINISTRADOR
    // ======================================

    const administrador =
      await verificarCredencialesAdministrador(
        credenciales.username.trim(),
        credenciales.password
      )

    // Una operación asíncrona acaba de
    // finalizar: revalidamos la sesión.

    validarVigencia()

    if (!administrador) {
      registrarFallo(
        webContentsId
      )

      throw new Error(
        'No se pudo verificar al Administrador.'
      )
    }

    // ======================================
    // GENERAR CONTEXTO DE AUTORIZACIÓN
    // ======================================

    const contexto: AutorizacionVerificada = {
      solicitanteId,
      rolActivo: rolSolicitante,
      administradorId: administrador.id,

      validarVigencia: () => {

        // Verificar que no cambió la
        // sesión del solicitante.

        validarVigencia()

        // Verificar que el Administrador
        // autorizado todavía está activo
        // y conserva su rol.

        // Invocar dentro de la transacción
        // antes de la primera escritura.

        const vigente = getDatabase().prepare(`
          SELECT u.id
          FROM usuarios u
          WHERE u.id = ?
            AND u.activo = 1
            AND EXISTS (
              SELECT 1
              FROM usuario_roles ur
              WHERE ur.usuario_id = u.id
                AND ur.rol = 'ADMINISTRADOR'
            )
          LIMIT 1
        `).get(
          administrador.id
        )

        if (!vigente) {
          throw new Error(
            'La autorización administrativa dejó de ser válida.'
          )
        }
      }
    }

    // ======================================
    // EJECUTAR OPERACIÓN AUTORIZADA
    // ======================================

    const resultado = ejecutar(
      contexto
    )

    // La autorización terminó correctamente.
    // Limpiar los fallos anteriores.

    intentos.delete(
      webContentsId
    )

    return resultado

  } finally {

    // Liberar el candado incluso si
    // la operación falla.

    operacionesEnCurso.delete(
      webContentsId
    )
  }
}
