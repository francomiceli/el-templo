/**
 * Desde cuándo es alumno y cuántas clases lleva (fase 222, D-06 y DP-5), sin depender de una clase.
 *
 * La regla nació en `facts.ts` para el grupo "Nuevo" del profe (222). La fase 222.1 la reusa para
 * contar las clases de la tarjeta "El comienzo" (DP-4 y DP-14 de la 222.1): vive acá, en UN solo
 * lugar, y las dos la llaman. Cada consulta lleva `tenantWhere` en el `where` y en el `ON` de cada
 * join (T-222-12, T-222.1-01).
 *
 * - D-06: la primera paga es el `MIN(start_date)` de suscripciones `paga` de un plan que no es de
 *   prueba, sin mirar el precio (hotfix 2026-12-08): las membresías importadas en marzo y abril de
 *   2026 tienen `price_paid = 0`, y el "Precio Zero" es un precio cobrado de verdad. Filtrarlas hacía
 *   "nuevo" a quien venía desde hacía meses. Lo regalado es `bonificada` y no cuenta. Sin filtro de estado y
 *   sin mirar `users.membership_kind_override`.
 * - Auditoría 2026-12-08 (fila 5): para la lista del profe, "Nuevo" cuenta desde la primera membresía
 *   de CUALQUIER tipo (`loadFirstMembershipDates`: paga, bonificada o staff; solo se excluyen los
 *   planes de prueba). `loadFirstStartDates` NO cambia: la usan la app y "Tu camino".
 * - DP-5 (222): la fecha de inicio es la MENOR entre la primera paga y la primera asistencia por
 *   Wellhub (`firstStartDateOf`). Las clases desde el inicio son las asistencias desde el inicio
 *   menos las de una reserva de prueba del mismo alumno, horario y día (`attendance` no guarda la
 *   reserva).
 * - Los topes (`wellhubThrough`, `through`, `before`) son opcionales: `null` = sin tope (DP-14).
 */
import { and, eq, gte, inArray, lt, lte, min, ne } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { toUtcDateStr } from "../shared/tenure-milestones";
import { WELLHUB_ATTENDANCE_SOURCES } from "../shared/wellhub-sources";
import { firstStartDateOf } from "./rules";

type DbInstance = MySql2Database<typeof schema>;

/** Una reserva de prueba no cancelada, con su fecha ya validada. */
export interface TrialBookingRow {
  memberId: number;
  date: string;
  scheduleId: number;
}

/** Una fecha que viene de MySQL (string o Date) como `YYYY-MM-DD`; null si no sirve. */
export function asDateStr(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return toUtcDateStr(value);
  const s = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
}

/** Clave para cruzar una asistencia con una reserva de prueba (alumno + horario + día). */
export function trialSlotKey(
  memberId: number,
  scheduleId: number,
  date: string,
): string {
  return `${memberId}|${scheduleId}|${date}`;
}

/**
 * Fecha de inicio de cada alumno: la menor entre la primera paga y la primera asistencia por
 * Wellhub. Los alumnos sin inicio no van en el mapa. Lista vacía: no consulta.
 */
export async function loadFirstStartDates(
  db: DbInstance,
  ctx: TenantContext,
  memberIds: readonly number[],
  opts: { wellhubThrough: string | null },
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  if (memberIds.length === 0) return result;
  const ids = [...memberIds];
  const wellhubThrough = opts.wellhubThrough;

  const [paidRows, wellhubRows] = await Promise.all([
    // D-06: primera paga, sin mirar el precio. membership_kind_override se ignora a propósito.
    db
      .select({
        userId: schema.subscriptions.userId,
        firstDate: min(schema.subscriptions.startDate),
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          inArray(schema.subscriptions.userId, ids),
          eq(schema.subscriptions.membershipKind, "paga"),
          eq(schema.subscriptionPlans.isTrial, false),
        ),
      )
      .groupBy(schema.subscriptions.userId),
    // DP-5: primera asistencia por Wellhub (validada o manual).
    db
      .select({
        memberId: schema.attendance.memberId,
        firstDate: min(schema.attendance.sessionDate),
      })
      .from(schema.attendance)
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          inArray(schema.attendance.memberId, ids),
          inArray(schema.attendance.source, [...WELLHUB_ATTENDANCE_SOURCES]),
          wellhubThrough !== null
            ? lte(schema.attendance.sessionDate, wellhubThrough)
            : undefined,
        ),
      )
      .groupBy(schema.attendance.memberId),
  ]);

  const firstPaid = new Map<number, string>();
  for (const row of paidRows) {
    const date = asDateStr(row.firstDate);
    if (date !== null) firstPaid.set(row.userId, date);
  }
  const firstWellhub = new Map<number, string>();
  for (const row of wellhubRows) {
    const date = asDateStr(row.firstDate);
    if (date !== null) firstWellhub.set(row.memberId, date);
  }

  for (const memberId of ids) {
    const start = firstStartDateOf(
      firstPaid.get(memberId) ?? null,
      firstWellhub.get(memberId) ?? null,
    );
    if (start !== null) result.set(memberId, start);
  }
  return result;
}

