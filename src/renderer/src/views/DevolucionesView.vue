<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  Search,
  RefreshCw,
  PackageCheck,
  PackageX,
  RotateCcw,
  ShieldCheck,
  X,
  CheckCircle2
} from 'lucide-vue-next'

import type {
  VentaParaDevolucion,
  ResultadoDevolucion,
  LineaDevolucionInput
} from '../types/devoluciones'

interface LineaFormulario {
  ventaDetalleId: number
  descripcion: string
  disponibles: number
  precioCentavos: number
  cantidad: number
  reingresaInventario: boolean
}

const ventas = ref<VentaParaDevolucion[]>([])
const seleccionada = ref<VentaParaDevolucion | null>(null)
const lineas = ref<LineaFormulario[]>([])

const busqueda = ref('')
const motivo = ref('')
const adminUsername = ref('')
const adminPassword = ref('')
const externoConfirmado = ref(false)

const cargando = ref(false)
const guardando = ref(false)
const error = ref('')
const aviso = ref('')
const resultado = ref<ResultadoDevolucion | null>(null)

const filtradas = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()
  if (!texto) return ventas.value

  return ventas.value.filter((venta) =>
    venta.folio.toLowerCase().includes(texto) ||
    venta.vendedor.toLowerCase().includes(texto)
  )
})

const seleccionadas = computed(() =>
  lineas.value.filter((linea) => linea.cantidad > 0)
)

const totalCentavos = computed(() =>
  seleccionadas.value.reduce(
    (total, linea) =>
      total + linea.precioCentavos * linea.cantidad,
    0
  )
)

const formularioValido = computed(() =>
  Boolean(seleccionada.value) &&
  seleccionadas.value.length > 0 &&
  seleccionadas.value.every((linea) =>
    Number.isSafeInteger(linea.cantidad) &&
    linea.cantidad <= linea.disponibles
  ) &&
  totalCentavos.value > 0 &&
  Number.isSafeInteger(totalCentavos.value) &&
  motivo.value.trim().length >= 10 &&
  adminUsername.value.trim().length > 0 &&
  adminPassword.value.length > 0 &&
  (
    seleccionada.value?.metodo === 'EFECTIVO' ||
    externoConfirmado.value
  ) &&
  !guardando.value
)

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
    ventas.value =
      await window.posAPI.listarVentasParaDevolucion()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible cargar las ventas.'
  } finally {
    cargando.value = false
  }
}

function seleccionar(venta: VentaParaDevolucion): void {
  seleccionada.value = venta
  lineas.value = venta.detalles.map((detalle) => ({
    ventaDetalleId: detalle.ventaDetalleId,
    descripcion: detalle.descripcion,
    disponibles: detalle.cantidadDisponible,
    precioCentavos: detalle.precioUnitarioCentavos,
    cantidad: 0,
    reingresaInventario: true
  }))

  motivo.value = ''
  adminUsername.value = ''
  adminPassword.value = ''
  externoConfirmado.value = false
  error.value = ''
}

function cerrarFormulario(): void {
  if (guardando.value) return

  seleccionada.value = null
  lineas.value = []
  motivo.value = ''
  adminUsername.value = ''
  adminPassword.value = ''
  externoConfirmado.value = false
  error.value = ''
}

async function registrar(): Promise<void> {
  if (!formularioValido.value || !seleccionada.value) return

  guardando.value = true
  error.value = ''

  try {
    const detalles: LineaDevolucionInput[] =
      seleccionadas.value.map((linea) => ({
        ventaDetalleId: linea.ventaDetalleId,
        cantidad: linea.cantidad,
        reingresaInventario: linea.reingresaInventario
      }))

    const respuesta = await window.posAPI.registrarDevolucion({
      ventaId: seleccionada.value.id,
      motivo: motivo.value.trim(),
      detalles,
      reembolsoExternoConfirmado: externoConfirmado.value,
      autorizador: {
        username: adminUsername.value.trim(),
        password: adminPassword.value
      }
    })

    resultado.value = respuesta
    aviso.value = `Devolución #${respuesta.devolucionId} registrada.`

    guardando.value = false
    cerrarFormulario()
    await cargar()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible registrar la devolución.'
  } finally {
    guardando.value = false
  }
}

onMounted(cargar)
</script>

