
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

const api = {}

const posAPI = {
  // Información general
  obtenerInformacion: () =>
    ipcRenderer.invoke('app:get-info'),

  estadoBaseDatos: () =>
    ipcRenderer.invoke('db:status'),

  // Configuración inicial
  requiereConfiguracionInicial: () =>
    ipcRenderer.invoke('auth:setup-status'),

  crearPrimerAdministrador: (datos: {
    nombre: string
    correo: string
    username: string
    password: string
  }) =>
    ipcRenderer.invoke('auth:create-first-admin', datos),

  // Autenticación
  iniciarSesion: (datos: {
    username: string
    password: string
  }) =>
    ipcRenderer.invoke('auth:login', datos),

  obtenerSesion: () =>
    ipcRenderer.invoke('auth:session'),

  cerrarSesion: () =>
    ipcRenderer.invoke('auth:logout'),

  // Cambio de perfil
  cambiarRol: (datos: {
    rol: 'ADMINISTRADOR' | 'CAJERO'
    password?: string
  }) =>
    ipcRenderer.invoke('auth:change-role', datos)
}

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
