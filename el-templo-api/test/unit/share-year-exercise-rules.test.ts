/**
 * Unit tests de la clasificación y el cruce de ejercicios del resumen del año
 * (fase 225, plan 14, D-31..D-33).
 *
 * Puros, sin DB. Los casos reales de clasificación vienen del relevamiento en producción
 * (solo lectura, 2026-12-10) con el formato `nombre | contracción | ruta | categoría`
 * («—» = vacío). Los marcados «sintético» no existen tal cual en producción y prueban un borde.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import {
  EXERCISE_FAMILIES,
  YEAR_EXERCISE_RULES,
  classifyPrescription,
  exerciseTotalsOf,
  isCooperativeBlock,
  isPlanActivity,
  levelByDate,
  matchesFamily,
  normalizeExerciseName,
  planDayCandidates,
  sessionFamilyTotals,
  type PrescriptionRow,
} from "../../src/modules/share/year-exercise-rules";
import {
  EXERCISE_FAMILY_ORDER,
  YEAR_EXERCISE_LINE_RULES,
  exerciseLinesOf,
  floorToScale,
  type ExerciseFamily,
  type FamilyTotals,
  type YearExerciseTotals,
} from "../../src/modules/share/year-exercise-lines";

// ─── helpers del test ─────────────────────────────────────────────────────────

interface Case {
  exerciseName: string;
  contraction: string;
  route: string | null;
  category: string | null;
}

function parse(line: string): Case {
  const [name, contraction, route, category] = line.split(" | ");
  const orNull = (v: string): string | null => (v === "—" ? null : v);
  return {
    exerciseName: name,
    contraction: orNull(contraction) ?? "",
    route: orNull(route),
    category: orNull(category),
  };
}

const ALL_FAMILIES = EXERCISE_FAMILY_ORDER;

function familiesMatching(c: Case): ExerciseFamily[] {
  return ALL_FAMILIES.filter((f) => matchesFamily(f, c));
}

const DAY = "W2-lunes-alfa";

function row(over: Partial<PrescriptionRow> = {}): PrescriptionRow {
  return {
    dayId: DAY,
    blockId: 1,
    role: "NUCLEUS",
    formatName: "Series",
    formatParams: null,
    exerciseName: "PL.UP RACK",
    contraction: "EXC",
    reps: 10,
    seconds: 0,
    route: "OAP",
    category: "PULL VERTICAL",
    ...over,
  };
}

/** Una fila en un bloque nuevo (id propio). */
function inBlock(
  blockId: number,
  over: Partial<PrescriptionRow> = {},
): PrescriptionRow {
  return row({ blockId, ...over });
}

function totalsOf(rows: PrescriptionRow[], day = DAY): FamilyTotals {
  const t = sessionFamilyTotals(rows).get(day);
  if (!t) throw new Error("sin totales para " + day);
  return t;
}

// ─── tablas de casos reales ───────────────────────────────────────────────────

const PULL_UPS_IN = [
  "PL.UP RACK | EXC | OAP | PULL VERTICAL",
  "PL.UP ASSIST | CON | OAP | PULL VERTICAL",
  "CH.UP ASSIST | EXC | OAP | PULL VERTICAL",
  "PULL UP STRICT | CON | OAP | PULL VERTICAL",
  "CHIN UP STRICT | CON | OAP | PULL VERTICAL",
  "L SIT CH.UP STRICT | EXC | OAP | PULL VERTICAL",
  "PL.UP L-SIT ARCHER | CON | OAP | PULL VERTICAL",
  "PL.UP L-SIT TOP ARCHER | CON | OAP | PULL VERTICAL",
  "TYPERWITER PL.UP RACK | EXC | OAP | PULL VERTICAL",
  "ARCHER PL.UP ASSIST | EXC | OAP | PULL VERTICAL",
  "BULGARIAN PL.UP RACK | CON | OAP | PULL VERTICAL",
  "PL.UP AUSTRALIAN | CON | OAP | PULL VERTICAL",
  "PL.UP COMMANDO | EXC | OAP | PULL VERTICAL",
  "pl.up  rack | EXC | OAP | PULL VERTICAL", // sintético: minúsculas y doble espacio
];

