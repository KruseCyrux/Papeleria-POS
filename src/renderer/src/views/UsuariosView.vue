<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  UserPlus,
  Search,
  Users,
  ShieldCheck,
  UserRound,
  X,
  Save,
  LockKeyhole,
  RefreshCw
} from 'lucide-vue-next'
import type { RolUsuario } from '../types/session'
import { ShoppingCart } from 'lucide-vue-next'

interface Usuario {
  id: number
  nombre: string
  correo: string
  username: string
  activo: boolean
  creadoEn: string
  roles: RolUsuario[]
}

type ModoFormulario = 'crear' | 'editar'

const usuarios = ref<Usuario[]>([])
const cargando = ref(false)
const guardando = ref(false)
const error = ref('')
const errorFormulario = ref('')
const busqueda = ref('')
const filtroRol = ref('TODOS')
const filtroEstado = ref('TODOS')

const mostrarFormulario = ref(false)
const modoFormulario = ref<ModoFormulario>('crear')
const usuarioEditando = ref<Usuario | null>(null)

const formulario = ref({
  nombre: '',
  correo: '',
  username: '',
  password: '',
  confirmar: '',
  administrador: false,
  cajero: true
})

const autorizador = ref({
  username: '',
  password: ''
})

const requiereAutorizacion = computed(() => {
  if (!mostrarFormulario.value) return false

  if (modoFormulario.value === 'crear') {
    return formulario.value.administrador
  }

  const yaEraAdministrador =
    usuarioEditando.value?.roles.includes('ADMINISTRADOR')

  return formulario.value.administrador ||
    Boolean(yaEraAdministrador)
})

const rolesSeleccionados = computed<RolUsuario[]>(() => {
  const roles: RolUsuario[] = []

  if (formulario.value.administrador) {
    roles.push('ADMINISTRADOR')
  }

  if (formulario.value.cajero) {
    roles.push('CAJERO')
  }

  return roles
})

const usuariosFiltrados = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()

  return usuarios.value.filter((usuario) => {
    const coincideTexto =
      !texto ||
      usuario.nombre.toLowerCase().includes(texto) ||
      usuario.correo.toLowerCase().includes(texto) ||
      usuario.username.toLowerCase().includes(texto)

    const coincideRol =
      filtroRol.value === 'TODOS' ||
      usuario.roles.includes(filtroRol.value as RolUsuario)

    const coincideEstado =
      filtroEstado.value === 'TODOS' ||
      (filtroEstado.value === 'ACTIVOS' && usuario.activo) ||
      (filtroEstado.value === 'INACTIVOS' && !usuario.activo)

    return coincideTexto && coincideRol && coincideEstado
  })
})

const totalActivos = computed(
  () => usuarios.value.filter((u) => u.activo).length
)

const totalAdministradores = computed(
  () => usuarios.value.filter(
    (u) => u.activo && u.roles.includes('ADMINISTRADOR')
  ).length
)

async function cargarUsuarios(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    usuarios.value = await window.posAPI.listarUsuarios()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible cargar los usuarios.'
  } finally {
    cargando.value = false
  }
}

function limpiarFormulario(): void {
  formulario.value = {
    nombre: '',
    correo: '',
    username: '',
    password: '',
    confirmar: '',
    administrador: false,
    cajero: true
  }

  autorizador.value = {
    username: '',
    password: ''
  }

  errorFormulario.value = ''
}

function abrirNuevo(): void {
  limpiarFormulario()
  usuarioEditando.value = null
  modoFormulario.value = 'crear'
  mostrarFormulario.value = true
}

function abrirEditar(usuario: Usuario): void {
  limpiarFormulario()
  usuarioEditando.value = usuario
  modoFormulario.value = 'editar'

  formulario.value = {
    nombre: usuario.nombre,
    correo: usuario.correo,
    username: usuario.username,
    password: '',
    confirmar: '',
    administrador: usuario.roles.includes('ADMINISTRADOR'),
    cajero: usuario.roles.includes('CAJERO')
  }

  mostrarFormulario.value = true
}

function cerrarFormulario(): void {
  if (guardando.value) return
  mostrarFormulario.value = false
  limpiarFormulario()
}

