/**
 * Fase 231 (plan 07, tarea 1) — el comparador de la verificación independiente.
 *
 * Sin base de datos. Prueba que el comparador deja ver todo lo que tiene que ver:
 * un valor distinto, un número sin consulta, una consulta con un número de más,
 * una marca, un `few` o un `worst` cambiados a mano, y un chequeo `control.*`.
 */
import { describe, it, expect, afterAll, beforeAll } from "vitest";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  PENDING_BLOCKS,
  VERIFICATION_FILES,
  compareNumbers,
  flattenMarks,
  flattenNumbers,
  parseTsv,
  renderSql,
  roundedPct,
  rowsToMap,
  type NumberMap,
} from "../../src/db/scripts/community_verification/compare-lib";

function map(entries: Record<string, number>): NumberMap {
  return new Map(Object.entries(entries));
}

describe("flattenNumbers", () => {
  const json = {
    quincena: { start: "2026-12-07", label: "7 al 20 de diciembre" },
    scope: { branchId: 7, country: "AR" },
    groups: {
      attended: { current: 6, previous: 5 },
      items: [
        {
          key: "gives",
          label: "Dan",
          current: { numerator: 2, denominator: 6, pct: 33 },
          previous: { numerator: 2, denominator: 5, pct: 40 },
        },
        {
          key: "watches",
          label: "Miran",
          current: { numerator: 0, denominator: 0, pct: null },
        },
      ],
    },
    steps: [
      { key: "a", worst: true, lost: 3, note: null, label: "texto" },
      { key: "b", worst: false, lost: 1, measured: true },
    ],
  };

  it("nombra cada número con su ruta y los elementos de una lista por su key", () => {
    const flat = flattenNumbers(json);

    expect(flat.get("groups.attended.current")).toBe(6);
    expect(flat.get("groups.items.gives.current.numerator")).toBe(2);
    expect(flat.get("groups.items.gives.previous.pct")).toBe(40);
    expect(flat.get("groups.items.watches.current.denominator")).toBe(0);
  });

  it("saltea scope, textos y null, y de los booleanos toma solo worst y few", () => {
    const flat = flattenNumbers({
      ...json,
      cut: { few: true, measured: true },
    });

    expect([...flat.keys()].some((key) => key.startsWith("scope"))).toBe(false);
    expect(flat.has("quincena.start")).toBe(false);
    expect(flat.has("groups.items.watches.current.pct")).toBe(false);
    expect(flat.get("steps.a.worst")).toBe(1);
    expect(flat.get("steps.b.worst")).toBe(0);
    expect(flat.get("cut.few")).toBe(1);
    expect(flat.has("cut.measured")).toBe(false);
    expect(flat.has("steps.b.measured")).toBe(false);
  });

  it("lanza si dos elementos de una lista tienen la misma key", () => {
    expect(() =>
      flattenNumbers({
        rows: [
          { key: "a", n: 1 },
          { key: "a", n: 2 },
        ],
      }),
    ).toThrow(/repetido/);
  });
});

describe("pct", () => {
  const ratio = (pct: number | null) => ({
    groups: {
      items: [{ key: "gives", current: { numerator: 1, denominator: 3, pct } }],
    },
  });
  const query = map({
    "groups.items.gives.current.numerator": 1,
    "groups.items.gives.current.denominator": 3,
  });

  it("un pct sin pctExact lo recalcula el comparador con el numerador y el denominador de la consulta", () => {
    const good = compareNumbers(flattenNumbers(ratio(33)), query, {
      pending: [],
    });
    expect(good.diffs).toEqual([]);

    const bad = compareNumbers(flattenNumbers(ratio(34)), query, {
      pending: [],
    });
    expect(bad.diffs).toHaveLength(1);
    expect(bad.diffs[0]).toMatchObject({
      kind: "value",
      key: "groups.items.gives.current.pct",
      expected: 33,
      actual: 34,
    });
  });

  it("redondea mitad hacia arriba y da null con denominador 0", () => {
    expect(roundedPct(1, 2)).toBe(50);
    expect(roundedPct(1, 8)).toBe(13); // 12,5
    expect(roundedPct(1, 3)).toBe(33);
    expect(roundedPct(2, 3)).toBe(67);
    expect(roundedPct(0, 0)).toBeNull();
    const empty = compareNumbers(
      flattenNumbers({ r: { numerator: 0, denominator: 0, pct: null } }),
      map({ "r.numerator": 0, "r.denominator": 0 }),
      { pending: [] },
    );
    expect(empty.diffs).toEqual([]);
    const wrong = compareNumbers(
      flattenNumbers({ r: { numerator: 0, denominator: 0, pct: 0 } }),
      map({ "r.numerator": 0, "r.denominator": 0 }),
      { pending: [] },
    );
    expect(wrong.diffs.map((d) => d.key)).toEqual(["r.pct"]);
  });

  it("un pct con pctExact al lado se compara contra la consulta", () => {
    const response = flattenNumbers({
      r: { numerator: 1, denominator: 3, pct: 33, pctExact: 33.3 },
    });
    const full = map({
      "r.numerator": 1,
      "r.denominator": 3,
      "r.pct": 33,
      "r.pctExact": 33.3,
    });
    expect(compareNumbers(response, full, { pending: [] }).diffs).toEqual([]);

    const changed = new Map(full).set("r.pct", 34);
    const result = compareNumbers(response, changed, { pending: [] });
    expect(result.diffs.map((d) => d.key)).toEqual(["r.pct"]);

    const missing = new Map(full);
    missing.delete("r.pctExact");
    expect(
      compareNumbers(response, missing, { pending: [] }).diffs.map(
        (d) => d.kind,
      ),
    ).toEqual(["no_query"]);
  });
});

