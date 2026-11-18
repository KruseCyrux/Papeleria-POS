
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  Plus,
  Search,
  Package,
  Printer,
  Boxes,
  Pencil,
  Save,
  X,
  Trash2,
  RefreshCw,
  Power,
  PowerOff
} from 'lucide-vue-next'

import type {
  GuardarProductoInput,
  ProductoCatalogo,
  TipoCatalogo
} from '../types/catalogo'

import ConfirmarAccionCatalogoDialog
  from '../components/ConfirmarAccionCatalogoDialog.vue'

type Accion = 'ACTIVAR' | 'DESACTIVAR' | 'ELIMINAR'

const props = defineProps<{
  puedeAdministrar: boolean
}>()

const catalogo = ref<ProductoCatalogo[]>([])
const cargando = ref(false)
const guardando = ref(false)

const error = ref('')
const errorFormulario = ref('')
const aviso = ref('')

const busqueda = ref('')
const filtroTipo = ref('TODOS')
const filtroEstado = ref('TODOS')

const mostrarFormulario = ref(false)
const editando = ref(false)

const productoAccion = ref<ProductoCatalogo | null>(null)
const accionSeleccionada = ref<Accion>('DESACTIVAR')

function formularioNuevo(): GuardarProductoInput {
  return {
    codigo: '',
    nombre: '',
    descripcion: '',
    categoria: '',
    tipo: 'PRODUCTO',
    unidadBase: 'pieza',
    stockInicial: 0,
    stockMinimo: 0,
    costoMicro: 0,
    activo: true,
    presentaciones: [
      {
        nombre: 'Unidad',
        unidadesBase: 1,
        precioCentavos: 0,
        codigoBarras: '',
        activo: true
      }
    ],
    materiales: []
  }
}

const form = ref<GuardarProductoInput>(formularioNuevo())
const costoPesos = ref('0.00')
const preciosPesos = ref<string[]>(['0.00'])

const filtrados = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()

  return catalogo.value.filter((producto) => {
    const coincideBusqueda =
      !texto ||
      producto.codigo.toLowerCase().includes(texto) ||
      producto.nombre.toLowerCase().includes(texto) ||
      producto.categoria.toLowerCase().includes(texto)

    const coincideTipo =
      filtroTipo.value === 'TODOS' ||
      filtroTipo.value === producto.tipo

    const coincideEstado =
      filtroEstado.value === 'TODOS' ||
      (filtroEstado.value === 'ACTIVOS' && producto.activo) ||
      (filtroEstado.value === 'INACTIVOS' && !producto.activo)

    return coincideBusqueda && coincideTipo && coincideEstado
  })
})

const totalProductos = computed(
  () => catalogo.value.filter(
    (producto) => producto.tipo === 'PRODUCTO'
  ).length
)

const totalServicios = computed(
  () => catalogo.value.filter(
    (producto) => producto.tipo === 'SERVICIO'
  ).length
)

const stockBajo = computed(
  () => catalogo.value.filter((producto) =>
    producto.tipo === 'PRODUCTO' &&
    producto.activo &&
    producto.stockBase !== null &&
    producto.stockMinimo !== null &&
    producto.stockBase <= producto.stockMinimo
  ).length
)

const materialesDisponibles = computed(() =>
  catalogo.value.filter(
    (producto) =>
      producto.tipo === 'PRODUCTO' &&
      producto.activo
  )
)

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function precioMinimo(producto: ProductoCatalogo): string {
  const precios = producto.presentaciones
    .filter((presentacion) => presentacion.activo)
    .map((presentacion) => presentacion.precioCentavos)

  return precios.length
    ? moneda(Math.min(...precios))
    : '—'
}

function pesosAEntero(
  texto: string,
  factor: number,
  decimales: number
): number {
  const valor = texto.trim()

  const patron = new RegExp(
    `^\\d+(?:\\.\\d{1,${decimales}})?$`
  )

  if (!patron.test(valor)) {
    throw new Error(
      `Introduce un importe válido con máximo ${decimales} decimales.`
    )
  }

  const [parteEntera, fraccion = ''] = valor.split('.')

  const unidades =
    BigInt(parteEntera) * BigInt(factor)

  const fraccionAjustada =
    fraccion.padEnd(decimales, '0')

  const resultado =
    unidades + BigInt(fraccionAjustada || '0')

  if (resultado > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('El importe excede el límite permitido.')
  }

  return Number(resultado)
}

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    catalogo.value = await window.posAPI.listarCatalogo()
  } catch (err) {
    error.value =
      err instanceof Error
        ? err.message
        : 'No se pudo cargar el catálogo.'
  } finally {
    cargando.value = false
  }
}

