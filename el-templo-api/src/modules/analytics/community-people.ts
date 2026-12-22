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
import { isWellhubAttendanceSource } from "../shared/wellhub-sources";
import {
  APP_DAYS_TRAIT,
  HABITUAL_CLASSES,
  HABITUAL_PARTNERS,
  SAME_TIME_MIN_ATTENDANCES,
  SAME_TIME_SHARE,
  attendanceBand,
  branchOfPeriod,
  consentOf,
  groupOf,
  isWithin,
  planReferenceDay,
  planRowOf,
  platformOf,
  subscriptionOn,
  tenureBand,
  tenureDays,
  type AttendanceBandKey,
  type ConsentState,
  type PlanRowKey,
  type PlatformKey,
  type TenureBandKey,
} from "./community-definitions";
import type { CommunityBranch, CommunityDataset } from "./community-loader";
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
  /** Franja de asistencias de la quincena (D-06). */
  attendanceBand: AttendanceBandKey;
  /** Franja de antigüedad al primer día de la quincena (PD-10): puede cambiar de una quincena a otra. */
  tenureBand: TenureBandKey;
  /** Fila del corte por plan: el plan vigente el octavo día de la quincena (D-16). */
  planRow: PlanRowKey;
  /** Teléfono por persona (D-11). */
  platform: PlatformKey;
  /** Respuesta al cartel, leída como está hoy (D-18). */
  consent: ConsentState;
  /** Foto aprobada, hoy (D-18). */
  hasPhoto: boolean;
  /** Tiene algún token de avisos, hoy (D-18). */
  hasToken: boolean;
  /** Abrió la app APP_DAYS_TRAIT días o más dentro de la quincena. */
  manyAppDays: boolean;
  /** Coincidió en HABITUAL_CLASSES clases o más con HABITUAL_PARTNERS alumnos distintos o más (PD-13). */
  habitualPartners: boolean;
  /** SAME_TIME_SHARE o más de sus asistencias empiezan a la misma hora, sin importar el día (D-24). */
  sameTime: boolean;
}

/**
 * Las fichas de TODOS los alumnos de cada quincena, sin recortar por alcance.
 * Los bloques que cuentan asistencias (vuelta y embudos, plan 05) buscan acá la
 * ficha de quien asistió: una asistencia puede ser de alguien cuya sede de la
 * quincena es otra, y en el mapa recortado esa persona no estaría.
 */
export interface PeriodFichas {
  current: Map<number, PersonInPeriod>;
  previous: Map<number, PersonInPeriod>;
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

/** Dónde se cuenta a una persona a los efectos del alcance: su sede y el país de esa sede. */
export type Place = Pick<PersonInPeriod, "branchId" | "country">;

/**
 * PD-24: la sede por la que entra una persona en los bloques que no salen de
 * las asistencias (compartir y encuentros). Quien asistió en la quincena entra
 * por la sede de la quincena (PD-05); quien no asistió, por su sede de ficha.
 * La arma la fachada una vez y la reciben los dos embudos.
 */
export type PlaceOf = (userId: number, homeBranchId: number) => Place;

export function placeResolver(
  fichas: ReadonlyMap<number, PersonInPeriod>,
  branches: ReadonlyMap<number, CommunityBranch>,
): PlaceOf {
  return (userId, homeBranchId) => {
    const ficha = fichas.get(userId);
    if (ficha !== undefined) {
      return { branchId: ficha.branchId, country: ficha.country };
    }
    return {
      branchId: homeBranchId,
      country: branches.get(homeBranchId)?.country ?? "",
    };
  };
}

type Visit = CommunityDataset["attendances"][number];

/**
 * PD-13: los alumnos con tres compañeros habituales. Se calcula una vez por
 * quincena a partir de las clases (mismo horario y misma fecha; una visita sin
 * horario no cuenta) y no comparando cada par de personas: por cada clase se
 * suma una coincidencia entre quienes estuvieron. Solo cuentan alumnos (el
 * cargador no trae otra cosa).
 */
function habitualPartnersOf(visits: Map<number, Visit[]>): Set<number> {
  const classes = new Map<string, Set<number>>();
  for (const [userId, rows] of visits) {
    for (const row of rows) {
      if (row.scheduleId === null) continue;
      const key = `${row.scheduleId}|${row.sessionDate}`;
      const attendees = classes.get(key) ?? new Set<number>();
      attendees.add(userId);
      classes.set(key, attendees);
    }
  }
  const together = new Map<number, Map<number, number>>();
  for (const attendees of classes.values()) {
    for (const a of attendees) {
      const partners = together.get(a) ?? new Map<number, number>();
      for (const b of attendees) {
        if (a !== b) partners.set(b, (partners.get(b) ?? 0) + 1);
      }
      together.set(a, partners);
    }
  }
  const habitual = new Set<number>();
  for (const [userId, partners] of together) {
    let count = 0;
    for (const classesTogether of partners.values()) {
      if (classesTogether >= HABITUAL_CLASSES) count += 1;
    }
    if (count >= HABITUAL_PARTNERS) habitual.add(userId);
  }
  return habitual;
}

/** D-24: con suficientes asistencias con horario, la mayoría empieza a la misma hora. */
function hasSameTime(rows: readonly Visit[]): boolean {
  const byTime = new Map<string, number>();
  let withTime = 0;
  for (const row of rows) {
    if (row.startTime === null) continue;
    withTime += 1;
    byTime.set(row.startTime, (byTime.get(row.startTime) ?? 0) + 1);
  }
  if (withTime < SAME_TIME_MIN_ATTENDANCES) return false;
  const most = Math.max(...byTime.values());
  return most / withTime >= SAME_TIME_SHARE;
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
  const visits = new Map<number, Visit[]>();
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

  const habitual = habitualPartnersOf(visits);
  // D-16: no se usa `membershipInEffectSql` (shared/membership.ts) porque mira
  // "hoy" y acá hace falta el plan de un día pasado.
  const referenceDay = planReferenceDay(period.start);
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
      attendanceBand: attendanceBand(rows.length),
      tenureBand: tenureBand(
        tenureDays(
          [member.firstAttendanceDate, member.firstPaidSubscriptionStart],
          period.start,
        ),
      ),
      planRow: planRowOf(
        subscriptionOn(member.subscriptions, referenceDay),
        rows.some((row) => isWellhubAttendanceSource(row.source)),
      ),
      platform: platformOf({
        loginPlatform: member.loginPlatform,
        tokenPlatforms: member.tokenPlatforms,
      }),
      consent: consentOf(member.consent),
      hasPhoto: member.hasApprovedPhoto,
      hasToken: member.hasToken,
      manyAppDays: appDays >= APP_DAYS_TRAIT,
      habitualPartners: habitual.has(userId),
      sameTime: hasSameTime(rows),
    });
  }
  return people;
}
