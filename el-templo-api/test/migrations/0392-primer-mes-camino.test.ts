/**
 * Fase 228 Plan 03: migración 0392 (Tu camino nuevo: columnas en
 * `member_profiles` y `member_logins`, tablas `camino_steps` y `camino_events`,
 * claves `primer_mes.*` de `tenant_settings`).
 *
 * El esquema se consulta vivo (INFORMATION_SCHEMA de la base del worker). Los
 * guards sobre el texto del SQL son estáticos: la migración no lleva datos de
 * prueba y no puede tener `;` en sus comentarios (el runner parte por `;` antes
 * de quitarlos).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp, cleanAllTestData } from "../helpers";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../src/db/migrations");
const SQL_FILE = path.join(MIGRATIONS_DIR, "0392_primer_mes_camino.sql");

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

interface SettingRow extends RowDataPacket {
  settingKey: string;
  settingValue: string;
}

type Expected = { type: string; nullable: "YES" | "NO"; def: string | null };

const STEPS_COLUMNS: Record<string, Expected> = {
  id: { type: "int", nullable: "NO", def: null },
  tenant_id: { type: "int", nullable: "NO", def: "1" },
  user_id: { type: "int", nullable: "NO", def: null },
  step: { type: "tinyint", nullable: "NO", def: null },
  offered_at: { type: "timestamp", nullable: "YES", def: null },
  skipped_at: { type: "timestamp", nullable: "YES", def: null },
  completed_at: { type: "timestamp", nullable: "YES", def: null },
  created_at: { type: "timestamp", nullable: "NO", def: null },
  updated_at: { type: "timestamp", nullable: "NO", def: null },
};

const EVENTS_COLUMNS: Record<string, Expected> = {
  id: { type: "int", nullable: "NO", def: null },
  tenant_id: { type: "int", nullable: "NO", def: "1" },
  user_id: { type: "int", nullable: "NO", def: null },
  step: { type: "tinyint", nullable: "YES", def: null },
  screen: { type: "tinyint", nullable: "YES", def: null },
  choice: { type: "varchar(60)", nullable: "YES", def: null },
  correct: { type: "tinyint(1)", nullable: "YES", def: null },
  error_code: { type: "varchar(40)", nullable: "YES", def: null },
  app_version: { type: "varchar(20)", nullable: "YES", def: null },
  platform: { type: "varchar(10)", nullable: "YES", def: null },
  created_at: { type: "timestamp", nullable: "NO", def: null },
};

const EVENT_VALUES = [
  "shown",
  "skipped",
  "answered",
  "completed",
  "error",
  "reached_home",
] as const;

describe("Migración 0392: Tu camino nuevo", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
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

  function expectColumns(
    found: Map<string, ColumnInfoRow>,
    table: string,
    expectedCols: Record<string, Expected>,
  ) {
    for (const [name, expected] of Object.entries(expectedCols)) {
      const col = found.get(name);
      expect(col, `${table}.${name} no existe`).toBeDefined();
      if (!col) continue;
      expect(col.columnType, `${table}.${name} tipo`).toBe(expected.type);
      expect(col.isNullable, `${table}.${name} nulabilidad`).toBe(
        expected.nullable,
      );
      if (expected.def !== null) {
        expect(col.columnDefault, `${table}.${name} default`).toBe(
          expected.def,
        );
      }
    }
  }

  it("(a) member_profiles tiene las tres columnas nuevas, todas NULL", async () => {
    const found = await columns("member_profiles");
    expectColumns(found, "member_profiles", {
      camino2_entered_at: { type: "timestamp", nullable: "YES", def: null },
      camino2_splash_offered_at: {
        type: "timestamp",
        nullable: "YES",
        def: null,
      },
      camino_goal: { type: "varchar(20)", nullable: "YES", def: null },
    });
  });

  it("(b) camino_steps tiene cada columna con su tipo, nulabilidad y default", async () => {
    const found = await columns("camino_steps");
    expect(Array.from(found.keys()).sort()).toEqual(
      Object.keys(STEPS_COLUMNS).sort(),
    );
    expectColumns(found, "camino_steps", STEPS_COLUMNS);
  });

  it("(c) el UNIQUE de camino_steps es tenant, alumno, paso", async () => {
    const cols = await indexColumns(
      "camino_steps",
      "uq_camino_steps_tenant_user_step",
    );
    expect(cols.map((c) => c.columnName)).toEqual([
      "tenant_id",
      "user_id",
      "step",
    ]);
    expect(cols.every((c) => Number(c.nonUnique) === 0)).toBe(true);
  });

  it("(d) camino_events tiene sus columnas y no tiene updated_at", async () => {
    const found = await columns("camino_events");
    expect(found.has("updated_at")).toBe(false);
    // El enum se prueba aparte (f): acá van todas las demás.
    expect(Array.from(found.keys()).sort()).toEqual(
      [...Object.keys(EVENTS_COLUMNS), "event"].sort(),
    );
    expectColumns(found, "camino_events", EVENTS_COLUMNS);
    expect(found.get("event")?.isNullable).toBe("NO");
  });

  it("(e) los dos índices de camino_events cubren gimnasio y alumno con la fecha", async () => {
    const byTenant = await indexColumns(
      "camino_events",
      "idx_camino_events_tenant_created",
    );
    expect(byTenant.map((c) => c.columnName)).toEqual([
      "tenant_id",
      "created_at",
    ]);
    const byUser = await indexColumns(
      "camino_events",
      "idx_camino_events_user_created",
    );
    expect(byUser.map((c) => c.columnName)).toEqual(["user_id", "created_at"]);
  });

  it("(f) el enum de camino_events incluye cada evento", async () => {
    const found = await columns("camino_events");
    const type = found.get("event")?.columnType ?? "";
    for (const value of EVENT_VALUES) {
      expect(type, `evento ${value}`).toContain(`'${value}'`);
    }
  });

  it("(g) member_logins suma app_version y platform, ambas NULL", async () => {
    const found = await columns("member_logins");
    expectColumns(found, "member_logins", {
      app_version: { type: "varchar(20)", nullable: "YES", def: null },
      platform: { type: "varchar(10)", nullable: "YES", def: null },
    });
  });

  it("(h) las FK a users de las dos tablas borran en cascada", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT rc.CONSTRAINT_NAME AS constraintName, rc.DELETE_RULE AS deleteRule,
              rc.REFERENCED_TABLE_NAME AS referencedTable
         FROM INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS rc
        WHERE rc.CONSTRAINT_SCHEMA = DATABASE()
          AND rc.CONSTRAINT_NAME IN ('fk_camino_steps_user', 'fk_camino_events_user')`,
    )) as [FkRow[], unknown];
    expect(rows.map((r) => r.constraintName).sort()).toEqual([
      "fk_camino_events_user",
      "fk_camino_steps_user",
    ]);
    for (const r of rows) {
      expect(r.referencedTable).toBe("users");
      expect(r.deleteRule).toBe("CASCADE");
    }
  });

  it("(i) El Templo queda con primer_mes.desde (fecha real) y primer_mes.activo en 1, y ningún otro gimnasio recibe claves", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT setting_key AS settingKey, setting_value AS settingValue
         FROM tenant_settings
        WHERE tenant_id = 1 AND setting_key IN ('primer_mes.desde', 'primer_mes.activo')`,
    )) as [SettingRow[], unknown];
    const byKey = new Map(rows.map((r) => [r.settingKey, r.settingValue]));

    // Se valida la forma y no el día: otro archivo de test puede haber
    // cambiado el valor y restaurado.
    const desde = byKey.get("primer_mes.desde");
    expect(desde, "primer_mes.desde no existe").toBeDefined();
    expect(desde).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const [y, m, d] = String(desde).split("-").map(Number);
    const roundTrip = new Date(Date.UTC(y, m - 1, d)).toISOString();
    expect(roundTrip.slice(0, 10)).toBe(desde);

    expect(byKey.get("primer_mes.activo")).toBe("1");

    const [others] = (await app.dbPool.query(
      `SELECT setting_key AS settingKey, setting_value AS settingValue
         FROM tenant_settings
        WHERE tenant_id <> 1 AND setting_key LIKE 'primer_mes.%'`,
    )) as [SettingRow[], unknown];
    expect(others).toHaveLength(0);
  });

  it("(j) guards estáticos: sin ; en comentarios, solo los dos INSERT de tenant_settings, cada uno con WHERE NOT EXISTS", () => {
    const text = readFileSync(SQL_FILE, "utf8");
    const comments = text
      .split("\n")
      .filter((l) => l.trim().startsWith("--") && !l.startsWith("-->"));
    expect(comments.filter((l) => l.includes(";"))).toEqual([]);

    const inserts = text.match(/INSERT INTO/g) ?? [];
    expect(inserts).toHaveLength(2);
    expect(text.match(/INSERT INTO `tenant_settings`/g) ?? []).toHaveLength(2);

    // Solo el código (los comentarios también nombran WHERE NOT EXISTS).
    const code = text
      .split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n");
    expect(code.match(/WHERE NOT EXISTS/g) ?? []).toHaveLength(2);

    // No toca las columnas del camino viejo ni las del onboarding.
    expect(code).not.toContain("pain_point");
    expect(code).not.toContain("onboarding_completed_at");
  });
});
