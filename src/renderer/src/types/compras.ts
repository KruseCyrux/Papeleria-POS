export interface Proveedor {
  id: number
  nombre: string
  telefono: string
  correo: string
  direccion: string
  activo: boolean
}

export interface GuardarProveedorInput {
  id?: number
  nombre: string
  telefono: string
  correo: string
  direccion: string
  activo: boolean
}

export interface ProductoCompra {
  id: number
  codigo: string
  nombre: string
  unidadBase: string
  stockBase: number
  costoPromedioMicro: number
  activo: boolean
}

export type EstadoCompra =
  | 'BORRADOR'
  | 'RECIBIDA'
  | 'ANULADA'

export interface DetalleCompra {
  id: number
  productoId: number
  codigo: string
  nombre: string
  unidadBase: string
  cantidadBase: number
  costoTotalCentavos: number
  costoUnitarioMicro: number
}

export interface Compra {
  id: number
  folio: string
  proveedorId: number
  proveedorNombre: string
  usuarioNombre: string
  fechaCompra: string
  fechaRecepcion: string | null
  estado: EstadoCompra
  totalCentavos: number
  detalles: DetalleCompra[]
}

export interface CrearCompraInput {
  proveedorId: number
  fechaCompra: string
  detalles: Array<{
    productoId: number
    cantidadBase: number
    costoTotalCentavos: number
  }>
}

export interface ResultadoRecepcionCompra {
  ok: true
  movimientos: number
}
