export interface VentaCancelable {
  id: number
  folio: string
  fecha: string
  totalCentavos: number
  vendedor: string
}

export interface CancelarVentaInput {
  ventaId: number
  motivo: string
  articulosDevueltos: true
  autorizador: {
    username: string
    password: string
  }
}

export interface ResultadoCancelacion {
  ok: true
  folio: string
  devolucionId: number
  reembolsoCentavos: number
}
