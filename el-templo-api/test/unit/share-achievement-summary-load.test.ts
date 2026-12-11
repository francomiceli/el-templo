/**
 * Unit tests del cargador de hechos de las hazañas (fase 226, plan 05).
 *
 * Los lectores son falsos y anotan sus argumentos: acá se prueba el ARMADO (zona, «hoy», menor,
 * escalones, gamificación, estreno inclusivo). Las consultas reales (COUNT DISTINCT, ventanas,
 * tenancy, el JOIN de especiales) solo las prueba la integración del plan 06 contra MySQL.
 */

import { describe, expect, it, vi } from "vitest";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../../src/db/schema";
import type { TenantContext } from "../../src/modules/shared/tenant";
import { buildClassDateTime } from "../../src/modules/shared/date-utils";
import { SHARE_PIECE_AURA } from "../../src/modules/aura/amounts";
import { achievementRef } from "../../src/modules/share/achievement-rules";
import type { PodiumFact } from "../../src/modules/share/achievement-rules";
import {
  loadAchievementFacts,
  type AchievementReaders,
  type AchievementUserRow,
  type SharePieceState,
} from "../../src/modules/share/achievement-summary";

// Hoy `SHARE_PIECE_AURA.achievement` es null (el plan 07 lo pasa a 2). Se fija un número para que
// el caso «gamificación apagada da null» distinga de verdad el valor de la constante.
vi.mock("../../src/modules/aura/amounts", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../../src/modules/aura/amounts")>();
  return {
    ...original,
    SHARE_PIECE_AURA: { ...original.SHARE_PIECE_AURA, achievement: 2 },
  };
});

const db = {} as unknown as MySql2Database<typeof schema>;
const ctx = { tenantId: 1 } as unknown as TenantContext;
const BA = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";

interface Overrides {
  user?: AchievementUserRow | null;
  launch?: string | null;
  gamification?: boolean;
  sessions?: { count: number; countBeforeLaunch: number };
  specials?: { count: number; countBeforeLaunch: number };
  podiums?: PodiumFact[];
  pieces?: SharePieceState[];
}

type Calls = Record<keyof AchievementReaders, unknown[][]>;

function fakeReaders(over: Overrides = {}): {
  readers: AchievementReaders;
  calls: Calls;
} {
  const calls: Calls = {
    user: [],
    launchDate: [],
    gamification: [],
    sessions: [],
    specials: [],
    podiums: [],
    pieces: [],
  };
  const user: AchievementUserRow | null =
    "user" in over
      ? (over.user ?? null)
      : {
          createdAt: new Date("2024-09-01T15:00:00Z"),
          dateOfBirth: null,
          timezone: BA,
        };
  const readers: AchievementReaders = {
    user: async (_db, _ctx, userId) => {
      calls.user.push([userId]);
      return user;
    },
    launchDate: async () => {
      calls.launchDate.push([]);
      return "launch" in over ? (over.launch ?? null) : "2026-09-05";
    },
    gamification: async () => {
      calls.gamification.push([]);
      return over.gamification ?? true;
    },
    sessions: async (_db, _ctx, userId, launch) => {
      calls.sessions.push([userId, launch]);
      return over.sessions ?? { count: 0, countBeforeLaunch: 0 };
    },
    specials: async (_db, _ctx, userId, launch) => {
      calls.specials.push([userId, launch]);
      return over.specials ?? { count: 0, countBeforeLaunch: 0 };
    },
    podiums: async (_db, _ctx, userId) => {
      calls.podiums.push([userId]);
      return over.podiums ?? [];
    },
    pieces: async (_db, _ctx, userId) => {
      calls.pieces.push([userId]);
      return over.pieces ?? [];
    },
  };
  return { readers, calls };
}

/** El «ahora» de los casos: 15 de septiembre de 2026, mediodía en Buenos Aires. */
const NOW = buildClassDateTime("2026-09-15", "12:00", BA);

