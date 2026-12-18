/**
 * Unit tests de las lecturas del período cerrado (fase 227, plan 04, D-04, D-09, D-10, supuesto 4):
 * `loadPeriodFacts` con mínimo de sesiones, `countPeriodSessions`, `readPeriodPieceState` y
 * `loadOfferedPeriod`.
 *
 * `session-rows` y `year-exercises` están simulados (la lectura cara no se ejecuta, solo se
 * cuenta), y el `db` es un objeto encadenable falso para `share_pieces`. El `db` falso NO evalúa
 * el `where`: ni el alumno, ni la tenancy ni el `pieceRef` los prueba este archivo, sino las
 * integraciones de los planes 05, 06 y 08 contra MySQL.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantContext } from "../../src/modules/shared/tenant";
import type { DbInstance } from "../../src/modules/share/year-db";
import type { YearExerciseTotals } from "../../src/modules/share/year-exercise-lines";

vi.mock("../../src/modules/share/year-exercises", () => ({
  loadExerciseTotals: vi.fn(),
  loadYearExerciseTotals: vi.fn(),
}));
vi.mock("../../src/modules/share/session-rows", () => ({
  loadSessionRows: vi.fn(),
}));

import { loadExerciseTotals } from "../../src/modules/share/year-exercises";
import { loadSessionRows } from "../../src/modules/share/session-rows";
import {
  countPeriodSessions,
  loadOfferedPeriod,
  loadPeriodFacts,
  readPeriodPieceState,
} from "../../src/modules/share/period-summary";

const ctx = { tenantId: 1 } as unknown as TenantContext;

interface FakeDb {
  db: DbInstance;
  selects: () => number;
}

/** Cada `await` de la cadena consume el siguiente resultado de la cola (vacío si se acabó). */
function fakeDb(results: unknown[][]): FakeDb {
  const queue = [...results];
  let selectCount = 0;
  const chain: Record<string, unknown> = {};
  for (const name of ["from", "where", "limit", "orderBy"]) {
    chain[name] = () => chain;
  }
  chain.select = () => {
    selectCount += 1;
    return chain;
  };
  chain.then = (resolve: (rows: unknown[]) => void) =>
    resolve(queue.shift() ?? []);
  return { db: chain as unknown as DbInstance, selects: () => selectCount };
}

const WEEK = { firstDay: "2026-12-07", lastDay: "2026-12-13" };
const MONTH = { firstDay: "2026-11-01", lastDay: "2026-11-30" };

function rowsOf(...dates: string[]) {
  return dates.map((date, i) => ({
    date,
    level: "alfa",
    dayId: `W41-lunes-alfa-${i}`,
  }));
}

function totalsWithPullUps(): YearExerciseTotals {
  return {
    pullUps: 18.75,
    verticalSeconds: 0,
    plankSeconds: 0,
    squats: 0,
    rows: 0,
    pushUps: 0,
    lunges: 0,
    frontLeverSeconds: 0,
    daysCounted: 3,
  };
}

const NOT_SEEN = [{ firstPresentedAt: null, firstSharedAt: null }];
const PRESENTED = [{ firstPresentedAt: new Date(), firstSharedAt: null }];
const SHARED = [{ firstPresentedAt: new Date(), firstSharedAt: new Date() }];
const SHARED_NOT_PRESENTED = [
  { firstPresentedAt: null, firstSharedAt: new Date() },
];

beforeEach(() => {
  vi.mocked(loadExerciseTotals).mockReset();
  vi.mocked(loadSessionRows).mockReset();
});

// ─── loadPeriodFacts con mínimo ───────────────────────────────────────────────

