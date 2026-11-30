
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

import type {
  Proveedor,
  GuardarProveedorInput,
  ProductoCompra,
  Compra,
  CrearCompraInput,
  ResultadoRecepcionCompra
} from './compras'

import type {
  PresentacionVenta,
  ConfirmarVentaInput,
  ResultadoVenta,
  SesionCaja,
  ResultadoCierreCaja,
  ResumenVenta
} from './ventas-caja'

import type {
  VentaCancelable,
  CancelarVentaInput,
  ResultadoCancelacion
} from './cancelaciones'

import type {
  VentaParaDevolucion,
  RegistrarDevolucionInput,
  ResultadoDevolucion
} from './devoluciones'

import type {
  PeriodoFinanciero,
  ReporteFinancieroCompleto
} from './reportes-financieros'

import type {
  TicketVenta,
  VentaParaTicket
} from './tickets'

import type {
  PeriodoOperativo,
  ReporteOperativo
} from './reportes-operativos'

import type {
  FiltrosAuditoria,
  OpcionesAuditoria,
  PaginaAuditoria,
  PaginaAutorizaciones
} from './auditoria'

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

   cambiarMiPassword(datos: {
    actual: string
    nueva: string
    confirmacion: string
  }): Promise<{ ok: true }>

  restablecerPassword(datos: {
    username: string
    adminUsername: string
    adminPassword: string
    nueva: string
    confirmacion: string
  }): Promise<{ ok: true }>

  listarVentasCancelables(): Promise<VentaCancelable[]>

  cancelarVenta(
    datos: CancelarVentaInput
  ): Promise<ResultadoCancelacion>
  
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

  listarProveedores(): Promise<Proveedor[]>

  guardarProveedor(
    datos: GuardarProveedorInput
  ): Promise<{ id: number }>

  listarProductosCompra(): Promise<ProductoCompra[]>

  listarCompras(): Promise<Compra[]>

  crearCompra(
    datos: CrearCompraInput
  ): Promise<{
    id: number
    folio: string
  }>

  recibirCompra(
    compraId: number
  ): Promise<ResultadoRecepcionCompra>

  anularBorradorCompra(
    compraId: number
  ): Promise<{ ok: true }>

  obtenerCajaActual(): Promise<SesionCaja | null>

  abrirCaja(
    fondoInicialCentavos: number
  ): Promise<{ id: number }>

cerrarCaja(
  efectivoContadoCentavos: number
): Promise<ResultadoCierreCaja>

listarPresentacionesVenta(): Promise<PresentacionVenta[]>

confirmarVenta(
  datos: ConfirmarVentaInput
): Promise<ResultadoVenta>

listarVentasRecientes(): Promise<ResumenVenta[]>

listarVentasParaDevolucion(): Promise<VentaParaDevolucion[]>

registrarDevolucion(
  datos: RegistrarDevolucionInput
): Promise<ResultadoDevolucion>

obtenerReporteFinanciero(
  periodo: PeriodoFinanciero
): Promise<ReporteFinancieroCompleto>

listarVentasParaTicket(): Promise<VentaParaTicket[]>

obtenerTicketVenta(
  ventaId: number
): Promise<TicketVenta>

obtenerReporteOperativo(
  periodo: PeriodoOperativo
): Promise<ReporteOperativo>

obtenerOpcionesAuditoria(): Promise<OpcionesAuditoria>

listarAuditoria(
  filtros: FiltrosAuditoria
): Promise<PaginaAuditoria>

listarAutorizaciones(
  filtros: FiltrosAuditoria
): Promise<PaginaAutorizaciones>
}

declare global {
  interface Window {
    electron: ElectronAPI
    api: Record<string, never>
    posAPI: PosAPI
  }
}

export {}
