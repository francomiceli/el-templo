// Module: share — reglas de los ejercicios del año (fase 225, plan 14, D-31/D-32/D-33)
//
// Tarjeta «+ de N dominadas / minutos de vertical / minutos de plancha / sentadillas». Sale de
// cruzar cada asistencia con la plani aprobada del nivel del alumno ese día. Es un PISO: mínimo
// del rango prescripto, una sola pasada, solo `exercise_type = 'main'`.
//
// Puro (sin DB). Reutiliza, sin copiarlas, las funciones con las que `/sessions` resuelve qué
// sesión le toca a un alumno: semana, día, nivel efectivo del sábado ROM y kairos→alfa. El
// redondeo y las líneas viven en la hoja `year-exercise-lines.ts`.
//
// ─── Mantenimiento de la clasificación ────────────────────────────────────────────────────────
// `EXERCISE_FAMILIES` es la ÚNICA fuente de qué ejercicio cuenta en cada familia. La clasificación
// va por NOMBRE y RUTA (los ejercicios se cargan con códigos: PL.UP, HS, PS, SQ) y los profes
// cargan ejercicios nuevos: cuando eso pase, se revisa esa constante y sus casos reales en
// `test/unit/share-year-exercise-rules.test.ts`. Cada exclusión tiene su porqué en el comentario
// de su familia.
//
// ─── Por qué se descartan los bloques alternativos ────────────────────────────────────────────
// `COMBOS_II_ALT` y `TECNICA_II_ALT` son variantes del 2º bloque para que el profe elija en la
// TV: el alumno no las ve (`/daily` y `/weekly` las esconden). Sumarlas contaría ejercicios que
// nadie hizo.
//
// ─── Por qué se cuenta UNO de los dos Deuteros, el que más suma ───────────────────────────────
// Con Deuteros el alumno hace UNO de los dos bloques (`requiredBlockRoles`,
// `sessions/proposed-time.ts`) y no sabemos cuál. Hasta el 2026-12-18 se sumaba, por familia, el
// menor de los dos: como los dos bloques casi siempre trabajan cosas distintas (sentadillas en uno,
// dominadas en el otro), daba 0 en todo y la pieza de la semana quedaba solo con las sesiones.
// Decisión de Franco (2026-12-18): se cuenta UN bloque entero, el que más suma
// (`pickDeuterosBlock`). Nunca se suman los dos, así que sigue sin contar de más.
//
// Limitación conocida: si un bloque Deuteros no tiene ninguna prescripción `main`, el loader no lo
// ve y el otro cuenta entero. Es un caso raro (un bloque vacío) y se acepta.

import {
  DAY_NAME_TO_NUMBER,
  isTrainingLevel,
} from "../shared/training-constants";
import {
  dateToDayName,
  dateToWeekNumber,
  weekDayToDate,
} from "../shared/week-dates";
import { isGenericClassActivity } from "../scheduling/derived-label";
import {
  effectiveLevelForDay,
  buildDayIdCandidates,
} from "../sessions/session-view";
import { ALTERNATIVE_BLOCK_ROLES, type BlockRole } from "../sessions/types";
import {
  ALL_EXERCISE_FAMILY_ORDER,
  EXERCISE_FAMILY_ORDER,
  EXTRA_EXERCISE_FAMILY_ORDER,
  emptyYearExerciseTotals,
  type FamilyTotals,
  type LineFamily,
  type YearExerciseTotals,
} from "./year-exercise-lines";

export const YEAR_EXERCISE_RULES = {
  /** Nombre de la actividad «ROM»: junto con «General» (no especial) es la plani regular. */
  planActivityRom: "ROM",
  /** D-32: las filas del circuito cooperativo parecen metas del grupo, cuentan a la mitad. */
  cooperativeFactor: 0.5,
  cooperativeFormatName: "CIRCUITO COOPERATIVO",
  cooperativeFormatType: "circuito_cooperativo",
} as const;

// ─── clasificación ────────────────────────────────────────────────────────────

/**
 * Una forma de entrar en una familia. TODAS las condiciones declaradas de una alternativa tienen
 * que cumplirse (rutas Y categorías Y nombre), y ninguna exclusión puede coincidir. Una familia
 * entra si coincide CUALQUIERA de sus alternativas. Todo se compara normalizado (mayúsculas).
 */
