
import { randomUUID } from 'node:crypto'
import { ipcMain } from 'electron'

import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'

// ==========================================
// TIPOS
// ==========================================

type EstadoFacturaSimple = 'EMITIDA' | 'ANULADA'

interface EmisorInput {
  nombre: string
  rfc: string
  direccion: string
  telefono: string
}

interface EmitirFacturaInput {
  ventaId: number
  emisor: EmisorInput
}

interface AnularFacturaInput {
  facturaId: number
  motivo: string
}

interface VentaFila {
  id: number
  folio: string
  fecha: string
  estado: string
  totalCentavos: number
  clienteId: number | null
}

interface ClienteFila {
  id: number
  nombre: string
  rfc: string
  correo: string
  direccion: string
}

interface DetalleFila {
  descripcion: string
  cantidad: number
  precioUnitarioCentavos: number
  subtotalCentavos: number
}

interface FacturaFila {
  id: number
  folio: string
  ventaId: number
  folioVenta: string
  clienteId: number | null
  fechaEmision: string

  emisorNombre: string
  emisorRfc: string
  emisorDireccion: string
  emisorTelefono: string

  clienteNombre: string
  clienteRfc: string
  clienteCorreo: string
  clienteDireccion: string

  totalCentavos: number
  estado: EstadoFacturaSimple

  fechaAnulacion: string | null
  motivoAnulacion: string | null
}

// ==========================================
// BASE DE DATOS
// ==========================================

function db() {
  return getDatabase()
}

// ==========================================
// VALIDACIONES
// ==========================================

function enteroPositivo(
  valor: unknown,
  campo: string
): number {
  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor < 1
  ) {
    throw new Error(`${campo} inválido.`)
  }

  return valor
}

function texto(
  valor: unknown,
  campo: string,
  maximo: number,
  obligatorio = false
): string {
  if (typeof valor !== 'string') {
    throw new Error(`${campo} debe ser texto.`)
  }

  const limpio = valor.trim()

  if (limpio.length > maximo) {
    throw new Error(
      `${campo} no puede superar ${maximo} caracteres.`
    )
  }

  if (obligatorio && !limpio) {
    throw new Error(`${campo} es obligatorio.`)
  }

  return limpio
}

function validarEmisor(
  entrada: unknown
): EmisorInput {
  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {
    throw new Error(
      'Debes proporcionar los datos del negocio.'
    )
  }

  const datos = entrada as Record<string, unknown>

  const nombre = texto(
    datos.nombre,
    'Nombre del negocio',
    150,
    true
  )

  const rfc = texto(
    datos.rfc ?? '',
    'RFC del negocio',
    13
  ).toUpperCase()

  const direccion = texto(
    datos.direccion ?? '',
    'Dirección del negocio',
    500
  )

  const telefono = texto(
    datos.telefono ?? '',
    'Teléfono del negocio',
    30
  )

  if (
    rfc &&
    !/^([A-ZÑ&]{3}\d{6}[A-Z0-9]{3}|[A-ZÑ&]{4}\d{6}[A-Z0-9]{3})$/.test(rfc)
  ) {
    throw new Error(
      'El RFC del negocio no tiene un formato válido.'
    )
  }

  return {
    nombre,
    rfc,
    direccion,
    telefono
  }
}

// ==========================================
// SESIONES Y PERMISOS
// ==========================================

function sesionRequerida(
  webContentsId: number
) {
  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    !['ADMINISTRADOR', 'CAJERO'].includes(
      sesion.rolActivo
    )
  ) {
    throw new Error(
      'Necesitas una sesión activa para consultar comprobantes.'
    )
  }

  return sesion
}

function administradorRequerido(
  webContentsId: number
) {
  const sesion = sesionRequerida(webContentsId)

  if (sesion.rolActivo !== 'ADMINISTRADOR') {
    throw new Error(
      'La anulación de comprobantes requiere el rol Administrador.'
    )
  }

  return sesion
}

// ==========================================
// TRANSACCIONES
// ==========================================

