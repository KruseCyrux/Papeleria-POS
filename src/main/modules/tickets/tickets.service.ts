
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'

// ==========================================
// INTERFACES
// ==========================================

interface VentaFila {
  id: number
  folio: string
  fecha: string
  vendedor: string
  estado: 'CONFIRMADA' | 'CANCELADA'
  totalCentavos: number
}

interface PagoFila {
  metodo: 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'
  importeCentavos: number
  recibidoCentavos: number | null
  cambioCentavos: number | null
}

interface DetalleFila {
  id: number
  descripcion: string
  cantidad: number
  precioUnitarioCentavos: number
  subtotalCentavos: number
}

// ==========================================
// CONTROL DE ACCESO
// ==========================================

function exigirSesion(
  webContentsId: number
): void {
  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    !['ADMINISTRADOR', 'CAJERO'].includes(
      sesion.rolActivo
    )
  ) {
    throw new Error(
      'Debes iniciar sesión para consultar tickets.'
    )
  }
}

// ==========================================
// CONSULTAR TICKET DE VENTA
// ==========================================

function consultarTicket(
  ventaId: number
) {
  if (
    !Number.isSafeInteger(ventaId) ||
    ventaId < 1
  ) {
    throw new Error(
      'Identificador de venta inválido.'
    )
  }

  const db = getDatabase()

  // ========================================
  // DATOS GENERALES DE LA VENTA
  // ========================================

  const venta = db.prepare(`
    SELECT
      v.id,
      v.folio,
      v.fecha,
      u.nombre AS vendedor,
      v.estado,
      v.total_centavos AS totalCentavos

    FROM ventas v

    INNER JOIN usuarios u
      ON u.id = v.usuario_id

    WHERE v.id = ?
      AND v.estado IN (
        'CONFIRMADA',
        'CANCELADA'
      )
  `).get(
    ventaId
  ) as VentaFila | undefined

  if (!venta) {
    throw new Error(
      'No se encontró la venta solicitada.'
    )
  }

  // ========================================
  // CONSULTAR PAGOS
  // ========================================

  const pagos = db.prepare(`
    SELECT
      metodo,
      importe_centavos AS importeCentavos,
      recibido_centavos AS recibidoCentavos,
      cambio_centavos AS cambioCentavos

    FROM venta_pagos

    WHERE venta_id = ?

    ORDER BY id
  `).all(
    ventaId
  ) as unknown as PagoFila[]

  // ========================================
  // VALIDAR CONSISTENCIA DEL PAGO
  // ========================================

  if (
    pagos.length !== 1 ||
    pagos[0].importeCentavos !==
      venta.totalCentavos
  ) {
    throw new Error(
      'El comprobante requiere revisar los pagos de esta venta.'
    )
  }

  // ========================================
  // CONSULTAR ARTÍCULOS VENDIDOS
  // ========================================

  const detalles = db.prepare(`
    SELECT
      id,
      descripcion_historica AS descripcion,
      cantidad,
      precio_unitario_centavos AS precioUnitarioCentavos,
      subtotal_centavos AS subtotalCentavos

    FROM venta_detalles

    WHERE venta_id = ?

    ORDER BY id
  `).all(
    ventaId
  ) as unknown as DetalleFila[]

  if (!detalles.length) {
    throw new Error(
      'La venta no tiene artículos.'
    )
  }

  // ========================================
  // VERIFICAR TOTAL DEL COMPROBANTE
  // ========================================

  const totalDetalles = detalles.reduce(
    (suma, detalle) =>
      suma +
      BigInt(detalle.subtotalCentavos),
    0n
  )

  if (
    totalDetalles !==
    BigInt(venta.totalCentavos)
  ) {
    throw new Error(
      'Los importes del comprobante no coinciden.'
    )
  }

  // ========================================
  // RESULTADO
  // ========================================

  return {
    ...venta,
    metodo: pagos[0].metodo,
    recibidoCentavos:
      pagos[0].recibidoCentavos,
    cambioCentavos:
      pagos[0].cambioCentavos,
    detalles
  }
}

// ==========================================
// LISTAR VENTAS PARA TICKET
// ==========================================

function listarVentasParaTicket() {
  const db = getDatabase()

  return db.prepare(`
    SELECT
      v.id,
      v.folio,
      v.fecha,
      v.estado,
      v.total_centavos AS totalCentavos,

      (
        SELECT p.metodo
        FROM venta_pagos p
        WHERE p.venta_id = v.id
        ORDER BY p.id
        LIMIT 1
      ) AS metodo

    FROM ventas v

    WHERE v.estado IN (
      'CONFIRMADA',
      'CANCELADA'
    )

      AND (
        SELECT COUNT(*)
        FROM venta_pagos p
        WHERE p.venta_id = v.id
      ) = 1

    ORDER BY v.id DESC

    LIMIT 100
  `).all()
}

// ==========================================
// CANALES IPC
// ==========================================

export function registrarIpcTickets(): void {

  // ========================================
  // LISTAR TICKETS
  // ========================================

  ipcMain.handle(
    'tickets:list',
    event => {
      exigirSesion(
        event.sender.id
      )

      return listarVentasParaTicket()
    }
  )

  // ========================================
  // CONSULTAR TICKET ESPECÍFICO
  // ========================================

  ipcMain.handle(
    'tickets:get',
    (
      event,
      ventaId: number
    ) => {
      exigirSesion(
        event.sender.id
      )

      return consultarTicket(
        ventaId
      )
    }
  )
}
