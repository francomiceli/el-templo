/**
 * Reglas puras del resumen del año «Mi 2026 en El Templo» (fase 225, plan 01).
 *
 * A partir de filas ya leídas (fechas de sesión, horas de clase, sedes, Aura, registros del día,
 * regalos de Aura y fecha de ingreso) decide qué tarjetas existen para un alumno y con qué HECHOS
 * (números, nunca textos: los textos los arma la app). Sin base de datos, sin zona horaria:
 * todas las fechas son texto 'YYYY-MM-DD' y la aritmética usa `Date.UTC`.
 *
 * Los umbrales viven en `YEAR_SUMMARY_RULES`, `YEAR_PERCENT_RULES` (porcentaje, en
 * `year-percent-rules.ts`) y `YEAR_EXERCISE_LINE_RULES` / `YEAR_EXERCISE_RULES` (ejercicios); el
 * número de cada tarjeta, en `YEAR_CARD_N`. La ruta, la validación del Aura de cada tarjeta y el
 * aviso llaman a esta misma función (`buildYearSummary`), así no pueden divergir.
 *
 * Este archivo sigue puro: de porcentaje y ejercicios importa SOLO las dos hojas sin imports
 * (`year-percent-rules.ts`, `year-exercise-lines.ts`). Nada de base de datos, ni de las
 * lecturas de sesiones y semanas del módulo de sesiones.
 */

import {
  exerciseLinesOf,
  YEAR_EXERCISE_LINE_RULES,
  type ExerciseLine,
  type YearExerciseTotals,
} from "./year-exercise-lines";
import type { YearPercentFacts } from "./year-percent-rules";

/** Año que resume la pieza `year`. Constante del servidor: no crece solo en 2027. */
export const YEAR_SUMMARY_YEAR = 2026;

/** Ventana del año como fechas de texto 'YYYY-MM-DD' (columnas `date` y `varchar`). */
export const YEAR_FIRST_DAY = `${YEAR_SUMMARY_YEAR}-01-01`;
export const YEAR_LAST_DAY = `${YEAR_SUMMARY_YEAR}-12-31`;
/** Ventana de fechas de texto 'YYYY-MM-DD', los dos días incluidos (semana, mes o año). */
export interface DateWindow {
  firstDay: string;
  lastDay: string;
}

/** La ventana del año como `DateWindow`: el año es un caso más de las lecturas por ventana. */
export const YEAR_WINDOW: DateWindow = {
  firstDay: YEAR_FIRST_DAY,
  lastDay: YEAR_LAST_DAY,
};
/** Ventana del año para columnas `timestamp`: [desde, hasta). */
export const YEAR_FROM = `${YEAR_SUMMARY_YEAR}-01-01 00:00:00`;
export const YEAR_TO = `${YEAR_SUMMARY_YEAR + 1}-01-01 00:00:00`;

/**
 * Número de cada tarjeta = orden de pantalla (D-35). El ÚNICO lugar donde se escribe: la validación
 * del Aura y la ruta leen de acá, y la app lo espeja (plan 17) con un test que lo fija.
 */
export const YEAR_CARD_N = {
  training: 1,
  moment: 2,
  percent: 3,
  exercises: 4,
  moreThanTraining: 5,
  general: 6,
} as const;

/** Cantidad de tarjetas (la entrada, n = 0, no cuenta). */
export const YEAR_CARD_COUNT = 6;

/** Ref de la pieza `year`: año*10 + n (n = 0 es la entrada, 1 a 6 son las tarjetas). */
export function yearRef(n: number): number {
  return YEAR_SUMMARY_YEAR * 10 + n;
}

/** Ref de la entrada (presentación o bienvenida). */
export const YEAR_ENTRY_REF = yearRef(0);

