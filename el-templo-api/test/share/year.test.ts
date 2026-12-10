// Fase 225, plan 02 — GET /api/members/share/year contra MySQL real.
//
// Casos:
//   (1)  Adulto con 12 sesiones en 2026: elegible, presentación, tarjeta 1 y ningún número en 0.
//   (2)  Con 9 sesiones: bienvenida, sin tarjetas.
//   (3)  Menor: { eligible: false } y ninguna otra clave.
//   (4)  Coach (no alumno): { eligible: false }.
//   (5)  Sin fecha de nacimiento: elegible (D-14, igual que el resto de compartir).
//   (6)  Dos sesiones del mismo día y dos asistencias del mismo día no cambian `sessions`.
//   (7)  Las sesiones de 2025 no cuentan (ni para llegar al piso).
//   (8)  La cuenta coincide con la de Mi Templo (`GET /progression/stats`).
//   (9)  Aislamiento: otro alumno del mismo gimnasio y otro gimnasio no alteran la respuesta.
//   (10) Sin token: 401.
//   (11) Aura dada y recibida salen como números y nunca el nombre del compañero.
//   (12) D-28: la tarjeta 2 trae `atHeroCount` (el esquema no lo pierde) y `earlyLate` en null.
//   (13) Las claves de la respuesta: presentación y bienvenida.
//
// Todo con `tenantValues` / `tenantWhere`. Ningún id de `users` hardcodeado: los alumnos salen de
// `createTestMember`. Las fechas son de 2026 a propósito (el año del resumen es una constante del
// servidor) y no dependen de «hoy».
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/year.test.ts --hookTimeout=480000

import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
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
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import { SHARE_CTX, clearDob, makeAdultWithDob, makeMinor } from "./_helpers";

const URL_YEAR = "/api/members/share/year";
const FIRST_DAY = "2026-02-01";

interface YearCardBody {
  n: number;
  ref: number;
  sessions?: number;
  weeks?: number;
  recordWeek?: number | null;
  hour?: string | null;
  band?: string | null;
  atHeroCount?: number;
  weekday?: number | null;
  earlyLate?: { kind: string; count: number } | null;
  aura?: number | null;
  activities?: number | null;
  checkIns?: number | null;
  auraGiven?: number | null;
  auraReceived?: number | null;
}

interface YearBody {
  eligible: boolean;
  year?: number;
  sessions?: number;
  reachedFloor?: boolean;
  entry?: string;
  tenure?: { months: number; weeks: number } | null;
  cards?: YearCardBody[];
}

