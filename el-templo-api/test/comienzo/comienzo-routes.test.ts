// Fase 222.1, plan 04 (D-03, D-04, D-10, D-12, DP-13) — las tres rutas de alumno de El comienzo
// por HTTP contra MySQL real. Fastify descarta de la respuesta lo que el schema no declara: este
// archivo es el que prueba que el estado llega entero y que el cuerpo no acepta un id.
//
// Casos:
//   (1)  Sin token: las tres rutas dan 401.
//   (2)  Alumno elegible: GET /state da exactamente los 7 campos (eligible, current 1, lista, Aura 20).
//   (3)  Staff (coach) con una paga: GET da eligible false y el POST de lectura da 404.
//   (4)  POST /sections/1/read con {}: 200, 1 leída y la siguiente todavía cerrada.
//   (5)  POST /sections/2/read enseguida: 409 y el estado sigue en 1 leída.
//   (6)  :section 0, 8 y "abc": 400.
//   (7)  Un `userId` de otro alumno en el cuerpo se descarta (no es 400): avanza A, B queda igual.
//        Sin HTTP: el cuerpo del schema solo declara `skipMusculos` y no admite más campos.
//   (8)  La VII por HTTP, dos pedidos a la vez: los dos 200 y el +20 una sola vez en el ledger.
//   (9)  POST /close antes de terminar: 409. Terminado: 200 con closed true; el segundo no pisa la hora.
//   (10) Socio de otro gimnasio (con una paga propia): GET da eligible false, el POST da 404 y su
//        fila de member_profiles no cambia.
//   (11) skipMusculos true en la V: salta a 6 leídas; sin el campo, queda en 5.
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/comienzo/comienzo-routes.test.ts --hookTimeout=480000

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
  getAuthToken,
} from "../helpers";
import { postComienzoReadSchema } from "../../src/modules/comienzo/schemas";
import {
  limpiarSegundoGimnasio,
  seedSecondTenant,
  TENANT_DOS,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import { restoreTemploFlags } from "../fixtures/module-flags";
import {
  readComienzoDesde,
  setComienzoDesde,
} from "../fixtures/comienzo-desde";
import {
  addDays,
  localToday,
  readComienzoLedger,
  readComienzoProfile,
  seedAttendance,
  seedComienzoProfile,
  seedPlan,
  seedSedeYHorario,
  seedSubscription,
} from "./_fixtures";

const BASE = "/api/members/comienzo";
const STATE_KEYS = [
  "auraAmount",
  "closed",
  "completed",
  "current",
  "currentReady",
  "eligible",
  "readCount",
];

interface StateBody {
  eligible: boolean;
  readCount: number;
  current: number | null;
  currentReady: boolean;
  completed: boolean;
  closed: boolean;
  auraAmount: number | null;
}

describe("El comienzo: rutas de alumno (HTTP)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let originalDesde: string | null;
  let branchId: number;
  let scheduleId: number;
  let planId: number;
  let today: string;
  let addrSeq = 0;
  let memberSeq = 0;

  beforeAll(async () => {
    app = await createTestApp();
    originalDesde = await readComienzoDesde(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await setComienzoDesde(app, originalDesde);
    await restoreTemploFlags(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    today = localToday();
    await setComienzoDesde(app, addDays(today, -29));
    ({ branchId, scheduleId } = await seedSedeYHorario(app));
    planId = await seedPlan(app);
  });

  // ─── helpers ──────────────────────────────────────────────────────────────

  /** Un pedido con una IP propia (el tope por usuario y por IP no se pisa entre casos). */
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
      remoteAddress: `10.222.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
      ...(payload === undefined ? {} : { payload: payload as object }),
    });
  }

  function stateOf(res: { body: string }): StateBody {
    return JSON.parse(res.body) as StateBody;
  }

  /** Un alumno con token (por la API de registro) y primera paga hoy: elegible. */
  async function paidMember(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Comienzo",
      lastName: `Http${memberSeq}`,
    });
    await seedSubscription(app, {
      userId: member.id,
      planId,
      branchId,
      startDate: today,
    });
    return { id: member.id, token: member.token };
  }

  /** Una clase más para el alumno (abre la siguiente sección). */
  async function oneMoreClass(userId: number): Promise<void> {
    await seedAttendance(app, {
      memberId: userId,
      branchId,
      scheduleId,
      sessionDate: today,
    });
  }

  // ─── (1) sin token ────────────────────────────────────────────────────────

  it("(1) sin token las tres rutas dan 401", async () => {
    expect((await call("GET", "/state", null)).statusCode).toBe(401);
    expect((await call("POST", "/sections/1/read", null, {})).statusCode).toBe(
      401,
    );
    expect((await call("POST", "/close", null, {})).statusCode).toBe(401);
  });

  // ─── (2) la forma del estado ──────────────────────────────────────────────

  it("(2) GET /state de un alumno elegible devuelve exactamente los 7 campos", async () => {
    const a = await paidMember();
    const res = await call("GET", "/state", a.token);
    expect(res.statusCode).toBe(200);
    const body = stateOf(res);
    expect(Object.keys(body).sort()).toEqual(STATE_KEYS);
    expect(body).toEqual({
      eligible: true,
      readCount: 0,
      current: 1,
      currentReady: true,
      completed: false,
      closed: false,
      auraAmount: 20,
    });
  });

  // ─── (3) staff ────────────────────────────────────────────────────────────

  it("(3) un coach con una paga no tiene El comienzo: estado vacío y 404 al leer", async () => {
    const email = `comienzo-coach-${Date.now().toString(36)}@test.com`;
    const coachId = await createStaffUser(app, {
      email,
      password: "staffpass222",
      firstName: "Coach",
      lastName: "Comienzo",
      role: "coach",
      branchId,
    });
    await seedSubscription(app, {
      userId: coachId,
      planId,
      branchId,
      startDate: today,
    });
    const token = await getAuthToken(app, email, "staffpass222");

    const res = await call("GET", "/state", token);
    expect(res.statusCode).toBe(200);
    expect(stateOf(res)).toEqual({
      eligible: false,
      readCount: 0,
      current: null,
      currentReady: false,
      completed: false,
      closed: false,
      auraAmount: null,
    });
    expect((await call("POST", "/sections/1/read", token, {})).statusCode).toBe(
      404,
    );
    expect((await readComienzoProfile(app, coachId))?.readCount ?? 0).toBe(0);
  });

  // ─── (4) y (5) leer una sección ───────────────────────────────────────────

  it("(4) leer la I con {} da 200, 1 leída y la siguiente todavía cerrada", async () => {
    const a = await paidMember();
    const res = await call("POST", "/sections/1/read", a.token, {});
    expect(res.statusCode).toBe(200);
    const body = stateOf(res);
    expect(Object.keys(body).sort()).toEqual(STATE_KEYS);
    expect(body.readCount).toBe(1);
    expect(body.current).toBe(2);
    expect(body.currentReady).toBe(false);
    expect((await readComienzoProfile(app, a.id))?.readCount).toBe(1);
  });

  it("(5) leer la II sin una clase más da 409 y el estado sigue en 1 leída", async () => {
    const a = await paidMember();
    expect(
      (await call("POST", "/sections/1/read", a.token, {})).statusCode,
    ).toBe(200);
    const res = await call("POST", "/sections/2/read", a.token, {});
    expect(res.statusCode).toBe(409);
    const after = stateOf(await call("GET", "/state", a.token));
    expect(after.readCount).toBe(1);
    expect(after.currentReady).toBe(false);
  });

  it("(5b) saltearse una sección (leer la III con 0 leídas) da 409", async () => {
    const a = await paidMember();
    const res = await call("POST", "/sections/3/read", a.token, {});
    expect(res.statusCode).toBe(409);
    expect((await readComienzoProfile(app, a.id))?.readCount ?? 0).toBe(0);
  });

  // ─── (6) :section inválida ────────────────────────────────────────────────

  it("(6) :section 0, 8 y abc dan 400", async () => {
    const a = await paidMember();
    for (const section of ["0", "8", "abc"]) {
      const res = await call("POST", `/sections/${section}/read`, a.token, {});
      expect(res.statusCode, `section ${section}`).toBe(400);
    }
    expect((await readComienzoProfile(app, a.id))?.readCount ?? 0).toBe(0);
  });

  // ─── (7) el alumno sale del token ─────────────────────────────────────────

  it("(7) un userId en el cuerpo se descarta: avanza quien tiene el token y el otro no cambia", async () => {
    const a = await paidMember();
    const b = await paidMember();
    await seedComienzoProfile(app, b.id, { readCount: 0 });
    const antesB = await readComienzoProfile(app, b.id);

    const res = await call("POST", "/sections/1/read", a.token, {
      userId: b.id,
    });
    expect(res.statusCode).toBe(200);
    expect(stateOf(res).readCount).toBe(1);
    expect((await readComienzoProfile(app, a.id))?.readCount).toBe(1);
    expect(await readComienzoProfile(app, b.id)).toEqual(antesB);
    expect(stateOf(await call("GET", "/state", b.token)).readCount).toBe(0);
  });

  it("(7b) el cuerpo del schema solo declara skipMusculos y no admite más campos", () => {
    expect(Object.keys(postComienzoReadSchema.body.properties)).toEqual([
      "skipMusculos",
    ]);
    expect(postComienzoReadSchema.body.additionalProperties).toBe(false);
    expect(postComienzoReadSchema.params.additionalProperties).toBe(false);
  });

  // ─── (8) la carrera del +20 ───────────────────────────────────────────────

  it("(8) dos POST de la VII a la vez dan +20 una sola vez", async () => {
    const a = await paidMember();
    await seedComienzoProfile(app, a.id, {
      readCount: 6,
      classesAtLastRead: 0,
    });
    await oneMoreClass(a.id);

    const [r1, r2] = await Promise.all([
      call("POST", "/sections/7/read", a.token, {}),
      call("POST", "/sections/7/read", a.token, {}),
    ]);
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(stateOf(r1).completed).toBe(true);
    expect(stateOf(r2).completed).toBe(true);

    const ledger = await readComienzoLedger(app, a.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(20);
    expect((await readComienzoProfile(app, a.id))?.readCount).toBe(7);
  });

  // ─── (9) el cierre ────────────────────────────────────────────────────────

  it("(9) cerrar antes de terminar da 409; terminado da 200 y el segundo cierre no pisa la hora", async () => {
    const a = await paidMember();
    const early = await call("POST", "/close", a.token, {});
    expect(early.statusCode).toBe(409);
    expect((await readComienzoProfile(app, a.id))?.closedAt ?? null).toBeNull();

    await seedComienzoProfile(app, a.id, {
      readCount: 7,
      classesAtLastRead: 0,
      completedAt: new Date(Math.floor(Date.now() / 1000) * 1000),
    });
    const first = await call("POST", "/close", a.token, {});
    expect(first.statusCode).toBe(200);
    expect(stateOf(first).closed).toBe(true);
    const closedAt = (await readComienzoProfile(app, a.id))?.closedAt;
    expect(closedAt).toBeInstanceOf(Date);

    const second = await call("POST", "/close", a.token, {});
    expect(second.statusCode).toBe(200);
    expect(stateOf(second).closed).toBe(true);
    expect((await readComienzoProfile(app, a.id))?.closedAt?.getTime()).toBe(
      closedAt?.getTime(),
    );
  });

  // ─── (10) otro gimnasio ───────────────────────────────────────────────────

  it("(10) un socio de otro gimnasio no tiene El comienzo y no puede escribir", async () => {
    const socio = gym2.socios[0];
    // Una paga propia de su gimnasio, de hoy: la única razón para que no sea elegible es que la
    // fecha de corte es de El Templo y su gimnasio no tiene la suya.
    await seedSubscription(app, {
      userId: socio.id,
      planId: gym2.planId,
      branchId: gym2.branchId,
      startDate: today,
      ctx: { tenantId: TENANT_DOS },
    });
    const antes = await readComienzoProfile(app, socio.id);

    const res = await call("GET", "/state", socio.token);
    expect(res.statusCode).toBe(200);
    expect(stateOf(res).eligible).toBe(false);
    expect(stateOf(res).readCount).toBe(0);
    expect(stateOf(res).auraAmount).toBeNull();

    expect(
      (await call("POST", "/sections/1/read", socio.token, {})).statusCode,
    ).toBe(404);
    expect((await call("POST", "/close", socio.token, {})).statusCode).toBe(
      404,
    );
    expect(await readComienzoProfile(app, socio.id)).toEqual(antes);
  });

  // ─── (11) skipMusculos ────────────────────────────────────────────────────

  it("(11) skipMusculos true en la V salta a 6 leídas; sin el campo queda en 5", async () => {
    const a = await paidMember();
    await seedComienzoProfile(app, a.id, {
      readCount: 4,
      classesAtLastRead: 0,
    });
    await oneMoreClass(a.id);
    const skipped = await call("POST", "/sections/5/read", a.token, {
      skipMusculos: true,
    });
    expect(skipped.statusCode).toBe(200);
    expect(stateOf(skipped).readCount).toBe(6);
    expect(stateOf(skipped).current).toBe(7);

    const b = await paidMember();
    await seedComienzoProfile(app, b.id, {
      readCount: 4,
      classesAtLastRead: 0,
    });
    await oneMoreClass(b.id);
    const plain = await call("POST", "/sections/5/read", b.token, {});
    expect(plain.statusCode).toBe(200);
    expect(stateOf(plain).readCount).toBe(5);
    expect(stateOf(plain).current).toBe(6);
  });
});
