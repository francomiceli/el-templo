/**
 * Fase 231 (plan 07, tarea 2) — datos de prueba de la verificación independiente.
 *
 * Una siembra variada y repetible: unas 200 personas en tres sedes de Argentina
 * (más una vacía) y una de España, con un generador pseudoaleatorio de semilla
 * fija. Alcanza para que las cuatro consultas de `src/db/scripts/community_verification`
 * y el servicio se comparen sobre algo que no está vacío.
 *
 * Dos partes:
 *  - `planDataset(seed)`: pura. Decide quién hace qué, con días RELATIVOS al lunes
 *    en que arranca la quincena actual (0 = ese lunes, -14 = el de la anterior) y
 *    sedes con nombre simbólico (A, B, C, M). Mismo `seed`, mismo plan.
 *  - `seedDataset(app, seed)`: lo escribe en la base, en lote, con `tenantValues`.
 *
 * Ninguna fecha ni id fijo: la quincena sale de `periodsFor`, los ids de lo que se
 * inserta. La semilla es una constante con nombre.
 *
 * Los casos puntuales por borde (zona y reloj, PD-05, PD-08, D-21, staff, cuentas
 * borradas y un segundo gimnasio con filas que nombran a alumnos de El Templo) se
 * agregan al final del plan, con sus etiquetas en `labels`.
 */
import type { FastifyInstance } from "fastify";
import * as schema from "../../src/db/schema";
import { tenantValues } from "../../src/modules/shared/tenant";
import { addDays } from "../../src/modules/shared/date-utils";
import type { Quincena } from "../../src/modules/analytics/community-types";
import {
  seedSecondTenant,
  TENANT_DOS,
  type SegundoGimnasio,
} from "../fixtures/second-tenant";
import {
  COM_CTX,
  instant,
  periodsFor,
  seedBranch,
  seedClass,
  seedPeople,
  type ComBranch,
} from "./_community-fixtures";

/** Semilla del generador. Cambiarla cambia los datos, no el funcionamiento. */
export const VERIFICATION_SEED = 231007;

export const TZ_AR = "America/Argentina/Buenos_Aires";
export const TZ_ES = "Europe/Madrid";

export type BranchKey = "A" | "B" | "C" | "M";
export type PlanGroup = "gives" | "watches" | "app_only" | "no_app";
type Source = "qr" | "manual" | "wellhub" | "wellhub_manual";

const GROUP_ORDER: PlanGroup[] = ["gives", "watches", "app_only", "no_app"];
const AR_KEYS: BranchKey[] = ["A", "B", "C"];
const SCHEDULES_PER_BRANCH = 2;
const MATRIX_PEOPLE_PER_CELL = 2;
const RANDOM_PEOPLE = 118;

/** Lo que el plan 08 tiene que sembrar encima de esta base (no hay nada de esto todavía). */
export const PLAN_08_GAPS: readonly string[] = [
  "rasgos: foto aprobada, tokens de avisos, 3 compañeros habituales, mismo horario (D-24), plan vigente y antigüedad",
  "cortes: cada fila de sede, antigüedad, plan y plataforma con al menos 30 personas de cada lado, y un corte con una franja vacía",
  "embudo de Aura: giver_attendance_id apuntando a asistencias reales, por QR, a mano y Wellhub",
  "embudo de la lista: filas de lista con el horario y el día de una asistencia",
  "compartir: piezas de los cinco tipos con sus pasos",
  "encuentros: grupos con aviso, lectura, inscripciones en asiste y baja, y uno con más de 90 días",
];

// ---------------------------------------------------------------------------
// Generador
// ---------------------------------------------------------------------------

/** mulberry32: 32 bits de estado, alcanza y es determinista. */
function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Plan
// ---------------------------------------------------------------------------

/** Un momento: día relativo al lunes de la quincena actual y hora de reloj local. */
export interface Stamp {
  day: number;
  time: string;
}

export interface PersonPlan {
  label: string;
  /** Sede de la ficha: manda la zona en que se cuentan sus días. */
  branch: BranchKey;
  role: "member" | "coach" | "recepcion";
  deleted: boolean;
  bonified: boolean;
  status: "activo" | "prueba" | "inactivo";
  consent: "acepto" | "no_acepto" | null;
  /** Solo para elegir a quién le llegan los regalos; no es lo que dice la base. */
  plannedCur: PlanGroup | null;
}

