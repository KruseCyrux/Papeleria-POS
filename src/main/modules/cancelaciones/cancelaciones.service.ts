import { scryptSync, timingSafeEqual } from 'node:crypto'
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'

interface SolicitudCancelacion {
  ventaId: number
  motivo: string
  articulosDevueltos: boolean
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
  metodo: string
  importe_centavos: number
}

interface DetalleFila {
  id: number
  cantidad: number
  unidades_base_historicas: number | null
  subtotal_centavos: number
  costo_total_micro: number
  producto_id: number
  tipo_producto: string
}

interface MovimientoOriginal {
  id: number
  producto_id: number
  cantidad_delta: number
  costo_total_micro: number | null
  venta_detalle_id: number
}

interface UsuarioFila {
  id: number
  username: string
  password_hash: string
  activo: number
}

interface SesionOperador {
  id: number
  rolActivo: string
}

type Sqlite = ReturnType<typeof getDatabase>

const intentos = new Map<number, {
  fallos: number
  bloqueadoHasta: number
}>()

function db(): Sqlite {
  return getDatabase()
}

function verificarPassword(
  password: string,
  almacenado: string
): boolean {
  // Compatibilidad con el formato:
  // scrypt$16384$8$1$saltHex$hashHex
  const partes = almacenado.split('$')

  if (
    partes.length !== 6 ||
    partes[0] !== 'scrypt' ||
    partes[1] !== '16384' ||
    partes[2] !== '8' ||
    partes[3] !== '1'
  ) {
    return false
  }

  const salt = partes[4]
  const hashHex = partes[5]

  if (
    !/^[0-9a-f]{32}$/i.test(salt) ||
    !/^[0-9a-f]{128}$/i.test(hashHex)
  ) {
    return false
  }

  const esperado = Buffer.from(hashHex, 'hex')

  // Admitimos las dos codificaciones usadas
  // en los servicios anteriores. No se modifica
  // ningún hash guardado.
  const candidatos: Array<string | Buffer> = [
    salt,
    Buffer.from(salt, 'hex')
  ]

  for (const candidato of candidatos) {
    const resultado = scryptSync(
      password,
      candidato,
      64,
      {
        N: 16384,
        r: 8,
        p: 1,
        maxmem: 64 * 1024 * 1024
      }
    )

    if (timingSafeEqual(resultado, esperado)) {
      return true
    }
  }

  return false
}

function comprobarIntentos(contenidoId: number): void {
  const estado = intentos.get(contenidoId)
  if (!estado) return

  if (estado.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos de autorización. Intenta más tarde.'
    )
  }

  if (
    estado.bloqueadoHasta !== 0 &&
    estado.bloqueadoHasta <= Date.now()
  ) {
    intentos.delete(contenidoId)
  }
}

function registrarFallo(contenidoId: number): void {
  const anterior = intentos.get(contenidoId)
  const fallos = (anterior?.fallos ?? 0) + 1

  intentos.set(contenidoId, {
    fallos,
    bloqueadoHasta:
      fallos >= 5 ? Date.now() + 5 * 60_000 : 0
  })
}

function operadorRequerido(
  contenidoId: number
): SesionOperador {
  const sesion = obtenerSesion(contenidoId)

  if (
    !sesion ||
    !['CAJERO', 'ADMINISTRADOR'].includes(
      sesion.rolActivo
    )
  ) {
    throw new Error('Debes iniciar sesión.')
  }

  return {
    id: sesion.id,
    rolActivo: sesion.rolActivo
  }
}

