// Module: analytics — definiciones de Comunidad (fase 231, T-02)
/**
 * ÚNICA definición de cada cosa de Analíticas → Comunidad: quincenas, grupos,
 * franjas, plan, plataforma, comparación justa y marcas. El servicio, las
 * listas de personas y los tests importan de acá; no se repite nada en SQL
 * suelto (T-02).
 *
 * Módulo puro: sin base de datos, sin reloj, sin log. Las fechas son strings
 * `YYYY-MM-DD` del día local de la sede y se suman con `addDays`; no hay
 * aritmética propia de fechas (D-09: nunca UTC). El "hoy" siempre llega por
 * argumento.
 *
 * D-03 (descartado en el análisis, NO se construye): partir "Da" en núcleo y
 * ocasional, "regaló una sola vez" como grupo y escalas por cantidad de listas
 * abiertas. No existe ninguna función ni constante para eso.
 */

import { daysBetween } from "../subscriptions/month-end";
import { addDays } from "../shared/date-utils";
import type {
  AdjustedRate,
  Comparison,
  GroupKey,
  Mark,
  Quincena,
  Ratio,
} from "./community-types";

// ---------------------------------------------------------------------------
// Constantes
// ---------------------------------------------------------------------------

/** PD-01: las quincenas se cuentan desde este lunes (listas y regalos completos). */
export const FIRST_DATA_QUINCENA = "2026-11-23";

/** PD-01: la primera que se puede elegir, porque todo se compara con la anterior. */
export const FIRST_SELECTABLE_QUINCENA = "2026-12-07";

/** D-01: dos semanas de lunes a domingo. */
export const QUINCENA_DAYS = 14;

/** D-04: "a un paso" pide 3 asistencias o más en la quincena. */
export const NEAR_MIN_ATTENDANCES = 3;

/** D-05: "Mira y nunca recibió" pide 5 asistencias o más en la quincena. */
export const WATCHER_MIN_ATTENDANCES = 5;

/** PD-13: el rasgo "usó la app 8 días o más" de la quincena. */
export const APP_DAYS_TRAIT = 8;

/** PD-13: "3 compañeros habituales": coincidir en 3 clases o más... */
export const HABITUAL_CLASSES = 3;
/** ...con 3 alumnos distintos o más. */
export const HABITUAL_PARTNERS = 3;

/** D-24: "mismo horario" pide 3 asistencias con horario o más... */
export const SAME_TIME_MIN_ATTENDANCES = 3;
/** ...y que el 60 % o más empiece a la misma hora, sin importar el día. */
export const SAME_TIME_SHARE = 0.6;

/** PD-11: el plan es el vigente el octavo día de la quincena (inicio + 7). */
export const PLAN_REFERENCE_OFFSET_DAYS = 7;

// ---------------------------------------------------------------------------
// Grupos (D-02)
// ---------------------------------------------------------------------------

/**
 * D-02: los cuatro grupos, en el orden en que se deciden. `label` es el plural
 * de la pantalla ("Dan"), `singular` el de las listas ("Da") y `definition` la
 * frase de la maqueta.
 */
export const GROUPS = [
  {
    key: "gives",
    label: "Dan",
    singular: "Da",
    definition: "Regalaron Aura al menos una vez",
  },
  {
    key: "watches",
    label: "Miran",
    singular: "Mira",
    definition: "Abrieron la lista de una clase y no regalaron",
  },
  {
    key: "app_only",
    label: "Con app, sin comunidad",
    singular: "Con app, sin comunidad",
    definition: "Abrieron la app, pero ni lista ni regalo",
  },
  {
    key: "no_app",
    label: "Sin app",
    singular: "Sin app",
    definition: "Vinieron y no abrieron la app",
  },
] as const satisfies readonly {
  key: GroupKey;
  label: string;
  singular: string;
  definition: string;
}[];

export interface GroupFacts {
  /** Regaló Aura (regalo vigente de alumno) en la quincena (PD-06). */
  gave: boolean;
  /** Abrió alguna lista de clase en la quincena (PD-07). */
  openedList: boolean;
  /** Abrió la app algún día de la quincena (PD-08). */
  openedApp: boolean;
}

