import {
  YEAR_CARD_AURA,
  YEAR_CARD_N,
  YEAR_EARLY_BEFORE,
  YEAR_ENTRY_REF,
  YEAR_LATE_FROM,
} from './year-types'
import type {
  ExerciseFamily,
  ExerciseLine,
  YearBand,
  YearCard,
  YearCardSpec,
  YearFact,
  YearHero,
  YearListRow,
  YearSummaryFacts,
} from './year-types'

// Fase 225 (plan 06): las palabras del resumen del año «Mi 2026 en El Templo». Hechos en el
// servidor, palabras acá: `yearCardSpec` convierte una tarjeta (números) en los textos listos
// para dibujar. Funciones puras, sin DOM ni red.
//
// Reglas: voseo, primera persona en las tarjetas (las publica el alumno), «sesión» nunca «clase»
// (la única «Clase a clase» es la presentación aprobada en D-27), un dato en null no genera
// renglón y ningún renglón dice 0. Sin lógica de umbrales: si el campo viene, se muestra. Las
// tarjetas no llevan nombres de personas: solo números y sedes por su calle.

const KICKER = 'MI 2026 EN EL TEMPLO'

/** Título de cada tarjeta (D-18, D-23, D-26, D-29..D-31, D-34). A confirmar con Franco en el UAT. */
const TITLES = {
  [YEAR_CARD_N.training]: 'Mi entrenamiento',
  [YEAR_CARD_N.moment]: 'Mi momento',
  [YEAR_CARD_N.percent]: 'Mi constancia',
  [YEAR_CARD_N.exercises]: 'Lo que entrené',
  [YEAR_CARD_N.moreThanTraining]: 'Más que entrenar',
  [YEAR_CARD_N.general]: 'Mi 2026 en El Templo',
} as const

/**
 * Tarjeta 3: se lee de arriba abajo como una frase («Dentro del / 10% / que más entrenó en su sede»).
 * La imagen no lleva título ni calle (D-37): «Mi constancia» es solo el nombre de la pantalla.
 */
const PERCENT_LEAD = 'Dentro del'
const PERCENT_UNIT = 'que más entrenó en su sede'
const PERCENT_UNIT_ALL = 'que más entrenó en todas las sedes'
const PERCENT_ALL_LABEL = 'de todas las sedes'

/** Tarjeta 4: prefijo de cada fila y etiqueta por familia, con la unidad que le corresponde. */
export const EXERCISE_PREFIX = '+ de'
export const EXERCISE_LABELS: Record<
  ExerciseFamily,
  { label: string; unit: ExerciseLine['unit'] }
> = {
  pullUps: { label: 'dominadas', unit: 'reps' },
  vertical: { label: 'minutos de vertical', unit: 'minutes' },
  plank: { label: 'minutos de plancha', unit: 'minutes' },
  squats: { label: 'squats', unit: 'reps' },
  rows: { label: 'remos', unit: 'reps' },
  pushUps: { label: 'flexiones', unit: 'reps' },
  lunges: { label: 'estocadas', unit: 'reps' },
  frontLever: { label: 'front lever', unit: 'minutes' },
}

/**
 * La tarjeta del año solo cuenta las cuatro principales: las de relleno son de semana y mes y, si
 * alguna llegara en una línea del año, no se escribe.
 */
export const YEAR_EXERCISE_FAMILIES: readonly ExerciseFamily[] = [
  'pullUps',
  'vertical',
  'plank',
  'squats',
]

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

const BAND_HERO: Record<YearBand, string> = { manana: 'MAÑANA', tarde: 'TARDE', noche: 'NOCHE' }
const BAND_FACT: Record<YearBand, string> = {
  manana: 'a la mañana',
  tarde: 'a la tarde',
  noche: 'a la noche',
}

// ─── helpers ─────────────────────────────────────────────────────────────────

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many
}

/** Un conteo que se puede mostrar: número finito mayor que 0. */
function shown(n: number | null | undefined): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0
}

function parseHour(time: string): { h: number; mm: string } | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(time)
  if (!match) return null
  const h = Number(match[1])
  if (h > 23 || Number(match[2]) > 59) return null
  return { h, mm: match[2] }
}

/** '07:00' → '7:00', '19:00' → '19:00'. `null` si no es una hora. */
export function formatYearHour(time: string): string | null {
  const parsed = parseHour(time)
  return parsed ? `${parsed.h}:${parsed.mm}` : null
}

/** Hora para una frase: '19:00' → '19', '07:30' → '7:30'. */
function hourInSentence(time: string): string | null {
  const parsed = parseHour(time)
  if (!parsed) return null
  return parsed.mm === '00' ? String(parsed.h) : `${parsed.h}:${parsed.mm}`
}

