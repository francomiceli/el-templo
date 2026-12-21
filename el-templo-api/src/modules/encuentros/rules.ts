// Module: encuentros — reglas puras (fase 219, plan 02)
//
// Todo lo que se puede decidir sin base de datos vive acá: validación de fechas
// y horas, cupo y lista de espera, monto de Aura, cambios visibles para los
// anotados, ventanas de los avisos y formato de fechas en español. Sin db, sin
// fastify y sin reloj propio: la hora actual y "hoy" entran siempre por parámetro.
//
// Decisiones que implementa:
// - D-05: en modo "Asisto" un domingo es una fecha válida.
// - D-06: sin cupo nadie queda afuera, no hay lista de espera.
// - D-13 / DP-13 / DP-14: con cupo lleno, "Asisto" rechaza; la lista de espera
//   es un pedido explícito del alumno y solo aplica si de verdad no hay lugar.
// - D-16 / D-27: el Aura de un encuentro va de 0 a 5 y arranca en 1.
// - D-28: en modo reservable cada fecha cae el día de la semana del horario
//   (lunes a sábado, Reservas no abre los domingos).
// - D-29: cada grupo tiene de 1 a 6 fechas distintas y ninguna pasada.
// - DP-26 / DP-27: último llamado 3 días antes y recordatorio el día anterior,
//   ambos a las 10:00 de la zona del encuentro.
// - DP-31: los cambios de fecha, hora o lugar se acumulan sin repetirse.

import { addDays, buildClassDateTime } from "../shared/date-utils";

// ── Constantes ──

export const MAX_DATES_PER_GROUP = 6;
export const AURA_MIN = 0;
export const AURA_MAX = 5;
export const AURA_DEFAULT = 1;
export const CAPACITY_MAX = 999;
/** Largo máximo del título y del cuerpo propios de un aviso push (mig 0374). */
export const PUSH_TITLE_MAX = 65;
export const PUSH_BODY_MAX = 180;
/** Tope del formulario de un borrador (largo del JSON) y del nombre que se lista. */
export const DRAFT_FORM_MAX_CHARS = 20000;
export const DRAFT_TITLE_MAX = 80;

/** `reference_type` de los movimientos de Aura; `reference_id` = id de la inscripción. */
export const ENCUENTRO_AURA_REFERENCE = {
  asisto: "encuentro_asisto",
  baja: "encuentro_baja",
} as const;

/** Prefijo, dentro del R2 propio, de las portadas subidas por el admin. */
export const ENCUENTRO_COVER_PREFIX = "encuentros/portadas";

/** Dibujos de portada que trae la app (D-14). */
export const COVER_KEYS = ["luces", "sierra", "playa", "templo"] as const;
export type CoverKey = (typeof COVER_KEYS)[number];

/** Hora local de la zona del encuentro a la que salen recordatorio y último llamado. */
export const ENCUENTRO_PUSH_LOCAL_TIME = "10:00";
export const LAST_CALL_DAYS_BEFORE = 3;
export const LAST_CALL_MIN_LEAD_HOURS = 48;
/** Sin cupo, "pocos anotados" son menos de esta cantidad (DP-26). */
export const LAST_CALL_FEW_WITHOUT_CAPACITY = 10;
/** Un reservable a más de estos días no muestra la lista de quiénes van (DP-22). */
export const MEMBER_LIST_MAX_DAYS_AHEAD = 31;
export const ADMIN_RANGE_MAX_DAYS = 62;
/** Cuántos encuentros próximos trae Ágora como máximo (DP-18). Más no entran en una fila que se desliza. */
export const AGORA_UPCOMING_LIMIT = 30;
/** Hace cuántos días como máximo empezó un encuentro que Ágora muestra como pasado (Propuesta 11). */
export const AGORA_PAST_DAYS = 30;
/** Cuántos encuentros pasados muestra Ágora como máximo (Propuesta 11). */
export const AGORA_PAST_LIMIT = 5;

// ── Tipos ──

