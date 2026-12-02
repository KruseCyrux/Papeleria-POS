
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { iniciarSesion } from './auth.service'

export type RolUsuario = 'ADMINISTRADOR' | 'CAJERO'

export interface SesionActiva {
  id: number
  nombre: string
  username: string
  roles: RolUsuario[]
  rolActivo: RolUsuario
}

interface EstadoIntentos {
  fallos: number
  bloqueadoHasta: number
}

const sesiones = new Map<number, SesionActiva>()
const intentos = new Map<number, EstadoIntentos>()

// Permite invalidar respuestas de operaciones
// de autenticación que siguen pendientes.
const generaciones = new Map<number, number>()

const MAX_INTENTOS = 5
const BLOQUEO_MS = 5 * 60 * 1000

// ==========================================
// CONTROL DE OPERACIONES ASÍNCRONAS
// ==========================================

function nuevaGeneracion(
  webContentsId: number
): number {
  const siguiente =
    (generaciones.get(webContentsId) ?? 0) + 1

  generaciones.set(webContentsId, siguiente)

  return siguiente
}


/**
 * Identifica la generación actual de la sesión.
 *
 * Cambia al iniciar sesión, cerrar sesión
 * o solicitar un cambio de rol.
 *
 * Permite invalidar autorizaciones pendientes,
 * incluso cuando vuelve a ingresar el mismo usuario.
 */
export function obtenerVersionSesion(
  webContentsId: number
): number {
  return generaciones.get(webContentsId) ?? 0
}

function generacionVigente(
  webContentsId: number,
  generacion: number
): boolean {
  return generaciones.get(webContentsId) === generacion
}

function exigirGeneracionVigente(
  webContentsId: number,
  generacion: number
): void {
  if (!generacionVigente(webContentsId, generacion)) {
    throw new Error(
      'La sesión cambió durante la operación. Intenta nuevamente.'
    )
  }
}

// ==========================================
// CONTROL DE INTENTOS
// ==========================================

function obtenerEstadoIntentos(
  id: number
): EstadoIntentos {
  const actual = intentos.get(id)

  if (!actual) {
    return {
      fallos: 0,
      bloqueadoHasta: 0
    }
  }

  if (
    actual.bloqueadoHasta !== 0 &&
    actual.bloqueadoHasta <= Date.now()
  ) {
    intentos.delete(id)

    return {
      fallos: 0,
      bloqueadoHasta: 0
    }
  }

  return actual
}

function comprobarBloqueo(id: number): void {
  const estado = obtenerEstadoIntentos(id)

  if (estado.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos. Intenta nuevamente en cinco minutos.'
    )
  }
}

function registrarFallo(id: number): void {
  const actual = obtenerEstadoIntentos(id)
  const fallos = actual.fallos + 1

  intentos.set(id, {
    fallos: fallos >= MAX_INTENTOS ? 0 : fallos,
    bloqueadoHasta:
      fallos >= MAX_INTENTOS
        ? Date.now() + BLOQUEO_MS
        : 0
  })
}

function limpiarIntentos(id: number): void {
  intentos.delete(id)
}

// ==========================================
// VALIDACIÓN DE ROLES
// ==========================================

function esRolUsuario(
  valor: unknown
): valor is RolUsuario {
  return (
    valor === 'ADMINISTRADOR' ||
    valor === 'CAJERO'
  )
}

function normalizarRoles(
  valores: readonly unknown[]
): RolUsuario[] {
  return [
    ...new Set(
      valores.filter(esRolUsuario)
    )
  ]
}

function rolInicial(
  roles: RolUsuario[]
): RolUsuario {
  if (roles.includes('CAJERO')) {
    return 'CAJERO'
  }

  if (roles.includes('ADMINISTRADOR')) {
    return 'ADMINISTRADOR'
  }

  throw new Error(
    'El usuario no tiene roles asignados.'
  )
}

// ==========================================
// VALIDACIÓN DE CREDENCIALES
// ==========================================

function credencialesValidas(
  datos: unknown
): datos is {
  username: string
  password: string
} {
  if (!datos || typeof datos !== 'object') {
    return false
  }

  const valor = datos as Record<string, unknown>

  return (
    typeof valor.username === 'string' &&
    valor.username.trim().length > 0 &&
    valor.username.length <= 100 &&
    typeof valor.password === 'string' &&
    valor.password.length > 0 &&
    valor.password.length <= 1024
  )
}

