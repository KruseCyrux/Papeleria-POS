<script setup lang="ts">
import {
  computed,
  onMounted,
  ref
} from 'vue'

import {
  FileText,
  Plus,
  RefreshCw,
  Printer,
  Eye,
  Ban,
  CheckCircle2,
  AlertCircle,
  ReceiptText,
  X,
  Search
} from 'lucide-vue-next'

import type {
  VentaFacturable,
  FacturaSimple,
  EmisorFacturaSimple
} from '../types/facturas-simples'

// ==========================================
// ESTADO
// ==========================================

const ventas = ref<VentaFacturable[]>([])
const facturas = ref<FacturaSimple[]>([])

const cargando = ref(false)
const procesando = ref(false)

const error = ref('')
const aviso = ref('')

const vistaActual = ref<'EMITIR' | 'HISTORIAL'>(
  'EMITIR'
)

const ventaSeleccionadaId = ref<number | null>(
  null
)

const facturaSeleccionada = ref<FacturaSimple | null>(
  null
)

const mostrandoAnulacion = ref(false)
const motivoAnulacion = ref('')
const errorAnulacion = ref('')

const busquedaHistorial = ref('')

const esAdministrador = ref(false)

const emisor = ref<EmisorFacturaSimple>({
  nombre: 'Petunia Papelería',
  rfc: '',
  direccion: '',
  telefono: ''
})

// ==========================================
// DATOS CALCULADOS
// ==========================================

const ventaSeleccionada = computed(() =>
  ventas.value.find(
    venta => venta.id === ventaSeleccionadaId.value
  ) ?? null
)

const facturasFiltradas = computed(() => {
  const termino = busquedaHistorial.value
    .trim()
    .toLowerCase()

  if (!termino) {
    return facturas.value
  }

  return facturas.value.filter(factura =>
    factura.folio.toLowerCase().includes(termino) ||
    factura.folioVenta.toLowerCase().includes(termino) ||
    factura.receptor.nombre
      .toLowerCase()
      .includes(termino)
  )
})

const puedeEmitir = computed(() =>
  !procesando.value &&
  !cargando.value &&
  ventaSeleccionadaId.value !== null &&
  emisor.value.nombre.trim().length > 0
)

// ==========================================
// FORMATO
// ==========================================

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function fechaLegible(fecha: string): string {
  const valor = new Date(fecha)

  if (Number.isNaN(valor.getTime())) {
    return fecha
  }

  return new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(valor)
}

function mensajeError(errorRecibido: unknown): string {
  return errorRecibido instanceof Error
    ? errorRecibido.message
    : 'Ocurrió un error inesperado.'
}

function limpiarMensajes(): void {
  error.value = ''
  aviso.value = ''
}

// ==========================================
// PERMISOS
// ==========================================

async function cargarSesion(): Promise<void> {
  try {
    const sesion = await window.posAPI.obtenerSesion()

    esAdministrador.value =
      sesion?.rolActivo === 'ADMINISTRADOR'
  } catch {
    esAdministrador.value = false
  }
}

// ==========================================
// CARGAR DATOS
// ==========================================

async function cargarDatos(): Promise<void> {
  if (procesando.value || cargando.value) {
    return
  }

  cargando.value = true
  limpiarMensajes()

  try {
    const [
      ventasDisponibles,
      facturasRegistradas
    ] = await Promise.all([
      window.posAPI.listarVentasFacturables(),
      window.posAPI.listarFacturasSimples()
    ])

    ventas.value = ventasDisponibles
    facturas.value = facturasRegistradas

    if (
      ventaSeleccionadaId.value !== null &&
      !ventas.value.some(
        venta => venta.id === ventaSeleccionadaId.value
      )
    ) {
      ventaSeleccionadaId.value = null
    }
  } catch (errorRecibido) {
    error.value = mensajeError(errorRecibido)
  } finally {
    cargando.value = false
  }
}

// ==========================================
// EMISIÓN
// ==========================================

async function emitirFactura(): Promise<void> {
  if (!puedeEmitir.value) {
    return
  }

  if (ventaSeleccionadaId.value === null) {
    error.value = 'Selecciona una venta.'
    return
  }

  limpiarMensajes()

  const confirmada = window.confirm(
    '¿Deseas emitir la factura simple de esta venta?\n\n' +
    'El comprobante quedará registrado y no podrá eliminarse.'
  )

  if (!confirmada) {
    return
  }

  procesando.value = true

  try {
    const factura =
      await window.posAPI.emitirFacturaSimple({
        ventaId: ventaSeleccionadaId.value,
        emisor: {
          nombre: emisor.value.nombre.trim(),
          rfc: emisor.value.rfc.trim(),
          direccion: emisor.value.direccion.trim(),
          telefono: emisor.value.telefono.trim()
        }
      })

    ventaSeleccionadaId.value = null

    const [
      ventasDisponibles,
      facturasRegistradas
    ] = await Promise.all([
      window.posAPI.listarVentasFacturables(),
      window.posAPI.listarFacturasSimples()
    ])

    ventas.value = ventasDisponibles
    facturas.value = facturasRegistradas

    facturaSeleccionada.value = factura

    aviso.value =
      `Comprobante ${factura.folio} emitido correctamente.`
  } catch (errorRecibido) {
    error.value = mensajeError(errorRecibido)
  } finally {
    procesando.value = false
  }
}

