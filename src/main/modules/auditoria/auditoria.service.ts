
import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'

interface FiltrosEntrada {
  desde: string
  hasta: string
  usuarioId: number | null
  accion: string
  pagina: number
  limite: number
}

interface FiltrosValidados extends FiltrosEntrada {}

interface RegistroFila {
  id: number
  fecha: string
  accion: string
  entidad: string
  entidadId: number | null

  usuarioId: number
  usuarioNombre: string
  usuarioUsername: string

  autorizacionId: number | null
  autorizadorNombre: string | null
  autorizadorUsername: string | null
  operacionAutorizada: string | null
  motivoAutorizacion: string | null
  fechaAutorizacion: string | null

  datosAnterioresRaw: string | null
  datosNuevosRaw: string | null
}

interface AutorizacionFila {
  id: number
  fecha: string
  operacion: string
  motivo: string | null
  solicitante: string
  solicitanteUsername: string
  autorizador: string
  autorizadorUsername: string
  registrosVinculados: number
}

const MAX_LIMITE = 100
const MAX_RANGO_DIAS = 366

function db() {
  return getDatabase()
}

// ==========================================
// CONTROL DE ACCESO
// ==========================================

function exigirAdministrador(webContentsId: number): void {
  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    sesion.rolActivo !== 'ADMINISTRADOR'
  ) {
    throw new Error(
      'Solo un Administrador puede consultar la auditoría.'
    )
  }
}

// ==========================================
// VALIDACIÓN DE FILTROS
// ==========================================

function validarFiltros(
  entrada: unknown
): FiltrosValidados {
  if (!entrada || typeof entrada !== 'object') {
    throw new Error('Filtros de auditoría inválidos.')
  }

  const valor = entrada as Partial<FiltrosEntrada>

  const formato =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/

  if (
    typeof valor.desde !== 'string' ||
    typeof valor.hasta !== 'string' ||
    !formato.test(valor.desde) ||
    !formato.test(valor.hasta)
  ) {
    throw new Error('Las fechas deben estar en formato ISO UTC.')
  }

  const inicio = Date.parse(valor.desde)
  const fin = Date.parse(valor.hasta)

  if (
    !Number.isFinite(inicio) ||
    !Number.isFinite(fin) ||
    new Date(inicio).toISOString() !== valor.desde ||
    new Date(fin).toISOString() !== valor.hasta ||
    inicio >= fin ||
    fin - inicio > MAX_RANGO_DIAS * 86_400_000
  ) {
    throw new Error(
      'Selecciona un rango de fechas válido de máximo 366 días.'
    )
  }

  if (
    valor.usuarioId !== null &&
    (
      typeof valor.usuarioId !== 'number' ||
      !Number.isSafeInteger(valor.usuarioId) ||
      valor.usuarioId < 1
    )
  ) {
    throw new Error('El usuario seleccionado es inválido.')
  }

  if (
    typeof valor.accion !== 'string' ||
    valor.accion.length > 100
  ) {
    throw new Error('La acción seleccionada es inválida.')
  }

  if (
    typeof valor.pagina !== 'number' ||
    !Number.isSafeInteger(valor.pagina) ||
    valor.pagina < 1
  ) {
    throw new Error('Número de página inválido.')
  }

  if (
    typeof valor.limite !== 'number' ||
    !Number.isSafeInteger(valor.limite) ||
    valor.limite < 1 ||
    valor.limite > MAX_LIMITE
  ) {
    throw new Error('Límite de registros inválido.')
  }

  return {
    desde: valor.desde,
    hasta: valor.hasta,
    usuarioId: valor.usuarioId,
    accion: valor.accion.trim(),
    pagina: valor.pagina,
    limite: valor.limite
  }
}

// ==========================================
// PROTECCIÓN DE INFORMACIÓN SENSIBLE
// ==========================================

const CAMPOS_SENSIBLES = [
  /password/i,
  /contrase[nñ]a/i,
  /passwd/i,
  /secret/i,
  /token/i,
  /authorization/i,
  /cookie/i,
  /credential/i,
  /api.?key/i,
  /hash/i,
  /private.?key/i
]

