
export interface PeriodoCaja {
  desde: string
  hasta: string
}

export type TipoMovimientoManual =
  | 'APORTACION'
  | 'RETIRO'

export interface MovimientoCaja {
  id: number
  sesionCajaId: number
  tipo: string
  metodo: string
  importeCentavos: number
  motivo: string | null
  fecha: string
  usuario: string
}

export interface JornadaCaja {
  id: number
  estado: 'ABIERTA' | 'CERRADA'
  fechaApertura: string
  fechaCierre: string | null
  usuarioApertura: string
  usuarioCierre: string | null
  fondoInicialCentavos: number
  efectivoEsperadoCentavos: number | null
  efectivoContadoCentavos: number | null
  diferenciaCentavos: number | null
}

export interface ReporteCaja {
  desde: string
  hasta: string
  ventasConfirmadas: number
  ventasCentavos: number
  efectivoCentavos: number
  tarjetaCentavos: number
  transferenciaCentavos: number
  aportacionesCentavos: number
  retirosCentavos: number
}

export interface RegistrarMovimientoCajaInput {
  tipo: TipoMovimientoManual
  importeCentavos: number
  motivo: string
}

export interface ResultadoMovimientoCaja {
  ok: true
  id: number
  efectivoEsperadoCentavos: number
}
