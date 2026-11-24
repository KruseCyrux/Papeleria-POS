<script setup lang="ts">
import { computed } from 'vue'
import {
  BarChart3,
  PieChart,
  TrendingUp,
  TrendingDown,
  Info
} from 'lucide-vue-next'

import type {
  ResumenFinanciero
} from '../types/reportes-financieros'

// ==========================================
// PROPIEDADES
// ==========================================

const props = defineProps<{
  resumen: ResumenFinanciero
}>()

interface BarraFinanciera {
  id: string
  nombre: string
  valor: number
  importe: string
  clase: string
  porcentaje: number
}

// ==========================================
// FORMATO MONETARIO
// ==========================================

function monedaPesos(valor: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(valor)
}

// ==========================================
// DATOS DE LAS GRÁFICAS
// ==========================================

const datosBase = computed(() => [
  {
    id: 'brutas',
    nombre: 'Ventas brutas',
    valor:
      props.resumen.ventasBrutasCentavos / 100,
    clase: 'brutas'
  },
  {
    id: 'reembolsos',
    nombre: 'Reembolsos',
    valor:
      props.resumen.reembolsosCentavos / 100,
    clase: 'reembolsos'
  },
  {
    id: 'netas',
    nombre: 'Ventas netas',
    valor:
      props.resumen.ventasNetasCentavos / 100,
    clase: 'netas'
  },
  {
    id: 'costos',
    nombre: 'Costo ajustado',
    valor:
      props.resumen.costoNetoMicro / 1_000_000,
    clase: 'costos'
  },
  {
    id: 'ganancia',
    nombre: 'Ganancia bruta',
    valor:
      props.resumen.gananciaBrutaMicro / 1_000_000,
    clase: 'ganancia'
  }
])

const maximo = computed(() => {
  const valores = datosBase.value.map(
    dato => Math.abs(dato.valor)
  )

  return Math.max(1, ...valores)
})

const barras = computed<BarraFinanciera[]>(() =>
  datosBase.value.map(dato => ({
    ...dato,
    importe: monedaPesos(dato.valor),
    porcentaje: Math.min(
      100,
      Math.abs(dato.valor) / maximo.value * 100
    )
  }))
)

// ==========================================
// CANCELACIONES Y DEVOLUCIONES
// ==========================================

const totalOperaciones = computed(() =>
  props.resumen.cantidadCancelaciones +
  props.resumen.cantidadDevoluciones
)

const porcentajeCancelaciones = computed(() => {
  if (totalOperaciones.value === 0) return 0

  return (
    props.resumen.cantidadCancelaciones /
    totalOperaciones.value
  ) * 100
})

const porcentajeDevoluciones = computed(() => {
  if (totalOperaciones.value === 0) return 0

  return 100 - porcentajeCancelaciones.value
})

const estiloDona = computed(() => ({
  background:
    totalOperaciones.value === 0
      ? 'var(--pos-chart-track)'
      : `conic-gradient(
          var(--pos-chart-primary) 0%
          ${porcentajeCancelaciones.value}%,
          var(--pos-chart-secondary)
          ${porcentajeCancelaciones.value}% 100%
        )`
}))

// ==========================================
// MARGEN BRUTO
// ==========================================

const margen = computed(
  () => props.resumen.porcentajeMargen
)

const margenVisual = computed(() => {
  if (margen.value === null) return 0

  return Math.max(
    0,
    Math.min(100, margen.value)
  )
})

const margenPositivo = computed(() =>
  (margen.value ?? 0) >= 0
)

const tieneDatos = computed(() =>
  datosBase.value.some(
    dato => dato.valor !== 0
  )
)
</script>

