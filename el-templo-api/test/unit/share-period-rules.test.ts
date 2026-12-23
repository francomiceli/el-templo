/**
 * Unit tests de las reglas puras del período (fase 225.1, plan 01, D-13 a D-18): la escala fina de
 * ejercicios de semana y mes, las ventanas de fechas y las sesiones de la ventana.
 *
 * Puros, sin DB. El resumen del año no se toca: acá se fija que `exerciseLinesOf(totals)` con un
 * solo argumento sigue siendo la escala del año.
 */

import { describe, it, expect } from "vitest";
import {
  PERIOD_EXERCISE_LINE_RULES,
  YEAR_EXERCISE_LINE_RULES,
  exerciseLinesOf,
  type ExerciseLine,
  type YearExerciseTotals,
} from "../../src/modules/share/year-exercise-lines";
import {
  YEAR_WINDOW,
  distinctDates,
} from "../../src/modules/share/year-summary-rules";
import {
  buildPeriodFacts,
  isValidWindow,
  monthWindowOf,
  weekWindowOf,
} from "../../src/modules/share/period-rules";

const ZERO: YearExerciseTotals = {
  pullUps: 0,
  verticalSeconds: 0,
  plankSeconds: 0,
  squats: 0,
  rows: 0,
  pushUps: 0,
  lunges: 0,
  frontLeverSeconds: 0,
  daysCounted: 0,
};

function totals(partial: Partial<YearExerciseTotals>): YearExerciseTotals {
  return { ...ZERO, ...partial };
}

function fine(t: YearExerciseTotals): ExerciseLine[] {
  return exerciseLinesOf(t, PERIOD_EXERCISE_LINE_RULES);
}

// ─── escala fina: repeticiones ────────────────────────────────────────────────

describe("escala fina: dominadas (repeticiones), borde por borde", () => {
  it.each([
    [10, 10],
    [14, 10],
    [15, 15],
    [19, 15],
    [20, 20],
    [29, 20],
    [30, 30],
    [39, 30],
    [40, 40],
    [49, 40],
    [50, 50],
    [74, 50],
    [75, 75],
    [99, 75],
    [100, 100],
    [149, 100],
    [150, 150],
    [999, 750],
    [1000, 1000],
    [5000, 1000],
  ])("%d repeticiones → + de %d", (value, expected) => {
    expect(fine(totals({ pullUps: value }))).toEqual([
      { family: "pullUps", unit: "reps", atLeast: expected },
    ]);
  });

  it.each([0, 1, 5, 9, 9.9])("%d repeticiones → sin línea", (value) => {
    expect(fine(totals({ pullUps: value }))).toEqual([]);
  });

  it("las sentadillas usan la misma escala de repeticiones", () => {
    expect(fine(totals({ squats: 9 }))).toEqual([]);
    expect(fine(totals({ squats: 10 }))).toEqual([
      { family: "squats", unit: "reps", atLeast: 10 },
    ]);
    expect(fine(totals({ squats: 351 }))).toEqual([
      { family: "squats", unit: "reps", atLeast: 300 },
    ]);
    expect(fine(totals({ squats: 5000 }))).toEqual([
      { family: "squats", unit: "reps", atLeast: 1000 },
    ]);
  });
});

// ─── escala fina: minutos (el total llega en segundos) ───────────────────────

describe("escala fina: vertical y plancha (minutos), borde por borde", () => {
  it.each([
    [60, 1],
    [119, 1],
    [120, 2],
    [179, 2],
    [180, 3],
    [299, 3],
    [300, 5],
    [599, 5],
    [600, 10],
    [7200, 120],
    [9000, 120],
  ])("%d segundos → %d min", (seconds, minutes) => {
    expect(fine(totals({ verticalSeconds: seconds }))).toEqual([
      { family: "vertical", unit: "minutes", atLeast: minutes },
    ]);
    expect(fine(totals({ plankSeconds: seconds }))).toEqual([
      { family: "plank", unit: "minutes", atLeast: minutes },
    ]);
  });

  it.each([0, 1, 30, 59, 59.9])("%d segundos → sin línea", (seconds) => {
    expect(fine(totals({ verticalSeconds: seconds }))).toEqual([]);
    expect(fine(totals({ plankSeconds: seconds }))).toEqual([]);
  });
});

// ─── los ejemplos que vio Franco ──────────────────────────────────────────────

