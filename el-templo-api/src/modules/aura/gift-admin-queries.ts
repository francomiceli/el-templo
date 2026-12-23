// Module: aura — lecturas del staff sobre los regalos (fase 215, plan 10)
//
// Lecturas para la página "Regalos de Aura" del admin:
//   - `listAdminGifts`: los regalos del período, con quién dio, quién recibió,
//     motivo, puntos, estado y quién anuló (D-20).
//   - `giftsByCoach`: los regalos de cada profe en una semana.
//
// Reglas:
// - D-20: el staff ve nombre y apellido completos de quien dio y de quien
//   recibió (ya los ve en el resto del admin). Los anulados solo salen si se
//   piden.
// - Alcance: `branchIds` undefined = todo el gimnasio; un arreglo acota por
//   sede y uno vacío (admin_sede sin sedes) no devuelve nada sin consultar.
// - Tope de la lista: 500 filas (el período máximo es de 90 días).
//
// Todas las lecturas llevan `tenantWhere` literal en cada `where` y en cada
// `join`: `aura_gifts` es strict. Sin N+1.

import {
  and,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lte,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import type { MySql2Database } from "drizzle-orm/mysql2";
import * as schema from "../../db/schema";
import { addDays } from "../shared/date-utils";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import type { AuraGiftVoidCause } from "../../db/schema/aura-gifts";
import {
  coachSessionOverWarn,
  giftWeekRange,
  type GiftGiverKind,
  type GiftReason,
} from "./gift-rules";

type DbInstance = MySql2Database<typeof schema>;

/**
 * Tope de filas de la lista. Hay un regalo posible por asistencia, así que en un
 * gimnasio grande 500 filas pueden no cubrir el período: cuando se corta, la
 * respuesta lo avisa con `truncated` (ME-04).
 */
export const ADMIN_GIFTS_LIMIT = 500;

export interface AdminGiftFilters {
  branchIds: readonly number[] | undefined;
  days: 7 | 30 | 90;
  includeVoided: boolean;
  /** Hoy en la zona de la sede filtrada (o la del gimnasio). */
  todayLocal: string;
}

export interface AdminGiftItem {
  id: number;
  sessionDate: string;
  /** NULL si el horario se borró. */
  startTime: string | null;
  giverName: string;
  giverKind: GiftGiverKind;
  receiverName: string;
  reason: GiftReason;
  amount: number;
  status: "vigente" | "anulado";
  voidCause: AuraGiftVoidCause | null;
  voidedByName: string | null;
}

function fullName(
  firstName: string | null,
  lastName: string | null,
  fallback: string,
): string {
  const name = `${firstName ?? ""} ${lastName ?? ""}`.trim();
  return name === "" ? fallback : name;
}

export interface AdminGiftList {
  items: AdminGiftItem[];
  /** true si había más regalos que `ADMIN_GIFTS_LIMIT` (los más viejos no salen). */
  truncated: boolean;
}

/**
 * Regalos del período (`days` días terminando hoy), del más reciente al más
 * viejo. Con `includeVoided` falso solo salen los vigentes.
 */
export async function listAdminGifts(
  db: DbInstance,
  ctx: TenantContext,
  filters: AdminGiftFilters,
): Promise<AdminGiftList> {
  const { branchIds, days, includeVoided, todayLocal } = filters;
  if (branchIds !== undefined && branchIds.length === 0) {
    return { items: [], truncated: false };
  }

  const giver = alias(schema.users, "gift_giver");
  const receiver = alias(schema.users, "gift_receiver");
  const voider = alias(schema.users, "gift_voider");
  const since = addDays(todayLocal, -(days - 1));

  // Condiciones opcionales; el `tenantWhere` va literal en el `.where(...)`.
  const extra: SQL[] = [];
  if (branchIds !== undefined) {
    extra.push(inArray(schema.auraGifts.branchId, [...branchIds]));
  }
  if (!includeVoided) {
    extra.push(eq(schema.auraGifts.status, "vigente"));
  }

  const rows = await db
    .select({
      id: schema.auraGifts.id,
      sessionDate: schema.auraGifts.sessionDate,
      startTime: schema.schedules.startTime,
      giverKind: schema.auraGifts.giverKind,
      giverUserId: schema.auraGifts.giverUserId,
      giverFirstName: giver.firstName,
      giverLastName: giver.lastName,
      receiverUserId: schema.auraGifts.receiverUserId,
      receiverFirstName: receiver.firstName,
      receiverLastName: receiver.lastName,
      reason: schema.auraGifts.reason,
      amount: schema.auraGifts.amount,
      status: schema.auraGifts.status,
      voidCause: schema.auraGifts.voidCause,
      voidedByUserId: schema.auraGifts.voidedByUserId,
      voiderFirstName: voider.firstName,
      voiderLastName: voider.lastName,
    })
    .from(schema.auraGifts)
    .innerJoin(
      giver,
      and(tenantWhere(giver, ctx), eq(giver.id, schema.auraGifts.giverUserId)),
    )
    .innerJoin(
      receiver,
      and(
        tenantWhere(receiver, ctx),
        eq(receiver.id, schema.auraGifts.receiverUserId),
      ),
    )
    .leftJoin(
      voider,
      and(
        tenantWhere(voider, ctx),
        eq(voider.id, schema.auraGifts.voidedByUserId),
      ),
    )
    .leftJoin(
      schema.schedules,
      and(
        tenantWhere(schema.schedules, ctx),
        eq(schema.schedules.id, schema.auraGifts.scheduleId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.auraGifts, ctx),
        gte(schema.auraGifts.sessionDate, since),
        ...extra,
      ),
    )
    .orderBy(
      desc(schema.auraGifts.sessionDate),
      desc(schema.schedules.startTime),
      desc(schema.auraGifts.id),
    )
    .limit(ADMIN_GIFTS_LIMIT + 1);

  const truncated = rows.length > ADMIN_GIFTS_LIMIT;
  const items = rows.slice(0, ADMIN_GIFTS_LIMIT).map((row) => ({
    id: row.id,
    sessionDate: row.sessionDate,
    startTime: row.startTime ?? null,
    giverName: fullName(
      row.giverFirstName,
      row.giverLastName,
      `Usuario #${row.giverUserId}`,
    ),
    giverKind: row.giverKind,
    receiverName: fullName(
      row.receiverFirstName,
      row.receiverLastName,
      `Usuario #${row.receiverUserId}`,
    ),
    reason: row.reason,
    amount: row.amount,
    status: row.status,
    voidCause: row.voidCause ?? null,
    voidedByName:
      row.voidedByUserId === null
        ? null
        : fullName(
            row.voiderFirstName,
            row.voiderLastName,
            `Usuario #${row.voidedByUserId}`,
          ),
  }));

  return { items, truncated };
}

/** Una sesión (mismo profe, mismo horario, mismo día) con más regalos que el umbral. */
export interface CoachOverSession {
  /** Fecha de la clase (`YYYY-MM-DD`). */
  sessionDate: string;
  /** Hora de inicio del horario (`HH:MM`); NULL si el horario se borró. */
  startTime: string | null;
  /** Regalos vigentes que dio el profe en esa sesión. */
  gifts: number;
}

export interface GiftsByCoachRow {
  userId: number;
  name: string;
  gifts: number;
  /** Sesiones de la semana con MÁS regalos vigentes que el umbral (D-13 de la 218). */
  overSessions: CoachOverSession[];
}

export interface GiftsByCoach {
  /** Lunes de la semana (`YYYY-MM-DD`). */
  weekStart: string;
  /** Domingo de la semana (`YYYY-MM-DD`). */
  weekEnd: string;
  /** Umbral vigente del gimnasio: se marca la sesión con más regalos que esto. */
  warnAfter: number;
  total: number;
  /** Del que más regaló al que menos; los empates, por nombre. */
  coaches: GiftsByCoachRow[];
}

/**
 * Regalos vigentes que dio cada profe en una semana de lunes a domingo (ME-06).
 * `weeksBack` 0 es la semana de `todayLocal`; 1, la anterior; etc. La semana se
 * mide por la fecha de la clase (`session_date`, ya en hora de la sede). Un
 * profe sin regalos esa semana no sale.
 * `branchIds` undefined = todo el gimnasio; un arreglo vacío no devuelve nada
 * sin consultar.
 *
 * D-13 de la 218: cada profe trae además `overSessions`, las sesiones (mismo
 * profe, mismo horario y mismo día) con más regalos vigentes que `warnAfter`;
 * los anulados no cuentan. La regla pura `coachSessionOverWarn` es la fuente de
 * verdad: el HAVING solo reduce las filas que llegan.
 */
export async function giftsByCoach(
  db: DbInstance,
  ctx: TenantContext,
  filters: Pick<AdminGiftFilters, "branchIds" | "todayLocal"> & {
    weeksBack: number;
    warnAfter: number;
  },
): Promise<GiftsByCoach> {
  const { branchIds, todayLocal, weeksBack, warnAfter } = filters;
  const weekStart = addDays(giftWeekRange(todayLocal).start, -7 * weeksBack);
  const weekEnd = addDays(weekStart, 6);
  if (branchIds !== undefined && branchIds.length === 0) {
    return { weekStart, weekEnd, warnAfter, total: 0, coaches: [] };
  }

  // El `tenantWhere` va literal en el `.where(...)`; solo el filtro de sede es opcional.
  const giftBranch: SQL[] =
    branchIds !== undefined
      ? [inArray(schema.auraGifts.branchId, [...branchIds])]
      : [];

  const rows = await db
    .select({
      userId: schema.auraGifts.giverUserId,
      firstName: schema.users.firstName,
      lastName: schema.users.lastName,
      gifts: sql<number>`COUNT(*)`,
    })
    .from(schema.auraGifts)
    .innerJoin(
      schema.users,
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.id, schema.auraGifts.giverUserId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.auraGifts, ctx),
        eq(schema.auraGifts.giverKind, "profe"),
        eq(schema.auraGifts.status, "vigente"),
        gte(schema.auraGifts.sessionDate, weekStart),
        lte(schema.auraGifts.sessionDate, weekEnd),
        ...giftBranch,
      ),
    )
    .groupBy(
      schema.auraGifts.giverUserId,
      schema.users.firstName,
      schema.users.lastName,
    );

  // Segunda agregación: regalos por profe y sesión (horario + día), solo las que
  // pasan del umbral. Mismo rango, mismo estado y mismo filtro de sede.
  const sessionRows = await db
    .select({
      userId: schema.auraGifts.giverUserId,
      scheduleId: schema.auraGifts.scheduleId,
      sessionDate: schema.auraGifts.sessionDate,
      startTime: schema.schedules.startTime,
      gifts: sql<number>`COUNT(*)`,
    })
    .from(schema.auraGifts)
    .leftJoin(
      schema.schedules,
      and(
        tenantWhere(schema.schedules, ctx),
        eq(schema.schedules.id, schema.auraGifts.scheduleId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.auraGifts, ctx),
        eq(schema.auraGifts.giverKind, "profe"),
        eq(schema.auraGifts.status, "vigente"),
        isNotNull(schema.auraGifts.scheduleId),
        gte(schema.auraGifts.sessionDate, weekStart),
        lte(schema.auraGifts.sessionDate, weekEnd),
        ...giftBranch,
      ),
    )
    .groupBy(
      schema.auraGifts.giverUserId,
      schema.auraGifts.scheduleId,
      schema.auraGifts.sessionDate,
      schema.schedules.startTime,
    )
    .having(sql`COUNT(*) > ${warnAfter}`);

  const overByCoach = new Map<number, CoachOverSession[]>();
  for (const row of sessionRows) {
    const gifts = Number(row.gifts);
    if (!coachSessionOverWarn(gifts, warnAfter)) continue;
    const list = overByCoach.get(row.userId) ?? [];
    list.push({
      sessionDate: String(row.sessionDate),
      startTime: row.startTime,
      gifts,
    });
    overByCoach.set(row.userId, list);
  }
  for (const list of overByCoach.values()) {
    list.sort(
      (a, b) =>
        a.sessionDate.localeCompare(b.sessionDate) ||
        (a.startTime ?? "").localeCompare(b.startTime ?? ""),
    );
  }

  const coaches = rows
    .map<GiftsByCoachRow>((row) => ({
      userId: row.userId,
      name: fullName(row.firstName, row.lastName, `Usuario #${row.userId}`),
      gifts: Number(row.gifts),
      overSessions: overByCoach.get(row.userId) ?? [],
    }))
    .sort((a, b) => b.gifts - a.gifts || a.name.localeCompare(b.name, "es"));
  const total = coaches.reduce((sum, coach) => sum + coach.gifts, 0);
  return { weekStart, weekEnd, warnAfter, total, coaches };
}
