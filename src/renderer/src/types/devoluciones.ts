export type MetodoReembolso =
  | 'EFECTIVO'
  | 'TARJETA'
  | 'TRANSFERENCIA'

export interface DetalleDevolucion {
  ventaDetalleId: number
  descripcion: string
  cantidadVendida: number
  cantidadDevuelta: number
  cantidadDisponible: number
  precioUnitarioCentavos: number
}

export interface VentaParaDevolucion {
  id: number
  folio: string
  fecha: string
  vendedor: string
  totalCentavos: number
  devueltoCentavos: number
  metodo: MetodoReembolso
  detalles: DetalleDevolucion[]
}

export interface LineaDevolucionInput {
  ventaDetalleId: number
  cantidad: number
  reingresaInventario: boolean
}

export interface RegistrarDevolucionInput {
  ventaId: number
  motivo: string
  detalles: LineaDevolucionInput[]
  reembolsoExternoConfirmado: boolean
  autorizador: {
    username: string
    password: string
  }
}

export interface ResultadoDevolucion {
  ok: true
  devolucionId: number
  folioVenta: string
  metodo: MetodoReembolso
  importeCentavos: number
}
