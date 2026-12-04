/**
 * Reglas puras de El comienzo (fase 222.1, plan 01): quién la ve, qué sección está abierta y qué
 * pasa al leer una. Sin base de datos, sin reloj y sin imports de `accionables/` (las fechas se
 * comparan como strings `YYYY-MM-DD`).
 *
 * - D-04: las secciones van de a una y en orden; la siguiente se abre con una clase más.
 * - D-11: la ve quien tiene rol `member` y una fecha de inicio desde la fecha de corte.
 * - D-12: un rol distinto de `member` o un alumno sin fecha de inicio no la ve.
 * - D-13: el profe ve el avance de "Tu camino empieza acá" ("Tu camino 3/7 · último: Tu semana").
 * - DP-2: la k+1 se abre con una clase más que cuando se leyó la k; la I está lista de entrada.
 * - DP-4: la fecha de corte sale de `tenant_settings` (`comienzo.desde`); sin ella nadie la ve.
 * - DP-6: leer la V con `skipMusculos` deja 6 leídas (la VI "Tus músculos" se saltea).
 * - DP-10: el número del profe es la cantidad de secciones leídas.
 * - 222.1-13: el profe ve también el nombre del último capítulo leído y "Tu camino completo ✓".
 */

export const COMIENZO_SECTION_COUNT = 7;
/** "Tus músculos". */
export const COMIENZO_MUSCULOS_SECTION = 6;
/** Leer esta sección con `skipMusculos` saltea la de los músculos (DP-6). */
export const COMIENZO_SKIP_FROM_SECTION = 5;
export const COMIENZO_DESDE_SETTING_KEY = "comienzo.desde";

/**
 * La fecha de corte guardada: `YYYY-MM-DD` de un día real (recorta espacios). Cualquier otra cosa
 * (vacío, mal formada, "2026-02-30") → null.
 */
export function parseComienzoDesde(
  raw: string | null | undefined,
): string | null {
  if (raw === null || raw === undefined) return null;
  const value = raw.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return value;
}

/** D-11, D-12, DP-4: rol `member` e inicio igual o posterior a la fecha de corte. */
export function isComienzoEligible(i: {
  role: string | null;
  firstStartDate: string | null;
  desde: string | null;
}): boolean {
  return (
    i.role === "member" &&
    i.desde !== null &&
    i.firstStartDate !== null &&
    i.firstStartDate >= i.desde
  );
}

export interface ComienzoProgressInput {
  readCount: number;
  /** Clases contadas cuando se leyó la última sección; null se toma como 0. */
  classesAtLastRead: number | null;
  classesNow: number;
}

export interface ComienzoProgress {
  /** 0 a 7 (se acota: negativo → 0, más de 7 → 7, no entero → piso). */
  readCount: number;
  /** La sección pendiente (readCount + 1); null si terminó. */
  current: number | null;
  /** La pendiente ya se puede leer. */
  currentReady: boolean;
  /** Leyó las 7. */
  completed: boolean;
}

/** D-04 / DP-2: qué sección está pendiente y si ya se abrió. */
export function resolveComienzoProgress(
  i: ComienzoProgressInput,
): ComienzoProgress {
  const floored = Number.isFinite(i.readCount) ? Math.floor(i.readCount) : 0;
  const readCount = Math.min(Math.max(floored, 0), COMIENZO_SECTION_COUNT);
  if (readCount >= COMIENZO_SECTION_COUNT) {
    return { readCount, current: null, currentReady: false, completed: true };
  }
  const currentReady =
    readCount === 0 || i.classesNow > (i.classesAtLastRead ?? 0);
  return { readCount, current: readCount + 1, currentReady, completed: false };
}

export type ComienzoReadDecision =
  /** La sección ya estaba leída. */
  | { kind: "already-read" }
  /** Fuera de 1 a 7, no entera o posterior a la pendiente: nunca avanza. */
  | { kind: "ahead" }
  /** Es la pendiente pero todavía no se abrió. */
  | { kind: "locked" }
  | { kind: "advance"; newReadCount: number; completes: boolean };

/** Qué hacer cuando el alumno termina de leer `section` (T-222.1-02: nunca avanza de más). */
export function decideComienzoRead(
  p: ComienzoProgress,
  section: number,
  skipMusculos: boolean,
): ComienzoReadDecision {
  if (
    !Number.isInteger(section) ||
    section < 1 ||
    section > COMIENZO_SECTION_COUNT
  ) {
    return { kind: "ahead" };
  }
  if (section <= p.readCount) return { kind: "already-read" };
  if (p.current === null || section > p.current) return { kind: "ahead" };
  if (!p.currentReady) return { kind: "locked" };
  const newReadCount =
    skipMusculos && section === COMIENZO_SKIP_FROM_SECTION
      ? COMIENZO_MUSCULOS_SECTION
      : section;
  return {
    kind: "advance",
    newReadCount,
    completes: newReadCount === COMIENZO_SECTION_COUNT,
  };
}

/**
 * Títulos de los 7 capítulos, en orden (el 1.º es el I). Copia de `COMIENZO_STEP_TEXTS[n].title`
 * de `el-templo-app/src/modules/guia/comienzo-content.ts`: la API no puede importar de la app, y
 * `test/unit/comienzo-titles-app.test.ts` comprueba que las dos listas coinciden.
 */
export const COMIENZO_STEP_TITLES: readonly string[] = [
  "Tu app",
  "Cómo es una clase",
  "Tu semana",
  "Niveles y rutas",
  "Los formatos",
  "Tus músculos",
  "El Aura y la comunidad",
];

/**
 * D-13 / DP-10 / 222.1-13: lo que ve el profe junto al alumno nuevo.
 *   0 leídas → "Tu camino 0/7"; 1 a 6 → "Tu camino 3/7 · último: Tu semana"; 7 → "Tu camino completo ✓".
 * El "último" es el capítulo número `readCount`: con la anatomía apagada la app saltea la VI y el
 * contador pasa de 5 a 6, así que se ve "Tus músculos" aunque el alumno no la haya abierto (no hay
 * dato para distinguirlo).
 */
export function comienzoProfeLabel(readCount: number): string {
  const floored = Number.isFinite(readCount) ? Math.floor(readCount) : 0;
  const n = Math.min(Math.max(floored, 0), COMIENZO_SECTION_COUNT);
  if (n === COMIENZO_SECTION_COUNT) return "Tu camino completo ✓";
  if (n === 0) return `Tu camino 0/${COMIENZO_SECTION_COUNT}`;
  return `Tu camino ${n}/${COMIENZO_SECTION_COUNT} · último: ${COMIENZO_STEP_TITLES[n - 1]}`;
}
