import { randomUUID } from 'node:crypto'
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import {
  exigirRol,
  obtenerSesion
} from '../auth/session.service'

type EstadoCompra = 'BORRADOR' | 'RECIBIDA' | 'ANULADA'

interface ProveedorInput {
  id?: number
  nombre: string
  telefono: string
  correo: string
  direccion: string
  activo: boolean
}

interface LineaInput {
  productoId: number
  cantidadBase: number
  costoTotalCentavos: number
}

interface CompraInput {
  proveedorId: number
  fechaCompra: string
  detalles: LineaInput[]
}

interface ProductoFila {
  id: number
  codigo: string
  nombre: string
  tipo: string
  unidad_base: string | null
  stock_base: number | null
  costo_promedio_micro: number | null
  activo: number
}

interface CompraFila {
  id: number
  folio: string
  proveedor_id: number
  proveedor_nombre: string
  usuario_nombre: string
  fecha_compra: string
  fecha_recepcion: string | null
  estado: EstadoCompra
  total_centavos: number
}

interface DetalleFila {
  id: number
  compra_id: number
  producto_id: number
  codigo: string
  nombre: string
  unidad_base: string
  cantidad_base: number
  costo_total_centavos: number
  costo_unitario_micro: number
}

function db() {
  return getDatabase()
}

function entero(
  valor: unknown,
  campo: string,
  minimo = 0
): number {
  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor < minimo
  ) {
    throw new Error(`${campo} debe ser un entero válido.`)
  }

  return valor
}

function texto(
  valor: unknown,
  campo: string,
  maximo: number,
  requerido = false
): string {
  if (typeof valor !== 'string') {
    throw new Error(`${campo} no es válido.`)
  }

  const resultado = valor.trim()

  if (
    resultado.length > maximo ||
    (requerido && !resultado)
  ) {
    throw new Error(`${campo} no tiene una longitud válida.`)
  }

  return resultado
}

function numeroSeguro(valor: bigint, campo: string): number {
  if (
    valor < 0n ||
    valor > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error(`${campo} excede el límite permitido.`)
  }

  return Number(valor)
}

function dividirRedondeando(
  numerador: bigint,
  denominador: bigint
): bigint {
  if (denominador <= 0n) {
    throw new Error('No se puede dividir entre cero.')
  }

  // Redondeo al micro-MXN más cercano.
  return (numerador + denominador / 2n) / denominador
}

function transaccion<T>(trabajo: () => T): T {
  db().exec('BEGIN IMMEDIATE')

  try {
    const resultado = trabajo()
    db().exec('COMMIT')
    return resultado
  } catch (error) {
    db().exec('ROLLBACK')
    throw error
  }
}

function auditar(
  usuarioId: number,
  accion: string,
  entidad: string,
  entidadId: number,
  anterior: unknown,
  nuevo: unknown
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
    new Date().toISOString()
  )
}

function obtenerProducto(id: number): ProductoFila {
  const producto = db().prepare(`
    SELECT
      id, codigo, nombre, tipo, unidad_base,
      stock_base, costo_promedio_micro, activo
    FROM productos
    WHERE id = ?
  `).get(id) as ProductoFila | undefined

  if (!producto || producto.tipo !== 'PRODUCTO') {
    throw new Error('El producto físico no existe.')
  }

  return producto
}

function obtenerProveedor(id: number) {
  const resultado = db().prepare(`
    SELECT id, nombre, activo
    FROM proveedores
    WHERE id = ?
  `).get(id) as {
    id: number
    nombre: string
    activo: number
  } | undefined

  if (!resultado) {
    throw new Error('El proveedor no existe.')
  }

  return resultado
}

function listarProveedores() {
  const filas = db().prepare(`
    SELECT id, nombre, telefono, correo, direccion, activo
    FROM proveedores
    ORDER BY nombre COLLATE NOCASE, id
  `).all() as Array<{
    id: number
    nombre: string
    telefono: string | null
    correo: string | null
    direccion: string | null
    activo: number
  }>

  return filas.map((fila) => ({
    id: fila.id,
    nombre: fila.nombre,
    telefono: fila.telefono ?? '',
    correo: fila.correo ?? '',
    direccion: fila.direccion ?? '',
    activo: fila.activo === 1
  }))
}

