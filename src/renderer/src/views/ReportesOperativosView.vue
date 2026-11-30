<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  BarChart3,
  Boxes,
  Package,
  Truck,
  TrendingUp,
  RefreshCw,
  AlertTriangle
} from 'lucide-vue-next'

import type {
  PeriodoOperativo,
  ReporteOperativo
} from '../types/reportes-operativos'

type FiltroPeriodo = 'HOY' | 'SEMANA' | 'MES'

const filtro = ref<FiltroPeriodo>('MES')
const reporte = ref<ReporteOperativo | null>(null)

const cargando = ref(false)
const error = ref('')

function obtenerPeriodo(): PeriodoOperativo {
  const ahora = new Date()

  const inicio = new Date(
    ahora.getFullYear(),
    ahora.getMonth(),
    ahora.getDate()
  )

  const fin = new Date(inicio)

  if (filtro.value === 'SEMANA') {
    const dia = (inicio.getDay() + 6) % 7
    inicio.setDate(inicio.getDate() - dia)
  } else if (filtro.value === 'MES') {
    inicio.setDate(1)
  }

  fin.setTime(inicio.getTime())

  if (filtro.value === 'HOY') {
    fin.setDate(inicio.getDate() + 1)
  } else if (filtro.value === 'SEMANA') {
    fin.setDate(inicio.getDate() + 7)
  } else {
    fin.setMonth(inicio.getMonth() + 1)
  }

  return {
    desde: inicio.toISOString(),
    hasta: fin.toISOString()
  }
}

const masVendidos = computed(() =>
  reporte.value?.productosMasVendidos ?? []
)

const existenciasBajas = computed(() =>
  reporte.value?.existenciasBajas ?? []
)

const compras = computed(() =>
  reporte.value?.comprasPorProveedor ?? []
)

const margenes = computed(() =>
  reporte.value?.margenes ?? []
)

const totalUnidadesNetas = computed(() =>
  margenes.value.reduce(
    (total, fila) => total + fila.unidadesNetas,
    0
  )
)

const totalCompras = computed(() =>
  compras.value.reduce(
    (total, fila) => total + fila.importeCentavos,
    0
  )
)

const gananciaBruta = computed(() =>
  margenes.value.reduce(
    (total, fila) => total + fila.gananciaBrutaMicro,
    0
  )
)

const maxUnidades = computed(() =>
  Math.max(
    1,
    ...masVendidos.value.map(
      fila => fila.unidadesNetas
    )
  )
)

function anchoBarra(unidades: number): string {
  return `${Math.max(
    0,
    unidades / maxUnidades.value * 100
  )}%`
}

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function monedaMicro(micro: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(micro / 1_000_000)
}

function porcentaje(valor: number | null): string {
  return valor === null
    ? '—'
    : `${valor.toFixed(2)}%`
}

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    reporte.value =
      await window.posAPI.obtenerReporteOperativo(
        obtenerPeriodo()
      )
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo consultar el reporte operativo.'
  } finally {
    cargando.value = false
  }
}

async function cambiarFiltro(
  valor: FiltroPeriodo
): Promise<void> {
  filtro.value = valor
  await cargar()
}

onMounted(cargar)
</script>

