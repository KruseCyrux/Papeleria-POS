import { getDatabase } from '../../database'

// ==========================================
// TIPOS
// ==========================================

export interface EstadoConfiguracion {
  requiereConfiguracion: boolean
}

// ==========================================
// CONSULTAR CONFIGURACIÓN INICIAL
// ==========================================

export function obtenerEstadoConfiguracion(): EstadoConfiguracion {
  const db = getDatabase()

  const resultado = db.prepare(`
    SELECT COUNT(*) AS total
    FROM usuarios
  `).get() as { total: number }

  return {
    requiereConfiguracion: resultado.total === 0
  }
}
