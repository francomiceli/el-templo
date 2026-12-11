import type { ExerciseLine } from './year-types'

/**
 * Contrato de una pieza para compartir (fase 223, plan 08).
 *
 * Espejo de `el-templo-api/src/modules/share/types.ts`. Solo tipos y constantes, sin imports de
 * valor. La pieza no lleva el nombre del alumno (D-34) ni la foto (D-13: la foto no entra a
 * ningún objeto que viaje), y las zonas resaltadas del mapa se derivan siempre de las rutas
 * listadas (D-36), por eso no hay un campo aparte para ellas.
 */

/** Tipos de pieza que se pueden compartir. */
export const PIECE_KINDS = ['invite', 'week', 'month', 'year', 'achievement'] as const

export type PieceKind = (typeof PIECE_KINDS)[number]

/** D-36: la pieza nunca lista más de 4 rutas. */
export const MAX_PIECE_ROUTES = 4

/** Identifica una pieza: tipo y `ref` entero (ver el contrato del servidor). */
export interface PieceKey {
  kind: PieceKind
  ref: number
}

/** Una ruta de la pieza, con sus zonas (slugs de la figura). */
export interface PieceRoute {
  label: string
  zones: string[]
}

/** Contenido que se dibuja de una pieza. */
export interface PieceContent {
  kicker: string
  hero: { value: string; unit: string }
  routes: PieceRoute[]
  /**
   * Las líneas «+ de N» de la pieza de semana o de mes, las mismas del resumen del año: el
   * servidor ya las manda y `routes` ya no llega. Queda opcional hasta que se borre `routes`, en
   * el mismo cambio que actualiza todos los datos de prueba.
   */
  exercises?: ExerciseLine[]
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
