/**
 * Unit tests del desglose del Aura de una fila del Olimpo (2026-12-08).
 *
 * Puro, sin base: cómo se agrupan las filas del libro en renglones
 * (`buildOlimpoBreakdown`) y la clave opaca de cada fila (`olimpoRowRef`).
 *
 * Privacidad: un regalo entre personas sale solo como "Aura recibida" o "Aura
 * dada"; el motivo solo existe para lo que da el gimnasio.
 */

import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { ENCUENTRO_AURA_REFERENCE } from "../../src/modules/encuentros/rules";
import { GIFT_REFERENCE } from "../../src/modules/aura/gift-rules";
import { GRANT_REFERENCE } from "../../src/modules/aura/grant-rules";
import { ATTENDANCE_REVERSAL_REFERENCE } from "../../src/modules/aura/ledger-references";
import { SHARE_REFERENCE } from "../../src/modules/share/rules";
import {
  OLIMPO_BREAKDOWN_GROUPS,
  buildOlimpoBreakdown,
  olimpoBreakdownGrantIds,
  olimpoBreakdownGroupKey,
  olimpoBreakdownInscripcionIds,
  type OlimpoBreakdownLedgerRow,
} from "../../src/modules/aura/olimpo-breakdown";
import {
  OLIMPO_ROW_REF_PATTERN,
  olimpoRowRef,
  olimpoRowRefMatches,
} from "../../src/modules/aura/olimpo-row-ref";
import { OLIMPO_WEEK_SOURCES } from "../../src/modules/aura/olimpo-tables";

const FORBIDDEN_WORD = ["ran", "king"].join("");

function row(
  sourceType: string,
  amount: number,
  referenceType: string | null = null,
  referenceId: number | null = null,
): OlimpoBreakdownLedgerRow {
  return { sourceType, amount, referenceType, referenceId };
}

describe("olimpoBreakdownGroupKey", () => {
  it("cada tipo de la lista cerrada del Olimpo tiene un grupo propio (ninguno cae en 'otros')", () => {
    for (const source of OLIMPO_WEEK_SOURCES) {
      if (source === "social") continue;
      expect(olimpoBreakdownGroupKey(row(source, 1)), source).not.toBe("otros");
    }
  });

  it("una fila de encuentro va a la clave de su encuentro; sin título, a 'encuentro:0'", () => {
    const info = new Map([[201, { encuentroId: 11, title: "Fiesta" }]]);
    expect(
      olimpoBreakdownGroupKey(
        row("encuentro", 10, "encuentro_asisto", 201),
        info,
      ),
    ).toBe("encuentro:11");
    expect(
      olimpoBreakdownGroupKey(
        row("encuentro", 10, "encuentro_asisto", 999),
        info,
      ),
    ).toBe("encuentro:0");
  });

  it("'social' se parte por referencia: regalo y su anulación = recibida; punto de quien regala y su retiro = dada", () => {
    expect(olimpoBreakdownGroupKey(row("social", 2, GIFT_REFERENCE.gift))).toBe(
      "recibida",
    );
    expect(
      olimpoBreakdownGroupKey(row("social", -2, GIFT_REFERENCE.void)),
    ).toBe("recibida");
    expect(
      olimpoBreakdownGroupKey(row("social", 1, GIFT_REFERENCE.giver)),
    ).toBe("dada");
    expect(
      olimpoBreakdownGroupKey(row("social", -1, GIFT_REFERENCE.giverVoid)),
    ).toBe("dada");
    expect(olimpoBreakdownGroupKey(row("social", 1))).toBe("otros");
  });

  it("la reversa de asistencia va con la asistencia y lo del gimnasio, un grupo por entrega", () => {
    expect(
      olimpoBreakdownGroupKey(
        row("manual_adjustment", -5, ATTENDANCE_REVERSAL_REFERENCE),
      ),
    ).toBe("asistencia");
    expect(
      olimpoBreakdownGroupKey(
        row("manual_adjustment", 10, GRANT_REFERENCE.grant, 7),
      ),
    ).toBe("gimnasio:7");
    expect(
      olimpoBreakdownGroupKey(
        row("manual_adjustment", -10, GRANT_REFERENCE.void, 7),
      ),
    ).toBe("gimnasio:7");
    expect(olimpoBreakdownGroupKey(row("manual_adjustment", 3))).toBe("otros");
  });
});