/**
 * D-02 / PD-09: el grupo de una persona que asistió en la quincena. Se decide
 * en este orden y cada persona cae en uno solo: dio -> Da; abrió alguna lista
 * -> Mira; abrió la app -> Con app, sin comunidad; si no, Sin app. Quien dio y
 * no consta que abrió la app es Da (regalar cuenta como abrir la app).
 */
export function groupOf(facts: GroupFacts): GroupKey {
  if (facts.gave) return "gives";
  if (facts.openedList) return "watches";
  if (facts.openedApp) return "app_only";
  return "no_app";
}

/** PD-09: "con app" (B-6) son los tres primeros grupos. */
export function hasAppGroup(group: GroupKey): boolean {
  return group !== "no_app";
}

// ---------------------------------------------------------------------------
// Quincenas (D-01, PD-01, PD-02)
// ---------------------------------------------------------------------------

const MONTH_NAMES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

function dayAndMonth(isoDate: string): { day: number; month: string } {
  const [, monthNumber, day] = isoDate.split("-").map(Number);
  return { day, month: MONTH_NAMES[monthNumber - 1] };
}

/**
 * Etiqueta de una quincena. Mismo mes: "7 al 20 de diciembre". Dos meses:
 * "21 de diciembre al 3 de enero".
 */
export function quincenaLabel(start: string, end: string): string {
  const from = dayAndMonth(start);
  const to = dayAndMonth(end);
  if (from.month === to.month) {
    return `${from.day} al ${to.day} de ${to.month}`;
  }
  return `${from.day} de ${from.month} al ${to.day} de ${to.month}`;
}

/** D-01: la quincena que arranca el lunes `start` (14 días, hasta el domingo). */
export function quincenaFrom(start: string): Quincena {
  const end = addDays(start, QUINCENA_DAYS - 1);
  return { start, end, label: quincenaLabel(start, end) };
}

/** D-01: la quincena inmediatamente anterior. */
export function previousQuincena(quincena: Pick<Quincena, "start">): Quincena {
  return quincenaFrom(addDays(quincena.start, -QUINCENA_DAYS));
}

/** D-19: las dos semanas (lunes a domingo) de la quincena. */
export function weeksOf(
  quincena: Pick<Quincena, "start">,
): [{ start: string; end: string }, { start: string; end: string }] {
  const second = addDays(quincena.start, 7);
  return [
    { start: quincena.start, end: addDays(quincena.start, 6) },
    { start: second, end: addDays(second, 6) },
  ];
}

/** ¿`date` cae dentro del rango, extremos incluidos? */
export function isWithin(
  date: string,
  range: { start: string; end: string },
): boolean {
  return date >= range.start && date <= range.end;
}

/**
 * D-01 / PD-02: las quincenas que se pueden elegir, la más nueva primero.
 * Una quincena está cerrada cuando su último día es ANTERIOR a `today`: el
 * domingo de cierre todavía no se ofrece y el lunes siguiente sí. `today` es el
 * día local más atrasado de las sedes del alcance. Ninguna arranca antes de
 * `FIRST_SELECTABLE_QUINCENA`.
 */
export function closedQuincenas(today: string): Quincena[] {
  const closed: Quincena[] = [];
  let start = FIRST_SELECTABLE_QUINCENA;
  while (addDays(start, QUINCENA_DAYS - 1) < today) {
    closed.push(quincenaFrom(start));
    start = addDays(start, QUINCENA_DAYS);
  }
  return closed.reverse();
}

// ---------------------------------------------------------------------------
// Franjas (D-06)
// ---------------------------------------------------------------------------

/** D-06: asistencias en la quincena: 1-2, 3-4, 5-6 y 7 o más. */
export const ATTENDANCE_BANDS = [
  { key: "1_2", label: "1 a 2", min: 1 },
  { key: "3_4", label: "3 a 4", min: 3 },
  { key: "5_6", label: "5 a 6", min: 5 },
  { key: "7_plus", label: "7 o más", min: 7 },
] as const;

