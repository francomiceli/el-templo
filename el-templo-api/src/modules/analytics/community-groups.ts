// Module: analytics — grupos y movimiento de Comunidad (fase 231, plan 03)
/**
 * Módulo PURO: arma los bloques B-1 (grupos) y B-2 (movimiento) a partir de las
 * fichas de `community-people.ts`. Nada de base ni de reloj.
 *
 * Regla de oro (L-02, REQ-03): el NÚMERO es el largo de la selección y la LISTA
 * es la selección. Las dos salen de `membersOfGroup` y `membersOfMove`; ningún
 * bloque cuenta por su cuenta.
 *
 * El alcance (sede y país) ya vino aplicado por quien llama, con `inScope`:
 * acá no se vuelve a decidir.
 */

import { GROUPS, ratio } from "./community-definitions";
import type { PersonInPeriod } from "./community-people";
import type { GroupKey, GroupsBlock, MovementBlock } from "./community-types";

/**
 * Las personas de las dos quincenas, ya recortadas por el alcance.
 *
 * - `current` y `previous`: quienes asistieron en cada quincena dentro del
 *   alcance, cada una por la sede de SU quincena (PD-24).
 * - `previousByUser`: la ficha de la quincena anterior SIN recorte, solo para
 *   mirar de qué grupo venía quien hoy está en el alcance (PD-18: con sede
 *   elegida manda la sede de la quincena actual). Nunca se lista.
 */
export interface ScopedPeople {
  current: readonly PersonInPeriod[];
  previous: readonly PersonInPeriod[];
  previousByUser: ReadonlyMap<number, PersonInPeriod>;
}

/** Clave de la lista de un grupo: `group.<grupo>`. */
export function groupListKey(group: GroupKey): string {
  return `group.${group}`;
}

/** Clave de la lista de una celda del movimiento: `move.<antes>.<ahora>`. */
export function moveListKey(from: GroupKey, to: GroupKey): string {
  return `move.${from}.${to}`;
}

/** B-1: quienes están en el grupo `key` en la quincena (la selección que cuenta el número). */
export function membersOfGroup(
  people: readonly PersonInPeriod[],
  key: GroupKey,
): PersonInPeriod[] {
  return people.filter((person) => person.group === key);
}

/**
 * B-2 (PD-18): quienes asistieron en las dos quincenas, estuvieron en `from` en
 * la anterior y están en `to` en la actual. Devuelve la ficha de la quincena
 * ACTUAL: es la que muestra la lista (sede y asistencias de hoy).
 */
export function membersOfMove(
  current: readonly PersonInPeriod[],
  previousByUser: ReadonlyMap<number, PersonInPeriod>,
  from: GroupKey,
  to: GroupKey,
): PersonInPeriod[] {
  return current.filter(
    (person) =>
      person.group === to && previousByUser.get(person.userId)?.group === from,
  );
}

/** B-1: los cuatro grupos, cada uno sobre quienes asistieron, en las dos quincenas. */
export function buildGroups(people: ScopedPeople): GroupsBlock {
  const attended = {
    current: people.current.length,
    previous: people.previous.length,
  };
  return {
    attended,
    items: GROUPS.map((group) => ({
      key: group.key,
      label: group.label,
      definition: group.definition,
      listKey: groupListKey(group.key),
      current: ratio(
        membersOfGroup(people.current, group.key).length,
        attended.current,
      ),
      previous: ratio(
        membersOfGroup(people.previous, group.key).length,
        attended.previous,
      ),
    })),
  };
}

/**
 * B-2: quién pasó de qué grupo a cuál, entre quienes asistieron en las dos
 * quincenas. `moved` es la suma de las celdas fuera de la diagonal sobre el
 * total de la tabla.
 */
export function buildMovement(people: ScopedPeople): MovementBlock {
  let total = 0;
  let moved = 0;
  const rows = GROUPS.map((from) => {
    const cells = GROUPS.map((to) => {
      const count = membersOfMove(
        people.current,
        people.previousByUser,
        from.key,
        to.key,
      ).length;
      total += count;
      if (from.key !== to.key) moved += count;
      return {
        key: to.key,
        label: to.label,
        count,
        listKey: moveListKey(from.key, to.key),
      };
    });
    return {
      key: from.key,
      label: from.label,
      total: cells.reduce((sum, cell) => sum + cell.count, 0),
      cells,
    };
  });
  return { moved: ratio(moved, total), rows };
}
