// Fase 228, plan 07 (REQ-03, REQ-04, REQ-10, REQ-17; T-228-07-01 a 05) — las cinco rutas de
// `/api/members/camino` por HTTP contra MySQL real. Fastify descarta de la respuesta lo que el
// schema no declara y Ajv quita del cuerpo lo que no declara: este archivo prueba que el estado
// llega entero, que el alumno sale del token y que los topes y los lotes responden lo pactado.
//
// Casos:
//   (a) sin token 401; alumno nuevo: GET /state con las 10 claves, 7 pasos, paso 1 disponible.
//   (b) completar el 1 con objetivo: 200, +5; repetir: 200 y auraAwarded 0.
//   (c) un `userId` / `tenantId` en el cuerpo se descarta (Ajv, no es 400): avanza solo el del token.
//   (d) objetivo o dolor inválidos y :step 0, 8, "x": 400.
//   (e) completar el 2 sin clases: 409; con una clase: 200.
//   (f) REQ-10: saltear el 2 no frena el 3; completarlo después lo deja completado.
//   (g) REQ-03: el splash se marca una vez y no se pisa; modo viejo: 404.
//   (h) coach y alumno de modo viejo (inicio antes del corte): 404 al escribir, estado no elegible.
//   (i) eventos: 1 y 20 dan 204 con el user del token; 21, [], código mal formado, choice largo,
//       evento o paso inválidos: 400; un error al guardar igual da 204.
//   (j) aislamiento: un socio de otro gimnasio no ve ni escribe pasos de El Templo.
//   (k) topes por usuario: la escritura 21 y el lote de eventos 31 dan 429.
//
// COMO CORRERLO
// -------------
//   ./node_modules/.bin/vitest run test/camino/camino-routes.test.ts --hookTimeout=480000

import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  afterEach,
  beforeEach,
  vi,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { postCaminoEventsSchema } from "../../src/modules/camino/schemas";
import { resolveCaminoAuthInfo } from "../../src/modules/camino/service";
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  TENANT_DOS,
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import { restoreTemploFlags } from "../fixtures/module-flags";
import {
  readComienzoDesde,
  setComienzoDesde,
} from "../fixtures/comienzo-desde";
import {
  readPrimerMesConfig,
  setPrimerMesConfig,
  type PrimerMesRaw,
} from "../fixtures/primer-mes";
import {
  COMIENZO_CTX,
  addDays,
  localToday,
  seedAttendance,
  seedPlan,
  seedSedeYHorario,
  seedSubscription,
} from "../comienzo/_fixtures";

const BASE = "/api/members/camino";
const STATE_KEYS = [
  "aura",
  "auraAwarded",
  "card",
  "completed",
  "completedCount",
  "eligible",
  "goal",
  "mode",
  "on",
  "steps",
];

interface StepView {
  step: number;
  status: "completado" | "salteado" | "disponible" | "bloqueado";
}

interface StateBody {
  eligible: boolean;
  mode: "nuevo" | "viejo";
  on: boolean;
  card: "pingpong" | "viejo" | "none";
  steps: StepView[];
  completedCount: number;
  completed: boolean;
  goal: string | null;
  aura: { firstStep: number | null; complete: number | null };
  auraAwarded: number;
}

