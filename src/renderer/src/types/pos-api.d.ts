
import type { ElectronAPI } from '@electron-toolkit/preload'
import type { UsuarioSesion } from './session'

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
  }
}
