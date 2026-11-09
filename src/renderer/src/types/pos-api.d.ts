
export interface InformacionAplicacion {
  nombre: string
  version: string
  plataforma: string
}

export interface EstadoBaseDatos {
  ok: boolean
  version: number
  tablas: number
}

export interface PosAPI {
  obtenerInformacion(): Promise<InformacionAplicacion>
  estadoBaseDatos(): Promise<EstadoBaseDatos>
}

declare global {
  interface Window {
    posAPI: PosAPI
  }
}
