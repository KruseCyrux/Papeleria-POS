
<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Component } from 'vue'
import type { UsuarioSesion } from '../types/session'

import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  PackagePlus,
  Truck,
  Wallet,
  BarChart3,
  Users,
  Settings,
  LogOut,
  ChevronRight,
  ClipboardList,
  Monitor,
  ArrowUpRight,
  Clock3,
  Boxes,
  Store,
  ShieldCheck
} from 'lucide-vue-next'

// ==========================================
// PROPS Y EVENTOS
// ==========================================

const props = defineProps<{
  usuario: UsuarioSesion
}>()

const emit = defineEmits<{
  cerrarSesion: []
}>()

// ==========================================
// TIPOS
// ==========================================

type Modulo =
  | 'dashboard'
  | 'ventas'
  | 'productos'
  | 'inventario'
  | 'compras'
  | 'proveedores'
  | 'caja'
  | 'reportes'
  | 'usuarios'
  | 'configuracion'

interface ModuloNavegacion {
  id: Modulo
  titulo: string
  icono: Component
  grupo: string
  soloAdmin?: boolean
}

// ==========================================
// ESTADOS DEL USUARIO
// ==========================================

const moduloActual = ref<Modulo>('dashboard')

const esAdministrador = computed(() =>
  props.usuario.roles.includes('ADMINISTRADOR')
)

const primerNombre = computed(() =>
  props.usuario.nombre.trim().split(/\s+/)[0] ||
  props.usuario.username
)

const iniciales = computed(() =>
  props.usuario.nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((nombre) => nombre[0]?.toUpperCase())
    .join('') || 'U'
)

const rolActual = computed(() =>
  esAdministrador.value ? 'Administrador' : 'Cajero'
)

// ==========================================
// NAVEGACIÓN
// ==========================================

const modulos: ModuloNavegacion[] = [
  {
    id: 'dashboard',
    titulo: 'Resumen general',
    icono: LayoutDashboard,
    grupo: 'GENERAL'
  },
  {
    id: 'ventas',
    titulo: 'Punto de venta',
    icono: ShoppingCart,
    grupo: 'OPERACIONES'
  },
  {
    id: 'productos',
    titulo: 'Productos y servicios',
    icono: Package,
    grupo: 'OPERACIONES'
  },
  {
    id: 'inventario',
    titulo: 'Inventario',
    icono: Boxes,
    grupo: 'OPERACIONES'
  },
  {
    id: 'caja',
    titulo: 'Caja',
    icono: Wallet,
    grupo: 'OPERACIONES'
  },
  {
    id: 'compras',
    titulo: 'Compras',
    icono: PackagePlus,
    grupo: 'ADMINISTRACIÓN',
    soloAdmin: true
  },
  {
    id: 'proveedores',
    titulo: 'Proveedores',
    icono: Truck,
    grupo: 'ADMINISTRACIÓN',
    soloAdmin: true
  },
  {
    id: 'reportes',
    titulo: 'Reportes',
    icono: BarChart3,
    grupo: 'ADMINISTRACIÓN',
    soloAdmin: true
  },
  {
    id: 'usuarios',
    titulo: 'Usuarios y permisos',
    icono: Users,
    grupo: 'SISTEMA',
    soloAdmin: true
  },
  {
    id: 'configuracion',
    titulo: 'Configuración',
    icono: Settings,
    grupo: 'SISTEMA',
    soloAdmin: true
  }
]

const grupos = [
  'GENERAL',
  'OPERACIONES',
  'ADMINISTRACIÓN',
  'SISTEMA'
]

const modulosVisibles = computed(() =>
  modulos.filter(
    (modulo) => !modulo.soloAdmin || esAdministrador.value
  )
)

const moduloSeleccionado = computed(() =>
  modulosVisibles.value.find(
    (modulo) => modulo.id === moduloActual.value
  )
)

function navegar(id: Modulo): void {
  const permitido = modulosVisibles.value.some(
    (modulo) => modulo.id === id
  )

  if (!permitido) return

  moduloActual.value = id
}

// ==========================================
// INDICADORES
// ==========================================

const metricas = [
  {
    titulo: 'Ventas del día',
    icono: ShoppingCart
  },
  {
    titulo: 'Productos registrados',
    icono: Package
  },
  {
    titulo: 'Existencias bajas',
    icono: Boxes
  },
  {
    titulo: 'Estado de caja',
    icono: Wallet
  }
]