describe("ejemplos de Franco (D-15)", () => {
  // Medianas por sesión del relevamiento §5: 225/36 dominadas, 515/36 s de vertical,
  // 750/36 s de plancha, 1053/36 sentadillas.
  it("semana típica de 3 sesiones: dominadas 15, plancha 1 min, sentadillas 75, sin vertical", () => {
    const week = totals({
      pullUps: 18.75,
      verticalSeconds: 42.9,
      plankSeconds: 62.5,
      squats: 87.75,
      rows: 0,
      pushUps: 0,
      lunges: 0,
      frontLeverSeconds: 0,
      daysCounted: 3,
    });
    expect(fine(week)).toEqual([
      { family: "pullUps", unit: "reps", atLeast: 15 },
      { family: "plank", unit: "minutes", atLeast: 1 },
      { family: "squats", unit: "reps", atLeast: 75 },
    ]);
  });

  it("mes típico de 12 sesiones: dominadas 75, vertical 2 min, plancha 3 min, sentadillas 300", () => {
    const month = totals({
      pullUps: 75,
      verticalSeconds: 171.7,
      plankSeconds: 250,
      squats: 351,
      rows: 0,
      pushUps: 0,
      lunges: 0,
      frontLeverSeconds: 0,
      daysCounted: 12,
    });
    expect(fine(month)).toEqual([
      { family: "pullUps", unit: "reps", atLeast: 75 },
      { family: "vertical", unit: "minutes", atLeast: 2 },
      { family: "plank", unit: "minutes", atLeast: 3 },
      { family: "squats", unit: "reps", atLeast: 300 },
    ]);
  });
});

describe("mínimo de líneas (D-13)", () => {
  it("con un solo ejercicio sobre el mínimo sale una línea", () => {
    expect(fine(totals({ plankSeconds: 65 }))).toEqual([
      { family: "plank", unit: "minutes", atLeast: 1 },
    ]);
  });

  it("con todos bajo el mínimo la lista queda vacía", () => {
    expect(
      fine(
        totals({
          pullUps: 9,
          verticalSeconds: 59,
          plankSeconds: 59,
          squats: 9,
          rows: 0,
          pushUps: 0,
          lunges: 0,
          frontLeverSeconds: 0,
          daysCounted: 2,
        }),
      ),
    ).toEqual([]);
  });

  it("con todo en cero la lista queda vacía", () => {
    expect(fine(ZERO)).toEqual([]);
  });

  it("la escala fina no tiene minLines", () => {
    expect("minLines" in PERIOD_EXERCISE_LINE_RULES).toBe(false);
  });
});

// ─── forma de las escalas ─────────────────────────────────────────────────────

describe("PERIOD_EXERCISE_LINE_RULES: forma de las escalas", () => {
  const { repsScale, minutesScale } = PERIOD_EXERCISE_LINE_RULES;

  it("las dos van en orden estrictamente creciente, sin repetidos", () => {
    for (const scale of [repsScale, minutesScale]) {
      for (let i = 1; i < scale.length; i++) {
        expect(scale[i]).toBeGreaterThan(scale[i - 1]);
      }
    }
  });

  it("empieza en 10 repeticiones y 1 minuto, y termina en 1000 y 120", () => {
    expect(repsScale[0]).toBe(10);
    expect(minutesScale[0]).toBe(1);
    expect(repsScale[repsScale.length - 1]).toBe(1000);
    expect(minutesScale[minutesScale.length - 1]).toBe(120);
  });

  it("repsScale desde 150 coincide con la del año hasta su tope de 1000", () => {
    const fromFine = repsScale.filter((n) => n >= 150);
    const fromYear = YEAR_EXERCISE_LINE_RULES.repsScale.filter(
      (n) => n >= 150 && n <= 1000,
    );
    expect(fromFine).toEqual(fromYear);
  });

  it("minutesScale desde 5 coincide con la del año", () => {
    expect(minutesScale.filter((n) => n >= 5)).toEqual([
      ...YEAR_EXERCISE_LINE_RULES.minutesScale,
    ]);
  });

  it("los escalones exactos de D-15", () => {
    expect([...repsScale]).toEqual([
      10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 750,
      1000,
    ]);
    expect([...minutesScale]).toEqual([
      1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120,
    ]);
  });
});

// ─── el año no cambia ─────────────────────────────────────────────────────────

