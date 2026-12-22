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
import { tenantValues, tenantWhere } from "../../src/modules/shared/tenant";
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
  seedEncuentroOf,
  seedPeople,
  seedPlan,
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

/**
 * Lo que el plan 07 dejaba para el 08. Desde el plan 08 se siembra todo (rasgos,
 * cortes, embudos, compartir y encuentros): la lista queda vacía a propósito, y el
 * test afirma que sigue vacía.
 */
export const PLAN_08_GAPS: readonly string[] = [];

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

export type PieceKind = "week" | "year" | "achievement" | "month" | "invite";
export type SubKind = "monthly" | "3to4m" | "6m_plus" | "trial" | "bonus";

/** Suscripción de una persona: días relativos al lunes de la quincena actual. */
export interface SubPlan {
  person: number;
  kind: SubKind;
  startDay: number;
  endDay: number | null;
  status: "active" | "cancelled" | "expired";
  /** Día de la baja, solo con `status` cancelled. */
  cancelDay: number | null;
}

export interface PhotoPlan {
  person: number;
  status: "aprobada" | "pendiente" | "rechazada";
}

export interface TokenPlan {
  person: number;
  platform: "android" | "ios";
}

/** Una pieza compartible: cada paso es un instante (día relativo y hora) o null si no ocurrió. */
export interface SharePlan {
  person: number;
  kind: PieceKind;
  presented: Stamp | null;
  opened: Stamp | null;
  shared: Stamp | null;
}

export interface NoticePlan {
  person: number;
  kind: "published" | "reminder" | "last_call";
  read: boolean;
}

export interface SignupPlan {
  person: number;
  status: "asiste" | "espera" | "baja";
}

/** Un encuentro con su grupo, sus avisos y sus inscripciones. */
export interface EncuentroPlan {
  label: string;
  country: "AR" | "ES";
  day: number;
  status: "activo" | "cancelado";
  /** Cuándo se encoló el aviso, en días antes de hoy; null: sin aviso (rige la creación del grupo). */
  publishedDaysAgo: number | null;
  /** Cuándo se creó el grupo, en días antes de hoy. */
  createdDaysAgo: number;
  notices: NoticePlan[];
  signups: SignupPlan[];
}

/** Filas del gimnasio 2 que nombran a alumnos de El Templo y no deben contar. */
export interface ForeignExtraPlan {
  kind: "photo" | "token" | "share" | "notice" | "signup";
  person: number;
}

export interface ExtrasPlan {
  photos: PhotoPlan[];
  tokens: TokenPlan[];
  subs: SubPlan[];
  shares: SharePlan[];
  encuentros: EncuentroPlan[];
  foreignExtras: ForeignExtraPlan[];
}

export interface DatasetPlan {
  persons: PersonPlan[];
  visits: VisitPlan[];
  gifts: GiftPlan[];
  logins: LoginPlan[];
  lists: ListPlan[];
  foreign: ForeignPlan[];
  extras: ExtrasPlan;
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
    extras: {
      photos: [],
      tokens: [],
      subs: [],
      shares: [],
      encuentros: [],
      foreignExtras: [],
    },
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
  /** Con qué grupo quedó cada persona en cada quincena (solo para sembrar el embudo de la lista). */
  const presenceLog: { person: number; offset: number; group: PlanGroup }[] =
    [];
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
    presenceLog.push({ person, offset, group });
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

  addExtras();
  return plan;