export type EncuentroMode = "asisto" | "reservable";
export type WhoCanJoin = "activos" | "todos";
export type ChangedField = "fecha" | "hora" | "lugar";
export type AttendDecision = "asiste" | "espera" | "lleno";

/** Lo que define "dónde y cuándo" para detectar cambios visibles (DP-31). */
export interface EncuentroWhereWhen {
  date: string;
  startTime: string;
  branchId: number | null;
  placeName: string | null;
  placeAddress: string | null;
}

// ── Fechas y horas ──

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Día de la semana ISO de una fecha `YYYY-MM-DD`: lunes 1 a domingo 7. */
export function isoWeekday(date: string): number {
  const dow = new Date(date + "T12:00:00Z").getUTCDay();
  return dow === 0 ? 7 : dow;
}

/**
 * Valida el conjunto de fechas de un grupo. Devuelve el mensaje en español del
 * primer problema o `null` si todo está bien. Orden: vacío, tope, repetidas,
 * pasada, domingo en reservable, día del horario.
 */
export function validateEncuentroDates(input: {
  dates: string[];
  today: string;
  mode: EncuentroMode;
  scheduleDayOfWeek: number | null;
}): string | null {
  const { dates, today, mode, scheduleDayOfWeek } = input;
  if (dates.length === 0) return "Elegí al menos una fecha.";
  if (dates.length > MAX_DATES_PER_GROUP) {
    return `Llegaste al tope de ${MAX_DATES_PER_GROUP} fechas.`;
  }
  if (new Set(dates).size !== dates.length) return "Hay fechas repetidas.";
  if (dates.some((d) => d < today)) {
    return "No se puede elegir una fecha pasada.";
  }
  if (mode === "reservable") {
    if (dates.some((d) => isoWeekday(d) === 7)) {
      return "Reservas no abre los domingos.";
    }
    if (
      scheduleDayOfWeek !== null &&
      dates.some((d) => isoWeekday(d) !== scheduleDayOfWeek)
    ) {
      return "Todas las fechas tienen que caer el día del horario.";
    }
  }
  return null;
}

/** Valida hora de inicio y de llegada (`HH:MM`). La llegada es opcional. */
export function validateTimes(
  start: string,
  arrival: string | null | undefined,
): string | null {
  if (!TIME_RE.test(start)) return "Hora inválida.";
  if (arrival === null || arrival === undefined || arrival === "") return null;
  if (!TIME_RE.test(arrival)) return "Hora inválida.";
  if (arrival >= start) {
    return "La hora de llegada tiene que ser antes de la de inicio.";
  }
  return null;
}

/** Instante UTC en que empieza el encuentro (hora de pared de su zona). */
export function startInstant(
  date: string,
  startTime: string,
  tz: string,
): Date {
  return buildClassDateTime(date, startTime, tz);
}

/** `true` desde la hora de inicio inclusive. */
export function hasStarted(
  now: Date,
  date: string,
  startTime: string,
  tz: string,
): boolean {
  return now.getTime() >= startInstant(date, startTime, tz).getTime();
}

// ── Cupo y quién puede anotarse ──

/**
 * Qué pasa cuando alguien toca el botón. Sin cupo siempre asiste (D-06). Con
 * cupo lleno, "Asisto" rechaza (`lleno`) y el pedido explícito de la lista de
 * espera la concede (DP-13). Con lugar, asiste aunque haya pedido la lista (DP-14).
 */
export function decideAttend(input: {
  capacity: number | null;
  going: number;
  wantsWaitlist: boolean;
}): AttendDecision {
  const { capacity, going, wantsWaitlist } = input;
  if (capacity === null || going < capacity) return "asiste";
  return wantsWaitlist ? "espera" : "lleno";
}

/** Cuántos de la lista de espera pasan a "asiste" cuando se libera lugar. */
export function slotsToPromote(input: {
  capacity: number | null;
  going: number;
  waiting: number;
}): number {
  const { capacity, going, waiting } = input;
  if (waiting <= 0) return 0;
  if (capacity === null) return waiting;
  return Math.max(0, Math.min(waiting, capacity - going));
}

