/**
 * 174-02 (D-06) — Golden / characterization suite de la cadena de pricing.
 *
 * La cadena de pricing (assignPlan, changePlanNow, changePlanAfterCurrent,
 * renewSubscription, getChangePlanPreview, getPricingPreview) está REPLICADA
 * INLINE en service.ts — no hay una función central. La única red de
 * seguridad real de que la migración de tenancy (Pattern A/B) no mueve una
 * sola cifra es este archivo: se corre GREEN contra el código PRE-migración
 * (esta corrida) y se vuelve a correr, SIN TOCAR NINGÚN LITERAL, contra el
 * código migrado (174-02 Task 3). Criterio de aceptación: diff CERO.
 *
 * Todos los números `toBe(N)` son la cifra REAL que produce el código de HOY
 * — no una re-derivación de la fórmula. Combos cubiertos por método:
 *   - assignPlan: base, priceOverride, boardingPass, referral, combo
 *     boardingPass+referral, y un describe aparte para el camino ES/EUR
 *     (base + referral — 176-02, hueco 1: `getBasePrice` es hoy
 *     independiente del país).
 *   - changePlanNow: override > boardingPass > prorrateo plano. Cubre base
 *     (prorrateo), boardingPass (prorrateo), referral (prorrateo).
 *   - changePlanAfterCurrent: base, boardingPass, referral, combo
 *     boardingPass+referral.
 *   - renewSubscription: base (precio heredado), suscripción con descuento
 *     por Aura histórico (sembrada directo en la base, luego renovada),
 *     referral evaluado fresco en la renovación.
 *   - getChangePlanPreview: parity contra changePlanNow (base, referral).
 *   - getPricingPreview: parity contra assignPlan (base, referral).
 *
 * Desde la fase 218 la API rechaza el descuento por Aura viejo (ver
 * aura-spend-rejected.test.ts): ningún escenario lo pide por HTTP.
 *
 * Referidos: helpers.ts NO expone un createReferral — se siembra
 * directamente con SQL crudo (mismo patrón que
 * test/subscriptions/member-plans.test.ts "Pricing preview — referral
 * discount parity"): aura_config (referral, 10%), system_settings
 * (referral.max_percent_cap=40), fila en `referrals` qualified, y una
 * subscription activa para la contraparte (computeReferralDiscountPercent
 * exige "activo" = deriveCoveredUntil >= hoy, D-09/D-24).
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, sql } from "drizzle-orm";
import {
  createTestApp,
  getAuthToken,
  cleanAllTestData,
  ensureEfectivoCaja,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { PRICING_SETTINGS_KEYS } from "../../src/modules/settings/keys";
import {
  SUBSCRIPTIONS_URL,
  createPlan,
  createMember,
  assignPlan,
  todayStr,
  dateOffsetStr,
} from "./_helpers";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { todayInTz } from "../../src/modules/shared/date-utils";

// Cambio de plan inmediato: el prorrateo cuenta los días con la fecha de la
// SEDE (todayForBranch), no UTC. Estos escenarios arman las fechas en hora
// argentina para no romperse entre las 21:00 y las 24:00 AR (2026-10-08).
const CTX = { tenantId: TENANT_TEMPLO };
const TZ_AR = "America/Argentina/Buenos_Aires";
const arToday = (): string => todayInTz(TZ_AR);
function arDateOffset(days: number): string {
  const d = new Date(`${arToday()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

describe("Subscriptions — Pricing golden (174-02, D-06, diff cero)", () => {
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
    // Habilita el descuento de referidos (10% por vínculo, cap 40%) — mismo
    // seed que member-plans.test.ts "Pricing preview — referral discount
    // parity", para que los combos de referral sean deterministas.
    await app.db.execute(
      sql`INSERT INTO aura_config (aura_config_source_type, default_amount)
          VALUES ('referral', 10)
          ON DUPLICATE KEY UPDATE default_amount = 10`,
    );
    await app.db.execute(
      sql`INSERT INTO system_settings (setting_key, setting_value)
          VALUES ('referral.max_percent_cap', '40')
          ON DUPLICATE KEY UPDATE setting_value = '40'`,
    );
    // Zero price rule: default OFF cuando `system_settings` está vacío
    // (cleanAllTestData la vacía, settings/service.ts:77-79) — el seed real de
    // El Templo (migración 0168) la deja ON. Los combos boardingPass de este
    // archivo asumen el comportamiento "El Templo" (precio Zero real, no el
    // normalizado a 'regular' del gate D-04/156).
    await app.db
      .insert(schema.systemSettings)
      .values({
        settingKey: PRICING_SETTINGS_KEYS.zeroPrice,
        settingValue: "on",
      })
      .onDuplicateKeyUpdate({ set: { settingValue: "on" } });
  });

  /** Siembra un vínculo `qualified` referrer→referred con la contraparte
   * (referred) activa hoy (subscription end_date en el futuro), condición
   * que exige computeReferralDiscountPercent (D-09/D-24). */
  async function seedQualifiedReferral(
    referrerId: number,
    referredId: number,
    referredPlanId: number,
  ): Promise<void> {
    await app.db.execute(
      sql`INSERT INTO referrals (tenant_id, referrer_id, referred_id, status, attribution_channel, qualified_at)
          VALUES (1, ${referrerId}, ${referredId}, 'qualified', 'assisted', NOW())`,
    );
    await app.db.execute(
      sql`INSERT INTO subscriptions (tenant_id, user_id, plan_id, branch_id, subscription_status, start_date, end_date, price_paid, currency, price_type_applied)
          VALUES (${TENANT_TEMPLO}, ${referredId}, ${referredPlanId}, 1, 'active', ${todayStr()}, ${dateOffsetStr(30)}, 10000, 'ARS', 'regular')`,
    );
  }

  /** Deja la suscripción como la dejaba un alta con descuento por Aura (que
   * existe en producción y ya no se puede crear por la API desde la fase 218):
   * 10% sobre 10000 = pricePaid 9000, auraDiscount 1000, auraDiscountPercent 10. */
  async function seedHistoricAuraDiscount(subId: number): Promise<void> {
    await app.db
      .update(schema.subscriptions)
      .set({ pricePaid: 9000, auraDiscount: 1000, auraDiscountPercent: 10 })
      .where(
        and(
          tenantWhere(schema.subscriptions, CTX),
          eq(schema.subscriptions.id, subId),
        ),
      );
  }

  // ── assignPlan ──────────────────────────────────────────────────────────
  describe("assignPlan", () => {
    it("base — priceType regular, sin descuentos", async () => {
      const plan = await createPlan(app, adminToken, { priceRegular: 10000 });
      const member = await createMember(app, { email: "gold-a-base@test.com" });

      const res = await assignPlan(app, adminToken, member.id, {
        planId: plan.id,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.pricePaid).toBe(10000);
      expect(res.body.priceTypeApplied).toBe("regular");
      expect(res.body.auraDiscountPercent).toBe(null);
      expect(res.body.referralDiscountPercent).toBe(null);
    });

    it("priceOverrideAmount con razón", async () => {
      const plan = await createPlan(app, adminToken, { priceRegular: 10000 });
      const member = await createMember(app, {
        email: "gold-a-override@test.com",
      });

      const res = await assignPlan(app, adminToken, member.id, {
        planId: plan.id,
        priceOverrideAmount: 4000,
        priceOverrideReason: "Descuento golden",
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.pricePaid).toBe(4000);
      expect(res.body.priceOverrideAmount).toBe(4000);
    });

    it("boardingPass — precio Zero, marca el pase usado", async () => {
      const plan = await createPlan(app, adminToken, {
        priceRegular: 10000,
        priceZero: 5000,
      });
      const member = await createMember(app, {
        email: "gold-a-boarding@test.com",
      });

      const res = await assignPlan(app, adminToken, member.id, {
        planId: plan.id,
        boardingPass: true,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.pricePaid).toBe(5000);
      expect(res.body.priceTypeApplied).toBe("zero");
      expect(res.body.boardingPassUsed).toBe(true);
    });

    it("referral — descuento simétrico sobre precio de lista", async () => {
      // 194-15 D-10b: el plan lleva el flag (sin él no descuenta).
      const plan = await createPlan(app, adminToken, {
        priceRegular: 10000,
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-a-ref-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-a-ref-referred@test.com",
      });
      await seedQualifiedReferral(referrer.id, referred.id, plan.id as number);

      const res = await assignPlan(app, adminToken, referrer.id, {
        planId: plan.id,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.referralDiscountPercent).toBe(10);
      expect(res.body.referralDiscountAmount).toBe(1000);
      expect(res.body.pricePaid).toBe(9000);
    });

    it("combo — boardingPass + referral", async () => {
      // Characterization: el boarding pass excluye el descuento por invitación.
      // 194-15 D-26a: el referral YA NO compone sobre el boarding pass (antes
      // 4500): el boarding pass excluye el descuento por invitación.
      const plan = await createPlan(app, adminToken, {
        priceRegular: 10000,
        priceZero: 5000,
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-a-triple-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-a-triple-referred@test.com",
      });
      await seedQualifiedReferral(referrer.id, referred.id, plan.id as number);

      const res = await assignPlan(app, adminToken, referrer.id, {
        planId: plan.id,
        boardingPass: true,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.priceTypeApplied).toBe("zero");
      expect(res.body.auraDiscountPercent).toBe(null);
      expect(res.body.referralDiscountPercent).toBe(null);
      expect(res.body.referralDiscountAmount).toBe(null);
      expect(res.body.pricePaid).toBe(5000);
    });
  });

  // ── assignPlan — país ES / EUR ───────────────────────────────────────────
  // `getBasePrice` es hoy independiente del país (recibe (plan, priceType),
  // nunca `plan.country`). Este describe es la red que detecta si el
  // refactor de la fase 176 introduce una condicional por país o una
  // confusión de moneda al mover la fórmula al handler del módulo. Rama ES
  // sembrada a mano (receta de test/country-scope.test.ts:50-170: sucursal
  // con country:"ES", plan con country:"ES" — el server deriva
  // currency:"EUR" en service.ts:917 — y socio en esa sucursal). Se reusa
  // adminToken (owner): assignPlan valida plan.country contra
  // member.branchCountry directamente (service.ts:1558), no contra
  // scope.country, así que el owner no necesita `?country=ES`.
  describe("assignPlan — país ES / EUR", () => {
    let esBranchId: number;

    beforeAll(async () => {
      const inserted = await app.db
        .insert(schema.branches)
        .values({
          name: "BCN Golden Test",
          code: "BCN-GOLD",
          country: "ES",
        })
        .$returningId();
      esBranchId = inserted[0].id;
      // Cash charges resuelven la caja efectivo por sucursal+moneda
      // (finance/cash-register-service.ts) — una sucursal creada en runtime
      // no trae caja (Phase 138 helper).
      await ensureEfectivoCaja(app, esBranchId, "EUR");
    });

    it("base ES — priceType regular, sin descuentos", async () => {
      const plan = await createPlan(app, adminToken, {
        country: "ES",
        priceRegular: 10000,
        priceZero: 5000,
      });
      const member = await createMember(app, {
        email: "gold-es-base@test.com",
        branchId: esBranchId,
      });

      const res = await assignPlan(app, adminToken, member.id, {
        planId: plan.id,
        branchId: esBranchId,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.pricePaid).toBe(10000);
      expect(res.body.priceTypeApplied).toBe("regular");
      expect(res.body.auraDiscountPercent).toBe(null);
      expect(res.body.referralDiscountPercent).toBe(null);
    });

    it("ES — referral sobre el precio ES", async () => {
      // 194-15 D-08/D-21: un solo descuento, el de la invitación (10% de 10000 = 1000).
      const plan = await createPlan(app, adminToken, {
        country: "ES",
        priceRegular: 10000,
        priceZero: 5000,
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-es-combo-referrer@test.com",
        branchId: esBranchId,
      });
      const referred = await createMember(app, {
        email: "gold-es-combo-referred@test.com",
        branchId: esBranchId,
      });
      await seedQualifiedReferral(referrer.id, referred.id, plan.id as number);

      const res = await assignPlan(app, adminToken, referrer.id, {
        planId: plan.id,
        branchId: esBranchId,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.auraDiscount).toBe(null);
      expect(res.body.auraDiscountPercent).toBe(null);
      expect(res.body.referralDiscountPercent).toBe(10);
      expect(res.body.referralDiscountAmount).toBe(1000);
      expect(res.body.pricePaid).toBe(9000);
    });
  });

  // ── changePlanNow (startMode "now", prorrateo) ──────────────────────────
  describe("changePlanNow", () => {
    async function changeNow(
      userId: number,
      overrides: Record<string, unknown>,
    ): Promise<{ statusCode: number; body: Record<string, unknown> }> {
      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${userId}/subscription/change-plan`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          branchId: 1,
          startDate: arToday(),
          priceTypeApplied: "regular",
          paymentMethod: "cash",
          ...overrides,
        },
      });
      return { statusCode: res.statusCode, body: JSON.parse(res.body) };
    }

    it("base — prorrateo sin descuentos", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden CN Plan A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden CN Plan B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 15000,
        priceZero: 8000,
      });
      const member = await createMember(app, {
        email: "gold-cn-base@test.com",
      });
      await assignPlan(app, adminToken, member.id, {
        planId: planA.id,
        startDate: arDateOffset(-15),
      });

      const res = await changeNow(member.id as number, { planId: planB.id });

      expect(res.statusCode).toBe(201);
      expect(res.body.pricePaid).toBe(10000);
    });

    it("boardingPass — consume el pase, precio Zero neto de prorrateo", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden CN Boarding A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden CN Boarding B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 15000,
        priceZero: 8000,
      });
      const member = await createMember(app, {
        email: "gold-cn-boarding@test.com",
      });
      await assignPlan(app, adminToken, member.id, {
        planId: planA.id,
        startDate: arDateOffset(-15),
      });

      const res = await changeNow(member.id as number, {
        planId: planB.id,
        boardingPass: true,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.boardingPassUsed).toBe(true);
      expect(res.body.pricePaid).toBe(3000);
    });

    // Fase 176 Plan 09 (T-176-25): el golden previo NO afirmaba el texto de
    // `priceOverrideReason` para ningún caso de changePlanNow — este caso lo
    // agrega. El string se persiste en la columna y su forma exacta (con el
    // benefit "boarding pass" entre paréntesis) es el contrato que el
    // refactor de 176-09 no puede romper (razón derivada de `resolved.applied`
    // en vez de una re-lectura de `moduleInput`).
    it("boardingPass — razón persistida byte a byte con '(boarding pass)'", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden CN Boarding Reason A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden CN Boarding Reason B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 15000,
        priceZero: 8000,
      });
      const member = await createMember(app, {
        email: "gold-cn-boarding-reason@test.com",
      });
      await assignPlan(app, adminToken, member.id, {
        planId: planA.id,
        startDate: arDateOffset(-15),
      });

      const res = await changeNow(member.id as number, {
        planId: planB.id,
        boardingPass: true,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.priceOverrideReason).toBe(
        "Cambio de plan (boarding pass): credito $5000 (15/30 dias)",
      );
    });

    it("referral — descuento simétrico sobre el neto post-prorrateo", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden CN Referral A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden CN Referral B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 15000,
        priceZero: 8000,
        // 194-17 D-10b: el cambio inmediato descuenta solo con el flag del plan destino.
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-cn-ref-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-cn-ref-referred@test.com",
      });
      await assignPlan(app, adminToken, referrer.id, {
        planId: planA.id,
        startDate: arDateOffset(-15),
      });
      await seedQualifiedReferral(referrer.id, referred.id, planA.id as number);

      const res = await changeNow(referrer.id as number, {
        planId: planB.id,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.referralDiscountPercent).toBe(10);
      expect(res.body.pricePaid).toBe(9000);
    });
  });

  // ── changePlanAfterCurrent (startMode "after_current", full price) ─────
  describe("changePlanAfterCurrent", () => {
    async function changeAfterCurrent(
      userId: number,
      overrides: Record<string, unknown>,
    ): Promise<{ statusCode: number; body: Record<string, unknown> }> {
      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${userId}/subscription/change-plan`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          branchId: 1,
          startDate: todayStr(),
          priceTypeApplied: "regular",
          paymentMethod: "cash",
          startMode: "after_current",
          ...overrides,
        },
      });
      return { statusCode: res.statusCode, body: JSON.parse(res.body) };
    }

    it("base — precio completo del plan destino", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden CAC Plan A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 8000,
        priceZero: 4000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden CAC Plan B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 12000,
        priceZero: 6000,
      });
      const member = await createMember(app, {
        email: "gold-cac-base@test.com",
      });
      await assignPlan(app, adminToken, member.id, {
        planId: planA.id,
        startDate: todayStr(),
      });

      const res = await changeAfterCurrent(member.id as number, {
        planId: planB.id,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.status).toBe("scheduled");
      expect(res.body.pricePaid).toBe(12000);
    });

    it("boardingPass — precio Zero, consume el pase", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden CAC Boarding A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 8000,
        priceZero: 4000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden CAC Boarding B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 12000,
        priceZero: 6000,
      });
      const member = await createMember(app, {
        email: "gold-cac-boarding@test.com",
      });
      await assignPlan(app, adminToken, member.id, {
        planId: planA.id,
        startDate: todayStr(),
      });

      const res = await changeAfterCurrent(member.id as number, {
        planId: planB.id,
        boardingPass: true,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.boardingPassUsed).toBe(true);
      expect(res.body.pricePaid).toBe(6000);
    });

    it("referral — descuento simétrico sobre precio de lista destino", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden CAC Referral A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 8000,
        priceZero: 4000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden CAC Referral B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 12000,
        priceZero: 6000,
        // 194-16 D-10b: el plan destino lleva el flag (sin él no descuenta).
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-cac-ref-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-cac-ref-referred@test.com",
      });
      await assignPlan(app, adminToken, referrer.id, {
        planId: planA.id,
        startDate: todayStr(),
      });
      await seedQualifiedReferral(referrer.id, referred.id, planA.id as number);

      const res = await changeAfterCurrent(referrer.id as number, {
        planId: planB.id,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.referralDiscountPercent).toBe(10);
      expect(res.body.pricePaid).toBe(10800);
    });

    it("combo — boardingPass excluye el referral (D-26a)", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden CAC Combo A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 8000,
        priceZero: 4000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden CAC Combo B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 12000,
        priceZero: 6000,
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-cac-combo-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-cac-combo-referred@test.com",
      });
      await assignPlan(app, adminToken, referrer.id, {
        planId: planA.id,
        startDate: todayStr(),
      });
      await seedQualifiedReferral(referrer.id, referred.id, planA.id as number);

      const res = await changeAfterCurrent(referrer.id as number, {
        planId: planB.id,
        boardingPass: true,
      });

      expect(res.statusCode).toBe(201);
      expect(res.body.boardingPassUsed).toBe(true);
      // 194-16 D-26a: el boarding pass excluye la invitación (antes componían: 5400).
      expect(res.body.referralDiscountPercent).toBeNull();
      expect(res.body.pricePaid).toBe(6000);
    });
  });

  // ── renewSubscription ───────────────────────────────────────────────────
  describe("renewSubscription", () => {
    it("base — hereda pricePaid de la sub actual", async () => {
      const plan = await createPlan(app, adminToken, {
        name: "Golden Renew Base",
        classesPerWeek: 3,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
      });
      const member = await createMember(app, {
        email: "gold-renew-base@test.com",
      });
      await assignPlan(app, adminToken, member.id, {
        planId: plan.id,
        startDate: todayStr(),
      });

      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${member.id}/subscription/renew`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { paymentMethod: "cash" },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.pricePaid).toBe(10000);
    });

    it("AURA heredado — suscripción con descuento histórico renueva sobre la base", async () => {
      const plan = await createPlan(app, adminToken, {
        name: "Golden Renew AURA",
        classesPerWeek: 3,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
      });
      const member = await createMember(app, {
        email: "gold-renew-aura@test.com",
      });
      const assigned = await assignPlan(app, adminToken, member.id, {
        planId: plan.id,
        startDate: todayStr(),
      });
      expect(assigned.statusCode).toBe(201);
      await seedHistoricAuraDiscount(assigned.body.id as number);

      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${member.id}/subscription/renew`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { paymentMethod: "cash" },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      // 194-18 D-22: la renovación hereda la BASE (10000) y no el descuento AURA del alta
      // (AURA no compite en renovaciones); antes arrastraba el pricePaid de 9000.
      expect(body.pricePaid).toBe(10000);
    });

    it("referral evaluado fresco en la renovación (vínculo creado después del alta)", async () => {
      const plan = await createPlan(app, adminToken, {
        name: "Golden Renew Referral",
        classesPerWeek: 3,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-renew-ref-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-renew-ref-referred@test.com",
      });
      await assignPlan(app, adminToken, referrer.id, {
        planId: plan.id,
        startDate: todayStr(),
      });
      // El vínculo se crea DESPUÉS del alta original — la renovación debe
      // recomputar el % vigente, no arrastrar el 0% con el que se asignó.
      await seedQualifiedReferral(referrer.id, referred.id, plan.id as number);

      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${referrer.id}/subscription/renew`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { paymentMethod: "cash" },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.referralDiscountPercent).toBe(10);
      expect(body.pricePaid).toBe(9000);
    });

    it("combo — AURA heredado (sembrado) + referral fresco", async () => {
      const plan = await createPlan(app, adminToken, {
        name: "Golden Renew Combo",
        classesPerWeek: 3,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-renew-combo-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-renew-combo-referred@test.com",
      });
      const assigned = await assignPlan(app, adminToken, referrer.id, {
        planId: plan.id,
        startDate: todayStr(),
      });
      expect(assigned.statusCode).toBe(201);
      await seedHistoricAuraDiscount(assigned.body.id as number);
      await seedQualifiedReferral(referrer.id, referred.id, plan.id as number);

      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${referrer.id}/subscription/renew`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: { paymentMethod: "cash" },
      });

      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.referralDiscountPercent).toBe(10);
      // 194-18 D-22/D-08: la renovación parte de la base 10000 (sin el AURA del alta, que
      // no se hereda) y aplica UN solo descuento, el de invitación (10%): antes 8100.
      expect(body.pricePaid).toBe(9000);
    });
  });

  // ── getChangePlanPreview — parity con changePlanNow ─────────────────────
  describe("getChangePlanPreview parity", () => {
    async function preview(
      userId: number,
      targetPlanId: number,
    ): Promise<Record<string, unknown>> {
      const res = await app.inject({
        method: "GET",
        url: `${SUBSCRIPTIONS_URL}/members/${userId}/subscription/change-plan-preview?targetPlanId=${targetPlanId}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(res.statusCode).toBe(200);
      return JSON.parse(res.body);
    }

    it("base — netAmount del preview === pricePaid del cobro real", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden Preview CN A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden Preview CN B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 15000,
        priceZero: 8000,
      });
      const member = await createMember(app, {
        email: "gold-preview-cn-base@test.com",
      });
      await assignPlan(app, adminToken, member.id, {
        planId: planA.id,
        startDate: arDateOffset(-15),
      });

      const pv = await preview(member.id as number, planB.id as number);
      expect(pv.netAmount).toBe(10000);

      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${member.id}/subscription/change-plan`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          planId: planB.id,
          branchId: 1,
          startDate: arToday(),
          priceTypeApplied: "regular",
          paymentMethod: "cash",
        },
      });
      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.pricePaid).toBe(pv.netAmount);
    });

    it("referral — netAmount del preview (simulatePendingQualification) === cobro real", async () => {
      const planA = await createPlan(app, adminToken, {
        name: "Golden Preview CN Ref A",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 10000,
        priceZero: 5000,
      });
      const planB = await createPlan(app, adminToken, {
        name: "Golden Preview CN Ref B",
        classesPerWeek: undefined,
        durationDays: 30,
        priceRegular: 15000,
        priceZero: 8000,
        // 194-17 D-10b: el cambio inmediato descuenta solo con el flag del plan destino.
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-preview-cn-ref-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-preview-cn-ref-referred@test.com",
      });
      await assignPlan(app, adminToken, referrer.id, {
        planId: planA.id,
        startDate: arDateOffset(-15),
      });
      await seedQualifiedReferral(referrer.id, referred.id, planA.id as number);

      const pv = await preview(referrer.id as number, planB.id as number);
      expect(pv.invitationDiscountPercent).toBe(10);
      expect(pv.netAmount).toBe(9000);

      const res = await app.inject({
        method: "POST",
        url: `${SUBSCRIPTIONS_URL}/members/${referrer.id}/subscription/change-plan`,
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          planId: planB.id,
          branchId: 1,
          startDate: arToday(),
          priceTypeApplied: "regular",
          paymentMethod: "cash",
        },
      });
      expect(res.statusCode).toBe(201);
      const body = JSON.parse(res.body);
      expect(body.pricePaid).toBe(pv.netAmount);
    });
  });

  // ── getPricingPreview — parity con assignPlan ───────────────────────────
  describe("getPricingPreview parity", () => {
    async function preview(
      userId: number,
      planId: number,
      extra = "",
    ): Promise<Record<string, unknown>> {
      const res = await app.inject({
        method: "GET",
        url: `${SUBSCRIPTIONS_URL}/members/${userId}/subscription/pricing-preview?planId=${planId}&priceType=regular${extra}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(res.statusCode).toBe(200);
      return JSON.parse(res.body);
    }

    it("base — finalPrice del preview === pricePaid del alta real", async () => {
      const plan = await createPlan(app, adminToken, { priceRegular: 10000 });
      const member = await createMember(app, {
        email: "gold-preview-pp-base@test.com",
      });

      const pv = await preview(member.id as number, plan.id as number);
      expect(pv.finalPrice).toBe(10000);

      const assigned = await assignPlan(app, adminToken, member.id, {
        planId: plan.id,
      });
      expect(assigned.body.pricePaid).toBe(pv.finalPrice);
    });

    it("referral — finalPrice del preview === pricePaid del alta real", async () => {
      // 194-15 D-10b: el plan lleva el flag (sin él no descuenta).
      const plan = await createPlan(app, adminToken, {
        priceRegular: 10000,
        allowsInvitationDiscount: true,
      });
      const referrer = await createMember(app, {
        email: "gold-preview-pp-ref-referrer@test.com",
      });
      const referred = await createMember(app, {
        email: "gold-preview-pp-ref-referred@test.com",
      });
      await seedQualifiedReferral(referrer.id, referred.id, plan.id as number);

      const pv = await preview(referrer.id as number, plan.id as number);
      expect(pv.invitationDiscountPercent).toBe(10);
      expect(pv.finalPrice).toBe(9000);

      const assigned = await assignPlan(app, adminToken, referrer.id, {
        planId: plan.id,
      });
      expect(assigned.body.pricePaid).toBe(pv.finalPrice);
    });
  });
});
