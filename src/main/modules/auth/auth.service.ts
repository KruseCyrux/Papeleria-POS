import { randomBytes, scrypt as scryptCallback } from 'node:crypto'
import { promisify } from 'node:util'
import { getDatabase } from '../../database'
import { timingSafeEqual } from 'node:crypto'

const scrypt = promisify(scryptCallback)

interface CrearAdministradorInput {
  nombre: string
  correo: string
  username: string
  password: string
}

interface EstadoConfiguracion {
  requiereConfiguracion: boolean
}

export function obtenerEstadoConfiguracion(): EstadoConfiguracion {
  const db = getDatabase()

  const resultado = db.prepare(`
    SELECT COUNT(*) AS total FROM usuarios
  `).get() as { total: number }

  return {
    requiereConfiguracion: resultado.total === 0
  }
}

function validarAdministrador(input: CrearAdministradorInput) {
  if (!input || typeof input !== 'object') {
    throw new Error('Datos de registro inválidos')
  }

  const { nombre, correo, username, password } = input

  if (
    typeof nombre !== 'string' ||
    typeof correo !== 'string' ||
    typeof username !== 'string' ||
    typeof password !== 'string'
  ) {
    throw new Error('Todos los campos son obligatorios')
  }

  const nombreLimpio = nombre.trim()
  const correoLimpio = correo.trim().toLowerCase()
  const usernameLimpio = username.trim()

  if (nombreLimpio.length < 3 || nombreLimpio.length > 120) {
    throw new Error('El nombre debe tener entre 3 y 120 caracteres')
  }

  if (
    correoLimpio.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correoLimpio)
  ) {
    throw new Error('Introduce un correo válido')
  }

  if (!/^[a-zA-Z0-9._-]{4,30}$/.test(usernameLimpio)) {
    throw new Error(
      'El username debe tener de 4 a 30 caracteres y usar letras, números, puntos, guiones o guiones bajos'
    )
  }

  if (
    password.length < 6 ||
    Buffer.byteLength(password, 'utf8') > 1024
  ) {
    throw new Error('La contraseña debe tener al menos 6 caracteres')
  }

  return {
    nombre: nombreLimpio,
    correo: correoLimpio,
    username: usernameLimpio,
    password
  }
}

async function generarHash(password: string): Promise<string> {
  const salt = randomBytes(16)
  const N = 16384
  const r = 8
  const p = 1

  const hash = (await scrypt(password, salt, 64, {
    N,
    r,
    p,
    maxmem: 64 * 1024 * 1024
  })) as Buffer

  return `scrypt$${N}$${r}$${p}$${salt.toString('hex')}$${hash.toString('hex')}`
}

export async function crearPrimerAdministrador(
  input: CrearAdministradorInput
): Promise<{ id: number; username: string }> {
  const datos = validarAdministrador(input)
  const db = getDatabase()

  const passwordHash = await generarHash(datos.password)
  const fecha = new Date().toISOString()

  db.exec('BEGIN IMMEDIATE')

  try {
    // Comprobar dentro de la transacción para evitar
    // registrar dos administradores iniciales.
    const resultado = db.prepare(`
      SELECT COUNT(*) AS total FROM usuarios
    `).get() as { total: number }

    if (resultado.total !== 0) {
      throw new Error('La configuración inicial ya fue realizada')
    }

    const usuario = db.prepare(`
      INSERT INTO usuarios (
        nombre, correo, username,
        password_hash, activo, creado_en
      )
      VALUES (?, ?, ?, ?, 1, ?)
    `).run(
      datos.nombre,
      datos.correo,
      datos.username,
      passwordHash,
      fecha
    )

    const usuarioId = Number(usuario.lastInsertRowid)

    db.prepare(`
      INSERT INTO usuario_roles (usuario_id, rol)
      VALUES (?, 'ADMINISTRADOR')
    `).run(usuarioId)

    db.prepare(`
      INSERT INTO auditoria (
        usuario_id,
        accion,
        entidad,
        entidad_id,
        datos_anteriores,
        datos_nuevos,
        fecha
      )
      VALUES (?, ?, ?, ?, NULL, ?, ?)
    `).run(
      usuarioId,
      'CREAR_ADMINISTRADOR_INICIAL',
      'usuarios',
      usuarioId,
      JSON.stringify({
        username: datos.username,
        roles: ['ADMINISTRADOR']
      }),
      fecha
    )

    db.exec('COMMIT')

    return {
      id: usuarioId,
      username: datos.username
    }
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}


export interface UsuarioSesion {
  id: number
  nombre: string
  username: string
  roles: Array<'ADMINISTRADOR' | 'CAJERO'>
}

interface IniciarSesionInput {
  username: string
  password: string
}

async function verificarPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  const partes = passwordHash.split('$')

  if (partes.length !== 6 || partes[0] !== 'scrypt') {
    return false
  }

  const [, nTexto, rTexto, pTexto, saltHex, hashHex] = partes

  const N = Number(nTexto)
  const r = Number(rTexto)
  const p = Number(pTexto)

  // Parámetros admitidos por nuestra versión inicial.
  if (N !== 16384 || r !== 8 || p !== 1) {
    return false
  }

  if (
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !/^[a-f0-9]{128}$/i.test(hashHex)
  ) {
    return false
  }

  const salt = Buffer.from(saltHex, 'hex')
  const hashOriginal = Buffer.from(hashHex, 'hex')

  const hashCalculado = (await scrypt(
    password,
    salt,
    hashOriginal.length,
    { N, r, p, maxmem: 64 * 1024 * 1024 }
  )) as Buffer

  return timingSafeEqual(hashOriginal, hashCalculado)
}

export async function iniciarSesion(
  input: IniciarSesionInput
): Promise<UsuarioSesion> {
  if (
    !input ||
    typeof input.username !== 'string' ||
    typeof input.password !== 'string'
  ) {
    throw new Error('Credenciales inválidas')
  }

  const username = input.username.trim()

  if (
    !username ||
    !input.password ||
    Buffer.byteLength(input.password, 'utf8') > 1024
  ) {
    throw new Error('Credenciales inválidas')
  }

  const db = getDatabase()

  const usuario = db.prepare(`
    SELECT id, nombre, username, password_hash, activo
    FROM usuarios
    WHERE username = ?
    LIMIT 1
  `).get(username) as {
    id: number
    nombre: string
    username: string
    password_hash: string
    activo: number
  } | undefined

  // Evitar diferencias grandes de tiempo entre usuarios
  // existentes e inexistentes.
  const dummyHash =
    'scrypt$16384$8$1$' +
    '00000000000000000000000000000000$' +
    '0'.repeat(128)

  const passwordCorrecta = await verificarPassword(
    input.password,
    usuario?.password_hash ?? dummyHash
  )

  if (!usuario || usuario.activo !== 1 || !passwordCorrecta) {
    throw new Error('Usuario o contraseña incorrectos')
  }

  const roles = db.prepare(`
    SELECT rol
    FROM usuario_roles
    WHERE usuario_id = ?
  `).all(usuario.id) as Array<{
    rol: 'ADMINISTRADOR' | 'CAJERO'
  }>

  if (roles.length === 0) {
    throw new Error('Esta cuenta no tiene roles asignados')
  }

  return {
    id: usuario.id,
    nombre: usuario.nombre,
    username: usuario.username,
    roles: roles.map((item) => item.rol)
  }
}
