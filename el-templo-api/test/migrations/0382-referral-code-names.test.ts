/**
 * Fase 223 Plan 01: migración 0382 (código de invitación NOMBRE-APELLIDO,
 * D-26 y D-28): `users.referral_code` ancho a 24 y alias `referral_code_legacy`.
 *
 * El esquema se consulta vivo (INFORMATION_SCHEMA de la base del worker). Los
 * DATOS no se afirman contra la base viva: otros archivos del worker cambian
 * `users`. Para el UPDATE de copia hay guards ESTATICOS sobre el texto del SQL.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../src/db/migrations");
const NAMES_SQL = path.join(MIGRATIONS_DIR, "0382_referral_code_names.sql");

interface ColumnInfoRow extends RowDataPacket {
  columnType: string;
  isNullable: string;
}

interface IndexRow extends RowDataPacket {
  columnName: string;
  seqInIndex: number;
  nonUnique: number;
}

describe("Migración 0382 — código de invitación NOMBRE-APELLIDO", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function usersColumn(column: string): Promise<ColumnInfoRow> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_TYPE AS columnType, IS_NULLABLE AS isNullable
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = ?`,
      [column],
    )) as [ColumnInfoRow[], unknown];
    expect(rows[0], `users.${column} no existe`).toBeDefined();
    return rows[0];
  }

  async function usersIndex(indexName: string): Promise<IndexRow[]> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, SEQ_IN_INDEX AS seqInIndex, NON_UNIQUE AS nonUnique
         FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND INDEX_NAME = ?
        ORDER BY SEQ_IN_INDEX`,
      [indexName],
    )) as [IndexRow[], unknown];
    return rows;
  }

  it("referral_code es varchar(24) y admite NULL", async () => {
    const info = await usersColumn("referral_code");
    expect(info.columnType).toBe("varchar(24)");
    expect(info.isNullable).toBe("YES");
  });

  it("referral_code_legacy es varchar(16) y admite NULL", async () => {
    const info = await usersColumn("referral_code_legacy");
    expect(info.columnType).toBe("varchar(16)");
    expect(info.isNullable).toBe("YES");
  });

  it("el índice del alias es (tenant_id, referral_code_legacy) y no único", async () => {
    const rows = await usersIndex("idx_users_tenant_referral_code_legacy");
    expect(rows.map((r) => r.columnName)).toEqual([
      "tenant_id",
      "referral_code_legacy",
    ]);
    for (const row of rows) {
      expect(row.nonUnique).toBe(1);
    }
  });

  it("la unicidad del código sigue en uq_users_tenant_referral_code", async () => {
    const rows = await usersIndex("uq_users_tenant_referral_code");
    expect(rows.map((r) => r.columnName)).toEqual([
      "tenant_id",
      "referral_code",
    ]);
    for (const row of rows) {
      expect(row.nonUnique).toBe(0);
    }
  });

  it("guard estatico: copia el código vigente al alias solo donde falta", () => {
    const source = readFileSync(NAMES_SQL, "utf8");
    expect(source).toContain("UPDATE `users` SET `referral_code_legacy`");
    expect(source).toContain("`referral_code` IS NOT NULL");
    expect(source).toContain("`referral_code_legacy` IS NULL");
  });

  it("guard estatico: ningun comentario SQL contiene punto y coma", () => {
    const source = readFileSync(NAMES_SQL, "utf8");
    const offenders = source
      .split("\n")
      .filter((line) => /^\s*--/.test(line) && line.includes(";"));
    expect(offenders).toEqual([]);
  });
});
