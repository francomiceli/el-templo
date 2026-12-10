/**
 * Unit tests de las reglas puras del resumen del año «Mi 2026 en El Templo» (fase 225, plan 01).
 *
 * Puros, sin DB: todo entra por parámetro (fechas como texto 'YYYY-MM-DD', el reloj incluido).
 * Un caso de borde por cada umbral de YEAR_SUMMARY_RULES.
 */

import { describe, it, expect } from "vitest";
import {
  AURA_ACTIVITY_TYPES,
  YEAR_ENTRY_REF,
  YEAR_SUMMARY_RULES,
  YEAR_SUMMARY_YEAR,
  buildYearSummary,
  clearFavoriteWeekday,
  earlyLateOf,
  isoWeekKey,
  preferredHour,
  tenureOf,
  weeksAndRecord,
  yearRef,
  type YearCard,
  type YearSummaryFacts,
  type YearSummaryInput,
} from "../../src/modules/share/year-summary-rules";

// ─── helpers del test ─────────────────────────────────────────────────────────

const DAY_MS = 86_400_000;
/** Lunes 5 de enero de 2026. */
const MONDAY_BASE = "2026-01-05";
const TODAY = "2026-12-10";

function addDays(base: string, n: number): string {
  const [y, m, d] = base.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + n * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

/** N fechas distintas y consecutivas desde el lunes base (cubren todos los días de la semana). */
function consecutiveDates(n: number): string[] {
  return Array.from({ length: n }, (_, i) => addDays(MONDAY_BASE, i));
}

/** k fechas del día de la semana `dow` (0 = lunes), una por semana. */
function onWeekday(dow: number, k: number): string[] {
  return Array.from({ length: k }, (_, w) => addDays(MONDAY_BASE, w * 7 + dow));
}

/** Arma horas de clase a partir de [hora, cantidad]; cada una cae en una fecha distinta. */
function startsFor(
  spec: Array<[string, number]>,
): Array<{ date: string; start: string }> {
  const out: Array<{ date: string; start: string }> = [];
  let i = 0;
  for (const [start, count] of spec) {
    for (let k = 0; k < count; k += 1) {
      out.push({ date: addDays(MONDAY_BASE, i), start });
      i += 1;
    }
  }
  return out;
}

function rep(value: string, n: number): string[] {
  return Array.from({ length: n }, () => value);
}

function input(over: Partial<YearSummaryInput> = {}): YearSummaryInput {
  return {
    sessionDates: consecutiveDates(12),
    sessionBranches: [],
    classStarts: [],
    joinedAt: null,
    today: TODAY,
    auraEarned: 0,
    auraActivities: 0,
    checkInDays: 0,
    auraGiven: 0,
    auraReceived: 0,
    ...over,
  };
}

function cardOf<N extends YearCard["n"]>(
  facts: YearSummaryFacts,
  n: N,
): Extract<YearCard, { n: N }> | undefined {
  return facts.cards.find((c): c is Extract<YearCard, { n: N }> => c.n === n);
}

// ─── constantes ───────────────────────────────────────────────────────────────

describe("constantes del resumen del año", () => {
  it("el ref de cada tarjeta es año*10 + n y la entrada es el 20260", () => {
    expect(YEAR_SUMMARY_YEAR).toBe(2026);
    expect(yearRef(1)).toBe(20261);
    expect(yearRef(5)).toBe(20265);
    expect(YEAR_ENTRY_REF).toBe(20260);
  });

  it("los umbrales viven en una sola constante y la lista de actividades con Aura es la acordada", () => {
    expect(YEAR_SUMMARY_RULES.floorSessions).toBe(10);
    expect(YEAR_SUMMARY_RULES.importDate).toBe("2026-03-16");
    expect([...AURA_ACTIVITY_TYPES]).toEqual([
      "encuentro",
      "challenge",
      "extra_block",
      "stretch",
      "goal_plan_completion",
      "program_week_completion",
    ]);
  });
});

// ─── piso y entrada ───────────────────────────────────────────────────────────

describe("piso de 10 sesiones y entrada (D-13)", () => {
  it("con 9 sesiones la entrada es la bienvenida y no hay tarjetas", () => {
    const f = buildYearSummary(input({ sessionDates: consecutiveDates(9) }));
    expect(f.sessions).toBe(9);
    expect(f.reachedFloor).toBe(false);
    expect(f.entry).toBe("welcome");
    expect(f.cards).toEqual([]);
  });

  it("con 10 sesiones la entrada es la presentación y existe la tarjeta 1", () => {
    const f = buildYearSummary(input({ sessionDates: consecutiveDates(10) }));
    expect(f.sessions).toBe(10);
    expect(f.reachedFloor).toBe(true);
    expect(f.entry).toBe("presentation");
    expect(f.year).toBe(2026);
    expect(cardOf(f, 1)).toBeDefined();
  });

  it("dos filas el mismo día cuentan una sola sesión", () => {
    const nine = consecutiveDates(9);
    const f = buildYearSummary(input({ sessionDates: [...nine, nine[0]] }));
    expect(f.sessions).toBe(9);
    expect(f.entry).toBe("welcome");
    const ten = consecutiveDates(10);
    expect(
      buildYearSummary(input({ sessionDates: [...ten, ten[3]] })).sessions,
    ).toBe(10);
  });

  it("la bienvenida conserva la antigüedad y las semanas desde el ingreso", () => {
    const f = buildYearSummary(
      input({
        sessionDates: consecutiveDates(3),
        joinedAt: "2026-11-01",
        today: TODAY,
      }),
    );
    expect(f.entry).toBe("welcome");
    expect(f.tenure).toEqual({ months: 1, weeks: 5 });
  });
});

// ─── tarjeta 1: semanas y récord ──────────────────────────────────────────────

describe("semanas y semana récord (tarjeta 1, D-04)", () => {
  it("una semana que cruza el 31/12 y el 01/01 es una sola", () => {
    const week = ["2025-12-29", "2025-12-31", "2026-01-01", "2026-01-04"];
    expect(new Set(week.map(isoWeekKey)).size).toBe(1);
    expect(weeksAndRecord(week)).toEqual({ weeks: 1, record: 4 });
    // la semana siguiente empieza el lunes 05/01
    expect(isoWeekKey("2026-01-05")).not.toBe(isoWeekKey("2026-01-04"));
  });

  it("weeksAndRecord ignora fechas repetidas", () => {
    expect(weeksAndRecord(["2026-02-02", "2026-02-02", "2026-02-09"])).toEqual({
      weeks: 2,
      record: 1,
    });
    expect(weeksAndRecord([])).toEqual({ weeks: 0, record: 0 });
  });

  it("récord de 1 sesión por semana no se informa", () => {
    const f = buildYearSummary(input({ sessionDates: onWeekday(1, 12) }));
    const c1 = cardOf(f, 1);
    expect(c1?.weeks).toBe(12);
    expect(c1?.recordWeek).toBeNull();
  });

  it("récord de 2 o más se informa junto con las semanas", () => {
    // 7 días seguidos (una semana) + 5 de la siguiente
    const f = buildYearSummary(input({ sessionDates: consecutiveDates(12) }));
    const c1 = cardOf(f, 1);
    expect(c1).toMatchObject({
      n: 1,
      ref: 20261,
      sessions: 12,
      weeks: 2,
      recordWeek: 7,
    });
  });
});

// ─── día favorito ─────────────────────────────────────────────────────────────

describe("día de la semana claro (D-05)", () => {
  it("empate entre dos días: no hay día", () => {
    const dates = [...onWeekday(2, 6), ...onWeekday(4, 6)];
    expect(
      cardOf(buildYearSummary(input({ sessionDates: dates })), 2),
    ).toBeUndefined();
    // sin hora no hay tarjeta 2; se mide el día con el helper puro
    expect(clearFavoriteWeekday([0, 0, 6, 0, 6, 0, 0])).toBeNull();
  });

  it("39% no alcanza (7 de 18)", () => {
    const dates = [
      ...onWeekday(2, 7),
      ...onWeekday(0, 3),
      ...onWeekday(1, 3),
      ...onWeekday(3, 3),
      ...onWeekday(4, 2),
    ];
    expect(dates).toHaveLength(18);
    expect(clearFavoriteWeekday([3, 3, 7, 3, 2, 0, 0])).toBeNull();
    const f = buildYearSummary(
      input({ sessionDates: dates, classStarts: startsFor([["18:00", 12]]) }),
    );
    expect(cardOf(f, 2)?.weekday).toBeNull();
  });

  it("40% con 6 sesiones sí: miércoles = 2 (lunes = 0)", () => {
    const dates = [
      ...onWeekday(2, 6),
      ...onWeekday(0, 2),
      ...onWeekday(1, 2),
      ...onWeekday(3, 2),
      ...onWeekday(4, 2),
      ...onWeekday(5, 1),
    ];
    expect(dates).toHaveLength(15);
    expect(clearFavoriteWeekday([2, 2, 6, 2, 2, 1, 0])).toBe(2);
    const f = buildYearSummary(
      input({ sessionDates: dates, classStarts: startsFor([["18:00", 12]]) }),
    );
    expect(cardOf(f, 2)?.weekday).toBe(2);
  });

  it("solo 5 veces: no alcanza aunque pese 50%", () => {
    expect(clearFavoriteWeekday([1, 1, 5, 1, 1, 1, 0])).toBeNull();
  });

  it("ventaja de 1 sesión sobre el segundo: no hay día", () => {
    expect(clearFavoriteWeekday([1, 0, 6, 0, 5, 0, 0])).toBeNull();
  });

  it("sin sesiones no hay día", () => {
    expect(clearFavoriteWeekday([0, 0, 0, 0, 0, 0, 0])).toBeNull();
  });
});

// ─── hora o franja y tarjeta 2 ────────────────────────────────────────────────

describe("hora o franja (D-05, D-28)", () => {
  it("una hora que pesa 40% con 5 o más veces es la hora grande", () => {
    // 5 de 12 = 41,7%
    const m = preferredHour(
      startsFor([
        ["18:00", 5],
        ["17:00", 4],
        ["16:00", 3],
      ]),
    );
    expect(m).toEqual({ hour: "18:00", band: null, atHeroCount: 5 });
  });

  it("4 veces en 10 no alcanzan para hora: cae a la franja", () => {
    const m = preferredHour(
      startsFor([
        ["18:00", 4],
        ["17:00", 3],
        ["16:00", 3],
      ]),
    );
    expect(m).toEqual({ hour: null, band: "tarde", atHeroCount: 10 });
  });

  it("39% de una hora pero 100% de una franja: franja", () => {
    // 7 de 18 = 38,9% a las 18:00
    const m = preferredHour(
      startsFor([
        ["18:00", 7],
        ["17:00", 4],
        ["16:00", 4],
        ["15:00", 3],
      ]),
    );
    expect(m).toEqual({ hour: null, band: "tarde", atHeroCount: 18 });
  });

  it("una franja que pesa 55% no alcanza (el corte es 60%)", () => {
    // 11 de 20 a la tarde, el resto repartido entre mañana y noche sin que ninguna hora llegue a 5
    const m = preferredHour(
      startsFor([
        ["16:00", 4],
        ["17:00", 4],
        ["18:00", 3],
        ["07:00", 3],
        ["09:00", 3],
        ["20:00", 3],
      ]),
    );
    expect(m).toBeNull();
  });

  it("dos horas empatadas arriba no son «la» hora: se usa la franja", () => {
    const m = preferredHour(
      startsFor([
        ["19:00", 5],
        ["20:00", 5],
      ]),
    );
    expect(m).toEqual({ hour: null, band: "noche", atHeroCount: 10 });
  });

  it("los cortes de franja son 11:00 y 19:00", () => {
    expect(
      preferredHour(
        startsFor([
          ["10:59", 3],
          ["10:30", 3],
        ]),
      )?.band,
    ).toBe("manana");
    expect(
      preferredHour(
        startsFor([
          ["11:00", 3],
          ["11:30", 3],
        ]),
      )?.band,
    ).toBe("tarde");
    expect(
      preferredHour(
        startsFor([
          ["18:59", 3],
          ["18:30", 3],
        ]),
      )?.band,
    ).toBe("tarde");
    expect(
      preferredHour(
        startsFor([
          ["19:00", 3],
          ["19:30", 3],
        ]),
      )?.band,
    ).toBe("noche");
  });

  it("si un día tiene dos clases gana la primera en orden de hora", () => {
    const dates = consecutiveDates(6);
    const starts = dates.flatMap((date) => [
      { date, start: "19:00" },
      { date, start: "07:00" },
    ]);
    expect(preferredHour(starts)).toEqual({
      hour: "07:00",
      band: null,
      atHeroCount: 6,
    });
  });

  it("sin horas repartidas no hay hora ni franja", () => {
    const starts = startsFor([
      ["07:00", 4],
      ["09:00", 4],
      ["12:00", 4],
      ["17:00", 4],
      ["20:00", 4],
    ]);
    expect(preferredHour(starts)).toBeNull();
    expect(preferredHour([])).toBeNull();
  });

  it("una franja con menos de 5 sesiones con hora no alcanza", () => {
    expect(preferredHour(startsFor([["19:00", 4]]))).toBeNull();
  });
});

describe("tarjeta 2 «Mi momento» (D-28)", () => {
  it("existe con solo una hora clara, sin día claro ni madrugador/nocturno, y trae atHeroCount", () => {
    const f = buildYearSummary(
      input({
        classStarts: startsFor([
          ["18:00", 5],
          ["17:00", 4],
          ["16:00", 3],
        ]),
      }),
    );
    expect(cardOf(f, 2)).toEqual({
      n: 2,
      ref: 20262,
      hour: "18:00",
      band: null,
      atHeroCount: 5,
      weekday: null,
      earlyLate: null,
    });
  });

  it("con franja, atHeroCount son las sesiones de la franja", () => {
    const f = buildYearSummary(
      input({
        classStarts: startsFor([
          ["18:00", 7],
          ["17:00", 4],
          ["16:00", 4],
          ["15:00", 3],
        ]),
      }),
    );
    const c2 = cardOf(f, 2);
    expect(c2?.band).toBe("tarde");
    expect(c2?.hour).toBeNull();
    expect(c2?.atHeroCount).toBe(18);
  });

  it("no existe si no hay ni hora ni franja", () => {
    const f = buildYearSummary(
      input({
        classStarts: startsFor([
          ["07:00", 4],
          ["09:00", 4],
          ["12:00", 4],
          ["17:00", 4],
          ["20:00", 4],
        ]),
      }),
    );
    expect(cardOf(f, 2)).toBeUndefined();
    expect(cardOf(buildYearSummary(input()), 2)).toBeUndefined();
  });

  it("hora grande a las 07:00 con madrugador: earlyLate va en null (repetiría el número)", () => {
    const f = buildYearSummary(
      input({
        classStarts: startsFor([
          ["07:00", 8],
          ["18:00", 4],
        ]),
      }),
    );
    const c2 = cardOf(f, 2);
    expect(c2?.hour).toBe("07:00");
    expect(c2?.atHeroCount).toBe(8);
    expect(c2?.earlyLate).toBeNull();
  });

  it("hora grande a las 20:00 (nocturno) tampoco repite la línea", () => {
    const f = buildYearSummary(
      input({
        classStarts: startsFor([
          ["20:00", 8],
          ["18:00", 4],
        ]),
      }),
    );
    expect(cardOf(f, 2)?.hour).toBe("20:00");
    expect(cardOf(f, 2)?.earlyLate).toBeNull();
  });

  it("con franja de mañana y madrugador, earlyLate se conserva", () => {
    // 4 a las 07:00 (40%), 3 a las 09:00 y 3 a las 10:00: ninguna hora llega a 5, la franja pesa 100%
    const f = buildYearSummary(
      input({
        classStarts: startsFor([
          ["07:00", 4],
          ["09:00", 3],
          ["10:00", 3],
        ]),
      }),
    );
    const c2 = cardOf(f, 2);
    expect(c2?.band).toBe("manana");
    expect(c2?.atHeroCount).toBe(10);
    expect(c2?.earlyLate).toEqual({ kind: "early", count: 4 });
  });

  it("con franja de noche y nocturno, earlyLate es late", () => {
    const f = buildYearSummary(
      input({
        classStarts: startsFor([
          ["20:00", 4],
          ["21:00", 3],
          ["19:00", 3],
        ]),
      }),
    );
    const c2 = cardOf(f, 2);
    expect(c2?.band).toBe("noche");
    expect(c2?.earlyLate).toEqual({ kind: "late", count: 7 });
  });
});

describe("madrugador y nocturno (earlyLateOf)", () => {
  it("madrugador exacto en 40% con 10 sesiones", () => {
    const r = earlyLateOf(
      startsFor([
        ["07:00", 4],
        ["12:00", 6],
      ]),
    );
    expect(r).toEqual({ kind: "early", count: 4 });
  });

  it("39% no alcanza", () => {
    const r = earlyLateOf(
      startsFor([
        ["07:00", 7],
        ["12:00", 11],
      ]),
    );
    expect(r).toBeNull();
  });

  it("con menos de 10 sesiones con hora no hay madrugador aunque sea 100%", () => {
    expect(earlyLateOf(startsFor([["06:30", 9]]))).toBeNull();
    expect(earlyLateOf(startsFor([["06:30", 10]]))).toEqual({
      kind: "early",
      count: 10,
    });
  });

  it("las 08:00 ya no son madrugador y las 20:00 sí son nocturno", () => {
    expect(earlyLateOf(startsFor([["08:00", 10]]))).toBeNull();
    expect(earlyLateOf(startsFor([["20:00", 10]]))).toEqual({
      kind: "late",
      count: 10,
    });
    expect(earlyLateOf(startsFor([["19:59", 10]]))).toBeNull();
  });

  it("si cumplen los dos gana el de mayor cuenta", () => {
    const r = earlyLateOf(
      startsFor([
        ["06:00", 8],
        ["12:00", 2],
        ["21:00", 10],
      ]),
    );
    expect(r).toEqual({ kind: "late", count: 10 });
  });
});

// ─── antigüedad ───────────────────────────────────────────────────────────────

describe("antigüedad en meses completos (D-06, D-24)", () => {
  it("cuenta meses completos de calendario como utils/tenure.ts", () => {
    expect(tenureOf("2026-12-10", TODAY)?.months).toBe(0);
    expect(tenureOf("2026-11-11", TODAY)?.months).toBe(0);
    expect(tenureOf("2026-11-10", TODAY)?.months).toBe(1);
    expect(tenureOf("2026-10-10", TODAY)?.months).toBe(2);
    expect(tenureOf("2025-01-10", TODAY)?.months).toBe(23);
    expect(tenureOf("2024-12-10", TODAY)?.months).toBe(24);
  });

  it("una fecha futura cuenta como cero y las semanas son completas", () => {
    expect(tenureOf("2027-01-01", TODAY)).toEqual({ months: 0, weeks: 0 });
    expect(tenureOf("2026-12-03", TODAY)).toEqual({ months: 0, weeks: 1 });
    expect(tenureOf("2026-12-04", TODAY)).toEqual({ months: 0, weeks: 0 });
  });

  it("sin fecha de ingreso o con la fecha de importación no hay antigüedad", () => {
    expect(tenureOf(null, TODAY)).toBeNull();
    expect(tenureOf("2026-03-16", TODAY)).toBeNull();
  });

  it("la tarjeta 3 no existe con 0 o 1 mes, y existe desde 2", () => {
    const cards = (joinedAt: string) => buildYearSummary(input({ joinedAt }));
    expect(cardOf(cards("2026-12-10"), 3)).toBeUndefined();
    expect(cardOf(cards("2026-11-10"), 3)).toBeUndefined();
    expect(cardOf(cards("2026-10-10"), 3)).toMatchObject({
      n: 3,
      ref: 20263,
      tenure: { months: 2, unit: "meses", value: 2 },
      startedMonth: "2026-10",
    });
  });

  it("23 meses se dicen meses y 24 pasan a años (floor)", () => {
    const c23 = cardOf(buildYearSummary(input({ joinedAt: "2025-01-10" })), 3);
    expect(c23?.tenure).toEqual({ months: 23, unit: "meses", value: 23 });
    const c24 = cardOf(buildYearSummary(input({ joinedAt: "2024-12-10" })), 3);
    expect(c24?.tenure).toEqual({ months: 24, unit: "años", value: 2 });
    const c36 = cardOf(buildYearSummary(input({ joinedAt: "2023-12-10" })), 3);
    expect(c36?.tenure).toEqual({ months: 36, unit: "años", value: 3 });
    const c35 = cardOf(buildYearSummary(input({ joinedAt: "2023-12-11" })), 3);
    expect(c35?.tenure).toEqual({ months: 35, unit: "años", value: 2 });
  });

  it("los importados del 2026-03-16 y los sin fecha no tienen tarjeta 3", () => {
    expect(
      cardOf(buildYearSummary(input({ joinedAt: "2026-03-16" })), 3),
    ).toBeUndefined();
    expect(
      cardOf(buildYearSummary(input({ joinedAt: null })), 3),
    ).toBeUndefined();
  });
});

// ─── sedes (tarjeta 3) ────────────────────────────────────────────────────────

describe("sedes en la tarjeta 3 (D-06)", () => {
  const joinedAt = "2025-06-01";

  function withBranches(names: string[]): YearSummaryInput {
    // 12 sesiones, la sede i % names.length, pero la primera tiene más peso si hace falta
    const sessionBranches = consecutiveDates(12).map(
      (_, i) => names[i % names.length],
    );
    return input({ joinedAt, sessionBranches });
  }

  it("con una sola sede no hay línea de sedes", () => {
    expect(
      cardOf(buildYearSummary(withBranches(["Calle Uno"])), 3)?.branches,
    ).toBeNull();
  });

  it("las sedes vacías no cuentan", () => {
    const sessionBranches = consecutiveDates(12).map((_, i) =>
      i === 0 ? "" : "Calle Uno",
    );
    const f = buildYearSummary(input({ joinedAt, sessionBranches }));
    expect(cardOf(f, 3)?.branches).toBeNull();
  });

  it("con 2 o 3 sedes trae los nombres, la de más sesiones primero y desempate alfabético", () => {
    const sessionBranches = [
      ...rep("Calle Dos", 6),
      ...rep("Calle Uno", 4),
      ...rep("Calle Cero", 2),
    ];
    const f = buildYearSummary(input({ joinedAt, sessionBranches }));
    expect(cardOf(f, 3)?.branches).toEqual({
      count: 3,
      names: ["Calle Dos", "Calle Uno", "Calle Cero"],
    });
    const tie = buildYearSummary(
      input({
        joinedAt,
        sessionBranches: [...rep("Calle B", 6), ...rep("Calle A", 6)],
      }),
    );
    expect(cardOf(tie, 3)?.branches?.names).toEqual(["Calle A", "Calle B"]);
  });

  it("con 4 sedes solo el número", () => {
    const f = buildYearSummary(withBranches(["A", "B", "C", "D"]));
    expect(cardOf(f, 3)?.branches).toEqual({ count: 4, names: [] });
  });
});

// ─── tarjeta 4 ────────────────────────────────────────────────────────────────

describe("tarjeta 4 «Más que entrenar» (D-07)", () => {
  it("con 4 entre actividades y registros del día no existe", () => {
    const f = buildYearSummary(
      input({ auraActivities: 2, checkInDays: 2, auraEarned: 900 }),
    );
    expect(cardOf(f, 4)).toBeUndefined();
  });

  it("con 5 existe y trae todos los campos con dato", () => {
    const f = buildYearSummary(
      input({
        auraActivities: 3,
        checkInDays: 2,
        auraEarned: 410,
        auraGiven: 20,
        auraReceived: 15,
      }),
    );
    expect(cardOf(f, 4)).toEqual({
      n: 4,
      ref: 20264,
      aura: 410,
      activities: 3,
      checkIns: 2,
      auraGiven: 20,
      auraReceived: 15,
    });
  });

  it("cada campo en cero va en null", () => {
    const f = buildYearSummary(input({ auraActivities: 5 }));
    expect(cardOf(f, 4)).toEqual({
      n: 4,
      ref: 20264,
      aura: null,
      activities: 5,
      checkIns: null,
      auraGiven: null,
      auraReceived: null,
    });
  });
});

// ─── tarjeta 5 ────────────────────────────────────────────────────────────────

describe("tarjeta 5 general (D-08)", () => {
  it("con solo sesiones y semanas no existe", () => {
    const f = buildYearSummary(input());
    expect(cardOf(f, 5)).toBeUndefined();
  });

  it("con sesiones, semanas y Aura existe y no trae lo que falta", () => {
    const f = buildYearSummary(input({ auraEarned: 120 }));
    expect(cardOf(f, 5)).toEqual({
      n: 5,
      ref: 20265,
      sessions: 12,
      weeks: 2,
      hour: null,
      tenure: null,
      aura: 120,
    });
  });

  it("de la hora solo entra la hora, no la franja", () => {
    const f = buildYearSummary(
      input({
        classStarts: startsFor([
          ["07:00", 4],
          ["09:00", 3],
          ["10:00", 3],
        ]),
      }),
    );
    expect(cardOf(f, 2)?.band).toBe("manana");
    // sin aura ni antigüedad solo suma la semana: la general no existe
    expect(cardOf(f, 5)).toBeUndefined();
    const f2 = buildYearSummary(
      input({
        auraEarned: 10,
        classStarts: startsFor([
          ["07:00", 4],
          ["09:00", 3],
          ["10:00", 3],
        ]),
      }),
    );
    expect(cardOf(f2, 5)?.hour).toBeNull();
  });

  it("con antigüedad en años la trae con su unidad", () => {
    const f = buildYearSummary(input({ joinedAt: "2023-12-10" }));
    expect(cardOf(f, 5)?.tenure).toEqual({ unit: "años", value: 3 });
  });
});

// ─── el alumno del medio del sketch ───────────────────────────────────────────

describe("alumno del medio (36 sesiones, 7:00, miércoles)", () => {
  it("tiene las 5 tarjetas con sus refs y sus hechos", () => {
    const sessionDates = [
      ...onWeekday(2, 18),
      ...onWeekday(0, 9),
      ...onWeekday(4, 9),
    ];
    expect(sessionDates).toHaveLength(36);
    const sessionBranches = sessionDates.map((_, i) =>
      i % 4 === 0 ? "Calle Dos" : "Calle Uno",
    );
    const f = buildYearSummary({
      sessionDates,
      sessionBranches,
      classStarts: startsFor([
        ["07:00", 25],
        ["18:00", 11],
      ]),
      joinedAt: "2026-01-02",
      today: TODAY,
      auraEarned: 410,
      auraActivities: 4,
      checkInDays: 6,
      auraGiven: 20,
      auraReceived: 0,
    });

    expect(f.entry).toBe("presentation");
    expect(f.sessions).toBe(36);
    expect(f.cards.map((c) => c.n)).toEqual([1, 2, 3, 4, 5]);
    expect(f.cards.map((c) => c.ref)).toEqual([
      20261, 20262, 20263, 20264, 20265,
    ]);
    expect(cardOf(f, 2)).toMatchObject({
      hour: "07:00",
      band: null,
      atHeroCount: 25,
      weekday: 2,
      earlyLate: null,
    });
    expect(cardOf(f, 3)).toMatchObject({
      tenure: { months: 11, unit: "meses", value: 11 },
      startedMonth: "2026-01",
      branches: { count: 2, names: ["Calle Uno", "Calle Dos"] },
    });
    expect(cardOf(f, 4)).toMatchObject({
      aura: 410,
      activities: 4,
      checkIns: 6,
      auraReceived: null,
    });
    expect(cardOf(f, 5)).toMatchObject({
      sessions: 36,
      weeks: 18,
      hour: "07:00",
      tenure: { unit: "meses", value: 11 },
      aura: 410,
    });
  });
});
