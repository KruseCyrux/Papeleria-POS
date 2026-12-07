<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Settings,
  Store,
  Palette
} from 'lucide-vue-next'

import ConfiguracionNegocioView from './ConfiguracionNegocioView.vue'
import ConfiguracionVisualView from './ConfiguracionVisualView.vue'
import PanelRespaldos from '../components/PanelRespaldos.vue'

type Pestana = 'negocio' | 'apariencia'

const props = defineProps<{
  puedeAdministrar: boolean
}>()

const pestana = ref<Pestana>(
  props.puedeAdministrar ? 'negocio' : 'apariencia'
)

const pestanaActual = computed<Pestana>(() => {
  if (
    pestana.value === 'negocio' &&
    !props.puedeAdministrar
  ) {
    return 'apariencia'
  }

  return pestana.value
})
</script>

<template>
  <div class="configuracion">
    <header class="configuracion-header">
      <div class="titulo">
        <div class="titulo-icono">
          <Settings :size="22" />
        </div>

        <div>
          <h1>Configuración</h1>

          <p>
            Administra las preferencias del
            Punto de Venta.
          </p>
        </div>
      </div>
    </header>

    <nav
      class="pestanas"
      aria-label="Secciones de configuración"
    >
      <button
        v-if="puedeAdministrar"
        type="button"
        :class="{
          activa: pestanaActual === 'negocio'
        }"
        :aria-current="
          pestanaActual === 'negocio'
            ? 'page'
            : undefined
        "
        @click="pestana = 'negocio'"
      >
        <Store :size="17" />
        Datos del negocio
      </button>

      <button
        type="button"
        :class="{
          activa: pestanaActual === 'apariencia'
        }"
        :aria-current="
          pestanaActual === 'apariencia'
            ? 'page'
            : undefined
        "
        @click="pestana = 'apariencia'"
      >
        <Palette :size="17" />
        Apariencia
      </button>
    </nav>

    <ConfiguracionNegocioView
      v-if="
        pestanaActual === 'negocio' &&
        puedeAdministrar
      "
    />

    <ConfiguracionVisualView v-else />

    <PanelRespaldos v-if="puedeAdministrar" />
    
  </div>
</template>

<style scoped lang="scss">
.configuracion {
  display: grid;
  gap: 24px;
  min-width: 0;
  color: var(--pos-text);
  font-family: Inter, system-ui, sans-serif;
}

.configuracion-header {
  padding-bottom: 18px;
  border-bottom: 1px solid var(--pos-border);
}

.titulo {
  display: flex;
  align-items: center;
  gap: 14px;

  h1 {
    margin: 0 0 6px;
    font-size: 25px;
  }

  p {
    margin: 0;
    color: var(--pos-text-muted);
    font-size: 12px;
  }
}

.titulo-icono {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 12px;
  background: var(--pos-primary-soft);
  color: var(--pos-primary);
}

.pestanas {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  padding-bottom: 13px;
  border-bottom: 1px solid var(--pos-border);

  button {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    min-height: 43px;
    padding: 0 16px;
    border: 1px solid transparent;
    border-radius: 9px;
    background: transparent;
    color: var(--pos-text-muted);
    font-size: 12px;
    font-weight: 750;
    cursor: pointer;
    transition:
      background-color 0.2s ease,
      border-color 0.2s ease;

    &:hover {
      background: var(--pos-primary-soft);
    }

    &.activa {
      border-color: var(--pos-primary-border);
      background: var(--pos-primary-soft);
      color: var(--pos-primary);
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .pestanas button {
    transition: none;
  }
}
</style>
