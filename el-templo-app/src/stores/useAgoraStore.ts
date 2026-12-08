import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from 'src/boot/axios'
import { errorStatusOf } from 'src/stores/useEncuentrosStore'
import { createLogger } from 'src/utils/logger'
import { olimpoClosedKey, olimpoComboKey } from 'src/utils/olimpo-view'
import type {
  OlimpoAccess,
  OlimpoBoardEntry,
  OlimpoBreakdown,
  OlimpoPeriod,
  OlimpoPeriodKey,
  OlimpoResponse,
  OlimpoScope,
  OlimpoSelection,
  OlimpoTable,
  PastEncuentro,
  PastEncuentrosResponse,
  UnseenCountResponse,
  UpcomingEncuentroItem,
  UpcomingEncuentrosResponse,
} from 'src/types/agora'
import type { MemberEncuentro } from 'src/types/encuentros'

const log = createLogger('useAgoraStore')

/** Las cargas no lanzan: `stale` = la respuesta llegó después de un reset y se descartó. */
export type AgoraLoadResult = 'ok' | 'error' | 'stale'

export type AgoraListStatus = 'idle' | 'loading' | 'ok' | 'error'

/** Lo que no cambia entre una tabla y otra del Olimpo: quién lo ve, qué tablas hay y qué sedes. */
export interface OlimpoMeta {
  access: OlimpoAccess
  tables: OlimpoTable[]
  scopes: OlimpoScope[]
}

/**
 * Resultado de pedir el desglose de una fila. `gone` = esa persona ya no figura en esa tabla (404): no tiene sentido
 * reintentar. `stale` = el Olimpo se vació mientras tanto (logout, otra entrada a Ágora).
 */
export type OlimpoBreakdownResult =
  | { status: 'ok'; data: OlimpoBreakdown }
  | { status: 'gone' | 'error' | 'stale' }

interface OlimpoParams {
  tabla?: string
  sede?: string
  periodo?: OlimpoPeriodKey
}

function messageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err)
}

/**
 * Fase 221 (plan 14): lo que muestra Ágora. Guarda lo que manda el servidor tal cual: no calcula puestos, no
 * ordena, no sabe qué tablas hay ni qué período usa cada una.
 *
 * - Encuentros: `upcoming` (con su marca de nueva), `past` y `unseenCount` (el punto del botón Ágora). Una
 *   falla de carga no lanza: devuelve `'error'`; con datos ya cargados los conserva y el estado sigue en
 *   `'ok'` (la fila no se cambia por un cartel de error si ya tiene tarjetas).
 * - `generation` sube en `reset()`: una respuesta que llega después (el logout a mitad de pedido) se descarta y
 *   nunca repuebla con datos del alumno anterior (T-221-55). El `finally` que limpia el pedido en vuelo compara
 *   la identidad de la promesa. El Olimpo tiene su propio contador (`olimpoGeneration`): `resetOlimpo()` lo
 *   sube sin descartar una carga de encuentros en vuelo.
 * - DP-24: tras una acción sobre una tarjeta, `refreshEncuentro(id)` vuelve a pedir ESA tarjeta y la reemplaza
 *   en su lugar, conservando su `isNew`. La fila no se reordena. Un 404 la saca.
 * - DP-28 / D-29: el Olimpo guarda cada combinación de tabla, sede y período ya pedida (`boards`, por
 *   `olimpoComboKey`) y la devuelve sin volver a pedirla; una que falló se vuelve a pedir. Las fechas de los
 *   períodos van aparte, por tabla (`olimpoPeriods`), porque cambian con la tabla elegida. Cada respuesta se
 *   guarda bajo su clave aunque llegue desordenada; `selection` es siempre la del último pedido.
 * - Sketch 051: `loadClosedBoard()` pide la lista CERRADA (`periodo=pasada`) de la tabla y la sede elegidas para la
 *   pieza quieta "Así terminó la semana pasada". La guarda en `boards` pero NO toca `selection` ni el número de
 *   pedido del Olimpo, y un error suyo no pone en error la lista de ahora.
 * - Desglose (2026-12-08): `loadOlimpoBreakdown(sel, ref)` pide de dónde salió el Aura de una fila. No guarda nada
 *   (cada toque vuelve a pedir: es el número de ahora) y no lanza: devuelve el resultado ya clasificado.
 * - Propuesta 23: `resetOlimpo()` vacía la selección y las tablas guardadas sin tocar los encuentros: el panel
 *   lo llama al montarse, así Ágora no recuerda lo elegido en la visita anterior.
 * - El store no decide cuándo marcar visto ni mira el consentimiento: eso lo hace la página (plan 19).
 */