async function guardar(): Promise<void> {
  if (guardando.value) return

  errorFormulario.value = ''

  if (rolesSeleccionados.value.length === 0) {
    errorFormulario.value = 'Selecciona al menos un rol.'
    return
  }

  if (modoFormulario.value === 'crear') {
    if (formulario.value.password.length < 6) {
      errorFormulario.value =
        'La contraseña debe tener al menos 6 caracteres.'
      return
    }

    if (formulario.value.password !== formulario.value.confirmar) {
      errorFormulario.value = 'Las contraseñas no coinciden.'
      return
    }
  }

  if (
    requiereAutorizacion.value &&
    (!autorizador.value.username || !autorizador.value.password)
  ) {
    errorFormulario.value =
      'Introduce las credenciales del Administrador que autoriza.'
    return
  }

  guardando.value = true

  try {
    const credenciales = requiereAutorizacion.value
      ? {
          autorizador: {
            username: autorizador.value.username,
            password: autorizador.value.password
          }
        }
      : {}

    if (modoFormulario.value === 'crear') {
      await window.posAPI.crearUsuario({
        nombre: formulario.value.nombre,
        correo: formulario.value.correo,
        username: formulario.value.username,
        password: formulario.value.password,
        roles: rolesSeleccionados.value,
        ...credenciales
      })
    } else if (usuarioEditando.value) {
      await window.posAPI.actualizarRolesUsuario({
        usuarioId: usuarioEditando.value.id,
        roles: rolesSeleccionados.value,
        ...credenciales
      })
    }

    cerrarFormulario()
    mostrarFormulario.value = false
    await cargarUsuarios()
  } catch (err) {
    errorFormulario.value = err instanceof Error
      ? err.message
      : 'No se pudo guardar el usuario.'
  } finally {
    autorizador.value.password = ''
    formulario.value.password = ''
    formulario.value.confirmar = ''
    guardando.value = false
  }
}

async function cambiarEstado(usuario: Usuario): Promise<void> {
  const accion = usuario.activo ? 'desactivar' : 'activar'

  if (!confirm(`¿Deseas ${accion} a ${usuario.nombre}?`)) {
    return
  }

  let credenciales:
    | { username: string; password: string }
    | undefined

  if (
    !usuario.activo &&
    usuario.roles.includes('ADMINISTRADOR')
  ) {
    const username = prompt(
      'Username del Administrador que autoriza:'
    )

    if (username === null) return

    const password = prompt(
      'Contraseña del Administrador que autoriza:'
    )

    if (password === null) return

    credenciales = { username, password }
  }

  error.value = ''

  try {
    await window.posAPI.cambiarEstadoUsuario({
      usuarioId: usuario.id,
      activo: !usuario.activo,
      ...(credenciales ? { autorizador: credenciales } : {})
    })

    await cargarUsuarios()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo actualizar el estado.'
  } finally {
    if (credenciales) credenciales.password = ''
  }
}

function fechaCorta(valor: string): string {
  const fecha = new Date(valor)

  return Number.isNaN(fecha.getTime())
    ? '—'
    : new Intl.DateTimeFormat('es-MX', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      }).format(fecha)
}

onMounted(cargarUsuarios)
</script>

