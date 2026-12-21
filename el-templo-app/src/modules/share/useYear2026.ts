import { computed, ref } from 'vue'
import { createLogger } from 'src/utils/logger'
import { shareMessageLead } from 'src/utils/invitation-view'
import { composeYearCard } from './compose-year-card'
import { sendPresented } from './present-piece'
import { fetchShareContext } from './share-api'
import { shareText } from './share-copy'
import { runShare } from './share-flow'
import type { RunShareResult } from './share-flow'
import type { PieceInvite, PieceKey, ShareContext } from './types'
import { fetchYearSummary } from './year-api'
import { YEAR_SCREEN_COPY, welcomeCardSpec, yearCardSpecs } from './year-copy'
import { YEAR_CARD_AURA, YEAR_CARD_N, YEAR_ENTRY_REF } from './year-types'
import type { YearCardSpec } from './year-types'

// Fase 225 (plan 09, D-03, D-13, D-15, D-25): el estado de la pantalla /mi-2026 sin tocar el DOM.
// Pide el resumen, arma los pasos (presentación, tarjetas, cierre; o solo la bienvenida), pide el
// contexto de cada tarjeta, compone la imagen de la actual y de la siguiente, y comparte con el
// gesto de la 223 (`runShare`), que es quien le dice al servidor que acredite el Aura.
//
// Memoria (T-225-21): una tarjeta compuesta es un JPEG de 1080x1920. Se compone de a una por vez,
// solo la actual y la siguiente, y la URL de objeto de la que sale de la ventana se revoca. Todas
// se revocan en `cleanup()`, que la página llama al salir (el composable no se engancha al ciclo de vida).

const log = createLogger('useYear2026')

export type YearScreenPhase = 'loading' | 'ready' | 'error' | 'hidden'

export type YearStep =
  | { kind: 'presentation' }
  | { kind: 'card'; index: number }
  | { kind: 'closing' }
  | { kind: 'welcome' }

/** `pending`: sin imagen todavía (o ya soltada); `error`: no se pudo armar, se puede reintentar. */
export type YearCardStatus = 'pending' | 'composing' | 'ready' | 'error'

export interface YearCardView {
  spec: YearCardSpec
  /** `null` si el pedido falló (la tarjeta queda en `error` hasta reintentar). */
  context: ShareContext | null
  status: YearCardStatus
  /** URL de objeto de la imagen compuesta; `null` si no está en la ventana. */
  url: string | null
  /** El servidor acreditó el Aura de esta tarjeta en esta visita. */
  awarded: boolean
}

export interface UseYear2026Options {
  /** Paso inicial: 0 = presentación, 1 = primera tarjeta. */
  startAt?: number
  /** Nombre de pila para la frase que acompaña a la imagen (nunca va dibujado en la imagen). */
  firstName?: () => string | null
}

export interface YearShareResult extends RunShareResult {
  /** La frase completa con el link adentro, la misma que se mandó al menú del teléfono. */
  text: string
}

