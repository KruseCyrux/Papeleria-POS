<script setup lang="ts">
import { computed, ref } from 'vue'
import { Printer, X, ReceiptText } from 'lucide-vue-next'
import type { TicketVenta } from '../types/tickets'
import {
  useConfiguracionNegocio
} from '../composables/useConfiguraciónNegocio'

const props = defineProps<{
  ticket: TicketVenta
}>()

const emit = defineEmits<{
  cerrar: []
}>()

const {
  configuracion
} = useConfiguracionNegocio()

const imprimiendo = ref(false)
const errorImpresion = ref('')

const puedeImprimir = computed(
  () => configuracion.value.impresionHabilitada
)

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function fecha(valor: string): string {
  const date = new Date(valor)

  return Number.isNaN(date.getTime())
    ? valor
    : new Intl.DateTimeFormat('es-MX', {
        dateStyle: 'short',
        timeStyle: 'short'
      }).format(date)
}

function escaparHTML(valor: unknown): string {
  return String(valor ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function textoHTML(valor: string): string {
  return escaparHTML(valor).replaceAll('\n', '<br>')
}

function construirHTML(): string {
  const cfg = configuracion.value
  const venta = props.ticket

  const lineas = venta.detalles.map(item => `
    <tr>
      <td>
        ${textoHTML(item.descripcion)}
        <small>
          ${item.cantidad} ×
          ${escaparHTML(moneda(item.precioUnitarioCentavos))}
        </small>
      </td>
      <td class="derecha">
        ${escaparHTML(moneda(item.subtotalCentavos))}
      </td>
    </tr>
  `).join('')

  const recibido = venta.metodo === 'EFECTIVO'
    ? `
      <div class="fila">
        <span>Recibido</span>
        <span>${escaparHTML(
          moneda(venta.recibidoCentavos ?? 0)
        )}</span>
      </div>
      <div class="fila">
        <span>Cambio</span>
        <span>${escaparHTML(
          moneda(venta.cambioCentavos ?? 0)
        )}</span>
      </div>
    `
    : ''

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Ticket ${escaparHTML(venta.folio)}</title>
  <style>
    @page {
      size: 80mm auto;
      margin: 3mm;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      padding: 6px;
      font-family: "Courier New", monospace;
      font-size: 11px;
      color: #000;
      background: #fff;
    }

    h1 {
      font-size: 15px;
      margin: 0 0 8px;
      overflow-wrap: anywhere;
    }

    p {
      margin: 5px 0;
      overflow-wrap: anywhere;
    }

    .centro { text-align: center; }

    .separador {
      border-top: 1px dashed #333;
      margin: 12px 0;
    }

    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
    }

    td {
      vertical-align: top;
      padding: 5px 0;
      overflow-wrap: anywhere;
    }

    td:first-child { width: 70%; }
    td:last-child { width: 30%; }
    .derecha { text-align: right; }

    small {
      display: block;
      margin-top: 3px;
    }

    .fila {
      display: flex;
      justify-content: space-between;
      gap: 10px;
      margin: 6px 0;
    }

    .total {
      font-size: 14px;
      font-weight: bold;
    }

    .cancelada {
      font-weight: bold;
      text-align: center;
      padding: 5px;
      border: 1px solid #000;
    }
  </style>
</head>
<body>
  <header class="centro">
    <h1>${textoHTML(cfg.nombreComercial)}</h1>

    ${cfg.razonSocial
      ? `<p>${textoHTML(cfg.razonSocial)}</p>`
      : ''}

    ${cfg.direccion
      ? `<p>${textoHTML(cfg.direccion)}</p>`
      : ''}

    ${cfg.telefono
      ? `<p>Tel: ${escaparHTML(cfg.telefono)}</p>`
      : ''}

    ${cfg.correo
      ? `<p>${escaparHTML(cfg.correo)}</p>`
      : ''}

    ${cfg.encabezadoTicket
      ? `<p>${textoHTML(cfg.encabezadoTicket)}</p>`
      : ''}
  </header>

  <div class="separador"></div>

  ${venta.estado === 'CANCELADA'
    ? '<p class="cancelada">VENTA CANCELADA</p>'
    : ''}

  <p>Folio: ${escaparHTML(venta.folio)}</p>
  <p>Fecha: ${escaparHTML(fecha(venta.fecha))}</p>
  <p>Vendedor: ${escaparHTML(venta.vendedor)}</p>

  <div class="separador"></div>

  <table>
    <tbody>${lineas}</tbody>
  </table>

  <div class="separador"></div>

  <div class="fila total">
    <span>TOTAL ORIGINAL</span>
    <span>${escaparHTML(moneda(venta.totalCentavos))}</span>
  </div>

  <div class="fila">
    <span>Método</span>
    <span>${escaparHTML(venta.metodo)}</span>
  </div>

  ${recibido}

  <div class="separador"></div>

  <footer class="centro">
    ${cfg.pieTicket
      ? `<p>${textoHTML(cfg.pieTicket)}</p>`
      : ''}
    <p>Comprobante de venta · No es factura fiscal</p>
  </footer>
</body>
</html>`
}

async function imprimir(): Promise<void> {
  if (!puedeImprimir.value || imprimiendo.value) {
    return
  }

  imprimiendo.value = true
  errorImpresion.value = ''

  const iframe = document.createElement('iframe')

  iframe.setAttribute('title', 'Impresión de ticket')
  iframe.setAttribute('aria-hidden', 'true')

  iframe.style.position = 'fixed'
  iframe.style.width = '1px'
  iframe.style.height = '1px'
  iframe.style.opacity = '0'
  iframe.style.pointerEvents = 'none'

  let limpiado = false

  const limpiar = () => {
    if (limpiado) return
    limpiado = true
    iframe.remove()
    imprimiendo.value = false
  }

  try {
    iframe.onload = () => {
      const ventana = iframe.contentWindow

      if (!ventana) {
        errorImpresion.value =
          'No se pudo abrir el documento de impresión.'
        limpiar()
        return
      }

      ventana.addEventListener(
        'afterprint',
        limpiar,
        { once: true }
      )

      try {
        ventana.focus()
        ventana.print()
      } catch {
        errorImpresion.value =
          'No fue posible abrir el diálogo de impresión.'
        limpiar()
      }
    }

    iframe.srcdoc = construirHTML()
    document.body.appendChild(iframe)
  } catch {
    errorImpresion.value =
      'No fue posible preparar el ticket.'
    limpiar()
  }
}
</script>

<template>
  <section class="comprobante">
    <header class="encabezado">
      <div>
        <p class="eyebrow">COMPROBANTE DE VENTA</p>
        <h2>{{ ticket.folio }}</h2>
      </div>

      <button
        type="button"
        class="cerrar"
        aria-label="Cerrar comprobante"
        @click="emit('cerrar')"
      >
        <X :size="19" />
      </button>
    </header>

    <div class="papel">
      <header class="centrado">
        <ReceiptText :size="25" />

        <h3>{{ configuracion.nombreComercial }}</h3>

        <p v-if="configuracion.razonSocial">
          {{ configuracion.razonSocial }}
        </p>

        <p v-if="configuracion.direccion">
          {{ configuracion.direccion }}
        </p>

        <p v-if="configuracion.telefono">
          {{ configuracion.telefono }}
        </p>

        <p v-if="configuracion.correo">
          {{ configuracion.correo }}
        </p>

        <p v-if="configuracion.encabezadoTicket">
          {{ configuracion.encabezadoTicket }}
        </p>
      </header>

      <div class="separador" />

      <p
        v-if="ticket.estado === 'CANCELADA'"
        class="cancelada"
      >
        VENTA CANCELADA
      </p>

      <div class="datos">
        <p><strong>Folio:</strong> {{ ticket.folio }}</p>
        <p><strong>Fecha:</strong> {{ fecha(ticket.fecha) }}</p>
        <p><strong>Vendedor:</strong> {{ ticket.vendedor }}</p>
      </div>

      <div class="separador" />

      <div
        v-for="detalle in ticket.detalles"
        :key="detalle.id"
        class="linea"
      >
        <div>
          <strong>{{ detalle.descripcion }}</strong>
          <small>
            {{ detalle.cantidad }} ×
            {{ moneda(detalle.precioUnitarioCentavos) }}
          </small>
        </div>

        <strong>
          {{ moneda(detalle.subtotalCentavos) }}
        </strong>
      </div>

      <div class="separador" />

      <div class="total">
        <span>Total original</span>
        <strong>{{ moneda(ticket.totalCentavos) }}</strong>
      </div>

      <div class="fila">
        <span>Método de pago</span>
        <strong>{{ ticket.metodo }}</strong>
      </div>

      <template v-if="ticket.metodo === 'EFECTIVO'">
        <div class="fila">
          <span>Recibido</span>
          <strong>
            {{ moneda(ticket.recibidoCentavos ?? 0) }}
          </strong>
        </div>

        <div class="fila">
          <span>Cambio</span>
          <strong>
            {{ moneda(ticket.cambioCentavos ?? 0) }}
          </strong>
        </div>
      </template>

      <div class="separador" />

      <footer class="centrado">
        <p>{{ configuracion.pieTicket }}</p>
        <small>
          Comprobante de venta · No es factura fiscal
        </small>
      </footer>
    </div>

    <p class="nota">
      Este comprobante muestra la venta original.
      Las devoluciones parciales se consultan
      por separado en su historial.
    </p>

    <p
      v-if="errorImpresion"
      class="error"
      role="alert"
    >
      {{ errorImpresion }}
    </p>

    <div class="acciones">
      <button
        type="button"
        class="secundario"
        @click="emit('cerrar')"
      >
        Cerrar
      </button>

      <button
        type="button"
        class="principal"
        :disabled="!puedeImprimir || imprimiendo"
        @click="imprimir"
      >
        <Printer :size="16" />
        {{
          imprimiendo
            ? 'Preparando...'
            : 'Imprimir ticket'
        }}
      </button>
    </div>

    <p v-if="!puedeImprimir" class="nota">
      La impresión está desactivada en Configuración.
    </p>
  </section>
</template>

<style scoped lang="scss">
.comprobante {
  display: grid;
  gap: 18px;
  color: var(--pos-text);
  font-family: Inter, system-ui, sans-serif;
}

.encabezado,
.acciones,
.linea,
.total,
.fila {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.encabezado h2 {
  margin: 5px 0 0;
  font-size: 20px;
}

.eyebrow {
  margin: 0;
  color: var(--pos-primary);
  font-size: 10px;
  letter-spacing: 1px;
  font-weight: 800;
}

.cerrar {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: 0;
  border-radius: 8px;
  background: var(--pos-primary-soft);
  color: var(--pos-primary);
  cursor: pointer;
}

.papel {
  width: min(100%, 350px);
  margin: auto;
  padding: 26px 20px;
  border: 1px solid #e0e0e0;
  background: white;
  color: #1e2630;
  font-family: 'Courier New', monospace;
  box-shadow: 0 12px 30px rgba(0, 0, 0, .07);
  overflow-wrap: anywhere;
}

.centrado {
  display: grid;
  justify-items: center;
  gap: 7px;
  text-align: center;

  h3 {
    margin: 4px 0;
    font-size: 17px;
  }

  p {
    margin: 0;
    font-size: 11px;
    white-space: pre-wrap;
  }

  small {
    font-size: 10px;
    line-height: 1.6;
  }
}

.separador {
  margin: 16px 0;
  border-top: 1px dashed #89929e;
}

.datos p {
  margin: 6px 0;
  font-size: 11px;
}

.linea {
  align-items: flex-start;
  margin: 12px 0;
  font-size: 11px;

  > div {
    display: grid;
    gap: 5px;
  }

  small {
    color: #657285;
  }

  > strong {
    flex-shrink: 0;
  }
}

.total {
  margin-bottom: 12px;
  font-size: 14px;
  font-weight: 800;
}

.fila {
  margin-top: 10px;
  font-size: 11px;
}

.cancelada {
  padding: 9px;
  border: 1px solid #a74444;
  color: #a74444;
  text-align: center;
  font-weight: 800;
  font-size: 11px;
}

.acciones {
  justify-content: flex-end;
}

.principal,
.secundario {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 40px;
  padding: 0 15px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 750;
  cursor: pointer;
}

.principal {
  border: 0;
  background: var(--pos-primary);
  color: white;
}

.secundario {
  border: 1px solid var(--pos-border);
  background: var(--pos-surface);
  color: var(--pos-text);
}

button:disabled {
  opacity: .5;
  cursor: not-allowed;
}

.nota {
  margin: 0;
  color: var(--pos-text-muted);
  font-size: 11px;
  line-height: 1.6;
}

.error {
  padding: 12px;
  border-radius: 8px;
  background: #fff0f0;
  color: #a74444;
  font-size: 12px;
}
</style>
