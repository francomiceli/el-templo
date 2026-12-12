import {
  MEDAL_ORDER,
  achievementDatoOf,
  achievementFamilyOf,
  medalKeyOfFamily,
  podiumPeriodOfRef,
} from './achievement-types'
import type {
  AchievementMedals,
  AchievementPodiumItem,
  AchievementStepMedal,
  AchievementsData,
  MedalKey,
} from './achievement-types'
import type { PendingPiece } from './piece-spec'
import type { PieceContent } from './types'

// Fase 226 (plan 10): las palabras de las hazañas. Una sola fuente para las cuatro pantallas que
// las nombran (la barra de Mi Templo, «Mis hazañas», el aviso y la pieza que se comparte), para que
// digan exactamente lo mismo con los números reales del alumno.
//
// D-15: cada moneda dice su estado y lo que falta para el próximo escalón, ganada o no; los números
// los manda el servidor (`missing`, `nextStep`, `step`) y acá solo se convierten en frases.
// D-24: los cuatro nombres y los tipos que van arriba son los de Franco.
//
// Hechos en el servidor, palabras en la app: el servidor manda números y códigos; este archivo es
// el único que los escribe en español. Puro: sin DOM, sin red, sin efectos.
//
// El podio muestra el ÚLTIMO que ganó el alumno y no «esta semana vas 5.º»: esa frase pediría leer
// el Olimpo en vivo (decisión del planificador, a confirmar en el UAT).
//
// D-18: el monto del Aura de compartir NUNCA se escribe a mano: llega de `auraPerShare` del
// servidor, y con null no se promete nada (T-226-25).
//
// D-02 y D-03: solo hay palabras para las cuatro hazañas de D-01. No existen textos para Aura con
// escalones ni para ninguna otra familia: las claves salen siempre de `MEDAL_ORDER`.

/** D-24: los nombres de las cuatro monedas. */
export const ACHIEVEMENT_NAMES: Record<MedalKey, string> = {
  tenure: 'La Histórica',
  sessions: 'La Tenaz',
  specials: 'La Aventurera',
  podium: 'La Olímpica',
}

/** El tipo de cada moneda, que va arriba de su nombre. */
export const ACHIEVEMENT_KIND_LABELS: Record<MedalKey, string> = {
  tenure: 'Antigüedad',
  sessions: 'Sesiones',
  specials: 'Actividades especiales',
  podium: 'Podio',
}

/** Qué cuenta cada moneda (textos del sketch 059). */
export const ACHIEVEMENT_DESCRIPTIONS: Record<MedalKey, string> = {
  tenure: 'Tu tiempo en El Templo. Sube a los 3 meses, a los 6, al año y después cada año.',
  sessions: 'Los días que entrenaste. Escalones: 25, 50, 100, 150 y 200.',
  specials: 'Una por cada actividad especial de la grilla a la que fuiste.',
  podium:
    'Cada vez que quedás entre los 3 primeros de tu sede en el Olimpo, por Aura sumada de la semana o del mes.',
}

export const MIS_HAZANAS_TITLE = 'Mis hazañas'

export const MIS_HAZANAS_INTRO =
  'Las cuatro hazañas de El Templo. Las que todavía no tenés quedan en gris: tocá cualquiera para ver qué te falta.'

/** D-11: las sesiones se cuentan desde que existe el registro (solo en sesiones). */
export const SESSIONS_SINCE_NOTE = 'Contamos desde mayo de 2026'

const NOTICE_KICKER = 'NUEVA HAZAÑA'
const NOTICE_LATER = 'Ahora no'
const SHARE_LABEL = 'Compartir'
const PIECE_MESSAGE_LEAD = 'Mirá mi hazaña en El Templo.'

// ─── Utilidades ──────────────────────────────────────────────────────────────

function plural(n: number, one: string, many: string): string {
  return n === 1 ? one : many
}

/** Un monto de Aura que se puede prometer: entero positivo que llegó del servidor. */
function auraOrNull(aura: number | null): number | null {
  return aura !== null && Number.isFinite(aura) && aura > 0 ? aura : null
}

const MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const

