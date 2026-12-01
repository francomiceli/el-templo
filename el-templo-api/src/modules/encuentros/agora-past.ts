// Module: encuentros — los que ya pasaron (fase 221, plan 09)
//
// D-25 / Propuestas 11 y 12: debajo de la lista de próximos, Ágora muestra los
// últimos encuentros que ya pasaron, con un número que dice la verdad:
//  - en un "Asisto" no se toma asistencia (EVT-04): el número es el de anotados;
//  - en un reservable es la asistencia de Reservas: "fueron" si se registró al
//    menos una asistencia de ese horario y esa fecha, y si no "anotados" con las
//    reservas.
//
// Entre los pasados no figura lo que el alumno no habría podido ver: otro país
// (D-21) ni un "solo alumnos activos" para quien no es activo (DP-19). Solo
// salen cantidades: ningún nombre, ninguna foto.
//
// "Anotados" de un reservable ya pasado: cuenta `reservado`, `qr_escaneado`,
// `confirmado` y `no_show`. El cierre de las 22:00 (`jobs/mark-no-shows.ts`)
// pasa a `no_show` la reserva de un día anterior que nadie validó, así que
// contar solo las vigentes (como la tarjeta de un encuentro futuro) daría menos
// que quienes de verdad se anotaron. La espera y las canceladas no cuentan.

import {
  and,
  countDistinct,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
} from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  todayInTz,
} from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { liveCountsByEncuentro, slotKey, type MemberViewer } from "./queries";
import {
  AGORA_PAST_DAYS,
  AGORA_PAST_LIMIT,
  canJoin,
  hasStarted,
} from "./rules";
import type { PastEncuentro } from "./schemas";

type DbInstance = MySql2Database<typeof schema>;

/** Candidatos que se leen de la base antes de filtrar en JS (holgado: el filtro fino saca algunos). */
const PAST_CANDIDATES_LIMIT = AGORA_PAST_LIMIT * 3;

/** Reservas que cuentan como "anotados" una vez pasada la clase. */
const PAST_BOOKING_STATUSES = [
  "reservado",
  "qr_escaneado",
  "confirmado",
  "no_show",
] as const;

/**
 * Los últimos encuentros que ya pasaron para quien mira: los del país que
 * empezaron en los últimos 30 días, activos y a los que habría podido anotarse,
 * del más reciente al más viejo y hasta 5. Sin quien mira (equipo, cuenta
 * borrada) o sin país: lista vacía.
 */
export async function listPastEncuentros(
  db: DbInstance,
  ctx: TenantContext,
  viewer: MemberViewer | null,
  now: Date = new Date(),
): Promise<{ items: PastEncuentro[] }> {
  if (!viewer || viewer.country === null) return { items: [] };

  // Piso de 30 días y techo de mañana (la zona del país puede ir un día adelante
  // de la del gimnasio): lo que todavía no empezó lo saca `hasStarted`.
  const today = todayInTz(DEFAULT_TENANT_TIMEZONE, now);
  const candidates = await db
    .select({
      id: schema.encuentros.id,
      title: schema.encuentros.title,
      date: schema.encuentros.encuentroDate,
      startTime: schema.encuentros.startTime,
      timezone: schema.encuentros.timezone,
      coverKind: schema.encuentros.coverKind,
      coverKey: schema.encuentros.coverKey,
      coverUrl: schema.encuentros.coverUrl,
      whoCanJoin: schema.encuentroGrupos.whoCanJoin,
      signupMode: schema.encuentroGrupos.signupMode,
      scheduleId: schema.encuentroGrupos.scheduleId,
    })
    .from(schema.encuentros)
    .innerJoin(
      schema.encuentroGrupos,
      and(
        tenantWhere(schema.encuentroGrupos, ctx),
        eq(schema.encuentroGrupos.id, schema.encuentros.groupId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.encuentros, ctx),
        eq(schema.encuentros.country, viewer.country),
        eq(schema.encuentros.status, "activo"),
        gte(schema.encuentros.encuentroDate, addDays(today, -AGORA_PAST_DAYS)),
        lte(schema.encuentros.encuentroDate, addDays(today, 1)),
      ),
    )
    .orderBy(
      desc(schema.encuentros.encuentroDate),
      desc(schema.encuentros.startTime),
      desc(schema.encuentros.id),
    )
    .limit(PAST_CANDIDATES_LIMIT);

  const shown = candidates
    .filter(
      (c) =>
        hasStarted(now, c.date, c.startTime, c.timezone) &&
        canJoin({ whoCanJoin: c.whoCanJoin, userStatus: viewer.status ?? "" }),
    )
    .slice(0, AGORA_PAST_LIMIT);
  if (shown.length === 0) return { items: [] };

  // "Asisto": anotados vivos de todos de una vez.
  const asistoIds = shown
    .filter((c) => c.signupMode === "asisto")
    .map((c) => c.id);
  const asistoCounts = await liveCountsByEncuentro(db, ctx, asistoIds);

  // Reservables con horario: asistencia tomada y, si no hay, reservas.
  const pairs = shown
    .filter(
      (c): c is typeof c & { scheduleId: number } =>
        c.signupMode === "reservable" && c.scheduleId !== null,
    )
    .map((c) => ({ scheduleId: c.scheduleId, date: c.date }));
  const attended = await attendanceByPair(db, ctx, pairs);
  const withoutAttendance = pairs.filter(
    (p) => (attended.get(slotKey(p.scheduleId, p.date)) ?? 0) === 0,
  );
  const booked = await bookingsByPair(db, ctx, withoutAttendance);

  const items: PastEncuentro[] = shown.map((c) => {
    let amount = 0;
    let countKind: PastEncuentro["countKind"] = "anotados";
    if (c.signupMode === "asisto") {
      amount = asistoCounts.get(c.id)?.going ?? 0;
    } else if (c.scheduleId !== null) {
      const key = slotKey(c.scheduleId, c.date);
      const went = attended.get(key) ?? 0;
      if (went > 0) {
        amount = went;
        countKind = "fueron";
      } else {
        amount = booked.get(key) ?? 0;
      }
    }
    return {
      id: c.id,
      title: c.title,
      date: c.date,
      cover: { kind: c.coverKind, key: c.coverKey, url: c.coverUrl },
      count: amount,
      countKind,
    };
  });
  return { items };
}

