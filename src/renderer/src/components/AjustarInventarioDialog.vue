
<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  LockKeyhole,
  ShieldCheck,
  X
} from 'lucide-vue-next'
import type {
  ProductoInventario,
  TipoAjusteInventario
} from '../types/inventario'

const props = defineProps<{
  producto: ProductoInventario
}>()

const emit = defineEmits<{
  cerrar: []
  completado: [mensaje: string]
}>()

const dialogo = ref<HTMLElement | null>(null)

const tipo = ref<TipoAjusteInventario>('AJUSTE_ENTRADA')
const cantidad = ref<number | null>(null)
const motivo = ref('')
const username = ref('')
const password = ref('')

const procesando = ref(false)
const error = ref('')

const stockEstimado = computed(() => {
  const valor = cantidad.value

  if (
    typeof valor !== 'number' ||
    !Number.isSafeInteger(valor) ||
    valor <= 0
  ) {
    return props.producto.stockBase
  }

  return tipo.value === 'AJUSTE_ENTRADA'
    ? props.producto.stockBase + valor
    : props.producto.stockBase - valor
})

const puedeGuardar = computed(() => {
  return (
    !procesando.value &&
    typeof cantidad.value === 'number' &&
    Number.isSafeInteger(cantidad.value) &&
    cantidad.value > 0 &&
    Number.isSafeInteger(stockEstimado.value) &&
    stockEstimado.value >= 0 &&
    motivo.value.trim().length >= 5 &&
    username.value.trim().length > 0 &&
    password.value.length > 0
  )
})

async function guardar(): Promise<void> {
  if (!puedeGuardar.value || cantidad.value === null) return

  procesando.value = true
  error.value = ''

  try {
    await window.posAPI.ajustarInventario({
      productoId: props.producto.id,
      tipo: tipo.value,
      cantidad: cantidad.value,
      motivo: motivo.value.trim(),
      autorizador: {
        username: username.value.trim(),
        password: password.value
      }
    })

    password.value = ''

    emit(
      'completado',
      tipo.value === 'AJUSTE_ENTRADA'
        ? 'Entrada de inventario registrada correctamente.'
        : 'Salida de inventario registrada correctamente.'
    )
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo registrar el ajuste.'

    password.value = ''
  } finally {
    procesando.value = false
  }
}

function cerrar(): void {
  if (procesando.value) return

  password.value = ''
  emit('cerrar')
}

function manejarTeclado(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    cerrar()
    return
  }

  if (event.key !== 'Tab' || !dialogo.value) return

  const controles = Array.from(
    dialogo.value.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), textarea:not(:disabled)'
    )
  )

  const primero = controles[0]
  const ultimo = controles[controles.length - 1]

  if (!primero || !ultimo) return

  if (
    event.shiftKey &&
    document.activeElement === primero
  ) {
    event.preventDefault()
    ultimo.focus()
  } else if (
    !event.shiftKey &&
    document.activeElement === ultimo
  ) {
    event.preventDefault()
    primero.focus()
  }
}

onMounted(async () => {
  await nextTick()
  dialogo.value?.focus()
})
</script>

<template>
  <div class="overlay" @click.self="cerrar">
    <section
      ref="dialogo"
      class="dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ajuste-titulo"
      tabindex="-1"
      @keydown="manejarTeclado"
    >
      <header class="heading">
        <div>
          <p class="eyebrow">OPERACIÓN DE INVENTARIO</p>
          <h2 id="ajuste-titulo">Ajustar existencias</h2>
        </div>

        <button
          type="button"
          class="close-button"
          :disabled="procesando"
          aria-label="Cerrar"
          @click="cerrar"
        >
          <X :size="19" />
        </button>
      </header>

      <div class="product-info">
        <div>
          <strong>{{ producto.nombre }}</strong>
          <span>{{ producto.codigo }}</span>
        </div>

        <div class="current-stock">
          <small>Stock actual</small>
          <strong>
            {{ producto.stockBase }} {{ producto.unidadBase }}
          </strong>
        </div>
      </div>

      <form @submit.prevent="guardar">
        <p class="field-label">Tipo de ajuste</p>

        <div class="type-selector">
          <button
            type="button"
            :class="{ selected: tipo === 'AJUSTE_ENTRADA' }"
            @click="tipo = 'AJUSTE_ENTRADA'"
          >
            <ArrowDownToLine :size="18" />
            Entrada
          </button>

          <button
            type="button"
            :class="{ selected: tipo === 'AJUSTE_SALIDA' }"
            @click="tipo = 'AJUSTE_SALIDA'"
          >
            <ArrowUpFromLine :size="18" />
            Salida
          </button>
        </div>

        <div class="form-grid">
          <label>
            Cantidad en {{ producto.unidadBase }}
            <input
              v-model.number="cantidad"
              type="number"
              min="1"
              step="1"
              placeholder="0"
              required
            />
          </label>

          <div class="stock-preview">
            <span>Stock después del ajuste</span>

            <strong :class="{ invalid: stockEstimado < 0 }">
              {{ stockEstimado }} {{ producto.unidadBase }}
            </strong>
          </div>
        </div>

        <label class="reason-field">
          Motivo del ajuste
          <textarea
            v-model="motivo"
            rows="3"
            minlength="5"
            maxlength="500"
            placeholder="Explica por qué se modifica el inventario"
            required
          />
        </label>

        <div class="authorization">
          <div class="authorization-heading">
            <ShieldCheck :size="21" />

            <div>
              <strong>Autorización administrativa</strong>
              <p>
                Este ajuste requiere las credenciales de
                un Administrador activo.
              </p>
            </div>
          </div>

          <div class="form-grid">
            <label>
              Username del Administrador
              <input
                v-model.trim="username"
                type="text"
                autocomplete="off"
                required
              />
            </label>

            <label>
              Contraseña del Administrador
              <div class="password-field">
                <LockKeyhole :size="17" />
                <input
                  v-model="password"
                  type="password"
                  autocomplete="off"
                  required
                />
              </div>
            </label>
          </div>
        </div>

        <p v-if="error" class="error" role="alert">
          {{ error }}
        </p>

        <footer class="actions">
          <button
            type="button"
            class="secondary-btn"
            :disabled="procesando"
            @click="cerrar"
          >
            Cancelar
          </button>

          <button
            type="submit"
            class="primary-btn"
            :disabled="!puedeGuardar"
          >
            {{ procesando ? 'Registrando...' : 'Confirmar ajuste' }}
          </button>
        </footer>
      </form>
    </section>
  </div>
