/**
 * Unit tests del aviso de «Mi semana» y «Mi mes» (fase 227, plan 08, D-01, D-02, D-04, D-16).
 *
 * Sin DB: `period-summary` y `year-summary` (`branchToday`) van simulados. Los proveedores se
 * capturan con un `registerSplashProvider` de mentira (como `share-year-splash.test.ts`) y se
 * llaman a mano. Las ventanas, el alumno y el gimnasio de las lecturas los cubre la integración.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ClosedPeriod } from "../../src/modules/share/period-summary";
import type { SplashProvider } from "../../src/modules/share/splash-providers";
import type { SplashPiece } from "../../src/modules/share/types";

const mocks = vi.hoisted(() => ({
  branchToday: vi.fn<() => Promise<string>>(),
  loadClosedPeriod: vi.fn<() => Promise<unknown>>(),
}));

vi.mock("../../src/modules/share/year-summary", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../../src/modules/share/year-summary")
    >();
  return { ...actual, branchToday: mocks.branchToday };
});

vi.mock("../../src/modules/share/period-summary", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../../src/modules/share/period-summary")
    >();
  return { ...actual, loadClosedPeriod: mocks.loadClosedPeriod };
});

const noDb = null as never;
const ctx = { tenantId: 1 };

function closed(over: Partial<ClosedPeriod> = {}): ClosedPeriod {
  return {
    kind: "week",
    ref: 20261207,
    start: "2026-12-07",
    end: "2026-12-13",
    sessions: 3,
    exercises: [{ family: "pullUps", unit: "reps", atLeast: 100 }],
    presented: false,
    shared: false,
    ...over,
  };
}

beforeEach(() => {
  mocks.branchToday.mockReset().mockResolvedValue("2026-12-20");
  mocks.loadClosedPeriod.mockReset().mockResolvedValue(null);
});

/** Los proveedores `week` y `month` que `period-splash` le pasa al registro (registro de mentira). */
async function providers(): Promise<
  Record<
    "week" | "month",
    (...args: Parameters<SplashProvider>) => Promise<SplashPiece | null>
  >
> {
  const register = vi.fn<(kind: string, fn: SplashProvider) => () => void>(
    () => () => undefined,
  );
  vi.resetModules();
  vi.doMock("../../src/modules/share/splash-providers", () => ({
    registerSplashProvider: register,
  }));
  await import("../../src/modules/share/period-splash");
  vi.doUnmock("../../src/modules/share/splash-providers");

  const byKind = new Map(register.mock.calls.map(([kind, fn]) => [kind, fn]));
  expect([...byKind.keys()].sort()).toEqual(["month", "week"]);
  expect(register).toHaveBeenCalledTimes(2);
  const wrap =
    (fn: SplashProvider) =>
    async (...args: Parameters<SplashProvider>) => {
      const out = await fn(...args);
      expect(Array.isArray(out)).toBe(false);
      return out as SplashPiece | null;
    };
  const week = byKind.get("week");
  const month = byKind.get("month");
  if (!week || !month) throw new Error("faltan los proveedores");
  return { week: wrap(week), month: wrap(month) };
}

describe("periodSplashPiece: la pieza de aviso (fase 227, plan 08)", () => {
  async function build(period: ClosedPeriod): Promise<SplashPiece> {
    vi.resetModules();
    vi.doMock("../../src/modules/share/splash-providers", () => ({
      registerSplashProvider: () => () => undefined,
    }));
    const mod = await import("../../src/modules/share/period-splash");
    vi.doUnmock("../../src/modules/share/splash-providers");
    return mod.periodSplashPiece(period);
  }

  it("la semana: título, kicker y bajada exactos, con el ref y las líneas del período", async () => {
    const piece = await build(closed());
    expect(piece).toEqual({
      kind: "week",
      ref: 20261207,
      title: "Tu semana está lista",
      subtitle: "",
      content: {
        kicker: "MI SEMANA",
        hero: { value: "3", unit: "sesiones" },
        exercises: [{ family: "pullUps", unit: "reps", atLeast: 100 }],
        messageLead: "Mirá mi semana en El Templo.",
      },
    });
  });

  it("el mes: título, kicker y bajada exactos", async () => {
    const piece = await build(
      closed({ kind: "month", ref: 202611, sessions: 9, exercises: [] }),
    );
    expect(piece.kind).toBe("month");
    expect(piece.ref).toBe(202611);
    expect(piece.title).toBe("Tu mes está listo");
    expect(piece.subtitle).toBe("");
    expect(piece.content.kicker).toBe("MI MES");
    expect(piece.content.hero).toEqual({ value: "9", unit: "sesiones" });
    expect(piece.content.exercises).toEqual([]);
    expect(piece.content.messageLead).toBe("Mirá mi mes en El Templo.");
  });

  it("con una sesión dice «sesión» y el número sigue siendo solo dígitos", async () => {
    const piece = await build(closed({ sessions: 1 }));
    expect(piece.content.hero).toEqual({ value: "1", unit: "sesión" });
    expect(piece.content.hero.value).toMatch(/^\d+$/);
  });

  it("el número de sesiones es siempre solo dígitos (la app dibuja semana y mes con eso)", async () => {
    for (const sessions of [2, 4, 10, 31]) {
      const piece = await build(closed({ sessions }));
      expect(piece.content.hero.value).toMatch(/^\d+$/);
    }
  });
});