describe("compareNumbers: tres clases de diferencia", () => {
  it("valor distinto, número sin consulta y consulta sin número", () => {
    const response = map({ "a.x": 1, "a.y": 2, "a.z": 3 });
    const query = map({ "a.x": 1, "a.y": 9, "a.w": 4 });

    const result = compareNumbers(response, query, { pending: [] });

    expect(result.diffs.map((d) => `${d.kind}:${d.key}`).sort()).toEqual([
      "no_number:a.w",
      "no_query:a.z",
      "value:a.y",
    ]);
    expect(result.compared).toBe(2);
  });

  it("los bloques pendientes se declaran, no se callan, y un pendiente con consulta se compara", () => {
    const response = map({ "groups.a": 1, "traits.rows.x.n": 2, "cuts.q": 3 });
    const query = map({ "groups.a": 1, "cuts.q": 5 });

    const result = compareNumbers(response, query, {
      pending: ["traits", "cuts"],
    });

    expect(result.pending).toEqual(["traits.rows.x.n"]);
    expect(result.diffs.map((d) => d.key)).toEqual(["cuts.q"]);
    // sin la declaración, el mismo número sin consulta es una diferencia
    const strict = compareNumbers(response, query, { pending: [] });
    expect(strict.diffs.map((d) => d.key).sort()).toEqual([
      "cuts.q",
      "traits.rows.x.n",
    ]);
  });

  it("desde el plan 08 no hay bloques pendientes: un número sin consulta siempre es una diferencia", () => {
    expect([...PENDING_BLOCKS]).toEqual([]);
    expect([...VERIFICATION_FILES]).toHaveLength(10);
    const result = compareNumbers(
      map({ "encuentros.rows.enc_1.notNotified": 3 }),
      map({}),
    );
    expect(result.diffs.map((d) => `${d.kind} ${d.key}`)).toEqual([
      "no_query encuentros.rows.enc_1.notNotified",
    ]);
    expect(result.pending).toEqual([]);
  });

  it("una fila control distinta de 0 es una diferencia, y una en 0 no", () => {
    const response = map({ "a.x": 1 });
    const ok = compareNumbers(
      response,
      map({ "a.x": 1, "control.sedes_sin_zona": 0 }),
      { pending: [] },
    );
    expect(ok.diffs).toEqual([]);
    expect(ok.controls).toBe(1);

    const bad = compareNumbers(
      response,
      map({ "a.x": 1, "control.sedes_sin_zona": 2 }),
      { pending: [] },
    );
    expect(bad.diffs).toHaveLength(1);
    expect(bad.diffs[0]).toMatchObject({ kind: "control", actual: 2 });
  });
});

