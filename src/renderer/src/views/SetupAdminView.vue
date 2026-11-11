<script setup lang="ts">
import { ref, onMounted } from 'vue'

// ==========================================
// EVENTOS
// ==========================================

const emit = defineEmits<{
  'configuracion-completada': []
}>()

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
const error = ref('')
const mensaje = ref('')

// ==========================================
// VERIFICAR CONFIGURACIÓN INICIAL
// ==========================================

onMounted(async () => {
  try {
    const estado =
      await window.posAPI.requiereConfiguracionInicial()

    if (!estado.requiereConfiguracion) {
      completado.value = true
      mensaje.value =
        'La configuración inicial ya fue realizada.'
    }
  } catch (err) {
    console.error('Error al verificar configuración:', err)

    error.value =
      'No se pudo consultar la configuración inicial.'
  } finally {
    verificando.value = false
  }
})

// ==========================================
// REGISTRAR PRIMER ADMINISTRADOR
// ==========================================

async function registrarAdministrador(): Promise<void> {
  if (cargando.value || completado.value || verificando.value) {
    return
  }

  error.value = ''

  // Validar coincidencia de contraseñas
  if (password.value !== confirmarPassword.value) {
    error.value = 'Las contraseñas no coinciden.'
    return
  }

  // Validar longitud mínima
  if (password.value.length < 6) {
    error.value =
      'La contraseña debe tener al menos 6 caracteres.'
    return
  }

  cargando.value = true

  try {
    const resultado =
      await window.posAPI.crearPrimerAdministrador({
        nombre: nombre.value,
        correo: correo.value,
        username: username.value,
        password: password.value
      })

    // Limpiar campos sensibles
    password.value = ''
    confirmarPassword.value = ''

    completado.value = true

    mensaje.value =
      `Administrador "${resultado.username}" creado correctamente.`

    // Notificar a App.vue para mostrar el login
    emit('configuracion-completada')
  } catch (err) {
    console.error('Error al registrar administrador:', err)

    error.value =
      err instanceof Error
        ? err.message
        : 'No se pudo registrar el administrador.'
  } finally {
    cargando.value = false
  }
}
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
        <span class="eyebrow">CONFIGURACIÓN INICIAL</span>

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
        <span>v1.0</span>
      </div>
    </aside>

    <!-- =====================================
         PANEL DERECHO
    ====================================== -->
    <section class="form-panel">
      <div class="form-wrapper">
        <header class="form-header">
          <div class="step-label">
            <span class="step-number">01</span>
            CONFIGURACIÓN DEL SISTEMA
          </div>

          <h2>Crear cuenta administradora</h2>

          <p>
            Esta será la cuenta principal para gestionar
            usuarios, productos, inventario y configuración.
          </p>
        </header>

        <!-- Verificando -->
        <div
          v-if="verificando"
          class="status-message"
          role="status"
        >
          Verificando configuración inicial...
        </div>

        <!-- Configuración completada -->
        <div
          v-else-if="completado"
          class="status-message success"
          role="status"
        >
          <h3>Configuración completada</h3>
          <p>{{ mensaje }}</p>
        </div>

        <!-- Error al comprobar configuración -->
        <div
          v-else-if="error.includes('consultar la configuración')"
          class="status-message error"
          role="alert"
        >
          {{ error }}
        </div>

        <!-- Formulario -->
        <form
          v-else
          class="admin-form"
          @submit.prevent="registrarAdministrador"
        >
          <div class="form-section-title">
            Información personal
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="nombre">Nombre completo</label>

              <input
                id="nombre"
                v-model.trim="nombre"
                type="text"
                autocomplete="name"
                placeholder="Nombre del administrador"
                minlength="3"
                maxlength="120"
                required
              />
            </div>

            <div class="field">
              <label for="correo">Correo electrónico</label>

              <input
                id="correo"
                v-model.trim="correo"
                type="email"
                autocomplete="email"
                placeholder="correo@ejemplo.com"
                maxlength="254"
                required
              />
            </div>
          </div>

          <div class="form-section-title">
            Credenciales de acceso
          </div>

          <div class="field">
            <label for="username">Nombre de usuario</label>

            <input
              id="username"
              v-model.trim="username"
              type="text"
              autocomplete="username"
              placeholder="Ej. administrador"
              minlength="4"
              maxlength="30"
              pattern="[a-zA-Z0-9._-]+"
              title="Solo letras, números, puntos, guiones y guiones bajos"
              required
            />

            <small>
              Entre 4 y 30 caracteres.
            </small>
          </div>

          <div class="form-grid">
            <div class="field">
              <label for="password">Contraseña</label>

              <input
                id="password"
                v-model="password"
                type="password"
                autocomplete="new-password"
                placeholder="Mínimo 6 caracteres"
                minlength="6"
                required
              />
            </div>

            <div class="field">
              <label for="confirmar">Confirmar contraseña</label>

              <input
                id="confirmar"
                v-model="confirmarPassword"
                type="password"
                autocomplete="new-password"
                placeholder="Repetir contraseña"
                minlength="6"
                required
              />
            </div>
          </div>

          <!-- Errores -->
          <div
            v-if="error"
            class="status-message error"
            role="alert"
          >
            {{ error }}
          </div>

          <div class="form-actions">
            <p>
              Las credenciales estarán protegidas
              y serán necesarias para acceder al sistema.
            </p>

            <button
              type="submit"
              :disabled="cargando"
            >
              {{
                cargando
                  ? 'Creando administrador...'
                  : 'Crear administrador →'
              }}
            </button>
          </div>
        </form>
      </div>

      <footer class="form-footer">
        Punto de Venta · Configuración inicial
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
  grid-template-columns: minmax(380px, 42%) minmax(0, 1fr);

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

  padding: 48px clamp(28px, 5vw, 80px) 24px;
}

