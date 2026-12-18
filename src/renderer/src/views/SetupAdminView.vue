<script setup lang="ts">
import { ref, onMounted } from 'vue'

import {
  ArrowLeft,
  ArrowRight,
  ShieldCheck,
  UserRoundPlus,
  RefreshCw,
  CircleCheck,
  CircleAlert
} from 'lucide-vue-next'

// ==========================================
// EVENTOS
// ==========================================

const emit = defineEmits<{
  'configuracion-completada': []
  'volver-login': []
}>()

// ==========================================
// TIPOS
// ==========================================

interface EstadoConfiguracion {
  requiereConfiguracion: boolean
}

// ==========================================
// DATOS DEL FORMULARIO
// ==========================================

const nombre = ref('')
const correo = ref('')
const username = ref('')
const password = ref('')
const confirmarPassword = ref('')

// ==========================================
// ESTADOS
// ==========================================

const cargando = ref(false)
const verificando = ref(true)
const completado = ref(false)

const requiereConfiguracion = ref(false)
const errorVerificacion = ref(false)

const error = ref('')
const mensaje = ref('')

// ==========================================
// VERIFICAR CONFIGURACIÓN INICIAL
// ==========================================

async function verificarConfiguracion(): Promise<void> {
  verificando.value = true
  errorVerificacion.value = false
  requiereConfiguracion.value = false
  completado.value = false

  error.value = ''
  mensaje.value = ''

  try {
    const estado: EstadoConfiguracion =
      await window.posAPI.requiereConfiguracionInicial()

    // El backend devuelve un objeto:
    //
    // { requiereConfiguracion: true }
    // No existen usuarios registrados.
    //
    // { requiereConfiguracion: false }
    // Ya existen usuarios registrados.

    if (
      !estado ||
      typeof estado.requiereConfiguracion !== 'boolean'
    ) {
      throw new Error(
        'El estado de configuración recibido no es válido.'
      )
    }

    requiereConfiguracion.value =
      estado.requiereConfiguracion

    if (!requiereConfiguracion.value) {
      completado.value = true

      mensaje.value =
        'El sistema ya cuenta con usuarios registrados. ' +
        'Puedes regresar al inicio de sesión y acceder ' +
        'con tus credenciales.'
    }

  } catch (err) {
    console.error(
      'Error al verificar configuración:',
      err
    )

    errorVerificacion.value = true

    error.value =
      'No se pudo consultar la configuración inicial. ' +
      'Intenta nuevamente.'

  } finally {
    verificando.value = false
  }
}

// ==========================================
// LIMPIAR DATOS SENSIBLES
// ==========================================

function limpiarPasswords(): void {
  password.value = ''
  confirmarPassword.value = ''
}

// ==========================================
// REGISTRAR PRIMER ADMINISTRADOR
// ==========================================

