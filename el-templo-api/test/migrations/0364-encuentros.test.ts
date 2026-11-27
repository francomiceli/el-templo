/**
 * Fase 219 Plan 01: migración 0364 (tablas `encuentro_grupos`, `encuentros` y
 * `encuentro_inscripciones`, D-01, D-03, D-06, D-11, D-29, DP-1, DP-2).
 *
 * Se consulta INFORMATION_SCHEMA de la base del worker y no `_migrations` (el
 * runner de tests tolera errores de DDL). El candado de "una inscripción viva
 * por alumno y fecha" y las cascadas se prueban insertando filas de verdad.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanAllTestData, createTestMember, createTestApp } from "../helpers";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { addDays, todayInTz } from "../../src/modules/shared/date-utils";

const MIGRATION_SQL = path.resolve(
  __dirname,
  "../../src/db/migrations/0364_encuentros.sql",
);

const TZ = "America/Argentina/Buenos_Aires";

interface ColumnRow extends RowDataPacket {
  table: string;
  name: string;
  columnType: string;
  nullable: string;
  defaultValue: string | null;
  extra: string;
}

interface FkRow extends RowDataPacket {
  name: string;
  referenced: string;
  deleteRule: string;
}

interface CountRow extends RowDataPacket {
  total: number;
}

interface MysqlError {
  code?: string;
}

describe("Migración 0364 — encuentros", () => {
  let app: FastifyInstance;
  let userId: number;
  let branchId: number;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await cleanAllTestData(app);
    await app.close();
  });

  beforeEach(async () => {
    await cleanAllTestData(app);
    const member = await createTestMember(app);
    userId = member.id;
    branchId = Number(member.branchId ?? 1);
  });

  async function columns(): Promise<Map<string, ColumnRow>> {
    const [rows] = (await app.dbPool.query(
      `SELECT TABLE_NAME AS \`table\`, COLUMN_NAME AS name, COLUMN_TYPE AS columnType,
              IS_NULLABLE AS nullable, COLUMN_DEFAULT AS defaultValue, EXTRA AS extra
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME IN ('encuentro_grupos', 'encuentros', 'encuentro_inscripciones')`,
    )) as [ColumnRow[], unknown];
    return new Map(rows.map((r) => [`${r.table}.${r.name}`, r]));
  }

  async function insertGrupo(): Promise<number> {
    const [res] = (await app.dbPool.query(
      `INSERT INTO encuentro_grupos (tenant_id, created_by) VALUES (?, ?)`,
      [TENANT_TEMPLO, userId],
    )) as [ResultSetHeader, unknown];
    return res.insertId;
  }

  async function insertEncuentro(groupId: number): Promise<number> {
    const date = addDays(todayInTz(TZ), 10);
    const [res] = (await app.dbPool.query(
      `INSERT INTO encuentros
         (tenant_id, group_id, title, description, encuentro_date, start_time,
          branch_id, scope_branch_ids, timezone)
       VALUES (?, ?, 'Encuentro de prueba', 'Descripcion', ?, '10:00', ?, ?, ?)`,
      [TENANT_TEMPLO, groupId, date, branchId, JSON.stringify([branchId]), TZ],
    )) as [ResultSetHeader, unknown];
    return res.insertId;
  }

  async function insertInscripcion(
    encuentroId: number,
    status: "asiste" | "espera" | "baja",
  ): Promise<number> {
    const [res] = (await app.dbPool.query(
      `INSERT INTO encuentro_inscripciones (tenant_id, encuentro_id, user_id, status)
       VALUES (?, ?, ?, ?)`,
      [TENANT_TEMPLO, encuentroId, userId, status],
    )) as [ResultSetHeader, unknown];
    return res.insertId;
  }

  async function countRows(table: string, where: string): Promise<number> {
    const [rows] = (await app.dbPool.query(
      `SELECT COUNT(*) AS total FROM ${table} WHERE tenant_id = ${TENANT_TEMPLO} AND ${where}`,
    )) as [CountRow[], unknown];
    return Number(rows[0].total);
  }

  it("las tres tablas existen con tenant_id NOT NULL default 1", async () => {
    const cols = await columns();
    for (const table of [
      "encuentro_grupos",
      "encuentros",
      "encuentro_inscripciones",
    ]) {
      const col = cols.get(`${table}.tenant_id`);
      expect(col, `falta tenant_id en ${table}`).toBeDefined();
      expect(col!.nullable, `nulabilidad de tenant_id en ${table}`).toBe("NO");
      expect(String(col!.defaultValue)).toBe("1");
    }
  });

  it("defaults: signup_mode asisto, aura_amount 1, who_can_join activos, notify_on_publish 1, cover_kind dibujo, status activo", async () => {
    const cols = await columns();
    const expected: Record<string, string> = {
      "encuentro_grupos.signup_mode": "asisto",
      "encuentro_grupos.aura_amount": "1",
      "encuentro_grupos.who_can_join": "activos",
      "encuentro_grupos.notify_on_publish": "1",
      "encuentros.cover_kind": "dibujo",
      "encuentros.status": "activo",
    };
    for (const [key, value] of Object.entries(expected)) {
      const col = cols.get(key);
      expect(col, `falta la columna ${key}`).toBeDefined();
      expect(String(col!.defaultValue), `default de ${key}`).toBe(value);
    }
  });

  it("capacity, branch_id, schedule_id y arrival_time son nullables (D-06, D-03)", async () => {
    const cols = await columns();
    for (const key of [
      "encuentros.capacity",
      "encuentros.branch_id",
      "encuentros.arrival_time",
      "encuentros.place_name",
      "encuentros.place_address",
      "encuentro_grupos.schedule_id",
    ]) {
      const col = cols.get(key);
      expect(col, `falta la columna ${key}`).toBeDefined();
      expect(col!.nullable, `nulabilidad de ${key}`).toBe("YES");
    }
    // scope_branch_ids es obligatoria (D-11) y changed_fields no.
    expect(cols.get("encuentros.scope_branch_ids")!.nullable).toBe("NO");
    expect(cols.get("encuentros.changed_fields")!.nullable).toBe("YES");
  });

  it("live_slot es una columna generada VIRTUAL", async () => {
    const col = (await columns()).get("encuentro_inscripciones.live_slot");
    expect(col).toBeDefined();
    expect(col!.extra).toContain("VIRTUAL GENERATED");
  });

  it("D-17: una sola inscripción viva por alumno y fecha, y la baja libera el candado", async () => {
    const groupId = await insertGrupo();
    const encuentroId = await insertEncuentro(groupId);
    const firstId = await insertInscripcion(encuentroId, "asiste");

    let code: string | undefined;
    try {
      await insertInscripcion(encuentroId, "asiste");
    } catch (err: unknown) {
      code = (err as MysqlError).code;
    }
    expect(code).toBe("ER_DUP_ENTRY");

    // La espera tambien es una inscripcion viva: tampoco puede duplicarse.
    code = undefined;
    try {
      await insertInscripcion(encuentroId, "espera");
    } catch (err: unknown) {
      code = (err as MysqlError).code;
    }
    expect(code).toBe("ER_DUP_ENTRY");

    await app.dbPool.query(
      `UPDATE encuentro_inscripciones SET status = 'baja', left_at = NOW()
        WHERE tenant_id = ? AND id = ?`,
      [TENANT_TEMPLO, firstId],
    );
    // Dos bajas del mismo alumno conviven (varios NULL en el UNIQUE).
    await insertInscripcion(encuentroId, "baja");
    // Y despues de la baja puede volver a anotarse con una fila nueva.
    const secondId = await insertInscripcion(encuentroId, "asiste");
    expect(secondId).not.toBe(firstId);

    expect(
      await countRows(
        "encuentro_inscripciones",
        `encuentro_id = ${encuentroId} AND user_id = ${userId}`,
      ),
    ).toBe(3);
    expect(
      await countRows(
        "encuentro_inscripciones",
        `encuentro_id = ${encuentroId} AND user_id = ${userId} AND live_slot = 1`,
      ),
    ).toBe(1);
  });

  it("el mismo alumno puede estar vivo en dos fechas distintas del mismo grupo", async () => {
    const groupId = await insertGrupo();
    const first = await insertEncuentro(groupId);
    const second = await insertEncuentro(groupId);
    await insertInscripcion(first, "asiste");
    await expect(insertInscripcion(second, "asiste")).resolves.toBeGreaterThan(
      0,
    );
  });

  it("borrar la fecha borra sus inscripciones y borrar el grupo borra sus fechas (cascade)", async () => {
    const groupId = await insertGrupo();
    const encuentroId = await insertEncuentro(groupId);
    await insertInscripcion(encuentroId, "asiste");

    await app.dbPool.query(
      `DELETE FROM encuentros WHERE tenant_id = ? AND id = ?`,
      [TENANT_TEMPLO, encuentroId],
    );
    expect(
      await countRows(
        "encuentro_inscripciones",
        `encuentro_id = ${encuentroId}`,
      ),
    ).toBe(0);

    const otherEncuentro = await insertEncuentro(groupId);
    await insertInscripcion(otherEncuentro, "asiste");
    await app.dbPool.query(
      `DELETE FROM encuentro_grupos WHERE tenant_id = ? AND id = ?`,
      [TENANT_TEMPLO, groupId],
    );
    expect(await countRows("encuentros", `group_id = ${groupId}`)).toBe(0);
    expect(
      await countRows(
        "encuentro_inscripciones",
        `encuentro_id = ${otherEncuentro}`,
      ),
    ).toBe(0);
  });

  it("las FKs tienen su regla ON DELETE: cascada, SET NULL o ninguna (T-219-03)", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT k.CONSTRAINT_NAME AS name, k.REFERENCED_TABLE_NAME AS referenced,
              r.DELETE_RULE AS deleteRule
         FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k
         JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r
           ON r.CONSTRAINT_SCHEMA = k.TABLE_SCHEMA
          AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
          AND r.TABLE_NAME = k.TABLE_NAME
        WHERE k.TABLE_SCHEMA = DATABASE()
          AND k.TABLE_NAME IN ('encuentro_grupos', 'encuentros', 'encuentro_inscripciones')
          AND k.REFERENCED_TABLE_NAME IS NOT NULL`,
    )) as [FkRow[], unknown];
    const byName = new Map(rows.map((r) => [r.name, r]));
    expect(byName.size).toBe(10);
    const expected: Record<string, [string, string]> = {
      fk_encuentro_grupos_tenant: ["tenants", "NO ACTION"],
      fk_encuentro_grupos_schedule: ["schedules", "SET NULL"],
      fk_encuentro_grupos_created_by: ["users", "SET NULL"],
      fk_encuentros_tenant: ["tenants", "NO ACTION"],
      fk_encuentros_group: ["encuentro_grupos", "CASCADE"],
      fk_encuentros_branch: ["branches", "NO ACTION"],
      fk_encuentros_created_by: ["users", "SET NULL"],
      fk_encuentro_inscripciones_tenant: ["tenants", "NO ACTION"],
      fk_encuentro_inscripciones_encuentro: ["encuentros", "CASCADE"],
      fk_encuentro_inscripciones_user: ["users", "CASCADE"],
    };
    for (const [name, [referenced, rule]] of Object.entries(expected)) {
      const fk = byName.get(name);
      expect(fk, `falta la FK ${name}`).toBeDefined();
      expect(fk!.referenced, `tabla de ${name}`).toBe(referenced);
      // MySQL informa NO ACTION o RESTRICT según la versión para "sin cascada".
      if (rule === "NO ACTION") {
        expect(["NO ACTION", "RESTRICT"]).toContain(fk!.deleteRule);
      } else {
        expect(fk!.deleteRule, `regla de ${name}`).toBe(rule);
      }
    }
  });

  it("guard estático: ningún comentario SQL tiene punto y coma y no hay INSERT", () => {
    const sqlText = readFileSync(MIGRATION_SQL, "utf8");
    const commentsWithSeparator = sqlText
      .split("\n")
      .filter((line) => line.trimStart().startsWith("--") && line.includes(";"))
      // El separador del runner es una linea de comentario valida.
      .filter((line) => !line.includes("statement-breakpoint"));
    expect(commentsWithSeparator).toEqual([]);
    expect(sqlText).not.toMatch(/INSERT\s+INTO/i);
    expect((sqlText.match(/CREATE TABLE/g) ?? []).length).toBe(3);
    expect(sqlText).toContain("VIRTUAL");
  });
});
