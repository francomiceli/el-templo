/**
 * Fase 230 (plan 03) — los eventos que ya se guardan en otra tabla y que además
 * se copian a `community_usage_days`: `list_open`, `gift_given`,
 * `share_presented`, `share_opened` y `share_shared`.
 *
 * Por HTTP, con el token de cada persona. Cada caso bueno afirma que la fila
 * EXISTE (el registro se traga sus errores) y que la tabla propia de la función
 * sigue guardando lo suyo.
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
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
import { tenantWhere } from "../../src/modules/shared/tenant";
import { dowInTz, todayInTz } from "../../src/modules/shared/date-utils";
import { restoreTemploFlags } from "../fixtures/module-flags";
import { openShareAccess } from "../fixtures/share-access";
import {
  GIFT_CTX,
  seedAttendance,
  seedGiftClass,
  seedGiftPlan,
  seedMember,
  seedMemberWithPlan as seedGiver,
  type GiftClass,
} from "../aura/_gift-fixtures";
import {
  firstBranch,
  seedMemberWithPlan,
  seedSchedule,
} from "../encuentros/_fixtures";
import { makeAdultWithDob, makeMinor, readSharePiece } from "../share/_helpers";
import { USO_CTX, cortarRegistroDeUso, usosDe } from "./_helpers";

const PASSWORD = "pass123456";

let app: FastifyInstance;
let branchId: number;
let tz: string;
let seq = 0;

beforeAll(async () => {
  app = await createTestApp();
});

beforeEach(async () => {
  await cleanAllTestData(app);
  await restoreTemploFlags(app);
  const branch = await firstBranch(app);
  branchId = branch.id;
  tz = branch.timezone;
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  await cleanAllTestData(app);
  await restoreTemploFlags(app);
  await app.close();
});

// ═══════════════════════════════════════════════════════════════════════════
// list_open
// ═══════════════════════════════════════════════════════════════════════════

describe("Fase 230-03: abrir una lista de anotados (list_open)", () => {
  async function horario(): Promise<number> {
    const { scheduleId } = await seedSchedule(app, {
      branchId,
      dayOfWeek: dowInTz(tz),
    });
    return scheduleId;
  }

  async function alumno() {
    return seedMemberWithPlan(app, { branchId });
  }

  function abrirLista(token: string, scheduleId: number) {
    return app.inject({
      method: "GET",
      url: `/api/members/scheduling/slots/${scheduleId}/${todayInTz(tz)}/attendees`,
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async function aperturasDe(userId: number) {
    return app.db
      .select()
      .from(schema.communityListOpens)
      .where(
        and(
          tenantWhere(schema.communityListOpens, USO_CTX),
          eq(schema.communityListOpens.userId, userId),
        ),
      );
  }

  it("deja una fila list_open con ref 0 y community_list_opens igual que hoy (REQ-05)", async () => {
    const scheduleId = await horario();
    const yo = await alumno();

    const res = await abrirLista(yo.token, scheduleId);

    expect(res.statusCode, res.body).toBe(200);
    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      event: "list_open",
      refId: 0,
      useCount: 1,
      localDate: todayInTz(tz),
    });
    const aperturas = await aperturasDe(yo.id);
    expect(aperturas).toHaveLength(1);
    expect(aperturas[0]).toMatchObject({
      scheduleId,
      sessionDate: todayInTz(tz),
      openCount: 1,
    });
  });

  it("dos horarios el mismo día: una sola fila de uso con use_count 2", async () => {
    const uno = await horario();
    const otro = await horario();
    const yo = await alumno();

    await abrirLista(yo.token, uno);
    await abrirLista(yo.token, otro);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ event: "list_open", useCount: 2 });
    expect(await aperturasDe(yo.id)).toHaveLength(2);
  });

  it("un coach suma en community_list_opens y no deja fila de uso (REQ-08)", async () => {
    const scheduleId = await horario();
    seq += 1;
    const email = `uso-230-03-coach-${seq}-${Date.now().toString(36)}@test.com`;
    const coachId = await createStaffUser(app, {
      email,
      password: PASSWORD,
      firstName: "Coach",
      lastName: "Lista",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, PASSWORD);

    const res = await abrirLista(token, scheduleId);

    expect(res.statusCode, res.body).toBe(200);
    expect(await aperturasDe(coachId)).toHaveLength(1);
    expect(await usosDe(app, coachId)).toHaveLength(0);
  });

  it("un horario inexistente (404) no deja ninguna fila", async () => {
    const yo = await alumno();

    const res = await abrirLista(yo.token, 999_999_999);

    expect(res.statusCode, res.body).toBe(404);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
    expect(await aperturasDe(yo.id)).toHaveLength(0);
  });

  it("con el registro cortado, la lista responde igual y la apertura se guarda (REQ-09)", async () => {
    const scheduleId = await horario();
    const yo = await alumno();

    const corte = cortarRegistroDeUso(app);
    const conCorte = await abrirLista(yo.token, scheduleId);
    corte.restaurar();

    expect(conCorte.statusCode, conCorte.body).toBe(200);
    expect(corte.intentos()).toBeGreaterThan(0);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
    const aperturas = await aperturasDe(yo.id);
    expect(aperturas).toHaveLength(1);
    expect(aperturas[0].openCount).toBe(1);

    const sinCorte = await abrirLista(yo.token, scheduleId);
    expect(conCorte.body).toBe(sinCorte.body);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// gift_given
// ═══════════════════════════════════════════════════════════════════════════

describe("Fase 230-03: regalar Aura (gift_given)", () => {
  let cls: GiftClass;
  let planId: number;

  beforeEach(async () => {
    planId = await seedGiftPlan(app);
    cls = await seedGiftClass(app);
  });

  async function asistir(memberId: number): Promise<number> {
    return seedAttendance(app, {
      memberId,
      branchId: cls.branchId,
      scheduleId: cls.scheduleId,
      sessionDate: cls.sessionDate,
    });
  }

  /** Quien da (con plan) y quien recibe, los dos en la clase de ayer. */
  async function pareja() {
    const da = await seedGiver(app, {
      branchId: cls.branchId,
      planId,
      today: cls.today,
    });
    const recibe = await seedMember(app, {
      branchId: cls.branchId,
      status: "activo",
    });
    const attendanceId = await asistir(da.id);
    const receiverAttendanceId = await asistir(recibe.id);
    const token = await getAuthToken(app, da.email, PASSWORD);
    return {
      da,
      recibe,
      attendanceId,
      token,
      regalo: { attendanceId, receiverAttendanceId, reason: "tecnica" },
    };
  }

  function regalar(token: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/api/members/aura/gifts",
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
  }

  async function regalosDe(giverUserId: number) {
    return app.db
      .select()
      .from(schema.auraGifts)
      .where(
        and(
          tenantWhere(schema.auraGifts, GIFT_CTX),
          eq(schema.auraGifts.giverUserId, giverUserId),
        ),
      );
  }

  it("201, una fila gift_given para quien regala y ninguna para quien recibe (REQ-05)", async () => {
    const { da, recibe, token, regalo } = await pareja();

    const res = await regalar(token, regalo);

    expect(res.statusCode, res.body).toBe(201);
    expect(Object.keys(res.json() as object).sort()).toEqual([
      "reason",
      "receiverFirstName",
    ]);
    const filas = await usosDe(app, da.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      event: "gift_given",
      refId: 0,
      useCount: 1,
    });
    expect(await usosDe(app, recibe.id)).toHaveLength(0);
    expect(await regalosDe(da.id)).toHaveLength(1);
  });

  it("repetir el mismo regalo se rechaza y use_count sigue en 1", async () => {
    const { da, token, regalo } = await pareja();

    const primero = await regalar(token, regalo);
    expect(primero.statusCode, primero.body).toBe(201);
    const segundo = await regalar(token, regalo);

    expect(segundo.statusCode, segundo.body).toBe(409);
    const filas = await usosDe(app, da.id);
    expect(filas).toHaveLength(1);
    expect(filas[0].useCount).toBe(1);
  });

  it("con el registro cortado, responde 201 y el regalo queda en aura_gifts (REQ-09)", async () => {
    const { da, recibe, token, regalo } = await pareja();

    const corte = cortarRegistroDeUso(app);
    const res = await regalar(token, regalo);
    corte.restaurar();

    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toEqual({
      receiverFirstName: recibe.firstName,
      reason: "tecnica",
    });
    expect(corte.intentos()).toBeGreaterThan(0);
    expect(await usosDe(app, da.id)).toHaveLength(0);
    const regalos = await regalosDe(da.id);
    expect(regalos).toHaveLength(1);
    expect(regalos[0]).toMatchObject({
      receiverUserId: recibe.id,
      status: "vigente",
    });
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// share_presented, share_opened, share_shared
// ═══════════════════════════════════════════════════════════════════════════

describe("Fase 230-03: pasos de compartir", () => {
  let restoreShareAccess: () => Promise<void>;
  let addrSeq = 0;

  beforeAll(async () => {
    restoreShareAccess = await openShareAccess(app);
  });

  afterAll(async () => {
    await restoreShareAccess();
  });

  async function adulto(): Promise<{ id: number; token: string }> {
    seq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Uso",
      lastName: `Compartir${seq}`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  /** La pieza `invite` con ref 0, con una IP propia (topes por IP). */
  function paso(token: string, event: string, target?: string) {
    addrSeq += 1;
    return app.inject({
      method: "POST",
      url: "/api/members/share/events",
      remoteAddress: `10.230.3.${(addrSeq % 250) + 1}`,
      headers: { authorization: `Bearer ${token}` },
      payload: {
        kind: "invite",
        ref: 0,
        event,
        ...(target === undefined ? {} : { target }),
      },
    });
  }

  it.each([
    ["presented", "share_presented"],
    ["opened", "share_opened"],
    ["shared", "share_shared"],
  ])("%s deja %s con ref 0 (REQ-05)", async (step, useEvent) => {
    const yo = await adulto();

    const res = await paso(yo.token, step);

    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ auraAwarded: 0 });
    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ event: useEvent, refId: 0, useCount: 1 });
    expect(await readSharePiece(app, yo.id, "invite", 0)).toBeDefined();
  });

  it("shared_result responde 200 y no deja fila de uso", async () => {
    const yo = await adulto();

    const res = await paso(yo.token, "shared_result", "com.whatsapp");

    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ auraAwarded: 0 });
    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("shared seguido de shared_result cuenta un solo compartir", async () => {
    const yo = await adulto();

    await paso(yo.token, "shared");
    const res = await paso(yo.token, "shared_result", "com.whatsapp");

    expect(res.statusCode, res.body).toBe(200);
    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ event: "share_shared", useCount: 1 });
    const pieza = await readSharePiece(app, yo.id, "invite", 0);
    expect(pieza).toMatchObject({
      shareCount: 1,
      lastTarget: "com.whatsapp",
    });
  });

  it("un menor (403) no deja ninguna fila", async () => {
    const yo = await adulto();
    await makeMinor(app, yo.id);

    for (const step of ["presented", "opened", "shared"]) {
      const res = await paso(yo.token, step);
      expect(res.statusCode, res.body).toBe(403);
    }

    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("con el registro cortado, shared responde 200 y queda en share_pieces (REQ-09)", async () => {
    const yo = await adulto();

    const corte = cortarRegistroDeUso(app);
    const res = await paso(yo.token, "shared");
    corte.restaurar();

    expect(res.statusCode, res.body).toBe(200);
    expect(res.json()).toEqual({ auraAwarded: 0 });
    expect(corte.intentos()).toBeGreaterThan(0);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
    const pieza = await readSharePiece(app, yo.id, "invite", 0);
    expect(pieza).toMatchObject({ shareCount: 1 });
    expect(pieza?.firstSharedAt).not.toBeNull();
  });
});
