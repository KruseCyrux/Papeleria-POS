
export interface ProductoInventario {
  id: number
  codigo: string
  nombre: string
  categoria: string
  unidadBase: string
  stockBase: number
  stockMinimo: number
  costoPromedioMicro: number
  activo: boolean
}

export type TipoAjusteInventario =
  | 'AJUSTE_ENTRADA'
  | 'AJUSTE_SALIDA'

export interface MovimientoInventario {
  id: number
  productoId: number
  codigoProducto: string
  nombreProducto: string
  usuarioId: number
  nombreUsuario: string
  autorizacionId: number | null
  nombreAutorizador: string | null
  tipo: string
  cantidadDelta: number
  stockAnterior: number
  stockNuevo: number
  costoTotalMicro: number | null
  motivo: string | null
  fecha: string
}

export interface AjustarInventarioInput {
  productoId: number
  tipo: TipoAjusteInventario
  cantidad: number
  motivo: string
  autorizador: {
    username: string
    password: string
  }
}

export interface ResultadoAjusteInventario {
  ok: boolean
  movimientoId: number
  stockNuevo: number
}