describe("buildOlimpoBreakdown", () => {
  it("el ejemplo de Franco: asistencia, Aura dada, Aura recibida y dos entregas del gimnasio con su motivo", () => {
    const view = buildOlimpoBreakdown(
      [
        row("attendance", 5),
        row("attendance", 5),
        row("attendance", 5),
        row("attendance", 5),
        row("social", 1, GIFT_REFERENCE.giver),
        row("social", 1, GIFT_REFERENCE.giver),
        row("social", 2, GIFT_REFERENCE.gift),
        row("social", 2, GIFT_REFERENCE.gift),
        row("manual_adjustment", 10, GRANT_REFERENCE.grant, 31),
        row("manual_adjustment", 10, GRANT_REFERENCE.grant, 32),
      ],
      new Map([
        [31, "Caminata sierra de los difuntos"],
        [32, "Masterclass de verticales"],
      ]),
    );

    expect(view.lines).toEqual([
      { key: "asistencia", label: "Asistencia a clase", aura: 20 },
      { key: "dada", label: "Aura dada", aura: 2 },
      { key: "recibida", label: "Aura recibida", aura: 4 },
      {
        key: "gimnasio:31",
        label: "Caminata sierra de los difuntos",
        aura: 10,
      },
      { key: "gimnasio:32", label: "Masterclass de verticales", aura: 10 },
    ]);
    expect(view.total).toBe(46);
  });

  it("el total es SIEMPRE la suma de todas las filas, también con tipos sin grupo", () => {
    const rows = [
      row("attendance", 5),
      row("stretch", 1),
      row("encuentro", 10),
      row("encuentro", -10),
      row("social", 3),
      row("algo_nuevo", 4),
    ];
    const view = buildOlimpoBreakdown(rows, new Map());
    expect(view.total).toBe(rows.reduce((sum, r) => sum + r.amount, 0));
    expect(view.lines.map((l) => l.key)).toEqual([
      "asistencia",
      "estiramiento",
      "otros",
    ]);
    expect(view.lines.at(-1)).toEqual({
      key: "otros",
      label: "Otra Aura",
      aura: 7,
    });
  });

  it("un grupo que queda en 0 no se muestra: asistencia con su reversa y entrega anulada en el mismo período", () => {
    const view = buildOlimpoBreakdown(
      [
        row("attendance", 5),
        row("manual_adjustment", -5, ATTENDANCE_REVERSAL_REFERENCE),
        row("manual_adjustment", 10, GRANT_REFERENCE.grant, 4),
        row("manual_adjustment", -10, GRANT_REFERENCE.void, 4),
        row("training_completion", 3),
      ],
      new Map([[4, "Caminata"]]),
    );
    expect(view.lines).toEqual([
      { key: "entrenamiento", label: "Entrenamiento en la app", aura: 3 },
    ]);
    expect(view.total).toBe(3);
  });

  it("una entrega del gimnasio anulada en un período posterior resta y lo dice; sin motivo usa el texto genérico", () => {
    const view = buildOlimpoBreakdown(
      [
        row("attendance", 20),
        row("manual_adjustment", -10, GRANT_REFERENCE.void, 9),
        row("manual_adjustment", 5, GRANT_REFERENCE.grant, 10),
      ],
      new Map([[9, "Caminata"]]),
    );
    expect(view.lines).toEqual([
      { key: "asistencia", label: "Asistencia a clase", aura: 20 },
      { key: "gimnasio:9", label: "Caminata (anulada)", aura: -10 },
      { key: "gimnasio:10", label: "Aura del gimnasio", aura: 5 },
    ]);
    expect(view.total).toBe(15);
  });

  it("el Aura por compartir va en un solo renglón «Compartir», sin decir qué pieza", () => {
    const view = buildOlimpoBreakdown(
      [
        row("manual_adjustment", 2, SHARE_REFERENCE, 31),
        row("attendance", 5),
        row("manual_adjustment", 2, SHARE_REFERENCE, 32),
        row("manual_adjustment", 3, "otro_ajuste", 7),
      ],
      new Map(),
    );
    expect(view.lines).toEqual([
      { key: "asistencia", label: "Asistencia a clase", aura: 5 },
      { key: "compartir", label: "Compartir", aura: 4 },
      { key: "otros", label: "Otra Aura", aura: 3 },
    ]);
    expect(view.total).toBe(12);
  });

  it("los grupos fijos salen en su orden, sin importar el orden del libro", () => {
    const view = buildOlimpoBreakdown(
      [
        row("social", 2, GIFT_REFERENCE.gift),
        row("encuentro", 10),
        row("program_week_completion", 4),
        row("stretch", 1),
        row("extra_block", 2),
        row("goal_plan_completion", 3),
        row("training_completion", 3),
        row("social", 1, GIFT_REFERENCE.giver),
        row("manual_adjustment", 2, SHARE_REFERENCE, 31),
        row("attendance", 5),
      ],
      new Map(),
    );
    // Los encuentros ya no son un grupo fijo: van después de los fijos.
    expect(view.lines.map((l) => l.key)).toEqual([
      ...OLIMPO_BREAKDOWN_GROUPS.map((g) => g.key),
      "encuentro:0",
    ]);
  });

  it("el orden completo: fijos, encuentros (como aparecen en el libro), entregas del gimnasio y 'Otra Aura' al final", () => {
    const view = buildOlimpoBreakdown(
      [
        row("algo_nuevo", 1),
        row("manual_adjustment", 10, GRANT_REFERENCE.grant, 5),
        row("encuentro", 10, ENCUENTRO_AURA_REFERENCE.asisto, 202),
        row("attendance", 5),
        row("encuentro", 10, ENCUENTRO_AURA_REFERENCE.asisto, 201),
      ],
      new Map([[5, "Caminata"]]),
      new Map([
        [201, { encuentroId: 11, title: "Fiesta" }],
        [202, { encuentroId: 12, title: "Retiro" }],
      ]),
    );
    expect(view.lines.map((l) => l.key)).toEqual([
      "asistencia",
      "encuentro:12",
      "encuentro:11",
      "gimnasio:5",
      "otros",
    ]);
  });

  it("cada encuentro va en su renglón con su título; dos inscripciones al mismo encuentro se suman", () => {
    const view = buildOlimpoBreakdown(
      [
        row("encuentro", 10, ENCUENTRO_AURA_REFERENCE.asisto, 201),
        row("encuentro", 3, ENCUENTRO_AURA_REFERENCE.asisto, 202),
        row("encuentro", 2, ENCUENTRO_AURA_REFERENCE.asisto, 203),
      ],
      new Map(),
      new Map([
        [201, { encuentroId: 11, title: "Fiesta de fin de año" }],
        [202, { encuentroId: 12, title: "  Retiro de verano " }],
        [203, { encuentroId: 12, title: "Retiro de verano" }],
      ]),
    );
    expect(view.lines).toEqual([
      { key: "encuentro:11", label: "Fiesta de fin de año", aura: 10 },
      { key: "encuentro:12", label: "Retiro de verano", aura: 5 },
    ]);
    expect(view.total).toBe(15);
  });

  it("alta y baja del mismo encuentro en el período no dejan renglón; una baja sola resta y lo dice", () => {
    const view = buildOlimpoBreakdown(
      [
        row("encuentro", 10, ENCUENTRO_AURA_REFERENCE.asisto, 201),
        row("encuentro", -10, ENCUENTRO_AURA_REFERENCE.baja, 201),
        row("encuentro", -5, ENCUENTRO_AURA_REFERENCE.baja, 202),
      ],
      new Map(),
      new Map([
        [201, { encuentroId: 11, title: "Fiesta" }],
        [202, { encuentroId: 12, title: "Retiro" }],
      ]),
    );
    expect(view.lines).toEqual([
      { key: "encuentro:12", label: "Retiro (baja)", aura: -5 },
    ]);
    expect(view.total).toBe(-5);
  });

  it("un encuentro sin título resoluble cae en 'Encuentro' y se junta en una sola clave", () => {
    const view = buildOlimpoBreakdown(
      [
        row("encuentro", 10, ENCUENTRO_AURA_REFERENCE.asisto, 301),
        row("encuentro", 4, ENCUENTRO_AURA_REFERENCE.asisto, 302),
        row("encuentro", 1, ENCUENTRO_AURA_REFERENCE.asisto, null),
      ],
      new Map(),
      new Map(),
    );
    expect(view.lines).toEqual([
      { key: "encuentro:0", label: "Encuentro", aura: 15 },
    ]);
  });

  it("un título largo se recorta", () => {
    const view = buildOlimpoBreakdown(
      [row("encuentro", 1, ENCUENTRO_AURA_REFERENCE.asisto, 1)],
      new Map(),
      new Map([[1, { encuentroId: 9, title: "x".repeat(200) }]]),
    );
    expect(view.lines[0].label.length).toBeLessThanOrEqual(60);
    expect(view.lines[0].label.endsWith("…")).toBe(true);
  });

  it("sin filas: sin renglones y total 0", () => {
    expect(buildOlimpoBreakdown([], new Map())).toEqual({
      total: 0,
      lines: [],
    });
  });

  it("los textos de los grupos hablan de otra persona (sin 'tu' ni 'te') y no usan la palabra prohibida", () => {
    for (const group of OLIMPO_BREAKDOWN_GROUPS) {
      expect(group.label).not.toMatch(/\b(tu|tus|te)\b/i);
      expect(group.label.toLowerCase()).not.toContain(FORBIDDEN_WORD);
    }
  });
});

