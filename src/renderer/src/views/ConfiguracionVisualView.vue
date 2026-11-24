<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Palette,
  Check,
  RotateCcw,
  Monitor,
  LayoutDashboard,
  ShoppingCart,
  Package,
  Wallet
} from 'lucide-vue-next'

import {
  usePaleta,
  type PaletaId
} from '../composables/usePaleta'

// ==========================================
// ESTADO DEL TEMA
// ==========================================

const {
  paletas,
  paletaActual,
  paletaSeleccionada,
  seleccionarPaleta,
  restaurarPaleta
} = usePaleta()

const mensaje = ref('')

const esPredeterminada = computed(() =>
  paletaActual.value === 'azul'
)

// ==========================================
// ACCIONES
// ==========================================

function cambiarPaleta(id: PaletaId): void {
  seleccionarPaleta(id)

  mensaje.value =
    'Paleta aplicada y guardada correctamente.'
}

function restablecer(): void {
  restaurarPaleta()

  mensaje.value =
    'Se restauró la paleta Azul clásico.'
}
</script>

<template>
  <div class="configuracion-visual">
    <!-- ENCABEZADO -->

    <header class="encabezado">
      <div>
        <p class="eyebrow">PERSONALIZACIÓN</p>
        <h1>Apariencia del sistema</h1>
        <p>
          Selecciona la combinación de colores que
          prefieras para trabajar en Papelería POS.
        </p>
      </div>

      <div class="icono-encabezado">
        <Palette :size="24" />
      </div>
    </header>

    <!-- PALETA ACTUAL -->

    <section class="paleta-actual">
      <div class="paleta-actual-icono">
        <Palette :size="22" />
      </div>

      <div>
        <span>PALETA ACTIVA</span>
        <strong>{{ paletaSeleccionada.nombre }}</strong>
        <small>
          {{ paletaSeleccionada.descripcion }}
        </small>
      </div>

      <Check :size="21" />
    </section>

    <!-- SELECTOR -->

    <section class="panel">
      <div class="seccion-titulo">
        <h2>Paletas disponibles</h2>
        <p>
          Elige una opción para aplicarla inmediatamente.
        </p>
      </div>

      <div class="paletas-grid">
        <button
          v-for="paleta in paletas"
          :key="paleta.id"
          type="button"
          class="paleta-opcion"
          :class="{
            seleccionada:
              paletaActual === paleta.id
          }"
          :aria-pressed="
            paletaActual === paleta.id
          "
          @click="cambiarPaleta(paleta.id)"
        >
          <div
            class="colores-muestra"
            aria-hidden="true"
          >
            <span
              v-for="color in paleta.colores"
              :key="color"
              :style="{ background: color }"
            />
          </div>

          <div class="paleta-datos">
            <div>
              <strong>{{ paleta.nombre }}</strong>
              <small>{{ paleta.descripcion }}</small>
            </div>

            <span
              v-if="paletaActual === paleta.id"
              class="check-icono"
            >
              <Check :size="16" />
            </span>
          </div>
        </button>
      </div>
    </section>

    <!-- VISTA PREVIA -->

    <section class="panel">
      <div class="seccion-titulo">
        <h2>Vista previa</h2>
        <p>
          Así se verán los elementos principales
          con tu selección.
        </p>
      </div>

      <div class="preview">
        <aside class="preview-sidebar">
          <div class="preview-brand">
            <div class="preview-brand-icon">
              <Package :size="19" />
            </div>
            <strong>Papelería POS</strong>
          </div>

          <div class="preview-nav activa">
            <LayoutDashboard :size="16" />
            Resumen general
          </div>

          <div class="preview-nav">
            <ShoppingCart :size="16" />
            Punto de venta
          </div>

          <div class="preview-nav">
            <Wallet :size="16" />
            Caja
          </div>
        </aside>

        <div class="preview-main">
          <div class="preview-topbar">
            <Monitor :size="15" />
            Vista previa del escritorio
          </div>

          <div class="preview-content">
            <h3>Resumen general</h3>

            <div class="preview-cards">
              <div>
                <span>Ventas del día</span>
                <strong>$1,250.00</strong>
              </div>

              <div>
                <span>Artículos vendidos</span>
                <strong>48</strong>
              </div>
            </div>

            <div class="preview-actions">
              <button
                type="button"
                class="preview-primary"
              >
                Acción principal
              </button>

              <button
                type="button"
                class="preview-secondary"
              >
                Acción secundaria
              </button>
            </div>

            <div class="preview-chart">
              <span>Ejemplo de gráfica</span>
              <div>
                <i style="height: 42%" />
                <i style="height: 76%" />
                <i style="height: 55%" />
                <i style="height: 90%" />
                <i style="height: 68%" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- RESTAURAR -->

    <section class="acciones">
      <div>
        <strong>Restaurar apariencia</strong>
        <p>
          Regresa a los colores originales del sistema.
        </p>
      </div>

      <button
        type="button"
        class="restaurar-btn"
        :disabled="esPredeterminada"
        @click="restablecer"
      >
        <RotateCcw :size="16" />
        Restaurar colores
      </button>
    </section>

    <p
      v-if="mensaje"
      class="mensaje"
      role="status"
    >
      <Check :size="16" />
      {{ mensaje }}
    </p>

    <p class="nota">
      La preferencia se guarda en este dispositivo.
      No modifica usuarios, ventas, inventario ni
      información de la base de datos.
    </p>
  </div>
