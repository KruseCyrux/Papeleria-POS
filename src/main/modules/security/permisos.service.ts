import { obtenerSesion } from '../auth/session.service'

import {
  esRol,
  exigirPermiso,
  type Permiso,
  type Rol
} from '../../../shared/security/permisos'

export interface ContextoSeguridad {
  usuarioId: number
  rolActivo: Rol
  webContentsId: number
}

export function exigirSesionActiva(
  webContentsId: number
): ContextoSeguridad {
  if (
    !Number.isSafeInteger(webContentsId) ||
    webContentsId <= 0
  ) {
    throw new Error('Contexto de sesión inválido.')
  }

  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    !Number.isSafeInteger(sesion.id) ||
    sesion.id <= 0 ||
    !esRol(sesion.rolActivo)
  ) {
    throw new Error(
      'La sesión no está disponible. Inicia sesión nuevamente.'
    )
  }

  return {
    usuarioId: sesion.id,
    rolActivo: sesion.rolActivo,
    webContentsId
  }
}

export function exigirPermisoSesion(
  webContentsId: number,
  permiso: Permiso
): ContextoSeguridad {
  const contexto = exigirSesionActiva(webContentsId)

  exigirPermiso(
    contexto.rolActivo,
    permiso
  )

  return contexto
}

export function ejecutarConPermiso<T>(
  webContentsId: number,
  permiso: Permiso,
  operacion: (
    contexto: ContextoSeguridad
  ) => T
): T {
  const contexto = exigirPermisoSesion(
    webContentsId,
    permiso
  )

  return operacion(contexto)
}
