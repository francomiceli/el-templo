/**
 * Fase 223 Plan 03: migración 0383 (`share_pieces`, el registro de piezas
 * compartibles; SC-4, D-22).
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
const SHARE_PIECES_SQL = path.join(MIGRATIONS_DIR, "0383_share_pieces.sql");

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
  deleteRule: string;
  referencedTable: string;
}

/** Tipo, nulabilidad y default esperados de cada columna de `share_pieces`. */
const EXPECTED_COLUMNS: Record<
  string,
  { type: string; nullable: "YES" | "NO"; def: string | null }
> = {
  id: { type: "int", nullable: "NO", def: null },
  tenant_id: { type: "int", nullable: "NO", def: "1" },
  user_id: { type: "int", nullable: "NO", def: null },
  piece_kind: { type: "varchar(20)", nullable: "NO", def: null },
  piece_ref: { type: "int", nullable: "NO", def: null },
  first_presented_at: { type: "timestamp", nullable: "YES", def: null },
  first_opened_at: { type: "timestamp", nullable: "YES", def: null },
  last_opened_at: { type: "timestamp", nullable: "YES", def: null },
  first_shared_at: { type: "timestamp", nullable: "YES", def: null },
  last_shared_at: { type: "timestamp", nullable: "YES", def: null },
  share_count: { type: "int", nullable: "NO", def: "0" },
  last_target: { type: "varchar(100)", nullable: "YES", def: null },
  created_at: { type: "timestamp", nullable: "NO", def: null },
  // Migración 0394: con qué salió el último compartido.
  last_media: { type: "varchar(10)", nullable: "YES", def: null },
  last_background: { type: "varchar(20)", nullable: "YES", def: null },
};

describe("Migración 0383 — share_pieces", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function columns(): Promise<Map<string, ColumnInfoRow>> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType,
              IS_NULLABLE AS isNullable, COLUMN_DEFAULT AS columnDefault
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'share_pieces'`,
    )) as [ColumnInfoRow[], unknown];
    return new Map(rows.map((r) => [r.columnName, r]));
  }

  async function indexColumns(indexName: string): Promise<IndexRow[]> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, NON_UNIQUE AS nonUnique
         FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'share_pieces'
          AND INDEX_NAME = ?
        ORDER BY SEQ_IN_INDEX`,
      [indexName],
    )) as [IndexRow[], unknown];
    return rows;
  }

  it("la tabla existe", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT TABLE_NAME AS tableName
         FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'share_pieces'`,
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
      expect(col, `share_pieces.${name} no existe`).toBeDefined();
      if (!col) continue;
      expect(col.columnType, `${name} tipo`).toBe(expected.type);
      expect(col.isNullable, `${name} nulabilidad`).toBe(expected.nullable);
      if (expected.def !== null) {
        expect(col.columnDefault, `${name} default`).toBe(expected.def);
      }
    }
  });

  it("el UNIQUE por alumno y pieza tiene sus cuatro columnas en orden", async () => {
    const cols = await indexColumns("uq_share_pieces_tenant_user_piece");
    expect(cols.map((c) => c.columnName)).toEqual([
      "tenant_id",
      "user_id",
      "piece_kind",
      "piece_ref",
    ]);
    expect(cols.every((c) => Number(c.nonUnique) === 0)).toBe(true);
  });

  it("el índice del informe cubre gimnasio, tipo y primer compartido", async () => {
    const cols = await indexColumns("idx_share_pieces_tenant_kind_shared");
    expect(cols.map((c) => c.columnName)).toEqual([
      "tenant_id",
      "piece_kind",
      "first_shared_at",
    ]);
  });

  it("la FK a users borra en cascada y la de tenant no", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT rc.CONSTRAINT_NAME AS constraintName, rc.DELETE_RULE AS deleteRule,
              rc.REFERENCED_TABLE_NAME AS referencedTable
         FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
        WHERE rc.CONSTRAINT_SCHEMA = DATABASE() AND rc.TABLE_NAME = 'share_pieces'
          AND rc.CONSTRAINT_NAME IN ('fk_share_pieces_user', 'fk_share_pieces_tenant')`,
    )) as [(FkRow & { constraintName: string })[], unknown];
    const byName = new Map(rows.map((r) => [r.constraintName, r]));
    expect(byName.get("fk_share_pieces_user")?.referencedTable).toBe("users");
    expect(byName.get("fk_share_pieces_user")?.deleteRule).toBe("CASCADE");
    expect(byName.get("fk_share_pieces_tenant")?.referencedTable).toBe(
      "tenants",
    );
    expect(byName.get("fk_share_pieces_tenant")?.deleteRule).not.toBe(
      "CASCADE",
    );
  });

  it("guard estatico: ningun comentario SQL contiene punto y coma", () => {
    const source = readFileSync(SHARE_PIECES_SQL, "utf8");
    const offenders = source
      .split("\n")
      .filter((line) => /^\s*--/.test(line) && line.includes(";"));
    expect(offenders).toEqual([]);
  });

  it("guard estatico: la migracion no lleva datos", () => {
    const source = readFileSync(SHARE_PIECES_SQL, "utf8");
    expect(source).not.toMatch(/INSERT/i);
    expect(source).toContain("CREATE TABLE `share_pieces`");
  });
});