// ==========================================
// CONSULTAR FACTURA
// ==========================================

async function consultarFactura(
  facturaId: number
): Promise<void> {
  if (procesando.value) return

  procesando.value = true
  limpiarMensajes()

  try {
    facturaSeleccionada.value =
      await window.posAPI.obtenerFacturaSimple(
        facturaId
      )
  } catch (errorRecibido) {
    error.value = mensajeError(errorRecibido)
  } finally {
    procesando.value = false
  }
}

function cerrarVistaPrevia(): void {
  if (procesando.value) return

  facturaSeleccionada.value = null
  mostrandoAnulacion.value = false
  motivoAnulacion.value = ''
  errorAnulacion.value = ''
}

// ==========================================
// IMPRESIÓN
// ==========================================

function imprimirFactura(): void {
  if (!facturaSeleccionada.value) {
    return
  }

  window.print()
}

// ==========================================
// ANULACIÓN
// ==========================================

function solicitarAnulacion(): void {
  if (
    !esAdministrador.value ||
    !facturaSeleccionada.value ||
    facturaSeleccionada.value.estado !== 'EMITIDA'
  ) {
    return
  }

  motivoAnulacion.value = ''
  errorAnulacion.value = ''
  mostrandoAnulacion.value = true
}

function cerrarAnulacion(): void {
  if (procesando.value) return

  mostrandoAnulacion.value = false
  motivoAnulacion.value = ''
  errorAnulacion.value = ''
}

async function confirmarAnulacion(): Promise<void> {
  if (
    !esAdministrador.value ||
    !facturaSeleccionada.value ||
    facturaSeleccionada.value.estado !== 'EMITIDA' ||
    !mostrandoAnulacion.value ||
    procesando.value
  ) {
    return
  }

  const motivo = motivoAnulacion.value.trim()

  if (motivo.length < 5) {
    errorAnulacion.value =
      'El motivo de anulación debe tener al menos cinco caracteres.'
    return
  }

  limpiarMensajes()
  errorAnulacion.value = ''
  procesando.value = true

  try {
    const actualizada =
      await window.posAPI.anularFacturaSimple({
        facturaId: facturaSeleccionada.value.id,
        motivo
      })

    facturaSeleccionada.value = actualizada

    facturas.value =
      await window.posAPI.listarFacturasSimples()

    mostrandoAnulacion.value = false
    motivoAnulacion.value = ''
    errorAnulacion.value = ''

    aviso.value =
      `Comprobante ${actualizada.folio} anulado correctamente.`
  } catch (errorRecibido) {
    errorAnulacion.value = mensajeError(errorRecibido)
  } finally {
    procesando.value = false
  }
}

// ==========================================
// INICIALIZACIÓN
// ==========================================

onMounted(() => {
  void cargarSesion()
  void cargarDatos()
})
</script>

