// Fase 228, plan 09 (REQ-12; P-12, T-11, T-23; T-228-09-01 a 05) — los ping pongs II a VII por la
// cola de avisos `GET /api/communications/me/prompt?pieces=1&camino=2`, por HTTP contra MySQL real.
//
// Qué fija: con la capacidad `camino=2` el escalón `camino_step` sale entre «valoración» y «mejora»,
// uno por día en la zona de la sede, cada paso una sola vez, el de número más bajo; cede ante el plan
// por vencer, la pieza de compartir, el aviso del staff y calificar la clase (y en esa apertura el
// paso NO se marca como ofrecido); sin la capacidad la cola es la de siempre.
//
// Casos (una fila por combinación):
//    (1) sin `camino=2` y con 1 clase: nunca `camino_step` y sin filas en `camino_steps`.
//    (2) encendido apagado: no.
//    (3) 0 clases: no (el paso I nunca va por la cola).
//    (4) 1 clase: `camino_step` 2 y `offered_at` del 2 puesto.
//    (5) segundo pedido el mismo día: no hay otro `camino_step`.
//    (6) 2 clases con el 2 ofrecido hace 26 h: sale el 3.
//    (7) 3 clases con el 2 salteado y nada ofrecido: sale el 3.
//    (8) 3 clases y nada ofrecido: sale el 2 (el menor).
//    (9) splash ofrecido hoy + 1 clase: no (cuenta como la oferta del día).
//   (10) splash ofrecido hace 26 h + 1 clase: sale el 2.
//   (11) calificar la clase pendiente: gana «valoración» y el paso queda sin ofrecer.
//   (12) aviso vigente del staff: gana el aviso y el paso queda sin ofrecer.
//   (13) «mejora» elegible: el paso va antes, y «mejora» espera a otro día.
//   (14) los pasos 2 a 7 ya ofrecidos: nunca más.
//   (15) coach con `camino=2`: no.
//   (16) alumno de modo viejo con tarjeta vieja: no.
//   (17) alumno de otro gimnasio: no, y sin filas de `camino_steps` en ninguno.
//   (18) `camino=3` da 400; `pieces=1` sin `camino` sigue como hoy.
//   (19) paso 2 completado antes de ofrecerse: no se ofrece.
//   (20) la lectura del camino falla: la cola sigue con «mejora», sin 500.
//
// COMO CORRERLO
// -------------
//   ./node_modules/.bin/vitest run test/camino/camino-prompt.test.ts --hookTimeout=480000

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
import { and, eq, sql } from "drizzle-orm";
import {
  cleanAllTestData,
  createStaffUser,
  createTestApp,
  createTestMember,
  getAuthToken,
} from "../helpers";
import * as schema from "../../src/db/schema";
import * as caminoService from "../../src/modules/camino/service";
import { resolveCaminoAuthInfo } from "../../src/modules/camino/service";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import {
  limpiarSegundoGimnasio,
  seedSecondTenant,
  TENANT_DOS,
  TENANT_TEMPLO,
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

const PROMPT = "/api/communications/me/prompt";
const CON_CAMINO = `${PROMPT}?pieces=1&camino=2`;

interface PromptBody {
  prompt: {
    kind: string;
    step?: number;
    aviso?: { id: number; title: string };
  } | null;
}

const HORA = 60 * 60 * 1000;

/** Hoy (día local de la sede) o el sábado anterior si hoy es domingo: el roster no tiene domingos. */
function claseReciente(): string {
  const hoy = localToday();
  const dow = new Date(`${hoy}T12:00:00Z`).getUTCDay();
  return dow === 0 ? addDays(hoy, -1) : hoy;
}

function isoDow(fecha: string): number {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return dia === 0 ? 7 : dia;
}

function isoLunes(fecha: string): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  const dia = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + (dia === 0 ? -6 : 1 - dia));
  return d.toISOString().split("T")[0];
}

