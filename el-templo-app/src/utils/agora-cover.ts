import {
  AGORA_COPY,
  AGORA_COVER_COPY,
  coverEmptyParts,
  coverGapParts,
  coverGroupName,
  coverLeadParts,
  coverNoAuraParts,
  coverPlaceAria,
  coverPlaceHead,
  coverSharedFirst,
  coverTitle,
  coverTopLabel,
  meOtherBranch,
  rankLabel,
  seeAllEncuentros,
  seeAllShort,
} from 'src/constants/agora-copy'
import type { AgoraListStatus } from 'src/stores/useAgoraStore'
import type { OlimpoAccess, OlimpoBoardData, OlimpoBoardEntry, OlimpoRow } from 'src/types/agora'
import { attendeeName } from 'src/utils/attendees-view'
import { formatAura } from 'src/utils/aura-format'
import { olimpoGateView } from 'src/utils/olimpo-view'
import type { OlimpoGateAction } from 'src/utils/olimpo-view'

/**
 * La portada de Ágora (sketch 048, variante D) como función pura: recibe la respuesta del Olimpo de
 * `GET /api/members/aura/olimpo?tabla=mes&periodo=esta` y devuelve qué dibujar. Sin Vue, sin stores, sin reloj.
 *
 * Reglas (README del sketch, secciones 3 y "Rondas 2 y 3"):
 * - Dibuja lo que manda el servidor, en su orden: los tres primeros son `board.rows[0..2]` tal como llegan.
 *   Los puestos y las Auras salen del servidor; acá solo se cuenta cuántos alumnos comparten un puesto cuando
 *   no entran todos en la tarjeta.
 * - "A cuánto estás" usa solo `me.above` (puesto y Aura, nunca quién es).
 * - Quien no puede ver el Olimpo (oculto, menor, sin plan) no ve puestos, nombres ni su propio número: solo el cartel.
 */

/** Cuántos de los primeros muestra la tarjeta. */
export const COVER_PLACES = 3

/** Tabla y período que pide la portada (la tabla del mes, el mes en curso). La sede la elige el servidor. */
export const COVER_REQUEST = { table: 'mes', period: 'esta' } as const

/** Un trozo de texto: lo fuerte va en negrita ("**2 de Aura**"). */
export interface CoverTextPart {
  text: string
  strong: boolean
}

export interface CoverFace {
  photoUrl: string | null
  firstName: string
  lastInitial: string | null
}

export type CoverPlace =
  | { empty: true; rankText: string }
  | {
      empty: false
      rankText: string
      /** "Martina G.", "Vos" o "21 alumnos". */
      name: string
      /** Una cara, o hasta tres cuando el lugar lo comparte más gente de la que se muestra. */
      faces: CoverFace[]
      group: boolean
      isMe: boolean
      auraText: string
      aria: string
    }

export interface AgoraCoverBoardView {
  kind: 'board'
  title: string
  /** El número grande; `null` si no hay uno que mostrar (equipo, o mirando la sede de otro lado). */
  auraText: string | null
  /** Atenuado: todavía no sumó Aura este mes. */
  auraMuted: boolean
  /** "Vas 34.º en Mario Bravo." (lo fuerte del texto), o `null`. */
  head: string | null
  /** La segunda frase de "tu lugar". */
  sub: CoverTextPart[]
  /** Va primero: el dibujo de fondo es el laurel en vez del templo. */
  leader: boolean
  /** "Este mes en Mario Bravo". */
  topLabel: string
  places: CoverPlace[]
  cta: string
  aria: string
}

export interface AgoraCoverGateView {
  kind: 'gate'
  title: string
  body: string
  /** `null` = el cartel no tiene botón (menores): la tarjeta no es tocable. */
  cta: string | null
  action: OlimpoGateAction | null
  aria: string
}

export type AgoraCoverView = AgoraCoverBoardView | AgoraCoverGateView

export interface AgoraCoverInput {
  access: OlimpoAccess
  /** `null` mientras no llegó la lista. */
  board: OlimpoBoardData | null
  /** Nombre de la sede que mira (el servidor elige la del alumno). */
  scopeName: string | null
  /** Primer día del mes que mira ("YYYY-MM-DD"), de `periods`. */
  monthStart: string | null
  /** Nunca abrió la portada en este teléfono. */
  firstVisit: boolean
}

