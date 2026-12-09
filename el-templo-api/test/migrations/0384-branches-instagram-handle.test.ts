/**
 * Fase 223 Plan 04: migración 0384 (`branches.instagram_handle`, D-16).
 *
 * El esquema se consulta vivo (INFORMATION_SCHEMA de la base del worker). Los
 * guards sobre el texto del SQL son estáticos: la migración no lleva datos y no
 * puede tener `;` en sus comentarios (el runner parte por `;` antes de quitarlos).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../src/db/migrations");
const INSTAGRAM_SQL = path.join(
  MIGRATIONS_DIR,
  "0384_branches_instagram_handle.sql",
);

interface ColumnInfoRow extends RowDataPacket {
  columnType: string;
  isNullable: string;
  columnDefault: string | null;
}

describe("Migración 0384 — branches.instagram_handle", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("la columna existe, es varchar(30) y acepta NULL sin default", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_TYPE AS columnType, IS_NULLABLE AS isNullable,
              COLUMN_DEFAULT AS columnDefault
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'branches'
          AND COLUMN_NAME = 'instagram_handle'`,
    )) as [ColumnInfoRow[], unknown];
    expect(rows[0], "branches.instagram_handle no existe").toBeDefined();
    expect(rows[0].columnType).toBe("varchar(30)");
    expect(rows[0].isNullable).toBe("YES");
    expect(rows[0].columnDefault).toBeNull();
  });

  it("el SQL no tiene `;` dentro de los comentarios", () => {
    const sql = readFileSync(INSTAGRAM_SQL, "utf8");
    const commentLines = sql
      .split("\n")
      .filter((line) => line.trimStart().startsWith("--"));
    expect(commentLines.length).toBeGreaterThan(0);
    for (const line of commentLines) {
      expect(line, `comentario con ';': ${line}`).not.toContain(";");
    }
  });

  it("el SQL no trae datos: ni INSERT ni UPDATE", () => {
    const code = readFileSync(INSTAGRAM_SQL, "utf8")
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    expect(code).not.toMatch(/\bINSERT\b/i);
    expect(code).not.toMatch(/\bUPDATE\b/i);
  });

  it("el SQL es un solo statement", () => {
    const code = readFileSync(INSTAGRAM_SQL, "utf8")
      .split("\n")
      .filter((line) => !line.trimStart().startsWith("--"))
      .join("\n");
    const statements = code
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    expect(statements).toHaveLength(1);
    expect(statements[0]).toMatch(/ADD COLUMN `instagram_handle`/);
  });
});
