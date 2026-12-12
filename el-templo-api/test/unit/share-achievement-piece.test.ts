/**
 * Unit tests del validador de la pieza `achievement` (fase 226, plan 07).
 *
 * El `fakeDb` no evalua SQL: la lectura de los hechos se reemplaza por una funcion que devuelve
 * hechos armados con las reglas reales. Aca se prueba SOLO la decision del validador (escalon
 * actual o podio propio); que los hechos sean del alumno y del gimnasio lo prueba la integracion
 * (`test/share/achievement-events.test.ts`, corre en CI).
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import { getPieceKind } from "../../src/modules/share/piece-kinds";
import {
  ACHIEVEMENT_FAMILY,
  achievementRef,
  buildAchievementMedals,
  podiumRefOf,
  type PodiumFact,
} from "../../src/modules/share/achievement-rules";
import {
  loadAchievementFacts,
  type AchievementFacts,
} from "../../src/modules/share/achievement-summary";

vi.mock("../../src/modules/share/achievement-summary", () => ({
  loadAchievementFacts: vi.fn(),
}));

const noDb = null as never;
const noCtx = null as never;

const WEEK_START = "2026-11-30"; // lunes
const MONTH_START = "2026-10-01";

function factsWith(input: {
  sessions?: number;
  specials?: number;
  months?: number;
  podiums?: PodiumFact[];
}): AchievementFacts {
  const podiums = input.podiums ?? [];
  const months = input.months ?? 0;
  const medals = buildAchievementMedals({
    tenure: {
      months,
      step: months >= 3 ? months : null,
      nextStep: months + 3,
      stepAtLaunch: null,
    },
    sessions: { count: input.sessions ?? 0, countBeforeLaunch: 0 },
    specials: { count: input.specials ?? 0, countBeforeLaunch: 0 },
    podiums,
    lastClosedStarts: { week: WEEK_START, month: MONTH_START },
    sharedRefs: new Set<number>(),
    launched: true,
    // Fase 227 (D-16): anterior a los podios del caso, así `isNew` no cambia.
    launchDate: "2026-01-01",
  });
  return {
    today: "2026-12-11",
    timezone: "America/Argentina/Buenos_Aires",
    minor: false,
    launchDate: "2026-11-01",
    gamification: true,
    auraPerShare: 2,
    medals,
    podiums,
    presentedRefs: new Set<number>(),
    sharedRefs: new Set<number>(),
  };
}

async function validate(ref: number): Promise<boolean> {
  const def = getPieceKind("achievement");
  expect(def).not.toBeNull();
  return (await def?.validateRef(noDb, noCtx, 1, ref)) ?? false;
}

describe("pieza achievement: validateRef (fase 226)", () => {
  beforeEach(() => {
    vi.mocked(loadAchievementFacts).mockReset();
  });

  it("con 200 sesiones solo vale el escalon de 200: el de 25 y el de 100 no (D-16)", async () => {
    vi.mocked(loadAchievementFacts).mockResolvedValue(
      factsWith({ sessions: 200 }),
    );
    expect(await validate(2000200)).toBe(true);
    for (const old of [25, 50, 100, 150]) {
      expect(await validate(2000000 + old), String(old)).toBe(false);
    }
  });

  it("un escalon que el alumno todavia no alcanzo no vale", async () => {
    vi.mocked(loadAchievementFacts).mockResolvedValue(
      factsWith({ sessions: 30 }),
    );
    expect(await validate(2000025)).toBe(true);
    expect(await validate(2000050)).toBe(false);
  });

  it("especiales y antiguedad: solo el escalon actual", async () => {
    vi.mocked(loadAchievementFacts).mockResolvedValue(
      factsWith({ specials: 5, months: 12 }),
    );
    expect(await validate(achievementRef(ACHIEVEMENT_FAMILY.specials, 5))).toBe(
      true,
    );
    expect(await validate(achievementRef(ACHIEVEMENT_FAMILY.specials, 1))).toBe(
      false,
    );
    expect(await validate(achievementRef(ACHIEVEMENT_FAMILY.tenure, 12))).toBe(
      true,
    );
    expect(await validate(achievementRef(ACHIEVEMENT_FAMILY.tenure, 6))).toBe(
      false,
    );
  });

  it("un podio propio guardado vale; el de otra semana, otro mes o de otro alumno no", async () => {
    const podiums: PodiumFact[] = [
      {
        kind: "week",
        start: WEEK_START,
        end: "2026-12-06",
        place: 1,
        aura: 10,
      },
      {
        kind: "month",
        start: MONTH_START,
        end: "2026-10-31",
        place: 2,
        aura: 8,
      },
    ];
    vi.mocked(loadAchievementFacts).mockResolvedValue(factsWith({ podiums }));
    expect(await validate(podiumRefOf("week", WEEK_START) ?? -1)).toBe(true);
    expect(await validate(podiumRefOf("month", MONTH_START) ?? -1)).toBe(true);
    // Un podio que NO esta en los hechos del alumno (de otro alumno o inexistente).
    expect(await validate(podiumRefOf("week", "2026-11-23") ?? -1)).toBe(false);
    expect(await validate(podiumRefOf("month", "2026-09-01") ?? -1)).toBe(
      false,
    );
  });

  it("alumno inexistente: no vale nada", async () => {
    vi.mocked(loadAchievementFacts).mockResolvedValue(null);
    expect(await validate(2000025)).toBe(false);
  });

  it("un ref mal formado no lee los hechos", async () => {
    for (const ref of [0, 1, 2000099, 4261208, 6000001, -5, 2000025.5]) {
      expect(await validate(ref), String(ref)).toBe(false);
    }
    expect(loadAchievementFacts).not.toHaveBeenCalled();
  });
});