async function registrarAdministrador(): Promise<void> {
  if (
    cargando.value ||
    completado.value ||
    verificando.value ||
    errorVerificacion.value ||
    !requiereConfiguracion.value
  ) {
    return
  }

  error.value = ''
  mensaje.value = ''

  // ========================================
  // VALIDAR NOMBRE
  // ========================================

  const nombreLimpio = nombre.value.trim()

  if (
    nombreLimpio.length < 3 ||
    nombreLimpio.length > 120
  ) {
    error.value =
      'El nombre debe tener entre 3 y 120 caracteres.'

    return
  }

  // ========================================
  // VALIDAR CORREO
  // ========================================

  const correoLimpio =
    correo.value.trim().toLowerCase()

  if (
    correoLimpio.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      correoLimpio
    )
  ) {
    error.value =
      'Introduce un correo electrónico válido.'

    return
  }

  // ========================================
  // VALIDAR NOMBRE DE USUARIO
  // ========================================

  const usernameLimpio =
    username.value.trim()

  if (
    !/^[a-zA-Z0-9._-]{4,30}$/.test(
      usernameLimpio
    )
  ) {
    error.value =
      'El nombre de usuario debe tener entre 4 y 30 ' +
      'caracteres y utilizar únicamente letras, números, ' +
      'puntos, guiones o guiones bajos.'

    return
  }

  // ========================================
  // VALIDAR CONTRASEÑAS
  // ========================================

  if (password.value.length < 6) {
    error.value =
      'La contraseña debe tener al menos 6 caracteres.'

    return
  }

  if (
    new TextEncoder().encode(password.value).length > 1024
  ) {
    error.value =
      'La contraseña supera la longitud máxima permitida.'

    return
  }

  if (password.value !== confirmarPassword.value) {
    error.value =
      'Las contraseñas no coinciden.'

    return
  }

  cargando.value = true

  try {
    // ======================================
    // REVALIDAR CONFIGURACIÓN
    // ======================================

    const estado: EstadoConfiguracion =
      await window.posAPI.requiereConfiguracionInicial()

    if (
      !estado ||
      typeof estado.requiereConfiguracion !== 'boolean'
    ) {
      throw new Error(
        'No se pudo verificar el estado de configuración.'
      )
    }

    if (!estado.requiereConfiguracion) {
      requiereConfiguracion.value = false
      completado.value = true

      mensaje.value =
        'La configuración inicial ya fue realizada. ' +
        'No es posible crear otro administrador inicial.'

      limpiarPasswords()

      return
    }

    // ======================================
    // CREAR ADMINISTRADOR
    // ======================================

    const resultado =
      await window.posAPI.crearPrimerAdministrador({
        nombre: nombreLimpio,
        correo: correoLimpio,
        username: usernameLimpio,
        password: password.value
      })

    // ======================================
    // LIMPIAR DATOS SENSIBLES
    // ======================================

    limpiarPasswords()

    requiereConfiguracion.value = false
    completado.value = true

    mensaje.value =
      `Administrador "${resultado.username}" creado correctamente.`

    // App.vue verificará nuevamente el estado
    // y mostrará el inicio de sesión.

    emit('configuracion-completada')

  } catch (err) {
    console.error(
      'Error al registrar administrador:',
      err
    )

    error.value =
      err instanceof Error
        ? err.message
        : 'No se pudo registrar el administrador.'

    limpiarPasswords()

  } finally {
    cargando.value = false
  }
}

// ==========================================
// REGRESAR AL INICIO DE SESIÓN
// ==========================================

function volverLogin(): void {
  if (cargando.value || verificando.value) {
    return
  }

  limpiarPasswords()

  nombre.value = ''
  correo.value = ''
  username.value = ''

  error.value = ''
  mensaje.value = ''

  emit('volver-login')
}

// ==========================================
// INICIALIZACIÓN
// ==========================================

onMounted(() => {
  void verificarConfiguracion()
})
</script>

