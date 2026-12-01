/**
 * Fase 221: migración 0368, índice `idx_aura_transactions_tenant_created`
 * (`tenant_id`, `created_at`) sobre `aura_transactions`, para la suma semanal
 * del Olimpo.
 *
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, una
 *   sola sentencia (`CREATE INDEX`) y ningún cambio de datos ni DDL destructivo.
 * - Estructura: se consulta `INFORMATION_SCHEMA.STATISTICS` de la base del
 *   worker (no `_migrations`, el runner de tests tolera errores de DDL).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";
import { splitSqlStatements } from "../../src/db/run-migrations";

const MIGRATION = path.resolve(
  __dirname,
  "../../src/db/migrations/0368_aura_transactions_tenant_created_index.sql",
);

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const SQL_WITHOUT_COMMENTS = SQL_TEXT.split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

interface IndexColumnRow extends RowDataPacket {
  columnName: string;
  position: number;
}

let app: FastifyInstance;

describe("0368 aura_transactions: índice por gimnasio y fecha", () => {
  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("el SQL no tiene ';' dentro de comentarios y es una sola sentencia CREATE INDEX", () => {
    const offenders = SQL_TEXT.split("\n").filter(
      (line) => line.trimStart().startsWith("--") && line.includes(";"),
    );
    expect(offenders).toEqual([]);

    const statements = splitSqlStatements(SQL_TEXT);
    expect(statements).toHaveLength(1);
    expect(statements[0].trimStart().toUpperCase()).toMatch(/^CREATE INDEX/);
  });

  it("no inserta, actualiza, borra ni altera nada", () => {
    expect(SQL_WITHOUT_COMMENTS).not.toMatch(
      /\b(INSERT|UPDATE|DELETE|DROP|ALTER)\b/i,
    );
  });

  it("el índice existe con tenant_id en la posición 1 y created_at en la 2", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, SEQ_IN_INDEX AS position
         FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'aura_transactions'
          AND INDEX_NAME = 'idx_aura_transactions_tenant_created'
        ORDER BY SEQ_IN_INDEX`,
    )) as [IndexColumnRow[], unknown];

    expect(rows.map((r) => [Number(r.position), r.columnName])).toEqual([
      [1, "tenant_id"],
      [2, "created_at"],
    ]);
  });
});
