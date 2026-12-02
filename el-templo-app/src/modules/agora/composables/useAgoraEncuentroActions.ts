import { computed, ref } from 'vue'
import { useEncuentroActions } from 'src/composables/useEncuentroActions'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import type { MemberEncuentro } from 'src/types/encuentros'

/**
 * Las acciones de un encuentro dentro de Ágora (anotarse, ir a Reservas, abrirlo), con la UNA instancia de
 * `useEncuentroActions` que tiene cada pantalla (la portada y la lista de encuentros). Fase 221 DP-24: si el
 * servidor respondió se vuelve a pedir ESA tarjeta y cambia en su lugar: la lista no se recarga ni se reordena.
 * Sketch 047: el pedido ya respondió pero la tarjeta todavía no se refrescó: la tarjeta se ve "ocupada"
 * (`refreshingId`) hasta entonces; si no, el botón creería que el pedido falló (terminó sin "vas") y devolvería
 * la ficha.
 *
 * Convención de la app: sin hooks de desmontaje acá adentro. Quien lo usa llama `cleanup()` al desmontarse.
 */
export function useAgoraEncuentroActions() {
  const store = useAgoraStore()
  const actions = useEncuentroActions()
  const refreshingId = ref<number | null>(null)
  const busyId = computed(() => actions.busyId.value ?? refreshingId.value)

  /** "Asisto" o "Lista de espera" desde una tarjeta. Con un error no cambió nada y no hay nada que refrescar. */
  async function onAttend(e: MemberEncuentro, waitlist: boolean): Promise<void> {
    refreshingId.value = e.id
    try {
      const outcome = await actions.attend(e, waitlist)
      if (outcome === 'ok' || outcome === 'lleno') await store.refreshEncuentro(e.id)
    } finally {
      if (refreshingId.value === e.id) refreshingId.value = null
    }
  }

  function onReserve(e: MemberEncuentro): void {
    actions.goToReservas(e)
  }

  function onOpen(id: number): void {
    actions.openEncuentro(id)
  }

  function cleanup(): void {
    actions.cleanup()
  }

  return { busyId, onAttend, onReserve, onOpen, cleanup }
}
