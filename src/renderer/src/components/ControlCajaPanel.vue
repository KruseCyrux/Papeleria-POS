<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CalendarDays,
  History,
  Plus,
  RefreshCw,
  X
} from 'lucide-vue-next'
import type {
  JornadaCaja,
  MovimientoCaja,
  PeriodoCaja,
  ReporteCaja,
  TipoMovimientoManual
} from '../types/caja-control'

const props = defineProps<{
  puedeAdministrar: boolean
  cajaAbierta: boolean
}>()

const emit = defineEmits<{
  actualizado: []
}>()

type VistaPeriodo = 'HOY' | 'SEMANA'

const periodoSeleccionado = ref<VistaPeriodo>('HOY')
const reporte = ref<ReporteCaja | null>(null)
const jornadas = ref<JornadaCaja[]>([])
const movimientos = ref<MovimientoCaja[]>([])

const cargando = ref(false)
const guardando = ref(false)
const error = ref('')
const aviso = ref('')

const modalAbierto = ref(false)
const tipo = ref<TipoMovimientoManual>('APORTACION')
const importe = ref('')
const motivo = ref('')

function rangoLocal(): PeriodoCaja {
  const ahora = new Date()
  const inicio = new Date(
    ahora.getFullYear(),
    ahora.getMonth(),
    ahora.getDate()
  )

  if (periodoSeleccionado.value === 'SEMANA') {
    // Semana de lunes a domingo.
    const desplazamiento = (inicio.getDay() + 6) % 7
    inicio.setDate(inicio.getDate() - desplazamiento)
  }

  const fin = new Date(inicio)
  fin.setDate(
    fin.getDate() +
      (periodoSeleccionado.value === 'HOY' ? 1 : 7)
  )

  return {
    desde: inicio.toISOString(),
    hasta: fin.toISOString()
  }
}

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function fecha(valor: string | null): string {
  if (!valor) return '—'

  const fechaValor = new Date(valor)

  if (Number.isNaN(fechaValor.getTime())) return '—'

  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(fechaValor)
}

function centavos(texto: string): number {
  const valor = texto.trim()

  if (!/^\d+(?:\.\d{1,2})?$/.test(valor)) {
    throw new Error(
      'Introduce un importe con máximo dos decimales.'
    )
  }

  const [parteEntera, fraccion = ''] = valor.split('.')
  const entero =
    BigInt(parteEntera) * 100n +
    BigInt(fraccion.padEnd(2, '0') || '0')

  if (
    entero < 1n ||
    entero > BigInt(Number.MAX_SAFE_INTEGER)
  ) {
    throw new Error('El importe debe ser mayor que cero.')
  }

  return Number(entero)
}

const puedeRegistrar = computed(() =>
  props.puedeAdministrar &&
  props.cajaAbierta &&
  !guardando.value
)

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    const periodo = rangoLocal()

    const [r, j, m] = await Promise.all([
      window.posAPI.reporteControlCaja(periodo),
      window.posAPI.jornadasControlCaja(periodo),
      window.posAPI.movimientosControlCaja(periodo)
    ])

    reporte.value = r
    jornadas.value = j
    movimientos.value = m
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo consultar el control de caja.'
  } finally {
    cargando.value = false
  }
}

async function cambiarPeriodo(
  nuevo: VistaPeriodo
): Promise<void> {
  periodoSeleccionado.value = nuevo
  await cargar()
}

function abrirMovimiento(
  nuevoTipo: TipoMovimientoManual
): void {
  if (!puedeRegistrar.value) return

  tipo.value = nuevoTipo
  importe.value = ''
  motivo.value = ''
  error.value = ''
  modalAbierto.value = true
}

function cerrarModal(): void {
  if (guardando.value) return
  modalAbierto.value = false
}

async function registrar(): Promise<void> {
  if (!puedeRegistrar.value) return

  guardando.value = true
  error.value = ''

  try {
    await window.posAPI.registrarMovimientoCaja({
      tipo: tipo.value,
      importeCentavos: centavos(importe.value),
      motivo: motivo.value.trim()
    })

    modalAbierto.value = false
    aviso.value = tipo.value === 'APORTACION'
      ? 'Aportación de efectivo registrada.'
      : 'Retiro de efectivo registrado.'

    await cargar()
    emit('actualizado')
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo guardar el movimiento.'
  } finally {
    guardando.value = false
  }
}

onMounted(cargar)
</script>

