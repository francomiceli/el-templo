// Fase 225, plan 03 — Aura de las piezas `year` (una por tarjeta) contra MySQL real.
//
// Casos:
//   (1)  Con 12 sesiones: shared en 20261 acredita 2 la primera vez y 0 la segunda.
//   (2)  Dos shared a la vez en la misma tarjeta: los dos 200 y un solo movimiento en el libro.
//   (3)  Cada tarjeta es su propia pieza: 20261, 20262, 20265 y 20266 suman 2 cada una (ocho entre las cuatro).
//   (4)  La entrada (20260) no suma Aura: shared da 0, no hay libro y /share/context no ofrece nada.
//   (5)  Una tarjeta que el alumno no tiene (20262 a 20266) da 400, sin fila y sin Aura.
//   (6)  Otro año (20271, 20251) y n mayor que 6 (20267, 20269) dan 400.
//   (7)  /share/context?kind=year&ref=20261 ofrece 2 antes de compartir y nada después; 20264 da 400.
//   (8)  Con el Aura apagada shared da 0, queda la marca y el libro vacío.
//   (9)  Un alumno con la bienvenida (menos de 10 sesiones) comparte la entrada pero no tiene tarjetas.
//   (10) Un menor recibe 403 y no deja ninguna fila.
//   (11) El monto no lo manda el cliente: un campo extra en el body no cambia el crédito.
//   (12) D-30: con población sembrada, compartir 20263 acredita 2 la primera vez y 0 la segunda;
//        (la población chica se prueba en 12b).
//   (12b) Con una población chica la tarjeta 3 no existe: 400, sin fila y sin Aura.
//   (13) D-34: un alumno con solo Aura ganada comparte 20265 y acredita 2.
//   (14) D-35: con las seis tarjetas, compartir las seis suma 12 y 20267 da 400.
//
// Todo con `tenantValues` / `tenantWhere`. Ningún id de `users` hardcodeado: los alumnos salen de
// `createTestMember`. Las fechas son de 2026 a propósito (el año del resumen es una constante del
// servidor) y no dependen de «hoy».
//
// COMO CORRERLO
// -------------
//   pnpm exec vitest run test/share/year-events.test.ts --hookTimeout=480000

import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterEach,
  afterAll,
} from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { cleanAllTestData, createTestApp, createTestMember } from "../helpers";
import { openShareAccess } from "../fixtures/share-access";
import * as schema from "../../src/db/schema";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import { weekDayToDate } from "../../src/modules/shared/week-dates";
import { resetTrainingDistributionCache } from "../../src/modules/share/year-percent";
import { yearRef } from "../../src/modules/share/year-summary-rules";
import {
  TENANT_TEMPLO,
  limpiarSegundoGimnasio,
  seedSecondTenant,
} from "../fixtures/second-tenant";
import { restoreTemploFlags, setModuleFlag } from "../fixtures/module-flags";
import {
  SHARE_CTX,
  clearDayModes,
  countSharePieces,
  makeAdultWithDob,
  makeMinor,
  planActivitySchedule,
  readShareLedger,
  readSharePiece,
  seedAttendanceDays,
  seedPlanAttendance,
  seedPlanSession,
  seedTrainingPopulation,
  trainingDates,
} from "./_helpers";

const BASE = "/api/members/share";
const FIRST_DAY = "2026-02-01";

interface EventBody {
  auraAwarded: number;
}

interface ContextBody {
  eligible: boolean;
  auraOffer: number | null;
}