interface FamilyAlternative {
  readonly routes?: readonly string[];
  readonly categories?: readonly string[];
  /** El nombre coincide con esta expresión. */
  readonly name?: RegExp;
  /** El nombre es EXACTAMENTE uno de estos. */
  readonly exactNames?: readonly string[];
  /** Si el nombre coincide con esto, la alternativa no vale. */
  readonly excludeName?: RegExp;
}

interface FamilyDefinition {
  /** `reps` suma `reps` (mínimo del rango); `seconds` suma `seconds`. */
  readonly measure: "reps" | "seconds";
  readonly contractions: readonly string[];
  readonly alternatives: readonly FamilyAlternative[];
}

export const EXERCISE_FAMILIES = {
  // Dominadas: PL.UP y CH.UP en todas sus variantes (asistidas, rack, australianas, archer,
  // búlgaras, commando, L-sit, typewriter) más PULL UP STRICT y CHIN UP STRICT. Cuentan CON y EXC:
  // las negativas se incluyen (D-31). Las isométricas (PL.UP TOP, HANG, MID) quedan afuera por la
  // contracción ISO, no por nombre. Exclusiones: FALSE GRIP y HIGH PULL son preparación de
  // muscle-up, PRONE es back lever, INVERTED es horizontal, PULL OVER es otro movimiento y
  // MUSCLE son los muscle-ups.
  pullUps: {
    measure: "reps",
    contractions: ["CON", "EXC"],
    alternatives: [
      {
        name: /\b(PL\.UP|CH\.UP)\b|PULL UP STRICT|CHIN UP STRICT/,
        excludeName: /FALSE GRIP|HIGH PULL|PRONE|INVERTED|PULL OVER|MUSCLE/,
      },
    ],
  },
  // Vertical (estricta): isométricas de ruta HS, PHS o HSPU, categoría PUSH VERTICAL, y que el
  // nombre tenga la palabra HS, PHS o HSPU (así no entra HEADSTAND ni los movimientos de
  // preparación). Se suma PLANCHE PRESS TO HOLD WALL. Exclusiones: pike, TRIPOD, CROW, FROG y
  // VERTICAL PRESS son escalones previos, no vertical. Las variantes EXC/CON quedan afuera.
  vertical: {
    measure: "seconds",
    contractions: ["ISO"],
    alternatives: [
      {
        routes: ["HS", "PHS", "HSPU"],
        categories: ["PUSH VERTICAL"],
        name: /\b(HS|PHS|HSPU)\b/,
        excludeName: /PIKE|TRIPOD|CROW|FROG|VERTICAL PRESS/,
      },
      { exactNames: ["PLANCHE PRESS TO HOLD WALL"] },
    ],
  },
  // Plancha: solo las isométricas frontales de esta lista exacta. Algunas son de ruta HS y
  // categoría CORE (PLANK SUPERMAN RING): por eso la vertical exige categoría PUSH VERTICAL.
  // Quedan afuera SIDE PLANK, REVERSE PLANK, PLANK ROTATION/SHRUGS (otro trabajo) y los PLANK
  // JACK/SKIER (pliométricos, no isométricos).
  plank: {
    measure: "seconds",
    contractions: ["ISO"],
    alternatives: [
      {
        exactNames: [
          "PLANK FLOOR",
          "PLANK SUPERMAN FLOOR",
          "PLANK SUPERMAN RING",
          "PLANK SUPERMAN RINGS",
          "KNEE PLANK SUPERMAN RINGS",
          "PLANK SUPP FLOOR",
        ],
      },
    ],
  },
  // Sentadillas: la ruta PS (pistol squat) cuenta entera, con cualquier nombre (también
  // PS TO BOX), y todo nombre con la palabra SQ, SQUAT o SQUATS. Las exclusiones valen solo para
  // la regla por nombre: JACK y SIDE TOUCH son coordinativos o pliométricos, BOX y BURPEE son
  // saltos y PIKE no es una sentadilla. Las ISO (isométricas) quedan afuera por la contracción.
  squats: {
    measure: "reps",
    contractions: ["CON", "EXC"],
    alternatives: [
      { routes: ["PS"] },
      {
        name: /\b(SQ|SQUAT|SQUATS)\b/,
        excludeName: /JACK|SIDE TOUCH|BOX|BURPEE|PIKE/,
      },
    ],
  },

  // ─── familias de relleno de «Mi semana» y «Mi mes» (2026-12-18) ─────────────────────────────
  // Inventario de nombres en `session_prescriptions` de prod (semanas 1 a 52) del 2026-12-18.

  // Remos: todo nombre con la palabra ROW y categoría PULL HORIZONTAL (rutas OAR y FLR: remos
  // inclinados, horizontales, archer, a la cintura y los remos de front lever). Cuentan CON y EXC;
  // las isométricas quedan afuera por la contracción.
  rows: {
    measure: "reps",
    contractions: ["CON", "EXC"],
    alternatives: [{ categories: ["PULL HORIZONTAL"], name: /\bROW\b/ }],
  },
  // Flexiones: P.U, PUSH UP, PLPU (flexiones de planche) y OAPU (a un brazo, en todas sus
  // variantes: OAPU90, OAPURINGS…), solo categoría PUSH HORIZONTAL (así no entran las pike, que son
  // de vertical). Exclusiones: SCAPULAR es movilidad de escápula y PIKE por las dudas.
  pushUps: {
    measure: "reps",
    contractions: ["CON", "EXC"],
    alternatives: [
      {
        categories: ["PUSH HORIZONTAL"],
        name: /\bP\.U\b|PUSH UP|\bPLPU\b|\bOAPU/,
        excludeName: /SCAPULAR|PIKE/,
      },
    ],
  },
  // Estocadas: la ruta L entera (LUNGE, BULGARIAN LUNGE, LS) y todo nombre con la palabra LUNGE.
  lunges: {
    measure: "reps",
    contractions: ["CON", "EXC"],
    alternatives: [{ routes: ["L"] }, { name: /\bLUNGE\b/ }],
  },
  // Front lever: isométricas con la palabra FL y categoría PULL HORIZONTAL (FL TUCK, ADV TUCK,
  // SUPER ADV, HALF LAYOUT, FULL, BA FL STRADDLE…). Se mide en minutos, como la vertical. Quedan
  // afuera ESC, PRESS y ROW (son tirones, no la posición).
  frontLever: {
    measure: "seconds",
    contractions: ["ISO"],
    alternatives: [
      {
        categories: ["PULL HORIZONTAL"],
        name: /\bFL\b/,
        excludeName: /ESC|PRESS|ROW/,
      },
    ],
  },
} as const satisfies Record<LineFamily, FamilyDefinition>;

