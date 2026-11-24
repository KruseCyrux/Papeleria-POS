<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  BarChart3,
  CalendarDays,
  RefreshCw,
  TrendingUp,
  TrendingDown,
  ReceiptText,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  PackageCheck,
  PackageX,
  ShieldCheck
} from 'lucide-vue-next'

import type {
  PeriodoFinanciero,
  ReporteFinancieroCompleto,
  HistorialDevolucion
} from '../types/reportes-financieros'

import GraficasFinancieras from '../components/GraficasFinancieras.vue'

type PeriodoSeleccionado =
  | 'HOY'
  | 'SEMANA'
  | 'MES'

const periodo = ref<PeriodoSeleccionado>('MES')

const reporte = ref<ReporteFinancieroCompleto | null>(
  null
)

const cargando = ref(false)
const error = ref('')
const operacionExpandida = ref<number | null>(null)

// ==========================================
// FECHAS
// ==========================================

function obtenerPeriodo(): PeriodoFinanciero {
  const ahora = new Date()

  const inicio = new Date(
    ahora.getFullYear(),
    ahora.getMonth(),
    ahora.getDate()
  )

  const fin = new Date(inicio)

  switch (periodo.value) {
    case 'HOY':
      fin.setDate(inicio.getDate() + 1)
      break

    case 'SEMANA': {
      const dia = (inicio.getDay() + 6) % 7
      inicio.setDate(inicio.getDate() - dia)

      fin.setTime(inicio.getTime())
      fin.setDate(inicio.getDate() + 7)
      break
    }

    case 'MES':
      inicio.setDate(1)

      fin.setTime(inicio.getTime())
      fin.setMonth(inicio.getMonth() + 1)
      break
  }

  return {
    desde: inicio.toISOString(),
    hasta: fin.toISOString()
  }
}

// ==========================================
// FORMATO
// ==========================================

function monedaCentavos(valor: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(valor / 100)
}

function monedaMicro(valor: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(valor / 1_000_000)
}

function fecha(valor: string): string {
  const dato = new Date(valor)

  if (Number.isNaN(dato.getTime())) return valor

  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(dato)
}

function porcentaje(valor: number | null): string {
  if (valor === null) return '—'

  return `${valor.toFixed(2)}%`
}

const resumen = computed(() =>
  reporte.value?.resumen ?? null
)

const historial = computed(() =>
  reporte.value?.historial ?? []
)

const gananciaPositiva = computed(() =>
  (resumen.value?.gananciaBrutaMicro ?? 0) >= 0
)

// ==========================================
// CONSULTAS
// ==========================================

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    reporte.value =
      await window.posAPI.obtenerReporteFinanciero(
        obtenerPeriodo()
      )
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo consultar el reporte financiero.'
  } finally {
    cargando.value = false
  }
}

async function cambiarPeriodo(
  nuevo: PeriodoSeleccionado
): Promise<void> {
  periodo.value = nuevo
  operacionExpandida.value = null
  await cargar()
}

function expandir(id: number): void {
  operacionExpandida.value =
    operacionExpandida.value === id
      ? null
      : id
}

function esCancelacion(
  operacion: HistorialDevolucion
): boolean {
  return operacion.tipo === 'CANCELACION'
}

onMounted(cargar)
</script>