function validarSolicitud(
  entrada: SolicitudCancelacion
): void {
  if (
    !entrada ||
    !Number.isSafeInteger(entrada.ventaId) ||
    entrada.ventaId < 1
  ) {
    throw new Error('Venta inválida.')
  }

  if (
    typeof entrada.motivo !== 'string' ||
    entrada.motivo.trim().length < 10 ||
    entrada.motivo.trim().length > 500
  ) {
    throw new Error(
      'Escribe un motivo de entre 10 y 500 caracteres.'
    )
  }

  if (entrada.articulosDevueltos !== true) {
    throw new Error(
      'Confirma que recibiste todos los artículos físicos.'
    )
  }

  if (
    !entrada.autorizador ||
    typeof entrada.autorizador.username !== 'string' ||
    typeof entrada.autorizador.password !== 'string'
  ) {
    throw new Error(
      'Se necesita autorización administrativa.'
    )
  }
}

function obtenerAutorizador(
  contenidoId: number,
  username: string,
  password: string
): UsuarioFila {
  comprobarIntentos(contenidoId)

  if (
    username.length < 1 ||
    username.length > 100 ||
    password.length < 1 ||
    password.length > 128
  ) {
    registrarFallo(contenidoId)
    throw new Error('Credenciales de autorización inválidas.')
  }

  const usuario = db().prepare(`
    SELECT
      u.id,
      u.username,
      u.password_hash,
      u.activo
    FROM usuarios u
    WHERE u.username = ?
      AND u.activo = 1
      AND EXISTS (
        SELECT 1
        FROM usuario_roles r
        WHERE r.usuario_id = u.id
          AND r.rol = 'ADMINISTRADOR'
      )
  `).get(username.trim()) as UsuarioFila | undefined

  if (
    !usuario ||
    !verificarPassword(password, usuario.password_hash)
  ) {
    registrarFallo(contenidoId)
    throw new Error(
      'No se pudo verificar al Administrador.'
    )
  }

  intentos.delete(contenidoId)

  return usuario
}

function efectivoEsperado(sesionId: number): bigint {
  const fila = db().prepare(`
    SELECT fondo_inicial_centavos AS fondo
    FROM sesiones_caja
    WHERE id = ?
      AND estado = 'ABIERTA'
  `).get(sesionId) as { fondo: number } | undefined

  if (!fila) {
    throw new Error('La jornada de caja está cerrada.')
  }

  let esperado = BigInt(fila.fondo)

  const movimientos = db().prepare(`
    SELECT tipo, importe_centavos AS importe
    FROM movimientos_caja
    WHERE sesion_caja_id = ?
      AND metodo = 'EFECTIVO'
  `).all(sesionId) as Array<{
    tipo: string
    importe: number
  }>

  for (const movimiento of movimientos) {
    const importe = BigInt(movimiento.importe)

    switch (movimiento.tipo) {
      case 'VENTA':
      case 'APORTACION':
      case 'OTRA_ENTRADA':
        esperado += importe
        break

      case 'REEMBOLSO':
      case 'RETIRO':
      case 'OTRA_SALIDA':
        esperado -= importe
        break

      default:
        throw new Error(
          'Existe un movimiento de caja no reconocido.'
        )
    }
  }

  return esperado
}

function listarVentasCancelables() {
  return db().prepare(`
    SELECT
      v.id,
      v.folio,
      v.fecha,
      v.total_centavos AS totalCentavos,
      u.nombre AS vendedor
    FROM ventas v
    INNER JOIN usuarios u ON u.id = v.usuario_id
    INNER JOIN sesiones_caja s
      ON s.id = v.sesion_caja_id
    WHERE v.estado = 'CONFIRMADA'
      AND s.estado = 'ABIERTA'
      AND NOT EXISTS (
        SELECT 1
        FROM venta_pagos p
        WHERE p.venta_id = v.id
          AND p.metodo <> 'EFECTIVO'
      )
      AND EXISTS (
        SELECT 1
        FROM venta_pagos p
        WHERE p.venta_id = v.id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM devoluciones d
        WHERE d.venta_id = v.id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM venta_detalles vd
        INNER JOIN presentaciones_producto pp
          ON pp.id = vd.presentacion_id
        INNER JOIN productos pr
          ON pr.id = pp.producto_id
        WHERE vd.venta_id = v.id
          AND pr.tipo <> 'PRODUCTO'
      )
    ORDER BY v.id DESC
    LIMIT 100
  `).all()
}