describe("Ping pongs del camino en la cola de avisos (HTTP)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let originalConfig: PrimerMesRaw;
  let originalDesde: string | null;
  let adminToken: string;
  let branchId: number;
  let scheduleId: number;
  let planId: number;
  let today: string;
  let memberSeq = 0;

  beforeAll(async () => {
    app = await createTestApp();
    originalConfig = await readPrimerMesConfig(app);
    originalDesde = await readComienzoDesde(app);
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  afterAll(async () => {
    await limpiarAvisosCustom();
    await cleanAllTestData(app);
    await app.db.delete(schema.classCoachAssignments);
    await app.db.delete(schema.coachRatings);
    await limpiarSegundoGimnasio(app);
    await setPrimerMesConfig(app, originalConfig);
    await setComienzoDesde(app, originalDesde);
    await restoreTemploFlags(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await limpiarAvisosCustom();
    await app.db.delete(schema.classCoachAssignments);
    await app.db.delete(schema.coachRatings);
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

  /** Los avisos custom y sus eventos no están en `cleanAllTestData`; los de sistema son dato semilla. */
  async function limpiarAvisosCustom(): Promise<void> {
    await app.db.execute(
      sql`/* tenant-safe: limpieza global de prueba — aviso_events no es TABLES_TO_CLEAN a proposito */ DELETE FROM aviso_events`,
    );
    await app.db.execute(
      sql`/* tenant-safe: limpieza global de prueba — solo custom, los avisos de sistema son dato semilla estable */ DELETE FROM avisos WHERE kind <> 'system'`,
    );
  }

  async function pedir(
    token: string,
    url: string = CON_CAMINO,
  ): Promise<{ status: number; body: PromptBody }> {
    const res = await app.inject({
      method: "GET",
      url,
      headers: { authorization: `Bearer ${token}` },
    });
    return { status: res.statusCode, body: JSON.parse(res.body) as PromptBody };
  }

  /** Un alumno con primera paga hace 10 días, ya entrado al camino nuevo. */
  async function alumnoNuevo(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Prompt",
      lastName: `Camino${memberSeq}`,
    });
    await seedSubscription(app, {
      userId: member.id,
      planId,
      branchId,
      startDate: addDays(today, -10),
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

  /** `n` clases en días distintos, ninguna dentro de las últimas 48 h (no salta calificar). */
  async function clases(userId: number, n: number): Promise<void> {
    for (let i = 1; i <= n; i++) {
      await seedAttendance(app, {
        memberId: userId,
        branchId,
        scheduleId,
        sessionDate: addDays(today, -(i + 2)),
      });
    }
  }

  async function filasDelAlumno(userId: number) {
    return app.db
      .select({
        step: schema.caminoSteps.step,
        offeredAt: schema.caminoSteps.offeredAt,
      })
      .from(schema.caminoSteps)
      .where(
        and(
          tenantWhere(schema.caminoSteps, COMIENZO_CTX),
          eq(schema.caminoSteps.userId, userId),
        ),
      );
  }

  async function offeredAt(userId: number, step: number): Promise<Date | null> {
    const fila = (await filasDelAlumno(userId)).find((f) => f.step === step);
    return fila?.offeredAt ?? null;
  }

  async function contarFilas(tenantId: number): Promise<number> {
    const filas = await app.db
      .select({ id: schema.caminoSteps.id })
      .from(schema.caminoSteps)
      .where(tenantWhere(schema.caminoSteps, { tenantId }));
    return filas.length;
  }

  /** El paso ya fue ofrecido hace `horas` horas. */
  async function sembrarOfrecido(
    userId: number,
    step: number,
    haceHoras: number,
  ): Promise<void> {
    await app.db.insert(schema.caminoSteps).values(
      tenantValues(COMIENZO_CTX, {
        userId,
        step,
        offeredAt: new Date(Date.now() - haceHoras * HORA),
      }),
    );
  }

  async function sembrarSplash(userId: number, haceHoras: number) {
    await app.db
      .update(schema.memberProfiles)
      .set({ camino2SplashOfferedAt: new Date(Date.now() - haceHoras * HORA) })
      .where(
        and(
          tenantWhere(schema.memberProfiles, COMIENZO_CTX),
          eq(schema.memberProfiles.userId, userId),
        ),
      );
  }

  /** Un aviso del staff vigente, sin alcance, que sale en cada apertura. */
  async function avisoDelStaff(): Promise<number> {
    const [res] = await app.db.insert(schema.avisos).values(
      tenantValues(COMIENZO_CTX, {
        kind: "custom" as const,
        code: null,
        placement: "popup" as const,
        title: "Aviso del staff camino",
        body: "Cuerpo del aviso",
        buttonText: "Ver",
        destinationType: "app_section" as const,
        destinationSection: "mi_templo",
        frequencyType: "every_open" as const,
        status: "active" as const,
        sortOrder: 0,
      }),
    );
    return Number(res.insertId);
  }

  /** Una clase confirmada hace menos de 48 h con coach en el roster: calificar queda pendiente. */
  async function sembrarValoracionPendiente(userId: number): Promise<void> {
    const sufijo = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const coachId = await createStaffUser(app, {
      email: `coach-camino-${sufijo}@test.com`,
      password: "coachpass123",
      firstName: "Coach",
      lastName: "Camino",
      role: "coach",
      branchId: 1,
    });
    const [actividad] = await app.db
      .insert(schema.activities)
      .values({ name: `Calistenia camino ${sufijo}`, isActive: true })
      .$returningId();
    const fecha = claseReciente();
    const dow = isoDow(fecha);
    const [horario] = await app.db
      .insert(schema.schedules)
      .values({
        branchId: 1,
        activityId: actividad.id,
        dayOfWeek: dow,
        startTime: "09:00",
        endTime: "10:00",
        isActive: true,
      })
      .$returningId();
    await app.db.insert(schema.attendance).values({
      memberId: userId,
      branchId: 1,
      scheduleId: horario.id,
      sessionDate: fecha,
      status: "confirmado",
      source: "qr",
      checkedInAt: new Date(),
    });
    const roster = await app.inject({
      method: "POST",
      url: "/api/admin/ratings/roster",
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        branchId: 1,
        weekStartDate: isoLunes(fecha),
        dayOfWeek: dow,
        slot: "morning",
        coachId,
      },
    });
    expect(roster.statusCode, roster.body).toBe(204);
  }

  // ─── casos ────────────────────────────────────────────────────────────────

  it("(1) sin camino=2 y con 1 clase: nunca camino_step y sin filas en camino_steps", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    for (const url of [PROMPT, `${PROMPT}?pieces=1`]) {
      const { status, body } = await pedir(a.token, url);
      expect(status).toBe(200);
      expect(body.prompt?.kind).not.toBe("camino_step");
    }
    expect(await filasDelAlumno(a.id)).toEqual([]);
  });

  it("(2) con el encendido apagado: no", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    await setPrimerMesConfig(app, { desde: today, activo: "0" });
    const { body } = await pedir(a.token);
    expect(body.prompt?.kind).not.toBe("camino_step");
    expect(await filasDelAlumno(a.id)).toEqual([]);
  });

  it("(3) con 0 clases: no (el paso I nunca va por la cola)", async () => {
    const a = await alumnoNuevo();
    const { body } = await pedir(a.token);
    expect(body.prompt?.kind).not.toBe("camino_step");
    expect(await filasDelAlumno(a.id)).toEqual([]);
  });

  it("(4) con 1 clase sale el paso 2 y queda marcado como ofrecido", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    expect(await offeredAt(a.id, 2)).toBeNull();
    const { status, body } = await pedir(a.token);
    expect(status).toBe(200);
    expect(body.prompt).toEqual({ kind: "camino_step", step: 2 });
    expect(await offeredAt(a.id, 2)).toBeInstanceOf(Date);
  });

  it("(5) un segundo pedido el mismo día no trae otro camino_step (un día, uno)", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 3);
    const primero = await pedir(a.token);
    expect(primero.body.prompt).toEqual({ kind: "camino_step", step: 2 });
    const segundo = await pedir(a.token);
    expect(segundo.body.prompt?.kind).not.toBe("camino_step");
    expect(await offeredAt(a.id, 3)).toBeNull();
  });

  it("(6) con 2 clases y el paso 2 ofrecido hace 26 h sale el 3", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 2);
    await sembrarOfrecido(a.id, 2, 26);
    const { body } = await pedir(a.token);
    expect(body.prompt).toEqual({ kind: "camino_step", step: 3 });
  });

  it("(7) con 3 clases, el 2 salteado y nada ofrecido sale el 3", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 3);
    await app.db.insert(schema.caminoSteps).values(
      tenantValues(COMIENZO_CTX, {
        userId: a.id,
        step: 2,
        skippedAt: new Date(),
      }),
    );
    const { body } = await pedir(a.token);
    expect(body.prompt).toEqual({ kind: "camino_step", step: 3 });
  });

  it("(8) con 3 clases y nada ofrecido sale el 2 (el de número más bajo)", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 3);
    const { body } = await pedir(a.token);
    expect(body.prompt).toEqual({ kind: "camino_step", step: 2 });
    expect(await offeredAt(a.id, 3)).toBeNull();
  });

  it("(9) con el splash ofrecido hoy y 1 clase: no (cuenta como la oferta del día)", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    await sembrarSplash(a.id, 0);
    const { body } = await pedir(a.token);
    expect(body.prompt?.kind).not.toBe("camino_step");
    expect(await offeredAt(a.id, 2)).toBeNull();
  });

  it("(10) con el splash ofrecido hace 26 h y 1 clase sale el 2", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    await sembrarSplash(a.id, 26);
    const { body } = await pedir(a.token);
    expect(body.prompt).toEqual({ kind: "camino_step", step: 2 });
  });

  it("(11) con una clase por calificar gana la valoración y el paso queda sin ofrecer", async () => {
    const a = await alumnoNuevo();
    await sembrarValoracionPendiente(a.id);
    const { body } = await pedir(a.token);
    expect(body.prompt?.kind).toBe("rating");
    expect(await offeredAt(a.id, 2)).toBeNull();
    expect(await filasDelAlumno(a.id)).toEqual([]);
  });

  it("(12) con un aviso vigente del staff gana el aviso y el paso queda sin ofrecer", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    const avisoId = await avisoDelStaff();
    const { body } = await pedir(a.token);
    expect(body.prompt?.kind).toBe("aviso");
    expect(body.prompt?.aviso?.id).toBe(avisoId);
    expect(await offeredAt(a.id, 2)).toBeNull();
    expect(await filasDelAlumno(a.id)).toEqual([]);
  });

  it("(13) con «mejora» elegible el paso va antes, y «mejora» recién sale en otra apertura", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    // Sin el paso, a este alumno le tocaría «mejora» (nada sometido en 30 días).
    const sinCamino = await pedir(a.token, PROMPT);
    expect(sinCamino.body.prompt?.kind).toBe("improvement");
    const conCamino = await pedir(a.token);
    expect(conCamino.body.prompt).toEqual({ kind: "camino_step", step: 2 });
    const despues = await pedir(a.token);
    expect(despues.body.prompt?.kind).toBe("improvement");
  });

  it("(14) con los pasos 2 a 7 ya ofrecidos no sale nunca más", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 7);
    for (let step = 2; step <= 7; step++) {
      await sembrarOfrecido(a.id, step, 50);
    }
    for (let i = 0; i < 2; i++) {
      const { body } = await pedir(a.token);
      expect(body.prompt?.kind).not.toBe("camino_step");
    }
  });

  it("(15) un coach con camino=2: no", async () => {
    const email = `coach-camino-15-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: "coachpass123",
      firstName: "Coach",
      lastName: "Quince",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, "coachpass123");
    const { status, body } = await pedir(token);
    expect(status).toBe(200);
    expect(body.prompt?.kind).not.toBe("camino_step");
    expect(await contarFilas(TENANT_TEMPLO)).toBe(0);
  });

  it("(16) un alumno de modo viejo con tarjeta vieja: no", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    // Hizo el cuestionario viejo y nunca entró al camino nuevo, y empezó antes del corte.
    await app.db
      .update(schema.memberProfiles)
      .set({ onboardingCompletedAt: new Date(), camino2EnteredAt: null })
      .where(
        and(
          tenantWhere(schema.memberProfiles, COMIENZO_CTX),
          eq(schema.memberProfiles.userId, a.id),
        ),
      );
    const { body } = await pedir(a.token);
    expect(body.prompt?.kind).not.toBe("camino_step");
    expect(await filasDelAlumno(a.id)).toEqual([]);
  });

  it("(17) un alumno de otro gimnasio: no, y sin filas de camino_steps en ninguno", async () => {
    const socio = gym2.socios[0];
    const { status, body } = await pedir(socio.token);
    expect(status).toBe(200);
    expect(body.prompt?.kind).not.toBe("camino_step");
    expect(await contarFilas(TENANT_DOS)).toBe(0);
    expect(await contarFilas(TENANT_TEMPLO)).toBe(0);
  });

  it("(18) camino=3 da 400; pieces=1 sin camino sigue como hoy", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    const malo = await pedir(a.token, `${PROMPT}?camino=3`);
    expect(malo.status).toBe(400);
    const viejo = await pedir(a.token, `${PROMPT}?pieces=1`);
    expect(viejo.status).toBe(200);
    expect(viejo.body.prompt?.kind).not.toBe("camino_step");
    expect(await filasDelAlumno(a.id)).toEqual([]);
  });

  it("(19) con el paso 2 completado antes de ofrecerse no se ofrece", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    await app.db.insert(schema.caminoSteps).values(
      tenantValues(COMIENZO_CTX, {
        userId: a.id,
        step: 2,
        completedAt: new Date(),
      }),
    );
    const { body } = await pedir(a.token);
    expect(body.prompt?.kind).not.toBe("camino_step");
    expect(await offeredAt(a.id, 2)).toBeNull();
  });

  it("(20) si la lectura del camino falla la cola sigue con los avisos de siempre (nunca un 500)", async () => {
    const a = await alumnoNuevo();
    await clases(a.id, 1);
    vi.spyOn(caminoService, "getCaminoState").mockRejectedValue(
      new Error("falla simulada del camino"),
    );
    const { status, body } = await pedir(a.token);
    expect(status).toBe(200);
    // Sin el paso, a este alumno le toca «mejora»: la cola sigue sin cambios.
    expect(body.prompt?.kind).toBe("improvement");
    expect(await filasDelAlumno(a.id)).toEqual([]);
  });
});
