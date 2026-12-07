
import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual
} from 'node:crypto'

import { getDatabase } from '../../database'

export type RolUsuario = 'ADMINISTRADOR' | 'CAJERO'

interface CrearAdministradorInput {
  nombre: string
  correo: string
  username: string
  password: string
}

interface EstadoConfiguracion {
  requiereConfiguracion: boolean
}

export interface UsuarioSesion {
  id: number
  nombre: string
  username: string
  roles: RolUsuario[]
}

interface IniciarSesionInput {
  username: string
  password: string
}

export interface AdministradorVerificado {
  id: number
  username: string
  rolActivo: 'ADMINISTRADOR'
}

interface UsuarioFila {
  id: number
  nombre: string
  username: string
  password_hash: string
  activo: number
}

// ==========================================
// CONSTANTES DE SEGURIDAD
// ==========================================

const SCRYPT_N = 16384
const SCRYPT_R = 8
const SCRYPT_P = 1
const SCRYPT_MAXMEM = 64 * 1024 * 1024

// ==========================================
// DERIVACIÓN ASÍNCRONA SCRYPT
// ==========================================

function derivarScrypt(
  password: string,
  salt: Buffer | string,
  longitud: number
): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(
      password,
      salt,
      longitud,
      {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: SCRYPT_MAXMEM
      },
      (error, hash) => {
        if (error) {
          reject(error)
          return
        }

        resolve(hash)
      }
    )
  })
}

const DUMMY_HASH =
  'scrypt$16384$8$1$' +
  '00000000000000000000000000000000$' +
  '0'.repeat(128)

// ==========================================
// CONFIGURACIÓN INICIAL
// ==========================================

export function obtenerEstadoConfiguracion():
  EstadoConfiguracion {
  const db = getDatabase()

  const resultado = db.prepare(`
    SELECT COUNT(*) AS total
    FROM usuarios
  `).get() as { total: number }

  return {
    requiereConfiguracion: resultado.total === 0
  }
}

// ==========================================
// VALIDAR ADMINISTRADOR INICIAL
// ==========================================

function validarAdministrador(
  input: CrearAdministradorInput
) {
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

  if (
    nombreLimpio.length < 3 ||
    nombreLimpio.length > 120
  ) {
    throw new Error(
      'El nombre debe tener entre 3 y 120 caracteres'
    )
  }

  if (
    correoLimpio.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      correoLimpio
    )
  ) {
    throw new Error('Introduce un correo válido')
  }

  if (
    !/^[a-zA-Z0-9._-]{4,30}$/.test(
      usernameLimpio
    )
  ) {
    throw new Error(
      'El username debe tener de 4 a 30 caracteres y usar letras, números, puntos, guiones o guiones bajos'
    )
  }

  if (
    password.length < 6 ||
    Buffer.byteLength(password, 'utf8') > 1024
  ) {
    throw new Error(
      'La contraseña debe tener al menos 6 caracteres'
    )
  }

  return {
    nombre: nombreLimpio,
    correo: correoLimpio,
    username: usernameLimpio,
    password
  }
}

// ==========================================
// GENERAR HASH
// ==========================================

async function generarHash(
  password: string
): Promise<string> {
  const salt = randomBytes(16)

  const hash = await derivarScrypt(
    password,
    salt,
    64
  )

  return [
    'scrypt',
    SCRYPT_N,
    SCRYPT_R,
    SCRYPT_P,
    salt.toString('hex'),
    hash.toString('hex')
  ].join('$')
}

// ==========================================
// VERIFICAR CONTRASEÑA
// ==========================================

async function verificarPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  const partes = passwordHash.split('$')

  if (
    partes.length !== 6 ||
    partes[0] !== 'scrypt'
  ) {
    return false
  }

  const [
    ,
    nTexto,
    rTexto,
    pTexto,
    saltHex,
    hashHex
  ] = partes

  const N = Number(nTexto)
  const r = Number(rTexto)
  const p = Number(pTexto)

  if (
    N !== SCRYPT_N ||
    r !== SCRYPT_R ||
    p !== SCRYPT_P
  ) {
    return false
  }

  if (
    !/^[a-f0-9]{32}$/i.test(saltHex) ||
    !/^[a-f0-9]{128}$/i.test(hashHex)
  ) {
    return false
  }

  // ========================================
  // COMPATIBILIDAD CON HASHES ANTERIORES
  // ========================================

  const hashOriginal = Buffer.from(hashHex, 'hex')

  // Admitimos ambas representaciones de la sal:
  //
  // 1. Buffer decodificado desde hexadecimal.
  // 2. Cadena de texto hexadecimal.
  //
  // Se verifican ambas sin modificar el hash
  // almacenado en SQLite.

  const candidatos: Array<Buffer | string> = [
    Buffer.from(saltHex, 'hex'),
    saltHex
  ]

  let coincide = false

  for (const salt of candidatos) {
    const hashCalculado = await derivarScrypt(
      password,
      salt,
      hashOriginal.length
    )

    if (
      timingSafeEqual(
        hashOriginal,
        hashCalculado
      )
    ) {
      coincide = true
    }
  }

  return coincide
}