function nuevo(tipo: TipoCatalogo): void {
  if (!props.puedeAdministrar) return

  form.value = formularioNuevo()
  form.value.tipo = tipo

  if (tipo === 'SERVICIO') {
    form.value.unidadBase = ''
    form.value.presentaciones[0].nombre = 'Servicio'
  }

  costoPesos.value = '0.00'
  preciosPesos.value = ['0.00']
  errorFormulario.value = ''
  editando.value = false
  mostrarFormulario.value = true
}

function editar(producto: ProductoCatalogo): void {
  if (!props.puedeAdministrar) return

  editando.value = true
  errorFormulario.value = ''

  form.value = {
    id: producto.id,
    codigo: producto.codigo,
    nombre: producto.nombre,
    descripcion: producto.descripcion,
    categoria: producto.categoria,
    tipo: producto.tipo,
    unidadBase: producto.unidadBase,
    stockInicial: 0,
    stockMinimo: producto.stockMinimo ?? 0,
    costoMicro: producto.costoMicro,
    activo: producto.activo,
    presentaciones: producto.presentaciones
      .filter((presentacion) => presentacion.activo)
      .map((presentacion) => ({ ...presentacion })),
    materiales: producto.materiales.map(
      (material) => ({ ...material })
    )
  }

  if (form.value.presentaciones.length === 0) {
    form.value.presentaciones.push({
      nombre: producto.tipo === 'SERVICIO'
        ? 'Servicio'
        : 'Unidad',
      unidadesBase: 1,
      precioCentavos: 0,
      codigoBarras: '',
      activo: true
    })
  }

  costoPesos.value = (
    producto.costoMicro / 1_000_000
  ).toFixed(6)

  preciosPesos.value = form.value.presentaciones.map(
    (presentacion) =>
      (presentacion.precioCentavos / 100).toFixed(2)
  )

  mostrarFormulario.value = true
}

function cerrarFormulario(): void {
  if (guardando.value) return

  mostrarFormulario.value = false
  errorFormulario.value = ''
}

function cambiarTipo(tipo: TipoCatalogo): void {
  if (editando.value) return
  nuevo(tipo)
}

function agregarPresentacion(): void {
  form.value.presentaciones.push({
    nombre: '',
    unidadesBase: 1,
    precioCentavos: 0,
    codigoBarras: '',
    activo: true
  })

  preciosPesos.value.push('0.00')
}

function quitarPresentacion(indice: number): void {
  if (form.value.presentaciones.length <= 1) return

  form.value.presentaciones.splice(indice, 1)
  preciosPesos.value.splice(indice, 1)
}

function agregarMaterial(): void {
  form.value.materiales.push({
    materialId: 0,
    cantidadBase: 1
  })
}

function quitarMaterial(indice: number): void {
  form.value.materiales.splice(indice, 1)
}

async function guardar(): Promise<void> {
  if (guardando.value) return

  errorFormulario.value = ''

  try {
    const costoMicro =
      editando.value && form.value.tipo === 'PRODUCTO'
        ? form.value.costoMicro
        : pesosAEntero(
            costoPesos.value,
            1_000_000,
            6
          )

    const presentaciones = form.value.presentaciones.map(
      (presentacion, indice) => ({
        ...presentacion,
        unidadesBase:
          form.value.tipo === 'SERVICIO'
            ? 1
            : Number(presentacion.unidadesBase),
        precioCentavos: pesosAEntero(
          preciosPesos.value[indice],
          100,
          2
        )
      })
    )

    const datos: GuardarProductoInput = {
      ...form.value,
      stockInicial: editando.value
        ? 0
        : Number(form.value.stockInicial),
      stockMinimo: form.value.tipo === 'PRODUCTO'
        ? Number(form.value.stockMinimo)
        : 0,
      costoMicro,
      presentaciones,
      materiales: form.value.tipo === 'SERVICIO'
        ? form.value.materiales.map((material) => ({
            materialId: Number(material.materialId),
            cantidadBase: Number(material.cantidadBase)
          }))
        : []
    }

    guardando.value = true

    await window.posAPI.guardarCatalogo(datos)

    aviso.value = editando.value
      ? 'Registro actualizado correctamente.'
      : 'Registro creado correctamente.'

    mostrarFormulario.value = false
    await cargar()
  } catch (err) {
    errorFormulario.value =
      err instanceof Error
        ? err.message
        : 'No se pudo guardar el registro.'
  } finally {
    guardando.value = false
  }
}

