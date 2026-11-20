
<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  Plus,
  Search,
  Truck,
  ClipboardList,
  PackageCheck,
  Ban,
  Pencil,
  RefreshCw,
  X,
  Save,
  Building2
} from 'lucide-vue-next'

import type {
  Compra,
  CrearCompraInput,
  GuardarProveedorInput,
  ProductoCompra,
  Proveedor
} from '../types/compras'

type Pestana = 'COMPRAS' | 'PROVEEDORES'

const props = defineProps<{
  puedeAdministrar: boolean
  seccionInicial: Pestana
}>()

const pestana = ref<Pestana>(props.seccionInicial)

const compras = ref<Compra[]>([])
const proveedores = ref<Proveedor[]>([])
const productos = ref<ProductoCompra[]>([])

const cargando = ref(false)
const guardando = ref(false)
const error = ref('')
const aviso = ref('')
const errorFormulario = ref('')
const busqueda = ref('')

const mostrarCompra = ref(false)
const mostrarProveedor = ref(false)
const proveedorEditando = ref(false)

const proveedorForm = ref<GuardarProveedorInput>({
  nombre: '',
  telefono: '',
  correo: '',
  direccion: '',
  activo: true
})

interface LineaFormulario {
  productoId: number
  cantidadBase: number
  costoTotalPesos: string
}

function fechaHoy(): string {
  const ahora = new Date()

  const partes = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(ahora)

  const valor = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)?.value ?? ''

  return `${valor('year')}-${valor('month')}-${valor('day')}`
}

const proveedorId = ref(0)
const fechaCompra = ref(fechaHoy())
const lineas = ref<LineaFormulario[]>([])

// ==========================================
// NAVEGACIÓN ENTRE COMPRAS Y PROVEEDORES
// ==========================================

watch(
  () => props.seccionInicial,
  (nuevaSeccion) => {
    pestana.value = nuevaSeccion
    busqueda.value = ''
    aviso.value = ''
    error.value = ''
  }
)

function cambiarPestana(valor: Pestana): void {
  pestana.value = valor
  busqueda.value = ''
  aviso.value = ''
  error.value = ''
}

// ==========================================
// DATOS Y FILTROS
// ==========================================

const proveedoresActivos = computed(() =>
  proveedores.value.filter((p) => p.activo)
)

const productosActivos = computed(() =>
  productos.value.filter((p) => p.activo)
)

const comprasFiltradas = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()

  return compras.value.filter((c) =>
    !texto ||
    c.folio.toLowerCase().includes(texto) ||
    c.proveedorNombre.toLowerCase().includes(texto) ||
    c.estado.toLowerCase().includes(texto)
  )
})

const proveedoresFiltrados = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()

  return proveedores.value.filter((p) =>
    !texto ||
    p.nombre.toLowerCase().includes(texto) ||
    p.correo.toLowerCase().includes(texto) ||
    p.telefono.toLowerCase().includes(texto)
  )
})

const comprasBorrador = computed(() =>
  compras.value.filter(
    (c) => c.estado === 'BORRADOR'
  ).length
)

const comprasRecibidas = computed(() =>
  compras.value.filter(
    (c) => c.estado === 'RECIBIDA'
  ).length
)

const totalRecibido = computed(() =>
  compras.value
    .filter((c) => c.estado === 'RECIBIDA')
    .reduce((suma, c) => suma + c.totalCentavos, 0)
)

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function pesosACentavos(valor: string): number {
  const limpio = valor.trim()

  if (!/^\d+(?:\.\d{1,2})?$/.test(limpio)) {
    throw new Error(
      'El costo debe tener máximo dos decimales.'
    )
  }

  const [parteEntera, fraccion = ''] = limpio.split('.')

  const resultado =
    BigInt(parteEntera) * 100n +
    BigInt(fraccion.padEnd(2, '0') || '0')

  if (resultado > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('El importe excede el límite permitido.')
  }

  return Number(resultado)
}