const PULL_UPS_OUT = [
  "PL.UP TOP STRICT | ISO | OAP | PULL VERTICAL",
  "PL.UP MID ASSIST | ISO | OAP | PULL VERTICAL",
  "PL.UP ASSIST | ISO | OAP | PULL VERTICAL",
  "FALSE GRIP PL.UP RACK | CON | MU | PULL VERTICAL",
  "FALSE GRIP PL.UP VERTICAL | EXC | MU | PULL VERTICAL",
  "HIGH PULL UP ASSIST | CON | MU | PULL VERTICAL",
  "BL ADV TUCK PRONE PULL UP | CON | BL | PUSH HORIZONTAL",
  "INVERTED PULL UPS | CON | BL | PUSH HORIZONTAL",
  "PULL OVER STRICT | CON | OAP | PULL VERTICAL",
  "FL ESC PULL FLOOR | CON | FL | PULL HORIZONTAL",
  "PL.UP RACK | — | OAP | PULL VERTICAL", // sintético: contracción vacía
  // sintéticos: cada palabra excluida sobre un nombre que sí entraría por PL.UP
  "PL.UP PULL OVER STRICT | CON | OAP | PULL VERTICAL",
  "PL.UP PRONE RACK | CON | BL | PULL VERTICAL",
  "PL.UP INVERTED RACK | CON | BL | PULL VERTICAL",
  "PL.UP MUSCLE TRANSITION | CON | MU | PULL VERTICAL",
  "PL.UP HIGH PULL | CON | MU | PULL VERTICAL",
  "CHIN UP STRICT FALSE GRIP | CON | MU | PULL VERTICAL",
];

const VERTICAL_IN = [
  "WALL BELLY HS | ISO | HS | PUSH VERTICAL",
  "HS BOX | ISO | HS | PUSH VERTICAL",
  "FREE HS | ISO | HS | PUSH VERTICAL",
  "OA FREE HS 3 FINGERS | ISO | HS | PUSH VERTICAL",
  "OA FREE HS 5 FINGERS | ISO | HS | PUSH VERTICAL",
  "45 WALL HS | ISO | HS | PUSH VERTICAL",
  "WALL BACK HS | ISO | HS | PUSH VERTICAL",
  "FOREARM HS | ISO | HS | PUSH VERTICAL",
  "KICK TO FREE HS | ISO | HS | PUSH VERTICAL",
  "FREE HS PBARS | ISO | HS | PUSH VERTICAL",
  "STRADDLE PHS FREE | ISO | PHS | PUSH VERTICAL",
  "PHS WALL | ISO | PHS | PUSH VERTICAL",
  "HSPU DEEP WALL | ISO | HSPU | PUSH VERTICAL",
  "BOX HSPU KNEE | ISO | HSPU | PUSH VERTICAL",
  "PLANCHE PRESS TO HOLD WALL | ISO | PHS | PUSH VERTICAL",
];

const VERTICAL_OUT = [
  "FREE HS 1/4 TURNS | EXC | HS | PUSH VERTICAL",
  "HEADSTAND | ISO | HS | PUSH VERTICAL",
  "TRIPOD | ISO | HS | PUSH VERTICAL",
  "CROW FLOOR | ISO | PHS | PUSH VERTICAL",
  "FROG FLOOR | ISO | PHS | PUSH VERTICAL",
  "PIKE BOX | ISO | HS | PUSH VERTICAL",
  "KNEE PIKE BOX | ISO | HS | PUSH VERTICAL",
  "FLOATY PIKE TO HS PRESS | ISO | PHS | PUSH VERTICAL",
  "VERTICAL PRESS BOX | ISO | PHS | PUSH VERTICAL",
  "SHOULDER ELEVATION PIKE | ISO | HSPU | PUSH VERTICAL",
  "P.U ARCHER RINGS 90 PIKE | ISO | HSPU | PUSH VERTICAL",
  "BUTCHER BOX | ISO | HS | MOVILIDAD",
  "PL. PRESS WALL TUCK WALL | ISO | PHS | PUSH VERTICAL",
  "PLANCHE PRESS TO HOLD WALL | CON | PHS | PUSH VERTICAL",
  // sintéticos: cada exclusión sobre un nombre con la palabra HS
  "TRIPOD HS | ISO | HS | PUSH VERTICAL",
  "CROW HS | ISO | PHS | PUSH VERTICAL",
  "FROG HS | ISO | PHS | PUSH VERTICAL",
  "VERTICAL PRESS HS | ISO | PHS | PUSH VERTICAL",
  "FREE HS | ISO | HS | PUSH HORIZONTAL", // categoría que no es PUSH VERTICAL
  "FREE HS | ISO | PL | PUSH VERTICAL", // ruta que no es de vertical
];

