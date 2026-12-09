/**
 * Unit tests del registro de tipos de pieza (fase 223, plan 03b).
 *
 * Puros, sin DB: el validador de `invite` no consulta la base.
 */

import { describe, it, expect } from "vitest";
import {
  INVITE_PIECE_REF,
  getPieceKind,
  pieceAuraAmount,
  registerPieceKind,
  type PieceKindDefinition,
} from "../../src/modules/share/piece-kinds";
import { PIECE_PERIOD_RANK } from "../../src/modules/share/types";
import { SHARE_PIECE_AURA } from "../../src/modules/aura/amounts";

const noDb = null as never;
const noCtx = null as never;

describe("registro de tipos de pieza (fase 223)", () => {
  it("invite esta registrado y acepta solo el ref 0", async () => {
    const def = getPieceKind("invite");
    expect(def).not.toBeNull();
    expect(def?.kind).toBe("invite");
    expect(def?.ledgerDescription).toBe("Compartiste tu invitación");
    expect(await def?.validateRef(noDb, noCtx, 1, INVITE_PIECE_REF)).toBe(true);
    expect(await def?.validateRef(noDb, noCtx, 1, 1)).toBe(false);
    expect(await def?.validateRef(noDb, noCtx, 1, -1)).toBe(false);
  });

  it("week, month, year, achievement y un tipo inventado no estan registrados", () => {
    for (const kind of ["week", "month", "year", "achievement", "cualquiera"]) {
      expect(getPieceKind(kind)).toBeNull();
    }
  });

  it("registrar un tipo ya registrado lanza y deja el original", () => {
    const def: PieceKindDefinition = {
      kind: "invite",
      ledgerDescription: "otra",
      validateRef: async () => true,
    };
    expect(() => registerPieceKind(def)).toThrow(/ya registrado/);
    expect(getPieceKind("invite")?.ledgerDescription).toBe(
      "Compartiste tu invitación",
    );
  });

  it("registerPieceKind devuelve la funcion que lo quita", async () => {
    const unregister = registerPieceKind({
      kind: "week",
      ledgerDescription: "Compartiste tu semana",
      validateRef: async (_db, _ctx, _userId, ref) => ref === 20260105,
    });
    const def = getPieceKind("week");
    expect(def).not.toBeNull();
    expect(await def?.validateRef(noDb, noCtx, 1, 20260105)).toBe(true);
    expect(await def?.validateRef(noDb, noCtx, 1, 20260106)).toBe(false);
    unregister();
    expect(getPieceKind("week")).toBeNull();
  });

  it("quitar dos veces no borra un registro posterior", () => {
    const first = registerPieceKind({
      kind: "month",
      ledgerDescription: "a",
      validateRef: async () => true,
    });
    first();
    const second = registerPieceKind({
      kind: "month",
      ledgerDescription: "b",
      validateRef: async () => true,
    });
    first();
    expect(getPieceKind("month")?.ledgerDescription).toBe("b");
    second();
    expect(getPieceKind("month")).toBeNull();
  });

  it("pieceAuraAmount: semana 2, mes 2 y el resto sin monto", () => {
    expect(pieceAuraAmount("week")).toBe(2);
    expect(pieceAuraAmount("month")).toBe(2);
    expect(pieceAuraAmount("invite")).toBeNull();
    expect(pieceAuraAmount("year")).toBeNull();
    expect(pieceAuraAmount("achievement")).toBeNull();
    expect(SHARE_PIECE_AURA).toEqual({
      invite: null,
      week: 2,
      month: 2,
      year: null,
      achievement: null,
    });
  });

  it("PIECE_PERIOD_RANK: gana el periodo mas largo", () => {
    expect(PIECE_PERIOD_RANK.year).toBeGreaterThan(PIECE_PERIOD_RANK.month);
    expect(PIECE_PERIOD_RANK.month).toBeGreaterThan(PIECE_PERIOD_RANK.week);
    expect(PIECE_PERIOD_RANK.week).toBeGreaterThan(PIECE_PERIOD_RANK.invite);
  });
});
