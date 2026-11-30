import {
  exigirSesionActiva,
  type ContextoSeguridad
} from './permisos.service'

import {
  verificarCredencialesAdministrador
} from '../auth/auth.service'

export type OperacionRestringida =
  | 'CANCELAR_VENTA'
  | 'REGISTRAR_DEVOLUCION'
  | 'AJUSTAR_INVENTARIO'
  | 'CAMBIAR_PRECIO'
  | 'AUTORIZAR_CIERRE'

export interface CredencialesAutorizador {
  username: string
  password: string
}

export interface AutorizadorVerificado {
  id: number
  username: string
  rolActivo: 'ADMINISTRADOR'
}

export interface SolicitudAutorizacion {
  operacion: OperacionRestringida
  motivo: string
  credenciales: CredencialesAutorizador
}

export interface ContextoAutorizado {
  solicitante: ContextoSeguridad
  autorizador: AutorizadorVerificado
  operacion: OperacionRestringida
  motivo: string
}

export type VerificadorAdministrador = (
  username: string,
  password: string
) => Promise<AutorizadorVerificado | null>

export type RegistrarOperacionAutorizada<T> = (
  contexto: ContextoAutorizado
) => T

/**
 * Ejecuta una autorización sin entregar
 * privilegios administrativos al frontend.
 *
 * La función ejecutar debe realizar la operación
 * y escribir la auditoría/autorización dentro de
 * una misma transacción del módulo de negocio.
 */
export async function autorizarYEjecutar<T>(
  webContentsId: number,
  solicitud: SolicitudAutorizacion,
  verificarAdministrador: VerificadorAdministrador,
  ejecutar: RegistrarOperacionAutorizada<T>
): Promise<T> {
  const solicitante = exigirSesionActiva(
    webContentsId
  )

  if (
    !solicitud ||
    ![
      'CANCELAR_VENTA',
      'REGISTRAR_DEVOLUCION',
      'AJUSTAR_INVENTARIO',
      'CAMBIAR_PRECIO',
      'AUTORIZAR_CIERRE'
    ].includes(solicitud.operacion)
  ) {
    throw new Error(
      'La operación restringida no es válida.'
    )
  }

  const motivo = solicitud.motivo?.trim()

  if (
    typeof motivo !== 'string' ||
    motivo.length < 5 ||
    motivo.length > 500
  ) {
    throw new Error(
      'Escribe un motivo de entre 5 y 500 caracteres.'
    )
  }

  const username =
    solicitud.credenciales?.username?.trim()

  const password =
    solicitud.credenciales?.password

  if (
    typeof username !== 'string' ||
    !username ||
    username.length > 100 ||
    typeof password !== 'string' ||
    !password ||
    password.length > 1024
  ) {
    throw new Error(
      'Las credenciales del Administrador son inválidas.'
    )
  }

  const autorizador = await verificarAdministrador(
    username,
    password
  )

  if (!autorizador) {
    throw new Error(
      'No se pudo verificar la autorización administrativa.'
    )
  }

  // La verificación anterior no modifica el rol
  // del usuario que inició la operación.
  //
  // Ejecutar debe comprobar nuevamente los
  // invariantes del negocio y registrar toda
  // la evidencia en una transacción.
  return ejecutar({
    solicitante,
    autorizador,
    operacion: solicitud.operacion,
    motivo
  })
}
