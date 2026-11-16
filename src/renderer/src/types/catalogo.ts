
export type TipoCatalogo = 'PRODUCTO' | 'SERVICIO'

export interface PresentacionCatalogo {
  id?: number
  nombre: string
  unidadesBase: number
  precioCentavos: number
  codigoBarras: string
  activo: boolean
}

export interface MaterialServicio {
  materialId: number
  cantidadBase: number
}

export interface ProductoCatalogo {
  id: number
  codigo: string
  nombre: string
  descripcion: string
  categoria: string
  tipo: TipoCatalogo
  unidadBase: string
  stockBase: number | null
  stockMinimo: number | null
  costoMicro: number
  activo: boolean
  presentaciones: PresentacionCatalogo[]
  materiales: MaterialServicio[]
}

export interface GuardarProductoInput {
  id?: number
  codigo: string
  nombre: string
  descripcion: string
  categoria: string
  tipo: TipoCatalogo
  unidadBase: string
  stockInicial: number
  stockMinimo: number
  costoMicro: number
  activo: boolean
  presentaciones: PresentacionCatalogo[]
  materiales: MaterialServicio[]
}