describe("Compartir: resumen del año (HTTP)", () => {
  let app: FastifyInstance;
  let gym2: SegundoGimnasio;
  let branchId: number;
  let addrSeq = 0;
  let memberSeq = 0;
  let dayIdSeq = 0;
  let attendanceSeq = 0;

  beforeAll(async () => {
    app = await createTestApp();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    gym2 = await seedSecondTenant(app);
    const [branch] = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, SHARE_CTX),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      )
      .limit(1);
    expect(branch, "el gimnasio 1 no tiene sedes activas").toBeDefined();
    branchId = branch.id;
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await limpiarSegundoGimnasio(app);
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  /** Un pedido con una IP propia (los topes por IP no se pisan entre casos). */
  async function call(token: string | null) {
    addrSeq += 1;
    return app.inject({
      method: "GET",
      url: URL_YEAR,
      remoteAddress: `10.225.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`,
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
  }

  function bodyOf(res: { body: string }): YearBody {
    return JSON.parse(res.body) as YearBody;
  }

  async function adult(
    lastName?: string,
  ): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Resumen",
      lastName: lastName ?? `Anual${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  /** `count` fechas distintas de 2026, una cada dos días desde el 1 de febrero. */
  function datesOf(count: number): string[] {
    return Array.from({ length: count }, (_, i) => addDays(FIRST_DAY, i * 2));
  }

  async function seedSessions(
    userId: number,
    dates: string[],
    where: { branch: number; tenantId?: number } = { branch: branchId },
  ): Promise<void> {
    if (dates.length === 0) return;
    const at = new Date("2026-02-01T15:00:00Z");
    await app.db.insert(schema.completedSessions).values(
      dates.map((date) =>
        tenantValues(
          { tenantId: where.tenantId ?? SHARE_CTX.tenantId },
          {
            userId,
            branchId: where.branch,
            dayId: `year-${(dayIdSeq += 1)}`,
            sessionLevel: "sigma" as const,
            date,
            startedAt: at,
            completedAt: at,
            blocksCompleted: ["NUCLEUS"],
            goalPlanType: "presencial",
          },
        ),
      ),
    );
  }

  /** Un horario de El Templo que arranca a `startTime`. */
  async function makeSchedule(startTime: string): Promise<number> {
    const [activity] = await app.db
      .insert(schema.activities)
      .values(
        tenantValues(SHARE_CTX, {
          name: `Actividad ${startTime}-${(attendanceSeq += 1)}`,
          description: "Resumen del año",
        }),
      )
      .$returningId();
    const [schedule] = await app.db
      .insert(schema.schedules)
      .values(
        tenantValues(SHARE_CTX, {
          branchId,
          activityId: activity.id,
          dayOfWeek: 1,
          startTime,
          endTime: addHour(startTime),
        }),
      )
      .$returningId();
    return schedule.id;
  }

  function addHour(startTime: string): string {
    const hour = Number(startTime.slice(0, 2)) + 1;
    return `${String(hour).padStart(2, "0")}${startTime.slice(2)}`;
  }

  async function seedAttendance(
    userId: number,
    scheduleId: number,
    dates: string[],
  ): Promise<void> {
    if (dates.length === 0) return;
    await app.db.insert(schema.attendance).values(
      dates.map((sessionDate) =>
        tenantValues(SHARE_CTX, {
          memberId: userId,
          branchId,
          scheduleId,
          sessionDate,
        }),
      ),
    );
  }

  /** Todos los números de las tarjetas, salvo `n`, `ref` y el día de la semana (0 = lunes). */
  function cardNumbers(cards: YearCardBody[]): number[] {
    const found: number[] = [];
    const skipped = new Set(["n", "ref", "weekday"]);
    for (const card of cards) {
      for (const [key, value] of Object.entries(card)) {
        if (!skipped.has(key) && typeof value === "number") found.push(value);
      }
    }
    return found;
  }

  // ─── (1) 12 sesiones ──────────────────────────────────────────────────────

  it("(1) un adulto con 12 sesiones en 2026 recibe la presentación con la tarjeta 1 y ningún número en cero", async () => {
    const a = await adult();
    await seedSessions(a.id, datesOf(12));
    const res = await call(a.token);
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    expect(body.eligible).toBe(true);
    expect(body.year).toBe(2026);
    expect(body.entry).toBe("presentation");
    expect(body.reachedFloor).toBe(true);
    expect(body.sessions).toBe(12);
    const first = body.cards?.find((c) => c.n === 1);
    expect(first).toBeDefined();
    expect(first?.sessions).toBe(12);
    expect(first?.weeks).toBeGreaterThan(0);
    expect(first?.ref).toBe(20261);
    expect(cardNumbers(body.cards ?? []).every((value) => value > 0)).toBe(
      true,
    );
  });

  // ─── (2) 9 sesiones ───────────────────────────────────────────────────────

  it("(2) con 9 sesiones recibe la bienvenida y ninguna tarjeta", async () => {
    const a = await adult();
    await seedSessions(a.id, datesOf(9));
    const body = bodyOf(await call(a.token));
    expect(body.eligible).toBe(true);
    expect(body.entry).toBe("welcome");
    expect(body.reachedFloor).toBe(false);
    expect(body.sessions).toBe(9);
    expect(body.cards).toEqual([]);
  });

  // ─── (3) menor ────────────────────────────────────────────────────────────

  it("(3) un menor recibe eligible:false y ninguna otra clave", async () => {
    const a = await adult();
    await seedSessions(a.id, datesOf(15));
    await makeMinor(app, a.id);
    const res = await call(a.token);
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res)).toEqual({ eligible: false });
    expect(Object.keys(JSON.parse(res.body) as object)).toEqual(["eligible"]);
  });

  // ─── (4) no alumno ────────────────────────────────────────────────────────

  it("(4) un coach recibe eligible:false", async () => {
    const email = `year-coach-${Date.now().toString(36)}@test.com`;
    await createStaffUser(app, {
      email,
      password: "staffpass225",
      firstName: "Coach",
      lastName: "Anual",
      role: "coach",
      branchId,
    });
    const token = await getAuthToken(app, email, "staffpass225");
    const res = await call(token);
    expect(res.statusCode).toBe(200);
    expect(bodyOf(res)).toEqual({ eligible: false });
  });

  // ─── (5) sin fecha de nacimiento ──────────────────────────────────────────

  it("(5) un alumno sin fecha de nacimiento cuenta como adulto", async () => {
    const a = await adult();
    await clearDob(app, a.id);
    await seedSessions(a.id, datesOf(11));
    const body = bodyOf(await call(a.token));
    expect(body.eligible).toBe(true);
    expect(body.sessions).toBe(11);
    expect(body.entry).toBe("presentation");
  });

  // ─── (6) mismo día ────────────────────────────────────────────────────────

  it("(6) dos sesiones y dos asistencias del mismo día cuentan una sola", async () => {
    const a = await adult();
    const dates = datesOf(10);
    await seedSessions(a.id, dates);
    // La unicidad de `completed_sessions` es por (alumno, dayId): la misma fecha puede repetirse.
    await seedSessions(a.id, [dates[0], dates[1]]);
    const early = await makeSchedule("08:00");
    const late = await makeSchedule("19:00");
    await seedAttendance(a.id, early, [dates[2]]);
    await seedAttendance(a.id, late, [dates[2]]);
    const body = bodyOf(await call(a.token));
    expect(body.sessions).toBe(10);
    expect(body.cards?.find((c) => c.n === 1)?.sessions).toBe(10);
  });

  // ─── (7) 2025 ─────────────────────────────────────────────────────────────

  it("(7) las sesiones de 2025 no cuentan, ni para llegar al piso", async () => {
    const a = await adult();
    const lastYear = Array.from({ length: 20 }, (_, i) =>
      addDays("2025-03-01", i * 3),
    );
    await seedSessions(a.id, lastYear);
    await seedSessions(a.id, datesOf(5));
    const body = bodyOf(await call(a.token));
    expect(body.sessions).toBe(5);
    expect(body.entry).toBe("welcome");
    expect(body.cards).toEqual([]);
  });

  // ─── (8) igual que Mi Templo ──────────────────────────────────────────────

  it("(8) la cuenta de sesiones coincide con la de Mi Templo", async () => {
    const a = await adult();
    await seedSessions(a.id, datesOf(13));
    const stats = await app.inject({
      method: "GET",
      url: "/api/progression/stats",
      remoteAddress: "10.225.250.1",
      headers: { authorization: `Bearer ${a.token}` },
    });
    expect(stats.statusCode).toBe(200);
    const parsed = JSON.parse(stats.body) as {
      stats: { totalSessions: number; totalDaysTrained: number };
    };
    const body = bodyOf(await call(a.token));
    expect(body.sessions).toBe(parsed.stats.totalSessions);
    expect(body.sessions).toBe(parsed.stats.totalDaysTrained);
  });

  // ─── (9) aislamiento ──────────────────────────────────────────────────────

  it("(9) otro alumno del mismo gimnasio y otro gimnasio no alteran la respuesta", async () => {
    const a = await adult();
    const other = await adult();
    await seedSessions(a.id, datesOf(10));
    await seedSessions(other.id, datesOf(7));
    const [socio] = gym2.socios;
    await seedSessions(socio.id, datesOf(30), {
      branch: gym2.branchId,
      tenantId: TENANT_DOS,
    });

    const mine = bodyOf(await call(a.token));
    expect(mine.sessions).toBe(10);

    // El alumno del otro gimnasio ve lo suyo y nada del primero.
    const theirs = bodyOf(await call(socio.token));
    expect(theirs.eligible).toBe(true);
    expect(theirs.sessions).toBe(30);
    expect(bodyOf(await call(other.token)).sessions).toBe(7);
  });

  // ─── (10) sin token ───────────────────────────────────────────────────────

  it("(10) sin token da 401", async () => {
    expect((await call(null)).statusCode).toBe(401);
  });

  // ─── (11) Aura dada y recibida ────────────────────────────────────────────

  it("(11) el Aura dada y recibida salen como números y nunca con el nombre del compañero", async () => {
    const a = await adult();
    const mate = await adult("CompaneroSecreto");
    await seedSessions(a.id, datesOf(12));

    // Cinco días con registro (cuentan para llegar a la tarjeta 4).
    await app.db.insert(schema.checkInResponses).values(
      datesOf(5).map((date) =>
        tenantValues(SHARE_CTX, {
          userId: a.id,
          questionType: "energy" as const,
          value: "alta",
          date,
        }),
      ),
    );
    // Dos movimientos de Aura del año (fecha explícita: no dependen de «hoy»).
    await app.db.insert(schema.auraTransactions).values([
      tenantValues(SHARE_CTX, {
        userId: a.id,
        sourceType: "stretch" as const,
        amount: 5,
        referenceType: "year_test",
        referenceId: 1,
        createdAt: new Date("2026-05-05T15:00:00Z"),
      }),
      tenantValues(SHARE_CTX, {
        userId: a.id,
        sourceType: "extra_block" as const,
        amount: 7,
        referenceType: "year_test",
        referenceId: 2,
        createdAt: new Date("2026-05-06T15:00:00Z"),
      }),
    ]);
    // Aura dada (3) y recibida (4); un regalo anulado no cuenta.
    await app.db.insert(schema.auraGifts).values([
      tenantValues(SHARE_CTX, {
        giverUserId: a.id,
        receiverUserId: mate.id,
        giverKind: "alumno" as const,
        branchId,
        sessionDate: "2026-03-03",
        giverAttendanceId: 9001,
        receiverAttendanceId: 9002,
        reason: "tecnica" as const,
        amount: 3,
      }),
      tenantValues(SHARE_CTX, {
        giverUserId: mate.id,
        receiverUserId: a.id,
        giverKind: "alumno" as const,
        branchId,
        sessionDate: "2026-03-04",
        giverAttendanceId: 9003,
        receiverAttendanceId: 9004,
        reason: "energia" as const,
        amount: 4,
      }),
      tenantValues(SHARE_CTX, {
        giverUserId: mate.id,
        receiverUserId: a.id,
        giverKind: "alumno" as const,
        branchId,
        sessionDate: "2026-03-05",
        giverAttendanceId: 9005,
        receiverAttendanceId: 9006,
        reason: "ayudo" as const,
        amount: 50,
        status: "anulado" as const,
      }),
    ]);

    const res = await call(a.token);
    expect(res.statusCode).toBe(200);
    const body = bodyOf(res);
    const card = body.cards?.find((c) => c.n === 4);
    expect(card).toBeDefined();
    expect(card?.auraGiven).toBe(3);
    expect(card?.auraReceived).toBe(4);
    expect(card?.checkIns).toBe(5);
    expect(card?.activities).toBe(2);
    expect(card?.aura).toBe(12);
    expect(res.body).not.toContain("CompaneroSecreto");
  });

  // ─── (12) D-28: tarjeta 2 ─────────────────────────────────────────────────

  it("(12) la tarjeta 2 trae atHeroCount (el esquema no lo pierde) y earlyLate en null con hora extrema", async () => {
    const a = await adult();
    const dates = datesOf(12);
    await seedSessions(a.id, dates);
    const evening = await makeSchedule("20:00");
    await seedAttendance(a.id, evening, dates);
    const res = await call(a.token);
    expect(res.statusCode).toBe(200);
    const card = bodyOf(res).cards?.find((c) => c.n === 2);
    expect(card).toBeDefined();
    expect(card?.hour).toBe("20:00");
    expect(card?.band).toBeNull();
    expect(card?.atHeroCount).toBe(12);
    expect(card?.earlyLate).toBeNull();
    expect(Object.keys(card ?? {})).toContain("atHeroCount");
  });

  it("(12b) con una hora que no es extrema, earlyLate se conserva si pesa lo suficiente", async () => {
    const a = await adult();
    const dates = datesOf(12);
    await seedSessions(a.id, dates);
    const evening = await makeSchedule("18:00");
    const dawn = await makeSchedule("07:00");
    await seedAttendance(a.id, evening, dates.slice(0, 7));
    await seedAttendance(a.id, dawn, dates.slice(7));
    const card = bodyOf(await call(a.token)).cards?.find((c) => c.n === 2);
    expect(card?.hour).toBe("18:00");
    expect(card?.atHeroCount).toBe(7);
    expect(card?.earlyLate).toEqual({ kind: "early", count: 5 });
  });

  // ─── (13) claves ──────────────────────────────────────────────────────────

  it("(13) la respuesta trae exactamente las claves de los hechos", async () => {
    const a = await adult();
    await seedSessions(a.id, datesOf(12));
    const presentation = JSON.parse((await call(a.token)).body) as object;
    expect(Object.keys(presentation).sort()).toEqual([
      "cards",
      "eligible",
      "entry",
      "reachedFloor",
      "sessions",
      "tenure",
      "year",
    ]);

    const b = await adult();
    await seedSessions(b.id, datesOf(3));
    const welcome = JSON.parse((await call(b.token)).body) as object;
    expect(Object.keys(welcome).sort()).toEqual([
      "cards",
      "eligible",
      "entry",
      "reachedFloor",
      "sessions",
      "tenure",
      "year",
    ]);
  });
});