<template>
  <div class="users-page">
    <div class="page-heading">
      <div>
        <p class="eyebrow">ADMINISTRACIÓN DEL SISTEMA</p>
        <h1>Usuarios y permisos</h1>
        <p>
          Gestiona las cuentas, perfiles y accesos
          de tu Punto de Venta.
        </p>
      </div>

      <button class="primary-btn" @click="abrirNuevo">
        <UserPlus :size="18" />
        Nuevo usuario
      </button>
    </div>

    <section class="summary-grid">
      <div class="summary-card">
        <Users :size="20" />
        <span>Total de usuarios</span>
        <strong>{{ usuarios.length }}</strong>
      </div>

      <div class="summary-card">
        <UserRound :size="20" />
        <span>Usuarios activos</span>
        <strong>{{ totalActivos }}</strong>
      </div>

      <div class="summary-card">
        <ShieldCheck :size="20" />
        <span>Administradores activos</span>
        <strong>{{ totalAdministradores }}</strong>
      </div>
    </section>

    <section class="users-panel">
      <div class="panel-title">
        <div>
          <h2>Cuentas registradas</h2>
          <p>Consulta y administra los accesos del sistema.</p>
        </div>

        <button
          class="refresh-btn"
          type="button"
          :disabled="cargando"
          @click="cargarUsuarios"
        >
          <RefreshCw :size="16" />
          Actualizar
        </button>
      </div>

      <div class="filters">
        <div class="search-box">
          <Search :size="18" />
          <input
            v-model="busqueda"
            type="search"
            placeholder="Buscar por nombre, correo o username"
          />
        </div>

        <select v-model="filtroRol" aria-label="Filtrar por rol">
          <option value="TODOS">Todos los roles</option>
          <option value="ADMINISTRADOR">Administradores</option>
          <option value="CAJERO">Cajeros</option>
        </select>

        <select
          v-model="filtroEstado"
          aria-label="Filtrar por estado"
        >
          <option value="TODOS">Todos los estados</option>
          <option value="ACTIVOS">Activos</option>
          <option value="INACTIVOS">Inactivos</option>
        </select>
      </div>

      <p v-if="error" class="error-message" role="alert">
        {{ error }}
      </p>

      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Usuario</th>
              <th>Username</th>
              <th>Roles</th>
              <th>Estado</th>
              <th>Registro</th>
              <th>Acciones</th>
            </tr>
          </thead>

          <tbody>
            <tr v-if="cargando">
              <td colspan="6" class="empty-row">
                Cargando usuarios...
              </td>
            </tr>

            <tr
              v-for="usuario in (cargando ? [] : usuariosFiltrados)"
              :key="usuario.id"
            >
              <td>
                <strong>{{ usuario.nombre }}</strong>
                <small>{{ usuario.correo }}</small>
              </td>

              <td class="username">
                @{{ usuario.username }}
              </td>

              <td>
                <div class="role-tags">
                  <span
                    v-for="rol in usuario.roles"
                    :key="rol"
                    class="role-tag"
                    :class="rol.toLowerCase()"
                  >
                    {{
                      rol === 'ADMINISTRADOR'
                        ? 'Administrador'
                        : 'Cajero'
                    }}
                  </span>
                </div>
              </td>

              <td>
                <span
                  class="status-tag"
                  :class="{ inactive: !usuario.activo }"
                >
                  {{ usuario.activo ? 'Activo' : 'Inactivo' }}
                </span>
              </td>

              <td>{{ fechaCorta(usuario.creadoEn) }}</td>

              <td>
                <div class="table-actions">
                  <button
                    type="button"
                    @click="abrirEditar(usuario)"
                  >
                    Editar roles
                  </button>
                  <button
                    type="button"
                    :disabled="
                      !usuario.activo &&
                      usuario.roles.includes('ADMINISTRADOR')
                    "
                    :class="{ danger: usuario.activo }"
                    @click="cambiarEstado(usuario)"
                  >
                    {{ usuario.activo ? 'Desactivar' : 'Activar' }}
                  </button>
                </div>
              </td>
            </tr>

            <tr v-if="!cargando && !usuariosFiltrados.length">
              <td colspan="6" class="empty-row">
                No se encontraron usuarios.
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="table-footer">
        Mostrando {{ usuariosFiltrados.length }}
        de {{ usuarios.length }} usuarios.
      </p>
    </section>

    <div
      v-if="mostrarFormulario"
      class="modal-overlay"
      @click.self="cerrarFormulario"
    >
      <section
        class="user-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="user-modal-title"
      >
        <header class="modal-heading">
          <div>
            <p class="eyebrow">GESTIÓN DE USUARIOS</p>
            <h2 id="user-modal-title">
              {{
                modoFormulario === 'crear'
                  ? 'Crear nuevo usuario'
                  : 'Modificar roles'
              }}
            </h2>
          </div>

          <button
            type="button"
            class="close-btn"
            aria-label="Cerrar"
            @click="cerrarFormulario"
          >
            <X :size="20" />
          </button>
        </header>

        <form @submit.prevent="guardar">
          <div v-if="modoFormulario === 'crear'" class="form-grid">
            <label>
              Nombre completo
              <input
                v-model.trim="formulario.nombre"
                minlength="3"
                maxlength="120"
                required
              />
            </label>

            <label>
              Correo electrónico
              <input
                v-model.trim="formulario.correo"
                type="email"
                maxlength="254"
                required
              />
            </label>

            <label>
              Username
              <input
                v-model.trim="formulario.username"
                minlength="4"
                maxlength="30"
                pattern="[a-zA-Z0-9._-]+"
                required
              />
            </label>

            <div class="form-note">
              Cada usuario tendrá una cuenta individual
              para acceder y registrar sus operaciones.
            </div>

            <label>
              Contraseña
              <input
                v-model="formulario.password"
                type="password"
                autocomplete="new-password"
                minlength="6"
                placeholder="Mínimo 6 caracteres"
                required
              />
            </label>

            <label>
              Confirmar contraseña
              <input
                v-model="formulario.confirmar"
                type="password"
                autocomplete="new-password"
                minlength="6"
                required
              />
            </label>
          </div>

          <div class="roles-section">
            <h3>Roles asignados</h3>

  <div class="role-options">
  <!-- Rol Cajero -->
  <label class="role-option">
    <input
      v-model="formulario.cajero"
      type="checkbox"
    />

    <ShoppingCart :size="22" />

    <span>
      <strong>Cajero</strong>
      <small>Ventas y operaciones de caja</small>
    </span>
  </label>

  <!-- Rol Administrador -->
  <label class="role-option">
    <input
      v-model="formulario.administrador"
      type="checkbox"
    />

    <ShieldCheck :size="22" />

    <span>
      <strong>Administrador</strong>
      <small>Gestión y permisos del sistema</small>
    </span>
  </label>
