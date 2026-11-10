<script setup lang="ts">
import { ref } from 'vue'

const emit = defineEmits<{
  login: []
}>()

const username = ref('')
const password = ref('')
const cargando = ref(false)
const error = ref('')

async function acceder(): Promise<void> {
  if (cargando.value) return

  cargando.value = true
  error.value = ''

  try {
    await window.posAPI.iniciarSesion({
      username: username.value,
      password: password.value
    })

    password.value = ''
    emit('login')
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo iniciar sesión'
  } finally {
    cargando.value = false
  }
}
</script>

<template>
  <main class="login-page">
    <aside class="brand-panel">
      <div class="brand">
        <div class="brand-mark">P</div>

        <div>
          <strong>Papelería POS</strong>
          <span>Sistema de gestión comercial</span>
        </div>
      </div>

      <div class="welcome">
        <span class="eyebrow">BIENVENIDO</span>

        <h1>
          Tu negocio,
          <span>bajo control.</span>
        </h1>

        <p>
          Gestiona las ventas, los productos y las
          operaciones de tu papelería de manera sencilla.
        </p>

        <div class="features">
          <p>✦ Control de inventario</p>
          <p>✦ Gestión de ventas</p>
          <p>✦ Reportes de caja</p>
        </div>
      </div>

      <div class="brand-footer">
        Punto de Venta para Papelería
      </div>
    </aside>

    <section class="form-panel">
      <div class="form-wrapper">
        <span class="eyebrow">ACCESO AL SISTEMA</span>

        <h2>Iniciar sesión</h2>

        <p class="description">
          Introduce tus credenciales para acceder
          al Punto de Venta.
        </p>

        <form @submit.prevent="acceder">
          <div class="field">
            <label for="username">Nombre de usuario</label>

            <input
              id="username"
              v-model.trim="username"
              type="text"
              autocomplete="username"
              placeholder="Ingresa tu username"
              required
              autofocus
            />
          </div>

          <div class="field">
            <label for="password">Contraseña</label>

            <input
              id="password"
              v-model="password"
              type="password"
              autocomplete="current-password"
              placeholder="Ingresa tu contraseña"
              required
            />
          </div>

          <p v-if="error" class="error">
            {{ error }}
          </p>

          <button type="submit" :disabled="cargando">
            {{
              cargando
                ? 'Verificando credenciales...'
                : 'Iniciar sesión'
            }}
          </button>
        </form>

        <div class="security-message">
          Tu acceso está protegido mediante
          credenciales individuales.
        </div>
      </div>

      <footer>© Papelería POS</footer>
    </section>
  </main>
</template>

<style scoped lang="scss">
.login-page {
  display: grid;
  grid-template-columns: minmax(360px, 44%) 1fr;
  min-height: 100vh;
  width: 100%;
  background: #f7f9fc;
  font-family: Inter, system-ui, sans-serif;
  color: #1e2c40;

  * {
    box-sizing: border-box;
  }
}

.brand-panel {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  padding: 46px 52px;
  color: #fff;
  background: linear-gradient(
    145deg,
    #183a69,
    #102745 65%,
    #0d1e36
  );
  position: relative;
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    width: 390px;
    height: 390px;
    border-radius: 50%;
    right: -220px;
    top: 25%;
    background: rgba(93, 156, 255, 0.15);
    filter: blur(45px);
    pointer-events: none;
  }
}

.brand {
  display: flex;
  align-items: center;
  gap: 15px;
  z-index: 1;

  .brand-mark {
    display: grid;
    place-items: center;
    width: 47px;
    height: 47px;
    border-radius: 13px;
    background: rgba(255, 255, 255, 0.13);
    font-size: 26px;
    font-weight: 800;
  }

  > div:last-child {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  strong {
    font-size: 17px;
  }

  span {
    font-size: 11px;
    color: #b9cde8;
  }
}

.eyebrow {
  color: #7da8df;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1.8px;
}

.welcome {
  position: relative;
  z-index: 1;

  h1 {
    margin: 20px 0;
    font-size: clamp(36px, 3.5vw, 54px);
    line-height: 1.15;
    letter-spacing: -1.5px;
    color: #fff;

    span {
      display: block;
      color: #96c2fc;
    }
  }

  > p {
    max-width: 390px;
    color: #b7c8df;
    line-height: 1.8;
    font-size: 14px;
  }
}

.features {
  margin-top: 36px;
  color: #dce9f8;
  font-size: 13px;

  p {
    margin: 16px 0;
  }
}

.brand-footer {
  color: #8fa8c9;
  font-size: 11px;
}

.form-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 48px clamp(30px, 6vw, 90px);
  min-width: 0;
}

.form-wrapper {
  width: 100%;
  max-width: 440px;
  margin: auto;

  h2 {
    margin: 18px 0 10px;
    font-size: 34px;
    letter-spacing: -1px;
  }

  .description {
    color: #718095;
    font-size: 14px;
    line-height: 1.7;
    margin-bottom: 34px;
  }
}

form {
  display: grid;
  gap: 24px;
}

.field {
  display: grid;
  gap: 9px;

  label {
    color: #34455d;
    font-size: 13px;
    font-weight: 600;
  }

  input {
    width: 100%;
    height: 49px;
    padding: 0 15px;
    background: #fff;
    border: 1px solid #dce3ed;
    border-radius: 10px;
    outline: none;
    font: inherit;
    font-size: 13px;

    &:focus {
      border-color: #4c80c1;
      box-shadow: 0 0 0 3px rgba(76, 128, 193, 0.12);
    }
  }
}

button {
  height: 49px;
  border: 0;
  border-radius: 10px;
  background: #234c86;
  color: #fff;
  font-weight: 600;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: #173b6b;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.error {
  margin: 0;
  padding: 12px;
  border-radius: 9px;
  background: #fff0f0;
  color: #a42727;
  font-size: 13px;
}

.security-message {
  margin-top: 28px;
  padding-top: 22px;
  border-top: 1px solid #e2e8f0;
  color: #8491a4;
  font-size: 12px;
}

footer {
  margin-top: 30px;
  color: #9ba6b5;
  font-size: 11px;
  text-align: right;
}

@media (max-width: 900px) {
  .login-page {
    grid-template-columns: 36% 64%;
  }

  .brand-panel {
    padding: 30px;
  }

  .form-panel {
    padding: 32px;
  }
}
</style>
