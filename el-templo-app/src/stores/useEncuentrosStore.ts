import axios from 'axios'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from 'src/boot/axios'
import { createLogger } from 'src/utils/logger'
import type {
  AttendResult,
  EncuentroAttendeesView,
  LeaveResult,
  MemberEncuentro,
} from 'src/types/encuentros'

const log = createLogger('useEncuentrosStore')

/**
 * Código de negocio de un error de la API (`response.data.code`, p. ej. `ENCUENTRO_LLENO`), o `null`
 * si el error no es de axios, no hay respuesta o el cuerpo no trae un código de texto.
 */
export function errorCodeOf(err: unknown): string | null {
  if (!axios.isAxiosError(err)) return null
  const data: unknown = err.response?.data
  if (typeof data !== 'object' || data === null) return null
  const code = (data as { code?: unknown }).code
  return typeof code === 'string' ? code : null
}

/** Status HTTP de un error de axios, o `null`. La página lo usa para distinguir 404 de red/5xx. */
export function errorStatusOf(err: unknown): number | null {
  return axios.isAxiosError(err) ? (err.response?.status ?? null) : null
}

/**
 * Fase 219 (plan 09): encuentros del alumno.
 *
 * - `next` es el próximo encuentro que muestra la tarjeta de Mi Templo (`GET /members/encuentros/next`).
 *   Una falla de carga NO rompe Mi Templo: `next` queda en null, `lastLoadOk = false` y se loguea.
 * - `generation` se incrementa en cada `load()` y en `reset()`: una respuesta que llega tarde (otro
 *   `load()` más nuevo, o el logout a mitad de pedido) se descarta y nunca repuebla con datos del
 *   alumno anterior (T-219-38).
 * - `loadDetail` y `getAttendees` propagan el error: la página decide qué estado mostrar
 *   (`errorCodeOf` / `errorStatusOf`).
 * - `attend` y `leave` propagan el error y, si salen bien, refrescan la tarjeta cuando `next` es ese
 *   encuentro. Ese refresco es silencioso: si falla, la tarjeta se queda como estaba.
 * - `reset()` al desloguear (MainLayout): otro alumno del mismo teléfono no ve el encuentro ni el estado
 *   del anterior (T-219-37). `cleanup()` es un alias.
 */
export const useEncuentrosStore = defineStore('encuentros', () => {
  const next = ref<MemberEncuentro | null>(null)
  const loading = ref(false)
  const loaded = ref(false)
  const lastLoadOk = ref<boolean | null>(null)
  let generation = 0

  async function load(): Promise<void> {
    const mine = ++generation
    loading.value = true
    try {
      const { data } = await api.get<{ encuentro: MemberEncuentro | null }>(
        '/members/encuentros/next',
      )
      if (mine !== generation) return
      next.value = data?.encuentro ?? null
      lastLoadOk.value = true
    } catch (err: unknown) {
      if (mine !== generation) return
      next.value = null
      lastLoadOk.value = false
      log.warn('Failed to load next encuentro', {
        error: err instanceof Error ? err.message : String(err),
      })
    } finally {
      if (mine === generation) {
        loading.value = false
        loaded.value = true
      }
    }
  }

  /** Refresco silencioso tras anotarse o darse de baja: una falla no borra la tarjeta. */
  async function refreshNext(): Promise<void> {
    const mine = ++generation
    try {
      const { data } = await api.get<{ encuentro: MemberEncuentro | null }>(
        '/members/encuentros/next',
      )
      if (mine !== generation) return
      next.value = data?.encuentro ?? null
      lastLoadOk.value = true
    } catch (err: unknown) {
      log.warn('Failed to refresh next encuentro', {
        error: err instanceof Error ? err.message : String(err),
      })
    } finally {
      // Si este refresco dejó viejo a un `load()` en vuelo, ese `load()` ya no baja la bandera.
      if (mine === generation) {
        loading.value = false
        loaded.value = true
      }
    }
  }

  async function loadDetail(id: number): Promise<MemberEncuentro> {
    const { data } = await api.get<MemberEncuentro>(`/members/encuentros/${id}`)
    return data
  }

  async function getAttendees(id: number): Promise<EncuentroAttendeesView> {
    const { data } = await api.get<EncuentroAttendeesView>(`/members/encuentros/${id}/attendees`)
    return data
  }

  /** "Asisto" (o la lista de espera con `waitlist: true`). El servidor exige un body objeto. */
  async function attend(id: number, opts: { waitlist?: boolean } = {}): Promise<AttendResult> {
    const body = opts.waitlist === true ? { waitlist: true } : {}
    const { data } = await api.post<AttendResult>(`/members/encuentros/${id}/attend`, body)
    if (next.value?.id === id) await refreshNext()
    return data
  }

  /** Darse de baja de "Asisto" o salir de la lista de espera. */
  async function leave(id: number): Promise<LeaveResult> {
    const { data } = await api.delete<LeaveResult>(`/members/encuentros/${id}/attend`)
    if (next.value?.id === id) await refreshNext()
    return data
  }

  /** Vuelve todo al estado inicial y descarta cualquier respuesta en vuelo. */
  function reset(): void {
    generation++
    next.value = null
    loading.value = false
    loaded.value = false
    lastLoadOk.value = null
  }

  /** Alias de `reset()` (convención de los composables de la app). */
  function cleanup(): void {
    reset()
  }

  return {
    next,
    loading,
    loaded,
    lastLoadOk,
    load,
    loadDetail,
    getAttendees,
    attend,
    leave,
    reset,
    cleanup,
  }
})
