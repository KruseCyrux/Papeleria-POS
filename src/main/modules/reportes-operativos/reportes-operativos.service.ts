
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'

interface Periodo {
  desde: string
  hasta: string
}

interface DetalleVenta {
  id: number
  presentacionId: number
  producto: string
  presentacion: string
  codigo: string
  cantidad: number
  subtotalCentavos: number
  costoTotalMicro: number
}

interface DetalleDevuelto {
  ventaDetalleId: number
  cantidad: number
  importeCentavos: number
  reingresaInventario: number
}

interface Acumulado {
  presentacionId: number
  producto: string
  presentacion: string
  codigo: string
  vendidas: bigint
  devueltas: bigint
  ingresoNeto: bigint
  costoNeto: bigint
}

interface StockFila {
  productoId: number
  codigo: string
  producto: string
  categoria: string | null
  stockActual: number
  stockMinimo: number
  unidadBase: string
}

interface CompraFila {
  proveedorId: number
  proveedor: string
  importeCentavos: number
}

function db() {
  return getDatabase()
}

function exigirAdministrador(webContentsId: number): void {
  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    sesion.rolActivo !== 'ADMINISTRADOR'
  ) {
    throw new Error(
      'Solo un Administrador puede consultar los reportes operativos.'
    )
  }
}

function validarPeriodo(valor: unknown): Periodo {
  if (
    !valor ||
    typeof valor !== 'object'
  ) {
    throw new Error('Periodo inválido.')
  }

  const periodo = valor as Partial<Periodo>

  if (
    typeof periodo.desde !== 'string' ||
    typeof periodo.hasta !== 'string'
  ) {
    throw new Error('Indica las fechas del reporte.')
  }

  const formato =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

  if (
    !formato.test(periodo.desde) ||
    !formato.test(periodo.hasta)
  ) {
    throw new Error('Las fechas deben ser ISO UTC.')
  }

  const desde = Date.parse(periodo.desde)
  const hasta = Date.parse(periodo.hasta)

  if (
    !Number.isFinite(desde) ||
    !Number.isFinite(hasta) ||
    new Date(desde).toISOString() !== periodo.desde ||
    new Date(hasta).toISOString() !== periodo.hasta ||
    desde >= hasta ||
    hasta - desde > 370 * 24 * 60 * 60 * 1000
  ) {
    throw new Error(
      'Selecciona un periodo válido de máximo 370 días.'
    )
  }

  return {
    desde: periodo.desde,
    hasta: periodo.hasta
  }
}

function entero(
  valor: number,
  campo: string
): bigint {
  if (!Number.isSafeInteger(valor)) {
    throw new Error(
      `El campo ${campo} contiene un valor inválido.`
    )
  }

  return BigInt(valor)
}

function seguro(
  valor: bigint,
  campo: string
): number {
  if (
    valor < BigInt(Number.MIN_SAFE_INTEGER) ||
    valor > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error(
      `El total de ${campo} excede el límite permitido.`
    )
  }

  return Number(valor)
}

// ==========================================
// VENTAS Y DEVOLUCIONES
// ==========================================

function consultarDetalles(
  periodo: Periodo
): DetalleVenta[] {
  return db().prepare(`
    SELECT
      vd.id,
      vd.presentacion_id AS presentacionId,
      p.nombre AS producto,
      pp.nombre AS presentacion,
      p.codigo,
      vd.cantidad,
      vd.subtotal_centavos AS subtotalCentavos,
      vd.costo_total_micro AS costoTotalMicro
    FROM venta_detalles vd
    INNER JOIN ventas v
      ON v.id = vd.venta_id
    INNER JOIN presentaciones_producto pp
      ON pp.id = vd.presentacion_id
    INNER JOIN productos p
      ON p.id = pp.producto_id
    WHERE v.fecha >= ?
      AND v.fecha < ?
      AND v.estado IN ('CONFIRMADA', 'CANCELADA')
      AND p.tipo = 'PRODUCTO'
    ORDER BY vd.id
  `).all(
    periodo.desde,
    periodo.hasta
  ) as unknown as DetalleVenta[]
}

function consultarDevoluciones(
  periodo: Periodo
): DetalleDevuelto[] {
  return db().prepare(`
    SELECT
      dd.venta_detalle_id AS ventaDetalleId,
      dd.cantidad,
      dd.importe_centavos AS importeCentavos,
      dd.reingresa_inventario AS reingresaInventario
    FROM devolucion_detalles dd
    INNER JOIN venta_detalles vd
      ON vd.id = dd.venta_detalle_id
    INNER JOIN ventas v
      ON v.id = vd.venta_id
    WHERE v.fecha >= ?
      AND v.fecha < ?
      AND v.estado IN ('CONFIRMADA', 'CANCELADA')
    ORDER BY dd.venta_detalle_id, dd.id
  `).all(
    periodo.desde,
    periodo.hasta
  ) as unknown as DetalleDevuelto[]
}

