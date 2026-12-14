
<script setup lang="ts">
import {
  computed,
  onMounted,
  ref
} from 'vue'

import {
  Users,
  UserPlus,
  Search,
  RefreshCw,
  Pencil,
  UserCheck,
  UserX,
  X,
  Save,
  Mail,
  Phone,
  FileText,
  AlertCircle
} from 'lucide-vue-next'

import type {
  Cliente,
  ClienteInput
} from '../types/clientes'

// ==========================================
// PROPS
// ==========================================

const props = defineProps<{
  esAdministrador: boolean
}>()

// ==========================================
// ESTADO
// ==========================================

const clientes = ref<Cliente[]>([])
const busqueda = ref('')
const incluirInactivos = ref(false)

const cargando = ref(false)
const guardando = ref(false)
const modalAbierto = ref(false)

const error = ref('')
const mensaje = ref('')

let solicitudActual = 0

const formulario = ref<ClienteInput>({
  nombre: '',
  telefono: '',
  correo: '',
  direccion: '',
  rfc: '',
  observaciones: ''
})

// ==========================================
// INDICADORES
// ==========================================

const totalClientes = computed(
  () => clientes.value.length
)

const clientesActivos = computed(
  () => clientes.value.filter(
    (cliente) => cliente.activo
  ).length
)

const clientesConRFC = computed(
  () => clientes.value.filter(
    (cliente) => cliente.rfc.trim().length > 0
  ).length
)

const editando = computed(
  () => formulario.value.id !== undefined
)

// ==========================================
// FUNCIONES AUXILIARES
// ==========================================

function errorLegible(
  excepcion: unknown
): string {
  return excepcion instanceof Error
    ? excepcion.message
    : 'Ocurrió un error inesperado.'
}

function limpiarMensajes(): void {
  error.value = ''
  mensaje.value = ''
}

function formularioVacio(): ClienteInput {
  return {
    nombre: '',
    telefono: '',
    correo: '',
    direccion: '',
    rfc: '',
    observaciones: ''
  }
}

// ==========================================
// CONSULTAR CLIENTES
// ==========================================

async function cargarClientes(): Promise<void> {
  const solicitud = ++solicitudActual

  cargando.value = true
  error.value = ''

  try {
    const resultado = await window.posAPI.listarClientes(
      busqueda.value,
      incluirInactivos.value
    )

    if (solicitud === solicitudActual) {
      clientes.value = resultado
    }
  } catch (excepcion) {
    if (solicitud === solicitudActual) {
      error.value = errorLegible(excepcion)
    }
  } finally {
    if (solicitud === solicitudActual) {
      cargando.value = false
    }
  }
}

// ==========================================
// NUEVO CLIENTE
// ==========================================

function abrirNuevoCliente(): void {
  limpiarMensajes()
  formulario.value = formularioVacio()
  modalAbierto.value = true
}

// ==========================================
// EDITAR CLIENTE
// ==========================================

function editarCliente(cliente: Cliente): void {
  limpiarMensajes()

  formulario.value = {
    id: cliente.id,
    nombre: cliente.nombre,
    telefono: cliente.telefono,
    correo: cliente.correo,
    direccion: cliente.direccion,
    rfc: cliente.rfc,
    observaciones: cliente.observaciones
  }

  modalAbierto.value = true
}

// ==========================================
// CERRAR FORMULARIO
// ==========================================

function cerrarFormulario(): void {
  if (guardando.value) return

  modalAbierto.value = false
  formulario.value = formularioVacio()
}

// ==========================================
// GUARDAR
// ==========================================