export function useYear2026(options: UseYear2026Options = {}) {
  const phase = ref<YearScreenPhase>('loading')
  const cards = ref<YearCardView[]>([])
  const isWelcome = ref(false)
  const stepIndex = ref(0)
  /** D-03: encendido por defecto, no se guarda en ningún lado. */
  const withCode = ref(true)
  const sharing = ref(false)
  /** Tarjeta que se acaba de compartir en esta visita (para el pie del Aura). */
  const justShared = ref<number | null>(null)

  /** Imágenes compuestas, fuera de la reactividad (un Blob dentro de un proxy no se puede usar). */
  const blobs = new Map<number, Blob>()
  /** Sube con cada cambio que invalida lo compuesto (interruptor, salida). */
  let epoch = 0
  let loadTurn = 0
  let disposed = false
  let presentedSent = false
  let pumping = false
  let rerun = false

  // ─── pasos ─────────────────────────────────────────────────────────────────

  const steps = computed<YearStep[]>(() => {
    if (isWelcome.value) return [{ kind: 'welcome' }]
    const list: YearStep[] = [{ kind: 'presentation' }]
    cards.value.forEach((_, index) => list.push({ kind: 'card', index }))
    list.push({ kind: 'closing' })
    return list
  })

  const step = computed<YearStep>(() => steps.value[stepIndex.value] ?? { kind: 'presentation' })

  /** Índice de la tarjeta general (la 6) o, si no hay, de la primera. */
  const generalIndex = computed(() => {
    const found = cards.value.findIndex((c) => c.spec.n === YEAR_CARD_N.general)
    return found === -1 ? 0 : found
  })

  /** Tarjeta que se ve en el paso actual; `null` en la presentación y el cierre. */
  const currentIndex = computed<number | null>(() => {
    const s = step.value
    if (s.kind === 'card') return s.index
    if (s.kind === 'welcome') return 0
    return null
  })

  const current = computed<YearCardView | null>(() =>
    currentIndex.value === null ? null : (cards.value[currentIndex.value] ?? null),
  )

  const screenTitle = computed(() => {
    const view = current.value
    const idx = currentIndex.value
    if (!view || idx === null || isWelcome.value) return YEAR_SCREEN_COPY.barTitle
    return YEAR_SCREEN_COPY.screenTitle(view.spec.title, idx + 1, cards.value.length)
  })

  // ─── Aura (D-15) ───────────────────────────────────────────────────────────

  /** Hecha = el servidor la acreditó ahora, o ya no la ofrece (ya estaba cobrada). */
  function isDone(index: number): boolean {
    const view = cards.value[index]
    if (!view) return false
    if (view.awarded) return true
    const offer = view.context?.auraOffer ?? null
    return view.context !== null && !(offer !== null && offer > 0)
  }

  const showAura = computed(() => !isWelcome.value && cards.value.length > 0)
  const doneCount = computed(() => cards.value.filter((_, i) => isDone(i)).length)
  const auraTotal = computed(() => (showAura.value ? doneCount.value * YEAR_CARD_AURA : 0))
  const auraMax = computed(() => (showAura.value ? cards.value.length * YEAR_CARD_AURA : 0))

  const footer = computed(() => {
    const idx = currentIndex.value
    return YEAR_SCREEN_COPY.auraFooter({
      total: cards.value.length,
      shared: doneCount.value,
      currentShared: idx !== null && isDone(idx),
      justShared: idx !== null && justShared.value === idx,
    })
  })

  const hasCode = computed(() => cards.value.some((c) => (c.context?.code ?? null) !== null))

  // ─── imágenes ──────────────────────────────────────────────────────────────

  /** Tarjetas que tienen que tener imagen según el paso. */
  function wanted(): number[] {
    const s = step.value
    const last = cards.value.length - 1
    if (s.kind === 'welcome') return cards.value.length > 0 ? [0] : []
    if (s.kind === 'presentation') return last >= 0 ? [0] : []
    if (s.kind === 'closing') return last >= 0 ? [generalIndex.value] : []
    return s.index + 1 <= last ? [s.index, s.index + 1] : [s.index]
  }

  function buildInvite(context: ShareContext): PieceInvite {
    return {
      code: withCode.value ? context.code : null,
      handle: context.instagramHandle,
      accesses: context.accessesPerInvitation,
      compact: false,
    }
  }

  function dropImage(index: number): void {
    const view = cards.value[index]
    if (!view) return
    if (view.url) URL.revokeObjectURL(view.url)
    view.url = null
    blobs.delete(index)
  }

  /** Suelta las imágenes que ya no están en la ventana (y las que fallaron, para reintentar al volver). */
  function releaseUnwanted(): void {
    const keep = new Set(wanted())
    cards.value.forEach((view, index) => {
      if (keep.has(index)) return
      dropImage(index)
      if (view.status === 'ready' || view.status === 'error') view.status = 'pending'
    })
  }

  async function composeOne(index: number): Promise<void> {
    const view = cards.value[index]
    const context = view?.context
    if (!view || !context) return
    const myEpoch = epoch
    view.status = 'composing'
    try {
      const blob = await composeYearCard(view.spec, buildInvite(context))
      if (disposed || myEpoch !== epoch) return // lo que invalidó la imagen ya reseteó el estado
      if (!wanted().includes(index)) {
        view.status = 'pending'
        return
      }
      blobs.set(index, blob)
      view.url = URL.createObjectURL(blob)
      view.status = 'ready'
    } catch (err: unknown) {
      if (disposed || myEpoch !== epoch) return
      log.error('No se pudo armar la tarjeta del año', {
        ref: view.spec.ref,
        message: err instanceof Error ? err.message : String(err),
      })
      view.status = 'error'
    }
  }

  /** Cola de composición: una a la vez, la actual primero. Si llega otro pedido mientras corre, repite. */
  async function pump(): Promise<void> {
    if (disposed) return
    if (pumping) {
      rerun = true
      return
    }
    pumping = true
    try {
      do {
        rerun = false
        releaseUnwanted()
        for (const index of wanted()) {
          if (disposed) return
          if (cards.value[index]?.status === 'pending' && cards.value[index]?.context) {
            await composeOne(index)
          }
        }
      } while (rerun && !disposed)
    } finally {
      pumping = false
    }
  }

  // ─── carga ─────────────────────────────────────────────────────────────────

  async function loadContext(spec: YearCardSpec): Promise<ShareContext | null> {
    try {
      return await fetchShareContext({ kind: 'year', ref: spec.ref })
    } catch (err: unknown) {
      log.warn('No se pudo pedir el contexto de la tarjeta', {
        ref: spec.ref,
        message: err instanceof Error ? err.message : String(err),
      })
      return null
    }
  }

  async function load(): Promise<void> {
    const myTurn = ++loadTurn
    phase.value = 'loading'
    try {
      const summary = await fetchYearSummary()
      if (disposed || myTurn !== loadTurn) return
      if (!summary.eligible) {
        phase.value = 'hidden'
        return
      }
      const welcome = summary.entry === 'welcome'
      const specs = welcome ? [welcomeCardSpec(summary.tenure)] : yearCardSpecs(summary.cards)
      if (specs.length === 0) {
        phase.value = 'hidden'
        return
      }
      const contexts = await Promise.all(specs.map((spec) => loadContext(spec)))
      if (disposed || myTurn !== loadTurn) return
      if (contexts.some((c) => c !== null && !c.eligible)) {
        phase.value = 'hidden'
        return
      }
      if (contexts.every((c) => c === null)) {
        phase.value = 'error'
        return
      }

      // Cualquier imagen o URL de una carga anterior se suelta antes de reemplazar las tarjetas.
      cards.value.forEach((_, index) => dropImage(index))
      isWelcome.value = welcome
      cards.value = specs.map((spec, index) => ({
        spec,
        context: contexts[index] ?? null,
        status: contexts[index] ? 'pending' : 'error',
        url: null,
        awarded: false,
      }))
      const total = steps.value.length
      stepIndex.value = Math.min(Math.max(options.startAt ?? 0, 0), total - 1)
      justShared.value = null
      phase.value = 'ready'

      if (!welcome && !presentedSent) {
        presentedSent = true
        const key: PieceKey = { kind: 'year', ref: YEAR_ENTRY_REF }
        void sendPresented(key, { isCancelled: () => disposed })
      }
      void pump()
    } catch (err: unknown) {
      if (disposed || myTurn !== loadTurn) return
      log.warn('No se pudo pedir el resumen del año', {
        message: err instanceof Error ? err.message : String(err),
      })
      phase.value = 'error'
    }
  }

  // ─── navegación ────────────────────────────────────────────────────────────

  function goTo(index: number): void {
    const next = Math.min(Math.max(index, 0), steps.value.length - 1)
    if (next === stepIndex.value) return
    stepIndex.value = next
    justShared.value = null
    void pump()
  }

  function next(): void {
    goTo(stepIndex.value + 1)
  }

  function prev(): void {
    goTo(stepIndex.value - 1)
  }

  /** «Compartir mi 2026» del cierre: la tarjeta general o, si no hay, la primera. */
  function goToGeneral(): void {
    goTo(generalIndex.value + 1) // el paso 0 es la presentación
  }

  // ─── código y reintentos ───────────────────────────────────────────────────

  /** D-03: un solo interruptor para todas las tarjetas. Recompone lo que ya estaba armado. */
  function setWithCode(value: boolean): void {
    if (withCode.value === value) return
    withCode.value = value
    epoch++
    cards.value.forEach((view, index) => {
      dropImage(index)
      if (view.status === 'ready' || view.status === 'composing') view.status = 'pending'
    })
    void pump()
  }

  async function retry(index: number): Promise<void> {
    const view = cards.value[index]
    if (!view || disposed) return
    if (!view.context) {
      const context = await loadContext(view.spec)
      if (disposed) return
      if (context === null) return
      view.context = context
    }
    view.status = 'pending'
    await pump()
  }

  // ─── compartir ─────────────────────────────────────────────────────────────

  /** Comparte la tarjeta actual (o la indicada). `null` si todavía no hay imagen o ya hay un envío. */
  async function share(index: number | null = currentIndex.value): Promise<YearShareResult | null> {
    if (index === null || sharing.value || disposed) return null
    const view = cards.value[index]
    const blob = blobs.get(index)
    if (!view || !view.context || view.status !== 'ready' || !blob) return null
    sharing.value = true
    try {
      const text = shareText(
        shareMessageLead(options.firstName?.() ?? null),
        view.context.shareUrl,
        {
          code: withCode.value ? view.context.code : null,
          accesses: view.context.accessesPerInvitation,
        },
      )
      const key: PieceKey = { kind: 'year', ref: view.spec.ref }
      // Las tarjetas del año no llevan foto ni fondo a elegir.
      const result = await runShare({ key, blob, text, look: { media: 'none' } })
      if (disposed) return { ...result, text }
      if (result.auraAwarded > 0 && !isWelcome.value) {
        view.awarded = true
        justShared.value = index
      }
      return { ...result, text }
    } finally {
      sharing.value = false
    }
  }

  // ─── salida ────────────────────────────────────────────────────────────────

  /** Suelta todas las URLs de objeto y descarta lo que llegue tarde. La página lo llama al salir. */
  function cleanup(): void {
    disposed = true
    epoch++
    loadTurn++
    cards.value.forEach((_, index) => dropImage(index))
    blobs.clear()
  }

  return {
    phase,
    cards,
    isWelcome,
    steps,
    stepIndex,
    step,
    current,
    currentIndex,
    screenTitle,
    withCode,
    hasCode,
    sharing,
    justShared,
    showAura,
    auraTotal,
    auraMax,
    footer,
    isDone,
    load,
    goTo,
    next,
    prev,
    goToGeneral,
    setWithCode,
    retry,
    share,
    cleanup,
  }
}