function abrirAccion(
  producto: ProductoCatalogo,
  accion: Accion
): void {
  if (!props.puedeAdministrar) return

  error.value = ''
  aviso.value = ''
  productoAccion.value = producto
  accionSeleccionada.value = accion
}

async function accionCompletada(
  mensaje: string
): Promise<void> {
  productoAccion.value = null
  aviso.value = mensaje
  await cargar()
}

onMounted(cargar)
</script>

<template>
  <div class="catalog-page">
    <header class="page-heading">
      <div>
        <p class="eyebrow">CATÁLOGO COMERCIAL</p>
        <h1>Productos y servicios</h1>
        <p>
          Organiza artículos, presentaciones, precios
          y servicios de tu papelería.
        </p>
      </div>

      <div v-if="puedeAdministrar" class="heading-actions">
        <button
          type="button"
          class="secondary-btn"
          @click="nuevo('SERVICIO')"
        >
          <Printer :size="17" />
          Nuevo servicio
        </button>

        <button
          type="button"
          class="primary-btn"
          @click="nuevo('PRODUCTO')"
        >
          <Plus :size="17" />
          Nuevo producto
        </button>
      </div>
    </header>

    <section class="summary-grid">
      <div class="summary-card">
        <Package :size="22" />
        <span>Productos registrados</span>
        <strong>{{ totalProductos }}</strong>
      </div>

      <div class="summary-card">
        <Printer :size="22" />
        <span>Servicios registrados</span>
        <strong>{{ totalServicios }}</strong>
      </div>

      <div class="summary-card">
        <Boxes :size="22" />
        <span>Productos con stock bajo</span>
        <strong>{{ stockBajo }}</strong>
      </div>
    </section>

    <section class="catalog-panel">
      <div class="panel-heading">
        <div>
          <h2>Catálogo registrado</h2>
          <p>
            Consulta y administra los registros del sistema.
          </p>
        </div>

        <button
          type="button"
          class="secondary-btn"
          :disabled="cargando"
          @click="cargar"
        >
          <RefreshCw :size="16" />
          Actualizar
        </button>
      </div>

      <p v-if="aviso" class="success-message" role="status">
        {{ aviso }}
      </p>

      <p v-if="error" class="error-message" role="alert">
        {{ error }}
      </p>

      <div class="filters">
        <div class="search-field">
          <Search :size="17" />
          <input
            v-model="busqueda"
            type="search"
            placeholder="Buscar código, nombre o categoría"
          />
        </div>

        <select
          v-model="filtroTipo"
          aria-label="Filtrar por tipo"
        >
          <option value="TODOS">Todos los tipos</option>
          <option value="PRODUCTO">Productos</option>
          <option value="SERVICIO">Servicios</option>
        </select>

        <select
          v-model="filtroEstado"
          aria-label="Filtrar por estado"
        >
          <option value="TODOS">Todos los estados</option>
          <option value="ACTIVOS">Activos</option>
          <option value="INACTIVOS">Inactivos</option>
        </select>
      </div>

      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Nombre</th>
              <th>Tipo</th>
              <th>Categoría</th>
              <th>Existencias</th>
              <th>Precio desde</th>
              <th>Estado</th>
              <th v-if="puedeAdministrar">Acciones</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="cargando">
              <td
                :colspan="puedeAdministrar ? 8 : 7"
                class="empty"
              >
                Cargando catálogo...
              </td>
            </tr>

            <tr
              v-for="producto in (cargando ? [] : filtrados)"
              :key="producto.id"
            >
              <td class="code">
                {{ producto.codigo }}
              </td>

              <td>
                <strong>{{ producto.nombre }}</strong>
                <small>{{ producto.descripcion }}</small>
              </td>

              <td>
                <span class="tag">
                  {{
                    producto.tipo === 'PRODUCTO'
                      ? 'Producto'
                      : 'Servicio'
                  }}
                </span>
              </td>

              <td>
                {{ producto.categoria || '—' }}
              </td>

              <td>
                <template v-if="producto.tipo === 'PRODUCTO'">
                  {{ producto.stockBase }}
                  {{ producto.unidadBase }}

                  <span
                    v-if="
                      producto.activo &&
                      (producto.stockBase ?? 0) <=
                      (producto.stockMinimo ?? 0)
                    "
                    class="low-stock"
                  >
                    Bajo
                  </span>
                </template>

                <template v-else>
                  No aplica
                </template>
              </td>

              <td>
                {{ precioMinimo(producto) }}
              </td>

              <td>
                <span
                  class="status"
                  :class="{ inactive: !producto.activo }"
                >
                  {{
                    producto.activo
                      ? 'Activo'
                      : 'Inactivo'
                  }}
                </span>
              </td>

              <td v-if="puedeAdministrar">
                <div class="table-actions">
                  <button
                    type="button"
                    class="action-btn"
                    title="Editar registro"
                    @click="editar(producto)"
                  >
                    <Pencil :size="15" />
                    Editar
                  </button>

                  <button
                    v-if="producto.activo"
                    type="button"
                    class="action-btn warning"
                    title="Desactivar registro"
                    @click="abrirAccion(producto, 'DESACTIVAR')"
                  >
                    <PowerOff :size="15" />
                    Desactivar
                  </button>

                  <button
                    v-else
                    type="button"
                    class="action-btn success"
                    title="Activar registro"
                    @click="abrirAccion(producto, 'ACTIVAR')"
                  >
                    <Power :size="15" />
                    Activar
                  </button>

                  <button
                    type="button"
                    class="action-btn danger"
                    title="Eliminar definitivamente"
                    @click="abrirAccion(producto, 'ELIMINAR')"
                  >
                    <Trash2 :size="15" />
                    Eliminar
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="!cargando && !filtrados.length">
              <td
                :colspan="puedeAdministrar ? 8 : 7"
                class="empty"
              >
                No hay registros que coincidan con los filtros.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="table-footer">
        Mostrando {{ filtrados.length }} de
        {{ catalogo.length }} registros.
      </p>
    </section>

    <!-- FORMULARIO PARA CREAR Y EDITAR -->
    <div
      v-if="mostrarFormulario"
      class="modal-overlay"
      @click.self="cerrarFormulario"
    >
      <section
        class="form-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="catalogo-form-title"
      >
        <header class="modal-header">
          <div>
            <p class="eyebrow">GESTIÓN DEL CATÁLOGO</p>
            <h2 id="catalogo-form-title">
              {{ editando ? 'Editar' : 'Nuevo' }}
              {{
                form.tipo === 'PRODUCTO'
                  ? 'producto'
                  : 'servicio'
              }}
            </h2>
          </div>

          <button
            type="button"
            class="close-btn"
            aria-label="Cerrar formulario"
            :disabled="guardando"
            @click="cerrarFormulario"
          >
            <X :size="19" />
          </button>
        </header>

        <form @submit.prevent="guardar">
          <div v-if="!editando" class="type-selector">
            <button
              type="button"
              :class="{ selected: form.tipo === 'PRODUCTO' }"
              @click="cambiarTipo('PRODUCTO')"
            >
              <Package :size="18" />
              Producto físico
            </button>

            <button
              type="button"
              :class="{ selected: form.tipo === 'SERVICIO' }"
              @click="cambiarTipo('SERVICIO')"
            >
              <Printer :size="18" />
              Servicio
            </button>
          </div>

          <h3>Información general</h3>

          <div class="form-grid">
            <label>
              Código interno
              <input
                v-model.trim="form.codigo"
                maxlength="60"
                required
              />
            </label>

            <label>
              Nombre
              <input
                v-model.trim="form.nombre"
                maxlength="150"
                required
              />
            </label>

            <label>
              Categoría
              <input
                v-model.trim="form.categoria"
                maxlength="100"
              />
            </label>

            <label>
              Estado
              <select v-model="form.activo">
                <option :value="true">Activo</option>
                <option :value="false">Inactivo</option>
              </select>
            </label>

            <label class="full-width">
              Descripción
              <textarea
                v-model="form.descripcion"
                rows="2"
                maxlength="1000"
              />
            </label>
          </div>

          <h3>
            {{
              form.tipo === 'PRODUCTO'
                ? 'Inventario y costo inicial'
                : 'Costo estimado del servicio'
            }}
          </h3>

          <div class="form-grid">
            <template v-if="form.tipo === 'PRODUCTO'">
              <label>
                Unidad base
                <input
                  v-model.trim="form.unidadBase"
                  maxlength="40"
                  required
                />
              </label>

              <label>
                Stock mínimo
                <input
                  v-model.number="form.stockMinimo"
                  type="number"
                  min="0"
                  step="1"
                  required
                />
              </label>

              <label v-if="!editando">
                Existencias iniciales
                <input
                  v-model.number="form.stockInicial"
                  type="number"
                  min="0"
                  step="1"
                  required
                />
              </label>
            </template>

            <label>
              {{
                form.tipo === 'PRODUCTO'
                  ? 'Costo unitario inicial (MXN)'
                  : 'Costo estimado por servicio (MXN)'
              }}
              <input
                v-model="costoPesos"
                type="text"
                inputmode="decimal"
                placeholder="0.00"
                :disabled="
                  editando &&
                  form.tipo === 'PRODUCTO'
                "
                required
              />
            </label>
          </div>

          <p
            v-if="editando && form.tipo === 'PRODUCTO'"
            class="hint"
          >
            Las existencias y el costo promedio se
            modificarán desde Inventario y Compras.
          </p>

          <div class="section-title">
            <h3>Presentaciones y precios</h3>

            <button
              v-if="form.tipo === 'PRODUCTO'"
              type="button"
              @click="agregarPresentacion"
            >
              <Plus :size="15" />
              Agregar presentación
            </button>
          </div>

          <div
            v-for="(presentacion, indice) in form.presentaciones"
            :key="indice"
            class="presentation-row"
          >
            <label>
              Presentación
              <input
                v-model.trim="presentacion.nombre"
                maxlength="80"
                required
              />
            </label>

            <label>
              Unidades base
              <input
                v-model.number="presentacion.unidadesBase"
                type="number"
                min="1"
                step="1"
                :disabled="form.tipo === 'SERVICIO'"
                required
              />
            </label>

            <label>
              Precio (MXN)
              <input
                v-model="preciosPesos[indice]"
                type="text"
                inputmode="decimal"
                required
              />
            </label>

            <label>
              Código de barras
              <input
                v-model.trim="presentacion.codigoBarras"
                maxlength="100"
              />
            </label>

            <button
              v-if="form.presentaciones.length > 1"
              type="button"
              class="delete-presentation"
              title="Retirar presentación"
              @click="quitarPresentacion(indice)"
            >
              <Trash2 :size="17" />
            </button>
          </div>

          <template v-if="form.tipo === 'SERVICIO'">
            <div class="section-title">
              <h3>Receta de materiales</h3>

              <button
                type="button"
                @click="agregarMaterial"
              >
                <Plus :size="15" />
                Agregar material
              </button>
            </div>

            <p class="hint">
              Especifica los materiales consumidos
              por cada ejecución del servicio.
            </p>

            <div
              v-for="(material, indice) in form.materiales"
              :key="indice"
              class="material-row"
            >
              <label>
                Producto utilizado
                <select
                  v-model.number="material.materialId"
                  required
                >
                  <option :value="0" disabled>
                    Selecciona material
                  </option>

                  <option
                    v-for="producto in materialesDisponibles"
                    :key="producto.id"
                    :value="producto.id"
                  >
                    {{ producto.nombre }}
                    ({{ producto.unidadBase }})
                  </option>
                </select>
              </label>

              <label>
                Cantidad base
                <input
                  v-model.number="material.cantidadBase"
                  type="number"
                  min="1"
                  step="1"
                  required
                />
              </label>

              <button
                type="button"
                class="delete-presentation"
                title="Retirar material"
                @click="quitarMaterial(indice)"
              >
                <Trash2 :size="17" />
              </button>
            </div>
          </template>

          <p
            v-if="errorFormulario"
            class="error-message"
            role="alert"
          >
            {{ errorFormulario }}
          </p>

          <footer class="modal-actions">
            <button
              type="button"
              class="secondary-btn"
              :disabled="guardando"
              @click="cerrarFormulario"
            >
              Cancelar
            </button>

            <button
              type="submit"
              class="primary-btn"
              :disabled="guardando"
            >
              <Save :size="16" />
              {{
                guardando
                  ? 'Guardando...'
                  : 'Guardar cambios'
              }}
            </button>
          </footer>
        </form>
      </section>
    </div>

    <!-- CONFIRMACIÓN DE ACCIONES -->
    <ConfirmarAccionCatalogoDialog
      v-if="productoAccion"
      :producto="productoAccion"
      :accion="accionSeleccionada"
      @cerrar="productoAccion = null"
      @completado="accionCompletada"
    />
  </div>