describe("el año sigue igual (D-16)", () => {
  const batch: YearExerciseTotals[] = [
    ZERO,
    totals({
      pullUps: 49,
      verticalSeconds: 299,
      plankSeconds: 299,
      squats: 49,
    }),
    totals({ pullUps: 10, verticalSeconds: 60, plankSeconds: 120, squats: 20 }),
    totals({
      pullUps: 225,
      verticalSeconds: 515,
      plankSeconds: 750,
      squats: 1053,
      rows: 0,
      pushUps: 0,
      lunges: 0,
      frontLeverSeconds: 0,
      daysCounted: 36,
    }),
    totals({
      pullUps: 7000,
      verticalSeconds: 99999,
      plankSeconds: 99999,
      squats: 9000,
    }),
  ];

  it.each(batch.map((t, i) => [i, t] as const))(
    "tanda %d: un solo argumento = escala del año explícita",
    (_i, t) => {
      expect(exerciseLinesOf(t)).toEqual(
        exerciseLinesOf(t, YEAR_EXERCISE_LINE_RULES),
      );
    },
  );

  it("un solo argumento no usa la escala fina", () => {
    const t = totals({ pullUps: 20, plankSeconds: 90 });
    expect(exerciseLinesOf(t)).toEqual([]);
    expect(fine(t)).toHaveLength(2);
  });

  it("YEAR_EXERCISE_LINE_RULES conserva sus valores", () => {
    expect(YEAR_EXERCISE_LINE_RULES.repsScale[0]).toBe(50);
    expect(YEAR_EXERCISE_LINE_RULES.minutesScale[0]).toBe(5);
    expect(YEAR_EXERCISE_LINE_RULES.minLines).toBe(2);
  });

  it("YEAR_WINDOW es el año 2026 entero", () => {
    expect(YEAR_WINDOW).toEqual({
      firstDay: "2026-01-01",
      lastDay: "2026-12-31",
    });
  });
});

// ─── ventanas ─────────────────────────────────────────────────────────────────

describe("weekWindowOf (D-17)", () => {
  it("un lunes da lunes a domingo", () => {
    expect(weekWindowOf(20261207)).toEqual({
      firstDay: "2026-12-07",
      lastDay: "2026-12-13",
    });
  });

  it("una semana que cruza el año", () => {
    expect(weekWindowOf(20261228)).toEqual({
      firstDay: "2026-12-28",
      lastDay: "2027-01-03",
    });
  });

  it("la primera semana de la plani (2026-02-23)", () => {
    expect(weekWindowOf(20260223)).toEqual({
      firstDay: "2026-02-23",
      lastDay: "2026-03-01",
    });
  });

  it.each([
    ["martes", 20261208],
    ["miércoles", 20261209],
    ["sábado", 20261212],
    ["domingo", 20261213],
    ["mes 13", 20261301],
    ["30 de febrero", 20260230],
    ["día 0", 20261200],
    ["cero", 0],
    ["decimal", 1.5],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["negativo", -20261207],
    ["año corto", 261207],
  ])("%s → null", (_name, ref) => {
    expect(weekWindowOf(ref)).toBeNull();
  });
});

describe("monthWindowOf (D-17)", () => {
  it.each([
    [202602, "2026-02-01", "2026-02-28"],
    [202402, "2024-02-01", "2024-02-29"],
    [202612, "2026-12-01", "2026-12-31"],
    [202611, "2026-11-01", "2026-11-30"],
    [202601, "2026-01-01", "2026-01-31"],
  ])("%d → %s a %s", (ref, firstDay, lastDay) => {
    expect(monthWindowOf(ref)).toEqual({ firstDay, lastDay });
  });

  it.each([
    ["mes 13", 202613],
    ["mes 0", 202600],
    ["solo el año", 2026],
    ["decimal", 1.5],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["con día (YYYYMMDD)", 20261207],
    ["negativo", -202612],
  ])("%s → null", (_name, ref) => {
    expect(monthWindowOf(ref)).toBeNull();
  });
});

describe("isValidWindow", () => {
  it("fechas reales y en orden", () => {
    expect(
      isValidWindow({ firstDay: "2026-12-07", lastDay: "2026-12-13" }),
    ).toBe(true);
    expect(isValidWindow(YEAR_WINDOW)).toBe(true);
  });

  it("un solo día", () => {
    expect(
      isValidWindow({ firstDay: "2026-12-07", lastDay: "2026-12-07" }),
    ).toBe(true);
  });

  it("lastDay anterior a firstDay", () => {
    expect(
      isValidWindow({ firstDay: "2026-12-08", lastDay: "2026-12-07" }),
    ).toBe(false);
  });

  it("fecha inexistente", () => {
    expect(
      isValidWindow({ firstDay: "2026-02-30", lastDay: "2026-03-05" }),
    ).toBe(false);
    expect(
      isValidWindow({ firstDay: "2026-02-01", lastDay: "2026-02-30" }),
    ).toBe(false);
  });

  it("un texto cualquiera", () => {
    expect(isValidWindow({ firstDay: "hoy", lastDay: "mañana" })).toBe(false);
    expect(isValidWindow({ firstDay: "", lastDay: "" })).toBe(false);
  });

  it("las ventanas de semana y mes son válidas", () => {
    const week = weekWindowOf(20261228);
    const month = monthWindowOf(202402);
    expect(week && isValidWindow(week)).toBe(true);
    expect(month && isValidWindow(month)).toBe(true);
  });
});

