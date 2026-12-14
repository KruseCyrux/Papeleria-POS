<script setup lang="ts">
import {
  computed,
  nextTick,
  onMounted,
  ref,
  watch
} from 'vue'

import {
  ShoppingCart,
  Wallet,
  Search,
  Plus,
  Minus,
  Trash2,
  CreditCard,
  Banknote,
  Landmark,
  RefreshCw,
  CheckCircle2,
  X,
  LockKeyhole,
  Package,
  ReceiptText
} from 'lucide-vue-next'

import ControlCajaPanel from '../components/ControlCajaPanel.vue'
import LectorCodigoBarras from '../components/LectorCodigoBarras.vue'
import { useConfiguracionNegocio } from '../composables/useConfiguraciónNegocio'

import type {
  ConfirmarVentaInput,
  MetodoPago,
  PresentacionVenta,
  ResultadoCierreCaja,
  ResultadoVenta,
  ResumenVenta,
  SesionCaja
} from '../types/ventas-caja'

import AvisosOperacion from '../components/AvisosOperacion.vue'
import type { Cliente } from '../types/clientes'

import {
  useAtajosVentas
} from '../composables/useAtajosVentas'

// ==========================================
// TIPOS Y PROPIEDADES
// ==========================================

type Seccion = 'VENTAS' | 'CAJA'

interface LineaCarrito {
  presentacion: PresentacionVenta
  cantidad: number
}

const props = defineProps<{
  seccionInicial: Seccion
  puedeAdministrar: boolean
}>()

// ==========================================
// ESTADOS GENERALES
// ==========================================

const seccion = ref<Seccion>(props.seccionInicial)

const catalogo = ref<PresentacionVenta[]>([])
const caja = ref<SesionCaja | null>(null)
const ventas = ref<ResumenVenta[]>([])

const carrito = ref<LineaCarrito[]>([])
const busqueda = ref('')
const inputBusqueda = ref<HTMLInputElement | null>(null)

const lectorContenedor = ref<HTMLElement | null>(null)

const { configuracion } = useConfiguracionNegocio()
const lectorHabilitado = computed(
  () => configuracion.value.lectorCodigoBarrasHabilitado
)

const metodoPago = ref<MetodoPago>('EFECTIVO')
const recibidoPesos = ref('')

const fondoInicialPesos = ref('0.00')
const efectivoContadoPesos = ref('0.00')

const cargando = ref(false)
const procesando = ref(false)

const error = ref('')
const aviso = ref('')

const mostrarConfirmacion = ref(false)

const resultadoVenta = ref<ResultadoVenta | null>(null)
const resultadoCierre = ref<ResultadoCierreCaja | null>(null)

// ==========================================
// CLIENTES DE LA VENTA — ETAPA 30
// ==========================================

const clientesVenta = ref<Cliente[]>([])
const clienteSeleccionadoId = ref<number | null>(null)
const cargandoClientes = ref(false)
const errorClientes = ref('')

const clienteSeleccionado = computed(() =>
  clientesVenta.value.find(
    (cliente) => cliente.id === clienteSeleccionadoId.value
  ) ?? null
)

async function cargarClientesVenta(): Promise<void> {
  if (cargandoClientes.value || procesando.value || hayModalAbierto.value) return

  cargandoClientes.value = true
  errorClientes.value = ''

  try {
    const clientes = await window.posAPI.listarClientes('', false)
    clientesVenta.value = clientes.filter((cliente) => cliente.activo)

    if (
      clienteSeleccionadoId.value !== null &&
      !clientesVenta.value.some(
        (cliente) => cliente.id === clienteSeleccionadoId.value
      )
    ) {
      clienteSeleccionadoId.value = null
    }
  } catch (err) {
    errorClientes.value = err instanceof Error
      ? err.message
      : 'No se pudo cargar el listado de clientes.'
    // No borramos la selección tras un fallo de conexión.
  } finally {
    cargandoClientes.value = false
  }
}


// ==========================================
// EXPERIENCIA DE USUARIO Y ATAJOS
// ==========================================

const hayModalAbierto = computed(() =>
  mostrarConfirmacion.value ||
  Boolean(resultadoVenta.value) ||
  Boolean(resultadoCierre.value)
)

const puedeUsarAtajos = computed(() =>
  seccion.value === 'VENTAS' &&
  Boolean(caja.value) &&
  !cargando.value &&
  !procesando.value &&
  !resultadoVenta.value &&
  !resultadoCierre.value
)

function enfocarBusqueda(): void {
  inputBusqueda.value?.focus()
}

function enfocarLector(): void {
  if (!lectorHabilitado.value) return

  // No exige modificar el componente lector:
  // enfocamos su campo de texto desde el contenedor.
  const campo = lectorContenedor.value?.querySelector<HTMLInputElement>(
    'input:not([disabled])'
  )
  campo?.focus()
}

function cerrarConfirmacionTeclado(): void {
  if (procesando.value || !mostrarConfirmacion.value) return
  mostrarConfirmacion.value = false
  void nextTick(enfocarBusqueda)
}

useAtajosVentas({
  puedeInteractuar: () => puedeUsarAtajos.value,
  hayModalAbierto: () => hayModalAbierto.value,
  buscarArticulo: enfocarBusqueda,
  enfocarLector,
  solicitarCobro: () => {
    if (cobroValido.value) solicitarCobro()
  },
  cerrarConfirmacion: cerrarConfirmacionTeclado
})

// ==========================================
// NAVEGACIÓN DESDE EL SIDEBAR
// ==========================================

watch(
  () => props.seccionInicial,
  (nuevaSeccion) => {
    seccion.value = nuevaSeccion
    error.value = ''
    aviso.value = ''
  }
)

function cambiarSeccion(nueva: Seccion): void {
  if (procesando.value || hayModalAbierto.value) return
  seccion.value = nueva
  error.value = ''
  aviso.value = ''
}

