export interface PeriodoFinanciero {
  desde: string
  hasta: string
}

export interface ResumenFinanciero {
  periodo: PeriodoFinanciero
  cantidadVentas: number
  ventasBrutasCentavos: number
  reembolsosCentavos: number
  ventasNetasCentavos: number
  costoVentasMicro: number
  costoReintegradoMicro: number
  costoNetoMicro: number
  gananciaBrutaMicro: number
  porcentajeMargen: number | null
  cantidadDevoluciones: number
  cantidadCancelaciones: number
}

export interface DetalleHistorialDevolucion {
  descripcion: string
  cantidad: number
  importeCentavos: number
  reingresaInventario: boolean
}

export interface HistorialDevolucion {
  id: number
  ventaId: number
  folio: string
  tipo: 'CANCELACION' | 'DEVOLUCION'
  fecha: string
  motivo: string
  importeCentavos: number
  metodo: string
  solicitante: string
  autorizador: string
  detalles: DetalleHistorialDevolucion[]
}

export interface ReporteFinancieroCompleto {
  resumen: ResumenFinanciero
  historial: HistorialDevolucion[]
}