describe("loadPeriodFacts: minSessions corta antes de la lectura cara (D-04)", () => {
  it("con una sola fecha y mínimo 2: sesiones 1, sin líneas y sin leer ejercicios", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(rowsOf("2026-12-08"));
    const facts = await loadPeriodFacts(fakeDb([]).db, ctx, 7, WEEK, {
      minSessions: 2,
    });
    expect(facts).toEqual({ sessions: 1, dates: ["2026-12-08"], lines: [] });
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });

  it("varias filas de la MISMA fecha no alcanzan el mínimo", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-12-08", "2026-12-08", "2026-12-08"),
    );
    const facts = await loadPeriodFacts(fakeDb([]).db, ctx, 7, WEEK, {
      minSessions: 2,
    });
    expect(facts.sessions).toBe(1);
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });

  it("con dos fechas distintas y mínimo 2: lee ejercicios una vez", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-12-08", "2026-12-10"),
    );
    vi.mocked(loadExerciseTotals).mockResolvedValue(totalsWithPullUps());
    const facts = await loadPeriodFacts(fakeDb([]).db, ctx, 7, WEEK, {
      minSessions: 2,
    });
    expect(loadExerciseTotals).toHaveBeenCalledTimes(1);
    expect(facts.sessions).toBe(2);
    expect(facts.lines).toEqual([
      { family: "pullUps", unit: "reps", atLeast: 15 },
    ]);
  });

  it("una fecha fuera de la ventana no cuenta para el mínimo", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-12-08", "2026-12-20"),
    );
    const facts = await loadPeriodFacts(fakeDb([]).db, ctx, 7, WEEK, {
      minSessions: 2,
    });
    expect(facts).toEqual({ sessions: 1, dates: ["2026-12-08"], lines: [] });
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });

  it("sin opciones: igual que antes (0 sesiones no lee ejercicios, 1 sí)", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue([]);
    expect(await loadPeriodFacts(fakeDb([]).db, ctx, 7, WEEK)).toEqual({
      sessions: 0,
      dates: [],
      lines: [],
    });
    expect(loadExerciseTotals).not.toHaveBeenCalled();

    vi.mocked(loadSessionRows).mockResolvedValue(rowsOf("2026-12-08"));
    vi.mocked(loadExerciseTotals).mockResolvedValue(totalsWithPullUps());
    const one = await loadPeriodFacts(fakeDb([]).db, ctx, 7, WEEK);
    expect(one.sessions).toBe(1);
    expect(loadExerciseTotals).toHaveBeenCalledTimes(1);
  });

  it("una ventana inválida sigue rechazando sin leer nada", async () => {
    await expect(
      loadPeriodFacts(
        fakeDb([]).db,
        ctx,
        7,
        { firstDay: "2026-12-13", lastDay: "2026-12-07" },
        { minSessions: 2 },
      ),
    ).rejects.toThrow(/ventana/i);
    expect(loadSessionRows).not.toHaveBeenCalled();
  });
});

// ─── countPeriodSessions ──────────────────────────────────────────────────────

describe("countPeriodSessions", () => {
  it("cuenta solo las fechas distintas de adentro y no lee ejercicios", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf(
        "2026-12-07",
        "2026-12-07",
        "2026-12-09",
        "2026-12-06", // un día antes de la ventana
        "2026-12-14", // un día después
      ),
    );
    const n = await countPeriodSessions(fakeDb([]).db, ctx, 7, WEEK);
    expect(n).toBe(2);
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });

  it("incluye los dos bordes de la ventana", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-12-07", "2026-12-13"),
    );
    expect(await countPeriodSessions(fakeDb([]).db, ctx, 7, WEEK)).toBe(2);
  });

  it("pasa a loadSessionRows el alumno y la ventana", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue([]);
    const { db } = fakeDb([]);
    expect(await countPeriodSessions(db, ctx, 7, MONTH)).toBe(0);
    const call = vi.mocked(loadSessionRows).mock.calls[0];
    expect(call?.[0]).toBe(db);
    expect(call?.[2]).toBe(7);
    expect(call?.[3]).toBe(MONTH);
  });

  it("una ventana inválida rechaza sin leer", async () => {
    await expect(
      countPeriodSessions(fakeDb([]).db, ctx, 7, {
        firstDay: "hoy",
        lastDay: "mañana",
      }),
    ).rejects.toThrow(/ventana/i);
    expect(loadSessionRows).not.toHaveBeenCalled();
  });
});

// ─── readPeriodPieceState ─────────────────────────────────────────────────────