<template>
  <div class="facturas-view">
    <!-- =====================================
         ENCABEZADO
    ====================================== -->

    <header class="facturas-encabezado">
      <div>
        <div class="facturas-eyebrow">
          <ReceiptText :size="15" />
          GESTIÓN COMERCIAL
        </div>

        <h1>Facturas simples</h1>

        <p>
          Genera y consulta comprobantes comerciales
          de las ventas registradas.
        </p>
      </div>

      <button
        type="button"
        class="btn-secundario"
        :disabled="cargando || procesando"
        @click="cargarDatos"
      >
        <RefreshCw
          :size="17"
          :class="{ girando: cargando }"
        />
        Actualizar
      </button>
    </header>

    <!-- =====================================
         AVISO NO FISCAL
    ====================================== -->

    <div class="facturas-aviso-fiscal">
      <AlertCircle :size="19" />

      <div>
        <strong>Comprobante comercial no fiscal</strong>
        <p>
          Las facturas simples no son CFDI,
          no incluyen timbrado del SAT y no sustituyen
          una factura electrónica.
        </p>
      </div>
    </div>

    <!-- =====================================
         MENSAJES
    ====================================== -->

    <div
      v-if="error"
      class="mensaje mensaje-error"
      role="alert"
    >
      <AlertCircle :size="18" />
      <span>{{ error }}</span>

      <button
        type="button"
        aria-label="Cerrar mensaje"
        @click="error = ''"
      >
        <X :size="16" />
      </button>
    </div>

    <div
      v-if="aviso"
      class="mensaje mensaje-exito"
      role="status"
    >
      <CheckCircle2 :size="18" />
      <span>{{ aviso }}</span>

      <button
        type="button"
        aria-label="Cerrar mensaje"
        @click="aviso = ''"
      >
        <X :size="16" />
      </button>
    </div>

    <!-- =====================================
         PESTAÑAS
    ====================================== -->

    <div class="facturas-tabs">
      <button
        type="button"
        :class="{ activo: vistaActual === 'EMITIR' }"
        @click="vistaActual = 'EMITIR'"
      >
        <Plus :size="17" />
        Emitir comprobante
      </button>

      <button
        type="button"
        :class="{ activo: vistaActual === 'HISTORIAL' }"
        @click="vistaActual = 'HISTORIAL'"
      >
        <FileText :size="17" />
        Historial de comprobantes
      </button>
    </div>

    <!-- =====================================
         EMITIR COMPROBANTE
    ====================================== -->

    <div
      v-if="vistaActual === 'EMITIR'"
      class="facturas-columnas"
    >
      <section class="factura-panel">
        <div class="panel-titulo">
          <div class="panel-icono">
            <ReceiptText :size="20" />
          </div>

          <div>
            <h2>Seleccionar venta</h2>
            <p>Ventas confirmadas sin factura simple</p>
          </div>
        </div>

        <div
          v-if="!cargando && ventas.length === 0"
          class="estado-vacio"
        >
          <ReceiptText :size="34" />
          <strong>No hay ventas disponibles</strong>
          <p>
            Las ventas confirmadas sin comprobante
            aparecerán aquí.
          </p>
        </div>

        <div
          v-else
          class="ventas-disponibles"
        >
          <button
            v-for="venta in ventas"
            :key="venta.id"
            type="button"
            class="venta-opcion"
            :class="{
              seleccionada:
                ventaSeleccionadaId === venta.id
            }"
            :disabled="procesando || cargando"
            @click="ventaSeleccionadaId = venta.id"
          >
            <span class="venta-datos">
              <strong>{{ venta.folio }}</strong>

              <small>
                {{ fechaLegible(venta.fecha) }}
              </small>

              <small>
                {{ venta.clienteNombre || 'Público en general' }}
              </small>
            </span>

            <strong class="venta-importe">
              {{ moneda(venta.totalCentavos) }}
            </strong>
          </button>
        </div>
      </section>

      <section class="factura-panel">
        <div class="panel-titulo">
          <div class="panel-icono">
            <FileText :size="20" />
          </div>

          <div>
            <h2>Datos del emisor</h2>
            <p>Información que aparecerá en el comprobante</p>
          </div>
        </div>

        <div class="formulario-emisor">
          <label>
            <span>Nombre del negocio *</span>
            <input
              v-model="emisor.nombre"
              type="text"
              maxlength="150"
              placeholder="Nombre del negocio"
              :disabled="procesando"
            />
          </label>

          <label>
            <span>RFC (opcional)</span>
            <input
              v-model="emisor.rfc"
              type="text"
              maxlength="13"
              placeholder="RFC"
              :disabled="procesando"
            />
          </label>

          <label>
            <span>Dirección (opcional)</span>
            <textarea
              v-model="emisor.direccion"
              rows="3"
              maxlength="500"
              placeholder="Dirección del establecimiento"
              :disabled="procesando"
            />
          </label>

          <label>
            <span>Teléfono (opcional)</span>
            <input
              v-model="emisor.telefono"
              type="text"
              maxlength="30"
              placeholder="Teléfono"
              :disabled="procesando"
            />
          </label>
        </div>

        <div class="resumen-emision">
          <div>
            <span>Venta seleccionada</span>
            <strong>
              {{ ventaSeleccionada?.folio ?? 'Ninguna' }}
            </strong>
          </div>

          <div>
            <span>Cliente</span>
            <strong>
              {{
                ventaSeleccionada?.clienteNombre ||
                'Público en general'
              }}
            </strong>
          </div>

          <div class="resumen-total">
            <span>Total del comprobante</span>
            <strong>
              {{
                moneda(
                  ventaSeleccionada?.totalCentavos ?? 0
                )
              }}
            </strong>
          </div>
        </div>

        <button
          type="button"
          class="btn-primario"
          :disabled="!puedeEmitir"
          @click="emitirFactura"
        >
          <Plus :size="18" />
          {{
            procesando
              ? 'Procesando...'
              : 'Emitir factura simple'
          }}
        </button>
      </section>
    </div>

    <!-- =====================================
         HISTORIAL
    ====================================== -->

    <section
      v-else
      class="factura-panel historial-panel"
    >
      <div class="panel-titulo">
        <div class="panel-icono">
          <FileText :size="20" />
        </div>

        <div>
          <h2>Historial de facturas simples</h2>
          <p>
            Consulta los comprobantes emitidos
            y anulados.
          </p>
        </div>
      </div>

      <div class="busqueda-historial">
        <Search :size="18" />

        <input
          v-model="busquedaHistorial"
          type="search"
          placeholder="Buscar por folio, venta o cliente"
        />
      </div>

      <div
        v-if="facturasFiltradas.length === 0"
        class="estado-vacio"
      >
        <FileText :size="34" />
        <strong>No hay comprobantes</strong>
        <p>
          No se encontraron resultados
          para la búsqueda actual.
        </p>
      </div>

      <div v-else class="tabla-contenedor">
        <table class="tabla-facturas">
          <thead>
            <tr>
              <th>Comprobante</th>
              <th>Venta</th>
              <th>Cliente</th>
              <th>Fecha</th>
              <th>Importe</th>
              <th>Estado</th>
              <th>Acciones</th>
            </tr>
          </thead>

          <tbody>
            <tr
              v-for="factura in facturasFiltradas"
              :key="factura.id"
            >
              <td>
                <strong>{{ factura.folio }}</strong>
              </td>

              <td>{{ factura.folioVenta }}</td>

              <td>{{ factura.receptor.nombre }}</td>

              <td>
                {{ fechaLegible(factura.fechaEmision) }}
              </td>

              <td class="importe-tabla">
                {{ moneda(factura.totalCentavos) }}
              </td>

              <td>
                <span
                  class="estado-factura"
                  :class="{
                    anulada:
                      factura.estado === 'ANULADA'
                  }"
                >
                  {{ factura.estado }}
                </span>
              </td>

              <td>
                <button
                  type="button"
                  class="btn-ver"
                  :disabled="procesando"
                  @click="consultarFactura(factura.id)"
                >
                  <Eye :size="16" />
                  Ver
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- =====================================
         VISTA PREVIA / IMPRESIÓN
    ====================================== -->

    <div
      v-if="facturaSeleccionada"
      class="factura-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Vista previa de comprobante"
    >
      <div class="modal-contenido">
        <div class="modal-acciones">
          <strong>Vista previa del comprobante</strong>

          <div class="modal-botones">
            <button
              type="button"
              class="btn-secundario"
              @click="imprimirFactura"
            >
              <Printer :size="17" />
              Imprimir
            </button>

            <button
              v-if="
                esAdministrador &&
                facturaSeleccionada.estado === 'EMITIDA'
              "
              type="button"
              class="btn-peligro"
              :disabled="procesando"
              @click="solicitarAnulacion"
            >
              <Ban :size="17" />
              Anular
            </button>

            <button
              type="button"
              class="btn-cerrar"
              aria-label="Cerrar vista previa"
              @click="cerrarVistaPrevia"
            >
              <X :size="21" />
            </button>
          </div>
        </div>

        <div class="factura-documento">
          <div class="documento-cabecera">
            <div>
              <span class="documento-etiqueta">
                COMPROBANTE COMERCIAL
              </span>

              <h2>Factura simple</h2>

              <strong>{{ facturaSeleccionada.folio }}</strong>
            </div>

            <span
              class="documento-estado"
              :class="{
                anulada:
                  facturaSeleccionada.estado === 'ANULADA'
              }"
            >
              {{ facturaSeleccionada.estado }}
            </span>
          </div>

          <p class="documento-advertencia">
            No es un CFDI. No tiene validez como
            comprobante fiscal ante el SAT.
          </p>

          <div class="documento-datos">
            <div>
              <h3>Emisor</h3>
              <strong>
                {{ facturaSeleccionada.emisor.nombre }}
              </strong>

              <p v-if="facturaSeleccionada.emisor.rfc">
                RFC: {{ facturaSeleccionada.emisor.rfc }}
              </p>

              <p>
                {{ facturaSeleccionada.emisor.direccion }}
              </p>

              <p>
                {{ facturaSeleccionada.emisor.telefono }}
              </p>
            </div>

            <div>
              <h3>Cliente</h3>

              <strong>
                {{ facturaSeleccionada.receptor.nombre }}
              </strong>

              <p v-if="facturaSeleccionada.receptor.rfc">
                RFC: {{ facturaSeleccionada.receptor.rfc }}
              </p>

              <p>
                {{ facturaSeleccionada.receptor.direccion }}
              </p>

              <p>
                {{ facturaSeleccionada.receptor.correo }}
              </p>
            </div>
          </div>

          <div class="documento-referencias">
            <div>
              <span>Venta original</span>
              <strong>
                {{ facturaSeleccionada.folioVenta }}
              </strong>
            </div>

            <div>
              <span>Fecha de emisión</span>
              <strong>
                {{
                  fechaLegible(
                    facturaSeleccionada.fechaEmision
                  )
                }}
              </strong>
            </div>
          </div>

          <div class="documento-tabla">
            <table>
              <thead>
                <tr>
                  <th>Descripción</th>
                  <th>Cantidad</th>
                  <th>Precio unitario</th>
                  <th>Importe</th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="(detalle, indice) in facturaSeleccionada.detalles"
                  :key="indice"
                >
                  <td>{{ detalle.descripcion }}</td>
                  <td>{{ detalle.cantidad }}</td>
                  <td>
                    {{
                      moneda(
                        detalle.precioUnitarioCentavos
                      )
                    }}
                  </td>
                  <td>
                    {{ moneda(detalle.subtotalCentavos) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="documento-total">
            <span>Total</span>
            <strong>
              {{ moneda(facturaSeleccionada.totalCentavos) }}
            </strong>
          </div>

          <div
            v-if="facturaSeleccionada.estado === 'ANULADA'"
            class="documento-anulacion"
          >
            <strong>COMPROBANTE ANULADO</strong>

            <p>
              Fecha:
              {{
                facturaSeleccionada.fechaAnulacion
                  ? fechaLegible(
                      facturaSeleccionada.fechaAnulacion
                    )
                  : 'No disponible'
              }}
            </p>

            <p>
              Motivo:
              {{ facturaSeleccionada.motivoAnulacion }}
            </p>
          </div>

          <p class="documento-pie">
            Documento generado por Petunia Papelería POS.
            Este comprobante no registra una nueva venta
            ni modifica los movimientos de caja.
          </p>
        </div>

      </div>

      <!-- Confirmación visible sobre el comprobante, sin desplazar la vista previa -->
      <div
        v-if="mostrandoAnulacion"
        class="confirmacion-capa"
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-anulacion"
        @keydown.esc.stop="cerrarAnulacion"
      >
        <div class="confirmacion-dialog">
          <div class="confirmacion-encabezado">
            <div class="confirmacion-icono">
              <Ban :size="22" />
            </div>
            <div class="confirmacion-titulos">
              <h3 id="titulo-anulacion">Anular factura simple</h3>
              <p>{{ facturaSeleccionada.folio }}</p>
            </div>
            <button
              type="button"
              class="btn-cerrar"
              aria-label="Cerrar confirmación de anulación"
              :disabled="procesando"
              @click="cerrarAnulacion"
            >
              <X :size="19" />
            </button>
          </div>

          <p class="confirmacion-descripcion">
            El comprobante quedará marcado como ANULADA y seguirá en el historial.
            La venta original, el inventario y los movimientos de caja no se modificarán.
          </p>

          <label class="confirmacion-etiqueta" for="motivo-anulacion">
            Motivo de anulación *
          </label>
          <textarea
            id="motivo-anulacion"
            v-model="motivoAnulacion"
            rows="4"
            maxlength="1000"
            placeholder="Escribe por qué deseas anular este comprobante"
            :disabled="procesando"
            autofocus
            @input="errorAnulacion = ''"
          />
          <small class="confirmacion-ayuda">
            Mínimo 5 caracteres. {{ motivoAnulacion.trim().length }}/1000
          </small>

          <div
            v-if="errorAnulacion"
            class="mensaje mensaje-error confirmacion-error"
            role="alert"
          >
            <AlertCircle :size="18" />
            <span>{{ errorAnulacion }}</span>
          </div>

          <div class="anulacion-acciones">
            <button
              type="button"
              class="btn-secundario"
              :disabled="procesando"
              @click="cerrarAnulacion"
            >
              Cancelar
            </button>
            <button
              type="button"
              class="btn-peligro"
              :disabled="procesando || motivoAnulacion.trim().length < 5"
              @click="confirmarAnulacion"
            >
              <Ban :size="16" />
              {{ procesando ? 'Anulando...' : 'Confirmar anulación' }}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.facturas-view {
  --facturas-primario: #4956bb;
  --facturas-texto: #19233c;
  --facturas-muted: #72809a;
  --facturas-borde: #e3e8f1;
  --facturas-fondo: #f5f7fc;

  width: 100%;
  min-width: 0;
  color: var(--facturas-texto);
}

.facturas-encabezado {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 22px;

  h1 {
    margin: 7px 0;
    font-size: 28px;
    font-weight: 800;
    letter-spacing: -0.8px;
  }

  p {
    margin: 0;
    color: var(--facturas-muted);
    font-size: 14px;
  }
}

.facturas-eyebrow {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--facturas-primario);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1.5px;
}

.facturas-aviso-fiscal {
  display: flex;
  align-items: flex-start;
  gap: 13px;
  padding: 15px 18px;
  margin-bottom: 22px;
  border: 1px solid #e7dcb3;
  border-radius: 13px;
  background: #fffbef;
  color: #7a5e17;

  svg {
    flex-shrink: 0;
  }

  strong {
    font-size: 13px;
  }

  p {
    margin: 4px 0 0;
    font-size: 12px;
    line-height: 1.6;
  }
}

.facturas-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;

  button {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    padding: 11px 16px;
    background: white;
    border: 1px solid var(--facturas-borde);
    border-radius: 11px;
    color: #63718c;
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    transition: 0.2s ease;

    &:hover {
      border-color: #b7bff0;
      color: var(--facturas-primario);
    }

    &.activo {
      background: #edf0ff;
      border-color: #c8d0ff;
      color: var(--facturas-primario);
    }
  }
}

