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
//   (13) Las claves de la respuesta: presentación y bienvenida, y ninguna tarjeta trae antigüedad.
//   (14) D-29: sin `tenure`, `startedMonth` ni `branches` en ninguna tarjeta (alumno de 3 años y dos sedes).
//   (15) D-34: tarjeta 5 con solo Aura ganada; sin Aura y con registros no hay tarjeta 5.
//   (16) D-30, una sede: tarjeta 3 con `branch` (3 %, nombre público de la sede) y `all` null.
//   (17) D-30, dos sedes: `branch` 3 % y `all` 20 %.
//   (18) D-30, población chica y aislamiento: 9 personas + otro gimnasio con 40 → sin tarjeta 3.
//   (19) D-31/32/33: ejercicios de punta a punta (General sí, especiales no, mobility no, cooperativo a la mitad).
//   (20) Cruce del nivel y del día: kairos→alfa, sábado ROM→delta, fechas antes del 23-02 afuera.
//   (21) Una sola familia: sin tarjeta 4.
//   (22) Bloques ALT y Deuteros: cuenta lo que el alumno hace, no todo lo que hay en la plani.
//   (23) Cada tarjeta trae `shared`: false antes de compartir, true solo en la compartida y solo
//        para quien la compartió (entrada «Tu 2026» de Mi Templo).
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
import { openShareAccess, setShareAccessRows } from "../fixtures/share-access";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { weekDayToDate } from "../../src/modules/shared/week-dates";
import { resetTrainingDistributionCache } from "../../src/modules/share/year-percent";
import {
  TENANT_DOS,
  limpiarSegundoGimnasio,
  seedSecondTenant,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  SHARE_CTX,
  clearDayModes,
  clearDob,
  makeAdultWithDob,
  makeMinor,
  planActivitySchedule,
  seedAttendanceDays,
  seedPlanAttendance,
  seedPlanSession,
  seedTrainingPopulation,
  setDayModes,
  trainingDates,
  type PlanBlockSeed,
  type SessionLevel,
} from "./_helpers";