function acumularPresentaciones(periodo: Periodo) {
  const detalles = consultarDetalles(periodo)
  const devoluciones = consultarDevoluciones(periodo)

  const devolucionesPorDetalle = new Map<
    number,
    DetalleDevuelto[]
  >()

  for (const devolucion of devoluciones) {
    const actual =
      devolucionesPorDetalle.get(
        devolucion.ventaDetalleId
      ) ?? []

    actual.push(devolucion)

    devolucionesPorDetalle.set(
      devolucion.ventaDetalleId,
      actual
    )
  }

  const acumulados = new Map<number, Acumulado>()

  for (const detalle of detalles) {
    const vendidas = entero(
      detalle.cantidad,
      'cantidad vendida'
    )

    const ingresoBruto = entero(
      detalle.subtotalCentavos,
      'subtotal de venta'
    )

    const costoBruto = entero(
      detalle.costoTotalMicro,
      'costo histórico'
    )

    if (
      vendidas <= 0n ||
      ingresoBruto < 0n ||
      costoBruto < 0n
    ) {
      throw new Error(
        'Existe una línea de venta inconsistente.'
      )
    }

    const registros =
      devolucionesPorDetalle.get(detalle.id) ?? []

    let unidadesDevueltas = 0n
    let importeDevuelto = 0n
    let unidadesReintegradas = 0n

    for (const registro of registros) {
      const cantidad = entero(
        registro.cantidad,
        'cantidad devuelta'
      )

      const importe = entero(
        registro.importeCentavos,
        'importe devuelto'
      )

      if (
        cantidad <= 0n ||
        importe < 0n ||
        ![0, 1].includes(
          registro.reingresaInventario
        )
      ) {
        throw new Error(
          'Se encontró una devolución inconsistente.'
        )
      }

      unidadesDevueltas += cantidad
      importeDevuelto += importe

      if (registro.reingresaInventario === 1) {
        unidadesReintegradas += cantidad
      }
    }

    if (
      unidadesDevueltas > vendidas ||
      importeDevuelto > ingresoBruto
    ) {
      throw new Error(
        `Las devoluciones superan la venta original (${detalle.id}).`
      )
    }

    const costoReintegrado =
      (costoBruto * unidadesReintegradas) /
      vendidas

    const anterior = acumulados.get(
      detalle.presentacionId
    ) ?? {
      presentacionId: detalle.presentacionId,
      producto: detalle.producto,
      presentacion: detalle.presentacion,
      codigo: detalle.codigo,
      vendidas: 0n,
      devueltas: 0n,
      ingresoNeto: 0n,
      costoNeto: 0n
    }

    anterior.vendidas += vendidas
    anterior.devueltas += unidadesDevueltas
    anterior.ingresoNeto +=
      ingresoBruto - importeDevuelto
    anterior.costoNeto +=
      costoBruto - costoReintegrado

    acumulados.set(
      detalle.presentacionId,
      anterior
    )
  }

  return [...acumulados.values()]
}

function productosMasVendidos(
  acumulados: Acumulado[]
) {
  return acumulados
    .map((dato) => {
      const netas = dato.vendidas - dato.devueltas

      return {
        presentacionId: dato.presentacionId,
        producto: dato.producto,
        presentacion: dato.presentacion,
        codigo: dato.codigo,
        unidadesVendidas: seguro(
          dato.vendidas,
          'unidades vendidas'
        ),
        unidadesDevueltas: seguro(
          dato.devueltas,
          'unidades devueltas'
        ),
        unidadesNetas: seguro(
          netas,
          'unidades netas'
        ),
        ingresoNetoCentavos: seguro(
          dato.ingresoNeto,
          'ingresos netos'
        )
      }
    })
    .sort(
      (a, b) =>
        b.unidadesNetas - a.unidadesNetas ||
        b.ingresoNetoCentavos - a.ingresoNetoCentavos
    )
    .slice(0, 15)
}