const PLANK_IN = [
  "PLANK FLOOR | ISO | PL | PUSH HORIZONTAL",
  "PLANK  FLOOR | ISO | PL | PUSH HORIZONTAL", // doble espacio
  "PLANK SUPERMAN FLOOR | ISO | PL | PUSH HORIZONTAL",
  "PLANK SUPERMAN RING | ISO | HS | CORE", // ruta HS pero es plancha, NO vertical
  "KNEE PLANK SUPERMAN RINGS | ISO | HS | CORE",
  "PLANK SUPP FLOOR | ISO | PL | PUSH HORIZONTAL",
];

const PLANK_OUT = [
  "SIDE PLANK ELBOW | ISO | HR | CORE LATERAL",
  "REVERSE PLANK | ISO | MN/RP | CORE",
  "ELBOW REVERSE PLANK | ISO | MN/RP | CORE",
  "PLANK ROTATION FLOOR | ISO | PL | PUSH HORIZONTAL",
  "PLANK SHRUGS FLOOR | ISO | PL | PUSH HORIZONTAL",
  "PLANK JACK | CON | — | PLYO",
  "PLANK SKIER | CON | — | PLYO",
  "PLANK FLOOR | CON | PL | PUSH HORIZONTAL", // sintético
];

const SQUATS_IN = [
  "SISSY SQ | EXC | SS | KNEE DOMINANT",
  "HINDU SQ | EXC | SS | KNEE DOMINANT",
  "SQ STEP OUT | EXC | SU | HIP DOMINANT",
  "POP SQUAT | CON | — | PLYO",
  "CLOSE SQUAT | CON | PS | KNEE DOMINANT",
  "COSSACK SQUAT | CON | PS | KNEE DOMINANT",
  "SHRIMP SQUAT | EXC | PS | KNEE DOMINANT",
  "DEEP SQ | CON | PS | KNEE DOMINANT",
  "SEIZA TO PISTOL | CON | PS | KNEE DOMINANT",
  "PS W JUMP | EXC | PS | KNEE DOMINANT",
  "CYCLIST PS | CON | PS | KNEE DOMINANT",
  "PS TO BOX | EXC | PS | KNEE DOMINANT", // ruta PS: la palabra BOX no la saca
  "BOX DROP TO PS | CON | PS | KNEE DOMINANT",
  "SEIZA TO SQ | CON | QC | KNEE DOMINANT",
  "LEVITATION SQUAT ASSIST | CON | SS | KNEE DOMINANT",
  "SUMO SQ | CON | PS | HIP DOMINANT",
  "SQ KNEE UP | CON | SU | KNEE DOMINANT",
  "BEAR SQ | CON | AF | KNEE DOMINANT",
  "SNOWBOARD SQUATS | CON | PS | KNEE DOMINANT",
  "DEEP SQ TO JEFFERSON | CON | NC | HIP DOMINANT", // entra por nombre: caso borde aceptado
];

const SQUATS_OUT = [
  "SQ JACK | CON | — | PLYO",
  "SQ SIDE TOUCH | CON | — | COORDINATIVO",
  "SQ TO BOX JUMP | CON | — | —",
  "BOX DROP TO SQ | CON | — | —",
  "BOX PIKE SQUAT | CON | PIKE | HIP DOMINANT",
  "CLOSE SQUAT | ISO | PS | KNEE DOMINANT",
  "SISSY SQ OL W | ISO | SS | KNEE DOMINANT",
  // sintéticos: cada exclusión por nombre
  "SQUAT BURPEE | CON | — | PLYO",
  "SQUAT PIKE | CON | — | —",
];

const TABLES: Record<ExerciseFamily, { in: string[]; out: string[] }> = {
  pullUps: { in: PULL_UPS_IN, out: PULL_UPS_OUT },
  vertical: { in: VERTICAL_IN, out: VERTICAL_OUT },
  plank: { in: PLANK_IN, out: PLANK_OUT },
  squats: { in: SQUATS_IN, out: SQUATS_OUT },
};

