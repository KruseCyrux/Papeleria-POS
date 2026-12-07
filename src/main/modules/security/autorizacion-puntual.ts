
import {
  exigirSesionActiva,
  type ContextoSeguridad
} from './permisos.service'

// ==========================================
// TIPOS DE OPERACIONES RESTRINGIDAS
// ==========================================

export type OperacionRestringida =
  | 'CANCELAR_VENTA'
  | 'REGISTRAR_DEVOLUCION'
  | 'AJUSTAR_INVENTARIO'
  | 'CAMBIAR_PRECIO'
  | 'AUTORIZAR_CIERRE'

// ==========================================
// INTERFACES
// ==========================================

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

// ==========================================
// TIPOS DE FUNCIONES
// ==========================================

export type VerificadorAdministrador = (
  username: string,
  password: string
) => Promise<AutorizadorVerificado | null>

export type RegistrarOperacionAutorizada<T> = (
  contexto: ContextoAutorizado
) => T

// ==========================================
// AUTORIZACIÓN PUNTUAL
// ==========================================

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

  // ========================================
  // VERIFICAR SESIÓN DEL SOLICITANTE
  // ========================================

  const solicitante = exigirSesionActiva(
    webContentsId
  )

  // ========================================
  // VALIDAR OPERACIÓN RESTRINGIDA
  // ========================================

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

  // ========================================
  // VALIDAR MOTIVO
  // ========================================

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

  // ========================================
  // VALIDAR CREDENCIALES
  // ========================================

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

  // ========================================
  // VERIFICAR ADMINISTRADOR
  // ========================================

  const autorizador = await verificarAdministrador(
    username,
    password
  )

  if (!autorizador) {
    throw new Error(
      'No se pudo verificar la autorización administrativa.'
    )
  }

  // ========================================
  // EJECUTAR OPERACIÓN AUTORIZADA
  // ========================================

  // La verificación anterior no modifica
  // el rol del usuario solicitante.
  //
  // La operación ejecutada debe comprobar
  // nuevamente las condiciones del negocio
  // y registrar la evidencia correspondiente
  // dentro de una transacción.

  return ejecutar({
    solicitante,
    autorizador,
    operacion: solicitud.operacion,
    motivo
  })
}
