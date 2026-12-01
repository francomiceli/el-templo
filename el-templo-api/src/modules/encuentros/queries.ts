// Module: encuentros — lecturas compartidas (fase 219, plan 04)
//
// Consultas que usan el admin (alta y calendario) y, más adelante, el alumno:
// la fecha con su grupo, los conteos vivos, las fechas de cada grupo, los datos
// de las sedes y los números de un reservable. Cada consulta nombra el gimnasio
// con `tenantWhere` en cada `.where` y en cada `join` (CON-06).
//
// Decisiones:
// - D-28 / DP-45: un reservable cuenta con las reservas de su horario en esa
//   fecha (misma cuenta que la grilla de Reservas), en UNA consulta agrupada.
// - 221 D-22: la zona horaria de un encuentro sale de la sede del lugar o, si no
//   hay sede, de la zona de su país (`countryTimezone`).

import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import type {
  EncuentroGrupoRow,
  EncuentroRow,
} from "../../db/schema/encuentros";
import type { AuraTx } from "../aura/service";
import { resolveEffectiveCapacity } from "../scheduling/capacity";
import { vigentSlotBookingCondition } from "../scheduling/service";
import { DEFAULT_TENANT_TIMEZONE } from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";

type DbInstance = MySql2Database<typeof schema>;
export type DbOrTx = DbInstance | AuraTx;

export interface LiveCounts {
  going: number;
  waiting: number;
}

export interface GroupDate {
  id: number;
  date: string;
  startTime: string;
  status: "activo" | "cancelado";
}

export interface BranchInfo {
  name: string;
  address: string | null;
  timezone: string;
  country: string;
}

export interface SlotCounts extends LiveCounts {
  capacity: number;
}

/**
 * Quien mira como alumno: su estado, su sede y el país de esa sede (221 D-21).
 * `country` es `null` solo si no tiene sede (no pasa: `users.branch_id` es NOT NULL).
 */
export interface MemberViewer {
  userId: number;
  status: string | null;
  branchId: number | null;
  country: string | null;
}

/**
 * Único lugar donde se lee "quien mira" un encuentro (221 D-21 a D-23): el
 * alumno, su sede y el país de la sede. `null` si no es un alumno vivo del
 * gimnasio (equipo, cuenta borrada, ajeno). Sirve con la conexión o con una
 * transacción.
 */
export async function loadMemberViewer(
  db: DbOrTx,
  ctx: TenantContext,
  userId: number,
): Promise<MemberViewer | null> {
  const [row] = await db
    .select({
      role: schema.users.role,
      status: schema.users.status,
      branchId: schema.users.branchId,
      deletedAt: schema.users.deletedAt,
      branchCountry: schema.branches.country,
    })
    .from(schema.users)
    .leftJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.users.branchId),
      ),
    )
    .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
    .limit(1);
  if (!row || row.role !== "member" || row.deletedAt !== null) return null;
  return {
    userId,
    status: row.status,
    branchId: row.branchId,
    country: row.branchId === null ? null : (row.branchCountry ?? "AR"),
  };
}

/** Clave del mapa de `reservableSlotCounts`. */
export function slotKey(scheduleId: number, date: string): string {
  return `${scheduleId}|${date}`;
}

/**
 * La fecha con su grupo. Con `forUpdate` toma el candado de la fila de la fecha
 * (lo usan los planes que cambian cupos o estados).
 */
export async function loadEncuentroWithGroup(
  db: DbOrTx,
  ctx: TenantContext,
  encuentroId: number,
  opts?: { forUpdate?: boolean },
): Promise<{ encuentro: EncuentroRow; group: EncuentroGrupoRow } | null> {
  const query = db
    .select({ encuentro: schema.encuentros, group: schema.encuentroGrupos })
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
        eq(schema.encuentros.id, encuentroId),
      ),
    )
    .limit(1);
  const [row] = opts?.forUpdate ? await query.for("update") : await query;
  return row ?? null;
}

/**
 * Anotados y lista de espera vivos de varias fechas, en una sola consulta.
 * Las cuentas borradas no cuentan. Una fecha sin inscripciones no va en el mapa.
 */