function detallesVenta(ventaId: number): DetalleFila[] {
  return db().prepare(`
    SELECT
      vd.id,
      vd.cantidad,
      vd.unidades_base_historicas,
      vd.subtotal_centavos,
      vd.costo_total_micro,
      pp.producto_id,
      pr.tipo AS tipo_producto
    FROM venta_detalles vd
    INNER JOIN presentaciones_producto pp
      ON pp.id = vd.presentacion_id
    INNER JOIN productos pr
      ON pr.id = pp.producto_id
    WHERE vd.venta_id = ?
    ORDER BY vd.id
  `).all(ventaId) as DetalleFila[]
}

function movimientosVenta(
  ventaId: number
): MovimientoOriginal[] {
  return db().prepare(`
    SELECT
      m.id,
      m.producto_id,
      m.cantidad_delta,
      m.costo_total_micro,
      m.venta_detalle_id
    FROM movimientos_inventario m
    INNER JOIN venta_detalles vd
      ON vd.id = m.venta_detalle_id
    WHERE vd.venta_id = ?
      AND m.tipo = 'VENTA'
    ORDER BY m.id
  `).all(ventaId) as MovimientoOriginal[]
}

function transaccion<T>(accion: () => T): T {
  db().exec('BEGIN IMMEDIATE')

  try {
    const resultado = accion()
    db().exec('COMMIT')
    return resultado
  } catch (error) {
    db().exec('ROLLBACK')
    throw error
  }
}

