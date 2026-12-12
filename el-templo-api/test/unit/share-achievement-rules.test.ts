/**
 * Reglas puras de las hazañas (fase 226, plan 01): familias, refs, escalones, «nueva», compartible
 * y lista ordenada de avisos. Sin base de datos.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect } from "vitest";
import {
  ACHIEVEMENT_FAMILY,
  ACHIEVEMENT_REF_BASE,
  MEDAL_ORDER,
  MEDAL_RECENT_PODIUMS,
  SESSION_STEPS,
  SPECIAL_STEPS,
  achievementRef,
  buildAchievementMedals,
  currentStep,
  isNewStep,
  isShareableAchievementRef,
  nextStep,
  parseAchievementRef,
  pendingAchievementNotices,
  podiumPeriodOfRef,
  podiumRefOf,
  podiumRefs,
  withoutSharing,
  type AchievementMedals,
  type BuildAchievementMedalsInput,
  type PodiumFact,
  type PodiumItem,
} from "../../src/modules/share/achievement-rules";

// ─── helpers ──────────────────────────────────────────────────────────────────

function input(
  over: Partial<BuildAchievementMedalsInput> = {},
): BuildAchievementMedalsInput {
  return {
    tenure: { months: 0, step: null, nextStep: 3, stepAtLaunch: null },
    sessions: { count: 0, countBeforeLaunch: 0 },
    specials: { count: 0, countBeforeLaunch: 0 },
    podiums: [],
    lastClosedStarts: { week: "2026-12-07", month: "2026-12-01" },
    sharedRefs: new Set<number>(),
    launched: true,
    // Fase 227 (D-16): anterior a todas las fechas de los casos de este archivo, así la regla
    // `fact.end >= launchDate` no cambia ningún resultado previo.
    launchDate: "2026-01-01",
    ...over,
  };
}

function fact(kind: "week" | "month", start: string, place = 1): PodiumFact {
  return { kind, start, end: start, place, aura: 10 };
}

function item(
  kind: "week" | "month",
  start: string,
  over: Partial<PodiumItem> = {},
): PodiumItem {
  const ref = podiumRefOf(kind, start);
  if (ref === null) throw new Error(`período inválido en el test: ${start}`);
  return {
    ref,
    kind,
    start,
    end: start,
    place: 1,
    shared: false,
    isNew: true,
    ...over,
  };
}

/** Medallitas con un podio `recent` a medida (el cargador real solo marca nuevo el último cerrado). */
function medalsWithRecent(
  recent: PodiumItem[],
  over: Partial<BuildAchievementMedalsInput> = {},
): AchievementMedals {
  const base = buildAchievementMedals(input(over));
  return { ...base, podium: { count: recent.length, recent } };
}

/** 110 sesiones, 3 especiales, 25 meses: el caso del plan. */
function veteran(
  over: Partial<BuildAchievementMedalsInput> = {},
): AchievementMedals {
  return buildAchievementMedals(
    input({
      tenure: { months: 25, step: 24, nextStep: 36, stepAtLaunch: 24 },
      sessions: { count: 110, countBeforeLaunch: 100 },
      specials: { count: 3, countBeforeLaunch: 0 },
      ...over,
    }),
  );
}

// ─── constantes ───────────────────────────────────────────────────────────────

describe("constantes de las hazañas", () => {
  it("MEDAL_ORDER es exactamente antigüedad, sesiones, especiales, podio (D-01)", () => {
    expect([...MEDAL_ORDER]).toEqual([
      "tenure",
      "sessions",
      "specials",
      "podium",
    ]);
  });

  it("ACHIEVEMENT_FAMILY tiene exactamente cinco claves (D-02, D-03)", () => {
    expect(Object.keys(ACHIEVEMENT_FAMILY)).toHaveLength(5);
    expect(Object.values(ACHIEVEMENT_FAMILY)).toEqual([1, 2, 3, 4, 5]);
  });

  it("los escalones de sesiones y especiales son los de D-05 y D-17", () => {
    expect([...SESSION_STEPS]).toEqual([25, 50, 100, 150, 200]);
    expect([...SPECIAL_STEPS]).toEqual([1, 5, 10, 25]);
    expect(ACHIEVEMENT_REF_BASE).toBe(1_000_000);
    expect(MEDAL_RECENT_PODIUMS).toBe(10);
  });
});