export async function liveCountsByEncuentro(
  db: DbOrTx,
  ctx: TenantContext,
  encuentroIds: readonly number[],
): Promise<Map<number, LiveCounts>> {
  const counts = new Map<number, LiveCounts>();
  if (encuentroIds.length === 0) return counts;
  const rows = await db
    .select({
      encuentroId: schema.encuentroInscripciones.encuentroId,
      status: schema.encuentroInscripciones.status,
      total: sql<number>`COUNT(*)`,
    })
    .from(schema.encuentroInscripciones)
    .innerJoin(
      schema.users,
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, schema.encuentroInscripciones.userId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.encuentroInscripciones, ctx),
        inArray(schema.encuentroInscripciones.encuentroId, [...encuentroIds]),
        inArray(schema.encuentroInscripciones.status, ["asiste", "espera"]),
        isNull(schema.users.deletedAt),
      ),
    )
    .groupBy(
      schema.encuentroInscripciones.encuentroId,
      schema.encuentroInscripciones.status,
    );
  for (const row of rows) {
    const current = counts.get(row.encuentroId) ?? { going: 0, waiting: 0 };
    if (row.status === "asiste") current.going = Number(row.total ?? 0);
    else current.waiting = Number(row.total ?? 0);
    counts.set(row.encuentroId, current);
  }
  return counts;
}

/**
 * Todas las fechas de cada grupo (activas y canceladas), ordenadas por fecha y
 * hora. `groupSize` de la vista = las de estado `activo`.
 */
export async function activeDatesByGroup(
  db: DbOrTx,
  ctx: TenantContext,
  groupIds: readonly number[],
): Promise<Map<number, GroupDate[]>> {
  const byGroup = new Map<number, GroupDate[]>();
  if (groupIds.length === 0) return byGroup;
  const rows = await db
    .select({
      id: schema.encuentros.id,
      groupId: schema.encuentros.groupId,
      date: schema.encuentros.encuentroDate,
      startTime: schema.encuentros.startTime,
      status: schema.encuentros.status,
    })
    .from(schema.encuentros)
    .where(
      and(
        tenantWhere(schema.encuentros, ctx),
        inArray(schema.encuentros.groupId, [...groupIds]),
      ),
    )
    .orderBy(
      asc(schema.encuentros.encuentroDate),
      asc(schema.encuentros.startTime),
      asc(schema.encuentros.id),
    );
  for (const row of rows) {
    const list = byGroup.get(row.groupId) ?? [];
    list.push({
      id: row.id,
      date: row.date,
      startTime: row.startTime,
      status: row.status,
    });
    byGroup.set(row.groupId, list);
  }
  return byGroup;
}

/** Cantidad de fechas activas de un grupo. */
export function activeGroupSize(
  dates: readonly GroupDate[] | undefined,
): number {
  return (dates ?? []).filter((d) => d.status === "activo").length;
}

/** Nombre, dirección, zona y país de las sedes pedidas (zona NULL = la del gimnasio). */
export async function branchInfo(
  db: DbOrTx,
  ctx: TenantContext,
  branchIds: readonly number[],
): Promise<Map<number, BranchInfo>> {
  const info = new Map<number, BranchInfo>();
  const ids = [...new Set(branchIds)];
  if (ids.length === 0) return info;
  const rows = await db
    .select({
      id: schema.branches.id,
      name: schema.branches.name,
      address: schema.branches.address,
      timezone: schema.branches.timezone,
      country: schema.branches.country,
    })
    .from(schema.branches)
    .where(
      and(tenantWhere(schema.branches, ctx), inArray(schema.branches.id, ids)),
    );
  for (const row of rows) {
    info.set(row.id, {
      name: row.name,
      address: row.address,
      timezone: row.timezone || DEFAULT_TENANT_TIMEZONE,
      country: row.country,
    });
  }
  return info;
}

/**
 * Zona de un país: la de la sede activa y no virtual de menor id de ese país; si
 * no hay ninguna, la zona del gimnasio por defecto (221 D-22).
 */
