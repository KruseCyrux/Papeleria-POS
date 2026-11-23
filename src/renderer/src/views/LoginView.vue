
<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Store,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldCheck,
  ShoppingCart,
  Package,
  Wallet,
  KeyRound
} from 'lucide-vue-next'

import PasswordDialog from '../components/PasswordDialog.vue'
import type { UsuarioSesion } from '../types/session'

// ==========================================
// EVENTOS
// ==========================================

const emit = defineEmits<{
  iniciarSesion: [usuario: UsuarioSesion]
}>()

// ==========================================
// ESTADOS
// ==========================================

const username = ref('')
const password = ref('')

const mostrarPassword = ref(false)
const mostrarRecuperacion = ref(false)

const procesando = ref(false)
const error = ref('')
const aviso = ref('')

// ==========================================
// VALIDACIONES
// ==========================================

const formularioValido = computed(() =>
  username.value.trim().length > 0 &&
  password.value.length > 0 &&
  !procesando.value
)

// ==========================================
// INICIAR SESIÓN
// ==========================================

async function iniciarSesion(): Promise<void> {
  if (!formularioValido.value) return

  procesando.value = true
  error.value = ''
  aviso.value = ''

  try {
    const usuario = await window.posAPI.iniciarSesion({
      username: username.value.trim(),
      password: password.value
    })

    password.value = ''

    // Envía al componente padre la sesión obtenida.
    emit('iniciarSesion', usuario as UsuarioSesion)
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible iniciar sesión.'

    password.value = ''
  } finally {
    procesando.value = false
  }
}

// ==========================================
// RECUPERACIÓN DE CONTRASEÑA
// ==========================================

function abrirRecuperacion(): void {
  if (procesando.value) return

  error.value = ''
  aviso.value = ''
  mostrarRecuperacion.value = true
}

function cerrarRecuperacion(): void {
  mostrarRecuperacion.value = false
}

function recuperacionCompletada(): void {
  mostrarRecuperacion.value = false
  password.value = ''

  aviso.value =
    'Contraseña actualizada. Ya puedes iniciar sesión con tus nuevas credenciales.'
}

// ==========================================
// INFORMACIÓN VISUAL
// ==========================================

const caracteristicas = [
  {
    titulo: 'Punto de venta',
    descripcion: 'Ventas, cobros y control de operaciones.',
    icono: ShoppingCart
  },
  {
    titulo: 'Inventario',
    descripcion: 'Productos, existencias y movimientos.',
    icono: Package
  },
  {
    titulo: 'Caja',
    descripcion: 'Aperturas, cierres y reportes.',
    icono: Wallet
  }
]
</script>