/** Umbrales del resumen. Un solo lugar; el orquestador puede ajustarlos. */
export const YEAR_SUMMARY_RULES = {
  /** Sesiones (fechas distintas) mínimas para ver las tarjetas. Debajo: bienvenida. */
  floorSessions: 10,
  /** Semana récord: se informa desde esta cantidad de sesiones en la semana. */
  recordWeekMin: 2,
  /** Día claro: peso mínimo sobre las sesiones. */
  weekdayMinShare: 0.4,
  /** Día claro: sesiones mínimas ese día. */
  weekdayMinCount: 6,
  /** Día claro: ventaja mínima (en sesiones) sobre el segundo día. */
  weekdayMinLead: 2,
  /** Hora grande: peso mínimo sobre las sesiones con hora. */
  hourMinShare: 0.4,
  /** Hora grande: veces mínimas. También es el mínimo de sesiones de una franja. */
  hourMinCount: 5,
  /** Franja: peso mínimo sobre las sesiones con hora. */
  bandMinShare: 0.6,
  /** Franja: sesiones mínimas con hora dentro de la franja (evita «1 sesión a la noche»). */
  bandMinCount: 5,
  /** La mañana termina antes de esta hora. */
  bandMorningBefore: "11:00",
  /** La noche empieza desde esta hora (entre las dos es la tarde). */
  bandNightFrom: "19:00",
  /** Madrugador: clases antes de esta hora. */
  earlyBefore: "08:00",
  /** Nocturno: clases desde esta hora. */
  lateFrom: "20:00",
  /** Madrugador/nocturno: sesiones con hora mínimas. */
  earlyLateMinSessions: 10,
  /** Madrugador/nocturno: peso mínimo sobre las sesiones con hora. */
  earlyLateMinShare: 0.4,
  /** Día en que se importaron los alumnos viejos: su fecha de ingreso no sirve. */
  importDate: "2026-03-16",
  /** Tarjeta general (6): datos extra (además de las sesiones) mínimos para existir. */
  generalMinExtraFacts: 2,
} as const;

/**
 * Tipos del libro de Aura (`aura_transactions.type`) que cuentan como «actividad con Aura» (D-07):
 * lo que el alumno hizo en El Templo además de la asistencia y el entrenamiento en clase.
 * Fácil de cambiar; el plan 02 verifica que los nombres coinciden con el enum real.
 */
export const AURA_ACTIVITY_TYPES = [
  "encuentro",
  "challenge",
  "extra_block",
  "stretch",
  "goal_plan_completion",
  "program_week_completion",
] as const;

// ─── tipos ────────────────────────────────────────────────────────────────────

export interface ClassStart {
  /** 'YYYY-MM-DD' */
  date: string;
  /** 'HH:MM' */
  start: string;
}

export interface YearSummaryInput {
  /** 'YYYY-MM-DD' de `completed_sessions` del año; pueden repetirse. */
  sessionDates: string[];
  /** Hora de inicio de la clase de cada asistencia; puede traer dos filas el mismo día. */
  classStarts: ClassStart[];
  /** 'YYYY-MM-DD' de `users.created_at`. */
  joinedAt: string | null;
  /** 'YYYY-MM-DD' en la zona de la sede. */
  today: string;
  auraEarned: number;
  auraActivities: number;
  checkInDays: number;
  auraGiven: number;
  auraReceived: number;
  /** Porcentaje que más entrenó (plan 13); null si no hay nada que decir o no se leyó. */
  percent: YearPercentFacts | null;
  /** Totales de ejercicios (plan 14); null si no se leyeron. */
  exerciseTotals: YearExerciseTotals | null;
}

export type YearBand = "manana" | "tarde" | "noche";

export interface EarlyLate {
  kind: "early" | "late";
  count: number;
}

export type YearCard =
  | {
      n: 1;
      ref: number;
      sessions: number;
      weeks: number;
      recordWeek: number | null;
    }
  | {
      n: 2;
      ref: number;
      hour: string | null;
      band: YearBand | null;
      /** Sesiones a esa hora, o en esa franja si el hero es franja (D-28). */
      atHeroCount: number;
      /** 0 = lunes … 6 = domingo. */
      weekday: number | null;
      earlyLate: EarlyLate | null;
    }
  | {
      n: 3;
      ref: number;
      branch: { percent: number; name: string } | null;
      all: number | null;
    }
  | {
      n: 4;
      ref: number;
      lines: ExerciseLine[];
    }
  | {
      n: 5;
      ref: number;
      aura: number;
      activities: number | null;
      checkIns: number | null;
      auraGiven: number | null;
      auraReceived: number | null;
    }
  | {
      n: 6;
      ref: number;
      sessions: number;
      weeks: number;
      hour: string | null;
      aura: number | null;
    };

export interface YearSummaryFacts {
  year: number;
  sessions: number;
  reachedFloor: boolean;
  entry: "presentation" | "welcome";
  tenure: { months: number; weeks: number } | null;
  cards: YearCard[];
}

