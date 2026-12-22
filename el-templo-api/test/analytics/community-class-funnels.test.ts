/**
 * Fase 231 (plan 05, tarea 2) — embudos de Aura y de la lista de la clase (B-5)
 * por HTTP.
 *
 * Contra MySQL real. Cada regla se prueba en su propia sede con UNA persona
 * (los conteos se leen a mano) y los totales, las pérdidas y las marcas en
 * sedes con varias. Lo esperado se escribe a mano a partir de la siembra, nunca
 * con el código que se prueba. Ninguna fecha ni id fijo: las quincenas salen de
 * `periodsFor`.
 */
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import type { FastifyInstance } from "fastify";
import { cleanAllTestData, createTestApp } from "../helpers";
import { ownerToken } from "../encuentros/_fixtures";
import { UNMEASURED } from "../../src/modules/analytics/community-unmeasured";
import type {
  CommunityNumbers,
  Quincena,
  Ratio,
  StepValue,
} from "../../src/modules/analytics/community-types";
import {
  assertPctHasBase,
  cleanupCommunity,
  dayInQuincena,
  expectHttpMatchesService,
  getNumbers,
  instant,
  periodsFor,
  seedBranch,
  seedClass,
  seedListOpen,
  seedLogin,
  seedPeerGift,
  seedPerson,
  seedVisit,
  type ComBranch,
  type ComPerson,
} from "./_community-fixtures";

const TZ = "America/Argentina/Buenos_Aires";
const MADRID = "Europe/Madrid";
const AR = "AR" as const;
const ES = "ES" as const;

type Source = "qr" | "manual" | "wellhub" | "wellhub_manual";

let app: FastifyInstance;
let token: string;
let cur: Quincena;
let prev: Quincena;
let receiver: ComPerson; // recibe los regalos de los casos

/** El día `offset` de la quincena actual (0 = lunes de inicio, 13 = domingo de cierre). */
const D = (offset: number, quincena: Quincena = cur): string =>
  dayInQuincena(quincena, offset);
/** Un instante de la hora de reloj del día, en Buenos Aires. */
const at = (day: string, hhmm = "10:00", tz: string = TZ): Date =>
  instant(day, hhmm, tz);

/** Una sede con sus dos horarios y una persona de ficha. */
interface Scene {
  branch: ComBranch;
  schedule: number;
  other: number;
  who: ComPerson;
}

async function scene(): Promise<Scene> {
  const branch = await seedBranch(app, { tz: TZ });
  const schedule = await seedClass(app, { branchId: branch.id });
  const other = await seedClass(app, {
    branchId: branch.id,
    startTime: "20:00",
  });
  const who = await seedPerson(app, { branchId: branch.id });
  return { branch, schedule, other, who };
}

async function visit(
  s: Scene,
  day: string,
  opts: { source?: Source; withSchedule?: boolean; who?: ComPerson } = {},
): Promise<number> {
  return seedVisit(app, {
    userId: (opts.who ?? s.who).id,
    branchId: s.branch.id,
    scheduleId: opts.withSchedule === false ? null : s.schedule,
    sessionDate: day,
    source: opts.source,
  });
}

async function login(
  s: Scene,
  when: Date,
  who: ComPerson = s.who,
): Promise<void> {
  await seedLogin(app, { userId: who.id, at: when });
}

/** Un regalo de alumno unido a la asistencia que lo habilitó. */
async function giftFrom(
  s: Scene,
  attendanceId: number,
  day: string,
  opts: { status?: "vigente" | "anulado"; who?: ComPerson } = {},
): Promise<void> {
  await seedPeerGift(app, {
    giverUserId: (opts.who ?? s.who).id,
    receiverUserId: receiver.id,
    branchId: s.branch.id,
    scheduleId: s.schedule,
    sessionDate: day,
    givenAt: at(day, "20:00"),
    giverAttendanceId: attendanceId,
    status: opts.status,
  });
}

async function listRow(
  s: Scene,
  opts: {
    schedule?: number;
    sessionDate: string;
    first: Date;
    who?: ComPerson;
  },
): Promise<void> {
  await seedListOpen(app, {
    userId: (opts.who ?? s.who).id,
    scheduleId: opts.schedule ?? s.schedule,
    sessionDate: opts.sessionDate,
    first: opts.first,
  });
}

async function extra(s: Scene): Promise<ComPerson> {
  return seedPerson(app, { branchId: s.branch.id });
}

// ---------------------------------------------------------------------------
// Lectura de la respuesta
// ---------------------------------------------------------------------------

