
<script setup lang="ts">
import { onMounted, ref } from 'vue'

import SetupAdminView from './views/SetupAdminView.vue'
import LoginView from './views/LoginView.vue'
import DashboardView from './views/DashboardView.vue'

import type { UsuarioSesion } from './types/session'

// ==========================================
// TIPOS
// ==========================================

type Pantalla =
  | 'cargando'
  | 'configuracion'
  | 'login'
  | 'dashboard'
  | 'error'

// ==========================================
// ESTADOS
// ==========================================

const pantalla = ref<Pantalla>('cargando')
const error = ref('')
const usuario = ref<UsuarioSesion | null>(null)
const cerrandoSesion = ref(false)

// ==========================================
// VERIFICAR ESTADO DE LA APLICACIÓN
// ==========================================

async function verificarEstado(): Promise<void> {
  pantalla.value = 'cargando'
  error.value = ''

  try {
    const configuracion =
      await window.posAPI.requiereConfiguracionInicial()

    if (configuracion.requiereConfiguracion) {
      usuario.value = null
      pantalla.value = 'configuracion'
      return
    }

    const sesion = await window.posAPI.obtenerSesion()

    usuario.value = sesion

    pantalla.value = sesion ? 'dashboard' : 'login'
  } catch (err) {
    usuario.value = null

    error.value =
      err instanceof Error
        ? err.message
        : 'No se pudo iniciar el Punto de Venta.'

    pantalla.value = 'error'
  }
}

// ==========================================
// CERRAR SESIÓN
// ==========================================

async function cerrarSesion(): Promise<void> {
  if (cerrandoSesion.value) return

  cerrandoSesion.value = true

  try {
    await window.posAPI.cerrarSesion()

    usuario.value = null
    pantalla.value = 'login'
  } catch (err) {
    error.value =
      err instanceof Error
        ? err.message
        : 'No fue posible cerrar sesión.'

    pantalla.value = 'error'
  } finally {
    cerrandoSesion.value = false
  }
}

// ==========================================
// INICIALIZACIÓN
// ==========================================

onMounted(verificarEstado)
</script>

<template>
  <!-- Inicialización -->
  <div
    v-if="pantalla === 'cargando'"
    class="full-screen-status"
  >
    <div class="status-card">
      <span class="loading-symbol" aria-hidden="true" />

      <h1>Preparando Papelería POS</h1>

      <p>
        Verificando la configuración y la sesión activa.
      </p>
    </div>
  </div>

  <!-- Primera configuración -->
  <SetupAdminView
    v-else-if="pantalla === 'configuracion'"
    @configuracion-completada="verificarEstado"
  />

  <!-- Login -->
  <LoginView
    v-else-if="pantalla === 'login'"
    @login="verificarEstado"
  />

  <!-- Dashboard -->
  <DashboardView
    v-else-if="pantalla === 'dashboard' && usuario"
    :usuario="usuario"
    @cerrar-sesion="cerrarSesion"
  />

  <!-- Error -->
  <div v-else class="full-screen-status">
    <div class="status-card error-card">
      <h1>Ocurrió un problema</h1>

      <p>
        {{ error || 'No pudimos recuperar la sesión.' }}
      </p>

      <button type="button" @click="verificarEstado">
        Reintentar
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.full-screen-status {
  min-height: 100vh;
  width: 100%;
  display: grid;
  place-items: center;
  padding: 40px;
  background: #f4f7fb;
  color: #233a57;
  font-family: Inter, system-ui, sans-serif;
  box-sizing: border-box;
}

.status-card {
  width: min(100%, 550px);
  padding: 45px 36px;
  border: 1px solid #e1e9f3;
  border-radius: 17px;
  background: #fff;
  text-align: center;
  box-shadow: 0 12px 30px rgba(21, 47, 81, 0.05);

  h1 {
    margin: 16px 0 9px;
    font-size: 22px;
  }

  p {
    margin: 0;
    color: #74839a;
    line-height: 1.6;
    font-size: 13px;
  }
}

.loading-symbol {
  display: inline-block;
  width: 31px;
  height: 31px;
  border: 3px solid #d7e8fb;
  border-top-color: #2c67aa;
  border-radius: 50%;
  animation: rotate 0.8s linear infinite;
}

.error-card button {
  margin-top: 25px;
  padding: 11px 23px;
  background: #265b9c;
  border: 0;
  color: #fff;
  border-radius: 9px;
  font-weight: 600;
  cursor: pointer;
}

@keyframes rotate {
  to {
    transform: rotate(360deg);
  }
}
</style>
