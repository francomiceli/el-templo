// Module: analytics — ficha de cada alumno en una quincena (fase 231, plan 02)
/**
 * Módulo PURO: arma, a partir de lo que leyó `community-loader.ts`, la ficha de
 * cada alumno que asistió en una quincena. Todos los bloques de la pantalla
 * (grupos, movimiento, a un paso, cortes) y todas sus listas salen de estas
 * fichas: si el número y la lista usan la misma ficha, cuadran solos (L-02).
 *
 * Toda regla viene de `community-definitions.ts` (T-02): acá no hay umbrales,
 * franjas ni fechas propias, solo se combinan las funciones de ese módulo.
 */

import { addDays } from "../shared/date-utils";
import { branchOfPeriod, groupOf, isWithin } from "./community-definitions";
import type { CommunityDataset } from "./community-loader";
import type { GroupKey, Quincena, Scope } from "./community-types";

/**
 * La ficha de un alumno que asistió en la quincena. Todo se mide en esa
 * quincena salvo `everOpenedApp` y `receivedEver`, que miran hacia atrás.
 */
export interface PersonInPeriod {
  userId: number;
  name: string;
  /** Cantidad de asistencias en la quincena (PD-04). */
  attendances: number;
  /** Sede de la persona EN la quincena (PD-05), no la de ficha (T-231-04). */
  branchId: number;
  /** La calle (P-08). Vacío solo si la sede no existe (no debería pasar). */
  branchName: string;
  /** País de la sede de la quincena; vacío si la sede no existe. */
  country: string;
  group: GroupKey;
  /**
   * Abrió la app algún día DENTRO de la quincena (PD-09). No es lo mismo que
   * `everOpenedApp`: alguien que la abrió hace meses y no en estas dos semanas
   * tiene `hasApp` falso y `everOpenedApp` verdadero.
   */
  hasApp: boolean;
  /** Días distintos de la quincena en que abrió la app (PD-08). */
  appDays: number;
  /** Filas de lista abierta que cuentan en la quincena (PD-07). */
  listOpens: number;
  /** Regalos vigentes de alumno dados en la quincena, por fecha de clase. */
  giftsGiven: number;
  /** Regalos vigentes recibidos de un compañero en la quincena. */
  receivedPeer: number;
  /** Regalos vigentes recibidos de un profe en la quincena. */
  receivedCoach: number;
  /**
   * Recibió algún regalo (de compañero o de profe) hasta el último día de la
   * quincena, sin límite hacia atrás (D-05).
   */
  receivedEver: boolean;
  /**
   * D-21: abrió la app alguna vez hasta el día siguiente al cierre de la
   * quincena (la primera apertura según PD-08, sin límite hacia atrás).
   */
  everOpenedApp: boolean;
}

/**
 * PD-24 / T-231-04: ¿la persona entra en el alcance pedido? Compara la sede de
 * la persona EN LA QUINCENA y su país, nunca la sede de ficha. Es la única
 * función que decide: los bloques y las listas no repiten este filtro.
 */
export function inScope(
  person: Pick<PersonInPeriod, "branchId" | "country">,
  scope: Pick<Scope, "branchId" | "country">,
): boolean {
  if (scope.branchId !== null && person.branchId !== scope.branchId) {
    return false;
  }
  if (scope.country !== null && person.country !== scope.country) {
    return false;
  }
  return true;
}

function increment(counts: Map<number, number>, key: number): void {
  counts.set(key, (counts.get(key) ?? 0) + 1);
}

/**
 * Las fichas de los alumnos con al menos una asistencia en `period` (D-02).
 * Cada uno cae en exactamente un grupo (REQ-01), así que la suma de los cuatro
 * es el total.
 */
export function buildPeriodPeople(
  dataset: CommunityDataset,
  period: Quincena,
): Map<number, PersonInPeriod> {
  const visits = new Map<number, CommunityDataset["attendances"]>();
  for (const attendance of dataset.attendances) {
    if (!isWithin(attendance.sessionDate, period)) continue;
    const rows = visits.get(attendance.userId) ?? [];
    rows.push(attendance);
    visits.set(attendance.userId, rows);
  }

  // PD-06: dado y recibido, siempre por fecha de clase dentro del período. Los
  // regalos cargados solo por `created_at` quedan afuera acá.
  const given = new Map<number, number>();
  const receivedPeer = new Map<number, number>();
  const receivedCoach = new Map<number, number>();
  for (const gift of dataset.gifts) {
    if (!isWithin(gift.sessionDate, period)) continue;
    if (gift.kind === "alumno") {
      increment(given, gift.giverUserId);
      increment(receivedPeer, gift.receiverUserId);
    } else {
      increment(receivedCoach, gift.receiverUserId);
    }
  }

  // PD-07: la fila cuenta si alguno de los dos días de apertura cae adentro.
  const listOpens = new Map<number, number>();
  for (const open of dataset.listOpens) {
    if (isWithin(open.firstDay, period) || isWithin(open.lastDay, period)) {
      increment(listOpens, open.userId);
    }
  }

  const everOpenedLimit = addDays(period.end, 1);
  const people = new Map<number, PersonInPeriod>();
  for (const [userId, rows] of visits) {
    const member = dataset.members.get(userId);
    if (member === undefined) continue;

    const branchId = branchOfPeriod(rows);
    if (branchId === null) continue;
    const branch = dataset.branches.get(branchId);

    let appDays = 0;
    for (const day of dataset.appDays.get(userId) ?? []) {
      if (isWithin(day, period)) appDays += 1;
    }

    const giftsGiven = given.get(userId) ?? 0;
    const listCount = listOpens.get(userId) ?? 0;
    const firstGift = dataset.firstGiftReceived.get(userId);
    const firstApp = dataset.firstAppDay.get(userId);

    people.set(userId, {
      userId,
      name: member.name,
      attendances: rows.length,
      branchId,
      branchName: branch?.name ?? "",
      country: branch?.country ?? "",
      group: groupOf({
        gave: giftsGiven > 0,
        openedList: listCount > 0,
        openedApp: appDays > 0,
      }),
      hasApp: appDays > 0,
      appDays,
      listOpens: listCount,
      giftsGiven,
      receivedPeer: receivedPeer.get(userId) ?? 0,
      receivedCoach: receivedCoach.get(userId) ?? 0,
      receivedEver: firstGift !== undefined && firstGift <= period.end,
      everOpenedApp: firstApp !== undefined && firstApp <= everOpenedLimit,
    });
  }
  return people;
}
