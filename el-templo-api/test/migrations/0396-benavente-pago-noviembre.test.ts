/**
 * Migración 0396 (caso Claudia Benavente, 2026-12-23): restituye un cobro
 * anulado por error y salda la deuda de una renovación que nunca existió.
 *
 * La prueba arma el mismo estado por la API, reemplaza en el SQL los ids de
 * producción por los creados acá y corre el archivo.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { cleanAllTestData, createTestApp, getAuthToken } from "../helpers";
import {
  SUBSCRIPTIONS_URL,
  assignPlan,
  createMember,
  createPlan,
} from "../subscriptions/_helpers";

const RAW_SQL = readFileSync(
  path.resolve(
    __dirname,
    "../../src/db/migrations/0396_benavente_pago_noviembre_y_deuda_fantasma.sql",
  ),
  "utf8",
);

describe("Migración 0396 — cobro restituido y deuda fantasma", () => {
  let app: FastifyInstance;
  let token: string;

  beforeAll(async () => {
    app = await createTestApp();
    token = await getAuthToken(app, "admin@test.com", "adminpass123");
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  async function rows(sql: string, params: unknown[]) {
    const [result] = await app.dbPool.query<RowDataPacket[]>(sql, params);
    return result;
  }

  async function setup() {
    const plan = await createPlan(app, token, { priceRegular: 65000 });
    const member = await createMember(app);
    const assigned = await assignPlan(app, token, member.id, {
      planId: plan.id,
    });
    expect(assigned.statusCode).toBe(201);
    const subId = assigned.body.id as number;
    const renewed = await app.inject({
      method: "POST",
      url: `${SUBSCRIPTIONS_URL}/members/${member.id}/subscription/renew`,
      headers: { authorization: `Bearer ${token}` },
      payload: { paymentMethod: "cash", amountReceived: 0 },
    });
    expect(renewed.statusCode).toBe(201);
    const renewalId = JSON.parse(renewed.body).id as number;

    const [tx] = await rows(
      "SELECT id FROM financial_transactions WHERE tenant_id = 1 AND member_id = ?",
      [member.id],
    );
    const txId = tx.id as number;
    const voided = await app.inject({
      method: "POST",
      url: `/api/admin/finance/transactions/${txId}/void`,
      headers: { authorization: `Bearer ${token}` },
      payload: { reason: "no corresponde" },
    });
    expect(voided.statusCode).toBe(200);

    await app.dbPool.query(
      "UPDATE financial_transactions SET transaction_date = '2026-11-14' WHERE tenant_id = 1 AND id = ?",
      [txId],
    );
    await app.dbPool.query(
      "UPDATE subscriptions SET subscription_status = 'cancelled', notes = 'Cancelado por cambio de plan' WHERE tenant_id = 1 AND id = ?",
      [renewalId],
    );
    await app.dbPool.query(
      "UPDATE balances SET amount = 58500 WHERE tenant_id = 1 AND member_id = ? AND target_id = ?",
      [member.id, renewalId],
    );

    const sql = RAW_SQL.replace(/\b6785\b/g, String(member.id))
      .replace(/\b3372\b/g, String(txId))
      .replace(/\b10229\b/g, String(subId))
      .replace(/\b10909\b/g, String(renewalId));
    return { memberId: member.id, subId, renewalId, txId, sql };
  }

  async function run(sql: string): Promise<number> {
    let affected = 0;
    for (const st of splitSqlStatements(sql)) {
      const [res] = await app.dbPool.query<ResultSetHeader>(st);
      affected += res.affectedRows;
    }
    return affected;
  }

  async function state(memberId: number, txId: number) {
    const balances = await rows(
      "SELECT target_id AS subId, amount FROM balances WHERE tenant_id = 1 AND member_id = ? ORDER BY target_id",
      [memberId],
    );
    const [tx] = await rows(
      "SELECT voided_at, voided_by, void_reason, amount FROM financial_transactions WHERE tenant_id = 1 AND id = ?",
      [txId],
    );
    const audit = await rows(
      "SELECT id FROM audit_log WHERE tenant_id = 1 AND action = 'reconciliation' AND target_id = ?",
      [txId],
    );
    return {
      balances: balances.map((b) => b.amount as number),
      voided: tx.voided_at !== null,
      voidReason: tx.void_reason as string | null,
      audits: audit.length,
    };
  }

  it("no tiene `;` en comentarios y son 3 statements", () => {
    for (const line of RAW_SQL.split("\n")) {
      if (line.trimStart().startsWith("--")) expect(line).not.toContain(";");
    }
    expect(splitSqlStatements(RAW_SQL)).toHaveLength(3);
  });

  it("restituye el cobro, deja las dos deudas en 0 y es idempotente", async () => {
    const { memberId, txId, sql } = await setup();
    expect(await state(memberId, txId)).toEqual({
      balances: [65000, 58500],
      voided: true,
      voidReason: "no corresponde",
      audits: 0,
    });

    const expected = {
      balances: [0, 0],
      voided: false,
      voidReason: null,
      audits: 1,
    };
    await run(sql);
    expect(await state(memberId, txId)).toEqual(expected);
    expect(await run(sql)).toBe(0);
    expect(await state(memberId, txId)).toEqual(expected);
  });

  it("si la deuda de noviembre ya se saldó, no revive el cobro (sería doble)", async () => {
    const { memberId, subId, txId, sql } = await setup();
    await app.dbPool.query(
      "UPDATE balances SET amount = 0 WHERE tenant_id = 1 AND member_id = ? AND target_id = ?",
      [memberId, subId],
    );
    await run(sql);
    const after = await state(memberId, txId);
    expect(after.voided).toBe(true);
    expect(after.audits).toBe(0);
  });
});
