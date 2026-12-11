import { ACHIEVEMENT_NAMES, podiumFootText, tenureFace } from './achievement-copy'
import { coinMetalOf } from './achievement-coin'
import type { CoinMetal } from './achievement-coin'
import { achievementDatoOf, achievementFamilyOf, medalKeyOfFamily } from './achievement-types'
import type { MedalKey } from './achievement-types'
import { EXERCISE_LABELS, EXERCISE_PREFIX } from './year-copy'
import type { PieceSpec } from './types'
import type { ExerciseFamily, ExerciseLine } from './year-types'

// Fase 225.1 (plan 04): las palabras de las piezas de semana, mes e invitación. Igual que en las
// tarjetas del año, el servidor manda números y las palabras se arman acá: funciones puras, sin
// el DOM ni red. El contrato de la pieza no trae título ni unidad; «MI SEMANA», «MI MES» y
// «SESIONES» los pone la app según el tipo de pieza.
//
// Reglas: voseo, «sesión» siempre, un ejercicio que no llega al mínimo no se escribe (D-13) y
// nunca hay un renglón que diga 0 en los ejercicios.

export type PeriodKind = 'week' | 'month'

/** Título de la fila de arriba, al lado del logo (D-10). A confirmar con Franco en la hoja de prueba. */
export const PERIOD_TITLES: Record<PeriodKind, string> = {
  week: 'MI SEMANA',
  month: 'MI MES',
}

/** Las sesiones son el dato grande (D-11): «4 SESIONES», y con una sola «1 SESIÓN». */
export function sessionsUnit(sessions: number): string {
  return sessions === 1 ? 'SESIÓN' : 'SESIONES'
}

/** Orden de la fila de ejercicios (D-12). */
export const PERIOD_EXERCISE_ORDER: readonly ExerciseFamily[] = [
  'pullUps',
  'vertical',
  'plank',
  'squats',
]

/** Un solo «+ DE» para las cuatro familias: sale de la constante que ya usa el resumen del año. */
const PREFIX = EXERCISE_PREFIX.toUpperCase()

/**
 * Palabras de cada ejercicio. Los CUATRO llevan el prefijo «+ DE» arriba (D-12): el número es un
 * piso para todos, también para vertical y plancha («+ DE» / «1 MIN» / «PLANCHA»), como en el dibujo
 * con el que se cerró el sketch 058 y como en la tarjeta del año. El texto del cierre del sketch
 * escribía los minutos sin «+ de»; manda el dibujo. Es una pregunta de la hoja de prueba: si Franco
 * contesta otra cosa, el cambio son dos cadenas de acá, porque el prefijo es un dato de cada celda.
 * `small` es el «MIN» chico pegado al número.
 */
export const PERIOD_EXERCISE_COPY: Record<
  ExerciseFamily,
  { prefix: string; small: string; label: string }
> = {
  pullUps: { prefix: PREFIX, small: '', label: 'DOMINADAS' },
  vertical: { prefix: PREFIX, small: 'MIN', label: 'VERTICAL' },
  plank: { prefix: PREFIX, small: 'MIN', label: 'PLANCHA' },
  squats: { prefix: PREFIX, small: '', label: 'SQUATS' },
}

/** Una celda de la fila de ejercicios: prefijo, número, «MIN» chico (o vacío) y rótulo. */
export interface PieceCell {
  family: ExerciseFamily
  prefix: string
  value: string
  small: string
  label: string
}

/** Semana o mes: título, sesiones como dato grande y, si hay, la fila de ejercicios. */
export interface PeriodCard {
  kind: 'period'
  title: string
  hero: { value: string; unit: string }
  cells: PieceCell[]
}

/** Invitación: sobretítulo, número grande y la unidad en uno o más renglones. */
export interface PlainCard {
  kind: 'plain'
  kicker: string
  hero: { value: string; unitLines: string[] }
}

/**
 * Hazaña (fase 226, D-16, D-17, D-22 a D-25): la moneda, «MI HAZAÑA», el número grande y, en el
 * pie, el nombre de la moneda. `mark` es lo que dice la contramarca de la moneda (null en el podio,
 * que no lleva); `hero.sup` es el «º» del puesto (vacío fuera del podio) y `foot.period` el período
 * del podio (null en el resto).
 */
export interface AchievementCard {
  kind: 'achievement'
  medalKey: MedalKey
  metal: CoinMetal
  mark: { value: string; unit: string } | null
  title: string
  hero: { value: string; sup: string; unitLines: string[] }
  foot: { name: string; period: string | null }
}

export type PieceCard = PeriodCard | PlainCard | AchievementCard

/** Una línea sirve si su unidad es la de su familia y el mínimo es un número positivo. */
function usable(line: ExerciseLine): boolean {
  const labels = EXERCISE_LABELS[line.family] as
    | (typeof EXERCISE_LABELS)[ExerciseFamily]
    | undefined
  return (
    labels !== undefined &&
    labels.unit === line.unit &&
    typeof line.atLeast === 'number' &&
    Number.isFinite(line.atLeast) &&
    line.atLeast > 0
  )
}

