import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { PendingPiece } from 'src/modules/share/piece-spec'
import { clearResumePoint } from 'src/modules/share/share-resume'
import type { PieceKey } from 'src/modules/share/types'

// Fase 223 (plan 11): solo recuerda "qué pieza se va a compartir". Cualquier parte de la app llama
// a `open(pieza)` y la pantalla de compartir la toma de `pending`. La imagen elegida por el
// alumno no pasa por acá (D-13): vive en `useSharePhoto`, en memoria de la pantalla. El `reset()`
// se cablea en el logout en el plan 14, que es el que toca `MainLayout.vue`.
export const useSharePieceStore = defineStore('sharePiece', () => {
  const pending = ref<PendingPiece | null>(null)
  // Fase 227 (D-08): qué piezas se compartieron en esta apertura (`kind:ref`), para que la tanda de
  // avisos muestre «ya compartido» al volver. `clear()` NO las borra (la pantalla de compartir
  // limpia `pending` al salir y justo ahí la tanda las necesita); `reset()` sí (T-227-30).
  const sharedKeys = ref<string[]>([])
  // El teléfono cerró la app con la cámara abierta y esta apertura arrancó volviendo a Compartir
  // (`boot/share-resume`). Vale para toda la apertura: el layout no muestra avisos encima.
  const resumed = ref(false)

  function keyOf(key: PieceKey): string {
    return `${key.kind}:${key.ref}`
  }

  /** Deja la pieza lista para que la pantalla de compartir la tome. */
  function open(piece: PendingPiece): void {
    pending.value = piece
  }

  /** Al arrancar: la pieza que estaba abierta cuando el teléfono cerró la app. */
  function resume(piece: PendingPiece): void {
    pending.value = piece
    resumed.value = true
  }

  /** La pantalla ya la tomó (o se cerró): ya no hay pieza pendiente. */
  function clear(): void {
    pending.value = null
  }

  /** Anota que esta pieza se compartió (sin repetidos). */
  function markShared(key: PieceKey): void {
    const id = keyOf(key)
    if (!sharedKeys.value.includes(id)) sharedKeys.value.push(id)
  }

  function wasShared(key: PieceKey): boolean {
    return sharedKeys.value.includes(keyOf(key))
  }

  /** Al desloguear: nada de la sesión anterior queda. */
  function reset(): void {
    pending.value = null
    sharedKeys.value = []
    resumed.value = false
    // Lo anotado en el teléfono para volver a Compartir tampoco pasa al próximo alumno.
    void clearResumePoint()
  }

  return { pending, sharedKeys, resumed, open, resume, clear, markShared, wasShared, reset }
})
