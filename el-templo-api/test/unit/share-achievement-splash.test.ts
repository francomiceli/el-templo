/**
 * Unit tests del proveedor del aviso de hazaña nueva (fase 226, plan 08, D-20 y D-21).
 *
 * Sin base: `achievement-launch` y `achievement-summary` van con `vi.mock` (la fecha de estreno y
 * el cargador de hechos son espías). Los hechos se arman con las reglas REALES
 * (`buildAchievementMedals`), así el orden y los filtros de la lista de avisos son los de
 * producción. Que el cargador filtre por alumno y gimnasio lo prueba la integración
 * (`test/share/achievement-splash.test.ts`, corre en CI).
 *
 * Fase 227 (plan 07): el proveedor devuelve TODAS las pendientes (la tanda de avisos), en el
 * orden de `pendingAchievementNotices`; el recorte y el orden respecto de mes y semana los hace
 * `orderSplashBatch` (`share-splash-order.test.ts`).
 *
 * El proveedor registrado se captura con un `registerSplashProvider` de mentira (`vi.doMock`) y
 * se llama a mano, igual que en `share-year-splash.test.ts`.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACHIEVEMENT_FAMILY,
  achievementRef,
  buildAchievementMedals,
  podiumRefOf,
  type PodiumFact,
} from "../../src/modules/share/achievement-rules";
import type { AchievementFacts } from "../../src/modules/share/achievement-summary";
import type { SplashProvider } from "../../src/modules/share/splash-providers";
import type { SplashPiece } from "../../src/modules/share/types";

const mocks = vi.hoisted(() => ({
  readAchievementsLaunchDate: vi.fn<() => Promise<string | null>>(),
  loadAchievementFacts: vi.fn<() => Promise<AchievementFacts | null>>(),
}));

vi.mock(
  "../../src/modules/share/achievement-launch",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("../../src/modules/share/achievement-launch")
      >();
    return {
      ...actual,
      readAchievementsLaunchDate: mocks.readAchievementsLaunchDate,
    };
  },
);

vi.mock(
  "../../src/modules/share/achievement-summary",
  async (importOriginal) => {
    const actual =
      await importOriginal<
        typeof import("../../src/modules/share/achievement-summary")
      >();
    return { ...actual, loadAchievementFacts: mocks.loadAchievementFacts };
  },
);

const noDb = null as never;
const ctx = { tenantId: 1 };

const LAUNCH = "2026-11-01";
const WEEK_START = "2026-11-30"; // lunes
const MONTH_START = "2026-11-01";

const WEEK_PODIUM: PodiumFact = {
  kind: "week",
  start: WEEK_START,
  end: "2026-12-06",
  place: 1,
  aura: 10,
};
const MONTH_PODIUM: PodiumFact = {
  kind: "month",
  start: MONTH_START,
  end: "2026-11-30",
  place: 2,
  aura: 8,
};

const SESSIONS_100 = achievementRef(ACHIEVEMENT_FAMILY.sessions, 100);
const SPECIALS_5 = achievementRef(ACHIEVEMENT_FAMILY.specials, 5);
const TENURE_12 = achievementRef(ACHIEVEMENT_FAMILY.tenure, 12);
const WEEK_REF = podiumRefOf("week", WEEK_START) ?? -1;
const MONTH_REF = podiumRefOf("month", MONTH_START) ?? -1;

interface FactsInput {
  /** Sesiones: total y las que ya había al día del estreno. */
  sessions?: [count: number, beforeLaunch: number];
  specials?: [count: number, beforeLaunch: number];
  /** Antigüedad: meses de hoy y escalón que ya tenía al día del estreno. */
  tenure?: { months: number; stepAtLaunch: number | null };
  podiums?: PodiumFact[];
  sharedRefs?: number[];
  presentedRefs?: number[];
  minor?: boolean;
  launched?: boolean;
}

