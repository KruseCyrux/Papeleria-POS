import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'
import { verificarCredencialesAdministrador } from '../auth/auth.service'

type Metodo = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'

interface LineaInput {
  ventaDetalleId: number
  cantidad: number
  reingresaInventario: boolean
}

interface Solicitud {
  ventaId: number
  motivo: string
  detalles: LineaInput[]
  reembolsoExternoConfirmado: boolean
  autorizador: {
    username: string
    password: string
  }
}

interface VentaFila {
  id: number
  folio: string
  estado: string
  total_centavos: number
  sesion_caja_id: number
}

interface PagoFila {
  metodo: Metodo
  importe_centavos: number
}

interface DetalleFila {
  id: number
  venta_id: number
  cantidad: number
  subtotal_centavos: number
  precio_unitario_centavos: number
  costo_total_micro: number
  producto_id: number
  tipo_producto: string
}

interface MovimientoOriginal {
  producto_id: number
  cantidad_delta: number
  costo_total_micro: number | null
}

const intentos = new Map<number, {
  fallos: number
  bloqueadoHasta: number
}>()
const autorizacionesEnCurso = new Set<number>()
const MAX_INTENTOS = 5
const BLOQUEO_MS = 5 * 60_000

function db() {
  return getDatabase()
}

function entero(
  valor: unknown,
  campo: string,
  minimo = 1
): number {
  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor < minimo
  ) {
    throw new Error(`${campo} inválido.`)
  }

  return valor
}

function numeroSeguro(
  valor: bigint,
  campo: string
): number {
  if (
    valor < 0n ||
    valor > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error(`${campo} fuera de rango.`)
  }

  return Number(valor)
}

function transaccion<T>(operacion: () => T): T {
  const database = db()
  database.exec('BEGIN IMMEDIATE')

  try {
    const resultado = operacion()
    database.exec('COMMIT')
    return resultado
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

function sesionRequerida(webContentsId: number): number {
  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    !['CAJERO', 'ADMINISTRADOR'].includes(
      sesion.rolActivo
    )
  ) {
    throw new Error('Debes iniciar sesión.')
  }

  return sesion.id
}

// ==========================================
// VERIFICACIÓN ADMINISTRATIVA
// ==========================================

function comprobarIntentos(webContentsId: number): void {
  const previo = intentos.get(webContentsId)
  if (!previo) return

  if (previo.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos de autorización. Intenta más tarde.'
    )
  }

  if (
    previo.bloqueadoHasta !== 0 &&
    previo.bloqueadoHasta <= Date.now()
  ) {
    intentos.delete(webContentsId)
  }
}

function registrarFallo(webContentsId: number): void {
  const previo = intentos.get(webContentsId)
  const fallos = (previo?.fallos ?? 0) + 1

  intentos.set(webContentsId, {
    fallos: fallos >= MAX_INTENTOS ? 0 : fallos,
    bloqueadoHasta: fallos >= MAX_INTENTOS
      ? Date.now() + BLOQUEO_MS
      : 0
  })
}

async function verificarAdministrador(
  webContentsId: number,
  username: string,
  password: string
): Promise<number> {
  comprobarIntentos(webContentsId)

  if (
    !username.trim() ||
    username.length > 100 ||
    !password ||
    Buffer.byteLength(password, 'utf8') > 1024
  ) {
    registrarFallo(webContentsId)
    throw new Error('Credenciales de autorización inválidas.')
  }

  const administrador = await verificarCredencialesAdministrador(
    username.trim(),
    password
  )

  if (!administrador) {
    registrarFallo(webContentsId)
    throw new Error('No se pudo verificar al Administrador.')
  }

  // Se limpia solo después de la operación exitosa;
  // una verificación correcta no evita las validaciones
  // de sesión, rol, venta o inventario.
  return administrador.id
}

function exigirAutorizadorVigente(
  administradorId: number
): void {
  const administrador = db().prepare(`
    SELECT u.id
    FROM usuarios u
    WHERE u.id = ?
      AND u.activo = 1
      AND EXISTS (
        SELECT 1
        FROM usuario_roles r
        WHERE r.usuario_id = u.id
          AND r.rol = 'ADMINISTRADOR'
      )
    LIMIT 1
  `).get(administradorId)

  if (!administrador) {
    throw new Error(
      'La autorización administrativa dejó de ser válida.'
    )
  }
}