// ==========================================
// CONSULTAR Y REVALIDAR SESIÓN
// ==========================================

export function obtenerSesion(
  webContentsId: number
): SesionActiva | null {
  const sesion = sesiones.get(webContentsId)

  if (!sesion) return null

  const db = getDatabase()

  const usuario = db.prepare(`
    SELECT
      id,
      nombre,
      username,
      activo
    FROM usuarios
    WHERE id = ?
    LIMIT 1
  `).get(sesion.id) as {
    id: number
    nombre: string
    username: string
    activo: number
  } | undefined

  if (!usuario || usuario.activo !== 1) {
    limpiarSesion(webContentsId)
    return null
  }

  const filasRoles = db.prepare(`
    SELECT rol
    FROM usuario_roles
    WHERE usuario_id = ?
  `).all(usuario.id) as Array<{
    rol: unknown
  }>

  const roles = normalizarRoles(
    filasRoles.map(fila => fila.rol)
  )

  if (
    roles.length === 0 ||
    !roles.includes(sesion.rolActivo)
  ) {
    limpiarSesion(webContentsId)
    return null
  }

  const actualizada: SesionActiva = {
    id: usuario.id,
    nombre: usuario.nombre,
    username: usuario.username,
    roles,
    rolActivo: sesion.rolActivo
  }

  sesiones.set(
    webContentsId,
    actualizada
  )

  return {
    ...actualizada,
    roles: [...actualizada.roles]
  }
}

// ==========================================
// EXIGIR ROL ACTIVO
// ==========================================

export function exigirRol(
  webContentsId: number,
  rolRequerido: RolUsuario
): SesionActiva {
  const sesion = obtenerSesion(webContentsId)

  if (!sesion) {
    throw new Error(
      'Debes iniciar sesión.'
    )
  }

  if (sesion.rolActivo !== rolRequerido) {
    throw new Error(
      'No tienes permisos para realizar esta operación.'
    )
  }

  return sesion
}

// ==========================================
// CERRAR / INVALIDAR SESIÓN
// ==========================================

export function limpiarSesion(
  webContentsId: number
): void {
  nuevaGeneracion(webContentsId)
  sesiones.delete(webContentsId)

  // No eliminamos los intentos fallidos.
  // Un cierre de sesión no debe quitar el bloqueo.
}

// ==========================================
// REGISTRO DE CAMBIO DE PERFIL
// ==========================================