</div>
</div>
          <div
            v-if="requiereAutorizacion"
            class="authorization-section"
          >
            <div class="authorization-heading">
              <LockKeyhole :size="20" />
              <div>
                <strong>Autorización administrativa</strong>
                <p>
                  Esta operación requiere las credenciales
                  de un Administrador activo.
                </p>
              </div>
            </div>

            <div class="form-grid">
              <label>
                Username del Administrador
                <input
                  v-model.trim="autorizador.username"
                  autocomplete="off"
                  required
                />
              </label>

              <label>
                Contraseña del Administrador
                <input
                  v-model="autorizador.password"
                  type="password"
                  autocomplete="off"
                  required
                />
              </label>
            </div>
          </div>

          <p
            v-if="errorFormulario"
            class="error-message"
            role="alert"
          >
            {{ errorFormulario }}
          </p>

          <footer class="modal-footer">
            <button
              type="button"
              class="secondary-btn"
              :disabled="guardando"
              @click="cerrarFormulario"
            >
              Cancelar
            </button>

            <button
              type="submit"
              class="primary-btn"
              :disabled="guardando"
            >
              <Save :size="17" />
              {{
                guardando
                  ? 'Guardando...'
                  : 'Guardar usuario'
              }}
            </button>
          </footer>
        </form>
      </section>
    </div>
  </div>
</template>

<style scoped lang="scss">
.users-page {
  width: 100%;
  min-width: 0;
  color: #1e3049;
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }
}

.page-heading,
.panel-title,
.modal-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
}

.page-heading {
  margin-bottom: 26px;

  h1 {
    margin: 0 0 8px;
    font-size: 27px;
    letter-spacing: -0.8px;
  }

  p:last-child {
    margin: 0;
    color: #73839a;
    font-size: 13px;
  }
}

.eyebrow {
  margin: 0 0 8px;
  color: #3972b4;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.3px;
}

.primary-btn,
.secondary-btn,
.refresh-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 43px;
  padding: 0 17px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}

.primary-btn {
  border: 0;
  background: #265b9c;
  color: #fff;

  &:hover {
    background: #194779;
  }
}

.secondary-btn,
.refresh-btn {
  border: 1px solid #dce5f0;
  background: white;
  color: #526781;
}

.summary-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 17px;
  margin-bottom: 24px;
}

.summary-card {
  display: grid;
  justify-items: start;
  gap: 11px;
  padding: 22px;
  border: 1px solid #e5ebf3;
  border-radius: 13px;
  background: #fff;

  svg {
    color: #3673b6;
  }

  span {
    color: #718199;
    font-size: 12px;
  }

  strong {
    font-size: 27px;
  }
}

.users-panel {
  padding: 24px;
  border: 1px solid #e5ebf3;
  border-radius: 14px;
  background: #fff;
}

.panel-title {
  margin-bottom: 22px;

  h2 {
    margin: 0 0 6px;
    font-size: 17px;
  }

  p {
    margin: 0;
    color: #8090a4;
    font-size: 12px;
  }
}

.filters {
  display: grid;
  grid-template-columns: minmax(240px, 1fr) 180px 180px;
  gap: 13px;
  margin-bottom: 20px;

  select,
  input {
    width: 100%;
    height: 44px;
    padding: 0 13px;
    border: 1px solid #dfe7f0;
    border-radius: 9px;
    background: #fff;
    color: #293b54;
    outline: none;
    font-size: 12px;
  }
}