<template>
  <div class="control-caja">
    <header class="control-header">
      <div>
        <p class="eyebrow">CONTROL FINANCIERO</p>
        <h2>Movimientos y reportes</h2>
        <p>Consulta las jornadas y el comportamiento de ventas.</p>
      </div>

      <button
        type="button"
        class="secondary"
        :disabled="cargando"
        @click="cargar"
      >
        <RefreshCw :size="16" />
        Actualizar
      </button>
    </header>

    <div class="periodos">
      <button
        type="button"
        :class="{ active: periodoSeleccionado === 'HOY' }"
        @click="cambiarPeriodo('HOY')"
      >
        <CalendarDays :size="15" />
        Hoy
      </button>

      <button
        type="button"
        :class="{ active: periodoSeleccionado === 'SEMANA' }"
        @click="cambiarPeriodo('SEMANA')"
      >
        <History :size="15" />
        Esta semana
      </button>
    </div>

    <p v-if="error" class="error" role="alert">
      {{ error }}
    </p>
    <p v-if="aviso" class="success" role="status">
      {{ aviso }}
    </p>

    <div v-if="reporte" class="metricas">
      <div>
        <span>Ventas confirmadas</span>
        <strong>{{ reporte.ventasConfirmadas }}</strong>
      </div>
      <div>
        <span>Total vendido</span>
        <strong>{{ moneda(reporte.ventasCentavos) }}</strong>
      </div>
      <div>
        <span>Ventas en efectivo</span>
        <strong>{{ moneda(reporte.efectivoCentavos) }}</strong>
      </div>
      <div>
        <span>Tarjeta</span>
        <strong>{{ moneda(reporte.tarjetaCentavos) }}</strong>
      </div>
      <div>
        <span>Transferencia</span>
        <strong>{{ moneda(reporte.transferenciaCentavos) }}</strong>
      </div>
      <div>
        <span>Aportaciones / retiros</span>
        <strong>
          {{ moneda(reporte.aportacionesCentavos) }}
          /
          {{ moneda(reporte.retirosCentavos) }}
        </strong>
      </div>
    </div>

    <section class="panel">
      <header class="section-header">
        <div>
          <h3>Movimientos de caja</h3>
          <p>Operaciones registradas durante el periodo.</p>
        </div>

        <div v-if="puedeAdministrar" class="acciones">
          <button
            type="button"
            class="secondary"
            :disabled="!puedeRegistrar"
            @click="abrirMovimiento('APORTACION')"
          >
            <Plus :size="15" />
            Aportación
          </button>

          <button
            type="button"
            class="secondary"
            :disabled="!puedeRegistrar"
            @click="abrirMovimiento('RETIRO')"
          >
            <ArrowUpFromLine :size="15" />
            Retiro
          </button>
        </div>
      </header>

      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Jornada</th>
              <th>Operación</th>
              <th>Importe</th>
              <th>Usuario</th>
              <th>Motivo</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="m in movimientos" :key="m.id">
              <td>{{ fecha(m.fecha) }}</td>
              <td>#{{ m.sesionCajaId }}</td>
              <td>{{ m.tipo.replaceAll('_', ' ') }}</td>
              <td>{{ moneda(m.importeCentavos) }}</td>
              <td>{{ m.usuario }}</td>
              <td>{{ m.motivo || '—' }}</td>
            </tr>
            <tr v-if="!movimientos.length">
              <td colspan="6" class="empty">
                No hay movimientos en este periodo.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="panel">
      <header class="section-header">
        <div>
          <h3>Historial de jornadas</h3>
          <p>Aperturas y cierres realizados.</p>
        </div>
      </header>

      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Jornada</th>
              <th>Apertura</th>
              <th>Cierre</th>
              <th>Fondo inicial</th>
              <th>Esperado</th>
              <th>Contado</th>
              <th>Diferencia</th>
            </tr>
          </thead>

          <tbody>
            <tr v-for="j in jornadas" :key="j.id">
              <td>#{{ j.id }} · {{ j.usuarioApertura }}</td>
              <td>{{ fecha(j.fechaApertura) }}</td>
              <td>{{ fecha(j.fechaCierre) }}</td>
              <td>{{ moneda(j.fondoInicialCentavos) }}</td>
              <td>
                {{
                  j.efectivoEsperadoCentavos === null
                    ? 'Abierta'
                    : moneda(j.efectivoEsperadoCentavos)
                }}
              </td>
              <td>
                {{
                  j.efectivoContadoCentavos === null
                    ? '—'
                    : moneda(j.efectivoContadoCentavos)
                }}
              </td>
              <td>
                {{
                  j.diferenciaCentavos === null
                    ? '—'
                    : moneda(j.diferenciaCentavos)
                }}
              </td>
            </tr>
            <tr v-if="!jornadas.length">
              <td colspan="7" class="empty">
                No hay jornadas iniciadas en este periodo.
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <div
      v-if="modalAbierto"
      class="overlay"
      @click.self="cerrarModal"
    >
      <section
        class="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="movimiento-caja-titulo"
      >
        <header class="section-header">
          <h2 id="movimiento-caja-titulo">
            {{
              tipo === 'APORTACION'
                ? 'Aportar efectivo'
                : 'Retirar efectivo'
            }}
          </h2>

          <button
            type="button"
            class="close"
            :disabled="guardando"
            @click="cerrarModal"
            aria-label="Cerrar"
          >
            <X :size="18" />
          </button>
        </header>

        <p class="hint">
          {{
            tipo === 'APORTACION'
              ? 'Registra dinero que entra a la caja sin ser una venta.'
              : 'Registra dinero retirado de la caja abierta.'
          }}
        </p>

        <form @submit.prevent="registrar">
          <label>
            Importe (MXN)
            <input
              v-model="importe"
              type="text"
              inputmode="decimal"
              placeholder="0.00"
              required
            />
          </label>

          <label>
            Motivo
            <textarea
              v-model="motivo"
              rows="3"
              minlength="5"
              maxlength="500"
              required
            />
          </label>

          <p v-if="error" class="error" role="alert">
            {{ error }}
          </p>

          <footer class="acciones modal-actions">
            <button
              type="button"
              class="secondary"
              :disabled="guardando"
              @click="cerrarModal"
            >
              Cancelar
            </button>

            <button
              type="submit"
              class="primary"
              :disabled="guardando"
            >
              <ArrowDownToLine
                v-if="tipo === 'APORTACION'"
                :size="16"
              />
              <ArrowUpFromLine v-else :size="16" />
              {{ guardando ? 'Registrando...' : 'Confirmar' }}
            </button>
          </footer>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.control-caja {
  display: grid;
  gap: 18px;
  min-width: 0;
  color: #263951;
  font-family: Inter, system-ui, sans-serif;

  * { box-sizing: border-box; }
  button, input, textarea { font: inherit; }
}