/** D-10: con "solo activos", quien no tiene `users.status = 'activo'` no se anota. */
export function canJoin(input: {
  whoCanJoin: WhoCanJoin;
  userStatus: string;
}): boolean {
  return input.whoCanJoin === "todos" || input.userStatus === "activo";
}

/** Lugar que se muestra: el nombre libre si lo hay, si no el de la sede. */
export function placeLabel(input: {
  branchName: string | null;
  placeName: string | null;
}): string {
  return input.placeName ?? input.branchName ?? "";
}

// ── Cambios visibles (DP-31) ──

const CHANGED_ORDER: ChangedField[] = ["fecha", "hora", "lugar"];

/** Campos que cambiaron entre dos versiones; "lugar" = sede, nombre o dirección. */
export function diffChangedFields(
  before: EncuentroWhereWhen,
  after: EncuentroWhereWhen,
): ChangedField[] {
  const changed: ChangedField[] = [];
  if (before.date !== after.date) changed.push("fecha");
  if (before.startTime !== after.startTime) changed.push("hora");
  if (
    before.branchId !== after.branchId ||
    (before.placeName ?? null) !== (after.placeName ?? null) ||
    (before.placeAddress ?? null) !== (after.placeAddress ?? null)
  ) {
    changed.push("lugar");
  }
  return changed;
}

/** Junta cambios sin repetir, siempre en orden fecha, hora, lugar. */
export function mergeChangedFields(
  prev: ChangedField[] | null | undefined,
  next: ChangedField[],
): ChangedField[] {
  const all = new Set<ChangedField>([...(prev ?? []), ...next]);
  return CHANGED_ORDER.filter((f) => all.has(f));
}

// ── Portadas ──

/** `true` solo para URLs del R2 propio bajo `encuentros/portadas/` (T-219-08). */
export function isOwnCoverUrl(url: string, base: string): boolean {
  if (!base) return false;
  const normalizedBase = base.replace(/\/+$/, "");
  return url.startsWith(`${normalizedBase}/${ENCUENTRO_COVER_PREFIX}/`);
}

// ── Ventanas de avisos (DP-26, DP-27) ──

/** Recordatorio: el día anterior a las 10:00 de la zona del encuentro. */
export function reminderSendAt(date: string, tz: string): Date {
  return buildClassDateTime(addDays(date, -1), ENCUENTRO_PUSH_LOCAL_TIME, tz);
}

/** Último llamado: 3 días antes a las 10:00 de la zona del encuentro. */
export function lastCallSendAt(date: string, tz: string): Date {
  return buildClassDateTime(
    addDays(date, -LAST_CALL_DAYS_BEFORE),
    ENCUENTRO_PUSH_LOCAL_TIME,
    tz,
  );
}

/**
 * ¿Corresponde el último llamado? Nunca con el cupo lleno. En una sola fecha se
 * manda siempre; en grupos de 2 o más, solo si hay pocos anotados (menos de la
 * mitad del cupo, o menos de 10 sin cupo).
 */
export function shouldSendLastCall(input: {
  groupSize: number;
  capacity: number | null;
  going: number;
}): boolean {
  const { groupSize, capacity, going } = input;
  if (capacity !== null && going >= capacity) return false;
  if (groupSize <= 1) return true;
  return capacity !== null
    ? going < Math.ceil(capacity / 2)
    : going < LAST_CALL_FEW_WITHOUT_CAPACITY;
}

// ── Formato de fechas en español (tablas propias, sin Intl del sistema) ──