// ==========================================
// CONSULTAS DE VENTAS
// ==========================================

function buscarPago(ventaId: number): Metodo | null {
  const pagos = db().prepare(`
    SELECT metodo, importe_centavos
    FROM venta_pagos
    WHERE venta_id = ?
  `).all(ventaId) as PagoFila[]

  const venta = db().prepare(`
    SELECT total_centavos AS total
    FROM ventas
    WHERE id = ?
  `).get(ventaId) as { total: number } | undefined

  if (
    !venta ||
    pagos.length !== 1 ||
    pagos[0].importe_centavos !== venta.total
  ) {
    return null
  }

  return pagos[0].metodo
}

function importeYaDevuelto(ventaId: number): number {
  const resultado = db().prepare(`
    SELECT COALESCE(SUM(total_centavos), 0) AS total
    FROM devoluciones
    WHERE venta_id = ?
  `).get(ventaId) as { total: number }

  return resultado.total
}

function cantidadDevuelta(detalleId: number): number {
  const resultado = db().prepare(`
    SELECT COALESCE(SUM(dd.cantidad), 0) AS total
    FROM devolucion_detalles dd
    INNER JOIN devoluciones d
      ON d.id = dd.devolucion_id
    WHERE dd.venta_detalle_id = ?
  `).get(detalleId) as { total: number }

  return resultado.total
}

function obtenerDetallesVenta(ventaId: number) {
  return db().prepare(`
    SELECT
      vd.id,
      vd.venta_id,
      vd.cantidad,
      vd.subtotal_centavos,
      vd.precio_unitario_centavos,
      vd.costo_total_micro,
      vd.descripcion_historica AS descripcion,
      pp.producto_id,
      p.tipo AS tipo_producto
    FROM venta_detalles vd
    INNER JOIN presentaciones_producto pp
      ON pp.id = vd.presentacion_id
    INNER JOIN productos p
      ON p.id = pp.producto_id
    WHERE vd.venta_id = ?
    ORDER BY vd.id
  `).all(ventaId) as Array<DetalleFila & {
    descripcion: string
  }>
}

function listarVentasDevolucion() {
  const ventas = db().prepare(`
    SELECT
      v.id,
      v.folio,
      v.fecha,
      v.total_centavos AS totalCentavos,
      u.nombre AS vendedor
    FROM ventas v
    INNER JOIN usuarios u ON u.id = v.usuario_id
    WHERE v.estado = 'CONFIRMADA'
    ORDER BY v.id DESC
    LIMIT 100
  `).all() as Array<{
    id: number
    folio: string
    fecha: string
    totalCentavos: number
    vendedor: string
  }>

  return ventas.flatMap((venta) => {
    const metodo = buscarPago(venta.id)

    if (!metodo) return []

    const detalles = obtenerDetallesVenta(venta.id)
      .filter((detalle) =>
        detalle.tipo_producto === 'PRODUCTO'
      )
      .map((detalle) => {
        const devuelta = cantidadDevuelta(detalle.id)

        return {
          ventaDetalleId: detalle.id,
          descripcion: detalle.descripcion,
          cantidadVendida: detalle.cantidad,
          cantidadDevuelta: devuelta,
          cantidadDisponible:
            detalle.cantidad - devuelta,
          precioUnitarioCentavos:
            detalle.precio_unitario_centavos
        }
      })
      .filter((detalle) =>
        detalle.cantidadDisponible > 0
      )

    if (!detalles.length) return []

    return [{
      ...venta,
      metodo,
      devueltoCentavos: importeYaDevuelto(venta.id),
      detalles
    }]
  })
}

// ==========================================
// VALIDACIONES
// ==========================================