function totalFormulario(): string {
  try {
    const total = lineas.value.reduce(
      (suma, linea) =>
        suma + BigInt(pesosACentavos(linea.costoTotalPesos)),
      0n
    )

    if (total > BigInt(Number.MAX_SAFE_INTEGER)) {
      return 'Importe fuera de rango'
    }

    return moneda(Number(total))
  } catch {
    return 'Revisar importes'
  }
}

// ==========================================
// CONSULTAS
// ==========================================

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    const [
      listaCompras,
      listaProveedores,
      listaProductos
    ] = await Promise.all([
      window.posAPI.listarCompras(),
      window.posAPI.listarProveedores(),
      window.posAPI.listarProductosCompra()
    ])

    compras.value = listaCompras
    proveedores.value = listaProveedores
    productos.value = listaProductos
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudieron consultar las compras.'
  } finally {
    cargando.value = false
  }
}

// ==========================================
// PROVEEDORES
// ==========================================

function nuevoProveedor(): void {
  if (!props.puedeAdministrar) return

  proveedorForm.value = {
    nombre: '',
    telefono: '',
    correo: '',
    direccion: '',
    activo: true
  }

  proveedorEditando.value = false
  errorFormulario.value = ''
  mostrarProveedor.value = true
}

function editarProveedor(proveedor: Proveedor): void {
  if (!props.puedeAdministrar) return

  proveedorForm.value = { ...proveedor }
  proveedorEditando.value = true
  errorFormulario.value = ''
  mostrarProveedor.value = true
}

function cerrarProveedor(): void {
  if (guardando.value) return
  mostrarProveedor.value = false
  errorFormulario.value = ''
}

async function guardarProveedor(): Promise<void> {
  if (guardando.value) return

  guardando.value = true
  errorFormulario.value = ''

  try {
    await window.posAPI.guardarProveedor({
      ...proveedorForm.value
    })

    mostrarProveedor.value = false

    aviso.value = proveedorEditando.value
      ? 'Proveedor actualizado correctamente.'
      : 'Proveedor registrado correctamente.'

    await cargar()
  } catch (err) {
    errorFormulario.value = err instanceof Error
      ? err.message
      : 'No se pudo guardar el proveedor.'
  } finally {
    guardando.value = false
  }
}

// ==========================================
// COMPRAS
// ==========================================

function nuevaCompra(): void {
  if (!props.puedeAdministrar) return

  proveedorId.value = 0
  fechaCompra.value = fechaHoy()

  lineas.value = [{
    productoId: 0,
    cantidadBase: 1,
    costoTotalPesos: '0.00'
  }]

  errorFormulario.value = ''
  mostrarCompra.value = true
}

function agregarLinea(): void {
  if (lineas.value.length >= 100) return

  lineas.value.push({
    productoId: 0,
    cantidadBase: 1,
    costoTotalPesos: '0.00'
  })
}

function eliminarLinea(indice: number): void {
  if (lineas.value.length <= 1) return
  lineas.value.splice(indice, 1)
}

function cerrarCompra(): void {
  if (guardando.value) return
  mostrarCompra.value = false
  errorFormulario.value = ''
}

async function guardarCompra(): Promise<void> {
  if (guardando.value) return

  errorFormulario.value = ''

  try {
    const entrada: CrearCompraInput = {
      proveedorId: Number(proveedorId.value),
      fechaCompra: fechaCompra.value,
      detalles: lineas.value.map((linea) => ({
        productoId: Number(linea.productoId),
        cantidadBase: Number(linea.cantidadBase),
        costoTotalCentavos: pesosACentavos(
          linea.costoTotalPesos
        )
      }))
    }

    guardando.value = true

    const resultado = await window.posAPI.crearCompra(
      entrada
    )

    mostrarCompra.value = false
    aviso.value = `Compra ${resultado.folio} guardada en borrador.`

    await cargar()
  } catch (err) {
    errorFormulario.value = err instanceof Error
      ? err.message
      : 'No se pudo registrar la compra.'
  } finally {
    guardando.value = false
  }
}

