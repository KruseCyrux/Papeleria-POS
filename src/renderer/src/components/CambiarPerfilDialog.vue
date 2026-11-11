
<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import type { RolUsuario, UsuarioSesion } from '../types/session'
import {
  ArrowRightLeft,
  ShieldCheck,
  ShoppingCart,
  LockKeyhole,
  X
} from 'lucide-vue-next'

const props = defineProps<{
  usuario: UsuarioSesion
}>()

const emit = defineEmits<{
  cerrar: []
  actualizado: [sesion: UsuarioSesion]
}>()

const rolDestino = ref<RolUsuario>(
  props.usuario.rolActivo === 'ADMINISTRADOR'
    ? 'CAJERO'
    : 'ADMINISTRADOR'
)

const password = ref('')
const cargando = ref(false)
const error = ref('')
const passwordInput = ref<HTMLInputElement | null>(null)
const dialogo = ref<HTMLElement | null>(null)

const requierePassword = computed(
  () => rolDestino.value === 'ADMINISTRADOR' &&
    props.usuario.rolActivo !== 'ADMINISTRADOR'
)

const puedeCambiar = computed(
  () => props.usuario.roles.includes(rolDestino.value) &&
    props.usuario.rolActivo !== rolDestino.value
)

async function seleccionarRol(rol: RolUsuario): Promise<void> {
  if (!props.usuario.roles.includes(rol)) return

  rolDestino.value = rol
  password.value = ''
  error.value = ''

  if (requierePassword.value) {
    await nextTick()
    passwordInput.value?.focus()
  }
}

async function confirmar(): Promise<void> {
  if (cargando.value || !puedeCambiar.value) return

  error.value = ''

  if (requierePassword.value && !password.value) {
    error.value = 'Introduce la contraseña de tu cuenta.'
    return
  }

  cargando.value = true

  try {
    const sesion = await window.posAPI.cambiarRol({
      rol: rolDestino.value,
      ...(requierePassword.value
        ? { password: password.value }
        : {})
    })

    password.value = ''
    emit('actualizado', sesion)
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo cambiar el perfil.'
    password.value = ''
  } finally {
    cargando.value = false
  }
}

function cerrar(): void {
  if (cargando.value) return
  password.value = ''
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

  if (!elementos.length) return

  const primero = elementos[0]
  const ultimo = elementos[elementos.length - 1]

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

onMounted(() => {
  if (requierePassword.value) {
    passwordInput.value?.focus()
  } else {
    dialogo.value?.focus()
  }
})
</script>

<template>
  <div class="profile-overlay" @click.self="cerrar">
    <section
      ref="dialogo"
      class="profile-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-dialog-title"
      tabindex="-1"
      @keydown="manejarTeclado"
    >
      <header class="dialog-top">
        <div class="dialog-icon">
          <ArrowRightLeft :size="22" />
        </div>

        <button
          class="close-btn"
          type="button"
          aria-label="Cerrar"
          :disabled="cargando"
          @click="cerrar"
        >
          <X :size="19" />
        </button>
      </header>

      <h2 id="profile-dialog-title">
        Cambiar perfil de trabajo
      </h2>

      <p class="description">
        Elige el perfil que quieres utilizar.
        Los permisos disponibles se ajustarán
        al perfil activo.
      </p>

      <div class="profiles">
        <button
          v-for="rol in (['CAJERO', 'ADMINISTRADOR'] as const)"
          :key="rol"
          type="button"
          class="profile-option"
          :class="{
            selected: rolDestino === rol,
            unavailable: !usuario.roles.includes(rol)
          }"
          :disabled="cargando || !usuario.roles.includes(rol)"
          @click="seleccionarRol(rol)"
        >
          <span class="option-icon">
            <ShoppingCart v-if="rol === 'CAJERO'" :size="23" />
            <ShieldCheck v-else :size="23" />
          </span>

          <span class="option-info">
            <strong>
              {{ rol === 'CAJERO' ? 'Cajero' : 'Administrador' }}
            </strong>
            <small>
              {{
                rol === 'CAJERO'
                  ? 'Ventas y operaciones de caja'
                  : 'Gestión y administración'
              }}
            </small>
          </span>

          <span
            v-if="usuario.rolActivo === rol"
            class="current-pill"
          >
            Actual
          </span>
        </button>
      </div>

      <form @submit.prevent="confirmar">
        <div v-if="requierePassword" class="password-section">
          <div class="security-note">
            <LockKeyhole :size="18" />
            Confirma tu identidad para activar
            el perfil Administrador.
          </div>

          <label for="change-role-password">
            Contraseña de tu cuenta
          </label>

          <input
            id="change-role-password"
            ref="passwordInput"
            v-model="password"
            type="password"
            autocomplete="current-password"
            placeholder="Introduce tu contraseña"
            required
          />
        </div>

        <div v-if="error" class="error" role="alert">
          {{ error }}
        </div>

        <footer class="dialog-actions">
          <button
            class="cancel-btn"
            type="button"
            :disabled="cargando"
            @click="cerrar"
          >
            Cancelar
          </button>

          <button
            class="confirm-btn"
            type="submit"
            :disabled="cargando || !puedeCambiar"
          >
            {{ cargando ? 'Verificando...' : 'Cambiar perfil' }}
          </button>
        </footer>
      </form>
    </section>
  </div>
