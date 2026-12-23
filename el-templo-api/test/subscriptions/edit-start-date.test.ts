/**
 * PATCH /api/admin/subscriptions/subscriptions/:id/start-date — editar la fecha
 * de inicio de una programada ("arranca cuando venga": la fecha es un tope), de
 * una ACTIVA (corregir una fecha mal cargada sin anular el cobro ni cancelar) y
 * el tope de +90 días del alta.
 *
 * Fechas relativas a hoy (dateOffsetStr) para no depender del calendario.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, asc, eq, isNull } from "drizzle-orm";
import { createTestApp, getAuthToken, cleanAllTestData } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import {
  SUBSCRIPTIONS_URL,
  createPlan,
  createMember,
  assignPlan,
  dateOffsetStr,
} from "./_helpers";
import { START_DATE_FUTURE_LIMIT_DAYS } from "../../src/modules/subscriptions/service";

// Gimnasio de este archivo: las queries directas a tablas ya migradas al
// sentinel de tenancy (users, member_notes) van filtradas con tenantWhere.
const TEMPLO_CTX = { tenantId: TENANT_TEMPLO };

describe("Subscriptions — editar fecha de inicio de una programada", () => {
  let app: FastifyInstance;
  let adminToken: string;
  let adminUserId: number;
  let planId: number;

  beforeAll(async () => {
    app = await createTestApp();
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
    const [admin] = await app.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, TEMPLO_CTX),
          eq(schema.users.email, "admin@test.com"),
        ),
      );
    adminUserId = admin.id;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    const plan = await createPlan(app, adminToken, { durationDays: 30 });
    planId = plan.id;
  });

  async function scheduledSub(
    email: string,
    startOffsetDays: number,
  ): Promise<{ memberId: number; subscriptionId: number }> {
    const member = await createMember(app, { email });
    const res = await assignPlan(app, adminToken, member.id, {
      planId,
      startDate: dateOffsetStr(startOffsetDays),
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe("scheduled");
    return { memberId: member.id, subscriptionId: res.body.id as number };
  }

  function patchStartDate(subscriptionId: number, startDate: string) {
    return app.inject({
      method: "PATCH",
      url: `${SUBSCRIPTIONS_URL}/subscriptions/${subscriptionId}/start-date`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { startDate },
    });
  }

  it("mueve el tope hacia adelante: recalcula vencimiento, sigue programada y deja nota", async () => {
    const { memberId, subscriptionId } = await scheduledSub(
      "edit-start-1@test.com",
      20,
    );

    const res = await patchStartDate(subscriptionId, dateOffsetStr(45));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.status).toBe("scheduled");
    expect(body.startDate).toBe(dateOffsetStr(45));
    expect(body.endDate).toBe(dateOffsetStr(75));

    const notes = await app.db
      .select({
        content: schema.memberNotes.content,
        authorId: schema.memberNotes.authorId,
      })
      .from(schema.memberNotes)
      .where(
        and(
          tenantWhere(schema.memberNotes, TEMPLO_CTX),
          eq(schema.memberNotes.userId, memberId),
        ),
      );
    expect(notes).toHaveLength(1);
    expect(notes[0].content).toContain("Fecha de inicio movida del");
    expect(notes[0].authorId).toBe(adminUserId);
  });

  it("mueve el inicio a hoy: la programada pasa a activa y el socio a activo", async () => {
    const { memberId, subscriptionId } = await scheduledSub(
      "edit-start-2@test.com",
      20,
    );

    const res = await patchStartDate(subscriptionId, dateOffsetStr(0));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body).status).toBe("active");

    const [user] = await app.db
      .select({ status: schema.users.status })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, TEMPLO_CTX),
          eq(schema.users.id, memberId),
        ),
      );
    expect(user.status).toBe("activo");
  });

  it("rechaza una fecha más allá del tope de +90 días", async () => {
    const { subscriptionId } = await scheduledSub("edit-start-3@test.com", 20);

    const res = await patchStartDate(
      subscriptionId,
      dateOffsetStr(START_DATE_FUTURE_LIMIT_DAYS + 1),
    );
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).message).toContain(
      `${START_DATE_FUTURE_LIMIT_DAYS} días en el futuro`,
    );
  });

  it("el alta acepta un inicio a 75 días (antes el tope era 60)", async () => {
    const member = await createMember(app, { email: "edit-start-4@test.com" });
    const res = await assignPlan(app, adminToken, member.id, {
      planId,
      startDate: dateOffsetStr(75),
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe("scheduled");
  });

  it("rechaza sin autenticación", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: `${SUBSCRIPTIONS_URL}/subscriptions/1/start-date`,
      payload: { startDate: dateOffsetStr(10) },
    });
    expect(res.statusCode).toBe(401);
  });

  describe("membresía activa", () => {
    async function activeSub(
      email: string,
      startOffsetDays: number,
      overrides: Record<string, unknown> = {},
    ): Promise<{ memberId: number; subscriptionId: number }> {
      const member = await createMember(app, { email });
      const res = await assignPlan(app, adminToken, member.id, {
        planId,
        startDate: dateOffsetStr(startOffsetDays),
        ...overrides,
      });
      expect(res.statusCode).toBe(201);
      expect(res.body.status).toBe("active");
      return { memberId: member.id, subscriptionId: res.body.id as number };
    }

    async function renew(memberId: number): Promise<number> {
      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/renew`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { paymentMethod: "cash" },
      });
      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.status).toBe("scheduled");
      return body.id as number;
    }

    async function readSub(id: number) {
      const [row] = await app.db
        .select({
          startDate: schema.subscriptions.startDate,
          endDate: schema.subscriptions.endDate,
          status: schema.subscriptions.status,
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

    async function liveCharges(memberId: number) {
      return app.db
        .select({
          id: schema.financialTransactions.id,
          amount: schema.financialTransactions.amount,
          date: schema.financialTransactions.transactionDate,
        })
        .from(schema.financialTransactions)
        .where(
          and(
            tenantWhere(schema.financialTransactions, TEMPLO_CTX),
            eq(schema.financialTransactions.memberId, memberId),
            isNull(schema.financialTransactions.voidedAt),
          ),
        );
    }

    /** Fechas con reserva viva del socio, ordenadas. */
    async function bookedDates(memberId: number): Promise<string[]> {
      const rows = await app.db
        .select({ date: schema.bookings.bookingDate })
        .from(schema.bookings)
        .where(
          and(
            tenantWhere(schema.bookings, TEMPLO_CTX),
            eq(schema.bookings.memberId, memberId),
            eq(schema.bookings.status, "reservado"),
          ),
        )
        .orderBy(asc(schema.bookings.bookingDate));
      return rows.map((r) => r.date);
    }

    /** Turno semanal que cae el mismo día de la semana que hoy + offset. */
    async function createSlot(dayOffset: number): Promise<number> {
      const [act] = await app.db.insert(schema.activities).values({
        name: `Editar fecha ${dayOffset}`,
        isActive: true,
      });
      const [slot] = await app.db.insert(schema.schedules).values({
        tenantId: TENANT_TEMPLO,
        branchId: 1,
        activityId: Number(act.insertId),
        dayOfWeek: new Date(
          `${dateOffsetStr(dayOffset)}T00:00:00Z`,
        ).getUTCDay(),
        startTime: "08:00",
        endTime: "09:00",
        isActive: true,
      });
      return Number(slot.insertId);
    }

    it("caso Benavente: corre el inicio hacia atrás sin tocar el cobro", async () => {
      const { memberId, subscriptionId } = await activeSub("act-1@test.com", 0);
      const before = await liveCharges(memberId);
      expect(before).toHaveLength(1);

      const res = await patchStartDate(subscriptionId, dateOffsetStr(-9));
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.status).toBe("active");
      expect(body.startDate).toBe(dateOffsetStr(-9));
      expect(body.endDate).toBe(dateOffsetStr(21));
      expect(await liveCharges(memberId)).toEqual(before);

      const notes = await app.db
        .select({ content: schema.memberNotes.content })
        .from(schema.memberNotes)
        .where(
          and(
            tenantWhere(schema.memberNotes, TEMPLO_CTX),
            eq(schema.memberNotes.userId, memberId),
          ),
        );
      expect(notes).toHaveLength(1);
    });

    it("conserva los días compensados: el vencimiento se corre lo mismo que el inicio", async () => {
      const { subscriptionId } = await activeSub("act-2@test.com", -20);
      const comp = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/subscriptions/${subscriptionId}/compensate-days`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          fromDate: dateOffsetStr(-10),
          toDate: dateOffsetStr(-6),
          reason: "Viaje",
        },
      });
      expect(comp.statusCode).toBe(200);
      expect(JSON.parse(comp.body).endDate).toBe(dateOffsetStr(15));

      const res = await patchStartDate(subscriptionId, dateOffsetStr(-17));
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body).endDate).toBe(dateOffsetStr(18));
    });

    it("hacia adelante con renovación programada: la renovación se corre, no se superpone", async () => {
      const { memberId, subscriptionId } = await activeSub(
        "act-3@test.com",
        -5,
      );
      const renewalId = await renew(memberId);
      expect((await readSub(renewalId)).startDate).toBe(dateOffsetStr(25));

      const res = await patchStartDate(subscriptionId, dateOffsetStr(-1));
      expect(res.statusCode).toBe(200);
      const body = JSON.parse(res.body);
      expect(body.endDate).toBe(dateOffsetStr(29));
      expect(body.scheduledRenewalShifts).toHaveLength(1);
      expect(body.scheduledRenewalShifts[0].subscriptionId).toBe(renewalId);
      expect(await readSub(renewalId)).toEqual({
        startDate: dateOffsetStr(29),
        endDate: dateOffsetStr(59),
        status: "scheduled",
      });
    });

    it("a una fecha futura: pasa a programada", async () => {
      const { subscriptionId } = await activeSub("act-4@test.com", 0);
      const res = await patchStartDate(subscriptionId, dateOffsetStr(7));
      expect(res.statusCode).toBe(200);
      expect(JSON.parse(res.body).status).toBe("scheduled");
    });

    it("rechaza dejar afuera una asistencia y no cambia nada", async () => {
      const { memberId, subscriptionId } = await activeSub(
        "act-5@test.com",
        -10,
      );
      await app.db.insert(schema.attendance).values({
        memberId,
        branchId: 1,
        sessionDate: dateOffsetStr(-8),
      });
      const res = await patchStartDate(subscriptionId, dateOffsetStr(-3));
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).message).toContain("asistencias");
      expect((await readSub(subscriptionId)).startDate).toBe(
        dateOffsetStr(-10),
      );
    });

    it("rechaza una fecha que la dejaría ya vencida", async () => {
      const { subscriptionId } = await activeSub("act-6@test.com", 0);
      const res = await patchStartDate(subscriptionId, dateOffsetStr(-31));
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).message).toContain("vencida");
    });

    it("rechaza adelantar una programada encima de la vigente", async () => {
      const { memberId } = await activeSub("act-7@test.com", -5);
      const renewalId = await renew(memberId);
      const res = await patchStartDate(renewalId, dateOffsetStr(10));
      expect(res.statusCode).toBe(400);
      expect(JSON.parse(res.body).message).toContain("superponen");
      expect((await readSub(renewalId)).startDate).toBe(dateOffsetStr(25));
    });

    it("turnos fijos: ajusta solo la cola y respeta una clase cancelada a mano", async () => {
      const slotId = await createSlot(2);
      const plan = await createPlan(app, adminToken, {
        name: "Fijo editar fecha",
        bookingMode: "fixed",
        classesPerWeek: 1,
        durationDays: 30,
      });
      const { memberId, subscriptionId } = await activeSub(
        "act-8@test.com",
        0,
        { planId: plan.id, scheduleIds: [slotId] },
      );
      const turnos = [2, 9, 16, 23, 30].map((d) => dateOffsetStr(d));
      expect(await bookedDates(memberId)).toEqual(turnos);

      await app.db
        .update(schema.bookings)
        .set({ status: "cancelado" })
        .where(
          and(
            tenantWhere(schema.bookings, TEMPLO_CTX),
            eq(schema.bookings.memberId, memberId),
            eq(schema.bookings.bookingDate, turnos[0]),
          ),
        );

      // Hacia atrás 10 días: vence en +20, se liberan los turnos de +23 y +30.
      expect(
        (await patchStartDate(subscriptionId, dateOffsetStr(-10))).statusCode,
      ).toBe(200);
      expect(await bookedDates(memberId)).toEqual(turnos.slice(1, 3));

      // De vuelta a hoy: la cola se resiembra y la cancelada sigue cancelada.
      expect(
        (await patchStartDate(subscriptionId, dateOffsetStr(0))).statusCode,
      ).toBe(200);
      expect(await bookedDates(memberId)).toEqual(turnos.slice(1));
    });

    it("mover la programada no le saca los turnos a la vigente", async () => {
      const slotId = await createSlot(2);
      const plan = await createPlan(app, adminToken, {
        name: "Fijo programada",
        bookingMode: "fixed",
        classesPerWeek: 1,
        durationDays: 30,
      });
      const { memberId } = await activeSub("act-9@test.com", 0, {
        planId: plan.id,
        scheduleIds: [slotId],
      });
      const renewalId = await renew(memberId);
      const vigente = [2, 9, 16, 23, 30].map((d) => dateOffsetStr(d));

      const res = await patchStartDate(renewalId, dateOffsetStr(40));
      expect(res.statusCode).toBe(200);
      const dates = await bookedDates(memberId);
      expect(dates.filter((d) => d <= dateOffsetStr(30))).toEqual(vigente);
      expect(
        dates.filter((d) => d > dateOffsetStr(30) && d < dateOffsetStr(40)),
      ).toEqual([]);
    });
  });
});