describe("loadAchievementFacts: armado de las medallitas", () => {
  it("alta de hace 25 meses, 110 sesiones, 3 especiales y estreno hace 10 días", async () => {
    const { readers } = fakeReaders({
      user: {
        createdAt: new Date("2024-08-10T15:00:00Z"),
        dateOfBirth: null,
        timezone: BA,
      },
      launch: "2026-09-05",
      sessions: { count: 110, countBeforeLaunch: 100 },
      specials: { count: 3, countBeforeLaunch: 0 },
    });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts).not.toBeNull();
    const medals = facts!.medals;
    expect(medals.tenure.months).toBe(25);
    expect(medals.tenure.step).toBe(24);
    expect(medals.tenure.nextStep).toBe(36);
    expect(medals.tenure.missing).toBe(11);
    expect(medals.sessions.step).toBe(100);
    expect(medals.sessions.isNew).toBe(false);
    expect(medals.specials.step).toBe(1);
    expect(medals.specials.isNew).toBe(true);
    expect(facts!.today).toBe("2026-09-15");
    expect(facts!.timezone).toBe(BA);
    expect(facts!.launchDate).toBe("2026-09-05");
  });

  it("sin alumno devuelve null y no llama a ningún otro lector", async () => {
    const { readers, calls } = fakeReaders({ user: null });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts).toBeNull();
    expect(calls.user).toHaveLength(1);
    expect(calls.launchDate).toHaveLength(0);
    expect(calls.gamification).toHaveLength(0);
    expect(calls.sessions).toHaveLength(0);
    expect(calls.specials).toHaveLength(0);
    expect(calls.podiums).toHaveLength(0);
    expect(calls.pieces).toHaveLength(0);
  });

  it("el lector del alumno recibe el id que llega por parámetro", async () => {
    const { readers, calls } = fakeReaders();
    await loadAchievementFacts(db, ctx, 4321, NOW, readers);
    expect(calls.user).toEqual([[4321]]);
    expect(calls.podiums).toEqual([[4321]]);
    expect(calls.pieces).toEqual([[4321]]);
    expect(calls.sessions[0][0]).toBe(4321);
    expect(calls.specials[0][0]).toBe(4321);
  });

  it("sin fecha de estreno nada es nuevo y launchDate es null", async () => {
    const { readers } = fakeReaders({
      launch: null,
      sessions: { count: 60, countBeforeLaunch: 60 },
      specials: { count: 2, countBeforeLaunch: 2 },
      podiums: [
        {
          kind: "week",
          start: "2026-09-07",
          end: "2026-09-13",
          place: 1,
          aura: 40,
        },
      ],
    });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts!.launchDate).toBeNull();
    expect(facts!.medals.tenure.isNew).toBe(false);
    expect(facts!.medals.sessions.isNew).toBe(false);
    expect(facts!.medals.specials.isNew).toBe(false);
    expect(facts!.medals.podium.recent.every((p) => !p.isNew)).toBe(true);
  });

  it("los lectores de sesiones y especiales reciben la fecha de estreno leída", async () => {
    const { readers, calls } = fakeReaders({ launch: "2026-09-05" });
    await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(calls.sessions[0][1]).toBe("2026-09-05");
    expect(calls.specials[0][1]).toBe("2026-09-05");
    const sin = fakeReaders({ launch: null });
    await loadAchievementFacts(db, ctx, 7, NOW, sin.readers);
    expect(sin.calls.sessions[0][1]).toBeNull();
    expect(sin.calls.specials[0][1]).toBeNull();
  });
});

describe("loadAchievementFacts: gamificación y Aura por compartir", () => {
  const podium: PodiumFact = {
    kind: "week",
    start: "2026-09-07",
    end: "2026-09-13",
    place: 2,
    aura: 30,
  };

  it("con la gamificación apagada no hay podio aunque el lector traiga podios", async () => {
    const { readers } = fakeReaders({ gamification: false, podiums: [podium] });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts!.gamification).toBe(false);
    expect(facts!.medals.podium.count).toBe(0);
    expect(facts!.medals.podium.recent).toEqual([]);
    expect(facts!.podiums).toEqual([]);
    expect(facts!.auraPerShare).toBeNull();
  });

  it("con la gamificación prendida el podio cuenta y auraPerShare sale de la constante", async () => {
    const { readers } = fakeReaders({ gamification: true, podiums: [podium] });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts!.gamification).toBe(true);
    expect(facts!.medals.podium.count).toBe(1);
    expect(facts!.podiums).toEqual([podium]);
    expect(facts!.auraPerShare).toBe(SHARE_PIECE_AURA.achievement);
    expect(facts!.auraPerShare).not.toBeNull();
  });
});

