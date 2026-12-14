import { ipcMain } from 'electron'

import { getDatabase } from '../../database'
import { obtenerSesion } from '../auth/session.service'

// ==========================================
// TIPOS
// ==========================================

interface ClienteInput {
  id?: number
  nombre: string
  telefono: string
  correo: string
  direccion: string
  rfc: string
  observaciones: string
}

interface EstadoClienteInput {
  clienteId: number
  activo: boolean
}

interface ClienteFila {
  id: number
  nombre: string
  telefono: string
  correo: string
  direccion: string
  rfc: string
  observaciones: string
  activo: number
  creado_en: string
  actualizado_en: string
}

interface ClienteNormalizado {
  id?: number
  nombre: string
  telefono: string
  correo: string
  direccion: string
  rfc: string
  observaciones: string
}

type ClienteSalida = Omit<ClienteFila, 'activo'> & {
  activo: boolean
}

// ==========================================
// UTILIDADES
// ==========================================

function db() {
  return getDatabase()
}

function sesionRequerida(webContentsId: number) {
  const sesion = obtenerSesion(webContentsId)

  if (
    !sesion ||
    !['ADMINISTRADOR', 'CAJERO'].includes(
      sesion.rolActivo
    )
  ) {
    throw new Error(
      'Necesitas una sesión activa para gestionar clientes.'
    )
  }

  return sesion
}

function administradorRequerido(webContentsId: number) {
  const sesion = sesionRequerida(webContentsId)

  if (sesion.rolActivo !== 'ADMINISTRADOR') {
    throw new Error(
      'Esta operación requiere el rol Administrador.'
    )
  }

  return sesion
}

function enteroPositivo(
  valor: unknown,
  campo: string
): number {
  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor < 1
  ) {
    throw new Error(`${campo} inválido.`)
  }

  return valor
}

function texto(
  valor: unknown,
  campo: string,
  maximo: number,
  obligatorio = false
): string {
  if (typeof valor !== 'string') {
    throw new Error(`${campo} debe ser texto.`)
  }

  const limpio = valor.trim()

  if (limpio.length > maximo) {
    throw new Error(
      `${campo} no puede superar ${maximo} caracteres.`
    )
  }

  if (obligatorio && limpio.length === 0) {
    throw new Error(`${campo} es obligatorio.`)
  }

  return limpio
}

function normalizarCliente(
  entrada: unknown
): ClienteNormalizado {
  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {
    throw new Error(
      'Los datos del cliente son inválidos.'
    )
  }

  const datos = entrada as Record<string, unknown>

  let id: number | undefined

  if (datos.id !== undefined && datos.id !== null) {
    id = enteroPositivo(datos.id, 'ID de cliente')
  }

  const nombre = texto(
    datos.nombre,
    'Nombre',
    150,
    true
  ).replace(/\s+/g, ' ')

  if (nombre.length < 2) {
    throw new Error(
      'El nombre debe contener al menos dos caracteres.'
    )
  }

  const telefono = texto(
    datos.telefono ?? '',
    'Teléfono',
    30
  )

  const correo = texto(
    datos.correo ?? '',
    'Correo electrónico',
    150
  ).toLowerCase()

  const direccion = texto(
    datos.direccion ?? '',
    'Dirección',
    500
  )

  const rfc = texto(
    datos.rfc ?? '',
    'RFC',
    13
  ).toUpperCase()

  const observaciones = texto(
    datos.observaciones ?? '',
    'Observaciones',
    1000
  )

  // ========================================
  // VALIDAR CORREO OPCIONAL
  // ========================================

  if (
    correo &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
  ) {
    throw new Error(
      'El correo electrónico no tiene un formato válido.'
    )
  }

  // ========================================
  // VALIDAR RFC OPCIONAL
  // ========================================

  // Validación de formato; no confirma que
  // el RFC exista ante el SAT.

  if (
    rfc &&
    !/^([A-ZÑ&]{3}\d{6}[A-Z0-9]{3}|[A-ZÑ&]{4}\d{6}[A-Z0-9]{3})$/.test(rfc)
  ) {
    throw new Error(
      'El RFC debe tener 12 o 13 caracteres y un formato válido.'
    )
  }

  return {
    ...(id === undefined ? {} : { id }),
    nombre,
    telefono,
    correo,
    direccion,
    rfc,
    observaciones
  }
}

