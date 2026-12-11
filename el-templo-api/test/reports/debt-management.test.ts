/**
 * Gestión de deudas (brief-fran-reporte-deudas) — integration tests.
 *
 * Coverage:
 *   - PATCH /outstanding-balances/:balanceId/management
 *     · RBAC: coach 403, gestion/owner 200.
 *     · Upsert: create with promesa+notas, then partial PATCH (status only)
 *       preserves the other fields; null borra la promesa.
 *     · 404 for a nonexistent balanceId.
 *   - GET /outstanding-balances gestión layer:
 *     · Default listing = activas only; gestión fields defaulted.
 *     · status=incobrable / status=cobrada filters (cobrada relaja amount>0).
 *     · statusTotals: cobrable vs incobrable por moneda.
 *     · promise=con/sin/vencida.
 *     · lastAttendanceAt + minDaysSinceAttendance (nunca asistió = fantasma).
 *     · sortBy=amount DESC.
 *   - Auto-cobrada: BalanceService.applyDelta saldando la deuda flips la
 *     gestión a 'cobrada'; el void que la re-abre la devuelve a 'activa'.
 *
 * Runs against the per-worker test MySQL database (eltemplo_test_<POOL_ID>).
 */

import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { eq, and } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { Workbook } from "exceljs";
import {
  createTestApp,
  cleanAllTestData,
  createStaffUser,
  getAuthToken,
  registerUser,
} from "../helpers";
import * as schema from "../../src/db/schema";
import { BalanceService } from "../../src/modules/finance/balance-service";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import type {
  FinancialTransactionRow,
  TransactionLinkRow,
} from "../../src/modules/finance/types";
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";

const REPORTS_URL = "/api/admin/reports";

// El gimnasio sale del fixture, nunca de un `1` a mano (T-172-09-04).
const TEMPLO_CTX = { tenantId: TENANT_TEMPLO };

interface Ctx {
  arBranchId: number;
  ownerToken: string;
  ownerId: number;
  gestionArToken: string;
  coachToken: string;
  planArId: number;
}

function nextSuffix(prefix: string): string {
  const t = Date.now().toString(36).slice(-5);
  const r = Math.floor(Math.random() * 1000)
    .toString(36)
    .padStart(2, "0");
  return `${prefix}${t}${r}`;
}

