/**
 * Pieza que trajo a la persona a la página de invitación (fase 224, plan 10, D-03).
 *
 * Misma regla que `public-invitation-rules.ts` de la API (`normalizeActivationPiece`): el `kind` tiene
 * que estar en `PIECE_KINDS` y el `ref` ser un entero entre 0 y `PIECE_REF_MAX`. La pieza se
 * registra, no se muestra. Los parámetros del link los puede escribir cualquiera: acá solo se
 * valida la forma, y lo peor que puede pasar es que la medición quede con una pieza inventada.
 *
 * Hoja sin dependencias de la app, testeable en node.
 */
import { PIECE_KINDS, type PieceKind } from 'src/modules/share/types'

export interface InvitationPiece {
  kind: PieceKind
  ref: number
}

/** Tope de `piece_ref` en la API (columna `int` con signo). */
export const PIECE_REF_MAX = 2147483647

/** vue-router entrega `string | string[]`: se toma el primer valor. */
function firstValue(value: unknown): unknown {
  return Array.isArray(value) ? value[0] : value
}

function findKind(kind: unknown): PieceKind | null {
  if (typeof kind !== 'string') return null
  return PIECE_KINDS.find((k) => k === kind) ?? null
}

function validRef(ref: unknown): number | null {
  if (typeof ref !== 'number' || !Number.isInteger(ref)) return null
  if (ref < 0 || ref > PIECE_REF_MAX) return null
  return ref
}

/**
 * Lee la pieza de `utm_campaign` y `utm_content` (`<kind>-<ref>`, p. ej. `week-20261207`). La
 * invitación simple es `invite-0`. Cualquier otra forma devuelve null.
 */
export function pieceFromQuery(campaign: unknown, content: unknown): InvitationPiece | null {
  const kind = findKind(firstValue(campaign))
  const rawContent = firstValue(content)
  if (!kind || typeof rawContent !== 'string') return null
  const prefix = `${kind}-`
  if (!rawContent.startsWith(prefix)) return null
  const digits = rawContent.slice(prefix.length)
  if (!/^\d{1,10}$/.test(digits)) return null
  const ref = validRef(Number(digits))
  return ref === null ? null : { kind, ref }
}

/** Valida una pieza que viene del storage (puede haber sido editada): la forma o null. */
export function parseStoredPiece(raw: unknown): InvitationPiece | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { kind, ref } = raw as { kind?: unknown; ref?: unknown }
  const validKind = findKind(kind)
  const validRefValue = validRef(ref)
  if (!validKind || validRefValue === null) return null
  return { kind: validKind, ref: validRefValue }
}