/** Hechos armados con las reglas reales; todo lo que no se pide queda en cero. */
function facts(input: FactsInput = {}): AchievementFacts {
  const sessions = input.sessions ?? [0, 0];
  const specials = input.specials ?? [0, 0];
  const months = input.tenure?.months ?? 0;
  const podiums = input.podiums ?? [];
  const sharedRefs = new Set(input.sharedRefs ?? []);
  const launched = input.launched ?? true;
  const medals = buildAchievementMedals({
    tenure: {
      months,
      step: months >= 3 ? months : null,
      nextStep: months + 3,
      stepAtLaunch: input.tenure?.stepAtLaunch ?? null,
    },
    sessions: { count: sessions[0], countBeforeLaunch: sessions[1] },
    specials: { count: specials[0], countBeforeLaunch: specials[1] },
    podiums,
    lastClosedStarts: { week: WEEK_START, month: MONTH_START },
    sharedRefs,
    launched,
    // Fase 227 (D-16): el estreno es anterior al fin de los podios del caso, así `isNew` no cambia.
    launchDate: launched ? LAUNCH : null,
  });
  return {
    today: "2026-12-11",
    timezone: "America/Argentina/Buenos_Aires",
    minor: input.minor ?? false,
    launchDate: launched ? LAUNCH : null,
    gamification: true,
    auraPerShare: 2,
    medals,
    podiums,
    presentedRefs: new Set(input.presentedRefs ?? []),
    sharedRefs,
  };
}

beforeEach(() => {
  mocks.readAchievementsLaunchDate.mockReset().mockResolvedValue(LAUNCH);
  mocks.loadAchievementFacts.mockReset().mockResolvedValue(facts());
});

/** El proveedor `achievement` que `achievement-splash` le pasa al registro (registro de mentira). */
async function provider(): Promise<SplashProvider> {
  const register = vi.fn<(kind: string, fn: SplashProvider) => () => void>(
    () => () => undefined,
  );
  vi.resetModules();
  vi.doMock("../../src/modules/share/splash-providers", () => ({
    registerSplashProvider: register,
  }));
  await import("../../src/modules/share/achievement-splash");
  vi.doUnmock("../../src/modules/share/splash-providers");

  expect(register).toHaveBeenCalledTimes(1);
  const [kind, fn] = register.mock.calls[0];
  expect(kind).toBe("achievement");
  return fn;
}

/** Lo que ofrece el proveedor como lista (null si no ofrece nada); una pieza suelta es un error. */
async function offer(
  run?: SplashProvider,
  userId = 7,
): Promise<SplashPiece[] | null> {
  const fn = run ?? (await provider());
  const out = await fn(noDb, ctx, userId);
  if (out !== null) expect(Array.isArray(out)).toBe(true);
  return out === null ? null : ([] as SplashPiece[]).concat(out);
}

const refsOf = (list: SplashPiece[] | null): number[] =>
  (list ?? []).map((p) => p.ref);

describe("aviso de hazaña: cortes baratos (D-20, D-21, T-226-21)", () => {
  it("sin fecha de estreno devuelve null y ni siquiera carga los hechos", async () => {
    mocks.readAchievementsLaunchDate.mockResolvedValue(null);
    // Aunque el cargador trajera algo nuevo, sin estreno no se llega a pedirlo.
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({ sessions: [100, 99] }),
    );
    const piece = await offer();

    expect(piece).toBeNull();
    expect(mocks.readAchievementsLaunchDate).toHaveBeenCalledTimes(1);
    expect(mocks.loadAchievementFacts).not.toHaveBeenCalled();
  });

  it("un alumno que no existe devuelve null", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(null);
    expect(await offer()).toBeNull();
  });

  it("un menor devuelve null aunque tenga un escalón nuevo y un podio nuevo (D-20)", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({
        sessions: [100, 99],
        podiums: [WEEK_PODIUM],
        minor: true,
      }),
    );
    expect(await offer()).toBeNull();
  });

  it("pasa el gimnasio y el alumno a la fecha de estreno y a los hechos", async () => {
    await offer(undefined, 42);
    expect(mocks.readAchievementsLaunchDate).toHaveBeenCalledWith(noDb, ctx);
    expect(mocks.loadAchievementFacts).toHaveBeenCalledTimes(1);
    expect(mocks.loadAchievementFacts).toHaveBeenCalledWith(noDb, ctx, 42);
  });
});

