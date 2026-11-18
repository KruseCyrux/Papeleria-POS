import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { iniciarSesion } from '../auth/auth.service'
import { exigirRol } from '../auth/session.service'

type TipoCatalogo = 'PRODUCTO' | 'SERVICIO'

interface ProductoFila {
  id: number
  codigo: string
  nombre: string
  tipo: TipoCatalogo
  activo: number
  stock_base: number | null
}

interface CambiarEstadoInput {
  productoId: number
  activo: boolean
}

interface EliminarInput {
  productoId: number
  codigoConfirmacion: string
  autorizador: {
    username: string
    password: string
  }
}

interface Intentos {
  cantidad: number
  bloqueadoHasta: number
}

const intentos = new Map<number, Intentos>()
const MAX_INTENTOS = 5
const BLOQUEO_MS = 5 * 60_000

function validarId(id: unknown): number {
  if (
    typeof id !== 'number' ||
    !Number.isSafeInteger(id) ||
    id <= 0
  ) {
    throw new Error('Identificador del catálogo inválido.')
  }

  return id
}

function obtenerProducto(id: number): ProductoFila {
  const db = getDatabase()

  const producto = db.prepare(`
    SELECT
      id,
      codigo,
      nombre,
      tipo,
      activo,
      stock_base
    FROM productos
    WHERE id = ?
  `).get(id) as ProductoFila | undefined

  if (!producto) {
    throw new Error('El producto o servicio ya no existe.')
  }

  return producto
}

function registrarAuditoria(
  usuarioId: number,
  accion: string,
  productoId: number,
  anteriores: unknown,
  nuevos: unknown,
  autorizacionId: number | null = null
): void {
  const db = getDatabase()

  db.prepare(`
    INSERT INTO auditoria (
      usuario_id,
      autorizacion_id,
      accion,
      entidad,
      entidad_id,
      datos_anteriores,
      datos_nuevos,
      fecha
    )
    VALUES (?, ?, ?, 'productos', ?, ?, ?, ?)
  `).run(
    usuarioId,
    autorizacionId,
    accion,
    productoId,
    anteriores === null
      ? null
      : JSON.stringify(anteriores),
    nuevos === null
      ? null
      : JSON.stringify(nuevos),
    new Date().toISOString()
  )
}