describe("olimpoBreakdownInscripcionIds", () => {
  it("junta sin repetir las inscripciones de las filas de encuentro, y nada más", () => {
    expect(
      olimpoBreakdownInscripcionIds([
        row("encuentro", 10, ENCUENTRO_AURA_REFERENCE.asisto, 4),
        row("encuentro", -10, ENCUENTRO_AURA_REFERENCE.baja, 4),
        row("encuentro", 3, ENCUENTRO_AURA_REFERENCE.asisto, 9),
        row("encuentro", 3, ENCUENTRO_AURA_REFERENCE.asisto, null),
        row("attendance", 5, null, 77),
      ]),
    ).toEqual([4, 9]);
  });
});

describe("olimpoBreakdownGrantIds", () => {
  it("junta sin repetir los ids de las entregas del gimnasio y de sus anulaciones, y nada más", () => {
    expect(
      olimpoBreakdownGrantIds([
        row("manual_adjustment", 10, GRANT_REFERENCE.grant, 3),
        row("manual_adjustment", -10, GRANT_REFERENCE.void, 3),
        row("manual_adjustment", 10, GRANT_REFERENCE.grant, 8),
        row("manual_adjustment", -5, ATTENDANCE_REVERSAL_REFERENCE, 99),
        row("social", 2, GIFT_REFERENCE.gift, 55),
        row("attendance", 5, null, 77),
      ]),
    ).toEqual([3, 8]);
  });
});

