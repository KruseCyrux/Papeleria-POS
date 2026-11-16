
<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import {
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
  X,
  LockKeyhole
} from 'lucide-vue-next'
import type { RolUsuario } from '../types/session'

interface UsuarioEstado {
  id: number
  nombre: string
  username: string
  activo: boolean
  roles: RolUsuario[]
}

const props = defineProps<{
  usuario: UsuarioEstado
}>()

const emit = defineEmits<{
  cerrar: []
  actualizado: []
}>()

const guardando = ref(false)
const error = ref('')
const usernameAutorizador = ref('')
const passwordAutorizador = ref('')
const dialogo = ref<HTMLElement | null>(null)

const nuevoEstado = computed(() => !props.usuario.activo)

const esAdministrador = computed(() =>
  props.usuario.roles.includes('ADMINISTRADOR')
)

const requiereAutorizacion = computed(() =>
  nuevoEstado.value && esAdministrador.value
)

const titulo = computed(() =>
  nuevoEstado.value ? 'Activar usuario' : 'Desactivar usuario'
)

async function confirmar(): Promise<void> {
  if (guardando.value) return

  error.value = ''

  if (
    requiereAutorizacion.value &&
    (!usernameAutorizador.value.trim() || !passwordAutorizador.value)
  ) {
    error.value = 'Introduce las credenciales del Administrador.'
    return
  }

  guardando.value = true

  try {
    await window.posAPI.cambiarEstadoUsuario({
      usuarioId: props.usuario.id,
      activo: nuevoEstado.value,
      ...(requiereAutorizacion.value
        ? {
            autorizador: {
              username: usernameAutorizador.value.trim(),
              password: passwordAutorizador.value
            }
          }
        : {})
    })

    passwordAutorizador.value = ''
    emit('actualizado')
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo modificar el estado de la cuenta.'

    passwordAutorizador.value = ''
  } finally {
    guardando.value = false
  }
}

function cerrar(): void {
  if (guardando.value) return
  passwordAutorizador.value = ''
  emit('cerrar')
}

function manejarTeclado(event: KeyboardEvent): void {
  if (event.key === 'Escape') {
    event.preventDefault()
    cerrar()
  }

  if (event.key !== 'Tab' || !dialogo.value) return

  const elementos = Array.from(
    dialogo.value.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled)'
    )
  )

  const primero = elementos[0]
  const ultimo = elementos[elementos.length - 1]

  if (!primero || !ultimo) return

  if (event.shiftKey && document.activeElement === primero) {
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
      aria-labelledby="estado-titulo"
      tabindex="-1"
      @keydown="manejarTeclado"
    >
      <header class="dialog-header">
        <div
          class="dialog-icon"
          :class="{ danger: !nuevoEstado }"
        >
          <UserCheck v-if="nuevoEstado" :size="24" />
          <UserX v-else :size="24" />
        </div>

        <button
          type="button"
          class="close-button"
          aria-label="Cerrar"
          :disabled="guardando"
          @click="cerrar"
        >
          <X :size="19" />
        </button>
      </header>

      <h2 id="estado-titulo">{{ titulo }}</h2>

      <p class="description">
        {{
          nuevoEstado
            ? 'Esta cuenta podrá volver a iniciar sesión y utilizar los roles que tiene asignados.'
            : 'La cuenta dejará de tener acceso al sistema. Sus registros históricos se conservarán.'
        }}
      </p>

      <div class="user-detail">
        <div class="user-avatar">
          {{ usuario.nombre.charAt(0).toUpperCase() }}
        </div>

        <div>
          <strong>{{ usuario.nombre }}</strong>
          <span>@{{ usuario.username }}</span>
        </div>

        <span class="state-tag">
          {{ usuario.activo ? 'Activo' : 'Inactivo' }}
        </span>
      </div>

      <div
        v-if="!nuevoEstado"
        class="notice"
      >
        <ShieldAlert :size="18" />
        <p>
          Se conservará la auditoría de esta operación.
          No se permite desactivar al último Administrador activo.
        </p>
      </div>

      <form @submit.prevent="confirmar">
        <div
          v-if="requiereAutorizacion"
          class="authorization"
        >
          <div class="authorization-heading">
            <ShieldCheck :size="20" />

            <div>
              <strong>Autorización administrativa</strong>
              <p>
                Reactivar una cuenta Administradora requiere
                verificar las credenciales de un Administrador activo.
              </p>
            </div>
          </div>

          <div class="fields">
            <label>
              Username del Administrador
              <input
                v-model.trim="usernameAutorizador"
                type="text"
                autocomplete="off"
                placeholder="Username del autorizador"
                required
              />
            </label>

            <label>
              Contraseña del Administrador
              <div class="password-field">
                <LockKeyhole :size="17" />
                <input
                  v-model="passwordAutorizador"
                  type="password"
                  autocomplete="off"
                  placeholder="Contraseña"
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
            class="secondary-button"
            :disabled="guardando"
            @click="cerrar"
          >
            Cancelar
          </button>

          <button
            type="submit"
            class="primary-button"
            :class="{ danger: !nuevoEstado }"
            :disabled="guardando"
          >
            {{
              guardando
                ? 'Procesando...'
                : nuevoEstado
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
  z-index: 1300;
  display: grid;
  place-items: center;
  padding: 28px;
  background: rgba(12, 27, 48, 0.62);
  backdrop-filter: blur(5px);
}

.dialog {
  width: min(100%, 570px);
  max-height: calc(100vh - 56px);
  overflow-y: auto;
  padding: 32px;
  border: 1px solid #e0e8f2;
  border-radius: 18px;
  background: #fff;
  color: #263951;
  box-shadow: 0 28px 80px rgba(10, 25, 46, 0.25);
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }
}

.dialog-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
}