async function recibir(compra: Compra): Promise<void> {
  if (!props.puedeAdministrar || guardando.value) return

  const confirmado = window.confirm(
    `¿Confirmas la recepción de ${compra.folio}?\n\n` +
    'Esta operación incrementará existencias y ' +
    'actualizará los costos promedio. No podrá revertirse ' +
    'anulando esta compra.'
  )

  if (!confirmado) return

  guardando.value = true
  error.value = ''

  try {
    const resultado = await window.posAPI.recibirCompra(
      compra.id
    )

    aviso.value =
      `Compra recibida. Se registraron ${resultado.movimientos} movimientos de inventario.`

    await cargar()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo recibir la compra.'
  } finally {
    guardando.value = false
  }
}

async function anular(compra: Compra): Promise<void> {
  if (!props.puedeAdministrar || guardando.value) return

  if (!window.confirm(
    `¿Deseas anular el borrador ${compra.folio}?`
  )) {
    return
  }

  guardando.value = true
  error.value = ''

  try {
    await window.posAPI.anularBorradorCompra(compra.id)

    aviso.value = 'Borrador anulado correctamente.'
    await cargar()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo anular la compra.'
  } finally {
    guardando.value = false
  }
}

function fechaVisible(valor: string | null): string {
  if (!valor) return '—'

  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(valor)
    ? new Date(`${valor}T12:00:00Z`)
    : new Date(valor)

  if (Number.isNaN(fecha.getTime())) return valor

  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(fecha)
}

onMounted(cargar)
</script>

