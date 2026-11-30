
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  ShieldCheck,
  History,
  RefreshCw,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  UserRound,
  LockKeyhole,
  CalendarDays
} from 'lucide-vue-next'

import type {
  FiltrosAuditoria,
  OpcionesAuditoria,
  PaginaAuditoria,
  PaginaAutorizaciones,
  RegistroAuditoria
} from '../types/auditoria'

type Pestana = 'MOVIMIENTOS' | 'AUTORIZACIONES'

const pestana = ref<Pestana>('MOVIMIENTOS')

const opciones = ref<OpcionesAuditoria>({
  usuarios: [],
  acciones: []
})

const auditoria = ref<PaginaAuditoria | null>(null)
const autorizaciones = ref<PaginaAutorizaciones | null>(null)

const cargando = ref(false)
const error = ref('')
const expandido = ref<number | null>(null)

const usuarioId = ref('')
const accion = ref('')
const pagina = ref(1)
const limite = 20

function fechaLocal(valor: Date): string {
  const year = valor.getFullYear()
  const month = String(valor.getMonth() + 1).padStart(2, '0')
  const day = String(valor.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function fechaHaceDias(dias: number): string {
  const valor = new Date()
  valor.setDate(valor.getDate() - dias)
  return fechaLocal(valor)
}

const desde = ref(fechaHaceDias(29))
const hasta = ref(fechaLocal(new Date()))

function crearFiltros(): FiltrosAuditoria {
  const [anioDesde, mesDesde, diaDesde] =
    desde.value.split('-').map(Number)

  const [anioHasta, mesHasta, diaHasta] =
    hasta.value.split('-').map(Number)

  const inicio = new Date(
    anioDesde,
    mesDesde - 1,
    diaDesde
  )

  const fin = new Date(
    anioHasta,
    mesHasta - 1,
    diaHasta + 1
  )

  return {
    desde: inicio.toISOString(),
    hasta: fin.toISOString(),
    usuarioId: usuarioId.value
      ? Number(usuarioId.value)
      : null,
    accion: accion.value,
    pagina: pagina.value,
    limite
  }
}

const paginaActual = computed(() =>
  pestana.value === 'MOVIMIENTOS'
    ? auditoria.value
    : autorizaciones.value
)

const totalPaginas = computed(
  () => paginaActual.value?.totalPaginas ?? 1
)

const accionesDisponibles = computed(() =>
  pestana.value === 'MOVIMIENTOS'
    ? opciones.value.acciones
    : []
)

function formatearFecha(valor: string): string {
  const fecha = new Date(valor)

  if (Number.isNaN(fecha.getTime())) {
    return valor
  }

  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(fecha)
}

function formatearAccion(valor: string): string {
  return valor.replaceAll('_', ' ')
}

function jsonVisible(valor: unknown): string {
  if (valor === null || valor === undefined) {
    return 'Sin información registrada'
  }

  return JSON.stringify(valor, null, 2)
}

function alternar(id: number): void {
  expandido.value =
    expandido.value === id ? null : id
}

async function cargar(): Promise<void> {
  cargando.value = true
  error.value = ''

  try {
    const filtros = crearFiltros()

    if (pestana.value === 'MOVIMIENTOS') {
      auditoria.value =
        await window.posAPI.listarAuditoria(filtros)
    } else {
      autorizaciones.value =
        await window.posAPI.listarAutorizaciones(filtros)
    }
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible consultar el historial.'
  } finally {
    cargando.value = false
  }
}

async function cargarOpciones(): Promise<void> {
  try {
    opciones.value =
      await window.posAPI.obtenerOpcionesAuditoria()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No fue posible cargar los filtros.'
  }
}

async function cambiarPestana(
  nueva: Pestana
): Promise<void> {
  if (pestana.value === nueva) return

  pestana.value = nueva
  pagina.value = 1
  accion.value = ''
  expandido.value = null
  await cargar()
}

async function aplicarFiltros(): Promise<void> {
  pagina.value = 1
  expandido.value = null
  await cargar()
}

async function moverPagina(
  cambio: number
): Promise<void> {
  const siguiente = pagina.value + cambio

  if (
    siguiente < 1 ||
    siguiente > totalPaginas.value
  ) {
    return
  }

  pagina.value = siguiente
  expandido.value = null
  await cargar()
}

function autorizacionDe(
  registro: RegistroAuditoria
): string {
  if (!registro.autorizacionId) {
    return 'Sin autorización asociada'
  }

  return registro.autorizadorNombre
    ? `${registro.autorizadorNombre} (@${registro.autorizadorUsername})`
    : 'Autorizador no disponible'
}

onMounted(async () => {
  await cargarOpciones()
  await cargar()
})
</script>

<template>
  <div class="auditoria-view">
    <header class="encabezado">
      <div>
        <p class="eyebrow">CONTROL Y TRAZABILIDAD</p>
        <h1>Historial de auditoría</h1>
        <p>
          Consulta las acciones registradas y las
          autorizaciones administrativas del sistema.
        </p>
      </div>

      <button
        type="button"
        class="boton-secundario"
        :disabled="cargando"
        @click="cargar"
      >
        <RefreshCw :size="16" />
        Actualizar
      </button>
    </header>

    <nav class="pestanas" aria-label="Historiales">
      <button
        type="button"
        :class="{ activa: pestana === 'MOVIMIENTOS' }"
        :aria-pressed="pestana === 'MOVIMIENTOS'"
        @click="cambiarPestana('MOVIMIENTOS')"
      >
        <History :size="17" />
        Movimientos auditados
      </button>

      <button
        type="button"
        :class="{ activa: pestana === 'AUTORIZACIONES' }"
        :aria-pressed="pestana === 'AUTORIZACIONES'"
        @click="cambiarPestana('AUTORIZACIONES')"
      >
        <ShieldCheck :size="17" />
        Autorizaciones
      </button>
    </nav>

    <section class="panel">
      <div class="panel-titulo">
        <h2>Filtros de búsqueda</h2>
        <Search :size="18" />
      </div>

      <form class="filtros" @submit.prevent="aplicarFiltros">
        <label>
          Fecha inicial
          <input
            v-model="desde"
            type="date"
            required
          />
        </label>

        <label>
          Fecha final
          <input
            v-model="hasta"
            type="date"
            :min="desde"
            required
          />
        </label>

        <label>
          Usuario solicitante
          <select v-model="usuarioId">
            <option value="">Todos</option>
            <option
              v-for="usuario in opciones.usuarios"
              :key="usuario.id"
              :value="String(usuario.id)"
            >
              {{ usuario.nombre }} (@{{ usuario.username }})
            </option>
          </select>
        </label>

        <label v-if="pestana === 'MOVIMIENTOS'">
          Acción
          <select v-model="accion">
            <option value="">Todas</option>
            <option
              v-for="nombre in accionesDisponibles"
              :key="nombre"
              :value="nombre"
            >
              {{ formatearAccion(nombre) }}
            </option>
          </select>
        </label>

        <button
          type="submit"
          class="boton-principal"
          :disabled="cargando"
        >
          <Search :size="16" />
          Consultar
        </button>
      </form>
    </section>

    <p v-if="error" class="mensaje-error" role="alert">
      {{ error }}
    </p>

    <section class="panel">
      <div class="panel-titulo">
        <div>
          <h2>
            {{
              pestana === 'MOVIMIENTOS'
                ? 'Registro de actividades'
                : 'Autorizaciones administrativas'
            }}
          </h2>
          <p>
            {{ paginaActual?.total ?? 0 }}
            registro(s) encontrados
          </p>
        </div>

        <LockKeyhole :size="20" />
      </div>

      <p v-if="cargando" class="estado">
        Consultando historial...
      </p>

      <template v-if="pestana === 'MOVIMIENTOS'">
        <div
          v-if="!auditoria?.registros.length && !cargando"
          class="estado"
        >
          No hay movimientos para estos filtros.
        </div>

        <div v-else class="registros">
          <article
            v-for="registro in auditoria?.registros ?? []"
            :key="registro.id"
            class="registro"
          >
            <button
              type="button"
              class="registro-resumen"
              :aria-expanded="expandido === registro.id"
              @click="alternar(registro.id)"
            >
              <div class="registro-principal">
                <strong>
                  {{ formatearAccion(registro.accion) }}
                </strong>

                <span>
                  {{ registro.entidad }}
                  <template v-if="registro.entidadId !== null">
                    #{{ registro.entidadId }}
                  </template>
                </span>

                <small>
                  {{ formatearFecha(registro.fecha) }}
                  · {{ registro.usuarioNombre }}
                </small>
              </div>

              <ChevronUp
                v-if="expandido === registro.id"
                :size="18"
              />
              <ChevronDown v-else :size="18" />
            </button>

            <div
              v-if="expandido === registro.id"
              class="registro-detalle"
            >
              <div class="metadatos">
                <div>
                  <span><UserRound :size="14" /> Responsable</span>
                  <strong>
                    {{ registro.usuarioNombre }}
                    (@{{ registro.usuarioUsername }})
                  </strong>
                </div>

                <div>
                  <span><ShieldCheck :size="14" /> Autorización</span>
                  <strong>{{ autorizacionDe(registro) }}</strong>
                </div>

                <div>
                  <span><CalendarDays :size="14" /> Fecha</span>
                  <strong>{{ formatearFecha(registro.fecha) }}</strong>
                </div>

                <div>
                  <span>Identificador de auditoría</span>
                  <strong>#{{ registro.id }}</strong>
                </div>
              </div>

              <div v-if="registro.autorizacionId" class="motivo">
                <strong>
                  Operación autorizada:
                  {{ registro.operacionAutorizada }}
                </strong>
                <p>
                  Motivo:
                  {{
                    registro.motivoAutorizacion ||
                    'No registrado'
                  }}
                </p>
              </div>

              <div class="comparacion">
                <div>
                  <h3>Datos anteriores</h3>
                  <pre>{{ jsonVisible(registro.datosAnteriores) }}</pre>
                </div>

                <div>
                  <h3>Datos posteriores</h3>
                  <pre>{{ jsonVisible(registro.datosNuevos) }}</pre>
                </div>
              </div>
            </div>
          </article>
        </div>
      </template>

      <template v-else>
        <div
          v-if="!autorizaciones?.registros.length && !cargando"
          class="estado"
        >
          No hay autorizaciones para estos filtros.
        </div>

        <div v-else class="autorizaciones">
          <article
            v-for="item in autorizaciones?.registros ?? []"
            :key="item.id"
            class="autorizacion"
          >
            <div class="autorizacion-titulo">
              <ShieldCheck :size="18" />
              <div>
                <strong>{{ formatearAccion(item.operacion) }}</strong>
                <small>{{ formatearFecha(item.fecha) }}</small>
              </div>
              <span>#{{ item.id }}</span>
            </div>

            <div class="metadatos">
              <div>
                <span>Solicitante</span>
                <strong>
                  {{ item.solicitante }}
                  (@{{ item.solicitanteUsername }})
                </strong>
              </div>

              <div>
                <span>Autorizador</span>
                <strong>
                  {{ item.autorizador }}
                  (@{{ item.autorizadorUsername }})
                </strong>
              </div>
            </div>

            <p class="motivo">
              Motivo:
              {{ item.motivo || 'No registrado' }}
            </p>

            <small class="vinculados">
              {{ item.registrosVinculados }}
              evento(s) de auditoría vinculado(s)
            </small>
          </article>
        </div>
      </template>

      <footer class="paginacion">
        <span>
          Página {{ paginaActual?.pagina ?? 1 }}
          de {{ totalPaginas }}
        </span>

        <div>
          <button
            type="button"
            :disabled="
              cargando ||
              (paginaActual?.pagina ?? 1) <= 1
            "
            aria-label="Página anterior"
            @click="moverPagina(-1)"
          >
            <ChevronLeft :size="18" />
          </button>

          <button
            type="button"
            :disabled="
              cargando ||
              (paginaActual?.pagina ?? 1) >= totalPaginas
            "
            aria-label="Página siguiente"
            @click="moverPagina(1)"
          >
            <ChevronRight :size="18" />
          </button>
        </div>
      </footer>
    </section>

    <p class="nota">
      El historial es de solo lectura. Los datos sensibles
      reconocidos se ocultan y los registros se muestran
      tal como fueron almacenados originalmente.
    </p>
  </div>
</template>

<style scoped lang="scss">
.auditoria-view {
  display: grid;
  gap: 20px;
  min-width: 0;
  color: var(--pos-text, #263b55);
  font-family: Inter, system-ui, sans-serif;

  * { box-sizing: border-box; }
  button, input, select { font: inherit; }
}

.encabezado,
.panel-titulo,
.registro-resumen,
.autorizacion-titulo,
.paginacion {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
}

.encabezado h1 {
  margin: 5px 0 8px;
  font-size: 27px;
}

.encabezado p:not(.eyebrow),
.panel-titulo p,
.nota {
  margin: 0;
  color: var(--pos-text-muted, #8293a7);
  font-size: 12px;
  line-height: 1.6;
}

.eyebrow {
  margin: 0;
  color: var(--pos-primary, #265f9e);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
}

.panel {
  padding: 22px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 13px;
  background: var(--pos-surface, white);
}

.panel-titulo {
  margin-bottom: 19px;

  h2 { margin: 0 0 6px; font-size: 17px; }

  > svg { color: var(--pos-primary, #265f9e); }
}

.pestanas {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
  border-bottom: 1px solid var(--pos-border, #dfe8f2);
  padding-bottom: 12px;

  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 42px;
    padding: 0 15px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    color: var(--pos-text-muted, #8293a7);
    font-size: 12px;
    font-weight: 750;
    cursor: pointer;

    &.activa {
      border-color: var(--pos-primary-border, #a9c9e8);
      background: var(--pos-primary-soft, #eaf3fd);
      color: var(--pos-primary, #265f9e);
    }
  }
}

.filtros {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 13px;

  label {
    display: grid;
    flex: 1;
    min-width: 145px;
    gap: 7px;
    font-size: 11px;
    font-weight: 700;
  }

  input,
  select {
    min-height: 41px;
    width: 100%;
    padding: 0 10px;
    border: 1px solid var(--pos-border, #dfe8f2);
    border-radius: 8px;
    background: var(--pos-surface, white);
    color: var(--pos-text, #263b55);
    outline: none;
    font-size: 12px;

    &:focus {
      border-color: var(--pos-primary, #265f9e);
    }
  }
}

.boton-principal,
.boton-secundario {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 41px;
  padding: 0 14px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;

  &:disabled { opacity: .5; cursor: not-allowed; }
}

.boton-principal {
  border: 0;
  background: var(--pos-primary, #265f9e);
  color: white;
}

.boton-secundario {
  border: 1px solid var(--pos-border, #dfe8f2);
  background: var(--pos-surface, white);
  color: var(--pos-text, #263b55);
}

.registros,
.autorizaciones {
  display: grid;
  gap: 10px;
}

.registro,
.autorizacion {
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 10px;
  overflow: hidden;
}

.registro-resumen {
  width: 100%;
  padding: 15px;
  border: 0;
  background: var(--pos-background, #f4f7fb);
  color: var(--pos-text, #263b55);
  text-align: left;
  cursor: pointer;
}

.registro-principal {
  display: grid;
  gap: 6px;

  strong { font-size: 12px; }
  span { font-size: 11px; color: var(--pos-primary, #265f9e); }
  small { font-size: 10px; color: var(--pos-text-muted, #8293a7); }
}

.registro-detalle {
  display: grid;
  gap: 18px;
  padding: 18px;
}

.metadatos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;

  > div {
    display: grid;
    gap: 6px;
    min-width: 0;
  }

  span {
    display: flex;
    align-items: center;
    gap: 6px;
    color: var(--pos-text-muted, #8293a7);
    font-size: 10px;
  }

  strong {
    overflow-wrap: anywhere;
    font-size: 12px;
  }
}

.comparacion {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 15px;

  > div { min-width: 0; }
  h3 { margin: 0 0 9px; font-size: 12px; }
}

pre {
  max-height: 350px;
  overflow: auto;
  margin: 0;
  padding: 14px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 8px;
  background: var(--pos-background, #f4f7fb);
  color: var(--pos-text, #263b55);
  font-size: 11px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.motivo {
  padding: 13px;
  border-radius: 8px;
  background: var(--pos-primary-soft, #eaf3fd);
  color: var(--pos-text, #263b55);
  font-size: 11px;
  line-height: 1.6;

  p { margin: 7px 0 0; }
}

.autorizacion {
  display: grid;
  gap: 16px;
  padding: 16px;
}

.autorizacion-titulo {
  justify-content: flex-start;

  > svg { color: var(--pos-primary, #265f9e); }

  > div {
    display: grid;
    flex: 1;
    gap: 5px;
  }

  strong { font-size: 12px; }
  small { color: var(--pos-text-muted, #8293a7); font-size: 10px; }
  > span { font-size: 11px; color: var(--pos-text-muted, #8293a7); }
}

.vinculados,
.nota {
  color: var(--pos-text-muted, #8293a7);
  font-size: 11px;
}

.estado {
  padding: 30px;
  text-align: center;
  color: var(--pos-text-muted, #8293a7);
  font-size: 12px;
}

.paginacion {
  margin-top: 20px;
  padding-top: 15px;
  border-top: 1px solid var(--pos-border, #dfe8f2);

  span {
    font-size: 12px;
    color: var(--pos-text-muted, #8293a7);
  }

  > div { display: flex; gap: 8px; }

  button {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border: 1px solid var(--pos-border, #dfe8f2);
    border-radius: 8px;
    background: var(--pos-surface, white);
    color: var(--pos-primary, #265f9e);
    cursor: pointer;

    &:disabled { opacity: .4; cursor: not-allowed; }
  }
}

.mensaje-error {
  padding: 13px;
  border-radius: 9px;
  background: #fff0f0;
  color: #ab4545;
  font-size: 12px;
}

@media (max-width: 700px) {
  .encabezado {
    align-items: stretch;
    flex-direction: column;
  }

  .metadatos,
  .comparacion {
    grid-template-columns: 1fr;
  }
}
</style>
