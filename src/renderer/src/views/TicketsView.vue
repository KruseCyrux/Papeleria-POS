<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  ReceiptText,
  Search,
  RefreshCw,
  Eye,
  X
} from 'lucide-vue-next'

import TicketComprobante from '../components/TicketComprobante.vue'

import type {
  TicketVenta,
  VentaParaTicket
} from '../types/tickets'

const ventas = ref<VentaParaTicket[]>([])
const ticket = ref<TicketVenta | null>(null)

const busqueda = ref('')
const cargando = ref(false)
const abriendo = ref(false)
const error = ref('')

const filtradas = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()

  if (!texto) return ventas.value

  return ventas.value.filter(venta =>
    venta.folio.toLowerCase().includes(texto)
  )
})

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function fecha(valor: string): string {
  const date = new Date(valor)

  return Number.isNaN(date.getTime())
    ? valor
    : new Intl.DateTimeFormat('es-MX', {
        dateStyle: 'medium',
        timeStyle: 'short'
      }).format(date)
}

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    ventas.value = await window.posAPI.listarVentasParaTicket()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudieron consultar las ventas.'
  } finally {
    cargando.value = false
  }
}

async function abrir(ventaId: number): Promise<void> {
  if (abriendo.value) return

  abriendo.value = true
  error.value = ''

  try {
    ticket.value = await window.posAPI.obtenerTicketVenta(
      ventaId
    )
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo consultar el comprobante.'
  } finally {
    abriendo.value = false
  }
}

function cerrar(): void {
  ticket.value = null
}

onMounted(cargar)
</script>

<template>
  <div class="tickets">
    <header class="encabezado">
      <div>
        <p class="eyebrow">COMPROBANTES</p>
        <h1>Tickets de venta</h1>
        <p>
          Consulta comprobantes de las ventas recientes.
        </p>
      </div>

      <button
        type="button"
        class="secundario"
        :disabled="cargando"
        @click="cargar"
      >
        <RefreshCw :size="16" />
        Actualizar
      </button>
    </header>

    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>Historial de tickets</h2>
          <p>
            Se muestran las últimas 100 ventas disponibles.
          </p>
        </div>

        <div class="buscador">
          <Search :size="17" />
          <input
            v-model="busqueda"
            type="search"
            placeholder="Buscar folio"
          />
        </div>
      </div>

      <p v-if="error" class="error" role="alert">
        {{ error }}
      </p>

      <div class="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th>Folio</th>
              <th>Fecha</th>
              <th>Método</th>
              <th>Estado</th>
              <th>Total original</th>
              <th>Comprobante</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="venta in filtradas"
              :key="venta.id"
            >
              <td class="folio">{{ venta.folio }}</td>
              <td>{{ fecha(venta.fecha) }}</td>
              <td>{{ venta.metodo }}</td>
              <td>
                <span
                  class="estado"
                  :class="{
                    cancelada:
                      venta.estado === 'CANCELADA'
                  }"
                >
                  {{ venta.estado }}
                </span>
              </td>
              <td class="total">
                {{ moneda(venta.totalCentavos) }}
              </td>
              <td>
                <button
                  type="button"
                  class="ver"
                  :disabled="abriendo"
                  @click="abrir(venta.id)"
                >
                  <Eye :size="15" />
                  Ver ticket
                </button>
              </td>
            </tr>

            <tr v-if="!cargando && !filtradas.length">
              <td colspan="6" class="vacio">
                <ReceiptText :size="27" />
                <span>No hay ventas para mostrar.</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div
      v-if="ticket"
      class="overlay"
      @click.self="cerrar"
    >
      <div
        class="dialogo"
        role="dialog"
        aria-modal="true"
        aria-label="Comprobante de venta"
      >
        <TicketComprobante
          :ticket="ticket"
          @cerrar="cerrar"
        />
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.tickets {
  display: grid;
  gap: 20px;
  min-width: 0;
  color: var(--pos-text);
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }
}

.encabezado,
.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.encabezado h1 {
  margin: 5px 0 8px;
  font-size: 27px;
}

.encabezado p,
.panel-header p {
  margin: 0;
  color: var(--pos-text-muted);
  font-size: 12px;
}

.eyebrow {
  color: var(--pos-primary) !important;
  font-size: 10px !important;
  font-weight: 800;
  letter-spacing: 1px;
}

.panel {
  padding: 22px;
  border: 1px solid var(--pos-border);
  border-radius: 13px;
  background: var(--pos-surface);
}

.panel-header {
  margin-bottom: 20px;
}

.panel-header h2 {
  margin: 0 0 6px;
  font-size: 17px;
}

.buscador {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 42px;
  padding: 0 12px;
  border: 1px solid var(--pos-border);
  border-radius: 9px;
  color: var(--pos-text-muted);
}

.buscador input {
  min-width: 160px;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--pos-text);
  font-size: 12px;
}

.tabla-scroll {
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 720px;
  border-collapse: collapse;
  text-align: left;
}

th,
td {
  padding: 14px 12px;
  border-bottom: 1px solid var(--pos-border);
  font-size: 12px;
}

th {
  color: var(--pos-text-muted);
  background: var(--pos-background);
}

.folio {
  color: var(--pos-primary);
  font-weight: 800;
}

.total {
  font-weight: 800;
}

.estado {
  display: inline-block;
  padding: 6px 9px;
  border-radius: 7px;
  background: #e8f6ee;
  color: #27794b;
  font-size: 10px;
  font-weight: 800;
}

.estado.cancelada {
  background: #fff0f0;
  color: #a64343;
}

.secundario,
.ver {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 39px;
  padding: 0 13px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
}

.secundario {
  border: 1px solid var(--pos-border);
  background: var(--pos-surface);
  color: var(--pos-text);
}

.ver {
  border: 1px solid var(--pos-primary-border);
  background: var(--pos-primary-soft);
  color: var(--pos-primary);
}

button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.vacio {
  padding: 32px;
  text-align: center;
  color: var(--pos-text-muted);

  svg {
    display: block;
    margin: 0 auto 10px;
  }
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 2100;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(9, 23, 41, .7);
  backdrop-filter: blur(5px);
}

.dialogo {
  width: min(100%, 480px);
  max-height: calc(100vh - 40px);
  overflow-y: auto;
  padding: 25px;
  border-radius: 15px;
  background: var(--pos-surface);
  box-shadow: 0 25px 75px rgba(0, 0, 0, .25);
}

.error {
  padding: 12px;
  border-radius: 8px;
  background: #fff0f0;
  color: #a74444;
  font-size: 12px;
}

@media (max-width: 680px) {
  .encabezado,
  .panel-header {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