describe("proveedor del mes (D-02): vale del día 1 al 10", () => {
  it("el día 10 pide el mes cerrado con stopIfSeen y devuelve la pieza 202611", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-10");
    mocks.loadClosedPeriod.mockResolvedValue(
      closed({ kind: "month", ref: 202611, sessions: 5 }),
    );
    const piece = await (await providers()).month(noDb, ctx, 7);

    expect(piece?.kind).toBe("month");
    expect(piece?.ref).toBe(202611);
    expect(mocks.loadClosedPeriod).toHaveBeenCalledTimes(1);
    expect(mocks.loadClosedPeriod).toHaveBeenCalledWith(
      noDb,
      ctx,
      7,
      "month",
      "2026-12-10",
      { stopIfSeen: true },
    );
  });

  it("el día 1 también avisa", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-01");
    mocks.loadClosedPeriod.mockResolvedValue(
      closed({ kind: "month", ref: 202611 }),
    );
    expect(await (await providers()).month(noDb, ctx, 7)).not.toBeNull();
  });

  it("el día 11 devuelve null y NO lee nada del período (corte antes de cualquier lectura)", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-11");
    mocks.loadClosedPeriod.mockResolvedValue(
      closed({ kind: "month", ref: 202611 }),
    );
    const piece = await (await providers()).month(noDb, ctx, 7);

    expect(piece).toBeNull();
    expect(mocks.loadClosedPeriod).not.toHaveBeenCalled();
  });

  it("a fin de mes tampoco avisa y no lee", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-31");
    expect(await (await providers()).month(noDb, ctx, 7)).toBeNull();
    expect(mocks.loadClosedPeriod).not.toHaveBeenCalled();
  });

  it("dentro de la ventana, sin período (ya visto o debajo del mínimo) devuelve null", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-05");
    mocks.loadClosedPeriod.mockResolvedValue(null);
    expect(await (await providers()).month(noDb, ctx, 7)).toBeNull();
    expect(mocks.loadClosedPeriod).toHaveBeenCalledTimes(1);
  });
});

describe("proveedor de la semana (D-01): vale toda la semana siguiente", () => {
  it("el domingo pide la semana con ese «hoy» y stopIfSeen", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-20");
    mocks.loadClosedPeriod.mockResolvedValue(closed());
    const piece = await (await providers()).week(noDb, ctx, 9);

    expect(piece?.kind).toBe("week");
    expect(piece?.ref).toBe(20261207);
    expect(mocks.loadClosedPeriod).toHaveBeenCalledWith(
      noDb,
      ctx,
      9,
      "week",
      "2026-12-20",
      { stopIfSeen: true },
    );
  });

  it("sin corte por día del mes: el día 25 sigue pidiendo la semana", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-25");
    mocks.loadClosedPeriod.mockResolvedValue(closed());
    expect(await (await providers()).week(noDb, ctx, 9)).not.toBeNull();
    expect(mocks.loadClosedPeriod).toHaveBeenCalledTimes(1);
  });

  it("sin período (ya visto o debajo del mínimo) devuelve null", async () => {
    mocks.loadClosedPeriod.mockResolvedValue(null);
    expect(await (await providers()).week(noDb, ctx, 9)).toBeNull();
  });

  it("pasa el alumno y el gimnasio a la sede para resolver «hoy»", async () => {
    mocks.loadClosedPeriod.mockResolvedValue(null);
    await (await providers()).week(noDb, ctx, 42);
    expect(mocks.branchToday).toHaveBeenCalledWith(noDb, ctx, 42);
  });
});
