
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
  requiereConfiguracionInicial(): Promise<{
    requiereConfiguracion: boolean
}>

  requiereConfiguracionInicial(): Promise<{
    requiereConfiguracion: boolean
  }>

  crearPrimerAdministrador(datos: {
    nombre: string
    correo: string
    username: string
    password: string
  }): Promise<{
    id: number
    username: string
  }>
}

declare global {
  interface Window {
    posAPI: PosAPI
  }
}
