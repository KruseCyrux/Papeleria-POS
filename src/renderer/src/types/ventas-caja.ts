
export type MetodoPago = 'EFECTIVO' | 'TARJETA' | 'TRANSFERENCIA'

export interface PresentacionVenta {
  id: number
  productoId: number
  codigo: string
  nombreProducto: string
  tipo: 'PRODUCTO' | 'SERVICIO'
  nombrePresentacion: string
  unidadesBase: number
  precioCentavos: number
  codigoBarras: string
}

export interface LineaVenta {
  presentacionId: number
  cantidad: number
}

export interface ConfirmarVentaInput {
  detalles: LineaVenta[]
  metodo: MetodoPago
  recibidoCentavos?: number

  // Etapa 30 — Cliente asociado a la venta.
  // null o undefined significa Público en general.
  clienteId?: number | null
}

export interface ResultadoVenta {
  id: number
  folio: string
  totalCentavos: number
  recibidoCentavos: number | null
  cambioCentavos: number
}

export interface SesionCaja {
  id: number
  estado: 'ABIERTA' | 'CERRADA'
  fechaApertura: string
  fondoInicialCentavos: number
  usuarioApertura: string
  efectivoEsperadoCentavos: number
  ventasConfirmadas: number
}

export interface ResultadoCierreCaja {
  sesionId: number
  efectivoEsperadoCentavos: number
  efectivoContadoCentavos: number
  diferenciaCentavos: number
}

export interface ResumenVenta {
  id: number
  folio: string
  fecha: string
  usuario: string
  totalCentavos: number
  metodo: MetodoPago
  estado: string
}
