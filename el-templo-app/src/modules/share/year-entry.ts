import { YEAR_SCREEN_COPY, formatYearHour, yearCardSpec } from './year-copy'
import { YEAR_ENTRY_REF } from './year-types'
import type { YearBand, YearCard, YearCardSpec, YearSummaryResponse } from './year-types'

// Entrada «Tu 2026» de Mi Templo (sketch 060, la elegida): qué se dibuja, sin DOM ni red.
//
// De la respuesta de `GET /members/share/year` sale un modelo listo para pintar: las mini tarjetas
// del abanico (una por cada tarjeta que el resumen puede dibujar, con su dato corto y si ya se
// compartió) y la ficha de Aura. Sin piso, una sola mini tarjeta y la frase de bienvenida.
//
// Regla de Franco (2026-12-12): el mínimo de sesiones es información interna. Acá no hay ningún
// texto que lo nombre ni que diga cuánto falta.

/** Alto fijo de la entrada. El esqueleto reserva exactamente este lugar (fase 203). */
export const YEAR_ENTRY_HEIGHT_PX = 156
/** Radio de la entrada y de su esqueleto. */
export const YEAR_ENTRY_RADIUS_PX = 18

/** Giro entre una mini tarjeta y la siguiente, y hacia dónde mira el abanico entero (sketch 060). */
const FAN_STEP_DEG = 16
const FAN_CENTER_DEG = -5
/** Giro de la única mini tarjeta de la bienvenida. */
const FAN_SINGLE_DEG = 8
/** Un dato de más de 4 letras se dibuja más chico para entrar en la mini tarjeta. */
const SMALL_FROM_LENGTH = 5

const BAND_SHORT: Record<YearBand, string> = { manana: 'mañana', tarde: 'tarde', noche: 'noche' }

export interface YearEntryMini {
  ref: number
  /** Dato corto de la tarjeta («125», «18h», «3%»). Vacío: la mini tarjeta va sin dato. */
  value: string
  /** Ya compartida: se pinta dorada. */
  shared: boolean
  /** Dato largo: letra más chica. */
  small: boolean
  /** Giro dentro del abanico, en grados. */
  angle: number
}

export type YearEntryModel =
  | { kind: 'presentation'; minis: YearEntryMini[]; aura: string }
  | { kind: 'welcome'; minis: YearEntryMini[]; notice: string }

/**
 * Giros del abanico para `count` mini tarjetas: abiertas de a 16°, con el conjunto apenas volcado
 * a la izquierda. Con seis da los del sketch (-45, -29, -13, 3, 19, 35).
 */
export function yearEntryFanAngles(count: number): number[] {
  if (!Number.isInteger(count) || count <= 0) return []
  if (count === 1) return [FAN_SINGLE_DEG]
  return Array.from(
    { length: count },
    (_, i) => FAN_CENTER_DEG + (i - (count - 1) / 2) * FAN_STEP_DEG,
  )
}

/** '18:00' → '18h', '07:30' → '7:30'. `null` si no es una hora. */
function shortHour(time: string): string | null {
  const formatted = formatYearHour(time)
  if (formatted === null) return null
  return formatted.endsWith(':00') ? `${formatted.slice(0, -3)}h` : formatted
}

/** De la tarjeta de ejercicios, el número más grande («400» squats antes que «5» minutos). */
function largestListValue(spec: YearCardSpec): string {
  let best = ''
  let bestNumber = -1
  for (const row of spec.list ?? []) {
    const n = Number(row.value)
    if (Number.isFinite(n) && n > bestNumber) {
      best = row.value
      bestNumber = n
    }
  }
  return best
}

/** El dato corto de una tarjeta ya dibujable. Vacío si no hay ninguno que mostrar. */
function miniValue(card: YearCard, spec: YearCardSpec): string {
  switch (card.n) {
    case 2: {
      const hour = card.hour !== null ? shortHour(card.hour) : null
      if (hour !== null) return hour
      return card.band !== null ? (BAND_SHORT[card.band] ?? '') : ''
    }
    case 4:
      return largestListValue(spec)
    case 6:
      // La general repite las sesiones de la tarjeta 1: acá va su segundo dato, las semanas.
      return card.weeks > 0 ? String(card.weeks) : String(card.sessions)
    default:
      return spec.hero?.value ?? ''
  }
}

function mini(ref: number, value: string, shared: boolean, angle: number): YearEntryMini {
  return { ref, value, shared, small: value.length >= SMALL_FROM_LENGTH, angle }
}

/**
 * Modelo de la entrada. `null` si no hay nada que mostrar: quien no es elegible (menores, no
 * alumnos, fuera del grupo de prueba) o una presentación sin ninguna tarjeta dibujable.
 */
export function buildYearEntryModel(summary: YearSummaryResponse | null): YearEntryModel | null {
  if (summary === null || !summary.eligible) return null

  if (summary.entry === 'welcome') {
    const value = summary.sessions > 0 ? String(summary.sessions) : ''
    return {
      kind: 'welcome',
      minis: [mini(YEAR_ENTRY_REF, value, false, FAN_SINGLE_DEG)],
      notice: YEAR_SCREEN_COPY.welcome.notice,
    }
  }

  const drawable: Array<{ card: YearCard; spec: YearCardSpec }> = []
  for (const card of summary.cards) {
    const spec = yearCardSpec(card)
    if (spec !== null) drawable.push({ card, spec })
  }
  if (drawable.length === 0) return null

  const angles = yearEntryFanAngles(drawable.length)
  const minis = drawable.map(({ card, spec }, index) =>
    mini(card.ref, miniValue(card, spec), card.shared === true, angles[index] ?? 0),
  )
  const shared = minis.filter((m) => m.shared).length
  return { kind: 'presentation', minis, aura: YEAR_SCREEN_COPY.entry.aura(minis.length, shared) }
}
