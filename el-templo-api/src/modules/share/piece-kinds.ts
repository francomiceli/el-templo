// Module: share — registro de tipos de pieza (fase 223, plan 03b)
//
// Un tipo de pieza sin validador registrado no existe para el servidor. Si el
// endpoint aceptara cualquier `(kind, ref)`, un alumno cobraría Aura con
// referencias inventadas (T-223-10). Cada tipo declara cómo comprobar que el
// `ref` es real y del alumno que lo pide. En la 223 queda registrado SOLO
// `invite`; las fases 225 a 227 registran `week`, `month`, `year` y
// `achievement` con `registerPieceKind`.

import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../db/schema";
import type { TenantContext } from "../shared/tenant";
import { SHARE_PIECE_AURA } from "../aura/amounts";
import type { PieceKind } from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** La invitación es una sola por alumno: su `ref` es siempre 0. */
export const INVITE_PIECE_REF = 0;

export interface PieceKindDefinition {
  kind: PieceKind;
  /** Texto del movimiento de Aura ("Compartiste tu ..."). */
  ledgerDescription: string;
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
