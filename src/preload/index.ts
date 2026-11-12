
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// ==========================================
// API GENERAL
// ==========================================

const api = {}

// ==========================================
// API DEL PUNTO DE VENTA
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

  // ========================================
  // CAMBIO DE PERFIL
  // ========================================

  cambiarRol: (datos: {
    rol: 'ADMINISTRADOR' | 'CAJERO'
    password?: string
  }) =>
    ipcRenderer.invoke('auth:change-role', datos),

  // ========================================
  // GESTIÓN DE USUARIOS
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
    ipcRenderer.invoke('users:set-active', datos)
}

// ==========================================
// EXPONER API A VUE
// ==========================================

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
    contextBridge.exposeInMainWorld('posAPI', posAPI)
  } catch (error) {
    console.error('Error al registrar Preload:', error)
  }
} else {
  Object.assign(window, {
    electron: electronAPI,
    api,
    posAPI
  })
}
