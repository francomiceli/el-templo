/**
 * Unit tests del proveedor del aviso del resumen del año (fase 225, plan 04).
 *
 * Sin DB: `year-summary` va con `vi.mock` (las dos consultas baratas y `loadYearSummary` son
 * espías). Los tests de orden de carga usan los módulos reales de la cadena (splash-providers,
 * prompt-service) y cubren T-225-29 (ciclo de imports). Los del corte barato (T-225-12) capturan
 * el proveedor con un `registerSplashProvider` de mentira (`vi.doMock`) y lo llaman a mano.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SplashProvider } from "../../src/modules/share/splash-providers";
import type { SplashPiece } from "../../src/modules/share/types";

const mocks = vi.hoisted(() => ({
  wasYearEntryPresented: vi.fn<() => Promise<boolean>>(),
  countYearSessions: vi.fn<() => Promise<number>>(),
  loadYearSummary: vi.fn<() => Promise<never>>(),
}));

vi.mock("../../src/modules/share/year-summary", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../../src/modules/share/year-summary")
    >();
  return { ...actual, ...mocks };
});

const noDb = null as never;
const ctx = { tenantId: 1 };

beforeEach(() => {
  mocks.wasYearEntryPresented.mockReset().mockResolvedValue(false);
  mocks.countYearSessions.mockReset().mockResolvedValue(10);
  mocks.loadYearSummary.mockReset();
});

describe("orden de carga de los módulos (fase 225, T-225-29)", () => {
  /** Módulos reales (sin mocks de la cadena), desde cero. */
  async function freshProviders() {
    vi.resetModules();
    return import("../../src/modules/share/splash-providers");
  }

  it("orden A: splash-providers primero y year-splash después deja el proveedor registrado", async () => {
    const providers = await freshProviders();
    expect(providers.hasSplashProviders()).toBe(false);
    await import("../../src/modules/share/year-splash");

    expect(providers.hasSplashProviders()).toBe(true);
    expect(() =>
      providers.registerSplashProvider("year", async () => null),
    ).toThrow(/ya registrado: year/);
  });

  it("orden B: year-splash primero, después prompt-service: carga sin error y queda registrado una sola vez", async () => {
    vi.resetModules();
    await import("../../src/modules/share/year-splash");
    // Si prompt-service volviera a registrar el proveedor, este import lanzaría.
    await import("../../src/modules/communications/prompt-service");
    const providers = await import("../../src/modules/share/splash-providers");

    expect(providers.hasSplashProviders()).toBe(true);
    expect(() =>
      providers.registerSplashProvider("year", async () => null),
    ).toThrow(/ya registrado: year/);
  });

  it("orden C: prompt-service primero carga y deja el proveedor registrado", async () => {
    vi.resetModules();
    await import("../../src/modules/communications/prompt-service");
    const providers = await import("../../src/modules/share/splash-providers");

    expect(providers.hasSplashProviders()).toBe(true);
    expect(() =>
      providers.registerSplashProvider("year", async () => null),
    ).toThrow(/ya registrado: year/);
  });

  it("piece-kinds (con year-piece al pie) por sí solo no registra ningún proveedor de aviso", async () => {
    const providers = await freshProviders();
    await import("../../src/modules/share/piece-kinds");

    expect(providers.hasSplashProviders()).toBe(false);
  });
});

describe("proveedor del aviso del año: corte barato (fase 225, T-225-12)", () => {
  /** El proveedor `year` que `year-splash` le pasa al registro (registro de mentira). */
  async function provider(): Promise<
    (...args: Parameters<SplashProvider>) => Promise<SplashPiece | null>
  > {
    const register = vi.fn<(kind: string, fn: SplashProvider) => () => void>(
      () => () => undefined,
    );
    vi.resetModules();
    vi.doMock("../../src/modules/share/splash-providers", () => ({
      registerSplashProvider: register,
    }));
    await import("../../src/modules/share/year-splash");
    vi.doUnmock("../../src/modules/share/splash-providers");

    expect(register).toHaveBeenCalledTimes(1);
    const [kind, fn] = register.mock.calls[0];
    expect(kind).toBe("year");
    // Fase 227 (plan 07): el tipo del proveedor admite una lista; el del año devuelve UNA pieza.
    return async (...args) => {
      const out = await fn(...args);
      expect(Array.isArray(out)).toBe(false);
      return out as SplashPiece | null;
    };
  }

  it("con la entrada ya presentada devuelve null y ni cuenta las sesiones", async () => {
    mocks.wasYearEntryPresented.mockResolvedValue(true);
    const piece = await (await provider())(noDb, ctx, 7);

    expect(piece).toBeNull();
    expect(mocks.wasYearEntryPresented).toHaveBeenCalledTimes(1);
    expect(mocks.countYearSessions).not.toHaveBeenCalled();
  });

  it("con 9 sesiones (debajo del piso) devuelve null", async () => {
    mocks.countYearSessions.mockResolvedValue(9);
    expect(await (await provider())(noDb, ctx, 7)).toBeNull();
  });

  it("con 0 sesiones devuelve null", async () => {
    mocks.countYearSessions.mockResolvedValue(0);
    expect(await (await provider())(noDb, ctx, 7)).toBeNull();
  });

  it("con 10 sesiones (justo el piso) ofrece la entrada year/20260", async () => {
    mocks.countYearSessions.mockResolvedValue(10);
    const piece = await (await provider())(noDb, ctx, 7);

    expect(piece).not.toBeNull();
    expect(piece?.kind).toBe("year");
    expect(piece?.ref).toBe(20260);
    expect(piece?.title).toBe("Mi 2026 en El Templo");
    expect(piece?.content.kicker).toBe("TU 2026 EN EL TEMPLO");
    expect(piece?.content.exercises).toEqual([]);
  });

  it("con muchas sesiones ofrece la misma entrada", async () => {
    mocks.countYearSessions.mockResolvedValue(140);
    const piece = await (await provider())(noDb, ctx, 7);
    expect(piece?.ref).toBe(20260);
  });

  it("pasa el alumno y el gimnasio a las dos consultas", async () => {
    await (
      await provider()
    )(noDb, ctx, 42);
    expect(mocks.wasYearEntryPresented).toHaveBeenCalledWith(noDb, ctx, 42);
    expect(mocks.countYearSessions).toHaveBeenCalledWith(noDb, ctx, 42);
  });

  it("nunca calcula el resumen: loadYearSummary no se llama en ningún camino", async () => {
    const run = await provider();
    mocks.wasYearEntryPresented.mockResolvedValue(true);
    await run(noDb, ctx, 1);
    mocks.wasYearEntryPresented.mockResolvedValue(false);
    mocks.countYearSessions.mockResolvedValue(3);
    await run(noDb, ctx, 1);
    mocks.countYearSessions.mockResolvedValue(30);
    await run(noDb, ctx, 1);

    expect(mocks.loadYearSummary).not.toHaveBeenCalled();
  });
});
