
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'

// ==========================================
// TIPOS
// ==========================================

type TipoOperacion = 'CANCELACION' | 'DEVOLUCION'

interface Periodo {
  desde: string
  hasta: string
}

interface ImporteFila {
  importe: number
}

interface CostoFila {
  costo: number
}

interface CostoReintegradoFila {
  cantidad: number
  cantidad_vendida: number
  costo_total_micro: number
}

interface OperacionFila {
  id: number
  ventaId: number
  folio: string
  tipo: TipoOperacion
  fecha: string
  motivo: string
  importeCentavos: number
  metodo: string | null
  solicitante: string
  autorizador: string | null
}

interface DetalleFila {
  descripcion: string
  cantidad: number
  importeCentavos: number
  reingresaInventario: number
}

function db() {
  return getDatabase()
}

// ==========================================
// AUTORIZACIÓN
// ==========================================

function exigirAdministrador(
  webContentsId: number
): void {
  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    sesion.rolActivo !== 'ADMINISTRADOR'
  ) {
    throw new Error(
      'Solo un Administrador puede consultar estos reportes.'
    )
  }
}

// ==========================================
// VALIDAR PERIODO
// ==========================================

function validarPeriodo(
  entrada: Periodo
): Periodo {
  if (
    !entrada ||
    typeof entrada.desde !== 'string' ||
    typeof entrada.hasta !== 'string'
  ) {
    throw new Error(
      'Periodo de consulta inválido.'
    )
  }

  const formato =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

  if (
    !formato.test(entrada.desde) ||
    !formato.test(entrada.hasta)
  ) {
    throw new Error(
      'Las fechas deben tener formato ISO.'
    )
  }

  const desde = Date.parse(entrada.desde)
  const hasta = Date.parse(entrada.hasta)

  if (
    !Number.isFinite(desde) ||
    !Number.isFinite(hasta) ||
    new Date(desde).toISOString() !== entrada.desde ||
    new Date(hasta).toISOString() !== entrada.hasta ||
    desde >= hasta
  ) {
    throw new Error(
      'El intervalo de fechas no es válido.'
    )
  }

  const maximo = 370 * 24 * 60 * 60 * 1000

  if (hasta - desde > maximo) {
    throw new Error(
      'El reporte permite consultar hasta 370 días.'
    )
  }

  return {
    desde: entrada.desde,
    hasta: entrada.hasta
  }
}

// ==========================================
// ARITMÉTICA SEGURA
// ==========================================

function bigintDesdeNumero(
  valor: number,
  campo: string
): bigint {
  if (!Number.isSafeInteger(valor)) {
    throw new Error(
      `Valor inválido en ${campo}.`
    )
  }

  return BigInt(valor)
}

function numeroSeguro(
  valor: bigint,
  campo: string
): number {
  if (
    valor > BigInt(Number.MAX_SAFE_INTEGER) ||
    valor < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new Error(
      `El valor de ${campo} excede el límite permitido.`
    )
  }

  return Number(valor)
}

function sumarImportes(
  filas: ImporteFila[]
): bigint {
  return filas.reduce(
    (total, fila) =>
      total + bigintDesdeNumero(
        fila.importe,
        'importe'
      ),
    0n
  )
}

function sumarCostos(
  filas: CostoFila[]
): bigint {
  return filas.reduce(
    (total, fila) =>
      total + bigintDesdeNumero(
        fila.costo,
        'costo'
      ),
    0n
  )
}

// ==========================================
// VENTAS BRUTAS
// ==========================================

function consultarVentas(
  periodo: Periodo
) {
  const filas = db().prepare(`
    SELECT
      total_centavos AS importe
    FROM ventas
    WHERE fecha >= ?
      AND fecha < ?
      AND estado IN (
        'CONFIRMADA',
        'CANCELADA'
      )
  `).all(
    periodo.desde,
    periodo.hasta
  ) as unknown as ImporteFila[]

  return {
    cantidad: filas.length,
    importe: sumarImportes(filas)
  }
}

// ==========================================
// REEMBOLSOS EFECTUADOS
// ==========================================