</template>

<style scoped lang="scss">
.catalog-page {
  width: 100%;
  min-width: 0;
  color: #20334d;
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button,
  input,
  textarea,
  select {
    font: inherit;
  }
}

.page-heading,
.panel-heading,
.modal-header,
.section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.page-heading {
  margin-bottom: 25px;

  h1 {
    margin: 0 0 8px;
    font-size: 27px;
    letter-spacing: -0.8px;
  }

  p:last-child {
    margin: 0;
    color: #74839a;
    font-size: 13px;
  }
}

.eyebrow {
  margin: 0 0 8px;
  color: #3972b4;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.3px;
}

.heading-actions,
.table-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.primary-btn,
.secondary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 43px;
  padding: 0 15px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
}

.primary-btn {
  border: none;
  background: #265b9c;
  color: white;
}

.secondary-btn {
  border: 1px solid #dce5f0;
  background: white;
  color: #526781;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 23px;
}

.summary-card,
.catalog-panel {
  border: 1px solid #e5ebf3;
  border-radius: 13px;
  background: white;
}

.summary-card {
  display: grid;
  justify-items: start;
  gap: 10px;
  padding: 21px;

  svg {
    color: #3574b7;
  }

  span {
    color: #728198;
    font-size: 12px;
  }

  strong {
    font-size: 27px;
  }
}