const accesosRapidos: Array<{
  id: Modulo
  nombre: string
  detalle: string
  icono: Component
}> = [
  {
    id: 'ventas',
    nombre: 'Nueva venta',
    detalle: 'Registrar productos y cobros',
    icono: ShoppingCart
  },
  {
    id: 'productos',
    nombre: 'Productos',
    detalle: 'Consultar el catálogo',
    icono: Package
  },
  {
    id: 'inventario',
    nombre: 'Inventario',
    detalle: 'Consultar existencias',
    icono: ClipboardList
  },
  {
    id: 'caja',
    nombre: 'Caja',
    detalle: 'Aperturas y cierres',
    icono: Wallet
  }
]

// ==========================================
// FECHA ACTUAL
// ==========================================

const hoy = new Intl.DateTimeFormat('es-MX', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric'
}).format(new Date())
</script>

<template>
  <div class="workspace">

    <!-- =====================================
         SIDEBAR
    ====================================== -->

    <aside class="sidebar">
      <div class="brand">
        <div class="brand-logo">
          <Store :size="23" />
        </div>

        <div class="brand-copy">
          <strong>Papelería POS</strong>
          <small>Gestión comercial</small>
        </div>
      </div>

      <nav class="sidebar-content">
        <div
          v-for="grupo in grupos"
          :key="grupo"
          class="nav-group"
        >
          <p
            v-if="modulosVisibles.some(m => m.grupo === grupo)"
            class="group-title"
          >
            {{ grupo }}
          </p>

          <button
            v-for="modulo in modulosVisibles.filter(
              m => m.grupo === grupo
            )"
            :key="modulo.id"
            type="button"
            class="nav-item"
            :class="{
              active: moduloActual === modulo.id
            }"
            @click="navegar(modulo.id)"
          >
            <component
              :is="modulo.icono"
              :size="19"
              :stroke-width="1.9"
            />

            <span>{{ modulo.titulo }}</span>

            <ChevronRight
              v-if="moduloActual === modulo.id"
              :size="15"
            />
          </button>
        </div>
      </nav>

      <div class="sidebar-bottom">
        <div class="local-indicator">
          <span class="signal"></span>
          Aplicación de escritorio
        </div>

        <button
          type="button"
          class="logout"
          @click="emit('cerrarSesion')"
        >
          <LogOut :size="18" />
          Cerrar sesión
        </button>
      </div>
    </aside>

    <!-- =====================================
         COLUMNA PRINCIPAL
    ====================================== -->

    <div class="main-column">

      <!-- BARRA SUPERIOR FIJA -->

      <header class="topbar">
        <div class="breadcrumb">
          <span>Panel de control</span>

          <ChevronRight :size="15" />

          <strong>
            {{ moduloSeleccionado?.titulo }}
          </strong>
        </div>

        <div class="topbar-right">
          <div class="desktop-label">
            <Monitor :size="17" />
            <span>Escritorio</span>
          </div>

          <span class="top-divider"></span>

          <div class="top-user">
            <div class="avatar">
              {{ iniciales }}
            </div>

            <div class="top-user-name">
              <strong>{{ usuario.nombre }}</strong>
              <small>{{ rolActual }}</small>
            </div>
          </div>
        </div>
      </header>

      <!-- =====================================
           CONTENIDO CON SCROLL
      ====================================== -->

      <main class="content">

        <template v-if="moduloActual === 'dashboard'">

          <!-- ENCABEZADO -->

          <div class="page-intro">
            <div>
              <p class="eyebrow">PANEL PRINCIPAL</p>

              <h1>
                ¡Bienvenido, {{ primerNombre }}!
              </h1>

              <p class="subtitle">
                Aquí tendrás un resumen de las
                operaciones de tu papelería.
              </p>
            </div>

            <div class="date-pill">
              <Clock3 :size="17" />
              {{ hoy }}
            </div>
          </div>

          <!-- BANNER -->

          <section class="welcome-banner">
            <div class="banner-copy">
              <span class="banner-label">
                TU ESPACIO DE TRABAJO
              </span>

              <h2>
                Todo tu negocio, en un solo lugar.
              </h2>

              <p>
                Accede rápidamente a ventas,
                inventario y caja desde este panel.
              </p>

              <button
                type="button"
                @click="navegar('ventas')"
              >
                Ir al punto de venta

                <ArrowUpRight :size="17" />
              </button>
            </div>

            <div class="banner-art" aria-hidden="true">
              <ShoppingCart
                :size="90"
                :stroke-width="1"
              />
            </div>
          </section>

          <!-- ESTADÍSTICAS -->

          <div class="section-heading">
            <div>
              <h2>Resumen del negocio</h2>

              <p>
                Indicadores que conectaremos
                posteriormente con SQLite.
              </p>
            </div>

            <span class="pending-badge">
              Datos pendientes
            </span>
          </div>

          <section class="metrics-grid">
            <div
              v-for="metrica in metricas"
              :key="metrica.titulo"
              class="metric-card"
            >
              <div class="metric-top">
                <span>{{ metrica.titulo }}</span>

                <span class="metric-icon">
                  <component
                    :is="metrica.icono"
                    :size="19"
                  />
                </span>
              </div>

              <strong class="metric-value">
                —
              </strong>

              <small>
                Pendiente de integración
              </small>
            </div>
          </section>

          <!-- PARTE INFERIOR -->

          <div class="two-columns">

            <!-- ACCESOS RÁPIDOS -->

            <section class="panel">
              <div class="panel-heading">
                <h2>Accesos rápidos</h2>

                <p>
                  Continúa con las tareas habituales.
                </p>
              </div>

              <div class="quick-grid">
                <button
                  v-for="accion in accesosRapidos"
                  :key="accion.id"
                  type="button"
                  class="quick-action"
                  @click="navegar(accion.id)"
                >
                  <span class="quick-icon">
                    <component
                      :is="accion.icono"
                      :size="20"
                    />
                  </span>

                  <span class="quick-label">
                    <strong>
                      {{ accion.nombre }}
                    </strong>

                    <small>
                      {{ accion.detalle }}
                    </small>
                  </span>

                  <ChevronRight :size="16" />
                </button>
              </div>
            </section>

            <!-- ACTIVIDAD RECIENTE -->

            <section class="panel">
              <div class="panel-heading">
                <h2>Actividad reciente</h2>

                <p>
                  Últimas operaciones del negocio.
                </p>
              </div>

              <div class="empty-state">
                <div class="empty-icon">
                  <ClipboardList :size="27" />
                </div>

                <strong>
                  Aún no hay actividad para mostrar
                </strong>

                <p>
                  Las ventas, compras y movimientos
                  aparecerán aquí cuando conectemos
                  sus respectivos módulos.
                </p>
              </div>
            </section>
          </div>
        </template>

        <!-- =====================================
             MÓDULOS PENDIENTES
        ====================================== -->

        <template v-else>
          <div class="page-intro">
            <div>
              <p class="eyebrow">
                MÓDULO DEL SISTEMA
              </p>

              <h1>
                {{ moduloSeleccionado?.titulo }}
              </h1>

              <p class="subtitle">
                Sección preparada para integrar
                sus funcionalidades.
              </p>
            </div>
          </div>

          <section class="panel module-placeholder">
            <div class="module-icon">
              <component
                :is="moduloSeleccionado?.icono || ShieldCheck"
                :size="38"
              />
            </div>

            <h2>
              {{ moduloSeleccionado?.titulo }}
            </h2>

            <p>
              La navegación ya está preparada.
              Desarrollaremos las funciones de este
              módulo y sus operaciones con SQLite
              en las siguientes etapas.
            </p>

            <span class="pending-badge">
              Pendiente de implementación
            </span>

            <button
              type="button"
              @click="navegar('dashboard')"
            >
              Volver al resumen

              <ChevronRight :size="17" />
            </button>
          </section>
        </template>

      </main>
    </div>
  </div>