function cancelarVenta(
  contenidoId: number,
  entrada: SolicitudCancelacion
) {
  const operador = operadorRequerido(contenidoId)
  validarSolicitud(entrada)

  const autorizador = obtenerAutorizador(
    contenidoId,
    entrada.autorizador.username,
    entrada.autorizador.password
  )

  return transaccion(() => {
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

    if (!venta || venta.estado !== 'CONFIRMADA') {
      throw new Error(
        'La venta no existe o ya no se puede cancelar.'
      )
    }

    const caja = db().prepare(`
      SELECT id
      FROM sesiones_caja
      WHERE id = ?
        AND estado = 'ABIERTA'
    `).get(venta.sesion_caja_id)

    if (!caja) {
      throw new Error(
        'Solo se cancelan ventas de la jornada abierta.'
      )
    }

    const pagos = db().prepare(`
      SELECT metodo, importe_centavos
      FROM venta_pagos
      WHERE venta_id = ?
    `).all(venta.id) as PagoFila[]

    if (
      pagos.length !== 1 ||
      pagos[0].metodo !== 'EFECTIVO' ||
      pagos[0].importe_centavos !== venta.total_centavos
    ) {
      throw new Error(
        'Esta venta requiere un proceso de devolución diferente.'
      )
    }

    if (
      !Number.isSafeInteger(venta.total_centavos) ||
      venta.total_centavos <= 0
    ) {
      throw new Error('El importe de la venta no es válido.')
    }

    const devolucionAnterior = db().prepare(`
      SELECT id
      FROM devoluciones
      WHERE venta_id = ?
      LIMIT 1
    `).get(venta.id)

    if (devolucionAnterior) {
      throw new Error(
        'La venta ya tiene una devolución registrada.'
      )
    }

    const detalles = detallesVenta(venta.id)
    const originales = movimientosVenta(venta.id)

    if (
      detalles.length === 0 ||
      detalles.some(d =>
        d.tipo_producto !== 'PRODUCTO' ||
        d.unidades_base_historicas === null
      ) ||
      originales.length !== detalles.length
    ) {
      throw new Error(
        'La venta tiene detalles que requieren revisión.'
      )
    }

    const porDetalle = new Map(
      originales.map(m => [m.venta_detalle_id, m])
    )

    for (const detalle of detalles) {
      const original = porDetalle.get(detalle.id)

      if (
        !original ||
        original.producto_id !== detalle.producto_id ||
        original.cantidad_delta !==
          -detalle.cantidad *
            detalle.unidades_base_historicas!
      ) {
        throw new Error(
          'No coincide el historial de inventario de la venta.'
        )
      }
    }

    if (
      efectivoEsperado(venta.sesion_caja_id) <
      BigInt(venta.total_centavos)
    ) {
      throw new Error(
        'El efectivo esperado es insuficiente para reembolsar.'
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
      VALUES (?, ?, 'CANCELAR_VENTA', ?, ?)
    `).run(
      operador.id,
      autorizador.id,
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
      operador.id,
      autorizacionId,
      fecha,
      motivo,
      venta.total_centavos
    )

    const devolucionId =
      Number(devolucion.lastInsertRowid)

    for (const detalle of detalles) {
      db().prepare(`
        INSERT INTO devolucion_detalles (
          devolucion_id,
          venta_detalle_id,
          cantidad,
          reingresa_inventario,
          importe_centavos
        )
        VALUES (?, ?, ?, 1, ?)
      `).run(
        devolucionId,
        detalle.id,
        detalle.cantidad,
        detalle.subtotal_centavos
      )

      const original = porDetalle.get(detalle.id)!

      const producto = db().prepare(`
        SELECT stock_base
        FROM productos
        WHERE id = ?
          AND tipo = 'PRODUCTO'
      `).get(original.producto_id) as
        { stock_base: number } | undefined

      if (!producto) {
        throw new Error('Producto original no disponible.')
      }

      const restituidas = -original.cantidad_delta
      const nuevoStock =
        BigInt(producto.stock_base) + BigInt(restituidas)

      if (nuevoStock > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error('El stock supera el límite permitido.')
      }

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
          ?, ?, ?, 'CANCELACION', ?, ?, ?, ?, ?,
          'DEVOLUCION', ?, ?, ?
        )
      `).run(
        original.producto_id,
        operador.id,
        autorizacionId,
        restituidas,
        producto.stock_base,
        Number(nuevoStock),
        original.costo_total_micro ?? 0,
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
      VALUES (?, 'EFECTIVO', ?, ?)
    `).run(
      devolucionId,
      venta.total_centavos,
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
        ?, ?, 'REEMBOLSO', 'EFECTIVO', ?,
        'DEVOLUCION', ?, ?, ?
      )
    `).run(
      venta.sesion_caja_id,
      operador.id,
      venta.total_centavos,
      devolucionId,
      motivo,
      fecha
    )

    const cambioEstado = db().prepare(`
      UPDATE ventas
      SET estado = 'CANCELADA'
      WHERE id = ?
        AND estado = 'CONFIRMADA'
    `).run(venta.id)

    if (cambioEstado.changes !== 1) {
      throw new Error(
        'No fue posible actualizar el estado de la venta.'
      )
    }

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
        ?, ?, 'CANCELAR_VENTA', 'ventas', ?, ?, ?, ?
      )
    `).run(
      operador.id,
      autorizacionId,
      venta.id,
      JSON.stringify({ estado: 'CONFIRMADA' }),
      JSON.stringify({
        estado: 'CANCELADA',
        devolucionId,
        reembolsoCentavos: venta.total_centavos,
        motivo,
        autorizadorId: autorizador.id
      }),
      fecha
    )

    return {
      ok: true as const,
      folio: venta.folio,
      devolucionId,
      reembolsoCentavos: venta.total_centavos
    }
  })
}

export function registrarIpcCancelaciones(): void {
  ipcMain.handle(
    'cancellations:list',
    event => {
      operadorRequerido(event.sender.id)
      return listarVentasCancelables()
    }
  )

  ipcMain.handle(
    'cancellations:confirm',
    (event, entrada: SolicitudCancelacion) =>
      cancelarVenta(event.sender.id, entrada)
  )
}
