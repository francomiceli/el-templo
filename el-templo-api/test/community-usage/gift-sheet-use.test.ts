/**
 * Fase 230 (plan 02) — `gift_sheet_open`: quién abrió la hoja de regalar Aura,
 * haya regalado o no (`GET /api/members/aura/gifts/candidates`).
 *
 * El caso bueno afirma que la fila EXISTE, porque el registro se traga sus
 * errores.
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
import { cleanAllTestData, createTestApp, getAuthToken } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import {
  GIFT_CTX,
  seedAttendance,
  seedGiftClass,
  seedGiftPlan,
  seedMemberWithPlan,
  type GiftClass,
} from "../aura/_gift-fixtures";
import { arrancarApp, cortarRegistroDeUso, usosDe } from "./_helpers";

const BASE = "/api/members/aura/gifts";
const PASSWORD = "pass123456";

interface Participante {
  id: number;
  email: string;
  token: string;
  attendanceId: number;
}

describe("Fase 230-02: uso de la hoja de regalar", () => {
  let app: FastifyInstance;
  let planId: number;
  let cls: GiftClass;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    planId = await seedGiftPlan(app);
    cls = await seedGiftClass(app);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  // ── Siembra y pedidos ──────────────────────────────────────────────────────

  /** Alumno con plan en vigor que fue a la clase de ayer. */
  async function participante(): Promise<Participante> {
    const person = await seedMemberWithPlan(app, {
      branchId: cls.branchId,
      planId,
      today: cls.today,
    });
    const attendanceId = await seedAttendance(app, {
      memberId: person.id,
      branchId: cls.branchId,
      scheduleId: cls.scheduleId,
      sessionDate: cls.sessionDate,
    });
    const token = await getAuthToken(app, person.email, PASSWORD);
    return { id: person.id, email: person.email, token, attendanceId };
  }

  function pedir(token: string, path: string) {
    return app.inject({
      method: "GET",
      url: `${BASE}${path}`,
      headers: { authorization: `Bearer ${token}` },
    });
  }

  async function abrirHoja(quien: Participante): Promise<string> {
    const res = await pedir(
      quien.token,
      `/candidates?attendanceId=${quien.attendanceId}`,
    );
    expect(res.statusCode, res.body).toBe(200);
    return res.body;
  }

  // ── Casos ──────────────────────────────────────────────────────────────────

  it("abrir la hoja sin regalar deja gift_sheet_open y ningún gift_given (REQ-04)", async () => {
    const yo = await participante();
    await participante();

    await abrirHoja(yo);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      event: "gift_sheet_open",
      refId: 0,
      useCount: 1,
    });
    expect(filas.filter((f) => f.event === "gift_given")).toHaveLength(0);
  });

  it("una asistencia inexistente o ajena no deja fila", async () => {
    const yo = await participante();
    const otra = await participante();

    for (const attendanceId of [999999999, otra.attendanceId]) {
      const res = await pedir(
        yo.token,
        `/candidates?attendanceId=${attendanceId}`,
      );
      expect(res.statusCode, res.body).toBe(404);
    }

    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("la tarjeta de hoy, sin abrir la hoja, no deja fila", async () => {
    const yo = await participante();

    const res = await pedir(yo.token, "/pending");

    expect(res.statusCode, res.body).toBe(200);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("a alguien del equipo la ruta lo rechaza y no queda nada (REQ-08)", async () => {
    const yo = await participante();
    await app.db
      .update(schema.users)
      .set({ role: "coach" })
      .where(
        and(tenantWhere(schema.users, GIFT_CTX), eq(schema.users.id, yo.id)),
      );

    // Token nuevo: el de antes del cambio de rol ya no sirve.
    const token = await getAuthToken(app, yo.email, PASSWORD);

    const res = await pedir(
      token,
      `/candidates?attendanceId=${yo.attendanceId}`,
    );

    expect(res.statusCode, res.body).toBe(409);
    expect(await usosDe(app, yo.id)).toHaveLength(0);
  });

  it("la fila lleva la plataforma y la versión del último arranque (REQ-06)", async () => {
    const yo = await participante();
    await arrancarApp(app, yo.token, {
      platform: "android",
      appVersion: "1.11.0",
    });

    await abrirHoja(yo);

    const filas = await usosDe(app, yo.id);
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({
      platform: "android",
      appVersion: "1.11.0",
    });
  });

  it("con el registro cortado, responde 200 con el mismo cuerpo (REQ-09)", async () => {
    const yo = await participante();
    await participante();

    const corte = cortarRegistroDeUso(app);
    const conCorte = await abrirHoja(yo);
    corte.restaurar();

    expect(corte.intentos()).toBeGreaterThan(0);
    expect(await usosDe(app, yo.id)).toHaveLength(0);

    const sinCorte = await abrirHoja(yo);
    expect(conCorte).toBe(sinCorte);
    expect(await usosDe(app, yo.id)).toHaveLength(1);
  });
});
