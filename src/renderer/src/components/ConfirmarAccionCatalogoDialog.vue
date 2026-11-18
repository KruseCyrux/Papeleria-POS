<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref
} from 'vue'
import {
  X,
  ShieldAlert,
  ShieldCheck,
  Power,
  PowerOff,
  Trash2,
  LockKeyhole
} from 'lucide-vue-next'
import type { ProductoCatalogo } from '../types/catalogo'

type AccionCatalogo = 'ACTIVAR' | 'DESACTIVAR' | 'ELIMINAR'

const props = defineProps<{
  producto: ProductoCatalogo
  accion: AccionCatalogo
}>()

const emit = defineEmits<{
  cerrar: []
  completado: [mensaje: string]
}>()

const procesando = ref(false)
const error = ref('')
const codigoConfirmacion = ref('')
const username = ref('')
const password = ref('')
const dialogo = ref<HTMLElement | null>(null)

const eliminando = computed(
  () => props.accion === 'ELIMINAR'
)

const titulo = computed(() => {
  switch (props.accion) {
    case 'ACTIVAR':
      return 'Activar registro'
    case 'DESACTIVAR':
      return 'Desactivar registro'
    default:
      return 'Eliminar definitivamente'
  }
})

const mensaje = computed(() => {
  switch (props.accion) {
    case 'ACTIVAR':
      return 'Este producto o servicio volverá a estar disponible para las operaciones del sistema.'
    case 'DESACTIVAR':
      return 'Dejará de estar disponible para nuevas operaciones. Su información e historial se conservarán.'
    default:
      return 'Esta acción elimina definitivamente el registro, siempre que no tenga operaciones ni dependencias históricas.'
  }
})

const codigoCoincide = computed(
  () =>
    codigoConfirmacion.value.trim().toLowerCase() ===
    props.producto.codigo.toLowerCase()
)

const puedeConfirmar = computed(() => {
  if (procesando.value) return false
  if (!eliminando.value) return true

  return (
    codigoCoincide.value &&
    username.value.trim().length > 0 &&
    password.value.length > 0
  )
})

function cerrar(): void {
  if (procesando.value) return

  password.value = ''
  emit('cerrar')
}

async function confirmar(): Promise<void> {
  if (!puedeConfirmar.value) return

  error.value = ''
  procesando.value = true

  try {
    if (eliminando.value) {
      await window.posAPI.eliminarCatalogo({
        productoId: props.producto.id,
        codigoConfirmacion: codigoConfirmacion.value,
        autorizador: {
          username: username.value.trim(),
          password: password.value
        }
      })

      emit(
        'completado',
        'Registro eliminado definitivamente y operación auditada.'
      )
    } else {
      const activar = props.accion === 'ACTIVAR'

      await window.posAPI.cambiarEstadoCatalogo({
        productoId: props.producto.id,
        activo: activar
      })

      emit(
        'completado',
        activar
          ? 'Registro activado correctamente.'
          : 'Registro desactivado correctamente.'
      )
    }
  } catch (err) {
    error.value =
      err instanceof Error
        ? err.message
        : 'No se pudo completar la operación.'
  } finally {
    password.value = ''
    procesando.value = false
  }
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
      'button:not(:disabled), input:not(:disabled)'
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
  document.body.style.overflow = 'hidden'
})

onUnmounted(() => {
  password.value = ''
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="overlay" @click.self="cerrar">
    <section
      ref="dialogo"
      class="dialogo"
      role="dialog"
      aria-modal="true"
      aria-labelledby="accion-titulo"
      tabindex="-1"
      @keydown="manejarTeclado"
    >
      <header class="cabecera">
        <div
          class="icono-accion"
          :class="{
            eliminar: eliminando,
            desactivar: accion === 'DESACTIVAR'
          }"
        >
          <Trash2 v-if="eliminando" :size="23" />
          <PowerOff
            v-else-if="accion === 'DESACTIVAR'"
            :size="23"
          />
          <Power v-else :size="23" />
        </div>

        <button
          type="button"
          class="cerrar"
          aria-label="Cerrar diálogo"
          :disabled="procesando"
          @click="cerrar"
        >
          <X :size="19" />
        </button>
      </header>

      <h2 id="accion-titulo">{{ titulo }}</h2>
      <p class="descripcion">{{ mensaje }}</p>

      <div class="producto">
        <div class="producto-icono">
          {{
            producto.tipo === 'PRODUCTO'
              ? 'P'
              : 'S'
          }}
        </div>

        <div class="producto-info">
          <strong>{{ producto.nombre }}</strong>
          <span>{{ producto.codigo }}</span>
          <small>
            {{
              producto.tipo === 'PRODUCTO'
                ? 'Producto físico'
                : 'Servicio'
            }}
          </small>
        </div>
      </div>

      <div v-if="eliminando" class="advertencia">
        <ShieldAlert :size="19" />

        <p>
          Si existen ventas, compras, movimientos de
          inventario, conteos o dependencias, SQLite
          rechazará la eliminación. En esos casos,
          utiliza Desactivar.
        </p>
      </div>

      <form @submit.prevent="confirmar">
        <div v-if="eliminando" class="autorizacion">
          <div class="autorizacion-titulo">
            <ShieldCheck :size="21" />
            <div>
              <strong>Verificación administrativa</strong>
              <p>
                Confirma el código y proporciona las
                credenciales de un Administrador activo.
              </p>
            </div>
          </div>

          <label>
            Código del registro
            <input
              v-model="codigoConfirmacion"
              type="text"
              autocomplete="off"
              :placeholder="producto.codigo"
              required
            />
          </label>

          <div class="campos">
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

        <footer class="acciones">
          <button
            type="button"
            class="secundario"
            :disabled="procesando"
            @click="cerrar"
          >
            Cancelar
          </button>

          <button
            type="submit"
            class="principal"
            :class="{ peligro: eliminando }"
            :disabled="!puedeConfirmar"
          >
            {{
              procesando
                ? 'Procesando...'
                : eliminando
                  ? 'Eliminar definitivamente'
                  : accion === 'ACTIVAR'
                    ? 'Confirmar activación'
                    : 'Confirmar desactivación'
            }}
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
  padding: 28px;
  background: rgba(11, 25, 44, 0.65);
  backdrop-filter: blur(5px);
}