.catalog-panel {
  padding: 24px;
}

.panel-heading {
  margin-bottom: 21px;

  h2 {
    margin: 0 0 5px;
    font-size: 17px;
  }

  p {
    margin: 0;
    color: #8090a4;
    font-size: 12px;
  }
}

.filters {
  display: grid;
  grid-template-columns: minmax(210px, 1fr) 175px 175px;
  gap: 12px;
  margin-bottom: 21px;

  select {
    height: 44px;
    padding: 0 12px;
    border: 1px solid #dce5ef;
    border-radius: 9px;
    background: white;
    color: #30445e;
  }
}

.search-field {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 13px;
  border: 1px solid #dce5ef;
  border-radius: 9px;
  color: #8294aa;

  input {
    flex: 1;
    min-width: 0;
    height: 42px;
    border: 0;
    outline: none;
    background: transparent;
  }
}

.table-scroll {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 1150px;
  border-collapse: collapse;
  text-align: left;
}

th,
td {
  padding: 15px 11px;
  border-bottom: 1px solid #edf1f6;
  font-size: 12px;
}

th {
  background: #f8fafd;
  color: #78879a;
  font-size: 11px;
}

td {
  strong,
  small {
    display: block;
  }

  small {
    margin-top: 5px;
    color: #8b9aaa;
  }
}

