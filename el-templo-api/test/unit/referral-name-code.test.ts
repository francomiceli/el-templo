/**
 * Fase 223 Plan 01 (D-26): regla pura del código NOMBRE-APELLIDO
 * (`referrals/name-code.ts`). Sin base de datos.
 */
import { describe, it, expect } from "vitest";
import {
  NAME_CODE_MAX_SUFFIX,
  NAME_CODE_PART_MAX,
  SURNAME_PARTICLES,
  buildNameCodeBase,
  nextFreeNameCode,
  slugWord,
} from "../../src/modules/referrals/name-code";

describe("slugWord", () => {
  it.each([
    ["José", "JOSE"],
    ["Muñoz", "MUNOZ"],
    ["O'Connor", "OCONNOR"],
    ["ÁÉÍÓÚ", "AEIOU"],
    ["  ana  ", "ANA"],
    ["李", ""],
    ["", ""],
  ])("%j pasa a %j", (raw, expected) => {
    expect(slugWord(raw)).toBe(expected);
  });
});

describe("buildNameCodeBase", () => {
  it.each<[string, string | null, string | null, string]>([
    ["nombre y apellido simples", "Franco", "Miceli", "FRANCO-MICELI"],
    [
      "primer nombre, primer apellido, sin tildes ni ñ",
      "José María",
      "Muñoz Pérez",
      "JOSE-MUNOZ",
    ],
    ["partícula unida al apellido", "Ana", "De Luca", "ANA-DELUCA"],
    ["varias partículas unidas", "Ana", "de la Torre", "ANA-DELATORRE"],
    [
      "tope de 10 por parte",
      "Maximiliano",
      "Fernandezlargo",
      "MAXIMILIAN-FERNANDEZL",
    ],
    ["apóstrofo se descarta", "Sofía", "O'Connor", "SOFIA-OCONNOR"],
    [
      "apellido compuesto con guion usa el primero",
      "Sofía",
      "García-López",
      "SOFIA-GARCIA",
    ],
    ["espacios de más", "  juan  pablo ", "  pérez ", "JUAN-PEREZ"],
    ["apellido solo de partículas", "Ana", "De", "ANA-DE"],
    ["apellido de varias partículas solas", "Ana", "de la", "ANA-DELA"],
    ["mayúsculas ya normalizadas", "ANA", "PAZ", "ANA-PAZ"],
  ])("%s", (_caso, first, last, expected) => {
    expect(buildNameCodeBase(first, last)).toBe(expected);
  });

  it.each<[string, string | null, string | null]>([
    ["apellido null", "Ana", null],
    ["apellido vacío", "Ana", ""],
    ["apellido solo guion", "Ana", " - "],
    ["nombre null", null, "Paz"],
    ["nombre vacío", "", "Paz"],
    ["nombre en otro alfabeto", "李", "Paz"],
    ["apellido en otro alfabeto", "Ana", "王"],
  ])("devuelve null con %s", (_caso, first, last) => {
    expect(buildNameCodeBase(first, last)).toBeNull();
  });

  it("todo resultado no nulo cumple el formato", () => {
    const pares: Array<[string, string]> = [
      ["Franco", "Miceli"],
      ["José María", "Muñoz Pérez"],
      ["Ana", "de la Torre"],
      ["Maximiliano", "Fernandezlargo"],
      ["Sofía", "García-López"],
      ["Ana", "De"],
    ];
    for (const [first, last] of pares) {
      const code = buildNameCodeBase(first, last);
      expect(code, `${first} ${last}`).toMatch(
        /^[A-Z0-9]{1,10}-[A-Z0-9]{1,10}$/,
      );
    }
  });

  it("las partículas están en mayúsculas y sin tildes", () => {
    for (const particle of SURNAME_PARTICLES) {
      expect(particle).toBe(slugWord(particle));
    }
  });
});

describe("nextFreeNameCode", () => {
  it("devuelve la base si está libre", () => {
    expect(nextFreeNameCode("ANA-PAZ", new Set())).toBe("ANA-PAZ");
  });

  it("agrega -2 si la base está tomada", () => {
    expect(nextFreeNameCode("ANA-PAZ", new Set(["ANA-PAZ"]))).toBe("ANA-PAZ-2");
  });

  it("agrega -3 si la base y -2 están tomados", () => {
    const taken = new Set(["ANA-PAZ", "ANA-PAZ-2"]);
    expect(nextFreeNameCode("ANA-PAZ", taken)).toBe("ANA-PAZ-3");
  });

  it("ignora códigos de otras bases", () => {
    expect(nextFreeNameCode("ANA-PAZ", new Set(["ANA-PAZO", "ANA-PA"]))).toBe(
      "ANA-PAZ",
    );
  });

  it("devuelve null cuando la base y los sufijos -2 a -99 están tomados", () => {
    const taken = new Set<string>(["ANA-PAZ"]);
    for (let n = 2; n <= NAME_CODE_MAX_SUFFIX; n++) taken.add(`ANA-PAZ-${n}`);
    expect(nextFreeNameCode("ANA-PAZ", taken)).toBeNull();
  });

  it("devuelve el último sufijo posible cuando solo queda libre -99", () => {
    const taken = new Set<string>(["ANA-PAZ"]);
    for (let n = 2; n < NAME_CODE_MAX_SUFFIX; n++) taken.add(`ANA-PAZ-${n}`);
    expect(nextFreeNameCode("ANA-PAZ", taken)).toBe("ANA-PAZ-99");
  });

  it("una base de 21 caracteres con sufijo -99 mide 24 o menos", () => {
    const base = buildNameCodeBase("Maximiliano", "Fernandezlargo");
    expect(base).not.toBeNull();
    if (base === null) return;
    expect(base).toHaveLength(NAME_CODE_PART_MAX * 2 + 1);
    const taken = new Set<string>([base]);
    for (let n = 2; n < NAME_CODE_MAX_SUFFIX; n++) taken.add(`${base}-${n}`);
    const code = nextFreeNameCode(base, taken);
    expect(code).toBe(`${base}-99`);
    expect(code?.length).toBeLessThanOrEqual(24);
  });
});