describe("marcas, few y worst", () => {
  const ROW = "traits.rows.foo";
  /** Respuesta mínima de una fila con su marca. */
  function response(code: string, difference = [10, 10]) {
    return {
      traits: {
        rows: [
          {
            key: "foo",
            current: { difference: difference[0] },
            previous: { difference: difference[1] },
            mark: { code, label: "x" },
          },
        ],
      },
    };
  }
  /** Consulta de la fila con tamaños y diferencias. */
  function query(
    differences: [number, number],
    sizes: [number, number, number, number] = [30, 30, 30, 30],
  ): NumberMap {
    return map({
      [`${ROW}.current.difference`]: differences[0],
      [`${ROW}.previous.difference`]: differences[1],
      [`tam.${ROW}.current.group`]: sizes[0],
      [`tam.${ROW}.current.rest`]: sizes[1],
      [`tam.${ROW}.previous.group`]: sizes[2],
      [`tam.${ROW}.previous.rest`]: sizes[3],
    });
  }
  function codeDiffs(
    code: string,
    differences: [number, number],
    sizes?: [number, number, number, number],
  ) {
    const json = response(code, differences);
    return compareNumbers(flattenNumbers(json), query(differences, sizes), {
      pending: [],
      marks: flattenMarks(json),
    }).diffs;
  }

  it("recalcula el código con sus propios 10 y 30: bordes 9,9 / 10 y 29 / 30", () => {
    expect(codeDiffs("sustained", [10, 10])).toEqual([]);
    expect(codeDiffs("sustained", [-10, -12.5])).toEqual([]);
    expect(codeDiffs("not_sustained", [9.9, 10])).toEqual([]);
    expect(codeDiffs("not_sustained", [10, 9.9])).toEqual([]);
    expect(codeDiffs("not_sustained", [10, -10])).toEqual([]);
    expect(codeDiffs("not_sustained", [0, 0])).toEqual([]);
    expect(codeDiffs("few", [10, 10], [29, 30, 30, 30])).toEqual([]);
    expect(codeDiffs("few", [10, 10], [30, 30, 30, 29])).toEqual([]);
    expect(codeDiffs("sustained", [10, 10], [30, 30, 30, 30])).toEqual([]);
  });

  it("una marca cambiada a mano en el JSON es una diferencia", () => {
    expect(codeDiffs("sustained", [9.9, 10]).map((d) => d.kind)).toEqual([
      "mark",
    ]);
    expect(codeDiffs("not_sustained", [10, 10]).map((d) => d.kind)).toEqual([
      "mark",
    ]);
    expect(
      codeDiffs("sustained", [10, 10], [29, 30, 30, 30]).map((d) => d.kind),
    ).toEqual(["mark"]);
  });

  it("en los cortes el umbral es 8 (7,9 no pasa, 8 sí)", () => {
    const cut = "cuts.dimensions.branch.rows.7";
    function run(code: string, d: [number, number]) {
      const json = {
        cuts: {
          dimensions: [
            {
              key: "branch",
              rows: [
                {
                  key: "7",
                  current: { comparison: { difference: d[0] } },
                  previous: { comparison: { difference: d[1] } },
                  mark: { code },
                },
              ],
            },
          ],
        },
      };
      const q = map({
        [`${cut}.current.comparison.difference`]: d[0],
        [`${cut}.previous.comparison.difference`]: d[1],
        [`tam.${cut}.current.group`]: 40,
        [`tam.${cut}.current.rest`]: 40,
        [`tam.${cut}.previous.group`]: 40,
        [`tam.${cut}.previous.rest`]: 40,
      });
      return compareNumbers(flattenNumbers(json), q, {
        pending: [],
        marks: flattenMarks(json),
      }).diffs;
    }
    expect(run("sustained", [8, 8.5])).toEqual([]);
    expect(run("not_sustained", [7.9, 9])).toEqual([]);
    expect(run("sustained", [7.9, 9]).map((d) => d.kind)).toEqual(["mark"]);
  });

  it("sin comparación en alguna quincena es few", () => {
    const json = {
      traits: {
        rows: [{ key: "foo", mark: { code: "few" } }],
      },
    };
    const q = map({
      [`tam.${ROW}.current.group`]: 50,
      [`tam.${ROW}.current.rest`]: 50,
      [`tam.${ROW}.previous.group`]: 50,
      [`tam.${ROW}.previous.rest`]: 50,
      [`${ROW}.current.difference`]: 20,
    });
    const diffs = compareNumbers(flattenNumbers(json), q, {
      pending: [],
      marks: flattenMarks(json),
    }).diffs;
    // La consulta trae una diferencia que la respuesta no tiene, pero la marca coincide.
    expect(diffs.map((d) => d.kind)).toEqual(["no_number"]);
  });

  it("recalcula cada few con los tamaños de la consulta", () => {
    const row = "cuts.dimensions.plan.rows.trial";
    function run(few: boolean, sizes: number[], withDifferences: boolean) {
      const json = {
        cuts: { dimensions: [{ key: "plan", rows: [{ key: "trial", few }] }] },
      };
      const q = map({
        [`tam.${row}.current.group`]: sizes[0],
        [`tam.${row}.current.rest`]: sizes[1],
        [`tam.${row}.previous.group`]: sizes[2],
        [`tam.${row}.previous.rest`]: sizes[3],
        ...(withDifferences
          ? {
              [`${row}.current.comparison.difference`]: 12,
              [`${row}.previous.comparison.difference`]: 12,
            }
          : {}),
      });
      return compareNumbers(flattenNumbers(json), q, {
        pending: [],
      }).diffs.filter((d) => d.kind === "few" || d.kind === "sizes");
    }
    expect(run(false, [30, 30, 30, 30], true)).toEqual([]);
    expect(run(true, [29, 30, 30, 30], true)).toEqual([]);
    expect(run(true, [30, 30, 30, 30], false)).toEqual([]);
    expect(run(true, [30, 30, 30, 30], true).map((d) => d.kind)).toEqual([
      "few",
    ]);
    expect(run(false, [30, 30, 30, 29], true).map((d) => d.kind)).toEqual([
      "few",
    ]);
  });

  it("recalcula cada worst con los lost de la consulta: el mayor, el primero si empatan, ninguno si todos son 0", () => {
    function run(worst: boolean[], lost: number[]) {
      const json = {
        giftFunnel: {
          steps: worst.map((w, i) => ({ key: `s${i}`, worst: w })),
        },
      };
      const q = new Map<string, number>();
      lost.forEach((value, i) => q.set(`giftFunnel.steps.s${i}.lost`, value));
      return compareNumbers(flattenNumbers(json), q, {
        pending: [],
      }).diffs.filter((d) => d.kind === "worst");
    }
    expect(run([false, false, true], [0, 3, 7])).toEqual([]);
    expect(run([false, true, false], [0, 5, 5])).toEqual([]); // empate: el primero
    expect(run([false, false, false], [0, 0, 0])).toEqual([]);
    // cambiados a mano
    expect(run([false, false, true], [0, 7, 3]).map((d) => d.key)).toEqual([
      "giftFunnel.steps.s1.worst",
      "giftFunnel.steps.s2.worst",
    ]);
    expect(run([false, false, true], [0, 5, 5]).length).toBeGreaterThan(0);
    expect(run([true, false, false], [0, 0, 0]).map((d) => d.key)).toEqual([
      "giftFunnel.steps.s0.worst",
    ]);
  });

  it("las filas tam.* no se comparan con la respuesta, y una marca o un few sin tamaños es una diferencia", () => {
    const withSizes = compareNumbers(
      flattenNumbers(response("sustained")),
      query([10, 10]),
      { pending: [], marks: flattenMarks(response("sustained")) },
    );
    expect(withSizes.diffs.map((d) => d.kind)).toEqual([]);

    const noSizes = map({
      [`${ROW}.current.difference`]: 10,
      [`${ROW}.previous.difference`]: 10,
    });
    const markDiffs = compareNumbers(
      flattenNumbers(response("sustained")),
      noSizes,
      { pending: [], marks: flattenMarks(response("sustained")) },
    ).diffs;
    expect(markDiffs.map((d) => d.kind)).toEqual(["sizes"]);

    const fewJson = {
      cuts: { dimensions: [{ key: "plan", rows: [{ key: "x", few: false }] }] },
    };
    const fewDiffs = compareNumbers(flattenNumbers(fewJson), new Map(), {
      pending: [],
    }).diffs;
    expect(fewDiffs.map((d) => d.kind)).toEqual(["sizes"]);
  });
});