/**
 * Arma la pieza de semana o mes. De cada familia toma la primera línea que sirve (D-13: con una
 * sola se muestra esa sola, con ninguna no hay fila) y las ordena como manda D-12.
 */
export function periodCard(
  kind: PeriodKind,
  sessions: number,
  lines: readonly ExerciseLine[],
): PeriodCard {
  const cells: PieceCell[] = []
  for (const family of PERIOD_EXERCISE_ORDER) {
    const line = lines.find((candidate) => candidate.family === family && usable(candidate))
    if (line === undefined) continue
    const copy = PERIOD_EXERCISE_COPY[family]
    cells.push({
      family,
      prefix: copy.prefix,
      value: String(line.atLeast),
      small: copy.small,
      label: copy.label,
    })
  }
  const count = Number.isFinite(sessions) ? Math.max(0, Math.trunc(sessions)) : 0
  return {
    kind: 'period',
    title: PERIOD_TITLES[kind],
    hero: { value: String(count), unit: sessionsUnit(count) },
    cells,
  }
}

/** La unidad de un número grande en renglones: sin espacios de más, en mayúsculas y sin vacíos. */
function unitLinesOf(unit: string): string[] {
  return unit
    .split(/\r?\n/)
    .map((line) => line.trim().toUpperCase())
    .filter((line) => line !== '')
}

/** La invitación («TE INVITO A EL TEMPLO», el 3 y «SESIONES GRATIS / DE PRUEBA») (D-19). */
export function plainCard(kicker: string, hero: { value: string; unit: string }): PlainCard {
  const unitLines = unitLinesOf(hero.unit)
  return {
    kind: 'plain',
    kicker: kicker.trim().toUpperCase(),
    hero: { value: hero.value, unitLines },
  }
}

/** Título de la fila de arriba de la pieza de hazaña. */
export const ACHIEVEMENT_TITLE = 'MI HAZAÑA'

/**
 * Lo que dice la contramarca de la moneda: «2 años» en antigüedad (en minúscula, como en el sketch),
 * el número de sesiones, «×5» en especiales; el podio no lleva. El dato es el escalón del `ref`.
 */
function achievementMark(key: MedalKey, dato: number): AchievementCard['mark'] {
  switch (key) {
    case 'tenure':
      return tenureFace(dato)
    case 'sessions':
      return { value: String(dato), unit: '' }
    case 'specials':
      return { value: `×${dato}`, unit: '' }
    case 'podium':
      return null
  }
}

/**
 * Metal de la moneda de la pieza: antigüedad, sesiones y especiales cortan por el escalón del `ref`
 * (el mismo que dibuja la moneda en pantalla). El podio no tiene escalón: el primer puesto va en
 * cobre y el segundo y el tercero en bronce (decisión del planificador, a confirmar en el UAT).
 */
function achievementMetal(key: MedalKey, dato: number, place: string): CoinMetal {
  if (key === 'podium') return place === '1' ? 'cobre' : 'bronce'
  return coinMetalOf(key, dato)
}

/**
 * La tarjeta de una hazaña a partir de su pieza. Null si el `ref` no es de ninguna familia de
 * hazañas (entonces la pieza cae a la tarjeta simple). La moneda sale del `ref`; el número grande y
 * su leyenda, de `content.hero` (los armó `achievementPieceContent` con los datos del servidor).
 */
export function achievementCardOf(spec: PieceSpec): AchievementCard | null {
  const family = achievementFamilyOf(spec.key.ref)
  const dato = achievementDatoOf(spec.key.ref)
  if (family === null || dato === null) return null
  const key = medalKeyOfFamily(family)
  const { hero } = spec.content
  const podium = key === 'podium'
  return {
    kind: 'achievement',
    medalKey: key,
    metal: achievementMetal(key, dato, hero.value),
    mark: achievementMark(key, dato),
    title: ACHIEVEMENT_TITLE,
    hero: { value: hero.value, sup: podium ? 'º' : '', unitLines: unitLinesOf(hero.unit) },
    foot: {
      name: ACHIEVEMENT_NAMES[key].toUpperCase(),
      period: podium ? podiumFootText(spec.key.ref) || null : null,
    },
  }
}

/**
 * De la pieza del contrato a la tarjeta que entiende el layout. Semana y mes con un número de
 * sesiones escrito en dígitos son una tarjeta de período (las celdas salen de `exercises`, que puede
 * venir vacío); una hazaña con un `ref` válido es su propia tarjeta (fase 226); cualquier otro caso
 * (invitación, año, un logro con un `ref` que no es de ninguna hazaña o un valor que no es un
 * número) va como tarjeta simple con lo que llegó, sin inventar un número.
 */
export function pieceCardOf(spec: PieceSpec): PieceCard {
  const kind = spec.key.kind
  const value = spec.content.hero.value
  if ((kind === 'week' || kind === 'month') && /^\d+$/.test(value)) {
    return periodCard(kind, Number(value), spec.content.exercises)
  }
  if (kind === 'achievement') {
    const card = achievementCardOf(spec)
    if (card !== null) return card
  }
  return plainCard(spec.content.kicker, spec.content.hero)
}
