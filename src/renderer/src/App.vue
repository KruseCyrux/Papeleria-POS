<script setup lang="ts">
import { onMounted, ref } from 'vue'

import SetupAdminView from './views/SetupAdminView.vue'
import LoginView from './views/LoginView.vue'

type Pantalla =
  | 'cargando'
  | 'configuracion'
  | 'login'
  | 'inicio'
  | 'error'

const pantalla = ref<Pantalla>('cargando')
const error = ref('')
const nombreUsuario = ref('')

async function verificarEstado(): Promise<void> {
  try {
    pantalla.value = 'cargando'

    const configuracion =
      await window.posAPI.requiereConfiguracionInicial()

    if (configuracion.requiereConfiguracion) {
      pantalla.value = 'configuracion'
      return
    }

    const sesion = await window.posAPI.obtenerSesion()

    if (sesion) {
      nombreUsuario.value = sesion.nombre
      pantalla.value = 'inicio'
    } else {
      pantalla.value = 'login'
    }
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'Error al iniciar la aplicación'

    pantalla.value = 'error'
  }
}

async function sesionIniciada(): Promise<void> {
  await verificarEstado()
}

async function cerrarSesion(): Promise<void> {
  await window.posAPI.cerrarSesion()
  nombreUsuario.value = ''
  pantalla.value = 'login'
}

onMounted(verificarEstado)
</script>

<template>
  <div v-if="pantalla === 'cargando'">
    Inicializando Punto de Venta...
  </div>

  <SetupAdminView
    v-else-if="pantalla === 'configuracion'"
    @configuracion-completada="verificarEstado"
  />

  <LoginView
    v-else-if="pantalla === 'login'"
    @login="sesionIniciada"
  />

  <main v-else-if="pantalla === 'inicio'" class="inicio">
    <h1>Bienvenido, {{ nombreUsuario }}</h1>

    <p>Has iniciado sesión correctamente.</p>

    <button @click="cerrarSesion">
      Cerrar sesión
    </button>
  </main>

  <div v-else class="error">
    <p>{{ error }}</p>
    <button @click="verificarEstado">
      Reintentar
    </button>
  </div>
</template>

<style scoped lang="scss">
.inicio {
  min-height: 100vh;
  padding: 48px;
  background: #f7f9fc;
  color: #1e2c40;
  font-family: Inter, system-ui, sans-serif;

  button {
    margin-top: 20px;
    padding: 12px 20px;
    background: #234c86;
    border: none;
    border-radius: 9px;
    color: white;
    cursor: pointer;
  }
}

.error {
  padding: 40px;
  color: #a42727;
}
</style>
