/**
 * Frases del día (fase 199, D-12): copia de las frases ACTIVAS del TV
 * (`el-templo-admin/src/utils/pdf/quotes.ts` `QUOTES`, tanda vigente desde 2026-12, once frases).
 * NO incluye `RETIRED_QUOTES`. Si cambian en el TV, copiar de nuevo (fuente única
 * vía API diferida).
 *
 * Cada frase es una lista de `segments` (tramo normal o `gold`); el espacio entre
 * tramos viaja dentro del `text`. Las comillas van como escapes \u201C / \u201D.
 *
 * Dos vistas sobre la misma tanda:
 * - `SESSION_QUOTES` + `quoteOfTheDay`: formato del TV, para la frase del día de Mi Templo.
 *   `SESSION_QUOTES` sigue siendo copia LITERAL del TV (autores con punto final).
 * - `QUOTES` / `getQuoteForBlock`: adaptador a la interfaz `Quote` vieja para el
 *   reproductor de sesión (DayPlayer, GoalPlanSession y CelebrationScreen), que no se tocó.
 *   La pantalla entre bloques (TransitionScreen) ya no lleva frase (fase 197, sketch 018).
 *
 * El autor se MUESTRA sin punto final en la app (UAT D9): `displayAuthor` se aplica en
 * `segmentsToQuote` (reproductor) y en `quoteOfTheDay` (Mi Templo). El TV no se toca y
 * el texto de las frases conserva su puntuación.
 */
import { parseDateParts } from 'src/utils/tz'

export interface QuoteSegment {
  text: string
  gold?: boolean
}

export interface SessionQuote {
  segments: QuoteSegment[]
  author: string
}

/** Interfaz que consume el reproductor de sesión. */
export interface Quote {
  /** Texto antes del primer tramo dorado (incluye la comilla de apertura) */
  text: string
  /** Desde el primer tramo dorado hasta el final */
  goldText: string
  /** Autor de la frase */
  author: string
}

/** Tanda vigente del TV (copia literal, mismo orden). */
export const SESSION_QUOTES: SessionQuote[] = [
  {
    segments: [
      { text: '\u201CLA FORTUNA FAVORECE A ' },
      { text: 'LOS AUDACES.\u201D', gold: true },
    ],
    author: 'Virgilio.',
  },
  {
    segments: [{ text: '\u201C¿ME ATREVO A ' }, { text: 'ALTERAR EL UNIVERSO?\u201D', gold: true }],
    author: 'T. S. Eliot.',
  },
  {
    segments: [
      { text: '\u201CINTENTA OTRA VEZ. FALLA OTRA VEZ. ' },
      { text: 'FALLA MEJOR.\u201D', gold: true },
    ],
    author: 'Samuel Beckett.',
  },
  {
    segments: [
      { text: '\u201CREALIZA TUS ACCIONES ABANDONANDO EL APEGO, ' },
      { text: 'SERENO ANTE EL ÉXITO Y EL FRACASO.\u201D', gold: true },
    ],
    author: 'Bhagavad Gita.',
  },
  {
    segments: [
      { text: '\u201CQUIEN VENCE A LOS DEMÁS TIENE FUERZA; ' },
      { text: 'QUIEN SE VENCE A SÍ MISMO ES PODEROSO.\u201D', gold: true },
    ],
    author: 'Lao-Tsé.',
  },
  {
    segments: [
      { text: '\u201CHAY MÁS RAZÓN EN TU CUERPO ' },
      { text: 'QUE EN TU MEJOR SABIDURÍA.\u201D', gold: true },
    ],
    author: 'Friedrich Nietzsche.',
  },
  {
    segments: [
      { text: '\u201CDELANTE DE LA EXCELENCIA, ' },
      { text: 'LOS DIOSES PUSIERON EL SUDOR.\u201D', gold: true },
    ],
    author: 'Hesíodo.',
  },
  {
    segments: [
      { text: '\u201CEL FUEGO PRUEBA EL ORO; ' },
      { text: 'LA ADVERSIDAD, A LOS FUERTES.\u201D', gold: true },
    ],
    author: 'Séneca.',
  },
  {
    segments: [
      { text: '\u201CMIL DÍAS DE PRÁCTICA PARA FORJAR, ' },
      { text: 'DIEZ MIL PARA PULIR.\u201D', gold: true },
    ],
    author: 'Miyamoto Musashi.',
  },
  {
    segments: [
      { text: '\u201CQUE ALGO SEA DIFÍCIL ' },
      { text: 'DEBE SER UNA RAZÓN MÁS PARA HACERLO.\u201D', gold: true },
    ],
    author: 'Rainer Maria Rilke.',
  },
  {
    segments: [
      { text: '\u201CCUANTO MÁS DÉBIL ES EL CUERPO, MÁS MANDA; ' },
      { text: 'CUANTO MÁS FUERTE, MÁS OBEDECE.\u201D', gold: true },
    ],
    author: 'Jean-Jacques Rousseau.',
  },
]