function transaccion<T>(fn: () => T): T {
  const db = getDatabase()

  db.exec('BEGIN IMMEDIATE')

  try {
    const resultado = fn()
    db.exec('COMMIT')
    return resultado
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function cambiarEstado(
  usuarioId: number,
  input: CambiarEstadoInput
): { ok: true; activo: boolean } {
  const productoId = validarId(input?.productoId)

  if (typeof input.activo !== 'boolean') {
    throw new Error('Estado solicitado inválido.')
  }

  const db = getDatabase()

  return transaccion(() => {
    const anterior = obtenerProducto(productoId)
    const activoAnterior = anterior.activo === 1

    if (activoAnterior === input.activo) {
      return { ok: true, activo: activoAnterior }
    }

    if (input.activo) {
      const presentacionesActivas = db.prepare(`
        SELECT COUNT(*) AS total
        FROM presentaciones_producto
        WHERE producto_id = ?
          AND activo = 1
      `).get(productoId) as { total: number }

      if (presentacionesActivas.total === 0) {
        throw new Error(
          'No puedes activar un registro sin presentaciones activas. Edítalo primero.'
        )
      }
    }

    db.prepare(`
      UPDATE productos
      SET activo = ?
      WHERE id = ?
    `).run(input.activo ? 1 : 0, productoId)

    registrarAuditoria(
      usuarioId,
      input.activo
        ? 'ACTIVAR_PRODUCTO_SERVICIO'
        : 'DESACTIVAR_PRODUCTO_SERVICIO',
      productoId,
      {
        codigo: anterior.codigo,
        nombre: anterior.nombre,
        tipo: anterior.tipo,
        activo: activoAnterior
      },
      {
        activo: input.activo
      }
    )

    return { ok: true, activo: input.activo }
  })
}

function contarReferencias(
  consulta: string,
  valores: number[]
): number {
  const resultado = getDatabase()
    .prepare(consulta)
    .get(...valores) as { total: number }

  return resultado.total
}

function revisarDependencias(producto: ProductoFila): void {
  const id = producto.id

  if (
    producto.tipo === 'PRODUCTO' &&
    producto.stock_base !== 0
  ) {
    throw new Error(
      'No se puede eliminar: el producto tiene existencias. Debe tener stock cero.'
    )
  }

  const verificaciones = [
    {
      nombre: 'compras registradas',
      sql: `
        SELECT COUNT(*) AS total
        FROM compra_detalles
        WHERE producto_id = ?
      `,
      valores: [id]
    },
    {
      nombre: 'ventas registradas',
      sql: `
        SELECT COUNT(*) AS total
        FROM venta_detalles vd
        INNER JOIN presentaciones_producto pp
          ON pp.id = vd.presentacion_id
        WHERE pp.producto_id = ?
      `,
      valores: [id]
    },
    {
      nombre: 'movimientos de inventario',
      sql: `
        SELECT COUNT(*) AS total
        FROM movimientos_inventario
        WHERE producto_id = ?
      `,
      valores: [id]
    },
    {
      nombre: 'conteos de inventario',
      sql: `
        SELECT COUNT(*) AS total
        FROM conteo_detalles
        WHERE producto_id = ?
      `,
      valores: [id]
    },
    {
      nombre: 'recetas de otros servicios',
      sql: `
        SELECT COUNT(*) AS total
        FROM servicio_materiales
        WHERE material_id = ?
      `,
      valores: [id]
    },
    {
      nombre: 'referencias de movimientos',
      sql: `
        SELECT COUNT(*) AS total
        FROM movimientos_inventario
        WHERE referencia_tipo IN ('PRODUCTO', 'SERVICIO')
          AND referencia_id = ?
      `,
      valores: [id]
    }
  ]

  for (const verificacion of verificaciones) {
    if (
      contarReferencias(
        verificacion.sql,
        verificacion.valores
      ) > 0
    ) {
      throw new Error(
        `No se puede eliminar: el registro tiene ${verificacion.nombre}. Puedes desactivarlo.`
      )
    }
  }
}

function comprobarBloqueo(webContentsId: number): void {
  const estado = intentos.get(webContentsId)

  if (!estado) return

  if (estado.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos incorrectos. Intenta nuevamente en cinco minutos.'
    )
  }

  if (
    estado.bloqueadoHasta !== 0 &&
    estado.bloqueadoHasta <= Date.now()
  ) {
    intentos.delete(webContentsId)
  }
}

function registrarFallo(webContentsId: number): void {
  const estado = intentos.get(webContentsId)

  const cantidad = (estado?.cantidad ?? 0) + 1

  intentos.set(webContentsId, {
    cantidad: cantidad >= MAX_INTENTOS ? 0 : cantidad,
    bloqueadoHasta:
      cantidad >= MAX_INTENTOS
        ? Date.now() + BLOQUEO_MS
        : 0
  })
}

async function verificarAdministrador(
  webContentsId: number,
  credenciales: EliminarInput['autorizador']
): Promise<number> {
  comprobarBloqueo(webContentsId)

  if (
    !credenciales ||
    typeof credenciales.username !== 'string' ||
    typeof credenciales.password !== 'string' ||
    !credenciales.username.trim() ||
    !credenciales.password ||
    Buffer.byteLength(credenciales.password, 'utf8') > 1024
  ) {
    throw new Error(
      'Introduce las credenciales del Administrador.'
    )
  }

  try {
    const resultado = await iniciarSesion({
      username: credenciales.username.trim(),
      password: credenciales.password
    })

    if (!resultado.roles.includes('ADMINISTRADOR')) {
      throw new Error('No tiene permisos de Administrador.')
    }

    intentos.delete(webContentsId)

    return resultado.id
  } catch {
    registrarFallo(webContentsId)

    throw new Error(
      'Las credenciales del Administrador son incorrectas.'
    )
  }
}

async function eliminarDefinitivamente(
  webContentsId: number,
  input: EliminarInput
): Promise<{ ok: true }> {
  const productoId = validarId(input?.productoId)

  if (
    typeof input.codigoConfirmacion !== 'string' ||
    !input.codigoConfirmacion.trim()
  ) {
    throw new Error(
      'Escribe el código del registro para confirmar.'
    )
  }

  // Verificar permisos antes de solicitar credenciales.
  exigirRol(webContentsId, 'ADMINISTRADOR')

  const autorizadorId = await verificarAdministrador(
    webContentsId,
    input.autorizador
  )

  const db = getDatabase()

  return transaccion(() => {
    // Revalidar la sesión después de la operación asíncrona.
    const solicitante = exigirRol(
      webContentsId,
      'ADMINISTRADOR'
    )

    const autorizadorActivo = db.prepare(`
      SELECT u.id
      FROM usuarios u
      INNER JOIN usuario_roles ur
        ON ur.usuario_id = u.id
      WHERE u.id = ?
        AND u.activo = 1
        AND ur.rol = 'ADMINISTRADOR'
      LIMIT 1
    `).get(autorizadorId)

    if (!autorizadorActivo) {
      throw new Error(
        'El Administrador autorizador ya no está activo.'
      )
    }

    const producto = obtenerProducto(productoId)

    if (
      producto.codigo.toLowerCase() !==
      input.codigoConfirmacion.trim().toLowerCase()
    ) {
      throw new Error(
        'El código de confirmación no coincide.'
      )
    }

    revisarDependencias(producto)

    // Guardar una instantánea sin modificar datos históricos.
    const presentaciones = db.prepare(`
      SELECT *
      FROM presentaciones_producto
      WHERE producto_id = ?
    `).all(productoId)

    const materiales = db.prepare(`
      SELECT *
      FROM servicio_materiales
      WHERE servicio_id = ?
    `).all(productoId)

    const detalleCompleto = db.prepare(`
      SELECT *
      FROM productos
      WHERE id = ?
    `).get(productoId)

    const fecha = new Date().toISOString()

    const autorizacion = db.prepare(`
      INSERT INTO autorizaciones (
        solicitante_id,
        autorizador_id,
        operacion,
        motivo,
        fecha
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      solicitante.id,
      autorizadorId,
      'ELIMINAR_PRODUCTO_SERVICIO',
      `Eliminación definitiva de ${producto.codigo}`,
      fecha
    )

    const autorizacionId = Number(
      autorizacion.lastInsertRowid
    )

    // Las recetas propias no tienen historial de ventas
    // y se retiran antes que el servicio.
    db.prepare(`
      DELETE FROM servicio_materiales
      WHERE servicio_id = ?
    `).run(productoId)

    // Las presentaciones solo pueden eliminarse porque
    // ya comprobamos que no tienen ventas.
    db.prepare(`
      DELETE FROM presentaciones_producto
      WHERE producto_id = ?
    `).run(productoId)

    db.prepare(`
      DELETE FROM productos
      WHERE id = ?
    `).run(productoId)

    registrarAuditoria(
      solicitante.id,
      'ELIMINAR_PRODUCTO_SERVICIO',
      productoId,
      {
        producto: detalleCompleto,
        presentaciones,
        materiales
      },
      null,
      autorizacionId
    )

    return { ok: true }
  })
}

export function registrarIpcAccionesCatalogo(): void {
  ipcMain.handle(
    'catalog:set-active',
    (event, input: CambiarEstadoInput) => {
      const sesion = exigirRol(
        event.sender.id,
        'ADMINISTRADOR'
      )

      return cambiarEstado(sesion.id, input)
    }
  )

  ipcMain.handle(
    'catalog:delete',
    async (event, input: EliminarInput) => {
      return eliminarDefinitivamente(
        event.sender.id,
        input
      )
    }
  )
}

export function limpiarIntentosAccionesCatalogo(
  webContentsId: number
): void {
  intentos.delete(webContentsId)
}