.code {
  color: #2c67a5;
  font-weight: 650;
}

.tag,
.status,
.low-stock {
  display: inline-flex;
  padding: 6px 9px;
  border-radius: 7px;
  font-size: 10px;
  font-weight: 700;
}

.tag {
  background: #edf3fa;
  color: #356b9f;
}

.status {
  background: #e6f5ec;
  color: #247448;

  &.inactive {
    background: #fff0ed;
    color: #a95948;
  }
}

.low-stock {
  margin-left: 5px;
  background: #fff2e1;
  color: #a46a23;
}

.action-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid #dce7f2;
  border-radius: 8px;
  background: #fff;
  color: #346ba7;
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    background: #f5f9fd;
  }

  &.warning {
    color: #a56e25;
    border-color: #f0e0c7;
  }

  &.success {
    color: #26794c;
    border-color: #d0ead9;
  }

  &.danger {
    color: #b24c47;
    border-color: #f0d8d6;
  }
}

.empty {
  padding: 40px;
  text-align: center;
  color: #8190a5;
}

.table-footer {
  margin: 17px 0 0;
  color: #8795a6;
  font-size: 11px;
}

.success-message,
.error-message {
  padding: 13px 15px;
  margin: 0 0 17px;
  border-radius: 9px;
  font-size: 12px;
}

