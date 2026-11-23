<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  Search,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
  AlertTriangle,
  CheckCircle2
} from 'lucide-vue-next'

import type {
  VentaCancelable,
  ResultadoCancelacion
} from '../types/cancelaciones'

const ventas = ref<VentaCancelable[]>([])
const busqueda = ref('')
const cargando = ref(false)
const procesando = ref(false)
const error = ref('')
const aviso = ref('')

const seleccionada = ref<VentaCancelable | null>(null)
const motivo = ref('')
const articulosDevueltos = ref(false)
const adminUsername = ref('')
const adminPassword = ref('')

const resultado = ref<ResultadoCancelacion | null>(null)

const filtradas = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()

  if (!texto) return ventas.value

  return ventas.value.filter(venta =>
    venta.folio.toLowerCase().includes(texto) ||
    venta.vendedor.toLowerCase().includes(texto)
  )
})

const formularioValido = computed(() =>
  Boolean(seleccionada.value) &&
  motivo.value.trim().length >= 10 &&
  articulosDevueltos.value &&
  adminUsername.value.trim().length > 0 &&
  adminPassword.value.length > 0 &&
  !procesando.value
)

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function fecha(valor: string): string {
  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(valor))
}

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    ventas.value =
      await window.posAPI.listarVentasCancelables()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudieron consultar las ventas.'
  } finally {
    cargando.value = false
  }
}

function seleccionar(venta: VentaCancelable): void {
  seleccionada.value = venta
  motivo.value = ''
  articulosDevueltos.value = false
  adminUsername.value = ''
  adminPassword.value = ''
  error.value = ''
}

function cerrar(): void {
  if (procesando.value) return

  seleccionada.value = null
  adminPassword.value = ''
  motivo.value = ''
}

async function cancelar(): Promise<void> {
  if (!formularioValido.value || !seleccionada.value) {
    return
  }

  procesando.value = true
  error.value = ''

  try {
    const respuesta =
      await window.posAPI.cancelarVenta({
        ventaId: seleccionada.value.id,
        motivo: motivo.value.trim(),
        articulosDevueltos: true,
        autorizador: {
          username: adminUsername.value.trim(),
          password: adminPassword.value
        }
      })

    resultado.value = respuesta
    aviso.value = `Venta ${respuesta.folio} cancelada.`

    cerrarFormulario()
    await cargar()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible cancelar la venta.'
  } finally {
    procesando.value = false
  }
}

function cerrarFormulario(): void {
  seleccionada.value = null
  motivo.value = ''
  articulosDevueltos.value = false
  adminUsername.value = ''
  adminPassword.value = ''
}

onMounted(cargar)
</script>

