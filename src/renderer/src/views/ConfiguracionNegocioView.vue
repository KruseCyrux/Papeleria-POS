<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  Store,
  Building2,
  Phone,
  Mail,
  MapPin,
  ReceiptText,
  Printer,
  ScanBarcode,
  Save,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Info
} from 'lucide-vue-next'

import {
  useConfiguracionNegocio,
  type ConfiguracionNegocio
} from '../composables/useConfiguraciónNegocio'

// ==========================================
// CONFIGURACIÓN ACTUAL
// ==========================================

const {
  obtenerConfiguracionNegocio,
  guardarConfiguracionNegocio
} = useConfiguracionNegocio()

const formulario = ref<ConfiguracionNegocio>(
  obtenerConfiguracionNegocio()
)

const guardando = ref(false)
const mensajeExito = ref('')
const mensajeError = ref('')

// ==========================================
// ESTADO DEL FORMULARIO
// ==========================================

const configuracionGuardada = ref(
  obtenerConfiguracionNegocio()
)

const tieneCambios = computed(() =>
  JSON.stringify(formulario.value) !==
  JSON.stringify(configuracionGuardada.value)
)

const puedeGuardar = computed(() =>
  tieneCambios.value &&
  formulario.value.nombreComercial.trim().length >= 2 &&
  !guardando.value
)

// ==========================================
// GUARDAR CAMBIOS
// ==========================================

function guardar(): void {
  if (!puedeGuardar.value) return

  guardando.value = true
  mensajeError.value = ''
  mensajeExito.value = ''

  try {
    const resultado = guardarConfiguracionNegocio(
      formulario.value
    )

    if (!resultado.ok) {
      mensajeError.value = resultado.mensaje
      return
    }

    const actual = obtenerConfiguracionNegocio()

    configuracionGuardada.value = {
      ...actual
    }

    formulario.value = {
      ...actual
    }

    mensajeExito.value =
      'La configuración del negocio se guardó correctamente.'
  } finally {
    guardando.value = false
  }
}

// ==========================================
// DESCARTAR CAMBIOS
// ==========================================

function descartarCambios(): void {
  formulario.value = {
    ...configuracionGuardada.value
  }

  mensajeError.value = ''
  mensajeExito.value = ''
}

// ==========================================
// PREFERENCIAS DEPENDIENTES
// ==========================================

function cambiarImpresion(
  habilitada: boolean
): void {
  formulario.value.impresionHabilitada = habilitada

  if (!habilitada) {
    formulario.value.imprimirAutomaticamente = false
  }

  mensajeExito.value = ''
}

// ==========================================
// VISTA PREVIA
// ==========================================

const nombreTicket = computed(() =>
  formulario.value.nombreComercial.trim() ||
  'Nombre del negocio'
)

const datosContacto = computed(() =>
  [
    formulario.value.telefono.trim(),
    formulario.value.correo.trim()
  ].filter(Boolean)
)
</script>