function campoSensible(nombre: string): boolean {
  return CAMPOS_SENSIBLES.some(
    expresion => expresion.test(nombre)
  )
}

function ocultarCampos(
  valor: unknown,
  profundidad = 0
): unknown {
  if (profundidad >= 10) {
    return '[Profundidad máxima alcanzada]'
  }

  if (Array.isArray(valor)) {
    return valor
      .slice(0, 200)
      .map(item =>
        ocultarCampos(item, profundidad + 1)
      )
  }

  if (
    valor !== null &&
    typeof valor === 'object'
  ) {
    const resultado: Record<string, unknown> = {}

    for (
      const [clave, contenido] of
      Object.entries(valor).slice(0, 200)
    ) {
      resultado[clave] = campoSensible(clave)
        ? '[OCULTO]'
        : ocultarCampos(contenido, profundidad + 1)
    }

    return resultado
  }

  if (typeof valor === 'string') {
    return valor.length > 4000
      ? `${valor.slice(0, 4000)}…`
      : valor
  }

  return valor
}

function leerJsonSeguro(
  contenido: string | null
): unknown {
  if (!contenido) return null

  try {
    return ocultarCampos(JSON.parse(contenido))
  } catch {
    // No mostrar el texto original si no puede
    // inspeccionarse para ocultar datos sensibles.
    return '[Contenido no disponible]'
  }
}

// ==========================================
// OPCIONES DE FILTROS
// ==========================================

function obtenerOpcionesAuditoria() {
  const usuarios = db().prepare(`
    SELECT
      id,
      nombre,
      username
    FROM usuarios
    ORDER BY nombre COLLATE NOCASE, id
  `).all() as Array<{
    id: number
    nombre: string
    username: string
  }>

  const acciones = db().prepare(`
    SELECT DISTINCT accion
    FROM auditoria
    ORDER BY accion COLLATE NOCASE
  `).all() as Array<{ accion: string }>

  return {
    usuarios,
    acciones: acciones.map(fila => fila.accion)
  }
}

// ==========================================
// HISTORIAL DE AUDITORÍA
// ==========================================

function consultarAuditoria(
  entrada: unknown
) {
  const filtros = validarFiltros(entrada)

  const condiciones: string[] = [
    'a.fecha >= ?',
    'a.fecha < ?'
  ]

  const parametros: Array<string | number> = [
    filtros.desde,
    filtros.hasta
  ]

  if (filtros.usuarioId !== null) {
    condiciones.push('a.usuario_id = ?')
    parametros.push(filtros.usuarioId)
  }

  if (filtros.accion) {
    condiciones.push('a.accion = ?')
    parametros.push(filtros.accion)
  }

  const where = condiciones.join(' AND ')

  const conteo = db().prepare(`
    SELECT COUNT(*) AS total
    FROM auditoria a
    WHERE ${where}
  `).get(...parametros) as { total: number }

  const total = conteo.total
  const totalPaginas = Math.max(
    1,
    Math.ceil(total / filtros.limite)
  )

  const pagina = Math.min(
    filtros.pagina,
    totalPaginas
  )

  const offset = (pagina - 1) * filtros.limite

  const filas = db().prepare(`
    SELECT
      a.id,
      a.fecha,
      a.accion,
      a.entidad,
      a.entidad_id AS entidadId,

      a.usuario_id AS usuarioId,
      u.nombre AS usuarioNombre,
      u.username AS usuarioUsername,

      a.autorizacion_id AS autorizacionId,
      adm.nombre AS autorizadorNombre,
      adm.username AS autorizadorUsername,
      aut.operacion AS operacionAutorizada,
      aut.motivo AS motivoAutorizacion,
      aut.fecha AS fechaAutorizacion,

      a.datos_anteriores AS datosAnterioresRaw,
      a.datos_nuevos AS datosNuevosRaw

    FROM auditoria a

    INNER JOIN usuarios u
      ON u.id = a.usuario_id

    LEFT JOIN autorizaciones aut
      ON aut.id = a.autorizacion_id

    LEFT JOIN usuarios adm
      ON adm.id = aut.autorizador_id

    WHERE ${where}

    ORDER BY a.fecha DESC, a.id DESC
    LIMIT ? OFFSET ?
  `).all(
    ...parametros,
    filtros.limite,
    offset
  ) as unknown as RegistroFila[]

  return {
    registros: filas.map(fila => ({
      id: fila.id,
      fecha: fila.fecha,
      accion: fila.accion,
      entidad: fila.entidad,
      entidadId: fila.entidadId,

      usuarioId: fila.usuarioId,
      usuarioNombre: fila.usuarioNombre,
      usuarioUsername: fila.usuarioUsername,

      autorizacionId: fila.autorizacionId,
      autorizadorNombre: fila.autorizadorNombre,
      autorizadorUsername: fila.autorizadorUsername,
      operacionAutorizada: fila.operacionAutorizada,
      motivoAutorizacion: fila.motivoAutorizacion,
      fechaAutorizacion: fila.fechaAutorizacion,

      datosAnteriores:
        leerJsonSeguro(fila.datosAnterioresRaw),

      datosNuevos:
        leerJsonSeguro(fila.datosNuevosRaw)
    })),

    total,
    pagina,
    limite: filtros.limite,
    totalPaginas
  }
}