describe("loadAchievementFacts: menores", () => {
  it("una alumna de 17 años es menor y las medallitas se arman igual (D-20)", async () => {
    const { readers } = fakeReaders({
      user: {
        createdAt: new Date("2025-01-10T15:00:00Z"),
        dateOfBirth: "2009-09-16",
        timezone: BA,
      },
      sessions: { count: 30, countBeforeLaunch: 10 },
    });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts!.minor).toBe(true);
    expect(facts!.medals.sessions.step).toBe(25);
    expect(facts!.medals.sessions.shareRef).toBe(achievementRef(2, 25));
  });

  it("quien cumple 18 hoy en su sede ya es adulto", async () => {
    const { readers } = fakeReaders({
      user: {
        createdAt: new Date("2025-01-10T15:00:00Z"),
        dateOfBirth: "2008-09-15",
        timezone: BA,
      },
    });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts!.minor).toBe(false);
  });

  it("sin fecha de nacimiento no es menor", async () => {
    const { readers } = fakeReaders();
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts!.minor).toBe(false);
  });
});

describe("loadAchievementFacts: zona de la sede", () => {
  // Domingo 13/09/2026 a las 23:30 en Buenos Aires: en Madrid ya es lunes 14.
  const lateSunday = buildClassDateTime("2026-09-13", "23:30", BA);

  it("«hoy» y el último período cerrado salen de la zona de la sede", async () => {
    const ba = await loadAchievementFacts(
      db,
      ctx,
      7,
      lateSunday,
      fakeReaders({
        user: {
          createdAt: new Date("2024-01-10T15:00:00Z"),
          dateOfBirth: null,
          timezone: BA,
        },
        podiums: [
          {
            kind: "week",
            start: "2026-08-31",
            end: "2026-09-06",
            place: 1,
            aura: 10,
          },
          {
            kind: "week",
            start: "2026-09-07",
            end: "2026-09-13",
            place: 1,
            aura: 10,
          },
        ],
      }).readers,
    );
    const madrid = await loadAchievementFacts(
      db,
      ctx,
      7,
      lateSunday,
      fakeReaders({
        user: {
          createdAt: new Date("2024-01-10T15:00:00Z"),
          dateOfBirth: null,
          timezone: MADRID,
        },
        podiums: [
          {
            kind: "week",
            start: "2026-08-31",
            end: "2026-09-06",
            place: 1,
            aura: 10,
          },
          {
            kind: "week",
            start: "2026-09-07",
            end: "2026-09-13",
            place: 1,
            aura: 10,
          },
        ],
      }).readers,
    );
    expect(ba!.today).toBe("2026-09-13");
    expect(madrid!.today).toBe("2026-09-14");
    expect(madrid!.timezone).toBe(MADRID);
    // En Buenos Aires la semana cerrada empieza el 31/08; en Madrid ya cerró la del 07/09.
    const baNew = ba!.medals.podium.recent
      .filter((p) => p.isNew)
      .map((p) => p.start);
    const madridNew = madrid!.medals.podium.recent
      .filter((p) => p.isNew)
      .map((p) => p.start);
    expect(baNew).toEqual(["2026-08-31"]);
    expect(madridNew).toEqual(["2026-09-07"]);
  });

  it("la fecha de nacimiento se compara con «hoy» de la sede", async () => {
    // Cumple 18 el 14/09/2026: en Buenos Aires (13/09) es menor, en Madrid (14/09) ya no.
    const user = (timezone: string): AchievementUserRow => ({
      createdAt: new Date("2024-01-10T15:00:00Z"),
      dateOfBirth: "2008-09-14",
      timezone,
    });
    const ba = await loadAchievementFacts(
      db,
      ctx,
      7,
      lateSunday,
      fakeReaders({ user: user(BA) }).readers,
    );
    const madrid = await loadAchievementFacts(
      db,
      ctx,
      7,
      lateSunday,
      fakeReaders({ user: user(MADRID) }).readers,
    );
    expect(ba!.minor).toBe(true);
    expect(madrid!.minor).toBe(false);
  });

  it("sin zona usa la del gimnasio por defecto", async () => {
    const { readers } = fakeReaders({
      user: {
        createdAt: new Date("2024-01-10T15:00:00Z"),
        dateOfBirth: null,
        timezone: null,
      },
    });
    const facts = await loadAchievementFacts(db, ctx, 7, lateSunday, readers);
    expect(facts!.timezone).toBe(BA);
    expect(facts!.today).toBe("2026-09-13");
  });
});