</template>

<style scoped lang="scss">
// ==========================================
// ESTRUCTURA PRINCIPAL
// ==========================================

.workspace {
  --primary: #265b9c;
  --text: #1a2c44;
  --muted: #738198;
  --line: #e5ebf3;

  display: grid;
  grid-template-columns: 255px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);

  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;

  margin: 0;
  padding: 0;

  overflow: hidden;

  background: #f5f7fb;
  color: var(--text);
  font-family: Inter, system-ui, sans-serif;

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  button {
    font: inherit;
  }
}

// ==========================================
// SIDEBAR
// ==========================================

.sidebar {
  display: flex;
  flex-direction: column;

  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;

  overflow-x: hidden;
  overflow-y: auto;

  background: linear-gradient(
    180deg,
    #142e50 0%,
    #102541 100%
  );

  color: #eef5ff;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;

  flex-shrink: 0;

  padding: 30px 22px 27px;

  border-bottom: 1px solid
    rgba(255, 255, 255, 0.08);
}

.brand-logo {
  width: 43px;
  height: 43px;

  flex-shrink: 0;

  display: grid;
  place-items: center;

  border-radius: 12px;

  background: linear-gradient(
    140deg,
    #4489d3,
    #2662a6
  );

  color: #fff;
}

.brand-copy {
  display: grid;
  gap: 3px;

  min-width: 0;

  strong {
    font-size: 16px;
  }

  small {
    font-size: 11px;
    color: #9db5d1;
  }
}

