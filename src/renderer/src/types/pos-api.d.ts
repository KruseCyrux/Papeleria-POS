
import type { ElectronAPI } from '@electron-toolkit/preload'

import type {
  UsuarioSesion,
  CambiarRolInput
} from './session'

import type {
  GuardarProductoInput,
  ProductoCatalogo
} from './catalogo'

import type {
  ProductoInventario,
  MovimientoInventario,
  AjustarInventarioInput,
  ResultadoAjusteInventario
} from './inventario'

type RolUsuario = 'ADMINISTRADOR' | 'CAJERO'

interface AutorizadorInput {
  username: string
  password: string
}

interface UsuarioListado {
  id: number
  nombre: string
  correo: string
  username: string
  activo: boolean
  creadoEn: string
  roles: RolUsuario[]
}

interface CrearUsuarioInput {
  nombre: string
  correo: string
  username: string
  password: string
  roles: RolUsuario[]
  autorizador?: AutorizadorInput
}

interface ActualizarRolesUsuarioInput {
  usuarioId: number
  roles: RolUsuario[]
  autorizador?: AutorizadorInput
}

interface CambiarEstadoUsuarioInput {
  usuarioId: number
  activo: boolean
  autorizador?: AutorizadorInput
}

interface PosAPI {
  obtenerInformacion(): Promise<{
    name: string
    version: string
    platform: string
  }>

  estadoBaseDatos(): Promise<unknown>

  requiereConfiguracionInicial(): Promise<boolean>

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

  cerrarSesion(): Promise<{ ok: boolean }>

  cambiarRol(
    datos: CambiarRolInput
  ): Promise<UsuarioSesion>

  listarUsuarios(): Promise<UsuarioListado[]>

  crearUsuario(
    datos: CrearUsuarioInput
  ): Promise<{ id: number }>

  actualizarRolesUsuario(
    datos: ActualizarRolesUsuarioInput
  ): Promise<{ ok: boolean }>

  cambiarEstadoUsuario(
    datos: CambiarEstadoUsuarioInput
  ): Promise<{ ok: boolean }>

  listarCatalogo(): Promise<ProductoCatalogo[]>

  guardarCatalogo(
    datos: GuardarProductoInput
  ): Promise<{ id: number }>

  cambiarEstadoCatalogo(datos: {
    productoId: number
    activo: boolean
  }): Promise<{
    ok: boolean
    activo: boolean
  }>

  eliminarCatalogo(datos: {
    productoId: number
    codigoConfirmacion: string
    autorizador: AutorizadorInput
  }): Promise<{ ok: boolean }>

  listarInventario(): Promise<ProductoInventario[]>

  listarMovimientosInventario(
    productoId?: number
  ): Promise<MovimientoInventario[]>

  ajustarInventario(
    datos: AjustarInventarioInput
  ): Promise<ResultadoAjusteInventario>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: Record<string, never>
    posAPI: PosAPI
  }
}

export {}