async function guardarCliente(): Promise<void> {
  if (guardando.value) return

  limpiarMensajes()

  if (formulario.value.nombre.trim().length < 2) {
    error.value =
      'El nombre debe tener al menos dos caracteres.'
    return
  }

  guardando.value = true

  try {
    await window.posAPI.guardarCliente({
      ...formulario.value,
      nombre: formulario.value.nombre.trim(),
      telefono: formulario.value.telefono.trim(),
      correo: formulario.value.correo.trim(),
      direccion: formulario.value.direccion.trim(),
      rfc: formulario.value.rfc.trim().toUpperCase(),
      observaciones:
        formulario.value.observaciones.trim()
    })

    const eraEdicion = editando.value

    modalAbierto.value = false
    formulario.value = formularioVacio()

    mensaje.value = eraEdicion
      ? 'Cliente actualizado correctamente.'
      : 'Cliente registrado correctamente.'

    await cargarClientes()
  } catch (excepcion) {
    error.value = errorLegible(excepcion)
  } finally {
    guardando.value = false
  }
}

// ==========================================
// ACTIVAR / DESACTIVAR
// ==========================================

async function cambiarEstado(
  cliente: Cliente
): Promise<void> {
  if (!props.esAdministrador) return

  const nuevoEstado = !cliente.activo

  const accion = nuevoEstado
    ? 'activar'
    : 'desactivar'

  const confirmado = window.confirm(
    `¿Deseas ${accion} al cliente "${cliente.nombre}"?`
  )

  if (!confirmado) return

  limpiarMensajes()

  try {
    await window.posAPI.cambiarEstadoCliente({
      clienteId: cliente.id,
      activo: nuevoEstado
    })

    mensaje.value = nuevoEstado
      ? 'Cliente activado correctamente.'
      : 'Cliente desactivado correctamente.'

    await cargarClientes()
  } catch (excepcion) {
    error.value = errorLegible(excepcion)
  }
}

// ==========================================
// FORMATO
// ==========================================

function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? '')
    .join('')
}

// ==========================================
// INICIALIZACIÓN
// ==========================================

onMounted(() => {
  void cargarClientes()
})
</script>