<template>
  <main class="setup-page">
    <!-- =====================================
         PANEL IZQUIERDO
    ====================================== -->

    <aside class="welcome-panel">
      <div class="brand">
        <div class="brand-icon">P</div>

        <div class="brand-info">
          <strong>Papelería POS</strong>
          <span>Sistema de gestión comercial</span>
        </div>
      </div>

      <div class="welcome-content">
        <span class="eyebrow">
          CONFIGURACIÓN INICIAL
        </span>

        <h1>
          Todo listo para
          <span>comenzar.</span>
        </h1>

        <p>
          Administra tus ventas, inventario, compras y
          movimientos de caja desde un solo lugar.
        </p>

        <div class="feature-list">
          <div class="feature">
            <span class="feature-dot"></span>
            Control de ventas e inventario
          </div>

          <div class="feature">
            <span class="feature-dot"></span>
            Reportes y cierres de caja
          </div>

          <div class="feature">
            <span class="feature-dot"></span>
            Acceso seguro por usuario
          </div>
        </div>
      </div>

      <div class="welcome-footer">
        <span>Gestión sencilla. Control completo.</span>
        <span>v2.0</span>
      </div>
    </aside>

    <!-- =====================================
         PANEL DERECHO
    ====================================== -->

    <section class="form-panel">
      <div class="form-wrapper">

        <!-- =================================
             REGRESAR AL LOGIN
        ================================== -->

        <div class="navigation-header">
          <button
            type="button"
            class="back-button"
            :disabled="cargando || verificando"
            @click="volverLogin"
          >
            <ArrowLeft
              :size="17"
              :stroke-width="2"
            />

            <span>
              Volver al inicio de sesión
            </span>
          </button>
        </div>

        <!-- =================================
             ENCABEZADO
        ================================== -->

        <header class="form-header">
          <div class="step-label">
            <span class="step-number">
              <UserRoundPlus
                :size="17"
                :stroke-width="1.8"
              />
            </span>

            CONFIGURACIÓN DEL SISTEMA
          </div>

          <h2>Crear cuenta administradora</h2>

          <p>
            Esta será la cuenta principal para gestionar
            usuarios, productos, inventario y configuración.
          </p>
        </header>

        <!-- =================================
             VERIFICANDO CONFIGURACIÓN
        ================================== -->

        <div
          v-if="verificando"
          class="status-message checking"
          role="status"
        >
          <span
            class="loading-spinner"
            aria-hidden="true"
          />

          <div>
            <strong>
              Verificando configuración inicial
            </strong>

            <p>
              Comprobando si existen usuarios registrados
              en la base de datos.
            </p>
          </div>
        </div>

        <!-- =================================
             CONFIGURACIÓN COMPLETADA
        ================================== -->

        <div
          v-else-if="completado"
          class="status-message success"
          role="status"
        >
          <div class="status-icon">
            <CircleCheck
              :size="24"
              :stroke-width="1.8"
            />
          </div>

          <div class="status-content">
            <h3>Configuración completada</h3>

            <p>{{ mensaje }}</p>

            <button
              type="button"
              class="status-action"
              @click="volverLogin"
            >
              Ir al inicio de sesión

              <ArrowRight :size="16" />
            </button>
          </div>
        </div>

        <!-- =================================
             ERROR DE VERIFICACIÓN
        ================================== -->

        <div
          v-else-if="errorVerificacion"
          class="status-message error"
          role="alert"
        >
          <div class="status-icon">
            <CircleAlert
              :size="24"
              :stroke-width="1.8"
            />
          </div>

          <div class="status-content">
            <h3>
              No fue posible verificar la configuración
            </h3>

            <p>{{ error }}</p>

            <button
              type="button"
              class="status-action retry-action"
              @click="verificarConfiguracion"
            >
              <RefreshCw :size="15" />

              Reintentar
            </button>
          </div>
        </div>

        <!-- =================================
             FORMULARIO
        ================================== -->

        <form
          v-else-if="requiereConfiguracion"
          class="admin-form"
          @submit.prevent="registrarAdministrador"
        >
          <!-- INFORMACIÓN PERSONAL -->

          <div class="form-section-title">
            Información personal
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="nombre">
                Nombre completo
              </label>

              <input
                id="nombre"
                v-model.trim="nombre"
                type="text"
                autocomplete="name"
                placeholder="Nombre del administrador"
                minlength="3"
                maxlength="120"
                :disabled="cargando"
                required
              />
            </div>

            <div class="field">
              <label for="correo">
                Correo electrónico
              </label>

              <input
                id="correo"
                v-model.trim="correo"
                type="email"
                autocomplete="email"
                placeholder="correo@ejemplo.com"
                maxlength="254"
                :disabled="cargando"
                required
              />
            </div>
          </div>

          <!-- CREDENCIALES -->

          <div class="form-section-title">
            Credenciales de acceso
          </div>

          <div class="field">
            <label for="username">
              Nombre de usuario
            </label>

            <input
              id="username"
              v-model.trim="username"
              type="text"
              autocomplete="username"
              placeholder="Ej. administrador"
              minlength="4"
              maxlength="30"
              pattern="[a-zA-Z0-9._\-]+"
              title="Solo letras, números, puntos, guiones y guiones bajos"
              :disabled="cargando"
              required
            />

            <small>
              Entre 4 y 30 caracteres.
            </small>
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="password">
                Contraseña
              </label>

              <input
                id="password"
                v-model="password"
                type="password"
                autocomplete="new-password"
                placeholder="Mínimo 6 caracteres"
                minlength="6"
                maxlength="1024"
                :disabled="cargando"
                required
              />
            </div>

            <div class="field">
              <label for="confirmar">
                Confirmar contraseña
              </label>

              <input
                id="confirmar"
                v-model="confirmarPassword"
                type="password"
                autocomplete="new-password"
                placeholder="Repetir contraseña"
                minlength="6"
                maxlength="1024"
                :disabled="cargando"
                required
              />
            </div>
          </div>

          <!-- INFORMACIÓN DE SEGURIDAD -->

          <div class="security-notice">
            <div class="security-icon">
              <ShieldCheck
                :size="21"
                :stroke-width="1.8"
              />
            </div>

            <div>
              <strong>
                Configuración segura
              </strong>

              <p>
                La creación del administrador inicial
                únicamente está disponible cuando no
                existen usuarios registrados.
                Esta operación no elimina ni modifica
                los datos existentes.
              </p>
            </div>
          </div>

          <!-- ERRORES -->

          <div
            v-if="error"
            class="status-message error"
            role="alert"
          >
            <CircleAlert
              :size="19"
              :stroke-width="1.8"
            />

            <span>{{ error }}</span>
          </div>

          <!-- ACCIONES -->

          <div class="form-actions">
            <p>
              Las credenciales estarán protegidas
              y serán necesarias para acceder al sistema.
            </p>

            <button
              type="submit"
              class="create-button"
              :disabled="cargando"
              :aria-busy="cargando"
            >
              <span>
                {{
                  cargando
                    ? 'Creando administrador...'
                    : 'Crear administrador'
                }}
              </span>

              <span
                v-if="cargando"
                class="button-spinner"
                aria-hidden="true"
              />

              <ArrowRight
                v-else
                :size="17"
                :stroke-width="2"
              />
            </button>
          </div>
        </form>
      </div>

      <footer class="form-footer">
        <ShieldCheck :size="14" />

        <span>
          Papelería POS · Configuración inicial · v2.0
        </span>
      </footer>
    </section>
  </main>