<template>
  <div class="reportes-operativos">
    <header class="encabezado">
      <div>
        <p class="eyebrow">ANÁLISIS OPERATIVO</p>
        <h2>Estadísticas del negocio</h2>
        <p>
          Productos, existencias, proveedores
          y rentabilidad por artículo.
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

    <div class="periodos" aria-label="Periodo operativo">
      <button
        v-for="opcion in [
          { id: 'HOY', texto: 'Hoy' },
          { id: 'SEMANA', texto: 'Esta semana' },
          { id: 'MES', texto: 'Este mes' }
        ] as const"
        :key="opcion.id"
        type="button"
        :class="{ activo: filtro === opcion.id }"
        :aria-pressed="filtro === opcion.id"
        :disabled="cargando"
        @click="cambiarFiltro(opcion.id)"
      >
        {{ opcion.texto }}
      </button>
    </div>

    <p v-if="error" class="mensaje-error" role="alert">
      {{ error }}
    </p>

    <p v-if="cargando" class="estado-carga" role="status">
      Consultando estadísticas...
    </p>

    <template v-if="reporte">
      <section class="metricas">
        <article>
          <Package :size="19" />
          <span>Unidades netas vendidas</span>
          <strong>{{ totalUnidadesNetas }}</strong>
        </article>

        <article>
          <AlertTriangle :size="19" />
          <span>Productos con existencias bajas</span>
          <strong>{{ existenciasBajas.length }}</strong>
        </article>

        <article>
          <Truck :size="19" />
          <span>Compras recibidas</span>
          <strong>{{ moneda(totalCompras) }}</strong>
        </article>

        <article>
          <TrendingUp :size="19" />
          <span>Ganancia bruta de productos</span>
          <strong>{{ monedaMicro(gananciaBruta) }}</strong>
        </article>
      </section>

      <section class="panel">
        <header class="panel-titulo">
          <div>
            <h3>Productos más vendidos</h3>
            <p>
              Hasta 15 presentaciones, ordenadas por
              unidades netas vendidas.
            </p>
          </div>
          <BarChart3 :size="21" />
        </header>

        <div v-if="!masVendidos.length" class="sin-datos">
          No hay ventas de productos en este periodo.
        </div>

        <div v-else class="ranking">
          <div
            v-for="(fila, indice) in masVendidos"
            :key="fila.presentacionId"
            class="ranking-fila"
          >
            <span class="posicion">{{ indice + 1 }}</span>

            <div class="ranking-contenido">
              <div class="ranking-texto">
                <div>
                  <strong>{{ fila.producto }}</strong>
                  <small>{{ fila.presentacion }}</small>
                </div>

                <strong>
                  {{ fila.unidadesNetas }} und.
                </strong>
              </div>

              <div class="barra">
                <div
                  :style="{
                    width: anchoBarra(fila.unidadesNetas)
                  }"
                />
              </div>

              <small class="ranking-nota">
                Vendidas: {{ fila.unidadesVendidas }}
                · Devueltas: {{ fila.unidadesDevueltas }}
                · Ingreso neto:
                {{ moneda(fila.ingresoNetoCentavos) }}
              </small>
            </div>
          </div>
        </div>
      </section>

      <section class="panel">
        <header class="panel-titulo">
          <div>
            <h3>Alertas de inventario</h3>
            <p>
              Existencias actuales iguales o inferiores
              al mínimo configurado.
            </p>
          </div>
          <Boxes :size="21" />
        </header>

        <div class="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Producto</th>
                <th>Existencia</th>
                <th>Mínimo</th>
                <th>Faltante</th>
                <th>Estado</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="fila in existenciasBajas"
                :key="fila.productoId"
              >
                <td>{{ fila.codigo }}</td>
                <td>{{ fila.producto }}</td>
                <td>
                  {{ fila.stockActual }}
                  {{ fila.unidadBase }}
                </td>
                <td>{{ fila.stockMinimo }}</td>
                <td>{{ fila.faltante }}</td>
                <td>
                  <span
                    class="estado-stock"
                    :class="{
                      agotado: fila.estado === 'AGOTADO'
                    }"
                  >
                    {{
                      fila.estado === 'AGOTADO'
                        ? 'Agotado'
                        : 'Stock bajo'
                    }}
                  </span>
                </td>
              </tr>

              <tr v-if="!existenciasBajas.length">
                <td colspan="6" class="sin-datos">
                  No hay alertas de inventario.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <header class="panel-titulo">
          <div>
            <h3>Compras por proveedor</h3>
            <p>
              Compras recibidas en el periodo seleccionado.
            </p>
          </div>
          <Truck :size="21" />
        </header>

        <div class="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Proveedor</th>
                <th>Compras recibidas</th>
                <th>Importe total</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="fila in compras"
                :key="fila.proveedorId"
              >
                <td>{{ fila.proveedor }}</td>
                <td>{{ fila.comprasRecibidas }}</td>
                <td>{{ moneda(fila.importeCentavos) }}</td>
              </tr>

              <tr v-if="!compras.length">
                <td colspan="3" class="sin-datos">
                  No hay compras recibidas en este periodo.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="panel">
        <header class="panel-titulo">
          <div>
            <h3>Márgenes por artículo</h3>
            <p>
              Ingresos netos y costos históricos de
              cada presentación vendida.
            </p>
          </div>
          <TrendingUp :size="21" />
        </header>

        <div class="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Producto / presentación</th>
                <th>Unidades netas</th>
                <th>Ingreso neto</th>
                <th>Costo ajustado</th>
                <th>Ganancia bruta</th>
                <th>Margen</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="fila in margenes"
                :key="fila.presentacionId"
              >
                <td>
                  <strong>{{ fila.producto }}</strong>
                  <div class="secundario-texto">
                    {{ fila.presentacion }}
                  </div>
                </td>

                <td>{{ fila.unidadesNetas }}</td>
                <td>{{ moneda(fila.ingresoNetoCentavos) }}</td>
                <td>{{ monedaMicro(fila.costoNetoMicro) }}</td>
                <td>
                  <strong
                    :class="{
                      negativo:
                        fila.gananciaBrutaMicro < 0
                    }"
                  >
                    {{ monedaMicro(fila.gananciaBrutaMicro) }}
                  </strong>
                </td>
                <td>{{ porcentaje(fila.margenPorcentaje) }}</td>
              </tr>

              <tr v-if="!margenes.length">
                <td colspan="6" class="sin-datos">
                  No hay márgenes que calcular.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>

    <p class="nota">
      Las ventas y los márgenes se agrupan por fecha de venta
      y consideran las devoluciones asociadas hasta el momento
      de consultar. Las existencias muestran el stock actual.
      Estos resultados no sustituyen la contabilidad fiscal.
    </p>
  </div>