.success-message {
  background: #e7f7ed;
  color: #246f47;
}

.error-message {
  background: #fff0f0;
  color: #a52f2f;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: grid;
  place-items: center;
  padding: 25px;
  background: rgba(10, 25, 45, 0.64);
  backdrop-filter: blur(5px);
}

.form-modal {
  width: min(100%, 1000px);
  max-height: calc(100vh - 50px);
  overflow-y: auto;
  padding: 30px;
  border: 1px solid #e1e8f2;
  border-radius: 17px;
  background: white;
  box-shadow: 0 26px 80px rgba(10, 25, 45, 0.24);

  h2 {
    margin: 0;
    font-size: 24px;
  }

  h3 {
    margin: 24px 0 15px;
    font-size: 14px;
  }
}

.close-btn {
  display: grid;
  place-items: center;
  width: 35px;
  height: 35px;
  border: none;
  border-radius: 9px;
  background: #eef2f7;
  cursor: pointer;
}

.type-selector {
  display: flex;
  gap: 12px;
  margin: 25px 0;

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 12px 17px;
    background: white;
    border: 1px solid #dce5f0;
    border-radius: 9px;
    cursor: pointer;

    &.selected {
      background: #ecf4ff;
      border-color: #4d8bcc;
      color: #255e9f;
    }
  }
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;

  .full-width {
    grid-column: 1 / -1;
  }
}

.form-grid label,
.presentation-row label,
.material-row label {
  display: grid;
  gap: 8px;
  min-width: 0;
  color: #3b4e65;
  font-size: 12px;
  font-weight: 650;
}

.form-grid input,
.form-grid select,
.form-grid textarea,
.presentation-row input,
.material-row input,
.material-row select {
  width: 100%;
  min-width: 0;
  min-height: 43px;
  padding: 10px 12px;
  border: 1px solid #dce5ef;
  border-radius: 9px;
  background: white;
  color: #243a54;
  outline: none;

  &:focus {
    border-color: #4b87c7;
    box-shadow: 0 0 0 3px rgba(75, 135, 199, 0.1);
  }
}

.section-title {
  margin-top: 26px;

  h3 {
    margin: 0;
  }

  button {
    display: flex;
    align-items: center;
    gap: 7px;
    padding: 9px 11px;
    border: 1px solid #dce5f0;
    border-radius: 8px;
    background: white;
    color: #326ca9;
    cursor: pointer;
  }
}

.presentation-row,
.material-row {
  display: grid;
  align-items: end;
  gap: 12px;
  margin-top: 12px;
  padding: 14px;
  border: 1px solid #e8edf4;
  border-radius: 10px;
  background: #fafcff;
}

.presentation-row {
  grid-template-columns:
    minmax(100px, 1.1fr)
    minmax(90px, 0.7fr)
    minmax(110px, 0.8fr)
    minmax(110px, 1fr)
    34px;
}

.material-row {
  grid-template-columns:
    minmax(200px, 2fr)
    minmax(100px, 1fr)
    34px;
}

.delete-presentation {
  display: grid;
  place-items: center;
  width: 34px;
  height: 43px;
  border: none;
  background: transparent;
  color: #a95959;
  cursor: pointer;
}

.hint {
  color: #8190a3;
  font-size: 11px;
  line-height: 1.6;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 30px;
  padding-top: 20px;
  border-top: 1px solid #edf1f6;
}
</style>