describe("Tu camino nuevo: rutas de alumno (HTTP)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let originalConfig: PrimerMesRaw;
  let originalDesde: string | null;
  let branchId: number;
  let scheduleId: number;
  let planId: number;
  let today: string;
  let addrSeq = 0;
  let memberSeq = 0;

  beforeAll(async () => {
    app = await createTestApp();
    originalConfig = await readPrimerMesConfig(app);
    originalDesde = await readComienzoDesde(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await setPrimerMesConfig(app, originalConfig);
    await setComienzoDesde(app, originalDesde);
    await restoreTemploFlags(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    today = localToday();
    await setPrimerMesConfig(app, { desde: today, activo: "1" });
    await setComienzoDesde(app, addDays(today, -29));
    ({ branchId, scheduleId } = await seedSedeYHorario(app));
    planId = await seedPlan(app);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await restoreTemploFlags(app);
  });

  // ─── helpers ──────────────────────────────────────────────────────────────

  /** Un pedido con una IP propia (el tope por IP no se pisa entre casos). */
  async function call(
    method: "GET" | "POST",
    url: string,
    token: string | null,
    payload?: unknown,
  ) {
    addrSeq += 1;
    return app.inject({
      method,
      url: `${BASE}${url}`,
      remoteAddress: `10.228.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  }

  function stateOf(res: { body: string }): StateBody {
    return JSON.parse(res.body) as StateBody;
  }

  function statusOf(body: StateBody, step: number): StepView["status"] {
    const found = body.steps.find((v) => v.step === step);
    if (found === undefined) throw new Error(`falta el paso ${step}`);
    return found.status;
  }

  /** Un alumno con token y primera paga hace 60 días (la fecha de alta no cuenta para entrar). */
  async function paidMember(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Camino",
      lastName: `Http${memberSeq}`,
    });
    await seedSubscription(app, {
      userId: member.id,
      planId,
      branchId,
      startDate: addDays(today, -60),
    });
    return { id: member.id, token: member.token };
  }

  /** Un alumno ya estampado en el camino nuevo. */
  async function newMember(): Promise<{ id: number; token: string }> {
    const m = await paidMember();
    await resolveCaminoAuthInfo(
      app.db,
      COMIENZO_CTX,
      { id: m.id, role: "member" },
      { stamp: true },
      app.log,
    );
    return m;
  }

  /** `n` clases en días distintos, dentro de la ventana. */
  async function attendN(userId: number, n: number): Promise<void> {
    for (let i = 1; i <= n; i++) {
      await seedAttendance(app, {
        memberId: userId,
        branchId,
        scheduleId,
        sessionDate: addDays(today, -i),
      });
    }
  }

  async function stepRows(userId: number) {
    return app.db
      .select({
        step: schema.caminoSteps.step,
        completedAt: schema.caminoSteps.completedAt,
        skippedAt: schema.caminoSteps.skippedAt,
      })
      .from(schema.caminoSteps)
      .where(
        and(
          tenantWhere(schema.caminoSteps, COMIENZO_CTX),
          eq(schema.caminoSteps.userId, userId),
        ),
      );
  }

  async function countStepRows(tenantId: number): Promise<number> {
    const rows = await app.db
      .select({ id: schema.caminoSteps.id })
      .from(schema.caminoSteps)
      .where(tenantWhere(schema.caminoSteps, { tenantId }));
    return rows.length;
  }

  async function eventRows(tenantId: number, userId: number) {
    return app.db
      .select({
        tenantId: schema.caminoEvents.tenantId,
        userId: schema.caminoEvents.userId,
        event: schema.caminoEvents.event,
        step: schema.caminoEvents.step,
        choice: schema.caminoEvents.choice,
      })
      .from(schema.caminoEvents)
      .where(
        and(
          tenantWhere(schema.caminoEvents, { tenantId }),
          eq(schema.caminoEvents.userId, userId),
        ),
      );
  }

  async function countEventRows(tenantId: number): Promise<number> {
    const rows = await app.db
      .select({ id: schema.caminoEvents.id })
      .from(schema.caminoEvents)
      .where(tenantWhere(schema.caminoEvents, { tenantId }));
    return rows.length;
  }

  async function profileMarks(userId: number) {
    const [row] = await app.db
      .select({
        splashAt: schema.memberProfiles.camino2SplashOfferedAt,
        goal: schema.memberProfiles.caminoGoal,
      })
      .from(schema.memberProfiles)
      .where(
        and(
          tenantWhere(schema.memberProfiles, COMIENZO_CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      )
      .limit(1);
    return row ?? null;
  }

  function events(n: number, extra: Record<string, unknown> = {}) {
    return Array.from({ length: n }, (_, i) => ({
      event: "shown",
      step: (i % 7) + 1,
      screen: (i % 7) + 1,
      ...extra,
    }));
  }

  // ─── (a) sin token y la forma del estado ──────────────────────────────────

  it("(a) sin token las cinco rutas dan 401", async () => {
    expect((await call("GET", "/state", null)).statusCode).toBe(401);
    expect((await call("POST", "/steps/1/complete", null, {})).statusCode).toBe(
      401,
    );
    expect((await call("POST", "/steps/1/skip", null, {})).statusCode).toBe(
      401,
    );
    expect((await call("POST", "/splash/shown", null, {})).statusCode).toBe(
      401,
    );
    expect(
      (await call("POST", "/events", null, { events: events(1) })).statusCode,
    ).toBe(401);
  });

  it("(a) GET /state de un alumno nuevo devuelve las 10 claves, 7 pasos y el 1 disponible", async () => {
    const a = await newMember();
    const res = await call("GET", "/state", a.token);
    expect(res.statusCode).toBe(200);
    const body = stateOf(res);
    expect(Object.keys(body).sort()).toEqual(STATE_KEYS);
    expect(body.eligible).toBe(true);
    expect(body.mode).toBe("nuevo");
    expect(body.card).toBe("pingpong");
    expect(body.steps).toHaveLength(7);
    expect(statusOf(body, 1)).toBe("disponible");
    expect(body.steps.slice(1).every((v) => v.status === "bloqueado")).toBe(
      true,
    );
    expect(body.completedCount).toBe(0);
    expect(body.goal).toBeNull();
    expect(body.auraAwarded).toBe(0);
  });

  // ─── (b) completar el 1 ───────────────────────────────────────────────────

  it("(b) completar el 1 con objetivo da 200 y +5; repetirlo da 200 y 0", async () => {
    const a = await newMember();
    const res = await call("POST", "/steps/1/complete", a.token, {
      goal: "fuerza",
    });
    expect(res.statusCode).toBe(200);
    const body = stateOf(res);
    expect(statusOf(body, 1)).toBe("completado");
    expect(body.goal).toBe("fuerza");
    expect(body.auraAwarded).toBe(5);
    expect((await profileMarks(a.id))?.goal).toBe("fuerza");

    const again = await call("POST", "/steps/1/complete", a.token, {
      goal: "fuerza",
    });
    expect(again.statusCode).toBe(200);
    expect(statusOf(stateOf(again), 1)).toBe("completado");
    expect(stateOf(again).auraAwarded).toBe(0);
  });

  // ─── (c) la identidad sale del token ──────────────────────────────────────

  it("(c) un userId y un tenantId en el cuerpo se descartan: avanza solo el alumno del token", async () => {
    const a = await newMember();
    const other = await newMember();
    const res = await call("POST", "/steps/1/complete", a.token, {
      goal: "fuerza",
      userId: other.id,
      tenantId: TENANT_DOS,
    });
    // Ajv quita lo que el schema no declara: no es 400, es un 200 sobre el alumno del token.
    expect(res.statusCode).toBe(200);
    expect(statusOf(stateOf(res), 1)).toBe("completado");
    expect((await stepRows(a.id)).map((r) => r.step)).toEqual([1]);
    expect(await stepRows(other.id)).toEqual([]);
    expect(await countStepRows(TENANT_DOS)).toBe(0);
  });

  // ─── (d) entradas inválidas ───────────────────────────────────────────────

  it("(d) objetivo, dolor y :step inválidos dan 400 y no escriben", async () => {
    const a = await newMember();
    expect(
      (await call("POST", "/steps/1/complete", a.token, { goal: "volar" }))
        .statusCode,
    ).toBe(400);
    expect(
      (
        await call("POST", "/steps/3/complete", a.token, {
          painPoint: "aburrimiento",
        })
      ).statusCode,
    ).toBe(400);
    for (const bad of ["0", "8", "x", "-1", "1.5"]) {
      expect(
        (await call("POST", `/steps/${bad}/complete`, a.token, {})).statusCode,
      ).toBe(400);
      expect(
        (await call("POST", `/steps/${bad}/skip`, a.token, {})).statusCode,
      ).toBe(400);
    }
    expect(await stepRows(a.id)).toEqual([]);
  });

  // ─── (e) completar adelantado ─────────────────────────────────────────────

  it("(e) completar el 2 sin clases da 409; con una clase da 200", async () => {
    const a = await newMember();
    const early = await call("POST", "/steps/2/complete", a.token, {});
    expect(early.statusCode).toBe(409);
    expect(await stepRows(a.id)).toEqual([]);

    await attendN(a.id, 1);
    const ok = await call("POST", "/steps/2/complete", a.token, {});
    expect(ok.statusCode).toBe(200);
    expect(statusOf(stateOf(ok), 2)).toBe("completado");
  });

  // ─── (f) saltear no frena (REQ-10) ────────────────────────────────────────

  it("(f) REQ-10: saltear el 2 no frena el 3, y se puede completar después", async () => {
    const a = await newMember();
    await attendN(a.id, 1);
    const skipped = await call("POST", "/steps/2/skip", a.token, {});
    expect(skipped.statusCode).toBe(200);
    expect(statusOf(stateOf(skipped), 2)).toBe("salteado");
    // Todavía con una sola clase: el 3 sigue cerrado.
    expect(statusOf(stateOf(skipped), 3)).toBe("bloqueado");

    await attendN(a.id, 2);
    const state = stateOf(await call("GET", "/state", a.token));
    expect(statusOf(state, 2)).toBe("salteado");
    expect(statusOf(state, 3)).toBe("disponible");

    const done = await call("POST", "/steps/2/complete", a.token, {});
    expect(done.statusCode).toBe(200);
    expect(statusOf(stateOf(done), 2)).toBe("completado");

    // Saltear uno bloqueado es 409.
    const locked = await call("POST", "/steps/7/skip", a.token, {});
    expect(locked.statusCode).toBe(409);
  });

  // ─── (g) splash (REQ-03) ──────────────────────────────────────────────────

  it("(g) REQ-03: el splash se marca una vez y la segunda no pisa la fecha", async () => {
    const a = await newMember();
    expect((await profileMarks(a.id))?.splashAt ?? null).toBeNull();
    const first = await call("POST", "/splash/shown", a.token, {});
    expect(first.statusCode).toBe(200);
    expect(Object.keys(stateOf(first)).sort()).toEqual(STATE_KEYS);
    const marked = (await profileMarks(a.id))?.splashAt ?? null;
    expect(marked).not.toBeNull();

    // Se lleva la marca una hora atrás: si la segunda llamada la pisara, cambiaría.
    const past = new Date(Math.floor(Date.now() / 1000) * 1000 - 3_600_000);
    await app.db
      .update(schema.memberProfiles)
      .set({ camino2SplashOfferedAt: past })
      .where(
        and(
          tenantWhere(schema.memberProfiles, COMIENZO_CTX),
          eq(schema.memberProfiles.userId, a.id),
        ),
      );
    const second = await call("POST", "/splash/shown", a.token, {});
    expect(second.statusCode).toBe(200);
    expect((await profileMarks(a.id))?.splashAt?.getTime()).toBe(
      past.getTime(),
    );
  });

  it("(g) un alumno en modo viejo recibe 404 en el splash", async () => {
    const a = await paidMember();
    await app.db
      .insert(schema.memberProfiles)
      .values({
        tenantId: TENANT_TEMPLO,
        userId: a.id,
        onboardingCompletedAt: new Date(),
      })
      .onDuplicateKeyUpdate({ set: { onboardingCompletedAt: new Date() } });
    const res = await call("POST", "/splash/shown", a.token, {});
    expect(res.statusCode).toBe(404);
    expect((await profileMarks(a.id))?.splashAt ?? null).toBeNull();
  });

  // ─── (h) no elegibles ─────────────────────────────────────────────────────

  it("(h) un coach no tiene el camino: estado no elegible y 404 al escribir", async () => {
    const email = `camino-coach-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: "staffpass228",
      firstName: "Coach",
      lastName: "Camino",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, "staffpass228");
    const state = await call("GET", "/state", token);
    expect(state.statusCode).toBe(200);
    expect(stateOf(state).eligible).toBe(false);
    expect(
      (await call("POST", "/steps/1/complete", token, {})).statusCode,
    ).toBe(404);
    expect((await call("POST", "/steps/1/skip", token, {})).statusCode).toBe(
      404,
    );
  });

  it("(h) un alumno de modo viejo (inicio antes del corte) da 404 al escribir", async () => {
    // Sin estampar, empezó hace 60 días y el corte es hoy; con el encendido apagado nadie nuevo entra.
    await setPrimerMesConfig(app, { desde: today, activo: "0" });
    const a = await paidMember();
    const state = await call("GET", "/state", a.token);
    expect(state.statusCode).toBe(200);
    expect(stateOf(state).eligible).toBe(false);
    expect(stateOf(state).mode).toBe("viejo");
    expect(
      (await call("POST", "/steps/1/complete", a.token, {})).statusCode,
    ).toBe(404);
    expect(await stepRows(a.id)).toEqual([]);
  });

  // ─── (i) eventos ──────────────────────────────────────────────────────────

  it("(i) 1 y 20 eventos dan 204 y quedan con el user y el gimnasio del token", async () => {
    const a = await newMember();
    const one = await call("POST", "/events", a.token, { events: events(1) });
    expect(one.statusCode).toBe(204);
    expect(one.body).toBe("");
    expect(await eventRows(TENANT_TEMPLO, a.id)).toHaveLength(1);

    const twenty = await call("POST", "/events", a.token, {
      events: events(20),
    });
    expect(twenty.statusCode).toBe(204);
    const rows = await eventRows(TENANT_TEMPLO, a.id);
    expect(rows).toHaveLength(21);
    expect(rows.every((r) => r.userId === a.id)).toBe(true);
  });

  it("(i) 21 eventos, lista vacía y campos mal formados dan 400 y no guardan nada", async () => {
    const a = await newMember();
    const bads: unknown[] = [
      { events: events(21) },
      { events: [] },
      {},
      { events: events(1, { errorCode: "Mal Código" }) },
      { events: events(1, { choice: "x".repeat(61) }) },
      { events: events(1, { event: "inventado" }) },
      { events: events(1, { step: 8 }) },
      { events: events(1, { screen: 0 }) },
      { events: events(1, { platform: "windows" }) },
      { events: events(1, { appVersion: "1".repeat(21) }) },
    ];
    for (const payload of bads) {
      expect((await call("POST", "/events", a.token, payload)).statusCode).toBe(
        400,
      );
    }
    expect(await eventRows(TENANT_TEMPLO, a.id)).toEqual([]);
  });

  it("(i) el schema declara el tope de 20 y no acepta campos de más en el lote", () => {
    const body = postCaminoEventsSchema.body;
    expect(body.properties.events.maxItems).toBe(20);
    expect(body.properties.events.minItems).toBe(1);
    expect(body.additionalProperties).toBe(false);
    expect(body.properties.events.items.additionalProperties).toBe(false);
  });

  it("(i) un userId o tenantId dentro del evento se descarta: la fila queda con el del token", async () => {
    const a = await newMember();
    const other = await newMember();
    const res = await call("POST", "/events", a.token, {
      events: [
        {
          event: "answered",
          step: 2,
          choice: "A",
          correct: true,
          userId: other.id,
          tenantId: TENANT_DOS,
        },
      ],
    });
    expect(res.statusCode).toBe(204);
    const rows = await eventRows(TENANT_TEMPLO, a.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.choice).toBe("A");
    expect(await eventRows(TENANT_TEMPLO, other.id)).toEqual([]);
    expect(await countEventRows(TENANT_DOS)).toBe(0);
  });

  it("(i) un error al guardar los eventos se anota y se responde 204 igual", async () => {
    const a = await newMember();
    vi.spyOn(app.db, "insert").mockImplementation(() => {
      throw new Error("base caída");
    });
    const res = await call("POST", "/events", a.token, { events: events(2) });
    expect(res.statusCode).toBe(204);
    vi.restoreAllMocks();
    expect(await eventRows(TENANT_TEMPLO, a.id)).toEqual([]);
  });

  // ─── (j) aislamiento por gimnasio ─────────────────────────────────────────

  it("(j) un socio de otro gimnasio no ve ni escribe pasos de El Templo", async () => {
    const a = await newMember();
    await attendN(a.id, 1);
    await call("POST", "/steps/1/complete", a.token, { goal: "fuerza" });
    await call("POST", "/steps/2/skip", a.token, {});
    await call("POST", "/events", a.token, { events: events(3) });
    const stepsAntes = await countStepRows(TENANT_TEMPLO);
    const eventosAntes = await countEventRows(TENANT_TEMPLO);
    expect(stepsAntes).toBe(2);
    expect(eventosAntes).toBe(3);

    const socio = gym2.socios[0];
    const state = await call("GET", "/state", socio.token);
    expect(state.statusCode).toBe(200);
    const body = stateOf(state);
    expect(body.eligible).toBe(false);
    expect(body.completedCount).toBe(0);
    expect(body.goal).toBeNull();
    expect(body.steps.every((v) => v.status === "bloqueado")).toBe(true);

    expect(
      (await call("POST", "/steps/1/complete", socio.token, {})).statusCode,
    ).toBe(404);
    expect(
      (await call("POST", "/steps/1/skip", socio.token, {})).statusCode,
    ).toBe(404);
    expect(
      (await call("POST", "/splash/shown", socio.token, {})).statusCode,
    ).toBe(404);

    // Sus eventos sí se guardan, pero en SU gimnasio.
    expect(
      (await call("POST", "/events", socio.token, { events: events(2) }))
        .statusCode,
    ).toBe(204);
    expect(await eventRows(TENANT_DOS, socio.id)).toHaveLength(2);
    expect(await eventRows(TENANT_TEMPLO, socio.id)).toEqual([]);

    expect(await countStepRows(TENANT_TEMPLO)).toBe(stepsAntes);
    expect(await countEventRows(TENANT_TEMPLO)).toBe(eventosAntes);
    expect(await countStepRows(TENANT_DOS)).toBe(0);
  });
});

// El tope por usuario se acumula mientras corre la ventana: va en su propio describe, con alumnos
// propios, para no mezclarse con los casos de arriba.
describe("Tu camino nuevo: topes por usuario (HTTP)", () => {
  let app: FastifyInstance;
  let originalConfig: PrimerMesRaw;
  let originalDesde: string | null;
  let branchId: number;
  let planId: number;
  let today: string;
  let addrSeq = 0;

  beforeAll(async () => {
    app = await createTestApp();
    originalConfig = await readPrimerMesConfig(app);
    originalDesde = await readComienzoDesde(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await setPrimerMesConfig(app, originalConfig);
    await setComienzoDesde(app, originalDesde);
    await restoreTemploFlags(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    today = localToday();
    await setPrimerMesConfig(app, { desde: today, activo: "1" });
    await setComienzoDesde(app, addDays(today, -29));
    ({ branchId } = await seedSedeYHorario(app));
    planId = await seedPlan(app);
  });

  async function memberWithToken(): Promise<{ id: number; token: string }> {
    const member = await createTestMember(app, {
      branchId,
      firstName: "Camino",
      lastName: `Tope${Date.now().toString(36)}`,
    });
    await seedSubscription(app, {
      userId: member.id,
      planId,
      branchId,
      startDate: addDays(today, -60),
    });
    await resolveCaminoAuthInfo(
      app.db,
      COMIENZO_CTX,
      { id: member.id, role: "member" },
      { stamp: true },
      app.log,
    );
    return { id: member.id, token: member.token };
  }

  /** Cada pedido sale de una IP distinta: lo que se agota es el tope por USUARIO. */
  function post(url: string, token: string, payload: unknown) {
    addrSeq += 1;
    return app.inject({
      method: "POST",
      url: `${BASE}${url}`,
      remoteAddress: `10.229.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: { authorization: `Bearer ${token}` },
      payload: payload as object,
    });
  }

  it("(k) la escritura 21 en un minuto del mismo alumno da 429", async () => {
    const a = await memberWithToken();
    const codes: number[] = [];
    for (let i = 0; i < 21; i++) {
      codes.push((await post("/steps/1/skip", a.token, {})).statusCode);
    }
    expect(codes.slice(0, 20).every((c) => c === 200)).toBe(true);
    expect(codes[20]).toBe(429);
  });

  it("(k) el lote de eventos 31 en un minuto del mismo alumno da 429", async () => {
    const a = await memberWithToken();
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) {
      codes.push(
        (
          await post("/events", a.token, {
            events: [{ event: "shown", step: 1, screen: 1 }],
          })
        ).statusCode,
      );
    }
    expect(codes.slice(0, 30).every((c) => c === 204)).toBe(true);
    expect(codes[30]).toBe(429);
  });
});