describe("bloques pendientes y recalculo", () => {
  it("las marcas, few y worst de un bloque pendiente sin consulta se declaran, no son diferencias", () => {
    const json = {
      groups: { a: 1 },
      traits: { rows: [{ key: "x", mark: { code: "few" } }] },
      cuts: { dimensions: [{ key: "plan", rows: [{ key: "t", few: true }] }] },
      giftFunnel: { steps: [{ key: "s", worst: true, lost: 4 }] },
    };
    const result = compareNumbers(
      flattenNumbers(json),
      map({ "groups.a": 1 }),
      {
        marks: flattenMarks(json),
        pending: ["traits", "cuts", "giftFunnel"],
      },
    );

    expect(result.diffs).toEqual([]);
    expect(result.pending.sort()).toEqual(
      [
        "cuts.dimensions.plan.rows.t.few",
        "giftFunnel.steps.s.lost",
        "giftFunnel.steps.s.worst",
        "traits.rows.x.mark",
      ].sort(),
    );
  });

  it("apenas la consulta cubre el bloque, las marcas y los worst se recalculan", () => {
    const json = {
      giftFunnel: {
        steps: [
          { key: "a", worst: true, lost: 4 },
          { key: "b", worst: false, lost: 9 },
        ],
      },
    };
    const query = map({
      "giftFunnel.steps.a.lost": 4,
      "giftFunnel.steps.b.lost": 9,
    });
    const result = compareNumbers(flattenNumbers(json), query);
    expect(result.diffs.map((d) => d.kind)).toEqual(["worst", "worst"]);
  });
});

