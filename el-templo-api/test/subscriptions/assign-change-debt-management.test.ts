/**
 * Cargar plan y cambiar plan con gestión de la deuda: promesa de pago y modo de
 * pago del saldo.
 *
 * Pedido de gestión (2026-12-09): la promesa entró primero solo en "Renovar"
 * (`renewal-debt-management.test.ts`). Cuando el plan nuevo es OTRO, el staff
 * usa "Cargar plan" o "Cambiar plan" y ahí no podía dejarla cargada. Los dos
 * caminos aceptan ahora los mismos campos, con las mismas reglas.
 *
 * Cobertura:
 *   Cargar plan
 *     1. Parcial + promesa + modo → fila en `debt_management` y el reporte de
 *        Deudas la muestra.
 *     2. Monto recibido 0 (todo el plan queda como deuda) → fila creada.
 *     3. Cobro total con los campos → 201 y SIN fila (se ignoran).
 *     4. Sin los campos, cobro parcial → sin fila (comportamiento de siempre).
 *     5. Coach con los campos → 403 y NO se cargó el plan; sin los campos
 *        carga como siempre. Gestión sí puede.
 *     6. Fecha con formato inválido / modo fuera del enum → 400.
 *   Cambiar plan
 *     7. Cambio inmediato parcial con promesa y modo → fila sobre la deuda de
 *        la sub NUEVA.
 *     8. Cambio al vencer (programado) parcial con promesa → fila creada.
 *     9. Cambio con cobro total y los campos → sin fila.
 *    10. Coach con los campos → 403 y el plan original sigue activo.
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { and, eq } from "drizzle-orm";
import type { FastifyInstance } from "fastify";

import {
  createTestApp,
  cleanAllTestData,
  createStaffUser,
  getAuthToken,
} from "../helpers";
import {
  SUBSCRIPTIONS_URL,
  assignPlan,
  createMember,
  createPlan,
  dateOffsetStr,
  todayStr,
} from "./_helpers";
import * as schema from "../../src/db/schema";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { tenantWhere } from "../../src/modules/shared/tenant";

const TEMPLO_CTX = { tenantId: TENANT_TEMPLO };
const REPORTS_URL = "/api/admin/reports";

const PRICE_A = 8000;
const PRICE_B = 12000;
// Cambio inmediato A → B con classesRemaining=6 en A:
// crédito = round((6/15) * 8000) = 3200 → neto = 12000 - 3200 = 8800
// (mismo cálculo que charge-on-assign.test.ts y change-plan.test.ts).
const CHANGE_NOW_NET = 8800;

describe("Cargar plan y cambiar plan — gestión de la deuda (promesa y modo de pago)", () => {
  let app: FastifyInstance;
  let adminToken: string;
  let planAId: number;
  let planBId: number;
  let memberId: number;

  beforeAll(async () => {
    app = await createTestApp();
    adminToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  });

  // `cleanAllTestData` no limpia `debt_management`: sin esto las filas de un
  // test se cuelan en el conteo del siguiente (y en el de otros archivos).
  async function clearDebtManagement() {
    await app.db
      .delete(schema.debtManagement)
      .where(tenantWhere(schema.debtManagement, TEMPLO_CTX));
  }

  afterAll(async () => {
    await clearDebtManagement();
    await app.close();
  });

  beforeEach(async () => {
    await clearDebtManagement();
    await cleanAllTestData(app);
    const planA = await createPlan(app, adminToken, {
      name: "Plan A gestión de deuda",
      classesPerWeek: 3,
      durationDays: 30,
      priceRegular: PRICE_A,
      priceZero: 4000,
    });
    planAId = planA.id;
    const planB = await createPlan(app, adminToken, {
      name: "Plan B gestión de deuda",
      classesPerWeek: 5,
      durationDays: 30,
      priceRegular: PRICE_B,
      priceZero: 8000,
    });
    planBId = planB.id;
    const member = await createMember(app);
    memberId = member.id;
  });

  async function tokenFor(role: "coach" | "gestion") {
    const email = `${role}-assigndebt@test.local`;
    await createStaffUser(app, {
      email,
      password: "pass123456",
      firstName: role,
      lastName: "AssignDebt",
      role,
      branchId: 1,
    });
    return getAuthToken(app, email, "pass123456");
  }

  async function changePlan(token: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/change-plan`,
      headers: { authorization: `Bearer ${token}` },
      payload: {
        planId: planBId,
        branchId: 1,
        startDate: todayStr(),
        priceTypeApplied: "regular",
        paymentMethod: "cash",
        ...payload,
      },
    });
  }

  /** Alta del plan A pagada completa, lista para cambiar. */
  async function assignPlanAPaid(): Promise<number> {
    const res = await assignPlan(app, adminToken, memberId, {
      planId: planAId,
      startDate: todayStr(),
    });
    expect(res.statusCode).toBe(201);
    return res.body.id as number;
  }

  async function forceClassesRemaining(subId: number, n: number) {
    await app.db
      .update(schema.subscriptions)
      .set({ classesRemaining: n })
      .where(
        and(
          eq(schema.subscriptions.tenantId, TENANT_TEMPLO),
          eq(schema.subscriptions.id, subId),
        ),
      );
  }

  async function balanceOf(subId: number) {
    const [bal] = await app.db
      .select()
      .from(schema.balances)
      .where(
        and(
          tenantWhere(schema.balances, TEMPLO_CTX),
          eq(schema.balances.memberId, memberId),
          eq(schema.balances.targetKind, "subscription"),
          eq(schema.balances.targetId, subId),
        ),
      )
      .limit(1);
    return bal;
  }

  async function managementRows(balanceId: number) {
    return app.db
      .select()
      .from(schema.debtManagement)
      .where(
        and(
          tenantWhere(schema.debtManagement, TEMPLO_CTX),
          eq(schema.debtManagement.balanceId, balanceId),
        ),
      );
  }

  async function allManagementRows() {
    return app.db
      .select()
      .from(schema.debtManagement)
      .where(tenantWhere(schema.debtManagement, TEMPLO_CTX));
  }

  async function memberSubs() {
    return app.db
      .select()
      .from(schema.subscriptions)
      .where(
        and(
          eq(schema.subscriptions.tenantId, TENANT_TEMPLO),
          eq(schema.subscriptions.userId, memberId),
        ),
      );
  }

  describe("Cargar plan", () => {
    it("1. parcial con promesa y modo → fila en debt_management y el reporte de Deudas la muestra", async () => {
      const promise = dateOffsetStr(7);
      const res = await assignPlan(app, adminToken, memberId, {
        planId: planAId,
        amountReceived: 3000,
        promisedPaymentDate: promise,
        debtPaymentMethod: "transfer",
      });
      expect(res.statusCode).toBe(201);
      const subId = res.body.id as number;

      const bal = await balanceOf(subId);
      expect(bal?.amount).toBe(PRICE_A - 3000);

      const rows = await managementRows(bal.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].promisedPaymentDate).toBe(promise);
      expect(rows[0].paymentMethod).toBe("transfer");
      expect(rows[0].status).toBe("activa");
      expect(rows[0].updatedBy).not.toBeNull();

      const debts = await app.inject({
        method: "GET",
        url: `${REPORTS_URL}/outstanding-balances`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      expect(debts.statusCode).toBe(200);
      const row = (
        debts.json() as { rows: Array<Record<string, unknown>> }
      ).rows.find((r) => r.balanceId === bal.id);
      expect(row?.promisedPaymentDate).toBe(promise);
      expect(row?.paymentMethod).toBe("transfer");
    });

    it("2. monto recibido 0 (todo el plan queda como deuda) con solo la promesa → fila con modo null", async () => {
      const promise = dateOffsetStr(10);
      const res = await assignPlan(app, adminToken, memberId, {
        planId: planAId,
        amountReceived: 0,
        promisedPaymentDate: promise,
      });
      expect(res.statusCode).toBe(201);
      const bal = await balanceOf(res.body.id as number);
      expect(bal?.amount).toBe(PRICE_A);
      const rows = await managementRows(bal.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].promisedPaymentDate).toBe(promise);
      expect(rows[0].paymentMethod).toBeNull();
    });

    it("3. cobro total con los campos → 201 y SIN fila en debt_management (se ignoran)", async () => {
      const res = await assignPlan(app, adminToken, memberId, {
        planId: planAId,
        amountReceived: PRICE_A,
        promisedPaymentDate: dateOffsetStr(7),
        debtPaymentMethod: "cash",
      });
      expect(res.statusCode).toBe(201);
      const bal = await balanceOf(res.body.id as number);
      expect(bal?.amount ?? 0).toBe(0);
      expect(await allManagementRows()).toHaveLength(0);
    });

    it("4. sin los campos, cobro parcial → deuda sin fila en debt_management (como siempre)", async () => {
      const res = await assignPlan(app, adminToken, memberId, {
        planId: planAId,
        amountReceived: 3000,
      });
      expect(res.statusCode).toBe(201);
      const bal = await balanceOf(res.body.id as number);
      expect(bal?.amount).toBe(PRICE_A - 3000);
      expect(await allManagementRows()).toHaveLength(0);
    });

    describe("5. permisos", () => {
      it("coach con los campos → 403 y NO se cargó el plan", async () => {
        const token = await tokenFor("coach");
        const res = await assignPlan(app, token, memberId, {
          planId: planAId,
          amountReceived: 3000,
          promisedPaymentDate: dateOffsetStr(7),
        });
        expect(res.statusCode).toBe(403);
        expect(String(res.body.message ?? "")).toMatch(/cargar un plan/i);
        expect(await memberSubs()).toHaveLength(0);
        expect(await allManagementRows()).toHaveLength(0);
      });

      it("coach con solo el modo → 403", async () => {
        const token = await tokenFor("coach");
        const res = await assignPlan(app, token, memberId, {
          planId: planAId,
          amountReceived: 3000,
          debtPaymentMethod: "cash",
        });
        expect(res.statusCode).toBe(403);
      });

      it("coach sin los campos (o en null) → carga como siempre", async () => {
        const token = await tokenFor("coach");
        const res = await assignPlan(app, token, memberId, {
          planId: planAId,
          amountReceived: 3000,
          promisedPaymentDate: null,
          debtPaymentMethod: null,
        });
        expect(res.statusCode).toBe(201);
        expect(await allManagementRows()).toHaveLength(0);
      });

      it("gestión con los campos → 201 y fila creada", async () => {
        const token = await tokenFor("gestion");
        const res = await assignPlan(app, token, memberId, {
          planId: planAId,
          amountReceived: 3000,
          debtPaymentMethod: "card",
        });
        expect(res.statusCode).toBe(201);
        const bal = await balanceOf(res.body.id as number);
        const rows = await managementRows(bal.id);
        expect(rows).toHaveLength(1);
        expect(rows[0].paymentMethod).toBe("card");
      });
    });

    describe("6. validación del body", () => {
      it("fecha con formato inválido → 400 y no se carga el plan", async () => {
        for (const bad of ["07/12/2026", "2026-13-45", "mañana"]) {
          const res = await assignPlan(app, adminToken, memberId, {
            planId: planAId,
            amountReceived: 3000,
            promisedPaymentDate: bad,
          });
          expect(res.statusCode).toBe(400);
        }
        expect(await memberSubs()).toHaveLength(0);
      });

      it("modo fuera del enum (direct_debit) → 400", async () => {
        const res = await assignPlan(app, adminToken, memberId, {
          planId: planAId,
          amountReceived: 3000,
          debtPaymentMethod: "direct_debit",
        });
        expect(res.statusCode).toBe(400);
      });
    });
  });

  describe("Cambiar plan", () => {
    it("7. cambio inmediato parcial con promesa y modo → fila sobre la deuda de la sub NUEVA", async () => {
      const oldSubId = await assignPlanAPaid();
      await forceClassesRemaining(oldSubId, 6);

      const promise = dateOffsetStr(7);
      const res = await changePlan(adminToken, {
        amountReceived: CHANGE_NOW_NET - 5000,
        promisedPaymentDate: promise,
        debtPaymentMethod: "transfer",
      });
      expect(res.statusCode).toBe(201);
      const newSubId = (res.json() as { id: number }).id;
      expect(newSubId).not.toBe(oldSubId);

      const bal = await balanceOf(newSubId);
      expect(bal?.amount).toBe(5000);
      const rows = await managementRows(bal.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].promisedPaymentDate).toBe(promise);
      expect(rows[0].paymentMethod).toBe("transfer");
      // Única fila: nada quedó colgado de la sub vieja (pagada completa).
      expect(await allManagementRows()).toHaveLength(1);
    });

    it("8. cambio al vencer (programado) parcial con promesa → fila creada", async () => {
      await assignPlanAPaid();
      const promise = dateOffsetStr(20);
      const res = await changePlan(adminToken, {
        startMode: "after_current",
        amountReceived: 2000,
        promisedPaymentDate: promise,
      });
      expect(res.statusCode).toBe(201);
      const body = res.json() as { id: number; status: string };
      expect(body.status).toBe("scheduled");

      const bal = await balanceOf(body.id);
      expect(bal?.amount).toBe(PRICE_B - 2000);
      const rows = await managementRows(bal.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].promisedPaymentDate).toBe(promise);
      expect(rows[0].paymentMethod).toBeNull();
    });

    it("9. cambio con cobro total y los campos → 201 y sin fila", async () => {
      const oldSubId = await assignPlanAPaid();
      await forceClassesRemaining(oldSubId, 6);
      const res = await changePlan(adminToken, {
        amountReceived: CHANGE_NOW_NET,
        promisedPaymentDate: dateOffsetStr(7),
        debtPaymentMethod: "cash",
      });
      expect(res.statusCode).toBe(201);
      expect(await allManagementRows()).toHaveLength(0);
    });

    it("10. coach con los campos → 403 y el plan original sigue activo", async () => {
      const oldSubId = await assignPlanAPaid();
      const token = await tokenFor("coach");
      const res = await changePlan(token, {
        amountReceived: 1000,
        promisedPaymentDate: dateOffsetStr(7),
      });
      expect(res.statusCode).toBe(403);
      expect((res.json() as { message?: string }).message ?? "").toMatch(
        /cambiar de plan/i,
      );
      const subs = await memberSubs();
      expect(subs).toHaveLength(1);
      expect(subs[0].id).toBe(oldSubId);
      expect(subs[0].status).toBe("active");
      expect(await allManagementRows()).toHaveLength(0);
    });
  });
});
