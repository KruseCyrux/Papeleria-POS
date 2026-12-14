
import { randomUUID } from 'node:crypto'
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'

type MetodoPago = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'

interface VentaInput {
  detalles: Array<{
    presentacionId: number
    cantidad: number
  }>
  metodo: MetodoPago
  recibidoCentavos?: number
  clienteId?: number | null
}

interface PresentacionFila {
  id: number
  producto_id: number
  codigo: string
  nombre_producto: string
  tipo: 'PRODUCTO' | 'SERVICIO'
  nombre_presentacion: string
  unidades_base: number
  precio_centavos: number
  codigo_barras: string | null
  producto_activo: number
  presentacion_activa: number
  costo_promedio_micro: number | null
  stock_base: number | null
}

interface MaterialFila {
  material_id: number
  cantidad_base: number
}

interface StockFila {
  id: number
  nombre: string
  stock_base: number
  costo_promedio_micro: number
  activo: number
  tipo: string
}

interface SesionFila {
  id: number
  estado: 'ABIERTA' | 'CERRADA'
  fecha_apertura: string
  fondo_inicial_centavos: number
  usuario_apertura: string
}

function db() {
  return getDatabase()
}

function entero(
  valor: unknown,
  nombre: string,
  minimo = 0
): number {
  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor < minimo
  ) {
    throw new Error(`${nombre} debe ser un entero válido.`)
  }

  return valor
}

function seguro(valor: bigint, nombre: string): number {
  if (
    valor < 0n ||
    valor > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error(`${nombre} excede el límite permitido.`)
  }

  return Number(valor)
}

function transaccion<T>(funcion: () => T): T {
  db().exec('BEGIN IMMEDIATE')

  try {
    const resultado = funcion()
    db().exec('COMMIT')
    return resultado
  } catch (error) {
    db().exec('ROLLBACK')
    throw error
  }
}

function sesionRequerida(webContentsId: number) {
  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    !['ADMINISTRADOR', 'CAJERO'].includes(sesion.rolActivo)
  ) {
    throw new Error(
      'Necesitas una sesión activa de Administrador o Cajero.'
    )
  }

  return sesion
}