const MONTHS_SHORT = [
  'ENE',
  'FEB',
  'MAR',
  'ABR',
  'MAY',
  'JUN',
  'JUL',
  'AGO',
  'SEP',
  'OCT',
  'NOV',
  'DIC',
] as const

interface IsoDay {
  y: number
  m: number
  d: number
}

/** Partes de un `YYYY-MM-DD`, sin pasar por `Date` (no hay zona horaria que lo mueva de día). */
function isoParts(iso: string): IsoDay | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (match === null) return null
  const m = Number(match[2])
  if (m < 1 || m > 12) return null
  return { y: Number(match[1]), m, d: Number(match[3]) }
}

function dayMonthText(iso: string): string {
  const p = isoParts(iso)
  return p === null ? iso : `${p.d} de ${MONTHS[p.m - 1]}`
}

function monthName(iso: string): string {
  const p = isoParts(iso)
  return p === null ? iso : (MONTHS[p.m - 1] ?? iso)
}

/** Suma días a un `YYYY-MM-DD` con `Date.UTC` (cruza mes y año sin sorpresas). */
function addDays(iso: string, days: number): string | null {
  const p = isoParts(iso)
  if (p === null) return null
  const date = new Date(Date.UTC(p.y, p.m - 1, p.d + days))
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(date.getUTCDate()).padStart(2, '0')
  return `${date.getUTCFullYear()}-${mm}-${dd}`
}

// ─── Qué monedas se ven ──────────────────────────────────────────────────────

/**
 * Las monedas que se muestran, en el orden de `MEDAL_ORDER`. Sin `podiumsEnabled` (gamificación
 * apagada) no hay podio: con el Aura apagada no existe esa moneda. La usan la barra, «Mis hazañas»
 * y la demo.
 */
export function visibleMedals(data: AchievementsData): MedalKey[] {
  return MEDAL_ORDER.filter((key) => key !== 'podium' || data.podiumsEnabled)
}

// ─── Antigüedad ──────────────────────────────────────────────────────────────

/** D-04: meses hasta el año y años (enteros) después. */
export function tenureText(months: number): string {
  if (months < 12) return `${months} ${plural(months, 'mes', 'meses')}`
  const years = Math.floor(months / 12)
  return `${years} ${plural(years, 'año', 'años')}`
}

/** Lo que va en la contramarca de la moneda de antigüedad (en minúscula, como en el sketch). */
export function tenureFace(months: number): { value: string; unit: string } {
  if (months < 12) return { value: String(months), unit: plural(months, 'mes', 'meses') }
  const years = Math.floor(months / 12)
  return { value: String(years), unit: plural(years, 'año', 'años') }
}

/** «el año» para el escalón de 12 meses, «los 6 meses» o «los 3 años» para el resto. */
function tenureTarget(nextStep: number): string {
  if (nextStep === 12) return 'el año'
  if (nextStep < 12) return `los ${nextStep} meses`
  return `los ${Math.floor(nextStep / 12)} años`
}

// ─── Lo que dice cada moneda ─────────────────────────────────────────────────

/** Si la moneda ya se ganó (tiene escalón, o tiene al menos una especial o un podio). */
function isEarned(key: MedalKey, medals: AchievementMedals): boolean {
  switch (key) {
    case 'tenure':
      return medals.tenure.step !== null
    case 'sessions':
      return medals.sessions.step !== null
    case 'specials':
      return medals.specials.count > 0
    case 'podium':
      return medals.podium.count > 0
  }
}

/**
 * Lo que se lee en la contramarca de la moneda (`countParts` del sketch). Antigüedad en meses o
 * años, sesiones el escalón, especiales y podio `×` la cantidad (D-06, D-07). Sin ganar: `×0` en
 * las cuatro (D-09).
 */
export function coinFace(
  key: MedalKey,
  medals: AchievementMedals,
): { value: string; unit: string } {
  if (!isEarned(key, medals)) return { value: '×0', unit: '' }
  switch (key) {
    case 'tenure':
      return tenureFace(medals.tenure.step ?? 0)
    case 'sessions':
      return { value: String(medals.sessions.step), unit: '' }
    case 'specials':
      return { value: `×${medals.specials.count}`, unit: '' }
    case 'podium':
      return { value: `×${medals.podium.count}`, unit: '' }
  }
}