describe("aviso de hazaña: qué se ofrece (D-21)", () => {
  it("sin nada nuevo devuelve null", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({ sessions: [30, 30], tenure: { months: 6, stepAtLaunch: 6 } }),
    );
    expect(await offer()).toBeNull();
  });

  it("todo lo ganado antes del estreno (inclusive el día) no avisa", async () => {
    // El cargador cuenta lo registrado hasta el día del estreno INCLUSIVE como «antes»:
    // los hechos traen la misma cantidad antes y ahora, y el escalón de antigüedad ya estaba.
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({
        sessions: [110, 110],
        specials: [6, 6],
        tenure: { months: 24, stepAtLaunch: 24 },
      }),
    );
    expect(await offer()).toBeNull();
  });

  it("sin estreno en los hechos (launched: false) nada es nuevo y devuelve null", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({ sessions: [100, 99], launched: false }),
    );
    expect(await offer()).toBeNull();
  });

  it("sesiones nuevas: ofrece el ref del escalón con kind achievement", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({ sessions: [100, 99] }),
    );
    const list = await offer();

    expect(list).toHaveLength(1);
    expect(list?.[0].kind).toBe("achievement");
    expect(refsOf(list)).toEqual([SESSIONS_100]);
  });

  it("sesiones nuevas y un podio nuevo: ofrece los dos, el podio primero", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({ sessions: [100, 99], podiums: [WEEK_PODIUM] }),
    );
    expect(refsOf(await offer())).toEqual([WEEK_REF, SESSIONS_100]);
  });

  it("con el podio ya presentado ofrece el de sesiones", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({
        sessions: [100, 99],
        podiums: [WEEK_PODIUM],
        presentedRefs: [WEEK_REF],
      }),
    );
    expect(refsOf(await offer())).toEqual([SESSIONS_100]);
  });

  it("todo lo nuevo ya presentado devuelve null", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({
        sessions: [100, 99],
        specials: [5, 4],
        podiums: [WEEK_PODIUM],
        presentedRefs: [WEEK_REF, SESSIONS_100, SPECIALS_5],
      }),
    );
    expect(await offer()).toBeNull();
  });

  it("sesiones nuevas ya COMPARTIDAS (sin presentar) no avisan", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({ sessions: [100, 99], sharedRefs: [SESSIONS_100] }),
    );
    expect(await offer()).toBeNull();
  });

  it("sesiones compartidas y especiales nuevas sin compartir: ofrece las especiales", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({
        sessions: [100, 99],
        specials: [5, 4],
        sharedRefs: [SESSIONS_100],
      }),
    );
    expect(refsOf(await offer())).toEqual([SPECIALS_5]);
  });

  it("un podio nuevo ya compartido no avisa", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({ podiums: [WEEK_PODIUM], sharedRefs: [WEEK_REF] }),
    );
    expect(await offer()).toBeNull();
  });

  it("un podio de un período anterior al último cerrado no avisa", async () => {
    const vieja: PodiumFact = {
      kind: "week",
      start: "2026-11-09",
      end: "2026-11-15",
      place: 1,
      aura: 10,
    };
    mocks.loadAchievementFacts.mockResolvedValue(facts({ podiums: [vieja] }));
    expect(await offer()).toBeNull();
  });
});

describe("aviso de hazaña: todas las pendientes juntas (fase 227, D-05, D-06)", () => {
  const everything = (): AchievementFacts =>
    facts({
      sessions: [100, 99],
      specials: [5, 4],
      tenure: { months: 12, stepAtLaunch: 9 },
      podiums: [WEEK_PODIUM, MONTH_PODIUM],
    });
  const ORDER = [WEEK_REF, MONTH_REF, SESSIONS_100, SPECIALS_5, TENURE_12];

  it("con cinco hazañas nuevas ofrece las CINCO, en el orden podios, sesiones, especiales, antigüedad", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(everything());

    // El mes (2026-11-01) empieza antes que la semana (2026-11-30): la semana es el podio más
    // reciente y va primero.
    expect(refsOf(await offer())).toEqual(ORDER);
  });

  it("las presentadas van saliendo de la lista, sin cambiar el orden de las demás", async () => {
    const run = await provider();
    const presentedRefs: number[] = [];
    for (let i = 0; i < ORDER.length; i += 1) {
      mocks.loadAchievementFacts.mockResolvedValue({
        ...everything(),
        presentedRefs: new Set(presentedRefs),
      });
      expect(refsOf(await offer(run))).toEqual(ORDER.slice(i));
      presentedRefs.push(ORDER[i]);
    }
    mocks.loadAchievementFacts.mockResolvedValue({
      ...everything(),
      presentedRefs: new Set(presentedRefs),
    });
    expect(await offer(run)).toBeNull();
  });

  it("una presentada del medio se saltea y las otras siguen en orden", async () => {
    mocks.loadAchievementFacts.mockResolvedValue({
      ...everything(),
      presentedRefs: new Set([SESSIONS_100]),
    });
    expect(refsOf(await offer())).toEqual([
      WEEK_REF,
      MONTH_REF,
      SPECIALS_5,
      TENURE_12,
    ]);
  });

  it("ofrecer los avisos no los consume: el proveedor no escribe, la app los marca presentados", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(everything());
    const run = await provider();
    const first = await offer(run);
    const second = await offer(run);
    expect(refsOf(second)).toEqual(refsOf(first));
  });
});