</template>

<style scoped lang="scss">
.setup-page {
  --primary: #234c86;
  --primary-dark: #142d50;
  --primary-light: #dce8f8;
  --background: #f7f9fc;
  --text: #1e2c40;
  --muted: #718095;

  display: grid;
  grid-template-columns:
    minmax(380px, 42%)
    minmax(0, 1fr);

  width: 100%;
  height: 100vh;
  min-height: 0;

  margin: 0;
  padding: 0;

  overflow-x: hidden;
  overflow-y: auto;

  background: var(--background);
  font-family: Inter, system-ui, sans-serif;

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  button,
  input {
    font-family: inherit;
  }
}

// ==========================================
// PANEL IZQUIERDO
// ==========================================

.welcome-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: space-between;

  min-height: 100%;
  padding: 42px 48px;

  overflow: hidden;

  background: linear-gradient(
    145deg,
    #183a69 0%,
    #102745 65%,
    #0d1e36 100%
  );

  color: #fff;

  &::before {
    content: '';
    position: absolute;
    width: 430px;
    height: 430px;
    top: 20%;
    right: -250px;
    border-radius: 50%;
    background: rgba(95, 150, 225, 0.12);
    filter: blur(30px);
    pointer-events: none;
  }

  &::after {
    content: '';
    position: absolute;
    width: 350px;
    height: 350px;
    bottom: -200px;
    left: -150px;
    border-radius: 50%;
    background: rgba(69, 118, 206, 0.14);
    filter: blur(35px);
    pointer-events: none;
  }
}