const DAYS_ES = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
] as const;
const DAYS_SHORT_ES = [
  "dom",
  "lun",
  "mar",
  "mié",
  "jue",
  "vie",
  "sáb",
] as const;
const MONTHS_ES = [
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
const MONTHS_SHORT_ES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

interface DateParts {
  dow: number;
  day: number;
  month: number;
}

function dateParts(date: string): DateParts {
  const d = new Date(date + "T12:00:00Z");
  return { dow: d.getUTCDay(), day: d.getUTCDate(), month: d.getUTCMonth() };
}

/** "sábado 19 de diciembre". */
export function longDateEs(date: string): string {
  const { dow, day, month } = dateParts(date);
  return `${DAYS_ES[dow]} ${day} de ${MONTHS_ES[month]}`;
}

/** "sáb 19 dic". */
export function shortDateEs(date: string): string {
  const { dow, day, month } = dateParts(date);
  return `${DAYS_SHORT_ES[dow]} ${day} ${MONTHS_SHORT_ES[month]}`;
}

/** "sábado 19". */
export function weekdayDayEs(date: string): string {
  const { dow, day } = dateParts(date);
  return `${DAYS_ES[dow]} ${day}`;
}

/** "09:00" pasa a "9:00"; "21:00" queda igual. */
export function displayTime(time: string): string {
  return time.replace(/^0(\d:)/, "$1");
}

export function capitalizeFirst(s: string): string {
  return s.length === 0 ? s : s.charAt(0).toUpperCase() + s.slice(1);
}

// ── País del encuentro (fase 221, D-22 y DP-11) ──

export type EncuentroCountry = "AR" | "ES";

function asEncuentroCountry(value: string | null): EncuentroCountry | null {
  return value === "AR" || value === "ES" ? value : null;
}

/**
 * ¿Quien mira es del país del encuentro? `null` es "sin sede" (sin país): no ve
 * ningún encuentro, igual que antes de la fase.
 */
export function sameCountry(
  encuentroCountry: string,
  viewerCountry: string | null,
): boolean {
  return viewerCountry !== null && encuentroCountry === viewerCountry;
}

/**
 * País de un encuentro nuevo (DP-11). Sale, en este orden, de la sede del lugar,
 * del país del pedido y del país de quien lo crea. Quien no es dueño solo crea
 * para su propio país: con el lugar o el pedido en otro, `ajeno`. Un valor que no
 * es AR ni ES, o ninguna fuente, es `falta`.
 */
export function resolveEncuentroCountry(input: {
  placeCountry: string | null;
  bodyCountry: string | null;
  actorCountry: string | null;
  actorIsOwner: boolean;
}):
  | { ok: true; country: EncuentroCountry }
  | { ok: false; reason: "falta" | "ajeno" } {
  const { placeCountry, bodyCountry, actorCountry, actorIsOwner } = input;

  const explicit = placeCountry !== null ? placeCountry : bodyCountry;
  if (explicit !== null) {
    const country = asEncuentroCountry(explicit);
    if (country === null) return { ok: false, reason: "falta" };
    if (!actorIsOwner && actorCountry !== country) {
      return { ok: false, reason: "ajeno" };
    }
    return { ok: true, country };
  }

  const own = asEncuentroCountry(actorCountry);
  if (own === null) return { ok: false, reason: "falta" };
  return { ok: true, country: own };
}

/**
 * Orden de los anotados que ve quien mira (pedido de Franco, 2026-12-21: las
 * caras de la tarjeta mostraban siempre a los primeros que se anotaron).
 *
 * `rows` llega en orden de inscripción (el más viejo primero). Quien mira va
 * siempre primero si aparece.
 * - Sin `limit` (la lista completa): el resto conserva el orden de inscripción.
 * - Con `limit` (las caras de la tarjeta y de la página): el resto son los
 *   ÚLTIMOS anotados, el más reciente primero, así las caras cambian a medida
 *   que se suma gente.
 */
export function orderShownGoers<T extends { userId: number }>(
  rows: readonly T[],
  viewerUserId: number,
  limit?: number,
): T[] {
  const me = rows.filter((row) => row.userId === viewerUserId);
  const others = rows.filter((row) => row.userId !== viewerUserId);
  if (limit === undefined) return [...me, ...others];
  return [...me, ...others.reverse()].slice(0, Math.max(0, limit));
}
