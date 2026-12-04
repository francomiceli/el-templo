import { COMIENZO_CARD_COPY } from 'src/modules/guia/comienzo-content'
import { COMIENZO_ROMANS, COMIENZO_SECTIONS } from 'src/modules/guia/comienzo-sections'
import type { ComienzoSectionNumber, ComienzoState } from 'src/types/comienzo'

/**
 * Fase 222.1 (plan 08): modelo de vista de la tarjeta "El comienzo" de Mi Templo.
 *
 * PURO: recibe el estado que manda el servidor y devuelve lo que `ComienzoCard.vue` dibuja; el componente
 * no decide nada. Todo texto sale de `COMIENZO_CARD_COPY` y de las secciones (DP-1): este archivo no escribe
 * ninguno.
 *
 * - D-01: la tarjeta se llama "El comienzo" y el subtítulo es "Conceptos para entrenar en El Templo".
 * - D-02: variante D del sketch 052. Siete columnas (leída, la de hoy, las que faltan) y la etiqueta del
 *   Aura colgada del borde superior derecho.
 * - D-03: los cuatro estados salen de acá. "Recién pagó" no es un estado aparte: es el estado "listo" con la
 *   sección I. Los otros: paso listo, esperando la próxima clase y terminado.
 * - D-10: el número de la etiqueta y del cierre es `auraAmount`, el que manda el servidor (nunca un literal).
 *   Sin Aura en el gimnasio (`null`) no hay etiqueta ni línea de Aura.
 * - DP-9: cada columna se lee "Paso N de 7, leído / disponible / bloqueado"; el romano del fuste es solo
 *   decorativo (el componente lo marca `aria-hidden`).
 */

/**
 * Alto del esqueleto de la tarjeta, medido en el sketch 054 (pantallas `comienzo-*`, `getBoundingClientRect` de la
 * tarjeta, Chrome a 390 px): 275,5 px con el panel del paso listo (I a VII, dos líneas), 276,5 con el cierre y
 * 258,6 esperando la próxima clase. El esqueleto reserva 276, así que la tarjeta
 * casi no se mueve al cargar. 222.1-12: el encabezado vuelve a la fila de la etiqueta del Aura (el +23 px de la
 * 222.1-11 se deshizo). UAT visual del 2026-12-04: el encabezado baja a 14 px del borde y el subtítulo a 8 px (+2 px).
 * Si cambia el diseño de la tarjeta, se vuelve a medir y se actualiza acá.
 */
export const COMIENZO_CARD_SKELETON_PX = 276

export type ComienzoColumnState = 'leida' | 'hoy' | 'falta'

export interface ComienzoColumnView {
  number: number
  roman: string
  state: ComienzoColumnState
  /** "Paso 4 de 7, disponible". */
  ariaLabel: string
}

export type ComienzoPanelView =
  | {
      kind: 'listo'
      section: ComienzoSectionNumber
      step: string
      stepAria: string
      title: string
      line: string
      action: string
    }
  | {
      kind: 'esperando'
      section: ComienzoSectionNumber
      step: string
      stepAria: string
      title: string
      line: string
    }
  | {
      kind: 'terminado'
      kicker: string
      title: string
      /** "Sumaste +20 de Aura."; null si el gimnasio no tiene Aura. */
      aura: string | null
      tail: string
    }

export interface ComienzoCardView {
  header: string
  subtitle: string
  /** null si el servidor no manda Aura. */
  tag: { text: string; spark: string; done: boolean; ariaLabel: string } | null
  /** Siempre 7. */
  columns: ComienzoColumnView[]
  panel: ComienzoPanelView
}

/** La tarjeta se dibuja si el alumno es elegible y todavía no vio el cierre. */
export function comienzoCardVisible(state: ComienzoState | null): boolean {
  return state !== null && state.eligible && !state.closed
}

function columnState(index: number, state: ComienzoState): ComienzoColumnState {
  if (index < state.readCount) return 'leida'
  if (index === state.readCount && state.currentReady) return 'hoy'
  return 'falta'
}

const COLUMN_STATE_WORD: Readonly<Record<ComienzoColumnState, string>> = {
  leida: COMIENZO_CARD_COPY.stateRead,
  hoy: COMIENZO_CARD_COPY.stateReady,
  falta: COMIENZO_CARD_COPY.stateLocked,
}

function buildColumns(state: ComienzoState): ComienzoColumnView[] {
  return COMIENZO_ROMANS.map((roman, index) => {
    const kind = columnState(index, state)
    return {
      number: index + 1,
      roman,
      state: kind,
      ariaLabel: COMIENZO_CARD_COPY.columnAria(index + 1, COLUMN_STATE_WORD[kind]),
    }
  })
}

function buildPanel(state: ComienzoState): ComienzoPanelView | null {
  if (state.completed) {
    return {
      kind: 'terminado',
      kicker: COMIENZO_CARD_COPY.finaleKicker,
      title: COMIENZO_CARD_COPY.finaleTitle,
      aura: state.auraAmount === null ? null : COMIENZO_CARD_COPY.finaleAura(state.auraAmount),
      tail: COMIENZO_CARD_COPY.finaleTail,
    }
  }
  const section = COMIENZO_SECTIONS.find((s) => s.number === state.current)
  // Sin sección pendiente y sin haber terminado no hay nada que decir: no se inventa un paso.
  if (!section) return null
  const common = {
    section: section.number,
    step: COMIENZO_CARD_COPY.stepLabel(section.roman),
    stepAria: COMIENZO_CARD_COPY.stepAria(section.number),
    title: section.title,
  }
  if (state.currentReady) {
    return {
      kind: 'listo',
      ...common,
      line: section.line,
      action: COMIENZO_CARD_COPY.read,
    }
  }
  return { kind: 'esperando', ...common, line: COMIENZO_CARD_COPY.waiting }
}

/** El modelo de la tarjeta; null = no se dibuja. */
export function buildComienzoCardView(state: ComienzoState | null): ComienzoCardView | null {
  if (state === null || !comienzoCardVisible(state)) return null
  const panel = buildPanel(state)
  if (panel === null) return null
  return {
    header: COMIENZO_CARD_COPY.header,
    subtitle: COMIENZO_CARD_COPY.subtitle,
    tag:
      state.auraAmount === null
        ? null
        : {
            text: `+${state.auraAmount}`,
            spark: COMIENZO_CARD_COPY.auraSpark,
            done: state.completed,
            ariaLabel: COMIENZO_CARD_COPY.tagAria(state.auraAmount, state.completed),
          },
    columns: buildColumns(state),
    panel,
  }
}