// ─── escalones ────────────────────────────────────────────────────────────────

describe("currentStep / nextStep", () => {
  it.each([
    [0, null, 25],
    [24, null, 25],
    [25, 25, 50],
    [49, 25, 50],
    [99, 50, 100],
    [100, 100, 150],
    [149, 100, 150],
    [150, 150, 200],
    [199, 150, 200],
    [200, 200, null],
    [450, 200, null],
  ])("sesiones con %i → escalón %s, siguiente %s", (count, cur, next) => {
    expect(currentStep(SESSION_STEPS, count)).toBe(cur);
    expect(nextStep(SESSION_STEPS, count)).toBe(next);
  });

  it.each([
    [0, null, 1],
    [1, 1, 5],
    [4, 1, 5],
    [5, 5, 10],
    [16, 10, 25],
    [25, 25, null],
  ])("especiales con %i → escalón %s, siguiente %s", (count, cur, next) => {
    expect(currentStep(SPECIAL_STEPS, count)).toBe(cur);
    expect(nextStep(SPECIAL_STEPS, count)).toBe(next);
  });
});

describe("isNewStep", () => {
  it.each([
    [null, null, false],
    [null, 25, false],
    [25, null, true],
    [25, 25, false],
    [50, 25, true],
  ])("isNewStep(%s, %s) = %s", (now, before, expected) => {
    expect(isNewStep(now, before)).toBe(expected);
  });
});

// ─── refs ─────────────────────────────────────────────────────────────────────

describe("achievementRef", () => {
  it("codifica familia × 1.000.000 + dato", () => {
    expect(achievementRef(2, 100)).toBe(2000100);
    expect(achievementRef(1, 24)).toBe(1000024);
    expect(achievementRef(3, 1)).toBe(3000001);
  });

  it.each([0, 1.5, 1_000_000, -3, Number.NaN])("lanza con dato %s", (dato) => {
    expect(() => achievementRef(2, dato)).toThrow();
  });
});

describe("podiumRefOf", () => {
  it("semana: 4.000.000 + YYMMDD del lunes", () => {
    expect(podiumRefOf("week", "2026-12-07")).toBe(4261207);
  });

  it.each([
    ["2026-12-08", "martes"],
    ["2026-02-30", "fecha que no existe"],
    ["1999-12-06", "año fuera de 2000 a 2099"],
    ["2100-01-04", "año fuera de 2000 a 2099"],
    ["texto", "no es una fecha"],
  ])("semana: %s da null (%s)", (start) => {
    expect(podiumRefOf("week", start)).toBeNull();
  });

  it("mes: 5.000.000 + YYMM del día 1", () => {
    expect(podiumRefOf("month", "2026-12-01")).toBe(5002612);
  });

  it.each(["2026-12-02", "2026-13-01", "1999-12-01", "nada"])(
    "mes: %s da null",
    (start) => {
      expect(podiumRefOf("month", start)).toBeNull();
    },
  );
});

