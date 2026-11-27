/**
 * Fase 219 Plan 03: migración 0365 (fuente de Aura `encuentro`, D-16, DP-7).
 *
 * Se consulta INFORMATION_SCHEMA de la base del worker. El seed de `aura_config`
 * NO se afirma contra la fila viva (otros archivos del worker borran
 * `aura_config`): se hace un guard ESTATICO sobre el texto del SQL.
 * Nunca se afirma que el ENUM "termina en" un valor: otra fase puede agregar
 * uno después (se afirma que lo incluye y el orden relativo).
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp } from "../helpers";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../src/db/migrations");
const AURA_SQL = path.join(MIGRATIONS_DIR, "0365_aura_source_encuentro.sql");

interface ColumnRow extends RowDataPacket {
  columnType: string;
}

/** `enum('a','b')` -> ["a", "b"] */
function parseEnumValues(columnType: string): string[] {
  return Array.from(columnType.matchAll(/'([^']+)'/g), (m) => m[1]);
}

describe("Migración 0365 — fuente de Aura encuentro", () => {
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

  it("las dos listas de ENUM incluyen encuentro y son identicas", async () => {
    const tx = await enumValues("aura_transactions", "source_type");
    const cfg = await enumValues("aura_config", "aura_config_source_type");
    expect(tx).toContain("encuentro");
    expect(cfg).toContain("encuentro");
    expect(cfg).toEqual(tx);
  });

  it("conserva los valores anteriores y encuentro va despues de profile_photo", async () => {
    const tx = await enumValues("aura_transactions", "source_type");
    expect(tx).toContain("social");
    expect(tx).toContain("stretch");
    expect(tx).toContain("profile_photo");
    expect(tx.indexOf("profile_photo")).toBeLessThan(tx.indexOf("encuentro"));
  });

  it("guard estatico: siembra encuentro en 1 con INSERT IGNORE", () => {
    const source = readFileSync(AURA_SQL, "utf8");
    expect(source).toContain("INSERT IGNORE INTO `aura_config`");
    expect(source).toContain("('encuentro', 1,");
    expect(source.match(/--> statement-breakpoint/g)).toHaveLength(2);
  });

  it("guard estatico: ningun comentario SQL contiene punto y coma", () => {
    const source = readFileSync(AURA_SQL, "utf8");
    const offenders = source
      .split("\n")
      .filter((line) => /^\s*--/.test(line) && line.includes(";"));
    expect(offenders).toEqual([]);
  });
});