type Body = CommunityNumbers;
type GiftStep = Body["giftFunnel"]["steps"][number];
const COLUMNS = ["all", "qr", "manual", "wellhub"] as const;

async function numbersOf(
  branch: ComBranch,
  extraQuery: { country?: string; quincena?: string } = {},
): Promise<Body> {
  const res = await getNumbers(app, token, {
    branchId: branch.id,
    ...extraQuery,
  });
  expect(res.status, res.raw).toBe(200);
  return res.body;
}

function giftStep(body: Body, key: GiftStep["key"]): GiftStep {
  const step = body.giftFunnel.steps.find((candidate) => candidate.key === key);
  expect(step, key).toBeDefined();
  return step as GiftStep;
}

/** Cuántas asistencias llegan a asistió, tiene la app, abrió la app y regaló (todas las columnas juntas). */
function giftCounts(
  body: Body,
  column: (typeof COLUMNS)[number] = "all",
): number[] {
  return (["attended", "has_app", "opened_app", "gave"] as const).map((key) => {
    const step = giftStep(body, key);
    expect(step.measured, key).toBe(true);
    return step[column]?.count ?? -1;
  });
}

function listCounts(body: Body, period: "current" | "previous"): number[] {
  return body.listFunnel.steps.map((step) => step[period].count);
}

function ratioEq(
  value: StepValue | Ratio | null | undefined,
  numerator: number,
  denominator: number,
  pct: number | null,
): void {
  const ratio =
    value !== null && value !== undefined && "count" in value
      ? value.ratio
      : value;
  expect(ratio).toEqual({ numerator, denominator, pct });
}

/** REQ-08: cada paso medido es un subconjunto del anterior y su denominador es ese paso. */
function expectChained(body: Body): number {
  let checked = 0;
  const previous: Record<string, number> = {};
  for (const step of body.giftFunnel.steps) {
    if (!step.measured) continue;
    for (const column of COLUMNS) {
      const value = step[column];
      if (previous[column] === undefined) {
        expect(value.ratio, `${step.key}.${column} es la base`).toBeNull();
      } else {
        expect(value.count, `${step.key}.${column}`).toBeLessThanOrEqual(
          previous[column],
        );
        expect(value.ratio?.denominator, `${step.key}.${column}`).toBe(
          previous[column],
        );
        checked += 1;
      }
      previous[column] = value.count;
    }
  }
  for (const period of ["current", "previous"] as const) {
    let before: number | null = null;
    for (const step of body.listFunnel.steps) {
      const value = step[period];
      if (before === null) {
        expect(value.ratio, `${step.key}.${period} es la base`).toBeNull();
      } else {
        expect(value.count, `${step.key}.${period}`).toBeLessThanOrEqual(
          before,
        );
        expect(value.ratio?.denominator, `${step.key}.${period}`).toBe(before);
        checked += 1;
      }
      before = value.count;
    }
  }
  return checked;
}

// ---------------------------------------------------------------------------
// Siembra
// ---------------------------------------------------------------------------

interface Case {
  title: string;
  /** [asistió, tiene la app, abrió la app, regaló / abrió la lista] */
  expected: number[];
  seed: (s: Scene) => Promise<void>;
}

const CLASS_DAY = 3;
const SUNDAY = 13;