<template>
  <div class="config-negocio">
    <!-- ENCABEZADO -->

    <header class="encabezado">
      <div>
        <p class="eyebrow">CONFIGURACIÓN GENERAL</p>

        <h1>Datos del negocio</h1>

        <p>
          Personaliza la información comercial y las
          preferencias operativas de Papelería POS.
        </p>
      </div>

      <div class="encabezado-icono">
        <Store :size="25" />
      </div>
    </header>

    <!-- MENSAJES -->

    <div
      v-if="mensajeExito"
      class="mensaje mensaje-exito"
      role="status"
    >
      <CheckCircle2 :size="18" />
      {{ mensajeExito }}
    </div>

    <div
      v-if="mensajeError"
      class="mensaje mensaje-error"
      role="alert"
    >
      <AlertCircle :size="18" />
      {{ mensajeError }}
    </div>

    <form
      class="config-form"
      @submit.prevent="guardar"
    >
      <!-- ====================================
           DATOS DEL NEGOCIO
      ===================================== -->

      <section class="panel">
        <div class="panel-header">
          <div class="panel-icono">
            <Building2 :size="20" />
          </div>

          <div>
            <h2>Información comercial</h2>
            <p>
              Datos que identifican a tu papelería.
            </p>
          </div>
        </div>

        <div class="campos-grid">
          <label class="campo">
            <span>Nombre comercial *</span>

            <input
              v-model="formulario.nombreComercial"
              type="text"
              maxlength="100"
              minlength="2"
              placeholder="Nombre de tu papelería"
              required
            />

            <small>
              Nombre que aparecerá en los comprobantes.
            </small>
          </label>

          <label class="campo">
            <span>Razón social</span>

            <input
              v-model="formulario.razonSocial"
              type="text"
              maxlength="150"
              placeholder="Opcional"
            />
          </label>

          <label class="campo">
            <span>
              <Phone :size="14" />
              Teléfono
            </span>

            <input
              v-model="formulario.telefono"
              type="tel"
              maxlength="30"
              placeholder="Teléfono de contacto"
            />
          </label>

          <label class="campo">
            <span>
              <Mail :size="14" />
              Correo electrónico
            </span>

            <input
              v-model="formulario.correo"
              type="email"
              maxlength="150"
              placeholder="contacto@papeleria.com"
            />
          </label>

          <label class="campo campo-completo">
            <span>
              <MapPin :size="14" />
              Dirección
            </span>

            <textarea
              v-model="formulario.direccion"
              rows="3"
              maxlength="300"
              placeholder="Calle, número, colonia, ciudad..."
            />
          </label>
        </div>
      </section>

      <!-- ====================================
           PREFERENCIAS OPERATIVAS
      ===================================== -->

      <section class="panel">
        <div class="panel-header">
          <div class="panel-icono">
            <Printer :size="20" />
          </div>

          <div>
            <h2>Opciones del sistema</h2>
            <p>
              Prepara las funciones opcionales del
              Punto de Venta.
            </p>
          </div>
        </div>

        <div class="opciones">
          <!-- IMPRESIÓN -->

          <label class="opcion">
            <div class="opcion-icono">
              <Printer :size="19" />
            </div>

            <div class="opcion-descripcion">
              <strong>Impresión de tickets</strong>

              <span>
                Habilitar el uso de impresoras de
                comprobantes cuando se integre
                el módulo de impresión.
              </span>
            </div>

            <input
              :checked="
                formulario.impresionHabilitada
              "
              type="checkbox"
              role="switch"
              @change="
                cambiarImpresion(
                  ($event.target as HTMLInputElement).checked
                )
              "
            />
          </label>

          <!-- IMPRESIÓN AUTOMÁTICA -->

          <label
            class="opcion"
            :class="{
              deshabilitada:
                !formulario.impresionHabilitada
            }"
          >
            <div class="opcion-icono">
              <ReceiptText :size="19" />
            </div>

            <div class="opcion-descripcion">
              <strong>Imprimir automáticamente</strong>

              <span>
                Preferencia para imprimir después
                de confirmar una venta.
              </span>
            </div>

            <input
              v-model="
                formulario.imprimirAutomaticamente
              "
              type="checkbox"
              role="switch"
              :disabled="
                !formulario.impresionHabilitada
              "
            />
          </label>

          <!-- VISTA PREVIA -->

          <label class="opcion">
            <div class="opcion-icono">
              <ReceiptText :size="19" />
            </div>

            <div class="opcion-descripcion">
              <strong>Vista previa de tickets</strong>

              <span>
                Mostrar el comprobante antes
                de imprimirlo.
              </span>
            </div>

            <input
              v-model="
                formulario.mostrarVistaPreviaTicket
              "
              type="checkbox"
              role="switch"
            />
          </label>

          <!-- LECTOR -->

          <label class="opcion">
            <div class="opcion-icono">
              <ScanBarcode :size="19" />
            </div>

            <div class="opcion-descripcion">
              <strong>Lector de códigos de barras</strong>

              <span>
                Permitir la integración de un lector
                de códigos de barras en Ventas.
              </span>
            </div>

            <input
              v-model="
                formulario.lectorCodigoBarrasHabilitado
              "
              type="checkbox"
              role="switch"
            />
          </label>
        </div>

        <div class="aviso-funciones">
          <Info :size="18" />

          <p>
            Estas opciones guardan preferencias.
            La impresión física y la captura mediante
            lector se implementarán en sus etapas
            correspondientes.
          </p>
        </div>
      </section>

      <!-- ====================================
           PERSONALIZACIÓN DEL TICKET
      ===================================== -->

      <section class="panel">
        <div class="panel-header">
          <div class="panel-icono">
            <ReceiptText :size="20" />
          </div>

          <div>
            <h2>Textos del ticket</h2>
            <p>
              Configura los mensajes que se incluirán
              en futuros comprobantes.
            </p>
          </div>
        </div>

        <div class="ticket-grid">
          <div class="ticket-campos">
            <label class="campo">
              <span>Mensaje de encabezado</span>

              <textarea
                v-model="formulario.encabezadoTicket"
                rows="3"
                maxlength="150"
                placeholder="Gracias por tu compra"
              />
            </label>

            <label class="campo">
              <span>Mensaje al pie del ticket</span>

              <textarea
                v-model="formulario.pieTicket"
                rows="3"
                maxlength="200"
                placeholder="¡Vuelve pronto!"
              />
            </label>
          </div>

          <div class="ticket-preview">
            <p class="preview-titulo">
              VISTA PREVIA ILUSTRATIVA
            </p>

            <div class="ticket-papel">
              <h3>{{ nombreTicket }}</h3>

              <p v-if="formulario.razonSocial">
                {{ formulario.razonSocial }}
              </p>

              <p v-if="formulario.direccion">
                {{ formulario.direccion }}
              </p>

              <p
                v-for="dato in datosContacto"
                :key="dato"
              >
                {{ dato }}
              </p>

              <div class="ticket-separador" />

              <p>
                {{ formulario.encabezadoTicket }}
              </p>

              <div class="ticket-separador" />

              <div class="ticket-ejemplo">
                <span>Artículo de ejemplo</span>
                <span>$25.00</span>
              </div>

              <div class="ticket-ejemplo">
                <strong>TOTAL DE EJEMPLO</strong>
                <strong>$25.00</strong>
              </div>

              <div class="ticket-separador" />

              <p>{{ formulario.pieTicket }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- ====================================
           ACCIONES
      ===================================== -->

      <section class="acciones">
        <div>
          <strong>
            {{
              tieneCambios
                ? 'Tienes cambios sin guardar'
                : 'Configuración actualizada'
            }}
          </strong>

          <p>
            Los cambios se almacenan en este equipo.
          </p>
        </div>

        <div class="acciones-botones">
          <button
            type="button"
            class="boton-secundario"
            :disabled="!tieneCambios || guardando"
            @click="descartarCambios"
          >
            <RotateCcw :size="16" />
            Descartar
          </button>

          <button
            type="submit"
            class="boton-principal"
            :disabled="!puedeGuardar"
          >
            <Save :size="17" />
            Guardar configuración
          </button>
        </div>
      </section>
    </form>
  </div>
</template>

<style scoped lang="scss">
.config-negocio {
  display: grid;
  gap: 20px;
  min-width: 0;
  color: var(--pos-text);
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  input,
  textarea,
  button {
    font: inherit;
  }
}

.encabezado {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;

  h1 {
    margin: 6px 0 8px;
    font-size: 27px;
  }

  p:not(.eyebrow) {
    margin: 0;
    color: var(--pos-text-muted);
    font-size: 12px;
    line-height: 1.7;
  }
}

.eyebrow {
  margin: 0;
  color: var(--pos-primary);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 1px;
}

.encabezado-icono,
.panel-icono,
.opcion-icono {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  border-radius: 11px;
  background: var(--pos-primary-soft);
  color: var(--pos-primary);
}

.encabezado-icono {
  width: 51px;
  height: 51px;
}

.panel {
  padding: 24px;
  border: 1px solid var(--pos-border);
  border-radius: 13px;
  background: var(--pos-surface);
}

.panel-header {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 24px;

  h2 {
    margin: 0 0 6px;
    font-size: 17px;
  }

  p {
    margin: 0;
    color: var(--pos-text-muted);
    font-size: 12px;
  }
}

.panel-icono {
  width: 44px;
  height: 44px;
}

.config-form {
  display: grid;
  gap: 20px;
}

.campos-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 19px;
}

