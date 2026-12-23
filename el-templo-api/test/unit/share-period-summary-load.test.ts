/**
 * Unit tests del cargador por ventana (fase 225.1, plan 01, D-16/D-17/D-18): `loadPeriodFacts`,
 * `loadExerciseTotals` y `loadYearExerciseTotals`, más reglas de FUENTE contra la duplicación
 * del cálculo de ejercicios.
 *
 * El `db` es falso: un objeto encadenable (cada método devuelve el mismo objeto) cuyo `then`
 * resuelve el siguiente resultado de una cola, como en `share-year-summary-load.test.ts`. La base
 * falsa NO evalúa el `where`: la ventana real contra MySQL la prueba el plan 02.
 */

import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantContext } from "../../src/modules/shared/tenant";
import type { DbInstance } from "../../src/modules/share/year-db";
import type { YearExerciseTotals } from "../../src/modules/share/year-exercise-lines";
import { YEAR_WINDOW } from "../../src/modules/share/year-summary-rules";

vi.mock("../../src/modules/share/year-exercises", () => ({
  loadExerciseTotals: vi.fn(),
  loadYearExerciseTotals: vi.fn(),
}));

import { loadExerciseTotals } from "../../src/modules/share/year-exercises";
import { loadPeriodFacts } from "../../src/modules/share/period-summary";

const ctx = { tenantId: 1 } as unknown as TenantContext;

interface FakeDb {
  db: DbInstance;
  remaining: () => number;
  selects: () => number;
}

/** Cada `await` de la cadena consume el siguiente resultado de la cola (vacío si se acabó). */
function fakeDb(results: unknown[][]): FakeDb {
  const queue = [...results];
  let selectCount = 0;
  const chain: Record<string, unknown> = {};
  const passthrough = [
    "from",
    "leftJoin",
    "innerJoin",
    "where",
    "limit",
    "groupBy",
    "orderBy",
  ];
  for (const name of passthrough) chain[name] = () => chain;
  chain.select = () => {
    selectCount += 1;
    return chain;
  };
  chain.then = (resolve: (rows: unknown[]) => void) =>
    resolve(queue.shift() ?? []);
  return {
    db: chain as unknown as DbInstance,
    remaining: () => queue.length,
    selects: () => selectCount,
  };
}

