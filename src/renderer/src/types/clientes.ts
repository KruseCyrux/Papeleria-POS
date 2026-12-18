export interface Cliente {
  id: number
  nombre: string
  telefono: string
  correo: string
  direccion: string
  rfc: string
  observaciones: string
  activo: boolean
  creado_en: string
  actualizado_en: string
}

export interface ClienteInput {
  id?: number
  nombre: string
  telefono: string
  correo: string
  direccion: string
  rfc: string
  observaciones: string
}

export interface CambiarEstadoClienteInput {
  clienteId: number
  activo: boolean
}

export interface ClientesAPI {
  listarClientes(
    busqueda?: string,
    incluirInactivos?: boolean
  ): Promise<Cliente[]>

  obtenerCliente(clienteId: number): Promise<Cliente>

  guardarCliente(datos: ClienteInput): Promise<Cliente>

  cambiarEstadoCliente(
    datos: CambiarEstadoClienteInput
  ): Promise<Cliente>
}