.form-wrapper {
  width: 100%;
  max-width: 720px;
  margin: auto;
}

.form-header {
  margin-bottom: 32px;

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
    width: 30px;
    height: 30px;
    border-radius: 9px;
    background: var(--primary-light);
  }

  h2 {
    margin: 22px 0 10px;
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
  gap: 23px;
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
  grid-template-columns: repeat(2, minmax(0, 1fr));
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
  }

  small {
    color: #8895a7;
    font-size: 11px;
  }
}

// ==========================================
// BOTÓN Y ACCIONES
// ==========================================

.form-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  margin-top: 8px;

  p {
    max-width: 250px;
    color: var(--muted);
    font-size: 11px;
    line-height: 1.6;
  }

  button {
    flex-shrink: 0;
    min-height: 46px;
    padding: 0 22px;
    border: none;
    border-radius: 9px;
    background: var(--primary);
    color: #fff;
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition:
      background 0.2s ease,
      transform 0.2s ease;

    &:hover:not(:disabled) {
      background: #173b6b;
      transform: translateY(-1px);
    }

    &:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
  }
}

// ==========================================
// MENSAJES
// ==========================================

.status-message {
  padding: 18px 20px;
  border-radius: 11px;
  background: #eaf0f8;
  color: #345273;
  font-size: 13px;

  &.error {
    background: #fff0f0;
    color: #a42727;
  }

  &.success {
    background: #e8f7ee;
    color: #16683b;
  }

  h3 {
    margin: 0 0 8px;
  }

  p {
    margin: 0;
  }
}

.form-footer {
  margin-top: 25px;
  color: #9aa6b7;
  font-size: 11px;
  text-align: right;
}

// ==========================================
// ADAPTACIÓN A VENTANAS PEQUEÑAS
// ==========================================

@media (max-width: 1100px) {
  .welcome-panel {
    padding: 32px;
  }

  .form-panel {
    padding: 36px 28px 20px;
  }

  .form-grid {
    gap: 12px;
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

  .welcome-content h1 {
    margin: 12px 0;
    font-size: 32px;
  }

  .feature-list,
  .welcome-footer {
    display: none;
  }

  .form-panel {
    padding: 36px 24px;
  }
}
</style>
