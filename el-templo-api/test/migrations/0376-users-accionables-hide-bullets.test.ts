/**
 * Migración 0376 (fase 222, D-18): columna `users.accionables_hide_bullets`,
 * la preferencia "Ocultar viñetas" del profe, guardada por usuario.
 *
 * Se consulta INFORMATION_SCHEMA de la base del worker y no `_migrations` (el
 * runner de tests tolera errores de DDL). Un guard estático sobre el texto del
 * SQL cuida que no haya `;` dentro de un comentario y que la migración no
 * toque datos.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";

const SQL_PATH = path.resolve(
  __dirname,
  "../../src/db/migrations/0376_users_accionables_hide_bullets.sql",
);

interface ColumnRow extends RowDataPacket {
  columnType: string;
  nullable: string;
  defaultValue: string | null;
}

describe("Migración 0376 — users.accionables_hide_bullets", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("la columna existe, es booleana, NOT NULL y arranca en 0", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_TYPE AS columnType, IS_NULLABLE AS nullable,
              COLUMN_DEFAULT AS defaultValue
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users'
          AND COLUMN_NAME = 'accionables_hide_bullets'`,
    )) as [ColumnRow[], unknown];

    expect(rows).toHaveLength(1);
    expect(rows[0].columnType).toMatch(/^tinyint\(1\)/);
    expect(rows[0].nullable).toBe("NO");
    expect(rows[0].defaultValue).toBe("0");
  });

  it("el SQL no tiene ';' en comentarios, no toca datos y suma la columna exacta", () => {
    const sqlText = readFileSync(SQL_PATH, "utf8");
    for (const line of sqlText.split("\n")) {
      if (line.trim().startsWith("--")) {
        expect(line.replace("--> statement-breakpoint", "")).not.toContain(";");
      }
    }
    expect(sqlText).not.toMatch(/\bINSERT\b/i);
    expect(sqlText).not.toMatch(/\bUPDATE\b/i);
    expect(sqlText).toContain(
      "ALTER TABLE `users` ADD COLUMN `accionables_hide_bullets` boolean NOT NULL DEFAULT false AFTER `can_give_aura`;",
    );
  });
});