<template>
  <div class="purchases-page">
    <header class="page-heading">
      <div>
        <p class="eyebrow">ABASTECIMIENTO</p>

        <h1>
          {{
            pestana === 'COMPRAS'
              ? 'Compras'
              : 'Proveedores'
          }}
        </h1>

        <p>
          {{
            pestana === 'COMPRAS'
              ? 'Registra mercancía y controla la recepción de compras.'
              : 'Administra los datos y el estado de tus proveedores.'
          }}
        </p>
      </div>

      <button
        type="button"
        class="secondary-btn"
        :disabled="cargando"
        @click="cargar"
      >
        <RefreshCw :size="17" />
        Actualizar
      </button>
    </header>

    <section class="summary-grid">
      <div class="summary-card">
        <Truck :size="21" />
        <span>Proveedores activos</span>
        <strong>{{ proveedoresActivos.length }}</strong>
      </div>

      <div class="summary-card">
        <ClipboardList :size="21" />
        <span>Compras en borrador</span>
        <strong>{{ comprasBorrador }}</strong>
      </div>

      <div class="summary-card">
        <PackageCheck :size="21" />
        <span>Compras recibidas</span>
        <strong>{{ comprasRecibidas }}</strong>
        <small>{{ moneda(totalRecibido) }} recibidos</small>
      </div>
    </section>

    <section class="panel">
      <div class="tabs">
        <button
          type="button"
          :class="{ active: pestana === 'COMPRAS' }"
          @click="cambiarPestana('COMPRAS')"
        >
          <ClipboardList :size="18" />
          Compras
        </button>

        <button
          type="button"
          :class="{ active: pestana === 'PROVEEDORES' }"
          @click="cambiarPestana('PROVEEDORES')"
        >
          <Building2 :size="18" />
          Proveedores
        </button>
      </div>

      <div class="panel-heading">
        <div>
          <h2>
            {{
              pestana === 'COMPRAS'
                ? 'Historial de compras'
                : 'Directorio de proveedores'
            }}
          </h2>

          <p>
            {{
              pestana === 'COMPRAS'
                ? 'Borradores, recepciones y compras anuladas.'
                : 'Información y estado de tus proveedores.'
            }}
          </p>
        </div>

        <button
          v-if="puedeAdministrar"
          type="button"
          class="primary-btn"
          @click="
            pestana === 'COMPRAS'
              ? nuevaCompra()
              : nuevoProveedor()
          "
        >
          <Plus :size="17" />

          {{
            pestana === 'COMPRAS'
              ? 'Nueva compra'
              : 'Nuevo proveedor'
          }}
        </button>
      </div>

      <p v-if="aviso" class="success" role="status">
        {{ aviso }}
      </p>

      <p v-if="error" class="error" role="alert">
        {{ error }}
      </p>

      <div class="search-box">
        <Search :size="17" />

        <input
          v-model="busqueda"
          type="search"
          :placeholder="
            pestana === 'COMPRAS'
              ? 'Buscar folio, proveedor o estado'
              : 'Buscar nombre, teléfono o correo'
          "
        />
      </div>

      <!-- TABLA DE COMPRAS -->
      <div
        v-if="pestana === 'COMPRAS'"
        class="table-scroll"
      >
        <table>
          <thead>
            <tr>
              <th>Folio</th>
              <th>Proveedor</th>
              <th>Fecha</th>
              <th>Productos</th>
              <th>Total</th>
              <th>Estado</th>
              <th>Recepción</th>
              <th v-if="puedeAdministrar">Acciones</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="compra in (cargando ? [] : comprasFiltradas)"
              :key="compra.id"
            >
              <td class="folio">
                {{ compra.folio }}
              </td>

              <td>
                <strong>{{ compra.proveedorNombre }}</strong>
                <small>
                  Registró: {{ compra.usuarioNombre }}
                </small>
              </td>

              <td>
                {{ fechaVisible(compra.fechaCompra) }}
              </td>

              <td>
                <details>
                  <summary>
                    {{ compra.detalles.length }} producto(s)
                  </summary>

                  <div class="detail-list">
                    <p
                      v-for="linea in compra.detalles"
                      :key="linea.id"
                    >
                      {{ linea.cantidadBase }}
                      {{ linea.unidadBase }}
                      · {{ linea.nombre }}
                      · {{ moneda(linea.costoTotalCentavos) }}
                    </p>
                  </div>
                </details>
              </td>

              <td class="money">
                {{ moneda(compra.totalCentavos) }}
              </td>

              <td>
                <span
                  class="status"
                  :class="compra.estado.toLowerCase()"
                >
                  {{ compra.estado }}
                </span>
              </td>

              <td>
                {{ fechaVisible(compra.fechaRecepcion) }}
              </td>

              <td v-if="puedeAdministrar">
                <div
                  v-if="compra.estado === 'BORRADOR'"
                  class="row-actions"
                >
                  <button
                    type="button"
                    class="receive-btn"
                    :disabled="guardando"
                    @click="recibir(compra)"
                  >
                    <PackageCheck :size="15" />
                    Recibir
                  </button>

                  <button
                    type="button"
                    class="void-btn"
                    :disabled="guardando"
                    @click="anular(compra)"
                  >
                    <Ban :size="15" />
                    Anular
                  </button>
                </div>

                <span v-else class="muted">—</span>
              </td>
            </tr>

            <tr
              v-if="!cargando && !comprasFiltradas.length"
            >
              <td
                :colspan="puedeAdministrar ? 8 : 7"
                class="empty"
              >
                No se encontraron compras.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- TABLA DE PROVEEDORES -->
      <div v-else class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Proveedor</th>
              <th>Teléfono</th>
              <th>Correo</th>
              <th>Dirección</th>
              <th>Estado</th>
              <th v-if="puedeAdministrar">Acciones</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="proveedor in (cargando ? [] : proveedoresFiltrados)"
              :key="proveedor.id"
            >
              <td>
                <strong>{{ proveedor.nombre }}</strong>
              </td>

              <td>
                {{ proveedor.telefono || '—' }}
              </td>

              <td>
                {{ proveedor.correo || '—' }}
              </td>

              <td>
                {{ proveedor.direccion || '—' }}
              </td>

              <td>
                <span
                  class="status"
                  :class="
                    proveedor.activo
                      ? 'recibida'
                      : 'anulada'
                  "
                >
                  {{
                    proveedor.activo
                      ? 'Activo'
                      : 'Inactivo'
                  }}
                </span>
              </td>

              <td v-if="puedeAdministrar">
                <button
                  type="button"
                  class="edit-btn"
                  @click="editarProveedor(proveedor)"
                >
                  <Pencil :size="15" />
                  Editar
                </button>
              </td>
            </tr>

            <tr
              v-if="!cargando && !proveedoresFiltrados.length"
            >
              <td
                :colspan="puedeAdministrar ? 6 : 5"
                class="empty"
              >
                No se encontraron proveedores.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- FORMULARIO DE PROVEEDOR -->
    <div
      v-if="mostrarProveedor"
      class="overlay"
      @click.self="cerrarProveedor"
    >
      <section
        class="modal provider-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="proveedor-titulo"
      >
        <header class="modal-heading">
          <div>
            <p class="eyebrow">PROVEEDORES</p>

            <h2 id="proveedor-titulo">
              {{ proveedorEditando ? 'Editar' : 'Nuevo' }}
              proveedor
            </h2>
          </div>

          <button
            class="close-btn"
            type="button"
            :disabled="guardando"
            aria-label="Cerrar"
            @click="cerrarProveedor"
          >
            <X :size="19" />
          </button>
        </header>

        <form @submit.prevent="guardarProveedor">
          <div class="form-grid">
            <label>
              Nombre del proveedor

              <input
                v-model.trim="proveedorForm.nombre"
                maxlength="150"
                required
              />
            </label>

            <label>
              Teléfono

              <input
                v-model.trim="proveedorForm.telefono"
                maxlength="40"
              />
            </label>

            <label>
              Correo electrónico

              <input
                v-model.trim="proveedorForm.correo"
                type="email"
                maxlength="254"
              />
            </label>

            <label>
              Estado

              <select v-model="proveedorForm.activo">
                <option :value="true">Activo</option>
                <option :value="false">Inactivo</option>
              </select>
            </label>

            <label class="full">
              Dirección

              <textarea
                v-model.trim="proveedorForm.direccion"
                rows="3"
                maxlength="500"
              />
            </label>
          </div>

          <p
            v-if="errorFormulario"
            class="error"
            role="alert"
          >
            {{ errorFormulario }}
          </p>

          <footer class="modal-actions">
            <button
              type="button"
              class="secondary-btn"
              :disabled="guardando"
              @click="cerrarProveedor"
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
                  : 'Guardar proveedor'
              }}
            </button>
          </footer>
        </form>
      </section>
    </div>

    <!-- FORMULARIO DE COMPRA -->
    <div
      v-if="mostrarCompra"
      class="overlay"
      @click.self="cerrarCompra"
    >
      <section
        class="modal purchase-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="compra-titulo"
      >
        <header class="modal-heading">
          <div>
            <p class="eyebrow">ABASTECIMIENTO</p>
            <h2 id="compra-titulo">
              Registrar compra
            </h2>
            <p>
              La compra se guardará como borrador.
            </p>
          </div>

          <button
            type="button"
            class="close-btn"
            :disabled="guardando"
            aria-label="Cerrar"
            @click="cerrarCompra"
          >
            <X :size="19" />
          </button>
        </header>

        <form @submit.prevent="guardarCompra">
          <div class="form-grid">
            <label>
              Proveedor

              <select
                v-model.number="proveedorId"
                required
              >
                <option :value="0" disabled>
                  Selecciona proveedor
                </option>

                <option
                  v-for="proveedor in proveedoresActivos"
                  :key="proveedor.id"
                  :value="proveedor.id"
                >
                  {{ proveedor.nombre }}
                </option>
              </select>
            </label>

            <label>
              Fecha de compra

              <input
                v-model="fechaCompra"
                type="date"
                required
              />
            </label>
          </div>

          <div class="section-heading">
            <h3>Productos comprados</h3>

            <button
              type="button"
              class="secondary-btn"
              :disabled="lineas.length >= 100"
              @click="agregarLinea"
            >
              <Plus :size="15" />
              Agregar producto
            </button>
          </div>

          <div
            v-for="(linea, indice) in lineas"
            :key="indice"
            class="purchase-line"
          >
            <label>
              Producto

              <select
                v-model.number="linea.productoId"
                required
              >
                <option :value="0" disabled>
                  Selecciona producto
                </option>

                <option
                  v-for="producto in productosActivos"
                  :key="producto.id"
                  :value="producto.id"
                >
                  {{ producto.codigo }}
                  — {{ producto.nombre }}
                  ({{ producto.unidadBase }})
                </option>
              </select>
            </label>

            <label>
              Cantidad base

              <input
                v-model.number="linea.cantidadBase"
                type="number"
                min="1"
                step="1"
                required
              />
            </label>

            <label>
              Costo total (MXN)

              <input
                v-model="linea.costoTotalPesos"
                type="text"
                inputmode="decimal"
                placeholder="0.00"
                required
              />
            </label>

            <button
              type="button"
              class="remove-line"
              :disabled="lineas.length <= 1"
              title="Quitar producto"
              @click="eliminarLinea(indice)"
            >
              <X :size="17" />
            </button>
          </div>

          <div class="purchase-total">
            <span>Total de la compra</span>
            <strong>{{ totalFormulario() }}</strong>
          </div>

          <p class="hint">
            Introduce el costo total por renglón,
            no el costo unitario. El sistema calculará
            el costo unitario y el promedio ponderado
            cuando recibas la compra.
          </p>

          <p
            v-if="errorFormulario"
            class="error"
            role="alert"
          >
            {{ errorFormulario }}
          </p>

          <footer class="modal-actions">
            <button
              type="button"
              class="secondary-btn"
              :disabled="guardando"
              @click="cerrarCompra"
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
                  : 'Guardar borrador'
              }}
            </button>
          </footer>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.purchases-page {
  width: 100%;
  min-width: 0;
  color: #223650;
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button,
  input,
  select,
  textarea {
    font: inherit;
  }
}