/**
 * Asistentes (una cuenta cuenta una vez) por horario y fecha. Las cuentas
 * borradas no cuentan. Una consulta para todos los pares.
 */
async function attendanceByPair(
  db: DbInstance,
  ctx: TenantContext,
  pairs: ReadonlyArray<{ scheduleId: number; date: string }>,
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (pairs.length === 0) return result;
  const rows = await db
    .select({
      scheduleId: schema.attendance.scheduleId,
      date: schema.attendance.sessionDate,
      total: countDistinct(schema.attendance.memberId),
    })
    .from(schema.attendance)
    .innerJoin(
      schema.users,
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, schema.attendance.memberId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.attendance, ctx),
        inArray(schema.attendance.scheduleId, [
          ...new Set(pairs.map((p) => p.scheduleId)),
        ]),
        inArray(schema.attendance.sessionDate, [
          ...new Set(pairs.map((p) => p.date)),
        ]),
        isNull(schema.users.deletedAt),
      ),
    )
    .groupBy(schema.attendance.scheduleId, schema.attendance.sessionDate);
  const wanted = new Set(pairs.map((p) => slotKey(p.scheduleId, p.date)));
  for (const row of rows) {
    if (row.scheduleId === null) continue;
    const key = slotKey(row.scheduleId, row.date);
    if (wanted.has(key)) result.set(key, Number(row.total ?? 0));
  }
  return result;
}

/**
 * Reservas (no de prueba) por horario y fecha, con los estados que quedan
 * después de la clase. Las cuentas borradas no cuentan. Una consulta.
 */
async function bookingsByPair(
  db: DbInstance,
  ctx: TenantContext,
  pairs: ReadonlyArray<{ scheduleId: number; date: string }>,
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (pairs.length === 0) return result;
  const rows = await db
    .select({
      scheduleId: schema.bookings.scheduleId,
      date: schema.bookings.bookingDate,
      total: count(),
    })
    .from(schema.bookings)
    .innerJoin(
      schema.users,
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, schema.bookings.memberId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.bookings, ctx),
        inArray(schema.bookings.scheduleId, [
          ...new Set(pairs.map((p) => p.scheduleId)),
        ]),
        inArray(schema.bookings.bookingDate, [
          ...new Set(pairs.map((p) => p.date)),
        ]),
        eq(schema.bookings.isTrial, false),
        inArray(schema.bookings.status, [...PAST_BOOKING_STATUSES]),
        isNull(schema.users.deletedAt),
      ),
    )
    .groupBy(schema.bookings.scheduleId, schema.bookings.bookingDate);
  const wanted = new Set(pairs.map((p) => slotKey(p.scheduleId, p.date)));
  for (const row of rows) {
    const key = slotKey(row.scheduleId, row.date);
    if (wanted.has(key)) result.set(key, Number(row.total ?? 0));
  }
  return result;
}
