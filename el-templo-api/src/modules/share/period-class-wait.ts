// Module: share — el aviso de «Mi semana» espera a que termine la clase del día (2026-12-15)
//
// Desde el 2026-12-15 la semana se ofrece desde su viernes, todavía en curso (`offeredWeekRef`).
// Para que el aviso no salga el viernes ANTES de la clase de ese día (y la deje afuera de lo que
// se comparte): si el alumno tiene una clase reservada ese viernes, el aviso de la semana espera a
// que termine. Ejemplo: entrenó lunes y miércoles y tiene clase el viernes a las 19 → si abre la
// app el viernes a las 10 no hay aviso; después de las 20 (fin de la clase) sale con 3 sesiones.
// Sin reserva ese viernes, el aviso sale en la primera apertura.
//
// Reglas:
// - SOLO el viernes (`isWeekOfferStartDay`). El sábado y de lunes a jueves el aviso sale en la
//   primera apertura aunque haya clase (decisión del 2026-12-15).
// - Cuentan las reservas con lugar: reservado, QR escaneado y confirmado. Las canceladas (también
//   las de una clase suspendida por excepción), la lista de espera y el ausente no hacen esperar.
// - Con dos clases el mismo día alcanza con que termine la primera: el día ya cuenta como sesión
//   (una sesión es un día distinto) y la segunda no cambia el número.
// - «Hoy» es el de la sede del alumno (`branchToday`). La hora de fin de cada clase se lee en la
//   zona de la sede DE LA CLASE (`schedules.branchId`), como hace la regla de regalos de Aura.
//
// Solo lo usa el proveedor del aviso a pantalla completa de la semana. La tarjeta de Ágora y la
// validación del `ref` al compartir no esperan: ahí el alumno eligió compartir.

import { and, eq, inArray } from "drizzle-orm";
import * as schema from "../../db/schema";
import {
  DEFAULT_TENANT_TIMEZONE,
  buildClassDateTime,
} from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { DbInstance } from "./year-db";

/** Estados de reserva que hacen esperar al aviso: el alumno tiene lugar en la clase. */
export const CLASS_WAIT_BOOKING_STATUSES = [
  "reservado",
  "qr_escaneado",
  "confirmado",
] as const;

/**
 * true si el aviso tiene que esperar: hay clases reservadas hoy y NINGUNA terminó todavía. Una
 * clase termina en el instante de su hora de fin (a esa hora el aviso ya puede salir). Pura.
 */
export function waitsForTodaysClass(
  classEnds: readonly Date[],
  now: Date,
): boolean {
  return (
    classEnds.length > 0 &&
    classEnds.every((end) => end.getTime() > now.getTime())
  );
}

/**
 * Los instantes de fin de las clases que el alumno tiene reservadas el día `date` ('YYYY-MM-DD'),
 * con la hora de fin del horario leída en la zona de la sede de la clase.
 */
export async function loadBookedClassEnds(
  db: DbInstance,
  ctx: TenantContext,
  userId: number,
  date: string,
): Promise<Date[]> {
  const rows = await db
    .select({
      endTime: schema.schedules.endTime,
      timezone: schema.branches.timezone,
    })
    .from(schema.bookings)
    .innerJoin(
      schema.schedules,
      and(
        eq(schema.schedules.id, schema.bookings.scheduleId),
        tenantWhere(schema.schedules, ctx),
      ),
    )
    .leftJoin(
      schema.branches,
      and(
        eq(schema.branches.id, schema.schedules.branchId),
        tenantWhere(schema.branches, ctx),
      ),
    )
    .where(
      and(
        tenantWhere(schema.bookings, ctx),
        eq(schema.bookings.memberId, userId),
        eq(schema.bookings.bookingDate, date),
        inArray(schema.bookings.status, [...CLASS_WAIT_BOOKING_STATUSES]),
      ),
    );
  return rows.map((r) =>
    buildClassDateTime(date, r.endTime, r.timezone ?? DEFAULT_TENANT_TIMEZONE),
  );
}
