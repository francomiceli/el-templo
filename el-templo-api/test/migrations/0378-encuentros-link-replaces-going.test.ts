/**
 * Migración 0378: `link_replaces_going` en `encuentros` (botón del enlace en el lugar de "Voy").
 *
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, una
 *   sola sentencia (`ALTER TABLE`) y nada destructivo.
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (no
 *   `_migrations`, el runner de tests tolera errores de DDL).
 * - Valor por defecto: una fila escrita sin la columna nueva (como la que escribe
 *   el código que hoy corre en producción) queda con «Voy» y el enlace separados.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/migrations/0378-encuentros-link-replaces-going.test.ts --hookTimeout=480000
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
  "../../src/db/migrations/0378_encuentros_link_replaces_going.sql",
);

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const SQL_WITHOUT_COMMENTS = SQL_TEXT.split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

const STATEMENTS = splitSqlStatements(SQL_TEXT);

interface ColumnRow extends RowDataPacket {
  dataType: string;
  columnType: string;
  nullable: string;
  defaultValue: string | null;
}

let app: FastifyInstance;

describe("0378 encuentros: botón del enlace en el lugar de Voy", () => {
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

  it("link_replaces_going: tinyint(1), no admite nulos y vale 0 por defecto", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT DATA_TYPE AS dataType, COLUMN_TYPE AS columnType,
              IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaultValue
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encuentros'
          AND COLUMN_NAME = 'link_replaces_going'`,
    )) as [ColumnRow[], unknown];

    expect(rows).toHaveLength(1);
    expect(rows[0].dataType).toBe("tinyint");
    expect(rows[0].columnType).toBe("tinyint(1)");
    expect(rows[0].nullable).toBe("NO");
    expect(rows[0].defaultValue).toBe("0");
  });

  it("una fila escrita sin la columna nueva (código viejo) queda con «Voy» y el enlace separados", async () => {
    const { encuentroIds } = await seedEncuentro(app, {
      linkUrl: "https://venti.com.ar/evento/9",
      linkReplacesGoing: true,
    });
    // El valor por defecto de la columna decide, no el que siembra la prueba.
    await app.dbPool.query(
      `/* tenant-safe: prueba de la migracion, fila propia buscada por id */ UPDATE encuentros SET link_replaces_going = DEFAULT WHERE id = ?`,
      [encuentroIds[0]],
    );

    const [row] = await app.db
      .select({ linkReplacesGoing: schema.encuentros.linkReplacesGoing })
      .from(schema.encuentros)
      .where(
        and(
          tenantWhere(schema.encuentros, ENC_CTX),
          eq(schema.encuentros.id, encuentroIds[0]),
        ),
      );

    expect(row).toEqual({ linkReplacesGoing: false });
  });
});