describe("loadAchievementFacts: piezas ya compartidas y presentadas", () => {
  it("una pieza compartida con el ref del escalón actual marca shared, y las presentadas entran en presentedRefs", async () => {
    const ref100 = achievementRef(2, 100);
    const ref1 = achievementRef(3, 1);
    const { readers } = fakeReaders({
      sessions: { count: 120, countBeforeLaunch: 110 },
      specials: { count: 2, countBeforeLaunch: 0 },
      pieces: [
        { ref: ref100, shared: true, presented: true },
        { ref: ref1, shared: false, presented: true },
        { ref: achievementRef(2, 25), shared: false, presented: false },
      ],
    });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts!.medals.sessions.shared).toBe(true);
    expect(facts!.medals.specials.shared).toBe(false);
    expect(facts!.presentedRefs).toEqual(new Set([ref100, ref1]));
  });

  it("una pieza presentada pero no compartida no cuenta como compartida", async () => {
    const ref25 = achievementRef(2, 25);
    const { readers } = fakeReaders({
      sessions: { count: 26, countBeforeLaunch: 0 },
      pieces: [{ ref: ref25, shared: false, presented: true }],
    });
    const facts = await loadAchievementFacts(db, ctx, 7, NOW, readers);
    expect(facts!.medals.sessions.shared).toBe(false);
    expect(facts!.presentedRefs.has(ref25)).toBe(true);
  });
});

describe("loadAchievementFacts: antigüedad inclusiva al día del estreno (D-21)", () => {
  const user: AchievementUserRow = {
    createdAt: new Date("2025-12-14T15:00:00Z"),
    dateOfBirth: null,
    timezone: BA,
  };
  const now = buildClassDateTime("2026-12-20", "12:00", BA);

  it("el aniversario cae el mismo día del estreno: ya estaba ganado", async () => {
    const { readers } = fakeReaders({ user, launch: "2026-12-14" });
    const facts = await loadAchievementFacts(db, ctx, 7, now, readers);
    expect(facts!.medals.tenure.step).toBe(12);
    expect(facts!.medals.tenure.isNew).toBe(false);
  });

  it("con el estreno el día anterior al aniversario el escalón es nuevo", async () => {
    const { readers } = fakeReaders({ user, launch: "2026-12-13" });
    const facts = await loadAchievementFacts(db, ctx, 7, now, readers);
    expect(facts!.medals.tenure.step).toBe(12);
    expect(facts!.medals.tenure.isNew).toBe(true);
  });
});

describe("loadAchievementFacts: no escribe nada", () => {
  it("el db que recibe no se toca (los lectores falsos no lo usan)", async () => {
    const touched = vi.fn();
    const spyDb = new Proxy(
      {},
      { get: () => touched },
    ) as unknown as MySql2Database<typeof schema>;
    const { readers } = fakeReaders();
    await loadAchievementFacts(spyDb, ctx, 7, NOW, readers);
    expect(touched).not.toHaveBeenCalled();
  });
});