<template>
  <div class="reportes-financieros">
    <!-- ENCABEZADO -->

    <header class="encabezado">
      <div>
        <p class="eyebrow">ANÁLISIS FINANCIERO</p>
        <h1>Reportes y ganancias</h1>
        <p>
          Ventas, reembolsos, costos históricos
          y trazabilidad de operaciones.
        </p>
      </div>

      <button
        type="button"
        class="boton-secundario"
        :disabled="cargando"
        @click="cargar"
      >
        <RefreshCw :size="16" />
        Actualizar
      </button>
    </header>

    <!-- FILTROS -->

    <section class="filtros">
      <div class="filtros-titulo">
        <CalendarDays :size="17" />
        Periodo de consulta
      </div>

      <div class="periodos">
        <button
          type="button"
          :class="{ activo: periodo === 'HOY' }"
          @click="cambiarPeriodo('HOY')"
        >
          Hoy
        </button>

        <button
          type="button"
          :class="{ activo: periodo === 'SEMANA' }"
          @click="cambiarPeriodo('SEMANA')"
        >
          Esta semana
        </button>

        <button
          type="button"
          :class="{ activo: periodo === 'MES' }"
          @click="cambiarPeriodo('MES')"
        >
          Este mes
        </button>
      </div>
    </section>

    <p
      v-if="error"
      class="mensaje-error"
      role="alert"
    >
      {{ error }}
    </p>

    <p v-if="cargando" class="cargando">
      Consultando información financiera...
    </p>

    <template v-if="resumen">
    <!-- GRÁFICAS FINANCIERAS -->
    <GraficasFinancieras
      :resumen="resumen"
    />
    
      <!-- INDICADORES -->

      <section class="indicadores">
        <article class="indicador">
          <span>
            <ReceiptText :size="17" />
            Ventas brutas
          </span>

          <strong>
            {{
              monedaCentavos(
                resumen.ventasBrutasCentavos
              )
            }}
          </strong>

          <small>
            {{ resumen.cantidadVentas }}
            ventas registradas
          </small>
        </article>

        <article class="indicador">
          <span>
            <RotateCcw :size="17" />
            Reembolsos
          </span>

          <strong class="negativo">
            {{
              monedaCentavos(
                resumen.reembolsosCentavos
              )
            }}
          </strong>

          <small>
            Importes restituidos a clientes
          </small>
        </article>

        <article class="indicador">
          <span>
            <BarChart3 :size="17" />
            Ventas netas
          </span>

          <strong>
            {{
              monedaCentavos(
                resumen.ventasNetasCentavos
              )
            }}
          </strong>

          <small>
            Después de reembolsos
          </small>
        </article>

        <article class="indicador ganancia">
          <span>
            <TrendingUp
              v-if="gananciaPositiva"
              :size="17"
            />
            <TrendingDown
              v-else
              :size="17"
            />
            Ganancia bruta estimada
          </span>

          <strong
            :class="{
              negativo: !gananciaPositiva
            }"
          >
            {{
              monedaMicro(
                resumen.gananciaBrutaMicro
              )
            }}
          </strong>

          <small>
            Margen:
            {{
              porcentaje(
                resumen.porcentajeMargen
              )
            }}
          </small>
        </article>
      </section>

      <!-- DESGLOSE -->

      <section class="panel">
        <div class="panel-titulo">
          <h2>Desglose financiero</h2>
          <p>
            Costos y operaciones registrados en el periodo.
          </p>
        </div>

        <div class="desglose">
          <div>
            <span>Ventas brutas</span>
            <strong>
              {{
                monedaCentavos(
                  resumen.ventasBrutasCentavos
                )
              }}
            </strong>
          </div>

          <div>
            <span>Reembolsos</span>
            <strong>
              −
              {{
                monedaCentavos(
                  resumen.reembolsosCentavos
                )
              }}
            </strong>
          </div>

          <div class="destacado">
            <span>Ventas netas</span>
            <strong>
              {{
                monedaCentavos(
                  resumen.ventasNetasCentavos
                )
              }}
            </strong>
          </div>

          <div>
            <span>Costo histórico de ventas</span>
            <strong>
              {{
                monedaMicro(
                  resumen.costoVentasMicro
                )
              }}
            </strong>
          </div>

          <div>
            <span>Costo reintegrado al inventario</span>
            <strong>
              {{
                monedaMicro(
                  resumen.costoReintegradoMicro
                )
              }}
            </strong>
          </div>

          <div class="destacado">
            <span>Costo ajustado</span>
            <strong>
              {{
                monedaMicro(
                  resumen.costoNetoMicro
                )
              }}
            </strong>
          </div>

          <div class="resultado-final">
            <span>Ganancia bruta estimada</span>
            <strong>
              {{
                monedaMicro(
                  resumen.gananciaBrutaMicro
                )
              }}
            </strong>
          </div>
        </div>

        <div class="operaciones-resumen">
          <div>
            <span>Cancelaciones</span>
            <strong>
              {{ resumen.cantidadCancelaciones }}
            </strong>
          </div>

          <div>
            <span>Devoluciones</span>
            <strong>
              {{ resumen.cantidadDevoluciones }}
            </strong>
          </div>
        </div>

        <p class="nota">
          Esta ganancia no incluye gastos operativos,
          impuestos, comisiones ni otros ajustes contables.
          Los movimientos se reconocen en la fecha
          en que se registraron.
        </p>
      </section>

      <!-- HISTORIAL -->

      <section class="panel">
        <div class="panel-titulo">
          <h2>Historial de devoluciones y cancelaciones</h2>
          <p>
            Consulta el importe, motivo, personal
            y artículos involucrados.
          </p>
        </div>

        <div
          v-if="!historial.length"
          class="sin-operaciones"
        >
          No hay devoluciones o cancelaciones
          en el periodo seleccionado.
        </div>

        <div
          v-else
          class="historial"
        >
          <article
            v-for="operacion in historial"
            :key="operacion.id"
            class="operacion"
          >
            <button
              type="button"
              class="operacion-cabecera"
              :aria-expanded="
                operacionExpandida === operacion.id
              "
              @click="expandir(operacion.id)"
            >
              <div class="operacion-principal">
                <span
                  class="tipo"
                  :class="{
                    cancelacion:
                      esCancelacion(operacion)
                  }"
                >
                  {{
                    esCancelacion(operacion)
                      ? 'Cancelación'
                      : 'Devolución'
                  }}
                </span>

                <strong>
                  {{ operacion.folio }}
                </strong>

                <small>
                  {{ fecha(operacion.fecha) }}
                </small>
              </div>

              <div class="operacion-importe">
                <strong>
                  {{
                    monedaCentavos(
                      operacion.importeCentavos
                    )
                  }}
                </strong>

                <ChevronUp
                  v-if="
                    operacionExpandida === operacion.id
                  "
                  :size="17"
                />
                <ChevronDown v-else :size="17" />
              </div>
            </button>

            <div
              v-if="operacionExpandida === operacion.id"
              class="operacion-detalle"
            >
              <div class="metadatos">
                <div>
                  <span>Método de reembolso</span>
                  <strong>{{ operacion.metodo }}</strong>
                </div>

                <div>
                  <span>Solicitante</span>
                  <strong>
                    {{ operacion.solicitante }}
                  </strong>
                </div>

                <div>
                  <span>
                    <ShieldCheck :size="14" />
                    Autorizador
                  </span>
                  <strong>
                    {{ operacion.autorizador }}
                  </strong>
                </div>

                <div>
                  <span>Motivo</span>
                  <strong>{{ operacion.motivo }}</strong>
                </div>
              </div>

              <h3>Artículos registrados</h3>

              <div
                v-for="(detalle, indice) in operacion.detalles"
                :key="indice"
                class="detalle-producto"
              >
                <div>
                  <strong>
                    {{ detalle.descripcion }}
                  </strong>

                  <small>
                    {{ detalle.cantidad }} unidad(es)
                    ·
                    {{
                      monedaCentavos(
                        detalle.importeCentavos
                      )
                    }}
                  </small>
                </div>

                <span
                  :class="{
                    dañado:
                      !detalle.reingresaInventario
                  }"
                >
                  <PackageCheck
                    v-if="detalle.reingresaInventario"
                    :size="15"
                  />
                  <PackageX v-else :size="15" />

                  {{
                    detalle.reingresaInventario
                      ? 'Reincorporado'
                      : 'No reincorporado'
                  }}
                </span>
              </div>
            </div>
          </article>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped lang="scss">