</template>

<style scoped lang="scss">
.configuracion-visual {
  display: grid;
  gap: 20px;
  min-width: 0;
  color: var(--pos-text);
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
  align-items: center;
  justify-content: space-between;
  gap: 18px;

  h1 {
    margin: 6px 0 9px;
    font-size: 27px;
  }

  p:not(.eyebrow) {
    margin: 0;
    color: var(--pos-text-muted);
    font-size: 12px;
    line-height: 1.6;
  }
}

.eyebrow {
  margin: 0;
  color: var(--pos-primary);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
}

.icono-encabezado,
.paleta-actual-icono {
  display: grid;
  place-items: center;
  border-radius: 12px;
  background: var(--pos-primary-soft);
  color: var(--pos-primary);
}

.icono-encabezado {
  width: 50px;
  height: 50px;
}

.paleta-actual {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 20px;
  border: 1px solid var(--pos-primary-border);
  border-radius: 12px;
  background: var(--pos-primary-soft);

  > div:nth-child(2) {
    display: grid;
    flex: 1;
    gap: 5px;
  }

  span {
    color: var(--pos-primary);
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.7px;
  }

  strong {
    font-size: 16px;
  }

  small {
    color: var(--pos-text-muted);
    font-size: 11px;
  }

  > svg {
    color: var(--pos-primary);
  }
}

.paleta-actual-icono {
  width: 46px;
  height: 46px;
  background: var(--pos-surface);
}

.panel {
  padding: 23px;
  border: 1px solid var(--pos-border);
  border-radius: 13px;
  background: var(--pos-surface);
}

.seccion-titulo {
  margin-bottom: 20px;

  h2 {
    margin: 0 0 7px;
    font-size: 17px;
  }

  p {
    margin: 0;
    color: var(--pos-text-muted);
    font-size: 12px;
  }
}

.paletas-grid {
  display: grid;
  grid-template-columns:
    repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.paleta-opcion {
  padding: 12px;
  border: 1px solid var(--pos-border);
  border-radius: 11px;
  background: var(--pos-surface);
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    transform 0.2s ease;

  &:hover {
    transform: translateY(-2px);
    border-color: var(--pos-primary-border);
  }

  &.seleccionada {
    border: 2px solid var(--pos-primary);
    padding: 11px;
  }
}

.colores-muestra {
  display: flex;
  height: 76px;
  overflow: hidden;
  border-radius: 8px;
  margin-bottom: 13px;

  span {
    flex: 1;
  }

  span:first-child {
    flex: 1.5;
  }
}

.paleta-datos {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 9px;

  > div {
    display: grid;
    gap: 6px;
  }

  strong {
    font-size: 12px;
  }

  small {
    color: var(--pos-text-muted);
    font-size: 10px;
    line-height: 1.5;
  }
}

.check-icono {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--pos-primary-soft);
  color: var(--pos-primary);
}