// ==========================================
// CATÁLOGO Y CARRITO
// ==========================================

const catalogoFiltrado = computed(() => {
  const texto = busqueda.value.trim().toLowerCase()

  if (!texto) {
    return catalogo.value
  }

  return catalogo.value.filter((presentacion) =>
    presentacion.codigo.toLowerCase().includes(texto) ||
    presentacion.nombreProducto.toLowerCase().includes(texto) ||
    presentacion.nombrePresentacion.toLowerCase().includes(texto) ||
    presentacion.codigoBarras.toLowerCase().includes(texto)
  )
})

const totalCentavos = computed(() => {
  return carrito.value.reduce(
    (total, linea) =>
      total +
      linea.presentacion.precioCentavos * linea.cantidad,
    0
  )
})

const cantidadArticulos = computed(() => {
  return carrito.value.reduce(
    (total, linea) => total + linea.cantidad,
    0
  )
})

// ==========================================
// UTILIDADES MONETARIAS
// ==========================================

function moneda(centavos: number): string {
  return new Intl.NumberFormat('es-MX', {
    style: 'currency',
    currency: 'MXN'
  }).format(centavos / 100)
}

function convertirCentavos(valor: string): number {
  const limpio = valor.trim()

  if (!/^\d+(?:\.\d{1,2})?$/.test(limpio)) {
    throw new Error(
      'Introduce un importe válido con máximo dos decimales.'
    )
  }

  const [entero, decimales = ''] = limpio.split('.')

  const resultado =
    BigInt(entero) * 100n +
    BigInt(decimales.padEnd(2, '0') || '0')

  if (resultado > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error('El importe es demasiado grande.')
  }

  return Number(resultado)
}

const recibidoCentavos = computed(() => {
  try {
    return convertirCentavos(recibidoPesos.value || '0')
  } catch {
    return 0
  }
})

const efectivoValido = computed(() => {
  if (metodoPago.value !== 'EFECTIVO') {
    return true
  }

  try {
    return (
      convertirCentavos(recibidoPesos.value) >=
      totalCentavos.value
    )
  } catch {
    return false
  }
})

const cambioCentavos = computed(() => {
  return Math.max(
    0,
    recibidoCentavos.value - totalCentavos.value
  )
})

const cobroValido = computed(() => {
  return (
    Boolean(caja.value) &&
    carrito.value.length > 0 &&
    totalCentavos.value > 0 &&
    Number.isSafeInteger(totalCentavos.value) &&
    efectivoValido.value &&
    !procesando.value
  )
})

// ==========================================
// CONSULTAS A ELECTRON
// ==========================================

async function cargar(): Promise<void> {
  if (cargando.value) return
  cargando.value = true
  error.value = ''

  try {
    const [
      cajaActual,
      catalogoActual,
      ventasRecientes
    ] = await Promise.all([
      window.posAPI.obtenerCajaActual(),
      window.posAPI.listarPresentacionesVenta(),
      window.posAPI.listarVentasRecientes()
    ])

    caja.value = cajaActual
    catalogo.value = catalogoActual
    ventas.value = ventasRecientes

    // Actualizar precios y presentaciones disponibles
    // sin perder los artículos del carrito.
    carrito.value = carrito.value
      .map((linea) => {
        const actual = catalogoActual.find(
          (presentacion) =>
            presentacion.id === linea.presentacion.id
        )

        return actual
          ? {
              ...linea,
              presentacion: actual
            }
          : null
      })
      .filter(
        (linea): linea is LineaCarrito =>
          linea !== null
      )

    // Si ya no existe caja abierta, no conservar
    // un carrito que no puede cobrarse.
    if (!cajaActual) {
      carrito.value = []
    }
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudieron cargar las ventas y la caja.'
  } finally {
    cargando.value = false
  }
}

// ==========================================
// MANEJO DEL CARRITO
// ==========================================

function agregar(
  presentacion: PresentacionVenta
): boolean {
  if (!caja.value) {
    error.value = 'Debes abrir la caja antes de vender.'
    return false
  }

  if (procesando.value || cargando.value || hayModalAbierto.value) {
    error.value = 'Espera a que termine la operación actual.'
    return false
  }

  error.value = ''

  const existente = carrito.value.find(
    (linea) =>
      linea.presentacion.id === presentacion.id
  )

  if (existente) {
    if (existente.cantidad >= 999999) {
      error.value = 'Se alcanzó el máximo de unidades por artículo.'
      return false
    }

    existente.cantidad += 1
  } else {
    carrito.value.push({
      presentacion,
      cantidad: 1
    })
  }

  return true
}

function agregarDesdeCodigoBarras(presentacionId: number): void {
  if (!lectorHabilitado.value || seccion.value !== 'VENTAS' || hayModalAbierto.value) return

  const presentacion = catalogo.value.find(
    item => item.id === presentacionId && item.tipo === 'PRODUCTO'
  )

  if (!presentacion) {
    error.value = 'La presentación escaneada ya no está disponible.'
    return
  }

  if (agregar(presentacion)) {
    aviso.value = `${presentacion.nombreProducto} agregado al carrito.`
  }
}

function aumentar(indice: number): void {
  if (procesando.value || cargando.value || hayModalAbierto.value) return
  const linea = carrito.value[indice]

  if (
    linea &&
    linea.cantidad < 999999
  ) {
    linea.cantidad += 1
  }
}

function disminuir(indice: number): void {
  if (procesando.value || cargando.value || hayModalAbierto.value) return
  const linea = carrito.value[indice]

  if (!linea) {
    return
  }

  if (linea.cantidad <= 1) {
    carrito.value.splice(indice, 1)
  } else {
    linea.cantidad -= 1
  }
}

function quitar(indice: number): void {
  if (procesando.value || cargando.value || hayModalAbierto.value) return
  carrito.value.splice(indice, 1)
}