.facturas-columnas {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 20px;
  align-items: start;
}

.factura-panel {
  min-width: 0;
  padding: 22px;
  background: white;
  border: 1px solid var(--facturas-borde);
  border-radius: 17px;
  box-shadow: 0 8px 30px rgba(31, 45, 95, 0.035);
}

.panel-titulo {
  display: flex;
  align-items: center;
  gap: 13px;
  margin-bottom: 23px;

  h2 {
    margin: 0 0 4px;
    font-size: 17px;
    font-weight: 800;
  }

  p {
    margin: 0;
    color: var(--facturas-muted);
    font-size: 12px;
  }
}

.panel-icono {
  display: grid;
  place-items: center;
  width: 43px;
  height: 43px;
  flex-shrink: 0;
  border-radius: 12px;
  color: var(--facturas-primario);
  background: #edf0ff;
}

.ventas-disponibles {
  display: grid;
  gap: 10px;
  max-height: 480px;
  overflow-y: auto;
  padding-right: 4px;
}

.venta-opcion {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  width: 100%;
  padding: 16px;
  background: #fbfcff;
  border: 1px solid var(--facturas-borde);
  border-radius: 12px;
  font: inherit;
  color: inherit;
  cursor: pointer;
  text-align: left;
  transition: 0.2s ease;

  &:hover {
    background: #f5f7ff;
    border-color: #b9c2ef;
  }

  &.seleccionada {
    background: #f0f2ff;
    border-color: var(--facturas-primario);
    box-shadow: 0 0 0 2px rgba(73, 86, 187, 0.08);
  }

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
}