export interface PrescriptionRow {
  dayId: string;
  blockId: number;
  role: string;
  formatName: string | null;
  formatParams: unknown;
  exerciseName: string;
  contraction: string;
  reps: number;
  seconds: number;
  route: string | null;
  category: string | null;
}

/** Mayúsculas, sin espacios en los bordes y espacios repetidos colapsados. */
export function normalizeExerciseName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toUpperCase();
}

type ClassifyInput = Pick<
  PrescriptionRow,
  "exerciseName" | "contraction" | "route" | "category"
>;

function alternativeMatches(
  alt: FamilyAlternative,
  name: string,
  route: string,
  category: string,
): boolean {
  if (alt.routes && !alt.routes.includes(route)) return false;
  if (alt.categories && !alt.categories.includes(category)) return false;
  if (alt.name && !alt.name.test(name)) return false;
  if (alt.exactNames && !alt.exactNames.includes(name)) return false;
  if (alt.excludeName && alt.excludeName.test(name)) return false;
  return true;
}

/** Si la prescripción cuenta en esa familia (cada familia por separado, para probar exclusividad). */
export function matchesFamily(family: LineFamily, row: ClassifyInput): boolean {
  const def: FamilyDefinition = EXERCISE_FAMILIES[family];
  if (!def.contractions.includes(row.contraction.trim().toUpperCase())) {
    return false;
  }
  const name = normalizeExerciseName(row.exerciseName);
  const route = (row.route ?? "").trim().toUpperCase();
  const category = (row.category ?? "").trim().toUpperCase();
  return def.alternatives.some((alt) =>
    alternativeMatches(alt, name, route, category),
  );
}

/**
 * Primera familia que coincide, en el orden de `ALL_EXERCISE_FAMILY_ORDER`: las principales ganan
 * siempre, así sumar las de relleno no le saca nada a la tarjeta del año.
 */
export function classifyPrescription(row: ClassifyInput): LineFamily | null {
  for (const family of ALL_EXERCISE_FAMILY_ORDER) {
    if (matchesFamily(family, row)) return family;
  }
  return null;
}

// ─── circuito cooperativo ─────────────────────────────────────────────────────