describe("parseAchievementRef", () => {
  it.each([
    [1000003, 1, 3],
    [1000024, 1, 24],
    [2000025, 2, 25],
    [2000200, 2, 200],
    [3000001, 3, 1],
    [3000025, 3, 25],
    [4261207, 4, 261207],
    [5002612, 5, 2612],
  ])("ref %i → familia %i, dato %i", (ref, family, dato) => {
    expect(parseAchievementRef(ref)).toEqual({ family, dato });
  });

  it("ida y vuelta con achievementRef y podiumRefOf", () => {
    for (const step of SESSION_STEPS) {
      expect(parseAchievementRef(achievementRef(2, step))).toEqual({
        family: 2,
        dato: step,
      });
    }
    for (const step of SPECIAL_STEPS) {
      expect(parseAchievementRef(achievementRef(3, step))).toEqual({
        family: 3,
        dato: step,
      });
    }
    for (const months of [3, 6, 12, 24, 36]) {
      expect(parseAchievementRef(achievementRef(1, months))).toEqual({
        family: 1,
        dato: months,
      });
    }
    const week = podiumRefOf("week", "2026-12-07") as number;
    const month = podiumRefOf("month", "2026-12-01") as number;
    expect(parseAchievementRef(week)?.family).toBe(4);
    expect(parseAchievementRef(month)?.family).toBe(5);
  });

  it.each([
    [0, "cero"],
    [-1, "negativo"],
    [1.5, "no entero"],
    [Number.NaN, "NaN"],
    [6000001, "familia 6"],
    [2000099, "escalón de sesiones que no existe"],
    [3000002, "escalón de especiales que no existe"],
    [1000002, "antigüedad menor a 3 meses"],
    [2000000, "dato 0"],
    [4261208, "semana que empieza un martes"],
    [4260230, "30 de febrero"],
    [5002613, "mes 13"],
    [5002600, "mes 0"],
  ])("ref %s es null (%s)", (ref) => {
    expect(parseAchievementRef(ref)).toBeNull();
  });
});

describe("podiumPeriodOfRef", () => {
  it("decodifica semana y mes", () => {
    expect(podiumPeriodOfRef(4261207)).toEqual({
      kind: "week",
      start: "2026-12-07",
    });
    expect(podiumPeriodOfRef(5002612)).toEqual({
      kind: "month",
      start: "2026-12-01",
    });
  });

  it("ida y vuelta con podiumRefOf", () => {
    for (const [kind, start] of [
      ["week", "2026-06-01"],
      ["week", "2000-01-03"],
      ["month", "2026-06-01"],
      ["month", "2000-01-01"],
    ] as const) {
      const ref = podiumRefOf(kind, start) as number;
      expect(podiumPeriodOfRef(ref)).toEqual({ kind, start });
    }
  });

  it("las otras familias y los refs rotos dan null", () => {
    expect(podiumPeriodOfRef(2000100)).toBeNull();
    expect(podiumPeriodOfRef(1000012)).toBeNull();
    expect(podiumPeriodOfRef(4261208)).toBeNull();
    expect(podiumPeriodOfRef(0)).toBeNull();
  });
});

// ─── medallitas ───────────────────────────────────────────────────────────────