/*
 * Rotación: espejo del TV, mismo orden de rotación (permutación determinística
 * por hash, sin azar) para que la app y las pantallas de la sede muestren la
 * misma frase el mismo paso.
 */
function quoteHash(x: number): number {
  let h = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

function rotationOrder(n: number): number[] {
  const idxs: number[] = []
  for (let i = 0; i < n; i++) idxs.push(i)
  // Desempate por índice para que el orden sea totalmente determinístico aun si
  // dos hashes coincidieran.
  idxs.sort((a, b) => quoteHash(a) - quoteHash(b) || a - b)
  return idxs
}

export function rotationIndex(step: number, n: number): number {
  if (n <= 0) return 0
  const order = rotationOrder(n)
  const k = ((Math.floor(step) % n) + n) % n
  return order[k]
}

/** Autor tal como se muestra en la app: sin el punto final de la copia del TV ("T. S. Eliot." -> "T. S. Eliot"). */
export function displayAuthor(author: string): string {
  return author.trim().replace(/\.+$/, '')
}

/**
 * Adaptador al formato `Quote` del reproductor de sesión: `text` = tramos antes
 * del primer `gold`, `goldText` = desde el primer `gold` hasta el final. Sin
 * ningún `gold`, todo va a `text`.
 */
export function segmentsToQuote(q: SessionQuote): Quote {
  const firstGold = q.segments.findIndex((s) => s.gold === true)
  if (firstGold === -1) {
    return {
      text: q.segments.map((s) => s.text).join(''),
      goldText: '',
      author: displayAuthor(q.author),
    }
  }
  return {
    text: q.segments
      .slice(0, firstGold)
      .map((s) => s.text)
      .join(''),
    goldText: q.segments
      .slice(firstGold)
      .map((s) => s.text)
      .join(''),
    author: displayAuthor(q.author),
  }
}

/**
 * Adaptador para el reproductor de sesión: DayPlayer, GoalPlanSession y
 * CelebrationScreen siguen leyendo `Quote`.
 */
export const QUOTES: Quote[] = SESSION_QUOTES.map(segmentsToQuote)

/**
 * `SESSION_QUOTES` con el autor listo para mostrar. Se calcula una sola vez para que
 * `quoteOfTheDay` devuelva siempre la misma referencia por frase (estable para Vue).
 */
const DISPLAY_SESSION_QUOTES: SessionQuote[] = SESSION_QUOTES.map((q) => ({
  ...q,
  author: displayAuthor(q.author),
}))

/** Días desde 1970-01-01 de un "YYYY-MM-DD" (aritmética UTC, sin zona local). */
function daysSinceEpoch(dateStr: string): number {
  const { y, m, d } = parseDateParts(dateStr)
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000)
}

/**
 * Frase del día para una fecha "YYYY-MM-DD" (la del día en la zona de la sede).
 * Pura: no lee el reloj, así que es estable todo el día en esa zona. El autor sale sin
 * punto final (`displayAuthor`).
 */
export function quoteOfTheDay(dateStr: string): SessionQuote {
  const step = daysSinceEpoch(dateStr)
  return DISPLAY_SESSION_QUOTES[rotationIndex(step, DISPLAY_SESSION_QUOTES.length)]!
}

/**
 * Deterministically select a quote for a block transition.
 *
 * Uses modulo arithmetic on blockIndex + dayOffset to provide variety
 * across different blocks and different days while remaining deterministic
 * (same inputs always return the same quote).
 *
 * @param blockIndex - 0-based index of the completed block
 * @param dayOffset - Optional offset for daily variety (e.g., day-of-week number)
 * @returns A Quote object
 */
export function getQuoteForBlock(blockIndex: number, dayOffset = 0): Quote {
  const index = (blockIndex + dayOffset * 3) % QUOTES.length
  return QUOTES[Math.abs(index)]!
}

/**
 * Parte un texto en palabras que conservan el espacio que las sigue ("Hola  mundo" →
 * ["Hola ", " ", "mundo"]), para la entrada palabra por palabra de la frase del día.
 * Sin lookbehind (`split(/(?<=\s)/)`): Safari lo soporta recién desde 16.4 y la app
 * apunta a iOS 15; esbuild lo pasaba a `new RegExp` y tiraba al ejecutarse.
 */
export function splitWordsKeepingSpaces(text: string): string[] {
  return text.match(/\S*\s|\S+/g) ?? []
}
