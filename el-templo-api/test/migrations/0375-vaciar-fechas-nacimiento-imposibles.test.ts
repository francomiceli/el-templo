/**
 * Migración 0375: vacía las fechas de nacimiento imposibles (menos de 10 o más
 * de 110 años), la misma regla que valida el alta y la edición desde
 * src/modules/members/date-of-birth.ts.
 *
 * - Guard estático: sin `;` dentro de un comentario, una sola sentencia UPDATE
 *   sobre users.date_of_birth y nada destructivo.
 * - Comportamiento: la base del worker ya la aplicó al arrancar, así que se
 *   vuelve a ejecutar sobre alumnos con fechas puestas a mano y se mira qué
 *   quedó (y que una segunda pasada no cambia nada).
 *
 * COMO CORRERLO
 * -------------
 *   pnpm exec vitest run test/migrations/0375-vaciar-fechas-nacimiento-imposibles.test.ts --hookTimeout=480000
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createTestApp, createTestMember } from "../helpers";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { users } from "../../src/db/schema/users";
import { tenantWhere } from "../../src/modules/shared/tenant";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

const TEMPLO_CTX = { tenantId: TENANT_TEMPLO };

const MIGRATION = path.resolve(
  __dirname,
  "../../src/db/migrations/0375_vaciar_fechas_nacimiento_imposibles.sql",
);
const SQL_TEXT = readFileSync(MIGRATION, "utf8");
const STATEMENTS = splitSqlStatements(SQL_TEXT);

/** "YYYY-MM-DD" de hoy menos `years` años y `days` días (UTC, como CURDATE del server). */
function yearsAgo(years: number, days = 0): string {
  const d = new Date();
  d.setUTCFullYear(d.getUTCFullYear() - years);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

let app: FastifyInstance;

describe("0375 users: fechas de nacimiento imposibles", () => {
  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("el SQL no tiene ';' dentro de comentarios y es un solo UPDATE de date_of_birth", () => {
    const offenders = SQL_TEXT.split("\n").filter(
      (line) => line.trimStart().startsWith("--") && line.includes(";"),
    );
    expect(offenders).toEqual([]);
    expect(STATEMENTS).toHaveLength(1);
    const statement = STATEMENTS[0] ?? "";
    expect(statement).toMatch(/^UPDATE `users`/);
    expect(statement).toContain("SET `date_of_birth` = NULL");
    expect(statement).not.toMatch(/\b(DELETE|DROP|TRUNCATE|ALTER)\b/i);
  });

  it("vacía las de menos de 10 y más de 110 años, deja las plausibles y es idempotente", async () => {
    const cases: Array<{ dob: string; expected: string | null }> = [
      { dob: yearsAgo(0, 30), expected: null }, // el año del alta (caso de prod)
      { dob: yearsAgo(2), expected: null },
      { dob: yearsAgo(9, 1), expected: null },
      { dob: yearsAgo(120), expected: null },
      { dob: "1111-01-01", expected: null },
      { dob: yearsAgo(11), expected: yearsAgo(11) }, // borde con margen: no se toca
      { dob: yearsAgo(15), expected: yearsAgo(15) }, // menor real
      { dob: "1990-05-15", expected: "1990-05-15" },
      { dob: yearsAgo(100), expected: yearsAgo(100) },
    ];
    const ids: number[] = [];
    for (const c of cases) {
      const member = await createTestMember(app);
      await app.db
        .update(users)
        .set({ dateOfBirth: c.dob })
        .where(and(tenantWhere(users, TEMPLO_CTX), eq(users.id, member.id)));
      ids.push(member.id);
    }

    for (let pass = 0; pass < 2; pass++) {
      for (const statement of STATEMENTS) {
        // Como la corre el runner (sin sentinel), sobre todos los gimnasios.
        await app.dbPool.query(
          `/* tenant-safe: migracion aplicada tal cual la corre el runner, vacia fechas imposibles de todos los gimnasios */ ${statement}`,
        );
      }
      const rows = await app.db
        .select({ id: users.id, dob: users.dateOfBirth })
        .from(users)
        .where(and(tenantWhere(users, TEMPLO_CTX), inArray(users.id, ids)));
      const byId = new Map(rows.map((r) => [r.id, r.dob]));
      cases.forEach((c, i) => {
        expect(byId.get(ids[i] ?? -1) ?? null, `${c.dob} (pasada ${pass + 1})`).toBe(
          c.expected,
        );
      });
    }
  });
});
