export type EstadoFacturaSimple =
  | 'EMITIDA'
  | 'ANULADA'

// ==========================================
// VENTAS DISPONIBLES PARA FACTURAR
// ==========================================

export interface VentaFacturable {
  id: number
  folio: string
  fecha: string
  totalCentavos: number
  clienteId: number | null
  clienteNombre: string | null
  facturada: boolean
}

// ==========================================
// DATOS HISTÓRICOS DEL EMISOR
// ==========================================

export interface EmisorFacturaSimple {
  nombre: string
  rfc: string
  direccion: string
  telefono: string
}

// ==========================================
// DATOS HISTÓRICOS DEL CLIENTE
// ==========================================

export interface ReceptorFacturaSimple {
  nombre: string
  rfc: string
  correo: string
  direccion: string
}

// ==========================================
// DETALLES DE LA VENTA ORIGINAL
// ==========================================

export interface DetalleFacturaSimple {
  descripcion: string
  cantidad: number
  precioUnitarioCentavos: number
  subtotalCentavos: number
}

// ==========================================
// FACTURA SIMPLE
// ==========================================

export interface FacturaSimple {
  id: number
  folio: string

  ventaId: number
  folioVenta: string

  clienteId: number | null

  fechaEmision: string
  estado: EstadoFacturaSimple

  emisor: EmisorFacturaSimple
  receptor: ReceptorFacturaSimple

  detalles: DetalleFacturaSimple[]

  totalCentavos: number

  fechaAnulacion: string | null
  motivoAnulacion: string | null
}

// ==========================================
// EMITIR FACTURA SIMPLE
// ==========================================

export interface EmitirFacturaSimpleInput {
  ventaId: number
  emisor: EmisorFacturaSimple
}

// ==========================================
// ANULAR FACTURA SIMPLE
// ==========================================

export interface AnularFacturaSimpleInput {
  facturaId: number
  motivo: string
}

// ==========================================
// API DEL MÓDULO
// ==========================================

export interface FacturasSimplesAPI {
  listarVentasFacturables(): Promise<VentaFacturable[]>

  listarFacturasSimples(): Promise<FacturaSimple[]>

  obtenerFacturaSimple(
    facturaId: number
  ): Promise<FacturaSimple>

  emitirFacturaSimple(
    datos: EmitirFacturaSimpleInput
  ): Promise<FacturaSimple>

  anularFacturaSimple(
    datos: AnularFacturaSimpleInput
  ): Promise<FacturaSimple>
}