<template>
  <main class="login-page">
    <!-- ======================================
         PANEL DE PRESENTACIÓN
    ======================================= -->

    <section class="login-brand-panel">
      <div class="brand-background" />

      <header class="brand-header">
        <div class="brand-icon">
          <Store :size="24" :stroke-width="1.8" />
        </div>

        <div class="brand-info">
          <strong>Papelería POS</strong>
          <span>Sistema de gestión comercial</span>
        </div>
      </header>

      <div class="brand-content">
        <span class="brand-eyebrow">
          SISTEMA DE ESCRITORIO
        </span>

        <h1>
          Tu negocio,
          <span>en un solo lugar.</span>
        </h1>

        <p>
          Administra tus ventas, inventario y caja
          desde un entorno organizado, seguro y
          diseñado para el trabajo diario.
        </p>

        <div class="features-list">
          <div
            v-for="caracteristica in caracteristicas"
            :key="caracteristica.titulo"
            class="feature-item"
          >
            <div class="feature-icon">
              <component
                :is="caracteristica.icono"
                :size="19"
                :stroke-width="1.8"
              />
            </div>

            <div>
              <strong>
                {{ caracteristica.titulo }}
              </strong>

              <span>
                {{ caracteristica.descripcion }}
              </span>
            </div>
          </div>
        </div>
      </div>

      <footer class="brand-footer">
        <ShieldCheck :size="15" />
        Aplicación de escritorio · Datos locales
      </footer>
    </section>

    <!-- ======================================
         FORMULARIO DE ACCESO
    ======================================= -->

    <section class="login-form-panel">
      <div class="login-form-container">
        <div class="mobile-brand">
          <Store :size="24" />
          <strong>Papelería POS</strong>
        </div>

        <header class="form-heading">
          <div class="welcome-icon">
            <LockKeyhole
              :size="25"
              :stroke-width="1.8"
            />
          </div>

          <p class="eyebrow">
            BIENVENIDO DE NUEVO
          </p>

          <h2>Iniciar sesión</h2>

          <p>
            Ingresa tus credenciales para acceder
            al sistema de tu papelería.
          </p>
        </header>

        <form
          class="login-form"
          @submit.prevent="iniciarSesion"
        >
          <!-- USUARIO -->

          <label for="login-username">
            Nombre de usuario
          </label>

          <div class="input-wrapper">
            <UserRound :size="18" />

            <input
              id="login-username"
              v-model.trim="username"
              type="text"
              placeholder="Ingresa tu usuario"
              autocomplete="username"
              maxlength="100"
              :disabled="procesando"
              required
            />
          </div>

          <!-- CONTRASEÑA -->

          <div class="password-label-row">
            <label for="login-password">
              Contraseña
            </label>

            <button
              type="button"
              class="forgot-password"
              :disabled="procesando"
              @click="abrirRecuperacion"
            >
              <KeyRound :size="13" />
              ¿Olvidaste tu contraseña?
            </button>
          </div>

          <div class="input-wrapper">
            <LockKeyhole :size="18" />

            <input
              id="login-password"
              v-model="password"
              :type="
                mostrarPassword
                  ? 'text'
                  : 'password'
              "
              placeholder="Ingresa tu contraseña"
              autocomplete="current-password"
              :disabled="procesando"
              required
            />

            <button
              type="button"
              class="visibility-button"
              :disabled="procesando"
              :aria-label="
                mostrarPassword
                  ? 'Ocultar contraseña'
                  : 'Mostrar contraseña'
              "
              @click="
                mostrarPassword = !mostrarPassword
              "
            >
              <EyeOff
                v-if="mostrarPassword"
                :size="18"
              />

              <Eye
                v-else
                :size="18"
              />
            </button>
          </div>

          <!-- MENSAJES -->

          <p
            v-if="error"
            class="error-message"
            role="alert"
          >
            {{ error }}
          </p>

          <p
            v-if="aviso"
            class="success-message"
            role="status"
          >
            {{ aviso }}
          </p>

          <!-- BOTÓN -->

          <button
            type="submit"
            class="login-button"
            :disabled="!formularioValido"
          >
            <span>
              {{
                procesando
                  ? 'Verificando credenciales...'
                  : 'Iniciar sesión'
              }}
            </span>

            <ArrowRight
              v-if="!procesando"
              :size="19"
            />

            <span
              v-else
              class="loading-spinner"
            />
          </button>
        </form>

        <footer class="form-footer">
          <ShieldCheck :size="16" />

          <p>
            Acceso protegido mediante credenciales
            y permisos de usuario.
          </p>
        </footer>
      </div>

      <div class="bottom-label">
        Papelería POS · Gestión comercial
      </div>
    </section>

    <!-- ======================================
         RECUPERACIÓN DE CONTRASEÑA
    ======================================= -->

    <PasswordDialog
      :abierto="mostrarRecuperacion"
      modo="recuperar"
      @cerrar="cerrarRecuperacion"
      @completado="recuperacionCompletada"
    />
  </main>
</template>

<style scoped lang="scss">
.login-page {
  display: grid;
  grid-template-columns:
    minmax(400px, 0.95fr)
    minmax(420px, 1.05fr);
  width: 100%;
  min-height: 100vh;
  background: #f7f9fc;
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }
}

// ==========================================
// PANEL DE PRESENTACIÓN
// ==========================================