function margenesPorPresentacion(
  acumulados: Acumulado[]
) {
  return acumulados
    .map((dato) => {
      const ganancia =
        dato.ingresoNeto * 10000n - dato.costoNeto

      const margen =
        dato.ingresoNeto > 0n
          ? Number(
              ganancia * 10000n /
              (dato.ingresoNeto * 10000n)
            ) / 100
          : null

      return {
        presentacionId: dato.presentacionId,
        producto: dato.producto,
        presentacion: dato.presentacion,
        unidadesNetas: seguro(
          dato.vendidas - dato.devueltas,
          'unidades netas'
        ),
        ingresoNetoCentavos: seguro(
          dato.ingresoNeto,
          'ingreso neto'
        ),
        costoNetoMicro: seguro(
          dato.costoNeto,
          'costo neto'
        ),
        gananciaBrutaMicro: seguro(
          ganancia,
          'ganancia bruta'
        ),
        margenPorcentaje: margen
      }
    })
    .sort(
      (a, b) =>
        b.gananciaBrutaMicro - a.gananciaBrutaMicro
    )
}

// ==========================================
// EXISTENCIAS BAJAS ACTUALES
// ==========================================

function consultarExistenciasBajas() {
  const filas = db().prepare(`
    SELECT
      id AS productoId,
      codigo,
      nombre AS producto,
      categoria,
      stock_base AS stockActual,
      stock_minimo AS stockMinimo,
      unidad_base AS unidadBase
    FROM productos
    WHERE tipo = 'PRODUCTO'
      AND activo = 1
      AND stock_base <= stock_minimo
    ORDER BY
      CASE WHEN stock_base = 0 THEN 0 ELSE 1 END,
      stock_base ASC,
      nombre COLLATE NOCASE
  `).all() as unknown as StockFila[]

  return filas.map((fila) => ({
    productoId: fila.productoId,
    codigo: fila.codigo,
    producto: fila.producto,
    categoria: fila.categoria ?? '',
    stockActual: fila.stockActual,
    stockMinimo: fila.stockMinimo,
    unidadBase: fila.unidadBase,
    faltante: Math.max(
      0,
      fila.stockMinimo - fila.stockActual
    ),
    estado:
      fila.stockActual === 0
        ? 'AGOTADO' as const
        : 'BAJO' as const
  }))
}

// ==========================================
// COMPRAS POR PROVEEDOR
// ==========================================

function consultarComprasPorProveedor(
  periodo: Periodo
) {
  const filas = db().prepare(`
    SELECT
      c.proveedor_id AS proveedorId,
      p.nombre AS proveedor,
      c.total_centavos AS importeCentavos
    FROM compras c
    INNER JOIN proveedores p
      ON p.id = c.proveedor_id
    WHERE c.estado = 'RECIBIDA'
      AND c.fecha_recepcion >= ?
      AND c.fecha_recepcion < ?
    ORDER BY c.proveedor_id
  `).all(
    periodo.desde,
    periodo.hasta
  ) as unknown as CompraFila[]

  const acumulado = new Map<
    number,
    {
      proveedorId: number
      proveedor: string
      comprasRecibidas: number
      importeCentavos: bigint
    }
  >()

  for (const fila of filas) {
    const anterior = acumulado.get(fila.proveedorId) ?? {
      proveedorId: fila.proveedorId,
      proveedor: fila.proveedor,
      comprasRecibidas: 0,
      importeCentavos: 0n
    }

    anterior.comprasRecibidas += 1
    anterior.importeCentavos += entero(
      fila.importeCentavos,
      'compra'
    )

    acumulado.set(fila.proveedorId, anterior)
  }

  return [...acumulado.values()]
    .map((fila) => ({
      proveedorId: fila.proveedorId,
      proveedor: fila.proveedor,
      comprasRecibidas: fila.comprasRecibidas,
      importeCentavos: seguro(
        fila.importeCentavos,
        'compras por proveedor'
      )
    }))
    .sort(
      (a, b) =>
        b.importeCentavos - a.importeCentavos
    )
}

// ==========================================
// REPORTE COMPLETO
// ==========================================

function generarReporte(entrada: unknown) {
  const periodo = validarPeriodo(entrada)

  const acumulados =
    acumularPresentaciones(periodo)

  return {
    periodo,
    productosMasVendidos:
      productosMasVendidos(acumulados),
    existenciasBajas:
      consultarExistenciasBajas(),
    comprasPorProveedor:
      consultarComprasPorProveedor(periodo),
    margenes:
      margenesPorPresentacion(acumulados)
  }
}

// ==========================================
// IPC
// ==========================================

export function registrarIpcReportesOperativos(): void {
  ipcMain.handle(
    'operational:report',
    (event, periodo: unknown) => {
      exigirAdministrador(event.sender.id)
      return generarReporte(periodo)
    }
  )
}
