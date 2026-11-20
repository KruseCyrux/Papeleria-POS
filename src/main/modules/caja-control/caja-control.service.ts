
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import {
  exigirRol,
  obtenerSesion
} from '../auth/session.service'

type TipoMovimiento = 'APORTACION' | 'RETIRO'

interface NuevoMovimiento {
  tipo: TipoMovimiento
  importeCentavos: number
  motivo: string
}

interface Periodo {
  desde: string
  hasta: string
}

function db() {
  return getDatabase()
}

function requerirSesion(webContentsId: number) {
  const sesion = obtenerSesion(webContentsId)

  if (!sesion) {
    throw new Error('Debes iniciar sesión.')
  }

  return sesion
}

function validarEntero(
  valor: unknown,
  campo: string,
  minimo = 1
): number {
  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor < minimo
  ) {
    throw new Error(`${campo} no es válido.`)
  }

  return valor
}

function validarPeriodo(entrada: Periodo): Periodo {
  if (
    !entrada ||
    typeof entrada.desde !== 'string' ||
    typeof entrada.hasta !== 'string'
  ) {
    throw new Error('Periodo de consulta inválido.')
  }

  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

  if (
    !iso.test(entrada.desde) ||
    !iso.test(entrada.hasta)
  ) {
    throw new Error('Fechas ISO inválidas.')
  }

  const desde = Date.parse(entrada.desde)
  const hasta = Date.parse(entrada.hasta)

  if (
    !Number.isFinite(desde) ||
    !Number.isFinite(hasta) ||
    desde >= hasta ||
    hasta - desde > 32 * 24 * 60 * 60 * 1000
  ) {
    throw new Error('Consulta un intervalo máximo de 32 días.')
  }

  return entrada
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

function efectivoActual(sesionId: number): number {
  const fila = db().prepare(`
    SELECT
      s.fondo_inicial_centavos +
      COALESCE(SUM(
        CASE
          WHEN m.tipo IN (
            'VENTA', 'APORTACION', 'OTRA_ENTRADA'
          ) THEN m.importe_centavos
          WHEN m.tipo IN (
            'REEMBOLSO', 'RETIRO', 'OTRA_SALIDA'
          ) THEN -m.importe_centavos
          ELSE 0
        END
      ), 0) AS esperado
    FROM sesiones_caja s
    LEFT JOIN movimientos_caja m
      ON m.sesion_caja_id = s.id
      AND m.metodo = 'EFECTIVO'
    WHERE s.id = ?
    GROUP BY s.id
  `).get(sesionId) as {
    esperado: number
  } | undefined

  if (
    !fila ||
    !Number.isSafeInteger(fila.esperado) ||
    fila.esperado < 0
  ) {
    throw new Error(
      'No se pudo calcular el efectivo disponible.'
    )
  }

  return fila.esperado
}

function registrarMovimiento(
  usuarioId: number,
  entrada: NuevoMovimiento
) {
  if (
    !entrada ||
    !['APORTACION', 'RETIRO'].includes(entrada.tipo)
  ) {
    throw new Error('Tipo de movimiento inválido.')
  }

  const importe = validarEntero(
    entrada.importeCentavos,
    'Importe'
  )

  const motivo = typeof entrada.motivo === 'string'
    ? entrada.motivo.trim()
    : ''

  if (motivo.length < 5 || motivo.length > 500) {
    throw new Error(
      'El motivo debe contener entre 5 y 500 caracteres.'
    )
  }

  return transaccion(() => {
    const sesion = db().prepare(`
      SELECT id
      FROM sesiones_caja
      WHERE estado = 'ABIERTA'
      LIMIT 1
    `).get() as { id: number } | undefined

    if (!sesion) {
      throw new Error(
        'Debes abrir una jornada de caja.'
      )
    }

    const anterior = efectivoActual(sesion.id)

    if (
      entrada.tipo === 'RETIRO' &&
      importe > anterior
    ) {
      throw new Error(
        'El retiro supera el efectivo esperado.'
      )
    }

    const nuevo = entrada.tipo === 'APORTACION'
      ? anterior + importe
      : anterior - importe

    if (!Number.isSafeInteger(nuevo)) {
      throw new Error('Importe fuera del límite permitido.')
    }

    const fecha = new Date().toISOString()

    const resultado = db().prepare(`
      INSERT INTO movimientos_caja (
        sesion_caja_id,
        usuario_id,
        tipo,
        metodo,
        importe_centavos,
        motivo,
        fecha
      )
      VALUES (?, ?, ?, 'EFECTIVO', ?, ?, ?)
    `).run(
      sesion.id,
      usuarioId,
      entrada.tipo,
      importe,
      motivo,
      fecha
    )

    const id = Number(resultado.lastInsertRowid)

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
      VALUES (
        ?, ?, 'movimientos_caja', ?, ?, ?, ?
      )
    `).run(
      usuarioId,
      entrada.tipo === 'APORTACION'
        ? 'APORTAR_EFECTIVO_CAJA'
        : 'RETIRAR_EFECTIVO_CAJA',
      id,
      JSON.stringify({
        efectivoEsperadoCentavos: anterior
      }),
      JSON.stringify({
        tipo: entrada.tipo,
        importeCentavos: importe,
        motivo,
        efectivoEsperadoCentavos: nuevo,
        sesionCajaId: sesion.id
      }),
      fecha
    )

    return {
      ok: true,
      id,
      efectivoEsperadoCentavos: nuevo
    }
  })
}

function listarJornadas(entrada: Periodo) {
  const periodo = validarPeriodo(entrada)

  return db().prepare(`
    SELECT
      s.id,
      s.estado,
      s.fecha_apertura AS fechaApertura,
      s.fecha_cierre AS fechaCierre,
      a.nombre AS usuarioApertura,
      c.nombre AS usuarioCierre,
      s.fondo_inicial_centavos AS fondoInicialCentavos,
      s.efectivo_esperado_centavos AS efectivoEsperadoCentavos,
      s.efectivo_contado_centavos AS efectivoContadoCentavos,
      s.diferencia_centavos AS diferenciaCentavos
    FROM sesiones_caja s
    INNER JOIN usuarios a
      ON a.id = s.usuario_apertura_id
    LEFT JOIN usuarios c
      ON c.id = s.usuario_cierre_id
    WHERE s.fecha_apertura >= ?
      AND s.fecha_apertura < ?
    ORDER BY s.id DESC
    LIMIT 500
  `).all(periodo.desde, periodo.hasta)
}

function listarMovimientos(entrada: Periodo) {
  const periodo = validarPeriodo(entrada)

  return db().prepare(`
    SELECT
      m.id,
      m.sesion_caja_id AS sesionCajaId,
      m.tipo,
      m.metodo,
      m.importe_centavos AS importeCentavos,
      m.motivo,
      m.fecha,
      u.nombre AS usuario
    FROM movimientos_caja m
    INNER JOIN usuarios u
      ON u.id = m.usuario_id
    WHERE m.fecha >= ?
      AND m.fecha < ?
    ORDER BY m.fecha DESC, m.id DESC
    LIMIT 1000
  `).all(periodo.desde, periodo.hasta)
}

function obtenerReporte(entrada: Periodo) {
  const periodo = validarPeriodo(entrada)

  const ventas = db().prepare(`
    SELECT
      COUNT(*) AS cantidad,
      COALESCE(SUM(total_centavos), 0) AS totalCentavos
    FROM ventas
    WHERE fecha >= ?
      AND fecha < ?
      AND estado = 'CONFIRMADA'
  `).get(
    periodo.desde,
    periodo.hasta
  ) as {
    cantidad: number
    totalCentavos: number
  }

  const pagos = db().prepare(`
    SELECT
      vp.metodo,
      COALESCE(SUM(vp.importe_centavos), 0)
        AS totalCentavos
    FROM venta_pagos vp
    INNER JOIN ventas v ON v.id = vp.venta_id
    WHERE v.fecha >= ?
      AND v.fecha < ?
      AND v.estado = 'CONFIRMADA'
    GROUP BY vp.metodo
  `).all(
    periodo.desde,
    periodo.hasta
  ) as Array<{
    metodo: string
    totalCentavos: number
  }>

  const manuales = db().prepare(`
    SELECT
      tipo,
      COALESCE(SUM(importe_centavos), 0)
        AS totalCentavos
    FROM movimientos_caja
    WHERE fecha >= ?
      AND fecha < ?
      AND metodo = 'EFECTIVO'
      AND tipo IN ('APORTACION', 'RETIRO')
    GROUP BY tipo
  `).all(
    periodo.desde,
    periodo.hasta
  ) as Array<{
    tipo: string
    totalCentavos: number
  }>

  const valorPago = (metodo: string) =>
    pagos.find((p) => p.metodo === metodo)
      ?.totalCentavos ?? 0

  const valorManual = (tipo: string) =>
    manuales.find((m) => m.tipo === tipo)
      ?.totalCentavos ?? 0

  return {
    desde: periodo.desde,
    hasta: periodo.hasta,
    ventasConfirmadas: ventas.cantidad,
    ventasCentavos: ventas.totalCentavos,
    efectivoCentavos: valorPago('EFECTIVO'),
    tarjetaCentavos: valorPago('TARJETA'),
    transferenciaCentavos: valorPago('TRANSFERENCIA'),
    aportacionesCentavos: valorManual('APORTACION'),
    retirosCentavos: valorManual('RETIRO')
  }
}

export function registrarIpcControlCaja(): void {
  ipcMain.handle(
    'cash-control:movement',
    (event, entrada: NuevoMovimiento) => {
      const usuario = exigirRol(
        event.sender.id,
        'ADMINISTRADOR'
      )

      return registrarMovimiento(usuario.id, entrada)
    }
  )

  ipcMain.handle(
    'cash-control:shifts',
    (event, periodo: Periodo) => {
      requerirSesion(event.sender.id)
      return listarJornadas(periodo)
    }
  )

  ipcMain.handle(
    'cash-control:movements',
    (event, periodo: Periodo) => {
      requerirSesion(event.sender.id)
      return listarMovimientos(periodo)
    }
  )

  ipcMain.handle(
    'cash-control:report',
    (event, periodo: Periodo) => {
      requerirSesion(event.sender.id)
      return obtenerReporte(periodo)
    }
  )
}