</template>

<style scoped lang="scss">
.profile-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  padding: 28px;
  background: rgba(10, 25, 45, 0.62);
  backdrop-filter: blur(5px);
}

.profile-dialog {
  width: min(100%, 590px);
  max-height: calc(100vh - 56px);
  overflow-y: auto;
  padding: 32px;
  border: 1px solid #e2e9f3;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 28px 80px rgba(9, 25, 46, 0.25);
  color: #22354f;
  font-family: Inter, system-ui, sans-serif;

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }
}

.dialog-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.dialog-icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border-radius: 13px;
  background: #e8f1fc;
  color: #2865a7;
}

.close-btn {
  display: grid;
  place-items: center;
  width: 35px;
  height: 35px;
  border: 0;
  border-radius: 9px;
  background: #f1f4f8;
  color: #60718a;
  cursor: pointer;
}

h2 {
  margin: 21px 0 9px;
  font-size: 24px;
  letter-spacing: -0.6px;
}

.description {
  margin: 0 0 25px;
  color: #718198;
  font-size: 13px;
  line-height: 1.7;
}

.profiles {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 13px;
}

.profile-option {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 13px;
  min-height: 150px;
  padding: 18px;
  border: 1px solid #dee7f2;
  border-radius: 12px;
  background: #fff;
  text-align: left;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background 0.2s ease;

  &:hover:not(:disabled) {
    border-color: #8fb5e2;
  }

  &.selected {
    border-color: #3276bd;
    background: #f1f7ff;
    box-shadow: 0 0 0 2px rgba(50, 118, 189, 0.09);
  }

  &.unavailable {
    opacity: 0.42;
    cursor: not-allowed;
  }
}

.option-icon {
  color: #2c6bad;
}

.option-info {
  display: grid;
  gap: 6px;

  strong {
    font-size: 13px;
  }

  small {
    color: #8190a4;
    font-size: 11px;
    line-height: 1.5;
  }
}

.current-pill {
  position: absolute;
  right: 12px;
  top: 13px;
  padding: 4px 7px;
  border-radius: 5px;
  background: #dce9f8;
  color: #285d96;
  font-size: 10px;
}

.password-section {
  display: grid;
  gap: 10px;
  margin-top: 25px;

  label {
    font-size: 12px;
    font-weight: 650;
  }

  input {
    width: 100%;
    height: 46px;
    padding: 0 14px;
    border: 1px solid #dbe4ef;
    border-radius: 9px;
    outline: none;
    font-size: 13px;

    &:focus {
      border-color: #3b7fc6;
      box-shadow: 0 0 0 3px rgba(59, 127, 198, 0.11);
    }
  }
}

.security-note {
  display: flex;
  align-items: center;
  gap: 10px;
  color: #527496;
  font-size: 12px;
  line-height: 1.5;
}

.error {
  margin-top: 16px;
  padding: 12px 14px;
  border-radius: 9px;
  background: #fff0f0;
  color: #a93030;
  font-size: 12px;
}

.dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 28px;

  button {
    min-height: 44px;
    padding: 0 20px;
    border-radius: 9px;
    font-size: 12px;
    font-weight: 650;
    cursor: pointer;

    &:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
  }
}

.cancel-btn {
  border: 1px solid #dce5f0;
  background: #fff;
  color: #526680;
}

.confirm-btn {
  border: 0;
  background: #265b9c;
  color: #fff;

  &:hover:not(:disabled) {
    background: #194779;
  }
}
</style>
