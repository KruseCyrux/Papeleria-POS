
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
    console.error('Error al exponer las APIs de Electron:', error)
  }
} else {
  // Compatibilidad con la plantilla
  // @ts-ignore (definido en los archivos .d.ts)
  window.electron = electronAPI

  // @ts-ignore (definido en los archivos .d.ts)
  window.api = api

  // @ts-ignore (definido en los archivos .d.ts)
  window.posAPI = posAPI
}