.reportes-financieros {
  display: grid;
  gap: 20px;
  min-width: 0;
  color: #263d57;
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button {
    font: inherit;
  }
}

.encabezado {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;

  h1 {
    margin: 5px 0 8px;
    font-size: 27px;
    letter-spacing: -0.7px;
  }

  p {
    margin: 0;
    color: #8394a7;
    font-size: 12px;
  }
}

.eyebrow {
  color: #3974b6 !important;
  font-size: 10px !important;
  font-weight: 800;
  letter-spacing: 1px;
}

.boton-secundario {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  min-height: 42px;
  padding: 0 14px;
  border: 1px solid #dce5ef;
  border-radius: 9px;
  background: white;
  color: #53738f;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.filtros {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  padding: 16px 20px;
  border: 1px solid #e1e9f2;
  border-radius: 12px;
  background: white;
}

.filtros-titulo {
  display: flex;
  align-items: center;
  gap: 9px;
  color: #56728f;
  font-size: 12px;
  font-weight: 750;
}

.periodos {
  display: flex;
  gap: 8px;

  button {
    min-height: 37px;
    padding: 0 13px;
    border: 1px solid #e0e7f1;
    border-radius: 8px;
    background: white;
    color: #75879b;
    font-size: 11px;
    font-weight: 750;
    cursor: pointer;

    &.activo {
      border-color: #8ab5de;
      background: #eaf4ff;
      color: #2768a8;
    }
  }
}

.indicadores {
  display: grid;
  grid-template-columns:
    repeat(4, minmax(0, 1fr));
  gap: 13px;
}

