import type { ExerciseLine } from './year-types'

/**
 * Contrato de una pieza para compartir (fase 223, plan 08).
 *
 * Espejo de `el-templo-api/src/modules/share/types.ts`. Solo tipos y constantes, sin imports de
 * valor. La pieza no lleva el nombre del alumno (D-34) ni la foto (D-13: la foto no entra a
 * ningún objeto que viaje). Desde la 225.1 (D-14) tampoco lleva rutas ni mapa de músculos: lo que
 * acompaña al número grande son las líneas «+ de N» de los ejercicios.
 */

/** Tipos de pieza que se pueden compartir. */
export const PIECE_KINDS = ['invite', 'week', 'month', 'year', 'achievement'] as const

export type PieceKind = (typeof PIECE_KINDS)[number]

/** Identifica una pieza: tipo y `ref` entero (ver el contrato del servidor). */
export interface PieceKey {
  kind: PieceKind
  ref: number
}

/**
 * Contenido que se dibuja de una pieza. Espejo de `PieceContent` de
 * `el-templo-api/src/modules/share/types.ts`: las mismas claves. `exercises` son las líneas
 * «+ de N» de la pieza de semana o de mes (las mismas del resumen del año), vacío en el resto.
 */
export interface PieceContent {
  kicker: string
  hero: { value: string; unit: string }
  exercises: ExerciseLine[]
  /**
   * Solo «Mi semana» y «Mi mes»: las fechas con sesión del período ('YYYY-MM-DD'), para la tira de
   * días de la semana. Opcional: una pieza guardada o un servidor anterior no lo traen.
   */
  days?: string[]
  messageLead: string
}

/**
 * Datos de la línea de invitación. `code` es null si el alumno apagó "Mostrar mi código",
 * `handle` es la cuenta de Instagram de la sede sin "@" (null si no la cargó), `accesses` son
 * las sesiones gratis por invitación que manda el servidor y `compact` acorta la línea (pieza
 * de invitación, que ya dice las sesiones en el número grande).
 */
export interface PieceInvite {
  code: string | null
  handle: string | null
  accesses: number | null
  compact: boolean
}

/** Todo lo que el compositor necesita para dibujar una pieza. */
export interface PieceSpec {
  key: PieceKey
  content: PieceContent
  invite: PieceInvite
  auraOffer: number | null
}

/**
 * Pieza lista para presentar a pantalla completa al abrir la app (D-09). Espejo de `SplashPiece`
 * del servidor (`GET /communications/me/prompt?pieces=1`, variante `share_piece`).
 */
export interface SplashPiece {
  kind: PieceKind
  ref: number
  title: string
  subtitle: string
  content: PieceContent
}

/** Respuesta de `GET /api/members/share/context`. */
export interface ShareContext {
  eligible: boolean
  code: string | null
  shareUrl: string | null
  instagramHandle: string | null
  accessesPerInvitation: number | null
  auraOffer: number | null
}