describe("Compartir: Aura de las tarjetas del resumen del año (HTTP)", () => {
  let app: FastifyInstance;
  let branchId: number;
  let addrSeq = 0;
  let memberSeq = 0;
  let dayIdSeq = 0;
  let activitySeq = 0;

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
    // `day_modes` no está en `cleanAllTestData` y persiste entre archivos: sin filas, todo regular.
    await clearDayModes(app, SHARE_CTX);
    await seedSecondTenant(app);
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

  afterEach(async () => {
    await restoreTemploFlags(app);
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await clearDayModes(app, SHARE_CTX);
    await limpiarSegundoGimnasio(app);
    await restoreTemploFlags(app);
    await restoreShareAccess();
    await app.close();
  });

  // ─── ayudas ───────────────────────────────────────────────────────────────

  /** Un pedido con una IP propia (los topes por IP no se pisan entre casos). */
  function nextAddress(): string {
    addrSeq += 1;
    return `10.225.${Math.floor(addrSeq / 250)}.${(addrSeq % 250) + 1}`;
  }

  async function post(token: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: `${BASE}/events`,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
      payload,
    });
  }

  async function context(token: string, ref: number) {
    return app.inject({
      method: "GET",
      url: `${BASE}/context?kind=year&ref=${ref}`,
      remoteAddress: nextAddress(),
      headers: { authorization: `Bearer ${token}` },
    });
  }

  function awarded(res: { body: string }): number {
    return (JSON.parse(res.body) as EventBody).auraAwarded;
  }

  function offerOf(res: { body: string }): number | null {
    return (JSON.parse(res.body) as ContextBody).auraOffer;
  }

  async function adult(): Promise<{ id: number; token: string }> {
    memberSeq += 1;
    const member = await createTestMember(app, {
      branchId,
      firstName: "Anual",
      lastName: `Aura${memberSeq}`,
    });
    await makeAdultWithDob(app, member.id);
    return { id: member.id, token: member.token };
  }

  /** `count` fechas distintas de 2026, una cada dos días desde el 1 de febrero. */
  function datesOf(count: number): string[] {
    return Array.from({ length: count }, (_, i) => addDays(FIRST_DAY, i * 2));
  }

  async function seedSessions(userId: number, dates: string[]): Promise<void> {
    const at = new Date("2026-02-01T15:00:00Z");
    await app.db.insert(schema.completedSessions).values(
      dates.map((date) =>
        tenantValues(SHARE_CTX, {
          userId,
          branchId,
          dayId: `year-aura-${(dayIdSeq += 1)}`,
          sessionLevel: "sigma" as const,
          date,
          startedAt: at,
          completedAt: at,
          blocksCompleted: ["NUCLEUS"],
          goalPlanType: "presencial",
        }),
      ),
    );
  }

  /** Asistencias a un horario que arranca a las 18:00: da la tarjeta 2 (y la 5). */
  async function seedClassHour(userId: number, dates: string[]): Promise<void> {
    const [activity] = await app.db
      .insert(schema.activities)
      .values(
        tenantValues(SHARE_CTX, {
          name: `Actividad anual ${(activitySeq += 1)}`,
          description: "Aura del resumen del año",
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
          startTime: "18:00:00",
          endTime: "19:00:00",
        }),
      )
      .$returningId();
    await app.db.insert(schema.attendance).values(
      dates.map((sessionDate) =>
        tenantValues(SHARE_CTX, {
          memberId: userId,
          branchId,
          scheduleId: schedule.id,
          sessionDate,
        }),
      ),
    );
  }

  /** Aura ganada del año que NO es una «actividad con Aura» (alcanza para la tarjeta 5). */
  async function seedAuraEarned(
    userId: number,
    amount: number,
    referenceId: number,
  ): Promise<void> {
    await app.db.insert(schema.auraTransactions).values(
      tenantValues(SHARE_CTX, {
        userId,
        sourceType: "streak_bonus" as const,
        amount,
        referenceType: "year_test_aura",
        referenceId,
        createdAt: new Date("2026-05-05T15:00:00Z"),
      }),
    );
  }

  /** Alumno con 12 sesiones y 40 días de asistencia en una sede de 40 personas: tiene la tarjeta 3. */
  async function withPercent(): Promise<{ id: number; token: string }> {
    const a = await withTwelve();
    await seedAttendanceDays(app, SHARE_CTX, {
      userId: a.id,
      branchId,
      dates: trainingDates(40),
    });
    await seedTrainingPopulation(app, SHARE_CTX, {
      branchId,
      days: Array.from({ length: 39 }, (_, i) => i + 1),
    });
    return a;
  }

  /** Alumno con las seis tarjetas: 1 y 6 (sesiones), 2 (hora), 3 (porcentaje), 4 (plani), 5 (Aura). */
  async function withSixCards(): Promise<{ id: number; token: string }> {
    const a = await withPercent();
    await seedClassHour(a.id, datesOf(12).slice(0, 8));
    const general = await planActivitySchedule(app, SHARE_CTX, {
      branchId,
      name: "General",
      isSpecial: false,
      startTime: "18:00",
    });
    for (const dayName of ["lunes", "martes"]) {
      const date = weekDayToDate(40, dayName);
      if (date === null) throw new Error(`sin fecha para W40-${dayName}`);
      await seedPlanAttendance(app, SHARE_CTX, {
        userId: a.id,
        branchId,
        scheduleId: general,
        date,
        level: "alfa",
      });
      await seedPlanSession(app, SHARE_CTX, {
        dayId: `W40-${dayName}-alfa`,
        blocks: [
          {
            prescriptions: [
              { name: "PL.UP RACK", contraction: "EXC", reps: 30 },
              {
                name: "PLANK FLOOR",
                contraction: "ISO",
                seconds: 200,
                category: "CORE",
              },
            ],
          },
        ],
      });
    }
    await seedAuraEarned(a.id, 4, 14);
    return a;
  }

  /** Alumno con 12 sesiones: tiene la tarjeta 1 y no tiene las 2, 3, 4, 5 ni 6. */
  async function withTwelve(): Promise<{ id: number; token: string }> {
    const a = await adult();
    await seedSessions(a.id, datesOf(12));
    return a;
  }

  // ─── (1) primera vez y segunda ────────────────────────────────────────────

  it("(1) compartir la tarjeta 1 acredita 2 la primera vez y 0 la segunda", async () => {
    const a = await withTwelve();
    const ref = yearRef(1);

    const first = await post(a.token, { kind: "year", ref, event: "shared" });
    expect(first.statusCode).toBe(200);
    expect(awarded(first)).toBe(2);

    const second = await post(a.token, { kind: "year", ref, event: "shared" });
    expect(second.statusCode).toBe(200);
    expect(awarded(second)).toBe(0);

    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(2);
    expect((await readSharePiece(app, a.id, "year", ref))?.shareCount).toBe(2);
  });

  // ─── (2) dos pedidos a la vez ─────────────────────────────────────────────

  it("(2) dos shared a la vez dejan un solo movimiento de Aura", async () => {
    const a = await withTwelve();
    const ref = yearRef(1);
    const results = await Promise.all([
      post(a.token, { kind: "year", ref, event: "shared" }),
      post(a.token, { kind: "year", ref, event: "shared" }),
    ]);
    for (const res of results) expect(res.statusCode).toBe(200);
    expect(results.reduce((sum, res) => sum + awarded(res), 0)).toBe(2);
    expect(await readShareLedger(app, a.id)).toHaveLength(1);
    expect((await readSharePiece(app, a.id, "year", ref))?.shareCount).toBe(2);
  });

  // ─── (3) una pieza por tarjeta ────────────────────────────────────────────

  it("(3) cada tarjeta es su propia pieza y suma 2 por separado", async () => {
    const a = await adult();
    const dates = datesOf(12);
    await seedSessions(a.id, dates);
    await seedClassHour(a.id, dates.slice(0, 8));
    await seedAuraEarned(a.id, 4, 3);

    // 1 (sesiones), 2 (hora), 5 (Aura) y 6 (general: semanas, hora y Aura).
    const refs = [1, 2, 5, 6].map((n) => yearRef(n));
    for (const ref of refs) {
      const res = await post(a.token, { kind: "year", ref, event: "shared" });
      expect(res.statusCode, `ref ${ref}`).toBe(200);
      expect(awarded(res), `ref ${ref}`).toBe(2);
    }

    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toHaveLength(4);
    expect(ledger.reduce((sum, row) => sum + row.amount, 0)).toBe(8);
    expect(await countSharePieces(app, a.id)).toBe(4);
  });

  // ─── (4) la entrada no suma ───────────────────────────────────────────────

  it("(4) la entrada (20260) no suma Aura ni ofrece nada", async () => {
    const a = await withTwelve();
    const ref = yearRef(0);
    expect(ref).toBe(20260);

    const offer = await context(a.token, ref);
    expect(offer.statusCode).toBe(200);
    expect(offerOf(offer)).toBeNull();

    const res = await post(a.token, { kind: "year", ref, event: "shared" });
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
    // La marca de la pieza sí queda: la entrada se puede compartir, solo no paga.
    expect(
      (await readSharePiece(app, a.id, "year", ref))?.firstSharedAt,
    ).toBeInstanceOf(Date);
  });

  // ─── (5) tarjeta que el alumno no tiene ───────────────────────────────────

  it("(5) una tarjeta que el alumno no tiene da 400 sin fila y sin Aura", async () => {
    // Solo sesiones: sin hora (2), sin población (3), sin plani (4), sin Aura (5) y con un solo
    // dato extra (6).
    const a = await withTwelve();
    for (const n of [2, 3, 4, 5, 6]) {
      const res = await post(a.token, {
        kind: "year",
        ref: yearRef(n),
        event: "shared",
      });
      expect(res.statusCode, `tarjeta ${n}`).toBe(400);
    }
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (6) refs mal formados ────────────────────────────────────────────────

  it("(6) otro año o una n mayor que 6 dan 400", async () => {
    const a = await withTwelve();
    for (const ref of [20271, 20251, 20267, 20269, 2026, 1]) {
      const res = await post(a.token, { kind: "year", ref, event: "shared" });
      expect(res.statusCode, String(ref)).toBe(400);
    }
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (7) oferta en el contexto ────────────────────────────────────────────

  it("(7) el contexto ofrece 2 antes de compartir la tarjeta y nada después", async () => {
    const a = await withTwelve();
    const ref = yearRef(1);

    const before = await context(a.token, ref);
    expect(before.statusCode).toBe(200);
    expect(offerOf(before)).toBe(2);

    await post(a.token, { kind: "year", ref, event: "shared" });
    expect(offerOf(await context(a.token, ref))).toBeNull();

    // Una tarjeta que no tiene: el contexto también la rechaza.
    expect((await context(a.token, yearRef(4))).statusCode).toBe(400);
  });

  // ─── (8) Aura apagada ─────────────────────────────────────────────────────

  it("(8) con el Aura apagada shared da 0, deja la marca y no deja libro", async () => {
    const a = await withTwelve();
    const ref = yearRef(1);
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);

    expect(offerOf(await context(a.token, ref))).toBeNull();
    const res = await post(a.token, { kind: "year", ref, event: "shared" });
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(0);
    const row = await readSharePiece(app, a.id, "year", ref);
    expect(row?.firstSharedAt).toBeInstanceOf(Date);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (9) bienvenida ───────────────────────────────────────────────────────

  it("(9) con menos de 10 sesiones se comparte la entrada y ninguna tarjeta", async () => {
    const a = await adult();
    await seedSessions(a.id, datesOf(4));

    const entry = await post(a.token, {
      kind: "year",
      ref: yearRef(0),
      event: "shared",
    });
    expect(entry.statusCode).toBe(200);
    expect(awarded(entry)).toBe(0);

    const card = await post(a.token, {
      kind: "year",
      ref: yearRef(1),
      event: "shared",
    });
    expect(card.statusCode).toBe(400);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (10) menor ───────────────────────────────────────────────────────────

  it("(10) un menor recibe 403 y no deja ninguna fila", async () => {
    const a = await withTwelve();
    await makeMinor(app, a.id);
    const res = await post(a.token, {
      kind: "year",
      ref: yearRef(1),
      event: "shared",
    });
    expect(res.statusCode).toBe(403);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (11) el monto lo decide el servidor ──────────────────────────────────

  it("(11) un campo de monto en el body no cambia el crédito", async () => {
    const a = await withTwelve();
    const res = await post(a.token, {
      kind: "year",
      ref: yearRef(1),
      event: "shared",
      amount: 5000,
      auraAmount: 5000,
    });
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(2);
    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(2);
  });

  // ─── (12) D-30: porcentaje ────────────────────────────────────────────────

  it("(12) compartir la tarjeta 3 acredita 2 la primera vez y 0 la segunda; sin población no hay tarjeta", async () => {
    const a = await withPercent();
    const ref = yearRef(3);
    expect(ref).toBe(20263);

    const first = await post(a.token, { kind: "year", ref, event: "shared" });
    expect(first.statusCode).toBe(200);
    expect(awarded(first)).toBe(2);
    const second = await post(a.token, { kind: "year", ref, event: "shared" });
    expect(second.statusCode).toBe(200);
    expect(awarded(second)).toBe(0);
    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(2);
  });

  it("(12b) con una población chica la tarjeta 3 no existe: 400, sin fila y sin Aura", async () => {
    const a = await withTwelve();
    await seedAttendanceDays(app, SHARE_CTX, {
      userId: a.id,
      branchId,
      dates: trainingDates(10),
    });
    await seedTrainingPopulation(app, SHARE_CTX, {
      branchId,
      days: Array.from({ length: 9 }, (_, i) => i + 1),
    });
    const res = await post(a.token, {
      kind: "year",
      ref: yearRef(3),
      event: "shared",
    });
    expect(res.statusCode).toBe(400);
    expect(await countSharePieces(app, a.id)).toBe(0);
    expect(await readShareLedger(app, a.id)).toHaveLength(0);
  });

  // ─── (13) D-34: solo Aura ─────────────────────────────────────────────────

  it("(13) un alumno con solo Aura ganada comparte la tarjeta 5 y acredita 2", async () => {
    const a = await withTwelve();
    await seedAuraEarned(a.id, 4, 13);
    const ref = yearRef(5);
    expect(ref).toBe(20265);

    const res = await post(a.token, { kind: "year", ref, event: "shared" });
    expect(res.statusCode).toBe(200);
    expect(awarded(res)).toBe(2);
    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].amount).toBe(2);
    expect((await readSharePiece(app, a.id, "year", ref))?.shareCount).toBe(1);
  });

  // ─── (14) D-35: las seis tarjetas ─────────────────────────────────────────

  it("(14) con las seis tarjetas, compartirlas todas suma 12 y la séptima da 400", async () => {
    const a = await withSixCards();

    let total = 0;
    for (let n = 1; n <= 6; n += 1) {
      const res = await post(a.token, {
        kind: "year",
        ref: yearRef(n),
        event: "shared",
      });
      expect(res.statusCode, `tarjeta ${n}`).toBe(200);
      expect(awarded(res), `tarjeta ${n}`).toBe(2);
      total += awarded(res);
    }
    expect(total).toBe(12);

    const ledger = await readShareLedger(app, a.id);
    expect(ledger).toHaveLength(6);
    expect(ledger.reduce((sum, row) => sum + row.amount, 0)).toBe(12);
    expect(await countSharePieces(app, a.id)).toBe(6);

    const beyond = await post(a.token, {
      kind: "year",
      ref: 20267,
      event: "shared",
    });
    expect(beyond.statusCode).toBe(400);
    expect(await readShareLedger(app, a.id)).toHaveLength(6);
  });
});