<template>
  <section class="clientes-view">
    <!-- =====================================
         ENCABEZADO
    ====================================== -->

    <header class="clientes-header">
      <div>
        <span class="clientes-eyebrow">
          GESTIÓN COMERCIAL
        </span>

        <h1>Clientes</h1>

        <p>
          Administra los clientes habituales
          de tu papelería.
        </p>
      </div>

      <button
        type="button"
        class="btn-primary"
        @click="abrirNuevoCliente"
      >
        <UserPlus :size="18" />
        Nuevo cliente
      </button>
    </header>

    <!-- =====================================
         MENSAJES
    ====================================== -->

    <div
      v-if="mensaje"
      class="mensaje mensaje-exito"
      role="status"
    >
      <UserCheck :size="18" />
      <span>{{ mensaje }}</span>
      <button
        type="button"
        aria-label="Cerrar mensaje"
        @click="mensaje = ''"
      >
        <X :size="16" />
      </button>
    </div>

    <div
      v-if="error"
      class="mensaje mensaje-error"
      role="alert"
    >
      <AlertCircle :size="18" />
      <span>{{ error }}</span>
      <button
        type="button"
        aria-label="Cerrar error"
        @click="error = ''"
      >
        <X :size="16" />
      </button>
    </div>

    <!-- =====================================
         ESTADÍSTICAS
    ====================================== -->

    <div class="clientes-stats">
      <article class="stat-card">
        <div class="stat-icon">
          <Users :size="21" />
        </div>

        <div>
          <span>Registros mostrados</span>
          <strong>{{ totalClientes }}</strong>
        </div>
      </article>

      <article class="stat-card">
        <div class="stat-icon">
          <UserCheck :size="21" />
        </div>

        <div>
          <span>Activos mostrados</span>
          <strong>{{ clientesActivos }}</strong>
        </div>
      </article>

      <article class="stat-card">
        <div class="stat-icon">
          <FileText :size="21" />
        </div>

        <div>
          <span>Con RFC</span>
          <strong>{{ clientesConRFC }}</strong>
        </div>
      </article>
    </div>

    <!-- =====================================
         LISTADO
    ====================================== -->

    <div class="clientes-panel">
      <div class="panel-top">
        <div>
          <h2>Directorio de clientes</h2>
          <p>
            Busca, consulta y actualiza
            los datos registrados.
          </p>
        </div>

        <button
          type="button"
          class="btn-icon"
          title="Actualizar listado"
          aria-label="Actualizar listado"
          :disabled="cargando"
          @click="cargarClientes"
        >
          <RefreshCw
            :size="19"
            :class="{ girando: cargando }"
          />
        </button>
      </div>

      <div class="toolbar">
        <label class="buscador">
          <Search :size="18" />

          <input
            v-model="busqueda"
            type="search"
            placeholder="Buscar por nombre, teléfono, correo o RFC..."
            @keyup.enter="cargarClientes"
          />
        </label>

        <button
          type="button"
          class="btn-secondary"
          :disabled="cargando"
          @click="cargarClientes"
        >
          Buscar
        </button>

        <label class="filtro-inactivos">
          <input
            v-model="incluirInactivos"
            type="checkbox"
            @change="cargarClientes"
          />

          Incluir inactivos
        </label>
      </div>

      <div
        v-if="cargando && clientes.length === 0"
        class="estado-vacio"
      >
        <RefreshCw class="girando" :size="26" />
        <p>Cargando clientes...</p>
      </div>

      <div
        v-else-if="!cargando && clientes.length === 0"
        class="estado-vacio"
      >
        <Users :size="34" />

        <h3>No se encontraron clientes</h3>

        <p>
          Registra tu primer cliente o modifica
          los criterios de búsqueda.
        </p>

        <button
          type="button"
          class="btn-primary"
          @click="abrirNuevoCliente"
        >
          <UserPlus :size="17" />
          Registrar cliente
        </button>
      </div>

      <div
        v-else
        class="tabla-scroll"
      >
        <table class="tabla-clientes">
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Contacto</th>
              <th>RFC</th>
              <th>Estado</th>
              <th class="acciones-col">Acciones</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="cliente in clientes"
              :key="cliente.id"
            >
              <td>
                <div class="cliente-identidad">
                  <div class="cliente-avatar">
                    {{ iniciales(cliente.nombre) }}
                  </div>

                  <div>
                    <strong>{{ cliente.nombre }}</strong>
                    <small>
                      Cliente #{{ cliente.id }}
                    </small>
                  </div>
                </div>
              </td>

              <td>
                <div class="contacto">
                  <span v-if="cliente.telefono">
                    <Phone :size="13" />
                    {{ cliente.telefono }}
                  </span>

                  <span v-if="cliente.correo">
                    <Mail :size="13" />
                    {{ cliente.correo }}
                  </span>

                  <span
                    v-if="!cliente.telefono && !cliente.correo"
                    class="texto-muted"
                  >
                    Sin contacto
                  </span>
                </div>
              </td>

              <td>
                <span class="texto-rfc">
                  {{ cliente.rfc || 'Sin RFC' }}
                </span>
              </td>

              <td>
                <span
                  class="estado-badge"
                  :class="cliente.activo
                    ? 'estado-activo'
                    : 'estado-inactivo'"
                >
                  {{ cliente.activo ? 'Activo' : 'Inactivo' }}
                </span>
              </td>

              <td>
                <div class="acciones">
                  <button
                    type="button"
                    class="accion"
                    title="Editar cliente"
                    :aria-label="`Editar ${cliente.nombre}`"
                    @click="editarCliente(cliente)"
                  >
                    <Pencil :size="17" />
                  </button>

                  <button
                    v-if="esAdministrador"
                    type="button"
                    class="accion"
                    :title="cliente.activo
                      ? 'Desactivar cliente'
                      : 'Activar cliente'"
                    :aria-label="cliente.activo
                      ? `Desactivar ${cliente.nombre}`
                      : `Activar ${cliente.nombre}`"
                    @click="cambiarEstado(cliente)"
                  >
                    <UserX
                      v-if="cliente.activo"
                      :size="17"
                    />

                    <UserCheck
                      v-else
                      :size="17"
                    />
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <footer class="panel-footer">
        Se muestran hasta 200 clientes por búsqueda.
      </footer>
    </div>

    <!-- =====================================
         MODAL DE CLIENTE
    ====================================== -->

    <div
      v-if="modalAbierto"
      class="modal-overlay"
      @click.self="cerrarFormulario"
    >
      <section
        class="modal-cliente"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-modal-cliente"
      >
        <header class="modal-header">
          <div>
            <span class="clientes-eyebrow">
              {{ editando ? 'ACTUALIZAR DATOS' : 'NUEVO REGISTRO' }}
            </span>

            <h2 id="titulo-modal-cliente">
              {{ editando ? 'Editar cliente' : 'Registrar cliente' }}
            </h2>
          </div>

          <button
            type="button"
            class="btn-icon"
            aria-label="Cerrar formulario"
            :disabled="guardando"
            @click="cerrarFormulario"
          >
            <X :size="20" />
          </button>
        </header>

        <form
          class="formulario-cliente"
          @submit.prevent="guardarCliente"
        >
          <div class="campos">
            <label class="campo ancho-completo">
              <span>Nombre completo o razón social *</span>

              <input
                v-model="formulario.nombre"
                type="text"
                maxlength="150"
                minlength="2"
                required
                autocomplete="name"
                placeholder="Nombre del cliente"
              />
            </label>

            <label class="campo">
              <span>Teléfono</span>

              <input
                v-model="formulario.telefono"
                type="tel"
                maxlength="30"
                autocomplete="tel"
                placeholder="Número de contacto"
              />
            </label>

            <label class="campo">
              <span>Correo electrónico</span>

              <input
                v-model="formulario.correo"
                type="email"
                maxlength="150"
                autocomplete="email"
                placeholder="cliente@correo.com"
              />
            </label>

            <label class="campo ancho-completo">
              <span>RFC (opcional)</span>

              <input
                v-model="formulario.rfc"
                type="text"
                maxlength="13"
                placeholder="RFC del cliente"
                class="rfc-input"
              />

              <small>
                Dato informativo para comprobantes comerciales.
              </small>
            </label>

            <label class="campo ancho-completo">
              <span>Dirección</span>

              <textarea
                v-model="formulario.direccion"
                maxlength="500"
                rows="2"
                placeholder="Dirección del cliente"
              />
            </label>

            <label class="campo ancho-completo">
              <span>Observaciones</span>

              <textarea
                v-model="formulario.observaciones"
                maxlength="1000"
                rows="3"
                placeholder="Notas internas sobre el cliente"
              />
            </label>
          </div>

          <footer class="modal-actions">
            <button
              type="button"
              class="btn-secondary"
              :disabled="guardando"
              @click="cerrarFormulario"
            >
              Cancelar
            </button>

            <button
              type="submit"
              class="btn-primary"
              :disabled="guardando"
            >
              <Save :size="17" />

              {{ guardando ? 'Guardando...' : 'Guardar cliente' }}
            </button>
          </footer>
        </form>
      </section>
    </div>
  </section>