.venta-datos {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;

  strong {
    font-size: 13px;
  }

  small {
    color: var(--facturas-muted);
    font-size: 11px;
  }
}

.venta-importe {
  flex-shrink: 0;
  color: var(--facturas-primario);
  font-size: 15px;
}

.formulario-emisor {
  display: grid;
  gap: 16px;

  label {
    display: grid;
    gap: 7px;

    span {
      font-size: 12px;
      font-weight: 700;
    }
  }

  input,
  textarea {
    width: 100%;
    box-sizing: border-box;
    padding: 12px 13px;
    font: inherit;
    font-size: 13px;
    color: var(--facturas-texto);
    background: #fcfdff;
    border: 1px solid var(--facturas-borde);
    border-radius: 10px;
    outline: none;
    transition: 0.2s ease;

    &:focus {
      border-color: var(--facturas-primario);
      box-shadow: 0 0 0 3px rgba(73, 86, 187, 0.1);
    }

    &:disabled {
      opacity: 0.7;
    }
  }

  textarea {
    resize: vertical;
  }
}

.resumen-emision {
  display: grid;
  gap: 12px;
  margin: 22px 0;
  padding: 17px;
  background: var(--facturas-fondo);
  border: 1px solid var(--facturas-borde);
  border-radius: 12px;

  > div {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
  }

  span {
    color: var(--facturas-muted);
    font-size: 12px;
  }

  strong {
    font-size: 13px;
    text-align: right;
  }

  .resumen-total {
    padding-top: 13px;
    border-top: 1px solid var(--facturas-borde);

    strong {
      color: var(--facturas-primario);
      font-size: 20px;
    }
  }
}