const AURA_CASES: Case[] = [
  {
    title: "una asistencia sin ninguna apertura se corta al asistir",
    expected: [1, 0, 0, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
    },
  },
  {
    title:
      "D-21: abrió la app por última vez meses antes: tiene la app y se corta en abrió",
    expected: [1, 1, 0, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY - 100)));
    },
  },
  {
    title: "abrió la app el día de la clase: pasa y se corta al regalar",
    expected: [1, 1, 1, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY)));
    },
  },
  {
    title: "abrió la app al día siguiente de la clase: pasa",
    expected: [1, 1, 1, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY + 1)));
    },
  },
  {
    title:
      "abrió la app dos días después de la clase: tiene la app pero no abrió",
    expected: [1, 1, 0, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY + 2)));
    },
  },
  {
    title: "regaló desde esa asistencia: llega al último paso",
    expected: [1, 1, 1, 1],
    seed: async (s) => {
      const id = await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY)));
      await giftFrom(s, id, D(CLASS_DAY));
    },
  },
  {
    title:
      "dos asistencias de la misma persona con un regalo en una sola: el regalo cuenta una vez",
    expected: [2, 2, 2, 1],
    seed: async (s) => {
      const first = await visit(s, D(CLASS_DAY));
      await visit(s, D(CLASS_DAY + 1));
      await login(s, at(D(CLASS_DAY)));
      await login(s, at(D(CLASS_DAY + 1)));
      await giftFrom(s, first, D(CLASS_DAY));
    },
  },
  {
    title: "un regalo anulado no cuenta",
    expected: [1, 1, 1, 0],
    seed: async (s) => {
      const id = await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY)));
      await giftFrom(s, id, D(CLASS_DAY), { status: "anulado" });
    },
  },
  {
    title:
      "clase del último domingo con la app abierta solo el lunes siguiente: cuenta como abierta",
    expected: [1, 1, 1, 0],
    seed: async (s) => {
      await visit(s, D(SUNDAY));
      await login(s, at(D(SUNDAY + 1)));
    },
  },
  {
    title:
      "D-21: la abrió por primera vez dos días después del cierre: no tiene la app",
    expected: [1, 0, 0, 0],
    seed: async (s) => {
      await visit(s, D(SUNDAY));
      await login(s, at(D(SUNDAY + 2)));
    },
  },
  {
    title:
      "D-21: la abrió por primera vez el día siguiente al cierre: tiene la app aunque la clase fuera antes",
    expected: [1, 1, 0, 0],
    seed: async (s) => {
      await visit(s, D(5));
      await login(s, at(D(SUNDAY + 1)));
    },
  },
];

const LIST_CASES: (Case & { period?: "current" | "previous" })[] = [
  {
    title: "una asistencia sin ninguna apertura se corta al asistir",
    expected: [1, 0, 0, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
    },
  },
  {
    title:
      "D-21: abrió la app por última vez meses antes: tiene la app y se corta en abrió",
    expected: [1, 1, 0, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY - 100)));
    },
  },
  {
    title:
      "abrió la app el día anterior a la clase y su lista: llega al último paso",
    expected: [1, 1, 1, 1],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY - 1)));
      await listRow(s, {
        sessionDate: D(CLASS_DAY),
        first: at(D(CLASS_DAY - 1), "12:00"),
      });
    },
  },
  {
    title:
      "abrió la app el día siguiente a la clase: no pasa (aunque haya abierto la lista)",
    expected: [1, 1, 0, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY + 1)));
      await listRow(s, {
        sessionDate: D(CLASS_DAY),
        first: at(D(CLASS_DAY + 1), "12:00"),
      });
    },
  },
  {
    title: "la lista de otra clase no cuenta (otro horario u otro día)",
    expected: [1, 1, 1, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY)));
      await listRow(s, {
        schedule: s.other,
        sessionDate: D(CLASS_DAY),
        first: at(D(CLASS_DAY), "12:00"),
      });
      await listRow(s, {
        sessionDate: D(CLASS_DAY + 7),
        first: at(D(CLASS_DAY), "13:00"),
      });
    },
  },
  {
    title: "una asistencia sin horario no llega al último paso",
    expected: [1, 1, 1, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY), { withSchedule: false });
      await login(s, at(D(CLASS_DAY)));
      await listRow(s, {
        sessionDate: D(CLASS_DAY),
        first: at(D(CLASS_DAY), "12:00"),
      });
    },
  },
  {
    title: "la lista cuenta aunque se haya abierto días después de la clase",
    expected: [1, 1, 1, 1],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY));
      await login(s, at(D(CLASS_DAY)));
      await listRow(s, {
        sessionDate: D(CLASS_DAY),
        first: at(D(CLASS_DAY + 3), "12:00"),
      });
    },
  },
  {
    title:
      "D-21: la abrió por primera vez el día siguiente al cierre: tiene la app y no abrió",
    expected: [1, 1, 0, 0],
    seed: async (s) => {
      await visit(s, D(SUNDAY));
      await login(s, at(D(SUNDAY + 1)));
    },
  },
  {
    title:
      "D-21: la abrió por primera vez dos días después del cierre: no tiene la app",
    expected: [1, 0, 0, 0],
    seed: async (s) => {
      await visit(s, D(SUNDAY));
      await login(s, at(D(SUNDAY + 2)));
    },
  },
  {
    title:
      "clase del primer lunes con la app abierta el domingo anterior, que es de la otra quincena: cuenta",
    expected: [1, 1, 1, 1],
    seed: async (s) => {
      await visit(s, D(0));
      await login(s, at(D(-1)));
      await listRow(s, {
        sessionDate: D(0),
        first: at(D(2), "12:00"),
      });
    },
  },
  {
    title: "una apertura posterior no cambia el embudo de la quincena anterior",
    period: "previous",
    expected: [1, 0, 0, 0],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY, prev));
      await login(s, at(D(1)));
    },
  },
  {
    title:
      "quincena anterior: la app abierta el domingo anterior a su primer día (día de margen) cuenta",
    period: "previous",
    expected: [1, 1, 1, 1],
    seed: async (s) => {
      await visit(s, D(0, prev));
      await login(s, at(D(-1, prev)));
      await listRow(s, {
        sessionDate: D(0, prev),
        first: at(D(2, prev), "12:00"),
      });
    },
  },
  {
    title: "quincena anterior: abrió ese día y su lista",
    period: "previous",
    expected: [1, 1, 1, 1],
    seed: async (s) => {
      await visit(s, D(CLASS_DAY, prev));
      await login(s, at(D(CLASS_DAY, prev)));
      await listRow(s, {
        sessionDate: D(CLASS_DAY, prev),
        first: at(D(CLASS_DAY, prev), "12:00"),
      });
    },
  },
];

