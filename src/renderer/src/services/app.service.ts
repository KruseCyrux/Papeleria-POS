
import type {
  InformacionAplicacion
} from '../types/pos-api'

export const appService = {
  async obtenerInformacion(): Promise<InformacionAplicacion> {
    if (!window.posAPI) {
      throw new Error(
        'La API de Electron no está disponible'
      )
    }

    return window.posAPI.obtenerInformacion()
  }
}
