/**
 * Unit tests de `loadYearSummary` con `only` (fase 225, plan 15, T-225-39): qué lecturas caras
 * (porcentaje y ejercicios) se disparan según el piso y la tarjeta que se valida.
 *
 * El `db` es falso: un objeto encadenable (cada método devuelve el mismo objeto) cuyo `then`
 * resuelve el siguiente resultado de una cola. Las dos lecturas caras son espías.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantContext } from "../../src/modules/shared/tenant";
import type { DbInstance } from "../../src/modules/share/year-db";

vi.mock("../../src/modules/share/year-percent", () => ({
  loadTrainingDistribution: vi.fn(async () => ({
    all: [],
    byBranch: new Map(),
    byUser: new Map(),
  })),
}));
vi.mock("../../src/modules/share/year-exercises", () => ({
  loadYearExerciseTotals: vi.fn(async () => ({
    pullUps: 0,
    verticalSeconds: 0,
    plankSeconds: 0,
    squats: 0,
    daysCounted: 0,
  })),
}));

import { loadYearSummary } from "../../src/modules/share/year-summary";
import { loadTrainingDistribution } from "../../src/modules/share/year-percent";
import { loadYearExerciseTotals } from "../../src/modules/share/year-exercises";

const ctx = { tenantId: 1 } as unknown as TenantContext;

function dates(
  n: number,
): Array<{ date: string; level: string; dayId: string }> {
  return Array.from({ length: n }, (_, i) => ({
    date: `2026-03-${String(i + 1).padStart(2, "0")}`,
    level: "sigma",
    dayId: `W1-lunes-${i}`,
  }));
}

/** Cada `await` de la cadena consume el siguiente resultado de la cola (vacío si se acabó). */
function fakeDb(results: unknown[][]): DbInstance {
  const queue = [...results];
  const chain: Record<string, unknown> = {};
  const passthrough = [
    "select",
    "from",
    "leftJoin",
    "innerJoin",
    "where",
    "limit",
    "groupBy",
    "orderBy",
  ];
  for (const name of passthrough) chain[name] = () => chain;
  chain.then = (resolve: (rows: unknown[]) => void) =>
    resolve(queue.shift() ?? []);
  return chain as unknown as DbInstance;
}

/** Resultados en el orden de consulta de `loadYearSummary`: a sesiones, luego el resto vacío. */
function dbWithSessions(n: number): DbInstance {
  return fakeDb([dates(n)]);
}

beforeEach(() => {
  vi.mocked(loadTrainingDistribution).mockClear();
  vi.mocked(loadYearExerciseTotals).mockClear();
});

describe("loadYearSummary: lecturas caras según la tarjeta (T-225-39)", () => {
  it("only 1 no dispara ninguna lectura cara", async () => {
    await loadYearSummary(dbWithSessions(10), ctx, 7, "2026-12-10", {
      only: 1,
    });
    expect(loadTrainingDistribution).not.toHaveBeenCalled();
    expect(loadYearExerciseTotals).not.toHaveBeenCalled();
  });

  it("only 3 lee solo el porcentaje", async () => {
    await loadYearSummary(dbWithSessions(10), ctx, 7, "2026-12-10", {
      only: 3,
    });
    expect(loadTrainingDistribution).toHaveBeenCalledTimes(1);
    expect(loadYearExerciseTotals).not.toHaveBeenCalled();
  });

  it("only 4 lee solo los ejercicios, con las filas de completed_sessions", async () => {
    await loadYearSummary(dbWithSessions(10), ctx, 7, "2026-12-10", {
      only: 4,
    });
    expect(loadTrainingDistribution).not.toHaveBeenCalled();
    expect(loadYearExerciseTotals).toHaveBeenCalledTimes(1);
    const levelRows = vi.mocked(loadYearExerciseTotals).mock.calls[0]?.[3];
    expect(levelRows).toHaveLength(10);
    expect(levelRows?.[0]).toEqual({
      date: "2026-03-01",
      level: "sigma",
      dayId: "W1-lunes-0",
    });
  });

  it("sin options (la ruta) lee las dos", async () => {
    await loadYearSummary(dbWithSessions(10), ctx, 7, "2026-12-10");
    expect(loadTrainingDistribution).toHaveBeenCalledTimes(1);
    expect(loadYearExerciseTotals).toHaveBeenCalledTimes(1);
  });

  it("con 9 fechas distintas no lee ninguna, con o sin only", async () => {
    await loadYearSummary(dbWithSessions(9), ctx, 7, "2026-12-10");
    await loadYearSummary(dbWithSessions(9), ctx, 7, "2026-12-10", { only: 3 });
    await loadYearSummary(dbWithSessions(9), ctx, 7, "2026-12-10", { only: 4 });
    expect(loadTrainingDistribution).not.toHaveBeenCalled();
    expect(loadYearExerciseTotals).not.toHaveBeenCalled();
  });
});
