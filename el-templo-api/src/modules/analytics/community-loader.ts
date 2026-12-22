// Module: analytics — lectura de los datos crudos de Comunidad (fase 231, plan 02)
/**
 * Lee de la base lo que hace falta para armar la ficha de cada alumno en las
 * dos quincenas (la elegida y la anterior). NO decide nada: trae filas crudas,
 * pasa los instantes UTC al día de la zona de la sede de ficha de la persona
 * (PD-03, D-09, D-20) y deja las reglas a `community-definitions.ts` y a
 * `community-people.ts` (T-02).
 *
 * Una sola lectura por tabla, nunca una por persona (T-04): la cantidad de
 * consultas no depende de cuántos alumnos haya, salvo por los lotes de 1.000
 * ids de los `IN (...)`.
 *
 * Reglas de este archivo:
 * - Los `timestamp` se piden en UTC con margen (`utcBounds`) y se recortan
 *   después por el día de la zona de cada persona. Prohibido `CONVERT_TZ`,
 *   `rangeConditions` sobre un `timestamp` y `getWeekRange` (lunes a sábado).
 * - `member_logins` solo tiene índice por `(user_id, logged_in_at)`: siempre
 *   se filtra por `user_id IN (...)`, nunca solo por fecha (T-231-05).
 * - Todo lo anterior al rango (primer ingreso, primer regalo recibido) se
 *   resuelve con un `MIN` por persona en la base: vuelve una fila por persona
 *   y no se trae el historial.
 * - `tenantWhere` en la tabla base y en el `ON` de cada join (T-231-03).
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import {
  and,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  min,
  or,
  sql,
} from "drizzle-orm";
import * as schema from "../../db/schema";
// Path directo, NUNCA por el barrel `shared/index.ts` (fase 169).
import { tenantWhere, type TenantContext } from "../shared/tenant";
import {
  addDays,
  DEFAULT_TENANT_TIMEZONE,
  todayInTz,
} from "../shared/date-utils";
import {
  planReferenceDay,
  type PlanSubscription,
} from "./community-definitions";
import type { Quincena } from "./community-types";

// ---------------------------------------------------------------------------
// Forma del dataset
// ---------------------------------------------------------------------------

/** Cantidad de ids por `IN (...)`. */
export const ID_BATCH_SIZE = 1000;

export interface CommunityBranch {
  id: number;
  /** La calle (`branches.name`): las sedes se nombran por calle (P-08). */
  name: string;
  /** `AR` o `ES`. */
  country: string;
  timezone: string;
}

/** Un alumno que asistió en alguna de las dos quincenas. */
export interface CommunityMember {
  id: number;
  /** Nombre y apellido; vacío si la cuenta no tiene ninguno. */
  name: string;
  /** Sede de ficha (`users.branch_id`). */
  branchId: number;
  /** Zona de la sede de ficha: corta todos sus instantes (PD-03). */
  timezone: string;
  /** Primera asistencia, sin límite de fecha (PD-10). */
  firstAttendanceDate: string | null;
  /** Inicio de la primera suscripción que no es de prueba, en cualquier estado (PD-10). */
  firstPaidSubscriptionStart: string | null;
  /**
   * Suscripciones que tocan alguno de los dos días de referencia del plan
   * (PD-11), con la baja ya pasada al día de la zona de ficha (PD-03).
   */
  subscriptions: PlanSubscription[];
  /** Plataforma del último ingreso que la trae, sin límite de fecha (PD-12). */
  loginPlatform: string | null;
  /** Plataformas de sus tokens de avisos (PD-12). */
  tokenPlatforms: string[];
  /** Alguna foto `aprobada`, hoy (PD-13, D-18). */
  hasApprovedPhoto: boolean;
  /** `member_profiles.community_consent`, hoy: `acepto`, `no_acepto` o null (D-18). */
  consent: string | null;
  /** Tiene algún token de avisos, hoy (PD-13). */
  hasToken: boolean;
}

export interface CommunityAttendance {
  id: number;
  userId: number;
  branchId: number;
  scheduleId: number | null;
  sessionDate: string;
  source: string;
  /** `schedules.start_time` ("HH:MM"); null si la visita no tiene horario. */
  startTime: string | null;
}

