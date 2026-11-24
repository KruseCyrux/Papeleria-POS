import { computed, ref } from 'vue'

// ==========================================
// TIPOS
// ==========================================

export type PaletaId =
  | 'azul'
  | 'esmeralda'
  | 'violeta'
  | 'terracota'
  | 'grafito'

export interface Paleta {
  id: PaletaId
  nombre: string
  descripcion: string
  colores: readonly string[]
}

// ==========================================
// PALETAS DISPONIBLES
// ==========================================

export const PALETAS: readonly Paleta[] = [
  {
    id: 'azul',
    nombre: 'Azul clásico',
    descripcion: 'Profesional, limpio y equilibrado.',
    colores: [
      '#265F9E',
      '#13345C',
      '#EAF3FD'
    ]
  },
  {
    id: 'esmeralda',
    nombre: 'Esmeralda',
    descripcion: 'Moderno, fresco y natural.',
    colores: [
      '#147D73',
      '#134B45',
      '#E5F6F1'
    ]
  },
  {
    id: 'violeta',
    nombre: 'Violeta',
    descripcion: 'Elegante, creativo y sofisticado.',
    colores: [
      '#7654B4',
      '#352457',
      '#F1ECFA'
    ]
  },
  {
    id: 'terracota',
    nombre: 'Terracota',
    descripcion: 'Cálido, sobrio y distintivo.',
    colores: [
      '#B66B43',
      '#5C3629',
      '#FBF0E9'
    ]
  },
  {
    id: 'grafito',
    nombre: 'Grafito',
    descripcion: 'Minimalista, neutro y discreto.',
    colores: [
      '#475569',
      '#202B3B',
      '#EDF1F5'
    ]
  }
] as const

// ==========================================
// ESTADO COMPARTIDO
// ==========================================

const CLAVE_STORAGE = 'papeleria-pos:paleta'
const PALETA_PREDETERMINADA: PaletaId = 'azul'

const paletaActual = ref<PaletaId>(
  PALETA_PREDETERMINADA
)

const paletaSeleccionada = computed(() =>
  PALETAS.find(
    paleta => paleta.id === paletaActual.value
  ) ?? PALETAS[0]
)

function esPaletaValida(
  valor: unknown
): valor is PaletaId {
  return (
    typeof valor === 'string' &&
    PALETAS.some(paleta => paleta.id === valor)
  )
}

// ==========================================
// APLICACIÓN DEL TEMA
// ==========================================

function aplicarPaleta(id: PaletaId): void {
  paletaActual.value = id

  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute(
      'data-pos-theme',
      id
    )
  }
}

export function inicializarPaleta(): void {
  let guardada: string | null = null

  try {
    guardada = localStorage.getItem(
      CLAVE_STORAGE
    )
  } catch {
    // El tema seguirá funcionando en memoria.
  }

  aplicarPaleta(
    esPaletaValida(guardada)
      ? guardada
      : PALETA_PREDETERMINADA
  )
}

export function seleccionarPaleta(
  id: PaletaId
): void {
  if (!esPaletaValida(id)) {
    throw new Error('La paleta seleccionada no existe.')
  }

  aplicarPaleta(id)

  try {
    localStorage.setItem(
      CLAVE_STORAGE,
      id
    )
  } catch {
    // Si el almacenamiento está restringido,
    // se mantiene el tema de la sesión actual.
  }
}

export function restaurarPaleta(): void {
  seleccionarPaleta(PALETA_PREDETERMINADA)
}

// ==========================================
// COMPOSABLE
// ==========================================

export function usePaleta() {
  return {
    paletas: PALETAS,
    paletaActual,
    paletaSeleccionada,
    seleccionarPaleta,
    restaurarPaleta
  }
}
