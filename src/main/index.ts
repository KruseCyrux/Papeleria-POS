import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import {
  iniciarSesion,
  type UsuarioSesion
} from './modules/auth/auth.service'

// ==========================================
// BASE DE DATOS SQLITE
// ==========================================

import {
  getDatabase,
  initializeDatabase,
  getDatabaseStatus,
  closeDatabase
} from './database'

// ==========================================
// SERVICIOS DE AUTENTICACIÓN
// ==========================================

import {
  obtenerEstadoConfiguracion,
  crearPrimerAdministrador
} from './modules/auth/auth.service'

// ==========================================
// REGISTRO DE CANALES IPC
// ==========================================

const sesiones = new Map<number, UsuarioSesion>()

const intentos = new Map<number, {
  fallos: number
  bloqueadoHasta: number
}>()

function obtenerSesion(
  webContentsId: number
): UsuarioSesion | null {
  const sesion = sesiones.get(webContentsId)

  if (!sesion) return null

  // Comprobar que el usuario continúe activo.
  const db = getDatabase()

  const usuario = db.prepare(`
    SELECT activo
    FROM usuarios
    WHERE id = ?
  `).get(sesion.id) as { activo: number } | undefined

  if (!usuario || usuario.activo !== 1) {
    sesiones.delete(webContentsId)
    return null
  }

  return sesion
}

function registerIpcHandlers(): void {
  // Información general de la aplicación
  ipcMain.handle('app:get-info', () => {
    return {
      nombre: 'Punto de Venta - Papelería',
      version: app.getVersion(),
      plataforma: process.platform
    }
  })

  // Consultar estado de SQLite
  ipcMain.handle('db:status', () => {
    return getDatabaseStatus()
  })

  // Verificar si se requiere configuración inicial
  ipcMain.handle('auth:setup-status', () => {
    return obtenerEstadoConfiguracion()
  })

  // Crear el primer administrador
  ipcMain.handle('auth:create-first-admin', async (_event, datos) => {
    return crearPrimerAdministrador(datos)
  })
}

  ipcMain.handle('auth:login', async (event, datos) => {
    const id = event.sender.id
    const ahora = Date.now()
    const intento = intentos.get(id)

  if (intento && intento.bloqueadoHasta > ahora) {
    throw new Error(
      'Demasiados intentos. Intenta nuevamente en unos minutos.'
    )
  }

  // Registrar sesión únicamente después de validar credenciales.
  try {
    const usuario = await iniciarSesion(datos)

    sesiones.set(id, usuario)
    intentos.delete(id)

    return usuario
  } catch (error) {
    const fallos = (intento?.fallos ?? 0) + 1

    intentos.set(id, {
      fallos: fallos >= 5 ? 0 : fallos,
      bloqueadoHasta:
        fallos >= 5 ? Date.now() + 5 * 60 * 1000 : 0
    })

    throw error
  }
})

ipcMain.handle('auth:session', (event) => {
  return obtenerSesion(event.sender.id)
})

ipcMain.handle('auth:logout', (event) => {
  sesiones.delete(event.sender.id)
  return { ok: true }
})

// ==========================================
// CREACIÓN DE LA VENTANA PRINCIPAL
// ==========================================

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1050,
    minHeight: 650,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f4f6fb',

    ...(process.platform === 'linux' ? { icon } : {}),

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // Mostrar ventana cuando esté lista
  mainWindow.once('ready-to-show', () => {
    mainWindow.show()

    // Descomenta para abrir DevTools en desarrollo
    // if (is.dev) {
    //   mainWindow.webContents.openDevTools({
    //     mode: 'detach'
    //   })
    // }
  })

  // Control de enlaces externos
  mainWindow.webContents.setWindowOpenHandler((details) => {
    try {
      const url = new URL(details.url)

      if (url.protocol === 'https:') {
        void shell.openExternal(details.url)
      }
    } catch {
      console.warn('URL externa inválida')
    }

    return { action: 'deny' }
  })

  mainWindow.webContents.on('destroyed', () => {
    sesiones.delete(mainWindow.webContents.id)
    intentos.delete(mainWindow.webContents.id)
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

    // 2. Registrar canales IPC una sola vez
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
    console.error(
      'Error al inicializar el Punto de Venta:',
      error
    )

    app.quit()
  }
})

// ==========================================
// CIERRE DE LA APLICACIÓN
// ==========================================

// Cerrar SQLite antes de salir
app.on('before-quit', () => {
  closeDatabase()
})

// Cerrar la aplicación cuando no haya ventanas
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
