import {
  ipcMain,
  dialog,
  BrowserWindow,
  app
} from 'electron'

import {
  backup,
  DatabaseSync
} from 'node:sqlite'

import {
  existsSync,
  mkdirSync,
  rmSync,
  renameSync,
  statSync
} from 'node:fs'

import {
  join,
  dirname,
  resolve
} from 'node:path'

import {
  getDatabase,
  getDatabasePath
} from '../../database'

import {
  exigirRol,
  obtenerVersionSesion
} from '../auth/session.service'

let trabajando = false

// ==========================================
// VALIDAR COPIA GENERADA
// ==========================================

function validarCopia(ruta: string): void {
  const copia = new DatabaseSync(
    ruta,
    { readOnly: true }
  )

  try {
    const integridad = copia.prepare(`
      PRAGMA integrity_check
    `).get() as {
      integrity_check: string
    }

    if (integridad.integrity_check !== 'ok') {
      throw new Error(
        'El respaldo no pasó la comprobación de integridad.'
      )
    }

    const relaciones = copia.prepare(`
      PRAGMA foreign_key_check
    `).all()

    if (relaciones.length !== 0) {
      throw new Error(
        'El respaldo contiene relaciones inválidas.'
      )
    }

    const version = copia.prepare(`
      PRAGMA user_version
    `).get() as {
      user_version: number
    }

    if (version.user_version !== 1) {
      throw new Error(
        'La versión del respaldo es incompatible.'
      )
    }
  } finally {
    copia.close()
  }
}

// ==========================================
// REGISTRAR IPC
// ==========================================

export function registrarIpcRespaldos(): void {
  ipcMain.handle(
    'backups:create',
    async event => {
      const webContentsId = event.sender.id

      // Solo el rol activo Administrador
      // puede crear copias de seguridad.
      const sesion = exigirRol(
        webContentsId,
        'ADMINISTRADOR'
      )

      const versionSesion = obtenerVersionSesion(
        webContentsId
      )

      if (trabajando) {
        throw new Error(
          'Ya hay un respaldo en curso.'
        )
      }

      trabajando = true

      let temporal = ''

      try {
        const ventana =
          BrowserWindow.fromWebContents(
            event.sender
          )

        const fecha = new Date()
          .toISOString()
          .replace(/[:.]/g, '-')

        const opciones = {
          title: 'Guardar respaldo de la papelería',

          defaultPath: join(
            app.getPath('documents'),
            `PapeleriaPOS-${fecha}.sqlite`
          ),

          filters: [
            {
              name: 'Respaldo SQLite',
              extensions: ['sqlite']
            }
          ]
        }

        const resultado = ventana
          ? await dialog.showSaveDialog(
              ventana,
              opciones
            )
          : await dialog.showSaveDialog(
              opciones
            )

        if (
          resultado.canceled ||
          !resultado.filePath
        ) {
          return {
            cancelado: true as const
          }
        }

        // Revalidar después del diálogo.
        const vigente = exigirRol(
          webContentsId,
          'ADMINISTRADOR'
        )

        if (
          vigente.id !== sesion.id ||
          obtenerVersionSesion(webContentsId) !==
            versionSesion
        ) {
          throw new Error(
            'La sesión cambió durante el respaldo.'
          )
        }

        const destino = resolve(
          resultado.filePath
        )

        const baseActiva = resolve(
          getDatabasePath()
        )

        if (destino === baseActiva) {
          throw new Error(
            'No puedes sobrescribir la base de datos activa.'
          )
        }

        if (existsSync(destino)) {
          throw new Error(
            'Elige un nombre nuevo. No se sobrescriben respaldos anteriores.'
          )
        }

        mkdirSync(
          dirname(destino),
          { recursive: true }
        )

        temporal =
          `${destino}.parcial-${process.pid}`

        if (existsSync(temporal)) {
          throw new Error(
            'Ya existe un respaldo temporal con ese nombre.'
          )
        }

        // Copia consistente incluso con WAL.
        await backup(
          getDatabase(),
          temporal
        )

        validarCopia(temporal)

        // No finalizar si la sesión cambió
        // durante el respaldo asíncrono.
        const final = exigirRol(
          webContentsId,
          'ADMINISTRADOR'
        )

        if (
          final.id !== sesion.id ||
          obtenerVersionSesion(webContentsId) !==
            versionSesion
        ) {
          throw new Error(
            'La sesión cambió durante el respaldo.'
          )
        }

        if (existsSync(destino)) {
          throw new Error(
            'Ya existe un archivo con ese nombre.'
          )
        }

        renameSync(
          temporal,
          destino
        )

        temporal = ''

        return {
          cancelado: false as const,
          archivo: destino,
          bytes: statSync(destino).size
        }
      } finally {
        if (
          temporal &&
          existsSync(temporal)
        ) {
          rmSync(temporal, {
            force: true
          })
        }

        trabajando = false
      }
    }
  )
}
