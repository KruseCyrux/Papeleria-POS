
import type { ElectronAPI } from '@electron-toolkit/preload'
import type { UsuarioSesion } from './session'
import type {
  GuardarProductoInput,
  ProductoCatalogo
} from './catalogo'

export {}

declare global {
  interface Window {
    electron: ElectronAPI
    api: Record<string, never>
    posAPI: PosAPI
  }

  interface PosAPI {
    obtenerInformacion(): Promise<unknown>

    estadoBaseDatos(): Promise<{
      ok: boolean
      version: number
      tablas: number
    }>

    requiereConfiguracionInicial(): Promise<{
      requiereConfiguracion: boolean
    }>

    listarCatalogo(): Promise<ProductoCatalogo[]>

    guardarCatalogo(
      datos: GuardarProductoInput
    ): Promise<{ id: number }>

    crearPrimerAdministrador(datos: {
      nombre: string
      correo: string
      username: string
      password: string
    }): Promise<{
      id: number
      username: string
    }>

    iniciarSesion(datos: {
      username: string
      password: string
    }): Promise<UsuarioSesion>

    obtenerSesion(): Promise<UsuarioSesion | null>

    cerrarSesion(): Promise<{
      ok: boolean
    }>

    cambiarRol(datos: {
      rol: 'ADMINISTRADOR' | 'CAJERO'
      password?: string
    }): Promise<UsuarioSesion>


  listarUsuarios(): Promise<Array<{
    id: number
    nombre: string
    correo: string
    username: string
    activo: boolean
    creadoEn: string
    roles: Array<'ADMINISTRADOR' | 'CAJERO'> 
  }>>

  crearUsuario(datos: {
    nombre: string
    correo: string
    username: string
    password: string
    roles: Array<'ADMINISTRADOR' | 'CAJERO'>
    autorizador?: {
    username: string
    password: string
  }
}): Promise<{ id: number }>

actualizarRolesUsuario(datos: {
  usuarioId: number
  roles: Array<'ADMINISTRADOR' | 'CAJERO'>
  autorizador?: {
    username: string
    password: string
  }
}): Promise<{ ok: boolean }>

cambiarEstadoUsuario(datos: {
  usuarioId: number
  activo: boolean
  autorizador?: {
    username: string
    password: string
  }
}): Promise<{ ok: boolean }>

  }
}
