/**
 * Fase 222.1 Plan 02: migración 0377 (El comienzo: avance en member_profiles,
 * fuente de Aura `comienzo` y fecha de corte `comienzo.desde`; D-10, D-11, DP-3, DP-4).
 *
 * El esquema se consulta vivo (INFORMATION_SCHEMA de la base del worker). Los
 * DATOS (fila de `aura_config`, valor de `comienzo.desde`) NO se afirman contra
 * la base viva: otros archivos del worker borran `aura_config` y cambian
 * `comienzo.desde` y lo devuelven. Para eso hay guards ESTATICOS sobre el texto
 * del SQL. Nunca se afirma que el ENUM "termina en" un valor: otra fase puede
 * agregar uno después (se afirma que lo incluye y el orden relativo).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../src/db/migrations");
const COMIENZO_SQL = path.join(MIGRATIONS_DIR, "0377_comienzo.sql");

interface ColumnRow extends RowDataPacket {
  columnType: string;
}

interface ColumnInfoRow extends RowDataPacket {
  dataType: string;
  isNullable: string;
  columnDefault: string | null;
}

/** `enum('a','b')` -> ["a", "b"] */
function parseEnumValues(columnType: string): string[] {
  return Array.from(columnType.matchAll(/'([^']+)'/g), (m) => m[1]);
}

describe("Migración 0377 — El comienzo", () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  async function enumValues(table: string, column: string): Promise<string[]> {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_TYPE AS columnType
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
      [table, column],
    )) as [ColumnRow[], unknown];
    expect(rows[0], `${table}.${column} no existe`).toBeDefined();
    return parseEnumValues(rows[0].columnType);
  }

  async function memberProfilesColumn(column: string): Promise<ColumnInfoRow> {
    const [rows] = (await app.dbPool.query(
      `SELECT DATA_TYPE AS dataType, IS_NULLABLE AS isNullable, COLUMN_DEFAULT AS columnDefault
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'member_profiles' AND COLUMN_NAME = ?`,
      [column],
    )) as [ColumnInfoRow[], unknown];
    expect(rows[0], `member_profiles.${column} no existe`).toBeDefined();
    return rows[0];
  }

  it("las dos listas de ENUM incluyen comienzo y son identicas", async () => {
    const tx = await enumValues("aura_transactions", "source_type");
    const cfg = await enumValues("aura_config", "aura_config_source_type");
    expect(tx).toContain("comienzo");
    expect(cfg).toContain("comienzo");
    expect(cfg).toEqual(tx);
  });

  it("conserva los valores anteriores y comienzo va despues de encuentro", async () => {
    const tx = await enumValues("aura_transactions", "source_type");
    expect(tx).toContain("social");
    expect(tx).toContain("profile_photo");
    expect(tx).toContain("encuentro");
    expect(tx.indexOf("encuentro")).toBeLessThan(tx.indexOf("comienzo"));
  });

  it("member_profiles tiene las cuatro columnas del avance", async () => {
    const readCount = await memberProfilesColumn("comienzo_read_count");
    expect(readCount.dataType).toBe("int");
    expect(readCount.isNullable).toBe("NO");
    expect(readCount.columnDefault).toBe("0");

    const classesAtLastRead = await memberProfilesColumn(
      "comienzo_classes_at_last_read",
    );
    expect(classesAtLastRead.dataType).toBe("int");
    expect(classesAtLastRead.isNullable).toBe("YES");

    for (const column of ["comienzo_completed_at", "comienzo_closed_at"]) {
      const info = await memberProfilesColumn(column);
      expect(info.dataType, column).toBe("timestamp");
      expect(info.isNullable, column).toBe("YES");
    }
  });

  it("guard estatico: siembra comienzo en 20 con INSERT IGNORE", () => {
    const source = readFileSync(COMIENZO_SQL, "utf8");
    expect(source).toContain("INSERT IGNORE INTO `aura_config`");
    expect(source).toContain("('comienzo', 20,");
    expect(source.match(/--> statement-breakpoint/g)).toHaveLength(4);
  });

  it("guard estatico: la fecha de corte es de El Templo, al dia argentino menos 29 dias y sin pisar", () => {
    const source = readFileSync(COMIENZO_SQL, "utf8");
    expect(source).toContain("'comienzo.desde'");
    expect(source).toContain("INTERVAL 29 DAY");
    expect(source).toContain("INTERVAL 3 HOUR");
    expect(source).toContain("WHERE NOT EXISTS");
    expect(source).toContain("`tenant_id` = 1");
  });

  it("guard estatico: ningun comentario SQL contiene punto y coma", () => {
    const source = readFileSync(COMIENZO_SQL, "utf8");
    const offenders = source
      .split("\n")
      .filter((line) => /^\s*--/.test(line) && line.includes(";"));
    expect(offenders).toEqual([]);
  });
});