export type AttendanceBandKey = (typeof ATTENDANCE_BANDS)[number]["key"];

/** D-06: la franja de asistencia. Menos de 1 cae en la primera. */
export function attendanceBand(attendances: number): AttendanceBandKey {
  let band: AttendanceBandKey = ATTENDANCE_BANDS[0].key;
  for (const candidate of ATTENDANCE_BANDS) {
    if (attendances >= candidate.min) band = candidate.key;
  }
  return band;
}

/**
 * D-06 / PD-10: antigüedad en días al primer día de la quincena. `listKey`
 * usa estos mismos valores.
 */
export const TENURE_BANDS = [
  { key: "lt1m", label: "Menos de 1 mes", belowDays: 30 },
  { key: "1to3m", label: "1 a 3 meses", belowDays: 90 },
  { key: "3to12m", label: "3 a 12 meses", belowDays: 365 },
  { key: "gt12m", label: "Más de 12 meses", belowDays: null },
] as const;

export type TenureBandKey = (typeof TENURE_BANDS)[number]["key"];

/**
 * PD-10: días entre la fecha más temprana (primera asistencia, o inicio de la
 * primera suscripción que no es de prueba, en cualquier estado) y el primer día
 * de la quincena. Sin ninguna fecha cuenta 0 (menos de 1 mes).
 */
export function tenureDays(
  candidateDates: readonly (string | null)[],
  quincenaStart: string,
): number {
  const known = candidateDates.filter((d): d is string => d !== null).sort();
  if (known.length === 0) return 0;
  return daysBetween(known[0], quincenaStart);
}

/**
 * PD-10: menos de 30 días, menos de 90, menos de 365, 365 o más. Un valor
 * negativo (empezó dentro de la quincena) es menos de 1 mes.
 */
export function tenureBand(days: number): TenureBandKey {
  for (const band of TENURE_BANDS) {
    if (band.belowDays !== null && days < band.belowDays) return band.key;
  }
  return "gt12m";
}

// ---------------------------------------------------------------------------
// Sede de la persona en la quincena (D-10, D-15, PD-05)
// ---------------------------------------------------------------------------

/**
 * PD-05: la sede de más asistencias; si empatan, la de `session_date` más
 * reciente; si siguen empatadas, el id menor. `null` si no asistió.
 */
export function branchOfPeriod(
  attendances: readonly { branchId: number; sessionDate: string }[],
): number | null {
  const byBranch = new Map<number, { count: number; last: string }>();
  for (const row of attendances) {
    const entry = byBranch.get(row.branchId);
    if (!entry) {
      byBranch.set(row.branchId, { count: 1, last: row.sessionDate });
    } else {
      entry.count += 1;
      if (row.sessionDate > entry.last) entry.last = row.sessionDate;
    }
  }
  let best: { branchId: number; count: number; last: string } | null = null;
  for (const [branchId, entry] of byBranch) {
    const wins =
      best === null ||
      entry.count > best.count ||
      (entry.count === best.count && entry.last > best.last) ||
      (entry.count === best.count &&
        entry.last === best.last &&
        branchId < best.branchId);
    if (wins) best = { branchId, ...entry };
  }
  return best === null ? null : best.branchId;
}

// ---------------------------------------------------------------------------
// Plan (D-16, D-17, PD-11)
// ---------------------------------------------------------------------------

/** D-16: las filas del corte por plan. */
export const PLAN_ROWS = [
  { key: "monthly", label: "Mensual" },
  { key: "3to4m", label: "3 a 4 meses" },
  { key: "6m_plus", label: "6 meses o más" },
  { key: "trial", label: "De prueba" },
  { key: "bonus", label: "Bonificado" },
  { key: "wellhub", label: "Wellhub" },
  { key: "none", label: "Sin plan vigente" },
] as const;

export type PlanRowKey = (typeof PLAN_ROWS)[number]["key"];

