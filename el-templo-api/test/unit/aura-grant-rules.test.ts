/**
 * Aura que da el gimnasio (2026-12-08): reglas puras de `aura/grant-rules.ts`.
 * Sin base de datos.
 */
import { describe, it, expect } from "vitest";
import {
  GRANT_MAX_AMOUNT,
  GRANT_MAX_MEMBERS,
  GRANT_REASON_MAX,
  GRANT_REFERENCE,
  dedupeMemberIds,
  grantLedgerText,
  grantPushText,
  grantVoidLedgerText,
  isValidGrantAmount,
  isValidGrantReason,
  normalizeGrantReason,
} from "../../src/modules/aura/grant-rules";

describe("GRANT_REFERENCE", () => {
  it("usa los valores que lee el Olimpo y las etiquetas", () => {
    expect(GRANT_REFERENCE).toEqual({
      grant: "aura_grant",
      void: "aura_grant_void",
    });
  });
});

describe("textos", () => {
  it("el libro dice quién da y el motivo, sin nombrar al staff", () => {
    expect(grantLedgerText("El Templo", "Ganó el desafío")).toBe(
      "El Templo te dio Aura · Ganó el desafío",
    );
  });

  it("el libro se trunca a 255 caracteres", () => {
    const text = grantLedgerText("El Templo", "x".repeat(400));
    expect(text).toHaveLength(255);
    expect(text.startsWith("El Templo te dio Aura · ")).toBe(true);
  });

  it("la anulación nombra al gimnasio", () => {
    expect(grantVoidLedgerText("El Templo")).toBe("Se anuló Aura de El Templo");
  });

  it("la push lleva monto en el título y motivo en el cuerpo", () => {
    expect(grantPushText("El Templo", 20, "Buen mes")).toEqual({
      title: "El Templo te dio 20 de Aura",
      body: "Motivo: Buen mes",
    });
  });
});

describe("límites", () => {
  it("el motivo se recorta y colapsa espacios antes de medirse", () => {
    expect(normalizeGrantReason("  Muy   buen\n mes  ")).toBe("Muy buen mes");
  });

  it("el motivo acepta de 3 a 150 caracteres", () => {
    expect(isValidGrantReason("ab")).toBe(false);
    expect(isValidGrantReason("abc")).toBe(true);
    expect(isValidGrantReason("a".repeat(GRANT_REASON_MAX))).toBe(true);
    expect(isValidGrantReason("a".repeat(GRANT_REASON_MAX + 1))).toBe(false);
  });

  it("la cantidad es un entero de 1 a 10000", () => {
    expect(isValidGrantAmount(0)).toBe(false);
    expect(isValidGrantAmount(-5)).toBe(false);
    expect(isValidGrantAmount(1.5)).toBe(false);
    expect(isValidGrantAmount(1)).toBe(true);
    expect(isValidGrantAmount(GRANT_MAX_AMOUNT)).toBe(true);
    expect(isValidGrantAmount(GRANT_MAX_AMOUNT + 1)).toBe(false);
  });

  it("los ids repetidos se quitan conservando el orden", () => {
    expect(dedupeMemberIds([3, 1, 3, 2, 1])).toEqual([3, 1, 2]);
  });

  it("el tope de alumnos por entrega es 200", () => {
    expect(GRANT_MAX_MEMBERS).toBe(200);
  });
});