export async function countryTimezone(
  db: DbOrTx,
  ctx: TenantContext,
  country: string,
): Promise<string> {
  const [row] = await db
    .select({ timezone: schema.branches.timezone })
    .from(schema.branches)
    .where(
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.country, country),
        eq(schema.branches.isActive, true),
        eq(schema.branches.isVirtual, false),
      ),
    )
    .orderBy(asc(schema.branches.id))
    .limit(1);
  return row?.timezone || DEFAULT_TENANT_TIMEZONE;
}

/**
 * 221 D-22 (cambia el DP-4 de la 219): la sede del lugar; si no hay, la zona de
 * su país (`countryTz`, de `countryTimezone`).
 */
export function resolveEncuentroTimezone(
  placeBranchId: number | null,
  countryTz: string,
  info: ReadonlyMap<number, BranchInfo>,
): string {
  if (placeBranchId !== null) {
    const place = info.get(placeBranchId);
    if (place) return place.timezone;
  }
  return countryTz;
}

/**
 * D-28 / DP-45: números de un reservable. Por cada par (horario, fecha):
 * `going` = reservas vigentes no-trial (la misma condición que la grilla de
 * Reservas), `waiting` = lista de espera de Reservas, `capacity` = cupo efectivo
 * del horario. Una consulta agrupada para las reservas y otra para los cupos,
 * sin importar cuántos pares se pidan.
 */
export async function reservableSlotCounts(
  db: DbOrTx,
  ctx: TenantContext,
  pairs: ReadonlyArray<{ scheduleId: number; date: string }>,
): Promise<Map<string, SlotCounts>> {
  const result = new Map<string, SlotCounts>();
  if (pairs.length === 0) return result;
  const scheduleIds = [...new Set(pairs.map((p) => p.scheduleId))];
  const dates = [...new Set(pairs.map((p) => p.date))];
  const wanted = new Set(pairs.map((p) => slotKey(p.scheduleId, p.date)));

  const capacityRows = await db
    .select({
      scheduleId: schema.schedules.id,
      activityCapacity: schema.activities.maxCapacity,
      branchCapacity: schema.branches.maxCapacity,
    })
    .from(schema.schedules)
    .innerJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.schedules.branchId),
      ),
    )
    .innerJoin(
      schema.activities,
      and(
        tenantWhere(schema.activities, ctx),
        eq(schema.activities.id, schema.schedules.activityId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.schedules, ctx),
        inArray(schema.schedules.id, scheduleIds),
      ),
    );
  const capacityBySchedule = new Map<number, number>();
  for (const row of capacityRows) {
    capacityBySchedule.set(
      row.scheduleId,
      resolveEffectiveCapacity(row.activityCapacity, row.branchCapacity),
    );
  }

  const bookingRows = await db
    .select({
      scheduleId: schema.bookings.scheduleId,
      date: schema.bookings.bookingDate,
      going: sql<number>`SUM(CASE WHEN ${vigentSlotBookingCondition()} THEN 1 ELSE 0 END)`,
      waiting: sql<number>`SUM(CASE WHEN ${schema.bookings.status} = 'lista_espera' AND ${schema.users.deletedAt} IS NULL THEN 1 ELSE 0 END)`,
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
        inArray(schema.bookings.scheduleId, scheduleIds),
        inArray(schema.bookings.bookingDate, dates),
        eq(schema.bookings.isTrial, false),
        inArray(schema.bookings.status, [
          "reservado",
          "qr_escaneado",
          "confirmado",
          "lista_espera",
        ]),
      ),
    )
    .groupBy(schema.bookings.scheduleId, schema.bookings.bookingDate);

  const countsByKey = new Map<string, LiveCounts>();
  for (const row of bookingRows) {
    countsByKey.set(slotKey(row.scheduleId, row.date), {
      going: Number(row.going ?? 0),
      waiting: Number(row.waiting ?? 0),
    });
  }

  for (const pair of pairs) {
    const key = slotKey(pair.scheduleId, pair.date);
    if (!wanted.has(key)) continue;
    const counts = countsByKey.get(key) ?? { going: 0, waiting: 0 };
    result.set(key, {
      ...counts,
      capacity: capacityBySchedule.get(pair.scheduleId) ?? 0,
    });
  }
  return result;
}
