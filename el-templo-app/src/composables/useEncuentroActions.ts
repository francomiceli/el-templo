import { ref } from 'vue'
import { useQuasar } from 'quasar'
import { useRouter } from 'vue-router'
import {
  ENCUENTROS_COPY,
  attendSuccess,
  leaveConfirm,
  leaveSuccess,
} from 'src/constants/encuentros-copy'
import { errorCodeOf, useEncuentrosStore } from 'src/stores/useEncuentrosStore'
import { useUserStore } from 'src/stores/useUserStore'
import { confirmDialog } from 'src/utils/confirm-dialog'
import { errorMessageForCode } from 'src/utils/encuentro-view'
import { createLogger } from 'src/utils/logger'
import type { MemberEncuentro } from 'src/types/encuentros'

const log = createLogger('useEncuentroActions')

/** `lleno`: el servidor respondió ENCUENTRO_LLENO (el cupo se llenó justo antes del toque). */
export type AttendOutcome = 'ok' | 'lleno' | 'error'
/** `cancelled`: la persona cerró la confirmación sin darse de baja. */
export type LeaveOutcome = 'ok' | 'cancelled' | 'error'

/**
 * Fase 219 (plan 10): acciones de un encuentro que comparten la tarjeta de Mi Templo, la página y la
 * hoja: anotarse, darse de baja (con confirmación) e ir a Reservas.
 *
 * - Nada es optimista: el botón queda en `:loading` (`busyId`) hasta que responde el servidor.
 * - Los avisos son de Quasar (`$q.notify`); los errores salen con el texto del código de la API.
 * - Convención de la app: sin hooks de desmontaje acá adentro. Quien lo usa llama `cleanup()` al desmontarse.
 */
export function useEncuentroActions() {
  const $q = useQuasar()
  const router = useRouter()
  const store = useEncuentrosStore()
  const userStore = useUserStore()

  /** Id del encuentro con una acción en curso (para el `:loading` del botón). */
  const busyId = ref<number | null>(null)

  async function attend(e: MemberEncuentro, waitlist: boolean): Promise<AttendOutcome> {
    // Doble toque mientras corre un pedido: se ignora (el botón ya está en `:loading`).
    if (busyId.value !== null) return 'error'
    busyId.value = e.id
    try {
      const result = await store.attend(e.id, { waitlist })
      if (result.state === 'espera') {
        $q.notify({ type: 'info', message: ENCUENTROS_COPY.waitlisted })
      } else {
        $q.notify({ type: 'positive', message: attendSuccess(e.title, result.auraAwarded) })
      }
      return 'ok'
    } catch (err: unknown) {
      const code = errorCodeOf(err)
      if (code === 'ENCUENTRO_LLENO') {
        $q.notify({ type: 'info', message: errorMessageForCode(code, 'attend') })
        // Recarga el próximo encuentro: la tarjeta pasa sola a "Lista de espera".
        await store.load()
        return 'lleno'
      }
      log.warn('attend failed', {
        encuentroId: e.id,
        code,
        error: err instanceof Error ? err.message : String(err),
      })
      $q.notify({ type: 'negative', message: errorMessageForCode(code, 'attend') })
      return 'error'
    } finally {
      busyId.value = null
    }
  }

  function askLeaveConfirmation(e: MemberEncuentro): Promise<boolean> {
    const copy =
      e.viewer.state === 'espera'
        ? ENCUENTROS_COPY.leaveWaitlistConfirm
        : leaveConfirm(e.viewer.auraEarned)
    return new Promise<boolean>((resolve) => {
      confirmDialog($q, {
        title: copy.title,
        message: copy.message,
        okLabel: copy.ok,
        cancelLabel: copy.cancel,
        destructive: true,
        persistent: true,
      })
        .onOk(() => resolve(true))
        .onCancel(() => resolve(false))
        .onDismiss(() => resolve(false))
    })
  }

  async function leave(e: MemberEncuentro): Promise<LeaveOutcome> {
    if (busyId.value !== null) return 'error'
    const confirmed = await askLeaveConfirmation(e)
    if (!confirmed) return 'cancelled'
    const wasWaiting = e.viewer.state === 'espera'
    busyId.value = e.id
    try {
      const result = await store.leave(e.id)
      // Sketch 047: la baja no lleva animación, pero el total del perfil (el del contador de Mi Templo) no
      // se vuelve a pedir solo: se pide de nuevo para que al volver quede bien. Best-effort y sin esperar.
      if (result.auraRemoved > 0) void userStore.refreshProfile()
      $q.notify({
        type: 'info',
        message: wasWaiting ? ENCUENTROS_COPY.leftWaitlist : leaveSuccess(result.auraRemoved),
      })
      return 'ok'
    } catch (err: unknown) {
      const code = errorCodeOf(err)
      log.warn('leave failed', {
        encuentroId: e.id,
        code,
        error: err instanceof Error ? err.message : String(err),
      })
      $q.notify({ type: 'negative', message: errorMessageForCode(code, 'leave') })
      return 'error'
    } finally {
      busyId.value = null
    }
  }

  /** Reservable: lleva a Reservas con la fecha, el horario y la sede ya ubicados (`?fecha=&horario=&sede=`). */
  function goToReservas(e: MemberEncuentro): void {
    const query: Record<string, string> = { fecha: e.date }
    if (e.scheduleId !== null) query.horario = String(e.scheduleId)
    if (e.place.branchId !== null) query.sede = String(e.place.branchId)
    void router.push({ name: 'reservas', query })
  }

  function openEncuentro(id: number): void {
    void router.push({ name: 'encuentro', params: { id: String(id) } })
  }

  function cleanup(): void {
    busyId.value = null
  }

  return { busyId, attend, leave, goToReservas, openEncuentro, cleanup }
}