describe("buildAchievementMedals", () => {
  it("110 sesiones, 3 especiales y 25 meses (caso del plan)", () => {
    const m = veteran();
    expect(m.sessions).toMatchObject({
      count: 110,
      step: 100,
      nextStep: 150,
      missing: 40,
      shareRef: 2000100,
      shared: false,
      isNew: false,
    });
    expect(m.specials).toMatchObject({
      count: 3,
      step: 1,
      nextStep: 5,
      missing: 2,
      shareRef: 3000001,
      shared: false,
      isNew: true,
    });
    expect(m.tenure).toMatchObject({
      months: 25,
      step: 24,
      nextStep: 36,
      missing: 11,
      shareRef: 1000024,
      shared: false,
      isNew: false,
    });
    expect(m.podium).toEqual({ count: 0, recent: [] });
  });

  it("alumno nuevo: sin escalón, sin shareRef y con lo que falta para el primero (D-09)", () => {
    const m = buildAchievementMedals(
      input({
        tenure: { months: 1, step: null, nextStep: 3, stepAtLaunch: null },
      }),
    );
    expect(m.tenure.step).toBeNull();
    expect(m.sessions.step).toBeNull();
    expect(m.specials.step).toBeNull();
    expect(m.tenure.shareRef).toBeNull();
    expect(m.sessions.shareRef).toBeNull();
    expect(m.specials.shareRef).toBeNull();
    expect(m.sessions.missing).toBe(25);
    expect(m.specials.missing).toBe(1);
    expect(m.tenure.missing).toBe(2);
    expect(m.tenure.isNew).toBe(false);
    expect(m.sessions.isNew).toBe(false);
    expect(m.specials.isNew).toBe(false);
  });

  it("con el último escalón, `missing` y `nextStep` son null (D-09)", () => {
    const m = buildAchievementMedals(
      input({
        sessions: { count: 230, countBeforeLaunch: 230 },
        specials: { count: 40, countBeforeLaunch: 40 },
      }),
    );
    expect(m.sessions.step).toBe(200);
    expect(m.sessions.nextStep).toBeNull();
    expect(m.sessions.missing).toBeNull();
    expect(m.specials.step).toBe(25);
    expect(m.specials.missing).toBeNull();
  });

  it("sin fecha de estreno (launched: false) nada es nuevo aunque se cruce un escalón (D-21)", () => {
    const m = buildAchievementMedals(
      input({
        launched: false,
        tenure: { months: 12, step: 12, nextStep: 24, stepAtLaunch: null },
        sessions: { count: 30, countBeforeLaunch: 0 },
        specials: { count: 2, countBeforeLaunch: 0 },
        podiums: [fact("week", "2026-12-07")],
      }),
    );
    expect(m.tenure.isNew).toBe(false);
    expect(m.sessions.isNew).toBe(false);
    expect(m.specials.isNew).toBe(false);
    expect(m.podium.recent[0].isNew).toBe(false);
  });

  it("el día del estreno es inclusivo: lo ganado ese día cuenta como ya ganado", () => {
    // la sesión 25 fue el mismo día del estreno: countBeforeLaunch ya la cuenta
    const sameDay = buildAchievementMedals(
      input({ sessions: { count: 25, countBeforeLaunch: 25 } }),
    );
    expect(sameDay.sessions.step).toBe(25);
    expect(sameDay.sessions.isNew).toBe(false);

    // la 25.ª llegó DESPUÉS del día del estreno
    const after = buildAchievementMedals(
      input({ sessions: { count: 26, countBeforeLaunch: 24 } }),
    );
    expect(after.sessions.isNew).toBe(true);

    const tenureSameDay = buildAchievementMedals(
      input({
        tenure: { months: 12, step: 12, nextStep: 24, stepAtLaunch: 12 },
      }),
    );
    expect(tenureSameDay.tenure.isNew).toBe(false);

    const tenureAfter = buildAchievementMedals(
      input({
        tenure: { months: 12, step: 12, nextStep: 24, stepAtLaunch: 6 },
      }),
    );
    expect(tenureAfter.tenure.isNew).toBe(true);
  });

  it("un escalón sin ganar antes del estreno (stepAtLaunch null) es nuevo si hoy hay escalón", () => {
    const m = buildAchievementMedals(
      input({
        tenure: { months: 3, step: 3, nextStep: 6, stepAtLaunch: null },
      }),
    );
    expect(m.tenure.isNew).toBe(true);
  });

  it("`shared` sale de sharedRefs, solo para el escalón actual", () => {
    const m = veteran({ sharedRefs: new Set([2000100]) });
    expect(m.sessions.shared).toBe(true);
    expect(m.specials.shared).toBe(false);
    expect(m.tenure.shared).toBe(false);
    // un escalón viejo compartido no marca el actual
    const old = veteran({ sharedRefs: new Set([2000050]) });
    expect(old.sessions.shared).toBe(false);
  });

  it("podios: 12 hechos → count 12 y recent de 10, solo el último cerrado es nuevo", () => {
    const podiums: PodiumFact[] = [];
    // lunes sucesivos hacia atrás desde 2026-12-07
    const base = Date.UTC(2026, 11, 7);
    for (let i = 0; i < 12; i++) {
      const d = new Date(base - i * 7 * 86_400_000);
      podiums.push(fact("week", d.toISOString().slice(0, 10)));
    }
    const m = buildAchievementMedals(input({ podiums }));
    expect(m.podium.count).toBe(12);
    expect(m.podium.recent).toHaveLength(MEDAL_RECENT_PODIUMS);
    expect(m.podium.recent[0]).toMatchObject({
      start: "2026-12-07",
      kind: "week",
      isNew: true,
      shared: false,
    });
    expect(m.podium.recent[1].isNew).toBe(false);
    expect(m.podium.recent[9].start).toBe(podiums[9].start);
    expect(m.podium.recent[0].ref).toBe(4261207);
  });

  it("podios: semana y mes se comparan cada uno con su último período cerrado", () => {
    const m = buildAchievementMedals(
      input({
        podiums: [fact("month", "2026-12-01"), fact("week", "2026-11-30")],
        lastClosedStarts: { week: "2026-11-30", month: "2026-12-01" },
      }),
    );
    expect(m.podium.recent.map((p) => p.isNew)).toEqual([true, true]);
    const old = buildAchievementMedals(
      input({
        podiums: [fact("month", "2026-11-01")],
        lastClosedStarts: { week: "2026-11-30", month: "2026-12-01" },
      }),
    );
    expect(old.podium.recent[0].isNew).toBe(false);
  });

  it("podios: uno compartido sale shared y uno con período inválido se descarta", () => {
    const m = buildAchievementMedals(
      input({
        podiums: [fact("week", "2026-12-07"), fact("week", "2026-12-08")],
        sharedRefs: new Set([4261207]),
      }),
    );
    expect(m.podium.count).toBe(2);
    expect(m.podium.recent).toHaveLength(1);
    expect(m.podium.recent[0].shared).toBe(true);
  });
});

