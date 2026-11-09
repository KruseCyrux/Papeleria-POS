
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

// ==========================================
// API PERSONALIZADA DEL PUNTO DE VENTA
// ==========================================

const posAPI = {
  // Obtener información de Electron
  obtenerInformacion: (): Promise<InformacionAplicacion> => {
    return ipcRenderer.invoke('app:get-info')
  },

  // Consultar el estado de SQLite
  estadoBaseDatos: (): Promise<EstadoBaseDatos> => {
    return ipcRenderer.invoke('db:status')
  },

  // Verificar si requiere configuración inicial
  requiereConfiguracionInicial: (): Promise<EstadoConfiguracionInicial> => {
    return ipcRenderer.invoke('auth:setup-status')
  },

  requiereConfiguracionInicial: (): Promise<{
    requiereConfiguracion: boolean
  }> => ipcRenderer.invoke('auth:setup-status'),

  crearPrimerAdministrador: (datos: {
    nombre: string
    correo: string
    username: string
    password: string
  }): Promise<{
    id: number
    username: string
  }> => ipcRenderer.invoke('auth:create-first-admin', datos)
}

// ==========================================
// EXPONER APIS AL FRONTEND VUE
// ==========================================

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)

    contextBridge.exposeInMainWorld('api', api)

    contextBridge.exposeInMainWorld('posAPI', posAPI)
  } catch (error) {
    console.error('Error al exponer las APIs de Electron:', error)
  }
} else {
  // @ts-ignore (definido en los archivos .d.ts)
  window.electron = electronAPI

  // @ts-ignore (definido en los archivos .d.ts)
  window.api = api

  // @ts-ignore (definido en los archivos .d.ts)
  window.posAPI = posAPI
}