<template>
  <section class="graficas-financieras">
    <div class="graficas-encabezado">
      <div>
        <p class="eyebrow">VISUALIZACIÓN FINANCIERA</p>
        <h2>Gráficas del periodo</h2>
        <p>
          Comparación de importes y operaciones
          registradas.
        </p>
      </div>

      <BarChart3 :size="23" />
    </div>

    <div class="graficas-grid">
      <!-- ====================================
           GRÁFICA DE BARRAS
      ===================================== -->

      <article class="grafica-card comparativa">
        <header class="grafica-titulo">
          <div>
            <h3>Comparativa financiera</h3>
            <p>Importes expresados en MXN</p>
          </div>

          <BarChart3 :size="19" />
        </header>

        <div
          v-if="tieneDatos"
          class="barras"
          role="img"
          aria-label="Comparación de ventas, reembolsos, costos y ganancias"
        >
          <div
            v-for="barra in barras"
            :key="barra.id"
            class="barra-fila"
          >
            <div class="barra-informacion">
              <span>{{ barra.nombre }}</span>
              <strong>{{ barra.importe }}</strong>
            </div>

            <div class="barra-track">
              <div
                class="barra-fill"
                :class="[
                  barra.clase,
                  {
                    negativa: barra.valor < 0
                  }
                ]"
                :style="{
                  width: `${barra.porcentaje}%`
                }"
              />
            </div>
          </div>
        </div>

        <div v-else class="grafica-vacia">
          <BarChart3 :size="33" />
          <p>
            Aún no hay importes para mostrar.
          </p>
        </div>

        <p class="grafica-nota">
          <Info :size="14" />
          La longitud de cada barra representa
          la magnitud del importe. Las cantidades
          negativas se señalan en rojo.
        </p>
      </article>

      <!-- ====================================
           GRÁFICA DE DONA
      ===================================== -->

      <article class="grafica-card distribucion">
        <header class="grafica-titulo">
          <div>
            <h3>Operaciones registradas</h3>
            <p>Cancelaciones y devoluciones</p>
          </div>

          <PieChart :size="19" />
        </header>

        <div class="dona-contenedor">
          <div
            class="dona"
            :style="estiloDona"
            role="img"
            :aria-label="
              `${resumen.cantidadCancelaciones} cancelaciones y
              ${resumen.cantidadDevoluciones} devoluciones`
            "
          >
            <div class="dona-centro">
              <strong>{{ totalOperaciones }}</strong>
              <span>operaciones</span>
            </div>
          </div>
        </div>

        <div class="leyenda">
          <div>
            <span class="leyenda-punto primaria" />

            <div>
              <strong>Cancelaciones</strong>
              <small>
                {{
                  porcentajeCancelaciones.toFixed(1)
                }}%
              </small>
            </div>

            <b>
              {{ resumen.cantidadCancelaciones }}
            </b>
          </div>

          <div>
            <span class="leyenda-punto secundaria" />

            <div>
              <strong>Devoluciones</strong>
              <small>
                {{
                  porcentajeDevoluciones.toFixed(1)
                }}%
              </small>
            </div>

            <b>
              {{ resumen.cantidadDevoluciones }}
            </b>
          </div>
        </div>
      </article>
    </div>

    <!-- ======================================
         MARGEN DE GANANCIA
    ======================================= -->

    <article class="grafica-card margen-card">
      <div class="margen-encabezado">
        <div class="margen-titulo">
          <TrendingUp
            v-if="margenPositivo"
            :size="20"
          />

          <TrendingDown
            v-else
            :size="20"
          />

          <div>
            <h3>Margen bruto estimado</h3>
            <p>
              Rentabilidad sobre las ventas netas
              del periodo.
            </p>
          </div>
        </div>

        <strong
          class="margen-valor"
          :class="{
            negativo: !margenPositivo
          }"
        >
          {{
            margen === null
              ? '—'
              : `${margen.toFixed(2)}%`
          }}
        </strong>
      </div>

      <div class="margen-track">
        <div
          class="margen-fill"
          :class="{ negativo: !margenPositivo }"
          :style="{
            width: `${margenVisual}%`
          }"
        />
      </div>

      <div class="margen-escala">
        <span>0%</span>
        <span>25%</span>
        <span>50%</span>
        <span>75%</span>
        <span>100%</span>
      </div>

      <p class="grafica-nota">
        Un margen negativo representa pérdidas.
        Los valores superiores al 100% se muestran
        limitados visualmente a la escala.
      </p>
    </article>
  </section>
</template>

<style scoped lang="scss">
.graficas-financieras {
  display: grid;
  gap: 18px;
  min-width: 0;
  color: var(--pos-text);
  font-family: Inter, system-ui, sans-serif;
}

.graficas-encabezado {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;

  h2 {
    margin: 5px 0 7px;
    font-size: 19px;
  }

  p:not(.eyebrow) {
    margin: 0;
    color: var(--pos-text-muted);
    font-size: 12px;
  }

  > svg {
    color: var(--pos-primary);
  }
}

.eyebrow {
  margin: 0;
  color: var(--pos-primary);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.1px;
}

.graficas-grid {
  display: grid;
  grid-template-columns:
    minmax(0, 1.4fr)
    minmax(270px, 0.8fr);
  gap: 18px;
}