/**
 * Bloque de circuito cooperativo (cierre grupal de ATHLOS y EPIKOS, `sessions/combos-generator.ts`):
 * por el nombre del formato o por `formatParams.type`.
 */
export function isCooperativeBlock(block: {
  formatName: string | null;
  formatParams: unknown;
}): boolean {
  if (
    block.formatName !== null &&
    normalizeExerciseName(block.formatName) ===
      YEAR_EXERCISE_RULES.cooperativeFormatName
  ) {
    return true;
  }
  const params = block.formatParams;
  if (typeof params === "object" && params !== null && "type" in params) {
    return params.type === YEAR_EXERCISE_RULES.cooperativeFormatType;
  }
  return false;
}

// ─── totales por sesión ───────────────────────────────────────────────────────

const ALTERNATIVE_ROLES: ReadonlySet<string> = ALTERNATIVE_BLOCK_ROLES;
const DEUTEROS_1_ROLE: BlockRole = "DEUTEROS_1";
const DEUTEROS_2_ROLE: BlockRole = "DEUTEROS_2";

function emptyTotals(): FamilyTotals {
  return {
    pullUps: 0,
    vertical: 0,
    plank: 0,
    squats: 0,
    rows: 0,
    pushUps: 0,
    lunges: 0,
    frontLever: 0,
  };
}