export const useAgoraStore = defineStore('agora', () => {
  // ── Encuentros ────────────────────────────────────────────────────────────
  const upcoming = ref<UpcomingEncuentroItem[]>([])
  const upcomingStatus = ref<AgoraListStatus>('idle')
  const past = ref<PastEncuentro[]>([])
  const unseenCount = ref(0)

  // ── Olimpo ────────────────────────────────────────────────────────────────
  const olimpoMeta = ref<OlimpoMeta | null>(null)
  /** Estado de la primera carga del Olimpo (la que trae tablas y sedes); con tablas ya cargadas, `'ok'`. */
  const olimpoStatus = ref<AgoraListStatus>('idle')
  /** Fechas de los períodos de cada tabla, por clave de tabla. `undefined` hasta que esa tabla llega. */
  const olimpoPeriods = ref<Record<string, OlimpoPeriod[]>>({})
  const selection = ref<OlimpoSelection | null>(null)
  const boards = ref<Record<string, OlimpoBoardEntry>>({})

  let generation = 0
  let olimpoGeneration = 0
  /** Número del último `loadOlimpo()`: solo ese decide la `selection` cuando llega su respuesta. */
  let olimpoRequestSeq = 0
  /** Sube con cada lectura o marca del conteo: una respuesta vieja no pisa a la nueva. */
  let unseenSeq = 0
  let upcomingFlight: Promise<AgoraLoadResult> | null = null
  let pastFlight: Promise<AgoraLoadResult> | null = null
  const olimpoFlights = new Map<string, Promise<AgoraLoadResult>>()
  const closedFlights = new Map<string, Promise<AgoraLoadResult>>()

  // ── Próximos ──────────────────────────────────────────────────────────────

  async function runUpcoming(mine: number): Promise<AgoraLoadResult> {
    const seq = unseenSeq
    try {
      const { data } = await api.get<UpcomingEncuentrosResponse>('/members/encuentros/upcoming')
      if (mine !== generation) return 'stale'
      upcoming.value = data?.items ?? []
      // Un conteo que se leyó o se marcó mientras tanto es más nuevo que el de esta respuesta.
      if (seq === unseenSeq) unseenCount.value = data?.unseenCount ?? 0
      upcomingStatus.value = 'ok'
      return 'ok'
    } catch (err: unknown) {
      if (mine !== generation) return 'stale'
      if (upcomingStatus.value !== 'ok') upcomingStatus.value = 'error'
      log.warn('Failed to load upcoming encuentros', { error: messageOf(err) })
      return 'error'
    }
  }

  function loadUpcoming(): Promise<AgoraLoadResult> {
    if (upcomingFlight) return upcomingFlight
    // Con tarjetas ya cargadas el estado queda en 'ok' durante el refresco: la fila no vuelve al esqueleto.
    if (upcomingStatus.value !== 'ok') upcomingStatus.value = 'loading'
    const request = runUpcoming(generation)
    upcomingFlight = request
    void request.finally(() => {
      if (upcomingFlight === request) upcomingFlight = null
    })
    return request
  }

  // ── Pasados ───────────────────────────────────────────────────────────────

  async function runPast(mine: number): Promise<AgoraLoadResult> {
    try {
      const { data } = await api.get<PastEncuentrosResponse>('/members/encuentros/past')
      if (mine !== generation) return 'stale'
      past.value = data?.items ?? []
      return 'ok'
    } catch (err: unknown) {
      if (mine !== generation) return 'stale'
      past.value = []
      log.warn('Failed to load past encuentros', { error: messageOf(err) })
      return 'error'
    }
  }

  function loadPast(): Promise<AgoraLoadResult> {
    if (pastFlight) return pastFlight
    const request = runPast(generation)
    pastFlight = request
    void request.finally(() => {
      if (pastFlight === request) pastFlight = null
    })
    return request
  }

  // ── Una tarjeta ───────────────────────────────────────────────────────────

  function indexOfEncuentro(id: number): number {
    return upcoming.value.findIndex((item) => item.encuentro.id === id)
  }

  /** DP-24: vuelve a pedir ESA tarjeta y la reemplaza en su lugar. Un 404 la saca; otro error la deja como estaba. */
  async function refreshEncuentro(id: number): Promise<AgoraLoadResult> {
    if (indexOfEncuentro(id) === -1) return 'ok'
    const mine = generation
    try {
      const { data } = await api.get<MemberEncuentro>(`/members/encuentros/${id}`)
      if (mine !== generation) return 'stale'
      const index = indexOfEncuentro(id)
      const previous = upcoming.value[index]
      if (previous) upcoming.value.splice(index, 1, { encuentro: data, isNew: previous.isNew })
      return 'ok'
    } catch (err: unknown) {
      if (mine !== generation) return 'stale'
      if (errorStatusOf(err) === 404) {
        const index = indexOfEncuentro(id)
        if (index !== -1) upcoming.value.splice(index, 1)
        return 'ok'
      }
      log.warn('Failed to refresh encuentro', { id, error: messageOf(err) })
      return 'error'
    }
  }

  // ── El punto del botón ────────────────────────────────────────────────────

  /** Si falla conserva el número anterior ("una falla es 'no sé', nunca 'no'"). */
  async function refreshUnseenCount(): Promise<AgoraLoadResult> {
    const mine = generation
    const seq = ++unseenSeq
    try {
      const { data } = await api.get<UnseenCountResponse>('/members/encuentros/unseen-count')
      if (mine !== generation) return 'stale'
      if (seq === unseenSeq) unseenCount.value = data?.count ?? 0
      return 'ok'
    } catch (err: unknown) {
      if (mine !== generation) return 'stale'
      log.warn('Failed to load unseen encuentros count', { error: messageOf(err) })
      return 'error'
    }
  }

  /** `POST /seen`. Si sale bien el conteo pasa a 0 y los `isNew` de las tarjetas NO cambian. */
  async function markSeen(): Promise<AgoraLoadResult> {
    const mine = generation
    try {
      await api.post('/members/encuentros/seen')
      if (mine !== generation) return 'stale'
      unseenSeq++
      unseenCount.value = 0
      return 'ok'
    } catch (err: unknown) {
      if (mine !== generation) return 'stale'
      log.warn('Failed to mark Agora as seen', { error: messageOf(err) })
      return 'error'
    }
  }

  // ── Olimpo ────────────────────────────────────────────────────────────────

  function removeBoard(key: string): void {
    const rest = { ...boards.value }
    delete rest[key]
    boards.value = rest
  }

  async function runOlimpo(
    mine: number,
    seq: number,
    params: OlimpoParams,
    requestedKey: string | null,
  ): Promise<AgoraLoadResult> {
    try {
      const { data } = await api.get<OlimpoResponse>('/members/aura/olimpo', { params })
      if (mine !== olimpoGeneration) return 'stale'
      olimpoMeta.value = { access: data.access, tables: data.tables, scopes: data.scopes }
      olimpoStatus.value = 'ok'
      const isLatest = seq === olimpoRequestSeq
      if (!data.access.canSee || !data.selected || !data.board) {
        // Sin acceso no se guarda ninguna tabla: solo el motivo.
        if (requestedKey) removeBoard(requestedKey)
        if (isLatest) selection.value = null
        return 'ok'
      }
      const key = olimpoComboKey(data.selected)
      boards.value = {
        ...boards.value,
        [key]: { status: 'ok', data: data.board },
      }
      // Si el servidor eligió otra combinación que la pedida, la entrada pedida ya no tiene qué esperar.
      if (requestedKey && requestedKey !== key) removeBoard(requestedKey)
      olimpoPeriods.value = { ...olimpoPeriods.value, [data.selected.table]: data.periods }
      if (isLatest) selection.value = data.selected
      return 'ok'
    } catch (err: unknown) {
      if (mine !== olimpoGeneration) return 'stale'
      if (requestedKey) {
        boards.value = { ...boards.value, [requestedKey]: { status: 'error', data: null } }
      }
      if (olimpoMeta.value === null) olimpoStatus.value = 'error'
      log.warn('Failed to load olimpo', { error: messageOf(err) })
      return 'error'
    }
  }

  /**
   * Pide una combinación del Olimpo. Lo que no se pasa sale de la selección actual; sin selección previa se
   * manda solo lo recibido y el servidor elige el resto. Con la combinación completa y ya cargada no hay pedido.
   */
  function loadOlimpo(partial: Partial<OlimpoSelection> = {}): Promise<AgoraLoadResult> {
    const current = selection.value
    const table = partial.table ?? current?.table
    const scope = partial.scope ?? current?.scope
    const period = partial.period ?? current?.period
    const params: OlimpoParams = {}
    if (table !== undefined) params.tabla = table
    if (scope !== undefined) params.sede = scope
    if (period !== undefined) params.periodo = period

    const seq = ++olimpoRequestSeq
    const known: OlimpoSelection | null =
      table !== undefined && scope !== undefined && period !== undefined
        ? { table, scope, period }
        : null
    const requestedKey = known ? olimpoComboKey(known) : null
    if (known) selection.value = known // los controles marcan lo elegido mientras carga

    const flightKey = requestedKey ?? `?${JSON.stringify(params)}`
    if (requestedKey) {
      const cached = boards.value[requestedKey]
      if (cached?.status === 'ok') return Promise.resolve('ok')
      const flying = olimpoFlights.get(flightKey)
      if (flying) return flying
      boards.value = { ...boards.value, [requestedKey]: { status: 'loading', data: null } }
    } else {
      const flying = olimpoFlights.get(flightKey)
      if (flying) return flying
    }
    if (olimpoMeta.value === null) olimpoStatus.value = 'loading'

    const request = runOlimpo(olimpoGeneration, seq, params, requestedKey)
    olimpoFlights.set(flightKey, request)
    void request.finally(() => {
      if (olimpoFlights.get(flightKey) === request) olimpoFlights.delete(flightKey)
    })
    return request
  }

  async function runClosed(
    mine: number,
    key: string,
    params: OlimpoParams,
  ): Promise<AgoraLoadResult> {
    try {
      const { data } = await api.get<OlimpoResponse>('/members/aura/olimpo', { params })
      if (mine !== olimpoGeneration) return 'stale'
      // Sin acceso o sin lista no hay pieza: la entrada queda como error y la pantalla no la dibuja.
      if (!data.access.canSee || !data.board) {
        boards.value = { ...boards.value, [key]: { status: 'error', data: null } }
        return 'ok'
      }
      boards.value = { ...boards.value, [key]: { status: 'ok', data: data.board } }
      return 'ok'
    } catch (err: unknown) {
      if (mine !== olimpoGeneration) return 'stale'
      boards.value = { ...boards.value, [key]: { status: 'error', data: null } }
      log.warn('Failed to load closed olimpo board', { error: messageOf(err) })
      return 'error'
    }
  }

  /**
   * Sketch 051: la lista del período PASADO de la tabla y la sede elegidas, para la pieza quieta. Es un pedido
   * aparte que no cambia la selección. Sin selección no hay nada que pedir; una ya cargada o en vuelo no se vuelve
   * a pedir; una que falló sí.
   */
  function loadClosedBoard(): Promise<AgoraLoadResult> {
    const current = selection.value
    if (!current) return Promise.resolve('ok')
    const key = olimpoClosedKey(current)
    if (boards.value[key]?.status === 'ok') return Promise.resolve('ok')
    const flying = closedFlights.get(key)
    if (flying) return flying
    boards.value = { ...boards.value, [key]: { status: 'loading', data: null } }
    const request = runClosed(olimpoGeneration, key, {
      tabla: current.table,
      sede: current.scope,
      periodo: 'pasada',
    })
    closedFlights.set(key, request)
    void request.finally(() => {
      if (closedFlights.get(key) === request) closedFlights.delete(key)
    })
    return request
  }

  /**
   * El desglose del Aura de una fila: `ref` es la clave opaca que vino en esa fila y `sel` la tabla, la sede y el
   * período de la lista donde se la tocó (el servidor exige los tres: la clave solo vale ahí).
   */
  async function loadOlimpoBreakdown(
    sel: OlimpoSelection,
    ref: string,
  ): Promise<OlimpoBreakdownResult> {
    const mine = olimpoGeneration
    try {
      const { data } = await api.get<OlimpoBreakdown>('/members/aura/olimpo/desglose', {
        params: { tabla: sel.table, sede: sel.scope, periodo: sel.period, ref },
      })
      if (mine !== olimpoGeneration) return { status: 'stale' }
      return { status: 'ok', data: { total: data?.total ?? 0, lines: data?.lines ?? [] } }
    } catch (err: unknown) {
      if (mine !== olimpoGeneration) return { status: 'stale' }
      if (errorStatusOf(err) === 404) return { status: 'gone' }
      log.warn('Failed to load olimpo breakdown', { error: messageOf(err) })
      return { status: 'error' }
    }
  }

  /** Propuesta 23 / DP-28: vacía lo del Olimpo (selección, tablas, fechas) sin tocar los encuentros. */
  function resetOlimpo(): void {
    olimpoGeneration++
    olimpoFlights.clear()
    closedFlights.clear()
    olimpoMeta.value = null
    olimpoStatus.value = 'idle'
    olimpoPeriods.value = {}
    selection.value = null
    boards.value = {}
  }

  /** Vacía todo y descarta lo que esté en vuelo (el logout: otro alumno del mismo teléfono no ve nada). */
  function reset(): void {
    generation++
    upcomingFlight = null
    pastFlight = null
    unseenSeq++
    upcoming.value = []
    upcomingStatus.value = 'idle'
    past.value = []
    unseenCount.value = 0
    resetOlimpo()
  }

  /** Alias de `reset()` (convención de los composables de la app). */
  function cleanup(): void {
    reset()
  }

  return {
    upcoming,
    upcomingStatus,
    past,
    unseenCount,
    olimpoMeta,
    olimpoStatus,
    olimpoPeriods,
    selection,
    boards,
    loadUpcoming,
    loadPast,
    refreshEncuentro,
    refreshUnseenCount,
    markSeen,
    loadOlimpo,
    loadClosedBoard,
    loadOlimpoBreakdown,
    resetOlimpo,
    reset,
    cleanup,
  }
})