function auditar(
  usuarioId: number,
  accion: string,
  entidad: string,
  entidadId: number,
  anterior: unknown,
  nuevo: unknown,
  fecha: string
): void {
  db().prepare(`
    INSERT INTO auditoria (
      usuario_id,
      accion,
      entidad,
      entidad_id,
      datos_anteriores,
      datos_nuevos,
      fecha
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    usuarioId,
    accion,
    entidad,
    entidadId,
    anterior === null ? null : JSON.stringify(anterior),
    nuevo === null ? null : JSON.stringify(nuevo),
    fecha
  )
}

// ==========================================
// CONSULTAS DE CAJA
// ==========================================

function buscarCajaAbierta(): SesionFila | undefined {
  return db().prepare(`
    SELECT
      s.id,
      s.estado,
      s.fecha_apertura,
      s.fondo_inicial_centavos,
      u.nombre AS usuario_apertura
    FROM sesiones_caja s
    INNER JOIN usuarios u
      ON u.id = s.usuario_apertura_id
    WHERE s.estado = 'ABIERTA'
    LIMIT 1
  `).get() as SesionFila | undefined
}

function efectivoEsperado(sesionId: number): number {
  const sesion = db().prepare(`
    SELECT fondo_inicial_centavos AS fondo
    FROM sesiones_caja
    WHERE id = ?
  `).get(sesionId) as { fondo: number } | undefined

  if (!sesion) {
    throw new Error('La jornada de caja no existe.')
  }

  const movimientos = db().prepare(`
    SELECT
      tipo,
      importe_centavos AS importe
    FROM movimientos_caja
    WHERE sesion_caja_id = ?
      AND metodo = 'EFECTIVO'
  `).all(sesionId) as Array<{
    tipo: string
    importe: number
  }>

  let total = BigInt(sesion.fondo)

  for (const movimiento of movimientos) {
    const importe = BigInt(movimiento.importe)

    if (
      ['VENTA', 'APORTACION', 'OTRA_ENTRADA'].includes(
        movimiento.tipo
      )
    ) {
      total += importe
    } else if (
      ['REEMBOLSO', 'RETIRO', 'OTRA_SALIDA'].includes(
        movimiento.tipo
      )
    ) {
      total -= importe
    } else {
      throw new Error(
        'Tipo de movimiento de caja desconocido.'
      )
    }
  }

  if (total < 0n) {
    throw new Error('El efectivo esperado es negativo.')
  }

  return seguro(total, 'Efectivo esperado')
}

function consultarCaja() {
  const caja = buscarCajaAbierta()

  if (!caja) return null

  const conteo = db().prepare(`
    SELECT COUNT(*) AS total
    FROM ventas
    WHERE sesion_caja_id = ?
      AND estado = 'CONFIRMADA'
  `).get(caja.id) as { total: number }

  return {
    id: caja.id,
    estado: caja.estado,
    fechaApertura: caja.fecha_apertura,
    fondoInicialCentavos: caja.fondo_inicial_centavos,
    usuarioApertura: caja.usuario_apertura,
    efectivoEsperadoCentavos: efectivoEsperado(caja.id),
    ventasConfirmadas: conteo.total
  }
}

// ==========================================
// APERTURA DE CAJA
// ==========================================

function abrirCaja(
  usuarioId: number,
  fondoInicialCentavos: number
) {
  const fondo = entero(
    fondoInicialCentavos,
    'Fondo inicial'
  )

  return transaccion(() => {
    if (buscarCajaAbierta()) {
      throw new Error(
        'Ya hay una jornada de caja abierta.'
      )
    }

    const fecha = new Date().toISOString()

    const resultado = db().prepare(`
      INSERT INTO sesiones_caja (
        usuario_apertura_id,
        fecha_apertura,
        fondo_inicial_centavos,
        estado
      )
      VALUES (?, ?, ?, 'ABIERTA')
    `).run(
      usuarioId,
      fecha,
      fondo
    )

    const id = Number(resultado.lastInsertRowid)

    auditar(
      usuarioId,
      'ABRIR_CAJA',
      'sesiones_caja',
      id,
      null,
      { fondoInicialCentavos: fondo },
      fecha
    )

    return { id }
  })
}

// ==========================================
// CIERRE DE CAJA
// ==========================================

function cerrarCaja(
  usuarioId: number,
  efectivoContadoCentavos: number
) {
  const contado = entero(
    efectivoContadoCentavos,
    'Efectivo contado'
  )

  return transaccion(() => {
    const caja = buscarCajaAbierta()

    if (!caja) {
      throw new Error('No hay una caja abierta.')
    }

    const esperado = efectivoEsperado(caja.id)
    const diferencia = contado - esperado

    if (!Number.isSafeInteger(diferencia)) {
      throw new Error('Diferencia fuera de rango.')
    }

    const fecha = new Date().toISOString()

    const resultado = db().prepare(`
      UPDATE sesiones_caja
      SET
        usuario_cierre_id = ?,
        fecha_cierre = ?,
        efectivo_esperado_centavos = ?,
        efectivo_contado_centavos = ?,
        diferencia_centavos = ?,
        estado = 'CERRADA'
      WHERE id = ?
        AND estado = 'ABIERTA'
    `).run(
      usuarioId,
      fecha,
      esperado,
      contado,
      diferencia,
      caja.id
    )

    if (resultado.changes !== 1) {
      throw new Error('No se pudo cerrar la caja.')
    }

    auditar(
      usuarioId,
      'CERRAR_CAJA',
      'sesiones_caja',
      caja.id,
      { estado: 'ABIERTA' },
      {
        estado: 'CERRADA',
        efectivoEsperadoCentavos: esperado,
        efectivoContadoCentavos: contado,
        diferenciaCentavos: diferencia
      },
      fecha
    )

    return {
      sesionId: caja.id,
      efectivoEsperadoCentavos: esperado,
      efectivoContadoCentavos: contado,
      diferenciaCentavos: diferencia
    }
  })
}

// ==========================================
// CATÁLOGO PARA VENTAS
// ==========================================

function listarPresentaciones() {
  const filas = db().prepare(`
    SELECT
      pp.id,
      pp.producto_id,
      p.codigo,
      p.nombre AS nombre_producto,
      p.tipo,
      pp.nombre AS nombre_presentacion,
      pp.unidades_base,
      pp.precio_centavos,
      pp.codigo_barras,
      p.activo AS producto_activo,
      pp.activo AS presentacion_activa,
      p.costo_promedio_micro,
      p.stock_base
    FROM presentaciones_producto pp
    INNER JOIN productos p
      ON p.id = pp.producto_id
    WHERE p.activo = 1
      AND pp.activo = 1
    ORDER BY
      p.nombre COLLATE NOCASE,
      pp.id
  `).all() as unknown as PresentacionFila[]

  return filas.map((fila) => ({
    id: fila.id,
    productoId: fila.producto_id,
    codigo: fila.codigo,
    nombreProducto: fila.nombre_producto,
    tipo: fila.tipo,
    nombrePresentacion: fila.nombre_presentacion,
    unidadesBase: fila.unidades_base,
    precioCentavos: fila.precio_centavos,
    codigoBarras: fila.codigo_barras ?? ''
  }))
}

function obtenerPresentacion(
  presentacionId: number
): PresentacionFila {
  const fila = db().prepare(`
    SELECT
      pp.id,
      pp.producto_id,
      p.codigo,
      p.nombre AS nombre_producto,
      p.tipo,
      pp.nombre AS nombre_presentacion,
      pp.unidades_base,
      pp.precio_centavos,
      pp.codigo_barras,
      p.activo AS producto_activo,
      pp.activo AS presentacion_activa,
      p.costo_promedio_micro,
      p.stock_base
    FROM presentaciones_producto pp
    INNER JOIN productos p
      ON p.id = pp.producto_id
    WHERE pp.id = ?
  `).get(presentacionId) as PresentacionFila | undefined

  if (
    !fila ||
    fila.producto_activo !== 1 ||
    fila.presentacion_activa !== 1
  ) {
    throw new Error(
      'Una presentación ya no está disponible.'
    )
  }

  return fila
}

// ==========================================
// MATERIALES DE SERVICIOS
// ==========================================

function obtenerMateriales(
  servicioId: number
): MaterialFila[] {
  return db().prepare(`
    SELECT
      material_id,
      cantidad_base
    FROM servicio_materiales
    WHERE servicio_id = ?
      AND activo = 1
  `).all(servicioId) as unknown as MaterialFila[]
}

// ==========================================
// EXISTENCIAS
// ==========================================

function obtenerStock(
  productoId: number
): StockFila {
  const fila = db().prepare(`
    SELECT
      id,
      nombre,
      tipo,
      activo,
      stock_base,
      costo_promedio_micro
    FROM productos
    WHERE id = ?
  `).get(productoId) as StockFila | undefined

  if (!fila || fila.tipo !== 'PRODUCTO') {
    throw new Error(
      'Material o producto inexistente.'
    )
  }

  if (fila.activo !== 1) {
    throw new Error(
      `El producto ${fila.nombre} está inactivo.`
    )
  }

  return fila
}

// ==========================================
// MOVIMIENTOS DE INVENTARIO
// ==========================================

function registrarMovimientoInventario(
  productoId: number,
  usuarioId: number,
  tipo: 'VENTA' | 'CONSUMO_SERVICIO',
  cantidad: number,
  costoTotalMicro: number,
  detalleId: number,
  fecha: string
): void {
  const producto = obtenerStock(productoId)

  const anterior = producto.stock_base
  const nuevo = anterior - cantidad

  if (
    !Number.isSafeInteger(nuevo) ||
    nuevo < 0
  ) {
    throw new Error(
      `Existencias insuficientes de ${producto.nombre}.`
    )
  }

  db().prepare(`
    INSERT INTO movimientos_inventario (
      producto_id,
      usuario_id,
      tipo,
      cantidad_delta,
      stock_anterior,
      stock_nuevo,
      costo_total_micro,
      venta_detalle_id,
      motivo,
      fecha
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    productoId,
    usuarioId,
    tipo,
    -cantidad,
    anterior,
    nuevo,
    costoTotalMicro,
    detalleId,
    tipo === 'VENTA'
      ? 'Salida por venta'
      : 'Consumo de material en servicio',
    fecha
  )
}

// ==========================================
// CLIENTE OPCIONAL DE LA VENTA
// ETAPA 30
// ==========================================

function validarClienteVenta(
  clienteId: unknown
): number | null {
  if (
    clienteId === undefined ||
    clienteId === null
  ) {
    return null
  }

  const id = entero(clienteId, 'Cliente', 1)

  const cliente = db().prepare(`
    SELECT
      id,
      activo
    FROM clientes
    WHERE id = ?
    LIMIT 1
  `).get(id) as {
    id: number
    activo: number
  } | undefined

  if (!cliente) {
    throw new Error(
      'El cliente seleccionado no existe.'
    )
  }

  if (cliente.activo !== 1) {
    throw new Error(
      'No puedes vender a un cliente inactivo.'
    )
  }

  return cliente.id
}

// ==========================================
// CONFIRMAR VENTA
// ==========================================

function confirmarVenta(
  usuarioId: number,
  entrada: VentaInput
) {
  if (
    !entrada ||
    !Array.isArray(entrada.detalles) ||
    entrada.detalles.length < 1 ||
    entrada.detalles.length > 100
  ) {
    throw new Error(
      'Agrega entre 1 y 100 artículos.'
    )
  }

  if (
    !['EFECTIVO', 'TARJETA', 'TRANSFERENCIA'].includes(
      entrada.metodo
    )
  ) {
    throw new Error('Método de pago inválido.')
  }

  const usados = new Set<number>()

  const lineas = entrada.detalles.map((linea) => {
    const presentacionId = entero(
      linea.presentacionId,
      'Presentación',
      1
    )

    const cantidad = entero(
      linea.cantidad,
      'Cantidad',
      1
    )

    if (usados.has(presentacionId)) {
      throw new Error(
        'No repitas una presentación en la venta.'
      )
    }

    usados.add(presentacionId)

    return {
      presentacionId,
      cantidad
    }
  })

  return transaccion(() => {
    // Validar el cliente dentro de la transacción.
    // null significa Público en general.
    const clienteId = validarClienteVenta(
      entrada.clienteId
    )

    const caja = buscarCajaAbierta()

    if (!caja) {
      throw new Error(
        'Abre una jornada de caja antes de realizar ventas.'
      )
    }

    // ======================================
    // PREPARAR LÍNEAS
    // ======================================

    const preparados = lineas.map((linea) => {
      const presentacion = obtenerPresentacion(
        linea.presentacionId
      )

      const subtotal = seguro(
        BigInt(linea.cantidad) *
          BigInt(presentacion.precio_centavos),
        'Subtotal'
      )

      return {
        ...linea,
        presentacion,
        subtotal
      }
    })

    const total = seguro(
      preparados.reduce(
        (suma, linea) =>
          suma + BigInt(linea.subtotal),
        0n
      ),
      'Total de venta'
    )

    if (total <= 0) {
      throw new Error(
        'El total de la venta debe ser mayor que cero.'
      )
    }

    // ======================================
    // VALIDAR PAGO
    // ======================================

    const recibido = entrada.metodo === 'EFECTIVO'
      ? entero(
          entrada.recibidoCentavos,
          'Efectivo recibido'
        )
      : null

    if (
      recibido !== null &&
      recibido < total
    ) {
      throw new Error(
        'El efectivo recibido es insuficiente.'
      )
    }

    const cambio = recibido === null
      ? 0
      : recibido - total

    // ======================================
    // VALIDAR CONSUMOS ACUMULADOS
    // ======================================

    const consumos = new Map<number, bigint>()

    function acumular(
      productoId: number,
      cantidad: bigint
    ): void {
      consumos.set(
        productoId,
        (consumos.get(productoId) ?? 0n) + cantidad
      )
    }

    for (const linea of preparados) {
      const p = linea.presentacion

      if (p.tipo === 'PRODUCTO') {
        acumular(
          p.producto_id,
          BigInt(p.unidades_base) *
            BigInt(linea.cantidad)
        )
      } else {
        const materiales = obtenerMateriales(
          p.producto_id
        )

        for (const material of materiales) {
          acumular(
            material.material_id,
            BigInt(material.cantidad_base) *
              BigInt(linea.cantidad)
          )
        }
      }
    }

    for (
      const [productoId, cantidad]
      of consumos
    ) {
      const producto = obtenerStock(productoId)

      if (
        cantidad > BigInt(producto.stock_base)
      ) {
        throw new Error(
          `No hay existencias suficientes de ${producto.nombre}.`
        )
      }
    }

    // ======================================
    // CREAR VENTA
    // ======================================

    const fecha = new Date().toISOString()

    const folio =
      `VTA-${randomUUID()
        .replaceAll('-', '')
        .slice(0, 16)
        .toUpperCase()}`

    const ventaResultado = db().prepare(`
      INSERT INTO ventas (
        folio,
        usuario_id,
        sesion_caja_id,
        fecha,
        estado,
        total_centavos,
        cliente_id
      )
      VALUES (?, ?, ?, ?, 'CONFIRMADA', ?, ?)
    `).run(
      folio,
      usuarioId,
      caja.id,
      fecha,
      total,
      clienteId
    )

    const ventaId = Number(
      ventaResultado.lastInsertRowid
    )

    // ======================================
    // DETALLES Y DESCUENTO DE INVENTARIO
    // ======================================

    for (const linea of preparados) {
      const p = linea.presentacion

      let costoLinea = 0n

      if (p.tipo === 'PRODUCTO') {
        costoLinea =
          BigInt(p.costo_promedio_micro ?? 0) *
          BigInt(p.unidades_base) *
          BigInt(linea.cantidad)
      } else {
        const materiales = obtenerMateriales(
          p.producto_id
        )

        for (const material of materiales) {
          const stock = obtenerStock(
            material.material_id
          )

          costoLinea +=
            BigInt(stock.costo_promedio_micro) *
            BigInt(material.cantidad_base) *
            BigInt(linea.cantidad)
        }
      }

      const costoTotalMicro = seguro(
        costoLinea,
        'Costo de línea'
      )

      const descripcion =
        `${p.nombre_producto} - ${p.nombre_presentacion}`

      const detalleResultado = db().prepare(`
        INSERT INTO venta_detalles (
          venta_id,
          presentacion_id,
          cantidad,
          unidades_base_historicas,
          descripcion_historica,
          precio_unitario_centavos,
          subtotal_centavos,
          costo_total_micro
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        ventaId,
        p.id,
        linea.cantidad,
        p.unidades_base,
        descripcion,
        p.precio_centavos,
        linea.subtotal,
        costoTotalMicro
      )

      const detalleId = Number(
        detalleResultado.lastInsertRowid
      )

      if (p.tipo === 'PRODUCTO') {
        const cantidadBase = seguro(
          BigInt(p.unidades_base) *
            BigInt(linea.cantidad),
          'Cantidad vendida'
        )

        registrarMovimientoInventario(
          p.producto_id,
          usuarioId,
          'VENTA',
          cantidadBase,
          costoTotalMicro,
          detalleId,
          fecha
        )
      } else {
        const materiales = obtenerMateriales(
          p.producto_id
        )

        for (const material of materiales) {
          const cantidadBase = seguro(
            BigInt(material.cantidad_base) *
              BigInt(linea.cantidad),
            'Material consumido'
          )

          const stock = obtenerStock(
            material.material_id
          )

          const costoMaterial = seguro(
            BigInt(cantidadBase) *
              BigInt(stock.costo_promedio_micro),
            'Costo de material'
          )

          registrarMovimientoInventario(
            material.material_id,
            usuarioId,
            'CONSUMO_SERVICIO',
            cantidadBase,
            costoMaterial,
            detalleId,
            fecha
          )
        }
      }
    }

    // ======================================
    // REGISTRAR PAGO
    // ======================================

    db().prepare(`
      INSERT INTO venta_pagos (
        venta_id,
        metodo,
        importe_centavos,
        recibido_centavos,
        cambio_centavos
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      ventaId,
      entrada.metodo,
      total,
      recibido,
      recibido === null ? null : cambio
    )

    // ======================================
    // REGISTRAR MOVIMIENTO DE CAJA
    // ======================================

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
      VALUES (?, ?, 'VENTA', ?, ?, 'VENTA', ?, ?, ?)
    `).run(
      caja.id,
      usuarioId,
      entrada.metodo,
      total,
      ventaId,
      `Cobro de venta ${folio}`,
      fecha
    )

    // ======================================
    // AUDITORÍA
    // ======================================

    auditar(
      usuarioId,
      'CONFIRMAR_VENTA',
      'ventas',
      ventaId,
      null,
      {
        folio,
        clienteId,
        totalCentavos: total,
        metodo: entrada.metodo,
        cambioCentavos: cambio,
        sesionCajaId: caja.id,
        detalles: lineas
      },
      fecha
    )

    return {
      id: ventaId,
      folio,
      totalCentavos: total,
      recibidoCentavos: recibido,
      cambioCentavos: cambio
    }
  })
}

// ==========================================
// HISTORIAL DE VENTAS
// ==========================================

function listarVentas() {
  return db().prepare(`
    SELECT
      v.id,
      v.folio,
      v.fecha,
      u.nombre AS usuario,
      v.total_centavos AS totalCentavos,
      vp.metodo,
      v.estado
    FROM ventas v
    INNER JOIN usuarios u
      ON u.id = v.usuario_id
    INNER JOIN venta_pagos vp
      ON vp.venta_id = v.id
    ORDER BY v.id DESC
    LIMIT 100
  `).all()
}

// ==========================================
// REGISTRO DE CANALES IPC
// ==========================================

export function registrarIpcVentasCaja(): void {
  // Consultar caja activa
  ipcMain.handle('cash:current', (event) => {
    sesionRequerida(event.sender.id)
    return consultarCaja()
  })

  // Abrir caja
  ipcMain.handle(
    'cash:open',
    (event, fondoInicialCentavos: number) => {
      const sesion = sesionRequerida(event.sender.id)

      return abrirCaja(
        sesion.id,
        fondoInicialCentavos
      )
    }
  )

  // Cerrar caja
  ipcMain.handle(
    'cash:close',
    (event, efectivoContadoCentavos: number) => {
      const sesion = sesionRequerida(event.sender.id)

      return cerrarCaja(
        sesion.id,
        efectivoContadoCentavos
      )
    }
  )

  // Obtener catálogo para ventas
  ipcMain.handle('sales:catalog', (event) => {
    sesionRequerida(event.sender.id)
    return listarPresentaciones()
  })

  // Confirmar una venta
  ipcMain.handle(
    'sales:confirm',
    (event, datos: VentaInput) => {
      const sesion = sesionRequerida(event.sender.id)

      return confirmarVenta(
        sesion.id,
        datos
      )
    }
  )

  // Consultar ventas recientes
  ipcMain.handle('sales:recent', (event) => {
    sesionRequerida(event.sender.id)
    return listarVentas()
  })
}
