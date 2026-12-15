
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

import {
  registrarIpcUsuarios
} from './modules/usuarios/usuarios.service'

import {
  registrarIpcProductos
} from './modules/productos/productos.service'

import {
  registrarIpcAccionesCatalogo,
  limpiarIntentosAccionesCatalogo
} from './modules/productos/catalogo-acciones.service'

import {
  registrarIpcInventario,
  limpiarSeguridadInventario
} from './modules/inventario/inventario.service'

import {
  registrarIpcCompras
} from './modules/compras/compras.service'

import {
  registrarIpcVentasCaja
} from './modules/ventas-caja/ventas-caja.service'

import {
  registrarIpcControlCaja
} from './modules/caja-control/caja-control.service'

import {
  registrarIpcRecuperacionPassword
} from './modules/auth/password-recovery.service'

import {
  registrarIpcCancelaciones
} from './modules/cancelaciones/cancelaciones.service'

import {
  registrarIpcDevoluciones
} from './modules/devoluciones/devoluciones.service'

import {
  registrarIpcReportesFinancieros
} from './modules/reportes-financieros/reportes-financieros.service'

import {
  registrarIpcTickets
} from './modules/tickets/tickets.service'

import {
  registrarIpcReportesOperativos
} from './modules/reportes-operativos/reportes-operativos.service'

import {
  registrarIpcAuditoria
} from './modules/auditoria/auditoria.service'

import {
  registrarIpcRespaldos
} from './modules/respaldo/respaldo.service'

import {
  registrarIpcClientes
} from './modules/clientes/clientes.service'

// ==========================================
// ETAPA 31 — FACTURAS SIMPLES
// ==========================================

import {
  registrarIpcFacturasSimples
} from './modules/facturas-simples/facturas-simples.service'

// ==========================================
// REGISTRAR CANALES IPC
// ==========================================

function registerIpcHandlers(): void {
  ipcMain.handle('app:get-info', () => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform
  }))

  ipcMain.handle('db:status', () => {
    return getDatabaseStatus()
  })

  ipcMain.handle('auth:setup-status', () => {
    return obtenerEstadoConfiguracion()
  })

  ipcMain.handle(
    'auth:create-first-admin',
    async (_event, datos) => {
      return crearPrimerAdministrador(datos)
    }
  )

  // ========================================
  // AUTENTICACIÓN Y PERFILES
  // ========================================

  registrarIpcSesiones()

  // ========================================
  // USUARIOS Y PERMISOS
  // ========================================

  registrarIpcUsuarios()

  // ========================================
  // PRODUCTOS Y SERVICIOS
  // ========================================

  registrarIpcProductos()

  // ========================================
  // ACTIVACIÓN Y ELIMINACIÓN DEL CATÁLOGO
  // ========================================

  registrarIpcAccionesCatalogo()

  // ========================================
  // INVENTARIO Y MOVIMIENTOS
  // ========================================

  registrarIpcInventario()

  // ========================================
  // PROVEEDORES Y COMPRAS
  // ========================================

  registrarIpcCompras()

  // ========================================
  // VENTAS, COBROS Y JORNADAS DE CAJA
  // ========================================

  registrarIpcVentasCaja()

  // ========================================
  // CONTROL DE CAJA Y CIERRES
  // ========================================

  registrarIpcControlCaja()

  // ========================================
  // RECUPERACIÓN DE CONTRASEÑA
  // ========================================

  registrarIpcRecuperacionPassword()

  // ========================================
  // CANCELACIONES DE VENTAS
  // ========================================

  registrarIpcCancelaciones()

  // ========================================
  // DEVOLUCIONES DE PRODUCTOS
  // ========================================

  registrarIpcDevoluciones()

  // ========================================
  // REPORTES FINANCIEROS
  // ========================================

  registrarIpcReportesFinancieros()

  // ========================================
  // TICKETS DE VENTA
  // ========================================

  registrarIpcTickets()

  // ========================================
  // REPORTES OPERATIVOS
  // ========================================

  registrarIpcReportesOperativos()

  // ========================================
  // AUDITORÍA
  // ========================================

  registrarIpcAuditoria()

  // ========================================
  // RESPALDOS Y RESTAURACIÓN DE DATOS
  // ========================================

  registrarIpcRespaldos()

  // ========================================
  // CLIENTES — VERSIÓN 2.0
  // ========================================

  registrarIpcClientes()

  // ========================================
  // FACTURAS SIMPLES — ETAPA 31
  // ========================================

  registrarIpcFacturasSimples()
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

    ...(process.platform === 'linux'
      ? { icon }
      : {}),

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.once('ready-to-show', () => {
    mainWindow.maximize()
    mainWindow.show()

    // DevTools desactivadas.
    // if (is.dev) {
    //   mainWindow.webContents.openDevTools({
    //     mode: 'detach'
    //   })
    // }
  })

  // ========================================
  // CONTROL DE VENTANAS EXTERNAS
  // ========================================

  mainWindow.webContents.setWindowOpenHandler(
    (details) => {
      try {
        const url = new URL(details.url)

        if (
          url.protocol === 'https:' ||
          url.protocol === 'http:'
        ) {
          void shell.openExternal(details.url)
        }
      } catch {
        // No abrir URLs inválidas.
      }

      return { action: 'deny' }
    }
  )

  // ========================================
  // LIMPIEZA DE SEGURIDAD AL CERRAR VENTANA
  // ========================================

  const webContentsId = mainWindow.webContents.id

  mainWindow.webContents.once('destroyed', () => {
    limpiarSesion(webContentsId)

    limpiarIntentosAccionesCatalogo(
      webContentsId
    )

    limpiarSeguridadInventario(
      webContentsId
    )
  })

  // ========================================
  // CARGAR INTERFAZ
  // ========================================

  if (
    is.dev &&
    process.env['ELECTRON_RENDERER_URL']
  ) {
    void mainWindow.loadURL(
      process.env['ELECTRON_RENDERER_URL']
    )
  } else {
    void mainWindow.loadFile(
      join(__dirname, '../renderer/index.html')
    )
  }
}

// ==========================================
// INICIALIZAR APLICACIÓN
// ==========================================

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.papeleria.pos')

  try {
    initializeDatabase()

    console.log(
      '[SQLite] Base de datos inicializada.'
    )
  } catch (error) {
    console.error(
      '[SQLite] Error al inicializar:',
      error
    )

    app.quit()
    return
  }

  registerIpcHandlers()

  createWindow()

  app.on('activate', () => {
    if (
      BrowserWindow.getAllWindows().length === 0
    ) {
      createWindow()
    }
  })
})

// ==========================================
// ATAJOS DE VENTANA
// ==========================================

app.on('browser-window-created', (_, window) => {
  optimizer.watchWindowShortcuts(window)
})

// ==========================================
// CIERRE DE VENTANAS
// ==========================================

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// ==========================================
// CERRAR BASE DE DATOS
// ==========================================

app.on('before-quit', () => {
  try {
    closeDatabase()
  } catch (error) {
    console.error(
      '[SQLite] Error al cerrar base de datos:',
      error
    )
  }
})
