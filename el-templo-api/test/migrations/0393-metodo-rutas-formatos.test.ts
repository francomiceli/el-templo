/**
 * Fase 228 Plan 25: migración 0393 (El método: `routes.description` con la
 * línea de qué trabaja cada ruta, y tildes y voseo en los formatos usados en
 * clase).
 *
 * Los guards sobre el texto del SQL son estáticos. El comportamiento se prueba
 * en vivo DENTRO de una transacción que siempre se deshace (ROLLBACK): se
 * siembran las filas viejas, se corren las sentencias del archivo real y se
 * mira el resultado. La base del worker queda como estaba.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import type { RowDataPacket } from "mysql2";
import { readFileSync } from "node:fs";
import path from "node:path";
import { splitSqlStatements } from "../../src/db/run-migrations";
import { createTestApp } from "../helpers";

const SQL_FILE = path.resolve(
  __dirname,
  "../../src/db/migrations/0393_metodo_rutas_formatos.sql",
);

const ROUTE_CODES = [
  "BL",
  "DS",
  "FL",
  "FLR",
  "HD/ID",
  "HSPU",
  "HT",
  "L",
  "MN/RP",
  "MU",
  "NC",
  "OAP",
  "OAPU",
  "OAR",
  "PHS",
  "PL",
  "PLPU",
  "PS",
  "QC",
  "REVERSE HYPER",
  "SIDE PCK",
  "SS",
  "SU",
  "TTB",
  "AF",
  "BRIDGE",
  "FB",
  "HR",
  "HS",
  "PIKE",
  "SPAGAT",
];

interface ColumnRow extends RowDataPacket {
  dataType: string;
  maxLength: number;
  isNullable: string;
}

interface DescRow extends RowDataPacket {
  description: string | null;
}

/** Quita los comentarios `--` del principio de una sentencia (el primer chunk lleva el encabezado). */
function stripComments(statement: string): string {
  return statement
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n")
    .trim();
}

