/**
 * Fase 218 Plan 04 (D-14, PROF-03) — el descuento por Aura por tramos se cerró:
 * assign, change-plan y pricing-preview rechazan `auraSpend` con 400, con el
 * módulo `templo-gamification` prendido o apagado, ANTES de tocar la
 * suscripción o el saldo de Aura.
 *
 * El schema sigue declarando `auraSpend` (Ajv con removeAdditional lo
 * descartaría en silencio si no estuviera): el rechazo es código explícito en
 * `subscriptions/routes.ts` (`rejectLegacyAuraSpend`).
 *
 * COMO CORRERLO
 *   pnpm exec vitest run --no-file-parallelism test/subscriptions/aura-spend-rejected.test.ts --hookTimeout=250000
 */
import {
  describe,
  it,
  expect,
  beforeAll,
  afterAll,
  beforeEach,
  afterEach,
} from "vitest";
import { and, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { createTestApp, getAuthToken, cleanAllTestData } from "../helpers";
import * as schema from "../../src/db/schema";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { LEGACY_AURA_SPEND_MESSAGE } from "../../src/modules/subscriptions/routes";
import {
  SUBSCRIPTIONS_URL,
  createPlan,
  createMember,
  assignPlan,
  seedAuraBalance,
  todayStr,
} from "./_helpers";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { setModuleFlag, restoreTemploFlags } from "../fixtures/module-flags";

const CTX = { tenantId: TENANT_TEMPLO };

describe("D-14 (fase 218) — auraSpend rechazado con 400", () => {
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

  afterEach(async () => {
    await restoreTemploFlags(app);
  });

  async function countSubscriptions(userId: number): Promise<number> {
    const [row] = await app.db
      .select({ total: sql<number>`COUNT(*)` })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, CTX),
          eq(schema.subscriptions.userId, userId),
        ),
      );
    return Number(row?.total ?? 0);
  }

  async function auraBalanceOf(userId: number): Promise<number | undefined> {
    const [row] = await app.db
      .select({ balance: schema.auraBalances.balance })
      .from(schema.auraBalances)
      .where(eq(schema.auraBalances.userId, userId));
    return row?.balance;
  }

  it("assign con auraSpend 2000 da 400 con el mensaje, no crea suscripción y el saldo de Aura no se mueve", async () => {
    const plan = await createPlan(app, adminToken, { priceRegular: 10000 });
    const member = await createMember(app, { email: "d14-assign@test.com" });
    await seedAuraBalance(app, member.id, 2000);
    const before = await countSubscriptions(member.id);

    const res = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
      auraSpend: 2000,
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(LEGACY_AURA_SPEND_MESSAGE);
    expect(await countSubscriptions(member.id)).toBe(before);
    expect(await auraBalanceOf(member.id)).toBe(2000);
  });

  it("assign con auraSpend 0 también da 400", async () => {
    const plan = await createPlan(app, adminToken, { priceRegular: 10000 });
    const member = await createMember(app, {
      email: "d14-assign-zero@test.com",
    });

    const res = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
      auraSpend: 0,
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(LEGACY_AURA_SPEND_MESSAGE);
    expect(await countSubscriptions(member.id)).toBe(0);
  });

  it("change-plan con auraSpend 1000 da 400 y la suscripción vigente sigue con el mismo plan", async () => {
    const planA = await createPlan(app, adminToken, {
      name: "Plan D14 A",
      priceRegular: 10000,
    });
    const planB = await createPlan(app, adminToken, {
      name: "Plan D14 B",
      priceRegular: 12000,
    });
    const member = await createMember(app, { email: "d14-change@test.com" });
    await seedAuraBalance(app, member.id, 2000);

    const assigned = await assignPlan(app, adminToken, member.id, {
      planId: planA.id,
    });
    expect(assigned.statusCode).toBe(201);
    const before = await countSubscriptions(member.id);

    const res = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${member.id}/subscription/change-plan`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        planId: planB.id,
        branchId: 1,
        startDate: todayStr(),
        priceTypeApplied: "regular",
        paymentMethod: "cash",
        auraSpend: 1000,
      },
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).message).toBe(LEGACY_AURA_SPEND_MESSAGE);
    expect(await countSubscriptions(member.id)).toBe(before);
    expect(await auraBalanceOf(member.id)).toBe(2000);

    const [current] = await app.db
      .select({
        planId: schema.subscriptions.planId,
        status: schema.subscriptions.status,
      })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, CTX),
          eq(schema.subscriptions.userId, member.id),
        ),
      );
    expect(current?.planId).toBe(planA.id);
    expect(current?.status).toBe("active");
  });

  it("pricing-preview con auraSpend=2000 da 400", async () => {
    const plan = await createPlan(app, adminToken, { priceRegular: 10000 });
    const member = await createMember(app, { email: "d14-preview@test.com" });
    await seedAuraBalance(app, member.id, 2500);

    const res = await app.inject({
      method: "GET",
      url: `${SUBSCRIPTIONS_URL}/members/${member.id}/subscription/pricing-preview?planId=${plan.id}&priceType=regular&auraSpend=2000`,
      headers: { authorization: `Bearer ${adminToken}` },
    });

    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.body).message).toBe(LEGACY_AURA_SPEND_MESSAGE);
  });

  it("control: assign sin auraSpend da 201 y precio regular", async () => {
    const plan = await createPlan(app, adminToken, { priceRegular: 10000 });
    const member = await createMember(app, { email: "d14-control@test.com" });
    await seedAuraBalance(app, member.id, 2000);

    const res = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.pricePaid).toBe(10000);
    expect(await auraBalanceOf(member.id)).toBe(2000);
  });

  it("con templo-gamification apagado, assign con auraSpend también da 400", async () => {
    await setModuleFlag(app, TENANT_TEMPLO, "templo-gamification", false);

    const plan = await createPlan(app, adminToken, { priceRegular: 10000 });
    const member = await createMember(app, { email: "d14-off@test.com" });
    await seedAuraBalance(app, member.id, 2000);

    const res = await assignPlan(app, adminToken, member.id, {
      planId: plan.id,
      auraSpend: 2000,
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.message).toBe(LEGACY_AURA_SPEND_MESSAGE);
    expect(await countSubscriptions(member.id)).toBe(0);
  });
});
