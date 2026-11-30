<script setup lang="ts">
import { ref } from 'vue'
import {
  ChartNoAxesCombined,
  ChartColumnIncreasing
} from 'lucide-vue-next'

import ReportesFinancierosView from './ReportesFinancierosView.vue'
import ReportesOperativosView from './ReportesOperativosView.vue'

type Seccion = 'FINANCIEROS' | 'OPERATIVOS'

const seccion = ref<Seccion>('FINANCIEROS')
</script>

<template>
  <div class="reportes-unificados">
    <nav class="pestanas" aria-label="Tipos de reportes">
      <button
        type="button"
        :class="{ activa: seccion === 'FINANCIEROS' }"
        :aria-pressed="seccion === 'FINANCIEROS'"
        @click="seccion = 'FINANCIEROS'"
      >
        <ChartNoAxesCombined :size="17" />
        Reportes financieros
      </button>

      <button
        type="button"
        :class="{ activa: seccion === 'OPERATIVOS' }"
        :aria-pressed="seccion === 'OPERATIVOS'"
        @click="seccion = 'OPERATIVOS'"
      >
        <ChartColumnIncreasing :size="17" />
        Análisis operativo
      </button>
    </nav>

    <ReportesFinancierosView
      v-if="seccion === 'FINANCIEROS'"
    />

    <ReportesOperativosView v-else />
  </div>
</template>

<style scoped lang="scss">
.reportes-unificados {
  display: grid;
  gap: 22px;
  min-width: 0;
}

.pestanas {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  padding-bottom: 13px;
  border-bottom: 1px solid var(--pos-border, #dfe8f2);

  button {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    min-height: 43px;
    padding: 0 15px;
    border: 1px solid transparent;
    border-radius: 9px;
    background: transparent;
    color: var(--pos-text-muted, #8293a7);
    font-size: 12px;
    font-weight: 750;
    cursor: pointer;

    &:hover {
      background: var(--pos-primary-soft, #eaf3fd);
    }

    &.activa {
      border-color: var(--pos-primary-border, #a9c9e8);
      background: var(--pos-primary-soft, #eaf3fd);
      color: var(--pos-primary, #265f9e);
    }
  }
}
</style>
