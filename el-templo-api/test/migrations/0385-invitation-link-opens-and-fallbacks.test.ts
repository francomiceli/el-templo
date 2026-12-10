/**
 * Fase 224 Plan 03: migración 0385 (`invitation_link_opens` e
 * `invitation_fallbacks`; D-15 y D-11).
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
const SQL_FILE = path.join(
  MIGRATIONS_DIR,
  "0385_invitation_link_opens_and_fallbacks.sql",
);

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

type ExpectedColumns = Record<
  string,
  { type: string; nullable: "YES" | "NO"; def: string | null }
>;

/** Tipo, nulabilidad y default esperados de cada columna de `invitation_link_opens`. */
const OPENS_COLUMNS: ExpectedColumns = {
  id: { type: "int", nullable: "NO", def: null },
  tenant_id: { type: "int", nullable: "NO", def: "1" },
  inviter_id: { type: "int", nullable: "NO", def: null },
  piece_kind: { type: "varchar(20)", nullable: "NO", def: null },
  piece_ref: { type: "int", nullable: "NO", def: "0" },
  opened_on: { type: "date", nullable: "NO", def: null },
  open_count: { type: "int", nullable: "NO", def: "1" },
  first_opened_at: { type: "timestamp", nullable: "NO", def: null },
  last_opened_at: { type: "timestamp", nullable: "NO", def: null },
};

/** Tipo, nulabilidad y default esperados de cada columna de `invitation_fallbacks`. */
const FALLBACKS_COLUMNS: ExpectedColumns = {
  id: { type: "int", nullable: "NO", def: null },
  tenant_id: { type: "int", nullable: "NO", def: "1" },
  invitee_user_id: { type: "int", nullable: "NO", def: null },
  inviter_id: { type: "int", nullable: "NO", def: null },
  reason: {
    type: "enum('inviter_quota_exhausted','inviter_not_member')",
    nullable: "NO",
    def: null,
  },
  created_at: { type: "timestamp", nullable: "NO", def: null },
};

