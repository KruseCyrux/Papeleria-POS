
export type RolUsuario = 'ADMINISTRADOR' | 'CAJERO'

export interface UsuarioSesion {
  id: number
  nombre: string
  username: string
  roles: RolUsuario[]
  rolActivo: RolUsuario
}

export interface CambiarRolInput {
  rol: RolUsuario
  password?: string
}