function hero(
  value: string,
  unit: string,
  extra?: { aura?: boolean; line?: boolean; lead?: string },
): YearHero {
  return {
    value,
    unit,
    mode: extra?.line ? 'line' : 'number',
    ...(extra?.aura ? { aura: true } : {}),
    ...(extra?.lead !== undefined ? { lead: extra.lead } : {}),
  }
}

function make(
  card: YearCard,
  title: string,
  heroData: YearHero | null,
  facts: YearFact[],
  kicker = KICKER,
) {
  const spec: YearCardSpec = { ref: card.ref, n: card.n, kicker, title, hero: heroData, facts }
  return spec
}

// ─── tarjetas ────────────────────────────────────────────────────────────────

type CardOf<N extends YearCard['n']> = Extract<YearCard, { n: N }>

function card1(card: CardOf<1>): YearCardSpec {
  const facts: YearFact[] = []
  if (shown(card.weeks)) {
    facts.push({
      value: String(card.weeks),
      label: plural(card.weeks, 'semana entrenando', 'semanas entrenando'),
    })
  }
  if (shown(card.recordWeek)) {
    facts.push({ value: String(card.recordWeek), label: 'en mi semana más fuerte' })
  }
  return make(
    card,
    TITLES[YEAR_CARD_N.training],
    hero(String(card.sessions), plural(card.sessions, 'sesión', 'sesiones')),
    facts,
  )
}

function card2(card: CardOf<2>): YearCardSpec | null {
  const hourText = card.hour !== null ? formatYearHour(card.hour) : null
  const band = hourText === null ? card.band : null
  let heroData: YearHero
  let atHeroLabel: string | null
  if (hourText !== null && card.hour !== null) {
    heroData = hero(hourText, 'mi hora de entrenar')
    const inSentence = hourInSentence(card.hour)
    atHeroLabel = inSentence === null ? null : `a las ${inSentence}`
  } else if (band !== null && BAND_HERO[band] !== undefined) {
    heroData = hero(BAND_HERO[band], 'mi momento de entrenar', { line: true })
    atHeroLabel = BAND_FACT[band]
  } else {
    return null
  }

  const facts: YearFact[] = []
  if (shown(card.atHeroCount) && atHeroLabel !== null) {
    facts.push({
      value: String(card.atHeroCount),
      label: `${plural(card.atHeroCount, 'sesión', 'sesiones')} ${atHeroLabel}`,
    })
  }
  const weekday = card.weekday !== null ? WEEKDAYS[card.weekday] : undefined
  if (weekday !== undefined) facts.push({ value: weekday, label: 'mi día', wide: true })
  if (card.earlyLate && shown(card.earlyLate.count)) {
    const cutoff = card.earlyLate.kind === 'early' ? YEAR_EARLY_BEFORE : YEAR_LATE_FROM
    const cutoffText = hourInSentence(cutoff)
    if (cutoffText !== null) {
      const word = card.earlyLate.kind === 'early' ? 'antes de las' : 'desde las'
      facts.push({
        value: String(card.earlyLate.count),
        label: `${plural(card.earlyLate.count, 'sesión', 'sesiones')} ${word} ${cutoffText}`,
      })
    }
  }
  return make(card, TITLES[YEAR_CARD_N.moment], heroData, facts)
}

/** Un porcentaje que se puede mostrar: entero entre 1 y 100. */
function percentShown(n: number | null | undefined): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 100
}

function card3(card: CardOf<3>): YearCardSpec | null {
  const branch = card.branch !== null && percentShown(card.branch.percent) ? card.branch : null
  const all = percentShown(card.all) ? card.all : null
  if (branch === null && all === null) return null
  const heroData =
    branch !== null
      ? hero(`${branch.percent}%`, PERCENT_UNIT, { lead: PERCENT_LEAD })
      : hero(`${all}%`, PERCENT_UNIT_ALL, { lead: PERCENT_LEAD })
  const facts: YearFact[] = []
  if (branch !== null && all !== null) facts.push({ value: `${all}%`, label: PERCENT_ALL_LABEL })
  return { ...make(card, TITLES[YEAR_CARD_N.percent], heroData, facts), hideTitle: true }
}

function exerciseRow(line: ExerciseLine): YearListRow | null {
  const copy = EXERCISE_LABELS[line.family] as (typeof EXERCISE_LABELS)[ExerciseFamily] | undefined
  if (
    copy === undefined ||
    !YEAR_EXERCISE_FAMILIES.includes(line.family) ||
    copy.unit !== line.unit ||
    !shown(line.atLeast)
  ) {
    return null
  }
  return { prefix: EXERCISE_PREFIX, value: String(line.atLeast), label: copy.label }
}