function validarSolicitud(
  entrada: Solicitud
): void {
  if (!entrada || typeof entrada !== 'object') {
    throw new Error('Solicitud inválida.')
  }

  entero(entrada.ventaId, 'Venta')

  if (
    typeof entrada.motivo !== 'string' ||
    entrada.motivo.trim().length < 10 ||
    entrada.motivo.trim().length > 500
  ) {
    throw new Error(
      'Escribe un motivo de 10 a 500 caracteres.'
    )
  }

  if (
    !Array.isArray(entrada.detalles) ||
    entrada.detalles.length < 1 ||
    entrada.detalles.length > 100
  ) {
    throw new Error(
      'Selecciona al menos un artículo.'
    )
  }

  const usados = new Set<number>()

  for (const detalle of entrada.detalles) {
    entero(detalle.ventaDetalleId, 'Detalle')
    entero(detalle.cantidad, 'Cantidad')

    if (
      typeof detalle.reingresaInventario !== 'boolean'
    ) {
      throw new Error(
        'Debes indicar el estado del artículo.'
      )
    }

    if (usados.has(detalle.ventaDetalleId)) {
      throw new Error('Hay detalles repetidos.')
    }

    usados.add(detalle.ventaDetalleId)
  }

  if (
    !entrada.autorizador ||
    typeof entrada.autorizador.username !== 'string' ||
    typeof entrada.autorizador.password !== 'string' ||
    !entrada.autorizador.username.trim() ||
    !entrada.autorizador.password
  ) {
    throw new Error(
      'Se requieren credenciales de Administrador.'
    )
  }
}

// ==========================================
// EFECTIVO DISPONIBLE
// ==========================================

function cajaAbierta(): number {
  const fila = db().prepare(`
    SELECT id
    FROM sesiones_caja
    WHERE estado = 'ABIERTA'
    LIMIT 1
  `).get() as { id: number } | undefined

  if (!fila) {
    throw new Error(
      'Debe existir una jornada de caja abierta.'
    )
  }

  return fila.id
}

function efectivoEsperado(sesionId: number): bigint {
  const sesion = db().prepare(`
    SELECT fondo_inicial_centavos AS fondo
    FROM sesiones_caja
    WHERE id = ?
      AND estado = 'ABIERTA'
  `).get(sesionId) as {
    fondo: number
  } | undefined

  if (!sesion) {
    throw new Error('La caja no está abierta.')
  }

  let saldo = BigInt(sesion.fondo)

  const movimientos = db().prepare(`
    SELECT tipo, importe_centavos
    FROM movimientos_caja
    WHERE sesion_caja_id = ?
      AND metodo = 'EFECTIVO'
  `).all(sesionId) as Array<{
    tipo: string
    importe_centavos: number
  }>

  for (const movimiento of movimientos) {
    const importe = BigInt(movimiento.importe_centavos)

    if (
      ['VENTA', 'APORTACION', 'OTRA_ENTRADA'].includes(
        movimiento.tipo
      )
    ) {
      saldo += importe
    } else if (
      ['REEMBOLSO', 'RETIRO', 'OTRA_SALIDA'].includes(
        movimiento.tipo
      )
    ) {
      saldo -= importe
    } else {
      throw new Error(
        'Existe un movimiento de caja no reconocido.'
      )
    }
  }

  return saldo
}

// ==========================================
// REGISTRAR DEVOLUCIÓN
// ==========================================