// ─── clasificación ────────────────────────────────────────────────────────────

describe("normalizeExerciseName", () => {
  it("mayúsculas, bordes recortados y espacios repetidos colapsados", () => {
    expect(normalizeExerciseName("  pl.up   rack ")).toBe("PL.UP RACK");
  });
});

describe.each(ALL_FAMILIES)("clasificación: %s", (family) => {
  it.each(TABLES[family].in)("entra: %s", (line) => {
    const c = parse(line);
    expect(classifyPrescription(c)).toBe(family);
    expect(matchesFamily(family, c)).toBe(true);
  });

  it.each(TABLES[family].out)("queda afuera de %s: %s", (line) => {
    expect(matchesFamily(family, parse(line))).toBe(false);
  });
});

describe("exclusividad de familias", () => {
  const ALL_LINES = ALL_FAMILIES.flatMap((f) => [
    ...TABLES[f].in,
    ...TABLES[f].out,
  ]);

  it.each(ALL_LINES)(
    "ningún caso coincide con más de una familia: %s",
    (line) => {
      expect(familiesMatching(parse(line)).length).toBeLessThanOrEqual(1);
    },
  );

  it("los casos «entra» de una familia no coinciden con ninguna otra", () => {
    for (const f of ALL_FAMILIES) {
      for (const line of TABLES[f].in) {
        expect(familiesMatching(parse(line))).toEqual([f]);
      }
    }
  });

  it("EXERCISE_FAMILIES declara las cuatro familias en el orden de la hoja", () => {
    expect(Object.keys(EXERCISE_FAMILIES)).toEqual([...EXERCISE_FAMILY_ORDER]);
  });
});

// ─── montos por fila ──────────────────────────────────────────────────────────

describe("montos por fila (mínimo del rango)", () => {
  it("dominada con reps 8 cuenta 8 y plancha con seconds 30 cuenta 30", () => {
    const t = totalsOf([
      row({ reps: 8 }),
      inBlock(2, {
        exerciseName: "PLANK FLOOR",
        contraction: "ISO",
        route: "PL",
        category: "PUSH HORIZONTAL",
        reps: 0,
        seconds: 30,
      }),
    ]);
    expect(t.pullUps).toBe(8);
    expect(t.plank).toBe(30);
  });

  it("ISO de sentadilla con reps 0 suma 0", () => {
    const t = totalsOf([
      row({
        exerciseName: "CLOSE SQUAT",
        contraction: "ISO",
        route: "PS",
        category: "KNEE DOMINANT",
        reps: 0,
        seconds: 20,
      }),
    ]);
    expect(t.squats).toBe(0);
  });

  it("reps negativos o NaN suman 0", () => {
    const t = totalsOf([
      row({ reps: -5 }),
      inBlock(2, { reps: Number.NaN }),
      inBlock(3, { reps: 7 }),
    ]);
    expect(t.pullUps).toBe(7);
  });

  it("las filas que no son de ninguna familia no suman nada", () => {
    const t = totalsOf([
      row({
        exerciseName: "SQ JACK",
        route: null,
        category: "PLYO",
        contraction: "CON",
        reps: 50,
      }),
    ]);
    expect(t).toEqual({ pullUps: 0, vertical: 0, plank: 0, squats: 0 });
  });
});

// ─── circuito cooperativo ─────────────────────────────────────────────────────