// ─── compartible ──────────────────────────────────────────────────────────────

describe("isShareableAchievementRef", () => {
  const podiums = [fact("week", "2026-12-07"), fact("month", "2026-11-01")];

  it("con 200 sesiones solo el ref de 200 es compartible, el de 25 no (D-16)", () => {
    const m = buildAchievementMedals(
      input({ sessions: { count: 200, countBeforeLaunch: 200 } }),
    );
    expect(isShareableAchievementRef(2000200, m, [])).toBe(true);
    expect(isShareableAchievementRef(2000025, m, [])).toBe(false);
    expect(isShareableAchievementRef(2000150, m, [])).toBe(false);
  });

  it("con 160 sesiones el escalón actual es el de 150", () => {
    const m = buildAchievementMedals(
      input({ sessions: { count: 160, countBeforeLaunch: 160 } }),
    );
    expect(isShareableAchievementRef(2000150, m, [])).toBe(true);
    expect(isShareableAchievementRef(2000200, m, [])).toBe(false);
  });

  it("antigüedad y especiales: solo el escalón actual", () => {
    const m = veteran();
    expect(isShareableAchievementRef(1000024, m, [])).toBe(true);
    expect(isShareableAchievementRef(1000012, m, [])).toBe(false);
    expect(isShareableAchievementRef(3000001, m, [])).toBe(true);
    expect(isShareableAchievementRef(3000005, m, [])).toBe(false);
  });

  it("sin escalón todavía no hay nada compartible de esa familia", () => {
    const m = buildAchievementMedals(input());
    expect(isShareableAchievementRef(2000025, m, [])).toBe(false);
    expect(isShareableAchievementRef(3000001, m, [])).toBe(false);
    expect(isShareableAchievementRef(1000003, m, [])).toBe(false);
  });

  it("un podio propio es compartible; uno que no está en la lista, no", () => {
    const m = buildAchievementMedals(input({ podiums }));
    expect(isShareableAchievementRef(4261207, m, podiums)).toBe(true);
    expect(isShareableAchievementRef(5002611, m, podiums)).toBe(true);
    // podio de otro alumno: ref bien formado pero fuera de la lista propia
    expect(isShareableAchievementRef(4261130, m, podiums)).toBe(false);
    expect(isShareableAchievementRef(5002610, m, podiums)).toBe(false);
  });

  it("un podio viejo fuera de `recent` sigue siendo compartible si es del alumno", () => {
    const many: PodiumFact[] = [];
    const base = Date.UTC(2026, 11, 7);
    for (let i = 0; i < 12; i++) {
      many.push(
        fact(
          "week",
          new Date(base - i * 7 * 86_400_000).toISOString().slice(0, 10),
        ),
      );
    }
    const m = buildAchievementMedals(input({ podiums: many }));
    const oldest = podiumRefOf("week", many[11].start) as number;
    expect(m.podium.recent.some((p) => p.ref === oldest)).toBe(false);
    expect(isShareableAchievementRef(oldest, m, many)).toBe(true);
    expect(podiumRefs(many).size).toBe(12);
  });

  it("un ref mal formado nunca es compartible", () => {
    const m = veteran();
    for (const ref of [0, -1, 1.5, Number.NaN, 6000001, 2000099, 4261208]) {
      expect(isShareableAchievementRef(ref, m, podiums)).toBe(false);
    }
  });
});

