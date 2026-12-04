/**
 * 2026-12-03: plausibilidad de la fecha de nacimiento (src/modules/members/date-of-birth.ts).
 * Bordes exactos con una fecha fija de "hoy": la regla compara cadenas, sin reloj.
 */
import { describe, it, expect } from "vitest";
import {
  DOB_MESSAGES,
  dateOfBirthProblem,
  isRealIsoDate,
} from "../../src/modules/members/date-of-birth";

const TODAY = "2026-12-03";

describe("isRealIsoDate", () => {
  it("acepta fechas reales y rechaza las que no existen o tienen otro formato", () => {
    expect(isRealIsoDate("1990-05-15")).toBe(true);
    expect(isRealIsoDate("2000-02-29")).toBe(true);
    expect(isRealIsoDate("1990-02-29")).toBe(false);
    expect(isRealIsoDate("1990-02-31")).toBe(false);
    expect(isRealIsoDate("1990-13-01")).toBe(false);
    expect(isRealIsoDate("26-04-28")).toBe(false);
    expect(isRealIsoDate("15/05/1990")).toBe(false);
  });
});

describe("dateOfBirthProblem", () => {
  it("los casos de prod: el año del alta como año de nacimiento", () => {
    expect(dateOfBirthProblem("2026-04-28", TODAY)).toBe(DOB_MESSAGES.tooYoung);
    expect(dateOfBirthProblem("2026-12-02", TODAY)).toBe(DOB_MESSAGES.tooYoung);
    expect(dateOfBirthProblem("2024-09-25", TODAY)).toBe(DOB_MESSAGES.tooYoung);
  });

  it("futura, inexistente y años absurdos", () => {
    expect(dateOfBirthProblem("2026-12-04", TODAY)).toBe(DOB_MESSAGES.future);
    expect(dateOfBirthProblem("1990-02-31", TODAY)).toBe(DOB_MESSAGES.invalid);
    expect(dateOfBirthProblem("1111-01-01", TODAY)).toBe(DOB_MESSAGES.tooOld);
    expect(dateOfBirthProblem("0984-06-10", TODAY)).toBe(DOB_MESSAGES.tooOld);
  });

  it("borde de 10 años: cumple hoy pasa, mañana no", () => {
    expect(dateOfBirthProblem("2016-12-03", TODAY)).toBeNull();
    expect(dateOfBirthProblem("2016-12-04", TODAY)).toBe(DOB_MESSAGES.tooYoung);
  });

  it("borde de 110 años: 110 pasa, 111 no", () => {
    expect(dateOfBirthProblem("1915-12-04", TODAY)).toBeNull();
    expect(dateOfBirthProblem("1915-12-03", TODAY)).toBe(DOB_MESSAGES.tooOld);
  });

  it("un menor real (13 o más) y un adulto pasan", () => {
    expect(dateOfBirthProblem("2013-06-07", TODAY)).toBeNull();
    expect(dateOfBirthProblem("1990-05-15", TODAY)).toBeNull();
  });

  it("hoy 29 de febrero: el borde cae en 28 de febrero", () => {
    expect(dateOfBirthProblem("2018-02-28", "2028-02-29")).toBeNull();
    expect(dateOfBirthProblem("2018-03-01", "2028-02-29")).toBe(DOB_MESSAGES.tooYoung);
  });
});