// ==========================================
// CONSULTAR ROLES VIGENTES
// ==========================================

function obtenerRolesUsuario(
  usuarioId: number
): RolUsuario[] {
  const db = getDatabase()

  const filas = db.prepare(`
    SELECT rol
    FROM usuario_roles
    WHERE usuario_id = ?
  `).all(usuarioId) as Array<{
    rol: string
  }>

  return [
    ...new Set(
      filas
        .map(fila => fila.rol)
        .filter(
          (rol): rol is RolUsuario =>
            rol === 'ADMINISTRADOR' ||
            rol === 'CAJERO'
        )
    )
  ]
}

// ==========================================
// INICIAR SESIÓN
// ==========================================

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
    username.length > 100 ||
    !input.password ||
    Buffer.byteLength(
      input.password,
      'utf8'
    ) > 1024
  ) {
    throw new Error('Credenciales inválidas')
  }

  const db = getDatabase()

  const usuario = db.prepare(`
    SELECT
      id,
      nombre,
      username,
      password_hash,
      activo
    FROM usuarios
    WHERE username = ?
    LIMIT 1
  `).get(username) as UsuarioFila | undefined

  // Realizar trabajo criptográfico incluso cuando
  // el nombre de usuario no exista.

  const passwordCorrecta = await verificarPassword(
    input.password,
    usuario?.password_hash ?? DUMMY_HASH
  )

  if (
    !usuario ||
    usuario.activo !== 1 ||
    !passwordCorrecta
  ) {
    throw new Error(
      'Usuario o contraseña incorrectos'
    )
  }

  // Revalidar el usuario después de la operación
  // asíncrona para evitar usar credenciales que
  // hayan sido modificadas o desactivadas.

  const vigente = db.prepare(`
    SELECT
      id,
      nombre,
      username,
      password_hash,
      activo
    FROM usuarios
    WHERE id = ?
    LIMIT 1
  `).get(usuario.id) as UsuarioFila | undefined

  if (
    !vigente ||
    vigente.activo !== 1 ||
    vigente.username !== usuario.username ||
    vigente.password_hash !== usuario.password_hash
  ) {
    throw new Error(
      'Usuario o contraseña incorrectos'
    )
  }

  const roles = obtenerRolesUsuario(vigente.id)

  if (roles.length === 0) {
    throw new Error(
      'Esta cuenta no tiene roles asignados'
    )
  }

  return {
    id: vigente.id,
    nombre: vigente.nombre,
    username: vigente.username,
    roles
  }
}

// ==========================================
// VERIFICAR ADMINISTRADOR
// ==========================================

/**
 * Verifica las credenciales del Administrador.
 *
 * No inicia sesión.
 * No modifica el rol activo del solicitante.
 * No entrega contraseñas ni hashes.
 *
 * Debe utilizarse exclusivamente en el backend.
 */

export async function verificarCredencialesAdministrador(
  username: string,
  password: string
): Promise<AdministradorVerificado | null> {
  try {
    const usuario = await iniciarSesion({
      username,
      password
    })

    if (
      !usuario.roles.includes('ADMINISTRADOR')
    ) {
      return null
    }

    return {
      id: usuario.id,
      username: usuario.username,
      rolActivo: 'ADMINISTRADOR'
    }
  } catch {
    return null
  }
}

// ==========================================
// PRIMER ADMINISTRADOR
// ==========================================

export async function crearPrimerAdministrador(
  input: CrearAdministradorInput
): Promise<{
  id: number
  username: string
}> {
  const datos = validarAdministrador(input)
  const db = getDatabase()

  const passwordHash = await generarHash(
    datos.password
  )

  const fecha = new Date().toISOString()

  db.exec('BEGIN IMMEDIATE')

  try {
    const resultado = db.prepare(`
      SELECT COUNT(*) AS total
      FROM usuarios
    `).get() as { total: number }

    if (resultado.total !== 0) {
      throw new Error(
        'La configuración inicial ya fue realizada'
      )
    }

    const usuario = db.prepare(`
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
      fecha
    )

    const usuarioId = Number(
      usuario.lastInsertRowid
    )

    db.prepare(`
      INSERT INTO usuario_roles (
        usuario_id,
        rol
      )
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
