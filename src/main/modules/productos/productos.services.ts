import { ipcMain } from 'electron'
import { getDatabase } from '../../database'
import {
  exigirRol,
  obtenerSesion
} from '../auth/session.service'

type Tipo = 'PRODUCTO' | 'SERVICIO'

interface PresentacionInput {
  id?: number
  nombre: string
  unidadesBase: number
  precioCentavos: number
  codigoBarras?: string
  activo: boolean
}

interface MaterialInput {
  materialId: number
  cantidadBase: number
}

interface ProductoInput {
  id?: number
  codigo: string
  nombre: string
  descripcion: string
  categoria: string
  tipo: Tipo
  unidadBase: string
  stockInicial: number
  stockMinimo: number
  costoMicro: number
  activo: boolean
  presentaciones: PresentacionInput[]
  materiales: MaterialInput[]
}

interface ProductoFila {
  id: number
  codigo: string
  nombre: string
  descripcion: string | null
  categoria: string | null
  tipo: Tipo
  unidad_base: string | null
  stock_base: number | null
  stock_minimo: number | null
  costo_promedio_micro: number | null
  costo_estimado_micro: number | null
  activo: number
}

const db = () => getDatabase()

function entero(
  valor: unknown,
  campo: string,
  minimo = 0
): number {
  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor < minimo
  ) {
    throw new Error(`${campo} debe ser un número entero válido.`)
  }
  return valor
}

function texto(
  valor: unknown,
  campo: string,
  maximo: number,
  obligatorio = true
): string {
  if (typeof valor !== 'string') {
    throw new Error(`${campo} no es válido.`)
  }

  const limpio = valor.trim()

  if (
    limpio.length > maximo ||
    (obligatorio && limpio.length === 0)
  ) {
    throw new Error(`${campo} no tiene una longitud válida.`)
  }

  return limpio
}

function validar(input: ProductoInput): ProductoInput {
  if (!input || typeof input !== 'object') {
    throw new Error('Datos inválidos.')
  }

  if (input.tipo !== 'PRODUCTO' &&
      input.tipo !== 'SERVICIO') {
    throw new Error('Tipo de registro inválido.')
  }

  if (typeof input.activo !== 'boolean') {
    throw new Error('Estado inválido.')
  }

  const tipo = input.tipo
  const codigo = texto(input.codigo, 'Código', 60)
  const nombre = texto(input.nombre, 'Nombre', 150)
  const descripcion = texto(
    input.descripcion ?? '', 'Descripción', 1000, false
  )
  const categoria = texto(
    input.categoria ?? '', 'Categoría', 100, false
  )
  const unidadBase = tipo === 'PRODUCTO'
    ? texto(input.unidadBase, 'Unidad base', 40)
    : ''

  const stockInicial = entero(
    input.stockInicial, 'Existencias iniciales'
  )
  const stockMinimo = entero(
    input.stockMinimo, 'Stock mínimo'
  )
  const costoMicro = entero(
    input.costoMicro, 'Costo'
  )

  if (
    tipo === 'SERVICIO' &&
    (stockInicial !== 0 || stockMinimo !== 0)
  ) {
    throw new Error('Los servicios no tienen existencias propias.')
  }

  if (
    !Array.isArray(input.presentaciones) ||
    input.presentaciones.length === 0 ||
    input.presentaciones.length > 30
  ) {
    throw new Error('Agrega entre 1 y 30 presentaciones.')
  }

  const nombres = new Set<string>()
  const barras = new Set<string>()

  const presentaciones = input.presentaciones.map((p) => {
    const nombreP = texto(p.nombre, 'Presentación', 80)
    const unidadesBase = entero(
      p.unidadesBase, 'Unidades de presentación', 1
    )
    const precioCentavos = entero(
      p.precioCentavos, 'Precio de presentación'
    )
    const codigoBarras = texto(
      p.codigoBarras ?? '',
      'Código de barras',
      100,
      false
    )

    if (typeof p.activo !== 'boolean') {
      throw new Error('Estado de presentación inválido.')
    }

    if (p.id !== undefined) {
      entero(p.id, 'ID de presentación', 1)
    }

    if (tipo === 'SERVICIO' && unidadesBase !== 1) {
      throw new Error('Los servicios se venden por ejecución.')
    }

    if (nombres.has(nombreP.toLowerCase())) {
      throw new Error('No repitas nombres de presentaciones.')
    }
    nombres.add(nombreP.toLowerCase())

    if (codigoBarras) {
      if (barras.has(codigoBarras.toLowerCase())) {
        throw new Error('Código de barras repetido.')
      }
      barras.add(codigoBarras.toLowerCase())
    }

    return {
      id: p.id,
      nombre: nombreP,
      unidadesBase,
      precioCentavos,
      codigoBarras,
      activo: p.activo
    }
  })

  if (!presentaciones.some((p) => p.activo)) {
    throw new Error('Debe existir una presentación activa.')
  }

  if (!Array.isArray(input.materiales)) {
    throw new Error('Lista de materiales inválida.')
  }

  if (tipo === 'PRODUCTO' && input.materiales.length) {
    throw new Error('Solo los servicios tienen recetas.')
  }

  if (input.materiales.length > 100) {
    throw new Error('Demasiados materiales.')
  }

  const idsMateriales = new Set<number>()
  const materiales = input.materiales.map((m) => {
    const materialId = entero(
      m.materialId, 'ID de material', 1
    )
    const cantidadBase = entero(
      m.cantidadBase, 'Cantidad de material', 1
    )

    if (idsMateriales.has(materialId)) {
      throw new Error('Material duplicado.')
    }

    idsMateriales.add(materialId)
    return { materialId, cantidadBase }
  })

  return {
    id: input.id,
    codigo,
    nombre,
    descripcion,
    categoria,
    tipo,
    unidadBase,
    stockInicial,
    stockMinimo,
    costoMicro,
    activo: input.activo,
    presentaciones,
    materiales
  }
}