<template>
  <div class="devoluciones">
    <header class="encabezado">
      <div>
        <p class="eyebrow">OPERACIONES CONTROLADAS</p>
        <h1>Devoluciones</h1>
        <p>
          Registra devoluciones parciales, reembolsos
          y el estado de la mercancía recibida.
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

    <p v-if="aviso" class="mensaje exito">{{ aviso }}</p>
    <p v-if="error && !seleccionada" class="mensaje error">
      {{ error }}
    </p>

    <section class="panel">
      <div class="panel-header">
        <div>
          <h2>Buscar venta</h2>
          <p>Ventas con productos pendientes de devolución.</p>
        </div>

        <div class="busqueda">
          <Search :size="17" />
          <input
            v-model="busqueda"
            type="search"
            placeholder="Buscar folio o vendedor"
          />
        </div>
      </div>

      <div class="tabla-scroll">
        <table>
          <thead>
            <tr>
              <th>Folio</th>
              <th>Fecha</th>
              <th>Vendedor</th>
              <th>Método</th>
              <th>Vendido</th>
              <th>Devuelto</th>
              <th></th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="venta in filtradas" :key="venta.id">
              <td class="folio">{{ venta.folio }}</td>
              <td>{{ fecha(venta.fecha) }}</td>
              <td>{{ venta.vendedor }}</td>
              <td>{{ venta.metodo }}</td>
              <td>{{ moneda(venta.totalCentavos) }}</td>
              <td>{{ moneda(venta.devueltoCentavos) }}</td>
              <td>
                <button
                  class="accion"
                  type="button"
                  @click="seleccionar(venta)"
                >
                  <RotateCcw :size="15" />
                  Devolver
                </button>
              </td>
            </tr>

            <tr v-if="!cargando && !filtradas.length">
              <td colspan="7" class="vacio">
                No hay ventas disponibles.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div
      v-if="seleccionada"
      class="overlay"
      @click.self="cerrarFormulario"
    >
      <section class="dialogo" role="dialog" aria-modal="true">
        <header class="dialogo-header">
          <div>
            <p class="eyebrow">DEVOLUCIÓN DE VENTA</p>
            <h2>{{ seleccionada.folio }}</h2>
          </div>

          <button
            type="button"
            class="cerrar"
            :disabled="guardando"
            aria-label="Cerrar"
            @click="cerrarFormulario"
          >
            <X :size="19" />
          </button>
        </header>

        <form @submit.prevent="registrar">
          <h3>Artículos a devolver</h3>

          <div
            v-for="linea in lineas"
            :key="linea.ventaDetalleId"
            class="articulo"
          >
            <div class="articulo-datos">
              <strong>{{ linea.descripcion }}</strong>
              <small>
                Disponibles: {{ linea.disponibles }}
                · {{ moneda(linea.precioCentavos) }} c/u
              </small>
            </div>

            <label>
              Cantidad
              <input
                v-model.number="linea.cantidad"
                type="number"
                min="0"
                :max="linea.disponibles"
                step="1"
              />
            </label>

            <label class="reingreso">
              <input
                v-model="linea.reingresaInventario"
                type="checkbox"
                :disabled="linea.cantidad === 0"
              />
              <span>
                <PackageCheck
                  v-if="linea.reingresaInventario"
                  :size="16"
                />
                <PackageX v-else :size="16" />
                {{
                  linea.reingresaInventario
                    ? 'Regresa al inventario'
                    : 'Dañado / no reingresa'
                }}
              </span>
            </label>
          </div>

          <label>
            Motivo de devolución
            <textarea
              v-model="motivo"
              rows="3"
              maxlength="500"
              minlength="10"
              required
            />
          </label>

          <div class="total">
            <span>
              Reembolso por {{ seleccionada.metodo }}
            </span>
            <strong>{{ moneda(totalCentavos) }}</strong>
          </div>

          <label
            v-if="seleccionada.metodo !== 'EFECTIVO'"
            class="confirmacion"
          >
            <input
              v-model="externoConfirmado"
              type="checkbox"
              required
            />
            Confirmo que el reembolso externo
            ya fue realizado y verificado.
          </label>

          <div class="autorizacion">
            <h3>
              <ShieldCheck :size="18" />
              Autorización de Administrador
            </h3>

            <label>
              Usuario Administrador
              <input
                v-model="adminUsername"
                type="text"
                autocomplete="off"
                required
              />
            </label>

            <label>
              Contraseña Administrador
              <input
                v-model="adminPassword"
                type="password"
                autocomplete="off"
                required
              />
            </label>
          </div>

          <p v-if="error" class="mensaje error" role="alert">
            {{ error }}
          </p>

          <footer class="acciones">
            <button
              type="button"
              class="secundario"
              :disabled="guardando"
              @click="cerrarFormulario"
            >
              Volver
            </button>

            <button
              type="submit"
              class="principal"
              :disabled="!formularioValido"
            >
              {{
                guardando
                  ? 'Registrando...'
                  : 'Confirmar devolución'
              }}
            </button>
          </footer>
        </form>
      </section>
    </div>

    <div v-if="resultado" class="overlay">
      <section class="dialogo resultado">
        <CheckCircle2 :size="42" />

        <h2>Devolución registrada</h2>
        <p>Venta: {{ resultado.folioVenta }}</p>
        <p>
          Método: {{ resultado.metodo }}
        </p>

        <strong>
          {{ moneda(resultado.importeCentavos) }}
        </strong>

        <button
          type="button"
          class="principal"
          @click="resultado = null"
        >
          Entendido
        </button>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.devoluciones {
  display: grid;
  gap: 20px;
  min-width: 0;
  color: #253b54;
  font-family: Inter, system-ui, sans-serif;

  * { box-sizing: border-box; }
  button, input, textarea { font: inherit; }
}