function cleanAmount(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

interface BlockTotals {
  role: string;
  totals: FamilyTotals;
}

/** Totales de cada bloque de una sesión, con el cooperativo a la mitad. */
function blockTotalsOf(rows: readonly PrescriptionRow[]): BlockTotals[] {
  const byBlock = new Map<number, BlockTotals>();
  for (const r of rows) {
    let block = byBlock.get(r.blockId);
    if (!block) {
      block = { role: r.role, totals: emptyTotals() };
      byBlock.set(r.blockId, block);
    }
    const family = classifyPrescription(r);
    if (family === null) continue;
    const raw = cleanAmount(
      EXERCISE_FAMILIES[family].measure === "reps" ? r.reps : r.seconds,
    );
    const factor = isCooperativeBlock(r)
      ? YEAR_EXERCISE_RULES.cooperativeFactor
      : 1;
    block.totals[family] += raw * factor;
  }
  return [...byBlock.values()];
}

function addInto(target: FamilyTotals, source: FamilyTotals): void {
  for (const family of ALL_EXERCISE_FAMILY_ORDER) {
    target[family] += source[family];
  }
}

function sumOf(totals: FamilyTotals, families: readonly LineFamily[]): number {
  let sum = 0;
  for (const family of families) sum += totals[family];
  return sum;
}

/**
 * Cuál de los dos Deuteros se cuenta (decisión de Franco del 2026-12-18): el que más suma en las
 * cuatro familias principales; si empatan, el que más suma en las de relleno; si siguen empatados,
 * el primero. Repeticiones y segundos se suman tal cual: es solo para elegir, no se muestra.
 */
export function pickDeuterosBlock(
  first: FamilyTotals,
  second: FamilyTotals,
): FamilyTotals {
  const mainFirst = sumOf(first, EXERCISE_FAMILY_ORDER);
  const mainSecond = sumOf(second, EXERCISE_FAMILY_ORDER);
  if (mainFirst !== mainSecond) return mainFirst > mainSecond ? first : second;
  const extraFirst = sumOf(first, EXTRA_EXERCISE_FAMILY_ORDER);
  const extraSecond = sumOf(second, EXTRA_EXERCISE_FAMILY_ORDER);
  return extraSecond > extraFirst ? second : first;
}

/**
 * Totales por sesión (`dayId`). Descarta los bloques alternativos y, si están los dos Deuteros,
 * cuenta uno solo, el que más suma (`pickDeuterosBlock`, ver la cabecera del archivo).
 */
export function sessionFamilyTotals(
  rows: readonly PrescriptionRow[],
): Map<string, FamilyTotals> {
  const byDay = new Map<string, PrescriptionRow[]>();
  for (const r of rows) {
    const list = byDay.get(r.dayId);
    if (list) list.push(r);
    else byDay.set(r.dayId, [r]);
  }

  const out = new Map<string, FamilyTotals>();
  for (const [dayId, dayRows] of byDay) {
    const blocks = blockTotalsOf(dayRows).filter(
      (b) => !ALTERNATIVE_ROLES.has(b.role),
    );
    const deuteros1 = blocks.find((b) => b.role === DEUTEROS_1_ROLE);
    const deuteros2 = blocks.find((b) => b.role === DEUTEROS_2_ROLE);

    const total = emptyTotals();
    for (const b of blocks) {
      if (b === deuteros1 || b === deuteros2) continue;
      addInto(total, b.totals);
    }
    if (deuteros1 && deuteros2) {
      addInto(total, pickDeuterosBlock(deuteros1.totals, deuteros2.totals));
    } else {
      const only = deuteros1 ?? deuteros2;
      if (only) addInto(total, only.totals);
    }
    out.set(dayId, total);
  }
  return out;
}

// ─── cruce asistencia → plani ─────────────────────────────────────────────────

/**
 * La plani regular: «General» (no especial) y «ROM» (no especial). Verticales, Yoga, Acrobacias,
 * Open Gym y las masterclasses quedan afuera (Open Gym NO es especial en producción: lo saca el
 * nombre).
 */
export function isPlanActivity(name: string, isSpecial: boolean): boolean {
  return (
    isGenericClassActivity(name, isSpecial) ||
    (name.trim() === YEAR_EXERCISE_RULES.planActivityRom && !isSpecial)
  );
}

/** Fila de `completed_sessions`: la foto del nivel del alumno en cada check-in. */
export interface LevelRow {
  date: string;
  level: string;
  dayId: string;
}

const PRESENCIAL_PREFIX = "presencial-";

/**
 * Nivel por fecha: el de la fila cuyo `dayId` empieza con `presencial-` (la foto del check-in);
 * si no hay, el de la primera fila de esa fecha.
 */
export function levelByDate(rows: readonly LevelRow[]): Map<string, string> {
  const out = new Map<string, string>();
  const fromPresencial = new Set<string>();
  for (const r of rows) {
    if (r.dayId.startsWith(PRESENCIAL_PREFIX)) {
      if (!fromPresencial.has(r.date)) {
        out.set(r.date, r.level);
        fromPresencial.add(r.date);
      }
    } else if (!out.has(r.date)) {
      out.set(r.date, r.level);
    }
  }
  return out;
}

/**
 * `dayId` posibles de la sesión de esa fecha para ese nivel, con las mismas funciones que
 * `/sessions`. null si el nivel no existe, si es domingo, o si la fecha cae fuera de las semanas
 * 1..52 (`dateToWeekNumber` recorta y la vuelta ya no coincide).
 */
export function planDayCandidates(
  date: string,
  level: string,
  romDayNumbers: ReadonlySet<number>,
): string[] | null {
  if (!isTrainingLevel(level)) return null;
  const dayName = dateToDayName(date);
  if (dayName === "domingo") return null;
  const week = dateToWeekNumber(date);
  if (weekDayToDate(week, dayName) !== date) return null;
  const isRomDay = romDayNumbers.has(DAY_NAME_TO_NUMBER[dayName]);
  return buildDayIdCandidates(
    true,
    null,
    week,
    dayName,
    effectiveLevelForDay(level, isRomDay),
  );
}

/**
 * Suma las sesiones del año del alumno. `sessions` trae TODA sesión aprobada existente (aun con
 * totales en cero): una fecha sin candidata presente (plani sin cargar, domingo, fuera del
 * calendario) se saltea y no cuenta.
 */
export function exerciseTotalsOf(input: {
  dates: readonly string[];
  levels: ReadonlyMap<string, string>;
  fallbackLevel: string;
  romDayNumbers: ReadonlySet<number>;
  sessions: ReadonlyMap<string, FamilyTotals>;
}): YearExerciseTotals {
  const out = emptyYearExerciseTotals();
  for (const date of new Set(input.dates)) {
    const level = input.levels.get(date) ?? input.fallbackLevel;
    const candidates = planDayCandidates(date, level, input.romDayNumbers);
    if (candidates === null) continue;
    const dayId = candidates.find((c) => input.sessions.has(c));
    if (dayId === undefined) continue;
    const totals = input.sessions.get(dayId);
    if (!totals) continue;
    out.pullUps += totals.pullUps;
    out.verticalSeconds += totals.vertical;
    out.plankSeconds += totals.plank;
    out.squats += totals.squats;
    out.rows += totals.rows;
    out.pushUps += totals.pushUps;
    out.lunges += totals.lunges;
    out.frontLeverSeconds += totals.frontLever;
    out.daysCounted += 1;
  }
  return out;
}
