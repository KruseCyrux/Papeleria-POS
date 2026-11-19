
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  Boxes,
  Package,
  AlertTriangle,
  Search,
  RefreshCw,
  SlidersHorizontal,
  History,
  ArrowDownToLine,
  ArrowUpFromLine
} from 'lucide-vue-next'

import type {
  MovimientoInventario,
  ProductoInventario
} from '../types/inventario'

import AjustarInventarioDialog
  from '../components/AjustarInventarioDialog.vue'

const productos = ref<ProductoInventario[]>([])
const movimientos = ref<MovimientoInventario[]>([])

const cargando = ref(false)
const error = ref('')
const aviso = ref('')

const busqueda = ref('')
const filtroEstado = ref('TODOS')
const filtroExistencias = ref('TODOS')

const productoSeleccionado = ref<number | null>(null)
const productoAjuste = ref<ProductoInventario | null>(null)

const productosFiltrados = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()

  return productos.value.filter((producto) => {
    const coincideBusqueda =
      !texto ||
      producto.nombre.toLowerCase().includes(texto) ||
      producto.codigo.toLowerCase().includes(texto) ||
      producto.categoria.toLowerCase().includes(texto)

    const coincideEstado =
      filtroEstado.value === 'TODOS' ||
      (filtroEstado.value === 'ACTIVOS' && producto.activo) ||
      (filtroEstado.value === 'INACTIVOS' && !producto.activo)

    const coincideExistencias =
      filtroExistencias.value === 'TODOS' ||
      (
        filtroExistencias.value === 'AGOTADOS' &&
        producto.stockBase === 0
      ) ||
      (
        filtroExistencias.value === 'BAJOS' &&
        producto.stockBase > 0 &&
        producto.stockBase <= producto.stockMinimo
      ) ||
      (
        filtroExistencias.value === 'DISPONIBLES' &&
        producto.stockBase > producto.stockMinimo
      )

    return (
      coincideBusqueda &&
      coincideEstado &&
      coincideExistencias
    )
  })
})

const productosActivos = computed(() =>
  productos.value.filter((producto) => producto.activo)
)

const totalAgotados = computed(() =>
  productosActivos.value.filter(
    (producto) => producto.stockBase === 0
  ).length
)

const totalStockBajo = computed(() =>
  productosActivos.value.filter(
    (producto) =>
      producto.stockBase > 0 &&
      producto.stockBase <= producto.stockMinimo
  ).length
)

const productoSeleccionadoNombre = computed(() => {
  if (productoSeleccionado.value === null) {
    return 'Todos los productos'
  }

  return productos.value.find(
    (producto) => producto.id === productoSeleccionado.value
  )?.nombre ?? 'Producto seleccionado'
})

function estadoStock(producto: ProductoInventario) {
  if (producto.stockBase === 0) {
    return { nombre: 'Agotado', clase: 'agotado' }
  }

  if (producto.stockBase <= producto.stockMinimo) {
    return { nombre: 'Stock bajo', clase: 'bajo' }
  }

  return { nombre: 'Disponible', clase: 'disponible' }
}

function monedaMicro(valor: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  }).format(valor / 1_000_000)
}

function fechaMovimiento(valor: string): string {
  const fecha = new Date(valor)

  if (Number.isNaN(fecha.getTime())) return '—'

  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(fecha)
}

function nombreTipoMovimiento(tipo: string): string {
  const nombres: Record<string, string> = {
    INICIAL: 'Inventario inicial',
    COMPRA: 'Compra',
    VENTA: 'Venta',
    DEVOLUCION: 'Devolución',
    CANCELACION: 'Cancelación',
    AJUSTE_ENTRADA: 'Ajuste de entrada',
    AJUSTE_SALIDA: 'Ajuste de salida',
    CONSUMO_SERVICIO: 'Consumo de servicio',
    DESPERDICIO: 'Desperdicio'
  }

  return nombres[tipo] ?? tipo.replaceAll('_', ' ')
}

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    const [listaProductos, listaMovimientos] = await Promise.all([
      window.posAPI.listarInventario(),
      window.posAPI.listarMovimientosInventario(
        productoSeleccionado.value ?? undefined
      )
    ])

    productos.value = listaProductos
    movimientos.value = listaMovimientos
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo cargar el inventario.'
  } finally {
    cargando.value = false
  }
}

async function seleccionarProducto(
  productoId: number | null
): Promise<void> {
  productoSeleccionado.value = productoId
  await cargar()
}

function abrirAjuste(producto: ProductoInventario): void {
  if (!producto.activo) return
  productoAjuste.value = producto
}

async function ajusteCompletado(mensaje: string): Promise<void> {
  productoAjuste.value = null
  aviso.value = mensaje
  await cargar()
}

onMounted(cargar)
</script>