export interface PreferredMoment {
  hour: string | null;
  band: YearBand | null;
  atHeroCount: number;
}

// ─── fechas (texto, sin zona horaria) ─────────────────────────────────────────

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;
const TIME_RE = /^(\d{2}):(\d{2})/;

interface DateParts {
  y: number;
  m: number;
  d: number;
}

function parseDate(text: string): DateParts | null {
  const match = DATE_RE.exec(text);
  if (!match) return null;
  return { y: Number(match[1]), m: Number(match[2]), d: Number(match[3]) };
}

function utcMs(p: DateParts): number {
  return Date.UTC(p.y, p.m - 1, p.d);
}

/** 0 = lunes … 6 = domingo. */
function weekdayOfMs(ms: number): number {
  return (new Date(ms).getUTCDay() + 6) % 7;
}

/** Fechas válidas, sin repetir, en el orden en que aparecen. */
export function distinctDates(dates: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const raw of dates) {
    const parts = parseDate(raw);
    if (parts) seen.add(raw.slice(0, 10));
  }
  return [...seen];
}

/** Clave de la semana lunes a domingo: la fecha de su lunes. Una semana que cruza el año es una sola. */
export function isoWeekKey(date: string): string {
  const parts = parseDate(date);
  if (!parts) return date;
  const ms = utcMs(parts);
  return new Date(ms - weekdayOfMs(ms) * DAY_MS).toISOString().slice(0, 10);
}

/** Semanas distintas con sesión y la mayor cantidad de sesiones en una semana (fechas repetidas cuentan una). */
export function weeksAndRecord(dates: readonly string[]): {
  weeks: number;
  record: number;
} {
  const perWeek = new Map<string, number>();
  for (const date of distinctDates(dates)) {
    const key = isoWeekKey(date);
    perWeek.set(key, (perWeek.get(key) ?? 0) + 1);
  }
  let record = 0;
  for (const count of perWeek.values()) if (count > record) record = count;
  return { weeks: perWeek.size, record };
}

/**
 * Día de la semana favorito si es claro: único primero, con peso y cantidad mínimos y ventaja
 * sobre el segundo. `counts[0]` es el lunes. Devuelve 0 = lunes … 6 = domingo, o null.
 */
export function clearFavoriteWeekday(counts: readonly number[]): number | null {
  const total = counts.reduce((a, b) => a + b, 0);
  if (total <= 0) return null;
  const sorted = counts.map((n, day) => ({ n, day })).sort((a, b) => b.n - a.n);
  const [first, second] = sorted;
  if (!first) return null;
  if (first.n < YEAR_SUMMARY_RULES.weekdayMinCount) return null;
  if (first.n / total < YEAR_SUMMARY_RULES.weekdayMinShare) return null;
  if (second && first.n - second.n < YEAR_SUMMARY_RULES.weekdayMinLead)
    return null;
  return first.day;
}

// ─── horas ────────────────────────────────────────────────────────────────────

/** Una hora de inicio por fecha (si hay dos clases el mismo día gana la primera), 'HH:MM'. */
function startsPerDate(starts: readonly ClassStart[]): string[] {
  const perDate = new Map<string, string>();
  for (const row of starts) {
    if (!parseDate(row.date)) continue;
    const match = TIME_RE.exec(row.start);
    if (!match) continue;
    const start = `${match[1]}:${match[2]}`;
    const date = row.date.slice(0, 10);
    const current = perDate.get(date);
    if (current === undefined || start < current) perDate.set(date, start);
  }
  return [...perDate.values()];
}

function bandOf(start: string): YearBand {
  if (start < YEAR_SUMMARY_RULES.bandMorningBefore) return "manana";
  if (start < YEAR_SUMMARY_RULES.bandNightFrom) return "tarde";
  return "noche";
}

/**
 * Hora grande (la más frecuente si pesa lo mínimo y no empata arriba) o, si no, franja.
 * `atHeroCount` = sesiones (una por fecha) a esa hora, o en esa franja. null si no hay ninguna.
 */
