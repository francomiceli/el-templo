// Module: analytics — vuelta por función de Comunidad (fase 231, plan 05)
/**
 * Módulo PURO: arma el bloque B-4 ("¿qué función hace volver?") a partir del
 * dataset del cargador y de las fichas de las dos quincenas. Nada de base ni
 * de reloj.
 *
 * D-19 / PD-19:
 * - Vuelta: de quienes asistieron las DOS semanas de la quincena y usaron la
 *   función la primera, cuántos la usaron también la segunda.
 * - Dejó: de quienes la usaron en la quincena anterior (alguna de sus dos
 *   semanas) y asistieron las dos semanas de esta, cuántos no la usaron en
 *   ninguna.
 *
 * Cada columna filtra por la sede de la persona EN la quincena de esa columna
 * (la de la anterior para "anterior", la de la actual para "actual" y para
 * "dejó"). La ficha sale del mapa completo de esa quincena y `inScope` decide.
 *
 * Qué es "usó la función en una semana" (único lugar: `usedInWeek`):
 * - Lista: alguna fila con la primera o la última apertura en la semana (PD-07).
 * - Regalar: un regalo vigente de alumno cuya CLASE cae en la semana (PD-06).
 *
 * Compartir, encuentros, Ágora y Olimpo todavía no se miden (REQ-07): salen
 * con su razón de `UNMEASURED` y los tres valores en null, nunca en cero.
 */

import { isWithin, ratio, weeksOf } from "./community-definitions";
import type { CommunityDataset } from "./community-loader";
import { inScope, type PeriodFichas } from "./community-people";
import { unmeasured } from "./community-unmeasured";
import type { ComebackBlock, Ratio, Scope } from "./community-types";

type Week = { start: string; end: string };
type Feature = "list" | "gift";

/** Días por persona, armados una sola vez (T-231-17: sin consultas ni recorridos por persona). */
function pushDay(
  days: Map<number, string[]>,
  userId: number,
  day: string,
): void {
  const list = days.get(userId) ?? [];
  list.push(day);
  days.set(userId, list);
}

function buildUsage(dataset: CommunityDataset) {
  const attended = new Map<number, string[]>();
  for (const row of dataset.attendances) {
    pushDay(attended, row.userId, row.sessionDate);
  }
  const used: Record<Feature, Map<number, string[]>> = {
    list: new Map(),
    gift: new Map(),
  };
  // PD-07: las dos aperturas conocidas de la fila cuentan por separado.
  for (const open of dataset.listOpens) {
    pushDay(used.list, open.userId, open.firstDay);
    pushDay(used.list, open.userId, open.lastDay);
  }
  // PD-06: regalar es lo que da un alumno, por la fecha de la clase.
  for (const gift of dataset.gifts) {
    if (gift.kind === "alumno") {
      pushDay(used.gift, gift.giverUserId, gift.sessionDate);
    }
  }
  const inWeek = (days: string[] | undefined, week: Week): boolean =>
    days !== undefined && days.some((day) => isWithin(day, week));
  return {
    attendedInWeek: (userId: number, week: Week): boolean =>
      inWeek(attended.get(userId), week),
    /** El único lugar que decide si la persona usó la función esa semana. */
    usedInWeek: (feature: Feature, userId: number, week: Week): boolean =>
      inWeek(used[feature].get(userId), week),
  };
}

const FEATURES = [
  { key: "list", label: "Mirar la lista de la clase", feature: "list" },
  { key: "gift", label: "Regalar Aura", feature: "gift" },
] as const;

const NOT_MEASURED = [
  { key: "share", label: "Compartir", reason: "comeback.share" },
  { key: "encuentros", label: "Encuentros", reason: "comeback.encuentros" },
  { key: "agora", label: "Ágora", reason: "comeback.agora" },
  { key: "olimpo", label: "Olimpo", reason: "comeback.olimpo" },
] as const;

/** B-4: las seis funciones, en el orden de la maqueta. */
export function buildComeback(
  dataset: CommunityDataset,
  fichas: PeriodFichas,
  scope: Pick<Scope, "branchId" | "country">,
): ComebackBlock {
  const { attendedInWeek, usedInWeek } = buildUsage(dataset);
  const [currentFirst, currentSecond] = weeksOf(dataset.periods.current);
  const [previousFirst, previousSecond] = weeksOf(dataset.periods.previous);

  const idsIn = (people: PeriodFichas["current"]): number[] =>
    [...people.values()]
      .filter((person) => inScope(person, scope))
      .map((person) => person.userId);
  const currentIds = idsIn(fichas.current);
  const previousIds = idsIn(fichas.previous);

  /** D-19: sobre quienes asistieron las dos semanas, la usaron en la primera y repitieron en la segunda. */
  const repeated = (
    feature: Feature,
    ids: readonly number[],
    first: Week,
    second: Week,
  ): Ratio => {
    let base = 0;
    let again = 0;
    for (const userId of ids) {
      if (!attendedInWeek(userId, first) || !attendedInWeek(userId, second)) {
        continue;
      }
      if (!usedInWeek(feature, userId, first)) continue;
      base += 1;
      if (usedInWeek(feature, userId, second)) again += 1;
    }
    return ratio(again, base);
  };

  /** D-19: la usaron en la quincena anterior, asistieron las dos semanas de esta y no la usaron. */
  const dropped = (feature: Feature): Ratio => {
    let base = 0;
    let left = 0;
    for (const userId of currentIds) {
      if (
        !usedInWeek(feature, userId, previousFirst) &&
        !usedInWeek(feature, userId, previousSecond)
      ) {
        continue;
      }
      if (
        !attendedInWeek(userId, currentFirst) ||
        !attendedInWeek(userId, currentSecond)
      ) {
        continue;
      }
      base += 1;
      if (
        !usedInWeek(feature, userId, currentFirst) &&
        !usedInWeek(feature, userId, currentSecond)
      ) {
        left += 1;
      }
    }
    return ratio(left, base);
  };

  return {
    rows: [
      ...FEATURES.map((row) => ({
        key: row.key,
        label: row.label,
        measured: true as const,
        reason: null,
        since: null,
        current: repeated(row.feature, currentIds, currentFirst, currentSecond),
        previous: repeated(
          row.feature,
          previousIds,
          previousFirst,
          previousSecond,
        ),
        dropped: dropped(row.feature),
      })),
      ...NOT_MEASURED.map((row) => ({
        key: row.key,
        label: row.label,
        ...unmeasured(row.reason),
        current: null,
        previous: null,
        dropped: null,
      })),
    ],
  };
}