.sidebar-content {
  flex: 1 1 auto;
  min-height: 0;

  padding: 15px 12px 20px;

  overflow-y: auto;
  overflow-x: hidden;
}

.nav-group {
  margin-top: 18px;
}

.group-title {
  margin: 0 12px 10px;

  color: #8da9c9;
  font-size: 10px;

  letter-spacing: 1.25px;
  font-weight: 700;
}

.nav-item {
  width: 100%;
  min-height: 43px;

  display: flex;
  align-items: center;
  gap: 12px;

  padding: 0 13px;

  border: 1px solid transparent;
  border-radius: 9px;

  background: transparent;
  color: #b8c9df;

  text-align: left;
  cursor: pointer;

  transition:
    background 0.2s ease,
    color 0.2s ease;

  span {
    flex: 1;
    font-size: 12.5px;
    font-weight: 500;
    white-space: nowrap;
  }

  &:hover {
    background: rgba(
      255, 255, 255, 0.08
    );

    color: #fff;
  }

  &.active {
    background: rgba(
      109, 169, 241, 0.17
    );

    border-color: rgba(
      144, 187, 235, 0.13
    );

    color: #fff;
  }
}

.sidebar-bottom {
  flex-shrink: 0;

  padding: 15px 13px 22px;

  border-top: 1px solid
    rgba(255, 255, 255, 0.08);
}

.local-indicator {
  display: flex;
  align-items: center;
  gap: 9px;

  padding: 10px 12px 18px;

  color: #a7bad3;
  font-size: 11px;
}

.signal {
  width: 8px;
  height: 8px;

  flex-shrink: 0;

  border-radius: 50%;
  background: #63d4a6;
}

.logout {
  width: 100%;

  display: flex;
  align-items: center;
  gap: 12px;

  padding: 12px 13px;

  border: 0;
  border-radius: 9px;

  background: rgba(
    255, 255, 255, 0.065
  );

  color: #dbe8f7;
  cursor: pointer;

  &:hover {
    background: rgba(
      255, 255, 255, 0.12
    );
  }
}

// ==========================================
// COLUMNA PRINCIPAL
// ==========================================

.main-column {
  display: flex;
  flex-direction: column;

  width: 100%;
  height: 100%;

  min-width: 0;
  min-height: 0;

  overflow: hidden;
}

// ==========================================
// BARRA SUPERIOR
// ==========================================

.topbar {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;

  flex: 0 0 74px;

  width: 100%;
  min-width: 0;

  padding: 0 34px;
  gap: 24px;

  background: #fff;
  border-bottom: 1px solid var(--line);

  position: relative;
  z-index: 10;
}

.breadcrumb {
  display: flex;
  flex-direction: row;
  align-items: center;

  gap: 9px;

  flex: 0 1 auto;
  min-width: 0;

  color: #8592a5;
  font-size: 12px;

  span {
    white-space: nowrap;
  }

  strong {
    color: #243752;
    white-space: nowrap;
  }
}

.topbar-right {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-end;

  gap: 20px;

  flex: 0 0 auto;
  margin-left: auto;

  min-width: max-content;
}

.desktop-label {
  display: inline-flex;
  flex-direction: row;
  align-items: center;

  gap: 8px;

  white-space: nowrap;

  color: #697b93;
  font-size: 12px;
}

.top-divider {
  display: block;

  flex: 0 0 1px;

  width: 1px;
  height: 29px;

  background: var(--line);
}

