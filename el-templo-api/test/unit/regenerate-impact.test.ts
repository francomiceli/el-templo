/**
 * Reglas puras del alcance de una regeneración (admin/regenerate-impact.ts) y
 * la lista de planificadores (shared/permissions.ts).
 *
 * Incidente 2026-12-21: se regeneró la semana entera creyendo que era un día.
 * `resolveRegenerateTargets` es lo que decide qué sesiones cuenta el cartel de
 * confirmación, y tiene que coincidir con lo que `generateWeek` borra.
 */
import { describe, it, expect } from "vitest";
import {
  DEFAULT_LEVEL_GROUPS,
  memberLevelsForLevelGroup,
  resolveDayMode,
  resolveRegenerateTargets,
} from "../../src/modules/admin/regenerate-impact";
import {
  canAccessTraining,
  TRAINING_COACH_EMAILS,
  TRAINING_EXCLUSIVE_COACH_EMAIL,
} from "../../src/modules/shared/permissions";

const SIN_DEFAULTS = new Map<number, string>();
// day_modes de El Templo: el sábado (6) es ROM por defecto.
const SABADO_ROM = new Map<number, string>([[6, "rom"]]);

describe("memberLevelsForLevelGroup", () => {
  it("alfa_delta materializa alfa, delta y kairos, con kairos ÚLTIMO", () => {
    expect(memberLevelsForLevelGroup("alfa_delta")).toEqual([
      "alfa",
      "delta",
      "kairos",
    ]);
  });

  it("sigma es un solo nivel y omega trae spartan", () => {
    expect(memberLevelsForLevelGroup("sigma")).toEqual(["sigma"]);
    expect(memberLevelsForLevelGroup("omega")).toEqual(["omega", "spartan"]);
  });

  it("los tres grupos por defecto suman los 6 niveles de un día", () => {
    const niveles = DEFAULT_LEVEL_GROUPS.flatMap((g) =>
      memberLevelsForLevelGroup(g),
    );
    expect(niveles.sort()).toEqual(
      ["alfa", "delta", "kairos", "omega", "sigma", "spartan"].sort(),
    );
  });
});

describe("resolveDayMode", () => {
  it("sin override ni default es regular", () => {
    expect(resolveDayMode("martes", {}, SIN_DEFAULTS)).toBe("regular");
  });

  it("usa el default de day_modes cuando el request no dice nada", () => {
    expect(resolveDayMode("sabado", {}, SABADO_ROM)).toBe("rom");
  });

  it("el override del request le gana al default, también para volver a regular", () => {
    expect(resolveDayMode("sabado", { sabado: "regular" }, SABADO_ROM)).toBe(
      "regular",
    );
    expect(resolveDayMode("martes", { martes: "combos" }, SABADO_ROM)).toBe(
      "combos",
    );
  });

  it("un día desconocido cae en regular en vez de romper", () => {
    expect(resolveDayMode("domingo", {}, SABADO_ROM)).toBe("regular");
  });
});

describe("resolveRegenerateTargets", () => {
  it("sin días ni grupos, el alcance es la SEMANA ENTERA: 6 días y 32 sesiones con el sábado ROM", () => {
    const targets = resolveRegenerateTargets({ week: 44 }, SABADO_ROM);

    expect(targets.map((t) => t.day)).toEqual([
      "lunes",
      "martes",
      "miercoles",
      "jueves",
      "viernes",
      "sabado",
    ]);
    const regulares = targets.filter((t) => !t.wholeDay);
    expect(regulares).toHaveLength(5);
    for (const t of regulares) {
      expect(t.wholeDay === false && t.dayIds).toHaveLength(6);
    }
    // El sábado ROM se lleva el día completo, no una lista de niveles.
    expect(targets[5]).toEqual({ day: "sabado", mode: "rom", wholeDay: true });
  });

  it("un día acota a ese día; un día + grupo acota a los niveles de ese grupo", () => {
    expect(
      resolveRegenerateTargets({ week: 44, days: ["martes"] }, SABADO_ROM),
    ).toEqual([
      {
        day: "martes",
        mode: "regular",
        wholeDay: false,
        dayIds: [
          "W44-martes-alfa",
          "W44-martes-delta",
          "W44-martes-kairos",
          "W44-martes-sigma",
          "W44-martes-omega",
          "W44-martes-spartan",
        ],
      },
    ]);

    expect(
      resolveRegenerateTargets(
        { week: 44, days: ["martes"], levelGroups: ["omega"] },
        SABADO_ROM,
      ),
    ).toEqual([
      {
        day: "martes",
        mode: "regular",
        wholeDay: false,
        dayIds: ["W44-martes-omega", "W44-martes-spartan"],
      },
    ]);
  });

  it("pasar un día a ROM se lleva el día COMPLETO aunque se haya pedido un solo grupo", () => {
    expect(
      resolveRegenerateTargets(
        {
          week: 44,
          days: ["martes"],
          levelGroups: ["sigma"],
          dayModes: { martes: "rom" },
        },
        SIN_DEFAULTS,
      ),
    ).toEqual([{ day: "martes", mode: "rom", wholeDay: true }]);
  });

  it("un sábado forzado a regular deja de ser día completo", () => {
    const [target] = resolveRegenerateTargets(
      { week: 44, days: ["sabado"], dayModes: { sabado: "regular" } },
      SABADO_ROM,
    );
    expect(target.wholeDay).toBe(false);
    expect(target.mode).toBe("regular");
  });

  it("combos y técnica borran por nivel, igual que regular", () => {
    for (const mode of ["combos", "tecnica"]) {
      const [target] = resolveRegenerateTargets(
        { week: 44, days: ["jueves"], dayModes: { jueves: mode } },
        SIN_DEFAULTS,
      );
      expect(target.mode).toBe(mode);
      expect(target.wholeDay === false && target.dayIds).toHaveLength(6);
    }
  });
});

describe("canAccessTraining (planificadores)", () => {
  it("la lista es Fran y Luciano, en ese orden", () => {
    expect(TRAINING_COACH_EMAILS).toEqual([
      TRAINING_EXCLUSIVE_COACH_EMAIL,
      "luchoeluengo@gmail.com",
    ]);
  });

  it("el owner entra siempre", () => {
    expect(canAccessTraining({ role: "owner", email: null })).toBe(true);
  });

  it("los planificadores entran, sin importar mayúsculas del mail", () => {
    for (const email of TRAINING_COACH_EMAILS) {
      expect(canAccessTraining({ role: "coach", email })).toBe(true);
      expect(
        canAccessTraining({ role: "coach", email: email.toUpperCase() }),
      ).toBe(true);
    }
  });

  it("un coach fuera de la lista, un admin o alguien sin mail NO entran", () => {
    expect(canAccessTraining({ role: "coach", email: "otro@test.com" })).toBe(
      false,
    );
    expect(canAccessTraining({ role: "admin", email: "admin@test.com" })).toBe(
      false,
    );
    expect(canAccessTraining({ role: "coach", email: null })).toBe(false);
  });
});
