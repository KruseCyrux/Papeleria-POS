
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

// ==========================================
// ETAPA 26 — CONTROL DE CAJA
// ==========================================

import type {
  JornadaCaja,
  MovimientoCaja,
  PeriodoCaja,
  ReporteCaja,
  TipoMovimientoManual
} from './caja-control'

// ==========================================
// VERSIÓN 2.0 — CLIENTES
// ==========================================

import type {
  ClientesAPI
} from './clientes'

// ==========================================
// ETAPA 31 — FACTURAS SIMPLES
// ==========================================

import type {
  FacturasSimplesAPI
} from './facturas-simples'

// ==========================================
// TIPOS GENERALES
// ==========================================

type RolUsuario = 'ADMINISTRADOR' | 'CAJERO'

// ==========================================
// INFORMACIÓN DE LA APLICACIÓN
// ==========================================

export interface InformacionAplicacion {
  name: string
  version: string
  platform: string
}

// ==========================================
// AUTORIZACIÓN ADMINISTRATIVA
// ==========================================

interface AutorizadorInput {
  username: string
  password: string
}

// ==========================================
// USUARIOS
// ==========================================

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

// ==========================================
// MOVIMIENTOS MANUALES DE CAJA
// ==========================================

interface RegistrarMovimientoCajaInput {
  tipo: TipoMovimientoManual
  importeCentavos: number
  motivo: string
}

// ==========================================
// API PÚBLICA DEL PRELOAD
// ==========================================

interface PosAPI {

  // ========================================
  // INFORMACIÓN GENERAL
  // ========================================

  obtenerInformacion(): Promise<InformacionAplicacion>

  estadoBaseDatos(): Promise<unknown>

  // ========================================
  // CONFIGURACIÓN INICIAL
  // ========================================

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

  // ========================================
  // CONTRASEÑAS
  // ========================================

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

  // ========================================
  // SESIONES
  // ========================================

  iniciarSesion(datos: {
    username: string
    password: string
  }): Promise<UsuarioSesion>

  obtenerSesion(): Promise<UsuarioSesion | null>

  cerrarSesion(): Promise<{ ok: boolean }>

  cambiarRol(
    datos: CambiarRolInput
  ): Promise<UsuarioSesion>

  // ========================================
  // GESTIÓN DE USUARIOS
  // ========================================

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

  // ========================================
  // CATÁLOGO DE PRODUCTOS
  // ========================================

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

  // ========================================
  // INVENTARIO
  // ========================================

  listarInventario(): Promise<ProductoInventario[]>

  listarMovimientosInventario(
    productoId?: number
  ): Promise<MovimientoInventario[]>

  ajustarInventario(
    datos: AjustarInventarioInput
  ): Promise<ResultadoAjusteInventario>

  // ========================================
  // PROVEEDORES
  // ========================================

  listarProveedores(): Promise<Proveedor[]>

  guardarProveedor(
    datos: GuardarProveedorInput
  ): Promise<{ id: number }>

  // ========================================
  // COMPRAS
  // ========================================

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

  // ========================================
  // CAJA — APERTURA Y CIERRE
  // ========================================

  obtenerCajaActual(): Promise<SesionCaja | null>

  abrirCaja(
    fondoInicialCentavos: number
  ): Promise<{ id: number }>

  cerrarCaja(
    efectivoContadoCentavos: number
  ): Promise<ResultadoCierreCaja>

  // ========================================
  // CONTROL FINANCIERO DE CAJA
  // ETAPA 26
  // ========================================

  reporteControlCaja(
    periodo: PeriodoCaja
  ): Promise<ReporteCaja>

  jornadasControlCaja(
    periodo: PeriodoCaja
  ): Promise<JornadaCaja[]>

  movimientosControlCaja(
    periodo: PeriodoCaja
  ): Promise<MovimientoCaja[]>

  registrarMovimientoCaja(
    datos: RegistrarMovimientoCajaInput
  ): Promise<{ ok: true }>

  // ========================================
  // VENTAS
  // ========================================

  listarPresentacionesVenta(): Promise<PresentacionVenta[]>

  confirmarVenta(
    datos: ConfirmarVentaInput
  ): Promise<ResultadoVenta>

  listarVentasRecientes(): Promise<ResumenVenta[]>

  // ========================================
  // CANCELACIONES
  // ========================================

  listarVentasCancelables(): Promise<VentaCancelable[]>

  cancelarVenta(
    datos: CancelarVentaInput
  ): Promise<ResultadoCancelacion>

  // ========================================
  // DEVOLUCIONES
  // ========================================

  listarVentasParaDevolucion(): Promise<VentaParaDevolucion[]>

  registrarDevolucion(
    datos: RegistrarDevolucionInput
  ): Promise<ResultadoDevolucion>

  // ========================================
  // REPORTES FINANCIEROS
  // ========================================

  obtenerReporteFinanciero(
    periodo: PeriodoFinanciero
  ): Promise<ReporteFinancieroCompleto>

  // ========================================
  // TICKETS
  // ========================================

  listarVentasParaTicket(): Promise<VentaParaTicket[]>

  obtenerTicketVenta(
    ventaId: number
  ): Promise<TicketVenta>

  // ========================================
  // REPORTES OPERATIVOS
  // ========================================

  obtenerReporteOperativo(
    periodo: PeriodoOperativo
  ): Promise<ReporteOperativo>

  // ========================================
  // AUDITORÍA
  // ========================================

  obtenerOpcionesAuditoria(): Promise<OpcionesAuditoria>

  listarAuditoria(
    filtros: FiltrosAuditoria
  ): Promise<PaginaAuditoria>

  listarAutorizaciones(
    filtros: FiltrosAuditoria
  ): Promise<PaginaAutorizaciones>

  // ========================================
  // RESPALDOS SQLITE
  // ========================================

  crearRespaldo(): Promise<
    | {
        cancelado: true
      }
    | {
        cancelado: false
        archivo: string
        bytes: number
      }
  >

  // ========================================
  // CLIENTES — VERSIÓN 2.0
  // ========================================

  listarClientes: ClientesAPI['listarClientes']

  obtenerCliente: ClientesAPI['obtenerCliente']

  guardarCliente: ClientesAPI['guardarCliente']

  cambiarEstadoCliente: ClientesAPI['cambiarEstadoCliente']

  // ========================================
  // FACTURAS SIMPLES — ETAPA 31
  // ========================================

  listarVentasFacturables:
    FacturasSimplesAPI['listarVentasFacturables']

  listarFacturasSimples:
    FacturasSimplesAPI['listarFacturasSimples']

  obtenerFacturaSimple:
    FacturasSimplesAPI['obtenerFacturaSimple']

  emitirFacturaSimple:
    FacturasSimplesAPI['emitirFacturaSimple']

  anularFacturaSimple:
    FacturasSimplesAPI['anularFacturaSimple']
}

// ==========================================
// DECLARACIONES GLOBALES
// ==========================================

declare global {
  interface Window {
    electron: ElectronAPI
    api: Record<string, never>
    posAPI: PosAPI
  }
}

export {}