.indicador {
  display: grid;
  gap: 13px;
  min-width: 0;
  padding: 20px;
  border: 1px solid #e1e9f3;
  border-radius: 12px;
  background: white;

  > span {
    display: flex;
    align-items: center;
    gap: 8px;
    color: #77899e;
    font-size: 11px;
  }

  > strong {
    font-size: 23px;
    color: #275d94;
    overflow-wrap: anywhere;
  }

  small {
    color: #8b9aab;
    font-size: 10px;
    line-height: 1.6;
  }

  &.ganancia {
    border-color: #bfdad0;
    background: #f6fcf8;
  }

  .negativo {
    color: #b04d4d;
  }
}

.panel {
  min-width: 0;
  padding: 22px;
  border: 1px solid #e1e9f3;
  border-radius: 13px;
  background: white;
}

.panel-titulo {
  margin-bottom: 21px;

  h2 {
    margin: 0 0 7px;
    font-size: 17px;
  }

  p {
    margin: 0;
    color: #8292a5;
    font-size: 12px;
  }
}

.desglose {
  display: grid;
  gap: 0;

  > div {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 15px;
    padding: 13px 14px;
    border-bottom: 1px solid #edf1f5;

    span {
      color: #71849b;
      font-size: 12px;
    }

    strong {
      color: #304b69;
      font-size: 13px;
    }

    &.destacado {
      background: #f5f9fe;

      strong {
        color: #2867a3;
      }
    }

    &.resultado-final {
      margin-top: 10px;
      border: 0;
      border-radius: 9px;
      background: #eaf6ef;

      span {
        color: #3f8160;
        font-weight: 700;
      }

      strong {
        color: #24794c;
        font-size: 20px;
      }
    }
  }
}

.operaciones-resumen {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 13px;
  margin-top: 20px;

  > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 15px;
    border: 1px solid #e4eaf2;
    border-radius: 9px;
    background: #fafcff;

    span {
      color: #71849b;
      font-size: 12px;
    }

    strong {
      color: #2868a6;
      font-size: 17px;
    }
  }
}

.nota {
  margin: 18px 0 0;
  padding: 12px 14px;
  border-radius: 8px;
  background: #fff8ed;
  color: #8c713d;
  font-size: 11px;
  line-height: 1.7;
}

.historial {
  display: grid;
  gap: 11px;
}

.operacion {
  border: 1px solid #e4ebf3;
  border-radius: 10px;
  overflow: hidden;
}

.operacion-cabecera {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 15px;
  width: 100%;
  padding: 15px;
  border: 0;
  background: #fbfcff;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: #f4f8fe;
  }
}

.operacion-principal {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 11px;

  strong {
    font-size: 12px;
  }

  small {
    color: #8595a8;
    font-size: 11px;
  }
}

.tipo {
  padding: 6px 9px;
  border-radius: 7px;
  background: #eaf3ff;
  color: #2b6ca8;
  font-size: 10px;
  font-weight: 750;

  &.cancelacion {
    background: #fff0ee;
    color: #ac5551;
  }
}

.operacion-importe {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #a54e4d;

  strong {
    font-size: 13px;
    white-space: nowrap;
  }
}

.operacion-detalle {
  display: grid;
  gap: 18px;
  padding: 20px;
  border-top: 1px solid #e8eef5;

  h3 {
    margin: 0;
    font-size: 13px;
  }
}

.metadatos {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 17px;

  > div {
    display: grid;
    gap: 7px;

    span {
      display: flex;
      align-items: center;
      gap: 7px;
      color: #8192a6;
      font-size: 10px;
    }

    strong {
      font-size: 12px;
      overflow-wrap: anywhere;
    }
  }
}

.detalle-producto {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
  padding: 13px;
  border: 1px solid #edf1f5;
  border-radius: 8px;

  > div {
    display: grid;
    gap: 6px;
  }

  strong {
    font-size: 12px;
  }

  small {
    color: #8493a5;
    font-size: 11px;
  }

  > span {
    display: flex;
    align-items: center;
    gap: 7px;
    color: #327952;
    font-size: 10px;
    white-space: nowrap;

    &.dañado {
      color: #b15a4f;
    }
  }
}

.sin-operaciones,
.cargando {
  padding: 32px;
  color: #8192a7;
  text-align: center;
  font-size: 12px;
}

.mensaje-error {
  padding: 13px;
  border-radius: 9px;
  background: #fff0f0;
  color: #a74646;
  font-size: 12px;
}

@media (max-width: 1150px) {
  .indicadores {
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 700px) {
  .encabezado,
  .filtros {
    flex-direction: column;
    align-items: stretch;
  }

  .indicadores,
  .metadatos {
    grid-template-columns: 1fr;
  }

  .detalle-producto {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