.dialogo {
  width: min(100%, 600px);
  max-height: calc(100vh - 56px);
  overflow-y: auto;
  padding: 31px;
  border: 1px solid #e1e8f2;
  border-radius: 17px;
  background: #fff;
  color: #263951;
  box-shadow: 0 28px 85px rgba(10, 25, 46, 0.3);
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }
}

.cabecera {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.icono-accion {
  display: grid;
  place-items: center;
  width: 49px;
  height: 49px;
  border-radius: 13px;
  background: #e7f5ec;
  color: #247d50;

  &.desactivar {
    background: #fff3e3;
    color: #ad752a;
  }

  &.eliminar {
    background: #ffefed;
    color: #b54742;
  }
}

.cerrar {
  display: grid;
  place-items: center;
  width: 35px;
  height: 35px;
  border: none;
  border-radius: 9px;
  background: #f0f3f8;
  color: #61728a;
  cursor: pointer;
}

h2 {
  margin: 20px 0 9px;
  font-size: 24px;
  letter-spacing: -0.6px;
}

.descripcion {
  margin: 0 0 22px;
  color: #718198;
  font-size: 13px;
  line-height: 1.7;
}

.producto {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px;
  border: 1px solid #e3eaf3;
  border-radius: 12px;
  background: #f8fafd;
}

.producto-icono {
  display: grid;
  place-items: center;
  width: 43px;
  height: 43px;
  border-radius: 11px;
  background: #e2edfa;
  color: #2b619c;
  font-size: 17px;
  font-weight: 800;
}

.producto-info {
  display: grid;
  gap: 4px;

  strong {
    font-size: 13px;
  }

  span {
    color: #376da8;
    font-size: 12px;
  }

  small {
    color: #8797a9;
    font-size: 11px;
  }
}

.advertencia {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  margin-top: 18px;
  padding: 14px;
  border-radius: 10px;
  background: #fff4e7;
  color: #946122;

  svg {
    flex-shrink: 0;
  }

  p {
    margin: 0;
    font-size: 12px;
    line-height: 1.65;
  }
}

.autorizacion {
  display: grid;
  gap: 17px;
  margin-top: 21px;
  padding: 20px;
  border: 1px solid #dce8f6;
  border-radius: 12px;
  background: #f6f9fe;
}

.autorizacion-titulo {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  color: #28649f;

  strong {
    font-size: 13px;
  }

  p {
    margin: 6px 0 0;
    color: #6582a0;
    font-size: 11px;
    line-height: 1.6;
  }
}

label {
  display: grid;
  gap: 8px;
  color: #3b4e65;
  font-size: 12px;
  font-weight: 650;
}

.campos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

input {
  width: 100%;
  min-width: 0;
  height: 44px;
  padding: 0 12px;
  border: 1px solid #dbe5f0;
  border-radius: 9px;
  outline: none;
  background: #fff;
  color: #263951;
  font-size: 12px;

  &:focus {
    border-color: #4c87c5;
    box-shadow: 0 0 0 3px rgba(76, 135, 197, 0.12);
  }
}

.password-field {
  position: relative;
  display: flex;
  align-items: center;

  svg {
    position: absolute;
    left: 12px;
    color: #8297b0;
    pointer-events: none;
  }

  input {
    padding-left: 37px;
  }
}

.error {
  margin: 17px 0 0;
  padding: 13px;
  border-radius: 9px;
  background: #fff0f0;
  color: #a53030;
  font-size: 12px;
}

.acciones {
  display: flex;
  justify-content: flex-end;
  gap: 11px;
  margin-top: 26px;
}

.acciones button {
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

.secundario {
  border: 1px solid #dce4ef;
  background: white;
  color: #536880;
}

.principal {
  border: none;
  background: #265b9c;
  color: white;

  &.peligro {
    background: #b54742;
  }
}
</style>