function consultarReembolsos(
  periodo: Periodo
): bigint {
  const filas = db().prepare(`
    SELECT
      importe_centavos AS importe
    FROM reembolsos
    WHERE fecha >= ?
      AND fecha < ?
  `).all(
    periodo.desde,
    periodo.hasta
  ) as unknown as ImporteFila[]

  return sumarImportes(filas)
}

// ==========================================
// COSTO HISTÓRICO DE VENTAS
// ==========================================

function consultarCostoVentas(
  periodo: Periodo
): bigint {
  const filas = db().prepare(`
    SELECT
      vd.costo_total_micro AS costo
    FROM venta_detalles vd

    INNER JOIN ventas v
      ON v.id = vd.venta_id

    WHERE v.fecha >= ?
      AND v.fecha < ?
      AND v.estado IN (
        'CONFIRMADA',
        'CANCELADA'
      )
  `).all(
    periodo.desde,
    periodo.hasta
  ) as unknown as CostoFila[]

  return sumarCostos(filas)
}

// ==========================================
// COSTO RESTITUIDO POR DEVOLUCIONES
// ==========================================

function consultarCostoReintegrado(
  periodo: Periodo
): bigint {
  const filas = db().prepare(`
    SELECT
      dd.cantidad,
      vd.cantidad AS cantidad_vendida,
      vd.costo_total_micro

    FROM devolucion_detalles dd

    INNER JOIN devoluciones d
      ON d.id = dd.devolucion_id

    INNER JOIN venta_detalles vd
      ON vd.id = dd.venta_detalle_id

    WHERE d.fecha >= ?
      AND d.fecha < ?
      AND dd.reingresa_inventario = 1
  `).all(
    periodo.desde,
    periodo.hasta
  ) as unknown as CostoReintegradoFila[]

  let total = 0n

  for (const fila of filas) {
    const cantidad = bigintDesdeNumero(
      fila.cantidad,
      'cantidad devuelta'
    )

    const vendida = bigintDesdeNumero(
      fila.cantidad_vendida,
      'cantidad vendida'
    )

    const costo = bigintDesdeNumero(
      fila.costo_total_micro,
      'costo histórico'
    )

    if (
      cantidad <= 0n ||
      vendida <= 0n ||
      cantidad > vendida ||
      costo < 0n
    ) {
      throw new Error(
        'Se encontró un detalle de devolución inconsistente.'
      )
    }

    // Costo proporcional histórico, en micro MXN.
    // No se usa el costo promedio actual.

    total += (costo * cantidad) / vendida
  }

  return total
}

// ==========================================
// CONTEO DE OPERACIONES
// ==========================================

function contarDevoluciones(
  periodo: Periodo
) {
  const filas = db().prepare(`
    SELECT
      CASE
        WHEN a.operacion = 'CANCELAR_VENTA'
        THEN 'CANCELACION'
        ELSE 'DEVOLUCION'
      END AS tipo

    FROM devoluciones d

    LEFT JOIN autorizaciones a
      ON a.id = d.autorizacion_id

    WHERE d.fecha >= ?
      AND d.fecha < ?
  `).all(
    periodo.desde,
    periodo.hasta
  ) as Array<{
    tipo: TipoOperacion
  }>

  return {
    cancelaciones: filas.filter(
      fila => fila.tipo === 'CANCELACION'
    ).length,

    devoluciones: filas.filter(
      fila => fila.tipo === 'DEVOLUCION'
    ).length
  }
}

// ==========================================
// HISTORIAL DETALLADO
// ==========================================

