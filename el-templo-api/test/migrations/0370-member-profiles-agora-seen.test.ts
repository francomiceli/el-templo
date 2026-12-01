/**
 * Fase 221: migración 0370, columna `agora_seen_at` en `member_profiles`
 * (D-24, Propuesta 8, DP-13).
 *
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, una
 *   sola sentencia (`ALTER TABLE`) y nada que toque datos.
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (no
 *   `_migrations`, el runner de tests tolera errores de DDL).
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/migrations/0370-member-profiles-agora-seen.test.ts --hookTimeout=480000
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
  "../../src/db/migrations/0370_member_profiles_agora_seen.sql",
);

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const SQL_WITHOUT_COMMENTS = SQL_TEXT.split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

const STATEMENTS = splitSqlStatements(SQL_TEXT);

interface ColumnRow extends RowDataPacket {
  columnName: string;
  dataType: string;
  nullable: string;
  defaultValue: string | null;
}

let app: FastifyInstance;

describe("0370 member_profiles: cuándo entró a Ágora", () => {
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

  it("solo agrega la columna: nada de UPDATE, INSERT, DROP ni DELETE", () => {
    expect(SQL_WITHOUT_COMMENTS).not.toMatch(
      /\b(UPDATE|INSERT|DROP|DELETE|MODIFY|RENAME|CHANGE)\b/i,
    );
  });

  it("agora_seen_at existe: timestamp, admite nulos y no tiene valor por defecto", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, DATA_TYPE AS dataType,
              IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaultValue
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'member_profiles'
          AND COLUMN_NAME = 'agora_seen_at'`,
    )) as [ColumnRow[], unknown];

    expect(rows).toHaveLength(1);
    expect(rows[0].dataType).toBe("timestamp");
    expect(rows[0].nullable).toBe("YES");
    expect(rows[0].defaultValue).toBeNull();
  });
});
