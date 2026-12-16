import { CAMINO_CARD_COPY, caminoChapter } from 'src/modules/camino/camino-content'
import type { CaminoEntryMode } from 'src/modules/camino/entry'
import type { CaminoState, CaminoStepStatus } from 'src/types/camino'

/**
 * Fase 228 (plan 19): modelo de vista de la tarjeta de Tu camino de Mi Templo y la elección entre la tarjeta
 * nueva, la vieja (El comienzo) y ninguna.
 *
 * PURO: recibe el estado que manda el servidor y devuelve lo que `CaminoCard.vue` dibuja; el componente no decide
 * nada. Todo texto sale de `CAMINO_CARD_COPY` y de los capítulos. Molde: `utils/comienzo-view.ts` (no se toca).
 *
 * - T-07: quien va por el camino nuevo ve la tarjeta de siete columnas; el resto sigue con El comienzo.
 * - P-13 y F-02: varios pasos pueden estar listos o salteados a la vez; el panel ofrece el de número más bajo y
 *   lista los demás.
 * - F8: si el estado del camino no cargó, falló o vino con forma rara, nunca se le muestra El comienzo a quien es
 *   del camino nuevo; el resto ve lo de hoy. Ninguna de estas funciones lanza: ante la duda, no hay tarjeta.
 * - Nada de mínimos ni de «te faltan N clases»: la tarjeta solo dice lo que dice el contenido.
 */

/**
 * Alto del esqueleto de la tarjeta. Arranca igual que el de `ComienzoCard` (276 px) porque la tarjeta es el
 * mismo molde; si la captura del plan 228-19 mide otra cosa, se ajusta acá.
 */
export const CAMINO_CARD_SKELETON_PX = 276

export interface CaminoColumnView {
  step: number
  roman: string
  state: CaminoStepStatus
  /** "Paso 4 de 7, Listo". */
  ariaLabel: string
}

export interface CaminoOtherStepView {
  step: number
  roman: string
  title: string
  status: CaminoStepStatus
  ariaLabel: string
}

export type CaminoPanelView =
  | {
      kind: 'listo'
      step: number
      roman: string
      title: string
      line: string
      action: string
      /** "PASO IV · DE VII" */
      stepLabel: string
      /** "Paso 4 de 7" */
      stepAria: string
      others: CaminoOtherStepView[]
    }
  | {
      kind: 'esperando'
      step: number
      roman: string
      title: string
      line: string
      stepLabel: string
      stepAria: string
    }

export interface CaminoCardView {
  header: string
  subtitle: string
  /** null si el servidor no manda Aura. */
  tag: { text: string; spark: string; ariaLabel: string } | null
  /** Siempre 7, en orden de paso. */
  columns: CaminoColumnView[]
  panel: CaminoPanelView
}

const STATUSES: readonly CaminoStepStatus[] = ['completado', 'salteado', 'disponible', 'bloqueado']
const STEP_NUMBERS = [1, 2, 3, 4, 5, 6, 7] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** El estado de cada paso 1 a 7, o null si la lista no tiene exactamente un paso válido por número. */
function statusByStep(state: CaminoState): Map<number, CaminoStepStatus> | null {
  const steps: unknown = state.steps
  if (!Array.isArray(steps) || steps.length !== STEP_NUMBERS.length) return null
  const map = new Map<number, CaminoStepStatus>()
  for (const item of steps as unknown[]) {
    if (!isRecord(item)) return null
    const { step, status } = item
    if (typeof step !== 'number' || !STATUSES.includes(status as CaminoStepStatus)) return null
    if (map.has(step)) return null
    map.set(step, status as CaminoStepStatus)
  }
  return STEP_NUMBERS.every((n) => map.has(n)) ? map : null
}

