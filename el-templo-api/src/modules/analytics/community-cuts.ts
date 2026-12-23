// Module: analytics — cortes por sede, antigüedad, plan y teléfono (fase 231, plan 04)
/**
 * Módulo PURO: arma el bloque B-6 a partir de las fichas ya recortadas por el
 * alcance. Entre quienes tienen app (los tres primeros grupos), cada fila
 * mezcla los grupos y compara el % que da contra el resto.
 *
 * - D-13 / PD-25: el resto son los alumnos con app, en el mismo alcance, con
 *   otro valor en esa dimensión. El corte por antigüedad se ajusta solo por
 *   asistencia; los demás, por asistencia y antigüedad.
 * - P-10: la marca pide `SUSTAINED_MIN_POINTS_CUTS`, no `SUSTAINED_MIN_POINTS`.
 * - PD-15: `few` es verdadero exactamente cuando la marca es "Son muy pocos"
 *   (algún grupo con menos de `MIN_GROUP_SIZE`, o sin franja comparable en
 *   alguna quincena) y entonces `comparison` es null en las dos quincenas.
 * - Se muestran las filas con gente en la quincena actual, aunque la anterior
 *   no la tuviera; una sede sin gente hoy no aparece aunque la tuviera antes.
 * - Nada de esto mira fuera de las fichas que recibe: la sede de otro alcance
 *   no existe acá (T-231-11), así que `membersOfCut` de una sede ajena es vacío.
 *
 * Regla de oro (L-02, REQ-03): el NÚMERO es el largo de `membersOfCut` y la
 * LISTA es `membersOfCut`.
 */

import {
  PLAN_ROWS,
  PLATFORMS,
  SUSTAINED_MIN_POINTS_CUTS,
  TENURE_BANDS,
  compareAdjusted,
  hasAppGroup,
  markOf,
  ratio,
} from "./community-definitions";
import { membersOfGroup } from "./community-groups";
import type { PersonInPeriod } from "./community-people";
import {
  bandByAttendance,
  bandByAttendanceAndTenure,
} from "./community-traits";
import type {
  Comparison,
  CutPeriod,
  CutsBlock,
  Scope,
} from "./community-types";

export type CutDimension = CutsBlock["dimensions"][number]["key"];

/** D-11: el teléfono es un dato por persona y su historia es corta. */
const PLATFORM_NOTE =
  "Es un dato por persona: el del último ingreso a la app. Se guarda desde el 16 de diciembre, con la versión 1.11.0; antes se usa el teléfono donde recibe avisos.";

/** Valores de una dimensión que no es la sede: una lista cerrada de las definiciones. */
const FIXED_VALUES: Record<
  Exclude<CutDimension, "branch">,
  readonly { key: string; label: string }[]
> = {
  tenure: TENURE_BANDS,
  plan: PLAN_ROWS,
  platform: PLATFORMS,
};

/** Las cuatro dimensiones en el orden de la pantalla. */
const DIMENSIONS = [
  {
    key: "branch",
    label: "Sede",
    note: null,
    valueOf: (person: PersonInPeriod) => String(person.branchId),
    bandOf: bandByAttendanceAndTenure,
  },
  {
    key: "tenure",
    label: "Antigüedad",
    note: null,
    valueOf: (person: PersonInPeriod) => person.tenureBand,
    bandOf: bandByAttendance,
  },
  {
    key: "plan",
    label: "Plan",
    note: null,
    valueOf: (person: PersonInPeriod) => person.planRow,
    bandOf: bandByAttendanceAndTenure,
  },
  {
    key: "platform",
    label: "Teléfono",
    note: PLATFORM_NOTE,
    valueOf: (person: PersonInPeriod) => person.platform,
    bandOf: bandByAttendanceAndTenure,
  },
] as const satisfies readonly {
  key: CutDimension;
  label: string;
  note: string | null;
  valueOf: (person: PersonInPeriod) => string;
  bandOf: (person: PersonInPeriod) => string;
}[];

function dimensionOf(key: CutDimension): (typeof DIMENSIONS)[number] {
  const found = DIMENSIONS.find((dimension) => dimension.key === key);
  if (found === undefined) throw new Error(`Dimensión desconocida: ${key}`);
  return found;
}

/** Clave de la lista de una fila: `cut.<dimensión>.<valor>` (el valor de sede es su id). */
export function cutListKey(dimension: CutDimension, value: string): string {
  return `cut.${dimension}.${value}`;
}

/** ¿Es una dimensión de corte que existe? */
export function isCutDimension(raw: string): raw is CutDimension {
  return DIMENSIONS.some((dimension) => dimension.key === raw);
}

/**
 * ¿Es `value` un valor posible de la dimensión? La sede es un id entero sin
 * ceros a la izquierda (no se valida contra el alcance: una sede ajena da lista
 * vacía); las otras, uno de las listas de `community-definitions.ts`.
 */