/** Lo que recibe `coinMetalOf`: el escalón (antigüedad, sesiones) o la cantidad (especiales, podio). */
export function coinMetalValue(key: MedalKey, medals: AchievementMedals): number | null {
  if (!isEarned(key, medals)) return null
  switch (key) {
    case 'tenure':
      return medals.tenure.step
    case 'sessions':
      return medals.sessions.step
    case 'specials':
      return medals.specials.count
    case 'podium':
      return medals.podium.count
  }
}

/** El estado de la moneda: lo que lleva el alumno. */
export function medalStatus(key: MedalKey, medals: AchievementMedals): string {
  switch (key) {
    case 'tenure':
      return `${tenureText(medals.tenure.months)} en El Templo`
    case 'sessions': {
      const { count, step } = medals.sessions
      const base = `${count} ${plural(count, 'sesión', 'sesiones')}`
      return step === null ? base : `${base} · escalón de ${step}`
    }
    case 'specials': {
      const { count } = medals.specials
      if (count === 0) return 'Todavía no fuiste a ninguna'
      return `${count} ${plural(count, 'actividad especial', 'actividades especiales')}`
    }
    case 'podium': {
      const { count } = medals.podium
      if (count === 0) return 'Todavía sin podio'
      return `${count} ${plural(count, 'podio', 'podios')} en tu sede`
    }
  }
}

/** «Último: 2.º de la semana del 30 de noviembre» / «Último: 1.º del mes de noviembre». */
function lastPodiumText(item: AchievementPodiumItem): string {
  const place = podiumPlace(item.place)
  if (item.kind === 'week') {
    return `Último: ${place} de la semana del ${dayMonthText(item.start)}`
  }
  return `Último: ${place} del mes de ${monthName(item.start)}`
}

/**
 * Lo que le falta para el próximo escalón (D-15), con los números del servidor. Null si ya tiene
 * el último escalón. En el podio no hay escalón: sin podios invita a sumar Aura; con podios dice
 * el último.
 */
export function medalMissing(key: MedalKey, medals: AchievementMedals): string | null {
  switch (key) {
    case 'tenure': {
      const { nextStep, missing } = medals.tenure
      if (nextStep === null || missing === null) return null
      const lack = missing === 1 ? 'Te falta 1 mes' : `Te faltan ${missing} meses`
      return `${lack} para ${tenureTarget(nextStep)}`
    }
    case 'sessions': {
      const { nextStep, missing } = medals.sessions
      if (nextStep === null || missing === null) return null
      const lack = missing === 1 ? 'Te falta 1 sesión' : `Te faltan ${missing} sesiones`
      return `${lack} para las ${nextStep}`
    }
    case 'specials': {
      const { count, nextStep, missing } = medals.specials
      if (nextStep === null || missing === null) return null
      const lack = missing === 1 ? 'Te falta 1' : `Te faltan ${missing}`
      if (count === 0) return `${lack}: anotate en la próxima actividad especial de la grilla`
      return `${lack} para las ${nextStep}`
    }
    case 'podium': {
      const last = medals.podium.recent[0]
      if (medals.podium.count === 0) {
        return 'Sumá Aura en la semana para entrar a los 3 primeros de tu sede'
      }
      return last === undefined ? null : lastPodiumText(last)
    }
  }
}

/** Porcentaje entero del camino entre el escalón actual (o 0) y el siguiente. */
function stepPercent(current: number, medal: AchievementStepMedal): number | null {
  if (medal.nextStep === null) return medal.step === null ? null : 100
  const from = medal.step ?? 0
  const span = medal.nextStep - from
  if (span <= 0) return null
  const pct = Math.floor(((current - from) / span) * 100)
  return Math.min(100, Math.max(0, pct))
}

/**
 * Cuánto de la barra se llena (0 a 100). Null en el podio, que no lleva barra. Con el último
 * escalón alcanzado, 100.
 */
export function medalProgress(key: MedalKey, medals: AchievementMedals): number | null {
  switch (key) {
    case 'tenure':
      return stepPercent(medals.tenure.months, medals.tenure)
    case 'sessions':
      return stepPercent(medals.sessions.count, medals.sessions)
    case 'specials':
      return stepPercent(medals.specials.count, medals.specials)
    case 'podium':
      return null
  }
}