<template>
  <div class="inventory-page">
    <header class="page-heading">
      <div>
        <p class="eyebrow">CONTROL DE EXISTENCIAS</p>
        <h1>Inventario y movimientos</h1>
        <p>
          Consulta cantidades disponibles, alertas y
          movimientos registrados en tu papelería.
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
        <Package :size="21" />
        <span>Productos activos</span>
        <strong>{{ productosActivos.length }}</strong>
      </div>

      <div class="summary-card">
        <AlertTriangle :size="21" />
        <span>Stock bajo</span>
        <strong>{{ totalStockBajo }}</strong>
      </div>

      <div class="summary-card">
        <Boxes :size="21" />
        <span>Productos agotados</span>
        <strong>{{ totalAgotados }}</strong>
      </div>
    </section>

    <p v-if="aviso" class="success-message" role="status">
      {{ aviso }}
    </p>

    <p v-if="error" class="error-message" role="alert">
      {{ error }}
    </p>

    <section class="panel">
      <div class="panel-heading">
        <div>
          <h2>Existencias actuales</h2>
          <p>
            Selecciona un producto para consultar
            su historial de movimientos.
          </p>
        </div>

        <span class="count">
          {{ productosFiltrados.length }} productos
        </span>
      </div>

      <div class="filters">
        <div class="search-field">
          <Search :size="18" />
          <input
            v-model="busqueda"
            type="search"
            placeholder="Buscar por código, nombre o categoría"
          />
        </div>

        <select
          v-model="filtroEstado"
          aria-label="Estado del producto"
        >
          <option value="TODOS">Todos los estados</option>
          <option value="ACTIVOS">Activos</option>
          <option value="INACTIVOS">Inactivos</option>
        </select>

        <select
          v-model="filtroExistencias"
          aria-label="Estado del inventario"
        >
          <option value="TODOS">Todas las existencias</option>
          <option value="DISPONIBLES">Disponibles</option>
          <option value="BAJOS">Stock bajo</option>
          <option value="AGOTADOS">Agotados</option>
        </select>
      </div>

      <div class="table-scroll">
        <table class="inventory-table">
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Stock actual</th>
              <th>Stock mínimo</th>
              <th>Estado</th>
              <th>Costo promedio</th>
              <th>Acciones</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="cargando">
              <td colspan="7" class="empty">
                Cargando inventario...
              </td>
            </tr>

            <tr
              v-for="producto in (cargando ? [] : productosFiltrados)"
              :key="producto.id"
              :class="{
                selected: productoSeleccionado === producto.id
              }"
            >
              <td>
                <strong>{{ producto.nombre }}</strong>
                <small>{{ producto.codigo }}</small>
              </td>

              <td>{{ producto.categoria || '—' }}</td>

              <td>
                <strong class="stock-value">
                  {{ producto.stockBase }}
                  <small>{{ producto.unidadBase }}</small>
                </strong>
              </td>

              <td>{{ producto.stockMinimo }}</td>

              <td>
                <div class="status-stack">
                  <span
                    class="stock-status"
                    :class="estadoStock(producto).clase"
                  >
                    {{ estadoStock(producto).nombre }}
                  </span>

                  <span
                    v-if="!producto.activo"
                    class="inactive-label"
                  >
                    Producto inactivo
                  </span>
                </div>
              </td>

              <td>
                {{ monedaMicro(producto.costoPromedioMicro) }}
              </td>

              <td>
                <div class="table-actions">
                  <button
                    type="button"
                    @click="seleccionarProducto(producto.id)"
                  >
                    <History :size="15" />
                    Historial
                  </button>

                  <button
                    type="button"
                    class="adjust-button"
                    :disabled="!producto.activo"
                    @click="abrirAjuste(producto)"
                  >
                    <SlidersHorizontal :size="15" />
                    Ajustar
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="!cargando && !productosFiltrados.length">
              <td colspan="7" class="empty">
                No se encontraron productos.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel history-panel">
      <div class="panel-heading">
        <div>
          <p class="eyebrow">TRAZABILIDAD</p>
          <h2>Historial de movimientos</h2>
          <p>{{ productoSeleccionadoNombre }}</p>
        </div>

        <button
          v-if="productoSeleccionado !== null"
          type="button"
          class="secondary-btn"
          @click="seleccionarProducto(null)"
        >
          Ver todos
        </button>
      </div>

      <div class="table-scroll">
        <table class="movements-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Producto</th>
              <th>Operación</th>
              <th>Movimiento</th>
              <th>Existencias</th>
              <th>Usuario / autorizador</th>
              <th>Motivo</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="movimiento in movimientos"
              :key="movimiento.id"
            >
              <td>
                {{ fechaMovimiento(movimiento.fecha) }}
              </td>

              <td>
                <strong>{{ movimiento.nombreProducto }}</strong>
                <small>{{ movimiento.codigoProducto }}</small>
              </td>

              <td>
                {{ nombreTipoMovimiento(movimiento.tipo) }}
              </td>

              <td>
                <span
                  class="movement-amount"
                  :class="{
                    positive: movimiento.cantidadDelta > 0,
                    negative: movimiento.cantidadDelta < 0
                  }"
                >
                  <ArrowDownToLine
                    v-if="movimiento.cantidadDelta > 0"
                    :size="15"
                  />

                  <ArrowUpFromLine
                    v-else
                    :size="15"
                  />

                  {{ movimiento.cantidadDelta > 0 ? '+' : '' }}
                  {{ movimiento.cantidadDelta }}
                </span>
              </td>

              <td>
                {{ movimiento.stockAnterior }}
                →
                {{ movimiento.stockNuevo }}
              </td>

              <td>
                <strong>{{ movimiento.nombreUsuario }}</strong>
                <small v-if="movimiento.nombreAutorizador">
                  Autorizó: {{ movimiento.nombreAutorizador }}
                </small>
              </td>

              <td class="reason">
                {{ movimiento.motivo || '—' }}
              </td>
            </tr>

            <tr v-if="!cargando && !movimientos.length">
              <td colspan="7" class="empty">
                No hay movimientos registrados.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="history-note">
        Se muestran hasta los 500 movimientos más recientes,
        ordenados del más nuevo al más antiguo.
      </p>
    </section>

    <AjustarInventarioDialog
      v-if="productoAjuste"
      :producto="productoAjuste"
      @cerrar="productoAjuste = null"
      @completado="ajusteCompletado"
    />
  </div>
