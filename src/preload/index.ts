
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {}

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
    ipcRenderer.invoke('auth:create-first-admin', datos),

  // ========================================
  // AUTENTICACIÓN
  // ========================================

  iniciarSesion: (datos: {
    username: string
    password: string
  }) =>
    ipcRenderer.invoke('auth:login', datos),

  obtenerSesion: () =>
    ipcRenderer.invoke('auth:session'),

  cerrarSesion: () =>
    ipcRenderer.invoke('auth:logout'),

  cambiarRol: (datos: {
    rol: 'ADMINISTRADOR' | 'CAJERO'
    password?: string
  }) =>
    ipcRenderer.invoke('auth:change-role', datos),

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
    ipcRenderer.invoke('users:create', datos),

  actualizarRolesUsuario: (datos: {
    usuarioId: number
    roles: Array<'ADMINISTRADOR' | 'CAJERO'>
    autorizador?: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke('users:update-roles', datos),

  cambiarEstadoUsuario: (datos: {
    usuarioId: number
    activo: boolean
    autorizador?: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke('users:set-active', datos),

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
    ipcRenderer.invoke('catalog:save', datos),

  cambiarEstadoCatalogo: (datos: {
    productoId: number
    activo: boolean
  }) =>
    ipcRenderer.invoke('catalog:set-active', datos),

  eliminarCatalogo: (datos: {
    productoId: number
    codigoConfirmacion: string
    autorizador: {
      username: string
      password: string
    }
  }) =>
    ipcRenderer.invoke('catalog:delete', datos)
}

// ==========================================
// EXPONER API A VUE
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