function auditar(
  usuarioId: number,
  accion: string,
  entidad: string,
  entidadId: number,
  anterior: unknown,
  nuevo: unknown
): void {
  db().prepare(`
    INSERT INTO auditoria (
      usuario_id, accion, entidad, entidad_id,
      datos_anteriores, datos_nuevos, fecha
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    usuarioId,
    accion,
    entidad,
    entidadId,
    anterior === null ? null : JSON.stringify(anterior),
    nuevo === null ? null : JSON.stringify(nuevo),
    new Date().toISOString()
  )
}

function transaccion<T>(fn: () => T): T {
  db().exec('BEGIN IMMEDIATE')
  try {
    const valor = fn()
    db().exec('COMMIT')
    return valor
  } catch (error) {
    db().exec('ROLLBACK')
    throw error
  }
}

function buscarProducto(id: number): ProductoFila {
  const fila = db().prepare(`
    SELECT * FROM productos WHERE id = ?
  `).get(id) as ProductoFila | undefined

  if (!fila) throw new Error('Producto o servicio inexistente.')
  return fila
}

function listar() {
  const productos = db().prepare(`
    SELECT * FROM productos ORDER BY nombre COLLATE NOCASE
  `).all() as unknown as ProductoFila[]

  const presentaciones = db().prepare(`
    SELECT
      id,
      producto_id AS productoId,
      nombre,
      unidades_base AS unidadesBase,
      precio_centavos AS precioCentavos,
      codigo_barras AS codigoBarras,
      activo
    FROM presentaciones_producto
    ORDER BY id
  `).all() as Array<{
    id: number
    productoId: number
    nombre: string
    unidadesBase: number
    precioCentavos: number
    codigoBarras: string | null
    activo: number
  }>

  const recetas = db().prepare(`
    SELECT
      servicio_id AS servicioId,
      material_id AS materialId,
      cantidad_base AS cantidadBase,
      activo
    FROM servicio_materiales
    ORDER BY id
  `).all() as Array<{
    servicioId: number
    materialId: number
    cantidadBase: number
    activo: number
  }>

  return productos.map((p) => ({
    id: p.id,
    codigo: p.codigo,
    nombre: p.nombre,
    descripcion: p.descripcion ?? '',
    categoria: p.categoria ?? '',
    tipo: p.tipo,
    unidadBase: p.unidad_base ?? '',
    stockBase: p.stock_base,
    stockMinimo: p.stock_minimo,
    costoMicro:
      p.tipo === 'PRODUCTO'
        ? p.costo_promedio_micro ?? 0
        : p.costo_estimado_micro ?? 0,
    activo: p.activo === 1,
    presentaciones: presentaciones
      .filter((x) => x.productoId === p.id)
      .map((x) => ({
        id: x.id,
        nombre: x.nombre,
        unidadesBase: x.unidadesBase,
        precioCentavos: x.precioCentavos,
        codigoBarras: x.codigoBarras ?? '',
        activo: x.activo === 1
      })),
    materiales: recetas
      .filter((x) => x.servicioId === p.id && x.activo === 1)
      .map((x) => ({
        materialId: x.materialId,
        cantidadBase: x.cantidadBase
      }))
  }))
}

function guardarPresentaciones(
  productoId: number,
  lista: PresentacionInput[],
  esEdicion: boolean
): void {
  const existentes = db().prepare(`
    SELECT id, nombre
    FROM presentaciones_producto
    WHERE producto_id = ?
  `).all(productoId) as Array<{
    id: number
    nombre: string
  }>

  const idsConservados = new Set<number>()

  for (const p of lista) {
    if (p.id !== undefined) {
      if (
        !esEdicion ||
        !existentes.some((x) => x.id === p.id) ||
        idsConservados.has(p.id)
      ) {
        throw new Error('Presentación no pertenece al producto.')
      }

      idsConservados.add(p.id)

      const tieneVentas = db().prepare(`
        SELECT 1
        FROM venta_detalles
        WHERE presentacion_id = ?
        LIMIT 1
      `).get(p.id)

      const anterior = db().prepare(`
        SELECT unidades_base AS unidadesBase
        FROM presentaciones_producto
        WHERE id = ?
      `).get(p.id) as { unidadesBase: number }

      if (tieneVentas && anterior.unidadesBase !== p.unidadesBase) {
        throw new Error(
          'No puedes cambiar el contenido de una presentación con ventas.'
        )
      }

      db().prepare(`
        UPDATE presentaciones_producto
        SET nombre = ?, unidades_base = ?,
            precio_centavos = ?, codigo_barras = ?, activo = ?
        WHERE id = ? AND producto_id = ?
      `).run(
        p.nombre, p.unidadesBase, p.precioCentavos,
        p.codigoBarras || null, p.activo ? 1 : 0,
        p.id, productoId
      )
    } else {
      db().prepare(`
        INSERT INTO presentaciones_producto (
          producto_id, nombre, unidades_base,
          precio_centavos, codigo_barras, activo
        ) VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        productoId, p.nombre, p.unidadesBase,
        p.precioCentavos, p.codigoBarras || null,
        p.activo ? 1 : 0
      )
    }
  }

  // No borrar presentaciones usadas en ventas.
  // Desactivar las que se retiraron del formulario.
  for (const anterior of existentes) {
    if (!idsConservados.has(anterior.id)) {
      db().prepare(`
        UPDATE presentaciones_producto
        SET activo = 0
        WHERE id = ?
      `).run(anterior.id)
    }
  }
}

