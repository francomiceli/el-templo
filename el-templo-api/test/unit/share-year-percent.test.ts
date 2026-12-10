/**
 * Unit tests de la caché de la distribución de días del gimnasio (fase 225, plan 13, D-30).
 *
 * Solo `createDistributionCache` con fetch y reloj inyectados: sin MySQL, sin timers reales.
 * `db` y `ctx` son objetos de prueba: la caché no los toca, solo los pasa al fetch.
 */

import { describe, it, expect, vi } from "vitest";
import {
  createDistributionCache,
  type DistributionFetch,
} from "../../src/modules/share/year-percent";
import { YEAR_PERCENT_RULES } from "../../src/modules/share/year-percent-rules";
import type { TrainingDistribution } from "../../src/modules/share/year-percent-rules";
import type { DbInstance } from "../../src/modules/share/year-db";
import type { TenantContext } from "../../src/modules/shared/tenant";

// ─── helpers del test ─────────────────────────────────────────────────────────

const db = {} as unknown as DbInstance;
const gymCtx = (tenantId: number) => ({ tenantId }) as unknown as TenantContext;

/** Distribución mínima reconocible: `marker` queda como único día de `all`. */
function dist(marker: number): TrainingDistribution {
  return { all: [marker], byBranch: new Map(), byUser: new Map() };
}

/** Reloj falso que solo avanza cuando el test lo pide. */
function fakeClock(start = 1_000_000) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

/** Promesa que el test resuelve o rechaza cuando quiere. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

// ─── pruebas ──────────────────────────────────────────────────────────────────

describe("createDistributionCache", () => {
  it("dos pedidos del mismo gimnasio dentro del TTL llaman una vez al fetch", async () => {
    const clock = fakeClock();
    const fetch = vi.fn<DistributionFetch>(async () => dist(1));
    const cache = createDistributionCache(fetch, clock.now);

    const a = await cache.get(db, gymCtx(1));
    clock.advance(YEAR_PERCENT_RULES.cacheMs - 1);
    const b = await cache.get(db, gymCtx(1));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(b).toBe(a);
  });

  it("pasado el TTL (+1 ms) vuelve a llamar al fetch", async () => {
    const clock = fakeClock();
    const fetch = vi
      .fn<DistributionFetch>()
      .mockResolvedValueOnce(dist(1))
      .mockResolvedValueOnce(dist(2));
    const cache = createDistributionCache(fetch, clock.now);

    await cache.get(db, gymCtx(1));
    clock.advance(YEAR_PERCENT_RULES.cacheMs + 1);
    const second = await cache.get(db, gymCtx(1));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(second.all).toEqual([2]);
  });

  it("dos pedidos simultáneos comparten una sola consulta", async () => {
    const clock = fakeClock();
    const gate = deferred<TrainingDistribution>();
    const fetch = vi.fn<DistributionFetch>(() => gate.promise);
    const cache = createDistributionCache(fetch, clock.now);

    const p1 = cache.get(db, gymCtx(1));
    const p2 = cache.get(db, gymCtx(1));
    gate.resolve(dist(7));
    const [a, b] = await Promise.all([p1, p2]);

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(a.all).toEqual([7]);
  });

  it("gimnasios distintos no comparten entrada: cada uno recibe la suya", async () => {
    const clock = fakeClock();
    const fetch = vi.fn<DistributionFetch>(async (_db, ctx) =>
      dist(ctx.tenantId * 100),
    );
    const cache = createDistributionCache(fetch, clock.now);

    const g1 = await cache.get(db, gymCtx(1));
    const g2 = await cache.get(db, gymCtx(2));
    const g1Again = await cache.get(db, gymCtx(1));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(g1.all).toEqual([100]);
    expect(g2.all).toEqual([200]);
    expect(g1Again).toBe(g1);
  });

  it("un fetch que falla rechaza y el error no queda guardado", async () => {
    const clock = fakeClock();
    const fetch = vi
      .fn<DistributionFetch>()
      .mockRejectedValueOnce(new Error("db caída"))
      .mockResolvedValueOnce(dist(3));
    const cache = createDistributionCache(fetch, clock.now);

    await expect(cache.get(db, gymCtx(1))).rejects.toThrow("db caída");
    const retry = await cache.get(db, gymCtx(1));

    expect(fetch).toHaveBeenCalledTimes(2);
    expect(retry.all).toEqual([3]);
  });

  it("un fallo viejo que llega tarde no borra la entrada nueva", async () => {
    const clock = fakeClock();
    const old = deferred<TrainingDistribution>();
    const fetch = vi
      .fn<DistributionFetch>()
      .mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce(dist(9));
    const cache = createDistributionCache(fetch, clock.now);

    // primer pedido: queda pendiente
    const first = cache.get(db, gymCtx(1));
    const firstOutcome = first.then(
      () => "ok",
      () => "rechazó",
    );
    // pasa el TTL y entra un pedido nuevo que resuelve y guarda la entrada nueva
    clock.advance(YEAR_PERCENT_RULES.cacheMs + 1);
    const fresh = await cache.get(db, gymCtx(1));
    expect(fresh.all).toEqual([9]);

    // recién ahora falla la promesa vieja
    old.reject(new Error("falla tardía"));
    expect(await firstOutcome).toBe("rechazó");

    // un tercer pedido dentro del TTL usa la entrada nueva: no vuelve a consultar
    const third = await cache.get(db, gymCtx(1));
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(third).toBe(fresh);
  });

  it("reset() obliga a consultar de nuevo", async () => {
    const clock = fakeClock();
    const fetch = vi.fn<DistributionFetch>(async () => dist(1));
    const cache = createDistributionCache(fetch, clock.now);

    await cache.get(db, gymCtx(1));
    cache.reset();
    await cache.get(db, gymCtx(1));

    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("sin reloj inyectado usa Date.now y no deja timers pendientes", async () => {
    const fetch = vi.fn<DistributionFetch>(async () => dist(5));
    const cache = createDistributionCache(fetch);

    const a = await cache.get(db, gymCtx(1));
    const b = await cache.get(db, gymCtx(1));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(b).toBe(a);
  });
});