const auraScenes = new Map<string, Scene>();
const listScenes = new Map<string, Scene>();
let sources: Scene; // varias fuentes de asistencia
let worstGave: Scene; // la mayor pérdida está en el último paso
let nobodyLost: Scene; // nadie se pierde en ningún paso
let tie: Scene; // la misma pérdida en tres pasos
let wellhubOnly: Scene; // columnas donde nadie llega
let previousGaveScene: Scene; // regalar en la quincena anterior
let worstMiddle: Scene; // la mayor pérdida está en un paso del medio de la lista
let farBranch: ComBranch; // la sede donde asiste de visita
let homeBranch: ComBranch; // la sede de su ficha y de más asistencias
let esBranch: ComBranch;
let arOther: ComBranch;

beforeAll(async () => {
  app = await createTestApp();
  await cleanAllTestData(app);
  token = await ownerToken(app);
  ({ current: cur, previous: prev } = periodsFor(TZ));

  const seedFirst = await scene();
  receiver = await extra(seedFirst);

  for (const c of AURA_CASES) {
    const s = await scene();
    auraScenes.set(c.title, s);
    await c.seed(s);
  }
  for (const c of LIST_CASES) {
    const s = await scene();
    listScenes.set(c.title, s);
    await c.seed(s);
  }

  // --- REQ-09: las fuentes de la asistencia ---------------------------------
  sources = await scene();
  const qrGave = await visit(sources, D(CLASS_DAY), { source: "qr" });
  await login(sources, at(D(CLASS_DAY)));
  await giftFrom(sources, qrGave, D(CLASS_DAY));
  await visit(sources, D(CLASS_DAY), {
    source: "qr",
    who: await extra(sources),
  });
  const qrFar = await extra(sources);
  await visit(sources, D(CLASS_DAY), { source: "qr", who: qrFar });
  await login(sources, at(D(CLASS_DAY - 100)), qrFar);
  const manualGave = await extra(sources);
  const manualVisit = await visit(sources, D(CLASS_DAY), {
    source: "manual",
    who: manualGave,
  });
  await login(sources, at(D(CLASS_DAY)), manualGave);
  await giftFrom(sources, manualVisit, D(CLASS_DAY), { who: manualGave });
  await visit(sources, D(CLASS_DAY), {
    source: "manual",
    who: await extra(sources),
  });
  const wellhubOpened = await extra(sources);
  await visit(sources, D(CLASS_DAY), { source: "wellhub", who: wellhubOpened });
  await login(sources, at(D(CLASS_DAY)), wellhubOpened);
  const wellhubManualGave = await extra(sources);
  const wellhubManualVisit = await visit(sources, D(CLASS_DAY), {
    source: "wellhub_manual",
    who: wellhubManualGave,
  });
  await login(sources, at(D(CLASS_DAY)), wellhubManualGave);
  await giftFrom(sources, wellhubManualVisit, D(CLASS_DAY), {
    who: wellhubManualGave,
  });
  await visit(sources, D(CLASS_DAY), {
    source: "wellhub",
    who: await extra(sources),
  });

  // --- la mayor pérdida está en el último paso de Aura --------------------------
  worstGave = await scene();
  const wgGift = await visit(worstGave, D(CLASS_DAY));
  await login(worstGave, at(D(CLASS_DAY)));
  await giftFrom(worstGave, wgGift, D(CLASS_DAY));
  for (let i = 0; i < 2; i += 1) {
    const who = await extra(worstGave);
    await visit(worstGave, D(CLASS_DAY), { who });
    await login(worstGave, at(D(CLASS_DAY)), who);
  }

  // --- nadie se pierde: pasa todos los pasos de los dos embudos -------------------
  nobodyLost = await scene();
  const nlVisit = await visit(nobodyLost, D(CLASS_DAY));
  await login(nobodyLost, at(D(CLASS_DAY)));
  await giftFrom(nobodyLost, nlVisit, D(CLASS_DAY));
  await listRow(nobodyLost, {
    sessionDate: D(CLASS_DAY),
    first: at(D(CLASS_DAY), "12:00"),
  });

  // --- empate: se pierde 1 en tres pasos, marca el primero ------------------------
  tie = await scene();
  await visit(tie, D(CLASS_DAY)); // no tiene la app
  const tieFar = await extra(tie); // tiene la app, no la abrió
  await visit(tie, D(CLASS_DAY), { who: tieFar });
  await login(tie, at(D(CLASS_DAY - 100)), tieFar);
  const tieOpened = await extra(tie); // abrió, no regaló ni abrió la lista
  await visit(tie, D(CLASS_DAY), { who: tieOpened });
  await login(tie, at(D(CLASS_DAY)), tieOpened);
  const tieAll = await extra(tie); // llega al final de los dos embudos
  const tieVisit = await visit(tie, D(CLASS_DAY), { who: tieAll });
  await login(tie, at(D(CLASS_DAY)), tieAll);
  await giftFrom(tie, tieVisit, D(CLASS_DAY), { who: tieAll });
  await listRow(tie, {
    sessionDate: D(CLASS_DAY),
    first: at(D(CLASS_DAY), "12:00"),
    who: tieAll,
  });

  // --- una sola visita de Wellhub sin app: columnas donde nadie llega --------------
  wellhubOnly = await scene();
  await visit(wellhubOnly, D(CLASS_DAY), { source: "wellhub" });

  // --- regalar en la quincena anterior ---------------------------------------------
  previousGaveScene = await scene();
  const pgGave = await visit(previousGaveScene, D(2, prev));
  await login(previousGaveScene, at(D(2, prev)));
  await giftFrom(previousGaveScene, pgGave, D(2, prev));
  for (let i = 0; i < 2; i += 1) {
    const who = await extra(previousGaveScene);
    await visit(previousGaveScene, D(2, prev), { who });
    await login(previousGaveScene, at(D(2, prev)), who);
  }
  // Tenía la app recién en la quincena que se mira: antes no cuenta.
  const pgLater = await extra(previousGaveScene);
  await visit(previousGaveScene, D(4, prev), { who: pgLater });
  await login(previousGaveScene, at(D(2)), pgLater);

  // --- la mayor pérdida está en un paso del medio de la lista ------------------------
  worstMiddle = await scene();
  await visit(worstMiddle, D(CLASS_DAY)); // no tiene la app
  for (let i = 0; i < 2; i += 1) {
    const who = await extra(worstMiddle); // tiene la app, no abrió
    await visit(worstMiddle, D(CLASS_DAY), { who });
    await login(worstMiddle, at(D(CLASS_DAY - 100)), who);
  }
  const wmOpened = await extra(worstMiddle); // abrió, no abrió la lista
  await visit(worstMiddle, D(CLASS_DAY), { who: wmOpened });
  await login(worstMiddle, at(D(CLASS_DAY)), wmOpened);
  const wmList = await extra(worstMiddle); // abrió la lista
  await visit(worstMiddle, D(CLASS_DAY), { who: wmList });
  await login(worstMiddle, at(D(CLASS_DAY)), wmList);
  await listRow(worstMiddle, {
    sessionDate: D(CLASS_DAY),
    first: at(D(CLASS_DAY), "12:00"),
    who: wmList,
  });

  // --- D-15: la sede de la asistencia, no la de la persona ----------------------------
  homeBranch = await seedBranch(app, { tz: TZ });
  farBranch = await seedBranch(app, { tz: TZ });
  esBranch = await seedBranch(app, { tz: MADRID, country: ES });
  arOther = await seedBranch(app, { tz: TZ });
  const guest = await seedPerson(app, { branchId: homeBranch.id });
  const local = await seedPerson(app, { branchId: farBranch.id });
  // Tres clases en su sede de casa y una de visita en la otra; abrió la app mucho antes.
  for (const offset of [1, 2, 3]) {
    await seedVisit(app, {
      userId: guest.id,
      branchId: homeBranch.id,
      sessionDate: D(offset),
    });
  }
  await seedVisit(app, {
    userId: guest.id,
    branchId: farBranch.id,
    sessionDate: D(4),
  });
  await seedLogin(app, { userId: guest.id, at: at(D(-10)) });
  await seedLogin(app, { userId: guest.id, at: at(D(4)) });
  // Dos clases en su propia sede y sin la app.
  for (const offset of [1, 2]) {
    await seedVisit(app, {
      userId: local.id,
      branchId: farBranch.id,
      sessionDate: D(offset),
    });
  }
  // Un país y una sede de otro país: Y asiste en Barcelona, Z de visita en Barcelona y en su sede.
  const barcelonaLocal = await seedPerson(app, { branchId: esBranch.id });
  const barcelonaGuest = await seedPerson(app, { branchId: arOther.id });
  await seedVisit(app, {
    userId: barcelonaLocal.id,
    branchId: esBranch.id,
    sessionDate: D(3),
  });
  await seedLogin(app, { userId: barcelonaLocal.id, at: at(D(-100)) });
  await seedLogin(app, {
    userId: barcelonaLocal.id,
    at: at(D(3), "12:00", MADRID),
  });
  await seedVisit(app, {
    userId: barcelonaGuest.id,
    branchId: esBranch.id,
    sessionDate: D(3),
  });
  await seedVisit(app, {
    userId: barcelonaGuest.id,
    branchId: arOther.id,
    sessionDate: D(3),
  });
  await seedLogin(app, { userId: barcelonaGuest.id, at: at(D(-100)) });
});