describe("isCooperativeBlock / circuito cooperativo (D-32)", () => {
  const squats100 = (over: Partial<PrescriptionRow>): PrescriptionRow =>
    row({
      exerciseName: "SISSY SQ",
      contraction: "EXC",
      route: "SS",
      category: "KNEE DOMINANT",
      reps: 100,
      ...over,
    });

  it("constantes del contrato", () => {
    expect(YEAR_EXERCISE_RULES).toEqual({
      planActivityRom: "ROM",
      cooperativeFactor: 0.5,
      cooperativeFormatName: "CIRCUITO COOPERATIVO",
      cooperativeFormatType: "circuito_cooperativo",
    });
  });

  it("bloque «Circuito cooperativo» con 100 sentadillas suma 50", () => {
    const t = totalsOf([squats100({ formatName: "Circuito cooperativo" })]);
    expect(t.squats).toBe(50);
  });

  it("formatParams con type circuito_cooperativo y otro nombre también", () => {
    const t = totalsOf([
      squats100({
        formatName: "Otro",
        formatParams: { type: "circuito_cooperativo" },
      }),
    ]);
    expect(t.squats).toBe(50);
  });

  it("nombre con espacios y mayúsculas raras también", () => {
    expect(
      isCooperativeBlock({
        formatName: " circuito  COOPERATIVO ",
        formatParams: null,
      }),
    ).toBe(true);
  });

  it.each([
    [null],
    ["circuito_cooperativo"],
    [7],
    [[]],
    [{ type: "otro" }],
    [{}],
  ])("formatParams %j (sin nombre) no es cooperativo", (params) => {
    expect(
      isCooperativeBlock({ formatName: "Series", formatParams: params }),
    ).toBe(false);
  });

  it("un bloque normal cuenta entero", () => {
    expect(totalsOf([squats100({})]).squats).toBe(100);
  });
});

// ─── bloques alternativos ─────────────────────────────────────────────────────

describe("bloques alternativos (no los ve el alumno)", () => {
  it("el mismo PL.UP RACK 30 en COMBOS_II y en COMBOS_II_ALT cuenta 30", () => {
    const t = totalsOf([
      row({ blockId: 1, role: "COMBOS_II", reps: 30 }),
      row({ blockId: 2, role: "COMBOS_II_ALT", reps: 30 }),
    ]);
    expect(t.pullUps).toBe(30);
  });

  it("un bloque TECNICA_II_ALT solo no suma nada", () => {
    const m = sessionFamilyTotals([
      row({ blockId: 1, role: "TECNICA_II_ALT", reps: 30 }),
    ]);
    expect(m.get(DAY)).toEqual({
      pullUps: 0,
      vertical: 0,
      plank: 0,
      squats: 0,
    });
  });
});

// ─── Deuteros ─────────────────────────────────────────────────────────────────

describe("Deuteros: el alumno hace uno, se toma el menor por familia", () => {
  const plank = (
    blockId: number,
    role: string,
    seconds: number,
  ): PrescriptionRow =>
    row({
      blockId,
      role,
      exerciseName: "PLANK FLOOR",
      contraction: "ISO",
      route: "PL",
      category: "PUSH HORIZONTAL",
      reps: 0,
      seconds,
    });

  it("D1 con 30 dominadas y 60 s, D2 con 20 y 90 s → 20 y 60", () => {
    const t = totalsOf([
      row({ blockId: 1, role: "DEUTEROS_1", reps: 30 }),
      plank(1, "DEUTEROS_1", 60),
      row({ blockId: 2, role: "DEUTEROS_2", reps: 20 }),
      plank(2, "DEUTEROS_2", 90),
    ]);
    expect(t.pullUps).toBe(20);
    expect(t.plank).toBe(60);
  });

  it("con solo DEUTEROS_1 → 30 y 60", () => {
    const t = totalsOf([
      row({ blockId: 1, role: "DEUTEROS_1", reps: 30 }),
      plank(1, "DEUTEROS_1", 60),
    ]);
    expect(t.pullUps).toBe(30);
    expect(t.plank).toBe(60);
  });

  it("si una familia está solo en uno de los dos, el piso es 0", () => {
    const t = totalsOf([
      row({ blockId: 1, role: "DEUTEROS_1", reps: 30 }),
      plank(2, "DEUTEROS_2", 60),
    ]);
    expect(t.pullUps).toBe(0);
    expect(t.plank).toBe(0);
  });

  it("un DEUTEROS_2 cooperativo se divide a la mitad ANTES de comparar", () => {
    const t = totalsOf([
      row({ blockId: 1, role: "DEUTEROS_1", reps: 30 }),
      row({
        blockId: 2,
        role: "DEUTEROS_2",
        reps: 100,
        formatName: "Circuito cooperativo",
      }),
    ]);
    // D2 = 50, D1 = 30 → menor 30 (sin dividir antes, también 30: por eso el caso inverso)
    expect(t.pullUps).toBe(30);
    const t2 = totalsOf([
      row({ blockId: 1, role: "DEUTEROS_1", reps: 60 }),
      row({
        blockId: 2,
        role: "DEUTEROS_2",
        reps: 100,
        formatName: "Circuito cooperativo",
      }),
    ]);
    // D2 = 50 < D1 = 60. Sin dividir antes el menor sería 60.
    expect(t2.pullUps).toBe(50);
  });

  it("NUCLEUS y ATHLOS del mismo día se suman aparte", () => {
    const t = totalsOf([
      row({ blockId: 1, role: "NUCLEUS", reps: 10 }),
      row({ blockId: 2, role: "ATHLOS", reps: 5 }),
      row({ blockId: 3, role: "DEUTEROS_1", reps: 30 }),
      row({ blockId: 4, role: "DEUTEROS_2", reps: 20 }),
    ]);
    expect(t.pullUps).toBe(10 + 5 + 20);
  });

  it("las sesiones se agrupan por dayId", () => {
    const m = sessionFamilyTotals([
      row({ dayId: "W2-lunes-alfa", reps: 10 }),
      row({ dayId: "W2-martes-alfa", blockId: 9, reps: 12 }),
    ]);
    expect(m.get("W2-lunes-alfa")?.pullUps).toBe(10);
    expect(m.get("W2-martes-alfa")?.pullUps).toBe(12);
  });
});

