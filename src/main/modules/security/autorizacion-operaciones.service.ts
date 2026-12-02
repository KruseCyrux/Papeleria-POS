import { getDatabase } from '../../database'
import { verificarCredencialesAdministrador } from '../auth/auth.service'
import {
  obtenerSesion,
  obtenerVersionSesion,
  type RolUsuario
} from '../auth/session.service'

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

const intentos = new Map<number, Intentos>()
const operacionesEnCurso = new Set<number>()
const MAX_FALLOS = 5
const BLOQUEO_MS = 5 * 60_000

function comprobarBloqueo(webContentsId: number): void {
  const actual = intentos.get(webContentsId)
  if (!actual) return

  if (actual.bloqueadoHasta > Date.now()) {
    throw new Error('Demasiados intentos de autorización. Intenta más tarde.')
  }

  if (actual.bloqueadoHasta !== 0) {
    intentos.delete(webContentsId)
  }
}

function registrarFallo(webContentsId: number): void {
  const anterior = intentos.get(webContentsId)
  const fallos = (anterior?.fallos ?? 0) + 1
  intentos.set(webContentsId, {
    fallos: fallos >= MAX_FALLOS ? 0 : fallos,
    bloqueadoHasta: fallos >= MAX_FALLOS ? Date.now() + BLOQUEO_MS : 0
  })
}

/**
 * El candado se comparte entre Cancelaciones y Devoluciones.
 * No entrega privilegios ni tokens al renderer.
 * La operación recibida debe realizar su transacción de forma síncrona
 * e invocar validarVigencia() dentro de la transacción, antes de escribir.
 */
export async function ejecutarConAutorizacion<T>(
  webContentsId: number,
  credenciales: Credenciales,
  ejecutar: (contexto: AutorizacionVerificada) => T
): Promise<T> {
  const sesion = obtenerSesion(webContentsId)
  if (!sesion) throw new Error('Debes iniciar sesión.')

  comprobarBloqueo(webContentsId)
  if (operacionesEnCurso.has(webContentsId)) {
    throw new Error('Hay una autorización administrativa en proceso.')
  }
  operacionesEnCurso.add(webContentsId)

  const version = obtenerVersionSesion(webContentsId)

  function validarVigencia(): void {
    const actual = obtenerSesion(webContentsId)
    if (
      obtenerVersionSesion(webContentsId) !== version ||
      !actual ||
      actual.id !== sesion.id ||
      actual.rolActivo !== sesion.rolActivo
    ) {
      throw new Error('La sesión cambió durante la autorización.')
    }
  }

  try {
    if (
      !credenciales ||
      typeof credenciales.username !== 'string' ||
      typeof credenciales.password !== 'string' ||
      !credenciales.username.trim() ||
      credenciales.username.length > 100 ||
      !credenciales.password ||
      Buffer.byteLength(credenciales.password, 'utf8') > 1024
    ) {
      registrarFallo(webContentsId)
      throw new Error('Credenciales de autorización inválidas.')
    }

    const administrador = await verificarCredencialesAdministrador(
      credenciales.username.trim(),
      credenciales.password
    )
    validarVigencia()

    if (!administrador) {
      registrarFallo(webContentsId)
      throw new Error('No se pudo verificar al Administrador.')
    }

    const contexto: AutorizacionVerificada = {
      solicitanteId: sesion.id,
      rolActivo: sesion.rolActivo,
      administradorId: administrador.id,
      validarVigencia: () => {
        validarVigencia()
        // Invocar dentro de la transacción antes de la primera escritura.
        const vigente = getDatabase().prepare(`
          SELECT u.id
          FROM usuarios u
          WHERE u.id = ? AND u.activo = 1
            AND EXISTS (
              SELECT 1 FROM usuario_roles ur
              WHERE ur.usuario_id = u.id
                AND ur.rol = 'ADMINISTRADOR'
            )
          LIMIT 1
        `).get(administrador.id)
        if (!vigente) {
          throw new Error('La autorización administrativa dejó de ser válida.')
        }
      }
    }

    const resultado = ejecutar(contexto)
    intentos.delete(webContentsId)
    return resultado
  } finally {
    operacionesEnCurso.delete(webContentsId)
  }
}
