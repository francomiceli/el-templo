/**
 * Unit tests del registro de tipos de pieza (fase 223, plan 03b).
 *
 * Puros, sin DB: el validador de `invite` no consulta la base.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  INVITE_PIECE_REF,
  getPieceKind,
  pieceAuraAmount,
  registerPieceKind,
  replacePieceKindForTests,
  type PieceKindDefinition,
} from "../../src/modules/share/piece-kinds";
import { PIECE_PERIOD_RANK } from "../../src/modules/share/types";
import { SHARE_PIECE_AURA } from "../../src/modules/aura/amounts";
import {
  YEAR_CARD_COUNT,
  yearRef,
  type YearSummaryFacts,
} from "../../src/modules/share/year-summary-rules";
import {
  branchToday,
  loadYearSummary,
} from "../../src/modules/share/year-summary";

// La validación del `year` recalcula con el resumen: se mockea la lectura (el resto es real).
vi.mock("../../src/modules/share/year-summary", () => ({
  branchToday: vi.fn(async () => "2026-12-10"),
  loadYearSummary: vi.fn(),
}));

// Fase 227: las piezas `week` y `month` reales no se registran en este archivo, así los casos del
// registro genérico siguen teniendo esos dos tipos libres (su registro real se prueba en
// `share-period-piece.test.ts`).
vi.mock("../../src/modules/share/period-piece", () => ({
  registerPeriodPieces: vi.fn(() => () => undefined),
}));

function factsWithCards(ns: number[]): YearSummaryFacts {
  return {
    year: 2026,
    sessions: 40,
    reachedFloor: true,
    entry: "presentation",
    tenure: null,
    cards: ns.map((n) => ({
      n,
      ref: 20260 + n,
    })) as unknown as YearSummaryFacts["cards"],
  };
}

const noDb = null as never;
const noCtx = null as never;

describe("registro de tipos de pieza (fase 223)", () => {
  beforeEach(() => {
    vi.mocked(loadYearSummary).mockReset();
    vi.mocked(branchToday).mockClear();
  });

  it("invite esta registrado y acepta solo el ref 0", async () => {
    const def = getPieceKind("invite");
    expect(def).not.toBeNull();
    expect(def?.kind).toBe("invite");
    expect(def?.ledgerDescription).toBe("Compartiste tu invitación");
    expect(await def?.validateRef(noDb, noCtx, 1, INVITE_PIECE_REF)).toBe(true);
    expect(await def?.validateRef(noDb, noCtx, 1, 1)).toBe(false);
    expect(await def?.validateRef(noDb, noCtx, 1, -1)).toBe(false);
  });

  it("week, month y un tipo inventado no estan registrados", () => {
    for (const kind of ["week", "month", "cualquiera"]) {
      expect(getPieceKind(kind)).toBeNull();
    }
  });

  it("achievement esta registrado (fase 226) con su texto de libro y un ref mal formado se rechaza sin tocar la base", async () => {
    const def = getPieceKind("achievement");
    expect(def).not.toBeNull();
    expect(def?.kind).toBe("achievement");
    expect(def?.ledgerDescription).toBe("Compartiste una hazaña");
    // Sin `awardsAura`: todo ref valido suma (D-18).
    expect(def?.awardsAura).toBeUndefined();
    // Un `db` que lanza si se lo usa: los refs mal formados no deben llegar a la base.
    const throwingDb = new Proxy(
      {},
      {
        get() {
          throw new Error("no debe tocar la base");
        },
      },
    ) as never;
    for (const ref of [1, 0, 2000099, 4261208]) {
      expect(
        await def?.validateRef(throwingDb, noCtx, 1, ref),
        String(ref),
      ).toBe(false);
    }
  });

  it("year esta registrado (fase 225) con su texto de libro", () => {
    const def = getPieceKind("year");
    expect(def).not.toBeNull();
    expect(def?.kind).toBe("year");
    expect(def?.ledgerDescription).toBe("Compartiste tu resumen del año");
  });

  it("year: la entrada (ref 20260) no suma Aura y las seis tarjetas si", () => {
    const awards = getPieceKind("year")?.awardsAura;
    expect(awards).toBeDefined();
    expect(awards?.(yearRef(0))).toBe(false);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      expect(awards?.(yearRef(n)), `tarjeta ${n}`).toBe(true);
    }
    expect(yearRef(0)).toBe(20260);
  });

  it("year: un ref mal formado se rechaza sin tocar la base", async () => {
    const def = getPieceKind("year");
    // Otro año, n mayor que 6, negativo y no entero: ninguno llega a consultar la base.
    for (const ref of [2025 * 10 + 1, 20267, 20269, 20271, -1, 1, 20261.5]) {
      expect(await def?.validateRef(noDb, noCtx, 1, ref), String(ref)).toBe(
        false,
      );
    }
    expect(loadYearSummary).not.toHaveBeenCalled();
    // La entrada es valida para todo alumno elegible, sin consultar nada.
    expect(await def?.validateRef(noDb, noCtx, 1, yearRef(0))).toBe(true);
  });

  it("year: acepta 20261 a 20266 si el alumno tiene esa tarjeta y rechaza la que no tiene", async () => {
    const def = getPieceKind("year");
    expect(YEAR_CARD_COUNT).toBe(6);
    for (const n of [1, 2, 3, 4, 5, 6]) {
      vi.mocked(loadYearSummary).mockResolvedValue(factsWithCards([n]));
      expect(
        await def?.validateRef(noDb, noCtx, 1, yearRef(n)),
        `ref ${n}`,
      ).toBe(true);
      const other = n === 6 ? 5 : n + 1;
      expect(
        await def?.validateRef(noDb, noCtx, 1, yearRef(other)),
        `ref ${other} sin tarjeta`,
      ).toBe(false);
    }
  });

  it("year: la validación pide solo la lectura cara de la tarjeta validada (only)", async () => {
    const def = getPieceKind("year");
    vi.mocked(loadYearSummary).mockResolvedValue(factsWithCards([3, 4]));
    for (const n of [1, 3, 4, 6]) {
      vi.mocked(loadYearSummary).mockClear();
      await def?.validateRef(noDb, noCtx, 1, yearRef(n));
      expect(loadYearSummary).toHaveBeenCalledTimes(1);
      expect(vi.mocked(loadYearSummary).mock.calls[0]?.[4], `n ${n}`).toEqual({
        only: n,
      });
    }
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

  it("replacePieceKindForTests pone el tipo y devuelve la funcion que deja lo de antes", async () => {
    // `week` no tiene nadie registrado en este archivo: la restauracion lo borra.
    const restoreFree = replacePieceKindForTests({
      kind: "week",
      ledgerDescription: "de prueba",
      validateRef: async () => true,
    });
    expect(getPieceKind("week")?.ledgerDescription).toBe("de prueba");
    restoreFree();
    expect(getPieceKind("week")).toBeNull();

    // `invite` ya estaba: la restauracion vuelve a dejar el original.
    const original = getPieceKind("invite");
    const restoreTaken = replacePieceKindForTests({
      kind: "invite",
      ledgerDescription: "otra",
      validateRef: async () => false,
    });
    expect(getPieceKind("invite")?.ledgerDescription).toBe("otra");
    restoreTaken();
    expect(getPieceKind("invite")).toBe(original);
  });

  it("pieceAuraAmount: semana 2, mes 2, año 2, hazaña 2 y la invitación sin monto", () => {
    expect(pieceAuraAmount("week")).toBe(2);
    expect(pieceAuraAmount("month")).toBe(2);
    expect(pieceAuraAmount("year")).toBe(2);
    expect(pieceAuraAmount("invite")).toBeNull();
    expect(pieceAuraAmount("achievement")).toBe(2);
    expect(SHARE_PIECE_AURA).toEqual({
      invite: null,
      week: 2,
      month: 2,
      year: 2,
      achievement: 2,
    });
  });

  it("PIECE_PERIOD_RANK: gana el periodo mas largo", () => {
    expect(PIECE_PERIOD_RANK.year).toBeGreaterThan(PIECE_PERIOD_RANK.month);
    expect(PIECE_PERIOD_RANK.month).toBeGreaterThan(PIECE_PERIOD_RANK.week);
    expect(PIECE_PERIOD_RANK.week).toBeGreaterThan(PIECE_PERIOD_RANK.invite);
  });
});