function card4(card: CardOf<4>): YearCardSpec | null {
  const list: YearListRow[] = []
  for (const line of card.lines) {
    const row = exerciseRow(line)
    if (row !== null) list.push(row)
  }
  if (list.length === 0) return null
  return { ...make(card, TITLES[YEAR_CARD_N.exercises], null, []), list }
}

function card5(card: CardOf<5>): YearCardSpec | null {
  // Sin Aura ganada no hay tarjeta (D-34).
  if (!shown(card.aura)) return null
  const candidates: Array<{ value: number | null; label: [string, string]; aura?: boolean }> = [
    { value: card.activities, label: ['actividad con Aura', 'actividades con Aura'] },
    { value: card.checkIns, label: ['registro del día', 'registros del día'] },
    { value: card.auraGiven, label: ['de Aura que di', 'de Aura que di'], aura: true },
    { value: card.auraReceived, label: ['de Aura que recibí', 'de Aura que recibí'], aura: true },
  ]
  const facts: YearFact[] = []
  for (const c of candidates) {
    if (!shown(c.value)) continue
    facts.push({
      value: String(c.value),
      label: plural(c.value, c.label[0], c.label[1]),
      ...(c.aura ? { aura: true } : {}),
    })
  }
  return make(
    card,
    TITLES[YEAR_CARD_N.moreThanTraining],
    hero(String(card.aura), 'de Aura', { aura: true }),
    facts,
  )
}

function card6(card: CardOf<6>): YearCardSpec {
  const facts: YearFact[] = []
  if (shown(card.weeks)) {
    facts.push({
      value: String(card.weeks),
      label: plural(card.weeks, 'semana entrenando', 'semanas entrenando'),
    })
  }
  const hourText = card.hour !== null ? formatYearHour(card.hour) : null
  // Etiqueta corta del sketch (ALIAS): «mi hora de entrenar» → «mi hora».
  if (hourText !== null) facts.push({ value: hourText, label: 'mi hora' })
  if (shown(card.aura)) facts.push({ value: String(card.aura), label: 'de Aura', aura: true })
  return make(
    card,
    TITLES[YEAR_CARD_N.general],
    hero(String(card.sessions), plural(card.sessions, 'sesión', 'sesiones')),
    facts,
    '',
  )
}

/**
 * Textos de una tarjeta del año. `null` si la tarjeta no se puede dibujar (un `n` desconocido o
 * sin ningún dato para el número grande): quien llama la saltea.
 */
export function yearCardSpec(card: YearCard): YearCardSpec | null {
  switch (card.n) {
    case 1:
      return card1(card)
    case 2:
      return card2(card)
    case 3:
      return card3(card)
    case 4:
      return card4(card)
    case 5:
      return card5(card)
    case 6:
      return card6(card)
    default:
      return null
  }
}

/** Las tarjetas dibujables de la respuesta, en el orden que llegan. */
export function yearCardSpecs(cards: readonly YearCard[]): YearCardSpec[] {
  const specs: YearCardSpec[] = []
  for (const card of cards) {
    const spec = yearCardSpec(card)
    if (spec !== null) specs.push(spec)
  }
  return specs
}

/**
 * Tarjeta de bienvenida (menos de 10 sesiones): un solo dato, «N semanas en El Templo» o, desde 2
 * meses, «N meses en El Templo». Sin número grande (`hero` null). Sin dato si la antigüedad es 0 o
 * no se conoce.
 */
export function welcomeCardSpec(tenure: YearSummaryFacts['tenure']): YearCardSpec {
  const facts: YearFact[] = []
  if (tenure) {
    if (tenure.months >= 2) {
      facts.push({ value: String(tenure.months), label: 'meses en El Templo' })
    } else if (shown(tenure.weeks)) {
      facts.push({
        value: String(tenure.weeks),
        label: plural(tenure.weeks, 'semana en El Templo', 'semanas en El Templo'),
      })
    }
  }
  return {
    ref: YEAR_ENTRY_REF,
    n: 0,
    kicker: KICKER,
    title: 'Mi camino recién empieza',
    hero: null,
    facts,
    welcome: true,
  }
}

// ─── pantallas ───────────────────────────────────────────────────────────────

interface AuraFooterInput {
  /** Tarjetas del año (cada una suma `YEAR_CARD_AURA`). */
  total: number
  /** Cuántas ya compartió. */
  shared: number
  /** Si la tarjeta que se está viendo ya está compartida. */
  currentShared: boolean
  /** Si acaba de compartir esta misma tarjeta en esta visita. */
  justShared: boolean
}

