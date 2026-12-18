// Module: share — líneas «+ de N» de ejercicios: el año (fase 225, plan 14, D-31/D-33) y cualquier
// otra ventana de fechas, como semana y mes (fase 225.1, plan 01, D-15/D-16)
//
// Archivo HOJA: no importa nada. Es lo único de ejercicios que `year-summary-rules.ts` importa
// (plan 15), así el resumen puro no arrastra `session-view.ts` ni `db/schema`. Un test comprueba
// que no tiene ninguna línea `import`. Conserva su nombre aunque sirva a cualquier ventana: la
// función es una sola y lo único que cambia es la escala que se le pasa.

export type ExerciseFamily = "pullUps" | "vertical" | "plank" | "squats";

/** Orden en que salen las líneas de la tarjeta (D-31). */
export const EXERCISE_FAMILY_ORDER: readonly ExerciseFamily[] = [
  "pullUps",
  "vertical",
  "plank",
  "squats",
];

/**
 * Familias de RELLENO de «Mi semana» y «Mi mes» (pedido de Franco del 2026-12-18): cuando alguna
 * de las cuatro principales no llega a su mínimo, los lugares libres se completan con estas, en
 * este orden. El año NO las usa: su tarjeta sigue con las cuatro principales.
 */
export type ExtraExerciseFamily = "rows" | "pushUps" | "lunges" | "frontLever";

export const EXTRA_EXERCISE_FAMILY_ORDER: readonly ExtraExerciseFamily[] = [
  "rows",
  "pushUps",
  "lunges",
  "frontLever",
];

/** Cualquier familia que puede salir en una línea. */
export type LineFamily = ExerciseFamily | ExtraExerciseFamily;

/** Todas las familias, principales primero: es también el orden de la clasificación. */
export const ALL_EXERCISE_FAMILY_ORDER: readonly LineFamily[] = [
  ...EXERCISE_FAMILY_ORDER,
  ...EXTRA_EXERCISE_FAMILY_ORDER,
];

/** Tope de líneas de «Mi semana» y «Mi mes» (una por familia). */
export const PERIOD_MAX_LINES = 4;

/**
 * Escalas de redondeo (D-33, relevamiento §7). Hacia ABAJO: «+ de N» tiene que ser un piso
 * verdadero. Una línea aparece desde el primer escalón (50 repeticiones o 5 minutos).
 */
export const YEAR_EXERCISE_LINE_RULES = {
  repsScale: [
    50, 100, 150, 200, 250, 300, 400, 500, 600, 750, 1000, 1250, 1500, 2000,
    2500, 3000, 4000, 5000,
  ],
  minutesScale: [5, 10, 15, 20, 30, 45, 60, 90, 120],
  /** Cantidad mínima de líneas para que la tarjeta exista (la aplica `buildYearSummary`). */
  minLines: 2,
} as const;

/** Escalones de redondeo de una ventana: repeticiones y minutos, de menor a mayor. */
export interface ExerciseLineScales {
  readonly repsScale: readonly number[];
  readonly minutesScale: readonly number[];
}

/**
 * Escala fina de semana y mes (225.1, D-15): una sola para las dos ventanas. Una línea aparece
 * desde 10 repeticiones o 1 minuto. Desde 150 repeticiones y desde 5 minutos coincide con la del
 * año, hasta el tope de 1000 repeticiones y 120 minutos. SIN `minLines`: en semana y mes una sola
 * línea alcanza y ninguna es válido (D-13).
 */
export const PERIOD_EXERCISE_LINE_RULES = {
  repsScale: [
    10, 15, 20, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 750,
    1000,
  ],
  minutesScale: [1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 90, 120],
} as const satisfies ExerciseLineScales;

/**
 * Montos por sesión: repeticiones para dominadas, sentadillas, remos, flexiones y estocadas;
 * SEGUNDOS para vertical, plancha y front lever. Puede traer medios por el circuito cooperativo.
 */
export type FamilyTotals = Record<LineFamily, number>;

export interface YearExerciseTotals {
  pullUps: number;
  verticalSeconds: number;
  plankSeconds: number;
  squats: number;
  rows: number;
  pushUps: number;
  lunges: number;
  frontLeverSeconds: number;
  /** Fechas que cruzaron con una sesión cargada. */
  daysCounted: number;
}