.brand {
  position: relative;
  z-index: 1;
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-icon {
  display: grid;
  place-items: center;
  width: 46px;
  height: 46px;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.14);
  font-size: 26px;
  font-weight: 800;
}

.brand-info {
  display: flex;
  flex-direction: column;
  gap: 3px;

  strong {
    font-size: 17px;
  }

  span {
    font-size: 11px;
    color: #aec3df;
  }
}

.welcome-content {
  position: relative;
  z-index: 1;
  max-width: 430px;
  padding: 35px 0;

  .eyebrow {
    color: #9ac3ff;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 2px;
  }

  h1 {
    margin: 22px 0;
    font-size: clamp(36px, 3.5vw, 54px);
    line-height: 1.12;
    letter-spacing: -1.5px;

    span {
      display: block;
      color: #90bcf5;
    }
  }

  > p {
    color: #b6c8df;
    font-size: 15px;
    line-height: 1.8;
  }
}

.feature-list {
  display: grid;
  gap: 20px;
  margin-top: 40px;
}

.feature {
  display: flex;
  align-items: center;
  gap: 13px;
  color: #e0e9f5;
  font-size: 13px;
}

.feature-dot {
  width: 9px;
  height: 9px;
  flex-shrink: 0;
  border-radius: 50%;
  background: #75b0f5;
  box-shadow: 0 0 12px rgba(117, 176, 245, 0.5);
}

.welcome-footer {
  position: relative;
  z-index: 1;
  display: flex;
  justify-content: space-between;
  gap: 12px;
  color: #8fa8c9;
  font-size: 11px;
}

// ==========================================
// PANEL DERECHO
// ==========================================

.form-panel {
  display: flex;
  flex-direction: column;
  justify-content: space-between;

  width: 100%;
  min-width: 0;
  min-height: 100%;

  padding: 35px clamp(28px, 5vw, 80px) 24px;
}

.form-wrapper {
  width: 100%;
  max-width: 720px;
  margin: auto;
}

// ==========================================
// NAVEGACIÓN
// ==========================================

.navigation-header {
  display: flex;
  align-items: center;
  margin-bottom: 26px;
}

.back-button {
  display: inline-flex;
  align-items: center;
  gap: 9px;

  min-height: 36px;
  padding: 8px 12px;

  border: 1px solid #dce6f2;
  border-radius: 8px;

  background: #fff;
  color: #45678f;

  font-size: 11px;
  font-weight: 650;

  cursor: pointer;

  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    color 0.2s ease;

  svg {
    flex-shrink: 0;
    transition: transform 0.2s ease;
  }

  &:hover:not(:disabled) {
    border-color: #b8cee8;
    background: #edf4fc;
    color: var(--primary);

    svg {
      transform: translateX(-3px);
    }
  }

  &:focus-visible {
    outline: 3px solid rgba(76, 128, 193, 0.25);
    outline-offset: 3px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

// ==========================================
// ENCABEZADO
// ==========================================

.form-header {
  margin-bottom: 28px;

  .step-label {
    display: flex;
    align-items: center;
    gap: 10px;
    color: var(--primary);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1px;
  }

  .step-number {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border-radius: 9px;
    background: var(--primary-light);
  }

  h2 {
    margin: 18px 0 10px;
    color: var(--text);
    font-size: clamp(25px, 2.5vw, 34px);
    line-height: 1.2;
    letter-spacing: -0.8px;
  }

  p {
    margin: 0;
    max-width: 540px;
    color: var(--muted);
    font-size: 13px;
    line-height: 1.7;
  }
}

// ==========================================
// FORMULARIO
// ==========================================

.admin-form {
  display: grid;
  gap: 20px;
}

.form-section-title {
  padding-bottom: 12px;
  border-bottom: 1px solid #e2e8f0;
  color: var(--primary-dark);
  font-size: 13px;
  font-weight: 700;
}

.form-grid {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));

  gap: 20px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;

  label {
    color: #34455d;
    font-size: 12px;
    font-weight: 600;
  }

  input {
    width: 100%;
    height: 46px;
    padding: 0 14px;

    border: 1px solid #dce3ed;
    border-radius: 9px;
    outline: none;

    background: #fff;
    color: var(--text);

    font: inherit;
    font-size: 13px;

    transition:
      border-color 0.2s ease,
      box-shadow 0.2s ease;

    &::placeholder {
      color: #a0aabb;
    }

    &:focus {
      border-color: #4c80c1;
      box-shadow: 0 0 0 3px rgba(76, 128, 193, 0.12);
    }

    &:disabled {
      background: #f0f3f7;
      opacity: 0.75;
      cursor: not-allowed;
    }
  }

  small {
    color: #8895a7;
    font-size: 11px;
  }
}