/** Regalo vigente (PD-06). Los anulados no se cargan. */
export interface CommunityGift {
  id: number;
  giverUserId: number;
  receiverUserId: number;
  kind: "alumno" | "profe";
  /** Fecha local de la clase. */
  sessionDate: string;
  giverAttendanceId: number | null;
  /**
   * Día (zona de ficha de quien regaló) en que se dio. Null si quien regaló no
   * es un alumno cargado (un profe): no cuenta como día de app de nadie.
   */
  givenDay: string | null;
}

/** Fila de lista abierta (PD-07): una por persona, horario y clase. */
export interface CommunityListOpen {
  userId: number;
  scheduleId: number;
  /** Fecha local de la CLASE. */
  sessionDate: string;
  /** Día (zona de ficha) de la primera apertura. */
  firstDay: string;
  /** Día (zona de ficha) de la última apertura. */
  lastDay: string;
}

export interface CommunityDataset {
  periods: { current: Quincena; previous: Quincena };
  branches: Map<number, CommunityBranch>;
  members: Map<number, CommunityMember>;
  /** Asistencias de las dos quincenas, de alumnos (D-14), por `session_date`. */
  attendances: CommunityAttendance[];
  /**
   * Regalos vigentes con clase en el rango o dados en el rango (por
   * `created_at`). Los cargados por `created_at` sirven solo para los días de
   * app: dado y recibido se cuentan siempre por `sessionDate` dentro del período.
   */
  gifts: CommunityGift[];
  /** Menor `sessionDate` de un regalo vigente recibido, sin límite hacia atrás. */
  firstGiftReceived: Map<number, string>;
  listOpens: CommunityListOpen[];
  /**
   * PD-08: días en que la persona abrió la app (ingreso, apertura de lista o
   * regalo dado), desde un día antes de la primera quincena hasta un día
   * después de la segunda (los embudos miran un día antes y uno después).
   */
  appDays: Map<number, Set<string>>;
  /** PD-08: primer día en que abrió la app, sin límite hacia atrás (D-21). */
  firstAppDay: Map<number, string>;
}

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/**
 * Corta una lista de ids en lotes y corre `run` por cada uno, uno detrás de
 * otro: cada llamada ocupa una sola conexión del pool. Sin ids no consulta nada.
 */
export async function inBatches<T>(
  ids: readonly number[],
  run: (batch: number[]) => Promise<T[]>,
): Promise<T[]> {
  const results: T[][] = [];
  for (let i = 0; i < ids.length; i += ID_BATCH_SIZE) {
    results.push(await run(ids.slice(i, i + ID_BATCH_SIZE)));
  }
  return results.flat();
}

/**
 * Límites UTC (semiabierto) para pedir un `timestamp` que, en la zona de
 * cualquier sede, caiga en `[start - 1 día, end + 1 día]` (los días de app que
 * se conservan). Una zona se desvía como mucho 14 horas del UTC: el margen de
 * dos días a cada lado sobra y se recorta después con el día local exacto.
 */
export function utcBounds(range: { start: string; end: string }): {
  from: Date;
  to: Date;
} {
  return {
    from: new Date(`${addDays(range.start, -3)}T00:00:00Z`),
    to: new Date(`${addDays(range.end, 4)}T00:00:00Z`),
  };
}

function fullName(first: string | null, last: string | null): string {
  return `${first ?? ""} ${last ?? ""}`.trim();
}

// ---------------------------------------------------------------------------
// Cargador
// ---------------------------------------------------------------------------

/**
 * Lee los datos crudos de las dos quincenas. Las quincenas son contiguas
 * (`previous` termina el domingo anterior al lunes en que arranca `current`).
 */
