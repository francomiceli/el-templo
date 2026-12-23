/**
 * Unit tests de la vista de la tarjeta de Ágora (fase 227, plan 06, D-09, D-10, D-11, D-13).
 *
 * `period-summary` y `year-summary` están simulados: acá se prueba la composición (qué se pide,
 * con qué «hoy», qué se descarta) y el schema de respuesta. Las ventanas, la tenancy y la
 * privacidad entre alumnos las prueba la integración contra MySQL (`test/share/period-route.test.ts`),
 * porque el `db` de acá no evalúa nada.
 *
 * El caso D-10 (el mes cerrado sigue apareciendo después del día 10) vive acá y no en la
 * integración porque no depende del calendario del día en que corra el CI.
 *
 * El schema se prueba con el propio Fastify (su validador y su serializador reales), sin importar
 * `ajv` a mano.
 */

import Fastify from "fastify";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TenantContext } from "../../src/modules/shared/tenant";
import type { DbInstance } from "../../src/modules/share/year-db";

// `share/schemas.ts` importa `./service`, que arrastra la base y el resto del módulo.
vi.mock("../../src/modules/share/service", () => ({
  SHARE_EVENTS: ["opened", "shared", "dismissed"],
  SHARE_MEDIA: ["none", "photo", "video"],
}));
vi.mock("../../src/modules/share/period-summary", () => ({
  loadOfferedPeriod: vi.fn(),
}));
vi.mock("../../src/modules/share/year-summary", () => ({
  branchToday: vi.fn(),
}));

import {
  loadOfferedPeriod,
  type OfferedPeriod,
} from "../../src/modules/share/period-summary";
import { branchToday } from "../../src/modules/share/year-summary";
import {
  loadSharePeriodView,
  toPeriodItem,
} from "../../src/modules/share/period-view";
import {
  getSharePeriodSchema,
  sharePeriodResponseSchema,
} from "../../src/modules/share/schemas";

const ctx = { tenantId: 1 } as unknown as TenantContext;
const db = {} as unknown as DbInstance;

const WEEK_PERIOD: OfferedPeriod = {
  kind: "week",
  ref: 20261207,
  start: "2026-12-07",
  end: "2026-12-13",
  sessions: 3,
  days: ["2026-12-07", "2026-12-09", "2026-12-11"],
  exercises: [{ family: "pullUps", unit: "reps", atLeast: 50 }],
  presented: true,
  shared: false,
};

const MONTH_PERIOD: OfferedPeriod = {
  kind: "month",
  ref: 202611,
  start: "2026-11-01",
  end: "2026-11-30",
  sessions: 9,
  days: ["2026-11-02", "2026-11-04"],
  exercises: [],
  presented: false,
  shared: true,
};

function periodsReturning(
  week: OfferedPeriod | null,
  month: OfferedPeriod | null,
) {
  vi.mocked(loadOfferedPeriod).mockImplementation(
    async (_db, _ctx, _userId, kind) => (kind === "week" ? week : month),
  );
}

beforeEach(() => {
  vi.mocked(loadOfferedPeriod).mockReset();
  vi.mocked(branchToday).mockReset();
  vi.mocked(branchToday).mockResolvedValue("2026-12-14");
});

describe("toPeriodItem", () => {
  it("null da null", () => {
    expect(toPeriodItem(null)).toBeNull();
  });

  it("descarta kind y presented y deja exactamente los siete campos (days desde 2026-12-18)", () => {
    const item = toPeriodItem(WEEK_PERIOD);
    expect(item).toEqual({
      ref: 20261207,
      start: "2026-12-07",
      end: "2026-12-13",
      sessions: 3,
      days: ["2026-12-07", "2026-12-09", "2026-12-11"],
      exercises: [{ family: "pullUps", unit: "reps", atLeast: 50 }],
      shared: false,
    });
    expect(Object.keys(item ?? {}).sort()).toEqual([
      "days",
      "end",
      "exercises",
      "ref",
      "sessions",
      "shared",
      "start",
    ]);
  });

  it("un período ya compartido conserva shared: true (D-09)", () => {
    expect(toPeriodItem(MONTH_PERIOD)?.shared).toBe(true);
  });
});