function guardarProveedor(
  usuarioId: number,
  entrada: ProveedorInput
): { id: number } {
  if (!entrada || typeof entrada !== 'object') {
    throw new Error('Datos de proveedor inválidos.')
  }

  const nombre = texto(entrada.nombre, 'Nombre', 150, true)
  const telefono = texto(entrada.telefono, 'Teléfono', 40)
  const correo = texto(entrada.correo, 'Correo', 254)
  const direccion = texto(
    entrada.direccion, 'Dirección', 500
  )

  if (
    correo &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
  ) {
    throw new Error('Correo electrónico inválido.')
  }

  if (typeof entrada.activo !== 'boolean') {
    throw new Error('Estado de proveedor inválido.')
  }

  const idEdicion = entrada.id === undefined
    ? null
    : entero(entrada.id, 'ID del proveedor', 1)

  return transaccion(() => {
    const datos = {
      nombre,
      telefono,
      correo,
      direccion,
      activo: entrada.activo
    }

    if (idEdicion !== null) {
      const anterior = db().prepare(`
        SELECT *
        FROM proveedores
        WHERE id = ?
      `).get(idEdicion)

      if (!anterior) {
        throw new Error('Proveedor no encontrado.')
      }

      db().prepare(`
        UPDATE proveedores
        SET nombre = ?,
            telefono = ?,
            correo = ?,
            direccion = ?,
            activo = ?
        WHERE id = ?
      `).run(
        nombre,
        telefono || null,
        correo || null,
        direccion || null,
        entrada.activo ? 1 : 0,
        idEdicion
      )

      auditar(
        usuarioId,
        'ACTUALIZAR_PROVEEDOR',
        'proveedores',
        idEdicion,
        anterior,
        datos
      )

      return { id: idEdicion }
    }

    const resultado = db().prepare(`
      INSERT INTO proveedores (
        nombre, telefono, correo, direccion, activo
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      nombre,
      telefono || null,
      correo || null,
      direccion || null,
      entrada.activo ? 1 : 0
    )

    const id = Number(resultado.lastInsertRowid)

    auditar(
      usuarioId,
      'CREAR_PROVEEDOR',
      'proveedores',
      id,
      null,
      datos
    )

    return { id }
  })
}

function listarProductosCompra() {
  const filas = db().prepare(`
    SELECT
      id, codigo, nombre, unidad_base,
      stock_base, costo_promedio_micro, activo
    FROM productos
    WHERE tipo = 'PRODUCTO'
    ORDER BY nombre COLLATE NOCASE, id
  `).all() as Array<{
    id: number
    codigo: string
    nombre: string
    unidad_base: string
    stock_base: number
    costo_promedio_micro: number
    activo: number
  }>

  return filas.map((fila) => ({
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    unidadBase: fila.unidad_base,
    stockBase: fila.stock_base,
    costoPromedioMicro: fila.costo_promedio_micro,
    activo: fila.activo === 1
  }))
}

function listarCompras() {
  const compras = db().prepare(`
    SELECT
      c.id,
      c.folio,
      c.proveedor_id,
      p.nombre AS proveedor_nombre,
      u.nombre AS usuario_nombre,
      c.fecha_compra,
      c.fecha_recepcion,
      c.estado,
      c.total_centavos
    FROM compras c
    INNER JOIN proveedores p ON p.id = c.proveedor_id
    INNER JOIN usuarios u ON u.id = c.usuario_id
    ORDER BY c.id DESC
    LIMIT 500
  `).all() as unknown as CompraFila[]

  const detalles = db().prepare(`
    SELECT
      d.id,
      d.compra_id,
      d.producto_id,
      p.codigo,
      p.nombre,
      p.unidad_base,
      d.cantidad_base,
      d.costo_total_centavos,
      d.costo_unitario_micro
    FROM compra_detalles d
    INNER JOIN productos p ON p.id = d.producto_id
    ORDER BY d.id
  `).all() as unknown as DetalleFila[]

  const mapa = new Map<number, DetalleFila[]>()

  for (const detalle of detalles) {
    const grupo = mapa.get(detalle.compra_id) ?? []
    grupo.push(detalle)
    mapa.set(detalle.compra_id, grupo)
  }

  return compras.map((compra) => ({
    id: compra.id,
    folio: compra.folio,
    proveedorId: compra.proveedor_id,
    proveedorNombre: compra.proveedor_nombre,
    usuarioNombre: compra.usuario_nombre,
    fechaCompra: compra.fecha_compra,
    fechaRecepcion: compra.fecha_recepcion,
    estado: compra.estado,
    totalCentavos: compra.total_centavos,
    detalles: (mapa.get(compra.id) ?? []).map((d) => ({
      id: d.id,
      productoId: d.producto_id,
      codigo: d.codigo,
      nombre: d.nombre,
      unidadBase: d.unidad_base,
      cantidadBase: d.cantidad_base,
      costoTotalCentavos: d.costo_total_centavos,
      costoUnitarioMicro: d.costo_unitario_micro
    }))
  }))
}

function validarFecha(valor: unknown): string {
  if (
    typeof valor !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(valor)
  ) {
    throw new Error('Introduce una fecha válida.')
  }

  const fecha = new Date(`${valor}T12:00:00.000Z`)

  if (
    Number.isNaN(fecha.getTime()) ||
    fecha.toISOString().slice(0, 10) !== valor
  ) {
    throw new Error('La fecha de compra no es válida.')
  }

  return valor
}

function crearCompra(
  usuarioId: number,
  entrada: CompraInput
): { id: number; folio: string } {
  if (!entrada || typeof entrada !== 'object') {
    throw new Error('Datos de compra inválidos.')
  }

  const proveedorId = entero(
    entrada.proveedorId, 'Proveedor', 1
  )
  const fechaCompra = validarFecha(entrada.fechaCompra)

  if (
    !Array.isArray(entrada.detalles) ||
    entrada.detalles.length < 1 ||
    entrada.detalles.length > 100
  ) {
    throw new Error('Agrega entre 1 y 100 productos.')
  }

  const usados = new Set<number>()

  const detalles = entrada.detalles.map((detalle) => {
    const productoId = entero(
      detalle.productoId, 'Producto', 1
    )
    const cantidadBase = entero(
      detalle.cantidadBase, 'Cantidad', 1
    )
    const costoTotalCentavos = entero(
      detalle.costoTotalCentavos, 'Costo total'
    )

    if (usados.has(productoId)) {
      throw new Error(
        'Un producto no puede repetirse en la misma compra.'
      )
    }

    usados.add(productoId)

    // Se almacena el costo unitario redondeado a
    // micro-MXN; el total en centavos sigue siendo
    // el importe exacto declarado en la compra.
    const costoUnitarioMicro = numeroSeguro(
      dividirRedondeando(
        BigInt(costoTotalCentavos) * 10000n,
        BigInt(cantidadBase)
      ),
      'Costo unitario'
    )

    return {
      productoId,
      cantidadBase,
      costoTotalCentavos,
      costoUnitarioMicro
    }
  })

  const totalCentavos = numeroSeguro(
    detalles.reduce(
      (suma, d) => suma + BigInt(d.costoTotalCentavos),
      0n
    ),
    'Total de compra'
  )

  return transaccion(() => {
    const proveedor = obtenerProveedor(proveedorId)

    if (proveedor.activo !== 1) {
      throw new Error('Selecciona un proveedor activo.')
    }

    for (const detalle of detalles) {
      const producto = obtenerProducto(detalle.productoId)

      if (producto.activo !== 1) {
        throw new Error(
          `El producto ${producto.nombre} está inactivo.`
        )
      }
    }

    const folio = `CMP-${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`

    const resultado = db().prepare(`
      INSERT INTO compras (
        folio,
        proveedor_id,
        usuario_id,
        fecha_compra,
        estado,
        total_centavos
      )
      VALUES (?, ?, ?, ?, 'BORRADOR', ?)
    `).run(
      folio,
      proveedorId,
      usuarioId,
      fechaCompra,
      totalCentavos
    )

    const compraId = Number(resultado.lastInsertRowid)

    const insertar = db().prepare(`
      INSERT INTO compra_detalles (
        compra_id,
        producto_id,
        cantidad_base,
        costo_total_centavos,
        costo_unitario_micro
      )
      VALUES (?, ?, ?, ?, ?)
    `)

    for (const detalle of detalles) {
      insertar.run(
        compraId,
        detalle.productoId,
        detalle.cantidadBase,
        detalle.costoTotalCentavos,
        detalle.costoUnitarioMicro
      )
    }

    auditar(
      usuarioId,
      'CREAR_COMPRA_BORRADOR',
      'compras',
      compraId,
      null,
      { folio, proveedorId, fechaCompra, detalles, totalCentavos }
    )

    return { id: compraId, folio }
  })
}

function recibirCompra(
  usuarioId: number,
  compraId: number
): { ok: true; movimientos: number } {
  return transaccion(() => {
    const compra = db().prepare(`
      SELECT *
      FROM compras
      WHERE id = ?
    `).get(compraId) as {
      id: number
      folio: string
      estado: EstadoCompra
      total_centavos: number
      proveedor_id: number
    } | undefined

    if (!compra) {
      throw new Error('La compra no existe.')
    }

    if (compra.estado !== 'BORRADOR') {
      throw new Error(
        'Solo se pueden recibir compras en borrador.'
      )
    }

    const lineas = db().prepare(`
      SELECT
        producto_id,
        cantidad_base,
        costo_total_centavos
      FROM compra_detalles
      WHERE compra_id = ?
      ORDER BY id
    `).all(compraId) as Array<{
      producto_id: number
      cantidad_base: number
      costo_total_centavos: number
    }>

    if (!lineas.length) {
      throw new Error('La compra no tiene productos.')
    }

    const totalLineas = lineas.reduce(
      (suma, linea) =>
        suma + BigInt(linea.costo_total_centavos),
      0n
    )

    if (totalLineas !== BigInt(compra.total_centavos)) {
      throw new Error(
        'El total de la compra no coincide con sus detalles.'
      )
    }

    const fecha = new Date().toISOString()

    for (const linea of lineas) {
      const producto = obtenerProducto(linea.producto_id)

      if (producto.activo !== 1) {
        throw new Error(
          `No se puede recibir el producto inactivo: ${producto.nombre}.`
        )
      }

      const stockAnterior = BigInt(producto.stock_base ?? 0)
      const cantidad = BigInt(linea.cantidad_base)
      const costoAnterior = BigInt(
        producto.costo_promedio_micro ?? 0
      )

      const stockNuevoBig = stockAnterior + cantidad

      const costoEntradaBig =
        BigInt(linea.costo_total_centavos) * 10000n

      const valorAnteriorBig =
        stockAnterior * costoAnterior

      const costoNuevoBig = dividirRedondeando(
        valorAnteriorBig + costoEntradaBig,
        stockNuevoBig
      )

      const stockNuevo = numeroSeguro(
        stockNuevoBig, 'Stock nuevo'
      )

      const costoTotalMicro = numeroSeguro(
        costoEntradaBig, 'Costo total del movimiento'
      )

      const costoNuevo = numeroSeguro(
        costoNuevoBig, 'Costo promedio'
      )

      // El movimiento primero aplica el stock a
      // través del trigger de SQLite.
      db().prepare(`
        INSERT INTO movimientos_inventario (
          producto_id,
          usuario_id,
          tipo,
          cantidad_delta,
          stock_anterior,
          stock_nuevo,
          costo_total_micro,
          referencia_tipo,
          referencia_id,
          motivo,
          fecha
        )
        VALUES (
          ?, ?, 'COMPRA', ?, ?, ?, ?,
          'COMPRA', ?, ?, ?
        )
      `).run(
        producto.id,
        usuarioId,
        linea.cantidad_base,
        Number(stockAnterior),
        stockNuevo,
        costoTotalMicro,
        compraId,
        `Recepción de compra ${compra.folio}`,
        fecha
      )

      // Actualizamos únicamente el costo promedio:
      // el trigger ya actualizó stock_base.
      db().prepare(`
        UPDATE productos
        SET costo_promedio_micro = ?
        WHERE id = ?
      `).run(costoNuevo, producto.id)

      auditar(
        usuarioId,
        'RECIBIR_PRODUCTO_COMPRA',
        'productos',
        producto.id,
        {
          stockBase: Number(stockAnterior),
          costoPromedioMicro: Number(costoAnterior)
        },
        {
          stockBase: stockNuevo,
          costoPromedioMicro: costoNuevo,
          cantidadRecibida: linea.cantidad_base,
          compraId
        }
      )
    }

    db().prepare(`
      UPDATE compras
      SET estado = 'RECIBIDA',
          fecha_recepcion = ?
      WHERE id = ? AND estado = 'BORRADOR'
    `).run(fecha, compraId)

    auditar(
      usuarioId,
      'RECIBIR_COMPRA',
      'compras',
      compraId,
      { estado: 'BORRADOR' },
      {
        estado: 'RECIBIDA',
        fechaRecepcion: fecha,
        movimientos: lineas.length
      }
    )

    return {
      ok: true,
      movimientos: lineas.length
    }
  })
}

function anularBorrador(
  usuarioId: number,
  compraId: number
): { ok: true } {
  return transaccion(() => {
    const compra = db().prepare(`
      SELECT id, folio, estado
      FROM compras
      WHERE id = ?
    `).get(compraId) as {
      id: number
      folio: string
      estado: EstadoCompra
    } | undefined

    if (!compra) {
      throw new Error('Compra inexistente.')
    }

    if (compra.estado !== 'BORRADOR') {
      throw new Error(
        'Solo se puede anular una compra en borrador.'
      )
    }

    db().prepare(`
      UPDATE compras
      SET estado = 'ANULADA'
      WHERE id = ? AND estado = 'BORRADOR'
    `).run(compraId)

    auditar(
      usuarioId,
      'ANULAR_COMPRA_BORRADOR',
      'compras',
      compraId,
      { estado: 'BORRADOR' },
      { estado: 'ANULADA' }
    )

    return { ok: true }
  })
}

function sesionRequerida(webContentsId: number) {
  const sesion = obtenerSesion(webContentsId)

  if (!sesion) {
    throw new Error('Debes iniciar sesión.')
  }

  return sesion
}

export function registrarIpcCompras(): void {
  ipcMain.handle('suppliers:list', (event) => {
    sesionRequerida(event.sender.id)
    return listarProveedores()
  })

  ipcMain.handle('suppliers:save', (event, entrada) => {
    const sesion = exigirRol(
      event.sender.id, 'ADMINISTRADOR'
    )
    return guardarProveedor(sesion.id, entrada)
  })

  ipcMain.handle('purchases:products', (event) => {
    sesionRequerida(event.sender.id)
    return listarProductosCompra()
  })

  ipcMain.handle('purchases:list', (event) => {
    sesionRequerida(event.sender.id)
    return listarCompras()
  })

  ipcMain.handle('purchases:create', (event, entrada) => {
    const sesion = exigirRol(
      event.sender.id, 'ADMINISTRADOR'
    )
    return crearCompra(sesion.id, entrada)
  })

  ipcMain.handle('purchases:receive', (event, id) => {
    const sesion = exigirRol(
      event.sender.id, 'ADMINISTRADOR'
    )
    return recibirCompra(
      sesion.id,
      entero(id, 'Compra', 1)
    )
  })

  ipcMain.handle('purchases:void-draft', (event, id) => {
    const sesion = exigirRol(
      event.sender.id, 'ADMINISTRADOR'
    )
    return anularBorrador(
      sesion.id,
      entero(id, 'Compra', 1)
    )
  })
}