export async function loadCommunityDataset(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  periods: { current: Quincena; previous: Quincena },
): Promise<CommunityDataset> {
  const range = { start: periods.previous.start, end: periods.current.end };
  const bounds = utcBounds(range);
  const appFrom = addDays(range.start, -1);
  const appTo = addDays(range.end, 1);

  // Sedes del gimnasio y asistencias de alumnos (D-14): lo que fija a quién se
  // le pide todo lo demás.
  const [branchRows, attendanceRows] = await Promise.all([
    db
      .select({
        id: schema.branches.id,
        name: schema.branches.name,
        country: schema.branches.country,
        timezone: schema.branches.timezone,
      })
      .from(schema.branches)
      .where(tenantWhere(schema.branches, ctx)),
    db
      .select({
        id: schema.attendance.id,
        userId: schema.attendance.memberId,
        branchId: schema.attendance.branchId,
        scheduleId: schema.attendance.scheduleId,
        sessionDate: schema.attendance.sessionDate,
        source: schema.attendance.source,
        startTime: schema.schedules.startTime,
      })
      .from(schema.attendance)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.attendance.memberId),
          eq(schema.users.role, "member"),
          isNull(schema.users.deletedAt),
        ),
      )
      .leftJoin(
        schema.schedules,
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, schema.attendance.scheduleId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          gte(schema.attendance.sessionDate, range.start),
          lte(schema.attendance.sessionDate, range.end),
        ),
      )
      .orderBy(schema.attendance.id),
  ]);

  const branches = new Map<number, CommunityBranch>();
  for (const row of branchRows) branches.set(row.id, row);

  const attendances: CommunityAttendance[] = attendanceRows;
  const ids = [...new Set(attendances.map((row) => row.userId))];

  const dataset: CommunityDataset = {
    periods,
    branches,
    members: new Map(),
    attendances,
    gifts: [],
    firstGiftReceived: new Map(),
    listOpens: [],
    appDays: new Map(),
    firstAppDay: new Map(),
  };
  // Sin ids, el cargador no consulta más.
  if (ids.length === 0) return dataset;

  // En tres tandas de cinco: el pool tiene 10 conexiones y lo comparten las
  // demás rutas, así que un pedido de Comunidad nunca las ocupa todas.
  const [memberRows, giftRows, firstGiftRows, listOpenRows, loginRows] =
    await Promise.all([
      inBatches(ids, (batch) =>
        db
          .select({
            id: schema.users.id,
            firstName: schema.users.firstName,
            lastName: schema.users.lastName,
            branchId: schema.users.branchId,
          })
          .from(schema.users)
          .where(
            and(
              tenantWhere(schema.users, ctx),
              inArray(schema.users.id, batch),
            ),
          ),
      ),
      // Regalos vigentes con clase en el rango, o dados (created_at) en el rango.
      db
        .select({
          id: schema.auraGifts.id,
          giverUserId: schema.auraGifts.giverUserId,
          receiverUserId: schema.auraGifts.receiverUserId,
          kind: schema.auraGifts.giverKind,
          sessionDate: schema.auraGifts.sessionDate,
          giverAttendanceId: schema.auraGifts.giverAttendanceId,
          createdAt: schema.auraGifts.createdAt,
        })
        .from(schema.auraGifts)
        .where(
          and(
            tenantWhere(schema.auraGifts, ctx),
            eq(schema.auraGifts.status, "vigente"),
            or(
              and(
                gte(schema.auraGifts.sessionDate, range.start),
                lte(schema.auraGifts.sessionDate, range.end),
              ),
              and(
                gte(schema.auraGifts.createdAt, bounds.from),
                lt(schema.auraGifts.createdAt, bounds.to),
              ),
            ),
          ),
        ),
      inBatches(ids, (batch) =>
        db
          .select({
            userId: schema.auraGifts.receiverUserId,
            first: min(schema.auraGifts.sessionDate),
          })
          .from(schema.auraGifts)
          .where(
            and(
              tenantWhere(schema.auraGifts, ctx),
              eq(schema.auraGifts.status, "vigente"),
              inArray(schema.auraGifts.receiverUserId, batch),
            ),
          )
          .groupBy(schema.auraGifts.receiverUserId),
      ),
      // Listas con clase en el rango o con alguna apertura en el rango.
      inBatches(ids, (batch) =>
        db
          .select({
            userId: schema.communityListOpens.userId,
            scheduleId: schema.communityListOpens.scheduleId,
            sessionDate: schema.communityListOpens.sessionDate,
            firstOpenedAt: schema.communityListOpens.firstOpenedAt,
            lastOpenedAt: schema.communityListOpens.lastOpenedAt,
          })
          .from(schema.communityListOpens)
          .where(
            and(
              tenantWhere(schema.communityListOpens, ctx),
              inArray(schema.communityListOpens.userId, batch),
              or(
                and(
                  gte(schema.communityListOpens.sessionDate, range.start),
                  lte(schema.communityListOpens.sessionDate, range.end),
                ),
                and(
                  gte(schema.communityListOpens.firstOpenedAt, bounds.from),
                  lt(schema.communityListOpens.firstOpenedAt, bounds.to),
                ),
                and(
                  gte(schema.communityListOpens.lastOpenedAt, bounds.from),
                  lt(schema.communityListOpens.lastOpenedAt, bounds.to),
                ),
              ),
            ),
          ),
      ),
      // Ingresos a la app del rango: filtrados por usuario (el índice es por
      // `(user_id, logged_in_at)`) y por fecha.
      inBatches(ids, (batch) =>
        db
          .select({
            userId: schema.memberLogins.userId,
            loggedInAt: schema.memberLogins.loggedInAt,
          })
          .from(schema.memberLogins)
          .where(
            and(
              tenantWhere(schema.memberLogins, ctx),
              inArray(schema.memberLogins.userId, batch),
              gte(schema.memberLogins.loggedInAt, bounds.from),
              lt(schema.memberLogins.loggedInAt, bounds.to),
            ),
          ),
      ),
    ]);
  const [
    firstLoginRows,
    firstOpenRows,
    firstGivenRows,
    firstAttendanceRows,
    firstPaidRows,
  ] = await Promise.all([
    // D-21: el primer día de app sin límite hacia atrás, un MIN por persona en
    // cada una de las tres fuentes.
    inBatches(ids, (batch) =>
      db
        .select({
          userId: schema.memberLogins.userId,
          first: min(schema.memberLogins.loggedInAt),
        })
        .from(schema.memberLogins)
        .where(
          and(
            tenantWhere(schema.memberLogins, ctx),
            inArray(schema.memberLogins.userId, batch),
          ),
        )
        .groupBy(schema.memberLogins.userId),
    ),
    inBatches(ids, (batch) =>
      db
        .select({
          userId: schema.communityListOpens.userId,
          first: min(schema.communityListOpens.firstOpenedAt),
        })
        .from(schema.communityListOpens)
        .where(
          and(
            tenantWhere(schema.communityListOpens, ctx),
            inArray(schema.communityListOpens.userId, batch),
          ),
        )
        .groupBy(schema.communityListOpens.userId),
    ),
    inBatches(ids, (batch) =>
      db
        .select({
          userId: schema.auraGifts.giverUserId,
          first: min(schema.auraGifts.createdAt),
        })
        .from(schema.auraGifts)
        .where(
          and(
            tenantWhere(schema.auraGifts, ctx),
            eq(schema.auraGifts.status, "vigente"),
            eq(schema.auraGifts.giverKind, "alumno"),
            inArray(schema.auraGifts.giverUserId, batch),
          ),
        )
        .groupBy(schema.auraGifts.giverUserId),
    ),
    // PD-10: primera asistencia, sin límite de fecha (un MIN por persona).
    inBatches(ids, (batch) =>
      db
        .select({
          userId: schema.attendance.memberId,
          first: min(schema.attendance.sessionDate),
        })
        .from(schema.attendance)
        .where(
          and(
            tenantWhere(schema.attendance, ctx),
            inArray(schema.attendance.memberId, batch),
          ),
        )
        .groupBy(schema.attendance.memberId),
    ),
    // PD-10: primera suscripción cuyo plan no es de prueba, en cualquier estado.
    inBatches(ids, (batch) =>
      db
        .select({
          userId: schema.subscriptions.userId,
          first: min(schema.subscriptions.startDate),
        })
        .from(schema.subscriptions)
        .innerJoin(
          schema.subscriptionPlans,
          and(
            tenantWhere(schema.subscriptionPlans, ctx),
            eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
            eq(schema.subscriptionPlans.isTrial, false),
          ),
        )
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            inArray(schema.subscriptions.userId, batch),
          ),
        )
        .groupBy(schema.subscriptions.userId),
    ),
  ]);
  const [subscriptionRows, platformRows, tokenRows, photoRows, consentRows] =
    await Promise.all([
      // PD-11: suscripciones que tocan alguno de los dos días de referencia. Se
      // piden las que empezaron a más tardar el día de referencia nuevo y no
      // terminaron antes del viejo; `subscriptionOn` decide cuál vale en cada uno.
      inBatches(ids, (batch) =>
        db
          .select({
            id: schema.subscriptions.id,
            userId: schema.subscriptions.userId,
            startDate: schema.subscriptions.startDate,
            endDate: schema.subscriptions.endDate,
            status: schema.subscriptions.status,
            cancelledAt: schema.subscriptions.cancelledAt,
            membershipKind: schema.subscriptions.membershipKind,
            durationDays: schema.subscriptionPlans.durationDays,
            isTrial: schema.subscriptionPlans.isTrial,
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
              inArray(schema.subscriptions.userId, batch),
              lte(
                schema.subscriptions.startDate,
                planReferenceDay(periods.current.start),
              ),
              or(
                isNull(schema.subscriptions.endDate),
                gte(
                  schema.subscriptions.endDate,
                  planReferenceDay(periods.previous.start),
                ),
              ),
            ),
          ),
      ),
      // PD-12: la plataforma del último ingreso que la trae (hora y, si empatan,
      // id mayor), sin límite de fecha. Un solo recorrido por el índice
      // `(user_id, logged_in_at)`, una fila por persona.
      inBatches(ids, async (batch) => {
        const [rows] = await db.execute(sql`
        SELECT ranked.user_id AS userId, ranked.platform AS platform
        FROM (
          SELECT user_id, platform,
                 ROW_NUMBER() OVER (
                   PARTITION BY user_id
                   ORDER BY logged_in_at DESC, id DESC
                 ) AS rn
          FROM member_logins
          WHERE tenant_id = ${ctx.tenantId}
            AND platform IS NOT NULL
            AND user_id IN (${sql.join(
              batch.map((id) => sql`${id}`),
              sql`, `,
            )})
        ) ranked
        WHERE ranked.rn = 1
      `);
        return rows as unknown as { userId: number; platform: string }[];
      }),
      inBatches(ids, (batch) =>
        db
          .selectDistinct({
            userId: schema.deviceTokens.userId,
            platform: schema.deviceTokens.platform,
          })
          .from(schema.deviceTokens)
          .where(
            and(
              tenantWhere(schema.deviceTokens, ctx),
              inArray(schema.deviceTokens.userId, batch),
            ),
          ),
      ),
      inBatches(ids, (batch) =>
        db
          .selectDistinct({ userId: schema.memberPhotos.userId })
          .from(schema.memberPhotos)
          .where(
            and(
              tenantWhere(schema.memberPhotos, ctx),
              eq(schema.memberPhotos.status, "aprobada"),
              inArray(schema.memberPhotos.userId, batch),
            ),
          ),
      ),
      inBatches(ids, (batch) =>
        db
          .select({
            userId: schema.memberProfiles.userId,
            consent: schema.memberProfiles.communityConsent,
          })
          .from(schema.memberProfiles)
          .where(
            and(
              tenantWhere(schema.memberProfiles, ctx),
              inArray(schema.memberProfiles.userId, batch),
            ),
          ),
      ),
    ]);

  const firstAttendance = new Map(
    firstAttendanceRows.map((row) => [row.userId, row.first]),
  );
  const firstPaid = new Map(
    firstPaidRows.map((row) => [row.userId, row.first]),
  );
  const loginPlatform = new Map(
    platformRows.map((row) => [row.userId, row.platform]),
  );
  const consent = new Map(consentRows.map((row) => [row.userId, row.consent]));
  const photos = new Set(photoRows.map((row) => row.userId));
  const tokens = new Map<number, string[]>();
  for (const row of tokenRows) {
    const list = tokens.get(row.userId) ?? [];
    list.push(row.platform);
    tokens.set(row.userId, list);
  }

  for (const row of memberRows) {
    const branch = branches.get(row.branchId);
    const tokenPlatforms = tokens.get(row.id) ?? [];
    dataset.members.set(row.id, {
      id: row.id,
      name: fullName(row.firstName, row.lastName),
      branchId: row.branchId,
      timezone: branch?.timezone ?? DEFAULT_TENANT_TIMEZONE,
      firstAttendanceDate: firstAttendance.get(row.id) ?? null,
      firstPaidSubscriptionStart: firstPaid.get(row.id) ?? null,
      subscriptions: [],
      loginPlatform: loginPlatform.get(row.id) ?? null,
      tokenPlatforms,
      hasApprovedPhoto: photos.has(row.id),
      consent: consent.get(row.id) ?? null,
      hasToken: tokenPlatforms.length > 0,
    });
  }

  // PD-11 / PD-03: la baja se pasa al día de la zona de ficha antes de decidir.
  for (const row of subscriptionRows) {
    const member = dataset.members.get(row.userId);
    if (member === undefined) continue;
    member.subscriptions.push({
      id: row.id,
      startDate: row.startDate,
      endDate: row.endDate,
      status: row.status,
      cancelledOn:
        row.status === "cancelled" && row.cancelledAt !== null
          ? todayInTz(member.timezone, row.cancelledAt)
          : null,
      durationDays: row.durationDays,
      isTrial: row.isTrial,
      membershipKind: row.membershipKind,
    });
  }

  /** PD-03: el instante pasa al día de la zona de la sede de ficha. */
  const dayOf = (userId: number, instant: Date): string | null => {
    const member = dataset.members.get(userId);
    return member === undefined ? null : todayInTz(member.timezone, instant);
  };
  const addAppDay = (userId: number, day: string | null): void => {
    if (day === null || day < appFrom || day > appTo) return;
    const days = dataset.appDays.get(userId) ?? new Set<string>();
    days.add(day);
    dataset.appDays.set(userId, days);
  };

  for (const row of loginRows) {
    addAppDay(row.userId, dayOf(row.userId, row.loggedInAt));
  }

  for (const row of listOpenRows) {
    const firstDay = dayOf(row.userId, row.firstOpenedAt);
    const lastDay = dayOf(row.userId, row.lastOpenedAt);
    if (firstDay === null || lastDay === null) continue;
    dataset.listOpens.push({
      userId: row.userId,
      scheduleId: row.scheduleId,
      sessionDate: row.sessionDate,
      firstDay,
      lastDay,
    });
    addAppDay(row.userId, firstDay);
    addAppDay(row.userId, lastDay);
  }

  for (const row of giftRows) {
    const involved =
      dataset.members.has(row.giverUserId) ||
      dataset.members.has(row.receiverUserId);
    if (!involved) continue;
    const givenDay =
      row.kind === "alumno" ? dayOf(row.giverUserId, row.createdAt) : null;
    dataset.gifts.push({
      id: row.id,
      giverUserId: row.giverUserId,
      receiverUserId: row.receiverUserId,
      kind: row.kind,
      sessionDate: row.sessionDate,
      giverAttendanceId: row.giverAttendanceId,
      givenDay,
    });
    if (row.kind === "alumno") addAppDay(row.giverUserId, givenDay);
  }

  for (const row of firstGiftRows) {
    if (row.first !== null)
      dataset.firstGiftReceived.set(row.userId, row.first);
  }

  // El primer instante entre las tres fuentes, y de ahí su día.
  const earliest = new Map<number, Date>();
  for (const row of [...firstLoginRows, ...firstOpenRows, ...firstGivenRows]) {
    if (row.first === null) continue;
    const current = earliest.get(row.userId);
    if (current === undefined || row.first < current) {
      earliest.set(row.userId, row.first);
    }
  }
  for (const [userId, instant] of earliest) {
    const day = dayOf(userId, instant);
    if (day !== null) dataset.firstAppDay.set(userId, day);
  }

  return dataset;
}
