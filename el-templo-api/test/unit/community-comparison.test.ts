/**
 * Unit tests de la comparación justa y su marca (fase 231, plan 01, tarea 2).
 *
 * Puro, sin DB: porcentajes y redondeo (D-25, PD-16), ajuste por franjas
 * (D-07, REQ-10, PD-14) y marca "se sostiene" (D-08, P-10, D-12, REQ-11).
 * Las diferencias de los casos son argumentos de funciones puras.
 */

import { describe, it, expect } from "vitest";
import {
  MIN_GROUP_SIZE,
  SUSTAINED_MIN_POINTS,
  SUSTAINED_MIN_POINTS_CUTS,
  compareAdjusted,
  markOf,
  ratio,
  roundHalfUp,
} from "../../src/modules/analytics/community-definitions";

interface Person {
  band: string;
  gives: boolean;
}

const bandOf = (p: Person) => p.band;
const has = (p: Person) => p.gives;

/** `people` personas en la franja `band`, `cases` de ellas con el caso. */
function people(band: string, count: number, cases: number): Person[] {
  return Array.from({ length: count }, (_, i) => ({
    band,
    gives: i < cases,
  }));
}

const BIG = MIN_GROUP_SIZE;
const sizes = (value: number) => [value, value, value, value];

describe("umbrales y mínimo (D-08, P-10, D-12)", () => {
  it("REQ-11: los umbrales son 10 puntos, 8 en los cortes y 30 personas", () => {
    expect(SUSTAINED_MIN_POINTS).toBe(10);
    expect(SUSTAINED_MIN_POINTS_CUTS).toBe(8);
    expect(MIN_GROUP_SIZE).toBe(30);
  });
});

