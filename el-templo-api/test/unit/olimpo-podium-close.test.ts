/**
 * Unit tests del paso del tick que cierra los podios del Olimpo (fase 226, plan 03,
 * D-07, D-08, D-21).
 *
 * Con dependencias falsas que registran sus llamadas: el ORDEN de las llamadas es lo
 * que se prueba (insertar antes de marcar, estreno antes del corte por módulo). El
 * cálculo real contra MySQL (ventanas, privacidad, tenancy) es del plan 04.
 *
 * `olimpo-podiums.ts` llega a `olimpo-push` → notificaciones → comunicaciones, que
 * traen `sharp` y `@fastify/rate-limit` (se instalan en CI): se cortan con `vi.mock`.
 */

import { describe, it, expect, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

vi.mock("../../src/modules/aura/olimpo-push", () => ({
  branchCountryZones: vi.fn(),
}));
vi.mock("../../src/modules/aura/olimpo-service", () => ({
  olimpoCountryEntries: vi.fn(),
}));
vi.mock("../../src/modules/shared/module-flags", () => ({
  isModuleEnabled: vi.fn(),
}));

import {
  defaultPodiumCloseDeps,
  runOlimpoPodiumClose,
  type PodiumCloseDeps,
} from "../../src/modules/aura/olimpo-podiums";
import { podiumMarkKey } from "../../src/modules/aura/olimpo-podium-rules";
import type { OlimpoCountryEntry } from "../../src/modules/aura/olimpo-service";

const BA = "America/Argentina/Buenos_Aires";
const LIMA = "America/Lima";

// Jueves 2026-12-17 15:00 UTC: en Buenos Aires y en Lima es jueves 17.
// Semana cerrada: lunes 2026-12-07 al domingo 12-13. Mes cerrado: noviembre (2026-11-01).
const NOW = new Date("2026-12-17T15:00:00Z");
const CLOSED_WEEK = "2026-12-07";
const CLOSED_MONTH = "2026-11-01";

const db = {} as never;
const ctx = { tenantId: 1 } as never;

interface Call {
  fn: string;
  arg?: unknown;
}

function fakeLog() {
  return {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  };
}

function entry(userId: number, branchId: number, aura: number) {
  return {
    userId,
    branchId,
    aura,
    lastAt: 1_000 + userId,
    lastId: userId,
  } satisfies OlimpoCountryEntry;
}

interface Setup {
  zones?: Array<{ country: string; timezone: string }>;
  launch?: string | null;
  enabled?: boolean;
  marks?: Record<string, string | null>;
  /** Entradas y miembros por zona. */
  entries?: OlimpoCountryEntry[];
  members?: Array<[number, string]>;
  insertFails?: (periodKind: string, tz: string) => boolean;
}

function build(setup: Setup = {}) {
  const calls: Call[] = [];
  const zones = setup.zones ?? [{ country: "AR", timezone: BA }];
  const entries = setup.entries ?? [entry(1, 10, 30), entry(2, 10, 20)];
  const members = new Map(
    (
      setup.members ??
      entries.map((e): [number, string] => [e.userId, zones[0]?.timezone ?? BA])
    ).map(([id, tz]) => [id, { branchTimezone: tz }]),
  );
  const deps: PodiumCloseDeps = {
    zones: vi.fn(async () => {
      calls.push({ fn: "zones" });
      return zones;
    }),
    ensureLaunch: vi.fn(async (_db, _ctx, candidate: string) => {
      calls.push({ fn: "ensureLaunch", arg: candidate });
      return setup.launch === undefined ? "2026-11-02" : setup.launch;
    }),
    moduleEnabled: vi.fn(async () => {
      calls.push({ fn: "moduleEnabled" });
      return setup.enabled ?? true;
    }),
    readMark: vi.fn(async (_db, _ctx, key: string) => {
      calls.push({ fn: "readMark", arg: key });
      return setup.marks?.[key] ?? null;
    }),
    countryEntries: vi.fn(async (_db, _ctx, input) => {
      calls.push({ fn: "countryEntries", arg: input });
      return { members, entries };
    }),
    insertRows: vi.fn(async (_db, _ctx, input) => {
      calls.push({ fn: "insertRows", arg: input });
      if (setup.insertFails?.(input.kind, input.timezone)) {
        throw new Error("insert falló");
      }
    }),
    advanceMark: vi.fn(async (_db, _ctx, key: string, start: string) => {
      calls.push({ fn: "advanceMark", arg: { key, start } });
    }),
  };
  return { deps, calls };
}

const names = (calls: Call[]) => calls.map((c) => c.fn);

describe("runOlimpoPodiumClose: orden y estreno", () => {
  it("fija el estreno ANTES del corte por módulo, con la menor fecha de hoy de las zonas", async () => {
    const { deps, calls } = build({
      zones: [
        { country: "AR", timezone: BA },
        // Auckland ya está en el día siguiente: no es la menor.
        { country: "NZ", timezone: "Pacific/Auckland" },
      ],
      enabled: false,
    });
    const result = await runOlimpoPodiumClose(
      db,
      ctx,
      fakeLog() as never,
      NOW,
      deps,
    );
    expect(result).toEqual({ periods: 0, rows: 0 });
    expect(names(calls)).toEqual(["zones", "ensureLaunch", "moduleEnabled"]);
    expect(calls[1].arg).toBe("2026-12-17");
    expect(deps.countryEntries).not.toHaveBeenCalled();
    expect(deps.insertRows).not.toHaveBeenCalled();
    expect(deps.advanceMark).not.toHaveBeenCalled();
  });

  it("el candidato de estreno es el «hoy» de la zona (no el día UTC)", async () => {
    // 2026-12-18 01:00 UTC es todavía jueves 17 en Buenos Aires.
    const late = new Date("2026-12-18T01:00:00Z");
    const { deps, calls } = build({ enabled: false });
    await runOlimpoPodiumClose(db, ctx, fakeLog() as never, late, deps);
    expect(calls.find((c) => c.fn === "ensureLaunch")?.arg).toBe("2026-12-17");
  });

  it("sin zonas el candidato es el «hoy» de la zona por defecto", async () => {
    const { deps, calls } = build({ zones: [], enabled: false });
    await runOlimpoPodiumClose(db, ctx, fakeLog() as never, NOW, deps);
    expect(calls.find((c) => c.fn === "ensureLaunch")?.arg).toBe("2026-12-17");
  });

  it("sin fecha de estreno válida no guarda nada y avisa", async () => {
    const { deps } = build({ launch: null });
    const log = fakeLog();
    const result = await runOlimpoPodiumClose(db, ctx, log as never, NOW, deps);
    expect(result).toEqual({ periods: 0, rows: 0 });
    expect(deps.countryEntries).not.toHaveBeenCalled();
    expect(deps.advanceMark).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalledTimes(1);
  });
});

describe("runOlimpoPodiumClose: cierre de cada período", () => {
  it("por zona y tipo pide la lista de la semana/mes PASADA con el mismo now", async () => {
    const { deps, calls } = build();
    await runOlimpoPodiumClose(db, ctx, fakeLog() as never, NOW, deps);
    const inputs = calls
      .filter((c) => c.fn === "countryEntries")
      .map((c) => c.arg as Record<string, unknown>);
    expect(inputs).toHaveLength(2);
    expect(inputs.map((i) => i.kind)).toEqual(["week", "month"]);
    for (const input of inputs) {
      expect(input.period).toBe("pasada");
      expect(input.now).toBe(NOW);
      expect(input.country).toBe("AR");
      expect(input.timezone).toBe(BA);
    }
  });

  it("inserta las filas del podio con el inicio del período cerrado y RECIÉN DESPUÉS marca", async () => {
    const { deps, calls } = build();
    const result = await runOlimpoPodiumClose(
      db,
      ctx,
      fakeLog() as never,
      NOW,
      deps,
    );

    const weekInsert = calls.find(
      (c) =>
        c.fn === "insertRows" && (c.arg as { kind: string }).kind === "week",
    );
    expect(weekInsert?.arg).toEqual({
      kind: "week",
      timezone: BA,
      periodStart: CLOSED_WEEK,
      rows: [
        { userId: 1, branchId: 10, place: 1, aura: 30 },
        { userId: 2, branchId: 10, place: 2, aura: 20 },
      ],
    });
    const monthInsert = calls.find(
      (c) =>
        c.fn === "insertRows" && (c.arg as { kind: string }).kind === "month",
    );
    expect((monthInsert?.arg as { periodStart: string }).periodStart).toBe(
      CLOSED_MONTH,
    );

    // Para cada período: insertRows siempre ANTES de advanceMark.
    const order = names(calls);
    const firstInsert = order.indexOf("insertRows");
    const firstAdvance = order.indexOf("advanceMark");
    expect(firstInsert).toBeGreaterThan(-1);
    expect(firstInsert).toBeLessThan(firstAdvance);
    const secondInsert = order.indexOf("insertRows", firstInsert + 1);
    const secondAdvance = order.indexOf("advanceMark", firstAdvance + 1);
    expect(secondInsert).toBeLessThan(secondAdvance);

    expect(result).toEqual({ periods: 2, rows: 4 });
  });

  it("semana y mes de la misma zona usan marcas distintas", async () => {
    const { deps, calls } = build();
    await runOlimpoPodiumClose(db, ctx, fakeLog() as never, NOW, deps);
    const advanced = calls
      .filter((c) => c.fn === "advanceMark")
      .map((c) => c.arg as { key: string; start: string });
    expect(advanced).toEqual([
      { key: podiumMarkKey("week", "AR", BA), start: CLOSED_WEEK },
      { key: podiumMarkKey("month", "AR", BA), start: CLOSED_MONTH },
    ]);
  });

  it("si insertRows lanza, NO marca ese período, registra el error y la otra zona sigue", async () => {
    const { deps, calls } = build({
      zones: [
        { country: "AR", timezone: BA },
        { country: "PE", timezone: LIMA },
      ],
      members: [
        [1, BA],
        [2, LIMA],
      ],
      insertFails: (kind, tz) => tz === BA && kind === "week",
    });
    const log = fakeLog();
    const result = await runOlimpoPodiumClose(db, ctx, log as never, NOW, deps);

    const advancedKeys = calls
      .filter((c) => c.fn === "advanceMark")
      .map((c) => (c.arg as { key: string }).key);
    expect(advancedKeys).not.toContain(podiumMarkKey("week", "AR", BA));
    // El mes de la misma zona y las dos de la otra zona sí se cerraron.
    expect(advancedKeys).toContain(podiumMarkKey("month", "AR", BA));
    expect(advancedKeys).toContain(podiumMarkKey("week", "PE", LIMA));
    expect(advancedKeys).toContain(podiumMarkKey("month", "PE", LIMA));
    expect(log.error).toHaveBeenCalledTimes(1);
    expect(result.periods).toBe(3);
  });

  it("una corrida que falla a mitad y otra que repara: no se pierde el período", async () => {
    // Estado de la marca compartido entre las dos corridas.
    const marks: Record<string, string> = {};
    const key = podiumMarkKey("week", "AR", BA);
    let failing = true;
    const inserted: number[] = [];
    const base = build();
    const deps: PodiumCloseDeps = {
      ...base.deps,
      readMark: vi.fn(async (_db, _ctx, k: string) => marks[k] ?? null),
      insertRows: vi.fn(async (_db, _ctx, input) => {
        if (failing && input.kind === "week") throw new Error("se cayó");
        inserted.push(...input.rows.map((r: { userId: number }) => r.userId));
      }),
      advanceMark: vi.fn(async (_db, _ctx, k: string, start: string) => {
        marks[k] = start;
      }),
    };

    const log = fakeLog();
    await runOlimpoPodiumClose(db, ctx, log as never, NOW, deps);
    // Corrida 1: la semana falló y su marca NO avanzó.
    expect(marks[key]).toBeUndefined();
    expect(log.error).toHaveBeenCalledTimes(1);

    failing = false;
    await runOlimpoPodiumClose(db, ctx, log as never, NOW, deps);
    // Corrida 2: repara. La semana ahora sí guardó a los dos alumnos y marcó.
    expect(marks[key]).toBe(CLOSED_WEEK);
    expect(inserted.filter((id) => id === 1).length).toBeGreaterThanOrEqual(1);

    // Corrida 3: ya está hecho, no recalcula la semana.
    const countBefore = vi.mocked(deps.countryEntries).mock.calls.length;
    await runOlimpoPodiumClose(db, ctx, log as never, NOW, deps);
    expect(vi.mocked(deps.countryEntries).mock.calls.length).toBe(countBefore);
  });

  it("si falla entre guardar y marcar, el próximo tick repite el guardado y marca (no duplica: lo garantiza el UNIQUE)", async () => {
    const marks: Record<string, string> = {};
    const saved = new Map<string, number>();
    let advanceFails = true;
    const base = build();
    const deps: PodiumCloseDeps = {
      ...base.deps,
      readMark: vi.fn(async (_db, _ctx, k: string) => marks[k] ?? null),
      // Simula el UNIQUE: la misma fila guardada dos veces cuenta una sola vez.
      insertRows: vi.fn(async (_db, _ctx, input) => {
        for (const r of input.rows) {
          saved.set(`${input.kind}|${input.periodStart}|${r.userId}`, r.place);
        }
      }),
      advanceMark: vi.fn(async (_db, _ctx, k: string, start: string) => {
        if (advanceFails && k === podiumMarkKey("week", "AR", BA)) {
          throw new Error("se cayó al marcar");
        }
        marks[k] = start;
      }),
    };
    const log = fakeLog();

    await runOlimpoPodiumClose(db, ctx, log as never, NOW, deps);
    const weekKey = podiumMarkKey("week", "AR", BA);
    // Las filas de la semana ya estaban guardadas, la marca no avanzó.
    expect(saved.has(`week|${CLOSED_WEEK}|1`)).toBe(true);
    expect(marks[weekKey]).toBeUndefined();

    advanceFails = false;
    await runOlimpoPodiumClose(db, ctx, log as never, NOW, deps);
    expect(marks[weekKey]).toBe(CLOSED_WEEK);
    // Se guardó dos veces el mismo cierre y queda una sola fila por alumno.
    const weekRows = [...saved.keys()].filter((k) => k.startsWith("week|"));
    expect(weekRows).toHaveLength(2);
  });

  it("marca igual al inicio del período cerrado: no recalcula ni inserta", async () => {
    const { deps } = build({
      marks: {
        [podiumMarkKey("week", "AR", BA)]: CLOSED_WEEK,
        [podiumMarkKey("month", "AR", BA)]: CLOSED_MONTH,
      },
    });
    const result = await runOlimpoPodiumClose(
      db,
      ctx,
      fakeLog() as never,
      NOW,
      deps,
    );
    expect(result).toEqual({ periods: 0, rows: 0 });
    expect(deps.countryEntries).not.toHaveBeenCalled();
    expect(deps.insertRows).not.toHaveBeenCalled();
    expect(deps.advanceMark).not.toHaveBeenCalled();
  });

  it("período que cerró antes del estreno: no recalcula ni marca; el que cierra después sí", async () => {
    // Estreno miércoles 2026-12-09: la semana cerrada (07-13 dic) cierra DESPUÉS del
    // estreno y se guarda; el mes cerrado (noviembre, termina 11-30) cerró ANTES y no.
    const { deps, calls } = build({ launch: "2026-12-09" });
    await runOlimpoPodiumClose(db, ctx, fakeLog() as never, NOW, deps);
    const kinds = calls
      .filter((c) => c.fn === "countryEntries")
      .map((c) => (c.arg as { kind: string }).kind);
    expect(kinds).toEqual(["week"]);
    const advanced = calls.filter((c) => c.fn === "advanceMark");
    expect(advanced).toHaveLength(1);
  });

  it("estreno posterior al fin de ambos períodos cerrados: no hace nada", async () => {
    const { deps } = build({ launch: "2026-12-17" });
    const result = await runOlimpoPodiumClose(
      db,
      ctx,
      fakeLog() as never,
      NOW,
      deps,
    );
    expect(result).toEqual({ periods: 0, rows: 0 });
    expect(deps.countryEntries).not.toHaveBeenCalled();
    expect(deps.readMark).not.toHaveBeenCalled();
    expect(deps.advanceMark).not.toHaveBeenCalled();
  });

  it("período sin nadie con Aura: la marca avanza igual", async () => {
    const { deps, calls } = build({ entries: [], members: [] });
    const result = await runOlimpoPodiumClose(
      db,
      ctx,
      fakeLog() as never,
      NOW,
      deps,
    );
    expect(result).toEqual({ periods: 2, rows: 0 });
    expect(deps.advanceMark).toHaveBeenCalledTimes(2);
    for (const c of calls.filter((x) => x.fn === "insertRows")) {
      expect((c.arg as { rows: unknown[] }).rows).toEqual([]);
    }
  });

  it("un fallo al leer la lista (no solo al insertar) tampoco marca y no tumba al resto", async () => {
    const { deps } = build();
    vi.mocked(deps.countryEntries).mockRejectedValueOnce(new Error("sin base"));
    const log = fakeLog();
    const result = await runOlimpoPodiumClose(db, ctx, log as never, NOW, deps);
    expect(log.error).toHaveBeenCalledTimes(1);
    // Falló la semana, el mes se cerró.
    expect(result.periods).toBe(1);
    expect(deps.advanceMark).toHaveBeenCalledTimes(1);
  });
});

describe("defaultPodiumCloseDeps", () => {
  it("arma un objeto nuevo en cada llamada con siete funciones", () => {
    const a = defaultPodiumCloseDeps();
    const b = defaultPodiumCloseDeps();
    expect(a).not.toBe(b);
    const entries = Object.entries(a);
    expect(entries).toHaveLength(7);
    for (const [, fn] of entries) expect(typeof fn).toBe("function");
  });

  it("es perezoso: cada propiedad llama a la función importada en el momento", async () => {
    const push = await import("../../src/modules/aura/olimpo-push");
    vi.mocked(push.branchCountryZones).mockResolvedValueOnce([
      { country: "AR", timezone: BA },
    ]);
    const deps = defaultPodiumCloseDeps();
    // Si `zones` fuera la referencia capturada a nivel de módulo, un reemplazo
    // posterior del mock no se vería; con la flecha sí.
    await expect(deps.zones(db, ctx)).resolves.toEqual([
      { country: "AR", timezone: BA },
    ]);
    expect(push.branchCountryZones).toHaveBeenCalledWith(db, ctx);
  });
});

describe("fuente", () => {
  const src = (rel: string) =>
    readFileSync(join(__dirname, "../../src", rel), "utf8");
  const code = (text: string) =>
    text
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("\n")
      .filter((l) => !l.trim().startsWith("//"))
      .join("\n");

  it("notification-cron llama a runOlimpoPodiumClose una vez y después del aviso del lunes", () => {
    const cron = code(src("jobs/notification-cron.ts"));
    const calls = cron.match(/runOlimpoPodiumClose\(/g) ?? [];
    expect(calls).toHaveLength(1);
    expect(cron.indexOf("runOlimpoPodiumClose(")).toBeGreaterThan(
      cron.indexOf("runOlimpoWeeklyNotice("),
    );
  });

  it("olimpo-podiums no tiene un objeto de dependencias a nivel de módulo", () => {
    expect(code(src("modules/aura/olimpo-podiums.ts"))).not.toContain(
      "DEFAULT_PODIUM_CLOSE_DEPS",
    );
  });

  it("achievement-launch es el único archivo de src que nombra la fecha de estreno", () => {
    const root = join(__dirname, "../../src");
    const found: string[] = [];
    const walk = (dir: string) => {
      for (const item of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, item.name);
        if (item.isDirectory()) walk(full);
        else if (item.name.endsWith(".ts")) {
          const text = code(readFileSync(full, "utf8"));
          if (
            text.includes("ACHIEVEMENTS_LAUNCH_SETTING_KEY") ||
            text.includes("achievements.launch_date")
          ) {
            found.push(full.slice(root.length + 1));
          }
        }
      }
    };
    walk(root);
    expect(found).toEqual(["modules/share/achievement-launch.ts"]);
  });
});
