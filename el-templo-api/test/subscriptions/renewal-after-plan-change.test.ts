/**
 * Renovación después de un CAMBIO DE PLAN inmediato
 *
 * Integration tests contra la DB MySQL de test por worker. Caso real (Paoloni,
 * 2026-12-09): programa de 195.000 cargado como cambio "manteniendo vencimiento"
 * desde uno de 165.000 → la sub nueva guardó solo la DIFERENCIA (30.000) y la
 * renovación ofrecía 30.000 por el programa entero. El profe quiso cobrar 195.000
 * escribiéndolos en "monto recibido" y el server respondió con el nombre interno
 * del campo.
 *
 * Cubre `resolveRenewalBase`:
 *   - período nacido de un cambio manteniendo vencimiento (pricePaid = diferencia)
 *     → precio de lista del plan nuevo (`plan_change`).
 *   - período nacido de un cambio reiniciando el ciclo (pricePaid = neto del
 *     crédito) → precio de lista del plan nuevo (`plan_change`).
 *   - GUARDA: cambio con precio ACORDADO por el staff → se hereda el acordado.
 *   - GUARDA: renovación tras un alta con precio acordado → se hereda igual.
 * Y el mensaje de "monto recibido mayor al precio", sin nombres internos.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";

import {
  createTestApp,
  cleanAllTestData,
  getAuthToken,
  dateOffsetStr,
} from "../helpers";
import {
  SUBSCRIPTIONS_URL,
  createPlan,
  createMember,
  assignPlan,
  todayStr,
} from "./_helpers";

const PRICE_OLD_PLAN = 165000;
const PRICE_NEW_PLAN = 195000;
const DIFFERENCE = PRICE_NEW_PLAN - PRICE_OLD_PLAN;
const AGREED_PRICE = 150000;
// El texto exacto que manda el admin (AssignPlanDialog.vue) en "mantener vencimiento".
const KEEP_EXPIRY_REASON = "Cambio de plan manteniendo vencimiento";

describe("Subscriptions API — Renovación tras cambio de plan", () => {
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

  /** Alumno con el plan viejo (165.000), 8 días adentro de un programa de 90. */
  async function setup(): Promise<{
    memberId: number;
    oldPlanId: number;
    newPlanId: number;
  }> {
    const oldPlan = await createPlan(app, adminToken, {
      name: "Programa 3 meses 2S",
      durationDays: 90,
      classesPerWeek: 2,
      priceRegular: PRICE_OLD_PLAN,
      priceZero: PRICE_OLD_PLAN,
    });
    const newPlan = await createPlan(app, adminToken, {
      name: "Programa 3 meses",
      durationDays: 90,
      classesPerWeek: 3,
      priceRegular: PRICE_NEW_PLAN,
      priceZero: PRICE_NEW_PLAN,
    });
    const member = await createMember(app);
    const alta = await assignPlan(app, adminToken, member.id, {
      planId: oldPlan.id,
      startDate: dateOffsetStr(-8),
    });
    expect(alta.statusCode).toBe(201);
    return {
      memberId: member.id,
      oldPlanId: oldPlan.id,
      newPlanId: newPlan.id,
    };
  }

  async function changePlan(
    memberId: number,
    payload: Record<string, unknown>,
  ): Promise<{ statusCode: number; body: Record<string, unknown> }> {
    const res = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/change-plan`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        branchId: 1,
        startDate: todayStr(),
        priceTypeApplied: "regular",
        paymentMethod: "cash",
        ...payload,
      },
    });
    return { statusCode: res.statusCode, body: JSON.parse(res.body) };
  }

  async function renew(
    memberId: number,
    payload: Record<string, unknown>,
  ): Promise<{ statusCode: number; body: Record<string, unknown> }> {
    const res = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/renew`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload,
    });
    return { statusCode: res.statusCode, body: JSON.parse(res.body) };
  }

  async function renewalPreview(
    memberId: number,
    subscriptionId: number,
  ): Promise<{ statusCode: number; body: Record<string, unknown> }> {
    const res = await app.inject({
      method: "GET",
      url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/renewal-preview?subscriptionId=${subscriptionId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    return { statusCode: res.statusCode, body: JSON.parse(res.body) };
  }

  it("cambio manteniendo vencimiento → la renovación cobra el precio del plan, no la diferencia", async () => {
    const { memberId, newPlanId } = await setup();
    const change = await changePlan(memberId, {
      planId: newPlanId,
      endDateOverride: dateOffsetStr(82),
      priceOverrideAmount: DIFFERENCE,
      priceOverrideReason: KEEP_EXPIRY_REASON,
    });
    expect(change.statusCode).toBe(201);
    // Precondición del bug: la sub nueva guardó solo la diferencia.
    expect(change.body.pricePaid).toBe(DIFFERENCE);
    const changedSubId = change.body.id as number;

    const preview = await renewalPreview(memberId, changedSubId);
    expect(preview.statusCode).toBe(200);
    expect(preview.body).toMatchObject({
      base: PRICE_NEW_PLAN,
      source: "plan_change",
    });

    // La PoS del profe (Cobros → Pago de plan) precarga el mismo precio y dice
    // de dónde sale.
    const pos = await app.inject({
      method: "GET",
      url: `/api/admin/finance/coach-load/autocompletar/${memberId}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    expect(pos.statusCode).toBe(200);
    expect(JSON.parse(pos.body)).toMatchObject({
      intent: "renew",
      amount: PRICE_NEW_PLAN,
      amountSource: "plan_change",
    });

    const res = await renew(memberId, {
      paymentMethod: "cash",
      subscriptionId: changedSubId,
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.pricePaid).toBe(PRICE_NEW_PLAN);
  });

  it("cambio reiniciando el ciclo con crédito → la renovación cobra el precio del plan, no el neto", async () => {
    const { memberId, newPlanId } = await setup();
    const change = await changePlan(memberId, { planId: newPlanId });
    expect(change.statusCode).toBe(201);
    // Precondición del bug: la sub nueva guardó el neto tras el crédito por lo
    // no usado del plan viejo, no el precio del plan.
    expect(change.body.pricePaid as number).toBeLessThan(PRICE_NEW_PLAN);
    const changedSubId = change.body.id as number;

    const preview = await renewalPreview(memberId, changedSubId);
    expect(preview.body).toMatchObject({
      base: PRICE_NEW_PLAN,
      source: "plan_change",
    });

    const res = await renew(memberId, {
      paymentMethod: "cash",
      subscriptionId: changedSubId,
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.pricePaid).toBe(PRICE_NEW_PLAN);
  });

  it("GUARDA: cambio con precio acordado por el staff → la renovación hereda el acordado", async () => {
    const { memberId, newPlanId } = await setup();
    // Dos planes del mismo precio de lista no bloquean el cambio; el staff
    // acuerda un precio propio con SU motivo (no es la liquidación del cambio).
    const change = await changePlan(memberId, {
      planId: newPlanId,
      priceOverrideAmount: AGREED_PRICE,
      priceOverrideReason: "PROMO",
    });
    expect(change.statusCode).toBe(201);
    expect(change.body.pricePaid).toBe(AGREED_PRICE);
    const changedSubId = change.body.id as number;

    const preview = await renewalPreview(memberId, changedSubId);
    expect(preview.body).toMatchObject({
      base: AGREED_PRICE,
      source: "inherited",
    });

    const res = await renew(memberId, {
      paymentMethod: "cash",
      subscriptionId: changedSubId,
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.pricePaid).toBe(AGREED_PRICE);
  });

  it("GUARDA: alta con precio acordado (sin cambio de plan) → la renovación lo sigue heredando", async () => {
    const plan = await createPlan(app, adminToken, {
      name: "Flex+ promo",
      durationDays: 30,
      priceRegular: 80000,
      priceZero: 80000,
    });
    const member = await createMember(app);
    const alta = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
      priceOverrideAmount: 65000,
      priceOverrideReason: "promo",
    });
    expect(alta.statusCode).toBe(201);

    const res = await renew(member.id, {
      paymentMethod: "cash",
      subscriptionId: alta.body.id as number,
    });
    expect(res.statusCode).toBe(201);
    expect(res.body.pricePaid).toBe(65000);
  });

  it("monto recibido mayor al precio → 400 con un mensaje sin nombres internos", async () => {
    const { memberId, newPlanId } = await setup();
    const change = await changePlan(memberId, {
      planId: newPlanId,
      priceOverrideAmount: AGREED_PRICE,
      priceOverrideReason: "PROMO",
    });
    expect(change.statusCode).toBe(201);

    const res = await renew(memberId, {
      paymentMethod: "cash",
      subscriptionId: change.body.id as number,
      amountReceived: PRICE_NEW_PLAN,
    });
    expect(res.statusCode).toBe(400);
    const message = String(res.body.message ?? "");
    expect(message).toMatch(
      /El monto recibido .* no puede exceder el precio a cobrar/,
    );
    expect(message).not.toMatch(/amountReceived/);
  });
});
