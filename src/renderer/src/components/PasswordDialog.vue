<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  KeyRound,
  ShieldCheck,
  Eye,
  EyeOff,
  X,
  LockKeyhole
} from 'lucide-vue-next'

type Modo = 'recuperar' | 'cambiar'

const props = defineProps<{
  abierto: boolean
  modo: Modo
}>()

const emit = defineEmits<{
  cerrar: []
  completado: []
}>()

const username = ref('')
const adminUsername = ref('')
const adminPassword = ref('')
const actual = ref('')
const nueva = ref('')
const confirmacion = ref('')

const mostrar = ref(false)
const procesando = ref(false)
const error = ref('')
const exito = ref(false)

const titulo = computed(() =>
  props.modo === 'recuperar'
    ? 'Recuperar contraseña'
    : 'Cambiar mi contraseña'
)

const descripcion = computed(() =>
  props.modo === 'recuperar'
    ? 'Un Administrador debe autorizar el restablecimiento.'
    : 'Verifica tu contraseña actual para establecer una nueva.'
)

function limpiar(): void {
  username.value = ''
  adminUsername.value = ''
  adminPassword.value = ''
  actual.value = ''
  nueva.value = ''
  confirmacion.value = ''
  mostrar.value = false
  error.value = ''
  exito.value = false
}

watch(
  () => [props.abierto, props.modo],
  () => limpiar()
)

function cerrar(): void {
  if (procesando.value) return

  limpiar()
  emit('cerrar')
}

async function guardar(): Promise<void> {
  if (procesando.value) return

  error.value = ''

  if (nueva.value.length < 8) {
    error.value =
      'La nueva contraseña debe tener al menos 8 caracteres.'
    return
  }

  if (nueva.value !== confirmacion.value) {
    error.value = 'Las contraseñas no coinciden.'
    return
  }

  procesando.value = true

  try {
    if (props.modo === 'recuperar') {
      await window.posAPI.restablecerPassword({
        username: username.value.trim(),
        adminUsername: adminUsername.value.trim(),
        adminPassword: adminPassword.value,
        nueva: nueva.value,
        confirmacion: confirmacion.value
      })
    } else {
      await window.posAPI.cambiarMiPassword({
        actual: actual.value,
        nueva: nueva.value,
        confirmacion: confirmacion.value
      })
    }

    exito.value = true
    adminPassword.value = ''
    actual.value = ''
    nueva.value = ''
    confirmacion.value = ''
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo actualizar la contraseña.'
  } finally {
    procesando.value = false
  }
}

function finalizar(): void {
  cerrar()
  emit('completado')
}
</script>

<template>
  <div
    v-if="abierto"
    class="password-overlay"
    @click.self="cerrar"
  >
    <section
      class="password-dialog"
      role="dialog"
      aria-modal="true"
      aria-labelledby="password-titulo"
    >
      <header class="dialog-header">
        <div class="dialog-icon">
          <KeyRound :size="24" />
        </div>

        <button
          type="button"
          class="close-btn"
          aria-label="Cerrar"
          :disabled="procesando"
          @click="cerrar"
        >
          <X :size="19" />
        </button>
      </header>

      <h2 id="password-titulo">{{ titulo }}</h2>
      <p class="description">{{ descripcion }}</p>

      <div v-if="exito" class="success-panel">
        <ShieldCheck :size="32" />
        <strong>Contraseña actualizada</strong>
        <p>
          {{
            modo === 'cambiar'
              ? 'Se cerró tu sesión. Inicia sesión con la nueva contraseña.'
              : 'La cuenta ya puede ingresar con su nueva contraseña.'
          }}
        </p>

        <button
          type="button"
          class="primary-btn"
          @click="finalizar"
        >
          Entendido
        </button>
      </div>

      <form
        v-else
        class="password-form"
        @submit.prevent="guardar"
      >
        <template v-if="modo === 'recuperar'">
          <label>
            Usuario que olvidó su contraseña
            <input
              v-model.trim="username"
              type="text"
              autocomplete="off"
              maxlength="100"
              placeholder="Nombre de usuario"
              required
            />
          </label>

          <div class="admin-section">
            <div class="admin-heading">
              <ShieldCheck :size="17" />
              Autorización de Administrador
            </div>

            <label>
              Usuario Administrador
              <input
                v-model.trim="adminUsername"
                type="text"
                autocomplete="off"
                maxlength="100"
                required
              />
            </label>

            <label>
              Contraseña del Administrador
              <input
                v-model="adminPassword"
                type="password"
                autocomplete="off"
                required
              />
            </label>
          </div>
        </template>

        <label v-else>
          Contraseña actual
          <input
            v-model="actual"
            type="password"
            autocomplete="current-password"
            required
          />
        </label>

        <label>
          Nueva contraseña
          <div class="password-input">
            <input
              v-model="nueva"
              :type="mostrar ? 'text' : 'password'"
              autocomplete="new-password"
              minlength="8"
              maxlength="128"
              required
            />

            <button
              type="button"
              class="visibility-btn"
              :aria-label="
                mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña'
              "
              @click="mostrar = !mostrar"
            >
              <EyeOff v-if="mostrar" :size="17" />
              <Eye v-else :size="17" />
            </button>
          </div>
        </label>

        <label>
          Confirmar nueva contraseña
          <input
            v-model="confirmacion"
            :type="mostrar ? 'text' : 'password'"
            autocomplete="new-password"
            minlength="8"
            maxlength="128"
            required
          />
        </label>

        <p class="hint">
          <LockKeyhole :size="15" />
          Utiliza al menos 8 caracteres. No compartas tu contraseña.
        </p>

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
            :disabled="procesando"
          >
            {{
              procesando
                ? 'Verificando...'
                : 'Guardar contraseña'
            }}
          </button>
        </footer>
      </form>
    </section>
  </div>