/** Totales en cero (sin ninguna fecha contada). */
export function emptyYearExerciseTotals(): YearExerciseTotals {
  return {
    pullUps: 0,
    verticalSeconds: 0,
    plankSeconds: 0,
    squats: 0,
    rows: 0,
    pushUps: 0,
    lunges: 0,
    frontLeverSeconds: 0,
    daysCounted: 0,
  };
}

export interface ExerciseLine {
  family: LineFamily;
  unit: "reps" | "minutes";
  atLeast: number;
}

/**
 * La forma JSON de una línea, declarada UNA vez: la usan el esquema de las tarjetas del año
 * (`share/schemas.ts`) y el del aviso de pieza (`communications/schemas.ts`). Cerrada: no cruza
 * nada que no sea familia, unidad y número (225.1, plan 02).
 */
export const EXERCISE_LINE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["family", "unit", "atLeast"],
  properties: {
    family: {
      type: "string",
      enum: [
        "pullUps",
        "vertical",
        "plank",
        "squats",
        "rows",
        "pushUps",
        "lunges",
        "frontLever",
      ],
    },
    unit: { type: "string", enum: ["reps", "minutes"] },
    atLeast: { type: "integer" },
  },
} as const;

/** El mayor escalón <= `value`; null si `value` no llega al primero. */
export function floorToScale(
  value: number,
  scale: readonly number[],
): number | null {
  let best: number | null = null;
  for (const step of scale) {
    if (value >= step) best = step;
  }
  return best;
}

type LineAmount = {
  value: number;
  unit: "reps" | "minutes";
  scale: readonly number[];
};

/** Cuánto hay de cada familia, en la unidad de su línea. */
function lineAmountsOf(
  totals: YearExerciseTotals,
  scales: ExerciseLineScales,
): Record<LineFamily, LineAmount> {
  const reps = (value: number): LineAmount => ({
    value,
    unit: "reps",
    scale: scales.repsScale,
  });
  const minutes = (seconds: number): LineAmount => ({
    value: seconds / 60,
    unit: "minutes",
    scale: scales.minutesScale,
  });
  return {
    pullUps: reps(totals.pullUps),
    vertical: minutes(totals.verticalSeconds),
    plank: minutes(totals.plankSeconds),
    squats: reps(totals.squats),
    rows: reps(totals.rows),
    pushUps: reps(totals.pushUps),
    lunges: reps(totals.lunges),
    frontLever: minutes(totals.frontLeverSeconds),
  };
}

function linesFor(
  families: readonly LineFamily[],
  amounts: Record<LineFamily, LineAmount>,
): ExerciseLine[] {
  const lines: ExerciseLine[] = [];
  for (const family of families) {
    const { value, unit, scale } = amounts[family];
    const atLeast = floorToScale(value, scale);
    if (atLeast !== null) lines.push({ family, unit, atLeast });
  }
  return lines;
}

/**
 * Líneas de las cuatro familias PRINCIPALES que pasan su mínimo, en el orden de
 * `EXERCISE_FAMILY_ORDER`. Devuelve TODAS: la regla de «al menos 2 líneas» (`minLines`) la aplica
 * quien arma la tarjeta. Sin segundo argumento usa la escala del año, igual que siempre. Es la de
 * la tarjeta del año: nunca trae familias de relleno.
 */
export function exerciseLinesOf(
  totals: YearExerciseTotals,
  scales: ExerciseLineScales = YEAR_EXERCISE_LINE_RULES,
): ExerciseLine[] {
  return linesFor(EXERCISE_FAMILY_ORDER, lineAmountsOf(totals, scales));
}

/**
 * Líneas de «Mi semana» y «Mi mes»: primero las principales que pasan su mínimo y, si quedan
 * lugares hasta `PERIOD_MAX_LINES`, las de relleno que pasan el suyo, en el orden de
 * `EXTRA_EXERCISE_FAMILY_ORDER` (pedido de Franco del 2026-12-18).
 */
export function periodExerciseLinesOf(
  totals: YearExerciseTotals,
  scales: ExerciseLineScales = PERIOD_EXERCISE_LINE_RULES,
): ExerciseLine[] {
  const amounts = lineAmountsOf(totals, scales);
  const main = linesFor(EXERCISE_FAMILY_ORDER, amounts);
  const free = Math.max(0, PERIOD_MAX_LINES - main.length);
  const extra = linesFor(EXTRA_EXERCISE_FAMILY_ORDER, amounts).slice(0, free);
  return [...main, ...extra];
}