.search-box {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-left: 13px;
  border: 1px solid #dfe7f0;
  border-radius: 9px;
  color: #8092a9;

  input {
    border: 0;
    padding-left: 0;
  }
}

.table-scroll {
  width: 100%;
  overflow-x: auto;
}

table {
  width: 100%;
  min-width: 840px;
  border-collapse: collapse;
  text-align: left;
}

th,
td {
  padding: 15px 12px;
  border-bottom: 1px solid #edf1f6;
  font-size: 12px;
}

th {
  color: #78879a;
  font-size: 11px;
  font-weight: 700;
  background: #f8fafd;
}

td {
  color: #3a4d65;

  strong,
  small {
    display: block;
  }

  small {
    margin-top: 5px;
    color: #8694a6;
  }
}

.username {
  color: #356ca8;
  font-weight: 600;
}

.role-tags,
.table-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.role-tag,
.status-tag {
  display: inline-flex;
  padding: 6px 9px;
  border-radius: 7px;
  font-size: 10px;
  font-weight: 700;
  white-space: nowrap;
}

.role-tag.administrador {
  background: #e8f0fc;
  color: #2d65a3;
}

.role-tag.cajero {
  background: #eef1f6;
  color: #5d6c83;
}

.status-tag {
  background: #e5f6ec;
  color: #247448;

  &.inactive {
    background: #fff0ed;
    color: #ad5a48;
  }
}

.table-actions button {
  padding: 7px 9px;
  border: 1px solid #dce7f2;
  border-radius: 7px;
  background: #fff;
  color: #356da8;
  font-size: 11px;
  cursor: pointer;

  &.danger {
    color: #a14d4d;
  }
}

.empty-row {
  padding: 40px;
  text-align: center;
  color: #8898aa;
}

.table-footer {
  margin: 18px 0 0;
  color: #8896a8;
  font-size: 11px;
}

.error-message {
  margin: 15px 0;
  padding: 13px;
  border-radius: 9px;
  background: #fff0f0;
  color: #a62f2f;
  font-size: 12px;
}

.modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 1200;
  display: grid;
  place-items: center;
  padding: 25px;
  background: rgba(10, 25, 45, 0.62);
  backdrop-filter: blur(5px);
}

.user-modal {
  width: min(100%, 810px);
  max-height: calc(100vh - 50px);
  overflow-y: auto;
  padding: 30px;
  border: 1px solid #e3eaf3;
  border-radius: 17px;
  background: white;
  box-shadow: 0 28px 80px rgba(9, 25, 46, 0.25);

  h2 {
    margin: 0;
    font-size: 23px;
  }
}

.close-btn {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border: 0;
  border-radius: 9px;
  background: #f1f4f8;
  cursor: pointer;
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 17px;
  margin-top: 25px;

  label {
    display: grid;
    gap: 8px;
    color: #3c4d65;
    font-size: 12px;
    font-weight: 650;
  }

  input {
    width: 100%;
    height: 44px;
    padding: 0 13px;
    border: 1px solid #dfe7f0;
    border-radius: 9px;
    outline: none;
    color: #253952;
  }
}

.form-note {
  align-self: center;
  color: #8492a4;
  font-size: 12px;
  line-height: 1.6;
}

.roles-section {
  margin-top: 28px;

  h3 {
    margin: 0 0 14px;
    font-size: 14px;
  }
}

.role-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 13px;
}

.role-option {
  display: flex;
  align-items: center;
  gap: 13px;
  padding: 16px;
  border: 1px solid #dfe8f2;
  border-radius: 11px;
  cursor: pointer;

  > svg {
    color: #3475b9;
    flex-shrink: 0;
  }

  span {
    display: grid;
    gap: 5px;
  }

  strong {
    font-size: 12px;
  }

  small {
    color: #8291a5;
    font-size: 10px;
  }
}

.authorization-section {
  margin-top: 25px;
  padding: 19px;
  border: 1px solid #dce7f4;
  border-radius: 12px;
  background: #f5f9fe;
}

.authorization-heading {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  color: #275c98;

  strong {
    font-size: 13px;
  }

  p {
    margin: 6px 0 0;
    color: #63809e;
    font-size: 11px;
  }
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 28px;
}
</style>
