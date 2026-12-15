
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {}

// ==========================================
// API PRINCIPAL DEL PUNTO DE VENTA
// ==========================================

const posAPI = {

  // ========================================
  // INFORMACIÓN GENERAL
  // ========================================

  obtenerInformacion: () =>
    ipcRenderer.invoke('app:get-info'),

  estadoBaseDatos: () =>
    ipcRenderer.invoke('db:status'),

  // ========================================
  // CONFIGURACIÓN INICIAL
  // ========================================

  requiereConfiguracionInicial: () =>
    ipcRenderer.invoke('auth:setup-status'),

  crearPrimerAdministrador: (datos: {
    nombre: string
    correo: string
    username: string
    password: string
  }) =>
    ipcRenderer.invoke(
      'auth:create-first-admin',
      datos
    ),

  // ========================================
  // AUTENTICACIÓN Y SESIONES
  // ========================================

  iniciarSesion: (datos: {
    username: string
    password: string
  }) =>
    ipcRenderer.invoke(
      'auth:login',
      datos
    ),

  obtenerSesion: () =>
    ipcRenderer.invoke('auth:session'),

  cerrarSesion: () =>
    ipcRenderer.invoke('auth:logout'),

  cambiarRol: (datos: {
    rol: 'ADMINISTRADOR' | 'CAJERO'
    password?: string
  }) =>
    ipcRenderer.invoke(
      'auth:change-role',
      datos
    ),

  // ========================================
  // USUARIOS Y PERMISOS
  // ========================================

  listarUsuarios: () =>
    ipcRenderer.invoke('users:list'),

  crearUsuario: (datos: {
    nombre: string
    correo: string
    username: string
    password: string
    roles: Array<'ADMINISTRADOR' | 'CAJERO'>
    autorizador?: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke(
      'users:create',
      datos
    ),

  actualizarRolesUsuario: (datos: {
    usuarioId: number
    roles: Array<'ADMINISTRADOR' | 'CAJERO'>
    autorizador?: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke(
      'users:update-roles',
      datos
    ),

  cambiarEstadoUsuario: (datos: {
    usuarioId: number
    activo: boolean
    autorizador?: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke(
      'users:set-active',
      datos
    ),

  // ========================================
  // PRODUCTOS Y SERVICIOS
  // ========================================

  listarCatalogo: () =>
    ipcRenderer.invoke('catalog:list'),

  guardarCatalogo: (datos: {
    id?: number
    codigo: string
    nombre: string
    descripcion: string
    categoria: string
    tipo: 'PRODUCTO' | 'SERVICIO'
    unidadBase: string
    stockInicial: number
    stockMinimo: number
    costoMicro: number
    activo: boolean
    presentaciones: Array<{
      id?: number
      nombre: string
      unidadesBase: number
      precioCentavos: number
      codigoBarras: string
      activo: boolean
    }>
    materiales: Array<{
      materialId: number
      cantidadBase: number
    }>
  }) =>
    ipcRenderer.invoke(
      'catalog:save',
      datos
    ),

  cambiarEstadoCatalogo: (datos: {
    productoId: number
    activo: boolean
  }) =>
    ipcRenderer.invoke(
      'catalog:set-active',
      datos
    ),

  eliminarCatalogo: (datos: {
    productoId: number
    codigoConfirmacion: string
    autorizador: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke(
      'catalog:delete',
      datos
    ),

  // ========================================
  // CLIENTES — VERSIÓN 2.0
  // ========================================

  listarClientes: (
    busqueda = '',
    incluirInactivos = false
  ) =>
    ipcRenderer.invoke(
      'clients:list',
      busqueda,
      incluirInactivos
    ),

  obtenerCliente: (clienteId: number) =>
    ipcRenderer.invoke(
      'clients:get',
      clienteId
    ),

  guardarCliente: (datos: {
    id?: number
    nombre: string
    telefono: string
    correo: string
    direccion: string
    rfc: string
    observaciones: string
  }) =>
    ipcRenderer.invoke(
      'clients:save',
      datos
    ),

  cambiarEstadoCliente: (datos: {
    clienteId: number
    activo: boolean
  }) =>
    ipcRenderer.invoke(
      'clients:set-active',
      datos
    ),

  // ========================================
  // INVENTARIO Y MOVIMIENTOS
  // ========================================

  listarInventario: () =>
    ipcRenderer.invoke('inventory:list'),

  listarMovimientosInventario: (
    productoId?: number
  ) =>
    ipcRenderer.invoke(
      'inventory:movements',
      productoId
    ),

  ajustarInventario: (datos: {
    productoId: number
    tipo: 'AJUSTE_ENTRADA' | 'AJUSTE_SALIDA'
    cantidad: number
    motivo: string
    autorizador: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke(
      'inventory:adjust',
      datos
    ),

  // ========================================
  // PROVEEDORES Y COMPRAS
  // ========================================

  listarProveedores: () =>
    ipcRenderer.invoke('suppliers:list'),

  guardarProveedor: (datos: {
    id?: number
    nombre: string
    telefono: string
    correo: string
    direccion: string
    activo: boolean
  }) =>
    ipcRenderer.invoke(
      'suppliers:save',
      datos
    ),

  listarProductosCompra: () =>
    ipcRenderer.invoke('purchases:products'),

  listarCompras: () =>
    ipcRenderer.invoke('purchases:list'),

  crearCompra: (datos: {
    proveedorId: number
    fechaCompra: string
    detalles: Array<{
      productoId: number
      cantidadBase: number
      costoTotalCentavos: number
    }>
  }) =>
    ipcRenderer.invoke(
      'purchases:create',
      datos
    ),

  recibirCompra: (compraId: number) =>
    ipcRenderer.invoke(
      'purchases:receive',
      compraId
    ),

  anularBorradorCompra: (
    compraId: number
  ) =>
    ipcRenderer.invoke(
      'purchases:void-draft',
      compraId
    ),

  // ========================================
  // VENTAS Y CAJA
  // ========================================

  obtenerCajaActual: () =>
    ipcRenderer.invoke('cash:current'),

  abrirCaja: (
    fondoInicialCentavos: number
  ) =>
    ipcRenderer.invoke(
      'cash:open',
      fondoInicialCentavos
    ),

  cerrarCaja: (
    efectivoContadoCentavos: number
  ) =>
    ipcRenderer.invoke(
      'cash:close',
      efectivoContadoCentavos
    ),

  listarPresentacionesVenta: () =>
    ipcRenderer.invoke('sales:catalog'),

  // ========================================
  // ETAPA 30 — VENTA CON CLIENTE OPCIONAL
  // ========================================

  confirmarVenta: (datos: {
    detalles: Array<{
      presentacionId: number
      cantidad: number
    }>
    metodo:
      | 'EFECTIVO'
      | 'TARJETA'
      | 'TRANSFERENCIA'
    recibidoCentavos?: number

    // null o undefined: Público en general
    clienteId?: number | null
  }) =>
    ipcRenderer.invoke(
      'sales:confirm',
      datos
    ),

  listarVentasRecientes: () =>
    ipcRenderer.invoke('sales:recent'),

  // ========================================
  // CONTROL DE CAJA Y REPORTES
  // ========================================

  registrarMovimientoCaja: (datos: {
    tipo: 'APORTACION' | 'RETIRO'
    importeCentavos: number
    motivo: string
  }) =>
    ipcRenderer.invoke(
      'cash-control:movement',
      datos
    ),

  jornadasControlCaja: (periodo: {
    desde: string
    hasta: string
  }) =>
    ipcRenderer.invoke(
      'cash-control:shifts',
      periodo
    ),

  movimientosControlCaja: (periodo: {
    desde: string
    hasta: string
  }) =>
    ipcRenderer.invoke(
      'cash-control:movements',
      periodo
    ),

  reporteControlCaja: (periodo: {
    desde: string
    hasta: string
  }) =>
    ipcRenderer.invoke(
      'cash-control:report',
      periodo
    ),

  // ========================================
  // CAMBIO Y RECUPERACIÓN DE CONTRASEÑA
  // ========================================

  cambiarMiPassword: (datos: {
    actual: string
    nueva: string
    confirmacion: string
  }) =>
    ipcRenderer.invoke(
      'auth:change-password',
      datos
    ),

  restablecerPassword: (datos: {
    username: string
    adminUsername: string
    adminPassword: string
    nueva: string
    confirmacion: string
  }) =>
    ipcRenderer.invoke(
      'auth:reset-password',
      datos
    ),

  // ========================================
  // CANCELACIÓN DE VENTAS
  // ========================================

  listarVentasCancelables: () =>
    ipcRenderer.invoke(
      'cancellations:list'
    ),

  cancelarVenta: (datos: {
    ventaId: number
    motivo: string
    articulosDevueltos: true
    autorizador: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke(
      'cancellations:confirm',
      datos
    ),

  // ========================================
  // DEVOLUCIONES PARCIALES
  // ========================================

  listarVentasParaDevolucion: () =>
    ipcRenderer.invoke('returns:list'),

  registrarDevolucion: (datos: {
    ventaId: number
    motivo: string
    detalles: Array<{
      ventaDetalleId: number
      cantidad: number
      reingresaInventario: boolean
    }>
    reembolsoExternoConfirmado: boolean
    autorizador: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke(
      'returns:create',
      datos
    ),

  // ========================================
  // REPORTES FINANCIEROS E HISTORIAL
  // ========================================

  obtenerReporteFinanciero: (periodo: {
    desde: string
    hasta: string
  }) =>
    ipcRenderer.invoke(
      'financial:report',
      periodo
    ),

  // ========================================
  // TICKETS Y COMPROBANTES
  // ========================================

  listarVentasParaTicket: () =>
    ipcRenderer.invoke('tickets:list'),

  obtenerTicketVenta: (
    ventaId: number
  ) =>
    ipcRenderer.invoke(
      'tickets:get',
      ventaId
    ),

  // ========================================
  // FACTURAS SIMPLES — ETAPA 31
  // ========================================

  listarVentasFacturables: () =>
    ipcRenderer.invoke(
      'simple-invoices:available-sales'
    ),

  listarFacturasSimples: () =>
    ipcRenderer.invoke(
      'simple-invoices:list'
    ),

  obtenerFacturaSimple: (
    facturaId: number
  ) =>
    ipcRenderer.invoke(
      'simple-invoices:get',
      facturaId
    ),

  emitirFacturaSimple: (datos: {
    ventaId: number
    emisor: {
      nombre: string
      rfc: string
      direccion: string
      telefono: string
    }
  }) =>
    ipcRenderer.invoke(
      'simple-invoices:issue',
      datos
    ),

  anularFacturaSimple: (datos: {
    facturaId: number
    motivo: string
  }) =>
    ipcRenderer.invoke(
      'simple-invoices:void',
      datos
    ),

  // ========================================
  // REPORTES OPERATIVOS
  // ========================================

  obtenerReporteOperativo: (periodo: {
    desde: string
    hasta: string
  }) =>
    ipcRenderer.invoke(
      'operational:report',
      periodo
    ),

  // ========================================
  // AUDITORÍA Y AUTORIZACIONES
  // ========================================

  obtenerOpcionesAuditoria: () =>
    ipcRenderer.invoke('audit:options'),

  listarAuditoria: (filtros: {
    desde: string
    hasta: string
    usuarioId: number | null
    accion: string
    pagina: number
    limite: number
  }) =>
    ipcRenderer.invoke(
      'audit:list',
      filtros
    ),

  listarAutorizaciones: (filtros: {
    desde: string
    hasta: string
    usuarioId: number | null
    accion: string
    pagina: number
    limite: number
  }) =>
    ipcRenderer.invoke(
      'audit:authorizations',
      filtros
    ),

  // ========================================
  // RESPALDOS Y RESTAURACIÓN DE DATOS
  // ========================================

  crearRespaldo: () =>
    ipcRenderer.invoke(
      'backup:create'
    )
}

// ==========================================
// EXPONER API AL RENDERER DE VUE
// ==========================================

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld(
      'electron',
      electronAPI
    )

    contextBridge.exposeInMainWorld(
      'api',
      api
    )

    contextBridge.exposeInMainWorld(
      'posAPI',
      posAPI
    )
  } catch (error) {
    console.error(
      'Error al registrar Preload:',
      error
    )
  }
} else {
  Object.assign(window, {
    electron: electronAPI,
    api,
    posAPI
  })
}