</template>

<style scoped lang="scss">
.inventory-page {
  width: 100%;
  min-width: 0;
  color: #20334d;
  font-family: Inter, system-ui, sans-serif;

  * { box-sizing: border-box; }
  button, input, select { font: inherit; }
}

.page-heading,
.panel-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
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

.secondary-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 43px;
  padding: 0 15px;
  border: 1px solid #dce5f0;
  border-radius: 9px;
  background: #fff;
  color: #526781;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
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
  background: #fff;

  svg { color: #3574b7; }

  span {
    color: #728198;
    font-size: 12px;
  }

  strong { font-size: 27px; }
}

.panel {
  min-width: 0;
  margin-bottom: 23px;
  padding: 23px;
  border: 1px solid #e5ebf3;
  border-radius: 13px;
  background: #fff;
}

.panel-heading {
  margin-bottom: 21px;

  h2 {
    margin: 0 0 6px;
    font-size: 17px;
  }

  p {
    margin: 0;
    color: #8190a4;
    font-size: 12px;
  }
}

.count {
  padding: 8px 12px;
  border-radius: 8px;
  background: #eef4fb;
  color: #366da5;
  font-size: 11px;
  font-weight: 700;
}

.filters {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) 170px 190px;
  gap: 12px;
  margin-bottom: 20px;

  select {
    height: 44px;
    padding: 0 12px;
    border: 1px solid #dce5ef;
    border-radius: 9px;
    background: #fff;
    color: #30445e;
    font-size: 12px;
  }
}

.search-field {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 0 12px;
  border: 1px solid #dce5ef;
  border-radius: 9px;
  color: #8294aa;

  input {
    flex: 1;
    width: 100%;
    min-width: 0;
    height: 43px;
    border: 0;
    outline: none;
    background: transparent;
    font-size: 12px;
  }
}

.table-scroll {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 970px;
  border-collapse: collapse;
  text-align: left;
}

.movements-table {
  min-width: 1050px;
}

th, td {
  padding: 15px 12px;
  border-bottom: 1px solid #edf1f6;
  font-size: 12px;
}

th {
  background: #f8fafd;
  color: #78879a;
  font-size: 11px;
  font-weight: 700;
}

td {
  color: #40536c;
  vertical-align: middle;

  strong, small { display: block; }

  small {
    margin-top: 5px;
    color: #8b9aaa;
    font-size: 11px;
  }
}

tr.selected td { background: #f5f9ff; }

.stock-value {
  font-size: 16px;

  small {
    display: inline;
    font-size: 10px;
    font-weight: 500;
  }
}

.status-stack {
  display: grid;
  justify-items: start;
  gap: 5px;
}

.stock-status {
  display: inline-flex;
  padding: 6px 9px;
  border-radius: 7px;
  font-size: 10px;
  font-weight: 700;

  &.disponible {
    background: #e5f5eb;
    color: #26784d;
  }

  &.bajo {
    background: #fff3df;
    color: #a7722c;
  }

  &.agotado {
    background: #ffeded;
    color: #b14c48;
  }
}

.inactive-label {
  color: #8997a8;
  font-size: 10px;
}

.table-actions {
  display: flex;
  gap: 7px;
}

.table-actions button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border: 1px solid #dce7f2;
  border-radius: 8px;
  background: white;
  color: #346ba7;
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
  cursor: pointer;

  &.adjust-button {
    border-color: #d5e5f5;
    background: #f3f8fe;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.movement-amount {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-weight: 800;

  &.positive { color: #267a4d; }
  &.negative { color: #b55649; }
}

.reason {
  min-width: 160px;
  max-width: 260px;
  overflow-wrap: anywhere;
}

.empty {
  padding: 40px;
  text-align: center;
  color: #8796a8;
}

.history-panel { margin-bottom: 0; }

.history-note {
  margin: 17px 0 0;
  color: #8997aa;
  font-size: 11px;
}

.success-message,
.error-message {
  padding: 13px 15px;
  margin: 0 0 18px;
  border-radius: 9px;
  font-size: 12px;
}

.success-message {
  background: #e8f7ed;
  color: #26754c;
}

.error-message {
  background: #fff0f0;
  color: #aa3f3c;
}
</style>