/** El modelo de la tarjeta de Tu camino; null = no se dibuja. */
export function buildCaminoCardView(state: CaminoState | null): CaminoCardView | null {
  if (!isRecord(state) || state.card !== 'pingpong') return null
  const statuses = statusByStep(state)
  if (statuses === null) return null
  if (STEP_NUMBERS.every((n) => statuses.get(n) === 'completado')) return null

  const columns: CaminoColumnView[] = []
  const offerable: CaminoOtherStepView[] = []
  let firstBlocked: { step: number; roman: string; title: string } | null = null
  for (const step of STEP_NUMBERS) {
    const status = statuses.get(step)
    const chapter = caminoChapter(step)
    if (status === undefined || chapter === null) return null
    columns.push({
      step,
      roman: chapter.roman,
      state: status,
      ariaLabel: CAMINO_CARD_COPY.columnAria(step, CAMINO_CARD_COPY.stateWord[status]),
    })
    if (status === 'disponible' || status === 'salteado') {
      offerable.push({
        step,
        roman: chapter.roman,
        title: chapter.title,
        status,
        ariaLabel: CAMINO_CARD_COPY.otherAria(
          chapter.roman,
          chapter.title,
          CAMINO_CARD_COPY.stateWord[status],
        ),
      })
    } else if (status === 'bloqueado' && firstBlocked === null) {
      firstBlocked = { step, roman: chapter.roman, title: chapter.title }
    }
  }

  let panel: CaminoPanelView
  const [first, ...others] = offerable
  if (first !== undefined) {
    panel = {
      kind: 'listo',
      step: first.step,
      roman: first.roman,
      title: first.title,
      line:
        first.status === 'salteado' ? CAMINO_CARD_COPY.lineSalteado : CAMINO_CARD_COPY.lineListo,
      action: CAMINO_CARD_COPY.actionListo,
      stepLabel: CAMINO_CARD_COPY.stepLabel(first.roman),
      stepAria: CAMINO_CARD_COPY.stepAria(first.step),
      others,
    }
  } else if (firstBlocked !== null) {
    panel = {
      kind: 'esperando',
      step: firstBlocked.step,
      roman: firstBlocked.roman,
      title: firstBlocked.title,
      line: CAMINO_CARD_COPY.waitingLine,
      stepLabel: CAMINO_CARD_COPY.stepLabel(firstBlocked.roman),
      stepAria: CAMINO_CARD_COPY.stepAria(firstBlocked.step),
    }
  } else {
    // Sin nada que ofrecer ni que esperar: no se inventa un paso.
    return null
  }

  const complete = isRecord(state.aura) ? state.aura.complete : null
  return {
    header: CAMINO_CARD_COPY.header,
    subtitle: CAMINO_CARD_COPY.subtitle,
    tag: typeof complete === 'number' ? CAMINO_CARD_COPY.tagAura(complete) : null,
    columns,
    panel,
  }
}

export interface CaminoCardChoiceInput {
  /** `useCaminoStore().state` (null si no cargó o falló). */
  caminoState: CaminoState | null
  /** `useCaminoStore().loaded`. */
  caminoLoaded: boolean
  /** `useCaminoStore().lastLoadOk`. */
  caminoOk: boolean | null
  /** `resolveCaminoEntryMode(profile)`. */
  entryMode: CaminoEntryMode
  /** `comienzoCardVisible(comienzoStore.state)`. */
  comienzoVisible: boolean
}

export type MiTemploCaminoChoice = 'camino' | 'comienzo' | 'none' | 'pending'

/**
 * Qué tarjeta va en el lugar de El comienzo (T-07, F8, REQ-06).
 *
 * | card del estado | modo de entrada | resultado |
 * | pingpong | cualquiera | camino |
 * | none | cualquiera | none |
 * | viejo | cualquiera | comienzo si es visible, si no none |
 * | sin estado, sin cargar | nuevo | pending |
 * | sin estado (falló, API vieja o forma rara) | nuevo | none (nunca El comienzo a quien es nuevo) |
 * | sin estado | viejo o desconocido | comienzo si es visible, si no none (como hoy) |
 */
export function pickMiTemploCaminoCard(i: CaminoCardChoiceInput): MiTemploCaminoChoice {
  const card = isRecord(i.caminoState) ? i.caminoState.card : undefined
  if (card === 'pingpong') return 'camino'
  if (card === 'none') return 'none'
  if (card === 'viejo') return i.comienzoVisible ? 'comienzo' : 'none'
  // Sin estado utilizable.
  if (i.entryMode === 'nuevo') return i.caminoLoaded ? 'none' : 'pending'
  return i.comienzoVisible ? 'comienzo' : 'none'
}