function zeroTotals(): YearExerciseTotals {
  return {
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
}

const WEEK = { firstDay: "2026-12-07", lastDay: "2026-12-13" };

function rowsOf(...dates: string[]) {
  return dates.map((date, i) => ({
    date,
    level: "alfa",
    dayId: `W41-lunes-alfa-${i}`,
  }));
}

beforeEach(() => {
  vi.mocked(loadExerciseTotals).mockReset();
});

// ─── loadPeriodFacts ──────────────────────────────────────────────────────────

describe("loadPeriodFacts: con sesiones en la ventana", () => {
  it("llama UNA vez a loadExerciseTotals con las filas leídas y la MISMA ventana", async () => {
    vi.mocked(loadExerciseTotals).mockResolvedValue({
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
    const { db } = fakeDb([rowsOf("2026-12-07", "2026-12-09", "2026-12-11")]);
    const facts = await loadPeriodFacts(db, ctx, 7, WEEK);

    expect(loadExerciseTotals).toHaveBeenCalledTimes(1);
    const call = vi.mocked(loadExerciseTotals).mock.calls[0];
    expect(call?.[0]).toBe(db);
    expect(call?.[2]).toBe(7);
    expect(call?.[3]).toEqual([
      { date: "2026-12-07", level: "alfa", dayId: "W41-lunes-alfa-0" },
      { date: "2026-12-09", level: "alfa", dayId: "W41-lunes-alfa-1" },
      { date: "2026-12-11", level: "alfa", dayId: "W41-lunes-alfa-2" },
    ]);
    expect(call?.[4]).toBe(WEEK);

    expect(facts.sessions).toBe(3);
    expect(facts.lines).toEqual([
      { family: "pullUps", unit: "reps", atLeast: 15 },
      { family: "plank", unit: "minutes", atLeast: 1 },
      { family: "squats", unit: "reps", atLeast: 75 },
    ]);
  });

  it("las sesiones son fechas distintas aunque haya varias filas por día", async () => {
    vi.mocked(loadExerciseTotals).mockResolvedValue(zeroTotals());
    const { db } = fakeDb([rowsOf("2026-12-07", "2026-12-07", "2026-12-08")]);
    const facts = await loadPeriodFacts(db, ctx, 7, WEEK);
    expect(facts.sessions).toBe(2);
  });

  it("si el espía devuelve todo en cero, las líneas quedan vacías y las sesiones se cuentan", async () => {
    vi.mocked(loadExerciseTotals).mockResolvedValue(zeroTotals());
    const { db } = fakeDb([rowsOf("2026-12-07", "2026-12-08")]);
    const facts = await loadPeriodFacts(db, ctx, 7, WEEK);
    expect(facts).toEqual({
      sessions: 2,
      dates: ["2026-12-07", "2026-12-08"],
      lines: [],
    });
  });

  it("pasa a loadExerciseTotals la ventana del mes tal cual", async () => {
    vi.mocked(loadExerciseTotals).mockResolvedValue(zeroTotals());
    const month = { firstDay: "2026-02-01", lastDay: "2026-02-28" };
    const { db } = fakeDb([rowsOf("2026-02-24")]);
    await loadPeriodFacts(db, ctx, 7, month);
    expect(vi.mocked(loadExerciseTotals).mock.calls[0]?.[4]).toBe(month);
  });
});

describe("loadPeriodFacts: sin sesiones", () => {
  it("sin filas devuelve sesiones 0 y líneas vacías, sin la lectura cara", async () => {
    const { db, selects } = fakeDb([[]]);
    const facts = await loadPeriodFacts(db, ctx, 7, WEEK);
    expect(facts).toEqual({ sessions: 0, dates: [], lines: [] });
    expect(loadExerciseTotals).not.toHaveBeenCalled();
    expect(selects()).toBe(1);
  });

  it("con filas solo fuera de la ventana tampoco paga la lectura cara", async () => {
    const { db } = fakeDb([rowsOf("2026-12-01", "2026-12-20")]);
    const facts = await loadPeriodFacts(db, ctx, 7, WEEK);
    expect(facts).toEqual({ sessions: 0, dates: [], lines: [] });
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });
});

describe("loadPeriodFacts: ventana inválida", () => {
  it.each([
    [
      "lastDay anterior a firstDay",
      { firstDay: "2026-12-13", lastDay: "2026-12-07" },
    ],
    ["fecha inexistente", { firstDay: "2026-02-30", lastDay: "2026-03-05" }],
    ["texto cualquiera", { firstDay: "hoy", lastDay: "mañana" }],
  ])("%s rechaza y no consulta nada", async (_name, window) => {
    const { db, remaining, selects } = fakeDb([rowsOf("2026-12-07")]);
    await expect(loadPeriodFacts(db, ctx, 7, window)).rejects.toThrow(
      /ventana/i,
    );
    expect(selects()).toBe(0);
    expect(remaining()).toBe(1);
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });
});

// ─── el cuerpo movido sigue entero ────────────────────────────────────────────

describe("loadExerciseTotals = loadYearExerciseTotals con YEAR_WINDOW", () => {
  type YearExercises = typeof import("../../src/modules/share/year-exercises");

  // 2026-11-23 es el lunes de la semana 40 de la plani, y el 24 su martes.
  const attended = [
    { sessionDate: "2026-11-23", activityName: "General", isSpecial: false },
    { sessionDate: "2026-11-24", activityName: "General", isSpecial: false },
  ];
  const prescription = (
    dayId: string,
    blockId: number,
    over: Record<string, unknown>,
  ) => ({
    dayId,
    blockId,
    role: "NUCLEUS",
    formatName: "Series",
    formatParams: null,
    exerciseName: "",
    contraction: null,
    reps: 0,
    seconds: 0,
    route: null,
    category: null,
    ...over,
  });
  const reads = (): unknown[][] => [
    attended,
    [{ level: "alfa" }],
    [],
    [
      { id: 1, dayId: "W40-lunes-alfa" },
      { id: 2, dayId: "W40-martes-alfa" },
    ],
    [
      prescription("W40-lunes-alfa", 1, {
        exerciseName: "PL.UP RACK",
        contraction: "EXC",
        reps: 30,
        route: "OAP",
        category: "PULL VERTICAL",
      }),
      prescription("W40-lunes-alfa", 2, {
        exerciseName: "PLANK FLOOR",
        contraction: "ISO",
        seconds: 200,
        route: "PL",
        category: "PUSH HORIZONTAL",
      }),
      prescription("W40-martes-alfa", 3, {
        exerciseName: "PL.UP RACK",
        contraction: "EXC",
        reps: 30,
        route: "OAP",
        category: "PULL VERTICAL",
      }),
      prescription("W40-martes-alfa", 4, {
        exerciseName: "PLANK FLOOR",
        contraction: "ISO",
        seconds: 200,
        route: "PL",
        category: "PUSH HORIZONTAL",
      }),
    ],
  ];

  it("las dos funciones devuelven lo mismo: 60 dominadas, 400 s de plancha, 2 días", async () => {
    const actual = await vi.importActual<YearExercises>(
      "../../src/modules/share/year-exercises",
    );
    const viaYear = await actual.loadYearExerciseTotals(
      fakeDb(reads()).db,
      ctx,
      7,
      [],
    );
    const viaWindow = await actual.loadExerciseTotals(
      fakeDb(reads()).db,
      ctx,
      7,
      [],
      YEAR_WINDOW,
    );
    expect(viaYear).toEqual({
      pullUps: 60,
      verticalSeconds: 0,
      plankSeconds: 400,
      squats: 0,
      rows: 0,
      pushUps: 0,
      lunges: 0,
      frontLeverSeconds: 0,
      daysCounted: 2,
    });
    expect(viaWindow).toEqual(viaYear);
  });

  it("loadExerciseTotals acepta una ventana de semana", async () => {
    const actual = await vi.importActual<YearExercises>(
      "../../src/modules/share/year-exercises",
    );
    const totals = await actual.loadExerciseTotals(
      fakeDb(reads()).db,
      ctx,
      7,
      [],
      { firstDay: "2026-11-23", lastDay: "2026-11-29" },
    );
    expect(totals.pullUps).toBe(60);
    expect(totals.daysCounted).toBe(2);
  });
});

// ─── reglas de fuente contra la duplicación ──────────────────────────────────

const SHARE_DIR = resolve(__dirname, "../../src/modules/share");

/** Texto del archivo sin comentarios de línea ni de bloque. */
function code(file: string): string {
  return readFileSync(resolve(SHARE_DIR, file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "")
    .replace(/\s\/\/.*$/gm, "");
}

function count(text: string, pattern: RegExp): number {
  return (text.match(pattern) ?? []).length;
}

const SHARE_FILES = readdirSync(SHARE_DIR).filter((f) => f.endsWith(".ts"));

describe("fuente: una sola consulta de ejercicios", () => {
  const src = code("year-exercises.ts");

  it("cada tabla se lee una sola vez", () => {
    expect(count(src, /\.from\(attendance\)/g)).toBe(1);
    expect(count(src, /\.from\(sessionPrescriptions\)/g)).toBe(1);
    expect(count(src, /\.from\(sessions\)/g)).toBe(1);
  });

  it("no menciona las constantes del año: la ventana llega por parámetro", () => {
    expect(src).not.toMatch(/YEAR_FIRST_DAY/);
    expect(src).not.toMatch(/YEAR_LAST_DAY/);
  });

  it("YEAR_WINDOW aparece solo en el import y en el envoltorio", () => {
    expect(count(src, /\bYEAR_WINDOW\b/g)).toBe(2);
    expect(src).toMatch(
      /loadExerciseTotals\(db, ctx, userId, levelRows, YEAR_WINDOW\)/,
    );
  });
});

describe("fuente: el período no copia el cálculo", () => {
  it.each(["period-summary.ts", "period-rules.ts"])(
    "%s no tiene consultas, escalas ni familias propias",
    (file) => {
      const src = code(file);
      expect(src).not.toMatch(/\.from\(/);
      expect(src).not.toMatch(/repsScale\s*:/);
      expect(src).not.toMatch(/minutesScale\s*:/);
      expect(src).not.toMatch(/EXERCISE_FAMILIES/);
    },
  );

  it("period-summary.ts delega en loadExerciseTotals y loadSessionRows", () => {
    const src = code("period-summary.ts");
    expect(src).toMatch(/loadExerciseTotals\(/);
    expect(src).toMatch(/loadSessionRows\(/);
  });

  it("period-rules.ts usa la escala fina por nombre", () => {
    expect(code("period-rules.ts")).toMatch(
      /periodExerciseLinesOf\(exerciseTotals, PERIOD_EXERCISE_LINE_RULES\)/,
    );
  });
});

describe("fuente: una sola definición en todo el módulo share", () => {
  it("repsScale se define solo en year-exercise-lines.ts", () => {
    const files = SHARE_FILES.filter((f) => /repsScale\s*:/.test(code(f)));
    expect(files).toEqual(["year-exercise-lines.ts"]);
  });

  it("function floorToScale existe una sola vez", () => {
    const total = SHARE_FILES.reduce(
      (n, f) => n + count(code(f), /function floorToScale\b/g),
      0,
    );
    expect(total).toBe(1);
  });

  it("EXERCISE_FAMILIES se declara una sola vez", () => {
    const total = SHARE_FILES.reduce(
      (n, f) => n + count(code(f), /\bEXERCISE_FAMILIES\s*(:[^=\n]*)?=/g),
      0,
    );
    expect(total).toBe(1);
  });

  it("la lectura de completed_sessions por rango vive solo en session-rows.ts y countYearSessions", () => {
    const files = SHARE_FILES.filter((f) =>
      /\.from\(completedSessions\)/.test(code(f)),
    );
    // achievement-summary.ts (226-05) cuenta días distintos para las hazañas:
    // es un COUNT, no carga filas de sesiones, así que no duplica loadSessionRows.
    expect(files).toEqual([
      "achievement-summary.ts",
      "session-rows.ts",
      "year-summary.ts",
    ]);
    expect(
      count(code("achievement-summary.ts"), /\.from\(completedSessions\)/g),
    ).toBe(1);
    expect(count(code("year-summary.ts"), /\.from\(completedSessions\)/g)).toBe(
      1,
    );
    expect(count(code("session-rows.ts"), /\.from\(completedSessions\)/g)).toBe(
      1,
    );
  });

  it("year-summary.ts lee las sesiones con loadSessionRows y la ventana del año", () => {
    expect(code("year-summary.ts")).toMatch(
      /loadSessionRows\(db, ctx, userId, YEAR_WINDOW\)/,
    );
  });
});