describe("markOf: se sostiene (REQ-11, D-08, P-10)", () => {
  const mark = (
    current: number | null,
    previous: number | null,
    minPoints: number,
    size = BIG,
  ) => markOf({ current, previous, sizes: sizes(size), minPoints });

  it("REQ-11: con umbral 10, 9,9 no se sostiene y 10 sí", () => {
    expect(mark(9.9, 9.9, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(10, 10, SUSTAINED_MIN_POINTS).code).toBe("sustained");
  });

  it("REQ-11: con umbral 8, 7,9 no se sostiene y 8 sí", () => {
    expect(mark(7.9, 7.9, SUSTAINED_MIN_POINTS_CUTS).code).toBe(
      "not_sustained",
    );
    expect(mark(8, 8, SUSTAINED_MIN_POINTS_CUTS).code).toBe("sustained");
  });

  it("REQ-11: 8,5 pasa con el umbral de los cortes y no con el general", () => {
    expect(mark(8.5, 8.5, SUSTAINED_MIN_POINTS_CUTS).code).toBe("sustained");
    expect(mark(8.5, 8.5, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
  });

  it("REQ-11: las dos quincenas tienen que llegar, no alcanza con una (umbral 10)", () => {
    expect(mark(12, 9.9, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(9.9, 12, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(12, 10, SUSTAINED_MIN_POINTS).code).toBe("sustained");
    expect(mark(10, 12, SUSTAINED_MIN_POINTS).code).toBe("sustained");
  });

  it("REQ-11: las dos quincenas tienen que llegar, no alcanza con una (umbral 8)", () => {
    expect(mark(11, 7.9, SUSTAINED_MIN_POINTS_CUTS).code).toBe("not_sustained");
    expect(mark(7.9, 11, SUSTAINED_MIN_POINTS_CUTS).code).toBe("not_sustained");
    expect(mark(8, 11, SUSTAINED_MIN_POINTS_CUTS).code).toBe("sustained");
    expect(mark(11, 8, SUSTAINED_MIN_POINTS_CUTS).code).toBe("sustained");
  });

  it("REQ-11: vale para los dos signos (menos que el resto también se sostiene)", () => {
    expect(mark(-10, -10, SUSTAINED_MIN_POINTS).code).toBe("sustained");
    expect(mark(-9.9, -12, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(-8, -8.4, SUSTAINED_MIN_POINTS_CUTS).code).toBe("sustained");
    expect(mark(-7.9, -9, SUSTAINED_MIN_POINTS_CUTS).code).toBe(
      "not_sustained",
    );
  });

  it("REQ-11: signos opuestos no se sostienen, aunque sean enormes", () => {
    expect(mark(30, -30, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(-30, 30, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(20, -20, SUSTAINED_MIN_POINTS_CUTS).code).toBe("not_sustained");
  });

  it("REQ-11: una quincena en 0 no se sostiene", () => {
    expect(mark(0, 30, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(30, 0, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(0, 0, SUSTAINED_MIN_POINTS_CUTS).code).toBe("not_sustained");
  });

  it("D-25: compara la diferencia ya redondeada: 9,96 es 10,0 y pasa", () => {
    expect(mark(9.96, 9.96, SUSTAINED_MIN_POINTS).code).toBe("sustained");
    expect(mark(9.94, 9.94, SUSTAINED_MIN_POINTS).code).toBe("not_sustained");
    expect(mark(9.95, 12, SUSTAINED_MIN_POINTS).code).toBe("sustained");
    expect(mark(-9.96, -9.96, SUSTAINED_MIN_POINTS).code).toBe("sustained");
    expect(mark(7.95, 7.95, SUSTAINED_MIN_POINTS_CUTS).code).toBe("sustained");
    expect(mark(7.94, 7.94, SUSTAINED_MIN_POINTS_CUTS).code).toBe(
      "not_sustained",
    );
  });

  it("D-25: 0,3 contra 0,2 son 10 puntos y se sostienen, sin error de coma flotante", () => {
    const floatDifference = (0.3 - 0.2) * 100; // 9.999999999999998
    expect(floatDifference).toBeLessThan(10);
    expect(
      mark(floatDifference, floatDifference, SUSTAINED_MIN_POINTS).code,
    ).toBe("sustained");
  });

  it("los textos son 'Se sostiene' y 'No se sostiene'", () => {
    expect(mark(10, 10, SUSTAINED_MIN_POINTS).label).toBe("Se sostiene");
    expect(mark(1, 1, SUSTAINED_MIN_POINTS).label).toBe("No se sostiene");
  });
});

describe("markOf: son muy pocos (REQ-11, D-12, PD-15)", () => {
  const BIG_DIFF = 40;

  it.each([0, 1, 2, 3])(
    "REQ-11: 29 en el tamaño %i da Son muy pocos aunque la diferencia sea grande",
    (position) => {
      const input = [30, 30, 30, 30];
      input[position] = 29;
      const mark = markOf({
        current: BIG_DIFF,
        previous: BIG_DIFF,
        sizes: input,
        minPoints: SUSTAINED_MIN_POINTS,
      });
      expect(mark).toEqual({ code: "few", label: "Son muy pocos" });
    },
  );

  it("REQ-11: 30 en los cuatro tamaños compara", () => {
    const mark = markOf({
      current: BIG_DIFF,
      previous: BIG_DIFF,
      sizes: [30, 30, 30, 30],
      minPoints: SUSTAINED_MIN_POINTS,
    });
    expect(mark.code).toBe("sustained");
    const none = markOf({
      current: 2,
      previous: 2,
      sizes: [30, 30, 30, 30],
      minPoints: SUSTAINED_MIN_POINTS,
    });
    expect(none.code).toBe("not_sustained");
  });

  it("REQ-11: el mínimo vale también con el umbral de los cortes", () => {
    expect(
      markOf({
        current: BIG_DIFF,
        previous: BIG_DIFF,
        sizes: [29, 100, 100, 100],
        minPoints: SUSTAINED_MIN_POINTS_CUTS,
      }).code,
    ).toBe("few");
  });

  it("sin ninguna franja comparable en una quincena (diferencia null) también son muy pocos", () => {
    expect(
      markOf({
        current: null,
        previous: BIG_DIFF,
        sizes: sizes(100),
        minPoints: SUSTAINED_MIN_POINTS,
      }).code,
    ).toBe("few");
    expect(
      markOf({
        current: BIG_DIFF,
        previous: null,
        sizes: sizes(100),
        minPoints: SUSTAINED_MIN_POINTS_CUTS,
      }).code,
    ).toBe("few");
  });
});

describe("roundHalfUp (PD-16, D-25)", () => {
  it("mitad hacia arriba, aunque la coma flotante la guarde apenas abajo", () => {
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
    expect(roundHalfUp(2.675, 2)).toBe(2.68);
    expect(roundHalfUp(12.5, 0)).toBe(13);
    expect(roundHalfUp(0.5, 0)).toBe(1);
    expect(roundHalfUp(33.333, 0)).toBe(33);
    expect(roundHalfUp(33.349, 1)).toBe(33.3);
    expect(roundHalfUp(33.35, 1)).toBe(33.4);
  });

  it("se redondea por valor absoluto y conserva el signo", () => {
    expect(roundHalfUp(-9.96, 1)).toBe(-10);
    expect(roundHalfUp(-9.95, 1)).toBe(-10);
    expect(roundHalfUp(-9.94, 1)).toBe(-9.9);
    expect(roundHalfUp(-12.5, 0)).toBe(-13);
  });

  it("nunca devuelve -0", () => {
    expect(Object.is(roundHalfUp(-0.04, 1), 0)).toBe(true);
    expect(Object.is(roundHalfUp(-0, 1), 0)).toBe(true);
  });
});

describe("ratio (D-25, REQ-13)", () => {
  it("ratio(1, 3) es 33 y ratio(1, 8) es 13", () => {
    expect(ratio(1, 3)).toEqual({ numerator: 1, denominator: 3, pct: 33 });
    expect(ratio(1, 8)).toEqual({ numerator: 1, denominator: 8, pct: 13 });
  });

  it("ratio(0, 0) tiene pct null: sin casos no es 0 %", () => {
    expect(ratio(0, 0)).toEqual({ numerator: 0, denominator: 0, pct: null });
  });

  it("0 de algo es 0 % y todos son 100 %", () => {
    expect(ratio(0, 40).pct).toBe(0);
    expect(ratio(40, 40).pct).toBe(100);
  });

  it("siempre trae numerador y denominador", () => {
    expect(ratio(7, 9)).toMatchObject({ numerator: 7, denominator: 9 });
  });
});

describe("compareAdjusted (REQ-10, D-07, PD-14)", () => {
  it("REQ-10: usa solo las franjas con gente de los dos lados y dice cuántos quedaron afuera", () => {
    // G: 6 en a (3 con el caso) y 4 en b. C solo tiene gente en a.
    const group = [...people("a", 6, 3), ...people("b", 4, 4)];
    const rest = people("a", 10, 2);
    const result = compareAdjusted(group, rest, bandOf, has);
    expect(result).not.toBeNull();
    expect(result?.excluded).toBe(4);
    expect(result?.group).toEqual({
      numerator: 3,
      denominator: 6,
      pct: 50,
      pctExact: 50,
    });
    expect(result?.rest).toEqual({
      numerator: 2,
      denominator: 10,
      pct: 20,
      pctExact: 20,
    });
    expect(result?.difference).toBe(30);
  });

  it("REQ-10: una franja que solo tiene gente del lado de C no entra ni cuenta como afuera", () => {
    const group = people("a", 5, 5);
    const rest = [...people("a", 5, 0), ...people("z", 50, 50)];
    const result = compareAdjusted(group, rest, bandOf, has);
    expect(result?.excluded).toBe(0);
    expect(result?.rest.denominator).toBe(5);
    expect(result?.rest.numerator).toBe(0);
    expect(result?.difference).toBe(100);
  });

  it("la tasa de C se pesa por la mezcla de G, no por la de C: da 90 % y no 10 %", () => {
    // G: 9 en a, 1 en b. C: 1 en a (tasa 100 %), 9 en b (tasa 0 %).
    const group = [...people("a", 9, 5), ...people("b", 1, 0)];
    const rest = [...people("a", 1, 1), ...people("b", 9, 0)];
    const result = compareAdjusted(group, rest, bandOf, has);
    expect(result?.rest.pct).toBe(90);
    expect(result?.rest.pctExact).toBe(90);
    // Numerador y denominador de C: sus casos y personas en las franjas que entran.
    expect(result?.rest.numerator).toBe(1);
    expect(result?.rest.denominator).toBe(10);
    expect(result?.group.pct).toBe(50);
    expect(result?.difference).toBe(-40);
    expect(result?.excluded).toBe(0);
  });

  it("sin franjas en común devuelve null", () => {
    const group = people("a", 10, 5);
    const rest = people("b", 10, 5);
    expect(compareAdjusted(group, rest, bandOf, has)).toBeNull();
  });

  it("un lado vacío devuelve null", () => {
    expect(compareAdjusted([], people("a", 5, 1), bandOf, has)).toBeNull();
    expect(compareAdjusted(people("a", 5, 1), [], bandOf, has)).toBeNull();
  });

  it("D-25: 0,3 contra 0,2 da difference 10,0 y se sostiene, sin error de coma flotante", () => {
    const group = people("a", 30, 9); // 30 %
    const rest = people("a", 30, 6); // 20 %
    const result = compareAdjusted(group, rest, bandOf, has);
    expect(result?.difference).toBe(10);
    const mark = markOf({
      current: result?.difference ?? null,
      previous: result?.difference ?? null,
      sizes: sizes(30),
      minPoints: SUSTAINED_MIN_POINTS,
    });
    expect(mark.code).toBe("sustained");
  });

  it("D-25: la diferencia se redondea una sola vez con las tasas sin redondear", () => {
    // 1/3 = 33,333 % contra 187/800 = 23,375 %: 9,958 puntos, que son 10,0.
    // Restando los porcentajes ya mostrados (33,3 - 23,4) darían 9,9 y no pasaría.
    const result = compareAdjusted(
      people("a", 3, 1),
      people("a", 800, 187),
      bandOf,
      has,
    );
    expect(result?.group.pctExact).toBe(33.3);
    expect(result?.rest.pctExact).toBe(23.4);
    expect(result?.difference).toBe(10);
    // 100 * 1/3 = 33,33 y 100 * 2/3 = 66,67: 33,33 de diferencia.
    const second = compareAdjusted(
      people("a", 3, 1),
      people("a", 3, 2),
      bandOf,
      has,
    );
    expect(second?.group.pctExact).toBe(33.3);
    expect(second?.rest.pctExact).toBe(66.7);
    expect(second?.difference).toBe(-33.3);
  });

  it("el grupo con la franja más grande pesa más en la tasa de C", () => {
    const group = [...people("a", 3, 0), ...people("b", 1, 0)];
    const rest = [...people("a", 10, 10), ...people("b", 10, 0)];
    // (3 * 100 % + 1 * 0 %) / 4 = 75 %
    expect(compareAdjusted(group, rest, bandOf, has)?.rest.pct).toBe(75);
  });

  it("sirve para cualquier tipo de persona y de franja (asistencia y antigüedad juntas)", () => {
    interface Row {
      attended: number;
      tenure: string;
      yes: boolean;
    }
    const group: Row[] = [
      { attended: 3, tenure: "lt1m", yes: true },
      { attended: 3, tenure: "gt12m", yes: false },
    ];
    const rest: Row[] = [{ attended: 3, tenure: "lt1m", yes: false }];
    const result = compareAdjusted(
      group,
      rest,
      (r) => `${r.attended}|${r.tenure}`,
      (r) => r.yes,
    );
    expect(result?.excluded).toBe(1);
    expect(result?.group.denominator).toBe(1);
    expect(result?.difference).toBe(100);
  });
});