</template>

<style scoped lang="scss">
.clientes-view {
  --cv-accent: #579cbd;
  --cv-border: rgba(130, 155, 180, .17);
  --cv-muted: #8493a8;

  display: grid;
  gap: 24px;
  color: inherit;

  button,
  input,
  textarea {
    font: inherit;
  }

  button {
    cursor: pointer;
  }

  button:disabled {
    opacity: .55;
    cursor: not-allowed;
  }
}

.clientes-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;

  h1 {
    margin: 5px 0 7px;
    font-size: clamp(26px, 3vw, 34px);
    letter-spacing: -.045em;
  }

  p {
    margin: 0;
    color: var(--cv-muted);
    font-size: 14px;
  }
}

.clientes-eyebrow {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: .19em;
  color: var(--cv-accent);
}

.btn-primary,
.btn-secondary,
.btn-icon,
.accion {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  border: 1px solid var(--cv-border);
  border-radius: 11px;
  transition:
    transform .2s ease,
    background .2s ease,
    border-color .2s ease;

  &:not(:disabled):hover {
    transform: translateY(-1px);
  }
}

.btn-primary {
  padding: 12px 17px;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, #447f9f, #62a4c7);
  border-color: transparent;
  box-shadow: 0 8px 24px rgba(62, 137, 180, .19);
}

