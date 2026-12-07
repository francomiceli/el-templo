/**
 * Renovar con gestión de la deuda: promesa de pago y modo de pago del saldo.
 *
 * Pedido de gestión: al renovar con cobro parcial poder cargar, en el mismo
 * acto, la "Promesa de pago" y el "Modo de pago" del saldo (los campos de
 * `debt_management` que hoy solo se completan en Deudas).
 *
 * Cobertura:
 *   1. Parcial + promesa + modo → fila en `debt_management` y el reporte de
 *      Deudas la muestra con esos valores.
 *   2. Solo promesa → modo null. Solo modo → promesa null.
 *   3. Monto recibido 0 (toda la renovación queda como deuda) → fila creada.
 *   4. Cobro total / precio 0 con los campos → 201 y SIN fila (se ignoran).
 *   5. Sin los campos, cobro parcial → sin fila (comportamiento de siempre).
 *   6. Coach / recepción con los campos → 403 y NO se renovó nada; sin los
 *      campos renuevan como siempre. Gestión sí puede.
 *   7. Formato de fecha inválido / modo fuera del enum → 400.
 *   8. El PATCH de Deudas sobre esa deuda sigue andando (sin fila duplicada).
 *   + Fecha pasada: se acepta (mismas reglas que el PATCH de Deudas).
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

const PRICE = 10000;

describe("Renovar — gestión de la deuda (promesa y modo de pago)", () => {
  let app: FastifyInstance;
  let adminToken: string;
  let planId: number;
  let memberId: number;
  let oldSubId: number;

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
    const plan = await createPlan(app, adminToken, {
      name: "Renovación con gestión de deuda",
      classesPerWeek: 3,
      durationDays: 30,
      priceRegular: PRICE,
      priceZero: 5000,
    });
    planId = plan.id;
    const member = await createMember(app);
    memberId = member.id;
    const assigned = await assignPlan(app, adminToken, memberId, {
      planId,
      startDate: todayStr(),
    });
    expect(assigned.statusCode).toBe(201);
    oldSubId = assigned.body.id as number;
  });

  async function tokenFor(role: "coach" | "recepcion" | "gestion") {
    const email = `${role}-renewdebt@test.local`;
    await createStaffUser(app, {
      email,
      password: "pass123456",
      firstName: role,
      lastName: "RenewDebt",
      role,
      branchId: 1,
    });
    return getAuthToken(app, email, "pass123456");
  }

  async function renew(token: string, payload: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${memberId}/subscription/renew`,
      headers: { authorization: `Bearer ${token}` },
      payload: { paymentMethod: "cash", ...payload },
    });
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

  async function listDebts(
    token: string,
  ): Promise<Array<Record<string, unknown>>> {
    const res = await app.inject({
      method: "GET",
      url: `${REPORTS_URL}/outstanding-balances`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.statusCode).toBe(200);
    return (res.json() as { rows: Array<Record<string, unknown>> }).rows;
  }

  it("1. parcial con promesa y modo → fila en debt_management y el reporte de Deudas la muestra", async () => {
    const promise = dateOffsetStr(7);
    const res = await renew(adminToken, {
      amountReceived: 3000,
      promisedPaymentDate: promise,
      debtPaymentMethod: "transfer",
    });
    expect(res.statusCode).toBe(201);
    const newSubId = (res.json() as { id: number }).id;

    const bal = await balanceOf(newSubId);
    expect(bal?.amount).toBe(PRICE - 3000);

    const rows = await managementRows(bal.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].promisedPaymentDate).toBe(promise);
    expect(rows[0].paymentMethod).toBe("transfer");
    expect(rows[0].status).toBe("activa");
    expect(rows[0].notes).toBeNull();
    // Auditoría: quién la cargó (el owner del token).
    expect(rows[0].updatedBy).not.toBeNull();

    const debts = await listDebts(adminToken);
    const row = debts.find((r) => r.balanceId === bal.id);
    expect(row).toBeTruthy();
    expect(row?.promisedPaymentDate).toBe(promise);
    expect(row?.paymentMethod).toBe("transfer");
  });

  it("2a. solo promesa → modo null", async () => {
    const promise = dateOffsetStr(5);
    const res = await renew(adminToken, {
      amountReceived: 2000,
      promisedPaymentDate: promise,
    });
    expect(res.statusCode).toBe(201);
    const bal = await balanceOf((res.json() as { id: number }).id);
    const rows = await managementRows(bal.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].promisedPaymentDate).toBe(promise);
    expect(rows[0].paymentMethod).toBeNull();
  });

  it("2b. solo modo → promesa null", async () => {
    const res = await renew(adminToken, {
      amountReceived: 2000,
      debtPaymentMethod: "card",
    });
    expect(res.statusCode).toBe(201);
    const bal = await balanceOf((res.json() as { id: number }).id);
    const rows = await managementRows(bal.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].paymentMethod).toBe("card");
    expect(rows[0].promisedPaymentDate).toBeNull();
  });

  it("2c. los dos en null explícito → equivale a no mandarlos (sin fila)", async () => {
    const res = await renew(adminToken, {
      amountReceived: 2000,
      promisedPaymentDate: null,
      debtPaymentMethod: null,
    });
    expect(res.statusCode).toBe(201);
    const bal = await balanceOf((res.json() as { id: number }).id);
    expect(bal.amount).toBe(PRICE - 2000);
    expect(await allManagementRows()).toHaveLength(0);
  });

  it("3. monto recibido 0 (toda la renovación queda como deuda) con ambos campos → fila creada", async () => {
    const promise = dateOffsetStr(10);
    const res = await renew(adminToken, {
      amountReceived: 0,
      promisedPaymentDate: promise,
      debtPaymentMethod: "cash",
    });
    expect(res.statusCode).toBe(201);
    const newSubId = (res.json() as { id: number }).id;

    const bal = await balanceOf(newSubId);
    expect(bal?.amount).toBe(PRICE);
    const rows = await managementRows(bal.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].promisedPaymentDate).toBe(promise);
    expect(rows[0].paymentMethod).toBe("cash");
  });

  it("4a. cobro total con los campos → 201 y SIN fila en debt_management (se ignoran)", async () => {
    const res = await renew(adminToken, {
      amountReceived: PRICE,
      promisedPaymentDate: dateOffsetStr(7),
      debtPaymentMethod: "transfer",
    });
    expect(res.statusCode).toBe(201);
    const newSubId = (res.json() as { id: number }).id;

    const bal = await balanceOf(newSubId);
    expect(bal?.amount ?? 0).toBe(0);
    expect(await allManagementRows()).toHaveLength(0);
  });

  it("4b. cobro total por omisión de amountReceived con los campos → 201 y sin fila", async () => {
    const res = await renew(adminToken, {
      promisedPaymentDate: dateOffsetStr(7),
      debtPaymentMethod: "transfer",
    });
    expect(res.statusCode).toBe(201);
    expect(await allManagementRows()).toHaveLength(0);
  });

  it("4c. precio 0 (override a $0, sin saldo) con los campos → 201 y sin fila", async () => {
    const res = await renew(adminToken, {
      priceOverrideAmount: 0,
      priceOverrideReason: "Bonificada por gestión",
      promisedPaymentDate: dateOffsetStr(7),
      debtPaymentMethod: "cash",
    });
    expect(res.statusCode).toBe(201);
    const body = res.json() as { id: number; pricePaid: number };
    expect(body.pricePaid).toBe(0);
    expect(await balanceOf(body.id)).toBeUndefined();
    expect(await allManagementRows()).toHaveLength(0);
  });

  it("5. sin los campos, cobro parcial → balance sin fila en debt_management (como hoy)", async () => {
    const res = await renew(adminToken, { amountReceived: 3000 });
    expect(res.statusCode).toBe(201);
    const bal = await balanceOf((res.json() as { id: number }).id);
    expect(bal?.amount).toBe(PRICE - 3000);
    expect(await allManagementRows()).toHaveLength(0);

    const debts = await listDebts(adminToken);
    const row = debts.find((r) => r.balanceId === bal.id);
    expect(row?.promisedPaymentDate).toBeNull();
    expect(row?.paymentMethod).toBeNull();
  });

  it("promesa con fecha pasada se acepta (mismas reglas que el PATCH de Deudas)", async () => {
    const past = dateOffsetStr(-3);
    const res = await renew(adminToken, {
      amountReceived: 3000,
      promisedPaymentDate: past,
    });
    expect(res.statusCode).toBe(201);
    const bal = await balanceOf((res.json() as { id: number }).id);
    const rows = await managementRows(bal.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].promisedPaymentDate).toBe(past);
  });

  describe("6. permisos", () => {
    for (const role of ["coach", "recepcion"] as const) {
      it(`${role} con los campos → 403 y NO se renovó (sin sub nueva, sin transacción, sin balance)`, async () => {
        const token = await tokenFor(role);
        const res = await renew(token, {
          amountReceived: 3000,
          promisedPaymentDate: dateOffsetStr(7),
          debtPaymentMethod: "transfer",
        });
        expect(res.statusCode).toBe(403);
        expect((res.json() as { message?: string }).message ?? "").toMatch(
          /rol/i,
        );

        const subs = await app.db
          .select()
          .from(schema.subscriptions)
          .where(
            and(
              eq(schema.subscriptions.tenantId, TENANT_TEMPLO),
              eq(schema.subscriptions.userId, memberId),
            ),
          );
        expect(subs).toHaveLength(1);
        expect(subs[0].id).toBe(oldSubId);

        // Solo queda el cobro del alta (pago total): la renovación no escribió.
        const txs = await app.db
          .select()
          .from(schema.financialTransactions)
          .where(
            and(
              tenantWhere(schema.financialTransactions, TEMPLO_CTX),
              eq(schema.financialTransactions.memberId, memberId),
            ),
          );
        expect(txs).toHaveLength(1);

        const balances = await app.db
          .select()
          .from(schema.balances)
          .where(
            and(
              tenantWhere(schema.balances, TEMPLO_CTX),
              eq(schema.balances.memberId, memberId),
              eq(schema.balances.targetKind, "subscription"),
            ),
          );
        expect(balances.every((b) => b.amount <= 0)).toBe(true);
        expect(await allManagementRows()).toHaveLength(0);
      });

      it(`${role} con solo uno de los campos → 403`, async () => {
        const token = await tokenFor(role);
        const res = await renew(token, {
          amountReceived: 3000,
          debtPaymentMethod: "cash",
        });
        expect(res.statusCode).toBe(403);
      });

      it(`${role} sin los campos → renueva como hoy (201, saldo sin gestión)`, async () => {
        const token = await tokenFor(role);
        const res = await renew(token, { amountReceived: 3000 });
        expect(res.statusCode).toBe(201);
        const bal = await balanceOf((res.json() as { id: number }).id);
        expect(bal?.amount).toBe(PRICE - 3000);
        expect(await allManagementRows()).toHaveLength(0);
      });

      it(`${role} con los campos en null explícito → renueva como hoy`, async () => {
        const token = await tokenFor(role);
        const res = await renew(token, {
          amountReceived: 3000,
          promisedPaymentDate: null,
          debtPaymentMethod: null,
        });
        expect(res.statusCode).toBe(201);
      });
    }

    it("gestión con los campos → 201 y fila creada con su autoría", async () => {
      const token = await tokenFor("gestion");
      const res = await renew(token, {
        amountReceived: 3000,
        promisedPaymentDate: dateOffsetStr(7),
        debtPaymentMethod: "card",
      });
      expect(res.statusCode).toBe(201);
      const bal = await balanceOf((res.json() as { id: number }).id);
      const rows = await managementRows(bal.id);
      expect(rows).toHaveLength(1);
      expect(rows[0].paymentMethod).toBe("card");

      const [gestionUser] = await app.db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(
          and(
            tenantWhere(schema.users, TEMPLO_CTX),
            eq(schema.users.email, "gestion-renewdebt@test.local"),
          ),
        )
        .limit(1);
      expect(rows[0].updatedBy).toBe(gestionUser.id);
    });
  });

  describe("7. validación del body", () => {
    it("fecha con formato inválido → 400 y no se renueva", async () => {
      for (const bad of ["07/12/2026", "2026-13-45", "mañana"]) {
        const res = await renew(adminToken, {
          amountReceived: 3000,
          promisedPaymentDate: bad,
        });
        expect(res.statusCode).toBe(400);
      }
      const subs = await app.db
        .select()
        .from(schema.subscriptions)
        .where(
          and(
            eq(schema.subscriptions.tenantId, TENANT_TEMPLO),
            eq(schema.subscriptions.userId, memberId),
          ),
        );
      expect(subs).toHaveLength(1);
    });

    it("fecha con un tipo que no se puede convertir a texto → 400", async () => {
      const res = await renew(adminToken, {
        amountReceived: 3000,
        promisedPaymentDate: { dia: "lunes" },
      });
      expect(res.statusCode).toBe(400);
    });

    it("modo fuera del enum (direct_debit) → 400", async () => {
      const res = await renew(adminToken, {
        amountReceived: 3000,
        debtPaymentMethod: "direct_debit",
      });
      expect(res.statusCode).toBe(400);
    });

    it("modo con un tipo que no se puede convertir a texto → 400", async () => {
      const res = await renew(adminToken, {
        amountReceived: 3000,
        debtPaymentMethod: ["cash", "card"],
      });
      expect(res.statusCode).toBe(400);
    });
  });

  it("8. después de renovar con promesa, el PATCH de Deudas sigue andando (sin fila duplicada)", async () => {
    const promise = dateOffsetStr(7);
    const res = await renew(adminToken, {
      amountReceived: 3000,
      promisedPaymentDate: promise,
      debtPaymentMethod: "transfer",
    });
    expect(res.statusCode).toBe(201);
    const bal = await balanceOf((res.json() as { id: number }).id);

    // PATCH parcial: solo notas — promesa y modo cargados al renovar se conservan.
    const patchNotes = await app.inject({
      method: "PATCH",
      url: `${REPORTS_URL}/outstanding-balances/${bal.id}/management`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { notes: "Llamó para confirmar" },
    });
    expect(patchNotes.statusCode).toBe(200);
    const afterNotes = patchNotes.json() as {
      promisedPaymentDate: string | null;
      paymentMethod: string | null;
      notes: string | null;
    };
    expect(afterNotes.promisedPaymentDate).toBe(promise);
    expect(afterNotes.paymentMethod).toBe("transfer");
    expect(afterNotes.notes).toBe("Llamó para confirmar");

    // PATCH que pisa la promesa y el modo.
    const newPromise = dateOffsetStr(14);
    const patchPromise = await app.inject({
      method: "PATCH",
      url: `${REPORTS_URL}/outstanding-balances/${bal.id}/management`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { promisedPaymentDate: newPromise, paymentMethod: "cash" },
    });
    expect(patchPromise.statusCode).toBe(200);

    const rows = await managementRows(bal.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].promisedPaymentDate).toBe(newPromise);
    expect(rows[0].paymentMethod).toBe("cash");
    expect(rows[0].notes).toBe("Llamó para confirmar");
  });
});