describe("olimpoRowRef", () => {
  const BASE = {
    tenantId: 1,
    userId: 4321,
    tableKey: "semana",
    periodStart: "2026-12-07",
  };
  let previousSecret: string | undefined;

  beforeAll(() => {
    previousSecret = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "secreto-de-prueba-del-olimpo";
  });

  afterAll(() => {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  });

  it("es estable, cumple el formato del schema y no contiene el id", () => {
    const ref = olimpoRowRef(BASE);
    expect(olimpoRowRef(BASE)).toBe(ref);
    expect(ref).toMatch(new RegExp(OLIMPO_ROW_REF_PATTERN));
    expect(ref).not.toContain(String(BASE.userId));
    expect(olimpoRowRefMatches(BASE, ref)).toBe(true);
  });

  it("cambia con el alumno, el gimnasio, la tabla y el período: no es un identificador estable", () => {
    const ref = olimpoRowRef(BASE);
    const variants = [
      { ...BASE, userId: 4322 },
      { ...BASE, tenantId: 2 },
      { ...BASE, tableKey: "mes" },
      { ...BASE, periodStart: "2026-12-14" },
    ];
    for (const other of variants) {
      expect(olimpoRowRef(other)).not.toBe(ref);
      expect(olimpoRowRefMatches(other, ref)).toBe(false);
    }
  });

  it("depende del secreto del servidor: con otro secreto la clave es otra", () => {
    const ref = olimpoRowRef(BASE);
    process.env.JWT_SECRET = "otro-secreto";
    try {
      expect(olimpoRowRef(BASE)).not.toBe(ref);
      expect(olimpoRowRefMatches(BASE, ref)).toBe(false);
    } finally {
      process.env.JWT_SECRET = "secreto-de-prueba-del-olimpo";
    }
  });

  it("una clave de otro largo no coincide (y no rompe la comparación)", () => {
    expect(olimpoRowRefMatches(BASE, "corta")).toBe(false);
    expect(olimpoRowRefMatches(BASE, "")).toBe(false);
  });
});