function guardarMateriales(
  servicioId: number,
  lista: MaterialInput[]
): void {
  const ids = lista.map((m) => m.materialId)

  for (const materialId of ids) {
    const material = buscarProducto(materialId)
    if (material.tipo !== 'PRODUCTO' || material.activo !== 1) {
      throw new Error(
        'Las recetas solo admiten materiales físicos activos.'
      )
    }
  }

  db().prepare(`
    UPDATE servicio_materiales
    SET activo = 0
    WHERE servicio_id = ?
  `).run(servicioId)

  for (const material of lista) {
    db().prepare(`
      INSERT INTO servicio_materiales (
        servicio_id, material_id, cantidad_base, activo
      ) VALUES (?, ?, ?, 1)
      ON CONFLICT(servicio_id, material_id)
      DO UPDATE SET
        cantidad_base = excluded.cantidad_base,
        activo = 1
    `).run(
      servicioId,
      material.materialId,
      material.cantidadBase
    )
  }
}

function guardar(
  usuarioId: number,
  entrada: ProductoInput
): { id: number } {
  const datos = validar(entrada)
  const esEdicion = datos.id !== undefined

  if (esEdicion) {
    entero(datos.id, 'ID de producto', 1)
  }

  return transaccion(() => {
    let id: number

    if (esEdicion) {
      id = datos.id as number
      const anterior = buscarProducto(id)

      if (anterior.tipo !== datos.tipo) {
        throw new Error('No puedes cambiar el tipo del registro.')
      }

      if (datos.tipo === 'PRODUCTO') {
        // El stock y costo promedio se modifican mediante
        // compras y movimientos, nunca desde este formulario.
        if (datos.stockInicial !== 0) {
          throw new Error(
            'Las existencias solo se editan desde Inventario.'
          )
        }

        db().prepare(`
          UPDATE productos
          SET codigo = ?, nombre = ?, descripcion = ?,
              categoria = ?, unidad_base = ?,
              stock_minimo = ?, activo = ?
          WHERE id = ?
        `).run(
          datos.codigo, datos.nombre,
          datos.descripcion || null, datos.categoria || null,
          datos.unidadBase, datos.stockMinimo,
          datos.activo ? 1 : 0, id
        )
      } else {
        db().prepare(`
          UPDATE productos
          SET codigo = ?, nombre = ?, descripcion = ?,
              categoria = ?, costo_estimado_micro = ?,
              activo = ?
          WHERE id = ?
        `).run(
          datos.codigo, datos.nombre,
          datos.descripcion || null, datos.categoria || null,
          datos.costoMicro, datos.activo ? 1 : 0, id
        )
      }

      guardarPresentaciones(id, datos.presentaciones, true)

      if (datos.tipo === 'SERVICIO') {
        guardarMateriales(id, datos.materiales)
      }

      auditar(
        usuarioId, 'ACTUALIZAR_CATALOGO', 'productos',
        id, anterior, {
          ...datos,
          costoMicro: datos.tipo === 'SERVICIO'
            ? datos.costoMicro
            : anterior.costo_promedio_micro
        }
      )
    } else {
      const resultado = db().prepare(`
        INSERT INTO productos (
          codigo, nombre, descripcion, tipo,
          categoria, unidad_base, stock_base,
          stock_minimo, costo_promedio_micro,
          costo_estimado_micro, activo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        datos.codigo, datos.nombre,
        datos.descripcion || null, datos.tipo,
        datos.categoria || null,
        datos.tipo === 'PRODUCTO' ? datos.unidadBase : null,
        datos.tipo === 'PRODUCTO' ? 0 : null,
        datos.tipo === 'PRODUCTO' ? datos.stockMinimo : null,
        datos.tipo === 'PRODUCTO' ? datos.costoMicro : null,
        datos.tipo === 'SERVICIO' ? datos.costoMicro : null,
        datos.activo ? 1 : 0
      )

      id = Number(resultado.lastInsertRowid)
      guardarPresentaciones(id, datos.presentaciones, false)

      if (datos.tipo === 'SERVICIO') {
        guardarMateriales(id, datos.materiales)
      } else if (datos.stockInicial > 0) {
        const costoTotal = datos.stockInicial * datos.costoMicro

        if (!Number.isSafeInteger(costoTotal)) {
          throw new Error('Costo total fuera de rango.')
        }

        // El trigger actualiza productos.stock_base.
        db().prepare(`
          INSERT INTO movimientos_inventario (
            producto_id, usuario_id, tipo,
            cantidad_delta, stock_anterior,
            stock_nuevo, costo_total_micro,
            motivo, fecha
          ) VALUES (?, ?, 'INICIAL', ?, 0, ?, ?, ?, ?)
        `).run(
          id, usuarioId, datos.stockInicial,
          datos.stockInicial, costoTotal,
          'Existencias iniciales del catálogo',
          new Date().toISOString()
        )
      }

      auditar(
        usuarioId, 'CREAR_CATALOGO', 'productos',
        id, null, {
          ...datos,
          password: undefined
        }
      )
    }

    return { id }
  })
}

export function registrarIpcProductos(): void {
  ipcMain.handle('catalog:list', (event) => {
    if (!obtenerSesion(event.sender.id)) {
      throw new Error('Debes iniciar sesión.')
    }
    return listar()
  })

  ipcMain.handle('catalog:save', (event, datos) => {
    const sesion = exigirRol(
      event.sender.id, 'ADMINISTRADOR'
    )
    return guardar(sesion.id, datos)
  })
}