const URL_YEAR = "/api/members/share/year";
const FIRST_DAY = "2026-02-01";
/** Claves de tarjeta que D-29 sacó. */
const FORBIDDEN_CARD_KEYS = ["tenure", "startedMonth", "branches"];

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
  branch?: { percent: number; name: string } | null;
  all?: number | null;
  lines?: Array<{ family: string; unit: string; atLeast: number }>;
  shared?: boolean;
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

  let restoreShareAccess: () => Promise<void>;

  beforeAll(async () => {
    app = await createTestApp();
    // Fase 227: el grupo de prueba está cerrado por defecto
    restoreShareAccess = await openShareAccess(app);
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    // La distribución del gimnasio vive en una caché del proceso (10 minutos).
    resetTrainingDistributionCache();
    gym2 = await seedSecondTenant(app);
    // Fase 227: el grupo de prueba está cerrado por defecto
    await setShareAccessRows(app, { tenantId: TENANT_DOS }, { open: "1" });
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
    // `day_modes` no está en `cleanAllTestData`: se deja en el estado neutro (sin filas).
    await clearDayModes(app, SHARE_CTX);
    await limpiarSegundoGimnasio(app);
    await restoreShareAccess();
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

    // Cinco días con registro (los lee la tarjeta 5, «Más que entrenar»).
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
    const card = body.cards?.find((c) => c.n === 5);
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

    // D-29: ninguna tarjeta trae antigüedad ni sedes (la antigüedad solo vive en la bienvenida).
    for (const card of bodyOf(await call(a.token)).cards ?? []) {
      for (const key of FORBIDDEN_CARD_KEYS) {
        expect(Object.keys(card), `tarjeta ${card.n}`).not.toContain(key);
      }
    }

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

  // ─── ayudas de los casos 14 a 22 ──────────────────────────────────────────

  /** Otra sede activa y física del gimnasio 1 (distinta de `branchId`). */
  async function otherBranchId(): Promise<number> {
    const rows = await app.db
      .select({ id: schema.branches.id })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, SHARE_CTX),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        ),
      );
    const other = rows.find((row) => row.id !== branchId);
    expect(
      other,
      "el gimnasio 1 necesita una segunda sede activa",
    ).toBeDefined();
    return other?.id ?? branchId;
  }

  /** `COALESCE(public_name, name)`: el nombre que muestra la tarjeta. */
  async function branchLabel(id: number): Promise<string> {
    const [row] = await app.db
      .select({
        name: schema.branches.name,
        publicName: schema.branches.publicName,
      })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, SHARE_CTX),
          eq(schema.branches.id, id),
        ),
      )
      .limit(1);
    return row.publicName ?? row.name;
  }

  async function seedAuraEarned(
    userId: number,
    amount: number,
    referenceId: number,
  ): Promise<void> {
    // `streak_bonus` suma Aura ganada pero NO es una «actividad con Aura» (D-07).
    await app.db.insert(schema.auraTransactions).values(
      tenantValues(SHARE_CTX, {
        userId,
        sourceType: "streak_bonus" as const,
        amount,
        referenceType: "year_test",
        referenceId,
        createdAt: new Date("2026-05-05T15:00:00Z"),
      }),
    );
  }

  /** Alumno con 12 sesiones y `days` días de asistencia en `branch` (el piso y la asistencia). */
  async function runner(
    days: number,
    branch: number = branchId,
  ): Promise<{ id: number; token: string }> {
    const a = await adult();
    await seedSessions(a.id, datesOf(12));
    await seedAttendanceDays(app, SHARE_CTX, {
      userId: a.id,
      branchId: branch,
      dates: trainingDates(days),
    });
    return a;
  }

  function cardOf(body: YearBody, n: number): YearCardBody | undefined {
    return body.cards?.find((c) => c.n === n);
  }

  // ─── (14) D-29: sin antigüedad ────────────────────────────────────────────

  it("(14) ninguna tarjeta trae antigüedad ni sedes, aunque el alumno tenga 3 años y dos sedes", async () => {
    const a = await adult();
    const other = await otherBranchId();
    const dates = datesOf(12);
    await seedSessions(a.id, dates.slice(0, 6));
    await seedSessions(a.id, dates.slice(6), { branch: other });
    const evening = await makeSchedule("18:00");
    await seedAttendance(a.id, evening, dates.slice(0, 8));
    await app.db
      .update(schema.users)
      .set({ createdAt: new Date("2023-06-15T12:00:00Z") })
      .where(
        and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, a.id)),
      );

    const body = bodyOf(await call(a.token));
    expect(body.entry).toBe("presentation");
    const general = cardOf(body, 6);
    expect(general, "la 6 existe con semanas y hora").toBeDefined();
    for (const card of body.cards ?? []) {
      for (const key of FORBIDDEN_CARD_KEYS) {
        expect(Object.keys(card), `tarjeta ${card.n}`).not.toContain(key);
      }
    }
  });

  // ─── (15) D-34: Más que entrenar con solo Aura ────────────────────────────

  it("(15) la tarjeta 5 sale con solo Aura ganada y no sale sin Aura aunque haya registros", async () => {
    const onlyAura = await adult();
    await seedSessions(onlyAura.id, datesOf(12));
    await seedAuraEarned(onlyAura.id, 4, 15);
    const card = cardOf(bodyOf(await call(onlyAura.token)), 5);
    expect(card).toBeDefined();
    expect(card?.aura).toBe(4);
    // Los otros datos se omiten o van en null: nunca un 0.
    expect(card?.activities ?? null).toBeNull();
    expect(card?.checkIns ?? null).toBeNull();
    expect(card?.auraGiven ?? null).toBeNull();
    expect(card?.auraReceived ?? null).toBeNull();

    const onlyCheckIns = await adult();
    await seedSessions(onlyCheckIns.id, datesOf(12));
    await app.db.insert(schema.checkInResponses).values(
      datesOf(6).map((date) =>
        tenantValues(SHARE_CTX, {
          userId: onlyCheckIns.id,
          questionType: "energy" as const,
          value: "alta",
          date,
        }),
      ),
    );
    expect(cardOf(bodyOf(await call(onlyCheckIns.token)), 5)).toBeUndefined();
  });

  // ─── (16) D-30: una sola sede ─────────────────────────────────────────────

  it("(16) con una sola sede la tarjeta 3 trae `branch` (3 %, nombre de la sede) y `all` en null", async () => {
    const a = await runner(40);
    await seedTrainingPopulation(app, SHARE_CTX, {
      branchId,
      days: Array.from({ length: 39 }, (_, i) => i + 1),
    });
    const card = cardOf(bodyOf(await call(a.token)), 3);
    expect(card, "40 personas en la sede").toBeDefined();
    // 1 de 40 = 2,5 %: el escalón es 3.
    expect(card?.branch).toEqual({
      percent: 3,
      name: await branchLabel(branchId),
    });
    expect(card?.all ?? null).toBeNull();
    expect(card?.ref).toBe(20263);
  });

  // ─── (17) D-30: dos sedes ─────────────────────────────────────────────────

  it("(17) con dos sedes la tarjeta 3 trae `branch` (3 %) y `all` (20 %)", async () => {
    const other = await otherBranchId();
    // Sede principal del alumno: A (35 días). A tiene 34 personas más con 1..34 días.
    const a = await runner(35);
    await seedTrainingPopulation(app, SHARE_CTX, {
      branchId,
      days: Array.from({ length: 34 }, (_, i) => i + 1),
    });
    // Sede B: 35 personas con 11..45 días.
    await seedTrainingPopulation(app, SHARE_CTX, {
      branchId: other,
      days: Array.from({ length: 35 }, (_, i) => i + 11),
    });
    const card = cardOf(bodyOf(await call(a.token)), 3);
    expect(card).toBeDefined();
    // En A: 1 de 35 (2,9 %) → 3. En total: 12 de 70 (17,1 %) → 20.
    expect(card?.branch).toEqual({
      percent: 3,
      name: await branchLabel(branchId),
    });
    expect(card?.all).toBe(20);
  });

  // ─── (18) D-30: población chica y otro gimnasio ───────────────────────────

  it("(18) con una población chica no hay tarjeta 3 y las personas de otro gimnasio no la completan", async () => {
    const a = await runner(10);
    await seedTrainingPopulation(app, SHARE_CTX, {
      branchId,
      days: Array.from({ length: 9 }, (_, i) => i + 1),
    });
    // Si el porcentaje mezclara gimnasios, estas 40 harían una población de 50 y habría tarjeta.
    await seedTrainingPopulation(
      app,
      { tenantId: TENANT_DOS },
      {
        branchId: gym2.branchId,
        days: Array.from({ length: 40 }, (_, i) => (i % 10) + 1),
      },
    );
    const body = bodyOf(await call(a.token));
    expect(body.entry).toBe("presentation");
    expect(cardOf(body, 1)).toBeDefined();
    expect(cardOf(body, 3)).toBeUndefined();
  });

  // ─── ejercicios (19 a 22) ─────────────────────────────────────────────────

  describe("ejercicios del año (cruce con la plani)", () => {
    beforeEach(async () => {
      // `day_modes` persiste entre archivos: cada caso arranca sin filas (todos los días regulares).
      await clearDayModes(app, SHARE_CTX);
    });

    function dateOf(week: number, dayName: string): string {
      const date = weekDayToDate(week, dayName);
      if (date === null) throw new Error(`sin fecha para W${week}-${dayName}`);
      return date;
    }

    /** Dominadas y plancha de una sesión (sin acentos en el `dayId`). */
    function pullAndPlank(
      pullReps: number,
      plankSeconds: number,
    ): PlanBlockSeed {
      return {
        prescriptions: [
          { name: "PL.UP RACK", contraction: "EXC", reps: pullReps },
          {
            name: "PLANK FLOOR",
            contraction: "ISO",
            seconds: plankSeconds,
            category: "CORE",
          },
        ],
      };
    }

    async function student(): Promise<{ id: number; token: string }> {
      const a = await adult();
      // Piso de la tarjeta 1: >= 10 fechas en `completed_sessions`.
      await seedSessions(a.id, datesOf(10));
      return a;
    }

    async function attend(
      userId: number,
      scheduleId: number,
      date: string,
      level: SessionLevel,
    ): Promise<void> {
      await seedPlanAttendance(app, SHARE_CTX, {
        userId,
        branchId,
        scheduleId,
        date,
        level,
      });
    }

    const general = (): Promise<number> =>
      planActivitySchedule(app, SHARE_CTX, {
        branchId,
        name: "General",
        isSpecial: false,
        startTime: "19:00",
      });

    it("(19) General cuenta; verticales, mobility y la mitad del cooperativo se aplican de punta a punta", async () => {
      const a = await student();
      const generalId = await general();
      const specialId = await planActivitySchedule(app, SHARE_CTX, {
        branchId,
        name: "Verticales",
        isSpecial: true,
        startTime: "19:00",
      });
      await attend(a.id, generalId, dateOf(40, "lunes"), "alfa");
      await attend(a.id, generalId, dateOf(40, "martes"), "alfa");
      await attend(a.id, specialId, dateOf(40, "miercoles"), "alfa");

      const dayBlocks: PlanBlockSeed[] = [
        {
          prescriptions: [
            { name: "PL.UP RACK", contraction: "EXC", reps: 30 },
            {
              name: "PLANK FLOOR",
              contraction: "ISO",
              seconds: 200,
              category: "CORE",
            },
            { name: "PULL OVER STRICT", contraction: "CON", reps: 500 },
            {
              name: "PL.UP RACK",
              contraction: "EXC",
              reps: 500,
              exerciseType: "mobility",
            },
          ],
        },
        {
          formatName: "Circuito cooperativo",
          prescriptions: [
            {
              name: "SISSY SQ",
              contraction: "EXC",
              reps: 100,
              route: "PS",
              category: "PUSH SQ",
            },
          ],
        },
      ];
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W40-lunes-alfa",
        blocks: dayBlocks,
      });
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W40-martes-alfa",
        blocks: dayBlocks,
      });
      // La asistencia a la clase especial no entra: si entrara, las dominadas serían 1060 → 1000.
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W40-miercoles-alfa",
        blocks: [
          {
            prescriptions: [
              { name: "PL.UP RACK", contraction: "EXC", reps: 1000 },
            ],
          },
        ],
      });

      const card = cardOf(bodyOf(await call(a.token)), 4);
      expect(card).toBeDefined();
      expect(card?.ref).toBe(20264);
      // 2 × 30 = 60 → 50. Plancha 2 × 200 s = 6,7 min → 5. Sentadillas: cooperativo a la mitad, 2 × 50 = 100.
      expect(card?.lines).toEqual([
        { family: "pullUps", unit: "reps", atLeast: 50 },
        { family: "plank", unit: "minutes", atLeast: 5 },
        { family: "squats", unit: "reps", atLeast: 100 },
      ]);
    });

    it("(20) el nivel kairos cae a alfa, el sábado ROM a delta y una fecha anterior al 23-02 no cuenta", async () => {
      const generalId = await general();
      const expected = [
        { family: "pullUps", unit: "reps", atLeast: 50 },
        { family: "plank", unit: "minutes", atLeast: 5 },
      ];
      const load = pullAndPlank(60, 360);

      // kairos: solo está cargada la sesión alfa del lunes.
      const kairos = await student();
      await attend(kairos.id, generalId, dateOf(41, "lunes"), "kairos");
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W41-lunes-alfa",
        blocks: [load],
      });

      // sigma en un sábado ROM: lee la sesión delta (la sigma de ese sábado no está cargada).
      const sigma = await student();
      await setDayModes(app, SHARE_CTX, [{ dayOfWeek: 6, sessionMode: "rom" }]);
      await attend(sigma.id, generalId, dateOf(41, "sabado"), "sigma");
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W41-sabado-delta",
        blocks: [load],
      });

      // alfa: asiste el 2026-02-17 (martes de la «semana 0», antes del ancla) y un miércoles válido.
      const alfa = await student();
      await attend(alfa.id, generalId, "2026-02-17", "alfa");
      await attend(alfa.id, generalId, dateOf(41, "miercoles"), "alfa");
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W1-martes-alfa",
        blocks: [pullAndPlank(1000, 3600)],
      });
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W41-miercoles-alfa",
        blocks: [load],
      });

      for (const who of [kairos, sigma, alfa]) {
        const card = cardOf(bodyOf(await call(who.token)), 4);
        expect(card?.lines).toEqual(expected);
      }
    });

    it("(21) con una sola familia no hay tarjeta 4", async () => {
      const a = await student();
      await attend(a.id, await general(), dateOf(41, "lunes"), "alfa");
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W41-lunes-alfa",
        blocks: [
          {
            prescriptions: [
              { name: "PL.UP RACK", contraction: "EXC", reps: 60 },
            ],
          },
        ],
      });
      const body = bodyOf(await call(a.token));
      expect(body.entry).toBe("presentation");
      expect(cardOf(body, 4)).toBeUndefined();
    });

    it("(22) suma lo que el alumno hace: el bloque alternativo afuera y un solo Deuteros", async () => {
      const a = await student();
      const generalId = await general();
      await attend(a.id, generalId, dateOf(41, "martes"), "alfa");
      await attend(a.id, generalId, dateOf(41, "jueves"), "alfa");
      // Combos: el bloque ALT es la otra opción de ese día, no se hace además del principal.
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W41-martes-alfa",
        blocks: [
          { role: "COMBOS_II", ...pullAndPlank(50, 300) },
          { role: "COMBOS_II_ALT", ...pullAndPlank(50, 300) },
        ],
      });
      // Deuteros: el alumno hace uno de los dos y cuenta ENTERO el que más suma (2026-12-18).
      await seedPlanSession(app, SHARE_CTX, {
        dayId: "W41-jueves-alfa",
        blocks: [
          { role: "DEUTEROS_1", ...pullAndPlank(100, 600) },
          { role: "DEUTEROS_2", ...pullAndPlank(50, 300) },
        ],
      });
      const card = cardOf(bodyOf(await call(a.token)), 4);
      // Dominadas 50 + 100 = 150 (con el ALT serían 200, con los dos Deuteros 200).
      // Plancha 300 + 600 = 900 s = 15 min (con el ALT 20, con los dos Deuteros 20).
      expect(card?.lines).toEqual([
        { family: "pullUps", unit: "reps", atLeast: 150 },
        { family: "plank", unit: "minutes", atLeast: 15 },
      ]);
    });
  });

  // ─── (23) tarjetas ya compartidas ─────────────────────────────────────────

  it("(23) `shared` es true solo en la tarjeta compartida y solo para quien la compartió", async () => {
    const a = await adult();
    const b = await adult();
    await seedSessions(a.id, datesOf(12));
    await seedSessions(b.id, datesOf(12));

    const before = bodyOf(await call(a.token)).cards ?? [];
    expect(before.length).toBeGreaterThan(0);
    expect(before.every((card) => card.shared === false)).toBe(true);

    addrSeq += 1;
    const shared = await app.inject({
      method: "POST",
      url: "/api/members/share/events",
      remoteAddress: `10.226.0.${(addrSeq % 250) + 1}`,
      headers: { authorization: `Bearer ${a.token}` },
      payload: { kind: "year", ref: 20261, event: "shared" },
    });
    expect(shared.statusCode).toBe(200);

    const after = bodyOf(await call(a.token)).cards ?? [];
    expect(after.find((card) => card.ref === 20261)?.shared).toBe(true);
    expect(
      after
        .filter((card) => card.ref !== 20261)
        .every((card) => card.shared === false),
    ).toBe(true);

    // Lo que compartió otro alumno no marca las mías.
    const other = bodyOf(await call(b.token)).cards ?? [];
    expect(other.length).toBeGreaterThan(0);
    expect(other.every((card) => card.shared === false)).toBe(true);
  });
});