</template>

<style scoped lang="scss">
.password-overlay {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(9, 23, 43, 0.72);
  backdrop-filter: blur(6px);
}

.password-dialog {
  width: min(100%, 490px);
  max-height: calc(100vh - 48px);
  overflow-y: auto;
  padding: 30px;
  border: 1px solid #e0e8f2;
  border-radius: 18px;
  background: #fff;
  color: #233953;
  box-shadow: 0 30px 90px rgba(8, 24, 47, 0.3);
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  h2 {
    margin: 18px 0 8px;
    font-size: 24px;
    letter-spacing: -0.6px;
  }
}

.dialog-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.dialog-icon {
  display: grid;
  place-items: center;
  width: 52px;
  height: 52px;
  border-radius: 13px;
  background: #eaf3fd;
  color: #326fb0;
}

.close-btn,
.visibility-btn {
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #8190a5;
  cursor: pointer;
}

.close-btn {
  width: 35px;
  height: 35px;
  background: #f2f5f9;
}

.description {
  margin: 0 0 24px;
  color: #788ba1;
  font-size: 13px;
  line-height: 1.6;
}

.password-form {
  display: grid;
  gap: 17px;
}

label {
  display: grid;
  gap: 8px;
  font-size: 12px;
  font-weight: 650;
  color: #435974;

  input {
    width: 100%;
    min-height: 44px;
    padding: 0 13px;
    border: 1px solid #dce5f0;
    border-radius: 9px;
    outline: none;
    background: white;
    color: #263c55;
    font-size: 13px;

    &:focus {
      border-color: #4f8bc8;
      box-shadow: 0 0 0 3px rgba(79, 139, 200, 0.1);
    }
  }
}

.password-input {
  position: relative;

  input {
    padding-right: 45px;
  }

  .visibility-btn {
    position: absolute;
    top: 5px;
    right: 5px;
    width: 34px;
    height: 34px;
  }
}

.admin-section {
  display: grid;
  gap: 16px;
  padding: 18px;
  border: 1px solid #e2eaf4;
  border-radius: 11px;
  background: #f8fbff;
}

.admin-heading {
  display: flex;
  align-items: center;
  gap: 9px;
  color: #306ca7;
  font-size: 12px;
  font-weight: 800;
}

.hint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: #8291a4;
  font-size: 11px;
  line-height: 1.5;
}

.error {
  margin: 0;
  padding: 12px;
  border-radius: 8px;
  background: #fff0f0;
  color: #ad4141;
  font-size: 12px;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 9px;
}

.primary-btn,
.secondary-btn {
  min-height: 43px;
  padding: 0 15px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
}

.primary-btn {
  border: 0;
  background: #2864a5;
  color: white;
}

.secondary-btn {
  border: 1px solid #dce5ef;
  background: white;
  color: #59718b;
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.success-panel {
  display: grid;
  justify-items: center;
  gap: 13px;
  padding: 20px 0 5px;
  text-align: center;

  svg {
    color: #318452;
  }

  strong {
    font-size: 16px;
  }

  p {
    margin: 0;
    color: #7b8ba0;
    font-size: 12px;
    line-height: 1.6;
  }

  .primary-btn {
    width: 100%;
    margin-top: 15px;
  }
}
</style>
