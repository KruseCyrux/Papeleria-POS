<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import {
  ScanBarcode,
  Search,
  CheckCircle2,
  AlertCircle,
  Info,
  X
} from 'lucide-vue-next'

interface PresentacionEscaneable {
  id: number
  codigoBarras: string
  nombreProducto: string
  nombrePresentacion: string
  tipo: 'PRODUCTO' | 'SERVICIO'
}

const props = defineProps<{
  presentaciones: readonly PresentacionEscaneable[]
  disabled?: boolean
}>()

const emit = defineEmits<{
  detectada: [presentacionId: number]
}>()

const entrada = ref('')
const campo = ref<HTMLInputElement | null>(null)
const mensaje = ref('')
const tipoMensaje = ref<
  'exito' | 'error' | 'informacion'
>('informacion')

const cantidadCodigos = computed(() =>
  props.presentaciones.filter(p =>
    p.tipo === 'PRODUCTO' &&
    typeof p.codigoBarras === 'string' &&
    p.codigoBarras.trim().length > 0
  ).length
)

function enfocar(): void {
  if (!props.disabled) {
    campo.value?.focus()
  }
}

async function limpiarYEnfocar(): Promise<void> {
  entrada.value = ''
  await nextTick()
  enfocar()
}

function notificar(
  texto: string,
  tipo: 'exito' | 'error' | 'informacion'
): void {
  mensaje.value = texto
  tipoMensaje.value = tipo
}

function normalizarCodigo(valor: string): string {
  // Los códigos son texto, no números:
  // "001234" debe seguir siendo "001234".
  return valor.trim()
}

function procesarCodigo(): void {
  if (props.disabled) return

  const codigo = normalizarCodigo(entrada.value)

  if (!codigo) {
    notificar(
      'Escanea un código o escríbelo antes de buscar.',
      'informacion'
    )
    enfocar()
    return
  }

  if (codigo.length > 128) {
    notificar(
      'El código supera la longitud permitida.',
      'error'
    )
    void limpiarYEnfocar()
    return
  }

  const coincidencias = props.presentaciones.filter(
    presentacion =>
      presentacion.tipo === 'PRODUCTO' &&
      normalizarCodigo(
        presentacion.codigoBarras ?? ''
      ) === codigo
  )

  if (coincidencias.length === 0) {
    notificar(
      `No existe una presentación activa con el código "${codigo}".`,
      'error'
    )
    void limpiarYEnfocar()
    return
  }

  if (coincidencias.length > 1) {
    notificar(
      'El código está asignado a varias presentaciones. Corrige el catálogo antes de venderlo por escaneo.',
      'error'
    )
    void limpiarYEnfocar()
    return
  }

  const encontrada = coincidencias[0]

  if (
    !Number.isSafeInteger(encontrada.id) ||
    encontrada.id <= 0
  ) {
    notificar(
      'El identificador de la presentación es inválido.',
      'error'
    )
    void limpiarYEnfocar()
    return
  }

  // No modificamos el carrito aquí.
  // La vista de ventas conserva sus reglas de stock.
  emit('detectada', encontrada.id)

  notificar(
    `${encontrada.nombreProducto} · ${encontrada.nombrePresentacion}: código reconocido.`,
    'exito'
  )

  void limpiarYEnfocar()
}

function limpiarMensaje(): void {
  mensaje.value = ''
}

watch(
  () => props.disabled,
  deshabilitado => {
    if (deshabilitado) {
      entrada.value = ''
      mensaje.value = ''
    }
  }
)

defineExpose({
  enfocar
})
</script>

