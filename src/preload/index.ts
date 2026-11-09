
import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// API original de la plantilla
const api = {}

// API personalizada del Punto de Venta
const posAPI = {
  obtenerInformacion: (): Promise<{
    nombre: string
    version: string
    plataforma: string
  }> => ipcRenderer.invoke('app:get-info')
}

// Exponer APIs de forma segura al renderer
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
    contextBridge.exposeInMainWorld('posAPI', posAPI)
  } catch (error) {
    console.error('Error al exponer las APIs:', error)
  }
} else {
  // Compatibilidad con la configuración original
  // @ts-ignore (definido en los archivos .d.ts)
  window.electron = electronAPI

  // @ts-ignore (definido en los archivos .d.ts)
  window.api = api

  // @ts-ignore (definido en los archivos .d.ts)
  window.posAPI = posAPI
}
