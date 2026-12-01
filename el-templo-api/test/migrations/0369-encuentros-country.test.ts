/**
 * Fase 221: migración 0369, columna `country` en `encuentros` (D-21, D-22, DP-9)
 * y relleno de los encuentros que ya existían.
 *
 * - Guard estático sobre el texto del SQL: sin `;` dentro de un comentario, dos
 *   sentencias (`ALTER TABLE` y `UPDATE`) y nada destructivo.
 * - Estructura: se consulta INFORMATION_SCHEMA de la base del worker (no
 *   `_migrations`, el runner de tests tolera errores de DDL).
 * - Relleno: como el test de la 0363, extrae el UPDATE REAL de la migración con
 *   el parser del runner (`splitSqlStatements`) y lo corre contra filas
 *   sembradas, dos veces.
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/migrations/0369-encuentros-country.test.ts --hookTimeout=480000
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { and, eq, inArray, sql } from "drizzle-orm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanAllTestData, createTestApp } from "../helpers";
import * as schema from "../../src/db/schema";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { ENC_CTX, firstBranch, seedEncuentro } from "../encuentros/_fixtures";

const MIGRATION = path.resolve(
  __dirname,
  "../../src/db/migrations/0369_encuentros_country.sql",
);

const SQL_TEXT = readFileSync(MIGRATION, "utf8");

const SQL_WITHOUT_COMMENTS = SQL_TEXT.split("\n")
  .filter((line) => !line.trimStart().startsWith("--"))
  .join("\n");

const STATEMENTS = splitSqlStatements(SQL_TEXT);

const BACKFILL_STATEMENTS = STATEMENTS.filter((s) =>
  s.trimStart().toUpperCase().startsWith("UPDATE ENCUENTROS"),
);

interface ColumnRow extends RowDataPacket {
  columnName: string;
  dataType: string;
  maxLength: number | null;
  nullable: string;
  defaultValue: string | null;
}

let app: FastifyInstance;
let branchAr: number;
let branchEs: number;

async function runBackfill(): Promise<void> {
  for (const stmt of BACKFILL_STATEMENTS) {
    // Como en el test de la 0363: la migración corre tal cual la aplica el
    // runner (sin sentinel), sobre todos los gimnasios.
    await app.db.execute(
      sql.raw(
        `/* tenant-safe: migracion aplicada tal cual la corre el runner, recorre encuentros de todos los gimnasios */ ${stmt}`,
      ),
    );
  }
}

async function countriesOf(ids: number[]): Promise<string[]> {
  const rows = await app.db
    .select({
      id: schema.encuentros.id,
      country: schema.encuentros.country,
    })
    .from(schema.encuentros)
    .where(
      and(
        tenantWhere(schema.encuentros, ENC_CTX),
        inArray(schema.encuentros.id, ids),
      ),
    );
  const byId = new Map(rows.map((r) => [r.id, r.country]));
  return ids.map((id) => byId.get(id) ?? "(sin fila)");
}

describe("0369 encuentros: país del encuentro", () => {
  beforeAll(async () => {
    app = await createTestApp();
    branchAr = (await firstBranch(app)).id;
    const [{ id }] = await app.db
      .insert(schema.branches)
      .values({
        name: "Sede ES 221-05 migracion",
        code: "T22105-ES",
        country: "ES",
      })
      .$returningId();
    branchEs = id;
  });

  afterAll(async () => {
    // Los encuentros (sin cascada sobre la sede) caen primero con la limpieza.
    await cleanAllTestData(app);
    await app.db
      .delete(schema.branches)
      .where(eq(schema.branches.id, branchEs));
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
  });

  it("el SQL no tiene ';' dentro de comentarios y son dos sentencias: ALTER TABLE y UPDATE", () => {
    const offenders = SQL_TEXT.split("\n").filter(
      (line) => line.trimStart().startsWith("--") && line.includes(";"),
    );
    expect(offenders).toEqual([]);

    expect(STATEMENTS).toHaveLength(2);
    expect(STATEMENTS[0].trimStart().toUpperCase()).toMatch(/^ALTER TABLE/);
    expect(STATEMENTS[1].trimStart().toUpperCase()).toMatch(/^UPDATE/);
    expect(BACKFILL_STATEMENTS).toHaveLength(1);
  });

  it("no borra, relaja ni inserta nada", () => {
    expect(SQL_WITHOUT_COMMENTS).not.toMatch(
      /\b(DROP|DELETE|MODIFY|INSERT|RENAME|CHANGE)\b/i,
    );
  });

  it("el UPDATE lleva el WHERE que lo hace repetible", () => {
    const update = BACKFILL_STATEMENTS[0];
    expect(update).toContain("JSON_LENGTH");
    expect(update).toMatch(/branch_id IS NOT NULL/i);
  });

  it("country existe: varchar(2), no admite nulos y su valor por defecto es AR", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT COLUMN_NAME AS columnName, DATA_TYPE AS dataType,
              CHARACTER_MAXIMUM_LENGTH AS maxLength,
              IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaultValue
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encuentros'
          AND COLUMN_NAME = 'country'`,
    )) as [ColumnRow[], unknown];

    expect(rows).toHaveLength(1);
    expect(rows[0].dataType).toBe("varchar");
    expect(Number(rows[0].maxLength)).toBe(2);
    expect(rows[0].nullable).toBe("NO");
    expect(rows[0].defaultValue).toBe("AR");
  });

  it("scope_branch_ids sigue existiendo y sigue sin admitir nulos (DP-9)", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT IS_NULLABLE AS nullable
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'encuentros'
          AND COLUMN_NAME = 'scope_branch_ids'`,
    )) as [RowDataPacket[], unknown];

    expect(rows).toHaveLength(1);
    expect(rows[0].nullable).toBe("NO");
  });

  async function seedCases(): Promise<number[]> {
    // Los cuatro primeros parten como si fueran anteriores a la migración:
    // todos con el valor por defecto AR.
    const placeEs = await seedEncuentro(app, {
      branchId: branchEs,
      scopeBranchIds: [branchEs],
      country: "AR",
    });
    const otherPlaceFirstEs = await seedEncuentro(app, {
      branchId: null,
      placeName: "Parque de prueba",
      scopeBranchIds: [branchEs, branchAr],
      country: "AR",
    });
    const otherPlaceEmpty = await seedEncuentro(app, {
      branchId: null,
      placeName: "Plaza de prueba",
      scopeBranchIds: [],
      country: "AR",
    });
    const placeAr = await seedEncuentro(app, {
      branchId: branchAr,
      scopeBranchIds: [branchAr],
      country: "AR",
    });
    // El quinto es la forma de TODO encuentro nuevo de España después de la
    // fase: en otro lugar, con la lista vacía y el país ya puesto.
    const newEs = await seedEncuentro(app, {
      branchId: null,
      placeName: "Salón de prueba",
      scopeBranchIds: [],
      country: "ES",
    });
    return [placeEs, otherPlaceFirstEs, otherPlaceEmpty, placeAr, newEs].map(
      (s) => s.encuentroIds[0],
    );
  }

  it("relleno: toma el país del lugar, o de la primera sede convocada, y no toca al que no tiene ninguna de las dos", async () => {
    const ids = await seedCases();

    await runBackfill();

    expect(await countriesOf(ids)).toEqual(["ES", "ES", "AR", "AR", "ES"]);
  });

  it("es repetible: una segunda corrida deja las mismas filas y no le pisa el país a un encuentro nuevo de España", async () => {
    const ids = await seedCases();

    await runBackfill();
    await runBackfill();

    expect(await countriesOf(ids)).toEqual(["ES", "ES", "AR", "AR", "ES"]);
  });
});
