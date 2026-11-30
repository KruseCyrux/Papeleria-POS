export type Rol = 'ADMINISTRADOR' | 'CAJERO'

export type Permiso =
  | 'VENTAS_CREAR'
  | 'CAJA_CONSULTAR'
  | 'CAJA_ABRIR'
  | 'CAJA_CERRAR'
  | 'PRODUCTOS_CONSULTAR'
  | 'PRODUCTOS_ADMINISTRAR'
  | 'INVENTARIO_CONSULTAR'
  | 'INVENTARIO_AJUSTAR'
  | 'COMPRAS_CONSULTAR'
  | 'COMPRAS_ADMINISTRAR'
  | 'PROVEEDORES_ADMINISTRAR'
  | 'REPORTES_CONSULTAR'
  | 'AUDITORIA_CONSULTAR'
  | 'USUARIOS_ADMINISTRAR'
  | 'NEGOCIO_CONFIGURAR'
  | 'APARIENCIA_CONFIGURAR'
  | 'VENTAS_CANCELAR'
  | 'VENTAS_DEVOLVER'
  | 'PRECIOS_MODIFICAR'

const PERMISOS_CAJERO: readonly Permiso[] = [
  'VENTAS_CREAR',
  'CAJA_CONSULTAR',
  'CAJA_ABRIR',
  'CAJA_CERRAR',
  'PRODUCTOS_CONSULTAR',
  'INVENTARIO_CONSULTAR',
  'APARIENCIA_CONFIGURAR'
]

const PERMISOS_ADMINISTRADOR:
  readonly Permiso[] = [
    ...PERMISOS_CAJERO,
    'PRODUCTOS_ADMINISTRAR',
    'INVENTARIO_AJUSTAR',
    'COMPRAS_CONSULTAR',
    'COMPRAS_ADMINISTRAR',
    'PROVEEDORES_ADMINISTRAR',
    'REPORTES_CONSULTAR',
    'AUDITORIA_CONSULTAR',
    'USUARIOS_ADMINISTRAR',
    'NEGOCIO_CONFIGURAR',
    'VENTAS_CANCELAR',
    'VENTAS_DEVOLVER',
    'PRECIOS_MODIFICAR'
  ]

const MAPA_PERMISOS: Record<
  Rol,
  ReadonlySet<Permiso>
> = {
  CAJERO: new Set(PERMISOS_CAJERO),
  ADMINISTRADOR: new Set(
    PERMISOS_ADMINISTRADOR
  )
}

export function esRol(valor: unknown): valor is Rol {
  return (
    valor === 'ADMINISTRADOR' ||
    valor === 'CAJERO'
  )
}

export function tienePermiso(
  rolActivo: Rol,
  permiso: Permiso
): boolean {
  return MAPA_PERMISOS[rolActivo].has(permiso)
}

export function exigirPermiso(
  rolActivo: Rol,
  permiso: Permiso
): void {
  if (!tienePermiso(rolActivo, permiso)) {
    throw new Error(
      'No tienes autorización para realizar esta operación.'
    )
  }
}

export function puedeCambiarRol(
  rolesAsignados: readonly Rol[],
  rolDestino: Rol
): boolean {
  return rolesAsignados.includes(rolDestino)
}

export function requierePasswordParaCambio(
  rolActual: Rol,
  rolDestino: Rol
): boolean {
  return (
    rolActual !== rolDestino &&
    rolDestino === 'ADMINISTRADOR'
  )
}