/** D-11: la aclaración «desde mayo de 2026» va SOLO en sesiones (las especiales no llevan fecha). */
export function medalNote(key: MedalKey): string | null {
  return key === 'sessions' ? SESSIONS_SINCE_NOTE : null
}

// ─── Compartir ───────────────────────────────────────────────────────────────

/**
 * El botón de compartir y el «+N» que se muestra al lado. El monto viene del servidor (D-18):
 * sin monto, o ya compartida, no hay «+N».
 */
export function shareCaption(
  shared: boolean,
  aura: number | null,
): { label: string; pick: string | null } {
  const amount = auraOrNull(aura)
  return { label: SHARE_LABEL, pick: shared || amount === null ? null : `+${amount}` }
}

/** «Ya sumaste el +2»; null si no hay un monto que decir. */
export function sharedNote(aura: number | null): string | null {
  const amount = auraOrNull(aura)
  return amount === null ? null : `Ya sumaste el +${amount}`
}

// ─── Podios ──────────────────────────────────────────────────────────────────

export function podiumTitle(item: AchievementPodiumItem): string {
  return item.kind === 'week' ? 'Podio de la semana' : 'Podio del mes'
}

/**
 * «del 30 de noviembre al 6 de diciembre» o, dentro del mismo mes, «del 16 al 22 de noviembre»
 * (semana); «de noviembre de 2026» (mes).
 */
export function podiumPeriodText(item: AchievementPodiumItem): string {
  return periodText(item.kind, item.start, item.end)
}

/**
 * El período en minúscula, armado desde las fechas (`YYYY-MM-DD`): «del 16 al 22 de noviembre»,
 * «del 30 de noviembre al 6 de diciembre» (semana) o «de noviembre de 2026» (mes). Lo comparten el
 * podio y el aviso de semana y mes (fase 227).
 */
export function periodText(kind: 'week' | 'month', start: string, end: string): string {
  if (kind === 'week') {
    const a = isoParts(start)
    const b = isoParts(end)
    if (a !== null && b !== null && a.y === b.y && a.m === b.m) {
      return `del ${a.d} al ${dayMonthText(end)}`
    }
    return `del ${dayMonthText(start)} al ${dayMonthText(end)}`
  }
  const p = isoParts(start)
  return p === null ? start : `de ${MONTHS[p.m - 1]} de ${p.y}`
}

/** El puesto: «1.º», «2.º», «3.º». */
export function podiumPlace(place: number): string {
  return `${place}.º`
}

/**
 * Pie de la pieza de podio: «AURA SUMADA · 30 NOV AL 6 DIC» (semana) o «AURA SUMADA · NOVIEMBRE
 * 2026» (mes). Sale solo del `ref`; cadena vacía si no es un podio.
 */
export function podiumFootText(ref: number): string {
  const period = podiumPeriodOfRef(ref)
  if (period === null) return ''
  const a = isoParts(period.start)
  if (a === null) return ''
  if (period.kind === 'month') {
    return `AURA SUMADA · ${MONTHS[a.m - 1]?.toUpperCase()} ${a.y}`
  }
  const end = addDays(period.start, 6)
  const b = end === null ? null : isoParts(end)
  if (b === null) return ''
  return `AURA SUMADA · ${a.d} ${MONTHS_SHORT[a.m - 1]} AL ${b.d} ${MONTHS_SHORT[b.m - 1]}`
}

// ─── El aviso ────────────────────────────────────────────────────────────────

export interface NoticeCopy {
  kicker: 'NUEVA HAZAÑA'
  title: string
  name: string
  body: string
  note: string | null
  later: 'Ahora no'
}

/** Datos de una hazaña tal como se nombra en el aviso: título y la frase de lo que logró. */
interface Achieved {
  title: string
  achieved: string
}