describe("readPeriodPieceState: UNA consulta a share_pieces", () => {
  it("sin fila: ni presentada ni compartida", async () => {
    const { db, selects } = fakeDb([[]]);
    expect(await readPeriodPieceState(db, ctx, 7, "week", 20261207)).toEqual({
      presented: false,
      shared: false,
    });
    expect(selects()).toBe(1);
  });

  it("fila sin fechas: ni presentada ni compartida", async () => {
    const { db } = fakeDb([NOT_SEEN]);
    expect(await readPeriodPieceState(db, ctx, 7, "month", 202611)).toEqual({
      presented: false,
      shared: false,
    });
  });

  it("firstPresentedAt puesto: presentada, no compartida", async () => {
    const { db, selects } = fakeDb([PRESENTED]);
    expect(await readPeriodPieceState(db, ctx, 7, "week", 20261207)).toEqual({
      presented: true,
      shared: false,
    });
    expect(selects()).toBe(1);
  });

  it("firstSharedAt puesto: compartida (aunque nunca se haya presentado)", async () => {
    const { db } = fakeDb([SHARED_NOT_PRESENTED]);
    expect(await readPeriodPieceState(db, ctx, 7, "week", 20261207)).toEqual({
      presented: false,
      shared: true,
    });
  });

  it("las dos fechas: presentada y compartida", async () => {
    const { db } = fakeDb([SHARED]);
    expect(await readPeriodPieceState(db, ctx, 7, "month", 202611)).toEqual({
      presented: true,
      shared: true,
    });
  });
});

// ─── loadOfferedPeriod ─────────────────────────────────────────────────────────

describe("loadOfferedPeriod: el aviso corta si ya se vio (stopIfSeen)", () => {
  it("pieza ya presentada: null y sin leer sesiones", async () => {
    const { db, selects } = fakeDb([PRESENTED]);
    const out = await loadOfferedPeriod(db, ctx, 7, "week", "2026-12-16", {
      stopIfSeen: true,
    });
    expect(out).toBeNull();
    expect(selects()).toBe(1);
    expect(loadSessionRows).not.toHaveBeenCalled();
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });

  it("pieza ya compartida (supuesto 4): null y sin leer sesiones", async () => {
    const { db } = fakeDb([SHARED_NOT_PRESENTED]);
    const out = await loadOfferedPeriod(db, ctx, 7, "week", "2026-12-16", {
      stopIfSeen: true,
    });
    expect(out).toBeNull();
    expect(loadSessionRows).not.toHaveBeenCalled();
  });

  it("pieza sin ver y con sesiones suficientes: la devuelve", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-12-07", "2026-12-09"),
    );
    vi.mocked(loadExerciseTotals).mockResolvedValue(totalsWithPullUps());
    const { db } = fakeDb([[]]);
    const out = await loadOfferedPeriod(db, ctx, 7, "week", "2026-12-16", {
      stopIfSeen: true,
    });
    expect(out?.sessions).toBe(2);
    expect(out?.presented).toBe(false);
    expect(out?.shared).toBe(false);
  });
});

describe("loadOfferedPeriod: la tarjeta de Ágora lo sigue mostrando (stopIfSeen false, D-10)", () => {
  it("semana compartida con 3 sesiones: la devuelve entera, con shared true", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-12-07", "2026-12-09", "2026-12-11"),
    );
    vi.mocked(loadExerciseTotals).mockResolvedValue(totalsWithPullUps());
    const { db } = fakeDb([SHARED_NOT_PRESENTED]);
    const out = await loadOfferedPeriod(db, ctx, 7, "week", "2026-12-16", {
      stopIfSeen: false,
    });
    expect(out).toEqual({
      kind: "week",
      ref: 20261207,
      start: "2026-12-07",
      end: "2026-12-13",
      sessions: 3,
      days: ["2026-12-07", "2026-12-09", "2026-12-11"],
      presented: false,
      shared: true,
      exercises: [{ family: "pullUps", unit: "reps", atLeast: 15 }],
    });
  });

  it("mes presentado y compartido con 4 sesiones: el mes cerrado", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-11-03", "2026-11-10", "2026-11-17", "2026-11-24"),
    );
    vi.mocked(loadExerciseTotals).mockResolvedValue(totalsWithPullUps());
    const { db } = fakeDb([SHARED]);
    const out = await loadOfferedPeriod(db, ctx, 7, "month", "2026-12-31", {
      stopIfSeen: false,
    });
    expect(out).toMatchObject({
      kind: "month",
      ref: 202611,
      start: "2026-11-01",
      end: "2026-11-30",
      sessions: 4,
      presented: true,
      shared: true,
    });
  });
});

