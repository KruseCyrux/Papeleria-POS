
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

const MAX_INTENTOS = 5
const BLOQUEO_MS = 5 * 60 * 1000

function obtenerEstadoIntentos(id: number): EstadoIntentos {
  const actual = intentos.get(id)

  if (!actual) {
    return { fallos: 0, bloqueadoHasta: 0 }
  }

  if (
    actual.bloqueadoHasta !== 0 &&
    actual.bloqueadoHasta <= Date.now()
  ) {
    intentos.delete(id)
    return { fallos: 0, bloqueadoHasta: 0 }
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

function rolInicial(roles: RolUsuario[]): RolUsuario {
  // Menor privilegio si la cuenta tiene ambos roles.
  if (roles.includes('CAJERO')) {
    return 'CAJERO'
  }

  if (roles.includes('ADMINISTRADOR')) {
    return 'ADMINISTRADOR'
  }

  throw new Error('El usuario no tiene roles asignados.')
}

export function obtenerSesion(
  webContentsId: number
): SesionActiva | null {
  const sesion = sesiones.get(webContentsId)

  if (!sesion) return null

  const db = getDatabase()

  const usuario = db.prepare(`
    SELECT id, nombre, username, activo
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
    sesiones.delete(webContentsId)
    return null
  }

  const filasRoles = db.prepare(`
    SELECT rol
    FROM usuario_roles
    WHERE usuario_id = ?
  `).all(usuario.id) as Array<{ rol: RolUsuario }>

  const roles = filasRoles.map((fila) => fila.rol)

  if (!roles.includes(sesion.rolActivo)) {
    sesiones.delete(webContentsId)
    return null
  }

  const actualizada: SesionActiva = {
    id: usuario.id,
    nombre: usuario.nombre,
    username: usuario.username,
    roles,
    rolActivo: sesion.rolActivo
  }

  sesiones.set(webContentsId, actualizada)

  return actualizada
}

export function exigirRol(
  webContentsId: number,
  rolRequerido: RolUsuario
): SesionActiva {
  const sesion = obtenerSesion(webContentsId)

  if (!sesion) {
    throw new Error('Debes iniciar sesión.')
  }

  if (sesion.rolActivo !== rolRequerido) {
    throw new Error(
      'No tienes permisos para realizar esta operación.'
    )
  }

  return sesion
}

export function limpiarSesion(webContentsId: number): void {
  sesiones.delete(webContentsId)
  intentos.delete(webContentsId)
}

export function registrarIpcSesiones(): void {
  // INICIAR SESIÓN
  ipcMain.handle('auth:login', async (event, datos) => {
    const id = event.sender.id

    comprobarBloqueo(id)

    if (
      !datos ||
      typeof datos.username !== 'string' ||
      typeof datos.password !== 'string'
    ) {
      registrarFallo(id)
      throw new Error('Credenciales inválidas.')
    }

    // No conservar la sesión anterior si se inicia
    // otro intento de autenticación.
    sesiones.delete(id)

    try {
      const usuario = await iniciarSesion({
        username: datos.username,
        password: datos.password
      })

      const roles = usuario.roles as RolUsuario[]

      const sesion: SesionActiva = {
        id: usuario.id,
        nombre: usuario.nombre,
        username: usuario.username,
        roles,
        rolActivo: rolInicial(roles)
      }

      sesiones.set(id, sesion)
      limpiarIntentos(id)

      return sesion
    } catch {
      registrarFallo(id)
      throw new Error('Usuario o contraseña incorrectos.')
    }
  })

  // CONSULTAR SESIÓN
  ipcMain.handle('auth:session', (event) => {
    return obtenerSesion(event.sender.id)
  })

  // CERRAR SESIÓN
  ipcMain.handle('auth:logout', (event) => {
    limpiarSesion(event.sender.id)
    return { ok: true }
  })

  // CAMBIAR PERFIL ACTIVO
  ipcMain.handle('auth:change-role', async (event, datos) => {
    const id = event.sender.id
    const sesion = obtenerSesion(id)

    if (!sesion) {
      throw new Error(
        'La sesión ha expirado. Inicia sesión nuevamente.'
      )
    }

    if (
      !datos ||
      (datos.rol !== 'ADMINISTRADOR' &&
        datos.rol !== 'CAJERO')
    ) {
      throw new Error('Perfil solicitado no válido.')
    }

    const nuevoRol = datos.rol as RolUsuario

    if (!sesion.roles.includes(nuevoRol)) {
      throw new Error(
        'Tu cuenta no tiene asignado este perfil.'
      )
    }

    if (sesion.rolActivo === nuevoRol) {
      return sesion
    }

    // Para elevar de Cajero a Administrador
    // siempre se verifica la contraseña.
    if (nuevoRol === 'ADMINISTRADOR') {
      comprobarBloqueo(id)

      if (
        typeof datos.password !== 'string' ||
        datos.password.length === 0
      ) {
        throw new Error('Introduce tu contraseña.')
      }

      try {
        const verificado = await iniciarSesion({
          username: sesion.username,
          password: datos.password
        })

        if (
          verificado.id !== sesion.id ||
          !verificado.roles.includes('ADMINISTRADOR')
        ) {
          throw new Error('Verificación incorrecta.')
        }

        limpiarIntentos(id)
      } catch {
        registrarFallo(id)
        throw new Error(
          'No se pudo verificar la contraseña.'
        )
      }
    }

    // Comprobar la sesión nuevamente después
    // de la operación asíncrona.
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
        vigente.id,
        'CAMBIAR_PERFIL',
        'usuarios',
        vigente.id,
        JSON.stringify({
          rolActivo: vigente.rolActivo
        }),
        JSON.stringify({
          rolActivo: nuevoRol
        }),
        new Date().toISOString()
      )

      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }

    const sesionActualizada: SesionActiva = {
      ...vigente,
      rolActivo: nuevoRol
    }

    sesiones.set(id, sesionActualizada)

    return sesionActualizada
  })
}
