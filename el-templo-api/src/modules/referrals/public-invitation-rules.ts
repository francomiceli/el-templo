// Módulo: referrals — reglas puras de la página pública de invitación (fase 224, plan 04)
//
// Hoja sin consultas: solo importa los tipos de pieza de `share/types`.
//
// - D-03: la pieza que trajo al invitado se registra, no se muestra.
// - D-15: las aperturas se cuentan sin ningún dato del visitante.
//
// POR QUÉ 'none' Y 0: la UNIQUE de `invitation_link_opens` incluye
// `piece_kind` y `piece_ref`, y con NULL en una columna de la UNIQUE el upsert
// duplicaría filas. Sin pieza (o con una pieza inválida) se guarda
// `piece_kind = 'none'` y `piece_ref = 0`.
import { PIECE_KINDS, type PieceKind } from "../share/types";

/** Código de invitación válido: `PREFIJO-XXXX`, en mayúsculas, hasta 24. */
export const PUBLIC_CODE_PATTERN = /^[A-Z0-9-]{1,24}$/;

/** Tipo de pieza que se guarda cuando la apertura no trae una pieza válida. */
export const OPEN_PIECE_NONE = "none";

/** Tope de `piece_ref` (columna `int` con signo). */
export const PIECE_REF_MAX = 2147483647;

/**
 * Normaliza un código crudo (de la URL o del body): recorta, pasa a mayúsculas
 * y exige el patrón. Cualquier otra cosa devuelve null.
 */
export function normalizePublicCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return PUBLIC_CODE_PATTERN.test(code) ? code : null;
}

export interface PublicBranchInput {
  publicName: string | null;
  name: string;
  isVirtual: boolean;
  isActive: boolean;
}

/**
 * Sede por su calle para una página pública. Usa SOLO `publicName`: el nombre
 * interno (`name`, p. ej. "Sede Centro") nunca sale a una página pública. Sin
 * `publicName`, sede virtual o inactiva: null.
 */
export function publicBranchLabel(branch: PublicBranchInput): string | null {
  if (branch.isVirtual || !branch.isActive) return null;
  const label = branch.publicName?.trim();
  return label ? label : null;
}

export interface PiecePair {
  pieceKind: PieceKind;
  pieceRef: number;
}

/**
 * Pieza para la activación: par válido o null (sin caer a 'none').
 * `kind` debe estar en `PIECE_KINDS` y `ref` ser un entero entre 0 y
 * `PIECE_REF_MAX`.
 */
export function normalizeActivationPiece(
  kind: unknown,
  ref: unknown,
): PiecePair | null {
  if (typeof kind !== "string") return null;
  const found = PIECE_KINDS.find((k) => k === kind);
  if (!found) return null;
  if (typeof ref !== "number" || !Number.isInteger(ref)) return null;
  if (ref < 0 || ref > PIECE_REF_MAX) return null;
  return { pieceKind: found, pieceRef: ref };
}

/**
 * Pieza para contar una apertura: el par válido o `{ 'none', 0 }`.
 */
export function normalizeOpenPiece(
  kind: unknown,
  ref: unknown,
): { pieceKind: string; pieceRef: number } {
  return (
    normalizeActivationPiece(kind, ref) ?? {
      pieceKind: OPEN_PIECE_NONE,
      pieceRef: 0,
    }
  );
}
