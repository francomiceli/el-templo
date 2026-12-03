/**
 * Migración 0373: `payment_method` en `debt_management` (modo de pago de una
 * deuda: Tarjeta / Transferencia / Efectivo, por defecto ninguno).
 *
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, una
 *   sola sentencia (`ALTER TABLE`) y nada destructivo.
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (no
 *   `_migrations`, el runner de tests tolera errores de DDL).
 * - Los valores del ENUM son los de financial_transactions.payment_method, y la
 *   lista de la API (DEBT_PAYMENT_METHODS) coincide con la de la base.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/migrations/0373-debt-management-payment-method.test.ts --hookTimeout=480000
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { DEBT_PAYMENT_METHODS } from "../../src/db/schema/debt-management";

const MIGRATION = path.resolve(
  __dirname,
  "../../src/db/migrations/0373_debt_management_payment_method.sql",
);

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const SQL_WITHOUT_COMMENTS = SQL_TEXT.split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

const STATEMENTS = splitSqlStatements(SQL_TEXT);

interface ColumnRow extends RowDataPacket {
  columnType: string;
  nullable: string;
  defaultValue: string | null;
}

let app: FastifyInstance;

describe("0373 debt_management: modo de pago", () => {
  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("el SQL no tiene ';' dentro de comentarios y es una sola sentencia ALTER TABLE", () => {
    const offenders = SQL_TEXT.split("\n").filter(
      (line) => line.trimStart().startsWith("--") && line.includes(";"),
    );
    expect(offenders).toEqual([]);

    expect(STATEMENTS).toHaveLength(1);
    expect(STATEMENTS[0].trimStart().toUpperCase()).toMatch(/^ALTER TABLE/);
  });

  it("no borra, relaja ni inserta nada", () => {
    expect(SQL_WITHOUT_COMMENTS).not.toMatch(
      /\b(DROP|DELETE|MODIFY|INSERT|RENAME|CHANGE|UPDATE)\b/i,
    );
  });

  it("payment_method: ENUM cash/transfer/card, admite nulos y no tiene valor por defecto", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_TYPE AS columnType, IS_NULLABLE AS nullable,
              COLUMN_DEFAULT AS defaultValue
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'debt_management'
          AND COLUMN_NAME = 'payment_method'`,
    )) as [ColumnRow[], unknown];

    expect(rows).toHaveLength(1);
    expect(rows[0].columnType).toBe("enum('cash','transfer','card')");
    expect(rows[0].nullable).toBe("YES");
    expect(rows[0].defaultValue).toBeNull();
  });

  it("la lista de la API coincide con el ENUM de la base", () => {
    expect([...DEBT_PAYMENT_METHODS]).toEqual(["cash", "transfer", "card"]);
  });
});