.preview {
  display: grid;
  grid-template-columns: 200px minmax(0, 1fr);
  min-height: 315px;
  overflow: hidden;
  border: 1px solid var(--pos-border);
  border-radius: 12px;
}

.preview-sidebar {
  display: grid;
  align-content: start;
  gap: 9px;
  padding: 17px 11px;
  background: linear-gradient(
    160deg,
    var(--pos-sidebar),
    var(--pos-sidebar-deep)
  );
  color: var(--pos-sidebar-text);
}

.preview-brand {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 4px 5px 24px;

  strong {
    font-size: 12px;
  }
}

.preview-brand-icon {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.12);
}

.preview-nav {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 12px 9px;
  border-radius: 8px;
  color: var(--pos-sidebar-text);
  font-size: 11px;

  &.activa {
    background: var(--pos-primary-soft);
    color: var(--pos-primary);
    font-weight: 750;
  }
}

.preview-main {
  min-width: 0;
  background: var(--pos-background);
}

.preview-topbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 16px;
  border-bottom: 1px solid var(--pos-border);
  background: var(--pos-surface);
  color: var(--pos-text-muted);
  font-size: 11px;
}

.preview-content {
  display: grid;
  gap: 17px;
  padding: 20px;

  h3 {
    margin: 0;
    font-size: 15px;
  }
}

.preview-cards {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 10px;

  > div {
    display: grid;
    gap: 9px;
    padding: 15px;
    border: 1px solid var(--pos-border);
    border-radius: 9px;
    background: var(--pos-surface);
  }

  span {
    color: var(--pos-text-muted);
    font-size: 10px;
  }

  strong {
    color: var(--pos-primary);
    font-size: 17px;
  }
}

.preview-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;

  button {
    padding: 10px 12px;
    border-radius: 7px;
    font-size: 10px;
    font-weight: 750;
  }
}

.preview-primary {
  border: 0;
  background: var(--pos-primary);
  color: white;
}

.preview-secondary {
  border: 1px solid var(--pos-primary-border);
  background: var(--pos-primary-soft);
  color: var(--pos-primary);
}

.preview-chart {
  display: grid;
  gap: 12px;

  span {
    color: var(--pos-text-muted);
    font-size: 10px;
  }

  > div {
    display: flex;
    align-items: flex-end;
    gap: 13px;
    height: 65px;
    padding: 0 10px;
    border-bottom: 1px solid var(--pos-border);
  }

  i {
    display: block;
    flex: 1;
    max-width: 33px;
    border-radius: 5px 5px 0 0;
    background: var(--pos-chart-primary);
  }

  i:nth-child(even) {
    background: var(--pos-chart-secondary);
  }
}

.acciones {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 17px;
  padding: 20px;
  border: 1px solid var(--pos-border);
  border-radius: 11px;
  background: var(--pos-surface);

  strong {
    font-size: 13px;
  }

  p {
    margin: 7px 0 0;
    color: var(--pos-text-muted);
    font-size: 11px;
  }
}

.restaurar-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 13px;
  border: 1px solid var(--pos-primary-border);
  border-radius: 8px;
  background: var(--pos-primary-soft);
  color: var(--pos-primary);
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.mensaje {
  display: flex;
  align-items: center;
  gap: 9px;
  margin: 0;
  padding: 13px;
  border-radius: 9px;
  background: #e8f6ed;
  color: #287649;
  font-size: 12px;
}

.nota {
  margin: 0;
  color: var(--pos-text-muted);
  font-size: 11px;
  line-height: 1.7;
}

@media (max-width: 950px) {
  .paletas-grid {
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 650px) {
  .paletas-grid {
    grid-template-columns: 1fr;
  }

  .preview {
    grid-template-columns: 1fr;
  }

  .preview-sidebar {
    display: none;
  }

  .acciones {
    align-items: stretch;
    flex-direction: column;
  }
}
</style>