// ─── sesiones de la ventana (D-18) ────────────────────────────────────────────

describe("buildPeriodFacts: sesiones", () => {
  const week = { firstDay: "2026-12-07", lastDay: "2026-12-13" };

  it("dos filas de la misma fecha cuentan una", () => {
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: ["2026-12-07", "2026-12-07", "2026-12-09"],
      exerciseTotals: null,
    });
    expect(facts.sessions).toBe(2);
  });

  it("una fecha fuera de la ventana no cuenta aunque llegue", () => {
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: ["2026-12-06", "2026-12-08", "2026-12-14"],
      exerciseTotals: null,
    });
    expect(facts.sessions).toBe(1);
  });

  it("un texto inválido no cuenta", () => {
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: ["hoy", "", "2026-12-30-x", "2026-02-30", "2026-12-08"],
      exerciseTotals: null,
    });
    expect(facts.sessions).toBe(1);
  });

  it("el lunes y el domingo de la ventana cuentan; el lunes siguiente no", () => {
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: ["2026-12-07", "2026-12-13", "2026-12-14"],
      exerciseTotals: null,
    });
    expect(facts.sessions).toBe(2);
  });

  it("sin fechas no hay sesiones", () => {
    expect(
      buildPeriodFacts({ window: week, sessionDates: [], exerciseTotals: null })
        .sessions,
    ).toBe(0);
  });

  it("la cuenta es la de la tarjeta 1 del año (distinctDates)", () => {
    const dates = ["2026-12-07", "2026-12-07", "2026-12-08", "zzz"];
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: dates,
      exerciseTotals: null,
    });
    expect(facts.sessions).toBe(distinctDates(dates).length);
  });

  it("con la ventana del mes cuenta las del mes", () => {
    const month = monthWindowOf(202602);
    if (!month) throw new Error("ventana de febrero inválida");
    const facts = buildPeriodFacts({
      window: month,
      sessionDates: ["2026-01-31", "2026-02-01", "2026-02-28", "2026-03-01"],
      exerciseTotals: null,
    });
    expect(facts.sessions).toBe(2);
  });
});

describe("buildPeriodFacts: líneas", () => {
  const week = { firstDay: "2026-12-07", lastDay: "2026-12-13" };

  it("totales null → líneas vacías y las sesiones igual se cuentan", () => {
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: ["2026-12-07", "2026-12-09"],
      exerciseTotals: null,
    });
    expect(facts).toEqual({
      sessions: 2,
      dates: ["2026-12-07", "2026-12-09"],
      lines: [],
    });
  });

  it("con totales, las líneas son las de la escala fina", () => {
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: ["2026-12-07", "2026-12-08", "2026-12-09"],
      exerciseTotals: totals({
        pullUps: 18.75,
        verticalSeconds: 42.9,
        plankSeconds: 62.5,
        squats: 87.75,
        rows: 0,
        pushUps: 0,
        lunges: 0,
        frontLeverSeconds: 0,
        daysCounted: 3,
      }),
    });
    expect(facts.sessions).toBe(3);
    expect(facts.lines).toEqual([
      { family: "pullUps", unit: "reps", atLeast: 15 },
      { family: "plank", unit: "minutes", atLeast: 1 },
      { family: "squats", unit: "reps", atLeast: 75 },
    ]);
  });

  it("totales en cero → líneas vacías", () => {
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: ["2026-12-07"],
      exerciseTotals: ZERO,
    });
    expect(facts).toEqual({ sessions: 1, dates: ["2026-12-07"], lines: [] });
  });

  it("un solo ejercicio que llega → una línea (sin mínimo de dos)", () => {
    const facts = buildPeriodFacts({
      window: week,
      sessionDates: ["2026-12-07"],
      exerciseTotals: totals({ squats: 40 }),
    });
    expect(facts.lines).toEqual([
      { family: "squats", unit: "reps", atLeast: 40 },
    ]);
  });
});