.control-header,
.section-header,
.acciones {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.control-header h2 {
  margin: 0 0 6px;
  font-size: 19px;
}

.control-header p,
.section-header p,
.hint {
  margin: 0;
  color: #7c8ea4;
  font-size: 12px;
}

.eyebrow {
  margin-bottom: 8px !important;
  color: #3972b4 !important;
  font-size: 10px !important;
  font-weight: 800;
  letter-spacing: 1px;
}

.periodos {
  display: flex;
  gap: 9px;
}

.periodos button,
.secondary,
.primary {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 13px;
  border: 1px solid #dae4f0;
  border-radius: 9px;
  background: white;
  color: #56718d;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.periodos button.active {
  color: #2866a5;
  border-color: #83b0da;
  background: #edf5fd;
}

.primary {
  color: white;
  background: #265b9c;
  border-color: #265b9c;
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.metricas {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 13px;

  > div {
    display: grid;
    gap: 9px;
    min-width: 0;
    padding: 17px;
    border: 1px solid #e1e9f3;
    border-radius: 11px;
    background: white;
  }

  span {
    color: #7c8ba0;
    font-size: 11px;
  }

  strong {
    color: #244b76;
    font-size: 19px;
    overflow-wrap: anywhere;
  }
}

.panel {
  padding: 20px;
  min-width: 0;
  border: 1px solid #e1e9f3;
  border-radius: 12px;
  background: white;
}

.section-header {
  margin-bottom: 17px;

  h3 {
    margin: 0 0 5px;
    font-size: 15px;
  }
}

.table-scroll {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 760px;
  border-collapse: collapse;
  text-align: left;
}

th, td {
  padding: 13px 11px;
  border-bottom: 1px solid #ecf0f5;
  font-size: 11px;
}

th {
  background: #f8fafd;
  color: #7e8ca0;
}

.empty {
  padding: 28px;
  text-align: center;
  color: #8999aa;
}

.error,
.success {
  padding: 12px;
  border-radius: 9px;
  font-size: 12px;
}

.error {
  background: #fff0f0;
  color: #a94140;
}

.success {
  background: #e7f7ed;
  color: #287549;
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 1600;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(10, 25, 45, 0.67);
  backdrop-filter: blur(5px);
}

.dialog {
  width: min(100%, 530px);
  max-height: calc(100vh - 48px);
  overflow-y: auto;
  padding: 27px;
  border-radius: 15px;
  background: white;
  box-shadow: 0 25px 80px rgba(10, 25, 45, 0.25);

  h2 {
    margin: 0;
    font-size: 20px;
  }

  form {
    display: grid;
    gap: 17px;
    margin-top: 22px;
  }

  label {
    display: grid;
    gap: 8px;
    font-size: 12px;
    font-weight: 650;
  }

  input,
  textarea {
    width: 100%;
    min-height: 43px;
    padding: 11px;
    border: 1px solid #dce5f0;
    border-radius: 8px;
    outline: none;
    background: white;
  }
}

.close {
  border: 0;
  padding: 7px;
  border-radius: 8px;
  background: #eef2f7;
  cursor: pointer;
}

.modal-actions {
  justify-content: flex-end;
  margin-top: 6px;
}
</style>