function dateOffset(days: number): string {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

async function seedBase(app: FastifyInstance): Promise<Ctx> {
  const [ar] = await app.db
    .insert(schema.branches)
    .values({
      name: "AR-MDP-DM1",
      code: nextSuffix("DM"),
      country: "AR",
      isVirtual: false,
      isActive: true,
    })
    .$returningId();

  const ownerToken = await getAuthToken(app, "admin@test.com", "adminpass123");
  const [ownerRow] = await app.db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(
      and(
        tenantWhere(schema.users, TEMPLO_CTX),
        eq(schema.users.email, "admin@test.com"),
      ),
    )
    .limit(1);

  await createStaffUser(app, {
    email: "gestion-dm@test.local",
    password: "pass123456",
    firstName: "Gestion",
    lastName: "DM",
    role: "gestion",
    branchId: ar.id,
  });
  const gestionArToken = await getAuthToken(
    app,
    "gestion-dm@test.local",
    "pass123456",
  );

  await createStaffUser(app, {
    email: "coach-dm@test.local",
    password: "pass123456",
    firstName: "Coach",
    lastName: "DM",
    role: "coach",
    branchId: ar.id,
  });
  const coachToken = await getAuthToken(
    app,
    "coach-dm@test.local",
    "pass123456",
  );

  const [plan] = await app.db
    .insert(schema.subscriptionPlans)
    .values({
      name: "Plan DM Mensual",
      planTier: "flex",
      bookingMode: "flexible",
      planCategory: "presencial",
      priceRegular: 50000,
      priceZero: 0,
      durationDays: 30,
      classesPerWeek: 3,
      currency: "ARS",
    })
    .$returningId();

  return {
    arBranchId: ar.id,
    ownerToken,
    ownerId: ownerRow.id,
    gestionArToken,
    coachToken,
    planArId: plan.id,
  };
}

/** Seed member + active subscription + balances row (deuda). */
async function seedDebt(opts: {
  app: FastifyInstance;
  ctx: Ctx;
  amount: number;
  firstName?: string;
  lastName?: string;
  createdOffsetDays?: number;
  /** Inicio de la membresía relativo a hoy (default -10). */
  startOffsetDays?: number;
}): Promise<{ memberId: number; subscriptionId: number; balanceId: number }> {
  const memberRes = await registerUser(opts.app, {
    email: `member-dm-${nextSuffix("M")}@test.local`,
    password: "pass123456",
    firstName: opts.firstName ?? "Deudor",
    lastName: opts.lastName ?? "Test",
    branchId: opts.ctx.arBranchId,
  });
  const memberId = (memberRes.user as { id: number }).id;

  const [sub] = await opts.app.db
    .insert(schema.subscriptions)
    .values({
      userId: memberId,
      planId: opts.ctx.planArId,
      branchId: opts.ctx.arBranchId,
      status: (opts.startOffsetDays ?? -10) > 0 ? "scheduled" : "active",
      startDate: dateOffset(opts.startOffsetDays ?? -10),
      endDate: null,
      pricePaid: opts.amount,
      currency: "ARS",
      priceTypeApplied: "regular",
    })
    .$returningId();

  const [bal] = await opts.app.db
    .insert(schema.balances)
    .values(
      tenantValues(TEMPLO_CTX, {
        memberId,
        targetKind: "subscription",
        targetId: sub.id,
        currency: "ARS",
        amount: opts.amount,
        createdAt: new Date(
          dateOffset(opts.createdOffsetDays ?? -10) + "T00:00:00Z",
        ),
      }),
    )
    .$returningId();

  return { memberId, subscriptionId: sub.id, balanceId: bal.id };
}

/**
 * Cobro suelto huérfano (target_kind='debt_balance', sin membresía): alcanza
 * para el listado, que lo muestra como "Saldo a regularizar".
 */
async function seedLooseDebt(opts: {
  app: FastifyInstance;
  ctx: Ctx;
  amount: number;
  firstName: string;
}): Promise<{ balanceId: number }> {
  const memberRes = await registerUser(opts.app, {
    email: `member-dm-${nextSuffix("L")}@test.local`,
    password: "pass123456",
    firstName: opts.firstName,
    lastName: "Test",
    branchId: opts.ctx.arBranchId,
  });
  const memberId = (memberRes.user as { id: number }).id;
  const [bal] = await opts.app.db
    .insert(schema.balances)
    .values(
      tenantValues(TEMPLO_CTX, {
        memberId,
        targetKind: "debt_balance",
        targetId: 900000 + Math.floor(Math.random() * 99999),
        currency: "ARS",
        amount: opts.amount,
        createdAt: new Date(dateOffset(-30) + "T00:00:00Z"),
      }),
    )
    .$returningId();
  return { balanceId: bal.id };
}

async function patchManagement(
  app: FastifyInstance,
  token: string,
  balanceId: number,
  body: Record<string, unknown>,
): Promise<{ statusCode: number; json: () => unknown }> {
  const res = await app.inject({
    method: "PATCH",
    url: `${REPORTS_URL}/outstanding-balances/${balanceId}/management`,
    headers: { authorization: `Bearer ${token}` },
    payload: body,
  });
  return res;
}

async function listDebts(
  app: FastifyInstance,
  token: string,
  query = "",
): Promise<{
  rows: Array<Record<string, unknown>>;
  total: number;
  statusTotals: {
    cobrable: Record<string, number>;
    incobrable: Record<string, number>;
  };
}> {
  const res = await app.inject({
    method: "GET",
    url: `${REPORTS_URL}/outstanding-balances${query}`,
    headers: { authorization: `Bearer ${token}` },
  });
  expect(res.statusCode).toBe(200);
  return res.json();
}

async function clearLedger(app: FastifyInstance): Promise<void> {
  const conn = await app.dbPool.getConnection();
  try {
    await conn.query("SET FOREIGN_KEY_CHECKS=0");
    // 172-15: los DELETE crudos se ACOTAN al gimnasio. Corren sobre una conexion
    // cruda de `app.dbPool` —una de las tres puertas que el sentinel intercepta—,
    // asi que sin `tenant_id` hacen throw con `finance` en TENANT_STRICT_MODULES.
    await conn.query("DELETE FROM `debt_management` WHERE tenant_id = ?", [
      TENANT_TEMPLO,
    ]);
    await conn.query("DELETE FROM `transaction_links` WHERE tenant_id = ?", [
      TENANT_TEMPLO,
    ]);
    await conn.query(
      "DELETE FROM `financial_transactions` WHERE tenant_id = ?",
      [TENANT_TEMPLO],
    );
    await conn.query("DELETE FROM `balances` WHERE tenant_id = ?", [
      TENANT_TEMPLO,
    ]);
    await conn.query("SET FOREIGN_KEY_CHECKS=1");
  } finally {
    conn.release();
  }
}

describe("Gestión de deudas — PATCH management + filtros del listado", () => {
  let app: FastifyInstance;
  const ctx = {} as Ctx;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    await clearLedger(app);
    Object.assign(ctx, await seedBase(app));
  });

  // ─── PATCH RBAC + upsert ───────────────────────────────────────────────────

  it("PATCH: coach recibe 403 (guard CAJA_ROLES del plugin)", async () => {
    const { balanceId } = await seedDebt({ app, ctx, amount: 10000 });
    const res = await patchManagement(app, ctx.coachToken, balanceId, {
      status: "incobrable",
    });
    expect(res.statusCode).toBe(403);
  });

  it("PATCH: gestion crea la gestión con promesa + notas", async () => {
    const { balanceId } = await seedDebt({ app, ctx, amount: 10000 });
    const promise = dateOffset(3);
    const res = await patchManagement(app, ctx.gestionArToken, balanceId, {
      promisedPaymentDate: promise,
      notes: "hablé con ella, paga el viernes",
    });
    expect(res.statusCode).toBe(200);
    const body = res.json() as Record<string, unknown>;
    expect(body.balanceId).toBe(balanceId);
    expect(body.status).toBe("activa");
    expect(body.promisedPaymentDate).toBe(promise);
    expect(body.notes).toBe("hablé con ella, paga el viernes");
  });

  it("PATCH parcial: cambiar solo status preserva promesa y notas; null borra la promesa", async () => {
    const { balanceId } = await seedDebt({ app, ctx, amount: 10000 });
    const promise = dateOffset(3);
    await patchManagement(app, ctx.ownerToken, balanceId, {
      promisedPaymentDate: promise,
      notes: "nota original",
    });

    const res1 = await patchManagement(app, ctx.ownerToken, balanceId, {
      status: "incobrable",
    });
    const body1 = res1.json() as Record<string, unknown>;
    expect(body1.status).toBe("incobrable");
    expect(body1.promisedPaymentDate).toBe(promise);
    expect(body1.notes).toBe("nota original");

    const res2 = await patchManagement(app, ctx.ownerToken, balanceId, {
      promisedPaymentDate: null,
    });
    const body2 = res2.json() as Record<string, unknown>;
    expect(body2.promisedPaymentDate).toBeNull();
    expect(body2.status).toBe("incobrable");
  });

  // ─── Modo de pago (mig 0373) ───────────────────────────────────────────────

  it("modo de pago: sin elegir por defecto; se guarda, sobrevive a un PATCH parcial y null lo vuelve a vaciar", async () => {
    const { balanceId } = await seedDebt({ app, ctx, amount: 10000 });

    const before = await listDebts(app, ctx.ownerToken);
    const rowBefore = before.rows.find((r) => r.balanceId === balanceId);
    expect(rowBefore?.paymentMethod).toBeNull();

    const res1 = await patchManagement(app, ctx.gestionArToken, balanceId, {
      paymentMethod: "transfer",
    });
    expect(res1.statusCode).toBe(200);
    const body1 = res1.json() as Record<string, unknown>;
    expect(body1.paymentMethod).toBe("transfer");
    // Crear la gestión solo con el modo de pago no inventa promesa ni notas.
    expect(body1.promisedPaymentDate).toBeNull();
    expect(body1.notes).toBeNull();
    expect(body1.status).toBe("activa");

    const listed = await listDebts(app, ctx.ownerToken);
    const rowAfter = listed.rows.find((r) => r.balanceId === balanceId);
    expect(rowAfter?.paymentMethod).toBe("transfer");

    // PATCH de otro campo no pisa el modo de pago.
    const res2 = await patchManagement(app, ctx.ownerToken, balanceId, {
      promisedPaymentDate: dateOffset(2),
    });
    expect((res2.json() as Record<string, unknown>).paymentMethod).toBe(
      "transfer",
    );

    // Cambiar de opción.
    const res3 = await patchManagement(app, ctx.ownerToken, balanceId, {
      paymentMethod: "card",
    });
    expect((res3.json() as Record<string, unknown>).paymentMethod).toBe("card");

    // null = volver a "sin elegir", sin tocar la promesa.
    const res4 = await patchManagement(app, ctx.ownerToken, balanceId, {
      paymentMethod: null,
    });
    const body4 = res4.json() as Record<string, unknown>;
    expect(body4.paymentMethod).toBeNull();
    expect(body4.promisedPaymentDate).toBe(dateOffset(2));
  });

  it("modo de pago: un valor fuera de Tarjeta/Transferencia/Efectivo → 400 y no se guarda", async () => {
    const { balanceId } = await seedDebt({ app, ctx, amount: 10000 });
    for (const invalid of ["aura_credit", "cheque", "tarjeta", ""]) {
      const res = await patchManagement(app, ctx.ownerToken, balanceId, {
        paymentMethod: invalid,
      });
      expect(res.statusCode).toBe(400);
    }
    const [row] = await app.db
      .select()
      .from(schema.debtManagement)
      .where(
        and(
          tenantWhere(schema.debtManagement, TEMPLO_CTX),
          eq(schema.debtManagement.balanceId, balanceId),
        ),
      );
    // Ningún PATCH válido llegó: la gestión ni siquiera se creó.
    expect(row).toBeUndefined();
  });

  it("modo de pago: el Excel trae la columna 'Modo de pago' con la etiqueta en castellano", async () => {
    const elegido = await seedDebt({
      app,
      ctx,
      amount: 10000,
      firstName: "ConModo",
    });
    await seedDebt({ app, ctx, amount: 20000, firstName: "SinModo" });
    await patchManagement(app, ctx.ownerToken, elegido.balanceId, {
      paymentMethod: "cash",
    });

    const res = await app.inject({
      method: "GET",
      url: `${REPORTS_URL}/outstanding-balances/export`,
      headers: { authorization: `Bearer ${ctx.ownerToken}` },
    });
    expect(res.statusCode).toBe(200);

    const wb = new Workbook();
    await wb.xlsx.load(
      res.rawPayload as unknown as Parameters<typeof wb.xlsx.load>[0],
    );
    const sheet = wb.getWorksheet("Deudas");
    expect(sheet).toBeDefined();
    if (!sheet) return;

    const headers = sheet.getRow(1).values as unknown[];
    const modoCol = headers.indexOf("Modo de pago");
    const miembroCol = headers.indexOf("Miembro");
    // Va justo después de "Promesa de pago".
    expect(modoCol).toBe(headers.indexOf("Promesa de pago") + 1);

    const byName = new Map<string, unknown>();
    for (let i = 2; i <= sheet.rowCount; i++) {
      const row = sheet.getRow(i);
      byName.set(
        String(row.getCell(miembroCol).value),
        row.getCell(modoCol).value,
      );
    }
    expect(byName.get("ConModo Test")).toBe("Efectivo");
    const vacio = byName.get("SinModo Test");
    expect(vacio === "" || vacio === null || vacio === undefined).toBe(true);
  });

  it("PATCH: 404 para un balanceId inexistente", async () => {
    const res = await patchManagement(app, ctx.ownerToken, 99999999, {
      status: "incobrable",
    });
    expect(res.statusCode).toBe(404);
  });

  // ─── Listado: estado + statusTotals ────────────────────────────────────────

  it("default: solo activas; campos de gestión defaulteados; incobrable sale del default y entra en su filtro", async () => {
    const a = await seedDebt({ app, ctx, amount: 10000, firstName: "Activa" });
    const b = await seedDebt({
      app,
      ctx,
      amount: 20000,
      firstName: "Fantasma",
    });

    await patchManagement(app, ctx.ownerToken, b.balanceId, {
      status: "incobrable",
    });

    const def = await listDebts(app, ctx.ownerToken);
    expect(def.total).toBe(1);
    const row = def.rows[0];
    expect(row.balanceId).toBe(a.balanceId);
    expect(row.status).toBe("activa");
    expect(row.promisedPaymentDate).toBeNull();
    expect(row.managementNotes).toBeNull();

    const inc = await listDebts(app, ctx.ownerToken, "?status=incobrable");
    expect(inc.total).toBe(1);
    expect(inc.rows[0].balanceId).toBe(b.balanceId);
    expect(inc.rows[0].status).toBe("incobrable");

    // statusTotals: cobrable vs incobrable por moneda, independiente del
    // filtro de estado aplicado.
    expect(def.statusTotals.cobrable.ARS).toBe(10000);
    expect(def.statusTotals.incobrable.ARS).toBe(20000);
    expect(inc.statusTotals.cobrable.ARS).toBe(10000);
    expect(inc.statusTotals.incobrable.ARS).toBe(20000);
  });

  it("status=cobrada: lista deudas saldadas (amount=0) marcadas cobradas", async () => {
    const a = await seedDebt({ app, ctx, amount: 10000 });
    // Saldar manualmente + marcar cobrada (el flujo auto lo cubre el test de
    // applyDelta más abajo).
    await app.db
      .update(schema.balances)
      .set({ amount: 0 })
      .where(
        and(
          tenantWhere(schema.balances, TEMPLO_CTX),
          eq(schema.balances.id, a.balanceId),
        ),
      );
    await patchManagement(app, ctx.ownerToken, a.balanceId, {
      status: "cobrada",
    });

    const def = await listDebts(app, ctx.ownerToken);
    expect(def.total).toBe(0);

    const cob = await listDebts(app, ctx.ownerToken, "?status=cobrada");
    expect(cob.total).toBe(1);
    expect(cob.rows[0].balanceId).toBe(a.balanceId);
    expect(cob.rows[0].amount).toBe(0);
  });

  // ─── Promesa de pago ───────────────────────────────────────────────────────

  it("promise=con/sin/vencida filtran por promesa", async () => {
    const conVigente = await seedDebt({ app, ctx, amount: 1000 });
    const conVencida = await seedDebt({ app, ctx, amount: 2000 });
    const sinPromesa = await seedDebt({ app, ctx, amount: 3000 });

    await patchManagement(app, ctx.ownerToken, conVigente.balanceId, {
      promisedPaymentDate: dateOffset(5),
    });
    await patchManagement(app, ctx.ownerToken, conVencida.balanceId, {
      promisedPaymentDate: dateOffset(-5),
    });

    const con = await listDebts(app, ctx.ownerToken, "?promise=con");
    expect(con.rows.map((r) => r.balanceId).sort()).toEqual(
      [conVigente.balanceId, conVencida.balanceId].sort(),
    );

    const sin = await listDebts(app, ctx.ownerToken, "?promise=sin");
    expect(sin.total).toBe(1);
    expect(sin.rows[0].balanceId).toBe(sinPromesa.balanceId);

    const vencida = await listDebts(app, ctx.ownerToken, "?promise=vencida");
    expect(vencida.total).toBe(1);
    expect(vencida.rows[0].balanceId).toBe(conVencida.balanceId);
  });

  // ─── Última asistencia ─────────────────────────────────────────────────────

  it("lastAttendanceAt + minDaysSinceAttendance separan activos de fantasmas (nunca asistió incluido)", async () => {
    const reciente = await seedDebt({ app, ctx, amount: 1000 });
    const abandonado = await seedDebt({ app, ctx, amount: 2000 });
    const nunca = await seedDebt({ app, ctx, amount: 3000 });

    await app.db.insert(schema.attendance).values([
      {
        memberId: reciente.memberId,
        branchId: ctx.arBranchId,
        sessionDate: dateOffset(-1),
        checkedInAt: new Date(dateOffset(-1) + "T12:00:00Z"),
        status: "confirmado",
        source: "qr",
      },
      {
        memberId: abandonado.memberId,
        branchId: ctx.arBranchId,
        sessionDate: dateOffset(-40),
        checkedInAt: new Date(dateOffset(-40) + "T12:00:00Z"),
        status: "confirmado",
        source: "qr",
      },
    ]);

    const all = await listDebts(app, ctx.ownerToken);
    const byId = new Map(all.rows.map((r) => [r.balanceId, r]));
    expect(byId.get(reciente.balanceId)?.lastAttendanceAt).toBe(dateOffset(-1));
    expect(byId.get(abandonado.balanceId)?.lastAttendanceAt).toBe(
      dateOffset(-40),
    );
    expect(byId.get(nunca.balanceId)?.lastAttendanceAt).toBeNull();

    const fantasmas = await listDebts(
      app,
      ctx.ownerToken,
      "?minDaysSinceAttendance=30",
    );
    expect(fantasmas.rows.map((r) => r.balanceId).sort()).toEqual(
      [abandonado.balanceId, nunca.balanceId].sort(),
    );
  });

  // ─── Orden ─────────────────────────────────────────────────────────────────

  it("sortBy=amount ordena por monto DESC", async () => {
    const chica = await seedDebt({ app, ctx, amount: 1000 });
    const grande = await seedDebt({ app, ctx, amount: 9000 });
    const media = await seedDebt({ app, ctx, amount: 5000 });

    const res = await listDebts(
      app,
      ctx.ownerToken,
      "?sortBy=amount&sortDir=desc",
    );
    expect(res.rows.map((r) => r.balanceId)).toEqual([
      grande.balanceId,
      media.balanceId,
      chica.balanceId,
    ]);
  });

  // ─── Días de membresía (pedido de recepción, 2026-12-11) ───────────────────

  it("membershipDays cuenta desde el inicio de la membresía, no desde el registro; negativo si no empezó; null en un cobro suelto", async () => {
    // Registrada hace 10 días, pero la membresía empezó hace 4.
    const empezada = await seedDebt({
      app,
      ctx,
      amount: 1000,
      createdOffsetDays: -10,
      startOffsetDays: -4,
    });
    // Renovación cargada por adelantado: registrada hace 2 días, empieza en 20.
    const adelantada = await seedDebt({
      app,
      ctx,
      amount: 2000,
      createdOffsetDays: -2,
      startOffsetDays: 20,
    });
    // Empieza hoy: 0 días, no "empieza en 0".
    const hoy = await seedDebt({
      app,
      ctx,
      amount: 3000,
      createdOffsetDays: 0,
      startOffsetDays: 0,
    });
    const suelta = await seedLooseDebt({
      app,
      ctx,
      amount: 4000,
      firstName: "Suelta",
    });

    const res = await listDebts(app, ctx.ownerToken);
    const byId = new Map(res.rows.map((r) => [r.balanceId, r]));

    expect(byId.get(empezada.balanceId)?.membershipDays).toBe(4);
    expect(byId.get(empezada.balanceId)?.ageInDays).toBe(10);
    expect(byId.get(adelantada.balanceId)?.membershipDays).toBe(-20);
    expect(byId.get(adelantada.balanceId)?.ageInDays).toBe(2);
    expect(byId.get(hoy.balanceId)?.membershipDays).toBe(0);
    // El campo viaja como null (el serializer no lo borra).
    const sueltaRow = byId.get(suelta.balanceId);
    expect(sueltaRow).toBeDefined();
    expect(sueltaRow && "membershipDays" in sueltaRow).toBe(true);
    expect(sueltaRow?.membershipDays).toBeNull();
  });

  it("sortBy=membershipDays: DESC pone primero a quien lleva más días; ASC a la que todavía no empezó; el cobro suelto queda último en los dos", async () => {
    const vieja = await seedDebt({
      app,
      ctx,
      amount: 1000,
      // Registrada hace poco pero con la membresía empezada hace mucho:
      // el orden por antigüedad la pondría al revés.
      createdOffsetDays: -1,
      startOffsetDays: -25,
    });
    const reciente = await seedDebt({
      app,
      ctx,
      amount: 2000,
      createdOffsetDays: -15,
      startOffsetDays: -3,
    });
    const futura = await seedDebt({
      app,
      ctx,
      amount: 3000,
      createdOffsetDays: -20,
      startOffsetDays: 10,
    });
    const suelta = await seedLooseDebt({
      app,
      ctx,
      amount: 4000,
      firstName: "Suelta",
    });

    const desc = await listDebts(
      app,
      ctx.ownerToken,
      "?sortBy=membershipDays&sortDir=desc",
    );
    expect(desc.rows.map((r) => r.balanceId)).toEqual([
      vieja.balanceId,
      reciente.balanceId,
      futura.balanceId,
      suelta.balanceId,
    ]);

    const asc = await listDebts(
      app,
      ctx.ownerToken,
      "?sortBy=membershipDays&sortDir=asc",
    );
    expect(asc.rows.map((r) => r.balanceId)).toEqual([
      futura.balanceId,
      reciente.balanceId,
      vieja.balanceId,
      suelta.balanceId,
    ]);
  });

  it("Excel: columna 'Días de membresía' junto a la antigüedad (número, 'Empieza en N días' o vacío)", async () => {
    await seedDebt({
      app,
      ctx,
      amount: 1000,
      firstName: "Empezada",
      startOffsetDays: -6,
    });
    await seedDebt({
      app,
      ctx,
      amount: 2000,
      firstName: "Adelantada",
      startOffsetDays: 20,
    });
    await seedDebt({
      app,
      ctx,
      amount: 2500,
      firstName: "Manana",
      startOffsetDays: 1,
    });
    await seedLooseDebt({ app, ctx, amount: 3000, firstName: "Suelta" });

    const res = await app.inject({
      method: "GET",
      url: `${REPORTS_URL}/outstanding-balances/export?sortBy=membershipDays`,
      headers: { authorization: `Bearer ${ctx.ownerToken}` },
    });
    expect(res.statusCode).toBe(200);

    const wb = new Workbook();
    await wb.xlsx.load(
      res.rawPayload as unknown as Parameters<typeof wb.xlsx.load>[0],
    );
    const sheet = wb.getWorksheet("Deudas");
    expect(sheet).toBeDefined();
    if (!sheet) return;

    const headers = sheet.getRow(1).values as unknown[];
    const diasCol = headers.indexOf("Días de membresía");
    const miembroCol = headers.indexOf("Miembro");
    expect(diasCol).toBe(headers.indexOf("Antigüedad (días)") + 1);

    const byName = new Map<string, unknown>();
    for (let i = 2; i <= sheet.rowCount; i++) {
      const row = sheet.getRow(i);
      byName.set(
        String(row.getCell(miembroCol).value),
        row.getCell(diasCol).value,
      );
    }
    expect(byName.get("Empezada Test")).toBe(6);
    expect(byName.get("Adelantada Test")).toBe("Empieza en 20 días");
    expect(byName.get("Manana Test")).toBe("Empieza mañana");
    const vacio = byName.get("Suelta Test");
    expect(vacio === "" || vacio === null || vacio === undefined).toBe(true);
  });

  // ─── Auto-cobrada (BalanceService.applyDelta) ──────────────────────────────

  it("auto-cobrada: saldar el balance flips la gestión a 'cobrada'; el void la devuelve a 'activa'", async () => {
    const debt = await seedDebt({ app, ctx, amount: 10000 });
    await patchManagement(app, ctx.ownerToken, debt.balanceId, {
      notes: "en gestión",
    });

    // Pago completo: inflow de 10000 linkeado a la suscripción.
    const [txIns] = await app.db
      .insert(schema.financialTransactions)
      .values(
        tenantValues(TEMPLO_CTX, {
          memberId: debt.memberId,
          kind: "debt_settlement",
          direction: "inflow",
          amount: 10000,
          currency: "ARS",
          paymentMethod: "cash",
          transactionDate: dateOffset(0),
          effectiveDate: dateOffset(0),
          branchId: ctx.arBranchId,
          recordedBy: ctx.ownerId,
        }),
      )
      .$returningId();
    await app.db.insert(schema.transactionLinks).values(
      tenantValues(TEMPLO_CTX, {
        transactionId: txIns.id,
        targetKind: "subscription",
        targetId: debt.subscriptionId,
        allocatedAmount: 10000,
      }),
    );

    const [txRow] = await app.db
      .select()
      .from(schema.financialTransactions)
      .where(
        and(
          tenantWhere(schema.financialTransactions, TEMPLO_CTX),
          eq(schema.financialTransactions.id, txIns.id),
        ),
      )
      .limit(1);
    const linkRows = await app.db
      .select()
      .from(schema.transactionLinks)
      .where(
        and(
          tenantWhere(schema.transactionLinks, TEMPLO_CTX),
          eq(schema.transactionLinks.transactionId, txIns.id),
        ),
      );

    const balanceService = new BalanceService(app.db, app.log);
    await app.db.transaction(async (tx) => {
      await balanceService.applyDelta(
        TEMPLO_CTX,
        tx,
        txRow as FinancialTransactionRow,
        linkRows as TransactionLinkRow[],
        1,
      );
    });

    const [dmAfterPay] = await app.db
      .select()
      .from(schema.debtManagement)
      .where(
        and(
          tenantWhere(schema.debtManagement, TEMPLO_CTX),
          eq(schema.debtManagement.balanceId, debt.balanceId),
        ),
      )
      .limit(1);
    expect(dmAfterPay.status).toBe("cobrada");
    expect(dmAfterPay.notes).toBe("en gestión");

    // Void del pago: la deuda vuelve a > 0 y la gestión a 'activa'.
    await app.db.transaction(async (tx) => {
      await balanceService.applyDelta(
        TEMPLO_CTX,
        tx,
        txRow as FinancialTransactionRow,
        linkRows as TransactionLinkRow[],
        -1,
      );
    });
    const [dmAfterVoid] = await app.db
      .select()
      .from(schema.debtManagement)
      .where(
        and(
          tenantWhere(schema.debtManagement, TEMPLO_CTX),
          eq(schema.debtManagement.balanceId, debt.balanceId),
        ),
      )
      .limit(1);
    expect(dmAfterVoid.status).toBe("activa");
  });
});