</template>

<style scoped lang="scss">
.overlay {
  position: fixed;
  inset: 0;
  z-index: 1400;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(10, 25, 46, 0.66);
  backdrop-filter: blur(5px);
}

.dialog {
  width: min(100%, 680px);
  max-height: calc(100vh - 48px);
  overflow-y: auto;
  padding: 30px;
  border: 1px solid #e0e8f2;
  border-radius: 17px;
  background: #fff;
  color: #263951;
  box-shadow: 0 28px 90px rgba(10, 25, 46, 0.3);
  font-family: Inter, system-ui, sans-serif;

  * { box-sizing: border-box; }
  input, textarea, button { font: inherit; }
}

.heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;

  h2 {
    margin: 0;
    font-size: 24px;
    letter-spacing: -0.6px;
  }
}

.eyebrow {
  margin: 0 0 9px;
  color: #3472b6;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.2px;
}

.close-button {
  display: grid;
  place-items: center;
  width: 35px;
  height: 35px;
  border: 0;
  border-radius: 9px;
  background: #f1f4f8;
  color: #61738b;
  cursor: pointer;
}

.product-info {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  padding: 18px;
  margin: 24px 0;
  border: 1px solid #e2eaf4;
  border-radius: 12px;
  background: #f7fafd;

  > div:first-child {
    display: grid;
    gap: 6px;

    strong { font-size: 14px; }
    span { font-size: 12px; color: #4978ad; }
  }
}

.current-stock {
  display: grid;
  gap: 5px;
  text-align: right;

  small { color: #8392a5; font-size: 11px; }
  strong { font-size: 16px; }
}

.field-label {
  margin: 0 0 11px;
  font-size: 12px;
  font-weight: 700;
}

.type-selector {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;

  button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    min-height: 47px;
    border: 1px solid #dce6f0;
    border-radius: 10px;
    background: #fff;
    color: #64768c;
    cursor: pointer;

    &.selected {
      border-color: #3d7dbf;
      background: #eef5fd;
      color: #27639f;
      font-weight: 700;
    }
  }
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 15px;
  margin-top: 20px;
}

label {
  display: grid;
  gap: 9px;
  min-width: 0;
  color: #43566e;
  font-size: 12px;
  font-weight: 650;
}

input,
textarea {
  width: 100%;
  min-width: 0;
  padding: 12px;
  border: 1px solid #dce5f0;
  border-radius: 9px;
  outline: none;
  background: white;
  color: #253850;
  font-size: 12px;

  &:focus {
    border-color: #4a88c6;
    box-shadow: 0 0 0 3px rgba(74, 136, 198, 0.1);
  }
}

input { height: 44px; }
textarea { resize: vertical; }

.stock-preview {
  display: grid;
  align-content: center;
  gap: 9px;
  padding: 12px 17px;
  border-radius: 10px;
  background: #f3f7fc;

  span {
    color: #7a8ba1;
    font-size: 11px;
  }

  strong {
    color: #26724d;
    font-size: 20px;

    &.invalid { color: #b34b46; }
  }
}

.reason-field { margin-top: 20px; }

.authorization {
  margin-top: 23px;
  padding: 19px;
  border: 1px solid #dce8f6;
  border-radius: 12px;
  background: #f5f9fe;
}

.authorization-heading {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  color: #2d659f;

  strong { font-size: 13px; }

  p {
    margin: 6px 0 0;
    color: #6f86a0;
    font-size: 11px;
    line-height: 1.6;
  }
}

.password-field {
  position: relative;
  display: flex;
  align-items: center;

  svg {
    position: absolute;
    left: 11px;
    color: #8495a9;
  }

  input { padding-left: 36px; }
}

.error {
  padding: 12px;
  margin: 18px 0 0;
  border-radius: 9px;
  background: #fff0f0;
  color: #a43b38;
  font-size: 12px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 11px;
  margin-top: 25px;
}

.primary-btn,
.secondary-btn {
  min-height: 44px;
  padding: 0 17px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.primary-btn {
  border: 0;
  background: #265b9c;
  color: white;
}

.secondary-btn {
  border: 1px solid #dce5f0;
  background: white;
  color: #597088;
}
</style>