/**
 * Auditoría 2026-12-08 (fila 5): primera membresía de cada alumno, de CUALQUIER `membership_kind`
 * (paga, bonificada o staff) y cualquier estado, de un plan que no es de prueba. La lista del profe
 * la usa para que quien empezó con una membresía regalada también sea "Nuevo". Los alumnos sin
 * membresía no van en el mapa. Lista vacía: no consulta.
 */
export async function loadFirstMembershipDates(
  db: DbInstance,
  ctx: TenantContext,
  memberIds: readonly number[],
): Promise<Map<number, string>> {
  const result = new Map<number, string>();
  if (memberIds.length === 0) return result;
  const rows = await db
    .select({
      userId: schema.subscriptions.userId,
      firstDate: min(schema.subscriptions.startDate),
    })
    .from(schema.subscriptions)
    .innerJoin(
      schema.subscriptionPlans,
      and(
        tenantWhere(schema.subscriptionPlans, ctx),
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.subscriptions, ctx),
        inArray(schema.subscriptions.userId, [...memberIds]),
        eq(schema.subscriptionPlans.isTrial, false),
      ),
    )
    .groupBy(schema.subscriptions.userId);
  for (const row of rows) {
    const date = asDateStr(row.firstDate);
    if (date !== null) result.set(row.userId, date);
  }
  return result;
}

/**
 * D-05 / DP-7: reservas de prueba no canceladas (`no_show` cuenta), con tope de fecha opcional.
 * Las filas con fecha inválida se descartan. Lista vacía: no consulta.
 */
export async function loadTrialBookingRows(
  db: DbInstance,
  ctx: TenantContext,
  memberIds: readonly number[],
  opts: { through: string | null },
): Promise<TrialBookingRow[]> {
  if (memberIds.length === 0) return [];
  const through = opts.through;
  const rows = await db
    .select({
      memberId: schema.bookings.memberId,
      bookingDate: schema.bookings.bookingDate,
      scheduleId: schema.bookings.scheduleId,
    })
    .from(schema.bookings)
    .where(
      and(
        tenantWhere(schema.bookings, ctx),
        inArray(schema.bookings.memberId, [...memberIds]),
        eq(schema.bookings.isTrial, true),
        ne(schema.bookings.status, "cancelado"),
        through !== null
          ? lte(schema.bookings.bookingDate, through)
          : undefined,
      ),
    );
  const result: TrialBookingRow[] = [];
  for (const row of rows) {
    const date = asDateStr(row.bookingDate);
    if (date === null) continue;
    result.push({
      memberId: row.memberId,
      date,
      scheduleId: row.scheduleId,
    });
  }
  return result;
}

/**
 * Clases desde el inicio de cada alumno de `starts`: UNA consulta con las asistencias desde el
 * inicio más temprano, descartando en JS las anteriores al inicio de cada alumno y las de una
 * reserva de prueba (DP-5). Los alumnos sin clases no van en el mapa. `starts` vacío: no consulta.
 */
export async function countClassesSinceStart(
  db: DbInstance,
  ctx: TenantContext,
  starts: ReadonlyMap<number, string>,
  trialSlots: ReadonlySet<string>,
  opts: { before: string | null },
): Promise<Map<number, number>> {
  const result = new Map<number, number>();
  if (starts.size === 0) return result;
  let earliest: string | null = null;
  for (const start of starts.values()) {
    if (earliest === null || start < earliest) earliest = start;
  }
  if (earliest === null) return result;
  const before = opts.before;

  const rows = await db
    .select({
      memberId: schema.attendance.memberId,
      sessionDate: schema.attendance.sessionDate,
      scheduleId: schema.attendance.scheduleId,
    })
    .from(schema.attendance)
    .where(
      and(
        tenantWhere(schema.attendance, ctx),
        inArray(schema.attendance.memberId, [...starts.keys()]),
        gte(schema.attendance.sessionDate, earliest),
        before !== null ? lt(schema.attendance.sessionDate, before) : undefined,
      ),
    );
  for (const row of rows) {
    const date = asDateStr(row.sessionDate);
    const start = starts.get(row.memberId);
    if (date === null || start === undefined || date < start) continue;
    // DP-5: la sesión de prueba no cuenta como clase.
    if (
      row.scheduleId !== null &&
      trialSlots.has(trialSlotKey(row.memberId, row.scheduleId, date))
    ) {
      continue;
    }
    result.set(row.memberId, (result.get(row.memberId) ?? 0) + 1);
  }
  return result;
}
