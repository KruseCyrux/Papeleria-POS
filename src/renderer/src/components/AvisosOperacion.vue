<script setup lang="ts">
import {
  AlertCircle,
  CheckCircle2,
  X
} from 'lucide-vue-next'

defineProps<{
  error?: string
  aviso?: string
}>()

const emit = defineEmits<{
  cerrarError: []
  cerrarAviso: []
}>()
</script>

<template>
  <div class="avisos-operacion">
    <Transition name="aviso">
      <div
        v-if="error"
        key="error"
        class="mensaje error"
        role="alert"
      >
        <AlertCircle :size="19" />

        <div class="contenido">
          <strong>No se pudo completar la operación</strong>
          <p>{{ error }}</p>
        </div>

        <button
          type="button"
          aria-label="Cerrar mensaje de error"
          @click="emit('cerrarError')"
        >
          <X :size="17" />
        </button>
      </div>
    </Transition>

    <Transition name="aviso">
      <div
        v-if="aviso"
        key="exito"
        class="mensaje exito"
        role="status"
      >
        <CheckCircle2 :size="19" />

        <div class="contenido">
          <strong>Operación realizada</strong>
          <p>{{ aviso }}</p>
        </div>

        <button
          type="button"
          aria-label="Cerrar confirmación"
          @click="emit('cerrarAviso')"
        >
          <X :size="17" />
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped lang="scss">
.avisos-operacion {
  display: grid;
  gap: 10px;
}

.mensaje {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 15px 16px;
  border: 1px solid transparent;
  border-radius: 11px;
  font-family: Inter, system-ui, sans-serif;

  > svg {
    flex-shrink: 0;
    margin-top: 1px;
  }

  &.error {
    background: #fff1f1;
    border-color: #f5d2d2;
    color: #ad4141;
  }

  &.exito {
    background: #ebf8ef;
    border-color: #c9e9d4;
    color: #297849;
  }
}

.contenido {
  flex: 1;
  min-width: 0;

  strong {
    display: block;
    font-size: 12px;
    font-weight: 800;
  }

  p {
    margin: 5px 0 0;
    font-size: 12px;
    line-height: 1.6;
    overflow-wrap: anywhere;
  }
}

button {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: inherit;
  cursor: pointer;

  &:hover {
    background: rgba(0, 0, 0, .06);
  }

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
}

.aviso-enter-active,
.aviso-leave-active {
  transition: opacity .2s ease,
              transform .2s ease;
}

.aviso-enter-from,
.aviso-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .aviso-enter-active,
  .aviso-leave-active {
    transition: none;
  }
}
</style>