describe("loadSharePeriodView", () => {
  it("pide semana y mes con stopIfSeen: false y el «hoy» de la sede del alumno", async () => {
    periodsReturning(WEEK_PERIOD, MONTH_PERIOD);
    await loadSharePeriodView(db, ctx, 7, true);
    expect(branchToday).toHaveBeenCalledWith(db, ctx, 7);
    expect(loadOfferedPeriod).toHaveBeenCalledTimes(2);
    expect(loadOfferedPeriod).toHaveBeenCalledWith(
      db,
      ctx,
      7,
      "week",
      "2026-12-14",
      { stopIfSeen: false },
    );
    expect(loadOfferedPeriod).toHaveBeenCalledWith(
      db,
      ctx,
      7,
      "month",
      "2026-12-14",
      { stopIfSeen: false },
    );
  });

  it("devuelve hoy, la semana y el mes sin kind ni presented", async () => {
    periodsReturning(WEEK_PERIOD, MONTH_PERIOD);
    const view = await loadSharePeriodView(db, ctx, 7, true);
    expect(view.today).toBe("2026-12-14");
    expect(view.week).toEqual(toPeriodItem(WEEK_PERIOD));
    expect(view.month).toEqual(toPeriodItem(MONTH_PERIOD));
    expect(view.week).not.toHaveProperty("presented");
    expect(view.month).not.toHaveProperty("kind");
  });

  it("D-10: con «hoy» el día 25 igual devuelve el mes (no mira el día 10 del aviso)", async () => {
    vi.mocked(branchToday).mockResolvedValue("2026-12-25");
    periodsReturning(null, MONTH_PERIOD);
    const view = await loadSharePeriodView(db, ctx, 7, true);
    expect(view.month).not.toBeNull();
    expect(view.month?.ref).toBe(202611);
    expect(loadOfferedPeriod).toHaveBeenCalledWith(
      db,
      ctx,
      7,
      "month",
      "2026-12-25",
      { stopIfSeen: false },
    );
  });

  it("D-11: sin nada que ofrecer, los dos vienen null", async () => {
    periodsReturning(null, null);
    const view = await loadSharePeriodView(db, ctx, 7, true);
    expect(view.week).toBeNull();
    expect(view.month).toBeNull();
  });

  it("una semana sin mes (y al revés) no arrastra al otro", async () => {
    periodsReturning(WEEK_PERIOD, null);
    const view = await loadSharePeriodView(db, ctx, 7, true);
    expect(view.week).not.toBeNull();
    expect(view.month).toBeNull();
  });

  it("auraPerShare es 2 con la gamificación encendida y null apagada", async () => {
    periodsReturning(WEEK_PERIOD, MONTH_PERIOD);
    expect((await loadSharePeriodView(db, ctx, 7, true)).auraPerShare).toBe(2);
    expect(
      (await loadSharePeriodView(db, ctx, 7, false)).auraPerShare,
    ).toBeNull();
  });
});

// ─── schema de respuesta (validador y serializador reales de Fastify) ────────

/** Un POST que valida el cuerpo contra el schema de respuesta: 200 si es válido, 400 si no. */
async function validates(payload: unknown): Promise<boolean> {
  const app = Fastify();
  app.post("/", { schema: { body: sharePeriodResponseSchema } }, async () => ({
    ok: true,
  }));
  const res = await app.inject({
    method: "POST",
    url: "/",
    payload: payload as object,
  });
  await app.close();
  return res.statusCode === 200;
}

/** Lo que sale por la respuesta después del serializador (borra lo no declarado). */
async function serialized(payload: unknown): Promise<unknown> {
  const app = Fastify();
  app.get("/", { schema: getSharePeriodSchema }, async () => payload);
  const res = await app.inject({ method: "GET", url: "/" });
  await app.close();
  return res.json();
}

const ITEM = {
  ref: 20261207,
  start: "2026-12-07",
  end: "2026-12-13",
  sessions: 3,
  exercises: [{ family: "pullUps", unit: "reps", atLeast: 50 }],
  shared: false,
};

const LINE = { family: "pullUps", unit: "reps", atLeast: 50 };

describe("schema de la respuesta de GET /period", () => {
  it("acepta { eligible: false }", async () => {
    expect(await validates({ eligible: false })).toBe(true);
  });

  it("acepta la vista con semana y mes en null", async () => {
    expect(
      await validates({
        eligible: true,
        today: "2026-12-14",
        auraPerShare: null,
        week: null,
        month: null,
      }),
    ).toBe(true);
  });

  it("acepta un período con cuatro ejercicios y rechaza cinco", async () => {
    const view = (n: number) => ({
      eligible: true,
      today: "2026-12-14",
      auraPerShare: 2,
      week: { ...ITEM, exercises: Array.from({ length: n }, () => LINE) },
      month: null,
    });
    expect(await validates(view(4))).toBe(true);
    expect(await validates(view(5))).toBe(false);
  });

  it("rechaza un período al que le falta un campo requerido", async () => {
    const { shared: _shared, ...sinShared } = ITEM;
    expect(
      await validates({
        eligible: true,
        today: "2026-12-14",
        auraPerShare: 2,
        week: sinShared,
        month: null,
      }),
    ).toBe(false);
  });

  it("todo campo que la app necesita sale por la respuesta (Fastify borra lo no declarado)", async () => {
    const view = {
      eligible: true,
      today: "2026-12-14",
      auraPerShare: 2,
      week: ITEM,
      month: { ...ITEM, ref: 202611, sessions: 9, exercises: [], shared: true },
    };
    expect(await serialized(view)).toEqual(view);
  });

  it("no deja salir kind, presented ni ninguna clave de más, a ningún nivel", async () => {
    const out = await serialized({
      eligible: true,
      today: "2026-12-14",
      auraPerShare: 2,
      userId: 99,
      week: { ...ITEM, kind: "week", presented: true, userId: 99 },
      month: null,
    });
    expect(out).toEqual({
      eligible: true,
      today: "2026-12-14",
      auraPerShare: 2,
      week: ITEM,
      month: null,
    });
  });

  it("{ eligible: false } sale tal cual, sin agregar claves (T-227-20; que la ruta no mande datos lo prueba la integración)", async () => {
    expect(await serialized({ eligible: false })).toEqual({ eligible: false });
  });

  it("cada ejercicio conserva sus tres campos", async () => {
    const out = (await serialized({
      eligible: true,
      today: "2026-12-14",
      auraPerShare: null,
      week: { ...ITEM, exercises: [{ ...LINE, extra: 1 }] },
      month: null,
    })) as { week: { exercises: unknown[] } };
    expect(out.week.exercises).toEqual([LINE]);
  });
});
