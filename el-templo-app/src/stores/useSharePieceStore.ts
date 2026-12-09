import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { PendingPiece } from 'src/modules/share/piece-spec'

// Fase 223 (plan 11): solo recuerda "qué pieza se va a compartir". Cualquier parte de la app llama
// a `open(pieza)` y la pantalla de compartir la toma de `pending`. La imagen elegida por el
// alumno no pasa por acá (D-13): vive en `useSharePhoto`, en memoria de la pantalla. El `reset()`
// se cablea en el logout en el plan 14, que es el que toca `MainLayout.vue`.
export const useSharePieceStore = defineStore('sharePiece', () => {
  const pending = ref<PendingPiece | null>(null)

  /** Deja la pieza lista para que la pantalla de compartir la tome. */
  function open(piece: PendingPiece): void {
    pending.value = piece
  }

  /** La pantalla ya la tomó (o se cerró): ya no hay pieza pendiente. */
  function clear(): void {
    pending.value = null
  }

  /** Al desloguear: nada de la sesión anterior queda. */
  function reset(): void {
    pending.value = null
  }

  return { pending, open, clear, reset }
})
