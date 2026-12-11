/**
 * Fase 226 Plan 02: migración 0387 (`olimpo_podiums`, los puestos del Olimpo
 * guardados al cerrar cada semana y cada mes; D-07, D-08).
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
import { createTestApp, createTestMember, cleanAllTestData } from "../helpers";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../src/db/migrations");
const SQL_FILE = path.join(MIGRATIONS_DIR, "0387_olimpo_podiums.sql");
const TABLE = "olimpo_podiums";

interface ColumnInfoRow extends RowDataPacket {
  columnName: string;
  columnType: string;
  isNullable: string;
  columnDefault: string | null;
}

interface IndexRow extends RowDataPacket {
  columnName: string;
  nonUnique: number;
}

interface FkRow extends RowDataPacket {
  constraintName: string;
  deleteRule: string;
  referencedTable: string;
}

/** Tipo, nulabilidad y default esperados de cada columna de `olimpo_podiums`. */
const EXPECTED_COLUMNS: Record<
  string,
  { type: string; nullable: "YES" | "NO"; def: string | null }
> = {
  id: { type: "int", nullable: "NO", def: null },
  tenant_id: { type: "int", nullable: "NO", def: "1" },
  user_id: { type: "int", nullable: "NO", def: null },
  period_kind: { type: "varchar(5)", nullable: "NO", def: null },
  period_start: { type: "date", nullable: "NO", def: null },
  branch_id: { type: "int", nullable: "NO", def: null },
  podium_place: { type: "tinyint unsigned", nullable: "NO", def: null },
  aura: { type: "int", nullable: "NO", def: null },
  created_at: { type: "timestamp", nullable: "NO", def: null },
};