describe("aviso de hazaña: la pieza que devuelve", () => {
  it("trae un título, el mínimo válido de content y ningún ejercicio", async () => {
    mocks.loadAchievementFacts.mockResolvedValue(
      facts({ sessions: [100, 99] }),
    );
    const piece = (await offer())?.[0];

    expect(piece?.title.length).toBeGreaterThan(0);
    expect(piece?.title).toBe("Nueva hazaña");
    expect(piece?.subtitle).toBe("");
    expect(piece?.content).toEqual({
      kicker: "",
      hero: { value: "", unit: "" },
      exercises: [],
      messageLead: "",
    });
  });
});

describe("aviso de hazaña: registro en la cola de avisos", () => {
  it("queda registrado al cargar prompt-service y registrar otro lanza «ya registrado»", async () => {
    vi.resetModules();
    await import("../../src/modules/communications/prompt-service");
    const providers = await import("../../src/modules/share/splash-providers");

    expect(providers.hasSplashProviders()).toBe(true);
    expect(() =>
      providers.registerSplashProvider("achievement", async () => null),
    ).toThrow(/ya registrado: achievement/);
    // El del año sigue registrado al lado.
    expect(() =>
      providers.registerSplashProvider("year", async () => null),
    ).toThrow(/ya registrado: year/);
  });

  it("achievement-splash primero y prompt-service después carga sin registrar dos veces", async () => {
    vi.resetModules();
    await import("../../src/modules/share/achievement-splash");
    await import("../../src/modules/communications/prompt-service");
    const providers = await import("../../src/modules/share/splash-providers");

    expect(() =>
      providers.registerSplashProvider("achievement", async () => null),
    ).toThrow(/ya registrado: achievement/);
  });

  it("piece-kinds por sí solo no registra el proveedor del aviso", async () => {
    vi.resetModules();
    const providers = await import("../../src/modules/share/splash-providers");
    await import("../../src/modules/share/piece-kinds");
    expect(providers.hasSplashProviders()).toBe(false);
  });
});

describe("aviso de hazaña: fuente (T-226-15, T-226-38)", () => {
  const source = readFileSync(
    resolve(__dirname, "../../src/modules/share/achievement-splash.ts"),
    "utf8",
  );
  const prompt = readFileSync(
    resolve(__dirname, "../../src/modules/communications/prompt-service.ts"),
    "utf8",
  );
  /** Solo el código: los comentarios pueden nombrar lo que el archivo NO hace. */
  const code = source
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

  it("no escribe nada: ni insert( ni update( ni la fecha de estreno", () => {
    expect(code).not.toMatch(/\binsert\(/);
    expect(code).not.toMatch(/\bupdate\(/);
    expect(code).not.toMatch(/\bdelete\(/);
    expect(code).not.toContain("ensureAchievementsLaunchDate");
  });

  it("no importa el servicio de compartir ni lo pesado de la cola", () => {
    const imports = [...code.matchAll(/from\s+["']([^"']+)["']/g)].map(
      (m) => m[1],
    );
    expect(imports.sort()).toEqual(
      [
        "./achievement-launch",
        "./achievement-rules",
        "./achievement-summary",
        "./splash-providers",
      ].sort(),
    );
    expect(imports.some((spec) => /(^|\/)service$/.test(spec))).toBe(false);
  });

  it("prompt-service lo importa por efecto, debajo del proveedor del año", () => {
    const year = prompt.indexOf('import "../share/year-splash";');
    const achievement = prompt.indexOf('import "../share/achievement-splash";');
    expect(year).toBeGreaterThan(-1);
    expect(achievement).toBeGreaterThan(year);
  });

  it("aporta toda la lista, sin recortar (el orden y el recorte son de la tanda)", () => {
    expect(code).toMatch(/pendingAchievementNotices\(/);
    expect(code).toMatch(/pending\.map\(/);
    expect(code).not.toMatch(/pending\[0\]/);
    expect(code).not.toMatch(/\.slice\(/);
  });
});