function achievedOf(key: MedalKey, medals: AchievementMedals, ref: number): Achieved | null {
  const family = achievementFamilyOf(ref)
  if (family === null || medalKeyOfFamily(family) !== key) return null
  const dato = achievementDatoOf(ref)
  if (dato === null) return null
  switch (key) {
    case 'sessions':
      return {
        title: `${dato} ${plural(dato, 'sesión', 'sesiones')}`,
        achieved: `Llegaste a ${dato} ${plural(dato, 'sesión', 'sesiones')} en El Templo.`,
      }
    case 'specials': {
      const what = `${dato} ${plural(dato, 'actividad especial', 'actividades especiales')}`
      return { title: what, achieved: `Fuiste a ${what} de la grilla.` }
    }
    case 'tenure': {
      const what = `${tenureText(dato)} en El Templo`
      return { title: what, achieved: `Cumpliste ${what}.` }
    }
    case 'podium': {
      const item = medals.podium.recent.find((p) => p.ref === ref)
      if (item === undefined) return null
      return {
        title: podiumTitle(item),
        achieved: `Quedaste ${podiumPlace(item.place)} en tu sede por Aura sumada, ${podiumPeriodText(item)}.`,
      }
    }
  }
}

/**
 * Los textos del aviso de una hazaña nueva. Con `aura` null el cuerpo termina en «Compartila.»:
 * no se promete un monto que el servidor no confirmó (D-18, T-226-25). Null si el `ref` no es de
 * esa moneda o, en el podio, no es uno de los del alumno.
 */
export function noticeCopy(
  key: MedalKey,
  medals: AchievementMedals,
  ref: number,
  aura: number | null,
): NoticeCopy | null {
  const achieved = achievedOf(key, medals, ref)
  if (achieved === null) return null
  const ask = auraOrNull(aura) === null ? 'Compartila.' : 'Compartila y sumá Aura.'
  const note = medalNote(key)
  return {
    kicker: NOTICE_KICKER,
    title: achieved.title,
    name: ACHIEVEMENT_NAMES[key],
    body: `${achieved.achieved} ${ask}`,
    note: note === null ? null : `${note}.`,
    later: NOTICE_LATER,
  }
}

// ─── La pieza ────────────────────────────────────────────────────────────────

/** El número grande y su leyenda para el escalón o el podio de un `ref`. */
function pieceHero(
  key: MedalKey,
  medals: AchievementMedals,
  ref: number,
): PieceContent['hero'] | null {
  const dato = achievementDatoOf(ref)
  if (dato === null) return null
  switch (key) {
    case 'sessions':
      return { value: String(dato), unit: 'SESIONES\nEN EL TEMPLO' }
    case 'specials':
      return {
        value: String(dato),
        unit: dato === 1 ? 'ACTIVIDAD\nESPECIAL' : 'ACTIVIDADES\nESPECIALES',
      }
    case 'tenure': {
      const face = tenureFace(dato)
      return { value: face.value, unit: `${face.unit.toUpperCase()}\nEN EL TEMPLO` }
    }
    case 'podium': {
      const item = medals.podium.recent.find((p) => p.ref === ref)
      if (item === undefined) return null
      return {
        value: String(item.place),
        unit: item.kind === 'week' ? 'PODIO\nDE LA SEMANA' : 'PODIO\nDEL MES',
      }
    }
  }
}

/**
 * Contenido de la pieza de una hazaña. Null si el `ref` no es una moneda del alumno que se pueda
 * compartir: solo el escalón actual (su `shareRef`) o un podio de `recent`, y solo si puede
 * compartir (los menores no).
 */
export function achievementPieceContent(ref: number, data: AchievementsData): PieceContent | null {
  if (!data.canShare) return null
  const family = achievementFamilyOf(ref)
  if (family === null) return null
  const key = medalKeyOfFamily(family)
  if (key !== 'podium' && data.medals[key].shareRef !== ref) return null
  const hero = pieceHero(key, data.medals, ref)
  if (hero === null) return null
  return {
    kicker: ACHIEVEMENT_NAMES[key].toUpperCase(),
    hero,
    exercises: [],
    messageLead: PIECE_MESSAGE_LEAD,
  }
}

/** La pieza lista para abrir la pantalla de compartir; null si el `ref` no se puede compartir. */
export function achievementPendingPiece(ref: number, data: AchievementsData): PendingPiece | null {
  const content = achievementPieceContent(ref, data)
  if (content === null) return null
  return { key: { kind: 'achievement', ref }, content, compact: false }
}