export function preferredHour(
  starts: readonly ClassStart[],
): PreferredMoment | null {
  const list = startsPerDate(starts);
  const total = list.length;
  if (total === 0) return null;

  const perHour = new Map<string, number>();
  for (const start of list) perHour.set(start, (perHour.get(start) ?? 0) + 1);
  const hours = [...perHour.entries()].sort((a, b) => b[1] - a[1]);
  const top = hours[0];
  const second = hours[1];
  if (
    top &&
    top[1] >= YEAR_SUMMARY_RULES.hourMinCount &&
    top[1] / total >= YEAR_SUMMARY_RULES.hourMinShare &&
    (!second || second[1] < top[1])
  ) {
    return { hour: top[0], band: null, atHeroCount: top[1] };
  }

  const perBand = new Map<YearBand, number>();
  for (const start of list) {
    const band = bandOf(start);
    perBand.set(band, (perBand.get(band) ?? 0) + 1);
  }
  const bands = [...perBand.entries()].sort((a, b) => b[1] - a[1]);
  const bestBand = bands[0];
  if (
    bestBand &&
    bestBand[1] >= YEAR_SUMMARY_RULES.bandMinCount &&
    bestBand[1] / total >= YEAR_SUMMARY_RULES.bandMinShare
  ) {
    return { hour: null, band: bestBand[0], atHeroCount: bestBand[1] };
  }
  return null;
}

/** Madrugador o nocturno si pesa lo mínimo con suficientes sesiones con hora; si ambos, el de mayor cuenta. */
export function earlyLateOf(starts: readonly ClassStart[]): EarlyLate | null {
  const list = startsPerDate(starts);
  const total = list.length;
  if (total < YEAR_SUMMARY_RULES.earlyLateMinSessions) return null;
  const early = list.filter((s) => s < YEAR_SUMMARY_RULES.earlyBefore).length;
  const late = list.filter((s) => s >= YEAR_SUMMARY_RULES.lateFrom).length;
  const earlyOk = early / total >= YEAR_SUMMARY_RULES.earlyLateMinShare;
  const lateOk = late / total >= YEAR_SUMMARY_RULES.earlyLateMinShare;
  if (earlyOk && lateOk) {
    return late > early
      ? { kind: "late", count: late }
      : { kind: "early", count: early };
  }
  if (earlyOk) return { kind: "early", count: early };
  if (lateOk) return { kind: "late", count: late };
  return null;
}

// ─── antigüedad ───────────────────────────────────────────────────────────────

/**
 * Meses completos de calendario y semanas completas desde el ingreso. Misma regla de meses que
 * `el-templo-app/src/utils/tenure.ts` (el día del mes se incluye; una fecha futura cuenta 0).
 * null si no hay fecha de ingreso o es la de la importación (no sirve).
 */
export function tenureOf(
  joinedAt: string | null,
  today: string,
): { months: number; weeks: number } | null {
  if (!joinedAt) return null;
  const joined = parseDate(joinedAt);
  const now = parseDate(today);
  if (!joined || !now) return null;
  if (joinedAt.slice(0, 10) === YEAR_SUMMARY_RULES.importDate) return null;

  let months = (now.y - joined.y) * 12 + (now.m - joined.m);
  if (now.d < joined.d) months -= 1;
  if (months < 0) months = 0;
  const weeks = Math.max(
    0,
    Math.floor((utcMs(now) - utcMs(joined)) / (7 * DAY_MS)),
  );
  return { months, weeks };
}

// ─── armado ───────────────────────────────────────────────────────────────────

function positiveOrNull(n: number): number | null {
  return n > 0 ? n : null;
}

/** El alumno llega al piso: fechas distintas válidas >= `floorSessions` (la cuenta de `buildYearSummary`). */
export function reachesFloor(sessionDates: readonly string[]): boolean {
  return distinctDates(sessionDates).length >= YEAR_SUMMARY_RULES.floorSessions;
}

/**
 * Qué lecturas caras hacen falta (T-225-39). Debajo del piso ninguna: no hay tarjetas. Sin `only`
 * (la ruta) las dos. Con `only` (la validación del Aura de UNA tarjeta) solo la de esa tarjeta: las
 * tarjetas 1, 2, 5 y 6 no dependen de ninguna de las dos.
 */
export function yearLoadPlan(
  reachedFloor: boolean,
  only?: number,
): { percent: boolean; exercises: boolean } {
  if (!reachedFloor) return { percent: false, exercises: false };
  if (only === undefined) return { percent: true, exercises: true };
  return {
    percent: only === YEAR_CARD_N.percent,
    exercises: only === YEAR_CARD_N.exercises,
  };
}

