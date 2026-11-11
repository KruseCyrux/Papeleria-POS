export type RolUsuario = 'ADMINISTRADOR' | 'CAJERO'

export interface UsuarioSesion {
  id: number
  nombre: string
  username: string
  roles: RolUsuario[]
}