describe("Migración 0385 — invitation_link_opens e invitation_fallbacks", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function columns(table: string): Promise<Map<string, ColumnInfoRow>> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, COLUMN_TYPE AS columnType,
              IS_NULLABLE AS isNullable, COLUMN_DEFAULT AS columnDefault
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
      [table],
    )) as [ColumnInfoRow[], unknown];
    return new Map(rows.map((r) => [r.columnName, r]));
  }

  async function indexColumns(
    table: string,
    indexName: string,
  ): Promise<IndexRow[]> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, NON_UNIQUE AS nonUnique
         FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
          AND INDEX_NAME = ?
        ORDER BY SEQ_IN_INDEX`,
      [table, indexName],
    )) as [IndexRow[], unknown];
    return rows;
  }

  async function foreignKeys(table: string): Promise<Map<string, FkRow>> {
    const [rows] = (await app.dbPool.query(
      `SELECT rc.CONSTRAINT_NAME AS constraintName, rc.DELETE_RULE AS deleteRule,
              rc.REFERENCED_TABLE_NAME AS referencedTable
         FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
        WHERE rc.CONSTRAINT_SCHEMA = DATABASE() AND rc.TABLE_NAME = ?`,
      [table],
    )) as [FkRow[], unknown];
    return new Map(rows.map((r) => [r.constraintName, r]));
  }

  async function expectColumns(
    table: string,
    expected: ExpectedColumns,
  ): Promise<void> {
    const found = await columns(table);
    expect(Array.from(found.keys()).sort()).toEqual(
      Object.keys(expected).sort(),
    );
    for (const [name, exp] of Object.entries(expected)) {
      const col = found.get(name);
      expect(col, `${table}.${name} no existe`).toBeDefined();
      if (!col) continue;
      expect(col.columnType, `${table}.${name} tipo`).toBe(exp.type);
      expect(col.isNullable, `${table}.${name} nulabilidad`).toBe(exp.nullable);
      if (exp.def !== null) {
        expect(col.columnDefault, `${table}.${name} default`).toBe(exp.def);
      }
    }
  }

  it("las dos tablas existen", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT TABLE_NAME AS tableName
         FROM INFORMATION_SCHEMA.TABLES
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME IN ('invitation_link_opens', 'invitation_fallbacks')`,
    )) as [RowDataPacket[], unknown];
    expect(rows).toHaveLength(2);
  });

  it("invitation_link_opens: cada columna tiene su tipo, nulabilidad y default", async () => {
    await expectColumns("invitation_link_opens", OPENS_COLUMNS);
  });

  it("invitation_fallbacks: cada columna tiene su tipo, nulabilidad y default", async () => {
    await expectColumns("invitation_fallbacks", FALLBACKS_COLUMNS);
  });

  it("la tabla de aperturas no guarda nada del visitante", async () => {
    const found = await columns("invitation_link_opens");
    for (const name of found.keys()) {
      expect(
        ["ip", "ip_address", "user_agent", "visitor_id", "phone", "email"],
        `la columna ${name} guarda datos del visitante`,
      ).not.toContain(name);
    }
  });

  it("el UNIQUE de aperturas tiene sus cinco columnas en orden y ninguna admite NULL", async () => {
    const cols = await indexColumns(
      "invitation_link_opens",
      "uq_invitation_link_opens_tenant_inviter_piece_day",
    );
    expect(cols.map((c) => c.columnName)).toEqual([
      "tenant_id",
      "inviter_id",
      "piece_kind",
      "piece_ref",
      "opened_on",
    ]);
    expect(cols.every((c) => Number(c.nonUnique) === 0)).toBe(true);
    const found = await columns("invitation_link_opens");
    for (const c of cols) {
      expect(found.get(c.columnName)?.isNullable, `${c.columnName} NULL`).toBe(
        "NO",
      );
    }
  });

  it("el índice de aperturas cubre gimnasio y día", async () => {
    const cols = await indexColumns(
      "invitation_link_opens",
      "idx_invitation_link_opens_tenant_day",
    );
    expect(cols.map((c) => c.columnName)).toEqual(["tenant_id", "opened_on"]);
  });

  it("el UNIQUE de llegadas sin cupo tiene sus tres columnas en orden", async () => {
    const cols = await indexColumns(
      "invitation_fallbacks",
      "uq_invitation_fallbacks_tenant_invitee_inviter",
    );
    expect(cols.map((c) => c.columnName)).toEqual([
      "tenant_id",
      "invitee_user_id",
      "inviter_id",
    ]);
    expect(cols.every((c) => Number(c.nonUnique) === 0)).toBe(true);
  });

  it("el índice de llegadas sin cupo cubre gimnasio y fecha", async () => {
    const cols = await indexColumns(
      "invitation_fallbacks",
      "idx_invitation_fallbacks_tenant_created",
    );
    expect(cols.map((c) => c.columnName)).toEqual(["tenant_id", "created_at"]);
  });

  it("aperturas: la FK a users borra en cascada y la de tenant no", async () => {
    const fks = await foreignKeys("invitation_link_opens");
    expect(fks.get("fk_invitation_link_opens_inviter")?.referencedTable).toBe(
      "users",
    );
    expect(fks.get("fk_invitation_link_opens_inviter")?.deleteRule).toBe(
      "CASCADE",
    );
    expect(fks.get("fk_invitation_link_opens_tenant")?.referencedTable).toBe(
      "tenants",
    );
    expect(fks.get("fk_invitation_link_opens_tenant")?.deleteRule).not.toBe(
      "CASCADE",
    );
  });

  it("llegadas sin cupo: las FK a users borran en cascada y la de tenant no", async () => {
    const fks = await foreignKeys("invitation_fallbacks");
    for (const name of [
      "fk_invitation_fallbacks_invitee",
      "fk_invitation_fallbacks_inviter",
    ]) {
      expect(fks.get(name)?.referencedTable, name).toBe("users");
      expect(fks.get(name)?.deleteRule, name).toBe("CASCADE");
    }
    expect(fks.get("fk_invitation_fallbacks_tenant")?.referencedTable).toBe(
      "tenants",
    );
    expect(fks.get("fk_invitation_fallbacks_tenant")?.deleteRule).not.toBe(
      "CASCADE",
    );
  });

  it("guard estatico: ningun comentario SQL contiene punto y coma", () => {
    const source = readFileSync(SQL_FILE, "utf8");
    const offenders = source
      .split("\n")
      .filter((line) => /^\s*--/.test(line) && line.includes(";"));
    expect(offenders).toEqual([]);
  });

  it("guard estatico: la migracion no lleva datos", () => {
    const source = readFileSync(SQL_FILE, "utf8");
    expect(source).not.toMatch(/^\s*(INSERT|UPDATE|DELETE)\b/im);
    expect(source).toContain("CREATE TABLE `invitation_link_opens`");
    expect(source).toContain("CREATE TABLE `invitation_fallbacks`");
  });
});
