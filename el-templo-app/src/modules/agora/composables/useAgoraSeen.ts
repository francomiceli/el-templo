import { ref, watch } from 'vue'
import { useAgoraStore } from 'src/stores/useAgoraStore'
import { useCommunityConsentStore } from 'src/stores/useCommunityConsentStore'
import { shouldMarkAgoraSeen } from 'src/utils/agora-view'

/**
 * El punto del botón Ágora se apaga una vez por entrada (221 UI-SPEC Pantalla 5, DP-23): con la lista de
 * próximos bien cargada y sin un pop-up de consentimiento encima. Si la carga falla no se marca nada.
 * `markSeen` no toca `upcoming`: los "Nuevo" de las tarjetas siguen a la vista mientras el alumno está acá.
 *
 * `listFresh`: el store conserva la lista de la visita anterior (`upcomingStatus` ya vale 'ok' al montar); sin esta
 * marca el "visto" saldría antes de que el servidor responda esta carga y le quitaría los "Nuevo" (el servidor
 * los calcula con la hora del último "visto").
 *
 * `requireUnseen`: para la pantalla que se abre desde la portada (la lista de encuentros), que no repite un
 * "visto" que ya se mandó: solo marca si todavía quedan encuentros sin ver.
 *
 * Se llama dentro de `setup()`: el `watch` se detiene solo con la pantalla. Convención de la app: sin hooks de
 * desmontaje acá adentro.
 */
export function useAgoraSeen(options: { requireUnseen?: boolean } = {}) {
  const store = useAgoraStore()
  const consentStore = useCommunityConsentStore()
  const marked = ref(false)
  const listFresh = ref(false)

  /**
   * Pide la lista de próximos y habilita el "visto" cuando llegó. Con `reuse` y una lista ya cargada en esta
   * sesión no vuelve a pedirla (volver a pedirla le quitaría los "Nuevo" que la portada mostró).
   */
  function loadList(reuse = false): void {
    if (reuse && store.upcomingStatus === 'ok') {
      listFresh.value = true
      return
    }
    void store.loadUpcoming().then((result) => {
      if (result === 'ok') listFresh.value = true
    })
  }

  watch(
    [() => store.upcomingStatus, () => consentStore.gate, listFresh, () => store.unseenCount],
    ([upcomingStatus, gate, fresh, unseenCount]) => {
      if (options.requireUnseen && unseenCount === 0) return
      if (
        shouldMarkAgoraSeen({
          upcomingStatus: fresh ? upcomingStatus : 'loading',
          gate,
          marked: marked.value,
        })
      ) {
        marked.value = true
        void store.markSeen()
      }
    },
    { immediate: true },
  )

  return { loadList }
}