// ─── actividades del plan ─────────────────────────────────────────────────────

describe("isPlanActivity", () => {
  it.each([
    ["General", false],
    ["ROM", false],
    [" ROM ", false],
  ])("%s (especial=%s) entra", (name, special) => {
    expect(isPlanActivity(name, special)).toBe(true);
  });

  it.each([
    ["General", true],
    ["ROM", true],
    ["Verticales", false],
    ["Open Gym", false],
    ["Open Gym - Moreno", false],
    ["Yoga para calisténicos", false],
  ])("%s (especial=%s) no entra", (name, special) => {
    expect(isPlanActivity(name, special)).toBe(false);
  });
});

// ─── nivel por fecha ──────────────────────────────────────────────────────────

describe("levelByDate", () => {
  it("con dos filas el mismo día gana la presencial-AAAA-MM-DD", () => {
    const m = levelByDate([
      { date: "2026-03-02", level: "delta", dayId: "W2-lunes-delta" },
      { date: "2026-03-02", level: "sigma", dayId: "presencial-2026-03-02" },
    ]);
    expect(m.get("2026-03-02")).toBe("sigma");
  });

  it("sin presencial gana la primera", () => {
    const m = levelByDate([
      { date: "2026-03-02", level: "delta", dayId: "W2-lunes-delta" },
      { date: "2026-03-02", level: "sigma", dayId: "W2-lunes-sigma" },
    ]);
    expect(m.get("2026-03-02")).toBe("delta");
  });
});

// ─── semana / día / nivel ─────────────────────────────────────────────────────

describe("planDayCandidates", () => {
  const NO_ROM = new Set<number>();
  const ROM_SAT = new Set<number>([6]);

  it("lunes 2026-03-02 alfa → W2-lunes-alfa", () => {
    expect(planDayCandidates("2026-03-02", "alfa", NO_ROM)).toEqual([
      "W2-lunes-alfa",
    ]);
  });

  it("kairos cae a alfa", () => {
    expect(planDayCandidates("2026-03-02", "kairos", NO_ROM)).toEqual([
      "W2-lunes-kairos",
      "W2-lunes-alfa",
    ]);
  });

  it("miércoles sin acento", () => {
    expect(planDayCandidates("2026-03-04", "alfa", NO_ROM)).toEqual([
      "W2-miercoles-alfa",
    ]);
  });

  it("sábado ROM: sigma → delta, kairos → alfa, alfa → alfa", () => {
    expect(planDayCandidates("2026-03-07", "sigma", ROM_SAT)).toEqual([
      "W2-sabado-delta",
    ]);
    expect(planDayCandidates("2026-03-07", "kairos", ROM_SAT)).toEqual([
      "W2-sabado-alfa",
    ]);
    expect(planDayCandidates("2026-03-07", "alfa", ROM_SAT)).toEqual([
      "W2-sabado-alfa",
    ]);
  });

  it("sábado sin ROM: sigma → sigma", () => {
    expect(planDayCandidates("2026-03-07", "sigma", NO_ROM)).toEqual([
      "W2-sabado-sigma",
    ]);
  });

  it("domingo → null", () => {
    expect(planDayCandidates("2026-03-08", "alfa", NO_ROM)).toBeNull();
  });

  it("antes del ancla (2026-02-20) → null", () => {
    expect(planDayCandidates("2026-02-20", "alfa", NO_ROM)).toBeNull();
  });

  it("el ancla 2026-02-23 → W1", () => {
    expect(planDayCandidates("2026-02-23", "alfa", NO_ROM)).toEqual([
      "W1-lunes-alfa",
    ]);
  });

  it("después de la semana 52 → null (el recorte rompe la vuelta)", () => {
    expect(planDayCandidates("2027-03-01", "alfa", NO_ROM)).toBeNull();
  });

  it("nivel inválido → null", () => {
    expect(planDayCandidates("2026-03-02", "foo", NO_ROM)).toBeNull();
  });
});