function registrarCambioPerfil(
  usuarioId: number,
  rolAnterior: RolUsuario,
  rolNuevo: RolUsuario
): void {
  const db = getDatabase()

  db.exec('BEGIN IMMEDIATE')

  try {
    db.prepare(`
      INSERT INTO auditoria (
        usuario_id,
        accion,
        entidad,
        entidad_id,
        datos_anteriores,
        datos_nuevos,
        fecha
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      usuarioId,
      'CAMBIAR_PERFIL',
      'usuarios',
      usuarioId,
      JSON.stringify({
        rolActivo: rolAnterior
      }),
      JSON.stringify({
        rolActivo: rolNuevo
      }),
      new Date().toISOString()
    )

    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

// ==========================================
// CANALES IPC
// ==========================================

export function registrarIpcSesiones(): void {
  // ----------------------------------------
  // INICIAR SESIÓN
  // ----------------------------------------

  ipcMain.handle(
    'auth:login',
    async (event, datos: unknown) => {
      const id = event.sender.id

      comprobarBloqueo(id)

      // Invalidar las solicitudes previas y
      // cerrar cualquier sesión anterior.
      const generacion = nuevaGeneracion(id)

      sesiones.delete(id)

      if (!credencialesValidas(datos)) {
        registrarFallo(id)

        throw new Error(
          'Usuario o contraseña incorrectos.'
        )
      }

      let usuario: Awaited<
        ReturnType<typeof iniciarSesion>
      >

      try {
        usuario = await iniciarSesion({
          username: datos.username.trim(),
          password: datos.password
        })
      } catch {
        exigirGeneracionVigente(
          id,
          generacion
        )

        registrarFallo(id)

        throw new Error(
          'Usuario o contraseña incorrectos.'
        )
      }

      exigirGeneracionVigente(
        id,
        generacion
      )

      const roles = normalizarRoles(
        usuario.roles
      )

      const sesion: SesionActiva = {
        id: usuario.id,
        nombre: usuario.nombre,
        username: usuario.username,
        roles,
        rolActivo: rolInicial(roles)
      }

      sesiones.set(id, sesion)

      // Revalidar que la cuenta no haya sido
      // desactivada durante el inicio de sesión.
      const vigente = obtenerSesion(id)

      if (!vigente) {
        throw new Error(
          'La cuenta ya no está disponible.'
        )
      }

      limpiarIntentos(id)

      return vigente
    }
  )

  // ----------------------------------------
  // CONSULTAR SESIÓN
  // ----------------------------------------

  ipcMain.handle(
    'auth:session',
    event => obtenerSesion(event.sender.id)
  )

  // ----------------------------------------
  // CERRAR SESIÓN
  // ----------------------------------------

  ipcMain.handle(
    'auth:logout',
    event => {
      limpiarSesion(event.sender.id)

      return {
        ok: true
      }
    }
  )

  // ----------------------------------------
  // CAMBIAR ROL ACTIVO
  // ----------------------------------------

  ipcMain.handle(
    'auth:change-role',
    async (event, datos: unknown) => {
      const id = event.sender.id
      const sesion = obtenerSesion(id)

      if (!sesion) {
        throw new Error(
          'La sesión ha expirado. Inicia sesión nuevamente.'
        )
      }

      if (!datos || typeof datos !== 'object') {
        throw new Error(
          'Perfil solicitado no válido.'
        )
      }

      const entrada = datos as Record<string, unknown>

      if (!esRolUsuario(entrada.rol)) {
        throw new Error(
          'Perfil solicitado no válido.'
        )
      }

      const nuevoRol = entrada.rol

      if (!sesion.roles.includes(nuevoRol)) {
        throw new Error(
          'Tu cuenta no tiene asignado este perfil.'
        )
      }

      if (sesion.rolActivo === nuevoRol) {
        return sesion
      }

      if (nuevoRol === 'ADMINISTRADOR') {
        comprobarBloqueo(id)

        if (
          typeof entrada.password !== 'string' ||
          entrada.password.length === 0 ||
          entrada.password.length > 1024
        ) {
          throw new Error(
            'Introduce una contraseña válida.'
          )
        }
      }

      // Invalidar cambios de perfil anteriores
      // que todavía estén en proceso.
      const generacion = nuevaGeneracion(id)

      // --------------------------------------
      // VERIFICACIÓN PARA ADMINISTRADOR
      // --------------------------------------

      if (nuevoRol === 'ADMINISTRADOR') {
        try {
          const verificado = await iniciarSesion({
            username: sesion.username,
            password: entrada.password as string
          })

          exigirGeneracionVigente(
            id,
            generacion
          )

          if (
            verificado.id !== sesion.id ||
            !verificado.roles.includes('ADMINISTRADOR')
          ) {
            throw new Error(
              'Credenciales incorrectas.'
            )
          }
        } catch (error) {
          exigirGeneracionVigente(
            id,
            generacion
          )

          registrarFallo(id)

          throw new Error(
            'No se pudo verificar la contraseña.'
          )
        }
      }

      // --------------------------------------
      // REVALIDACIÓN DE SESIÓN
      // --------------------------------------

      exigirGeneracionVigente(
        id,
        generacion
      )

      const vigente = obtenerSesion(id)

      if (
        !vigente ||
        vigente.id !== sesion.id ||
        vigente.rolActivo !== sesion.rolActivo ||
        !vigente.roles.includes(nuevoRol)
      ) {
        throw new Error(
          'La sesión cambió. Vuelve a intentar.'
        )
      }

      // --------------------------------------
      // REGISTRO DE AUDITORÍA
      // --------------------------------------

      registrarCambioPerfil(
        vigente.id,
        vigente.rolActivo,
        nuevoRol
      )

      // --------------------------------------
      // ACTUALIZACIÓN DE SESIÓN
      // --------------------------------------

      const actualizada: SesionActiva = {
        ...vigente,
        rolActivo: nuevoRol
      }

      sesiones.set(id, actualizada)

      // Se elimina el bloqueo únicamente
      // después de verificar correctamente
      // las credenciales administrativas.
      if (nuevoRol === 'ADMINISTRADOR') {
        limpiarIntentos(id)
      }

      return actualizada
    }
  )
}