// ─── menores ──────────────────────────────────────────────────────────────────

describe("withoutSharing", () => {
  it("saca shareRef e isNew y deja los números; no muta la entrada", () => {
    const original = buildAchievementMedals(
      input({
        sessions: { count: 110, countBeforeLaunch: 0 },
        podiums: [fact("week", "2026-12-07")],
      }),
    );
    expect(original.sessions.shareRef).toBe(2000100);
    expect(original.sessions.isNew).toBe(true);
    expect(original.podium.recent[0].isNew).toBe(true);
    const snapshot = JSON.stringify(original);

    const copy = withoutSharing(original);
    expect(copy).not.toBe(original);
    expect(copy.sessions).toMatchObject({
      shareRef: null,
      isNew: false,
      step: 100,
      count: 110,
      missing: 40,
      nextStep: 150,
    });
    expect(copy.tenure.shareRef).toBeNull();
    expect(copy.specials.shareRef).toBeNull();
    expect(copy.podium.count).toBe(1);
    expect(copy.podium.recent[0]).toMatchObject({
      ref: 4261207,
      isNew: false,
      kind: "week",
      start: "2026-12-07",
    });
    expect(copy.podium.recent[0]).not.toBe(original.podium.recent[0]);
    expect(JSON.stringify(original)).toBe(snapshot);
  });
});

// ─── lista de avisos ──────────────────────────────────────────────────────────

describe("pendingAchievementNotices", () => {
  // 2026-06-01 es lunes y día 1: mes y semana del mismo día
  const recent = [
    item("month", "2026-06-01"),
    item("week", "2026-06-01"),
    item("week", "2026-05-25"),
  ];
  const stepsNew: Partial<BuildAchievementMedalsInput> = {
    tenure: { months: 12, step: 12, nextStep: 24, stepAtLaunch: null },
    sessions: { count: 30, countBeforeLaunch: 0 },
    specials: { count: 2, countBeforeLaunch: 0 },
  };
  const month = 5002606;
  const weekSame = 4260601;
  const weekOld = 4260525;
  const sessions = 2000025;
  const specials = 3000001;
  const tenure = 1000012;

  it("orden: mes, semana del mismo día, semana anterior, sesiones, especiales, antigüedad", () => {
    // se entrega desordenado a propósito
    const shuffled = [recent[2], recent[1], recent[0]];
    const medals = medalsWithRecent(shuffled, stepsNew);
    expect(pendingAchievementNotices(medals, new Set())).toEqual([
      month,
      weekSame,
      weekOld,
      sessions,
      specials,
      tenure,
    ]);
  });

  it("lo presentado sale de la lista sin cambiar el orden del resto", () => {
    const medals = medalsWithRecent(recent, stepsNew);
    expect(
      pendingAchievementNotices(medals, new Set([weekSame, specials])),
    ).toEqual([month, weekOld, sessions, tenure]);
  });

  it("lo ya compartido también sale, aunque no esté presentado", () => {
    const medals = medalsWithRecent(
      [recent[0], item("week", "2026-06-01", { shared: true })],
      { ...stepsNew, sharedRefs: new Set([sessions]) },
    );
    // `shared` de las medallitas sale de buildAchievementMedals con sharedRefs
    expect(medals.sessions.shared).toBe(true);
    expect(pendingAchievementNotices(medals, new Set())).toEqual([
      month,
      specials,
      tenure,
    ]);
  });

  it("lo que no es nuevo no entra", () => {
    const medals = medalsWithRecent(
      [item("week", "2026-06-01", { isNew: false }), recent[0]],
      {
        ...stepsNew,
        sessions: { count: 30, countBeforeLaunch: 30 },
      },
    );
    expect(pendingAchievementNotices(medals, new Set())).toEqual([
      month,
      specials,
      tenure,
    ]);
  });

  it("nada nuevo → lista vacía", () => {
    expect(
      pendingAchievementNotices(buildAchievementMedals(input()), new Set()),
    ).toEqual([]);
    expect(
      pendingAchievementNotices(veteran({ launched: false }), new Set()),
    ).toEqual([]);
  });

  it("no modifica las medallitas ni el conjunto recibido", () => {
    const medals = medalsWithRecent(
      [recent[2], recent[0], recent[1]],
      stepsNew,
    );
    const snapshot = JSON.stringify(medals);
    const presented = new Set([specials]);
    pendingAchievementNotices(medals, presented);
    expect(JSON.stringify(medals)).toBe(snapshot);
    expect([...presented]).toEqual([specials]);
  });
});