afterAll(async () => {
  await cleanAllTestData(app);
  await cleanupCommunity(app);
  await app.close();
});

// ---------------------------------------------------------------------------
// Aura
// ---------------------------------------------------------------------------

describe("GET /community/numbers: embudo de Aura (B-5)", () => {
  for (const c of AURA_CASES) {
    it(`REQ-08 Aura: ${c.title}`, async () => {
      const body = await numbersOf((auraScenes.get(c.title) as Scene).branch);
      expect(giftCounts(body)).toEqual(c.expected);
    });
  }

  it("REQ-08: cada paso se cuenta sobre el paso medido anterior, con x de y", async () => {
    // Ocho asistencias de tres fuentes: ver la siembra. all = [8, 5, 4, 3].
    const body = await numbersOf(sources.branch);
    expect(giftCounts(body)).toEqual([8, 5, 4, 3]);
    const all = (key: GiftStep["key"]): StepValue | null =>
      giftStep(body, key).all;
    ratioEq(all("has_app"), 5, 8, 63);
    ratioEq(all("opened_app"), 4, 5, 80);
    // El último paso se divide por "abrió la app": la hoja de regalar no se mide.
    ratioEq(all("gave"), 3, 4, 75);
    expect(all("attended")?.ratio).toBeNull();
  });

  it("REQ-09: QR, a mano y Wellhub suman todas y wellhub_manual va con Wellhub", async () => {
    const body = await numbersOf(sources.branch);
    expect(giftCounts(body, "qr")).toEqual([3, 2, 1, 1]);
    expect(giftCounts(body, "manual")).toEqual([2, 1, 1, 1]);
    expect(giftCounts(body, "wellhub")).toEqual([3, 2, 2, 1]);
    for (const key of ["attended", "has_app", "opened_app", "gave"] as const) {
      const step = giftStep(body, key);
      expect(
        (step.qr?.count ?? 0) +
          (step.manual?.count ?? 0) +
          (step.wellhub?.count ?? 0),
        key,
      ).toBe(step.all?.count);
    }
    ratioEq(giftStep(body, "has_app").qr, 2, 3, 67);
    ratioEq(giftStep(body, "gave").manual, 1, 1, 100);
    ratioEq(giftStep(body, "has_app").wellhub, 2, 3, 67);
    ratioEq(giftStep(body, "gave").wellhub, 1, 2, 50);
  });

  it("REQ-09: una columna donde nadie llega da 0 con pct null", async () => {
    const body = await numbersOf(wellhubOnly.branch);
    expect(giftCounts(body, "qr")).toEqual([0, 0, 0, 0]);
    expect(giftCounts(body, "manual")).toEqual([0, 0, 0, 0]);
    expect(giftCounts(body, "wellhub")).toEqual([1, 0, 0, 0]);
    ratioEq(giftStep(body, "has_app").qr, 0, 0, null);
    ratioEq(giftStep(body, "gave").manual, 0, 0, null);
    // Quien asiste sin app llega a 0 de 1 (0 %, no sin dato) y de ahí en adelante nadie.
    ratioEq(giftStep(body, "has_app").wellhub, 0, 1, 0);
    ratioEq(giftStep(body, "opened_app").wellhub, 0, 0, null);
  });

  it("REQ-07: la hoja de regalar dice sin medir, con su razón, y el último paso se calcula sobre abrió la app", async () => {
    const body = await numbersOf(sources.branch);
    expect(giftStep(body, "gift_sheet")).toMatchObject({
      measured: false,
      reason: UNMEASURED["gift.sheet"].reason,
      since: UNMEASURED["gift.sheet"].since,
      lost: null,
      worst: false,
      all: null,
      qr: null,
      manual: null,
      wellhub: null,
    });
    expect(giftStep(body, "gift_sheet").reason?.length).toBeGreaterThan(0);
    expect(giftStep(body, "gave").all?.ratio?.denominator).toBe(
      giftStep(body, "opened_app").all?.count,
    );
    expect(giftStep(body, "gave")).toMatchObject({
      measured: true,
      reason: null,
      since: null,
    });
  });

  it("`lost` es la resta contra el paso medido anterior y `worst` marca el de mayor pérdida", async () => {
    // [8, 5, 4, 3]: pierde 3 al abrir, 1 al abrir la app, 1 al regalar.
    const body = await numbersOf(sources.branch);
    expect(body.giftFunnel.steps.map((step) => step.lost)).toEqual([
      null,
      3,
      1,
      null,
      1,
    ]);
    expect(body.giftFunnel.steps.map((step) => step.worst)).toEqual([
      false,
      true,
      false,
      false,
      false,
    ]);
    // [3, 3, 3, 1]: pierde 2 solo al regalar, y ese es el peor aunque el paso de la hoja no se mida.
    const last = await numbersOf(worstGave.branch);
    expect(last.giftFunnel.steps.map((step) => step.lost)).toEqual([
      null,
      0,
      0,
      null,
      2,
    ]);
    expect(
      last.giftFunnel.steps.filter((step) => step.worst).map((s) => s.key),
    ).toEqual(["gave"]);
  });

  it("`worst` marca uno solo: el primero si empatan, y ninguno si nadie se pierde", async () => {
    // [4, 3, 2, 1]: pierde 1 en tres pasos.
    const tied = await numbersOf(tie.branch);
    expect(giftCounts(tied)).toEqual([4, 3, 2, 1]);
    expect(
      tied.giftFunnel.steps.filter((step) => step.worst).map((s) => s.key),
    ).toEqual(["has_app"]);
    // [1, 1, 1, 1]: no se pierde nadie.
    const none = await numbersOf(nobodyLost.branch);
    expect(giftCounts(none)).toEqual([1, 1, 1, 1]);
    expect(none.giftFunnel.steps.every((step) => !step.worst)).toBe(true);
  });

  it("la quincena anterior: regalaron en x de y de las asistencias que llegaron a la app", async () => {
    // Tres asistencias abrieron la app el día de la clase y una regaló; la cuarta
    // abrió la app recién en la quincena de ahora y no cuenta como "tiene la app".
    const body = await numbersOf(previousGaveScene.branch);
    expect(body.giftFunnel.previousGave).toEqual({
      numerator: 1,
      denominator: 3,
      pct: 33,
    });
  });
});