<template>
  <section class="lector-codigo-barras">
    <div class="encabezado">
      <div class="encabezado-icono">
        <ScanBarcode :size="21" />
      </div>

      <div class="encabezado-textos">
        <h3>Lector de códigos de barras</h3>
        <p>
          Escanea un artículo o introduce su código
          manualmente.
        </p>
      </div>

      <span class="contador">
        {{ cantidadCodigos }} códigos
      </span>
    </div>

    <form
      class="formulario"
      @submit.prevent.stop="procesarCodigo"
    >
      <label class="sr-only" for="codigo-barras-venta">
        Código de barras
      </label>

      <div class="campo">
        <ScanBarcode :size="19" />

        <input
          id="codigo-barras-venta"
          ref="campo"
          v-model="entrada"
          type="text"
          inputmode="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          maxlength="128"
          placeholder="Escanear o escribir código..."
          :disabled="disabled"
          @input="limpiarMensaje"
        />

        <button
          v-if="entrada"
          type="button"
          class="limpiar"
          aria-label="Limpiar código"
          :disabled="disabled"
          @click="limpiarYEnfocar"
        >
          <X :size="15" />
        </button>
      </div>

      <button
        type="submit"
        class="buscar"
        :disabled="disabled || !entrada.trim()"
      >
        <Search :size="17" />
        Buscar
      </button>
    </form>

    <div
      v-if="mensaje"
      class="mensaje"
      :class="tipoMensaje"
      role="status"
      aria-live="polite"
    >
      <CheckCircle2
        v-if="tipoMensaje === 'exito'"
        :size="18"
      />
      <AlertCircle
        v-else-if="tipoMensaje === 'error'"
        :size="18"
      />
      <Info v-else :size="18" />

      <span>{{ mensaje }}</span>
    </div>

    <p class="ayuda">
      <Info :size="15" />
      Si utilizas un lector USB, configúralo para enviar
      la tecla Enter después de cada lectura y mantén
      seleccionado el campo de código.
    </p>
  </section>
</template>

<style scoped lang="scss">
.lector-codigo-barras {
  display: grid;
  gap: 15px;
  padding: 19px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 13px;
  background: var(--pos-surface, #fff);
  color: var(--pos-text, #263b55);
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }
}

.encabezado {
  display: flex;
  align-items: center;
  gap: 12px;
}

.encabezado-icono {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 42px;
  height: 42px;
  border-radius: 10px;
  background: var(--pos-primary-soft, #eaf3fd);
  color: var(--pos-primary, #265f9e);
}

.encabezado-textos {
  min-width: 0;
  flex: 1;

  h3 {
    margin: 0 0 5px;
    font-size: 13px;
  }

  p {
    margin: 0;
    color: var(--pos-text-muted, #8293a7);
    font-size: 11px;
    line-height: 1.5;
  }
}

.contador {
  padding: 6px 9px;
  border-radius: 7px;
  background: var(--pos-primary-soft, #eaf3fd);
  color: var(--pos-primary, #265f9e);
  font-size: 10px;
  font-weight: 750;
  white-space: nowrap;
}

.formulario {
  display: flex;
  gap: 10px;
  align-items: stretch;
}

.campo {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 0;
  padding: 0 13px;
  border: 1px solid var(--pos-border, #dfe8f2);
  border-radius: 9px;
  color: var(--pos-primary, #265f9e);

  &:focus-within {
    border-color: var(--pos-primary, #265f9e);
    box-shadow: 0 0 0 3px
      var(--pos-primary-soft, #eaf3fd);
  }

  input {
    width: 100%;
    min-width: 0;
    min-height: 44px;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--pos-text, #263b55);
    font-size: 12px;
  }
}

.buscar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 17px;
  border: 0;
  border-radius: 9px;
  background: var(--pos-primary, #265f9e);
  color: white;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
}

.buscar:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.limpiar {
  display: grid;
  place-items: center;
  padding: 5px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  color: var(--pos-text-muted, #8293a7);
  cursor: pointer;
}

.mensaje {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 12px;
  border-radius: 8px;
  font-size: 11px;
  line-height: 1.6;

  svg {
    flex-shrink: 0;
  }

  &.exito {
    background: #eaf7ef;
    color: #28794a;
  }

  &.error {
    background: #fff0f0;
    color: #a64646;
  }

  &.informacion {
    background: var(--pos-primary-soft, #eaf3fd);
    color: var(--pos-primary, #265f9e);
  }
}

.ayuda {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 0;
  color: var(--pos-text-muted, #8293a7);
  font-size: 10px;
  line-height: 1.6;

  svg {
    flex-shrink: 0;
  }
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}

@media (max-width: 600px) {
  .formulario {
    flex-direction: column;
  }

  .contador {
    display: none;
  }
}
</style>