.btn-primario,
.btn-secundario,
.btn-peligro,
.btn-ver,
.btn-cerrar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 11px 15px;
  border-radius: 10px;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition: 0.2s ease;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.btn-primario {
  width: 100%;
  border: 1px solid var(--facturas-primario);
  background: var(--facturas-primario);
  color: white;

  &:not(:disabled):hover {
    background: #3643a5;
  }
}

.btn-secundario {
  background: white;
  color: #495875;
  border: 1px solid var(--facturas-borde);

  &:not(:disabled):hover {
    background: #f5f7fc;
  }
}

.btn-peligro {
  color: #bb343f;
  background: #fff0f1;
  border: 1px solid #f1c7cc;

  &:not(:disabled):hover {
    background: #ffe4e7;
  }
}

.btn-ver {
  padding: 8px 11px;
  color: var(--facturas-primario);
  background: #f1f3ff;
  border: 1px solid #dde2ff;
}

.btn-cerrar {
  padding: 8px;
  background: #f3f5f9;
  border: 1px solid var(--facturas-borde);
}

.mensaje {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 16px;
  margin-bottom: 15px;
  border-radius: 11px;
  font-size: 13px;

  span {
    flex: 1;
  }

  button {
    display: grid;
    place-items: center;
    padding: 3px;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }
}

