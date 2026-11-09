
import { randomBytes, scrypt as scryptCallback } from 'node:crypto'
import { promisify } from 'node:util'
import { getDatabase } from '../../database'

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
    password.length < 12 ||
    Buffer.byteLength(password, 'utf8') > 1024
  ) {
    throw new Error('La contraseña debe tener al menos 12 caracteres')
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