export function buildYearSummary(input: YearSummaryInput): YearSummaryFacts {
  const dates = distinctDates(input.sessionDates);
  const sessions = dates.length;
  const tenure = tenureOf(input.joinedAt, input.today);
  const reachedFloor = reachesFloor(input.sessionDates);

  if (!reachedFloor) {
    return {
      year: YEAR_SUMMARY_YEAR,
      sessions,
      reachedFloor,
      entry: "welcome",
      tenure,
      cards: [],
    };
  }

  const cards: YearCard[] = [];
  const { weeks, record } = weeksAndRecord(dates);

  // Tarjeta 1: constancia. Existe siempre que haya piso.
  cards.push({
    n: YEAR_CARD_N.training,
    ref: yearRef(YEAR_CARD_N.training),
    sessions,
    weeks,
    recordWeek: record >= YEAR_SUMMARY_RULES.recordWeekMin ? record : null,
  });

  // Tarjeta 2: mi momento. Existe con hora o franja (D-28).
  const moment = preferredHour(input.classStarts);
  let heroHour: string | null = null;
  if (moment) {
    heroHour = moment.hour;
    const perWeekday = [0, 0, 0, 0, 0, 0, 0];
    for (const date of dates) {
      const parts = parseDate(date);
      if (parts) perWeekday[weekdayOfMs(utcMs(parts))] += 1;
    }
    const heroIsExtreme =
      moment.hour !== null &&
      (moment.hour < YEAR_SUMMARY_RULES.earlyBefore ||
        moment.hour >= YEAR_SUMMARY_RULES.lateFrom);
    cards.push({
      n: YEAR_CARD_N.moment,
      ref: yearRef(YEAR_CARD_N.moment),
      hour: moment.hour,
      band: moment.band,
      atHeroCount: moment.atHeroCount,
      weekday: clearFavoriteWeekday(perWeekday),
      // Una hora grande extrema ya dice el mismo número en «sesiones a las 7».
      earlyLate: heroIsExtreme ? null : earlyLateOf(input.classStarts),
    });
  }

  // Tarjeta 3: porcentaje que más entrenó. Existe si hay algún porcentaje dentro del 50% (D-30).
  if (input.percent) {
    cards.push({
      n: YEAR_CARD_N.percent,
      ref: yearRef(YEAR_CARD_N.percent),
      branch: input.percent.branch,
      all: input.percent.all,
    });
  }

  // Tarjeta 4: ejercicios. Existe con al menos dos líneas (D-33).
  if (input.exerciseTotals) {
    const lines = exerciseLinesOf(input.exerciseTotals);
    if (lines.length >= YEAR_EXERCISE_LINE_RULES.minLines) {
      cards.push({
        n: YEAR_CARD_N.exercises,
        ref: yearRef(YEAR_CARD_N.exercises),
        lines,
      });
    }
  }

  // Tarjeta 5: más que entrenar. Existe con Aura ganada; los demás datos solo si existen (D-34).
  if (input.auraEarned > 0) {
    cards.push({
      n: YEAR_CARD_N.moreThanTraining,
      ref: yearRef(YEAR_CARD_N.moreThanTraining),
      aura: input.auraEarned,
      activities: positiveOrNull(input.auraActivities),
      checkIns: positiveOrNull(input.checkInDays),
      auraGiven: positiveOrNull(input.auraGiven),
      auraReceived: positiveOrNull(input.auraReceived),
    });
  }

  // Tarjeta 6: la general. Sesiones + al menos 2 datos entre semanas, hora y Aura (D-08, D-29).
  const aura = positiveOrNull(input.auraEarned);
  const extras = [weeks >= 1, heroHour !== null, aura !== null].filter(
    Boolean,
  ).length;
  if (extras >= YEAR_SUMMARY_RULES.generalMinExtraFacts) {
    cards.push({
      n: YEAR_CARD_N.general,
      ref: yearRef(YEAR_CARD_N.general),
      sessions,
      weeks,
      hour: heroHour,
      aura,
    });
  }

  return {
    year: YEAR_SUMMARY_YEAR,
    sessions,
    reachedFloor,
    entry: "presentation",
    tenure,
    cards,
  };
}