describe("Migración 0387 — olimpo_podiums", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  async function columns(): Promise<Map<string, ColumnInfoRow>> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType,
              IS_NULLABLE AS isNullable, COLUMN_DEFAULT AS columnDefault
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
      [TABLE],
    )) as [ColumnInfoRow[], unknown];
    return new Map(rows.map((r) => [r.columnName, r]));
  }

  async function indexColumns(indexName: string): Promise<IndexRow[]> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, NON_UNIQUE AS nonUnique
         FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
          AND INDEX_NAME = ?
        ORDER BY SEQ_IN_INDEX`,
      [TABLE, indexName],
    )) as [IndexRow[], unknown];
    return rows;
  }

  it("la tabla existe", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT TABLE_NAME AS tableName
         FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
      [TABLE],
    )) as [RowDataPacket[], unknown];
    expect(rows).toHaveLength(1);
  });

  it("cada columna tiene su tipo, nulabilidad y default", async () => {
    const found = await columns();
    expect(Array.from(found.keys()).sort()).toEqual(
      Object.keys(EXPECTED_COLUMNS).sort(),
    );
    for (const [name, expected] of Object.entries(EXPECTED_COLUMNS)) {
      const col = found.get(name);
      expect(col, `olimpo_podiums.${name} no existe`).toBeDefined();
      if (!col) continue;
      expect(col.columnType, `${name} tipo`).toBe(expected.type);
      expect(col.isNullable, `${name} nulabilidad`).toBe(expected.nullable);
      if (expected.def !== null) {
        expect(col.columnDefault, `${name} default`).toBe(expected.def);
      }
    }
  });

  it("no hay una columna llamada rank (palabra reservada de MySQL 8)", async () => {
    const found = await columns();
    expect(found.has("rank")).toBe(false);
    expect(found.has("podium_place")).toBe(true);
  });

  it("el UNIQUE por período y alumno tiene sus cuatro columnas en orden", async () => {
    const cols = await indexColumns("uq_olimpo_podiums_tenant_period_user");
    expect(cols.map((c) => c.columnName)).toEqual([
      "tenant_id",
      "period_kind",
      "period_start",
      "user_id",
    ]);
    expect(cols.every((c) => Number(c.nonUnique) === 0)).toBe(true);
  });

  it("el índice por alumno cubre gimnasio, alumno e inicio del período", async () => {
    const cols = await indexColumns("idx_olimpo_podiums_tenant_user");
    expect(cols.map((c) => c.columnName)).toEqual([
      "tenant_id",
      "user_id",
      "period_start",
    ]);
  });

  it("la FK a users borra en cascada, la de tenant y la de sede no", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT rc.CONSTRAINT_NAME AS constraintName, rc.DELETE_RULE AS deleteRule,
              rc.REFERENCED_TABLE_NAME AS referencedTable
         FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
        WHERE rc.CONSTRAINT_SCHEMA = DATABASE() AND rc.TABLE_NAME = ?
          AND rc.CONSTRAINT_NAME IN ('fk_olimpo_podiums_user', 'fk_olimpo_podiums_tenant', 'fk_olimpo_podiums_branch')`,
      [TABLE],
    )) as [FkRow[], unknown];
    const byName = new Map(rows.map((r) => [r.constraintName, r]));
    expect(byName.size).toBe(3);
    expect(byName.get("fk_olimpo_podiums_user")?.referencedTable).toBe("users");
    expect(byName.get("fk_olimpo_podiums_user")?.deleteRule).toBe("CASCADE");
    expect(byName.get("fk_olimpo_podiums_tenant")?.referencedTable).toBe(
      "tenants",
    );
    expect(byName.get("fk_olimpo_podiums_tenant")?.deleteRule).not.toBe(
      "CASCADE",
    );
    expect(byName.get("fk_olimpo_podiums_branch")?.referencedTable).toBe(
      "branches",
    );
    expect(byName.get("fk_olimpo_podiums_branch")?.deleteRule).not.toBe(
      "CASCADE",
    );
  });

  it("guardar dos veces el mismo (gimnasio, tipo, inicio, alumno) falla por duplicado", async () => {
    const member = await createTestMember(app);
    const insert = (place: number) =>
      app.dbPool.query(
        `INSERT INTO olimpo_podiums
           (tenant_id, user_id, period_kind, period_start, branch_id, podium_place, aura)
         VALUES (1, ?, 'week', '2026-11-02', 1, ?, 120)`,
        [member.id, place],
      );
    await insert(1);
    await expect(insert(2)).rejects.toMatchObject({ code: "ER_DUP_ENTRY" });
    const [rows] = (await app.dbPool.query(
      `SELECT podium_place AS podiumPlace FROM olimpo_podiums
        WHERE tenant_id = 1 AND user_id = ?`,
      [member.id],
    )) as [RowDataPacket[], unknown];
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].podiumPlace)).toBe(1);
  });

  it("el mismo alumno puede tener un podio de semana y uno de mes con el mismo inicio", async () => {
    const member = await createTestMember(app);
    const insert = (kind: string) =>
      app.dbPool.query(
        `INSERT INTO olimpo_podiums
           (tenant_id, user_id, period_kind, period_start, branch_id, podium_place, aura)
         VALUES (1, ?, ?, '2026-11-01', 1, 3, 40)`,
        [member.id, kind],
      );
    await insert("week");
    await insert("month");
    const [rows] = (await app.dbPool.query(
      `SELECT COUNT(*) AS n FROM olimpo_podiums WHERE tenant_id = 1 AND user_id = ?`,
      [member.id],
    )) as [RowDataPacket[], unknown];
    expect(Number(rows[0].n)).toBe(2);
  });

  it("borrar al alumno se lleva sus podios", async () => {
    const member = await createTestMember(app);
    await app.dbPool.query(
      `INSERT INTO olimpo_podiums
         (tenant_id, user_id, period_kind, period_start, branch_id, podium_place, aura)
       VALUES (1, ?, 'month', '2026-10-01', 1, 2, 90)`,
      [member.id],
    );
    await app.dbPool.query(
      "DELETE /* tenant-safe: test de cascada, borra un solo alumno por id */ FROM `users` WHERE id = ? AND tenant_id = 1",
      [member.id],
    );
    const [rows] = (await app.dbPool.query(
      `SELECT COUNT(*) AS n FROM olimpo_podiums WHERE tenant_id = 1 AND user_id = ?`,
      [member.id],
    )) as [RowDataPacket[], unknown];
    expect(Number(rows[0].n)).toBe(0);
  });

  it("guard estatico: ningun comentario SQL contiene punto y coma", () => {
    const source = readFileSync(SQL_FILE, "utf8");
    const offenders = source
      .split("\n")
      .filter((line) => /^\s*--/.test(line) && line.includes(";"));
    expect(offenders).toEqual([]);
  });

  it("guard estatico: la migracion no lleva datos ni la palabra rank", () => {
    const source = readFileSync(SQL_FILE, "utf8");
    expect(source).not.toMatch(/\b(INSERT|UPDATE)\b/i);
    expect(source).not.toMatch(/^\s*DELETE\b/im);
    expect(source).not.toMatch(/\brank\b/i);
    expect(source).toContain("CREATE TABLE `olimpo_podiums`");
  });
});
