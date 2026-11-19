
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { iniciarSesion } from '../auth/auth.service'
import { obtenerSesion } from '../auth/session.service'

type TipoAjuste = 'AJUSTE_ENTRADA' | 'AJUSTE_SALIDA'

interface AjusteInput {
  productoId: number
  tipo: TipoAjuste
  cantidad: number
  motivo: string
  autorizador: {
    username: string
    password: string
  }
}

interface ProductoInventario {
  id: number
  codigo: string
  nombre: string
  categoria: string | null
  unidad_base: string
  stock_base: number
  stock_minimo: number
  costo_promedio_micro: number
  activo: number
}

interface LimiteIntentos {
  fallos: number
  bloqueadoHasta: number
}

const intentos = new Map<number, LimiteIntentos>()
const enProceso = new Set<number>()

const MAX_INTENTOS = 5
const BLOQUEO_MS = 5 * 60_000

function validarEntero(
  valor: unknown,
  nombre: string,
  minimo = 1
): number {
  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor < minimo
  ) {
    throw new Error(`${nombre} no es válido.`)
  }

  return valor
}

function exigirSesionActiva(webContentsId: number) {
  const sesion = obtenerSesion(webContentsId)

  if (!sesion) {
    throw new Error('Debes iniciar sesión.')
  }

  return sesion
}

function comprobarBloqueo(id: number): void {
  const estado = intentos.get(id)

  if (!estado) return

  if (estado.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos de autorización. Intenta más tarde.'
    )
  }

  if (
    estado.bloqueadoHasta > 0 &&
    estado.bloqueadoHasta <= Date.now()
  ) {
    intentos.delete(id)
  }
}

function registrarFallo(id: number): void {
  const anterior = intentos.get(id)

  const fallos = (anterior?.fallos ?? 0) + 1

  intentos.set(id, {
    fallos: fallos >= MAX_INTENTOS ? 0 : fallos,
    bloqueadoHasta:
      fallos >= MAX_INTENTOS
        ? Date.now() + BLOQUEO_MS
        : 0
  })
}

function listarProductos() {
  const db = getDatabase()

  const filas = db.prepare(`
    SELECT
      id,
      codigo,
      nombre,
      categoria,
      unidad_base,
      stock_base,
      stock_minimo,
      costo_promedio_micro,
      activo
    FROM productos
    WHERE tipo = 'PRODUCTO'
    ORDER BY nombre COLLATE NOCASE, id
  `).all() as unknown as ProductoInventario[]

  return filas.map((fila) => ({
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    categoria: fila.categoria ?? '',
    unidadBase: fila.unidad_base,
    stockBase: fila.stock_base,
    stockMinimo: fila.stock_minimo,
    costoPromedioMicro: fila.costo_promedio_micro,
    activo: fila.activo === 1
  }))
}

function listarMovimientos(productoId?: number) {
  if (productoId !== undefined) {
    validarEntero(productoId, 'ID del producto')
  }

  const db = getDatabase()

  const filtro = productoId === undefined
    ? ''
    : 'WHERE m.producto_id = ?'

  const consulta = db.prepare(`
    SELECT
      m.id,
      m.producto_id AS productoId,
      p.codigo AS codigoProducto,
      p.nombre AS nombreProducto,
      m.usuario_id AS usuarioId,
      u.nombre AS nombreUsuario,
      m.autorizacion_id AS autorizacionId,
      au.nombre AS nombreAutorizador,
      m.tipo,
      m.cantidad_delta AS cantidadDelta,
      m.stock_anterior AS stockAnterior,
      m.stock_nuevo AS stockNuevo,
      m.costo_total_micro AS costoTotalMicro,
      m.motivo,
      m.fecha
    FROM movimientos_inventario m
    INNER JOIN productos p
      ON p.id = m.producto_id
    INNER JOIN usuarios u
      ON u.id = m.usuario_id
    LEFT JOIN autorizaciones a
      ON a.id = m.autorizacion_id
    LEFT JOIN usuarios au
      ON au.id = a.autorizador_id
    ${filtro}
    ORDER BY m.fecha DESC, m.id DESC
    LIMIT 500
  `)

  return productoId === undefined
    ? consulta.all()
    : consulta.all(productoId)
}

async function verificarAdministrador(
  webContentsId: number,
  credenciales: AjusteInput['autorizador']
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
      'Introduce el username y la contraseña de un Administrador.'
    )
  }

  try {
    const usuario = await iniciarSesion({
      username: credenciales.username.trim(),
      password: credenciales.password
    })

    if (!usuario.roles.includes('ADMINISTRADOR')) {
      throw new Error('Se requieren permisos administrativos.')
    }

    intentos.delete(webContentsId)
    return usuario.id
  } catch {
    registrarFallo(webContentsId)
    throw new Error(
      'Las credenciales del Administrador son incorrectas.'
    )
  }
}

