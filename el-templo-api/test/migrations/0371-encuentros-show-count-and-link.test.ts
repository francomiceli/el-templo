/**
 * Migración 0371: `show_going_count`, `link_url` y `link_label` en `encuentros`
 * ("mostrar cuántos van" y enlace externo).
 *
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, una
 *   sola sentencia (`ALTER TABLE`) y nada destructivo.
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (no
 *   `_migrations`, el runner de tests tolera errores de DDL).
 * - Valores por defecto: una fila sembrada sin las columnas nuevas (como la que
 *   escribe el código que hoy corre en producción) queda mostrando el número y
 *   sin enlace.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/migrations/0371-encuentros-show-count-and-link.test.ts --hookTimeout=480000
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { and, eq } from "drizzle-orm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { ENC_CTX, seedEncuentro } from "../encuentros/_fixtures";

const MIGRATION = path.resolve(
  __dirname,
  "../../src/db/migrations/0371_encuentros_show_count_and_link.sql",
);

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const SQL_WITHOUT_COMMENTS = SQL_TEXT.split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

const STATEMENTS = splitSqlStatements(SQL_TEXT);

interface ColumnRow extends RowDataPacket {
  dataType: string;
  columnType: string;
  maxLength: number | null;
  nullable: string;
  defaultValue: string | null;
}

let app: FastifyInstance;

async function columnOf(name: string): Promise<ColumnRow> {
  const [rows] = (await app.dbPool.query(
    `SELECT DATA_TYPE AS dataType, COLUMN_TYPE AS columnType,
            CHARACTER_MAXIMUM_LENGTH AS maxLength,
            IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaultValue
       FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encuentros'
        AND COLUMN_NAME = ?`,
    [name],
  )) as [ColumnRow[], unknown];
  expect(rows).toHaveLength(1);
  return rows[0];
}

describe("0371 encuentros: mostrar cuántos van y enlace externo", () => {
  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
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

  it("show_going_count: tinyint(1), no admite nulos y vale 1 por defecto", async () => {
    const col = await columnOf("show_going_count");
    expect(col.dataType).toBe("tinyint");
    expect(col.columnType).toBe("tinyint(1)");
    expect(col.nullable).toBe("NO");
    expect(col.defaultValue).toBe("1");
  });

  it("link_url: varchar(500) que admite nulos y sin valor por defecto", async () => {
    const col = await columnOf("link_url");
    expect(col.dataType).toBe("varchar");
    expect(Number(col.maxLength)).toBe(500);
    expect(col.nullable).toBe("YES");
    expect(col.defaultValue).toBeNull();
  });

  it("link_label: varchar(40) que admite nulos y sin valor por defecto", async () => {
    const col = await columnOf("link_label");
    expect(col.dataType).toBe("varchar");
    expect(Number(col.maxLength)).toBe(40);
    expect(col.nullable).toBe("YES");
    expect(col.defaultValue).toBeNull();
  });

  it("una fila escrita sin las columnas nuevas (código viejo) queda mostrando el número y sin enlace", async () => {
    const { encuentroIds } = await seedEncuentro(app);
    // El valor por defecto de la columna decide, no el que siembra la prueba.
    await app.dbPool.query(
      `/* tenant-safe: prueba de la migracion, fila propia buscada por id */ UPDATE encuentros SET show_going_count = DEFAULT, link_url = NULL, link_label = NULL WHERE id = ?`,
      [encuentroIds[0]],
    );

    const [row] = await app.db
      .select({
        showGoingCount: schema.encuentros.showGoingCount,
        linkUrl: schema.encuentros.linkUrl,
        linkLabel: schema.encuentros.linkLabel,
      })
      .from(schema.encuentros)
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.id, encuentroIds[0]),
        ),
      );

    expect(row).toEqual({
      showGoingCount: true,
      linkUrl: null,
      linkLabel: null,
    });
  });
});