async function registrarDevolucion(
  webContentsId: number,
  entrada: Solicitud
) {
  const solicitanteId = sesionRequerida(webContentsId)
  validarSolicitud(entrada)

  // El candado cubre verificación asíncrona y transacción.
  // Impide iniciar otra devolución desde esta misma ventana
  // mientras aún se comprueban las credenciales.
  if (autorizacionesEnCurso.has(webContentsId)) {
    throw new Error('Ya existe una devolución en proceso.')
  }

  comprobarIntentos(webContentsId)
  autorizacionesEnCurso.add(webContentsId)

  try {
    const adminId = await verificarAdministrador(
      webContentsId,
      entrada.autorizador.username.trim(),
      entrada.autorizador.password
    )

    // La sesión podría haber cambiado mientras se
    // ejecutaba la verificación asíncrona.
    if (sesionRequerida(webContentsId) !== solicitanteId) {
      throw new Error('La sesión cambió durante la autorización.')
    }

    const resultado = transaccion(() => {
      // Verificaciones definitivas antes de cualquier escritura.
      if (sesionRequerida(webContentsId) !== solicitanteId) {
        throw new Error('La sesión cambió durante la devolución.')
      }
      exigirAutorizadorVigente(adminId)

      const venta = db().prepare(`
      SELECT
        id,
        folio,
        estado,
        total_centavos,
        sesion_caja_id
      FROM ventas
      WHERE id = ?
    `).get(entrada.ventaId) as VentaFila | undefined

    if (
      !venta ||
      venta.estado !== 'CONFIRMADA'
    ) {
      throw new Error(
        'La venta no existe o no admite devoluciones.'
      )
    }

    const metodo = buscarPago(venta.id)

    if (!metodo) {
      throw new Error(
        'La venta tiene pagos no compatibles con este flujo.'
      )
    }

    const sesionActual = cajaAbierta()

    if (
      metodo !== 'EFECTIVO' &&
      entrada.reembolsoExternoConfirmado !== true
    ) {
      throw new Error(
        'Confirma que el reembolso externo ya se realizó.'
      )
    }

    const originales = obtenerDetallesVenta(venta.id)
    const preparados: Array<{
      detalle: DetalleFila
      entrada: LineaInput
      importe: number
    }> = []

    let total = 0n

    for (const linea of entrada.detalles) {
      const detalle = originales.find(
        (item) => item.id === linea.ventaDetalleId
      )

      if (
        !detalle ||
        detalle.tipo_producto !== 'PRODUCTO'
      ) {
        throw new Error(
          'Solo se admiten devoluciones de productos físicos.'
        )
      }

      const previamenteDevuelto =
        cantidadDevuelta(detalle.id)

      if (
        linea.cantidad >
        detalle.cantidad - previamenteDevuelto
      ) {
        throw new Error(
          `La cantidad supera las unidades disponibles de ${detalle.descripcion ?? detalle.id}.`
        )
      }

      const importe = numeroSeguro(
        BigInt(linea.cantidad) *
          BigInt(detalle.precio_unitario_centavos),
        'Importe'
      )

      preparados.push({
        detalle,
        entrada: linea,
        importe
      })

      total += BigInt(importe)
    }

    const importeTotal = numeroSeguro(
      total,
      'Total de devolución'
    )

    if (importeTotal <= 0) {
      throw new Error(
        'La devolución debe tener un importe mayor que cero.'
      )
    }

    if (
      total + BigInt(importeYaDevuelto(venta.id)) >
      BigInt(venta.total_centavos)
    ) {
      throw new Error(
        'El importe devuelto supera el total vendido.'
      )
    }

    if (
      metodo === 'EFECTIVO' &&
      efectivoEsperado(sesionActual) < total
    ) {
      throw new Error(
        'No hay efectivo esperado suficiente para reembolsar.'
      )
    }

    const fecha = new Date().toISOString()
    const motivo = entrada.motivo.trim()

    const autorizacion = db().prepare(`
      INSERT INTO autorizaciones (
        solicitante_id,
        autorizador_id,
        operacion,
        motivo,
        fecha
      )
      VALUES (?, ?, 'REGISTRAR_DEVOLUCION', ?, ?)
    `).run(
      solicitanteId,
      adminId,
      motivo,
      fecha
    )

    const autorizacionId =
      Number(autorizacion.lastInsertRowid)

    const devolucion = db().prepare(`
      INSERT INTO devoluciones (
        venta_id,
        usuario_id,
        autorizacion_id,
        fecha,
        motivo,
        total_centavos
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      venta.id,
      solicitanteId,
      autorizacionId,
      fecha,
      motivo,
      importeTotal
    )

    const devolucionId =
      Number(devolucion.lastInsertRowid)

    for (const item of preparados) {
      const { detalle, entrada: linea, importe } = item

      db().prepare(`
        INSERT INTO devolucion_detalles (
          devolucion_id,
          venta_detalle_id,
          cantidad,
          reingresa_inventario,
          importe_centavos
        )
        VALUES (?, ?, ?, ?, ?)
      `).run(
        devolucionId,
        detalle.id,
        linea.cantidad,
        linea.reingresaInventario ? 1 : 0,
        importe
      )

      if (!linea.reingresaInventario) {
        continue
      }

      const movimientoOriginal = db().prepare(`
        SELECT
          producto_id,
          cantidad_delta,
          costo_total_micro
        FROM movimientos_inventario
        WHERE venta_detalle_id = ?
          AND tipo = 'VENTA'
        LIMIT 1
      `).get(detalle.id) as MovimientoOriginal | undefined

      if (
        !movimientoOriginal ||
        movimientoOriginal.producto_id !==
          detalle.producto_id
      ) {
        throw new Error(
          'No se encontró el movimiento original de inventario.'
        )
      }

      const unidadesVendidas =
        BigInt(-movimientoOriginal.cantidad_delta)

      if (
        unidadesVendidas <= 0n ||
        unidadesVendidas % BigInt(detalle.cantidad) !== 0n
      ) {
        throw new Error(
          'No se puede determinar el consumo histórico.'
        )
      }

      const cantidadBase = numeroSeguro(
        (unidadesVendidas / BigInt(detalle.cantidad)) *
          BigInt(linea.cantidad),
        'Existencias devueltas'
      )

      const costoDevuelto = numeroSeguro(
        (
          BigInt(
            movimientoOriginal.costo_total_micro ?? 0
          ) * BigInt(linea.cantidad)
        ) / BigInt(detalle.cantidad),
        'Costo histórico'
      )

      const producto = db().prepare(`
        SELECT stock_base
        FROM productos
        WHERE id = ?
          AND tipo = 'PRODUCTO'
      `).get(detalle.producto_id) as {
        stock_base: number
      } | undefined

      if (!producto) {
        throw new Error(
          'El producto original ya no está disponible.'
        )
      }

      const stockNuevo = numeroSeguro(
        BigInt(producto.stock_base) +
          BigInt(cantidadBase),
        'Stock nuevo'
      )

      db().prepare(`
        INSERT INTO movimientos_inventario (
          producto_id,
          usuario_id,
          autorizacion_id,
          tipo,
          cantidad_delta,
          stock_anterior,
          stock_nuevo,
          costo_total_micro,
          venta_detalle_id,
          referencia_tipo,
          referencia_id,
          motivo,
          fecha
        )
        VALUES (
          ?, ?, ?, 'DEVOLUCION', ?, ?, ?, ?,
          ?, 'DEVOLUCION', ?, ?, ?
        )
      `).run(
        detalle.producto_id,
        solicitanteId,
        autorizacionId,
        cantidadBase,
        producto.stock_base,
        stockNuevo,
        costoDevuelto,
        detalle.id,
        devolucionId,
        motivo,
        fecha
      )
    }

    db().prepare(`
      INSERT INTO reembolsos (
        devolucion_id,
        metodo,
        importe_centavos,
        fecha
      )
      VALUES (?, ?, ?, ?)
    `).run(
      devolucionId,
      metodo,
      importeTotal,
      fecha
    )

    db().prepare(`
      INSERT INTO movimientos_caja (
        sesion_caja_id,
        usuario_id,
        tipo,
        metodo,
        importe_centavos,
        referencia_tipo,
        referencia_id,
        motivo,
        fecha
      )
      VALUES (
        ?, ?, 'REEMBOLSO', ?, ?,
        'DEVOLUCION', ?, ?, ?
      )
    `).run(
      sesionActual,
      solicitanteId,
      metodo,
      importeTotal,
      devolucionId,
      motivo,
      fecha
    )

    db().prepare(`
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
      VALUES (
        ?, ?, 'REGISTRAR_DEVOLUCION',
        'devoluciones', ?, NULL, ?, ?
      )
    `).run(
      solicitanteId,
      autorizacionId,
      devolucionId,
      JSON.stringify({
        ventaId: venta.id,
        folio: venta.folio,
        metodo,
        importeCentavos: importeTotal,
        autorizadorId: adminId,
        detalles: preparados.map((item) => ({
          ventaDetalleId: item.detalle.id,
          cantidad: item.entrada.cantidad,
          reingresaInventario:
            item.entrada.reingresaInventario
        }))
      }),
      fecha
    )

      return {
        ok: true as const,
        devolucionId,
        folioVenta: venta.folio,
        metodo,
        importeCentavos: importeTotal
      }
    })

    intentos.delete(webContentsId)
    return resultado
  } finally {
    autorizacionesEnCurso.delete(webContentsId)
  }
}

export function registrarIpcDevoluciones(): void {
  ipcMain.handle('returns:list', (event) => {
    sesionRequerida(event.sender.id)
    return listarVentasDevolucion()
  })

  ipcMain.handle(
    'returns:create',
    (event, entrada: Solicitud) =>
      registrarDevolucion(event.sender.id, entrada)
  )
}
