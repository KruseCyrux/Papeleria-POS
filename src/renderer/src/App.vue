<script setup lang="ts">
import { onMounted, ref } from 'vue'

import SetupAdminView from './views/SetupAdminView.vue'
import LoginView from './views/LoginView.vue'
import DashboardView from './views/DashboardView.vue'

import type { UsuarioSesion } from './types/session'

import './styles/paletas.scss'

import {
  inicializarPaleta
} from './composables/usePaleta'

// ==========================================
// TIPOS DE PANTALLA
// ==========================================

type Pantalla =
  | 'cargando'
  | 'configuracion'
  | 'login'
  | 'dashboard'
  | 'error'

interface EstadoConfiguracion {
  requiereConfiguracion: boolean
}

// ==========================================
// ESTADO PRINCIPAL
// ==========================================

const pantalla = ref<Pantalla>('cargando')

const usuario = ref<UsuarioSesion | null>(null)

const error = ref('')

const cerrandoSesion = ref(false)

const avisoLogin = ref('')

const verificandoConfiguracion = ref(false)

// ==========================================
// CONSULTAR CONFIGURACIÓN INICIAL
// ==========================================

async function consultarConfiguracion(): Promise<boolean> {
  const estado: EstadoConfiguracion =
    await window.posAPI.requiereConfiguracionInicial()

  if (
    !estado ||
    typeof estado.requiereConfiguracion !== 'boolean'
  ) {
    throw new Error(
      'No se pudo determinar el estado de configuración inicial.'
    )
  }

  return estado.requiereConfiguracion
}

// ==========================================
// VERIFICAR CONFIGURACIÓN Y SESIÓN
// ==========================================

async function verificarEstado(): Promise<void> {
  pantalla.value = 'cargando'
  error.value = ''
  avisoLogin.value = ''

  try {
    const requiereConfiguracion =
      await consultarConfiguracion()

    // true  = No existen usuarios registrados.
    // false = La configuración inicial ya existe.

    if (requiereConfiguracion) {
      usuario.value = null
      pantalla.value = 'configuracion'
      return
    }

    // ======================================
    // RECUPERAR SESIÓN
    // ======================================

    const sesion =
      await window.posAPI.obtenerSesion()

    usuario.value = sesion

    pantalla.value = sesion
      ? 'dashboard'
      : 'login'

  } catch (err) {
    usuario.value = null

    error.value = err instanceof Error
      ? err.message
      : 'No se pudo iniciar el Punto de Venta.'

    pantalla.value = 'error'
  }
}

// ==========================================
// ABRIR CONFIGURACIÓN DESDE EL LOGIN
// ==========================================

async function abrirConfiguracion(): Promise<void> {
  if (
    verificandoConfiguracion.value ||
    pantalla.value !== 'login'
  ) {
    return
  }

  verificandoConfiguracion.value = true
  avisoLogin.value = ''

  try {
    const requiereConfiguracion =
      await consultarConfiguracion()

    if (!requiereConfiguracion) {
      avisoLogin.value =
        'El sistema ya cuenta con usuarios registrados. ' +
        'No es posible crear otro administrador inicial. ' +
        'Si olvidaste tu contraseña, utiliza la opción de recuperación.'

      return
    }

    usuario.value = null
    pantalla.value = 'configuracion'

  } catch (err) {
    avisoLogin.value = err instanceof Error
      ? err.message
      : 'No se pudo verificar la configuración inicial.'

  } finally {
    verificandoConfiguracion.value = false
  }
}

// ==========================================
// VOLVER AL INICIO DE SESIÓN
// ==========================================

function volverLogin(): void {
  if (pantalla.value !== 'configuracion') {
    return
  }

  usuario.value = null
  error.value = ''
  avisoLogin.value = ''

  pantalla.value = 'login'
}

// ==========================================
// CONFIGURACIÓN COMPLETADA
// ==========================================

async function configuracionCompletada(): Promise<void> {
  await verificarEstado()

  if (pantalla.value === 'login') {
    avisoLogin.value =
      'Administrador creado correctamente. ' +
      'Ya puedes iniciar sesión con tus nuevas credenciales.'
  }
}

// ==========================================
// ACTUALIZAR SESIÓN
// ==========================================

function actualizarSesion(
  sesion: UsuarioSesion
): void {
  usuario.value = sesion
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
    avisoLogin.value = ''

    pantalla.value = 'login'

  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible cerrar sesión.'

    pantalla.value = 'error'

  } finally {
    cerrandoSesion.value = false
  }
}

// ==========================================
// INICIALIZAR APLICACIÓN
// ==========================================

onMounted(() => {
  inicializarPaleta()
  void verificarEstado()
})
</script>

<template>
  <!-- =====================================
       PANTALLA DE CARGA
  ====================================== -->

  <div
    v-if="pantalla === 'cargando'"
    class="full-screen-status"
  >
    <div class="status-card">
      <span
        class="loading-symbol"
        aria-hidden="true"
      />

      <h1>Preparando Papelería POS</h1>

      <p>
        Verificando configuración y sesión activa.
      </p>
    </div>
  </div>

  <!-- =====================================
       CONFIGURACIÓN INICIAL
  ====================================== -->

  <SetupAdminView
    v-else-if="pantalla === 'configuracion'"
    @configuracion-completada="configuracionCompletada"
    @volver-login="volverLogin"
  />

  <!-- =====================================
       INICIO DE SESIÓN
  ====================================== -->

  <LoginView
    v-else-if="pantalla === 'login'"
    :aviso-configuracion="avisoLogin"
    :verificando-configuracion="verificandoConfiguracion"
    @iniciar-sesion="verificarEstado"
    @configurar-administrador="abrirConfiguracion"
  />

  <!-- =====================================
       PANEL PRINCIPAL
  ====================================== -->

  <DashboardView
    v-else-if="pantalla === 'dashboard' && usuario"
    :usuario="usuario"
    @cerrar-sesion="cerrarSesion"
    @sesion-actualizada="actualizarSesion"
  />

  <!-- =====================================
       PANTALLA DE ERROR
  ====================================== -->

  <div
    v-else
    class="full-screen-status"
  >
    <div class="status-card error-card">
      <h1>Ocurrió un problema</h1>

      <p>
        {{
          error ||
          'No pudimos recuperar la sesión.'
        }}
      </p>

      <button
        type="button"
        @click="verificarEstado"
      >
        Reintentar
      </button>
    </div>
  </div>
</template>

<style scoped lang="scss">
.full-screen-status {
  display: grid;
  place-items: center;
  width: 100%;
  height: 100%;
  min-height: 0;
  padding: 40px;
  background: #f4f7fb;
  color: #233a57;
  font-family: Inter, system-ui, sans-serif;
}

.status-card {
  width: min(100%, 550px);
  padding: 45px 36px;
  border: 1px solid #e1e9f3;
  border-radius: 17px;
  background: white;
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
  border: none;
  border-radius: 9px;
  background: #265b9c;
  color: white;
  font-weight: 600;
  cursor: pointer;
}

@keyframes rotate {
  to {
    transform: rotate(360deg);
  }
}
</style>
