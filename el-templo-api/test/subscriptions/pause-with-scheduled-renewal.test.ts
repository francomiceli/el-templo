/**
 * Pausa / compensar días con una renovación programada (2026-12).
 *
 * Pedido de gestión: poder pausar o compensar días SIN eliminar la renovación
 * programada; la renovación se corre sola al nuevo vencimiento de la vigente.
 *
 * Invariantes (P = vigente, S = renovación programada del mismo grupo):
 *  - I1: S nunca empieza antes de que termine P y conserva su duración
 *    (corrimiento rígido, misma transacción que el endDate de P).
 *  - I2: compensar días con S está permitido y lo informa en la respuesta.
 *  - I3: con P pausada, S NO se activa; al reanudar (manual o por el job) se
 *    corre y se regeneran los turnos fijos de ambas.
 *  - I4: turnos fijos coherentes (por socio + horario + fecha; `bookings` no
 *    tiene subscription_id), sin duplicados ni posteriores al fin de S.
 *  - I5: no se toca plata.
 *
 * Fechas SIEMPRE relativas a hoy en UTC (`todayStr`/`dateOffsetStr`), igual
 * que el job de activación.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, gte, inArray } from "drizzle-orm";
import { createTestApp, getAuthToken, cleanAllTestData } from "../helpers";
import * as schema from "../../src/db/schema";
import { activities } from "../../src/db/schema/activities";
import { schedules } from "../../src/db/schema/schedules";
import { bookings } from "../../src/db/schema/bookings";
import { SubscriptionService } from "../../src/modules/subscriptions/service";
import { EnrollmentService } from "../../src/modules/programs/enrollment-service";
import { addDays } from "../../src/modules/shared/date-utils";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import {
  SUBSCRIPTIONS_URL,
  createPlan,
  createMember,
  assignPlan,
  dateOffsetStr,
} from "./_helpers";

const TEMPLO_CTX = { tenantId: TENANT_TEMPLO };

describe("Pausa y compensar días con renovación programada", () => {
  let app: FastifyInstance;
  let adminToken: string;
  let svc: SubscriptionService;

  beforeAll(async () => {
    app = await createTestApp();
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
    svc = new SubscriptionService(
      app.db,
      app.log,
      undefined,
      new EnrollmentService(app.db, app.log),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  async function createSlot(): Promise<number> {
    await app.db
      .insert(activities)
      .values({ name: "Calistenia PausaRenov", isActive: true });
    const actRows = await app.db.select({ id: activities.id }).from(activities);
    const activityId = actRows[actRows.length - 1].id;
    // Lunes 08:00 en la sede seed (id 1), como compensate-days.test.ts.
    const res = await app.db.insert(schedules).values({
      tenantId: TENANT_TEMPLO,
      branchId: 1,
      activityId,
      dayOfWeek: 1,
      startTime: "08:00",
      endTime: "09:00",
      isActive: true,
    });
    return Number(res[0].insertId);
  }

  /**
   * P: arrancó hace 20 días, 30 de duración → vence hoy+10. S: renovación
   * programada (POST renew) que arranca el día que vence P. Con `withSlot`,
   * ambas con un turno fijo semanal (lunes).
   */
  async function setupPair(withSlot = false) {
    const scheduleId = withSlot ? await createSlot() : null;
    const plan = await createPlan(
      app,
      adminToken,
      withSlot
        ? {
            name: "Fixed PausaRenov 1x",
            durationDays: 30,
            bookingMode: "fixed",
            classesPerWeek: 1,
          }
        : { name: "PausaRenov Plan", durationDays: 30 },
    );
    const member = await createMember(app);
    const assign = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
      startDate: dateOffsetStr(-20),
      ...(scheduleId ? { scheduleIds: [scheduleId] } : {}),
    });
    expect(assign.statusCode).toBe(201);
    const renew = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${member.id}/subscription/renew`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { paymentMethod: "cash" },
    });
    expect(renew.statusCode).toBe(201);
    return {
      memberId: member.id,
      scheduleId,
      pId: assign.body.id as number,
      sId: JSON.parse(renew.body).id as number,
    };
  }

  async function getSub(id: number) {
    const [row] = await app.db
      .select({
        status: schema.subscriptions.status,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
        pricePaid: schema.subscriptions.pricePaid,
        pausedAt: schema.subscriptions.pausedAt,
      })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, id),
        ),
      );
    return row;
  }

  function duration(s: { startDate: string; endDate: string | null }): number {
    return (
      (new Date(`${s.endDate}T00:00:00Z`).getTime() -
        new Date(`${s.startDate}T00:00:00Z`).getTime()) /
      86_400_000
    );
  }

  async function compensate(subId: number, payload: Record<string, unknown>) {
    const res = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/subscriptions/${subId}/compensate-days`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload,
    });
    return { statusCode: res.statusCode, body: JSON.parse(res.body) };
  }

  async function pause(memberId: number, pauseEndDate?: string) {
    const res = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/pause`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: pauseEndDate ? { pauseEndDate } : {},
    });
    expect(res.statusCode).toBe(200);
  }

  async function resume(memberId: number) {
    return app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/resume`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
  }

  /** Pausa "vieja": pausedAt hace `days` días + medio (el ceil da `days + 1`). */
  async function backdatePause(
    pId: number,
    daysPaused: number,
    pauseEndDate: string | null,
  ) {
    await app.db
      .update(schema.subscriptions)
      .set({
        pausedAt: new Date(Date.now() - (daysPaused - 0.5) * 86_400_000),
        pauseEndDate,
      })
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, pId),
        ),
      );
  }

  async function moneySnapshot(memberId: number, sId: number) {
    const tx = await app.db
      .select()
      .from(schema.financialTransactions)
      .where(
        and(
          tenantWhere(schema.financialTransactions, TEMPLO_CTX),
          eq(schema.financialTransactions.memberId, memberId),
        ),
      );
    const bal = await app.db
      .select()
      .from(schema.balances)
      .where(
        and(
          tenantWhere(schema.balances, TEMPLO_CTX),
          eq(schema.balances.memberId, memberId),
        ),
      );
    return JSON.stringify({
      tx,
      bal,
      pricePaid: (await getSub(sId)).pricePaid,
    });
  }

  /** Fechas (desde hoy) con reserva viva del socio, con su cuenta. */
  async function liveBookingCounts(
    memberId: number,
  ): Promise<Map<string, number>> {
    const rows = await app.db
      .select({ date: bookings.bookingDate })
      .from(bookings)
      .where(
        and(
          tenantWhere(bookings, TEMPLO_CTX),
          eq(bookings.memberId, memberId),
          inArray(bookings.status, ["reservado", "lista_espera"]),
          // Solo de hoy en adelante: las pasadas son historial.
          gte(bookings.bookingDate, dateOffsetStr(0)),
        ),
      );
    const out = new Map<string, number>();
    for (const r of rows) out.set(r.date, (out.get(r.date) ?? 0) + 1);
    return out;
  }

  /** Lunes en [from, to] que no son feriado (los salta populateBookings). */
  async function expectedMondays(from: string, to: string): Promise<string[]> {
    const hols = await app.db
      .select({ date: schema.holidays.date })
      .from(schema.holidays)
      .where(tenantWhere(schema.holidays, TEMPLO_CTX));
    const holSet = new Set(hols.map((h) => h.date));
    const out: string[] = [];
    for (let d = from; d <= to; d = addDays(d, 1)) {
      if (new Date(`${d}T00:00:00Z`).getUTCDay() === 1 && !holSet.has(d)) {
        out.push(d);
      }
    }
    return out;
  }

  async function expectCoverage(memberId: number, sEnd: string) {
    const counts = await liveBookingCounts(memberId);
    const today = dateOffsetStr(0);
    const expected = await expectedMondays(today, sEnd);
    for (const d of expected) expect(counts.get(d), `falta ${d}`).toBe(1);
    // sin duplicados y nada posterior al fin de S
    for (const [d, n] of counts) {
      expect(n, `duplicado ${d}`).toBe(1);
      if (d >= today) expect(d <= sEnd, `de más ${d}`).toBe(true);
    }
  }

  it("1) compensar 7 días con S encadenada: P +7, S corrida +7 con la misma duración, respuesta y audit", async () => {
    const { pId, sId } = await setupPair();
    const sBefore = await getSub(sId);
    expect(sBefore.startDate).toBe(dateOffsetStr(10));

    const { statusCode, body } = await compensate(pId, {
      fromDate: dateOffsetStr(-14),
      toDate: dateOffsetStr(-8),
      reason: "Viaje",
    });

    expect(statusCode).toBe(200);
    expect(body.endDate).toBe(dateOffsetStr(17));
    expect(body.scheduledRenewalShifts).toEqual([
      {
        subscriptionId: sId,
        prevStartDate: sBefore.startDate,
        prevEndDate: sBefore.endDate,
        newStartDate: dateOffsetStr(17),
        newEndDate: addDays(sBefore.endDate as string, 7),
        shiftedDays: 7,
      },
    ]);
    const sAfter = await getSub(sId);
    expect(sAfter.status).toBe("scheduled");
    expect(sAfter.startDate).toBe(dateOffsetStr(17));
    expect(duration(sAfter)).toBe(duration(sBefore));

    const [audit] = await app.db
      .select()
      .from(schema.auditLog)
      .where(
        and(
          tenantWhere(schema.auditLog, TEMPLO_CTX),
          eq(schema.auditLog.action, "days_compensated"),
          eq(schema.auditLog.targetId, pId),
        ),
      );
    const payload = audit.payloadJson as {
      renewalShifts: Array<{ subscriptionId: number; shiftedDays: number }>;
    };
    expect(payload.renewalShifts).toHaveLength(1);
    expect(payload.renewalShifts[0].subscriptionId).toBe(sId);
    expect(payload.renewalShifts[0].shiftedDays).toBe(7);
  });

  it("2) con hueco mayor a los días no se mueve; con hueco menor se mueve solo lo necesario", async () => {
    const { pId, sId } = await setupPair();
    // Hueco de 10 días entre P (vence +10) y S (arranca +20).
    const gapStart = dateOffsetStr(20);
    const sOrig = await getSub(sId);
    const gapEnd = addDays(sOrig.endDate as string, 10);
    await app.db
      .update(schema.subscriptions)
      .set({ startDate: gapStart, endDate: gapEnd })
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, sId),
        ),
      );

    // +7 días: P vence +17 < +20 → S no se mueve y la respuesta no trae corrimiento.
    const small = await compensate(pId, {
      fromDate: dateOffsetStr(-14),
      toDate: dateOffsetStr(-8),
      reason: "Hueco grande",
    });
    expect(small.statusCode).toBe(200);
    expect(small.body.scheduledRenewalShifts).toBeUndefined();
    expect((await getSub(sId)).startDate).toBe(gapStart);

    // +5 días más: P vence +22 > +20 → S corre solo 2 días (lo necesario).
    const big = await compensate(pId, {
      fromDate: dateOffsetStr(-6),
      toDate: dateOffsetStr(-2),
      reason: "Hueco chico",
    });
    expect(big.statusCode).toBe(200);
    expect(big.body.endDate).toBe(dateOffsetStr(22));
    const sAfter = await getSub(sId);
    expect(sAfter.startDate).toBe(dateOffsetStr(22));
    expect(sAfter.endDate).toBe(addDays(gapEnd, 2));
    expect(big.body.scheduledRenewalShifts[0].shiftedDays).toBe(2);
  });

  it("3) compensar con S no toca plata: transacciones, saldos y precio de S idénticos", async () => {
    const { memberId, pId, sId } = await setupPair();
    const before = await moneySnapshot(memberId, sId);

    const { statusCode } = await compensate(pId, {
      fromDate: dateOffsetStr(-14),
      toDate: dateOffsetStr(-8),
      reason: "Viaje",
    });

    expect(statusCode).toBe(200);
    expect(await moneySnapshot(memberId, sId)).toBe(before);
  });

  it("4) turnos fijos tras compensar: cobertura hasta el nuevo fin de S, sin duplicados ni de más", async () => {
    const { memberId, pId, sId } = await setupPair(true);

    const { statusCode } = await compensate(pId, {
      fromDate: dateOffsetStr(-14),
      toDate: dateOffsetStr(-8),
      reason: "Lesión",
    });

    expect(statusCode).toBe(200);
    const s = await getSub(sId);
    await expectCoverage(memberId, s.endDate as string);
  });

  it("5) P pausada y llega el inicio original de S: el job no activa S (una sola viva del grupo)", async () => {
    const { memberId, pId, sId } = await setupPair();
    await pause(memberId, dateOffsetStr(30));
    // Llega el inicio original de S.
    await app.db
      .update(schema.subscriptions)
      .set({ startDate: dateOffsetStr(0) })
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, sId),
        ),
      );

    await svc.autoResumeDuePauses(TEMPLO_CTX);
    await svc.activateDueScheduledSubs(TEMPLO_CTX);

    expect((await getSub(sId)).status).toBe("scheduled");
    expect((await getSub(pId)).status).toBe("paused");
    const vivas = await svc.getMemberSubscriptions(TEMPLO_CTX, memberId);
    expect(vivas.filter((s) => s.status !== "scheduled")).toHaveLength(1);
  });

  it("6) reanudar manual: P extendida, S corrida por I1 y turnos de P y de S regenerados", async () => {
    const { memberId, pId, sId } = await setupPair(true);
    const sBefore = await getSub(sId);
    await pause(memberId);
    // Pausa abierta: durante ella no quedan reservas futuras.
    expect((await liveBookingCounts(memberId)).size).toBe(0);
    await backdatePause(pId, 7, null);

    const res = await resume(memberId);
    expect(res.statusCode).toBe(200);

    const p = await getSub(pId);
    expect(p.status).toBe("active");
    expect(p.endDate).toBe(dateOffsetStr(17));
    const s = await getSub(sId);
    expect(s.status).toBe("scheduled");
    expect(s.startDate).toBe(p.endDate);
    expect(duration(s)).toBe(duration(sBefore));
    await expectCoverage(memberId, s.endDate as string);
  });

  it("7) auto-resume por el job: mismo resultado y nunca dos active del grupo en la misma corrida", async () => {
    const { memberId, pId, sId } = await setupPair(true);
    const sBefore = await getSub(sId);
    await pause(memberId, dateOffsetStr(30));
    await backdatePause(pId, 7, dateOffsetStr(0));

    // Orden del job: reanudar vencidas → activar programadas.
    await svc.autoResumeDuePauses(TEMPLO_CTX);
    await svc.activateDueScheduledSubs(TEMPLO_CTX);

    const p = await getSub(pId);
    const s = await getSub(sId);
    expect(p.status).toBe("active");
    expect(p.endDate).toBe(dateOffsetStr(17));
    expect(s.status).toBe("scheduled");
    expect(s.startDate).toBe(p.endDate);
    expect(duration(s)).toBe(duration(sBefore));
    await expectCoverage(memberId, s.endDate as string);
  });

  it("8) pausa que termina después del inicio original de S: S empieza en el nuevo fin de P y luego se activa por el camino normal", async () => {
    const { memberId, pId, sId } = await setupPair();
    await pause(memberId);
    // La pausa arrancó hace 20 días (dentro de P) y recién ahora se reanuda:
    // el inicio original de S (hoy+10 → hace 10 días tras el corrimiento de
    // fechas del fixture) ya pasó.
    await app.db
      .update(schema.subscriptions)
      .set({ startDate: dateOffsetStr(-10) })
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, sId),
        ),
      );
    await app.db
      .update(schema.subscriptions)
      .set({ endDate: dateOffsetStr(-10) })
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, pId),
        ),
      );
    await backdatePause(pId, 12, null);

    expect((await resume(memberId)).statusCode).toBe(200);

    const p = await getSub(pId);
    const s = await getSub(sId);
    expect(p.endDate).toBe(dateOffsetStr(2));
    expect(s.status).toBe("scheduled");
    expect(s.startDate).toBe(p.endDate);

    // Llega esa fecha: S arranca y P se cierra por el camino normal.
    await app.db
      .update(schema.subscriptions)
      .set({ startDate: dateOffsetStr(0) })
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, sId),
        ),
      );
    await app.db
      .update(schema.subscriptions)
      .set({ endDate: dateOffsetStr(0) })
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, pId),
        ),
      );
    await svc.activateDueScheduledSubs(TEMPLO_CTX);
    expect((await getSub(sId)).status).toBe("active");
    expect((await getSub(pId)).status).toBe("completed");
  });

  it("9) reanudar teniendo S elige la pausada (no falla con 'Solo se pueden reanudar...')", async () => {
    const { memberId, pId, sId } = await setupPair();
    await pause(memberId);
    await backdatePause(pId, 3, null);

    const res = await resume(memberId);

    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).id).toBe(pId);
    expect((await getSub(sId)).status).toBe("scheduled");
  });

  it("10) sin S: pausar, reanudar y compensar se comportan como antes (sin campo de corrimiento)", async () => {
    const plan = await createPlan(app, adminToken, {
      name: "Sin S Plan",
      durationDays: 30,
    });
    const member = await createMember(app);
    const assign = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
      startDate: dateOffsetStr(-20),
    });
    const pId = assign.body.id as number;

    const comp = await compensate(pId, {
      fromDate: dateOffsetStr(-14),
      toDate: dateOffsetStr(-8),
      reason: "Viaje",
    });
    expect(comp.statusCode).toBe(200);
    expect(comp.body.scheduledRenewalShifts).toBeUndefined();

    await pause(member.id);
    await backdatePause(pId, 3, null);
    expect((await resume(member.id)).statusCode).toBe(200);
    expect((await getSub(pId)).endDate).toBe(dateOffsetStr(20));
  });
});
