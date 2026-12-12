// Module: share — registro de tipos de pieza (fase 223, plan 03b)
//
// Un tipo de pieza sin validador registrado no existe para el servidor. Si el
// endpoint aceptara cualquier `(kind, ref)`, un alumno cobraría Aura con
// referencias inventadas (T-223-10). Cada tipo declara cómo comprobar que el
// `ref` es real y del alumno que lo pide. En la 223 queda registrado SOLO
// `invite`; la 225 suma `year` (year-piece.ts), la 226 suma `achievement`
// (achievement-piece.ts) y la 227 suma `week` y `month` (period-piece.ts). Desde la 227 están
// registrados todos los tipos del catálogo.

import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../db/schema";
import type { TenantContext } from "../shared/tenant";
import { SHARE_PIECE_AURA } from "../aura/amounts";
import type { PieceKind } from "./types";
import { registerAchievementPiece } from "./achievement-piece";
import { registerPeriodPieces } from "./period-piece";
import { registerYearPiece } from "./year-piece";

type DbInstance = MySql2Database<typeof schema>;

/** La invitación es una sola por alumno: su `ref` es siempre 0. */
export const INVITE_PIECE_REF = 0;

export interface PieceKindDefinition {
  kind: PieceKind;
  /** Texto del movimiento de Aura ("Compartiste tu ..."). */
  ledgerDescription: string;
  /**
   * Si compartir ESA pieza suma Aura. Opcional: sin definirla, el monto de
   * `pieceAuraAmount(kind)` rige para todos los `ref` (fase 225: la entrada del
   * resumen del año, ref 20260, no suma).
   */
  awardsAura?: (ref: number) => boolean;
  /** true solo si el `ref` existe y pertenece a ese alumno en ese gimnasio. */
  validateRef(
    db: DbInstance,
    ctx: TenantContext,
    userId: number,
    ref: number,
  ): Promise<boolean>;
}

const registry = new Map<string, PieceKindDefinition>();

/**
 * Registra un tipo de pieza. Lanza si ya estaba. Devuelve la función que lo
 * quita (para los tests y para las fases 225 a 227).
 */
export function registerPieceKind(def: PieceKindDefinition): () => void {
  if (registry.has(def.kind)) {
    throw new Error(`Tipo de pieza ya registrado: ${def.kind}`);
  }
  registry.set(def.kind, def);
  return () => {
    if (registry.get(def.kind) === def) registry.delete(def.kind);
  };
}

/**
 * SOLO para tests. Pone `def` en el lugar de lo que hubiera para ese tipo y devuelve la función que
 * deja el registro como estaba (o borra el tipo si no había nada). Existe porque los tipos reales
 * están todos registrados y `registerPieceKind` lanza si el tipo ya está: un test que necesita un
 * validador de mentira para `week` o `month` no puede usarla.
 */
export function replacePieceKindForTests(def: PieceKindDefinition): () => void {
  const before = registry.get(def.kind);
  registry.set(def.kind, def);
  return () => {
    if (registry.get(def.kind) !== def) return;
    if (before === undefined) registry.delete(def.kind);
    else registry.set(def.kind, before);
  };
}

/** La definición del tipo, o null si no está registrado (el servidor lo rechaza). */
export function getPieceKind(kind: string): PieceKindDefinition | null {
  return registry.get(kind) ?? null;
}

/** Aura por compartir esa pieza. null = no suma. */
export function pieceAuraAmount(kind: PieceKind): number | null {
  return SHARE_PIECE_AURA[kind];
}

registerPieceKind({
  kind: "invite",
  ledgerDescription: "Compartiste tu invitación",
  validateRef: async (_db, _ctx, _userId, ref) => ref === INVITE_PIECE_REF,
});

// El tipo `year` vive en su archivo. Se registra con una función llamada desde acá
// (no con un efecto de importación): `year-piece.ts` importa este módulo y un
// registro en su cuerpo chocaría con el ciclo de inicialización.
registerYearPiece();
// Igual con `achievement` (fase 226): su archivo importa este módulo, así que se registra desde
// acá y no con un efecto de importación.
registerAchievementPiece();
// Igual con `week` y `month` (fase 227): su archivo importa este módulo, así que se registran desde
// acá y no con un efecto de importación.
registerPeriodPieces();