// ==========================================
// HISTORIAL DE AUTORIZACIONES
// ==========================================

function consultarAutorizaciones(
  entrada: unknown
) {
  const filtros = validarFiltros(entrada)

  const condiciones: string[] = [
    'aut.fecha >= ?',
    'aut.fecha < ?'
  ]

  const parametros: Array<string | number> = [
    filtros.desde,
    filtros.hasta
  ]

  if (filtros.usuarioId !== null) {
    condiciones.push('aut.solicitante_id = ?')
    parametros.push(filtros.usuarioId)
  }

  if (filtros.accion) {
    condiciones.push('aut.operacion = ?')
    parametros.push(filtros.accion)
  }

  const where = condiciones.join(' AND ')

  const conteo = db().prepare(`
    SELECT COUNT(*) AS total
    FROM autorizaciones aut
    WHERE ${where}
  `).get(...parametros) as { total: number }

  const total = conteo.total
  const totalPaginas = Math.max(
    1,
    Math.ceil(total / filtros.limite)
  )

  const pagina = Math.min(
    filtros.pagina,
    totalPaginas
  )

  const filas = db().prepare(`
    SELECT
      aut.id,
      aut.fecha,
      aut.operacion,
      aut.motivo,

      solicitante.nombre AS solicitante,
      solicitante.username AS solicitanteUsername,

      autorizador.nombre AS autorizador,
      autorizador.username AS autorizadorUsername,

      (
        SELECT COUNT(*)
        FROM auditoria a
        WHERE a.autorizacion_id = aut.id
      ) AS registrosVinculados

    FROM autorizaciones aut

    INNER JOIN usuarios solicitante
      ON solicitante.id = aut.solicitante_id

    INNER JOIN usuarios autorizador
      ON autorizador.id = aut.autorizador_id

    WHERE ${where}

    ORDER BY aut.fecha DESC, aut.id DESC
    LIMIT ? OFFSET ?
  `).all(
    ...parametros,
    filtros.limite,
    (pagina - 1) * filtros.limite
  ) as unknown as AutorizacionFila[]

  return {
    registros: filas,
    total,
    pagina,
    limite: filtros.limite,
    totalPaginas
  }
}

// ==========================================
// CANALES IPC
// ==========================================

export function registrarIpcAuditoria(): void {
  ipcMain.handle(
    'audit:options',
    event => {
      exigirAdministrador(event.sender.id)
      return obtenerOpcionesAuditoria()
    }
  )

  ipcMain.handle(
    'audit:list',
    (event, filtros: unknown) => {
      exigirAdministrador(event.sender.id)
      return consultarAuditoria(filtros)
    }
  )

  ipcMain.handle(
    'audit:authorizations',
    (event, filtros: unknown) => {
      exigirAdministrador(event.sender.id)
      return consultarAutorizaciones(filtros)
    }
  )
}