// ==========================================
// COBRO DE VENTAS
// ==========================================

function solicitarCobro(): void {
  if (cargando.value || hayModalAbierto.value) return
  if (!cobroValido.value) {
    error.value =
      'Revisa el carrito y el importe recibido.'

    return
  }

  error.value = ''
  mostrarConfirmacion.value = true
}

async function confirmarCobro(): Promise<void> {
  if (
    !cobroValido.value ||
    procesando.value
  ) {
    return
  }

  procesando.value = true
  error.value = ''

  try {
    const entrada: ConfirmarVentaInput = {
      detalles: carrito.value.map((linea) => ({
        presentacionId: linea.presentacion.id,
        cantidad: linea.cantidad
      })),
      metodo: metodoPago.value,
      clienteId: clienteSeleccionadoId.value
    }

    if (metodoPago.value === 'EFECTIVO') {
      entrada.recibidoCentavos = convertirCentavos(
        recibidoPesos.value
      )
    }

    const resultado = await window.posAPI.confirmarVenta(
      entrada
    )

    resultadoVenta.value = resultado

    mostrarConfirmacion.value = false

    carrito.value = []
    recibidoPesos.value = ''
    metodoPago.value = 'EFECTIVO'
    clienteSeleccionadoId.value = null

    aviso.value =
      `Venta ${resultado.folio} confirmada.`

    await cargar()
  } catch (err) {
    mostrarConfirmacion.value = false

    error.value = err instanceof Error
      ? err.message
      : 'No se pudo confirmar la venta.'
  } finally {
    procesando.value = false
  }
}

// ==========================================
// APERTURA DE CAJA
// ==========================================

async function abrirCaja(): Promise<void> {
  if (procesando.value) {
    return
  }

  error.value = ''

  try {
    const fondo = convertirCentavos(
      fondoInicialPesos.value
    )

    procesando.value = true

    await window.posAPI.abrirCaja(fondo)

    fondoInicialPesos.value = '0.00'

    aviso.value =
      'Jornada de caja abierta correctamente.'

    await cargar()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo abrir la caja.'
  } finally {
    procesando.value = false
  }
}

// ==========================================
// CIERRE DE CAJA
// ==========================================

async function cerrarCaja(): Promise<void> {
  if (
    procesando.value ||
    !caja.value
  ) {
    return
  }

  error.value = ''

  try {
    const contado = convertirCentavos(
      efectivoContadoPesos.value
    )

    procesando.value = true

    const resultado = await window.posAPI.cerrarCaja(
      contado
    )

    resultadoCierre.value = resultado

    efectivoContadoPesos.value = '0.00'

    carrito.value = []
    clienteSeleccionadoId.value = null

    aviso.value =
      'Jornada de caja cerrada correctamente.'

    await cargar()
  } catch (err) {
    error.value = err instanceof Error
      ? err.message
      : 'No se pudo cerrar la caja.'
  } finally {
    procesando.value = false
  }
}

// ==========================================
// ACTUALIZACIÓN DESDE CONTROL DE CAJA
// ==========================================

// Se ejecuta cuando ControlCajaPanel registra
// una aportación o un retiro de efectivo.
async function controlCajaActualizado(): Promise<void> {
  await cargar()
}

// ==========================================
// UTILIDADES DE FECHA
// ==========================================

function fechaVisible(valor: string): string {
  const fecha = new Date(valor)

  if (Number.isNaN(fecha.getTime())) {
    return valor
  }

  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(fecha)
}

// ==========================================
// INICIALIZACIÓN
// ==========================================

onMounted(() => {
  void cargar()
  void cargarClientesVenta()
})
</script>