function consultarHistorial(
  periodo: Periodo
) {
  const operaciones = db().prepare(`
    SELECT
      d.id,
      d.venta_id AS ventaId,
      v.folio,

      CASE
        WHEN a.operacion = 'CANCELAR_VENTA'
        THEN 'CANCELACION'
        ELSE 'DEVOLUCION'
      END AS tipo,

      d.fecha,
      d.motivo,
      d.total_centavos AS importeCentavos,

      (
        SELECT r.metodo
        FROM reembolsos r
        WHERE r.devolucion_id = d.id
        ORDER BY r.rowid
        LIMIT 1
      ) AS metodo,

      u.nombre AS solicitante,
      admin.nombre AS autorizador

    FROM devoluciones d

    INNER JOIN ventas v
      ON v.id = d.venta_id

    INNER JOIN usuarios u
      ON u.id = d.usuario_id

    LEFT JOIN autorizaciones a
      ON a.id = d.autorizacion_id

    LEFT JOIN usuarios admin
      ON admin.id = a.autorizador_id

    WHERE d.fecha >= ?
      AND d.fecha < ?

    ORDER BY d.fecha DESC, d.id DESC

    LIMIT 500
  `).all(
    periodo.desde,
    periodo.hasta
  ) as unknown as OperacionFila[]

  return operaciones.map(
    (operacion) => {
      const detalles = db().prepare(`
        SELECT
          vd.descripcion_historica AS descripcion,
          dd.cantidad,
          dd.importe_centavos AS importeCentavos,
          dd.reingresa_inventario AS reingresaInventario

        FROM devolucion_detalles dd

        INNER JOIN venta_detalles vd
          ON vd.id = dd.venta_detalle_id

        WHERE dd.devolucion_id = ?

        ORDER BY dd.rowid
      `).all(
        operacion.id
      ) as unknown as DetalleFila[]

      return {
        id: operacion.id,
        ventaId: operacion.ventaId,
        folio: operacion.folio,
        tipo: operacion.tipo,
        fecha: operacion.fecha,
        motivo: operacion.motivo,
        importeCentavos: operacion.importeCentavos,
        metodo:
          operacion.metodo ?? 'SIN REGISTRO',
        solicitante: operacion.solicitante,
        autorizador:
          operacion.autorizador ??
          'Sin identificar',

        detalles: detalles.map(
          detalle => ({
            descripcion: detalle.descripcion,
            cantidad: detalle.cantidad,
            importeCentavos:
              detalle.importeCentavos,
            reingresaInventario:
              detalle.reingresaInventario === 1
          })
        )
      }
    }
  )
}

// ==========================================
// GENERAR REPORTE
// ==========================================

function generarReporte(
  entrada: Periodo
) {
  const periodo = validarPeriodo(entrada)

  const ventas = consultarVentas(periodo)

  const reembolsos =
    consultarReembolsos(periodo)

  const costoVentas =
    consultarCostoVentas(periodo)

  const costoReintegrado =
    consultarCostoReintegrado(periodo)

  const conteos =
    contarDevoluciones(periodo)

  // 1 centavo MXN = 10,000 micro MXN.
  const ventasNetas =
    ventas.importe - reembolsos

  const costoNeto =
    costoVentas - costoReintegrado

  const gananciaMicro =
    ventasNetas * 10000n - costoNeto

  const margen = ventasNetas > 0n
    ? Number(
        (gananciaMicro * 10000n) /
          (ventasNetas * 10000n)
      ) / 100
    : null

  return {
    resumen: {
      periodo,

      cantidadVentas:
        ventas.cantidad,

      ventasBrutasCentavos:
        numeroSeguro(
          ventas.importe,
          'ventas brutas'
        ),

      reembolsosCentavos:
        numeroSeguro(
          reembolsos,
          'reembolsos'
        ),

      ventasNetasCentavos:
        numeroSeguro(
          ventasNetas,
          'ventas netas'
        ),

      costoVentasMicro:
        numeroSeguro(
          costoVentas,
          'costo de ventas'
        ),

      costoReintegradoMicro:
        numeroSeguro(
          costoReintegrado,
          'costo reintegrado'
        ),

      costoNetoMicro:
        numeroSeguro(
          costoNeto,
          'costo neto'
        ),

      gananciaBrutaMicro:
        numeroSeguro(
          gananciaMicro,
          'ganancia bruta'
        ),

      porcentajeMargen:
        margen,

      cantidadDevoluciones:
        conteos.devoluciones,

      cantidadCancelaciones:
        conteos.cancelaciones
    },

    historial:
      consultarHistorial(periodo)
  }
}

// ==========================================
// IPC
// ==========================================

export function registrarIpcReportesFinancieros(): void {
  ipcMain.handle(
    'financial:report',
    (
      event,
      periodo: Periodo
    ) => {
      exigirAdministrador(
        event.sender.id
      )

      return generarReporte(
        periodo
      )
    }
  )
}