// ==========================================
// AVISO DE SEGURIDAD
// ==========================================

.security-notice {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 12px;

  padding: 14px 16px;

  overflow: hidden;
  isolation: isolate;

  border: 1px solid #dce7f5;
  border-radius: 11px;

  background: linear-gradient(
    135deg,
    #f4f8fd,
    #edf4fc
  );

  &::before {
    content: '';
    position: absolute;
    z-index: -1;

    top: -60px;
    right: -60px;

    width: 150px;
    height: 150px;

    border-radius: 50%;

    background: rgba(76, 128, 193, 0.07);
    filter: blur(25px);

    pointer-events: none;
  }

  strong {
    display: block;
    margin-bottom: 5px;
    color: #345b89;
    font-size: 12px;
    font-weight: 700;
  }

  p {
    margin: 0;
    color: #7187a1;
    font-size: 11px;
    line-height: 1.7;
  }
}

.security-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;

  width: 39px;
  height: 39px;

  border: 1px solid #d3e2f5;
  border-radius: 10px;

  background: #e4eefb;
  color: #4279b5;
}

// ==========================================
// BOTÓN Y ACCIONES
// ==========================================

.form-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;

  gap: 20px;
  margin-top: 4px;

  p {
    max-width: 250px;
    margin: 0;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.6;
  }
}

