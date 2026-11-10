
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// ==========================================
// API ORIGINAL DE ELECTRON
// ==========================================

const api = {}

// ==========================================
// TIPOS DE RESPUESTAS
// ==========================================

interface InformacionAplicacion {
  nombre: string
  version: string
  plataforma: string
}

interface EstadoBaseDatos {
  ok: boolean
  version: number
  tablas: number
}

interface EstadoConfiguracionInicial {
  requiereConfiguracion: boolean
}

interface DatosPrimerAdministrador {
  nombre: string
  correo: string
  username: string
  password: string
}

interface PrimerAdministradorCreado {
  id: number
  username: string
}

interface CredencialesLogin {
  username: string
  password: string
}

// ==========================================
// API PERSONALIZADA DEL PUNTO DE VENTA
// ==========================================

const posAPI = {
  // ========================================
  // INFORMACIÓN DE LA APLICACIÓN
  // ========================================

  obtenerInformacion: (): Promise<InformacionAplicacion> => {
    return ipcRenderer.invoke('app:get-info')
  },

  // ========================================
  // BASE DE DATOS SQLITE
  // ========================================

  estadoBaseDatos: (): Promise<EstadoBaseDatos> => {
    return ipcRenderer.invoke('db:status')
  },

  // ========================================
  // CONFIGURACIÓN INICIAL
  // ========================================

  requiereConfiguracionInicial:
    (): Promise<EstadoConfiguracionInicial> => {
      return ipcRenderer.invoke('auth:setup-status')
    },

  crearPrimerAdministrador:
    (datos: DatosPrimerAdministrador): Promise<PrimerAdministradorCreado> => {
      return ipcRenderer.invoke('auth:create-first-admin', datos)
    },

  // ========================================
  // AUTENTICACIÓN
  // ========================================

  iniciarSesion: (datos: CredencialesLogin): Promise<unknown> => {
    return ipcRenderer.invoke('auth:login', datos)
  },

  obtenerSesion: (): Promise<unknown> => {
    return ipcRenderer.invoke('auth:session')
  },

  cerrarSesion: (): Promise<unknown> => {
    return ipcRenderer.invoke('auth:logout')
  }
}

// ==========================================
// EXPONER APIS AL FRONTEND VUE
// ==========================================

if (process.contextIsolated) {
  try {
    // API original de electron-toolkit
    contextBridge.exposeInMainWorld('electron', electronAPI)

    // API original de la plantilla
    contextBridge.exposeInMainWorld('api', api)

    // API personalizada del Punto de Venta
    contextBridge.exposeInMainWorld('posAPI', posAPI)
  } catch (error) {
    console.error(
      'Error al exponer las APIs de Electron:',
      error
    )
  }
} else {
  // @ts-ignore (definido en los archivos .d.ts)
  window.electron = electronAPI

  // @ts-ignore (definido en los archivos .d.ts)
  window.api = api

  // @ts-ignore (definido en los archivos .d.ts)
  window.posAPI = posAPI
}
