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
import { yearRef } from "../../src/modules/share/year-summary-rules";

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

  it("week, month, achievement y un tipo inventado no estan registrados", () => {
    for (const kind of ["week", "month", "achievement", "cualquiera"]) {
      expect(getPieceKind(kind)).toBeNull();
    }
  });

  it("year esta registrado (fase 225) con su texto de libro", () => {
    const def = getPieceKind("year");
    expect(def).not.toBeNull();
    expect(def?.kind).toBe("year");
    expect(def?.ledgerDescription).toBe("Compartiste tu resumen del año");
  });

  it("year: la entrada (ref 20260) no suma Aura y las cinco tarjetas si", () => {
    const awards = getPieceKind("year")?.awardsAura;
    expect(awards).toBeDefined();
    expect(awards?.(yearRef(0))).toBe(false);
    for (const n of [1, 2, 3, 4, 5]) {
      expect(awards?.(yearRef(n)), `tarjeta ${n}`).toBe(true);
    }
    expect(yearRef(0)).toBe(20260);
  });

  it("year: un ref mal formado se rechaza sin tocar la base", async () => {
    const def = getPieceKind("year");
    // Otro año, n mayor que 5, negativo y no entero: ninguno llega a consultar la base
    // (noDb lanzaria si lo hiciera).
    for (const ref of [2025 * 10 + 1, 20266, 20269, 20271, -1, 1, 20261.5]) {
      expect(await def?.validateRef(noDb, noCtx, 1, ref), String(ref)).toBe(
        false,
      );
    }
    // La entrada es valida para todo alumno elegible, sin consultar nada.
    expect(await def?.validateRef(noDb, noCtx, 1, yearRef(0))).toBe(true);
  });

  it("invite y el resto de tipos sin awardsAura usan el monto del tipo", () => {
    expect(getPieceKind("invite")?.awardsAura).toBeUndefined();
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

  it("pieceAuraAmount: semana 2, mes 2, año 2 y el resto sin monto", () => {
    expect(pieceAuraAmount("week")).toBe(2);
    expect(pieceAuraAmount("month")).toBe(2);
    expect(pieceAuraAmount("year")).toBe(2);
    expect(pieceAuraAmount("invite")).toBeNull();
    expect(pieceAuraAmount("achievement")).toBeNull();
    expect(SHARE_PIECE_AURA).toEqual({
      invite: null,
      week: 2,
      month: 2,
      year: 2,
      achievement: null,
    });
  });

  it("PIECE_PERIOD_RANK: gana el periodo mas largo", () => {
    expect(PIECE_PERIOD_RANK.year).toBeGreaterThan(PIECE_PERIOD_RANK.month);
    expect(PIECE_PERIOD_RANK.month).toBeGreaterThan(PIECE_PERIOD_RANK.week);
    expect(PIECE_PERIOD_RANK.week).toBeGreaterThan(PIECE_PERIOD_RANK.invite);
  });
});
