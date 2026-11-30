export interface FiltrosAuditoria {
  desde: string
  hasta: string
  usuarioId: number | null
  accion: string
  pagina: number
  limite: number
}

export interface RegistroAuditoria {
  id: number
  fecha: string
  accion: string
  entidad: string
  entidadId: number | null

  usuarioId: number
  usuarioNombre: string
  usuarioUsername: string

  autorizacionId: number | null
  autorizadorNombre: string | null
  autorizadorUsername: string | null
  operacionAutorizada: string | null
  motivoAutorizacion: string | null
  fechaAutorizacion: string | null

  datosAnteriores: unknown
  datosNuevos: unknown
}

export interface UsuarioFiltroAuditoria {
  id: number
  nombre: string
  username: string
}

export interface OpcionesAuditoria {
  usuarios: UsuarioFiltroAuditoria[]
  acciones: string[]
}

export interface PaginaAuditoria {
  registros: RegistroAuditoria[]
  total: number
  pagina: number
  limite: number
  totalPaginas: number
}

export interface AutorizacionHistorica {
  id: number
  fecha: string
  operacion: string
  motivo: string | null
  solicitante: string
  solicitanteUsername: string
  autorizador: string
  autorizadorUsername: string
  registrosVinculados: number
}

export interface PaginaAutorizaciones {
  registros: AutorizacionHistorica[]
  total: number
  pagina: number
  limite: number
  totalPaginas: number
}
