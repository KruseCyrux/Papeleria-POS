
export interface PeriodoOperativo {
  desde: string
  hasta: string
}

export interface ProductoMasVendido {
  presentacionId: number
  producto: string
  presentacion: string
  codigo: string
  unidadesVendidas: number
  unidadesDevueltas: number
  unidadesNetas: number
  ingresoNetoCentavos: number
}

export interface ExistenciaBaja {
  productoId: number
  codigo: string
  producto: string
  categoria: string
  stockActual: number
  stockMinimo: number
  unidadBase: string
  faltante: number
  estado: 'AGOTADO' | 'BAJO'
}

export interface CompraPorProveedor {
  proveedorId: number
  proveedor: string
  comprasRecibidas: number
  importeCentavos: number
}

export interface MargenPorPresentacion {
  presentacionId: number
  producto: string
  presentacion: string
  unidadesNetas: number
  ingresoNetoCentavos: number
  costoNetoMicro: number
  gananciaBrutaMicro: number
  margenPorcentaje: number | null
}

export interface ReporteOperativo {
  periodo: PeriodoOperativo
  productosMasVendidos: ProductoMasVendido[]
  existenciasBajas: ExistenciaBaja[]
  comprasPorProveedor: CompraPorProveedor[]
  margenes: MargenPorPresentacion[]
}