.campo {
  display: grid;
  align-content: start;
  gap: 8px;

  > span {
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 12px;
    font-weight: 700;
  }

  input,
  textarea {
    width: 100%;
    padding: 12px 13px;
    border: 1px solid var(--pos-border);
    border-radius: 9px;
    background: var(--pos-surface);
    color: var(--pos-text);
    outline: none;
    font-size: 12px;
    transition:
      border-color 0.2s ease,
      box-shadow 0.2s ease;

    &:focus {
      border-color: var(--pos-primary);
      box-shadow: 0 0 0 3px var(--pos-primary-soft);
    }
  }

  textarea {
    resize: vertical;
    min-height: 88px;
    line-height: 1.6;
  }

  small {
    color: var(--pos-text-muted);
    font-size: 10px;
    line-height: 1.5;
  }
}

.campo-completo {
  grid-column: 1 / -1;
}

.opciones {
  display: grid;
  gap: 12px;
}

.opcion {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px;
  border: 1px solid var(--pos-border);
  border-radius: 11px;
  cursor: pointer;

  &.deshabilitada {
    opacity: 0.55;
    cursor: not-allowed;
  }

  > input {
    width: 19px;
    height: 19px;
    flex-shrink: 0;
    accent-color: var(--pos-primary);
    cursor: pointer;
  }
}

