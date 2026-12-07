
import { ipcMain } from 'electron'
import {
  randomBytes,
  scryptSync,
  timingSafeEqual
} from 'node:crypto'

import { getDatabase } from '../../database'
import {
  exigirRol,
  type RolUsuario
} from '../auth/session.service'

type Rol = RolUsuario

interface CredencialesAutorizador {
  username: string
  password: string
}

interface CrearUsuarioInput {
  nombre: string
  correo: string
  username: string
  password: string
  roles: Rol[]
  autorizador?: CredencialesAutorizador
}

interface ActualizarRolesInput {
  usuarioId: number
  roles: Rol[]
  autorizador?: CredencialesAutorizador
}

interface CambiarEstadoInput {
  usuarioId: number
  activo: boolean
  autorizador?: CredencialesAutorizador
}

interface UsuarioFila {
  id: number
  nombre: string
  correo: string
  username: string
  activo: number
  creado_en: string
}

interface UsuarioListado {
  id: number
  nombre: string
  correo: string
  username: string
  activo: boolean
  creadoEn: string
  roles: Rol[]
}

const ROLES_VALIDOS: Rol[] = [
  'ADMINISTRADOR',
  'CAJERO'
]

const autorizacionesFallidas = new Map<number, {
  intentos: number
  bloqueadoHasta: number
}>()

function validarRoles(valor: unknown): Rol[] {
  if (!Array.isArray(valor)) {
    throw new Error('Selecciona al menos un rol.')
  }

  if (
    valor.length < 1 ||
    valor.length > 2 ||
    valor.some(
      (rol) => !ROLES_VALIDOS.includes(rol as Rol)
    )
  ) {
    throw new Error('Los roles seleccionados no son válidos.')
  }

  const roles = valor as Rol[]

  if (new Set(roles).size !== roles.length) {
    throw new Error('Existen roles duplicados.')
  }

  return roles
}

function validarTexto(
  valor: unknown,
  nombreCampo: string,
  minimo: number,
  maximo: number
): string {
  if (typeof valor !== 'string') {
    throw new Error(`${nombreCampo} no es válido.`)
  }

  const texto = valor.trim()

  if (texto.length < minimo || texto.length > maximo) {
    throw new Error(
      `${nombreCampo} debe tener entre ${minimo} y ${maximo} caracteres.`
    )
  }

  return texto
}

function crearHash(password: string): string {
  const salt = randomBytes(16)
  const hash = scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  })

  return [
    'scrypt',
    '16384',
    '8',
    '1',
    salt.toString('hex'),
    hash.toString('hex')
  ].join('$')
}

function verificarPassword(
  password: string,
  almacenado: string
): boolean {
  const partes = almacenado.split('$')

  if (
    partes.length !== 6 ||
    partes[0] !== 'scrypt' ||
    partes[1] !== '16384' ||
    partes[2] !== '8' ||
    partes[3] !== '1'
  ) {
    return false
  }

  const saltHex = partes[4]
  const hashHex = partes[5]

  if (
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !/^[a-f0-9]{128}$/i.test(hashHex)
  ) {
    return false
  }

  const salt = Buffer.from(saltHex, 'hex')
  const hashOriginal = Buffer.from(hashHex, 'hex')

  const calculado = scryptSync(password, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  })

  return timingSafeEqual(hashOriginal, calculado)
}

function validarDatosUsuario(input: CrearUsuarioInput): {
  nombre: string
  correo: string
  username: string
  password: string
  roles: Rol[]
} {
  if (!input || typeof input !== 'object') {
    throw new Error('Datos de usuario inválidos.')
  }

  const nombre = validarTexto(
    input.nombre, 'El nombre', 3, 120
  )

  const correo = validarTexto(
    input.correo, 'El correo', 5, 254
  ).toLowerCase()

  const username = validarTexto(
    input.username, 'El username', 4, 30
  )

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
    throw new Error('Introduce un correo válido.')
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    throw new Error(
      'El username solo admite letras, números, puntos, guiones y guiones bajos.'
    )
  }

  if (
    typeof input.password !== 'string' ||
    input.password.length < 6 ||
    Buffer.byteLength(input.password, 'utf8') > 1024
  ) {
    throw new Error(
      'La contraseña debe tener mínimo 6 caracteres y máximo 1024 bytes.'
    )
  }

  return {
    nombre,
    correo,
    username,
    password: input.password,
    roles: validarRoles(input.roles)
  }
}