const MONTH_FMT = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', month: 'long' })

/** "diciembre" a partir del primer día del mes que manda el servidor; `null` si la fecha no se entiende. */
export function monthNameFromStart(start: string | null): string | null {
  if (!start) return null
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(start)
  if (!match) return null
  return MONTH_FMT.format(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
}

function plain(text: string): CoverTextPart {
  return { text, strong: false }
}

function parts([before, strong, after]: [string, string, string]): CoverTextPart[] {
  return [plain(before), { text: strong, strong: true }, plain(after)]
}

function faceOf(row: OlimpoRow): CoverFace {
  return { photoUrl: row.photoUrl, firstName: row.firstName, lastInitial: row.lastInitial }
}

/**
 * Los tres primeros, como llegan. Si el último lugar de un puesto lo comparte más gente de la que entra en la
 * tarjeta (los que no se ven entre los 10 y los que quedaron fuera por el corte), ese lugar dice "N alumnos"
 * con hasta tres caras en vez de un nombre.
 */
function topPlaces(board: OlimpoBoardData): CoverPlace[] {
  const shown = board.rows.slice(0, COVER_PLACES)
  const places: CoverPlace[] = []
  for (let i = 0; i < COVER_PLACES; i++) {
    const row = shown[i]
    if (!row) {
      places.push({ empty: true, rankText: rankLabel(i + 1) })
      continue
    }
    const sameShown = shown.filter((r) => r.rank === row.rank).length
    const lastOfRank = shown.map((r) => r.rank).lastIndexOf(row.rank) === i
    const inList = board.rows.filter((r) => r.rank === row.rank)
    const cutMore = board.cut && board.cut.aura === row.aura ? board.cut.more : 0
    // Los del mismo puesto que no tienen lugar propio en la tarjeta.
    const hidden = inList.length + cutMore - sameShown
    if (lastOfRank && hidden > 0) {
      const name = coverGroupName(hidden + 1)
      places.push({
        empty: false,
        rankText: rankLabel(row.rank),
        name,
        faces: inList.slice(sameShown - 1, sameShown + 2).map(faceOf),
        group: true,
        isMe: false,
        auraText: formatAura(row.aura),
        aria: coverPlaceAria({ rank: row.rank, name, aura: row.aura, group: true }),
      })
      continue
    }
    const name = attendeeName(row)
    places.push({
      empty: false,
      rankText: rankLabel(row.rank),
      name,
      faces: [faceOf(row)],
      group: false,
      isMe: row.isMe,
      auraText: formatAura(row.aura),
      aria: coverPlaceAria({ rank: row.rank, name, aura: row.aura, group: false }),
    })
  }
  return places
}

interface Place {
  auraText: string | null
  auraMuted: boolean
  head: string | null
  sub: CoverTextPart[]
}

/** "Tu lugar": el número grande y las dos frases de abajo. */
function myPlace(board: OlimpoBoardData, scope: string, firstVisit: boolean): Place {
  const me = board.me
  // Quien mira es del equipo: no tiene lugar propio.
  if (me === null) return { auraText: null, auraMuted: false, head: null, sub: [] }
  if (me.kind === 'otra_sede') {
    return {
      auraText: null,
      auraMuted: false,
      head: meOtherBranch(me.branchName ?? ''),
      sub: [],
    }
  }
  const intro = [plain(AGORA_COVER_COPY.intro)]
  if (me.kind === 'puesto' && me.rank !== null) {
    let sub: CoverTextPart[]
    if (me.rank === 1) {
      // El Aura de quien le sigue es la de la primera fila con otro puesto.
      const next = board.rows.find((r) => r.rank > 1)
      if (me.tiedWith > 0) sub = [plain(coverSharedFirst(me.tiedWith))]
      else if (next) sub = parts(coverLeadParts(me.aura - next.aura))
      else sub = [plain(AGORA_COVER_COPY.aloneSub)]
    } else if (me.above) {
      sub = parts(coverGapParts(me.above.aura - me.aura))
    } else {
      sub = [plain(AGORA_COVER_COPY.keepAddingSub)]
    }
    return {
      auraText: formatAura(me.aura),
      auraMuted: false,
      head: coverPlaceHead(me.rank, scope),
      sub: firstVisit ? intro : sub,
    }
  }
  // Sin Aura este mes: en una sede vacía la frase le dice qué lugar le espera; con gente, qué le falta.
  if (board.rows.length === 0) {
    return {
      auraText: formatAura(0),
      auraMuted: true,
      head: AGORA_COVER_COPY.emptyHead,
      sub: parts(coverEmptyParts(scope)),
    }
  }
  return {
    auraText: formatAura(0),
    auraMuted: true,
    head: AGORA_COVER_COPY.noAuraHead,
    sub: firstVisit ? intro : parts(coverNoAuraParts()),
  }
}

/**
 * Lo que dibuja la tarjeta del Olimpo. `null` mientras no hay nada que dibujar (no llegó la respuesta, o llegó
 * con acceso pero sin lista).
 */
export function buildAgoraCover(input: AgoraCoverInput): AgoraCoverView | null {
  if (!input.access.canSee) {
    const gate = olimpoGateView(input.access.reason)
    if (!gate) return null
    return {
      kind: 'gate',
      title: gate.title,
      body: gate.body,
      cta: gate.cta,
      action: gate.action,
      aria: `${gate.title}. ${gate.body}${gate.cta ? ` ${gate.cta}.` : ''}`,
    }
  }
  const board = input.board
  if (!board) return null

  const scope = input.scopeName ?? AGORA_COVER_COPY.scopeFallback
  const month = monthNameFromStart(input.monthStart)
  const place = myPlace(board, scope, input.firstVisit)
  const places = topPlaces(board)
  const title = board.me === null ? AGORA_COVER_COPY.staffTitle : coverTitle(month)
  const topLabel = coverTopLabel(scope)

  const spoken: string[] = [title]
  if (place.auraText !== null) spoken.push(`${place.auraText} de Aura.`)
  if (place.head) spoken.push(place.head)
  if (place.sub.length > 0) spoken.push(place.sub.map((p) => p.text).join(''))
  spoken.push(`${topLabel}:`)
  for (const p of places) {
    if (!p.empty) spoken.push(`${p.aria}.`)
  }
  spoken.push(AGORA_COVER_COPY.cta)

  return {
    kind: 'board',
    title,
    auraText: place.auraText,
    auraMuted: place.auraMuted,
    head: place.head,
    sub: place.sub,
    leader: board.me?.kind === 'puesto' && board.me.rank === 1,
    topLabel,
    places,
    cta: AGORA_COVER_COPY.cta,
    aria: spoken.join(' '),
  }
}

/**
 * Enlace del rótulo ENCUENTROS (sketch 050): "Ver los 2" (más de un próximo) o "Ya pasaron" (hay pasados).
 * El texto es corto porque el rótulo ya dice de qué; el nombre accesible es el largo.
 */
export function coverEncuentrosLink(
  upcomingCount: number,
  pastCount: number,
): { text: string; aria: string } | null {
  if (upcomingCount > 1) {
    return { text: seeAllShort(upcomingCount), aria: seeAllEncuentros(upcomingCount) }
  }
  if (pastCount > 0) return { text: AGORA_COVER_COPY.seePastShort, aria: AGORA_COPY.pastTitle }
  return null
}

export type CoverCardState = 'loading' | 'error' | 'ready'

/**
 * Qué dibuja el lugar de la tarjeta: la tarjeta (`ready`), el esqueleto o el aviso de que no se pudo cargar.
 * Un error solo cuenta si no hay nada que dibujar: con la tarjeta armada no se la cambia por un cartel.
 */
export function coverCardState(input: {
  view: AgoraCoverView | null
  /** Ya llegó la primera respuesta del Olimpo (con ella viene el acceso). */
  metaLoaded: boolean
  /** Estado de la primera carga del Olimpo. */
  olimpoStatus: AgoraListStatus
  /** Estado de la lista del mes que pidió la portada (`undefined` si todavía no se pidió). */
  boardStatus: OlimpoBoardEntry['status'] | undefined
}): CoverCardState {
  if (input.view) return 'ready'
  const failed = input.metaLoaded
    ? input.boardStatus === 'error'
    : input.olimpoStatus === 'error'
  return failed ? 'error' : 'loading'
}