</template>

<style scoped lang="scss">
.reportes-operativos {
  display: grid;
  gap: 20px;
  min-width: 0;
  color: var(--pos-text, #263b55);
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button {
    font: inherit;
  }
}

.encabezado,
.panel-titulo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.encabezado h2 {
  margin: 5px 0 7px;
  font-size: 23px;
}

.encabezado p:not(.eyebrow),
.panel-titulo p {
  margin: 0;
  color: var(--pos-text-muted, #8293a7);
  font-size: 12px;
  line-height: 1.6;
}

.eyebrow {
  margin: 0 0 7px;
  color: var(--pos-primary, #265f9e);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
}

.secundario {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 13px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 9px;
  background: var(--pos-surface, #fff);
  color: var(--pos-text, #263b55);
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
}

.secundario:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.periodos {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.periodos button {
  padding: 10px 15px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 8px;
  background: var(--pos-surface, #fff);
  color: var(--pos-text-muted, #8293a7);
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;

  &.activo {
    border-color: var(--pos-primary, #265f9e);
    background: var(--pos-primary-soft, #eaf3fd);
    color: var(--pos-primary, #265f9e);
  }
}

.mensaje-error {
  padding: 13px;
  border-radius: 9px;
  background: #fff0f0;
  color: #a64747;
  font-size: 12px;
}

.estado-carga,
.nota {
  margin: 0;
  color: var(--pos-text-muted, #8293a7);
  font-size: 11px;
  line-height: 1.7;
}

.metricas {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.metricas article {
  display: grid;
  align-content: start;
  gap: 11px;
  padding: 19px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 12px;
  background: var(--pos-surface, #fff);

  svg {
    color: var(--pos-primary, #265f9e);
  }

  span {
    color: var(--pos-text-muted, #8293a7);
    font-size: 11px;
  }

  strong {
    font-size: 20px;
    overflow-wrap: anywhere;
  }
}

.panel {
  min-width: 0;
  padding: 22px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 12px;
  background: var(--pos-surface, #fff);
}

.panel-titulo {
  margin-bottom: 20px;

  h3 {
    margin: 0 0 6px;
    font-size: 17px;
  }

  > svg {
    color: var(--pos-primary, #265f9e);
  }
}

.ranking {
  display: grid;
  gap: 18px;
}

.ranking-fila {
  display: flex;
  align-items: flex-start;
  gap: 13px;
}

.posicion {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 29px;
  height: 29px;
  border-radius: 8px;
  background: var(--pos-primary-soft, #eaf3fd);
  color: var(--pos-primary, #265f9e);
  font-size: 12px;
  font-weight: 800;
}

.ranking-contenido {
  display: grid;
  gap: 9px;
  flex: 1;
  min-width: 0;
}

.ranking-texto {
  display: flex;
  justify-content: space-between;
  gap: 12px;

  > div {
    display: grid;
    gap: 4px;
  }

  strong {
    font-size: 12px;
  }

  small {
    color: var(--pos-text-muted, #8293a7);
    font-size: 10px;
  }
}

.barra {
  height: 11px;
  overflow: hidden;
  border-radius: 20px;
  background: var(--pos-chart-track, #e8eff7);

  > div {
    height: 100%;
    border-radius: inherit;
    background: var(--pos-chart-primary, #3879bc);
    transition: width .35s ease;
  }
}

.ranking-nota {
  color: var(--pos-text-muted, #8293a7);
  font-size: 10px;
}

.tabla-scroll {
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 650px;
  border-collapse: collapse;
  text-align: left;
}

th,
td {
  padding: 13px 11px;
  border-bottom: 1px solid var(--pos-border, #dfe8f2);
  font-size: 12px;
}

th {
  background: var(--pos-background, #f4f7fb);
  color: var(--pos-text-muted, #8293a7);
  font-size: 11px;
}

.secundario-texto {
  margin-top: 5px;
  color: var(--pos-text-muted, #8293a7);
  font-size: 10px;
}

.estado-stock {
  display: inline-block;
  padding: 6px 9px;
  border-radius: 7px;
  background: #fff4dd;
  color: #956413;
  font-size: 10px;
  font-weight: 800;

  &.agotado {
    background: #fff0f0;
    color: #a74444;
  }
}

.negativo {
  color: #b64848;
}

.sin-datos {
  padding: 25px;
  text-align: center;
  color: var(--pos-text-muted, #8293a7);
  font-size: 12px;
}

@media (max-width: 1050px) {
  .metricas {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 650px) {
  .encabezado {
    align-items: stretch;
    flex-direction: column;
  }

  .metricas {
    grid-template-columns: 1fr;
  }

  .ranking-texto {
    flex-wrap: wrap;
  }
}

@media (prefers-reduced-motion: reduce) {
  .barra > div {
    transition: none;
  }
}
</style>
