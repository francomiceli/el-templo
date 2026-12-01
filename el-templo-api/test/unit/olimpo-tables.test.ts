/**
 * Unit tests del registro de tablas del Olimpo (fase 221, plan 02).
 *
 * Puro, sin base: qué Aura cuenta en cada tabla (D-01 a D-04, D-03b), los textos
 * (D-09) y la red de "tipo nuevo sin decidir" contra el ENUM real del libro.
 */

import { describe, it, expect } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import * as schema from "../../src/db/schema";
import {
  OLIMPO_BOARD_SIZE,
  OLIMPO_TABLE_KEYS,
  OLIMPO_TABLES,
  OLIMPO_WEEK_SOURCES,
  olimpoTable,
} from "../../src/modules/aura/olimpo-tables";
import { ATTENDANCE_REVERSAL_REFERENCE } from "../../src/modules/aura/ledger-references";

/** Tipos del libro que NO cuentan en "Aura de la semana" (decisión explícita). */
const OUT_OF_WEEK = [
  "streak_bonus",
  "referral",
  "subscription_discount",
  "manual_adjustment",
  "challenge",
  "onboarding_completion",
  "program_completion",
  "tenure_milestone",
  "profile_photo",
] as const;

const FORBIDDEN_WORD = ["ran", "king"].join("");

describe("OLIMPO_TABLES", () => {
  it("tiene exactamente tres tablas, en el orden semana, recibida y mes", () => {
    expect(OLIMPO_TABLES.map((t) => t.key)).toEqual([
      "semana",
      "recibida",
      "mes",
    ]);
  });

  it("cada tabla dice su período: semana y recibida de una semana, mes de un mes (D-29)", () => {
    expect(OLIMPO_TABLES.map((t) => [t.key, t.period])).toEqual([
      ["semana", "week"],
      ["recibida", "week"],
      ["mes", "month"],
    ]);
  });

  it("los textos son los del contrato, letra por letra", () => {
    const [semana, recibida, mes] = OLIMPO_TABLES;
    expect(semana).toMatchObject({
      key: "semana",
      name: "Aura de la semana",
      blurb: "Clases, entrenamientos, encuentros y regalos",
      rule: "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros, más la que te regalan. Los premios de una sola vez no cuentan.",
    });
    expect(recibida).toMatchObject({
      key: "recibida",
      name: "Aura recibida",
      blurb: "La que te dieron profes y compañeros",
      rule: "Suma el Aura que te regalaron tus profes y tus compañeros en la semana.",
    });
    expect(mes).toMatchObject({
      key: "mes",
      name: "Aura del mes",
      blurb: "Clases, entrenamientos, encuentros y regalos",
      rule: "Suma el Aura de tus clases, entrenamientos, estiramientos y encuentros del mes, más la que te regalan. Los premios de una sola vez no cuentan.",
    });
  });

  it("la regla de mes no habla de lunes ni de semana", () => {
    const mes = olimpoTable("mes");
    expect(mes?.rule).not.toMatch(/lunes|semana/i);
  });

  it("cada nombre mide 18 caracteres o menos", () => {
    for (const t of OLIMPO_TABLES) {
      expect(t.name.length).toBeLessThanOrEqual(18);
    }
  });

  it("las claves no se repiten y OLIMPO_TABLE_KEYS las lista en el mismo orden", () => {
    const keys = OLIMPO_TABLES.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(OLIMPO_TABLE_KEYS).toEqual(keys);
    expect(OLIMPO_TABLE_KEYS).toEqual(["semana", "recibida", "mes"]);
  });

  it("ningún nombre, bajada ni regla contiene la palabra prohibida", () => {
    const re = new RegExp(FORBIDDEN_WORD, "i");
    for (const t of OLIMPO_TABLES) {
      expect(t.name).not.toMatch(re);
      expect(t.blurb).not.toMatch(re);
      expect(t.rule).not.toMatch(re);
    }
  });

  it("el filtro de cada tabla devuelve un fragmento SQL", () => {
    for (const t of OLIMPO_TABLES) {
      const f = t.filter();
      expect(f).toBeTruthy();
      expect(typeof f.getSQL).toBe("function");
    }
  });
});

describe("el SQL de cada filtro", () => {
  const dialect = new MySqlDialect();
  const render = (key: string) => {
    const table = olimpoTable(key);
    if (!table) throw new Error(`falta la tabla ${key}`);
    return dialect.sqlToQuery(table.filter());
  };

  it("semana: la lista cerrada de tipos más el par de la reversa de asistencia, con <=>", () => {
    const q = render("semana");
    expect(q.sql).toContain("<=>");
    expect(q.sql).toContain("`source_type` in");
    expect(q.params).toEqual([...OLIMPO_WEEK_SOURCES, "attendance_reversal"]);
  });

  it("mes: el mismo SQL y los mismos parámetros que semana, y no el de recibida (D-29)", () => {
    const mes = render("mes");
    const semana = render("semana");
    expect(mes.sql).toBe(semana.sql);
    expect(mes.params).toEqual(semana.params);
    expect(mes.params).toEqual([...OLIMPO_WEEK_SOURCES, "attendance_reversal"]);
    expect(mes.sql).toContain("<=>");
    expect(mes.sql).not.toBe(render("recibida").sql);
  });

  it("recibida: solo tipo social con las referencias de lo recibido, sin el punto de quien regala", () => {
    const q = render("recibida");
    expect(q.params).toEqual(["aura_gift", "aura_gift_void"]);
    expect(q.sql).toContain("'social'");
    expect(q.sql).not.toContain("<=>");
  });
});

describe("olimpoTable", () => {
  it("devuelve la tabla por clave y null si no existe", () => {
    expect(olimpoTable("semana")).toBe(OLIMPO_TABLES[0]);
    expect(olimpoTable("recibida")).toBe(OLIMPO_TABLES[1]);
    expect(olimpoTable("mes")).toBe(OLIMPO_TABLES[2]);
    expect(olimpoTable("otra")).toBeNull();
  });
});

describe("OLIMPO_BOARD_SIZE", () => {
  it("es 10", () => {
    expect(OLIMPO_BOARD_SIZE).toBe(10);
  });
});

describe("OLIMPO_WEEK_SOURCES (lista cerrada de lo que cuenta)", () => {
  it("es exactamente el conjunto decidido", () => {
    expect([...OLIMPO_WEEK_SOURCES].sort()).toEqual(
      [
        "attendance",
        "training_completion",
        "goal_plan_completion",
        "extra_block",
        "stretch",
        "encuentro",
        "social",
        "program_week_completion",
      ].sort(),
    );
  });

  it("adentro + afuera = todos los valores del ENUM del libro, sin faltantes, sobrantes ni repetidos", () => {
    const all = [...OLIMPO_WEEK_SOURCES, ...OUT_OF_WEEK];
    expect(new Set(all).size).toBe(all.length);
    expect([...all].sort()).toEqual(
      [...schema.auraTransactions.sourceType.enumValues].sort(),
    );
  });
});

describe("ATTENDANCE_REVERSAL_REFERENCE", () => {
  it('vale "attendance_reversal" y entra en la columna de referencia', () => {
    expect(ATTENDANCE_REVERSAL_REFERENCE).toBe("attendance_reversal");
    expect(ATTENDANCE_REVERSAL_REFERENCE.length).toBeLessThanOrEqual(50);
  });
});