export function isCutValue(dimension: CutDimension, value: string): boolean {
  if (dimension === "branch") {
    return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));
  }
  return FIXED_VALUES[dimension].some((candidate) => candidate.key === value);
}

/** Los alumnos con app: los tres primeros grupos (PD-09). */
function withApp(people: readonly PersonInPeriod[]): PersonInPeriod[] {
  return people.filter((person) => hasAppGroup(person.group));
}

/** B-6: quienes tienen app y están en la fila (`dimension`, `value`) en la quincena. */
export function membersOfCut(
  people: readonly PersonInPeriod[],
  dimension: CutDimension,
  value: string,
): PersonInPeriod[] {
  const { valueOf } = dimensionOf(dimension);
  return withApp(people).filter((person) => valueOf(person) === value);
}

/** PD-25: el resto, con app y con otro valor en la dimensión. */
function restOfCut(
  people: readonly PersonInPeriod[],
  dimension: CutDimension,
  value: string,
): PersonInPeriod[] {
  const { valueOf } = dimensionOf(dimension);
  return withApp(people).filter((person) => valueOf(person) !== value);
}

/** Lo que dice una fila de una quincena: su mezcla y la comparación cruda. */
function periodOf(
  group: readonly PersonInPeriod[],
  comparison: Comparison | null,
): CutPeriod {
  const total = group.length;
  return {
    total,
    gives: ratio(membersOfGroup(group, "gives").length, total),
    watches: ratio(membersOfGroup(group, "watches").length, total),
    appOnly: ratio(membersOfGroup(group, "app_only").length, total),
    comparison,
  };
}

function rowOf(
  dimension: (typeof DIMENSIONS)[number],
  value: string,
  label: string,
  current: readonly PersonInPeriod[],
  previous: readonly PersonInPeriod[],
): CutsBlock["dimensions"][number]["rows"][number] {
  const groupNow = membersOfCut(current, dimension.key, value);
  const groupBefore = membersOfCut(previous, dimension.key, value);
  const restNow = restOfCut(current, dimension.key, value);
  const restBefore = restOfCut(previous, dimension.key, value);
  const isGiver = (person: PersonInPeriod) => person.group === "gives";
  const now = compareAdjusted(groupNow, restNow, dimension.bandOf, isGiver);
  const before = compareAdjusted(
    groupBefore,
    restBefore,
    dimension.bandOf,
    isGiver,
  );
  const mark = markOf({
    current: now?.difference ?? null,
    previous: before?.difference ?? null,
    sizes: [
      groupNow.length,
      groupBefore.length,
      restNow.length,
      restBefore.length,
    ],
    minPoints: SUSTAINED_MIN_POINTS_CUTS,
  });
  const few = mark.code === "few";
  return {
    key: value,
    label,
    listKey: cutListKey(dimension.key, value),
    few,
    current: periodOf(groupNow, few ? null : now),
    previous: periodOf(groupBefore, few ? null : before),
    mark,
  };
}

/**
 * B-6: las filas de cada dimensión. Con una sede elegida no hay dimensión
 * `branch` (todas las filas serían la misma). `current` y `previous` ya vienen
 * recortadas por el alcance: el país y la sede no se vuelven a decidir acá.
 */
export function buildCuts(
  current: readonly PersonInPeriod[],
  previous: readonly PersonInPeriod[],
  scope: Pick<Scope, "branchId">,
): CutsBlock {
  const dimensions: CutsBlock["dimensions"] = [];
  for (const dimension of DIMENSIONS) {
    if (dimension.key === "branch" && scope.branchId !== null) continue;
    const rows = candidatesOf(dimension.key, current)
      .map((candidate) =>
        rowOf(dimension, candidate.key, candidate.label, current, previous),
      )
      .filter((row) => row.current.total > 0);
    dimensions.push({
      key: dimension.key,
      label: dimension.label,
      note: dimension.note,
      rows,
    });
  }
  return { dimensions };
}

/**
 * Los valores posibles de la dimensión, en el orden de la pantalla: las sedes
 * que tienen gente hoy, por nombre; las demás, el orden de las definiciones.
 */
function candidatesOf(
  dimension: CutDimension,
  current: readonly PersonInPeriod[],
): { key: string; label: string }[] {
  if (dimension !== "branch") return [...FIXED_VALUES[dimension]];
  const byId = new Map<string, string>();
  for (const person of withApp(current)) {
    byId.set(String(person.branchId), person.branchName);
  }
  return [...byId.entries()]
    .map(([key, label]) => ({ key, label }))
    .sort(
      (a, b) =>
        a.label.localeCompare(b.label, "es") || Number(a.key) - Number(b.key),
    );
}