.grafica-card {
  min-width: 0;
  padding: 22px;
  border: 1px solid var(--pos-border);
  border-radius: 13px;
  background: var(--pos-surface);
}

.grafica-titulo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 25px;

  h3 {
    margin: 0 0 6px;
    font-size: 15px;
  }

  p {
    margin: 0;
    color: var(--pos-text-muted);
    font-size: 11px;
  }

  svg {
    color: var(--pos-primary);
  }
}

.barras {
  display: grid;
  gap: 20px;
}

.barra-fila {
  display: grid;
  gap: 9px;
}

.barra-informacion {
  display: flex;
  justify-content: space-between;
  gap: 10px;

  span {
    color: var(--pos-text-muted);
    font-size: 12px;
  }

  strong {
    color: var(--pos-text);
    font-size: 12px;
  }
}

.barra-track {
  height: 12px;
  overflow: hidden;
  border-radius: 20px;
  background: var(--pos-chart-track);
}

.barra-fill {
  height: 100%;
  border-radius: inherit;
  transition: width 0.45s ease;

  &.brutas {
    background: var(--pos-chart-primary);
  }

  &.reembolsos {
    background: #d18b56;
  }

  &.netas {
    background: var(--pos-chart-secondary);
  }

  &.costos {
    background: #8895a6;
  }

  &.ganancia {
    background: #34936c;
  }

  &.negativa {
    background: #c85c60;
  }
}

.dona-contenedor {
  display: grid;
  place-items: center;
  min-height: 220px;
}

.dona {
  display: grid;
  place-items: center;
  width: 192px;
  height: 192px;
  border-radius: 50%;
  transition: background 0.3s ease;
}

.dona-centro {
  display: grid;
  align-content: center;
  justify-items: center;
  gap: 5px;
  width: 138px;
  height: 138px;
  border-radius: 50%;
  background: var(--pos-surface);

  strong {
    font-size: 34px;
    color: var(--pos-text);
  }

  span {
    color: var(--pos-text-muted);
    font-size: 11px;
  }
}

.leyenda {
  display: grid;
  gap: 17px;
  margin-top: 7px;

  > div {
    display: flex;
    align-items: center;
    gap: 10px;

    > div {
      display: grid;
      flex: 1;
      gap: 4px;
    }

    strong,
    b {
      font-size: 12px;
    }

    small {
      color: var(--pos-text-muted);
      font-size: 11px;
    }
  }
}

.leyenda-punto {
  width: 11px;
  height: 11px;
  border-radius: 4px;

  &.primaria {
    background: var(--pos-chart-primary);
  }

  &.secundaria {
    background: var(--pos-chart-secondary);
  }
}

.margen-card {
  display: grid;
  gap: 14px;
}

.margen-encabezado,
.margen-titulo {
  display: flex;
  align-items: center;
  gap: 12px;
}

.margen-encabezado {
  justify-content: space-between;
}

.margen-titulo {
  svg {
    color: var(--pos-primary);
  }

  h3 {
    margin: 0 0 5px;
    font-size: 15px;
  }

  p {
    margin: 0;
    color: var(--pos-text-muted);
    font-size: 11px;
  }
}

.margen-valor {
  color: var(--pos-primary);
  font-size: 25px;

  &.negativo {
    color: #c85c60;
  }
}

.margen-track {
  height: 13px;
  overflow: hidden;
  border-radius: 20px;
  background: var(--pos-chart-track);
}

.margen-fill {
  height: 100%;
  border-radius: inherit;
  background: var(--pos-primary);
  transition: width 0.45s ease;

  &.negativo {
    background: #c85c60;
  }
}

.margen-escala {
  display: flex;
  justify-content: space-between;
  color: var(--pos-text-muted);
  font-size: 10px;
}

.grafica-nota {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 15px 0 0;
  color: var(--pos-text-muted);
  font-size: 10px;
  line-height: 1.7;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
}

.grafica-vacia {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 12px;
  min-height: 260px;
  color: var(--pos-text-muted);

  p {
    margin: 0;
    font-size: 12px;
  }
}

@media (max-width: 1050px) {
  .graficas-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 650px) {
  .margen-encabezado {
    align-items: flex-start;
    flex-direction: column;
  }
}

@media (prefers-reduced-motion: reduce) {
  .barra-fill,
  .margen-fill,
  .dona {
    transition: none;
  }
}
</style>