export interface VisitPlan {
  person: number;
  branch: BranchKey;
  slot: number;
  day: number;
  source: Source;
}

export interface GiftPlan {
  giver: number;
  receiver: number;
  kind: "alumno" | "profe";
  branch: BranchKey;
  slot: number;
  sessionDay: number;
  given: Stamp;
  status: "vigente" | "anulado";
}

export interface LoginPlan {
  person: number;
  at: Stamp;
  platform: "android" | "ios" | "web" | null;
}

export interface ListPlan {
  person: number;
  branch: BranchKey;
  slot: number;
  sessionDay: number;
  first: Stamp;
  last: Stamp;
}

/** Filas del segundo gimnasio. `person` es de El Templo cuando `crossTenant` es verdadero. */
export interface ForeignPlan {
  kind: "attendance" | "gift" | "login" | "list";
  person: number | null;
  day: number;
}

export interface DatasetPlan {
  persons: PersonPlan[];
  visits: VisitPlan[];
  gifts: GiftPlan[];
  logins: LoginPlan[];
  lists: ListPlan[];
  foreign: ForeignPlan[];
  /** Cantidad de personas de gimnasio 2 que se siembran con sus propias filas. */
  foreignPeople: number;
  /** Etiquetas de los casos puntuales: etiqueta -> índice de persona. */
  labels: Record<string, number>;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function planDataset(seed: number = VERIFICATION_SEED): DatasetPlan {
  const rnd = makeRng(seed);
  const int = (min: number, max: number): number =>
    min + Math.floor(rnd() * (max - min + 1));
  const chance = (p: number): boolean => rnd() < p;
  const time = (from = 7, to = 22): string =>
    `${pad(int(from, to))}:${pad(int(0, 59))}`;
  const sample = <T>(items: readonly T[]): T => items[int(0, items.length - 1)];
  const weighted = <T>(entries: readonly [T, number][]): T => {
    const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
    let roll = rnd() * total;
    for (const [value, weight] of entries) {
      roll -= weight;
      if (roll < 0) return value;
    }
    return entries[entries.length - 1][0];
  };
  const distinctDays = (count: number): number[] => {
    const pool = Array.from({ length: 14 }, (_, i) => i);
    for (let i = pool.length - 1; i > 0; i -= 1) {
      const j = int(0, i);
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool.slice(0, count);
  };

  const plan: DatasetPlan = {
    persons: [],
    visits: [],
    gifts: [],
    logins: [],
    lists: [],
    foreign: [],
    foreignPeople: 0,
    labels: {},
  };

  const addPerson = (
    label: string,
    branch: BranchKey,
    extra: Partial<PersonPlan> = {},
  ): number => {
    plan.persons.push({
      label,
      branch,
      role: "member",
      deleted: false,
      bonified: false,
      status: "activo",
      consent: null,
      plannedCur: null,
      ...extra,
    });
    return plan.persons.length - 1;
  };
  const named = (
    label: string,
    branch: BranchKey,
    extra?: Partial<PersonPlan>,
  ) => {
    const index = addPerson(label, branch, extra);
    plan.labels[label] = index;
    return index;
  };

  const visit = (
    person: number,
    branch: BranchKey,
    day: number,
    source: Source = "qr",
    slot = 0,
  ): void => {
    plan.visits.push({ person, branch, slot, day, source });
  };

  const listKeys = new Set<string>();
  const sources: [Source, number][] = [
    ["qr", 60],
    ["manual", 20],
    ["wellhub", 12],
    ["wellhub_manual", 8],
  ];

  /**
   * Deja a la persona en el grupo `group` de la quincena que arranca en `offset`
   * (0 la actual, -14 la anterior): asistencias y la evidencia del grupo.
   */
  const presence = (
    person: number,
    offset: number,
    group: PlanGroup,
    branch: BranchKey,
    attendances: number,
    noise: boolean,
  ): void => {
    const days = distinctDays(attendances).map((d) => offset + d);
    for (const day of days) {
      visit(
        person,
        branch,
        day,
        weighted(sources),
        int(0, SCHEDULES_PER_BRANCH - 1),
      );
    }
    if (group === "gives") {
      const count = int(1, 3);
      for (let i = 0; i < count; i += 1) {
        const sessionDay = days[i % days.length];
        plan.gifts.push({
          giver: person,
          receiver: -1,
          kind: "alumno",
          branch,
          slot: 0,
          sessionDay,
          given: { day: sessionDay + (chance(0.25) ? 1 : 0), time: time() },
          status: "vigente",
        });
      }
      if (noise && chance(0.15)) {
        // un regalo anulado más: no cuenta
        const sessionDay = days[0];
        plan.gifts.push({
          giver: person,
          receiver: -1,
          kind: "alumno",
          branch,
          slot: 0,
          sessionDay,
          given: { day: sessionDay, time: time() },
          status: "anulado",
        });
      }
    } else if (group === "watches") {
      const count = int(1, 3);
      for (let i = 0; i < count; i += 1) {
        // una fila por persona, horario y día de clase (índice único de la tabla)
        const slot = int(0, SCHEDULES_PER_BRANCH - 1);
        let sessionDay = offset + int(-2, 15);
        while (listKeys.has(`${person}|${branch}|${slot}|${sessionDay}`)) {
          sessionDay += 1;
        }
        listKeys.add(`${person}|${branch}|${slot}|${sessionDay}`);
        let first = offset + int(0, 13);
        let last = first + (chance(0.4) ? int(1, 3) : 0);
        if (chance(0.1)) {
          // la abrió el domingo anterior y la volvió a abrir adentro
          first = offset - 1;
          last = offset + int(0, 2);
        } else if (chance(0.1)) {
          // la abrió adentro y la volvió a abrir pasada la quincena
          first = offset + int(11, 13);
          last = offset + int(14, 16);
        }
        plan.lists.push({
          person,
          branch,
          slot,
          sessionDay,
          first: { day: first, time: time() },
          last: { day: last, time: time() },
        });
      }
      if (noise && chance(0.15)) {
        // un regalo anulado: no la hace "Da"
        plan.gifts.push({
          giver: person,
          receiver: -1,
          kind: "alumno",
          branch,
          slot: 0,
          sessionDay: days[0],
          given: { day: days[0], time: time() },
          status: "anulado",
        });
      }
    } else if (group === "app_only") {
      const count = int(1, 4);
      for (let i = 0; i < count; i += 1) {
        plan.logins.push({
          person,
          at: { day: offset + int(0, 13), time: time() },
          platform: weighted<"android" | "ios" | "web" | null>([
            ["android", 5],
            ["ios", 3],
            ["web", 1],
            [null, 1],
          ]),
        });
      }
    } else if (noise) {
      // sin app en la quincena: un ingreso viejo, de otro mes, no cuenta
      if (chance(0.3)) {
        plan.logins.push({
          person,
          at: { day: offset - int(30, 90), time: time() },
          platform: "android",
        });
      }
    }
  };

  const branchFor = (ficha: BranchKey): BranchKey => {
    if (ficha === "M") return "M";
    return chance(0.8) ? ficha : sample(AR_KEYS);
  };
  const attendancesFor = (group: PlanGroup): number =>
    group === "watches" || group === "app_only"
      ? weighted([
          [int(1, 2), 3],
          [int(3, 4), 3],
          [int(5, 8), 3],
        ])
      : weighted([
          [int(1, 2), 3],
          [int(3, 6), 4],
          [int(7, 9), 2],
        ]);

  // --- la matriz: las 16 celdas del movimiento, dos personas en cada una -----
  for (const from of GROUP_ORDER) {
    for (const to of GROUP_ORDER) {
      for (let n = 0; n < MATRIX_PEOPLE_PER_CELL; n += 1) {
        const ficha: BranchKey = n % 2 === 0 ? "A" : "B";
        const person = addPerson(`matriz ${from}->${to} #${n}`, ficha, {
          plannedCur: to,
          consent:
            to === "app_only"
              ? sample(["acepto", "no_acepto", null] as const)
              : null,
        });
        presence(person, -14, from, ficha, attendancesFor(from), false);
        presence(person, 0, to, ficha, attendancesFor(to), false);
      }
    }
  }

  // --- el resto, al azar -------------------------------------------------------
  const groupWeights: [PlanGroup, number][] = [
    ["gives", 32],
    ["watches", 36],
    ["app_only", 20],
    ["no_app", 12],
  ];
  for (let n = 0; n < RANDOM_PEOPLE; n += 1) {
    const ficha = weighted<BranchKey>([
      ["A", 38],
      ["B", 28],
      ["C", 22],
      ["M", 12],
    ]);
    const inPrev = chance(0.85);
    const inCur = chance(0.85) || !inPrev;
    const groupPrev = weighted(groupWeights);
    const groupCur = weighted(groupWeights);
    const person = addPerson(`azar ${n}`, ficha, {
      plannedCur: inCur ? groupCur : null,
      status: weighted<"activo" | "prueba" | "inactivo">([
        ["activo", 80],
        ["prueba", 12],
        ["inactivo", 8],
      ]),
      bonified: chance(0.05),
      consent: sample(["acepto", "no_acepto", null, null] as const),
    });
    if (inPrev) {
      presence(
        person,
        -14,
        groupPrev,
        branchFor(ficha),
        attendancesFor(groupPrev),
        true,
      );
    }
    if (inCur) {
      presence(
        person,
        0,
        groupCur,
        branchFor(ficha),
        attendancesFor(groupCur),
        true,
      );
    }
  }

  // --- empates de sede de la quincena (PD-05) ------------------------------------
  const tieA = named("empate: más en B", "A");
  for (const day of [0, 2]) visit(tieA, "A", day);
  for (const day of [3, 5]) visit(tieA, "B", day);
  plan.lists.push(listOpen(tieA, "A", 0, 1));
  plan.lists.push(listOpen(tieA, "A", -14 + 1, -14 + 3));
  for (const day of [-14, -12]) visit(tieA, "A", day);
  for (const day of [-11, -9]) visit(tieA, "B", day);

  const tieB = named("empate: misma fecha, menor id", "B");
  for (const day of [1, 4]) {
    visit(tieB, "A", day);
    visit(tieB, "B", day);
  }
  plan.lists.push(listOpen(tieB, "B", 2, 3));

  const tieC = named("tres en B y dos en A", "A");
  for (const day of [0, 1, 2]) visit(tieC, "B", day);
  for (const day of [5, 6]) visit(tieC, "A", day);
  plan.logins.push({
    person: tieC,
    at: { day: 3, time: "10:00" },
    platform: "ios",
  });

  // --- bordes de zona y reloj (D-09, D-20) -----------------------------------------
  // Un ingreso o una apertura de lista a las 23:30 del domingo y a las 00:30 del
  // lunes, en cada zona, en los dos límites entre quincenas.
  const edges: { name: string; day: number; time: string }[] = [
    { name: "domingo anterior 23:30", day: -1, time: "23:30" },
    { name: "lunes 00:30", day: 0, time: "00:30" },
    { name: "domingo de cierre 23:30", day: 13, time: "23:30" },
    { name: "lunes siguiente 00:30", day: 14, time: "00:30" },
  ];
  for (const zone of ["A", "M"] as const) {
    for (const edge of edges) {
      for (const how of ["lista", "ingreso"] as const) {
        const person = named(`borde ${zone} ${edge.name} ${how}`, zone);
        visit(person, zone, 0);
        visit(person, zone, -14);
        if (how === "lista") {
          plan.lists.push({
            person,
            branch: zone,
            slot: 0,
            sessionDay: edge.day,
            first: { day: edge.day, time: edge.time },
            last: { day: edge.day, time: edge.time },
          });
        } else {
          plan.logins.push({
            person,
            at: { day: edge.day, time: edge.time },
            platform: "android",
          });
        }
      }
    }
  }

  // --- regalo dado el primer lunes por la clase del domingo anterior (PD-08) -------
  for (const zone of ["A", "M"] as const) {
    for (const [name, monday] of [
      ["de la actual", 0],
      ["de la anterior", -14],
    ] as const) {
      const person = named(`regalo del lunes ${name} ${zone}`, zone);
      visit(person, zone, 0);
      visit(person, zone, -14);
      plan.gifts.push({
        giver: person,
        receiver: -1,
        kind: "alumno",
        branch: zone,
        slot: 0,
        sessionDay: monday - 1,
        given: { day: monday, time: "10:00" },
        status: "vigente",
      });
    }
  }

  // --- D-21: cuándo abrieron la app por primera vez --------------------------------
  for (const [label, day] of [
    ["solo meses antes", -100],
    ["el día siguiente al cierre", 14],
    ["dos días después del cierre", 15],
  ] as const) {
    const person = named(`app ${label}`, "A");
    visit(person, "A", 1);
    visit(person, "A", -13);
    plan.logins.push({
      person,
      at: { day, time: "10:00" },
      platform: "ios",
    });
  }

  // --- quienes no entran: staff, cuentas borradas -----------------------------------
  const coach = named("profe", "A", { role: "coach" });
  const coachTwo = named("profe dos", "B", { role: "coach" });
  const reception = named("recepción", "A", { role: "recepcion" });
  for (const staff of [coach, coachTwo, reception]) {
    visit(staff, "A", 0);
    visit(staff, "A", -14);
    plan.logins.push({
      person: staff,
      at: { day: 1, time: "09:00" },
      platform: "web",
    });
  }
  for (let n = 0; n < 3; n += 1) {
    const deleted = named(`cuenta borrada ${n}`, "A", { deleted: true });
    for (const offset of [0, -14]) {
      visit(deleted, "A", offset + n);
      plan.logins.push({
        person: deleted,
        at: { day: offset + 1, time: "11:00" },
        platform: "ios",
      });
      plan.gifts.push({
        giver: deleted,
        receiver: -1,
        kind: "alumno",
        branch: "A",
        slot: 0,
        sessionDay: offset + n,
        given: { day: offset + n, time: "12:00" },
        status: "vigente",
      });
    }
  }
  // Alguien que fue alumno y ahora es del staff no está: el profe regala Aura a los alumnos.
  const coachGiftTo = (receiver: number, day: number, who: number): void => {
    plan.gifts.push({
      giver: who,
      receiver,
      kind: "profe",
      branch: "A",
      slot: 0,
      sessionDay: day,
      given: { day, time: "19:30" },
      status: "vigente",
    });
  };

  // --- resolver los receptores y sumar regalos de profes ------------------------------
  const students = plan.persons
    .map((person, index) => ({ person, index }))
    .filter(({ person }) => person.role === "member" && !person.deleted);
  const notWatchers = students.filter(
    ({ person }) => person.plannedCur !== "watches",
  );
  for (const gift of plan.gifts) {
    if (gift.receiver !== -1) continue;
    const pool = chance(0.6) ? notWatchers : students;
    let receiver = sample(pool).index;
    while (receiver === gift.giver) receiver = sample(pool).index;
    gift.receiver = receiver;
  }
  for (const { person, index } of students) {
    if (person.plannedCur === "watches" && chance(0.25)) {
      coachGiftTo(index, int(0, 13), chance(0.5) ? coach : coachTwo);
    } else if (person.plannedCur === "watches" && chance(0.25)) {
      // recibió Aura recién pasada la quincena: no le saca el lugar en "a un paso"
      coachGiftTo(index, int(14, 18), coach);
    } else if (person.plannedCur === "app_only" && chance(0.15)) {
      coachGiftTo(index, int(0, 13), coachTwo);
    }
  }

  // --- el segundo gimnasio: filas propias y filas que nombran a alumnos de El Templo --
  plan.foreignPeople = 6;
  // Una asistencia ajena a una persona que en El Templo no asistió en la quincena
  // la sumaría a la pantalla si la consulta no filtrara por gimnasio. Los demás
  // pasos ajenos caen sobre quienes asisten y no abrieron la app.
  const absent = students.filter(
    ({ person: p }) => p.plannedCur === null && p.label.startsWith("azar"),
  );
  const noApp = students.filter(({ person: p }) => p.plannedCur === "no_app");
  for (const kind of ["attendance", "gift", "login", "list"] as const) {
    for (const person of (kind === "attendance" ? absent : noApp).slice(0, 3)) {
      plan.foreign.push({ kind, person: person.index, day: 2 });
    }
    plan.foreign.push({ kind, person: null, day: 3 });
  }
  return plan;
}

function listOpen(
  person: number,
  branch: BranchKey,
  firstDay: number,
  lastDay: number,
): ListPlan {
  return {
    person,
    branch,
    slot: 0,
    sessionDay: firstDay,
    first: { day: firstDay, time: "13:00" },
    last: { day: lastDay, time: "13:30" },
  };
}

/** Cantidades del plan: lo que `seedDataset` tiene que dejar en la base. */
export function planCounts(plan: DatasetPlan): Record<string, number> {
  return {
    persons: plan.persons.length,
    visits: plan.visits.length,
    gifts: plan.gifts.length,
    logins: plan.logins.length,
    lists: plan.lists.length,
    foreign: plan.foreign.length,
  };
}

// ---------------------------------------------------------------------------
// Siembra
// ---------------------------------------------------------------------------

export interface VerificationDataset {
  plan: DatasetPlan;
  cur: Quincena;
  prev: Quincena;
  branches: Record<BranchKey, ComBranch> & { V: ComBranch };
  /** Id de usuario de cada persona del plan, en el orden del plan. */
  ids: number[];
  /** Horarios de cada sede, en el orden de `slot`. */
  schedules: Record<BranchKey, number[]>;
  gym2: SegundoGimnasio;
  /** Lo que queda para el plan 08 (ver `PLAN_08_GAPS`). */
  gaps: readonly string[];
}

export function dayOf(cur: Pick<Quincena, "start">, offset: number): string {
  return addDays(cur.start, offset);
}

/** Id de una persona por su etiqueta. */
export function idOf(data: VerificationDataset, label: string): number {
  const index = data.plan.labels[label];
  if (index === undefined) throw new Error(`no hay una persona "${label}"`);
  return data.ids[index];
}

export async function seedDataset(
  app: FastifyInstance,
  seed: number = VERIFICATION_SEED,
): Promise<VerificationDataset> {
  const plan = planDataset(seed);
  const { current: cur, previous: prev } = periodsFor(TZ_AR);
  const branches = {
    A: await seedBranch(app, { tz: TZ_AR }),
    B: await seedBranch(app, { tz: TZ_AR }),
    C: await seedBranch(app, { tz: TZ_AR }),
    M: await seedBranch(app, { tz: TZ_ES, country: "ES" }),
    V: await seedBranch(app, { tz: TZ_AR }),
  };
  const schedules: Record<BranchKey, number[]> = { A: [], B: [], C: [], M: [] };
  for (const key of ["A", "B", "C", "M"] as const) {
    for (let slot = 0; slot < SCHEDULES_PER_BRANCH; slot += 1) {
      schedules[key].push(
        await seedClass(app, {
          branchId: branches[key].id,
          startTime: slot === 0 ? "18:00" : "09:30",
        }),
      );
    }
  }
  const tzOf = (key: BranchKey): string => (key === "M" ? TZ_ES : TZ_AR);
  const at = (stamp: Stamp, key: BranchKey): Date =>
    instant(dayOf(cur, stamp.day), stamp.time, tzOf(key));

  // personas: un INSERT por combinación de sede de ficha y tipo de cuenta
  const ids: number[] = new Array<number>(plan.persons.length).fill(0);
  const groups = new Map<string, number[]>();
  plan.persons.forEach((person, index) => {
    const key = [
      person.branch,
      person.role,
      person.deleted,
      person.bonified,
      person.status,
    ].join("|");
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });
  for (const [key, indexes] of groups) {
    const [branch, role, deleted, bonified, status] = key.split("|");
    const created = await seedPeople(app, indexes.length, {
      branchId: branches[branch as BranchKey].id,
      role: role as "member" | "coach" | "recepcion",
      deleted: deleted === "true",
      bonified: bonified === "true",
      status: status as "activo" | "prueba" | "inactivo",
    });
    indexes.forEach((index, n) => {
      ids[index] = created[n].id;
    });
  }

  const ctx = COM_CTX;
  const batch = 400;
  async function insertInChunks<T>(
    rows: T[],
    run: (chunk: T[]) => Promise<unknown>,
  ): Promise<void> {
    for (let i = 0; i < rows.length; i += batch) {
      await run(rows.slice(i, i + batch));
    }
  }

  await insertInChunks(plan.visits, (chunk) =>
    app.db.insert(schema.attendance).values(
      chunk.map((v) =>
        tenantValues(ctx, {
          memberId: ids[v.person],
          branchId: branches[v.branch].id,
          scheduleId: schedules[v.branch][v.slot],
          sessionDate: dayOf(cur, v.day),
          source: v.source,
        }),
      ),
    ),
  );

  let giftSeq = 0;
  await insertInChunks(plan.gifts, (chunk) =>
    app.db.insert(schema.auraGifts).values(
      chunk.map((g) => {
        giftSeq += 1;
        const sessionDate = dayOf(cur, g.sessionDay);
        return tenantValues(ctx, {
          giverUserId: ids[g.giver],
          receiverUserId: ids[g.receiver],
          giverKind: g.kind,
          branchId: branches[g.branch].id,
          scheduleId: schedules[g.branch][g.slot],
          sessionDate,
          giverAttendanceId: g.kind === "alumno" ? 800000 + giftSeq : null,
          receiverAttendanceId: 810000 + giftSeq,
          coachGiftDate: g.kind === "profe" ? sessionDate : null,
          reason: "tecnica" as const,
          amount: g.kind === "profe" ? 2 : 1,
          status: g.status,
          createdAt: at(g.given, plan.persons[g.giver].branch),
        });
      }),
    ),
  );

  await insertInChunks(plan.logins, (chunk) =>
    app.db.insert(schema.memberLogins).values(
      chunk.map((l) =>
        tenantValues(ctx, {
          userId: ids[l.person],
          loggedInAt: at(l.at, plan.persons[l.person].branch),
          platform: l.platform,
        }),
      ),
    ),
  );

  await insertInChunks(plan.lists, (chunk) =>
    app.db.insert(schema.communityListOpens).values(
      chunk.map((l) =>
        tenantValues(ctx, {
          userId: ids[l.person],
          scheduleId: schedules[l.branch][l.slot],
          sessionDate: dayOf(cur, l.sessionDay),
          firstOpenedAt: at(l.first, plan.persons[l.person].branch),
          lastOpenedAt: at(l.last, plan.persons[l.person].branch),
        }),
      ),
    ),
  );

  const consents = plan.persons
    .map((person, index) => ({ person, index }))
    .filter(({ person }) => person.consent !== null);
  await insertInChunks(consents, (chunk) =>
    app.db.insert(schema.memberProfiles).values(
      chunk.map(({ person, index }) =>
        tenantValues(ctx, {
          userId: ids[index],
          communityConsent: person.consent,
        }),
      ),
    ),
  );

  // el segundo gimnasio
  const gym2 = await seedSecondTenant(app);
  const ctxDos = { tenantId: TENANT_DOS };
  const foreignPeople = await seedPeople(app, plan.foreignPeople, {
    branchId: gym2.branchId,
    ctx: ctxDos,
  });
  let foreignSeq = 0;
  for (const row of plan.foreign) {
    foreignSeq += 1;
    const userId =
      row.person === null
        ? foreignPeople[foreignSeq % foreignPeople.length].id
        : ids[row.person];
    const day = dayOf(cur, row.day);
    const stamp = instant(day, "11:15", TZ_AR);
    if (row.kind === "attendance") {
      await app.db.insert(schema.attendance).values(
        tenantValues(ctxDos, {
          memberId: userId,
          branchId: gym2.branchId,
          scheduleId: gym2.scheduleId,
          sessionDate: day,
          source: "qr" as const,
        }),
      );
    } else if (row.kind === "gift") {
      await app.db.insert(schema.auraGifts).values(
        tenantValues(ctxDos, {
          giverUserId: userId,
          receiverUserId: foreignPeople[0].id,
          giverKind: "alumno" as const,
          branchId: gym2.branchId,
          scheduleId: gym2.scheduleId,
          sessionDate: day,
          giverAttendanceId: 700000 + foreignSeq,
          receiverAttendanceId: 710000 + foreignSeq,
          coachGiftDate: null,
          reason: "tecnica" as const,
          amount: 1,
          status: "vigente" as const,
          createdAt: stamp,
        }),
      );
    } else if (row.kind === "login") {
      await app.db
        .insert(schema.memberLogins)
        .values(
          tenantValues(ctxDos, { userId, loggedInAt: stamp, platform: "ios" }),
        );
    } else {
      await app.db.insert(schema.communityListOpens).values(
        tenantValues(ctxDos, {
          userId,
          scheduleId: gym2.scheduleId,
          sessionDate: day,
          firstOpenedAt: stamp,
          lastOpenedAt: stamp,
        }),
      );
    }
  }

  return {
    plan,
    cur,
    prev,
    branches,
    ids,
    schedules,
    gym2,
    gaps: PLAN_08_GAPS,
  };
}