describe("migración 0393 — El método: rutas y formatos (fase 228)", () => {
  let app: FastifyInstance;
  const sql = readFileSync(SQL_FILE, "utf8");
  const statements = splitSqlStatements(sql).map(stripComments);
  const routeUpdates = statements.filter((s) =>
    s.startsWith("UPDATE `routes` SET `description`"),
  );
  const formatUpdates = statements.filter((s) =>
    s.startsWith("UPDATE `formats`"),
  );

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("la columna routes.description existe, es VARCHAR(255) y acepta NULL", async () => {
    const [rows] = (await app.dbPool.query(
      `SELECT DATA_TYPE AS dataType, CHARACTER_MAXIMUM_LENGTH AS maxLength, IS_NULLABLE AS isNullable
         FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'routes' AND COLUMN_NAME = 'description'`,
    )) as [ColumnRow[], unknown];
    expect(rows).toHaveLength(1);
    expect(rows[0].dataType).toBe("varchar");
    expect(Number(rows[0].maxLength)).toBe(255);
    expect(rows[0].isNullable).toBe("YES");
  });

  it("ningún comentario del SQL contiene `;`", () => {
    const comments = sql
      .split("\n")
      .filter((line) => line.trimStart().startsWith("--"))
      .filter((line) => !line.startsWith("--> statement-breakpoint"));
    expect(comments.length).toBeGreaterThan(0);
    for (const line of comments) {
      expect(line, `comentario con ';': ${line}`).not.toContain(";");
    }
  });

  it("son 54 sentencias: 1 ALTER, 31 UPDATE de rutas y 22 UPDATE de formatos, en ese orden", () => {
    expect(statements).toHaveLength(54);
    expect(statements[0]).toBe(
      "ALTER TABLE `routes` ADD COLUMN `description` VARCHAR(255) NULL;",
    );
    expect(routeUpdates).toHaveLength(31);
    expect(formatUpdates).toHaveLength(22);
    expect(statements.slice(1, 32)).toEqual(routeUpdates);
    expect(statements.slice(32)).toEqual(formatUpdates);
  });

  it("toda sentencia UPDATE filtra por tenant_id = 1 y ninguna es INSERT ni DELETE", () => {
    for (const st of statements.slice(1)) {
      expect(st).toMatch(/^UPDATE `(routes|formats)` SET `description` = '/);
      expect(st).toContain("`tenant_id` = 1");
      expect(st).not.toMatch(/\bINSERT\b|\bDELETE\b/i);
    }
  });

  it("los 31 códigos de rutas son exactamente los esperados, sin repetidos", () => {
    const codes = routeUpdates.map((st) => {
      const m = st.match(/AND `code` = '([^']+)';$/);
      expect(m, `sin código: ${st}`).not.toBeNull();
      return m ? m[1] : "";
    });
    expect(new Set(codes).size).toBe(31);
    expect([...codes].sort()).toEqual([...ROUTE_CODES].sort());
  });

  it("ninguna sentencia menciona display_name (el árbol de todos los alumnos no cambia)", () => {
    expect(sql).not.toContain("display_name");
    for (const st of statements) expect(st).not.toContain("display_name");
  });

  it("todo UPDATE de formats exige el texto viejo exacto", () => {
    for (const st of formatUpdates) {
      expect(st).toMatch(/AND `description` = '[^']+';$/);
      expect(st).toMatch(/AND `name` = '[^']+' AND `description` = /);
    }
  });

  it("ningún texto entre comillas supera 255 caracteres ni contiene `;`", () => {
    for (const st of statements.slice(1)) {
      const body = st.replace(/;$/, "");
      const literals = body.match(/'[^']*'/g) ?? [];
      expect(literals.length).toBeGreaterThan(0);
      for (const lit of literals) {
        expect(lit.length - 2, lit).toBeLessThanOrEqual(255);
        expect(lit, lit).not.toContain(";");
      }
    }
  });

  it("aplicada sobre filas sembradas dentro de una transacción: carga las 31 líneas, corrige formatos viejos, respeta lo editado y es idempotente", async () => {
    const conn = await app.dbPool.getConnection();
    try {
      await conn.beginTransaction();

      // Rutas del tenant 1 sin línea (no quedan: se deshace al final).
      for (const code of ROUTE_CODES) {
        await conn.query(
          "INSERT INTO routes (tenant_id, code, description) VALUES (1, ?, NULL) ON DUPLICATE KEY UPDATE description = NULL",
          [code],
        );
      }

      // Formatos: el viejo exacto de cada UPDATE, y uno con texto editado.
      const parsed = formatUpdates.map((st) => {
        const m = st.match(
          /SET `description` = '([^']+)' WHERE `tenant_id` = 1 AND `name` = '([^']+)' AND `description` = '([^']+)';$/,
        );
        expect(m, `no se pudo leer: ${st}`).not.toBeNull();
        return {
          next: m ? m[1] : "",
          name: m ? m[2] : "",
          prev: m ? m[3] : "",
        };
      });
      const edited = parsed[0];
      for (const f of parsed) {
        const text = f.name === edited.name ? "Texto editado por el staff" : f.prev;
        await conn.query(
          "INSERT INTO formats (tenant_id, name, description) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE description = VALUES(description)",
          [f.name, text],
        );
      }

      for (let pass = 0; pass < 2; pass++) {
        for (const st of statements.slice(1)) await conn.query(st);

        for (const st of routeUpdates) {
          const m = st.match(
            /SET `description` = '([^']+)' WHERE `tenant_id` = 1 AND `code` = '([^']+)';$/,
          );
          expect(m, `no se pudo leer: ${st}`).not.toBeNull();
          const [rows] = (await conn.query(
            "SELECT description FROM routes WHERE tenant_id = 1 AND code = ?",
            [m ? m[2] : ""],
          )) as [DescRow[], unknown];
          expect(rows).toHaveLength(1);
          expect(rows[0].description, `ruta ${m ? m[2] : ""}`).toBe(
            m ? m[1] : "",
          );
        }

        for (const f of parsed) {
          const [rows] = (await conn.query(
            "SELECT description FROM formats WHERE tenant_id = 1 AND name = ?",
            [f.name],
          )) as [DescRow[], unknown];
          expect(rows).toHaveLength(1);
          expect(rows[0].description, `formato ${f.name}`).toBe(
            f.name === edited.name ? "Texto editado por el staff" : f.next,
          );
        }
      }
    } finally {
      await conn.rollback();
      conn.release();
    }
  });

  it("(base de test) si la ruta BL del tenant 1 existe, su línea es la de la migración; si no, se salta", async (ctx) => {
    const [rows] = (await app.dbPool.query(
      "SELECT description FROM routes WHERE tenant_id = 1 AND code = 'BL'",
    )) as [DescRow[], unknown];
    if (rows.length === 0) ctx.skip();
    // La base del worker aplicó la migración al crearse, pero otro test pudo
    // sembrar la ruta después: se acepta nulo o la línea de la migración.
    const linea =
      "Sostenés el cuerpo horizontal colgado de la barra, boca abajo, con la fuerza de hombros y espalda.";
    expect([null, linea]).toContain(rows[0].description);
  });
});
