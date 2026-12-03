import {
  onMounted,
  onUnmounted
} from 'vue'

interface AtajosVentasOptions {
  puedeInteractuar: () => boolean
  hayModalAbierto: () => boolean
  buscarArticulo: () => void
  enfocarLector: () => void
  solicitarCobro: () => void
  cerrarConfirmacion: () => void
}

function estaEscribiendo(
  objetivo: EventTarget | null
): boolean {
  if (!(objetivo instanceof HTMLElement)) {
    return false
  }

  return Boolean(
    objetivo.closest(
      'input, textarea, select, [contenteditable="true"]'
    )
  )
}

export function useAtajosVentas(
  opciones: AtajosVentasOptions
): void {
  function manejarTecla(evento: KeyboardEvent): void {
    if (evento.repeat) return

    const modalAbierto = opciones.hayModalAbierto()

    // Escape puede cerrar una confirmación,
    // pero nunca interrumpe una operación
    // que ya está siendo procesada.
    if (evento.key === 'Escape' && modalAbierto) {
      if (opciones.puedeInteractuar()) {
        evento.preventDefault()
        opciones.cerrarConfirmacion()
      }
      return
    }

    if (
      modalAbierto ||
      !opciones.puedeInteractuar()
    ) {
      return
    }

    // No interceptar atajos mientras se
    // introducen datos en campos de formulario.
    if (estaEscribiendo(evento.target)) {
      return
    }

    if (
      evento.key === 'F2' &&
      !evento.ctrlKey &&
      !evento.altKey &&
      !evento.metaKey
    ) {
      evento.preventDefault()
      opciones.buscarArticulo()
      return
    }

    if (
      evento.key === 'F4' &&
      !evento.ctrlKey &&
      !evento.altKey &&
      !evento.metaKey
    ) {
      evento.preventDefault()
      opciones.enfocarLector()
      return
    }

    if (
      evento.key === 'Enter' &&
      evento.ctrlKey &&
      !evento.altKey &&
      !evento.metaKey
    ) {
      evento.preventDefault()
      opciones.solicitarCobro()
    }
  }

  onMounted(() => {
    window.addEventListener(
      'keydown',
      manejarTecla
    )
  })

  onUnmounted(() => {
    window.removeEventListener(
      'keydown',
      manejarTecla
    )
  })
}
