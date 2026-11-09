
import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

// Base de datos SQLite
import {
  initializeDatabase,
  getDatabaseStatus,
  closeDatabase
} from '../main/database'
import { obtenerEstadoConfiguracion } from './modules/auth/auth.service'

// ==========================================
// REGISTRO DE CANALES IPC
// ==========================================

function registerIpcHandlers(): void {
  // Información general de la aplicación
  ipcMain.handle('app:get-info', () => {
    return {
      nombre: 'Punto de Venta - Papelería',
      version: app.getVersion(),
      plataforma: process.platform
    }
  })

  // Consultar si se necesita crear el primer administrador
  ipcMain.handle('auth:setup-status', () => {
    return obtenerEstadoConfiguracion()
  })

  // Consultar estado de SQLite
  ipcMain.handle('db:status', () => {
    return getDatabaseStatus()
  })
}

// ==========================================
// CREACIÓN DE LA VENTANA PRINCIPAL
// ==========================================

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    minWidth: 800,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,

    ...(process.platform === 'linux' ? { icon } : {}),

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()

    // Abrir DevTools automáticamente en desarrollo
    //if (is.dev) {
      //mainWindow.webContents.openDevTools({
        //mode: 'detach'
      })
    //}
  //})

  // Control de apertura de enlaces externos
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // Desarrollo: Vite
  // Producción: archivos compilados
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// ==========================================
// INICIALIZACIÓN DE ELECTRON
// ==========================================

app.whenReady().then(() => {
  try {
    // 1. Inicializar SQLite
    initializeDatabase()

    // 2. Registrar canales IPC
    registerIpcHandlers()

    // 3. Configurar identificador de aplicación
    electronApp.setAppUserModelId('com.papeleria.pos')

    // 4. Configurar accesos directos
    app.on('browser-window-created', (_, window) => {
      optimizer.watchWindowShortcuts(window)
    })

    // 5. IPC de prueba de la plantilla
    ipcMain.on('ping', () => {
      console.log('pong')
    })

    // 6. Crear ventana principal
    createWindow()

    // 7. Reactivar aplicación en macOS
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow()
      }
    })

    console.log('Punto de Venta iniciado correctamente')
  } catch (error) {
    console.error('Error al inicializar el Punto de Venta:', error)

    // No abrir la aplicación si falla SQLite
    app.quit()
  }
})

// ==========================================
// CIERRE DE LA APLICACIÓN
// ==========================================

// Cerrar la conexión SQLite antes de salir
app.on('before-quit', () => {
  closeDatabase()
})

// Cerrar la aplicación cuando no haya ventanas
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