.opcion-icono {
  width: 42px;
  height: 42px;
}

.opcion-descripcion {
  display: grid;
  flex: 1;
  gap: 6px;

  strong {
    font-size: 12px;
  }

  span {
    color: var(--pos-text-muted);
    font-size: 11px;
    line-height: 1.6;
  }
}

.aviso-funciones {
  display: flex;
  align-items: flex-start;
  gap: 11px;
  margin-top: 19px;
  padding: 15px;
  border-radius: 10px;
  background: var(--pos-primary-soft);
  color: var(--pos-primary);

  svg {
    flex-shrink: 0;
  }

  p {
    margin: 0;
    font-size: 11px;
    line-height: 1.7;
  }
}

.ticket-grid {
  display: grid;
  grid-template-columns:
    minmax(0, 1fr)
    minmax(230px, 0.85fr);
  align-items: start;
  gap: 24px;
}

.ticket-campos {
  display: grid;
  gap: 19px;
}

.ticket-preview {
  padding: 17px;
  border: 1px solid var(--pos-border);
  border-radius: 12px;
  background: var(--pos-background);
}

.preview-titulo {
  margin: 0 0 16px;
  color: var(--pos-text-muted);
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.8px;
  text-align: center;
}

.ticket-papel {
  max-width: 310px;
  margin: 0 auto;
  padding: 25px 17px;
  background: white;
  color: #202733;
  text-align: center;
  box-shadow: 0 7px 20px rgba(0, 0, 0, 0.06);
  font-family: 'Courier New', monospace;

  h3 {
    margin: 0 0 12px;
    font-size: 17px;
    overflow-wrap: anywhere;
  }

  p {
    margin: 6px 0;
    font-size: 10px;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
}

.ticket-separador {
  margin: 17px 0;
  border-top: 1px dashed #a7afba;
}

.ticket-ejemplo {
  display: flex;
  justify-content: space-between;
  gap: 7px;
  margin-top: 10px;
  font-size: 10px;
}

.acciones {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 15px;
  padding: 20px;
  border: 1px solid var(--pos-border);
  border-radius: 11px;
  background: var(--pos-surface);

  strong {
    font-size: 13px;
  }

  p {
    margin: 6px 0 0;
    color: var(--pos-text-muted);
    font-size: 11px;
  }
}

.acciones-botones {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.boton-principal,
.boton-secundario {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 9px;
  min-height: 43px;
  padding: 0 15px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
}

.boton-principal {
  border: 0;
  background: var(--pos-primary);
  color: white;
}

.boton-secundario {
  border: 1px solid var(--pos-border);
  background: var(--pos-surface);
  color: var(--pos-text);
}

.mensaje {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 15px;
  border-radius: 9px;
  font-size: 12px;
}

.mensaje-exito {
  background: #e8f7ee;
  color: #28784b;
}

.mensaje-error {
  background: #fff0f0;
  color: #a74646;
}

@media (max-width: 850px) {
  .ticket-grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 650px) {
  .campos-grid {
    grid-template-columns: 1fr;
  }

  .campo-completo {
    grid-column: auto;
  }

  .acciones {
    align-items: stretch;
    flex-direction: column;
  }

  .acciones-botones {
    flex-direction: column;
  }

  .encabezado h1 {
    font-size: 23px;
  }
}
</style>
