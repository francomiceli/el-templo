/**
 * Unit tests de `referralCodeSearchTerm` (fase 224, plan 08, D-13).
 * Sin base de datos: decide si lo escrito en el buscador tiene forma de código.
 */

import { describe, it, expect } from "vitest";
import { referralCodeSearchTerm } from "../../src/modules/members/referral-code-search";

describe("referralCodeSearchTerm", () => {
  it("pasa a mayúsculas un código en minúsculas", () => {
    expect(referralCodeSearchTerm("fran-7k2q")).toBe("FRAN-7K2Q");
  });

  it("recorta los espacios de los costados", () => {
    expect(referralCodeSearchTerm(" FRAN-7K2Q ")).toBe("FRAN-7K2Q");
  });

  it("deja igual un código ya en mayúsculas", () => {
    expect(referralCodeSearchTerm("FRAN-7K2Q")).toBe("FRAN-7K2Q");
  });

  it("sin guion no es un código (nombre o DNI)", () => {
    expect(referralCodeSearchTerm("Franco")).toBeNull();
    expect(referralCodeSearchTerm("30111222")).toBeNull();
  });

  it("con un espacio adentro no es un código", () => {
    expect(referralCodeSearchTerm("FRAN 7K2Q")).toBeNull();
    expect(referralCodeSearchTerm("FRAN- 7K2Q")).toBeNull();
  });

  it("con menos de 3 caracteres no es un código", () => {
    expect(referralCodeSearchTerm("a-")).toBeNull();
    expect(referralCodeSearchTerm("-")).toBeNull();
    expect(referralCodeSearchTerm("")).toBeNull();
  });

  it("con más de 24 caracteres no es un código", () => {
    expect(referralCodeSearchTerm(`FRAN-${"A".repeat(20)}`)).toBeNull();
    expect(referralCodeSearchTerm(`FRAN-${"A".repeat(19)}`)).toBe(
      `FRAN-${"A".repeat(19)}`,
    );
  });

  it("con símbolos no es un código", () => {
    expect(referralCodeSearchTerm("FRAN-7K2Q%")).toBeNull();
    expect(referralCodeSearchTerm("fran_7k2q-x")).toBeNull();
    expect(referralCodeSearchTerm("Ñandú-7K2Q")).toBeNull();
  });
});
