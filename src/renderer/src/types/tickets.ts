export type MetodoPagoTicket =
  | 'EFECTIVO'
  | 'TARJETA'
  | 'TRANSFERENCIA'

export interface LineaTicket {
  id: number
  descripcion: string
  cantidad: number
  precioUnitarioCentavos: number
  subtotalCentavos: number
}

export interface TicketVenta {
  id: number
  folio: string
  fecha: string
  vendedor: string
  estado: 'CONFIRMADA' | 'CANCELADA'
  totalCentavos: number
  metodo: MetodoPagoTicket
  recibidoCentavos: number | null
  cambioCentavos: number | null
  detalles: LineaTicket[]
}

export interface VentaParaTicket {
  id: number
  folio: string
  fecha: string
  estado: 'CONFIRMADA' | 'CANCELADA'
  totalCentavos: number
  metodo: MetodoPagoTicket
}