/** Textos fijos de la presentación, el cierre, la bienvenida y la pantalla de las tarjetas. */
export const YEAR_SCREEN_COPY = {
  presentation: {
    kicker: 'TU 2026 EN EL TEMPLO',
    title: 'Este 2026 lograste más de lo que creés.',
    // D-27: la única «Clase» permitida.
    body: 'Clase a clase fuiste armando tu camino en El Templo. Te presentamos este resumen para que compartas tus logros.',
    button: 'Ver mi 2026',
    sub: (cards: number): string =>
      `${cards} ${plural(cards, 'tarjeta', 'tarjetas')} · compartí la que más te guste y sumá ✦${YEAR_CARD_AURA} de Aura`,
  },
  closing: {
    kicker: 'HACIA EL 2027',
    title: 'Que el 2027 nos encuentre entrenando.',
    body: 'Por más entrenamientos, más aventuras y más encuentros al aire libre. Gracias por ser parte de esta comunidad.',
    button: 'Compartir mi 2026',
    back: 'Volver a Mi Templo',
  },
  /**
   * Entrada de Mi Templo (sketch 060, la elegida): «Tu 2026» grande, «en El Templo» debajo y, abajo a
   * la izquierda, SOLO la ficha de Aura. Sin «6 tarjetas» ni «2 de 6» (Franco, 2026-12-12).
   */
  entry: {
    title: 'Tu 2026',
    sub: 'en El Templo',
    /** Nombre accesible del botón (las mini tarjetas son decorativas). */
    label: 'Tu 2026 en El Templo',
    /** Nombre accesible del lugar reservado mientras carga. */
    loading: 'Cargando tu 2026',
    /** Ficha de Aura: «✦ +12» sin compartir nada, «✦ 4 de 12» con tarjetas ya compartidas. */
    aura: (cards: number, shared: number): string =>
      shared > 0
        ? `✦ ${shared * YEAR_CARD_AURA} de ${cards * YEAR_CARD_AURA}`
        : `✦ +${cards * YEAR_CARD_AURA}`,
  },
  /** Barra de la pantalla de las tarjetas. */
  barTitle: 'Mi 2026 en El Templo',
  /** Nombres accesibles de las tarjetas vecinas (sketch 061 B: asoman a los costados y se tocan). */
  nav: { prev: 'Anterior', next: 'Siguiente' },
  welcome: {
    /** En la tarjeta que publica el alumno: primera persona. */
    cardTitle: 'Mi camino recién empieza',
    // Franco, 2026-12-12: el mínimo de sesiones es información interna; al alumno NUNCA se le nombra.
    notice: 'Tu resumen se arma sesión a sesión',
    button: 'Invitar a entrenar',
    footer:
      'Seguí entrenando: tu resumen del año va a tener una tarjeta por cada cosa que hiciste.',
  },
  buttons: {
    share: 'Compartir',
    shareAgain: 'Compartir de nuevo',
    earned: `Sumaste ✦${YEAR_CARD_AURA}`,
  },
  /** «Mi momento · 2 de 6». */
  screenTitle: (title: string, index: number, total: number): string =>
    `${title} · ${index} de ${total}`,
  /** «2 de 6»: el lugar de la tarjeta, debajo de su nombre (sketch 061, dirección B). */
  position: (index: number, total: number): string => `${index} de ${total}`,
  /**
   * Renglón del código debajo de «Compartir» (sketch 061 B): cómo sale la tarjeta ahora y, subrayado,
   * lo que se puede elegir en su lugar.
   */
  codeLine: {
    on: 'Con tu código',
    off: 'Sin código',
    /** Nombre accesible del interruptor. */
    label: 'Compartir con tu código',
  },
  /** Nombres accesibles de los costados de la mesa cuando llevan a la presentación o al cierre. */
  edges: { presentation: 'Volver a la presentación', closing: 'Ir al cierre' },
  /** Pie del Aura de la pantalla de las tarjetas (las tres frases de `appScreen()` del sketch). */
  auraFooter: ({ total, shared, currentShared, justShared }: AuraFooterInput): string => {
    const aura = YEAR_CARD_AURA
    if (shared >= total) {
      return `Compartiste todas tus tarjetas. Sumaste ✦${shared * aura} de Aura.`
    }
    if (currentShared && !justShared) {
      return `Con esta tarjeta ya sumaste ✦${aura}. Te quedan ✦${(total - shared) * aura} en las otras.`
    }
    return `Cada tarjeta suma ✦${aura} de Aura la primera vez que la compartís. Llevás ✦${shared * aura} de ${total * aura}.`
  },
} as const
