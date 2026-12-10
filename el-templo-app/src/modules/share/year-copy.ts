import { YEAR_CARD_AURA, YEAR_EARLY_BEFORE, YEAR_ENTRY_REF, YEAR_LATE_FROM } from './year-types'
import type {
  TenureUnit,
  YearBand,
  YearCard,
  YearCardSpec,
  YearFact,
  YearHero,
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

/** Título de cada tarjeta (D-18, D-23, D-26). */
const TITLES = {
  1: 'Mi entrenamiento',
  2: 'Mi momento',
  3: 'Mi camino',
  4: 'Más que entrenar',
  5: 'Mi 2026 en El Templo',
} as const

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

/** Mes de 'YYYY-MM' → texto: hasta 5 letras completo, el resto en 3 sin punto (sketch 057). */
const MONTHS = [
  'Enero',
  'Feb',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
]

const BAND_HERO: Record<YearBand, string> = { manana: 'MAÑANA', tarde: 'TARDE', noche: 'NOCHE' }
const BAND_FACT: Record<YearBand, string> = {
  manana: 'a la mañana',
  tarde: 'a la tarde',
  noche: 'a la noche',
}

const TENURE_HERO: Record<TenureUnit, [string, string]> = {
  meses: ['MES', 'MESES'],
  años: ['AÑO', 'AÑOS'],
}
const TENURE_LABEL: Record<TenureUnit, [string, string]> = {
  meses: ['mes', 'meses'],
  años: ['año', 'años'],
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

function hero(value: string, unit: string, extra?: { aura?: boolean; line?: boolean }): YearHero {
  return {
    value,
    unit,
    mode: extra?.line ? 'line' : 'number',
    ...(extra?.aura ? { aura: true } : {}),
  }
}

function monthYear(startedMonth: string): string | null {
  const match = /^(\d{4})-(\d{2})/.exec(startedMonth)
  if (!match) return null
  const month = MONTHS[Number(match[2]) - 1]
  return month ? `${month} ${match[1]}` : null
}

/** «A», «A y B», «A, B y C». */
function joinNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
}

function make(
  card: YearCard,
  title: string,
  heroData: YearHero,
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
    TITLES[1],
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
  return make(card, TITLES[2], heroData, facts)
}

function card3(card: CardOf<3>): YearCardSpec {
  const [one, many] = TENURE_HERO[card.tenure.unit]
  const heroData = hero(
    `${card.tenure.value} ${card.tenure.value === 1 ? one : many}`,
    'en El Templo',
    { line: true },
  )
  const facts: YearFact[] = []
  const since = monthYear(card.startedMonth)
  if (since !== null) facts.push({ value: since, label: 'cuando empecé', wide: true })
  if (card.branches && shown(card.branches.count)) {
    const names = joinNames(card.branches.names)
    facts.push({
      value: String(card.branches.count),
      label: names === '' ? 'sedes' : `sedes: ${names}`,
    })
  }
  return make(card, TITLES[3], heroData, facts)
}

function card4(card: CardOf<4>): YearCardSpec | null {
  const candidates: Array<{ value: number | null; label: [string, string]; aura?: boolean }> = [
    { value: card.activities, label: ['actividad con Aura', 'actividades con Aura'] },
    { value: card.checkIns, label: ['registro del día', 'registros del día'] },
    { value: card.auraGiven, label: ['de Aura que di', 'de Aura que di'], aura: true },
    { value: card.auraReceived, label: ['de Aura que recibí', 'de Aura que recibí'], aura: true },
  ]
  let heroData: YearHero
  let rest = candidates
  if (shown(card.aura)) {
    heroData = hero(String(card.aura), 'de Aura', { aura: true })
  } else {
    // Sin Aura ganada (no debería pasar: la tarjeta existe por las actividades y los registros),
    // el número grande es la primera actividad o registro que haya.
    const first = candidates.slice(0, 2).find((c) => shown(c.value))
    if (!first || !shown(first.value)) return null
    heroData = hero(String(first.value), plural(first.value, first.label[0], first.label[1]))
    rest = candidates.filter((c) => c !== first)
  }
  const facts: YearFact[] = []
  for (const c of rest) {
    if (!shown(c.value)) continue
    facts.push({
      value: String(c.value),
      label: plural(c.value, c.label[0], c.label[1]),
      ...(c.aura ? { aura: true } : {}),
    })
  }
  return make(card, TITLES[4], heroData, facts)
}

function card5(card: CardOf<5>): YearCardSpec {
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
  if (card.tenure && shown(card.tenure.value)) {
    const [one, many] = TENURE_LABEL[card.tenure.unit]
    facts.push({
      value: String(card.tenure.value),
      label: `${plural(card.tenure.value, one, many)} en El Templo`,
    })
  }
  if (shown(card.aura)) facts.push({ value: String(card.aura), label: 'de Aura', aura: true })
  return make(
    card,
    TITLES[5],
    hero(String(card.sessions), plural(card.sessions, 'sesión', 'sesiones')),
    facts.slice(0, 4),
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
  /** Entrada fija en Mi Templo (plan 10): el título es `barTitle`, o `welcome.entryTitle` sin piso. */
  entry: {
    line: (cards: number): string =>
      `${cards} ${plural(cards, 'tarjeta', 'tarjetas')} para compartir`,
  },
  /** Barra de la pantalla de las tarjetas. */
  barTitle: 'Mi 2026 en El Templo',
  /** Nombres accesibles de las flechas (plan 09: se pasa de tarjeta sin deslizar). */
  nav: { prev: 'Anterior', next: 'Siguiente' },
  welcome: {
    /** En la tarjeta que publica el alumno: primera persona. */
    cardTitle: 'Mi camino recién empieza',
    /** En la entrada de Mi Templo: le habla de vos. */
    entryTitle: 'Tu camino en El Templo recién empieza',
    notice: 'Todavía no llegás a las 10 sesiones del resumen',
    button: 'Invitar a entrenar',
    footer:
      'Cuando llegues a 10 sesiones vas a tener tu resumen del año, con una tarjeta por cada cosa que hiciste.',
  },
  buttons: {
    share: 'Compartir',
    shareAgain: 'Compartir de nuevo',
    earned: `Sumaste ✦${YEAR_CARD_AURA}`,
  },
  /** «Mi momento · 2 de 5». */
  screenTitle: (title: string, index: number, total: number): string =>
    `${title} · ${index} de ${total}`,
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