.page-heading,
.panel-heading,
.modal-heading,
.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.page-heading {
  margin-bottom: 24px;

  h1 {
    margin: 0 0 8px;
    font-size: 27px;
    letter-spacing: -0.8px;
  }

  p:last-child {
    margin: 0;
    color: #77879d;
    font-size: 13px;
  }
}

.eyebrow {
  margin: 0 0 8px;
  color: #3674b5;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.2px;
}

.primary-btn,
.secondary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 43px;
  padding: 0 16px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.primary-btn {
  border: none;
  background: #265b9c;
  color: white;
}

.secondary-btn {
  border: 1px solid #dce5ef;
  background: white;
  color: #556d86;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin-bottom: 23px;
}

.summary-card {
  display: grid;
  justify-items: start;
  gap: 10px;
  padding: 21px;
  border: 1px solid #e5ebf3;
  border-radius: 13px;
  background: white;

  svg {
    color: #3676b7;
  }

  span {
    color: #75859a;
    font-size: 12px;
  }

  strong {
    font-size: 26px;
  }

  small {
    color: #7c8fa4;
    font-size: 11px;
  }
}

.panel {
  min-width: 0;
  padding: 23px;
  border: 1px solid #e5ebf3;
  border-radius: 13px;
  background: white;
}

.tabs {
  display: flex;
  gap: 12px;
  margin-bottom: 25px;
  border-bottom: 1px solid #e6edf5;

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 15px 15px;
    border: none;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: #78899e;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;

    &.active {
      color: #28659f;
      border-bottom-color: #28659f;
    }
  }
}