function registrarFalloAutorizacion(id: number): void {
  const actual = autorizacionesFallidas.get(id)
  const ahora = Date.now()

  const fallosAnteriores =
    actual && actual.bloqueadoHasta <= ahora
      ? actual.intentos
      : 0

  const intentos = fallosAnteriores + 1

  autorizacionesFallidas.set(id, {
    intentos: intentos >= 5 ? 0 : intentos,
    bloqueadoHasta:
      intentos >= 5 ? ahora + 5 * 60_000 : 0
  })
}

function verificarAutorizador(
  datos: CredencialesAutorizador | undefined,
  webContentsId: number
): number {
  const estado = autorizacionesFallidas.get(webContentsId)

  if (estado && estado.bloqueadoHasta > Date.now()) {
    throw new Error(
      'Demasiados intentos de autorización. Intenta en cinco minutos.'
    )
  }

  if (
    !datos ||
    typeof datos.username !== 'string' ||
    typeof datos.password !== 'string'
  ) {
    throw new Error(
      'Introduce el username y la contraseña del Administrador autorizador.'
    )
  }

  const username = datos.username.trim()

  if (
    !username ||
    !datos.password ||
    Buffer.byteLength(datos.password, 'utf8') > 1024
  ) {
    throw new Error('Credenciales de autorización inválidas.')
  }

  const db = getDatabase()

  const usuario = db.prepare(`
    SELECT u.id, u.password_hash
    FROM usuarios u
    INNER JOIN usuario_roles ur
      ON ur.usuario_id = u.id
    WHERE u.username = ?
      AND u.activo = 1
      AND ur.rol = 'ADMINISTRADOR'
    LIMIT 1
  `).get(username) as {
    id: number
    password_hash: string
  } | undefined

  // Mantener una comprobación criptográfica incluso
  // cuando el username no corresponde a una cuenta.
  const hashTemporal = [
    'scrypt', '16384', '8', '1',
    '00000000000000000000000000000000',
    '0'.repeat(128)
  ].join('$')

  const correcto = verificarPassword(
    datos.password,
    usuario?.password_hash ?? hashTemporal
  )

  if (!usuario || !correcto) {
    registrarFalloAutorizacion(webContentsId)
    throw new Error(
      'Las credenciales del Administrador autorizador son incorrectas.'
    )
  }

  autorizacionesFallidas.delete(webContentsId)

  return usuario.id
}

function comprobarAutorizadorActivo(id: number): void {
  const db = getDatabase()

  const registro = db.prepare(`
    SELECT u.id
    FROM usuarios u
    INNER JOIN usuario_roles ur
      ON ur.usuario_id = u.id
    WHERE u.id = ?
      AND u.activo = 1
      AND ur.rol = 'ADMINISTRADOR'
    LIMIT 1
  `).get(id)

  if (!registro) {
    throw new Error(
      'El Administrador que autoriza ya no está activo.'
    )
  }
}

function contarAdministradoresActivos(): number {
  const db = getDatabase()

  const resultado = db.prepare(`
    SELECT COUNT(DISTINCT u.id) AS total
    FROM usuarios u
    INNER JOIN usuario_roles ur
      ON ur.usuario_id = u.id
    WHERE u.activo = 1
      AND ur.rol = 'ADMINISTRADOR'
  `).get() as { total: number }

  return resultado.total
}

function insertarAutorizacion(
  solicitanteId: number,
  autorizadorId: number,
  operacion: string
): number {
  const db = getDatabase()

  const resultado = db.prepare(`
    INSERT INTO autorizaciones (
      solicitante_id,
      autorizador_id,
      operacion,
      motivo,
      fecha
    )
    VALUES (?, ?, ?, ?, ?)
  `).run(
    solicitanteId,
    autorizadorId,
    operacion,
    'Autorización de gestión de usuarios',
    new Date().toISOString()
  )

  return Number(resultado.lastInsertRowid)
}

