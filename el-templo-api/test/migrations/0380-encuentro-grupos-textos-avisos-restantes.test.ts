/**
 * Migración 0380: textos propios de los otros tres avisos de un encuentro
 * (cambio, cancelación y "conseguiste lugar"): 6 columnas NULL en
 * `encuentro_grupos`.
 *
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, una
 *   sola sentencia (`ALTER TABLE`) y nada destructivo.
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (no
 *   `_migrations`, el runner de tests tolera errores de DDL).
 * - Los largos de la base coinciden con los de la API (PUSH_TITLE_MAX/BODY_MAX).
 * - Una fila escrita sin las columnas nuevas (código viejo) queda en NULL.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/migrations/0380-encuentro-grupos-textos-avisos-restantes.test.ts --hookTimeout=480000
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
import {
  PUSH_BODY_MAX,
  PUSH_TITLE_MAX,
} from "../../src/modules/encuentros/rules";
import { ENC_CTX, seedEncuentro } from "../encuentros/_fixtures";

const MIGRATION = path.resolve(
  __dirname,
  "../../src/db/migrations/0380_encuentro_grupos_textos_avisos_restantes.sql",
);

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const SQL_WITHOUT_COMMENTS = SQL_TEXT.split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

const STATEMENTS = splitSqlStatements(SQL_TEXT);

const TITLE_COLUMNS = [
  "change_push_title",
  "cancel_push_title",
  "promoted_push_title",
];
const BODY_COLUMNS = [
  "change_push_body",
  "cancel_push_body",
  "promoted_push_body",
];

interface ColumnRow extends RowDataPacket {
  name: string;
  columnType: string;
  nullable: string;
  defaultValue: string | null;
}

let app: FastifyInstance;

async function groupColumns(): Promise<ColumnRow[]> {
  const [rows] = (await app.dbPool.query(
    `SELECT COLUMN_NAME AS name, COLUMN_TYPE AS columnType,
            IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaultValue
       FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encuentro_grupos'
      ORDER BY ORDINAL_POSITION`,
  )) as [ColumnRow[], unknown];
  return rows;
}

describe("0380 encuentros: textos de cambio, cancelación y conseguiste lugar", () => {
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

  it("las seis columnas son varchar con el largo de la API, admiten nulos y no tienen valor por defecto", async () => {
    const columns = await groupColumns();

    for (const name of TITLE_COLUMNS) {
      const col = columns.find((c) => c.name === name);
      expect(col, name).toBeDefined();
      expect(col?.columnType).toBe(`varchar(${PUSH_TITLE_MAX})`);
      expect(col?.nullable).toBe("YES");
      expect(col?.defaultValue).toBeNull();
    }
    for (const name of BODY_COLUMNS) {
      const col = columns.find((c) => c.name === name);
      expect(col, name).toBeDefined();
      expect(col?.columnType).toBe(`varchar(${PUSH_BODY_MAX})`);
      expect(col?.nullable).toBe("YES");
      expect(col?.defaultValue).toBeNull();
    }
  });

  it("una fila escrita sin las columnas nuevas (código viejo) queda con los seis textos en NULL", async () => {
    const { groupId } = await seedEncuentro(app, {
      changePushTitle: "a",
      changePushBody: "b",
      cancelPushTitle: "c",
      cancelPushBody: "d",
      promotedPushTitle: "e",
      promotedPushBody: "f",
    });
    // El valor por defecto de las columnas decide, no el que siembra la prueba.
    await app.dbPool.query(
      `/* tenant-safe: prueba de la migracion, fila propia buscada por id */ UPDATE encuentro_grupos
          SET change_push_title = DEFAULT, change_push_body = DEFAULT,
              cancel_push_title = DEFAULT, cancel_push_body = DEFAULT,
              promoted_push_title = DEFAULT, promoted_push_body = DEFAULT
        WHERE id = ?`,
      [groupId],
    );

    const [row] = await app.db
      .select({
        changePushTitle: schema.encuentroGrupos.changePushTitle,
        changePushBody: schema.encuentroGrupos.changePushBody,
        cancelPushTitle: schema.encuentroGrupos.cancelPushTitle,
        cancelPushBody: schema.encuentroGrupos.cancelPushBody,
        promotedPushTitle: schema.encuentroGrupos.promotedPushTitle,
        promotedPushBody: schema.encuentroGrupos.promotedPushBody,
      })
      .from(schema.encuentroGrupos)
      .where(
        and(
          tenantWhere(schema.encuentroGrupos, ENC_CTX),
          eq(schema.encuentroGrupos.id, groupId),
        ),
      );

    expect(row).toEqual({
      changePushTitle: null,
      changePushBody: null,
      cancelPushTitle: null,
      cancelPushBody: null,
      promotedPushTitle: null,
      promotedPushBody: null,
    });
  });
});
