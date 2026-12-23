// Module: analytics — rasgos de quienes dan contra quienes miran (fase 231, plan 04)
/**
 * Módulo PURO: arma el bloque B-1 (qué separa a los que dan de los que miran) a
 * partir de las fichas ya recortadas por el alcance.
 *
 * - P-05 / D-07: Da y Mira se comparan dentro de la misma franja de asistencia y
 *   antigüedad (`compareAdjusted`). Una persona de Da en una franja donde nadie
 *   mira queda en `excluded`.
 * - D-08: la marca sale de `markOf` con `SUSTAINED_MIN_POINTS`. Los tamaños que
 *   mira son los de los dos grupos ENTEROS, en las dos quincenas (D-12): si
 *   alguno tiene menos de `MIN_GROUP_SIZE`, TODAS las filas dicen "Son muy
 *   pocos" y siguen mostrando sus números.
 * - PD-15: un rasgo sin ninguna franja comparable en alguna quincena no se
 *   muestra.
 */

import {
  APP_DAYS_TRAIT,
  HABITUAL_PARTNERS,
  SUSTAINED_MIN_POINTS,
  compareAdjusted,
  markOf,
} from "./community-definitions";
import { membersOfGroup } from "./community-groups";
import type { PersonInPeriod } from "./community-people";
import type { TraitsBlock } from "./community-types";

/** P-05: la franja en la que se compara es asistencia y antigüedad juntas. */
export function bandByAttendanceAndTenure(person: PersonInPeriod): string {
  return `${person.attendanceBand}|${person.tenureBand}`;
}

/** D-13: en el corte por antigüedad la franja es solo la de asistencia. */
export function bandByAttendance(person: PersonInPeriod): string {
  return person.attendanceBand;
}

/**
 * Los ocho rasgos en el orden de la maqueta (PD-13). `has` mira solo la ficha:
 * los umbrales ya los aplicó `community-people.ts` con las constantes.
 */
export const TRAITS = [
  {
    key: "received_peer",
    label: "Recibió Aura de un compañero",
    has: (person: PersonInPeriod) => person.receivedPeer > 0,
  },
  {
    key: "photo",
    label: "Tiene foto aprobada",
    has: (person: PersonInPeriod) => person.hasPhoto,
  },
  {
    key: "received_coach",
    label: "Recibió Aura de un profe",
    has: (person: PersonInPeriod) => person.receivedCoach > 0,
  },
  {
    key: "app_8_days",
    label: `Abrió la app ${APP_DAYS_TRAIT} días o más`,
    has: (person: PersonInPeriod) => person.manyAppDays,
  },
  {
    key: "accepted",
    label: "Aceptó el cartel de comunidad",
    has: (person: PersonInPeriod) => person.consent === "accepted",
  },
  {
    key: "habitual_3",
    label: `Tiene ${HABITUAL_PARTNERS} o más compañeros habituales`,
    has: (person: PersonInPeriod) => person.habitualPartners,
  },
  {
    key: "same_time",
    label: "Va casi siempre al mismo horario",
    has: (person: PersonInPeriod) => person.sameTime,
  },
  {
    key: "push",
    label: "Tiene notificaciones activas",
    has: (person: PersonInPeriod) => person.hasToken,
  },
] as const satisfies readonly {
  key: string;
  label: string;
  has: (person: PersonInPeriod) => boolean;
}[];

/**
 * B-1: los rasgos de quienes dan contra los de quienes miran. Los que se
 * sostienen van primero y el resto en el orden de la maqueta (el orden de
 * `Array.sort` es estable).
 */
export function buildTraits(
  current: readonly PersonInPeriod[],
  previous: readonly PersonInPeriod[],
): TraitsBlock {
  const givesNow = membersOfGroup(current, "gives");
  const givesBefore = membersOfGroup(previous, "gives");
  const watchesNow = membersOfGroup(current, "watches");
  const watchesBefore = membersOfGroup(previous, "watches");
  const sizes = [
    givesNow.length,
    givesBefore.length,
    watchesNow.length,
    watchesBefore.length,
  ];

  const rows: TraitsBlock["rows"] = [];
  for (const trait of TRAITS) {
    const now = compareAdjusted(
      givesNow,
      watchesNow,
      bandByAttendanceAndTenure,
      trait.has,
    );
    const before = compareAdjusted(
      givesBefore,
      watchesBefore,
      bandByAttendanceAndTenure,
      trait.has,
    );
    if (now === null || before === null) continue;
    rows.push({
      key: trait.key,
      label: trait.label,
      current: now,
      previous: before,
      mark: markOf({
        current: now.difference,
        previous: before.difference,
        sizes,
        minPoints: SUSTAINED_MIN_POINTS,
      }),
    });
  }
  rows.sort(
    (a, b) =>
      Number(b.mark.code === "sustained") - Number(a.mark.code === "sustained"),
  );

  return {
    gives: { current: givesNow.length, previous: givesBefore.length },
    watches: { current: watchesNow.length, previous: watchesBefore.length },
    rows,
  };
}