function auditar(
  usuarioId: number,
  accion: string,
  entidadId: number,
  anterior: unknown,
  nuevo: unknown,
  autorizacionId: number | null = null
): void {
  const db = getDatabase()

  db.prepare(`
    INSERT INTO auditoria (
      usuario_id,
      autorizacion_id,
      accion,
      entidad,
      entidad_id,
      datos_anteriores,
      datos_nuevos,
      fecha
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    usuarioId,
    autorizacionId,
    accion,
    'usuarios',
    entidadId,
    anterior === null ? null : JSON.stringify(anterior),
    nuevo === null ? null : JSON.stringify(nuevo),
    new Date().toISOString()
  )
}

function ejecutarTransaccion<T>(operacion: () => T): T {
  const db = getDatabase()

  db.exec('BEGIN IMMEDIATE')

  try {
    const resultado = operacion()
    db.exec('COMMIT')
    return resultado
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

function obtenerUsuario(id: number): UsuarioFila {
  const db = getDatabase()

  const usuario = db.prepare(`
    SELECT id, nombre, correo, username, activo, creado_en
    FROM usuarios
    WHERE id = ?
  `).get(id) as UsuarioFila | undefined

  if (!usuario) {
    throw new Error('El usuario no existe.')
  }

  return usuario
}

function rolesDeUsuario(id: number): Rol[] {
  const db = getDatabase()

  const filas = db.prepare(`
    SELECT rol
    FROM usuario_roles
    WHERE usuario_id = ?
  `).all(id) as Array<{ rol: Rol }>

  return filas.map((fila) => fila.rol)
}

function obtenerListado(): UsuarioListado[] {
  const db = getDatabase()

  const usuarios = db.prepare(`
    SELECT id, nombre, correo, username, activo, creado_en
    FROM usuarios
    ORDER BY nombre COLLATE NOCASE ASC, id ASC
  `).all() as unknown as UsuarioFila[]

  const roles = db.prepare(`
    SELECT usuario_id, rol
    FROM usuario_roles
  `).all() as Array<{ usuario_id: number; rol: Rol }>

  const mapa = new Map<number, Rol[]>()

  for (const fila of roles) {
    const actuales = mapa.get(fila.usuario_id) ?? []
    actuales.push(fila.rol)
    mapa.set(fila.usuario_id, actuales)
  }

  return usuarios.map((usuario) => ({
    id: usuario.id,
    nombre: usuario.nombre,
    correo: usuario.correo,
    username: usuario.username,
    activo: usuario.activo === 1,
    creadoEn: usuario.creado_en,
    roles: mapa.get(usuario.id) ?? []
  }))
}

function crearUsuario(
  solicitanteId: number,
  webContentsId: number,
  input: CrearUsuarioInput
): { id: number } {
  const datos = validarDatosUsuario(input)

  const requiereAutorizacion =
    datos.roles.includes('ADMINISTRADOR')

  const autorizadorId = requiereAutorizacion
    ? verificarAutorizador(input.autorizador, webContentsId)
    : null

  const passwordHash = crearHash(datos.password)
  const db = getDatabase()

  try {
    return ejecutarTransaccion(() => {
      if (autorizadorId !== null) {
        comprobarAutorizadorActivo(autorizadorId)
      }

      const resultado = db.prepare(`
        INSERT INTO usuarios (
          nombre,
          correo,
          username,
          password_hash,
          activo,
          creado_en
        )
        VALUES (?, ?, ?, ?, 1, ?)
      `).run(
        datos.nombre,
        datos.correo,
        datos.username,
        passwordHash,
        new Date().toISOString()
      )

      const nuevoId = Number(resultado.lastInsertRowid)

      for (const rol of datos.roles) {
        db.prepare(`
          INSERT INTO usuario_roles (usuario_id, rol)
          VALUES (?, ?)
        `).run(nuevoId, rol)
      }

      const autorizacionId = autorizadorId === null
        ? null
        : insertarAutorizacion(
            solicitanteId,
            autorizadorId,
            'CREAR_USUARIO_ADMINISTRADOR'
          )

      auditar(
        solicitanteId,
        'CREAR_USUARIO',
        nuevoId,
        null,
        {
          nombre: datos.nombre,
          correo: datos.correo,
          username: datos.username,
          activo: true,
          roles: datos.roles
        },
        autorizacionId
      )

      return { id: nuevoId }
    })
  } catch (error) {
    if (
      error instanceof Error &&
      /UNIQUE constraint failed/i.test(error.message)
    ) {
      throw new Error(
        'El correo o username ya están registrados.'
      )
    }

    throw error
  }
}

function actualizarRoles(
  solicitanteId: number,
  webContentsId: number,
  input: ActualizarRolesInput
): void {
  if (!Number.isSafeInteger(input?.usuarioId) ||
      input.usuarioId <= 0) {
    throw new Error('Usuario inválido.')
  }

  const rolesNuevos = validarRoles(input.roles)
  const anterior = obtenerUsuario(input.usuarioId)
  const rolesAnteriores = rolesDeUsuario(input.usuarioId)

  const agregaAdministrador =
    rolesNuevos.includes('ADMINISTRADOR') &&
    !rolesAnteriores.includes('ADMINISTRADOR')

  const modificaAdministrador =
    rolesAnteriores.includes('ADMINISTRADOR')

  const requiereAutorizacion =
    agregaAdministrador || modificaAdministrador

  const autorizadorId = requiereAutorizacion
    ? verificarAutorizador(input.autorizador, webContentsId)
    : null

  const db = getDatabase()

  ejecutarTransaccion(() => {
    const vigente = obtenerUsuario(input.usuarioId)
    const rolesVigentes = rolesDeUsuario(input.usuarioId)

    const teniaAdmin = rolesVigentes.includes('ADMINISTRADOR')
    const tendraAdmin = rolesNuevos.includes('ADMINISTRADOR')

    if (
      vigente.activo === 1 &&
      teniaAdmin &&
      !tendraAdmin &&
      contarAdministradoresActivos() <= 1
    ) {
      throw new Error(
        'No puedes retirar el rol al último Administrador activo.'
      )
    }

    if (autorizadorId !== null) {
      comprobarAutorizadorActivo(autorizadorId)
    }

    db.prepare(`
      DELETE FROM usuario_roles
      WHERE usuario_id = ?
    `).run(input.usuarioId)

    for (const rol of rolesNuevos) {
      db.prepare(`
        INSERT INTO usuario_roles (usuario_id, rol)
        VALUES (?, ?)
      `).run(input.usuarioId, rol)
    }

    const autorizacionId = autorizadorId === null
      ? null
      : insertarAutorizacion(
          solicitanteId,
          autorizadorId,
          'MODIFICAR_ROLES_USUARIO'
        )

    auditar(
      solicitanteId,
      'MODIFICAR_ROLES',
      input.usuarioId,
      { roles: rolesVigentes },
      { roles: rolesNuevos },
      autorizacionId
    )
  })

  void anterior
}

function cambiarEstado(
  solicitanteId: number,
  webContentsId: number,
  input: CambiarEstadoInput
): void {
  if (
    !Number.isSafeInteger(input?.usuarioId) ||
    input.usuarioId <= 0 ||
    typeof input.activo !== 'boolean'
  ) {
    throw new Error('Datos inválidos.')
  }

  if (input.usuarioId === solicitanteId && !input.activo) {
    throw new Error(
      'No puedes desactivar tu propia cuenta.'
    )
  }

  const usuario = obtenerUsuario(input.usuarioId)
  const roles = rolesDeUsuario(input.usuarioId)

  const activaAdministrador =
    input.activo &&
    usuario.activo === 0 &&
    roles.includes('ADMINISTRADOR')

  const autorizadorId = activaAdministrador
    ? verificarAutorizador(input.autorizador, webContentsId)
    : null

  const db = getDatabase()

  ejecutarTransaccion(() => {
    const vigente = obtenerUsuario(input.usuarioId)
    const rolesVigentes = rolesDeUsuario(input.usuarioId)

    if (vigente.activo === Number(input.activo)) {
      return
    }

    if (
      !input.activo &&
      vigente.activo === 1 &&
      rolesVigentes.includes('ADMINISTRADOR') &&
      contarAdministradoresActivos() <= 1
    ) {
      throw new Error(
        'No puedes desactivar al último Administrador activo.'
      )
    }

    if (autorizadorId !== null) {
      comprobarAutorizadorActivo(autorizadorId)
    }

    db.prepare(`
      UPDATE usuarios
      SET activo = ?
      WHERE id = ?
    `).run(input.activo ? 1 : 0, input.usuarioId)

    const autorizacionId = autorizadorId === null
      ? null
      : insertarAutorizacion(
          solicitanteId,
          autorizadorId,
          'ACTIVAR_ADMINISTRADOR'
        )

    auditar(
      solicitanteId,
      input.activo ? 'ACTIVAR_USUARIO' : 'DESACTIVAR_USUARIO',
      input.usuarioId,
      { activo: vigente.activo === 1 },
      { activo: input.activo },
      autorizacionId
    )
  })
}

export function registrarIpcUsuarios(): void {
  ipcMain.handle('users:list', (event) => {
    exigirRol(event.sender.id, 'ADMINISTRADOR')
    return obtenerListado()
  })

  ipcMain.handle('users:create', (event, datos) => {
    const sesion = exigirRol(
      event.sender.id,
      'ADMINISTRADOR'
    )

    return crearUsuario(
      sesion.id,
      event.sender.id,
      datos
    )
  })

  ipcMain.handle('users:update-roles', (event, datos) => {
    const sesion = exigirRol(
      event.sender.id,
      'ADMINISTRADOR'
    )

    actualizarRoles(
      sesion.id,
      event.sender.id,
      datos
    )

    return { ok: true }
  })

  ipcMain.handle('users:set-active', (event, datos) => {
    const sesion = exigirRol(
      event.sender.id,
      'ADMINISTRADOR'
    )

    cambiarEstado(
      sesion.id,
      event.sender.id,
      datos
    )

    return { ok: true }
  })
}
