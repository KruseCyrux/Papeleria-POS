export interface InformacionAplicacion {
  nombre: string
  version: string
  plataforma: string
}

export interface PosAPI {
  obtenerInformacion(): Promise<InformacionAplicacion>
}

declare global {
  interface Window {
    posAPI: PosAPI
  }
}
