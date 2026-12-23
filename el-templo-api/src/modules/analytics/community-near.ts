// Module: analytics — "a un paso" de Comunidad (fase 231, plan 04)
/**
 * Módulo PURO: arma el bloque B-3 a partir de las fichas ya recortadas por el
 * alcance. Nada de base ni de reloj.
 *
 * Regla de oro (L-02, REQ-03): el NÚMERO es el largo de `membersOfNear` y la
 * LISTA es `membersOfNear`; ningún bloque cuenta por su cuenta.
 *
 * Qué es cada fila (D-04, D-05, PD-17):
 * - `accepted` y `unanswered`: con app, sin comunidad, `NEAR_MIN_ATTENDANCES`
 *   asistencias o más, partidos por el cartel (el de hoy, D-18).
 * - `watchers`: miran, `WATCHER_MIN_ATTENDANCES` o más y nunca recibieron Aura
 *   hasta el cierre de SU quincena (`receivedEver`; lo recibido en la quincena
 *   no alcanza porque puede haber recibido antes).
 * - `declined`: dijeron que no al cartel. Eligieron quedar afuera: va aparte
 *   (`aside`).
 */

import {
  NEAR_MIN_ATTENDANCES,
  WATCHER_MIN_ATTENDANCES,
} from "./community-definitions";
import type { PersonInPeriod } from "./community-people";
import type { NearBlock } from "./community-types";

export type NearKey = NearBlock["rows"][number]["key"];

/** Las cuatro filas, en el orden de la maqueta. Los umbrales salen de las constantes. */
export const NEAR_ROWS = [
  {
    key: "accepted",
    label: "Aceptaron el cartel y no usan comunidad",
    definition: `Vinieron ${NEAR_MIN_ATTENDANCES} o más veces, abren la app, no abrieron listas ni regalaron.`,
    aside: false,
  },
  {
    key: "unanswered",
    label: "Todavía no respondieron el cartel",
    definition: "Lo mismo, pero nunca dijeron si quieren aparecer.",
    aside: false,
  },
  {
    key: "watchers",
    label: "Miran y nunca recibieron Aura",
    definition: `Vinieron ${WATCHER_MIN_ATTENDANCES} o más veces y abren listas, pero nadie les regaló nunca.`,
    aside: false,
  },
  {
    key: "declined",
    label: "Dijeron que no al cartel",
    definition: `Vienen ${NEAR_MIN_ATTENDANCES} o más veces y abren la app. No están a un paso.`,
    aside: true,
  },
] as const satisfies readonly {
  key: NearKey;
  label: string;
  definition: string;
  aside: boolean;
}[];

/** Clave de la lista de una fila: `near.<fila>`. */
export function nearListKey(key: NearKey): string {
  return `near.${key}`;
}

/** ¿Es una fila de "a un paso" que existe? */
export function isNearKey(raw: string): raw is NearKey {
  return NEAR_ROWS.some((row) => row.key === raw);
}

/** B-3: quienes están en la fila `key` en la quincena (la selección que cuenta el número). */
export function membersOfNear(
  people: readonly PersonInPeriod[],
  key: NearKey,
): PersonInPeriod[] {
  return people.filter((person) => {
    switch (key) {
      // Las tres filas del cartel se llaman igual que la respuesta (`ConsentState`).
      case "accepted":
      case "unanswered":
      case "declined":
        return (
          person.group === "app_only" &&
          person.attendances >= NEAR_MIN_ATTENDANCES &&
          person.consent === key
        );
      case "watchers":
        return (
          person.group === "watches" &&
          person.attendances >= WATCHER_MIN_ATTENDANCES &&
          !person.receivedEver
        );
    }
  });
}

/** B-3: las cuatro filas siempre, aunque estén en 0, en las dos quincenas. */
export function buildNear(
  current: readonly PersonInPeriod[],
  previous: readonly PersonInPeriod[],
): NearBlock {
  return {
    rows: NEAR_ROWS.map((row) => ({
      key: row.key,
      label: row.label,
      definition: row.definition,
      aside: row.aside,
      listKey: nearListKey(row.key),
      current: membersOfNear(current, row.key).length,
      previous: membersOfNear(previous, row.key).length,
    })),
  };
}
