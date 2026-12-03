/**
 * Migración 0374: textos propios de los avisos de un encuentro (6 columnas NULL
 * en `encuentro_grupos`) y tabla `encuentro_borradores`.
 *
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, dos
 *   sentencias (`ALTER TABLE` y `CREATE TABLE`) y nada destructivo.
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (no
 *   `_migrations`, el runner de tests tolera errores de DDL).
 * - Los largos de la base coinciden con los de la API (PUSH_TITLE_MAX/BODY_MAX).
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/migrations/0374-encuentro-avisos-y-borradores.test.ts --hookTimeout=480000
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";
import { splitSqlStatements } from "../../src/db/run-migrations";
import {
  DRAFT_TITLE_MAX,
  PUSH_BODY_MAX,
  PUSH_TITLE_MAX,
} from "../../src/modules/encuentros/rules";

const MIGRATION = path.resolve(
  __dirname,
  "../../src/db/migrations/0374_encuentro_avisos_y_borradores.sql",
);

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const SQL_WITHOUT_COMMENTS = SQL_TEXT.split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

const STATEMENTS = splitSqlStatements(SQL_TEXT);

interface ColumnRow extends RowDataPacket {
  name: string;
  columnType: string;
  nullable: string;
  defaultValue: string | null;
  position: number;
}

interface FkRow extends RowDataPacket {
  name: string;
  referenced: string;
  deleteRule: string;
}

let app: FastifyInstance;

async function columnsOf(table: string): Promise<ColumnRow[]> {
  const [rows] = (await app.dbPool.query(
    `SELECT COLUMN_NAME AS name, COLUMN_TYPE AS columnType,
            IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaultValue,
            ORDINAL_POSITION AS position
       FROM INFORMATION_SCHEMA.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
      ORDER BY ORDINAL_POSITION`,
    [table],
  )) as [ColumnRow[], unknown];
  return rows;
}

describe("0374 encuentros: textos de los avisos y borradores", () => {
  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("el SQL no tiene ';' dentro de comentarios y son dos sentencias (ALTER y CREATE)", () => {
    const offenders = SQL_TEXT.split("\n").filter(
      (line) => line.trimStart().startsWith("--") && line.includes(";"),
    );
    expect(offenders).toEqual([]);
    expect(STATEMENTS).toHaveLength(2);
    // `splitSqlStatements` conserva los comentarios: se miran sin ellos.
    const bare = STATEMENTS.map((s) =>
      s
        .split("\n")
        .filter((line) => !line.trimStart().startsWith("--"))
        .join("\n")
        .trimStart()
        .toUpperCase(),
    );
    expect(bare[0]).toMatch(/^ALTER TABLE/);
    expect(bare[1]).toMatch(/^CREATE TABLE/);
  });

  it("no borra, relaja ni inserta nada", () => {
    // `ON DELETE SET NULL` de las FK y `ON UPDATE CURRENT_TIMESTAMP` de
    // updated_at no tocan datos.
    const withoutFkRules = SQL_WITHOUT_COMMENTS.replace(
      /ON (DELETE|UPDATE)/gi,
      "",
    );
    expect(withoutFkRules).not.toMatch(
      /\b(DROP|DELETE|MODIFY|INSERT|RENAME|CHANGE|UPDATE)\b/i,
    );
  });

  it("encuentro_grupos: seis columnas NULL, en orden, justo después de publish_push_queued_at", async () => {
    const cols = await columnsOf("encuentro_grupos");
    const names = cols.map((c) => c.name);
    const at = names.indexOf("publish_push_queued_at");
    expect(at).toBeGreaterThanOrEqual(0);
    expect(names.slice(at + 1, at + 7)).toEqual([
      "publish_push_title",
      "publish_push_body",
      "last_call_push_title",
      "last_call_push_body",
      "reminder_push_title",
      "reminder_push_body",
    ]);
    const byName = new Map(cols.map((c) => [c.name, c]));
    for (const name of names.slice(at + 1, at + 7)) {
      const col = byName.get(name)!;
      const max = name.endsWith("_title") ? PUSH_TITLE_MAX : PUSH_BODY_MAX;
      expect(col.columnType, `tipo de ${name}`).toBe(`varchar(${max})`);
      expect(col.nullable, `nulabilidad de ${name}`).toBe("YES");
      expect(col.defaultValue, `default de ${name}`).toBeNull();
    }
  });

  it("encuentro_borradores: columnas, tenant_id NOT NULL default 1 y form JSON NOT NULL", async () => {
    const cols = new Map(
      (await columnsOf("encuentro_borradores")).map((c) => [c.name, c]),
    );
    expect([...cols.keys()]).toEqual([
      "id",
      "tenant_id",
      "title",
      "form",
      "created_by",
      "updated_by",
      "created_at",
      "updated_at",
    ]);
    expect(cols.get("tenant_id")!.nullable).toBe("NO");
    expect(String(cols.get("tenant_id")!.defaultValue)).toBe("1");
    expect(cols.get("title")!.columnType).toBe(`varchar(${DRAFT_TITLE_MAX})`);
    expect(cols.get("title")!.nullable).toBe("YES");
    expect(cols.get("form")!.columnType).toBe("json");
    expect(cols.get("form")!.nullable).toBe("NO");
    expect(cols.get("created_by")!.nullable).toBe("YES");
    expect(cols.get("updated_by")!.nullable).toBe("YES");
  });

  it("encuentro_borradores: FKs (tenant sin cascada, usuarios SET NULL) e índice (tenant_id, updated_at)", async () => {
    const [fks] = (await app.dbPool.query(
      `SELECT k.CONSTRAINT_NAME AS name, k.REFERENCED_TABLE_NAME AS referenced,
              r.DELETE_RULE AS deleteRule
         FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
         JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
           ON r.CONSTRAINT_SCHEMA = k.TABLE_SCHEMA
          AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
          AND r.TABLE_NAME = k.TABLE_NAME
        WHERE k.TABLE_SCHEMA = DATABASE()
          AND k.TABLE_NAME = 'encuentro_borradores'
          AND k.REFERENCED_TABLE_NAME IS NOT NULL`,
    )) as [FkRow[], unknown];
    const byName = new Map(fks.map((f) => [f.name, f]));
    expect(byName.size).toBe(3);
    expect(byName.get("fk_encuentro_borradores_tenant")!.referenced).toBe(
      "tenants",
    );
    expect(["NO ACTION", "RESTRICT"]).toContain(
      byName.get("fk_encuentro_borradores_tenant")!.deleteRule,
    );
    for (const name of [
      "fk_encuentro_borradores_created_by",
      "fk_encuentro_borradores_updated_by",
    ]) {
      expect(byName.get(name)!.referenced).toBe("users");
      expect(byName.get(name)!.deleteRule).toBe("SET NULL");
    }

    const [idx] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS name
         FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encuentro_borradores'
          AND INDEX_NAME = 'idx_encuentro_borradores_tenant_updated'
        ORDER BY SEQ_IN_INDEX`,
    )) as [RowDataPacket[], unknown];
    expect(idx.map((r) => r.name)).toEqual(["tenant_id", "updated_at"]);
  });
});
