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


  iniciarSesion(datos: {
    username: string
    password: string
  }): Promise<{
    id: number
    nombre: string
    username: string
    roles: Array<'ADMINISTRADOR' | 'CAJERO'>
  }>

  obtenerSesion(): Promise<{
    id: number
    nombre: string
    username: string
    roles: Array<'ADMINISTRADOR' | 'CAJERO'>
  } | null>

  cerrarSesion(): Promise<{ ok: boolean }>

declare global {
  interface Window {
    posAPI: PosAPI
  }
}