<template>
  <div class="ventas-caja">
    <!-- ======================================
         ENCABEZADO
    ======================================= -->

    <header class="encabezado">
      <div>
        <p class="eyebrow">OPERACIONES</p>

        <h1>
          {{
            seccion === 'VENTAS'
              ? 'Punto de venta'
              : 'Caja'
          }}
        </h1>

        <p>
          {{
            seccion === 'VENTAS'
              ? 'Registra artículos, calcula totales y realiza cobros.'
              : 'Administra jornadas, arqueos, movimientos y reportes de caja.'
          }}
        </p>
      </div>

      <div class="encabezado-acciones">
        <span
          class="estado-caja"
          :class="{
            abierta: Boolean(caja)
          }"
        >
          {{
            caja
              ? 'Caja abierta'
              : 'Caja cerrada'
          }}
        </span>

        <button
          class="boton-secundario"
          type="button"
          :disabled="cargando || procesando"
          @click="cargar"
        >
          <RefreshCw :size="16" :class="{ girando: cargando }" />
          {{ cargando ? 'Actualizando...' : 'Actualizar' }}
        </button>
      </div>
    </header>

    <!-- ======================================
         PESTAÑAS
    ======================================= -->

    <div class="pestanas">
      <button
        type="button"
        :class="{
          activa: seccion === 'VENTAS'
        }"
        :disabled="procesando"
        @click="cambiarSeccion('VENTAS')"
      >
        <ShoppingCart :size="17" />
        Ventas
      </button>

      <button
        type="button"
        :class="{
          activa: seccion === 'CAJA'
        }"
        :disabled="procesando"
        @click="cambiarSeccion('CAJA')"
      >
        <Wallet :size="17" />
        Caja
      </button>
    </div>

    <!-- ======================================
         MENSAJES
    ======================================= -->

    <AvisosOperacion
      :error="error"
      :aviso="aviso"
      @cerrar-error="error = ''"
      @cerrar-aviso="aviso = ''"
    />

    <!-- ======================================
         SECCIÓN DE VENTAS
    ======================================= -->

    <div
      v-if="seccion === 'VENTAS'"
      class="ventas-grid"
      :aria-busy="cargando || procesando"
    >
      <!-- CATÁLOGO -->

      <section class="panel catalogo-panel">
        <div class="panel-heading">
          <div>
            <h2>Buscar artículos</h2>
            <p>
              Selecciona productos, paquetes,
              cajas o servicios.
            </p>
          </div>

          <Package :size="20" />
        </div>

        <div
          v-if="lectorHabilitado"
          ref="lectorContenedor"
          class="contenedor-lector"
        >
          <LectorCodigoBarras
            :presentaciones="catalogo"
            :disabled="!caja || cargando || procesando || hayModalAbierto"
            @detectada="agregarDesdeCodigoBarras"
          />
        </div>

        <div class="busqueda">
          <Search :size="18" />

          <input
            ref="inputBusqueda"
            v-model="busqueda"
            type="search"
            aria-label="Buscar artículos en el catálogo"
            placeholder="Nombre, código o código de barras"
            :disabled="cargando || procesando || hayModalAbierto"
          />
        </div>

        <div class="ayuda-atajos" aria-label="Atajos de teclado">
          <span><kbd>F2</kbd> Buscar</span>
          <span v-if="lectorHabilitado"><kbd>F4</kbd> Lector</span>
          <span><kbd>Ctrl</kbd> + <kbd>Enter</kbd> Revisar cobro</span>
        </div>

        <div class="catalogo-lista">
          <button
            v-for="presentacion in catalogoFiltrado"
            :key="presentacion.id"
            class="articulo"
            type="button"
            :disabled="!caja || cargando || procesando || hayModalAbierto"
            @click="agregar(presentacion)"
          >
            <div class="articulo-icono">
              <Package
                v-if="presentacion.tipo === 'PRODUCTO'"
                :size="19"
              />

              <ReceiptText
                v-else
                :size="19"
              />
            </div>

            <div class="articulo-info">
              <strong>
                {{ presentacion.nombreProducto }}
              </strong>

              <span>
                {{ presentacion.nombrePresentacion }}

                <template
                  v-if="presentacion.tipo === 'PRODUCTO'"
                >
                  ·
                  {{ presentacion.unidadesBase }}
                  unidad(es)
                </template>
              </span>

              <small>
                {{ presentacion.codigo }}
              </small>
            </div>

            <div class="articulo-precio">
              <strong>
                {{
                  moneda(
                    presentacion.precioCentavos
                  )
                }}
              </strong>

              <Plus :size="17" />
            </div>
          </button>

          <p
            v-if="
              !cargando &&
              !catalogoFiltrado.length
            "
            class="vacio"
          >
            No se encontraron artículos disponibles.
          </p>
        </div>
      </section>

      <!-- CARRITO -->

      <section class="panel carrito-panel">
        <div class="panel-heading">
          <div>
            <h2>Venta actual</h2>

            <p>
              {{ cantidadArticulos }}
              artículo(s)
            </p>
          </div>

          <ShoppingCart :size="21" />
        </div>

        <div class="carrito-lista">
          <div
            v-for="(linea, indice) in carrito"
            :key="linea.presentacion.id"
            class="carrito-linea"
          >
            <div class="linea-info">
              <strong>
                {{
                  linea.presentacion.nombreProducto
                }}
              </strong>

              <span>
                {{
                  linea.presentacion.nombrePresentacion
                }}
              </span>

              <small>
                {{
                  moneda(
                    linea.presentacion.precioCentavos
                  )
                }}
                por presentación
              </small>
            </div>

            <div class="linea-controles">
              <button
                type="button"
                :disabled="procesando || cargando || hayModalAbierto"
                aria-label="Disminuir cantidad"
                @click="disminuir(indice)"
              >
                <Minus :size="14" />
              </button>

              <strong>
                {{ linea.cantidad }}
              </strong>

              <button
                type="button"
                :disabled="procesando || cargando || hayModalAbierto"
                aria-label="Aumentar cantidad"
                @click="aumentar(indice)"
              >
                <Plus :size="14" />
              </button>

              <button
                class="quitar"
                type="button"
                :disabled="procesando || cargando || hayModalAbierto"
                aria-label="Quitar del carrito"
                @click="quitar(indice)"
              >
                <Trash2 :size="15" />
              </button>
            </div>

            <strong class="linea-subtotal">
              {{
                moneda(
                  linea.presentacion.precioCentavos *
                  linea.cantidad
                )
              }}
            </strong>
          </div>

          <div
            v-if="!carrito.length"
            class="carrito-vacio"
          >
            <ShoppingCart :size="32" />

            <strong>
              Carrito vacío
            </strong>

            <p>
              Selecciona artículos del catálogo
              para iniciar una venta.
            </p>
          </div>
        </div>

        <!-- CLIENTE DE LA VENTA -->
        <div class="cliente-venta">
          <div class="cliente-venta-cabecera">
            <div>
              <h3>Cliente de la venta</h3>
              <p>Opcional. Si no eliges uno, será público en general.</p>
            </div>
            <button
              type="button"
              class="cliente-recargar"
              title="Actualizar clientes"
              aria-label="Actualizar clientes"
              :disabled="cargandoClientes || cargando || procesando || hayModalAbierto"
              @click="cargarClientesVenta"
            >
              <RefreshCw :size="16" :class="{ girando: cargandoClientes }" />
            </button>
          </div>

          <label for="cliente-venta-select">Cliente</label>
          <select
            id="cliente-venta-select"
            v-model="clienteSeleccionadoId"
            :disabled="cargandoClientes || cargando || procesando || hayModalAbierto"
          >
            <option :value="null">Público en general</option>
            <option
              v-for="cliente in clientesVenta"
              :key="cliente.id"
              :value="cliente.id"
            >
              {{ cliente.nombre }}{{ cliente.rfc ? ` · ${cliente.rfc}` : '' }}
            </option>
          </select>
          <p v-if="errorClientes" class="cliente-venta-error" role="alert">
            {{ errorClientes }}
          </p>
          <p v-else-if="clienteSeleccionado" class="cliente-venta-nota">
            Cliente seleccionado: <strong>{{ clienteSeleccionado.nombre }}</strong>
          </p>
        </div>

        <!-- COBRO -->

        <div class="resumen-cobro">
          <div class="total-venta">
            <span>Total a cobrar</span>

            <strong>
              {{ moneda(totalCentavos) }}
            </strong>
          </div>

          <h3>Método de pago</h3>

          <div class="metodos">
            <button
              type="button"
              :class="{
                seleccionado:
                  metodoPago === 'EFECTIVO'
              }"
              :disabled="cargando || procesando || hayModalAbierto"
              @click="metodoPago = 'EFECTIVO'"
            >
              <Banknote :size="18" />
              Efectivo
            </button>

            <button
              type="button"
              :class="{
                seleccionado:
                  metodoPago === 'TARJETA'
              }"
              :disabled="cargando || procesando || hayModalAbierto"
              @click="metodoPago = 'TARJETA'"
            >
              <CreditCard :size="18" />
              Tarjeta
            </button>

            <button
              type="button"
              :class="{
                seleccionado:
                  metodoPago === 'TRANSFERENCIA'
              }"
              :disabled="cargando || procesando || hayModalAbierto"
              @click="
                metodoPago = 'TRANSFERENCIA'
              "
            >
              <Landmark :size="18" />
              Transferencia
            </button>
          </div>

          <div
            v-if="metodoPago === 'EFECTIVO'"
            class="efectivo-campos"
          >
            <label>
              Efectivo recibido (MXN)

              <input
                v-model="recibidoPesos"
                type="text"
                inputmode="decimal"
                placeholder="0.00"
                :disabled="cargando || procesando || hayModalAbierto"
              />
            </label>

            <div class="cambio">
              <span>
                Cambio a entregar
              </span>

              <strong>
                {{ moneda(cambioCentavos) }}
              </strong>
            </div>
          </div>

          <button
            class="boton-principal cobrar"
            type="button"
            :disabled="!cobroValido || cargando || hayModalAbierto"
            @click="solicitarCobro"
          >
            <CheckCircle2 :size="19" />

            Cobrar {{ moneda(totalCentavos) }}
          </button>

          <p
            v-if="!caja"
            class="advertencia"
          >
            <LockKeyhole :size="15" />

            Debes abrir la caja antes de cobrar.
          </p>
        </div>
      </section>
    </div>

    <!-- ======================================
         SECCIÓN DE CAJA
    ======================================= -->

    <div
      v-else
      class="caja-secciones"
    >
      <!-- JORNADA ACTUAL -->

      <section class="panel">
        <div class="panel-heading">
          <div>
            <h2>
              {{
                caja
                  ? 'Jornada en curso'
                  : 'Abrir jornada'
              }}
            </h2>

            <p>
              {{
                caja
                  ? 'Consulta el estado de la caja actual.'
                  : 'Registra el fondo inicial en efectivo.'
              }}
            </p>
          </div>

          <Wallet :size="22" />
        </div>

        <template v-if="caja">
          <div class="datos-caja">
            <div>
              <span>
                Abierta por
              </span>

              <strong>
                {{ caja.usuarioApertura }}
              </strong>
            </div>

            <div>
              <span>
                Fecha de apertura
              </span>

              <strong>
                {{
                  fechaVisible(
                    caja.fechaApertura
                  )
                }}
              </strong>
            </div>

            <div>
              <span>
                Fondo inicial
              </span>

              <strong>
                {{
                  moneda(
                    caja.fondoInicialCentavos
                  )
                }}
              </strong>
            </div>

            <div>
              <span>
                Ventas confirmadas
              </span>

              <strong>
                {{ caja.ventasConfirmadas }}
              </strong>
            </div>
          </div>

          <div class="efectivo-esperado">
            <span>
              Efectivo esperado
            </span>

            <strong>
              {{
                moneda(
                  caja.efectivoEsperadoCentavos
                )
              }}
            </strong>
          </div>
        </template>

        <!-- FORMULARIO DE APERTURA -->

        <form
          v-else
          class="formulario-caja"
          @submit.prevent="abrirCaja"
        >
          <label>
            Fondo inicial (MXN)

            <input
              v-model="fondoInicialPesos"
              type="text"
              inputmode="decimal"
              placeholder="0.00"
              required
            />
          </label>

          <button
            class="boton-principal"
            type="submit"
            :disabled="procesando || cargando || hayModalAbierto"
          >
            <Wallet :size="17" />
            Abrir caja
          </button>
        </form>
      </section>

      <!-- ARQUEO Y CIERRE -->

      <section
        v-if="caja"
        class="panel"
      >
        <div class="panel-heading">
          <div>
            <h2>Arqueo y cierre</h2>

            <p>
              Cuenta el efectivo físico
              disponible antes de cerrar.
            </p>
          </div>

          <Banknote :size="22" />
        </div>

        <form
          class="formulario-caja"
          @submit.prevent="cerrarCaja"
        >
          <label>
            Efectivo contado (MXN)

            <input
              v-model="efectivoContadoPesos"
              type="text"
              inputmode="decimal"
              placeholder="0.00"
              required
            />
          </label>

          <p class="nota">
            Al cerrar se registrarán el importe
            esperado, el efectivo contado
            y la diferencia.
          </p>

          <button
            class="boton-peligro"
            type="submit"
            :disabled="procesando || cargando || hayModalAbierto"
          >
            Cerrar jornada
          </button>
        </form>
      </section>

      <!-- HISTORIAL DE VENTAS -->

      <section class="panel historial-panel">
        <div class="panel-heading">
          <div>
            <h2>Ventas recientes</h2>
            <p>
              Últimas operaciones registradas.
            </p>
          </div>

          <ReceiptText :size="21" />
        </div>

        <div class="tabla-scroll">
          <table>
            <thead>
              <tr>
                <th>Folio</th>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Método</th>
                <th>Total</th>
              </tr>
            </thead>

            <tbody>
              <tr
                v-for="venta in ventas"
                :key="venta.id"
              >
                <td class="folio">
                  {{ venta.folio }}
                </td>

                <td>
                  {{ fechaVisible(venta.fecha) }}
                </td>

                <td>
                  {{ venta.usuario }}
                </td>

                <td>
                  {{ venta.metodo }}
                </td>

                <td class="importe">
                  {{
                    moneda(
                      venta.totalCentavos
                    )
                  }}
                </td>
              </tr>

              <tr v-if="!ventas.length">
                <td
                  colspan="5"
                  class="vacio"
                >
                  No hay ventas registradas.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- ====================================
           NUEVO CONTROL DE CAJA
      ===================================== -->

      <ControlCajaPanel
        :key="caja?.id ?? 0"
        class="historial-panel"
        :puede-administrar="puedeAdministrar"
        :caja-abierta="Boolean(caja)"
        @actualizado="controlCajaActualizado"
      />
    </div>

    <!-- ======================================
         CONFIRMAR COBRO
    ======================================= -->

    <div
      v-if="mostrarConfirmacion"
      class="overlay"
      @click.self="
        !procesando &&
        (mostrarConfirmacion = false)
      "
    >
      <section
        class="dialogo"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirmar-cobro-titulo"
      >
        <header class="dialogo-heading">
          <h2 id="confirmar-cobro-titulo">
            Confirmar cobro
          </h2>

          <button
            type="button"
            :disabled="procesando"
            aria-label="Cerrar"
            @click="
              mostrarConfirmacion = false
            "
          >
            <X :size="19" />
          </button>
        </header>

        <p>
          Se registrará la venta y se descontarán
          las existencias correspondientes.
        </p>

        <div class="confirmacion-cliente">
          <span>Cliente</span>
          <strong>{{ clienteSeleccionado?.nombre ?? 'Público en general' }}</strong>
        </div>

        <div class="confirmacion-total">
          <span>Total</span>

          <strong>
            {{ moneda(totalCentavos) }}
          </strong>
        </div>

        <div class="dialogo-acciones">
          <button
            class="boton-secundario"
            type="button"
            :disabled="procesando"
            @click="
              mostrarConfirmacion = false
            "
          >
            Cancelar
          </button>

          <button
            class="boton-principal"
            type="button"
            :disabled="procesando"
            @click="confirmarCobro"
          >
            {{
              procesando
                ? 'Registrando...'
                : 'Confirmar venta'
            }}
          </button>
        </div>
      </section>
    </div>

    <!-- ======================================
         RESULTADO DE VENTA
    ======================================= -->

    <div
      v-if="resultadoVenta"
      class="overlay"
    >
      <section
        class="dialogo"
        role="dialog"
        aria-modal="true"
        aria-labelledby="venta-exitosa-titulo"
      >
        <CheckCircle2
          class="icono-exito"
          :size="40"
        />

        <h2 id="venta-exitosa-titulo">
          Venta confirmada
        </h2>

        <p>
          Folio: {{ resultadoVenta.folio }}
        </p>

        <div class="confirmacion-total">
          <span>
            Total cobrado
          </span>

          <strong>
            {{
              moneda(
                resultadoVenta.totalCentavos
              )
            }}
          </strong>
        </div>

        <div class="confirmacion-total">
          <span>
            Cambio entregado
          </span>

          <strong>
            {{
              moneda(
                resultadoVenta.cambioCentavos
              )
            }}
          </strong>
        </div>

        <button
          class="boton-principal boton-completo"
          type="button"
          @click="resultadoVenta = null"
        >
          Nueva venta
        </button>
      </section>
    </div>

    <!-- ======================================
         RESULTADO DE CIERRE
    ======================================= -->

    <div
      v-if="resultadoCierre"
      class="overlay"
    >
      <section
        class="dialogo"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cierre-titulo"
      >
        <CheckCircle2
          class="icono-exito"
          :size="40"
        />

        <h2 id="cierre-titulo">
          Caja cerrada
        </h2>

        <div class="resultado-filas">
          <div>
            <span>Esperado</span>

            <strong>
              {{
                moneda(
                  resultadoCierre.efectivoEsperadoCentavos
                )
              }}
            </strong>
          </div>

          <div>
            <span>Contado</span>

            <strong>
              {{
                moneda(
                  resultadoCierre.efectivoContadoCentavos
                )
              }}
            </strong>
          </div>

          <div>
            <span>Diferencia</span>

            <strong>
              {{
                moneda(
                  resultadoCierre.diferenciaCentavos
                )
              }}
            </strong>
          </div>
        </div>

        <button
          class="boton-principal boton-completo"
          type="button"
          @click="resultadoCierre = null"
        >
          Entendido
        </button>
      </section>
      
    </div>
  </div>