.dialog-icon {
  display: grid;
  place-items: center;
  width: 49px;
  height: 49px;
  border-radius: 13px;
  background: #e7f5ec;
  color: #268052;

  &.danger {
    background: #fff0ee;
    color: #b34e46;
  }
}

.close-button {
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

.description {
  margin: 0 0 22px;
  color: #748399;
  font-size: 13px;
  line-height: 1.7;
}

.user-detail {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px;
  border: 1px solid #e3eaf3;
  border-radius: 12px;
  background: #f8fafd;

  > div:nth-child(2) {
    display: grid;
    flex: 1;
    gap: 5px;

    strong {
      font-size: 13px;
    }

    span {
      font-size: 11px;
      color: #7989a0;
    }
  }
}

.user-avatar {
  display: grid;
  place-items: center;
  width: 42px;
  height: 42px;
  border-radius: 11px;
  background: #e2edfa;
  color: #2b619c;
  font-size: 17px;
  font-weight: 750;
}

.state-tag {
  padding: 6px 10px;
  border-radius: 7px;
  background: #e9eff7;
  color: #647790;
  font-size: 11px;
}

.notice {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 17px;
  padding: 14px;
  border-radius: 10px;
  background: #fff6eb;
  color: #96662c;

  p {
    margin: 0;
    font-size: 12px;
    line-height: 1.6;
  }
}

.authorization {
  margin-top: 21px;
  padding: 19px;
  border: 1px solid #dbe8f7;
  border-radius: 12px;
  background: #f5f9ff;
}

.authorization-heading {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  color: #2b629d;

  > div {
    flex: 1;
  }

  strong {
    font-size: 13px;
  }

  p {
    margin: 6px 0 0;
    color: #617f9e;
    font-size: 11px;
    line-height: 1.6;
  }
}

.fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 15px;
  margin-top: 20px;

  label {
    display: grid;
    gap: 9px;
    min-width: 0;
    color: #41536a;
    font-size: 11px;
    font-weight: 650;
  }

  input {
    width: 100%;
    height: 44px;
    min-width: 0;
    padding: 0 12px;
    border: 1px solid #d9e4f0;
    border-radius: 9px;
    outline: none;
    background: white;
    font-size: 12px;
    color: #293b53;

    &:focus {
      border-color: #4b85c4;
      box-shadow: 0 0 0 3px rgba(75, 133, 196, 0.12);
    }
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

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 11px;
  margin-top: 27px;

  button {
    min-height: 44px;
    padding: 0 18px;
    border-radius: 9px;
    font-size: 12px;
    font-weight: 700;
    cursor: pointer;

    &:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
  }
}

.secondary-button {
  border: 1px solid #dce4ef;
  background: #fff;
  color: #536880;
}

.primary-button {
  border: none;
  background: #265b9c;
  color: white;

  &.danger {
    background: #b34e46;
  }

  &:hover:not(:disabled) {
    filter: brightness(0.92);
  }
}
</style>