async function realizarAjuste(
  webContentsId: number,
  input: AjusteInput
): Promise<{
  ok: true
  movimientoId: number
  stockNuevo: number
}> {
  const solicitante = exigirSesionActiva(webContentsId)

  if (!input || typeof input !== 'object') {
    throw new Error('Solicitud inválida.')
  }

  const productoId = validarEntero(
    input.productoId,
    'Producto'
  )

  if (
    input.tipo !== 'AJUSTE_ENTRADA' &&
    input.tipo !== 'AJUSTE_SALIDA'
  ) {
    throw new Error('Tipo de ajuste inválido.')
  }

  const cantidad = validarEntero(
    input.cantidad,
    'Cantidad'
  )

  const motivo = typeof input.motivo === 'string'
    ? input.motivo.trim()
    : ''

  if (motivo.length < 5 || motivo.length > 500) {
    throw new Error(
      'El motivo debe tener entre 5 y 500 caracteres.'
    )
  }

  // No permitir dos autorizaciones simultáneas desde
  // la misma ventana: cada una es una operación puntual.
  if (enProceso.has(webContentsId)) {
    throw new Error(
      'Ya hay un ajuste de inventario en proceso.'
    )
  }

  enProceso.add(webContentsId)

  try {
    const autorizadorId = await verificarAdministrador(
      webContentsId,
      input.autorizador
    )

    const db = getDatabase()

    // El acceso al stock y la operación completa quedan
    // dentro de una sola transacción.
    db.exec('BEGIN IMMEDIATE')

    try {
      const sesionVigente = exigirSesionActiva(webContentsId)

      if (
        sesionVigente.id !== solicitante.id ||
        sesionVigente.rolActivo !== solicitante.rolActivo
      ) {
        throw new Error(
          'La sesión cambió durante la autorización.'
        )
      }

      const adminActivo = db.prepare(`
        SELECT u.id
        FROM usuarios u
        INNER JOIN usuario_roles ur
          ON ur.usuario_id = u.id
        WHERE u.id = ?
          AND u.activo = 1
          AND ur.rol = 'ADMINISTRADOR'
        LIMIT 1
      `).get(autorizadorId)

      if (!adminActivo) {
        throw new Error(
          'El Administrador autorizador ya no está activo.'
        )
      }

      const producto = db.prepare(`
        SELECT
          id,
          codigo,
          nombre,
          tipo,
          activo,
          stock_base,
          costo_promedio_micro
        FROM productos
        WHERE id = ?
      `).get(productoId) as {
        id: number
        codigo: string
        nombre: string
        tipo: string
        activo: number
        stock_base: number | null
        costo_promedio_micro: number | null
      } | undefined

      if (!producto || producto.tipo !== 'PRODUCTO') {
        throw new Error('El producto físico no existe.')
      }

      if (producto.activo !== 1) {
        throw new Error(
          'No puedes ajustar un producto inactivo.'
        )
      }

      const stockAnterior = producto.stock_base ?? 0

      const cantidadDelta =
        input.tipo === 'AJUSTE_ENTRADA'
          ? cantidad
          : -cantidad

      const stockNuevo = stockAnterior + cantidadDelta

      if (
        !Number.isSafeInteger(stockNuevo) ||
        stockNuevo < 0
      ) {
        throw new Error(
          'Existencias insuficientes: no se permite stock negativo.'
        )
      }

      const costoUnitario = producto.costo_promedio_micro ?? 0
      const costoTotal = costoUnitario * cantidad

      if (!Number.isSafeInteger(costoTotal)) {
        throw new Error('El costo del ajuste excede el límite permitido.')
      }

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
        input.tipo,
        motivo,
        fecha
      )

      const autorizacionId = Number(
        autorizacion.lastInsertRowid
      )

      const resultado = db.prepare(`
        INSERT INTO movimientos_inventario (
          producto_id,
          usuario_id,
          autorizacion_id,
          tipo,
          cantidad_delta,
          stock_anterior,
          stock_nuevo,
          costo_total_micro,
          motivo,
          fecha
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        productoId,
        solicitante.id,
        autorizacionId,
        input.tipo,
        cantidadDelta,
        stockAnterior,
        stockNuevo,
        costoTotal,
        motivo,
        fecha
      )

      const movimientoId = Number(
        resultado.lastInsertRowid
      )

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
        solicitante.id,
        autorizacionId,
        input.tipo,
        productoId,
        JSON.stringify({
          stockBase: stockAnterior,
          costoPromedioMicro: costoUnitario
        }),
        JSON.stringify({
          stockBase: stockNuevo,
          cantidadDelta,
          movimientoId,
          motivo,
          autorizadorId
        }),
        fecha
      )

      // El trigger de movimientos_inventario es quien
      // actualiza realmente productos.stock_base.
      db.exec('COMMIT')

      return {
        ok: true,
        movimientoId,
        stockNuevo
      }
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  } finally {
    enProceso.delete(webContentsId)
  }
}

export function registrarIpcInventario(): void {
  ipcMain.handle('inventory:list', (event) => {
    exigirSesionActiva(event.sender.id)
    return listarProductos()
  })

  ipcMain.handle(
    'inventory:movements',
    (event, productoId?: number) => {
      exigirSesionActiva(event.sender.id)
      return listarMovimientos(productoId)
    }
  )

  ipcMain.handle(
    'inventory:adjust',
    async (event, input: AjusteInput) => {
      return realizarAjuste(event.sender.id, input)
    }
  )
}

export function limpiarSeguridadInventario(
  webContentsId: number
): void {
  intentos.delete(webContentsId)
  enProceso.delete(webContentsId)
}
