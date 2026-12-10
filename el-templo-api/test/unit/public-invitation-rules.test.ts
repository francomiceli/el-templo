/**
 * Unit tests de las reglas puras de la página pública de invitación
 * (fase 224, plan 04). Sin DB.
 */

import { describe, it, expect } from "vitest";
import {
  normalizePublicCode,
  publicBranchLabel,
  normalizeOpenPiece,
  normalizeActivationPiece,
  OPEN_PIECE_NONE,
  PIECE_REF_MAX,
} from "../../src/modules/referrals/public-invitation-rules";

describe("normalizePublicCode", () => {
  it("recorta y pasa a mayúsculas", () => {
    expect(normalizePublicCode(" fran-7k2q ")).toBe("FRAN-7K2Q");
  });

  it("acepta un código ya normalizado", () => {
    expect(normalizePublicCode("FRAN-7K2Q")).toBe("FRAN-7K2Q");
  });

  it("acepta 24 caracteres", () => {
    expect(normalizePublicCode("A".repeat(24))).toBe("A".repeat(24));
  });

  it("rechaza vacío, espacios y guion bajo", () => {
    expect(normalizePublicCode("")).toBeNull();
    expect(normalizePublicCode("   ")).toBeNull();
    expect(normalizePublicCode("a b")).toBeNull();
    expect(normalizePublicCode("FRAN_7K2Q")).toBeNull();
  });

  it("rechaza más de 24 caracteres", () => {
    expect(normalizePublicCode("A".repeat(25))).toBeNull();
  });

  it("rechaza valores que no son string", () => {
    expect(normalizePublicCode(undefined)).toBeNull();
    expect(normalizePublicCode(null)).toBeNull();
    expect(normalizePublicCode(123)).toBeNull();
    expect(normalizePublicCode({})).toBeNull();
  });
});

describe("publicBranchLabel", () => {
  const base = {
    publicName: "Mario Bravo",
    name: "Sede Centro",
    isVirtual: false,
    isActive: true,
  };

  it("devuelve el nombre público (la calle)", () => {
    expect(publicBranchLabel(base)).toBe("Mario Bravo");
  });

  it("recorta espacios del nombre público", () => {
    expect(publicBranchLabel({ ...base, publicName: "  Juan B. Justo " })).toBe(
      "Juan B. Justo",
    );
  });

  it("sin publicName devuelve null y nunca cae al nombre interno", () => {
    expect(publicBranchLabel({ ...base, publicName: null })).toBeNull();
    expect(publicBranchLabel({ ...base, publicName: "" })).toBeNull();
    expect(publicBranchLabel({ ...base, publicName: "   " })).toBeNull();
  });

  it("sede virtual o inactiva devuelve null", () => {
    expect(publicBranchLabel({ ...base, isVirtual: true })).toBeNull();
    expect(publicBranchLabel({ ...base, isActive: false })).toBeNull();
  });
});

describe("normalizeOpenPiece", () => {
  it("devuelve el par cuando es válido", () => {
    expect(normalizeOpenPiece("week", 20261207)).toEqual({
      pieceKind: "week",
      pieceRef: 20261207,
    });
    expect(normalizeOpenPiece("invite", 0)).toEqual({
      pieceKind: "invite",
      pieceRef: 0,
    });
  });

  it("acepta el tope de ref", () => {
    expect(normalizeOpenPiece("achievement", PIECE_REF_MAX)).toEqual({
      pieceKind: "achievement",
      pieceRef: PIECE_REF_MAX,
    });
  });

  it.each([
    ["kind desconocido", "otra", 1],
    ["ref negativo", "week", -1],
    ["ref no entero", "week", 1.5],
    ["ref mayor al tope", "week", PIECE_REF_MAX + 1],
    ["ref como string", "week", "20261207"],
    ["kind sin ref", "week", undefined],
    ["kind no string", 5, 1],
    ["nada", undefined, undefined],
  ])("%s cae a none y 0", (_label, kind, ref) => {
    expect(normalizeOpenPiece(kind, ref)).toEqual({
      pieceKind: OPEN_PIECE_NONE,
      pieceRef: 0,
    });
  });
});

describe("normalizeActivationPiece", () => {
  it("devuelve el par cuando es válido", () => {
    expect(normalizeActivationPiece("month", 202612)).toEqual({
      pieceKind: "month",
      pieceRef: 202612,
    });
  });

  it.each([
    ["kind desconocido", "otra", 1],
    ["ref negativo", "year", -1],
    ["ref no entero", "year", 2026.5],
    ["ref mayor al tope", "year", PIECE_REF_MAX + 1],
    ["kind sin ref", "year", undefined],
    ["nada", undefined, undefined],
  ])("%s devuelve null (no none)", (_label, kind, ref) => {
    expect(normalizeActivationPiece(kind, ref)).toBeNull();
  });
});