/** Lo que se necesita de una suscripción para decidir el plan (PD-11). */
export interface PlanSubscription {
  id: number;
  /** Día local `YYYY-MM-DD`. */
  startDate: string;
  /** `end_date`; `null` es sin fin. */
  endDate: string | null;
  status: string;
  /** Día local de la baja (PD-03), solo si `status` es `cancelled`. */
  cancelledOn: string | null;
  durationDays: number;
  isTrial: boolean;
  membershipKind: string;
}

/** PD-11: el día de referencia del plan: el inicio de la quincena más 7. */
export function planReferenceDay(quincenaStart: string): string {
  return addDays(quincenaStart, PLAN_REFERENCE_OFFSET_DAYS);
}

/** PD-11: último día de vigencia (`null`: sin fin) o `undefined` si se descarta. */
function effectiveEnd(sub: PlanSubscription): string | null | undefined {
  let end = sub.endDate;
  if (sub.status === "cancelled" && sub.cancelledOn !== null) {
    // Cancelada el día de inicio o antes: nunca estuvo vigente.
    if (sub.cancelledOn <= sub.startDate) return undefined;
    end = end === null || sub.cancelledOn < end ? sub.cancelledOn : end;
  }
  // Termina antes de empezar: nunca estuvo vigente.
  if (end !== null && end < sub.startDate) return undefined;
  return end;
}

/**
 * PD-11: la suscripción vigente en `day` (inicio <= día <= fin). Si hay varias:
 * mayor `duration_days`, después la que no es de prueba, después el id mayor.
 */
export function subscriptionOn(
  subscriptions: readonly PlanSubscription[],
  day: string,
): PlanSubscription | null {
  let best: PlanSubscription | null = null;
  for (const sub of subscriptions) {
    const end = effectiveEnd(sub);
    if (end === undefined) continue;
    if (sub.startDate > day) continue;
    if (end !== null && end < day) continue;
    if (best === null || beatsInPlan(sub, best)) best = sub;
  }
  return best;
}

function beatsInPlan(a: PlanSubscription, b: PlanSubscription): boolean {
  if (a.durationDays !== b.durationDays) return a.durationDays > b.durationDays;
  if (a.isTrial !== b.isTrial) return !a.isTrial;
  return a.id > b.id;
}

/**
 * PD-11 / D-16 / D-17: la fila del corte por plan. De prueba gana sobre
 * bonificado; después mensual (hasta 31 días), 3 a 4 meses (hasta 120) y 6
 * meses o más. Sin suscripción vigente: Wellhub si alguna asistencia de la
 * quincena lo es, si no Sin plan vigente.
 */
export function planRowOf(
  subscription: PlanSubscription | null,
  hasWellhubAttendance: boolean,
): PlanRowKey {
  if (subscription === null) return hasWellhubAttendance ? "wellhub" : "none";
  if (subscription.isTrial) return "trial";
  if (subscription.membershipKind !== "paga") return "bonus";
  if (subscription.durationDays <= 31) return "monthly";
  if (subscription.durationDays <= 120) return "3to4m";
  return "6m_plus";
}

// ---------------------------------------------------------------------------
// Teléfono (D-11, PD-12)
// ---------------------------------------------------------------------------

export const PLATFORMS = [
  { key: "android", label: "Android" },
  { key: "ios", label: "iPhone" },
  { key: "web", label: "Web" },
  { key: "unknown", label: "Sin dato" },
] as const;

export type PlatformKey = (typeof PLATFORMS)[number]["key"];

function knownPlatform(value: string | null): PlatformKey | null {
  if (value === "android" || value === "ios" || value === "web") return value;
  return null;
}

/**
 * PD-12: la plataforma del último ingreso que la trae; si no, la de sus tokens
 * de avisos cuando es una sola; si no, "sin dato". Una persona con tokens de
 * dos plataformas no se adivina.
 */
