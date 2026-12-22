/**
 * Fase 230 Plan 01: migración 0395 (`community_usage_days`; T-01, T-12).
 *
 * Un solo mapa de columnas esperadas se compara contra los dos lados: el SQL
 * aplicado (INFORMATION_SCHEMA de la base del worker) y el schema Drizzle
 * (`getTableConfig`). Si alguien cambia uno sin el otro, este test queda rojo.
 * Los guards sobre el texto del SQL son estáticos: la migración no lleva datos
 * y no puede tener `;` en sus comentarios (el runner parte por `;` antes de
 * quitarlos).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";
import { communityUsageDays } from "../../src/db/schema";

const TABLE = "community_usage_days";
const SQL_FILE = path.resolve(
  __dirname,
  "../../src/db/migrations/0395_community_usage_days.sql",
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

/** Tipo, nulabilidad y default de cada columna. `def: null` = sin default. */
const COLUMNS: ExpectedColumns = {
  id: { type: "int", nullable: "NO", def: null },
  tenant_id: { type: "int", nullable: "NO", def: "1" },
  user_id: { type: "int", nullable: "NO", def: null },
  local_date: { type: "date", nullable: "NO", def: null },
  event: { type: "varchar(30)", nullable: "NO", def: null },
  ref_id: { type: "int", nullable: "NO", def: "0" },
  platform: { type: "varchar(10)", nullable: "NO", def: null },
  use_count: { type: "int", nullable: "NO", def: "1" },
  first_at: { type: "timestamp", nullable: "NO", def: "CURRENT_TIMESTAMP" },
  last_at: { type: "timestamp", nullable: "NO", def: "CURRENT_TIMESTAMP" },
  app_version: { type: "varchar(20)", nullable: "YES", def: null },
};

const UNIQUE_NAME = "uq_community_usage_days_tenant_user_day_use";
const UNIQUE_COLUMNS = [
  "tenant_id",
  "user_id",
  "local_date",
  "event",
  "ref_id",
  "platform",
];
const INDEX_NAME = "idx_community_usage_days_tenant_day";
const INDEX_COLUMNS = ["tenant_id", "local_date"];

describe("Migración 0395 — community_usage_days", () => {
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

  it("el SQL aplicado tiene cada columna con su tipo, nulabilidad y default", async () => {
    const found = await columns();
    expect(Array.from(found.keys()).sort()).toEqual(
      Object.keys(COLUMNS).sort(),
    );
    for (const [name, exp] of Object.entries(COLUMNS)) {
      const col = found.get(name);
      expect(col?.columnType, `${name} tipo`).toBe(exp.type);
      expect(col?.isNullable, `${name} nulabilidad`).toBe(exp.nullable);
      expect(col?.columnDefault, `${name} default`).toBe(exp.def);
    }
  });

  it("el schema Drizzle tiene las mismas columnas que el SQL aplicado", async () => {
    const found = await columns();
    const drizzleColumns = getTableConfig(communityUsageDays).columns;
    expect(drizzleColumns.map((c) => c.name).sort()).toEqual(
      Array.from(found.keys()).sort(),
    );
    for (const column of drizzleColumns) {
      const applied = found.get(column.name);
      expect(column.getSQLType(), `${column.name} tipo`).toBe(
        applied?.columnType,
      );
      expect(column.notNull, `${column.name} notNull`).toBe(
        applied?.isNullable === "NO",
      );
      expect(column.hasDefault, `${column.name} tiene default`).toBe(
        // El id no lleva default: lo pone AUTO_INCREMENT.
        column.name === "id" || applied?.columnDefault !== null,
      );
    }
  });

  it("la clave única tiene sus seis columnas en orden y ninguna admite NULL", async () => {
    const cols = await indexColumns(UNIQUE_NAME);
    expect(cols.map((c) => c.columnName)).toEqual(UNIQUE_COLUMNS);
    expect(cols.every((c) => Number(c.nonUnique) === 0)).toBe(true);
    const found = await columns();
    for (const c of cols) {
      expect(found.get(c.columnName)?.isNullable, `${c.columnName} NULL`).toBe(
        "NO",
      );
    }
  });

  it("el índice de reportes cubre gimnasio y día", async () => {
    const cols = await indexColumns(INDEX_NAME);
    expect(cols.map((c) => c.columnName)).toEqual(INDEX_COLUMNS);
  });

  it("el schema Drizzle declara la misma clave única y el mismo índice", () => {
    const declared = new Map(
      getTableConfig(communityUsageDays).indexes.map((i) => [
        i.config.name,
        {
          unique: i.config.unique === true,
          columns: i.config.columns.map((c) => (c as { name: string }).name),
        },
      ]),
    );
    expect(declared.get(UNIQUE_NAME)).toEqual({
      unique: true,
      columns: UNIQUE_COLUMNS,
    });
    expect(declared.get(INDEX_NAME)).toEqual({
      unique: false,
      columns: INDEX_COLUMNS,
    });
  });

  it("la FK a users borra en cascada y la de tenant no", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT rc.CONSTRAINT_NAME AS constraintName, rc.DELETE_RULE AS deleteRule,
              rc.REFERENCED_TABLE_NAME AS referencedTable
         FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
        WHERE rc.CONSTRAINT_SCHEMA = DATABASE() AND rc.TABLE_NAME = ?`,
      [TABLE],
    )) as [FkRow[], unknown];
    const fks = new Map(rows.map((r) => [r.constraintName, r]));

    const user = fks.get("fk_community_usage_days_user");
    expect(user?.referencedTable).toBe("users");
    expect(user?.deleteRule).toBe("CASCADE");

    const tenant = fks.get("fk_community_usage_days_tenant");
    expect(tenant?.referencedTable).toBe("tenants");
    expect(tenant?.deleteRule).not.toBe("CASCADE");
  });

  it("no guarda datos personales nuevos", async () => {
    const found = await columns();
    for (const name of found.keys()) {
      expect(
        ["ip", "ip_address", "user_agent", "email", "phone"],
        `la columna ${name} guarda un dato personal`,
      ).not.toContain(name);
    }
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
    expect(source).toContain("CREATE TABLE `community_usage_days`");
  });
});