describe("parseTsv y rowsToMap", () => {
  it("lee la salida de mysql --batch, con o sin cabecera", () => {
    const withHeader = "clave\tvalor\na.b\t3\nc.d\t4.5\n";
    expect([...parseTsv(withHeader)]).toEqual([
      ["a.b", 3],
      ["c.d", 4.5],
    ]);
    expect(parseTsv("a.b\t3\n").get("a.b")).toBe(3);
  });

  it("lanza con una clave repetida, un valor que no es número o una fila rara", () => {
    expect(() => parseTsv("a\t1\na\t2\n")).toThrow(/repetida/);
    expect(() => parseTsv("a\tNULL\n")).toThrow(/número/);
    expect(() => parseTsv("a\t1\t2\n")).toThrow(/columnas/);
    expect(() => rowsToMap([{ clave: "a", valor: null }])).toThrow(/número/);
  });
});

describe("renderSql", () => {
  let dir: string;
  const params = { start: "2026-12-07", branchId: 0, country: "AR" };

  beforeAll(() => {
    dir = mkdtempSync(path.join(tmpdir(), "verif-lib-"));
    writeFileSync(
      path.join(dir, "_personas.sql"),
      "base AS (SELECT '{{inicio}}' AS d, {{sede}} AS s)\n",
    );
    writeFileSync(
      path.join(dir, "uno.sql"),
      "WITH {{personas}}\nSELECT '{{pais}}' AS p FROM base;\n",
    );
    writeFileSync(path.join(dir, "malo.sql"), "SELECT {{otro}};\n");
    writeFileSync(
      path.join(dir, "hoy.sql"),
      "WITH {{personas}}\nSELECT DATEDIFF('{{hoy}}', '{{inicio}}') FROM base;\n",
    );
  });
  afterAll(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("inserta la base común y reemplaza inicio, sede y país", () => {
    const text = renderSql(
      "uno.sql",
      { ...params, branchId: 12, country: "ES" },
      dir,
    );
    expect(text).toContain("base AS (SELECT '2026-12-07' AS d, 12 AS s)");
    expect(text).toContain("SELECT 'ES' AS p FROM base;");
    expect(text).not.toContain("{{");
  });

  it("acepta solo una fecha válida, un id entero mayor o igual a 0 y AR o ES", () => {
    for (const start of [
      "2026-13-01",
      "2026-02-30",
      "26-12-07",
      "2026-12-07'; DROP",
      "",
    ]) {
      expect(() => renderSql("uno.sql", { ...params, start }, dir)).toThrow(
        /fecha/,
      );
    }
    for (const branchId of [-1, 1.5, Number.NaN, 1e12, Number("1; DROP")]) {
      expect(() => renderSql("uno.sql", { ...params, branchId }, dir)).toThrow(
        /sede/,
      );
    }
    for (const country of ["BR", "ar", "AR' OR '1'='1", ""]) {
      expect(() => renderSql("uno.sql", { ...params, country }, dir)).toThrow(
        /país/,
      );
    }
    expect(() => renderSql("uno.sql", params, dir)).not.toThrow();
    expect(() =>
      renderSql("uno.sql", { ...params, branchId: 0 }, dir),
    ).not.toThrow();
  });

  it("reemplaza {{hoy}} con el día pedido y, si no se pide, con uno válido de hoy", () => {
    const given = renderSql("hoy.sql", { ...params, today: "2026-12-30" }, dir);
    expect(given).toContain("DATEDIFF('2026-12-30', '2026-12-07')");
    const byDefault = renderSql("hoy.sql", params, dir);
    expect(byDefault).toMatch(/DATEDIFF\('\d{4}-\d{2}-\d{2}', '2026-12-07'\)/);
    for (const today of ["2026-02-30", "hoy", "2026-12-30'; DROP"]) {
      expect(() => renderSql("hoy.sql", { ...params, today }, dir)).toThrow(
        /hoy/,
      );
    }
  });

  it("lanza si queda un marcador sin reemplazar y si el nombre del archivo no es válido", () => {
    expect(() => renderSql("malo.sql", params, dir)).toThrow(/marcador/);
    expect(() => renderSql("../uno.sql", params, dir)).toThrow(/nombre/);
  });
});