.create-button {
  position: relative;

  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;

  gap: 12px;

  min-height: 46px;
  padding: 0 22px;

  overflow: hidden;
  isolation: isolate;

  border: none;
  border-radius: 9px;

  background: linear-gradient(
    135deg,
    #3269a8,
    #234c86
  );

  color: #fff;

  font-size: 13px;
  font-weight: 650;

  cursor: pointer;

  box-shadow:
    0 6px 16px rgba(35, 76, 134, 0.16);

  transition:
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
      rgba(255, 255, 255, 0.13) 50%,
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

    box-shadow:
      0 9px 20px rgba(35, 76, 134, 0.23);

    &::before {
      transform: translateX(100%);
    }

    svg {
      transform: translateX(3px);
    }
  }

  &:focus-visible {
    outline: 3px solid rgba(76, 128, 193, 0.3);
    outline-offset: 3px;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

// ==========================================
// INDICADORES DE CARGA
// ==========================================

.loading-spinner,
.button-spinner {
  display: inline-block;
  flex-shrink: 0;

  width: 22px;
  height: 22px;

  border: 2px solid #cadcf2;
  border-top-color: #346ba7;
  border-radius: 50%;

  animation: spin 0.8s linear infinite;
}

.button-spinner {
  width: 16px;
  height: 16px;

  border-color: rgba(255, 255, 255, 0.25);
  border-top-color: #fff;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

// ==========================================
// MENSAJES DE ESTADO
// ==========================================

.status-message {
  display: flex;
  align-items: flex-start;
  gap: 12px;

  padding: 18px 20px;

  border: 1px solid #dce6f2;
  border-radius: 11px;

  background: #eaf0f8;
  color: #345273;

  font-size: 13px;
  line-height: 1.7;

  overflow-wrap: anywhere;

  > svg {
    flex-shrink: 0;
    margin-top: 2px;
  }

  &.checking {
    align-items: center;

    strong {
      display: block;
      margin-bottom: 4px;
    }

    p {
      color: #6e85a0;
      font-size: 12px;
    }
  }

  &.error {
    border-color: #f0d1d1;
    background: #fff0f0;
    color: #a42727;
  }

  &.success {
    border-color: #cce8d7;
    background: #e8f7ee;
    color: #16683b;
  }

  h3 {
    margin: 0 0 8px;
    font-size: 14px;
    font-weight: 700;
  }

  p {
    margin: 0;
    font-size: 12px;
    line-height: 1.7;
  }
}

.status-icon {
  display: grid;
  place-items: center;
  flex-shrink: 0;

  width: 42px;
  height: 42px;

  border: 1px solid currentColor;
  border-radius: 10px;

  background: rgba(255, 255, 255, 0.45);
}

.status-content {
  flex: 1;
  min-width: 0;
}

.status-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;

  min-height: 36px;

  margin-top: 16px;
  padding: 8px 13px;

  border: 1px solid #b9dac6;
  border-radius: 8px;

  background: #fff;
  color: #16683b;

  font-size: 11px;
  font-weight: 650;

  cursor: pointer;

  transition:
    background 0.2s ease,
    transform 0.2s ease;

  &:hover {
    background: #f0faf4;
    transform: translateY(-1px);
  }

  &:focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 3px;
  }

  &.retry-action {
    border-color: #e8bdbd;
    color: #a42727;

    &:hover {
      background: #fff6f6;
    }
  }
}

// ==========================================
// PIE DE PÁGINA
// ==========================================

.form-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 7px;

  margin-top: 25px;

  color: #9aa6b7;
  font-size: 11px;
  text-align: right;

  svg {
    flex-shrink: 0;
    color: #7f9bbd;
  }
}

// ==========================================
// ADAPTACIÓN A VENTANAS PEQUEÑAS
// ==========================================

@media (max-width: 1100px) {
  .welcome-panel {
    padding: 32px;
  }

  .form-panel {
    padding: 28px 28px 20px;
  }

  .form-grid {
    gap: 12px;
  }

  .navigation-header {
    margin-bottom: 20px;
  }

  .admin-form {
    gap: 17px;
  }
}

@media (max-height: 800px) {
  .form-panel {
    padding-top: 24px;
    padding-bottom: 18px;
  }

  .navigation-header {
    margin-bottom: 18px;
  }

  .form-header {
    margin-bottom: 22px;
  }

  .admin-form {
    gap: 17px;
  }

  .form-footer {
    margin-top: 18px;
  }
}

@media (max-width: 850px) {
  .setup-page {
    grid-template-columns: 1fr;
  }

  .welcome-panel {
    min-height: 220px;
    gap: 24px;
  }

  .welcome-content {
    padding: 0;

    h1 {
      margin: 12px 0;
      font-size: 32px;
    }
  }

  .feature-list,
  .welcome-footer {
    display: none;
  }

  .form-panel {
    padding: 30px 24px;
  }
}

@media (max-width: 540px) {
  .form-grid {
    grid-template-columns: 1fr;
    gap: 17px;
  }

  .form-actions {
    flex-direction: column;
    align-items: stretch;

    p {
      max-width: none;
    }
  }

  .create-button {
    width: 100%;
  }

  .form-footer {
    justify-content: center;
    text-align: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .setup-page *,
  .setup-page *::before,
  .setup-page *::after {
    animation-duration: 0.01ms !important;
    transition-duration: 0.01ms !important;
  }
}
</style>