export function platformOf(input: {
  loginPlatform: string | null;
  tokenPlatforms: readonly string[];
}): PlatformKey {
  const fromLogin = knownPlatform(input.loginPlatform);
  if (fromLogin !== null) return fromLogin;
  const fromTokens = new Set<PlatformKey>();
  for (const value of input.tokenPlatforms) {
    const known = knownPlatform(value);
    if (known !== null) fromTokens.add(known);
  }
  if (fromTokens.size === 1) return [...fromTokens][0];
  return "unknown";
}

// ---------------------------------------------------------------------------
// Cartel de comunidad (D-04, D-18, PD-13)
// ---------------------------------------------------------------------------

export type ConsentState = "accepted" | "declined" | "unanswered";

/**
 * D-04 / D-18: la respuesta al cartel, leída como está hoy
 * (`member_profiles.community_consent`): `acepto`, `no_acepto` o sin responder.
 */
export function consentOf(value: string | null): ConsentState {
  if (value === "acepto") return "accepted";
  if (value === "no_acepto") return "declined";
  return "unanswered";
}

// ---------------------------------------------------------------------------
// Porcentajes y redondeo (D-25, PD-16)
// ---------------------------------------------------------------------------

/**
 * D-08: "se sostiene" pide al menos 10 puntos, del mismo signo, en las dos
 * quincenas.
 */
export const SUSTAINED_MIN_POINTS = 10;

/**
 * P-10 (22-12): en los cortes de B-6 el umbral baja a 8. Se eligió después de
 * ver los datos de prod (hoy solo Jujuy pasa, con 9,2 y 11,6 puntos), así que
 * se vuelve a mirar con la quincena siguiente: es una constante con nombre
 * justamente para poder cambiarla en un solo lugar.
 */
export const SUSTAINED_MIN_POINTS_CUTS = 8;

/**
 * D-12: con menos de 30 personas en alguno de los grupos que se comparan, en
 * alguna de las dos quincenas, no hay marca: "Son muy pocos".
 */
export const MIN_GROUP_SIZE = 30;

/**
 * PD-16: redondeo mitad hacia arriba. Se suma 1e-9 antes de cortar para que un
 * 1,005 que la coma flotante guarda como 1,00499999... redondee a 1,01. Se
 * redondea por valor absoluto y se conserva el signo (-9,96 es -10,0), y nunca
 * devuelve -0.
 */
export function roundHalfUp(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  const rounded = Math.floor(Math.abs(value) * factor + 0.5 + 1e-9) / factor;
  if (rounded === 0) return 0;
  return value < 0 ? -rounded : rounded;
}

/**
 * P-04 / REQ-13: un porcentaje siempre con su numerador y denominador. `pct`
 * es entero (D-25) y es `null` con denominador 0: no se usa `metricShape`
 * porque devuelve 0 % cuando no hay casos, y "sin casos" no es cero (P-03).
 */
export function ratio(numerator: number, denominator: number): Ratio {
  return {
    numerator,
    denominator,
    pct:
      denominator > 0 ? roundHalfUp((100 * numerator) / denominator, 0) : null,
  };
}

// ---------------------------------------------------------------------------
// Comparación justa por franjas (D-07, D-13, PD-14)
// ---------------------------------------------------------------------------

/**
 * PD-14: compara el grupo `group` con el de comparación `rest` llevando a
 * `rest` a la mezcla de franjas de `group` (D-07, P-05).
 *
 * - Entran las franjas de `group` donde `rest` también tiene gente. Las
 *   personas de `group` en franjas sin nadie de `rest` quedan afuera y se
 *   cuentan en `excluded`.
 * - Tasa de `group`: casos sobre personas de `group` en las franjas que entran.
 * - Tasa de `rest`: el promedio de su tasa por franja, pesado por la cantidad de
 *   `group` en cada una (no su tasa cruda: la mezcla de `rest` puede ser muy
 *   distinta). Su numerador y denominador son sus casos y personas en las
 *   franjas que entran.
 * - `difference` se calcula con las tasas sin redondear y se redondea una sola
 *   vez a un decimal (D-25): 9,96 puntos son 10,0.
 *
 * Es genérica sobre el tipo de persona: `bandOf` dice en qué franja cae (la de
 * asistencia, o asistencia y antigüedad juntas) y `has` si cuenta como caso.
 * Sin ninguna franja en común devuelve `null`.
 */