.panel-heading {
  margin-bottom: 20px;

  h2 {
    margin: 0 0 6px;
    font-size: 17px;
  }

  p {
    margin: 0;
    color: #8593a5;
    font-size: 12px;
  }
}

.search-box {
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: 450px;
  height: 44px;
  margin-bottom: 20px;
  padding: 0 13px;
  border: 1px solid #dde6f1;
  border-radius: 9px;
  color: #8595a9;

  input {
    flex: 1;
    min-width: 0;
    border: none;
    outline: none;
    color: #263951;
    font-size: 12px;
  }
}

.table-scroll {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 940px;
  border-collapse: collapse;
  text-align: left;
}

th,
td {
  padding: 15px 12px;
  border-bottom: 1px solid #edf1f6;
  font-size: 12px;
  vertical-align: middle;
}

th {
  background: #f8fafd;
  color: #7c8a9d;
  font-size: 11px;
}

td {
  strong,
  small {
    display: block;
  }

  small {
    margin-top: 5px;
    color: #8b9bad;
  }
}

.folio {
  color: #2d6aa7;
  font-weight: 750;
}

.money {
  font-weight: 750;
  white-space: nowrap;
}

.status {
  display: inline-flex;
  padding: 6px 9px;
  border-radius: 7px;
  font-size: 10px;
  font-weight: 750;

  &.borrador {
    background: #fff4e3;
    color: #976d32;
  }

  &.recibida {
    background: #e8f7ed;
    color: #26774d;
  }

  &.anulada {
    background: #f1f3f6;
    color: #748197;
  }
}

