/**
 * Pack de clases presencial (2026-12-01): "20 clases en 3 meses, sin límite
 * semanal". Plan `presencial` flexible con `monthlyClassBudget` (tope total del
 * período) y `classesPerWeek` NULL.
 *
 *   - CRUD: el tope ahora se admite en presencial, pero solo sin clases/semana
 *     y en modo flexible. Online lo sigue rechazando (paquete no entra por POST).
 *   - Alta, renovación y cambio de plan (now y after_current) otorgan las 20
 *     clases: antes los dos caminos de cambio de plan perdían el tope y dejaban
 *     al socio con saldo NULL = ilimitado.
 *   - El pack no admite turnos fijos (generarían reservas toda la vigencia).
 *   - El conteo de reservas pendientes vive en
 *     test/invitations/purchase-closes-access.test.ts (Pitfall 10).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { createTestApp, getAuthToken, cleanAllTestData } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import {
  SUBSCRIPTIONS_URL,
  basePlan,
  createPlan,
  createMember,
  assignPlan,
  todayStr,
} from "./_helpers";

const TEMPLO_CTX = { tenantId: TENANT_TEMPLO };

const packPlan = {
  ...basePlan,
  name: "Pack 20 clases · 3 meses",
  bookingMode: "flexible",
  durationDays: 90,
  classesPerWeek: undefined,
  monthlyClassBudget: 20,
  priceRegular: 90000,
  priceZero: 90000,
};

describe("Pack de clases presencial — tope total sin límite semanal", () => {
  let app: FastifyInstance;
  let adminToken: string;

  beforeAll(async () => {
    app = await createTestApp();
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  async function postPlan(payload: Record<string, unknown>) {
    const res = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/plans`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload,
    });
    return { statusCode: res.statusCode, body: JSON.parse(res.body) };
  }

  async function putPlan(planId: number, payload: Record<string, unknown>) {
    const res = await app.inject({
      method: "PUT",
      url: `${SUBSCRIPTIONS_URL}/plans/${planId}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload,
    });
    return { statusCode: res.statusCode, body: JSON.parse(res.body) };
  }

  async function readSub(id: number) {
    const [row] = await app.db
      .select({
        status: schema.subscriptions.status,
        classesRemaining: schema.subscriptions.classesRemaining,
        classesBudget: schema.subscriptions.classesBudget,
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
      })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, id),
        ),
      );
    if (!row) throw new Error(`sub ${id} no existe`);
    return row;
  }

  async function changePlan(
    memberId: number,
    planId: number,
    extra: Record<string, unknown> = {},
  ) {
    const res = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/change-plan`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        planId,
        branchId: 1,
        startDate: todayStr(),
        priceTypeApplied: "regular",
        paymentMethod: "cash",
        ...extra,
      },
    });
    return { statusCode: res.statusCode, body: JSON.parse(res.body) };
  }

  // ── CRUD ────────────────────────────────────────────────────────────────

  it("POST presencial flexible con tope y sin clases/semana → 201 y persiste", async () => {
    const res = await postPlan(packPlan);
    expect(res.statusCode).toBe(201);
    expect(res.body.planCategory).toBe("presencial");
    expect(res.body.classesPerWeek).toBeNull();
    expect(res.body.monthlyClassBudget).toBe(20);
    expect(res.body.durationDays).toBe(90);
  });

  it("presencial con tope Y clases/semana → 400 (el tope quedaría ignorado)", async () => {
    const res = await postPlan({ ...packPlan, classesPerWeek: 3 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/no lleva clases por semana/);
  });

  it("presencial fijo con tope → 400", async () => {
    const res = await postPlan({ ...packPlan, bookingMode: "fixed" });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/reserva flexible/);
  });

  // `paquete` no entra por el POST (el schema no lo admite: nace por
  // migración), así que el rechazo del tope se prueba con online.
  it("online con tope → 400", async () => {
    const res = await postPlan({
      ...packPlan,
      name: "Tope en online",
      planCategory: "online_regular",
      grantsAllPrograms: true,
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(
      /Solo los planes especiales y presenciales aceptan tope total/,
    );
  });

  it("PUT: un presencial con clases/semana pasa a pack mandando ambas cosas", async () => {
    const plan = await createPlan(app, adminToken, { name: "Flex a pack" });
    const res = await putPlan(plan.id, {
      classesPerWeek: null,
      monthlyClassBudget: 12,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.classesPerWeek).toBeNull();
    expect(res.body.monthlyClassBudget).toBe(12);
  });

  it("PUT: cargar clases/semana a un pack sin sacar el tope → 400", async () => {
    const plan = await createPlan(app, adminToken, packPlan);
    const res = await putPlan(plan.id, { classesPerWeek: 2 });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/no lleva clases por semana/);
  });

  it("PUT: pasar el pack a fijo → 400", async () => {
    const plan = await createPlan(app, adminToken, packPlan);
    const res = await putPlan(plan.id, { bookingMode: "fixed" });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/reserva flexible/);
  });

  it("PUT: pasar el pack a online limpia el tope solo", async () => {
    const plan = await createPlan(app, adminToken, packPlan);
    const res = await putPlan(plan.id, {
      planCategory: "online_regular",
      grantsAllPrograms: true,
    });
    expect(res.statusCode).toBe(200);
    expect(res.body.planCategory).toBe("online_regular");
    expect(res.body.monthlyClassBudget).toBeNull();
  });

  // ── Saldo en alta / renovación / cambio de plan ─────────────────────────

  it("al asignar, el socio arranca con 20 clases para los 90 días", async () => {
    const plan = await createPlan(app, adminToken, packPlan);
    const member = await createMember(app);
    const res = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.classesRemaining).toBe(20);
    const sub = await readSub(res.body.id as number);
    expect(sub.classesRemaining).toBe(20);
    expect(sub.classesBudget).toBe(20);
  });

  it("la renovación otorga otras 20 (no arrastra el saldo viejo)", async () => {
    const plan = await createPlan(app, adminToken, packPlan);
    const member = await createMember(app);
    const assigned = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
    });
    expect(assigned.statusCode).toBe(201);
    const subId = assigned.body.id as number;
    await app.db
      .update(schema.subscriptions)
      .set({ classesRemaining: 3 })
      .where(
        and(
          tenantWhere(schema.subscriptions, TEMPLO_CTX),
          eq(schema.subscriptions.id, subId),
        ),
      );

    const res = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${member.id}/subscription/renew`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { paymentMethod: "cash", subscriptionId: subId },
    });
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.previousSubscriptionId).toBe(subId);
    const renewed = await readSub(body.id as number);
    expect(renewed.classesRemaining).toBe(20);
    expect(renewed.classesBudget).toBe(20);
  });

  it("cambio de plan inmediato a un pack → 20 clases (antes quedaba NULL = ilimitado)", async () => {
    const from = await createPlan(app, adminToken, {
      name: "Flex origen",
      priceRegular: 15000,
    });
    const pack = await createPlan(app, adminToken, packPlan);
    const member = await createMember(app);
    expect(
      (await assignPlan(app, adminToken, member.id, { planId: from.id }))
        .statusCode,
    ).toBe(201);

    const res = await changePlan(member.id, pack.id);
    expect(res.statusCode).toBe(201);
    const sub = await readSub(res.body.id as number);
    expect(sub.classesRemaining).toBe(20);
    expect(sub.classesBudget).toBe(20);
  });

  it("cambio de plan al vencer (after_current) a un pack → 20 clases", async () => {
    const from = await createPlan(app, adminToken, {
      name: "Flex origen programado",
      priceRegular: 15000,
    });
    const pack = await createPlan(app, adminToken, packPlan);
    const member = await createMember(app);
    expect(
      (await assignPlan(app, adminToken, member.id, { planId: from.id }))
        .statusCode,
    ).toBe(201);

    const res = await changePlan(member.id, pack.id, {
      startMode: "after_current",
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.status).toBe("scheduled");
    const sub = await readSub(res.body.id as number);
    expect(sub.classesRemaining).toBe(20);
    expect(sub.classesBudget).toBe(20);
  });

  it("presencial ilimitado (sin clases/semana ni tope) sigue con saldo NULL", async () => {
    const plan = await createPlan(app, adminToken, {
      name: "Libre sin tope",
      classesPerWeek: undefined,
    });
    const member = await createMember(app);
    const res = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
    });
    expect(res.statusCode).toBe(201);
    const sub = await readSub(res.body.id as number);
    expect(sub.classesRemaining).toBeNull();
    expect(sub.classesBudget).toBeNull();
  });

  // ── Turnos fijos ────────────────────────────────────────────────────────

  it("asignar un pack con turnos fijos → 400 (se reserva clase por clase)", async () => {
    const plan = await createPlan(app, adminToken, packPlan);
    const member = await createMember(app);
    const res = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
      scheduleIds: [1],
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.message).toMatch(/no admiten turnos fijos/);
  });
});