export function compareAdjusted<T>(
  group: readonly T[],
  rest: readonly T[],
  bandOf: (person: T) => string,
  has: (person: T) => boolean,
): Comparison | null {
  const tally = (people: readonly T[]) => {
    const byBand = new Map<string, { people: number; cases: number }>();
    for (const person of people) {
      const band = bandOf(person);
      const entry = byBand.get(band) ?? { people: 0, cases: 0 };
      entry.people += 1;
      if (has(person)) entry.cases += 1;
      byBand.set(band, entry);
    }
    return byBand;
  };
  const groupBands = tally(group);
  const restBands = tally(rest);

  let weight = 0;
  let groupCases = 0;
  let restPeople = 0;
  let restCases = 0;
  let restWeightedCases = 0;
  let excluded = 0;
  for (const [band, g] of groupBands) {
    const r = restBands.get(band);
    if (r === undefined) {
      excluded += g.people;
      continue;
    }
    weight += g.people;
    groupCases += g.cases;
    restPeople += r.people;
    restCases += r.cases;
    restWeightedCases += (g.people * r.cases) / r.people;
  }
  if (weight === 0) return null;

  const groupRate = (100 * groupCases) / weight;
  const restRate = (100 * restWeightedCases) / weight;
  return {
    group: adjustedRate(groupCases, weight, groupRate),
    rest: adjustedRate(restCases, restPeople, restRate),
    difference: roundHalfUp(groupRate - restRate, 1),
    excluded,
  };
}

function adjustedRate(
  numerator: number,
  denominator: number,
  rate: number,
): AdjustedRate {
  return {
    numerator,
    denominator,
    pct: roundHalfUp(rate, 0),
    pctExact: roundHalfUp(rate, 1),
  };
}

// ---------------------------------------------------------------------------
// Marca (D-08, D-12, P-10, PD-15, PD-16)
// ---------------------------------------------------------------------------

export const MARKS = {
  sustained: { code: "sustained", label: "Se sostiene" },
  not_sustained: { code: "not_sustained", label: "No se sostiene" },
  few: { code: "few", label: "Son muy pocos" },
} as const satisfies Record<Mark["code"], Mark>;

/**
 * La marca de una diferencia entre dos quincenas.
 *
 * - `current` y `previous` son la diferencia en puntos de cada quincena, o
 *   `null` si no hubo ninguna franja comparable (PD-15: también es "Son muy
 *   pocos").
 * - `sizes` son los tamaños de los grupos enteros, antes de excluir franjas, en
 *   las dos quincenas (D-12): alguno menor a `MIN_GROUP_SIZE` es "Son muy
 *   pocos", sea cual sea la diferencia.
 * - Se sostiene si las dos diferencias, ya redondeadas a un decimal (D-25), son
 *   del mismo signo y de al menos `minPoints` puntos. Una en 0 no se sostiene.
 *
 * `minPoints` es obligatorio a propósito: `SUSTAINED_MIN_POINTS` en todo y
 * `SUSTAINED_MIN_POINTS_CUTS` solo en los cortes de B-6. No hay valor por
 * omisión que se pueda olvidar.
 */
export function markOf(input: {
  current: number | null;
  previous: number | null;
  sizes: readonly number[];
  minPoints: number;
}): Mark {
  const { current, previous, sizes, minPoints } = input;
  if (
    current === null ||
    previous === null ||
    sizes.some((size) => size < MIN_GROUP_SIZE)
  ) {
    return MARKS.few;
  }
  const now = roundHalfUp(current, 1);
  const before = roundHalfUp(previous, 1);
  const sameSign = now * before > 0;
  const enough = Math.min(Math.abs(now), Math.abs(before)) >= minPoints;
  return sameSign && enough ? MARKS.sustained : MARKS.not_sustained;
}
