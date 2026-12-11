/**
 * Unit tests del registro de proveedores del aviso a pantalla completa (fase 223, plan 07).
 *
 * Puros, sin DB: el registro y la elección de la pieza no consultan la base.
 */

import { describe, it, expect } from "vitest";
import {
  hasSplashProviders,
  pickSplashCandidate,
  registerSplashProvider,
} from "../../src/modules/share/splash-providers";
import type { PieceKind, SplashPiece } from "../../src/modules/share/types";

function piece(kind: PieceKind, ref: number): SplashPiece {
  return {
    kind,
    ref,
    title: "Título",
    subtitle: "Subtítulo",
    content: {
      kicker: "Tu semana",
      hero: { value: "4", unit: "sesiones" },
      exercises: [{ family: "pullUps", unit: "reps", atLeast: 15 }],
      messageLead: "Mirá lo que hice",
    },
  };
}

describe("proveedores del aviso de pieza (fase 223)", () => {
  it("sin proveedores registrados, hasSplashProviders es false", () => {
    expect(hasSplashProviders()).toBe(false);
  });

  it("una lista vacía no da candidata", () => {
    expect(pickSplashCandidate([], new Set())).toBeNull();
  });

  it("entre semana y mes gana el mes", () => {
    const winner = pickSplashCandidate(
      [piece("week", 20260105), piece("month", 202601)],
      new Set(),
    );
    expect(winner?.kind).toBe("month");
  });

  it("entre mes y año gana el año", () => {
    const winner = pickSplashCandidate(
      [piece("year", 2025), piece("month", 202601)],
      new Set(),
    );
    expect(winner?.kind).toBe("year");
  });

  it("ignora las piezas ya presentadas", () => {
    const presented = new Set(["month:202601"]);
    const winner = pickSplashCandidate(
      [piece("month", 202601), piece("week", 20260105)],
      presented,
    );
    expect(winner?.kind).toBe("week");
  });

  it("si todas ya se presentaron no da candidata", () => {
    const winner = pickSplashCandidate(
      [piece("month", 202601)],
      new Set(["month:202601"]),
    );
    expect(winner).toBeNull();
  });

  it("una pieza presentada es por (tipo, ref): otra del mismo tipo sí se ofrece", () => {
    const winner = pickSplashCandidate(
      [piece("month", 202601), piece("month", 202602)],
      new Set(["month:202601"]),
    );
    expect(winner?.ref).toBe(202602);
  });

  it("a igual período gana la de ref más alto", () => {
    const winner = pickSplashCandidate(
      [piece("week", 20260105), piece("week", 20260112)],
      new Set(),
    );
    expect(winner?.ref).toBe(20260112);
  });

  it("no modifica la lista que recibe", () => {
    const list = [piece("week", 20260105), piece("year", 2025)];
    pickSplashCandidate(list, new Set());
    expect(list.map((p) => p.kind)).toEqual(["week", "year"]);
  });

  it("registrar dos veces el mismo tipo lanza y la función devuelta lo quita", () => {
    const provider = async () => null;
    const unregister = registerSplashProvider("week", provider);
    try {
      expect(hasSplashProviders()).toBe(true);
      expect(() => registerSplashProvider("week", provider)).toThrow();
    } finally {
      unregister();
    }
    expect(hasSplashProviders()).toBe(false);
    const again = registerSplashProvider("week", provider);
    again();
  });
});
