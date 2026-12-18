/**
 * Unit tests del aviso de «Mi semana» y «Mi mes» (fase 227, plan 08, D-01, D-02, D-04, D-16).
 *
 * Sin DB: `period-summary`, `period-class-wait` (las reservas de hoy) y `year-summary`
 * (`branchToday`) van simulados. Los proveedores se
 * capturan con un `registerSplashProvider` de mentira (como `share-year-splash.test.ts`) y se
 * llaman a mano. Las ventanas, el alumno y el gimnasio de las lecturas los cubre la integración.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OfferedPeriod } from "../../src/modules/share/period-summary";
import type { SplashProvider } from "../../src/modules/share/splash-providers";
import type { SplashPiece } from "../../src/modules/share/types";

const mocks = vi.hoisted(() => ({
  branchToday: vi.fn<() => Promise<string>>(),
  loadOfferedPeriod: vi.fn<() => Promise<unknown>>(),
  loadBookedClassEnds: vi.fn<() => Promise<Date[]>>(),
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
  return { ...actual, loadOfferedPeriod: mocks.loadOfferedPeriod };
});

vi.mock("../../src/modules/share/period-class-wait", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../../src/modules/share/period-class-wait")
    >();
  return { ...actual, loadBookedClassEnds: mocks.loadBookedClassEnds };
});

const noDb = null as never;
const HOUR_MS = 60 * 60 * 1000;
const ctx = { tenantId: 1 };

function closed(over: Partial<OfferedPeriod> = {}): OfferedPeriod {
  return {
    kind: "week",
    ref: 20261207,
    start: "2026-12-07",
    end: "2026-12-13",
    sessions: 3,
    days: ["2026-12-07", "2026-12-09", "2026-12-11"],
    exercises: [{ family: "pullUps", unit: "reps", atLeast: 100 }],
    presented: false,
    shared: false,
    ...over,
  };
}

beforeEach(() => {
  mocks.branchToday.mockReset().mockResolvedValue("2026-12-20");
  mocks.loadOfferedPeriod.mockReset().mockResolvedValue(null);
  mocks.loadBookedClassEnds.mockReset().mockResolvedValue([]);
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
  async function build(period: OfferedPeriod): Promise<SplashPiece> {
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
        days: ["2026-12-07", "2026-12-09", "2026-12-11"],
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
    mocks.loadOfferedPeriod.mockResolvedValue(
      closed({ kind: "month", ref: 202611, sessions: 5 }),
    );
    const piece = await (await providers()).month(noDb, ctx, 7);

    expect(piece?.kind).toBe("month");
    expect(piece?.ref).toBe(202611);
    expect(mocks.loadOfferedPeriod).toHaveBeenCalledTimes(1);
    expect(mocks.loadOfferedPeriod).toHaveBeenCalledWith(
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
    mocks.loadOfferedPeriod.mockResolvedValue(
      closed({ kind: "month", ref: 202611 }),
    );
    expect(await (await providers()).month(noDb, ctx, 7)).not.toBeNull();
  });

  it("el día 11 devuelve null y NO lee nada del período (corte antes de cualquier lectura)", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-11");
    mocks.loadOfferedPeriod.mockResolvedValue(
      closed({ kind: "month", ref: 202611 }),
    );
    const piece = await (await providers()).month(noDb, ctx, 7);

    expect(piece).toBeNull();
    expect(mocks.loadOfferedPeriod).not.toHaveBeenCalled();
  });

  it("a fin de mes tampoco avisa y no lee", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-31");
    expect(await (await providers()).month(noDb, ctx, 7)).toBeNull();
    expect(mocks.loadOfferedPeriod).not.toHaveBeenCalled();
  });

  it("dentro de la ventana, sin período (ya visto o debajo del mínimo) devuelve null", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-05");
    mocks.loadOfferedPeriod.mockResolvedValue(null);
    expect(await (await providers()).month(noDb, ctx, 7)).toBeNull();
    expect(mocks.loadOfferedPeriod).toHaveBeenCalledTimes(1);
  });
});

describe("proveedor de la semana: desde su viernes hasta el jueves siguiente", () => {
  it("el domingo pide la semana con ese «hoy» y stopIfSeen", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-20");
    mocks.loadOfferedPeriod.mockResolvedValue(closed({ ref: 20261214 }));
    const piece = await (await providers()).week(noDb, ctx, 9);

    expect(piece?.kind).toBe("week");
    expect(piece?.ref).toBe(20261214);
    expect(mocks.loadOfferedPeriod).toHaveBeenCalledWith(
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
    mocks.loadOfferedPeriod.mockResolvedValue(closed());
    expect(await (await providers()).week(noDb, ctx, 9)).not.toBeNull();
    expect(mocks.loadOfferedPeriod).toHaveBeenCalledTimes(1);
  });

  it("sin período (ya visto o debajo del mínimo) devuelve null", async () => {
    mocks.loadOfferedPeriod.mockResolvedValue(null);
    expect(await (await providers()).week(noDb, ctx, 9)).toBeNull();
  });

  it("pasa el alumno y el gimnasio a la sede para resolver «hoy»", async () => {
    mocks.loadOfferedPeriod.mockResolvedValue(null);
    await (await providers()).week(noDb, ctx, 42);
    expect(mocks.branchToday).toHaveBeenCalledWith(noDb, ctx, 42);
  });
});

describe("proveedor de la semana: el viernes espera a que termine la clase reservada", () => {
  it("el viernes, con una clase de hoy que todavía no terminó, no avisa", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-18");
    mocks.loadOfferedPeriod.mockResolvedValue(closed({ ref: 20261214 }));
    mocks.loadBookedClassEnds.mockResolvedValue([
      new Date(Date.now() + HOUR_MS),
    ]);
    expect(await (await providers()).week(noDb, ctx, 9)).toBeNull();
    expect(mocks.loadBookedClassEnds).toHaveBeenCalledWith(
      noDb,
      ctx,
      9,
      "2026-12-18",
    );
  });

  it("el viernes, terminada la clase de hoy, avisa", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-18");
    mocks.loadOfferedPeriod.mockResolvedValue(closed({ ref: 20261214 }));
    mocks.loadBookedClassEnds.mockResolvedValue([
      new Date(Date.now() - HOUR_MS),
    ]);
    const piece = await (await providers()).week(noDb, ctx, 9);
    expect(piece?.ref).toBe(20261214);
  });

  it("el viernes, con dos clases alcanza con que termine la primera", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-18");
    mocks.loadOfferedPeriod.mockResolvedValue(closed({ ref: 20261214 }));
    mocks.loadBookedClassEnds.mockResolvedValue([
      new Date(Date.now() + 8 * HOUR_MS),
      new Date(Date.now() - HOUR_MS),
    ]);
    expect(await (await providers()).week(noDb, ctx, 9)).not.toBeNull();
  });

  it("el viernes, sin reserva, avisa en la primera apertura", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-18");
    mocks.loadOfferedPeriod.mockResolvedValue(closed({ ref: 20261214 }));
    mocks.loadBookedClassEnds.mockResolvedValue([]);
    expect(await (await providers()).week(noDb, ctx, 9)).not.toBeNull();
  });

  it.each([
    ["sábado", "2026-12-19", 20261214],
    ["domingo", "2026-12-20", 20261214],
    ["lunes", "2026-12-21", 20261214],
    ["jueves", "2026-12-24", 20261214],
  ])(
    "el %s avisa en la primera apertura aunque tenga una clase por delante, y no lee reservas",
    async (_day, today, ref) => {
      mocks.branchToday.mockResolvedValue(today);
      mocks.loadOfferedPeriod.mockResolvedValue(closed({ ref }));
      mocks.loadBookedClassEnds.mockResolvedValue([
        new Date(Date.now() + HOUR_MS),
      ]);
      expect(await (await providers()).week(noDb, ctx, 9)).not.toBeNull();
      expect(mocks.loadBookedClassEnds).not.toHaveBeenCalled();
    },
  );

  it("sin aviso pendiente no lee las reservas (la consulta la paga solo quien tiene aviso)", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-18");
    mocks.loadOfferedPeriod.mockResolvedValue(null);
    expect(await (await providers()).week(noDb, ctx, 9)).toBeNull();
    expect(mocks.loadBookedClassEnds).not.toHaveBeenCalled();
  });

  it("el mes no espera la clase ni lee reservas", async () => {
    mocks.branchToday.mockResolvedValue("2026-12-05");
    mocks.loadOfferedPeriod.mockResolvedValue(
      closed({
        kind: "month",
        ref: 202611,
        start: "2026-11-01",
        end: "2026-11-30",
      }),
    );
    mocks.loadBookedClassEnds.mockResolvedValue([
      new Date(Date.now() + HOUR_MS),
    ]);
    expect(await (await providers()).month(noDb, ctx, 9)).not.toBeNull();
    expect(mocks.loadBookedClassEnds).not.toHaveBeenCalled();
  });
});