// ─── hoja pura ────────────────────────────────────────────────────────────────

describe("achievement-rules.ts es un archivo hoja", () => {
  const text = readFileSync(
    resolve(__dirname, "../../src/modules/share/achievement-rules.ts"),
    "utf8",
  );

  it("no tiene ninguna línea import", () => {
    const imports = text.split("\n").filter((l) => /^\s*import\b/.test(l));
    expect(imports).toEqual([]);
  });

  it("no usa la palabra «clase» (siempre «sesión»)", () => {
    expect(text.toLowerCase()).not.toContain("clase");
  });
});

// ─── fase 227: un podio anterior a la apertura no avisa (D-16) ─────────────────

describe("Fase 227: podio anterior a la apertura (D-16)", () => {
  const WEEK = "2026-12-07";

  /** Un podio semanal que empieza el lunes WEEK y termina el domingo `end`. */
  function weekPodium(end: string): PodiumFact {
    return { kind: "week", start: WEEK, end, place: 1, aura: 10 };
  }

  function isNewWith(
    end: string,
    launchDate: string | null,
    launched = true,
  ): boolean {
    const m = buildAchievementMedals(
      input({ podiums: [weekPodium(end)], launchDate, launched }),
    );
    return m.podium.recent[0].isNew;
  }

  it("un período que terminó ANTES de la fecha de estreno no es nuevo aunque haya estreno", () => {
    expect(isNewWith("2026-12-13", "2026-12-14")).toBe(false);
    expect(isNewWith("2026-12-13", "2027-01-01")).toBe(false);
  });

  it("un período que termina el día del estreno SÍ es nuevo (borde inclusivo)", () => {
    expect(isNewWith("2026-12-13", "2026-12-13")).toBe(true);
  });

  it("un período que terminó después del estreno es nuevo", () => {
    expect(isNewWith("2026-12-13", "2026-12-12")).toBe(true);
    expect(isNewWith("2026-12-13", "2026-01-01")).toBe(true);
  });

  it("sin fecha de estreno (launchDate null) ningún podio es nuevo", () => {
    expect(isNewWith("2026-12-13", null)).toBe(false);
    expect(isNewWith("2026-12-13", null, false)).toBe(false);
  });

  it("sigue exigiendo ser el último período cerrado", () => {
    const m = buildAchievementMedals(
      input({
        podiums: [
          {
            kind: "week",
            start: "2026-11-30",
            end: "2026-12-06",
            place: 1,
            aura: 10,
          },
        ],
        launchDate: "2026-01-01",
      }),
    );
    expect(m.podium.recent[0].isNew).toBe(false);
  });

  it("el estreno solo mira los podios: los escalones siguen con su propia regla", () => {
    const m = buildAchievementMedals(
      input({
        sessions: { count: 26, countBeforeLaunch: 24 },
        podiums: [weekPodium("2026-12-13")],
        launchDate: "2030-01-01",
      }),
    );
    expect(m.sessions.isNew).toBe(true);
    expect(m.podium.recent[0].isNew).toBe(false);
  });
});