</template>


<style scoped lang="scss">
.ventas-caja {
  width: 100%;
  min-width: 0;
  color: #20354e;
  font-family: Inter, system-ui, sans-serif;

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
  }
}

.encabezado,
.encabezado-acciones,
.panel-heading,
.dialogo-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18px;
}

.encabezado {
  margin-bottom: 24px;

  h1 {
    margin: 0 0 8px;
    font-size: 27px;
    letter-spacing: -0.8px;
  }

  p:last-child {
    margin: 0;
    color: #77879d;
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

.estado-caja {
  padding: 9px 12px;
  border-radius: 8px;
  background: #fff1ec;
  color: #a45243;
  font-size: 11px;
  font-weight: 750;

  &.abierta {
    background: #e6f6eb;
    color: #28794d;
  }
}

.boton-principal,
.boton-secundario,
.boton-peligro {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 0 17px;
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
  background: #265b9c;
  color: white;
}

.boton-secundario {
  border: 1px solid #dbe5f0;
  background: white;
  color: #567089;
}

.boton-peligro {
  border: 0;
  background: #ae514c;
  color: white;
}

.pestanas {
  display: flex;
  gap: 12px;
  margin-bottom: 22px;
  border-bottom: 1px solid #e2eaf3;

  button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 0 15px 15px;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: #788aa0;
    font-size: 12px;
    font-weight: 750;
    cursor: pointer;

    &.activa {
      color: #2869aa;
      border-bottom-color: #2869aa;
    }
  }
}

.ventas-grid {
  display: grid;
  grid-template-columns:
    minmax(0, 1.15fr)
    minmax(340px, 0.85fr);
  gap: 20px;
  align-items: start;
}

.panel {
  min-width: 0;
  padding: 22px;
  border: 1px solid #e3eaf3;
  border-radius: 13px;
  background: white;
}

.panel-heading {
  margin-bottom: 20px;

  h2 {
    margin: 0 0 6px;
    font-size: 17px;
  }

  p {
    margin: 0;
    color: #8594a7;
    font-size: 12px;
  }

  > svg {
    color: #4c83b8;
  }
}

.busqueda {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 13px;
  height: 46px;
  border: 1px solid #dce6f1;
  border-radius: 9px;
  color: #8295aa;

  input {
    flex: 1;
    width: 100%;
    min-width: 0;
    border: none;
    outline: none;
    background: transparent;
    color: #213951;
    font-size: 12px;
  }
}

.catalogo-lista {
  display: grid;
  gap: 9px;
  max-height: 590px;
  overflow-y: auto;
  margin-top: 18px;
  padding-right: 5px;
}

.articulo {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 13px;
  border: 1px solid #e4eaf3;
  border-radius: 10px;
  background: #fbfcfe;
  text-align: left;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: #a6c6e8;
    background: #f4f8fe;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.articulo-icono {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #e7f0fa;
  color: #3975b3;
}

.articulo-info {
  display: grid;
  flex: 1;
  min-width: 0;
  gap: 4px;

  strong {
    font-size: 12px;
  }

  span,
  small {
    color: #8292a5;
    font-size: 10px;
  }
}

.articulo-precio {
  display: grid;
  justify-items: end;
  gap: 6px;
  color: #28659f;

  strong {
    font-size: 13px;
    white-space: nowrap;
  }
}

.carrito-panel {
  display: flex;
  flex-direction: column;
}

.carrito-lista {
  display: grid;
  gap: 12px;
  max-height: 350px;
  overflow-y: auto;
  min-height: 120px;
}

.carrito-linea {
  display: grid;
  gap: 10px;
  padding: 13px;
  border: 1px solid #e5ebf3;
  border-radius: 10px;
  background: #fafcff;
}

.linea-info {
  display: grid;
  gap: 5px;

  strong {
    font-size: 12px;
  }

  span,
  small {
    color: #8594a6;
    font-size: 11px;
  }
}

.linea-controles {
  display: flex;
  align-items: center;
  gap: 9px;

  button {
    display: grid;
    place-items: center;
    width: 29px;
    height: 29px;
    border: 1px solid #dce5ef;
    border-radius: 7px;
    background: white;
    color: #326b9f;
    cursor: pointer;

    &.quitar {
      margin-left: auto;
      color: #b14d48;
    }
  }

  strong {
    min-width: 17px;
    text-align: center;
    font-size: 12px;
  }
}

.linea-subtotal {
  justify-self: end;
  font-size: 14px;
  color: #275f99;
}

.carrito-vacio {
  display: grid;
  justify-items: center;
  align-content: center;
  gap: 10px;
  padding: 34px 20px;
  color: #8b9aaa;
  text-align: center;

  strong {
    color: #526780;
    font-size: 13px;
  }

  p {
    max-width: 210px;
    margin: 0;
    font-size: 11px;
    line-height: 1.6;
  }
}

.resumen-cobro {
  margin-top: 22px;
  padding-top: 19px;
  border-top: 1px solid #edf1f6;

  h3 {
    margin: 20px 0 12px;
    font-size: 12px;
  }
}

.total-venta,
.cambio,
.confirmacion-total,
.efectivo-esperado {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.total-venta {
  span {
    color: #6f8298;
    font-size: 12px;
  }

  strong {
    color: #245e99;
    font-size: 28px;
  }
}

.metodos {
  display: grid;
  grid-template-columns:
    repeat(3, minmax(0, 1fr));
  gap: 8px;

  button {
    display: grid;
    justify-items: center;
    gap: 7px;
    padding: 12px 5px;
    border: 1px solid #dfe7f1;
    border-radius: 9px;
    background: white;
    color: #6d7f95;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;

    &.seleccionado {
      border-color: #4c86c3;
      background: #eef5fd;
      color: #2867a6;
    }
  }
}

.efectivo-campos {
  display: grid;
  gap: 14px;
  margin-top: 20px;
}

label {
  display: grid;
  gap: 8px;
  font-size: 12px;
  font-weight: 650;
  color: #425870;

  input {
    width: 100%;
    height: 45px;
    padding: 0 12px;
    border: 1px solid #dae5f0;
    border-radius: 9px;
    outline: none;

    &:focus {
      border-color: #4c86c3;
      box-shadow:
        0 0 0 3px rgba(76, 134, 195, 0.1);
    }
  }
}

.cambio {
  padding: 13px;
  border-radius: 9px;
  background: #eaf7ef;

  span {
    color: #648774;
    font-size: 11px;
  }

  strong {
    color: #26794d;
    font-size: 19px;
  }
}

.cobrar {
  width: 100%;
  margin-top: 20px;
}

.advertencia {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #ad7330;
  font-size: 11px;
}

.caja-secciones {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  align-items: start;
  gap: 20px;
}

.datos-caja {
  display: grid;
  grid-template-columns:
    repeat(2, minmax(0, 1fr));
  gap: 18px;

  > div {
    display: grid;
    gap: 6px;

    span {
      color: #8393a8;
      font-size: 11px;
    }

    strong {
      font-size: 14px;
    }
  }
}

.efectivo-esperado {
  margin-top: 24px;
  padding: 17px;
  border-radius: 10px;
  background: #edf5fd;

  span {
    font-size: 12px;
    color: #557b9f;
  }

  strong {
    font-size: 22px;
    color: #265e98;
  }
}

.formulario-caja {
  display: grid;
  gap: 20px;

  .boton-principal,
  .boton-peligro {
    justify-self: start;
  }
}

.nota {
  margin: 0;
  color: #8291a5;
  font-size: 11px;
  line-height: 1.7;
}

.historial-panel {
  grid-column: 1 / -1;
  min-width: 0;
}

.tabla-scroll {
  overflow-x: auto;
  width: 100%;
}

table {
  width: 100%;
  min-width: 660px;
  border-collapse: collapse;
  text-align: left;
}

th,
td {
  padding: 14px 11px;
  border-bottom: 1px solid #edf1f6;
  font-size: 12px;
}

th {
  background: #f7f9fc;
  color: #78899e;
  font-size: 11px;
}

.folio {
  color: #2b69a8;
  font-weight: 750;
}

.importe {
  font-weight: 750;
}

.vacio {
  padding: 30px;
  text-align: center;
  color: #8b99aa;
  font-size: 12px;
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 1500;
  display: grid;
  place-items: center;
  padding: 25px;
  background: rgba(10, 25, 45, 0.65);
  backdrop-filter: blur(5px);
}

.dialogo {
  width: min(100%, 470px);
  padding: 30px;
  border: 1px solid #e1e8f2;
  border-radius: 17px;
  background: white;
  box-shadow:
    0 28px 80px rgba(10, 25, 45, 0.28);

  h2 {
    margin: 0 0 10px;
    font-size: 22px;
  }

  > p {
    color: #78899d;
    font-size: 12px;
    line-height: 1.7;
  }

  .boton-completo {
    width: 100%;
    margin-top: 20px;
  }
}

.dialogo-heading button {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  border: none;
  border-radius: 8px;
  background: #f0f3f8;
  cursor: pointer;
}

.confirmacion-total {
  margin-top: 20px;
  padding: 15px;
  border-radius: 10px;
  background: #f2f6fc;

  span {
    color: #6c8198;
    font-size: 12px;
  }

  strong {
    color: #28629d;
    font-size: 21px;
  }
}

.dialogo-acciones {
  display: flex;
  justify-content: flex-end;
  gap: 11px;
  margin-top: 25px;
}

.icono-exito {
  display: block;
  margin-bottom: 17px;
  color: #2d925c;
}

.resultado-filas {
  display: grid;
  gap: 15px;
  margin-top: 23px;

  > div {
    display: flex;
    justify-content: space-between;
    gap: 15px;
    font-size: 13px;

    span {
      color: #71839a;
    }
  }
}

// ==========================================
// ACCESIBILIDAD Y ATAJOS - ETAPA 25
// ==========================================
.ventas-caja > :deep(.avisos-operacion) {
  margin-bottom: 18px;
}

.contenedor-lector {
  margin-bottom: 16px;
}

.ayuda-atajos {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 9px 17px;
  margin-top: 12px;
  color: #8493a6;
  font-size: 10px;

  span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  kbd {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 23px;
    min-height: 22px;
    padding: 2px 6px;
    border: 1px solid #dce6f1;
    border-radius: 5px;
    background: #f6f9fd;
    color: #53739a;
    font-family: inherit;
    font-size: 10px;
    font-weight: 800;
  }
}

.ventas-grid[aria-busy="true"] {
  cursor: progress;
}

.ventas-caja button:focus-visible,
.ventas-caja input:focus-visible,
.ventas-caja select:focus-visible {
  outline: 2px solid var(--pos-primary, #2869aa);
  outline-offset: 3px;
}

.girando {
  animation: rotar-actualizacion .85s linear infinite;
}

@keyframes rotar-actualizacion {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .girando { animation: none; }
  .ventas-caja *,
  .ventas-caja *::before,
  .ventas-caja *::after {
    scroll-behavior: auto !important;
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}

// ==========================================
// CLIENTE DE LA VENTA — ETAPA 30
// ==========================================

.cliente-venta {
  margin-top: 20px;
  padding: 16px;
  border: 1px solid #dce6f1;
  border-radius: 11px;
  background: #f8fbff;

  label { margin-bottom: 7px; }

  select {
    width: 100%;
    min-height: 43px;
    padding: 0 11px;
    border: 1px solid #d7e4f2;
    border-radius: 9px;
    color: #20354e;
    background: white;
    font: inherit;
    font-size: 12px;

    &:disabled { opacity: .55; cursor: not-allowed; }
  }
}

.cliente-venta-cabecera {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;

  h3 { margin: 0 0 5px; font-size: 13px; }
  p { margin: 0; color: #7c8da3; font-size: 11px; line-height: 1.5; }
}

.cliente-recargar {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 35px;
  height: 35px;
  border: 1px solid #dbe6f1;
  border-radius: 9px;
  color: #396da5;
  background: #fff;
  cursor: pointer;

  &:disabled { opacity: .5; cursor: not-allowed; }
}

.cliente-venta-nota,
.cliente-venta-error {
  margin: 10px 0 0;
  font-size: 11px;
  line-height: 1.5;
}
.cliente-venta-nota { color: #67849c; }
.cliente-venta-error { color: #aa4b4b; }

.confirmacion-cliente {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 0;
  font-size: 12px;

  span { color: #78899d; }
  strong { color: #255e98; text-align: right; }
}

</style>