.btn-secondary {
  padding: 11px 15px;
  color: inherit;
  background: rgba(130, 155, 180, .07);
}

.btn-icon,
.accion {
  height: 39px;
  width: 39px;
  background: rgba(130, 155, 180, .07);
  color: inherit;
}

.mensaje {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px solid;
  padding: 12px 14px;
  border-radius: 12px;
  font-size: 13px;

  span {
    flex: 1;
  }

  button {
    border: none;
    background: transparent;
    color: inherit;
    padding: 3px;
  }
}

.mensaje-exito {
  color: #3f9a78;
  background: rgba(63, 154, 120, .08);
  border-color: rgba(63, 154, 120, .2);
}

.mensaje-error {
  color: #d47878;
  background: rgba(212, 120, 120, .08);
  border-color: rgba(212, 120, 120, .2);
}

.clientes-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}

.stat-card {
  display: flex;
  align-items: center;
  gap: 15px;
  padding: 20px;
  border: 1px solid var(--cv-border);
  border-radius: 17px;
  background: rgba(130, 155, 180, .045);

  .stat-icon {
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border-radius: 13px;
    color: var(--cv-accent);
    background: rgba(87, 156, 189, .12);
  }

  span {
    display: block;
    font-size: 12px;
    color: var(--cv-muted);
  }

  strong {
    display: block;
    margin-top: 4px;
    font-size: 27px;
    line-height: 1.2;
  }
}

.clientes-panel {
  min-width: 0;
  border: 1px solid var(--cv-border);
  border-radius: 18px;
  overflow: hidden;
  background: rgba(130, 155, 180, .035);
}

.panel-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 22px;
  gap: 16px;

  h2 {
    margin: 0 0 6px;
    font-size: 18px;
  }

  p {
    margin: 0;
    color: var(--cv-muted);
    font-size: 12px;
  }
}

.toolbar {
  display: flex;
  gap: 10px;
  align-items: center;
  padding: 0 22px 20px;
  flex-wrap: wrap;
}

.buscador {
  flex: 1;
  min-width: 220px;
  display: flex;
  align-items: center;
  gap: 11px;
  border: 1px solid var(--cv-border);
  border-radius: 11px;
  padding: 0 13px;
  color: var(--cv-muted);
  background: rgba(130, 155, 180, .045);

  input {
    width: 100%;
    border: none;
    outline: none;
    color: inherit;
    background: transparent;
    padding: 12px 0;

    &::placeholder {
      color: var(--cv-muted);
    }
  }
}

.filtro-inactivos {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--cv-muted);
  white-space: nowrap;

  input {
    accent-color: var(--cv-accent);
  }
}

.tabla-scroll {
  overflow-x: auto;
}

.tabla-clientes {
  width: 100%;
  min-width: 740px;
  border-collapse: collapse;
  text-align: left;

  th {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: .045em;
    color: var(--cv-muted);
    padding: 15px 19px;
    background: rgba(130, 155, 180, .055);
  }

  td {
    padding: 15px 19px;
    border-top: 1px solid var(--cv-border);
    font-size: 13px;
  }

  tbody tr {
    transition: background .2s ease;

    &:hover {
      background: rgba(87, 156, 189, .055);
    }
  }
}