  /**
   * Plan 08: rasgos, cortes, embudos, compartir y encuentros. Va al final y con su
   * propio generador (más las llamadas a `presence` de los casos nuevos, que tiran
   * del generador principal DESPUÉS de todo lo anterior): ningún grupo, regalo ni
   * visita sembrados arriba cambia de lugar.
   */
  function addExtras(): void {
    const x = makeRng(seed + 8);
    const xi = (min: number, max: number): number =>
      min + Math.floor(x() * (max - min + 1));
    const xchance = (p: number): boolean => x() < p;
    const xtime = (): string => `${pad(xi(8, 21))}:${pad(xi(0, 59))}`;
    const pick = (pool: readonly number[], count: number): number[] => {
      const copy = [...pool];
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = xi(0, i);
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy.slice(0, count);
    };
    const gaveIn = (person: number, from: number, to: number): boolean =>
      plan.gifts.some(
        (g) =>
          g.giver === person &&
          g.kind === "alumno" &&
          g.status === "vigente" &&
          g.sessionDay >= from &&
          g.sessionDay <= to,
      );
    const giftsBefore = plan.gifts.length;
    const baseVisits = plan.visits.slice();

    // --- la lista de la clase que de verdad se abrió, para el embudo de la lista ---
    const visitsOf = new Map<number, VisitPlan[]>();
    for (const v of baseVisits) {
      visitsOf.set(v.person, [...(visitsOf.get(v.person) ?? []), v]);
    }
    for (const entry of presenceLog) {
      if (entry.group !== "gives" && entry.group !== "watches") continue;
      for (const v of visitsOf.get(entry.person) ?? []) {
        if (v.day < entry.offset || v.day > entry.offset + 13) continue;
        if (!xchance(0.3)) continue;
        const key = `${v.person}|${v.branch}|${v.slot}|${v.day}`;
        if (listKeys.has(key)) continue;
        listKeys.add(key);
        // el día de la clase, o el anterior si cae dentro de la misma quincena
        const day = v.day > entry.offset && xchance(0.4) ? v.day - 1 : v.day;
        plan.lists.push({
          person: v.person,
          branch: v.branch,
          slot: v.slot,
          sessionDay: v.day,
          first: { day, time: xtime() },
          last: { day, time: xtime() },
        });
      }
    }

    // --- personas nuevas ---------------------------------------------------------
    const fresh: number[] = [];
    // veteranos que dan: la única gente con más de un año, así que sus franjas no
    // tienen a nadie del otro lado (los deja afuera de la comparación ajustada)
    for (let n = 0; n < 3; n += 1) {
      const person = named(`veterano ${n}`, "A", { plannedCur: "gives" });
      fresh.push(person);
      visit(person, "A", -500);
      for (const offset of [0, -14])
        presence(person, offset, "gives", "A", 9, false);
      plan.extras.subs.push({
        person,
        kind: "monthly",
        startDay: -500,
        endDay: null,
        status: "active",
        cancelDay: null,
      });
    }
    // compañeros habituales: cinco que dan y cinco que miran, a la misma hora de la
    // misma sede y los mismos días, tres veces en cada quincena
    const together = [1, 3, 5, -13, -11, -9];
    for (let n = 0; n < 5; n += 1) {
      const person = named(`habitual da ${n}`, "A", { plannedCur: "gives" });
      fresh.push(person);
      for (const day of together) visit(person, "A", day, "qr", 0);
      for (const day of [1, -13]) {
        plan.gifts.push({
          giver: person,
          receiver: -1,
          kind: "alumno",
          branch: "A",
          slot: 0,
          sessionDay: day,
          given: { day, time: "20:15" },
          status: "vigente",
        });
      }
    }
    for (let n = 0; n < 5; n += 1) {
      const person = named(`habitual mira ${n}`, "A", {
        plannedCur: "watches",
      });
      fresh.push(person);
      for (const day of together) visit(person, "A", day, "qr", 0);
      for (const day of [1, -13]) {
        plan.lists.push({
          person,
          branch: "A",
          slot: 0,
          sessionDay: day,
          first: { day, time: "12:00" },
          last: { day, time: "12:00" },
        });
      }
    }
    // teléfono por los tokens: sin plataforma en los ingresos, manda el token (PD-12)
    const tokenCases: ("android" | "ios")[][] = [
      ["android", "android"],
      ["android", "ios"],
      ["ios"],
    ];
    tokenCases.forEach((platforms, n) => {
      const person = named(`token ${n}`, "A", { plannedCur: "app_only" });
      fresh.push(person);
      for (const offset of [0, -14]) {
        for (const day of [2, 4, 6, 8]) visit(person, "A", offset + day);
        plan.logins.push({
          person,
          at: { day: offset + 3, time: "10:00" },
          platform: null,
        });
      }
      for (const platform of platforms) {
        plan.extras.tokens.push({ person, platform });
      }
    });
    // los regalos de los casos nuevos se los llevan entre ellos: no mueven a nadie de grupo
    for (const gift of plan.gifts.slice(giftsBefore)) {
      if (gift.receiver !== -1) continue;
      const at = fresh.indexOf(gift.giver);
      gift.receiver = fresh[(at + 1) % fresh.length];
    }

    // --- fotos y tokens de avisos --------------------------------------------------
    const everyone = plan.persons
      .map((person, index) => ({ person, index }))
      .filter(({ person }) => person.role === "member" && !person.deleted);
    const tokenCaseIds = new Set(plan.extras.tokens.map((t) => t.person));
    const photoOf = new Map<number, PhotoPlan["status"]>();
    for (const { index } of everyone) {
      const gave = gaveIn(index, -14, 13);
      if (xchance(gave ? 0.85 : 0.2)) photoOf.set(index, "aprobada");
      else if (xchance(0.06))
        photoOf.set(index, xchance(0.5) ? "pendiente" : "rechazada");
    }
    for (const [person, status] of photoOf) {
      plan.extras.photos.push({ person, status });
    }
    for (const { index } of everyone) {
      if (tokenCaseIds.has(index) || !xchance(0.6)) continue;
      plan.extras.tokens.push({
        person: index,
        platform: xchance(0.6) ? "android" : "ios",
      });
    }

    // --- planes y antigüedad ---------------------------------------------------------
    const kindRoll = (): SubKind | null => {
      const roll = x();
      if (roll < 0.4) return "monthly";
      if (roll < 0.55) return "3to4m";
      if (roll < 0.65) return "6m_plus";
      if (roll < 0.73) return "trial";
      if (roll < 0.78) return "bonus";
      return null;
    };
    const [edgeA, edgeB] = everyone
      .filter(({ person }) => person.plannedCur === "gives")
      .slice(0, 2)
      .map(({ index }) => index);
    const skipped = new Set([
      edgeA,
      edgeB,
      ...[0, 1, 2].map((n) => plan.labels[`veterano ${n}`]),
    ]);
    for (const { index } of everyone) {
      if (skipped.has(index)) continue;
      const kind = kindRoll();
      if (kind === null) continue;
      // nadie con más de un año: solo los veteranos están en esa franja
      const age = xchance(0.25)
        ? xi(10, 25)
        : xchance(0.33)
          ? xi(35, 80)
          : xi(100, 300);
      const statusRoll = x();
      const cancelled = statusRoll >= 0.82;
      const expired = statusRoll >= 0.7 && !cancelled;
      plan.extras.subs.push({
        person: index,
        kind,
        startDay: -age,
        endDay: expired ? xi(-12, 3) : null,
        status: cancelled ? "cancelled" : expired ? "expired" : "active",
        cancelDay: cancelled ? xi(-12, 10) : null,
      });
      if (xchance(0.1)) {
        // una segunda suscripción encima: gana la de más duración (D-16)
        const other: SubKind = kind === "monthly" ? "6m_plus" : "monthly";
        plan.extras.subs.push({
          person: index,
          kind: other,
          startDay: -age,
          endDay: null,
          status: "active",
          cancelDay: null,
        });
      }
    }
    // dos bordes puntuales: una baja el mismo día del inicio no vale (PD-11), y una de
    // prueba encima de una mensual pierde por duración
    plan.extras.subs.push(
      {
        person: edgeA,
        kind: "6m_plus",
        startDay: -20,
        endDay: null,
        status: "cancelled",
        cancelDay: -20,
      },
      {
        person: edgeA,
        kind: "monthly",
        startDay: -30,
        endDay: null,
        status: "active",
        cancelDay: null,
      },
      {
        person: edgeB,
        kind: "trial",
        startDay: -30,
        endDay: null,
        status: "active",
        cancelDay: null,
      },
      {
        person: edgeB,
        kind: "monthly",
        startDay: -30,
        endDay: null,
        status: "active",
        cancelDay: null,
      },
    );

    // --- piezas compartidas -----------------------------------------------------------
    const kinds: PieceKind[] = [
      "week",
      "year",
      "achievement",
      "month",
      "invite",
    ];
    const stamp = (day: number): Stamp => ({ day, time: xtime() });
    for (const index of pick(
      everyone.map((e) => e.index),
      90,
    )) {
      for (let n = xi(1, 3); n > 0; n -= 1) {
        const kind = kinds[xi(0, kinds.length - 1)];
        const day = xi(-18, 18);
        const opened = xchance(0.7) ? day + xi(0, 2) : null;
        plan.extras.shares.push({
          person: index,
          kind,
          // lo que la app no registra para ese tipo también se siembra: no tiene que contar
          presented: xchance(kind === "week" || kind === "year" ? 0.85 : 0.3)
            ? stamp(day)
            : null,
          opened:
            opened === null || (kind === "year" && xchance(0.7))
              ? null
              : stamp(opened),
          shared: xchance(0.5) ? stamp((opened ?? day) + xi(0, 1)) : null,
        });
      }
    }
    // quienes no asistieron en la quincena entran por su sede de ficha (PD-24)
    for (const index of everyone
      .filter(({ person }) => person.plannedCur === null)
      .slice(0, 12)
      .map((e) => e.index)) {
      plan.extras.shares.push({
        person: index,
        kind: "week",
        presented: stamp(xi(0, 13)),
        opened: stamp(xi(0, 13)),
        shared: stamp(xi(0, 13)),
      });
    }
    // staff y cuentas borradas: no cuentan
    for (const label of ["profe", "recepción", "cuenta borrada 0"]) {
      plan.extras.shares.push({
        person: plan.labels[label],
        kind: "week",
        presented: stamp(2),
        opened: stamp(2),
        shared: stamp(3),
      });
    }

    // --- encuentros -----------------------------------------------------------------------
    const arPeople = everyone
      .filter(({ person }) => person.branch !== "M")
      .map((e) => e.index);
    const esPeople = everyone
      .filter(({ person }) => person.branch === "M")
      .map((e) => e.index);
    const allPeople = everyone.map((e) => e.index);
    const kindsOfNotice: NoticePlan["kind"][] = ["reminder", "last_call"];
    const build = (
      label: string,
      opts: Pick<
        EncuentroPlan,
        "country" | "day" | "status" | "publishedDaysAgo" | "createdDaysAgo"
      >,
      notified: number,
      signed: number,
      pool: readonly number[] = allPeople,
    ): EncuentroPlan => {
      const people = pick(pool, notified);
      const notices: NoticePlan[] = people.map((person) => ({
        person,
        kind: "published",
        read: xchance(0.5),
      }));
      for (const person of people.slice(0, Math.floor(notified / 3))) {
        notices.push({
          person,
          kind: kindsOfNotice[xi(0, 1)],
          read: xchance(0.6),
        });
      }
      const signups: SignupPlan[] = [];
      const signers = [
        ...people.slice(0, Math.floor((signed * 2) / 3)),
        ...pick(pool, signed)
          .filter((p) => !people.includes(p))
          .slice(0, signed - Math.floor((signed * 2) / 3)),
      ];
      for (const person of signers) {
        const roll = x();
        signups.push({
          person,
          status: roll < 0.6 ? "asiste" : roll < 0.75 ? "espera" : "baja",
        });
      }
      if (signers.length > 3) {
        // se dio de baja y volvió a anotarse: es una persona, y sigue en lista
        signups.push({ person: signers[0], status: "baja" });
        signups[0] = { person: signers[0], status: "asiste" };
      }
      return { label, ...opts, notices, signups };
    };
    plan.extras.encuentros.push(
      build(
        "reciente",
        {
          country: "AR",
          day: 5,
          status: "activo",
          publishedDaysAgo: 12,
          createdDaysAgo: 14,
        },
        60,
        30,
      ),
      build(
        "aviso viejo",
        {
          country: "AR",
          day: 9,
          status: "activo",
          publishedDaysAgo: 120,
          createdDaysAgo: 125,
        },
        20,
        10,
      ),
      build(
        "España",
        {
          country: "ES",
          day: 3,
          status: "activo",
          publishedDaysAgo: 10,
          createdDaysAgo: 12,
        },
        15,
        8,
        [...esPeople, ...pick(arPeople, 6)],
      ),
      build(
        "España, viejo por la creación del grupo",
        {
          country: "ES",
          day: 6,
          status: "activo",
          publishedDaysAgo: null,
          createdDaysAgo: 100,
        },
        6,
        4,
        esPeople,
      ),
      build(
        "cancelado",
        {
          country: "AR",
          day: 7,
          status: "cancelado",
          publishedDaysAgo: 10,
          createdDaysAgo: 12,
        },
        5,
        3,
      ),
      build(
        "fuera de la quincena",
        {
          country: "AR",
          day: 20,
          status: "activo",
          publishedDaysAgo: 3,
          createdDaysAgo: 5,
        },
        4,
        2,
      ),
      build(
        "sin nadie",
        {
          country: "AR",
          day: 11,
          status: "activo",
          publishedDaysAgo: 8,
          createdDaysAgo: 9,
        },
        0,
        0,
      ),
    );

    // --- filas del gimnasio 2 que nombran a alumnos de El Templo ---------------------------
    const photographed = new Set(
      plan.extras.photos
        .filter((p) => p.status === "aprobada")
        .map((p) => p.person),
    );
    const withToken = new Set(plan.extras.tokens.map((t) => t.person));
    const withPiece = new Set(plan.extras.shares.map((sh) => sh.person));
    const first = plan.extras.encuentros[0];
    const noticed = new Set(first.notices.map((n) => n.person));
    const signedUp = new Set(first.signups.map((sg) => sg.person));
    const inBase = everyone
      .filter(({ person }) => person.plannedCur !== null)
      .map((e) => e.index);
    const lacking = (has: ReadonlySet<number>): number[] =>
      inBase.filter((index) => !has.has(index)).slice(0, 3);
    for (const [kind, has] of [
      ["photo", photographed],
      ["token", withToken],
      ["share", withPiece],
      ["notice", noticed],
      ["signup", signedUp],
    ] as const) {
      for (const person of lacking(has)) {
        plan.extras.foreignExtras.push({ kind, person });
      }
    }
  }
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
    photos: plan.extras.photos.length,
    tokens: plan.extras.tokens.length,
    subs: plan.extras.subs.length,
    shares: plan.extras.shares.length,
    encuentros: plan.extras.encuentros.length,
    notices: plan.extras.encuentros.reduce((n, e) => n + e.notices.length, 0),
    signups: plan.extras.encuentros.reduce((n, e) => n + e.signups.length, 0),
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
  /** Los encuentros sembrados, con sus ids, en el orden de `plan.extras.encuentros`. */
  encuentros: { label: string; groupId: number; encuentroId: number }[];
  /** Lo que queda sin sembrar (ver `PLAN_08_GAPS`): nada. */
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
  const encuentros: VerificationDataset["encuentros"] = [];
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