.login-brand-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-height: 100vh;
  padding: 37px 48px;
  overflow: hidden;
  isolation: isolate;
  color: white;

  background:
    radial-gradient(
      circle at 90% 15%,
      rgba(76, 143, 224, 0.25),
      transparent 35%
    ),
    linear-gradient(
      145deg,
      #163c70 0%,
      #0f284d 55%,
      #091b35 100%
    );

  &::before {
    content: '';
    position: absolute;
    z-index: -1;
    width: 450px;
    height: 450px;
    top: 25%;
    right: -220px;
    border: 1px solid rgba(255, 255, 255, 0.09);
    border-radius: 50%;
    box-shadow:
      0 0 0 70px rgba(255, 255, 255, 0.025),
      0 0 0 140px rgba(255, 255, 255, 0.015);
    pointer-events: none;
  }

  &::after {
    content: '';
    position: absolute;
    z-index: -1;
    width: 300px;
    height: 300px;
    left: -180px;
    bottom: -160px;
    border-radius: 50%;
    background: rgba(62, 130, 212, 0.12);
    filter: blur(55px);
    pointer-events: none;
  }
}

.brand-background {
  position: absolute;
  inset: 0;
  z-index: -1;
  background:
    linear-gradient(
      130deg,
      transparent 35%,
      rgba(255, 255, 255, 0.025) 50%,
      transparent 65%
    );
  pointer-events: none;
}

.brand-header {
  display: flex;
  align-items: center;
  gap: 13px;
}

.brand-icon {
  display: grid;
  place-items: center;
  width: 48px;
  height: 48px;
  border: 1px solid rgba(255, 255, 255, 0.19);
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.1);
  backdrop-filter: blur(8px);
}

.brand-info {
  display: grid;
  gap: 4px;

  strong {
    font-size: 16px;
    letter-spacing: -0.3px;
  }

  span {
    color: #a8bdd8;
    font-size: 11px;
  }
}

.brand-content {
  max-width: 490px;
  padding: 55px 0;

  h1 {
    margin: 15px 0 20px;
    font-size: clamp(35px, 3.5vw, 52px);
    line-height: 1.15;
    letter-spacing: -1.8px;
    font-weight: 800;

    span {
      display: block;
      color: #82bbff;
    }
  }

  > p {
    max-width: 420px;
    margin: 0;
    color: #b9cce2;
    font-size: 14px;
    line-height: 1.85;
  }
}

.brand-eyebrow {
  display: inline-flex;
  padding: 8px 12px;
  border: 1px solid rgba(131, 183, 247, 0.2);
  border-radius: 7px;
  background: rgba(92, 153, 227, 0.1);
  color: #9cc9ff;
  font-size: 10px;
  letter-spacing: 1.1px;
  font-weight: 800;
}

.features-list {
  display: grid;
  gap: 20px;
  margin-top: 44px;
}

.feature-item {
  display: flex;
  align-items: center;
  gap: 14px;

  > div:last-child {
    display: grid;
    gap: 5px;
  }

  strong {
    font-size: 12px;
  }

  span {
    color: #a9bed8;
    font-size: 11px;
    line-height: 1.6;
  }
}

.feature-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 43px;
  height: 43px;
  border: 1px solid rgba(145, 189, 246, 0.12);
  border-radius: 11px;
  background: rgba(120, 178, 243, 0.1);
  color: #a7cfff;
}

.brand-footer {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #8ca7c8;
  font-size: 11px;
}

// ==========================================
// FORMULARIO
// ==========================================

.login-form-panel {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 100vh;
  padding: 40px;
}

.login-form-container {
  width: min(100%, 420px);
}

.mobile-brand {
  display: none;
}

.form-heading {
  margin-bottom: 34px;

  h2 {
    margin: 12px 0 9px;
    color: #223954;
    font-size: 30px;
    font-weight: 800;
    letter-spacing: -1px;
  }

  > p:last-child {
    margin: 0;
    color: #8797aa;
    font-size: 13px;
    line-height: 1.75;
  }
}

