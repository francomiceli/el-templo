import { ref, type Ref } from 'vue'
import { api } from 'src/boot/axios'
import { createLogger } from 'src/utils/logger'
import { extractError } from 'src/utils/extract-error'
import { useUserStore } from 'src/stores/useUserStore'
import type { Session } from '../types/session'

const log = createLogger('WeekData')

/**
 * Composable for fetching week session data from API
 *
 * Fetches all sessions for a week in a single API call.
 */

interface UseWeekDataReturn {
  sessions: Ref<Map<string, Session | null>>
  completedDates: Ref<string[]>
  /**
   * Días de la semana con asistencia presencial (subconjunto de `completedDates`). Un API que
   * todavía no manda el dato deja la lista vacía: Entrenar se comporta como sin asistencia.
   */
  presencialDates: Ref<string[]>
  loading: Ref<boolean>
  error: Ref<string | null>
  /** true cuando /sessions/weekly respondio al menos una vez (bien o mal); nunca vuelve a false */
  loaded: Ref<boolean>
  /** true despues de la primera respuesta 2xx: `completedDates` es un dato real, no el [] inicial */
  hasData: Ref<boolean>
  fetchWeekSessions: (dates: string[]) => Promise<void>
}

interface WeeklyResponse {
  sessions: Record<string, Session | null>
  completedDates?: string[]
  presencialDates?: string[]
  view?: 'templo' | 'program'
}

/**
 * Fetch session data for a week of dates
 *
 * API endpoint: GET /api/sessions/weekly?weekStart=YYYY-MM-DD[&level=...]
 *
 * Behavior:
 * - Single API call for all 7 days
 * - Sundays return null (rest days)
 * - Returns Map of date -> Session|null
 *
 * @example
 * const { sessions, loading, error, fetchWeekSessions } = useWeekData();
 * await fetchWeekSessions(['2026-01-20', '2026-01-21', ...]);
 */
export function useWeekData(): UseWeekDataReturn {
  const userStore = useUserStore()
  const sessions = ref(new Map<string, Session | null>())
  const completedDates = ref<string[]>([])
  const presencialDates = ref<string[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)
  const loaded = ref(false)
  const hasData = ref(false)
  // Semana de lo que hay hoy en `sessions` (null = nada cargado todavia).
  let sessionsWeekStart: string | null = null
  // Solo el ultimo pedido escribe: uno colgado al que se dejo de esperar (tope de
  // useTrainingWeek, CapacitorHttp ignora el timeout de axios) puede responder tarde
  // y no tiene que pisar la semana que se pidio despues.
  let latestFetch = 0

  /**
   * Fetch sessions for a week starting from the first date
   *
   * @param dates - Array of date strings in YYYY-MM-DD format (first should be Monday)
   */
  async function fetchWeekSessions(dates: string[]): Promise<void> {
    const fetchId = ++latestFetch
    const isLatest = (): boolean => fetchId === latestFetch
    loading.value = true
    error.value = null
    // Use the first date (Monday) as week start
    const weekStart = dates[0]
    // Fase 203: solo se vacia al cambiar de semana. Recargar la MISMA semana (pull-to-refresh,
    // cambio de nivel) conserva lo que habia hasta que llega la respuesta: vaciarlo hacia que
    // la card de hoy dijera por un instante que el dia no tenia sesion.
    if (weekStart !== sessionsWeekStart) {
      sessions.value.clear()
      sessionsWeekStart = null
    }

    try {
      const params: Record<string, string> = {}
      if (weekStart) params.weekStart = weekStart
      if (userStore.selectedLevel) params.level = userStore.selectedLevel

      // Fase 203 (D-09): NO se manda `view`. El server resuelve la vista por
      // defecto con la misma matriz (`resolveSessionView`: puntero activo ->
      // program, presencial -> templo, si no la primera inscripcion activa).
      // Mandarla desde el cliente obligaba a esperar suscripcion, programa e
      // inscripciones, y podia quedar con un valor viejo si la cadena del boot
      // no habia terminado.

      const response = await api.get<WeeklyResponse>('/sessions/weekly', {
        params,
      })
      if (!isLatest()) return

      // Build sessions map from response
      const newSessions = new Map<string, Session | null>()
      for (const [date, session] of Object.entries(response.data.sessions)) {
        newSessions.set(date, session)
      }

      sessions.value = newSessions
      sessionsWeekStart = weekStart ?? null
      completedDates.value = response.data.completedDates ?? []
      presencialDates.value = response.data.presencialDates ?? []
      hasData.value = true
    } catch (err: unknown) {
      if (!isLatest()) return
      error.value = extractError(err, 'Error cargando semana')
      log.error('Failed to fetch week sessions', {
        error: err instanceof Error ? err.message : String(err),
      })
    } finally {
      // Un pedido viejo no apaga el `loading` del que sigue en vuelo
      if (isLatest()) loading.value = false
      // Fail-open: un error tambien cuenta como "respondio" para no dejar el esqueleto eterno.
      loaded.value = true
    }
  }

  return {
    sessions,
    completedDates,
    presencialDates,
    loading,
    error,
    loaded,
    hasData,
    fetchWeekSessions,
  }
}