<template>
  <div class="cancelaciones">
    <header class="encabezado">
      <div>
        <p class="eyebrow">OPERACIONES CONTROLADAS</p>
        <h1>Cancelación de ventas</h1>
        <p>
          Consulta las ventas elegibles y registra
          cancelaciones con autorización administrativa.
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

    <div class="aviso-alcance">
      <AlertTriangle :size="19" />
      <p>
        Solo se muestran ventas en efectivo de la jornada
        abierta, sin devoluciones previas y sin servicios.
        La cancelación requiere recibir todos los artículos.
      </p>
    </div>

    <p v-if="aviso" class="exito" role="status">
      {{ aviso }}
    </p>

    <p
      v-if="error && !seleccionada"
      class="error"
      role="alert"
    >
      {{ error }}
    </p>

    <section class="panel">
      <div class="panel-cabecera">
        <div>
          <h2>Ventas disponibles</h2>
          <p>{{ filtradas.length }} venta(s)</p>
        </div>

        <div class="buscador">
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
              <th>Total</th>
              <th>Acción</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="venta in filtradas" :key="venta.id">
              <td class="folio">{{ venta.folio }}</td>
              <td>{{ fecha(venta.fecha) }}</td>
              <td>{{ venta.vendedor }}</td>
              <td class="importe">
                {{ moneda(venta.totalCentavos) }}
              </td>
              <td>
                <button
                  type="button"
                  class="accion-cancelar"
                  @click="seleccionar(venta)"
                >
                  <RotateCcw :size="15" />
                  Cancelar venta
                </button>
              </td>
            </tr>

            <tr v-if="!cargando && !filtradas.length">
              <td colspan="5" class="vacio">
                No hay ventas elegibles para cancelar.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div
      v-if="seleccionada"
      class="overlay"
      @click.self="cerrar"
    >
      <section
        class="dialogo"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancelacion-titulo"
      >
        <header class="dialogo-cabecera">
          <div>
            <p class="eyebrow">AUTORIZACIÓN OBLIGATORIA</p>
            <h2 id="cancelacion-titulo">
              Cancelar {{ seleccionada.folio }}
            </h2>
          </div>

          <button
            class="cerrar"
            type="button"
            aria-label="Cerrar"
            :disabled="procesando"
            @click="cerrar"
          >
            <X :size="19" />
          </button>
        </header>

        <div class="reembolso">
          <span>Reembolso en efectivo</span>
          <strong>
            {{ moneda(seleccionada.totalCentavos) }}
          </strong>
        </div>

        <form @submit.prevent="cancelar">
          <label>
            Motivo de cancelación
            <textarea
              v-model="motivo"
              rows="3"
              minlength="10"
              maxlength="500"
              placeholder="Explica por qué se cancela la venta"
              required
            />
          </label>

          <label class="confirmacion">
            <input
              v-model="articulosDevueltos"
              type="checkbox"
              required
            />
            <span>
              Confirmo que recibí todos los artículos
              físicos y que pueden regresar al inventario.
            </span>
          </label>

          <div class="autorizacion">
            <div class="autorizacion-titulo">
              <ShieldCheck :size="18" />
              Autorización de Administrador
            </div>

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
              Contraseña del Administrador
              <input
                v-model="adminPassword"
                type="password"
                autocomplete="off"
                required
              />
            </label>
          </div>

          <p v-if="error" class="error" role="alert">
            {{ error }}
          </p>

          <div class="acciones">
            <button
              type="button"
              class="secundario"
              :disabled="procesando"
              @click="cerrar"
            >
              Volver
            </button>

            <button
              type="submit"
              class="peligro"
              :disabled="!formularioValido"
            >
              {{
                procesando
                  ? 'Registrando...'
                  : 'Confirmar cancelación'
              }}
            </button>
          </div>
        </form>
      </section>
    </div>

    <div v-if="resultado" class="overlay">
      <section class="dialogo resultado">
        <CheckCircle2 :size="44" />
        <h2>Venta cancelada</h2>
        <p>Folio: {{ resultado.folio }}</p>
        <strong>
          Reembolso:
          {{ moneda(resultado.reembolsoCentavos) }}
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
.cancelaciones {
  display: grid;
  gap: 20px;
  min-width: 0;
  color: #233954;
  font-family: Inter, system-ui, sans-serif;

  * { box-sizing: border-box; }
  button, input, textarea { font: inherit; }
}