// ─── totales del año ──────────────────────────────────────────────────────────

describe("exerciseTotalsOf", () => {
  const NO_ROM = new Set<number>();
  const t = (pullUps: number, squats = 0): FamilyTotals => ({
    pullUps,
    vertical: 0,
    plank: 0,
    squats,
  });

  it("suma por fecha y pasa vertical/plancha a segundos del año", () => {
    const sessions = new Map<string, FamilyTotals>([
      ["W2-lunes-alfa", { pullUps: 10, vertical: 30, plank: 60, squats: 100 }],
      ["W2-martes-alfa", { pullUps: 5, vertical: 20, plank: 0, squats: 50 }],
    ]);
    expect(
      exerciseTotalsOf({
        dates: ["2026-03-02", "2026-03-03"],
        levels: new Map(),
        fallbackLevel: "alfa",
        romDayNumbers: NO_ROM,
        sessions,
      }),
    ).toEqual({
      pullUps: 15,
      verticalSeconds: 50,
      plankSeconds: 60,
      squats: 150,
      daysCounted: 2,
    });
  });

  it("kairos sin sesión kairos usa la alfa", () => {
    const sessions = new Map([["W2-lunes-alfa", t(10)]]);
    const out = exerciseTotalsOf({
      dates: ["2026-03-02"],
      levels: new Map([["2026-03-02", "kairos"]]),
      fallbackLevel: "alfa",
      romDayNumbers: NO_ROM,
      sessions,
    });
    expect(out.pullUps).toBe(10);
  });

  it("kairos con sesión kairos usa la kairos (no la alfa)", () => {
    const sessions = new Map([
      ["W2-lunes-kairos", t(3)],
      ["W2-lunes-alfa", t(10)],
    ]);
    const out = exerciseTotalsOf({
      dates: ["2026-03-02"],
      levels: new Map([["2026-03-02", "kairos"]]),
      fallbackLevel: "alfa",
      romDayNumbers: NO_ROM,
      sessions,
    });
    expect(out.pullUps).toBe(3);
  });

  it("fecha sin sesión en el mapa se saltea y no cuenta", () => {
    const out = exerciseTotalsOf({
      dates: ["2026-03-02", "2026-03-03"],
      levels: new Map(),
      fallbackLevel: "alfa",
      romDayNumbers: NO_ROM,
      sessions: new Map([["W2-lunes-alfa", t(10)]]),
    });
    expect(out.daysCounted).toBe(1);
    expect(out.pullUps).toBe(10);
  });

  it("fecha repetida cuenta una vez", () => {
    const out = exerciseTotalsOf({
      dates: ["2026-03-02", "2026-03-02"],
      levels: new Map(),
      fallbackLevel: "alfa",
      romDayNumbers: NO_ROM,
      sessions: new Map([["W2-lunes-alfa", t(10)]]),
    });
    expect(out.pullUps).toBe(10);
    expect(out.daysCounted).toBe(1);
  });

  it("una sesión existente con totales en cero cuenta el día con 0", () => {
    const out = exerciseTotalsOf({
      dates: ["2026-03-02"],
      levels: new Map(),
      fallbackLevel: "alfa",
      romDayNumbers: NO_ROM,
      sessions: new Map([["W2-lunes-alfa", t(0)]]),
    });
    expect(out.daysCounted).toBe(1);
    expect(out.pullUps).toBe(0);
  });

  it("domingos y fechas anteriores al ancla se saltean", () => {
    const out = exerciseTotalsOf({
      dates: ["2026-03-08", "2026-02-20"],
      levels: new Map(),
      fallbackLevel: "alfa",
      romDayNumbers: NO_ROM,
      sessions: new Map([["W2-lunes-alfa", t(10)]]),
    });
    expect(out.daysCounted).toBe(0);
  });

  it("el nivel de la fecha manda sobre el de reserva", () => {
    const sessions = new Map([
      ["W2-lunes-alfa", t(1)],
      ["W2-lunes-sigma", t(9)],
    ]);
    const out = exerciseTotalsOf({
      dates: ["2026-03-02"],
      levels: new Map([["2026-03-02", "sigma"]]),
      fallbackLevel: "alfa",
      romDayNumbers: NO_ROM,
      sessions,
    });
    expect(out.pullUps).toBe(9);
  });
});