.welcome-icon {
  display: grid;
  place-items: center;
  width: 55px;
  height: 55px;
  margin-bottom: 25px;
  border: 1px solid #dce8f7;
  border-radius: 14px;
  background: #eaf2fd;
  color: #336fae;
}

.eyebrow {
  margin: 0;
  color: #3677b9;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.2px;
}

.login-form {
  display: grid;
  gap: 12px;

  label {
    color: #425770;
    font-size: 12px;
    font-weight: 750;
  }
}

.input-wrapper {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 50px;
  padding: 0 14px;
  border: 1px solid #dae4f0;
  border-radius: 10px;
  background: white;
  color: #8a9bb0;
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;

  &:focus-within {
    border-color: #5c91ca;
    box-shadow: 0 0 0 4px rgba(72, 131, 196, 0.09);
  }

  > input {
    flex: 1;
    min-width: 0;
    height: 100%;
    border: 0;
    outline: none;
    background: transparent;
    color: #233a56;
    font-size: 13px;

    &::placeholder {
      color: #a2afbf;
    }
  }
}

.password-label-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-top: 13px;
}

.forgot-password {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: transparent;
  color: #3477b7;
  font-size: 11px;
  font-weight: 750;
  cursor: pointer;
  white-space: nowrap;

  &:hover {
    color: #23568a;
    text-decoration: underline;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.visibility-button {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: 7px;
  background: transparent;
  color: #8194aa;
  cursor: pointer;

  &:hover {
    background: #f0f5fa;
    color: #3972b3;
  }
}

.login-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  width: 100%;
  min-height: 50px;
  margin-top: 18px;
  padding: 0 20px;
  border: 0;
  border-radius: 10px;
  background: linear-gradient(135deg, #347bc0, #245a98);
  color: white;
  font-size: 13px;
  font-weight: 800;
  cursor: pointer;
  box-shadow: 0 10px 25px rgba(43, 101, 168, 0.19);
  transition:
    transform 0.2s ease,
    box-shadow 0.2s ease;

  &:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: 0 13px 28px rgba(43, 101, 168, 0.25);
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
}

.loading-spinner {
  width: 17px;
  height: 17px;
  border: 2px solid rgba(255, 255, 255, 0.25);
  border-top-color: white;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.error-message,
.success-message {
  margin: 8px 0 0;
  padding: 12px 14px;
  border-radius: 9px;
  font-size: 12px;
  line-height: 1.6;
}

.error-message {
  border: 1px solid #f2d6d6;
  background: #fff0f0;
  color: #ab4747;
}

.success-message {
  border: 1px solid #ccebd6;
  background: #ebf9ef;
  color: #277348;
}

.form-footer {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-top: 30px;
  padding: 18px;
  border: 1px solid #e8edf4;
  border-radius: 10px;
  background: #fff;
  color: #8798aa;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    color: #4a88bf;
  }

  p {
    margin: 0;
    font-size: 11px;
    line-height: 1.7;
  }
}

.bottom-label {
  position: absolute;
  bottom: 26px;
  color: #9daabd;
  font-size: 10px;
}

// ==========================================
// ADAPTACIÓN A VENTANAS PEQUEÑAS
// ==========================================

@media (max-width: 1000px) {
  .login-page {
    grid-template-columns:
      minmax(330px, 0.85fr)
      minmax(370px, 1.15fr);
  }

  .login-brand-panel {
    padding: 30px;
  }

  .login-form-panel {
    padding: 30px;
  }
}

@media (max-width: 760px) {
  .login-page {
    grid-template-columns: 1fr;
  }

  .login-brand-panel {
    display: none;
  }

  .login-form-panel {
    min-height: 100vh;
    padding: 35px 25px;
  }

  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 38px;
    color: #2e6eae;
    font-size: 15px;
  }

  .bottom-label {
    bottom: 18px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .login-page *,
  .login-page *::before,
  .login-page *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