.mensaje-error {
  color: #ad303b;
  background: #fff0f1;
  border: 1px solid #f4c9ce;
}

.mensaje-exito {
  color: #23744e;
  background: #edfaf3;
  border: 1px solid #bde5ce;
}

.estado-vacio {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 55px 20px;
  color: var(--facturas-muted);
  text-align: center;

  strong {
    color: var(--facturas-texto);
    font-size: 14px;
  }

  p {
    max-width: 290px;
    margin: 0;
    font-size: 12px;
    line-height: 1.7;
  }
}

.historial-panel {
  width: 100%;
  box-sizing: border-box;
}

.busqueda-historial {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 13px;
  margin-bottom: 20px;
  border: 1px solid var(--facturas-borde);
  border-radius: 10px;
  color: var(--facturas-muted);

  &:focus-within {
    border-color: var(--facturas-primario);
  }

  input {
    width: 100%;
    min-width: 0;
    padding: 13px 0;
    border: none;
    outline: none;
    background: transparent;
    font: inherit;
    font-size: 13px;
  }
}

.tabla-contenedor {
  width: 100%;
  overflow-x: auto;
}

.tabla-facturas {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;

  th {
    padding: 13px 12px;
    color: var(--facturas-muted);
    background: #f7f9fd;
    text-align: left;
    font-weight: 800;
    white-space: nowrap;
  }

  td {
    padding: 15px 12px;
    border-bottom: 1px solid var(--facturas-borde);
  }

  .importe-tabla {
    white-space: nowrap;
    font-weight: 800;
  }
}

.estado-factura,
.documento-estado {
  display: inline-flex;
  align-items: center;
  padding: 6px 10px;
  color: #227b55;
  background: #e9f9f0;
  border: 1px solid #c9e9d7;
  border-radius: 7px;
  font-size: 10px;
  font-weight: 800;

  &.anulada {
    color: #b23643;
    background: #fff0f2;
    border-color: #f2c8cd;
  }
}

.factura-modal {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 25px;
  box-sizing: border-box;
  background: rgba(15, 24, 48, 0.66);
  backdrop-filter: blur(5px);
  overflow-y: auto;
}

.modal-contenido {
  width: min(900px, 100%);
  margin: auto;
  background: #fff;
  border-radius: 17px;
  box-shadow: 0 22px 80px rgba(0, 0, 0, 0.2);
  overflow: hidden;
}

.modal-acciones {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 15px 22px;
  border-bottom: 1px solid var(--facturas-borde);
}

.modal-botones {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.factura-documento {
  padding: 38px 45px;
  color: #1b253b;
  background: white;
}

.documento-cabecera {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 20px;
  border-bottom: 2px solid #253554;

  h2 {
    margin: 7px 0;
    font-size: 26px;
  }

  strong {
    font-size: 14px;
  }
}

.documento-etiqueta {
  color: #65738b;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1.5px;
}

.documento-advertencia {
  padding: 12px;
  margin: 19px 0 25px;
  text-align: center;
  color: #765b1d;
  border: 1px solid #e8ddbc;
  background: #fffaf0;
  border-radius: 7px;
  font-size: 11px;
  font-weight: 700;
}

.documento-datos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 25px;
  margin-bottom: 25px;

  h3 {
    color: #68758a;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1px;
  }

  strong {
    font-size: 14px;
  }

  p {
    margin: 7px 0;
    color: #59677e;
    font-size: 12px;
    overflow-wrap: anywhere;
  }
}

.documento-referencias {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  padding: 15px;
  margin-bottom: 24px;
  border: 1px solid #e5e9f0;
  border-radius: 9px;
  background: #f8fafd;

  div {
    display: grid;
    gap: 5px;
  }

  span {
    color: #728099;
    font-size: 11px;
  }

  strong {
    font-size: 12px;
  }
}

.documento-tabla {
  overflow-x: auto;

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 12px;

    th {
      padding: 12px 9px;
      color: #fff;
      background: #253554;
      text-align: left;
    }

    td {
      padding: 12px 9px;
      border-bottom: 1px solid #e4e8f0;
    }
  }
}

.documento-total {
  display: flex;
  align-items: baseline;
  justify-content: flex-end;
  gap: 25px;
  padding: 20px 0;
  font-size: 15px;
  font-weight: 800;

  strong {
    font-size: 24px;
  }
}