.row-actions {
  display: flex;
  gap: 7px;
}

.row-actions button,
.edit-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid #dbe5f0;
  border-radius: 8px;
  background: white;
  font-size: 11px;
  cursor: pointer;
  white-space: nowrap;
}

.receive-btn,
.edit-btn {
  color: #2b70a5;
}

.void-btn {
  color: #a8514f;
}

.muted {
  color: #98a5b6;
}

.detail-list {
  min-width: 230px;
  padding: 5px 0;

  p {
    margin: 8px 0;
    color: #66788e;
    font-size: 11px;
  }
}

.empty {
  padding: 40px;
  text-align: center;
  color: #8b99ab;
}

.success,
.error {
  padding: 13px 15px;
  margin: 0 0 18px;
  border-radius: 9px;
  font-size: 12px;
}

.success {
  background: #e7f7ed;
  color: #267548;
}

.error {
  background: #fff0f0;
  color: #ad4140;
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 1400;
  display: grid;
  place-items: center;
  padding: 25px;
  background: rgba(10, 25, 45, 0.65);
  backdrop-filter: blur(5px);
}

.modal {
  width: min(100%, 730px);
  max-height: calc(100vh - 50px);
  overflow-y: auto;
  padding: 30px;
  border: 1px solid #e1e8f2;
  border-radius: 17px;
  background: white;
  box-shadow: 0 28px 80px rgba(10, 25, 45, 0.26);
}

.purchase-modal {
  width: min(100%, 980px);
}

.modal-heading {
  h2 {
    margin: 0;
    font-size: 23px;
  }

  p:last-child {
    margin: 7px 0 0;
    color: #8292a6;
    font-size: 12px;
  }
}

.close-btn {
  display: grid;
  place-items: center;
  width: 35px;
  height: 35px;
  border: none;
  border-radius: 9px;
  background: #f0f3f8;
  cursor: pointer;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin-top: 25px;

  .full {
    grid-column: 1 / -1;
  }
}

label {
  display: grid;
  gap: 8px;
  min-width: 0;
  color: #41546c;
  font-size: 12px;
  font-weight: 650;
}

label input,
label select,
label textarea {
  width: 100%;
  min-width: 0;
  min-height: 44px;
  padding: 10px 12px;
  border: 1px solid #dce5ef;
  border-radius: 9px;
  outline: none;
  background: white;
  color: #263b56;
  font-size: 12px;

  &:focus {
    border-color: #4c87c5;
    box-shadow: 0 0 0 3px rgba(76, 135, 197, 0.1);
  }
}

.section-heading {
  margin-top: 27px;

  h3 {
    margin: 0;
    font-size: 14px;
  }
}

.purchase-line {
  display: grid;
  grid-template-columns:
    minmax(230px, 2fr)
    minmax(100px, 0.7fr)
    minmax(125px, 1fr)
    36px;
  align-items: end;
  gap: 12px;
  margin-top: 13px;
  padding: 14px;
  border: 1px solid #e7edf5;
  border-radius: 11px;
  background: #fafcff;
}

.remove-line {
  width: 35px;
  height: 44px;
  border: none;
  background: transparent;
  color: #b2524f;
  cursor: pointer;

  &:disabled {
    opacity: 0.3;
  }
}

.purchase-total {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 22px;
  padding: 20px;
  margin-top: 17px;
  border-radius: 10px;
  background: #eff5fc;

  span {
    color: #64809b;
    font-size: 12px;
  }

  strong {
    color: #235d98;
    font-size: 22px;
  }
}

.hint {
  color: #8290a3;
  font-size: 11px;
  line-height: 1.6;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 27px;
  padding-top: 20px;
  border-top: 1px solid #edf1f6;
}
</style>