describe("loadOfferedPeriod: el mínimo de sesiones (D-04)", () => {
  it("semana con 1 sesión: null y sin leer ejercicios", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(rowsOf("2026-12-08"));
    const out = await loadOfferedPeriod(
      fakeDb([[]]).db,
      ctx,
      7,
      "week",
      "2026-12-16",
      { stopIfSeen: false },
    );
    expect(out).toBeNull();
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });

  it("semana con 2 sesiones: sí", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-12-08", "2026-12-09"),
    );
    vi.mocked(loadExerciseTotals).mockResolvedValue(totalsWithPullUps());
    const out = await loadOfferedPeriod(
      fakeDb([[]]).db,
      ctx,
      7,
      "week",
      "2026-12-16",
      { stopIfSeen: false },
    );
    expect(out?.sessions).toBe(2);
  });

  it("mes con 3 sesiones: null y sin leer ejercicios", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-11-03", "2026-11-10", "2026-11-17"),
    );
    const out = await loadOfferedPeriod(
      fakeDb([[]]).db,
      ctx,
      7,
      "month",
      "2026-12-05",
      { stopIfSeen: false },
    );
    expect(out).toBeNull();
    expect(loadExerciseTotals).not.toHaveBeenCalled();
  });

  it("mes con 4 sesiones: sí", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue(
      rowsOf("2026-11-03", "2026-11-10", "2026-11-17", "2026-11-24"),
    );
    vi.mocked(loadExerciseTotals).mockResolvedValue(totalsWithPullUps());
    const out = await loadOfferedPeriod(
      fakeDb([[]]).db,
      ctx,
      7,
      "month",
      "2026-12-05",
      { stopIfSeen: false },
    );
    expect(out?.sessions).toBe(4);
  });

  it("sin sesiones: null", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue([]);
    const out = await loadOfferedPeriod(
      fakeDb([[]]).db,
      ctx,
      7,
      "week",
      "2026-12-16",
      { stopIfSeen: false },
    );
    expect(out).toBeNull();
  });
});

describe("loadOfferedPeriod: lee la ventana del último período CERRADO", () => {
  it("semana: el miércoles 16 lee del 7 al 13, no la semana en curso", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue([]);
    await loadOfferedPeriod(fakeDb([[]]).db, ctx, 7, "week", "2026-12-16", {
      stopIfSeen: false,
    });
    expect(vi.mocked(loadSessionRows).mock.calls[0]?.[3]).toEqual(WEEK);
  });

  it("semana: el lunes 21 ya lee del 14 al 20 (la vieja no se acumula)", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue([]);
    await loadOfferedPeriod(fakeDb([[]]).db, ctx, 7, "week", "2026-12-21", {
      stopIfSeen: false,
    });
    expect(vi.mocked(loadSessionRows).mock.calls[0]?.[3]).toEqual({
      firstDay: "2026-12-14",
      lastDay: "2026-12-20",
    });
  });

  it("mes: el 5 de diciembre lee noviembre entero", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue([]);
    await loadOfferedPeriod(fakeDb([[]]).db, ctx, 7, "month", "2026-12-05", {
      stopIfSeen: false,
    });
    expect(vi.mocked(loadSessionRows).mock.calls[0]?.[3]).toEqual(MONTH);
  });

  it("mes: el 15 de enero lee diciembre del año anterior", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue([]);
    await loadOfferedPeriod(fakeDb([[]]).db, ctx, 7, "month", "2027-01-15", {
      stopIfSeen: false,
    });
    expect(vi.mocked(loadSessionRows).mock.calls[0]?.[3]).toEqual({
      firstDay: "2026-12-01",
      lastDay: "2026-12-31",
    });
  });

  it("con un hoy inválido lanza sin tocar la base", async () => {
    const { db, selects } = fakeDb([[]]);
    await expect(
      loadOfferedPeriod(db, ctx, 7, "week", "2026-13-01", {
        stopIfSeen: false,
      }),
    ).rejects.toThrow();
    expect(selects()).toBe(0);
    expect(loadSessionRows).not.toHaveBeenCalled();
  });

  it("pasa a loadSessionRows el alumno que se pidió", async () => {
    vi.mocked(loadSessionRows).mockResolvedValue([]);
    const { db } = fakeDb([[]]);
    await loadOfferedPeriod(db, ctx, 42, "week", "2026-12-16", {
      stopIfSeen: false,
    });
    const call = vi.mocked(loadSessionRows).mock.calls[0];
    expect(call?.[0]).toBe(db);
    expect(call?.[2]).toBe(42);
  });
});
