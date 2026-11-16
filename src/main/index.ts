import {
  app,
  shell,
  BrowserWindow,
  ipcMain
} from 'electron'

import { join } from 'node:path'

import {
  electronApp,
  optimizer,
  is
} from '@electron-toolkit/utils'

import icon from '../../resources/icon.png?asset'

import {
  initializeDatabase,
  getDatabaseStatus,
  closeDatabase
} from './database'

import {
  obtenerEstadoConfiguracion,
  crearPrimerAdministrador
} from './modules/auth/auth.service'

import {
  registrarIpcSesiones,
  limpiarSesion
} from './modules/auth/session.service'

import { registrarIpcUsuarios } from './modules/usuarios/usuarios.service'
import { registrarIpcProductos } from './modules/productos/productos.services'

// ==========================================
// REGISTRO DE CANALES IPC
// ==========================================

function registerIpcHandlers(): void {
  // Información de la aplicación
  ipcMain.handle('app:get-info', () => {
    return {
      name: app.getName(),
      version: app.getVersion(),
      platform: process.platform
    }
  })

  // Estado de SQLite
  ipcMain.handle('db:status', () => {
    return getDatabaseStatus()
  })

  // Verificar si se requiere el primer Administrador
  ipcMain.handle('auth:setup-status', () => {
    return obtenerEstadoConfiguracion()
  })

  // Crear el primer Administrador
  ipcMain.handle(
    'auth:create-first-admin',
    async (_event, datos) => {
      return await crearPrimerAdministrador(datos)
    }
  )

  // Login, logout, consulta de sesión y cambio de rol.
  // Todos estos canales viven en session.service.ts.
  registrarIpcSesiones()

  //Gestión de usuarios: creación, actualización, eliminación y consulta.
  registrarIpcUsuarios()

  // Productos y servicios
  registrarIpcProductos()
}

// ==========================================
// CREAR VENTANA PRINCIPAL
// ==========================================

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,

    minWidth: 1050,
    minHeight: 650,

    show: false,
    autoHideMenuBar: true,

    backgroundColor: '#f5f7fb',

    ...(process.platform === 'linux' ? { icon } : {}),

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),

      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // ========================================
  // MOSTRAR VENTANA
  // ========================================

  mainWindow.once('ready-to-show', () => {
    // Abrir maximizada para aprovechar
    // el espacio de la computadora.
    mainWindow.maximize()
    mainWindow.show()

    //if (is.dev) {
      //mainWindow.webContents.openDevTools({
        //mode: 'detach'
      //})
    //}
  })

  // ========================================
  // ENLACES EXTERNOS
  // ========================================

  mainWindow.webContents.setWindowOpenHandler((details) => {
    try {
      const url = new URL(details.url)

      if (
        url.protocol === 'https:' ||
        url.protocol === 'http:'
      ) {
        void shell.openExternal(details.url)
      }
    } catch {
      // URL no válida: no abrir.
    }

    return { action: 'deny' }
  })

  // ========================================
  // LIMPIEZA DE SESIÓN
  // ========================================

  const webContentsId = mainWindow.webContents.id

  mainWindow.webContents.once('destroyed', () => {
    // Eliminar credenciales de sesión en memoria
    // cuando se destruye la ventana.
    limpiarSesion(webContentsId)
  })

  // ========================================
  // CARGAR INTERFAZ VUE
  // ========================================

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(
      process.env['ELECTRON_RENDERER_URL']
    )
  } else {
    mainWindow.loadFile(
      join(__dirname, '../renderer/index.html')
    )
  }
}

// ==========================================
// CICLO DE VIDA DE ELECTRON
// ==========================================

app.whenReady().then(() => {
  // Identificador de aplicación en Windows
  electronApp.setAppUserModelId(
    'com.papeleria.pos'
  )

  // ========================================
  // INICIALIZAR SQLITE
  // ========================================

  try {
    initializeDatabase()

    console.log(
      '[SQLite] Base de datos inicializada correctamente.'
    )
  } catch (error) {
    console.error(
      '[SQLite] Error al inicializar la base de datos:',
      error
    )

    // Evitar abrir la aplicación si la
    // base de datos no está disponible.
    app.quit()
    return
  }

  // ========================================
  // REGISTRAR CANALES IPC
  // ========================================

  registerIpcHandlers()

  // ========================================
  // CREAR VENTANA
  // ========================================

  createWindow()

  // Abrir una ventana si se vuelve a activar
  // la aplicación y no existe ninguna abierta.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }
  })
})

// ==========================================
// ATAJOS DE ELECTRON
// ==========================================

app.on('browser-window-created', (_, window) => {
  optimizer.watchWindowShortcuts(window)
})

// ==========================================
// CERRAR APLICACIÓN
// ==========================================

// En Windows y Linux se cierra al cerrar
// todas las ventanas.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// Cerrar conexión SQLite al salir.
app.on('before-quit', () => {
  try {
    closeDatabase()

    console.log(
      '[SQLite] Conexión cerrada correctamente.'
    )
  } catch (error) {
    console.error(
      '[SQLite] Error al cerrar la conexión:',
      error
    )
  }
})