.cliente-identidad {
  display: flex;
  align-items: center;
  gap: 11px;

  strong,
  small {
    display: block;
  }

  small {
    font-size: 11px;
    color: var(--cv-muted);
    margin-top: 3px;
  }
}

.cliente-avatar {
  display: grid;
  place-items: center;
  width: 39px;
  height: 39px;
  flex-shrink: 0;
  border-radius: 12px;
  background: rgba(87, 156, 189, .12);
  color: var(--cv-accent);
  font-size: 12px;
  font-weight: 800;
}

.contacto {
  display: grid;
  gap: 5px;

  span {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 12px;
  }
}

.texto-muted {
  color: var(--cv-muted);
}

.texto-rfc {
  font-size: 12px;
  letter-spacing: .025em;
}

.estado-badge {
  display: inline-block;
  padding: 6px 9px;
  border-radius: 8px;
  font-size: 11px;
  font-weight: 700;
}

.estado-activo {
  color: #439b79;
  background: rgba(67, 155, 121, .11);
}

.estado-inactivo {
  color: #b78452;
  background: rgba(183, 132, 82, .11);
}

.acciones {
  display: flex;
  gap: 7px;
}

.acciones-col {
  width: 115px;
}

.panel-footer {
  padding: 14px 22px;
  border-top: 1px solid var(--cv-border);
  color: var(--cv-muted);
  font-size: 11px;
}

.estado-vacio {
  min-height: 265px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 10px;
  padding: 30px;
  text-align: center;
  color: var(--cv-muted);

  h3 {
    margin: 0;
    color: inherit;
    font-size: 17px;
  }

  p {
    margin: 0 0 8px;
    font-size: 13px;
  }
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1000;
  display: grid;
  place-items: center;
  background: rgba(4, 10, 22, .72);
  backdrop-filter: blur(8px);
  padding: 18px;
}

.modal-cliente {
  width: min(100%, 680px);
  max-height: calc(100vh - 36px);
  overflow-y: auto;
  background: #172235;
  color: #f0f4fa;
  border: 1px solid rgba(145, 170, 195, .24);
  border-radius: 20px;
  box-shadow: 0 25px 85px rgba(0, 0, 0, .35);
}

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 23px 25px;
  border-bottom: 1px solid var(--cv-border);

  h2 {
    margin: 6px 0 0;
    font-size: 22px;
  }
}

.formulario-cliente {
  padding: 23px 25px 25px;
}

.campos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 18px;
}

.campo {
  display: flex;
  flex-direction: column;
  gap: 8px;

  span {
    font-size: 12px;
    font-weight: 650;
  }

  small {
    color: #92a1b3;
    font-size: 11px;
  }

  input,
  textarea {
    width: 100%;
    box-sizing: border-box;
    background: rgba(255, 255, 255, .045);
    color: inherit;
    border: 1px solid rgba(145, 170, 195, .2);
    border-radius: 10px;
    outline: none;
    padding: 12px;
    resize: vertical;
    transition: border-color .2s ease;

    &:focus {
      border-color: var(--cv-accent);
    }

    &::placeholder {
      color: #8291a5;
    }
  }
}

.ancho-completo {
  grid-column: 1 / -1;
}

.rfc-input {
  text-transform: uppercase;
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 25px;
  padding-top: 20px;
  border-top: 1px solid var(--cv-border);
}

.girando {
  animation: clientes-girar .9s linear infinite;
}

@keyframes clientes-girar {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 720px) {
  .clientes-stats {
    grid-template-columns: 1fr;
  }

  .campos {
    grid-template-columns: 1fr;
  }

  .modal-header,
  .formulario-cliente {
    padding: 18px;
  }

  .toolbar {
    align-items: stretch;

    .buscador {
      flex-basis: 100%;
    }
  }
}
</style>