.top-user {
  display: flex;
  flex-direction: row;
  align-items: center;
  justify-content: flex-end;

  gap: 10px;

  flex-shrink: 0;
  white-space: nowrap;
}

.avatar {
  flex: 0 0 37px;

  width: 37px;
  height: 37px;

  display: grid;
  place-items: center;

  border-radius: 50%;

  background: #e3edfa;
  color: #255b9a;

  font-size: 12px;
  font-weight: 750;
}

.top-user-name {
  display: flex;
  flex-direction: column;
  align-items: flex-start;

  gap: 3px;

  strong {
    color: #243752;
    font-size: 12px;
  }

  small {
    color: var(--muted);
    font-size: 10px;
  }
}

// ==========================================
// CONTENIDO CON SCROLL
// ==========================================

.content {
  flex: 1 1 0;

  display: block;

  width: 100%;
  min-width: 0;
  min-height: 0;

  max-width: none;

  margin: 0;
  padding: 31px 34px 48px;

  overflow-x: auto;
  overflow-y: auto;

  overscroll-behavior: contain;
  scrollbar-gutter: stable;

  // Scroll suave para navegación
  scroll-behavior: smooth;
}

// ==========================================
// ENCABEZADO
// ==========================================

.page-intro {
  display: flex;
  align-items: center;
  justify-content: space-between;

  gap: 20px;
  margin-bottom: 26px;

  h1 {
    margin: 0 0 7px;

    font-size: 27px;
    letter-spacing: -0.85px;
  }
}

.eyebrow {
  margin: 0 0 8px;

  color: #3972b4;

  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.3px;
}

.subtitle {
  margin: 0;

  color: var(--muted);
  font-size: 12.5px;
}

.date-pill {
  display: flex;
  align-items: center;
  gap: 9px;

  padding: 11px 14px;

  border: 1px solid var(--line);
  border-radius: 9px;

  background: #fff;
  color: #63758e;

  font-size: 11px;
  text-transform: capitalize;

  white-space: nowrap;
}

// ==========================================
// BANNER
// ==========================================

.welcome-banner {
  position: relative;

  display: flex;
  min-height: 211px;

  overflow: hidden;
  border-radius: 15px;

  background: linear-gradient(
    107deg,
    #1d477d,
    #2869b0 75%,
    #3679bd
  );

  color: #fff;
}

.banner-copy {
  position: relative;
  z-index: 1;

  padding: 27px 34px;

  h2 {
    margin: 12px 0 9px;
    font-size: 22px;
  }

  p {
    max-width: 550px;

    margin-bottom: 18px;

    color: #d6e7fb;

    font-size: 12.5px;
    line-height: 1.65;
  }

  button {
    display: flex;
    align-items: center;
    gap: 9px;

    padding: 10px 13px;

    border: 0;
    border-radius: 8px;

    background: #fff;
    color: #255e9f;

    font-weight: 700;
    cursor: pointer;

    transition:
      transform 0.2s ease,
      box-shadow 0.2s ease;

    &:hover {
      transform: translateY(-2px);

      box-shadow: 0 5px 15px
        rgba(0, 0, 0, 0.12);
    }
  }
}

.banner-label {
  color: #b9dbff;

  font-size: 10px;
  font-weight: 800;

  letter-spacing: 1.3px;
}

.banner-art {
  position: absolute;
  right: 6%;
  top: 25%;

  display: grid;
  place-items: center;

  width: 135px;
  height: 135px;

  border: 1px solid rgba(
    255, 255, 255, 0.22
  );

  border-radius: 25px;

  background: rgba(
    255, 255, 255, 0.12
  );

  transform: rotate(-10deg);
}

// ==========================================
// ESTADÍSTICAS
// ==========================================

.section-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;

  gap: 15px;

  margin: 30px 0 16px;

  h2 {
    margin: 0 0 5px;
    font-size: 15px;
  }

  p {
    margin: 0;

    color: var(--muted);
    font-size: 11.5px;
  }
}

.pending-badge {
  display: inline-flex;
  align-items: center;

  padding: 7px 10px;

  border-radius: 8px;

  background: #eef2f7;
  color: #77869a;

  font-size: 10.5px;
  white-space: nowrap;
}

.metrics-grid {
  display: grid;

  grid-template-columns:
    repeat(4, minmax(0, 1fr));

  gap: 15px;
}