.encabezado,
.panel-cabecera,
.dialogo-cabecera,
.acciones {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.encabezado h1 {
  margin: 4px 0 9px;
  font-size: 27px;
}

.encabezado p,
.panel-cabecera p {
  margin: 0;
  color: #8393a7;
  font-size: 12px;
}

.eyebrow {
  margin: 0 0 8px !important;
  color: #3974b1 !important;
  font-size: 10px !important;
  font-weight: 800;
  letter-spacing: 1px;
}

.aviso-alcance {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  border: 1px solid #ead9ba;
  border-radius: 11px;
  background: #fff9ee;
  color: #8b672d;

  svg { flex-shrink: 0; }
  p { margin: 0; font-size: 12px; line-height: 1.7; }
}

.panel {
  padding: 22px;
  border: 1px solid #e1e9f3;
  border-radius: 13px;
  background: white;
}

.panel-cabecera {
  margin-bottom: 18px;

  h2 { margin: 0 0 5px; font-size: 17px; }
}

.buscador {
  display: flex;
  align-items: center;
  gap: 9px;
  min-height: 43px;
  padding: 0 12px;
  border: 1px solid #dce6f0;
  border-radius: 9px;
  color: #8095aa;

  input {
    border: 0;
    outline: 0;
    background: transparent;
    color: #263c54;
    font-size: 12px;
  }
}

.tabla-scroll { overflow-x: auto; }

table {
  width: 100%;
  min-width: 660px;
  border-collapse: collapse;
  text-align: left;
}

th, td {
  padding: 14px 12px;
  border-bottom: 1px solid #edf1f6;
  font-size: 12px;
}

th {
  background: #f7f9fc;
  color: #7e8da0;
}

.folio { color: #2c6aab; font-weight: 750; }
.importe { font-weight: 750; }
.vacio { padding: 30px; text-align: center; color: #8191a5; }

.secundario,
.principal,
.peligro,
.accion-cancelar {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
}

.secundario {
  border: 1px solid #dce5ef;
  background: white;
  color: #53718f;
}

.principal {
  border: 0;
  background: #2865a4;
  color: white;
}

.peligro {
  border: 0;
  background: #ab4545;
  color: white;
}

.accion-cancelar {
  min-height: 35px;
  border: 1px solid #f0d8d8;
  background: #fff6f6;
  color: #a44646;
}

button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 1800;
  display: grid;
  place-items: center;
  padding: 22px;
  background: rgba(10, 23, 43, .68);
  backdrop-filter: blur(5px);
}

.dialogo {
  width: min(100%, 520px);
  max-height: calc(100vh - 44px);
  overflow-y: auto;
  padding: 28px;
  border-radius: 16px;
  background: white;
  box-shadow: 0 25px 70px rgba(0, 0, 0, .25);

  h2 { margin: 0; font-size: 20px; }

  form {
    display: grid;
    gap: 18px;
  }

  label {
    display: grid;
    gap: 7px;
    color: #485f78;
    font-size: 12px;
    font-weight: 700;
  }

  input:not([type='checkbox']),
  textarea {
    width: 100%;
    padding: 11px 12px;
    border: 1px solid #dbe5f0;
    border-radius: 8px;
    background: #fff;
    outline: none;
    color: #243b55;
  }
}

.cerrar {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 8px;
  background: #f1f4f8;
  cursor: pointer;
}

.reembolso {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin: 24px 0;
  padding: 17px;
  border-radius: 10px;
  background: #fff3f3;

  span { font-size: 12px; color: #8a6464; }
  strong { color: #a34343; font-size: 20px; }
}

.confirmacion {
  display: flex !important;
  align-items: flex-start;
  gap: 10px !important;
  line-height: 1.6;
  cursor: pointer;

  input {
    margin-top: 3px;
    accent-color: #2d6aab;
  }
}

.autorizacion {
  display: grid;
  gap: 14px;
  padding: 17px;
  border: 1px solid #e2ebf5;
  border-radius: 10px;
  background: #f8fbff;
}

.autorizacion-titulo {
  display: flex;
  align-items: center;
  gap: 9px;
  color: #3271ad;
  font-size: 12px;
  font-weight: 800;
}

.error,
.exito {
  padding: 12px 14px;
  border-radius: 9px;
  font-size: 12px;
}

.error { background: #fff0f0; color: #a54040; }
.exito { background: #eaf8ef; color: #25754b; }

.resultado {
  display: grid;
  justify-items: center;
  gap: 14px;
  text-align: center;

  svg { color: #2d9359; }
  p { margin: 0; color: #8190a3; font-size: 12px; }
  > strong { font-size: 18px; }
  .principal { width: 100%; margin-top: 14px; }
}
</style>