// ─── redondeo y líneas (D-33) ─────────────────────────────────────────────────

describe("floorToScale", () => {
  const S = YEAR_EXERCISE_LINE_RULES.repsScale;

  it.each([
    [225, 200],
    [50, 50],
    [7000, 5000],
    [1000, 1000],
    [999, 750],
  ])("%d → %d", (v, expected) => {
    expect(floorToScale(v, S)).toBe(expected);
  });

  it("bajo el primer escalón → null", () => {
    expect(floorToScale(49, S)).toBeNull();
    expect(floorToScale(0, S)).toBeNull();
  });
});

describe("exerciseLinesOf", () => {
  const base: YearExerciseTotals = {
    pullUps: 0,
    verticalSeconds: 0,
    plankSeconds: 0,
    squats: 0,
    daysCounted: 10,
  };

  it("constantes de la escala", () => {
    expect(YEAR_EXERCISE_LINE_RULES.minLines).toBe(2);
    expect(YEAR_EXERCISE_LINE_RULES.repsScale[0]).toBe(50);
    expect(YEAR_EXERCISE_LINE_RULES.minutesScale[0]).toBe(5);
  });

  it("dominadas 225 → 200; 49 → sin línea; 50 → 50; 7000 → 5000", () => {
    expect(exerciseLinesOf({ ...base, pullUps: 225 })).toEqual([
      { family: "pullUps", unit: "reps", atLeast: 200 },
    ]);
    expect(exerciseLinesOf({ ...base, pullUps: 49 })).toEqual([]);
    expect(exerciseLinesOf({ ...base, pullUps: 50 })[0].atLeast).toBe(50);
    expect(exerciseLinesOf({ ...base, pullUps: 7000 })[0].atLeast).toBe(5000);
  });

  it.each([
    [515, 5],
    [300, 5],
    [1920, 30],
    [9000, 120],
  ])("vertical %d s → %d min", (seconds, minutes) => {
    expect(exerciseLinesOf({ ...base, verticalSeconds: seconds })).toEqual([
      { family: "vertical", unit: "minutes", atLeast: minutes },
    ]);
  });

  it("vertical 299 s → sin línea", () => {
    expect(exerciseLinesOf({ ...base, verticalSeconds: 299 })).toEqual([]);
  });

  it("plancha en minutos y sentadillas en repeticiones", () => {
    expect(
      exerciseLinesOf({ ...base, plankSeconds: 750, squats: 1053 }),
    ).toEqual([
      { family: "plank", unit: "minutes", atLeast: 10 },
      { family: "squats", unit: "reps", atLeast: 1000 },
    ]);
  });

  it("orden dominadas, vertical, plancha, sentadillas", () => {
    const lines = exerciseLinesOf({
      squats: 400,
      plankSeconds: 600,
      verticalSeconds: 600,
      pullUps: 100,
      daysCounted: 40,
    });
    expect(lines.map((l) => l.family)).toEqual([
      "pullUps",
      "vertical",
      "plank",
      "squats",
    ]);
  });
});

// ─── hoja pura ────────────────────────────────────────────────────────────────

describe("year-exercise-lines.ts es un archivo hoja", () => {
  it("no tiene ninguna línea import", () => {
    const text = readFileSync(
      resolve(__dirname, "../../src/modules/share/year-exercise-lines.ts"),
      "utf8",
    );
    const imports = text.split("\n").filter((l) => /^\s*import\b/.test(l));
    expect(imports).toEqual([]);
  });
});