  // El regalo de un alumno cuelga de la asistencia con la que se dio (D-02): cada
  // asistencia sirve una sola vez. Si no queda una libre (dos regalos un mismo día, o
  // un regalo por una clase a la que no fue), queda con un id que no existe.
  const attendanceRows = await app.db
    .select({
      id: schema.attendance.id,
      memberId: schema.attendance.memberId,
      branchId: schema.attendance.branchId,
      sessionDate: schema.attendance.sessionDate,
    })
    .from(schema.attendance)
    .where(tenantWhere(schema.attendance, ctx));
  const freeAttendance = new Map<string, number[]>();
  for (const row of attendanceRows) {
    const key = `${row.memberId}|${row.branchId}|${row.sessionDate}`;
    freeAttendance.set(key, [...(freeAttendance.get(key) ?? []), row.id]);
  }

  let giftSeq = 0;
  await insertInChunks(plan.gifts, (chunk) =>
    app.db.insert(schema.auraGifts).values(
      chunk.map((g) => {
        giftSeq += 1;
        const sessionDate = dayOf(cur, g.sessionDay);
        const linked =
          g.kind === "alumno"
            ? freeAttendance
                .get(`${ids[g.giver]}|${branches[g.branch].id}|${sessionDate}`)
                ?.shift()
            : undefined;
        return tenantValues(ctx, {
          giverUserId: ids[g.giver],
          receiverUserId: ids[g.receiver],
          giverKind: g.kind,
          branchId: branches[g.branch].id,
          scheduleId: schedules[g.branch][g.slot],
          sessionDate,
          giverAttendanceId:
            g.kind === "alumno" ? (linked ?? 800000 + giftSeq) : null,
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

  await seedExtras();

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

  await seedForeignExtras();

  return {
    plan,
    cur,
    prev,
    branches,
    ids,
    schedules,
    gym2,
    encuentros,
    gaps: PLAN_08_GAPS,
  };

  /** Suscripciones, fotos, tokens, piezas compartidas, encuentros, avisos e inscripciones (plan 08). */
  async function seedExtras(): Promise<void> {
    const { extras } = plan;
    const ficha = (person: number): BranchKey => plan.persons[person].branch;
    const planIds: Record<SubKind, number> = {
      monthly: await seedPlan(app, { durationDays: 30 }),
      "3to4m": await seedPlan(app, { durationDays: 90 }),
      "6m_plus": await seedPlan(app, { durationDays: 180 }),
      trial: await seedPlan(app, { durationDays: 7, isTrial: true }),
      bonus: await seedPlan(app, { durationDays: 30 }),
    };
    await insertInChunks(extras.subs, (chunk) =>
      app.db.insert(schema.subscriptions).values(
        chunk.map((sub) =>
          tenantValues(ctx, {
            userId: ids[sub.person],
            planId: planIds[sub.kind],
            branchId: branches[ficha(sub.person)].id,
            status: sub.status,
            startDate: dayOf(cur, sub.startDay),
            endDate: sub.endDay === null ? null : dayOf(cur, sub.endDay),
            pricePaid: 15000,
            currency: "ARS",
            priceTypeApplied: "regular" as const,
            membershipKind:
              sub.kind === "bonus"
                ? ("bonificada" as const)
                : ("paga" as const),
            cancelledAt:
              sub.cancelDay === null
                ? null
                : instant(
                    dayOf(cur, sub.cancelDay),
                    "12:00",
                    tzOf(ficha(sub.person)),
                  ),
          }),
        ),
      ),
    );

    let keySeq = 0;
    await insertInChunks(extras.photos, (chunk) =>
      app.db.insert(schema.memberPhotos).values(
        chunk.map((photo) => {
          keySeq += 1;
          return tenantValues(ctx, {
            userId: ids[photo.person],
            storageKey: `com231v/${seed}/${keySeq}.jpg`,
            status: photo.status,
          });
        }),
      ),
    );
    const tokenRun = Date.now().toString(36);
    await insertInChunks(extras.tokens, (chunk) =>
      app.db.insert(schema.deviceTokens).values(
        chunk.map((token) => {
          keySeq += 1;
          return tenantValues(ctx, {
            userId: ids[token.person],
            token: `com231v-${tokenRun}-${keySeq}`,
            platform: token.platform,
          });
        }),
      ),
    );
    let refSeq = 0;
    await insertInChunks(extras.shares, (chunk) =>
      app.db.insert(schema.sharePieces).values(
        chunk.map((piece) => {
          refSeq += 1;
          const when = (stamp: Stamp | null): Date | null =>
            stamp === null ? null : at(stamp, ficha(piece.person));
          return tenantValues(ctx, {
            userId: ids[piece.person],
            pieceKind: piece.kind,
            pieceRef: refSeq,
            firstPresentedAt: when(piece.presented),
            firstOpenedAt: when(piece.opened),
            firstSharedAt: when(piece.shared),
          });
        }),
      ),
    );

    const day = 24 * 3600 * 1000;
    for (const enc of extras.encuentros) {
      const { groupId, encuentroIds } = await seedEncuentroOf(app, {
        dates: [dayOf(cur, enc.day)],
        title: `Encuentro ${enc.label}`,
        country: enc.country,
        status: enc.status,
        publishQueuedAt:
          enc.publishedDaysAgo === null
            ? null
            : new Date(Date.now() - enc.publishedDaysAgo * day),
        groupCreatedAt: new Date(Date.now() - enc.createdDaysAgo * day),
      });
      const encuentroId = encuentroIds[0];
      encuentros.push({ label: enc.label, groupId, encuentroId });
      const kindOf = {
        published: "encuentro_publicado",
        reminder: "encuentro_recordatorio",
        last_call: "encuentro_ultimo_llamado",
      } as const;
      await insertInChunks(enc.notices, (chunk) =>
        app.db.insert(schema.memberNotifications).values(
          chunk.map((notice) => {
            keySeq += 1;
            return tenantValues(ctx, {
              userId: ids[notice.person],
              kind: kindOf[notice.kind],
              refId: notice.kind === "published" ? groupId : encuentroId,
              title: `Aviso231v ${tokenRun} ${keySeq}`,
              body: "Aviso sembrado por la verificación de Comunidad.",
              readAt: notice.read ? new Date() : null,
            });
          }),
        ),
      );
      await insertInChunks(enc.signups, (chunk) =>
        app.db.insert(schema.encuentroInscripciones).values(
          chunk.map((signup) =>
            tenantValues(ctx, {
              encuentroId,
              userId: ids[signup.person],
              status: signup.status,
              ...(signup.status === "baja" ? { leftAt: new Date() } : {}),
            }),
          ),
        ),
      );
    }
  }

  /** Filas del gimnasio 2 que nombran a alumnos de El Templo: ninguna cuenta. */
  async function seedForeignExtras(): Promise<void> {
    const ctxDos = { tenantId: TENANT_DOS };
    const first = encuentros[0];
    const stamp = instant(dayOf(cur, 2), "11:15", TZ_AR);
    let n = 0;
    for (const extra of plan.extras.foreignExtras) {
      n += 1;
      const userId = ids[extra.person];
      if (extra.kind === "photo") {
        await app.db.insert(schema.memberPhotos).values(
          tenantValues(ctxDos, {
            userId,
            storageKey: `com231v/dos/${n}.jpg`,
            status: "aprobada" as const,
          }),
        );
      } else if (extra.kind === "token") {
        await app.db.insert(schema.deviceTokens).values(
          tenantValues(ctxDos, {
            userId,
            token: `com231v-dos-${Date.now().toString(36)}-${n}`,
            platform: "ios" as const,
          }),
        );
      } else if (extra.kind === "share") {
        await app.db.insert(schema.sharePieces).values(
          tenantValues(ctxDos, {
            userId,
            pieceKind: "week",
            pieceRef: 900000 + n,
            firstPresentedAt: stamp,
            firstOpenedAt: stamp,
            firstSharedAt: stamp,
          }),
        );
      } else if (extra.kind === "notice") {
        await app.db.insert(schema.memberNotifications).values(
          tenantValues(ctxDos, {
            userId,
            kind: "encuentro_publicado",
            refId: first.groupId,
            title: `Aviso231v dos ${n}`,
            body: "Aviso del gimnasio 2.",
            readAt: new Date(),
          }),
        );
      } else {
        await app.db.insert(schema.encuentroInscripciones).values(
          tenantValues(ctxDos, {
            encuentroId: first.encuentroId,
            userId,
            status: "asiste" as const,
          }),
        );
      }
    }
  }
}