// ---------------------------------------------------------------------------
// Lista de la clase
// ---------------------------------------------------------------------------

describe("GET /community/numbers: embudo de la lista de la clase (B-5)", () => {
  for (const c of LIST_CASES) {
    it(`REQ-08 lista: ${c.title}`, async () => {
      const body = await numbersOf((listScenes.get(c.title) as Scene).branch);
      expect(listCounts(body, c.period ?? "current")).toEqual(c.expected);
    });
  }

  it("REQ-08: cada paso se cuenta sobre el paso anterior, con x de y, y la pérdida marca el peor", async () => {
    // [5, 4, 2, 1]: pierde 1, 2 y 1: el peor es abrir la app.
    const body = await numbersOf(worstMiddle.branch);
    expect(listCounts(body, "current")).toEqual([5, 4, 2, 1]);
    const steps = body.listFunnel.steps;
    expect(steps.map((step) => step.lost)).toEqual([null, 1, 2, 1]);
    expect(steps.map((step) => step.worst)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(steps[0].current.ratio).toBeNull();
    ratioEq(steps[1].current, 4, 5, 80);
    ratioEq(steps[2].current, 2, 4, 50);
    ratioEq(steps[3].current, 1, 2, 50);
    // La quincena anterior no tiene asistencias en esta sede: todo en cero, sin porcentaje.
    expect(listCounts(body, "previous")).toEqual([0, 0, 0, 0]);
    ratioEq(steps[1].previous, 0, 0, null);
  });

  it("`worst` marca el primero si empatan y ninguno si nadie se pierde", async () => {
    const tied = await numbersOf(tie.branch);
    expect(listCounts(tied, "current")).toEqual([4, 3, 2, 1]);
    expect(
      tied.listFunnel.steps.filter((step) => step.worst).map((s) => s.key),
    ).toEqual(["has_app"]);
    const none = await numbersOf(nobodyLost.branch);
    expect(listCounts(none, "current")).toEqual([1, 1, 1, 1]);
    expect(none.listFunnel.steps.every((step) => step.worst === false)).toBe(
      true,
    );
  });
});

// ---------------------------------------------------------------------------
// Alcance
// ---------------------------------------------------------------------------

describe("embudos por asistencia: el alcance es el de la asistencia (D-15)", () => {
  it("D-15: asistió en la sede A con la ficha en B: con A elegida, cuenta", async () => {
    // `guest` tiene su ficha en la sede de casa y 3 de sus 4 asistencias allá,
    // así que su sede de la quincena es la de casa. Su asistencia de visita en
    // la otra sede cuenta ahí, y su ficha (tiene la app) se busca en el mapa
    // completo, no en el recortado por la sede elegida.
    // Sede de visita: la de `guest` (abrió la app el día de la clase) y las dos de `local` (sin app).
    const far = await numbersOf(farBranch);
    expect(giftCounts(far)).toEqual([3, 1, 1, 0]);
    expect(listCounts(far, "current")).toEqual([3, 1, 1, 0]);
    // Sede de casa: tres asistencias de `guest`, que abrió la app solo el día de la
    // tercera clase (la del día 3 cuenta porque el día siguiente es el 4).
    const home = await numbersOf(homeBranch);
    expect(giftCounts(home)).toEqual([3, 3, 1, 0]);
  });

  it("el país: una asistencia en una sede de otro país no cuenta, aunque la ficha sea de este", async () => {
    // España: la asistencia de quien vive en Barcelona y la de visita de quien vive en el otro país.
    const spain = await getNumbers(app, token, {
      country: ES,
      quincena: cur.start,
    });
    expect(spain.status, spain.raw).toBe(200);
    expect(giftCounts(spain.body)).toEqual([2, 2, 1, 0]);
    // La sede de la otra: solo la asistencia de quien vive allá.
    const other = await numbersOf(arOther);
    expect(giftCounts(other)).toEqual([1, 1, 0, 0]);
  });
});

// ---------------------------------------------------------------------------
// Forma de la respuesta
// ---------------------------------------------------------------------------

describe("embudos de Comunidad: forma de la respuesta", () => {
  it("REQ-08: en todos los embudos cada paso es un subconjunto del anterior y su denominador es ese paso", async () => {
    let checked = 0;
    for (const branch of [
      sources.branch,
      tie.branch,
      worstMiddle.branch,
      wellhubOnly.branch,
      previousGaveScene.branch,
      farBranch,
    ]) {
      checked += expectChained(await numbersOf(branch));
    }
    const everything = await getNumbers(app, token, { country: AR });
    expect(everything.status, everything.raw).toBe(200);
    checked += expectChained(everything.body);
    // 3 pasos encadenados por 4 columnas en Aura, más 3 por 2 en la lista, siete veces.
    expect(checked).toBe(7 * (3 * 4 + 3 * 2));
  });

  it("REQ-13: todo porcentaje viene con su base, y la respuesta HTTP coincide con la del servicio", async () => {
    const body = await expectHttpMatchesService(
      app,
      token,
      { branchId: sources.branch.id, country: AR },
      ["giftFunnel.steps", "listFunnel.steps", "giftFunnel.previousGave"],
    );
    expect(assertPctHasBase(body.giftFunnel)).toBeGreaterThan(0);
    expect(assertPctHasBase(body.listFunnel)).toBeGreaterThan(0);
    // Con todo lo sembrado, también.
    await expectHttpMatchesService(app, token, { country: AR }, [
      "giftFunnel.steps",
      "listFunnel.steps",
    ]);
  });
});
