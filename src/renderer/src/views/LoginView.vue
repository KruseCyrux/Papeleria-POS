
<script setup lang="ts">
import { computed, ref } from 'vue'

import {
  Store,
  UserRound,
  UserRoundPlus,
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
// PROPIEDADES
// ==========================================

const props = withDefaults(
  defineProps<{
    avisoConfiguracion?: string
    verificandoConfiguracion?: boolean
  }>(),
  {
    avisoConfiguracion: '',
    verificandoConfiguracion: false
  }
)

// ==========================================
// EVENTOS
// ==========================================

const emit = defineEmits<{
  iniciarSesion: [usuario: UsuarioSesion]
  configurarAdministrador: []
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

const ocupado = computed(() =>
  procesando.value ||
  props.verificandoConfiguracion
)

const formularioValido = computed(() =>
  username.value.trim().length > 0 &&
  password.value.length > 0 &&
  !ocupado.value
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
// CONFIGURACIÓN INICIAL
// ==========================================

function configurarAdministrador(): void {
  if (
    ocupado.value ||
    mostrarRecuperacion.value
  ) {
    return
  }

  error.value = ''
  aviso.value = ''
  password.value = ''
  mostrarPassword.value = false

  // App.vue comprobará si existen usuarios
  // antes de permitir el acceso a la configuración.

  emit('configurarAdministrador')
}

// ==========================================
// RECUPERACIÓN DE CONTRASEÑA
// ==========================================

function abrirRecuperacion(): void {
  if (ocupado.value) return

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
              :disabled="ocupado"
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
              :disabled="ocupado"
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
              :disabled="ocupado"
              required
            />

            <button
              type="button"
              class="visibility-button"
              :disabled="ocupado"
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

          <!-- BOTÓN DE INICIO DE SESIÓN -->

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

        <!-- ======================================
             CONFIGURACIÓN INICIAL
        ======================================= -->

        <section
          class="initial-setup"
          aria-labelledby="initial-setup-title"
        >
          <div class="setup-divider">
            <span>CONFIGURACIÓN INICIAL</span>
          </div>

          <div class="setup-card">
            <div class="setup-card-header">
              <div class="setup-icon">
                <UserRoundPlus
                  :size="21"
                  :stroke-width="1.8"
                />
              </div>

              <div class="setup-description">
                <h3 id="initial-setup-title">
                  ¿Necesitas configurar el sistema?
                </h3>

                <p>
                  Si es una instalación nueva o todavía
                  no existen usuarios registrados,
                  configura la cuenta del primer
                  administrador.
                </p>
              </div>
            </div>

            <button
              type="button"
              class="setup-button"
              :disabled="ocupado || mostrarRecuperacion"
              :aria-busy="verificandoConfiguracion"
              @click="configurarAdministrador"
            >
              <span>
                {{
                  verificandoConfiguracion
                    ? 'Comprobando configuración...'
                    : 'Configurar administrador'
                }}
              </span>

              <span
                v-if="verificandoConfiguracion"
                class="setup-spinner"
                aria-hidden="true"
              />

              <ArrowRight
                v-else
                :size="16"
                :stroke-width="2"
              />
            </button>

            <div class="setup-security">
              <ShieldCheck :size="14" />

              <span>
                Disponible únicamente cuando no
                existen usuarios registrados.
              </span>
            </div>
          </div>

          <p
            v-if="avisoConfiguracion"
            class="configuration-message"
            role="status"
          >
            {{ avisoConfiguracion }}
          </p>
        </section>

        <!-- ======================================
             INFORMACIÓN DE SEGURIDAD
        ======================================= -->

        <footer class="form-footer">
          <ShieldCheck :size="16" />

          <p>
            Acceso protegido mediante credenciales
            y permisos de usuario.
          </p>
        </footer>
      </div>

      <div class="bottom-label">
        Papelería POS · Gestión comercial · v2.0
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
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 100vh;
  padding: 32px 40px 22px;
}

.login-form-container {
  width: min(100%, 420px);
  margin: auto 0;
}

.mobile-brand {
  display: none;
}

.form-heading {
  margin-bottom: 26px;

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
  margin-bottom: 20px;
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

    &:disabled {
      cursor: not-allowed;
      opacity: 0.7;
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

  &:hover:not(:disabled) {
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

  &:hover:not(:disabled) {
    background: #f0f5fa;
    color: #3972b3;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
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

// ==========================================
// MENSAJES DE AUTENTICACIÓN
// ==========================================

.error-message,
.success-message {
  margin: 8px 0 0;
  padding: 12px 14px;
  border-radius: 9px;
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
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

// ==========================================
// CONFIGURACIÓN INICIAL
// ==========================================

.initial-setup {
  display: grid;
  gap: 14px;
  margin-top: 25px;
}

.setup-divider {
  display: flex;
  align-items: center;
  gap: 12px;

  span {
    flex-shrink: 0;
    color: #899aaf;
    font-size: 9px;
    font-weight: 750;
    letter-spacing: 1px;
  }

  &::before,
  &::after {
    content: '';
    flex: 1;
    height: 1px;
    background: #dfe7f1;
  }
}

.setup-card {
  position: relative;
  display: grid;
  gap: 13px;
  padding: 16px;
  overflow: hidden;
  isolation: isolate;
  border: 1px solid #dce6f3;
  border-radius: 13px;
  background: linear-gradient(
    145deg,
    #ffffff 0%,
    #f2f7fd 100%
  );
  transition:
    border-color 0.25s ease,
    box-shadow 0.25s ease;

  &::before {
    content: '';
    position: absolute;
    z-index: -1;
    top: -65px;
    right: -65px;
    width: 150px;
    height: 150px;
    border-radius: 50%;
    background: rgba(67, 130, 201, 0.07);
    filter: blur(25px);
    pointer-events: none;
  }

  &:hover {
    border-color: #c3d7ed;
    box-shadow: 0 5px 18px rgba(38, 91, 156, 0.05);
  }
}

.setup-card-header {
  display: flex;
  align-items: flex-start;
  gap: 12px;
}

.setup-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 41px;
  height: 41px;
  border: 1px solid #d8e6f8;
  border-radius: 11px;
  background: #e7f0fc;
  color: #3477b7;
}

.setup-description {
  flex: 1;
  min-width: 0;

  h3 {
    margin: 0 0 6px;
    color: #294766;
    font-size: 12px;
    font-weight: 750;
    line-height: 1.5;
  }

  p {
    margin: 0;
    color: #788ba2;
    font-size: 11px;
    line-height: 1.7;
  }
}

.setup-button {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  width: 100%;
  min-height: 42px;
  padding: 10px 14px;
  overflow: hidden;
  isolation: isolate;
  border: 1px solid #c8daef;
  border-radius: 9px;
  background: #ffffff;
  color: #2c68a6;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
  transition:
    border-color 0.2s ease,
    background 0.2s ease,
    transform 0.2s ease,
    box-shadow 0.2s ease;

  &::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    background: linear-gradient(
      110deg,
      transparent 20%,
      rgba(81, 143, 215, 0.09) 50%,
      transparent 80%
    );
    transform: translateX(-100%);
    transition: transform 0.65s ease;
    pointer-events: none;
  }

  svg {
    flex-shrink: 0;
    transition: transform 0.2s ease;
  }

  &:hover:not(:disabled) {
    transform: translateY(-1px);
    border-color: #8cb4df;
    background: #f5f9ff;
    box-shadow: 0 5px 14px rgba(38, 91, 156, 0.08);

    &::before {
      transform: translateX(100%);
    }

    svg {
      transform: translateX(3px);
    }
  }

  &:focus-visible {
    outline: 3px solid rgba(52, 119, 183, 0.25);
    outline-offset: 3px;
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
}

.setup-spinner {
  flex-shrink: 0;
  width: 15px;
  height: 15px;
  border: 2px solid #d8e6f8;
  border-top-color: #3477b7;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.setup-security {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  color: #8192a7;

  svg {
    flex-shrink: 0;
    margin-top: 1px;
    color: #6392bd;
  }

  span {
    font-size: 10px;
    line-height: 1.6;
  }
}

.configuration-message {
  margin: 0;
  padding: 12px 14px;
  border: 1px solid #d4e3f5;
  border-radius: 9px;
  background: #edf4fd;
  color: #345d8b;
  font-size: 12px;
  line-height: 1.7;
  overflow-wrap: anywhere;
}

// ==========================================
// INFORMACIÓN DE SEGURIDAD
// ==========================================

.form-footer {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  margin-top: 20px;
  padding: 13px 15px;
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
  flex-shrink: 0;
  margin-top: 24px;
  color: #9daabd;
  font-size: 10px;
  text-align: center;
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
    padding: 35px 25px 20px;
  }

  .mobile-brand {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 30px;
    color: #2e6eae;
    font-size: 15px;
  }

  .bottom-label {
    margin-top: 20px;
  }
}

@media (max-height: 800px) {
  .login-form-panel {
    padding-top: 24px;
    padding-bottom: 18px;
  }

  .form-heading {
    margin-bottom: 20px;
  }

  .welcome-icon {
    width: 46px;
    height: 46px;
    margin-bottom: 14px;
  }

  .initial-setup {
    margin-top: 20px;
  }

  .form-footer {
    margin-top: 16px;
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