.encabezado,
.panel-header,
.dialogo-header,
.acciones {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.encabezado h1 {
  margin: 4px 0 8px;
  font-size: 27px;
}

.encabezado p,
.panel-header p {
  margin: 0;
  color: #8192a7;
  font-size: 12px;
}

.eyebrow {
  margin: 0 0 7px !important;
  color: #3979b9 !important;
  font-size: 10px !important;
  letter-spacing: 1px;
  font-weight: 800;
}

.panel {
  padding: 22px;
  border: 1px solid #e1e9f3;
  border-radius: 12px;
  background: white;
}

.panel-header {
  margin-bottom: 18px;

  h2 {
    margin: 0 0 5px;
    font-size: 16px;
  }
}

.busqueda {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 12px;
  min-height: 42px;
  border: 1px solid #dbe5ef;
  border-radius: 9px;
  color: #8397aa;

  input {
    border: none;
    outline: none;
    background: transparent;
    font-size: 12px;
  }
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

th, td {
  padding: 13px 11px;
  border-bottom: 1px solid #edf1f6;
  font-size: 12px;
}

th {
  background: #f7f9fc;
  color: #7f8fa2;
}

.folio {
  color: #286aab;
  font-weight: 750;
}

.vacio {
  padding: 30px;
  color: #8193a5;
  text-align: center;
}

.secundario,
.principal,
.accion {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 13px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
}

.secundario {
  border: 1px solid #dbe5ef;
  background: white;
  color: #56718b;
}

.principal {
  border: 0;
  background: #2866a5;
  color: white;
}

.accion {
  border: 1px solid #cde0f2;
  background: #f0f7fe;
  color: #276ca9;
}

button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 1900;
  display: grid;
  place-items: center;
  padding: 22px;
  background: rgba(11, 26, 46, .68);
  backdrop-filter: blur(5px);
}

.dialogo {
  width: min(100%, 610px);
  max-height: calc(100vh - 44px);
  overflow-y: auto;
  padding: 27px;
  border-radius: 16px;
  background: white;
  box-shadow: 0 28px 80px rgba(7, 19, 38, .25);

  h2 { margin: 0; font-size: 21px; }
  h3 { margin: 0; font-size: 13px; }

  form {
    display: grid;
    gap: 18px;
    margin-top: 22px;
  }

  label {
    display: grid;
    gap: 7px;
    color: #486079;
    font-size: 12px;
    font-weight: 650;
  }

  input:not([type='checkbox']),
  textarea {
    width: 100%;
    min-height: 40px;
    padding: 9px 11px;
    border: 1px solid #dce5ef;
    border-radius: 8px;
    background: white;
    color: #263c54;
    outline: 0;
  }
}

.cerrar {
  border: 0;
  background: #f0f4f8;
  padding: 8px;
  border-radius: 8px;
  cursor: pointer;
}

.articulo {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 100px;
  gap: 14px;
  padding: 15px;
  border: 1px solid #e3eaf3;
  border-radius: 10px;
  background: #fbfcff;
}

.articulo-datos {
  display: grid;
  gap: 7px;
  align-content: center;

  strong { font-size: 12px; }

  small {
    color: #8192a6;
    font-size: 11px;
  }
}

.reingreso {
  grid-column: 1 / -1;
  display: flex !important;
  align-items: center;
  gap: 10px !important;
}

.reingreso span,
.confirmacion {
  display: flex;
  align-items: center;
  gap: 8px;
}

.total {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  padding: 17px;
  border-radius: 10px;
  background: #edf5fd;

  span {
    color: #67839f;
    font-size: 12px;
  }

  strong {
    color: #275f9b;
    font-size: 23px;
  }
}

.autorizacion {
  display: grid;
  gap: 15px;
  padding: 17px;
  border: 1px solid #e2e9f3;
  border-radius: 10px;
  background: #f8fbff;

  h3 {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #2e6eaa;
  }
}

.acciones {
  justify-content: flex-end;
}

.mensaje {
  padding: 12px 14px;
  border-radius: 9px;
  font-size: 12px;
}

.error {
  background: #fff0f0;
  color: #a94444;
}

.exito {
  background: #ebf8ef;
  color: #247a4a;
}

.resultado {
  display: grid;
  justify-items: center;
  gap: 12px;
  text-align: center;

  svg { color: #328b56; }
  p { margin: 0; color: #8293a6; font-size: 12px; }
  > strong { font-size: 25px; color: #2867a5; }
  .principal { width: 100%; margin-top: 16px; }
}
</style>