function salidaCliente(
  fila: ClienteFila
): ClienteSalida {
  return {
    ...fila,
    activo: fila.activo === 1
  }
}

// ==========================================
// TRANSACCIONES
// ==========================================

function transaccion<T>(
  operacion: () => T
): T {
  const database = db()

  database.exec('BEGIN IMMEDIATE')

  try {
    const resultado = operacion()

    database.exec('COMMIT')

    return resultado
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

// ==========================================
// AUDITORÍA
// ==========================================

function auditar(
  usuarioId: number,
  accion: string,
  clienteId: number,
  anteriores: unknown,
  nuevos: unknown,
  fecha: string
): void {
  db().prepare(`
    INSERT INTO auditoria (
      usuario_id,
      accion,
      entidad,
      entidad_id,
      datos_anteriores,
      datos_nuevos,
      fecha
    )
    VALUES (?, ?, 'clientes', ?, ?, ?, ?)
  `).run(
    usuarioId,
    accion,
    clienteId,
    anteriores === null
      ? null
      : JSON.stringify(anteriores),
    nuevos === null
      ? null
      : JSON.stringify(nuevos),
    fecha
  )
}

// ==========================================
// OBTENER CLIENTE
// ==========================================

function obtenerCliente(
  clienteId: number
): ClienteSalida {
  const id = enteroPositivo(
    clienteId,
    'ID de cliente'
  )

  const fila = db().prepare(`
    SELECT
      id,
      nombre,
      telefono,
      correo,
      direccion,
      rfc,
      observaciones,
      activo,
      creado_en,
      actualizado_en
    FROM clientes
    WHERE id = ?
    LIMIT 1
  `).get(id) as unknown as ClienteFila | undefined

  if (!fila) {
    throw new Error(
      'El cliente solicitado no existe.'
    )
  }

  return salidaCliente(fila)
}

// ==========================================
// LISTAR Y BUSCAR CLIENTES
// ==========================================

function listarClientes(
  busqueda: unknown,
  incluirInactivos: unknown
): ClienteSalida[] {
  const termino = texto(
    busqueda ?? '',
    'Búsqueda',
    100
  ).toLowerCase()

  if (
    incluirInactivos !== undefined &&
    typeof incluirInactivos !== 'boolean'
  ) {
    throw new Error(
      'El filtro de estado es inválido.'
    )
  }

  const mostrarInactivos = incluirInactivos === true

  const filas = db().prepare(`
    SELECT
      id,
      nombre,
      telefono,
      correo,
      direccion,
      rfc,
      observaciones,
      activo,
      creado_en,
      actualizado_en
    FROM clientes
    WHERE
      (? = 1 OR activo = 1)
      AND (
        ? = ''
        OR instr(lower(nombre), ?) > 0
        OR instr(lower(telefono), ?) > 0
        OR instr(lower(correo), ?) > 0
        OR instr(lower(rfc), ?) > 0
      )
    ORDER BY
      activo DESC,
      nombre COLLATE NOCASE ASC,
      id ASC
    LIMIT 200
  `).all(
    mostrarInactivos ? 1 : 0,
    termino,
    termino,
    termino,
    termino,
    termino
  ) as unknown as ClienteFila[]

  return filas.map(salidaCliente)
}

// ==========================================
// GUARDAR CLIENTE
// ==========================================

function guardarCliente(
  usuarioId: number,
  entrada: unknown
): ClienteSalida {
  const datos = normalizarCliente(entrada)
  const fecha = new Date().toISOString()

  return transaccion(() => {
    // ======================================
    // REGISTRAR NUEVO CLIENTE
    // ======================================

    if (datos.id === undefined) {
      const resultado = db().prepare(`
        INSERT INTO clientes (
          nombre,
          telefono,
          correo,
          direccion,
          rfc,
          observaciones,
          activo,
          creado_en,
          actualizado_en
        )
        VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
      `).run(
        datos.nombre,
        datos.telefono,
        datos.correo,
        datos.direccion,
        datos.rfc,
        datos.observaciones,
        fecha,
        fecha
      )

      const clienteId = Number(
        resultado.lastInsertRowid
      )

      const cliente = obtenerCliente(clienteId)

      auditar(
        usuarioId,
        'CREAR_CLIENTE',
        clienteId,
        null,
        cliente,
        fecha
      )

      return cliente
    }

    // ======================================
    // EDITAR CLIENTE EXISTENTE
    // ======================================

    const anterior = obtenerCliente(datos.id)

    db().prepare(`
      UPDATE clientes
      SET
        nombre = ?,
        telefono = ?,
        correo = ?,
        direccion = ?,
        rfc = ?,
        observaciones = ?,
        actualizado_en = ?
      WHERE id = ?
    `).run(
      datos.nombre,
      datos.telefono,
      datos.correo,
      datos.direccion,
      datos.rfc,
      datos.observaciones,
      fecha,
      datos.id
    )

    const actualizado = obtenerCliente(datos.id)

    auditar(
      usuarioId,
      'EDITAR_CLIENTE',
      datos.id,
      anterior,
      actualizado,
      fecha
    )

    return actualizado
  })
}

// ==========================================
// CAMBIAR ESTADO
// ==========================================

function cambiarEstadoCliente(
  usuarioId: number,
  entrada: unknown
): ClienteSalida {
  if (
    !entrada ||
    typeof entrada !== 'object' ||
    Array.isArray(entrada)
  ) {
    throw new Error(
      'Solicitud de cambio de estado inválida.'
    )
  }

  const datos = entrada as Record<string, unknown>

  const clienteId = enteroPositivo(
    datos.clienteId,
    'ID de cliente'
  )

  if (typeof datos.activo !== 'boolean') {
    throw new Error(
      'El estado del cliente debe ser verdadero o falso.'
    )
  }

  const activo = datos.activo
  const fecha = new Date().toISOString()

  return transaccion(() => {
    const anterior = obtenerCliente(clienteId)

    if (anterior.activo === activo) {
      return anterior
    }

    db().prepare(`
      UPDATE clientes
      SET
        activo = ?,
        actualizado_en = ?
      WHERE id = ?
    `).run(
      activo ? 1 : 0,
      fecha,
      clienteId
    )

    const actualizado = obtenerCliente(clienteId)

    auditar(
      usuarioId,
      activo
        ? 'ACTIVAR_CLIENTE'
        : 'DESACTIVAR_CLIENTE',
      clienteId,
      { activo: anterior.activo },
      { activo: actualizado.activo },
      fecha
    )

    return actualizado
  })
}

// ==========================================
// REGISTRO IPC
// ==========================================

export function registrarIpcClientes(): void {
  ipcMain.handle(
    'clients:list',
    (event, busqueda?: unknown, incluirInactivos?: unknown) => {
      sesionRequerida(event.sender.id)

      return listarClientes(
        busqueda,
        incluirInactivos
      )
    }
  )

  ipcMain.handle(
    'clients:get',
    (event, clienteId: number) => {
      sesionRequerida(event.sender.id)

      return obtenerCliente(clienteId)
    }
  )

  ipcMain.handle(
    'clients:save',
    (event, datos: ClienteInput) => {
      const sesion = sesionRequerida(
        event.sender.id
      )

      return guardarCliente(
        sesion.id,
        datos
      )
    }
  )

  ipcMain.handle(
    'clients:set-active',
    (event, datos: EstadoClienteInput) => {
      const sesion = administradorRequerido(
        event.sender.id
      )

      return cambiarEstadoCliente(
        sesion.id,
        datos
      )
    }
  )
}