.metric-card,
.panel {
  border: 1px solid var(--line);
  border-radius: 13px;

  background: #fff;

  box-shadow: 0 5px 15px
    rgba(18, 42, 73, 0.025);
}

.metric-card {
  min-width: 0;
  padding: 19px;
}

.metric-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;

  gap: 10px;

  color: #536681;

  font-size: 11.5px;
  font-weight: 650;
}

.metric-icon {
  display: grid;
  place-items: center;

  padding: 9px;

  flex-shrink: 0;

  border-radius: 9px;

  background: #eef5ff;
  color: #3b78bb;
}

.metric-value {
  display: block;

  margin: 17px 0 8px;

  color: #253c58;
  font-size: 27px;
}

.metric-card small {
  color: #94a0af;
  font-size: 10px;
}

// ==========================================
// ACCESOS RÁPIDOS Y ACTIVIDAD
// ==========================================

.two-columns {
  display: grid;

  grid-template-columns:
    minmax(0, 1.2fr) minmax(0, 1fr);

  gap: 17px;

  margin-top: 20px;
}

.panel {
  min-width: 0;
  padding: 22px;
}

.panel-heading {
  margin-bottom: 21px;

  h2 {
    margin: 0 0 5px;
    font-size: 15px;
  }

  p {
    margin: 0;
    color: var(--muted);
    font-size: 11.5px;
  }
}

.quick-grid {
  display: grid;

  grid-template-columns:
    repeat(2, minmax(0, 1fr));

  gap: 11px;
}

.quick-action {
  display: flex;
  align-items: center;

  gap: 10px;
  min-width: 0;

  padding: 14px 11px;

  border: 1px solid #e9eef6;
  border-radius: 10px;

  background: #fafcff;

  text-align: left;
  cursor: pointer;

  transition:
    border-color 0.2s ease,
    transform 0.2s ease;

  &:hover {
    border-color: #aac9ee;
    transform: translateY(-2px);
  }
}

.quick-icon {
  display: grid;
  place-items: center;

  flex-shrink: 0;

  padding: 9px;

  border-radius: 9px;

  background: #eaf2fc;
  color: #316aab;
}

.quick-label {
  display: grid;
  gap: 5px;

  flex: 1;
  min-width: 0;

  strong {
    font-size: 11.5px;
    color: #30435c;
  }

  small {
    color: #8190a4;
    font-size: 10px;
  }
}

.empty-state {
  min-height: 191px;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;

  gap: 10px;
  text-align: center;

  strong {
    font-size: 12px;
  }

  p {
    max-width: 285px;
    margin: 0;

    color: #8c99a8;

    font-size: 11px;
    line-height: 1.6;
  }
}

.empty-icon {
  padding: 14px;

  border-radius: 13px;

  background: #f0f5fb;
  color: #7c9bc0;
}

// ==========================================
// MÓDULOS PENDIENTES
// ==========================================

.module-placeholder {
  min-height: 440px;

  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;

  gap: 15px;
  text-align: center;

  h2 {
    margin: 0;
    font-size: 22px;
  }

  p {
    max-width: 500px;
    margin: 0;

    color: var(--muted);

    font-size: 12.5px;
    line-height: 1.75;
  }

  button {
    display: flex;
    align-items: center;
    gap: 8px;

    padding: 11px 15px;

    border: 0;
    border-radius: 9px;

    background: var(--primary);
    color: #fff;

    cursor: pointer;

    transition: background 0.2s ease;

    &:hover {
      background: #194779;
    }
  }
}

.module-icon {
  padding: 21px;

  border-radius: 20px;

  background: #eaf2fc;
  color: #356fb3;
}

// ==========================================
// DESKTOP: VENTANAS MÁS PEQUEÑAS
// ==========================================

@media (max-width: 1250px) {
  .workspace {
    grid-template-columns:
      225px minmax(0, 1fr);
  }

  .content,
  .topbar {
    padding-left: 22px;
    padding-right: 22px;
  }

  .two-columns {
    grid-template-columns: 1fr;
  }

  .metrics-grid {
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 1050px) {
  .workspace {
    grid-template-columns:
      210px minmax(0, 1fr);
  }

  .topbar-right {
    gap: 12px;
  }

  .metric-card {
    padding: 14px;
  }

  .quick-grid {
    grid-template-columns:
      repeat(2, minmax(0, 1fr));
  }

  .banner-art {
    opacity: 0.45;
  }
}
</style>