function transaccion<T>(
  operacion: () => T
): T {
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

// ==========================================
// AUDITORÍA
// ==========================================

function auditar(
  usuarioId: number,
  accion: string,
  facturaId: number,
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
    VALUES (?, ?, 'facturas_simples', ?, ?, ?, ?)
  `).run(
    usuarioId,
    accion,
    facturaId,
    anterior === null
      ? null
      : JSON.stringify(anterior),
    nuevo === null
      ? null
      : JSON.stringify(nuevo),
    fecha
  )
}

// ==========================================
// DETALLES HISTÓRICOS DE LA VENTA
// ==========================================

function obtenerDetallesVenta(
  ventaId: number
): DetalleFila[] {
  const detalles = db().prepare(`
    SELECT
      descripcion_historica AS descripcion,
      cantidad,
      precio_unitario_centavos
        AS precioUnitarioCentavos,
      subtotal_centavos
        AS subtotalCentavos
    FROM venta_detalles
    WHERE venta_id = ?
    ORDER BY id
  `).all(ventaId) as unknown as DetalleFila[]

  if (!detalles.length) {
    throw new Error(
      'La venta no contiene artículos.'
    )
  }

  return detalles
}

function verificarDetalles(
  detalles: DetalleFila[],
  totalCentavos: number
): void {
  const total = detalles.reduce(
    (suma, detalle) =>
      suma + BigInt(detalle.subtotalCentavos),
    0n
  )

  if (total !== BigInt(totalCentavos)) {
    throw new Error(
      'Los detalles no coinciden con el importe original de la venta.'
    )
  }
}

// ==========================================
// LISTAR VENTAS FACTURABLES
// ==========================================

function listarVentasFacturables() {
  return db().prepare(`
    SELECT
      v.id,
      v.folio,
      v.fecha,
      v.total_centavos AS totalCentavos,
      v.cliente_id AS clienteId,
      c.nombre AS clienteNombre,
      0 AS facturada

    FROM ventas v

    LEFT JOIN clientes c
      ON c.id = v.cliente_id

    WHERE v.estado = 'CONFIRMADA'

      AND NOT EXISTS (
        SELECT 1
        FROM facturas_simples f
        WHERE f.venta_id = v.id
      )

    ORDER BY v.id DESC
    LIMIT 100
  `).all().map((fila) => ({
    ...fila,
    facturada: false
  }))
}

// ==========================================
// OBTENER CLIENTE DE LA VENTA
// ==========================================

function obtenerClienteVenta(
  clienteId: number | null
): ClienteFila | null {
  if (clienteId === null) {
    return null
  }

  const cliente = db().prepare(`
    SELECT
      id,
      nombre,
      rfc,
      correo,
      direccion
    FROM clientes
    WHERE id = ?
  `).get(clienteId) as unknown as
    ClienteFila | undefined

  return cliente ?? null
}

// ==========================================
// CONSULTAR FACTURA
// ==========================================

function obtenerFacturaSimple(
  facturaId: number
) {
  const id = enteroPositivo(
    facturaId,
    'ID de factura simple'
  )

  const factura = db().prepare(`
    SELECT
      f.id,
      f.folio,
      f.venta_id AS ventaId,
      v.folio AS folioVenta,
      f.cliente_id AS clienteId,
      f.fecha_emision AS fechaEmision,

      f.emisor_nombre AS emisorNombre,
      f.emisor_rfc AS emisorRfc,
      f.emisor_direccion AS emisorDireccion,
      f.emisor_telefono AS emisorTelefono,

      f.cliente_nombre AS clienteNombre,
      f.cliente_rfc AS clienteRfc,
      f.cliente_correo AS clienteCorreo,
      f.cliente_direccion AS clienteDireccion,

      f.total_centavos AS totalCentavos,
      f.estado,
      f.fecha_anulacion AS fechaAnulacion,
      f.motivo_anulacion AS motivoAnulacion

    FROM facturas_simples f

    INNER JOIN ventas v
      ON v.id = f.venta_id

    WHERE f.id = ?
    LIMIT 1
  `).get(id) as unknown as FacturaFila | undefined

  if (!factura) {
    throw new Error(
      'No se encontró el comprobante solicitado.'
    )
  }

  const detalles = obtenerDetallesVenta(
    factura.ventaId
  )

  verificarDetalles(
    detalles,
    factura.totalCentavos
  )

  return {
    id: factura.id,
    folio: factura.folio,

    ventaId: factura.ventaId,
    folioVenta: factura.folioVenta,
    clienteId: factura.clienteId,

    fechaEmision: factura.fechaEmision,
    estado: factura.estado,

    emisor: {
      nombre: factura.emisorNombre,
      rfc: factura.emisorRfc,
      direccion: factura.emisorDireccion,
      telefono: factura.emisorTelefono
    },

    receptor: {
      nombre: factura.clienteNombre,
      rfc: factura.clienteRfc,
      correo: factura.clienteCorreo,
      direccion: factura.clienteDireccion
    },

    detalles,

    totalCentavos: factura.totalCentavos,
    fechaAnulacion: factura.fechaAnulacion,
    motivoAnulacion: factura.motivoAnulacion
  }
}

// ==========================================
// LISTAR FACTURAS SIMPLES
// ==========================================

function listarFacturasSimples() {
  const filas = db().prepare(`
    SELECT id
    FROM facturas_simples
    ORDER BY id DESC
    LIMIT 100
  `).all() as unknown as Array<{
    id: number
  }>

  return filas.map((fila) =>
    obtenerFacturaSimple(fila.id)
  )
}

// ==========================================
// EMITIR FACTURA SIMPLE
// ==========================================

function emitirFacturaSimple(
  usuarioId: number,
  entrada: unknown
) {
  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {
    throw new Error(
      'Los datos del comprobante son inválidos.'
    )
  }

  const datos = entrada as Record<string, unknown>

  const ventaId = enteroPositivo(
    datos.ventaId,
    'ID de venta'
  )

  const emisor = validarEmisor(
    datos.emisor
  )

  return transaccion(() => {
    // ======================================
    // CONSULTAR VENTA ORIGINAL
    // ======================================

    const venta = db().prepare(`
      SELECT
        id,
        folio,
        fecha,
        estado,
        total_centavos AS totalCentavos,
        cliente_id AS clienteId
      FROM ventas
      WHERE id = ?
      LIMIT 1
    `).get(ventaId) as unknown as VentaFila | undefined

    if (!venta) {
      throw new Error(
        'La venta solicitada no existe.'
      )
    }

    if (venta.estado !== 'CONFIRMADA') {
      throw new Error(
        'Solo se pueden emitir comprobantes de ventas confirmadas.'
      )
    }

    // ======================================
    // IMPEDIR FACTURAS DUPLICADAS
    // ======================================

    const existente = db().prepare(`
      SELECT id
      FROM facturas_simples
      WHERE venta_id = ?
      LIMIT 1
    `).get(ventaId)

    if (existente) {
      throw new Error(
        'Esta venta ya tiene una factura simple registrada.'
      )
    }

    // ======================================
    // VALIDAR DETALLES E IMPORTE
    // ======================================

    const detalles = obtenerDetallesVenta(
      ventaId
    )

    verificarDetalles(
      detalles,
      venta.totalCentavos
    )

    const pagos = db().prepare(`
      SELECT importe_centavos AS importeCentavos
      FROM venta_pagos
      WHERE venta_id = ?
    `).all(ventaId) as unknown as Array<{
      importeCentavos: number
    }>

    if (
      pagos.length !== 1 ||
      pagos[0].importeCentavos !==
        venta.totalCentavos
    ) {
      throw new Error(
        'Los pagos de la venta requieren revisión.'
      )
    }

    // ======================================
    // DATOS DEL RECEPTOR
    // ======================================

    const cliente = obtenerClienteVenta(
      venta.clienteId
    )

    const receptor = {
      nombre: cliente?.nombre ??
        'Público en general',
      rfc: cliente?.rfc ?? '',
      correo: cliente?.correo ?? '',
      direccion: cliente?.direccion ?? ''
    }

    // ======================================
    // FOLIO Y FECHA
    // ======================================

    const fecha = new Date().toISOString()

    const folio =
      `FS-${randomUUID()
        .replaceAll('-', '')
        .slice(0, 16)
        .toUpperCase()}`

    // ======================================
    // GUARDAR COMPROBANTE
    // ======================================

    const resultado = db().prepare(`
      INSERT INTO facturas_simples (
        folio,
        venta_id,
        cliente_id,
        usuario_id,
        fecha_emision,

        emisor_nombre,
        emisor_rfc,
        emisor_direccion,
        emisor_telefono,

        cliente_nombre,
        cliente_rfc,
        cliente_correo,
        cliente_direccion,

        total_centavos,
        estado
      )
      VALUES (
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, 'EMITIDA'
      )
    `).run(
      folio,
      ventaId,
      venta.clienteId,
      usuarioId,
      fecha,

      emisor.nombre,
      emisor.rfc,
      emisor.direccion,
      emisor.telefono,

      receptor.nombre,
      receptor.rfc,
      receptor.correo,
      receptor.direccion,

      venta.totalCentavos
    )

    const facturaId = Number(
      resultado.lastInsertRowid
    )

    // ======================================
    // AUDITORÍA
    // ======================================

    auditar(
      usuarioId,
      'EMITIR_FACTURA_SIMPLE',
      facturaId,
      null,
      {
        folio,
        ventaId,
        clienteId: venta.clienteId,
        totalCentavos: venta.totalCentavos,
        fechaEmision: fecha
      },
      fecha
    )

    return obtenerFacturaSimple(
      facturaId
    )
  })
}

// ==========================================
// ANULAR FACTURA SIMPLE
// ==========================================

function anularFacturaSimple(
  usuarioId: number,
  entrada: unknown
) {
  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {
    throw new Error(
      'Los datos de anulación son inválidos.'
    )
  }

  const datos = entrada as Record<string, unknown>

  const facturaId = enteroPositivo(
    datos.facturaId,
    'ID de factura simple'
  )

  const motivo = texto(
    datos.motivo,
    'Motivo de anulación',
    1000,
    true
  )

  if (motivo.length < 5) {
    throw new Error(
      'El motivo debe contener al menos cinco caracteres.'
    )
  }

  return transaccion(() => {
    const anterior = obtenerFacturaSimple(
      facturaId
    )

    if (anterior.estado === 'ANULADA') {
      throw new Error(
        'El comprobante ya está anulado.'
      )
    }

    const fecha = new Date().toISOString()

    const resultado = db().prepare(`
      UPDATE facturas_simples
      SET
        estado = 'ANULADA',
        fecha_anulacion = ?,
        motivo_anulacion = ?
      WHERE id = ?
        AND estado = 'EMITIDA'
    `).run(
      fecha,
      motivo,
      facturaId
    )

    if (resultado.changes !== 1) {
      throw new Error(
        'No se pudo anular el comprobante.'
      )
    }

    auditar(
      usuarioId,
      'ANULAR_FACTURA_SIMPLE',
      facturaId,
      {
        estado: anterior.estado
      },
      {
        estado: 'ANULADA',
        motivo,
        fechaAnulacion: fecha
      },
      fecha
    )

    return obtenerFacturaSimple(
      facturaId
    )
  })
}

// ==========================================
// REGISTRO DE CANALES IPC
// ==========================================

export function registrarIpcFacturasSimples(): void {

  ipcMain.handle(
    'simple-invoices:available-sales',
    (event) => {
      sesionRequerida(event.sender.id)

      return listarVentasFacturables()
    }
  )

  ipcMain.handle(
    'simple-invoices:list',
    (event) => {
      sesionRequerida(event.sender.id)

      return listarFacturasSimples()
    }
  )

  ipcMain.handle(
    'simple-invoices:get',
    (event, facturaId: number) => {
      sesionRequerida(event.sender.id)

      return obtenerFacturaSimple(
        facturaId
      )
    }
  )

  ipcMain.handle(
    'simple-invoices:issue',
    (event, datos: EmitirFacturaInput) => {
      const sesion = sesionRequerida(
        event.sender.id
      )

      return emitirFacturaSimple(
        sesion.id,
        datos
      )
    }
  )

  ipcMain.handle(
    'simple-invoices:void',
    (event, datos: AnularFacturaInput) => {
      const sesion = administradorRequerido(
        event.sender.id
      )

      return anularFacturaSimple(
        sesion.id,
        datos
      )
    }
  )
}