.documento-anulacion {
  padding: 15px;
  color: #ab3440;
  background: #fff1f2;
  border: 1px solid #efc5cb;
  border-radius: 10px;

  p {
    font-size: 12px;
  }
}

.documento-pie {
  margin-top: 35px;
  padding-top: 15px;
  border-top: 1px solid #e4e8f0;
  color: #748098;
  text-align: center;
  font-size: 10px;
  line-height: 1.7;
}

// CONFIRMACIÓN DE ANULACIÓN: SOBRE LA VISTA PREVIA, SIN SCROLL OCULTO
.confirmacion-capa {
  position: fixed;
  inset: 0;
  z-index: 10001;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 18px;
  box-sizing: border-box;
  overflow-y: auto;
  background: rgba(15, 24, 48, 0.72);
  backdrop-filter: blur(6px);
}

.confirmacion-dialog {
  width: min(510px, 100%);
  max-height: calc(100vh - 36px);
  overflow-y: auto;
  margin: auto;
  padding: 25px;
  box-sizing: border-box;
  border: 1px solid #eed0d3;
  border-radius: 17px;
  background: #fff;
  box-shadow: 0 28px 80px rgba(10, 20, 40, 0.32);
}

.confirmacion-encabezado {
  display: flex;
  align-items: center;
  gap: 13px;
  margin-bottom: 19px;

  .btn-cerrar { margin-left: auto; }
}

.confirmacion-icono {
  display: grid;
  flex: 0 0 45px;
  width: 45px;
  height: 45px;
  place-items: center;
  border-radius: 12px;
  background: #fff0f1;
  color: #bb343f;
}

.confirmacion-titulos {
  min-width: 0;

  h3 { margin: 0 0 4px; font-size: 17px; }
  p { margin: 0; font-size: 12px; color: #77849a; }
}

.confirmacion-descripcion {
  margin: 0 0 21px;
  color: #59677e;
  font-size: 13px;
  line-height: 1.7;
}

.confirmacion-etiqueta {
  display: block;
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 800;
}

.confirmacion-dialog textarea {
  display: block;
  width: 100%;
  box-sizing: border-box;
  padding: 12px 14px;
  border: 1px solid #e4c1c5;
  border-radius: 10px;
  background: #fff;
  color: #19233c;
  font: inherit;
  font-size: 13px;
  line-height: 1.5;
  resize: vertical;
  outline: none;

  &:focus {
    border-color: #c85d67;
    box-shadow: 0 0 0 3px rgba(188, 52, 63, 0.1);
  }
}

.confirmacion-ayuda {
  display: block;
  margin-top: 7px;
  color: #79849a;
  font-size: 11px;
}

.confirmacion-error { margin-top: 14px; margin-bottom: 0; }

.confirmacion-dialog .anulacion-acciones {
  margin-top: 23px;
}

.anulacion-panel {
  display: grid;
  gap: 12px;
  padding: 22px;
  border-top: 1px solid #f0c5ca;
  background: #fffafa;

  h3 {
    margin: 0;
    font-size: 16px;
  }

  p {
    margin: 0;
    color: #8d5960;
    font-size: 12px;
  }

  label {
    font-size: 12px;
    font-weight: 700;
  }

  textarea {
    padding: 12px;
    border: 1px solid #e4c1c5;
    border-radius: 9px;
    background: white;
    font: inherit;
    resize: vertical;
  }
}

.anulacion-acciones {
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: 10px;
}

.girando {
  animation: facturas-rotar 1s linear infinite;
}

@keyframes facturas-rotar {
  to {
    transform: rotate(360deg);
  }
}

@media (max-width: 1000px) {
  .facturas-columnas {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 680px) {
  .facturas-encabezado {
    flex-direction: column;
  }

  .factura-panel {
    padding: 16px;
  }

  .factura-modal {
    padding: 8px;
  }

  .factura-documento {
    padding: 22px;
  }

  .documento-datos {
    grid-template-columns: 1fr;
  }

  .documento-referencias {
    flex-direction: column;
  }
}
</style>

<style lang="scss">
@media print {
  @page {
    size: A4;
    margin: 14mm;
  }

  body * {
    visibility: hidden !important;
  }

  .factura-documento,
  .factura-documento * {
    visibility: visible !important;
  }

  .factura-documento {
    position: absolute !important;
    top: 0 !important;
    left: 0 !important;
    width: 100% !important;
    box-sizing: border-box !important;
    padding: 0 !important;
    margin: 0 !important;
    box-shadow: none !important;
    color: #000 !important;
  }

  .factura-modal,
  .modal-contenido {
    display: block !important;
    position: static !important;
    overflow: visible !important;
    background: transparent !important;
    box-shadow: none !important;
    backdrop-filter: none !important;
  }

  .modal-acciones,
  .anulacion-panel,
  .confirmacion-capa {
    display: none !important;
  }
}
</style>
