
import { ref, readonly } from 'vue'

// ==========================================
// TIPOS
// ==========================================

export interface ConfiguracionNegocio {
  nombreComercial: string
  razonSocial: string
  telefono: string
  correo: string
  direccion: string

  encabezadoTicket: string
  pieTicket: string

  impresionHabilitada: boolean
  imprimirAutomaticamente: boolean
  mostrarVistaPreviaTicket: boolean
  lectorCodigoBarrasHabilitado: boolean
}

type ResultadoGuardado =
  | { ok: true }
  | { ok: false; mensaje: string }

// ==========================================
// VALORES PREDETERMINADOS
// ==========================================

const STORAGE_KEY = 'papeleria-pos:configuracion-negocio'
const VERSION_CONFIGURACION = 1

export const CONFIGURACION_PREDETERMINADA:
  Readonly<ConfiguracionNegocio> = Object.freeze({
    nombreComercial: 'Petunia Papelería Creativa',
    razonSocial: '',
    telefono: '4646548092',
    correo: 'diivrh316@gmail.com',
    direccion:
      'Avenida del Trabajo #1219, Colonia San Roque, Salamanca, Guanajuato, México',

    encabezadoTicket: 'Gracias por tu compra',
    pieTicket: '¡Vuelve pronto!',

    impresionHabilitada: false,
    imprimirAutomaticamente: false,
    mostrarVistaPreviaTicket: true,
    lectorCodigoBarrasHabilitado: false
  })

interface ConfiguracionGuardada {
  version: number
  configuracion: ConfiguracionNegocio
}

// ==========================================
// ESTADO COMPARTIDO
// ==========================================

const configuracion = ref<ConfiguracionNegocio>({
  ...CONFIGURACION_PREDETERMINADA
})

let inicializada = false

// ==========================================
// VALIDACIÓN
// ==========================================

function validarTexto(
  valor: unknown,
  campo: string,
  maximo: number
): string {
  if (typeof valor !== 'string') {
    throw new Error(`${campo} debe ser texto.`)
  }

  const texto = valor.trim()

  if (texto.length > maximo) {
    throw new Error(
      `${campo} admite máximo ${maximo} caracteres.`
    )
  }

  return texto
}

function validarBooleano(
  valor: unknown,
  campo: string
): boolean {
  if (typeof valor !== 'boolean') {
    throw new Error(`${campo} no es válido.`)
  }

  return valor
}

export function validarConfiguracionNegocio(
  datos: ConfiguracionNegocio
): ConfiguracionNegocio {
  if (!datos || typeof datos !== 'object') {
    throw new Error('La configuración no es válida.')
  }

  const nombreComercial = validarTexto(
    datos.nombreComercial,
    'Nombre comercial',
    100
  )

  if (nombreComercial.length < 2) {
    throw new Error(
      'El nombre comercial debe tener al menos 2 caracteres.'
    )
  }

  const correo = validarTexto(
    datos.correo,
    'Correo electrónico',
    150
  )

  if (
    correo &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)
  ) {
    throw new Error(
      'Introduce un correo electrónico válido.'
    )
  }

  const impresionHabilitada = validarBooleano(
    datos.impresionHabilitada,
    'Impresión de tickets'
  )

  const imprimirAutomaticamente = validarBooleano(
    datos.imprimirAutomaticamente,
    'Impresión automática'
  )

  if (
    imprimirAutomaticamente &&
    !impresionHabilitada
  ) {
    throw new Error(
      'No puedes activar la impresión automática si la impresión está deshabilitada.'
    )
  }

  return {
    nombreComercial,

    razonSocial: validarTexto(
      datos.razonSocial,
      'Razón social',
      150
    ),

    telefono: validarTexto(
      datos.telefono,
      'Teléfono',
      30
    ),

    correo,

    direccion: validarTexto(
      datos.direccion,
      'Dirección',
      300
    ),

    encabezadoTicket: validarTexto(
      datos.encabezadoTicket,
      'Encabezado de ticket',
      150
    ),

    pieTicket: validarTexto(
      datos.pieTicket,
      'Pie de ticket',
      200
    ),

    impresionHabilitada,
    imprimirAutomaticamente,

    mostrarVistaPreviaTicket: validarBooleano(
      datos.mostrarVistaPreviaTicket,
      'Vista previa'
    ),

    lectorCodigoBarrasHabilitado: validarBooleano(
      datos.lectorCodigoBarrasHabilitado,
      'Lector de códigos de barras'
    )
  }
}

// ==========================================
// CARGAR CONFIGURACIÓN
// ==========================================

export function inicializarConfiguracionNegocio(): void {
  if (inicializada) return

  inicializada = true

  try {
    const guardada = localStorage.getItem(
      STORAGE_KEY
    )

    if (!guardada) return

    const datos = JSON.parse(
      guardada
    ) as Partial<ConfiguracionGuardada>

    if (
      datos.version !== VERSION_CONFIGURACION ||
      !datos.configuracion
    ) {
      return
    }

    configuracion.value =
      validarConfiguracionNegocio({
        ...CONFIGURACION_PREDETERMINADA,
        ...datos.configuracion
      })
  } catch (error) {
    console.warn(
      'No se pudo cargar la configuración del negocio.',
      error
    )
  }
}

// ==========================================
// GUARDAR
// ==========================================

export function guardarConfiguracionNegocio(
  datos: ConfiguracionNegocio
): ResultadoGuardado {
  inicializarConfiguracionNegocio()

  try {
    const validada =
      validarConfiguracionNegocio(datos)

    const contenido: ConfiguracionGuardada = {
      version: VERSION_CONFIGURACION,
      configuracion: validada
    }

    // Primero persistimos; solo después
    // actualizamos el estado de la interfaz.
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(contenido)
    )

    configuracion.value = validada

    return { ok: true }
  } catch (error) {
    return {
      ok: false,
      mensaje: error instanceof Error
        ? error.message
        : 'No fue posible guardar la configuración.'
    }
  }
}

// ==========================================
// CONSULTAR
// ==========================================

export function obtenerConfiguracionNegocio():
  ConfiguracionNegocio {
  inicializarConfiguracionNegocio()

  return {
    ...configuracion.value
  }
}

// ==========================================
// COMPOSABLE
// ==========================================

export function useConfiguracionNegocio() {
  inicializarConfiguracionNegocio()

  return {
    configuracion: readonly(configuracion),
    obtenerConfiguracionNegocio,
    guardarConfiguracionNegocio
  }
}
