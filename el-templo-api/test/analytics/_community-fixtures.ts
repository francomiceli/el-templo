/**
 * Fase 231 (plan 02) — siembra compartida por los tests de Comunidad (planes 02 a 08).
 *
 * Todo se inserta con Drizzle y `tenantValues(ctx, ...)`: ninguna fila se escribe
 * por `dbPool.query` con una `Date` de JavaScript (esa ruta usa la zona del proceso
 * y corre los instantes). Drizzle escribe y lee los `timestamp` en UTC, así que un
 * instante sembrado con `instant(dia, "HH:MM", zona)` es el que la API lee.
 *
 * Reglas para quien use este archivo:
 * - Ninguna fecha fija: las quincenas salen de `periodsFor()`, que usa
 *   `closedQuincenas(todayInTz(zona))`.
 * - Ningún id de usuario hardcodeado: las personas salen de `seedPerson`.
 * - Toda función acepta `ctx` para sembrar el gimnasio 2 (`TENANT_DOS`); sin `ctx`
 *   siembra en El Templo.
 * - Orden de limpieza en `afterAll`: `cleanAllTestData(app)` y DESPUÉS
 *   `cleanupCommunity(app)` (las sedes no las limpia `cleanAllTestData`).
 *
 * Firmas (todas `async` salvo las tres primeras):
 *   COM_CTX: TenantContext
 *   periodsFor(tz?): { current: Quincena; previous: Quincena }
 *   instant(day, "HH:MM", tz): Date
 *   dayInQuincena(quincena, offset): string          // quincena.start + offset
 *   seedBranch(app, opts?): Promise<ComBranch>
 *   seedPerson(app, opts): Promise<ComPerson>
 *   seedPeople(app, count, opts): Promise<ComPerson[]>   // un solo INSERT
 *   seedClass(app, { branchId, startTime?, dayOfWeek?, ctx? }): Promise<number>
 *   seedVisit(app, { userId, branchId, scheduleId?, sessionDate, source?, ctx? }): Promise<number>
 *   seedLogin(app, { userId, at, platform?, ctx? }): Promise<void>
 *   seedListOpen(app, { userId, scheduleId, sessionDate, first, last?, ctx? }): Promise<void>
 *   seedPeerGift(app, { giverUserId, receiverUserId, ..., givenAt, status?, ctx? }): Promise<number>
 *   seedCoachGift(app, { coachUserId, receiverUserId, ..., givenAt, ctx? }): Promise<number>
 *   cleanupCommunity(app): Promise<void>
 *   seedPlan(app, { durationDays, isTrial?, ctx? }): Promise<number>
 *   seedSubscription(app, { userId, planId, branchId, startDate, endDate?, status?, cancelledAt?, membershipKind?, ctx? }): Promise<number>
 *   seedPhoto(app, { userId, status, ctx? }) / seedToken(app, { userId, platform, ctx? }) / seedConsent(app, { userId, value, ctx? }): Promise<void>
 */
import type { FastifyInstance } from "fastify";
import { and, eq, inArray } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  addDays,
  buildClassDateTime,
  DEFAULT_TENANT_TIMEZONE,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import {
  closedQuincenas,
  previousQuincena,
} from "../../src/modules/analytics/community-definitions";
import type { Quincena } from "../../src/modules/analytics/community-types";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

export const COM_CTX: TenantContext = { tenantId: TENANT_TEMPLO };

let seq = 0;
function nextSeq(): number {
  seq += 1;
  return seq;
}

/** Sufijo único por corrida: los emails y códigos no se repiten entre archivos del worker. */
const RUN = Date.now().toString(36);

/** Sedes creadas por `seedBranch`, para que `cleanupCommunity` las borre. */
const createdBranches: { id: number; ctx: TenantContext }[] = [];

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

/**
 * Las dos quincenas cerradas más nuevas. `closedQuincenas` ofrece solo desde la
 * primera elegible; la anterior a esa (con datos pero no elegible) se arma con
 * `previousQuincena`. `tz` es la zona más atrasada del alcance (PD-02).
 */
export function periodsFor(tz: string = DEFAULT_TENANT_TIMEZONE): {
  current: Quincena;
  previous: Quincena;
} {
  const [current] = closedQuincenas(todayInTz(tz));
  return { current, previous: previousQuincena(current) };
}

/** Instante UTC de la hora de reloj `HH:MM` del `day` en la zona `tz`. */
export function instant(day: string, hhmm: string, tz: string): Date {
  return buildClassDateTime(day, hhmm, tz);
}

/** El día `offset` de la quincena (0 = el lunes en que arranca, 13 = el domingo de cierre). */
export function dayInQuincena(
  quincena: Pick<Quincena, "start">,
  offset: number,
): string {
  return addDays(quincena.start, offset);
}

// ---------------------------------------------------------------------------
// Sedes y personas
// ---------------------------------------------------------------------------

export interface ComBranch {
  id: number;
  name: string;
  timezone: string;
  country: string;
}

/** Sede propia con su zona. Se borra con `cleanupCommunity`. */
export async function seedBranch(
  app: FastifyInstance,
  opts: {
    tz?: string;
    country?: "AR" | "ES";
    name?: string;
    ctx?: TenantContext;
  } = {},
): Promise<ComBranch> {
  const ctx = opts.ctx ?? COM_CTX;
  const n = nextSeq();
  const timezone = opts.tz ?? DEFAULT_TENANT_TIMEZONE;
  const country = opts.country ?? "AR";
  const name = opts.name ?? `Calle Comunidad ${RUN} ${n}`;
  const [row] = await app.db
    .insert(schema.branches)
    .values(
      tenantValues(ctx, {
        name,
        code: `C231${RUN.slice(-5)}${n}`.slice(0, 20),
        country,
        timezone,
        isVirtual: false,
      }),
    )
    .$returningId();
  createdBranches.push({ id: row.id, ctx });
  return { id: row.id, name, timezone, country };
}

export interface ComPerson {
  id: number;
  firstName: string;
  lastName: string;
}

interface SeedPersonOptions {
  branchId: number;
  role?: (typeof schema.users.$inferInsert)["role"];
  firstName?: string;
  lastName?: string;
  /** Cuenta borrada (`deleted_at`). */
  deleted?: boolean;
  status?: (typeof schema.users.$inferInsert)["status"];
  /** Cuenta bonificada (`membership_kind_override`): igual es alumno (D-14). */
  bonified?: boolean;
  ctx?: TenantContext;
}

function personRow(opts: SeedPersonOptions): {
  email: string;
  firstName: string;
  lastName: string;
} {
  const n = nextSeq();
  return {
    email: `com231-${RUN}-${n}@test.com`,
    firstName: opts.firstName ?? `Nom${n}`,
    lastName: opts.lastName ?? `Ape${n}`,
  };
}

/**
 * Alumno (o el `role` que se pida) insertado directo en `users`, sin pasar por
 * el registro: email único y un hash fijo (nadie inicia sesión con estas cuentas).
 */
export async function seedPerson(
  app: FastifyInstance,
  opts: SeedPersonOptions,
): Promise<ComPerson> {
  const ctx = opts.ctx ?? COM_CTX;
  const fields = personRow(opts);
  const [row] = await app.db
    .insert(schema.users)
    .values(
      tenantValues(ctx, {
        email: fields.email,
        passwordHash: "x",
        firstName: fields.firstName,
        lastName: fields.lastName,
        role: opts.role ?? "member",
        branchId: opts.branchId,
        status: opts.status ?? "activo",
        deletedAt: opts.deleted ? new Date() : null,
        membershipKindOverride: opts.bonified ? ("bonificada" as const) : null,
      }),
    )
    .$returningId();
  return { id: row.id, firstName: fields.firstName, lastName: fields.lastName };
}

/** `count` alumnos en un solo INSERT. Devuelve las fichas en el orden de los ids. */
export async function seedPeople(
  app: FastifyInstance,
  count: number,
  opts: SeedPersonOptions,
): Promise<ComPerson[]> {
  const ctx = opts.ctx ?? COM_CTX;
  const fields = Array.from({ length: count }, () => personRow(opts));
  await app.db.insert(schema.users).values(
    fields.map((f) =>
      tenantValues(ctx, {
        email: f.email,
        passwordHash: "x",
        firstName: f.firstName,
        lastName: f.lastName,
        role: opts.role ?? "member",
        branchId: opts.branchId,
        status: opts.status ?? "activo",
        deletedAt: opts.deleted ? new Date() : null,
        membershipKindOverride: opts.bonified ? ("bonificada" as const) : null,
      }),
    ),
  );
  const rows = await app.db
    .select({ id: schema.users.id, email: schema.users.email })
    .from(schema.users)
    .where(
      and(
        tenantWhere(schema.users, ctx),
        inArray(
          schema.users.email,
          fields.map((f) => f.email),
        ),
      ),
    );
  const idByEmail = new Map(rows.map((r) => [r.email, r.id]));
  return fields.map((f) => ({
    id: idByEmail.get(f.email) ?? 0,
    firstName: f.firstName,
    lastName: f.lastName,
  }));
}

// ---------------------------------------------------------------------------
// Clases, visitas, ingresos, listas y regalos
// ---------------------------------------------------------------------------

/** Horario de una sede (con su propia actividad). Devuelve el id del horario. */
export async function seedClass(
  app: FastifyInstance,
  opts: {
    branchId: number;
    startTime?: string;
    dayOfWeek?: number;
    ctx?: TenantContext;
  },
): Promise<number> {
  const ctx = opts.ctx ?? COM_CTX;
  const [activity] = await app.db
    .insert(schema.activities)
    .values(
      tenantValues(ctx, {
        name: `Act 231 ${RUN} ${nextSeq()}`,
        description: "231",
      }),
    )
    .$returningId();
  const [schedule] = await app.db
    .insert(schema.schedules)
    .values(
      tenantValues(ctx, {
        branchId: opts.branchId,
        activityId: activity.id,
        dayOfWeek: opts.dayOfWeek ?? 1,
        startTime: opts.startTime ?? "18:00",
        endTime: "19:00",
        isActive: true,
      }),
    )
    .$returningId();
  return schedule.id;
}

/**
 * Visita (asistencia confirmada). Se inserta con Drizzle y `tenantValues` porque
 * `seedAttendance` de los tests de Aura fija El Templo y no deja sembrar el gimnasio 2.
 */
export async function seedVisit(
  app: FastifyInstance,
  opts: {
    userId: number;
    branchId: number;
    scheduleId?: number | null;
    sessionDate: string;
    source?: "qr" | "manual" | "wellhub" | "wellhub_manual";
    ctx?: TenantContext;
  },
): Promise<number> {
  const ctx = opts.ctx ?? COM_CTX;
  const [row] = await app.db
    .insert(schema.attendance)
    .values(
      tenantValues(ctx, {
        memberId: opts.userId,
        branchId: opts.branchId,
        scheduleId: opts.scheduleId ?? null,
        sessionDate: opts.sessionDate,
        source: opts.source ?? "qr",
      }),
    )
    .$returningId();
  return row.id;
}

/** Ingreso a la app en el instante `at` (UTC). */
export async function seedLogin(
  app: FastifyInstance,
  opts: {
    userId: number;
    at: Date;
    platform?: string | null;
    ctx?: TenantContext;
  },
): Promise<void> {
  await app.db.insert(schema.memberLogins).values(
    tenantValues(opts.ctx ?? COM_CTX, {
      userId: opts.userId,
      loggedInAt: opts.at,
      platform: opts.platform ?? null,
    }),
  );
}

/** Fila de lista abierta con sus dos instantes (`last` por omisión es igual a `first`). */
export async function seedListOpen(
  app: FastifyInstance,
  opts: {
    userId: number;
    scheduleId: number;
    sessionDate: string;
    first: Date;
    last?: Date;
    ctx?: TenantContext;
  },
): Promise<void> {
  await app.db.insert(schema.communityListOpens).values(
    tenantValues(opts.ctx ?? COM_CTX, {
      userId: opts.userId,
      scheduleId: opts.scheduleId,
      sessionDate: opts.sessionDate,
      firstOpenedAt: opts.first,
      lastOpenedAt: opts.last ?? opts.first,
    }),
  );
}

interface GiftOptions {
  receiverUserId: number;
  branchId: number;
  scheduleId: number | null;
  /** Fecha local de la clase. */
  sessionDate: string;
  /** Instante en que se dio (`created_at`). */
  givenAt: Date;
  status?: "vigente" | "anulado";
  ctx?: TenantContext;
}

/** Regalo de un alumno. `giverAttendanceId` por omisión es único por regalo. */
export async function seedPeerGift(
  app: FastifyInstance,
  opts: GiftOptions & {
    giverUserId: number;
    giverAttendanceId?: number | null;
  },
): Promise<number> {
  const n = nextSeq();
  const [row] = await app.db
    .insert(schema.auraGifts)
    .values(
      tenantValues(opts.ctx ?? COM_CTX, {
        giverUserId: opts.giverUserId,
        receiverUserId: opts.receiverUserId,
        giverKind: "alumno",
        branchId: opts.branchId,
        scheduleId: opts.scheduleId,
        sessionDate: opts.sessionDate,
        giverAttendanceId: opts.giverAttendanceId ?? 900000 + n,
        receiverAttendanceId: 910000 + n,
        coachGiftDate: null,
        reason: "tecnica",
        amount: 1,
        status: opts.status ?? "vigente",
        createdAt: opts.givenAt,
      }),
    )
    .$returningId();
  return row.id;
}

/** Regalo de un profe (`coachUserId` es la cuenta del profe). */
export async function seedCoachGift(
  app: FastifyInstance,
  opts: GiftOptions & { coachUserId: number },
): Promise<number> {
  const n = nextSeq();
  const [row] = await app.db
    .insert(schema.auraGifts)
    .values(
      tenantValues(opts.ctx ?? COM_CTX, {
        giverUserId: opts.coachUserId,
        receiverUserId: opts.receiverUserId,
        giverKind: "profe",
        branchId: opts.branchId,
        scheduleId: opts.scheduleId,
        sessionDate: opts.sessionDate,
        giverAttendanceId: null,
        receiverAttendanceId: 920000 + n,
        coachGiftDate: opts.sessionDate,
        reason: "tecnica",
        amount: 2,
        status: opts.status ?? "vigente",
        createdAt: opts.givenAt,
      }),
    )
    .$returningId();
  return row.id;
}

// ---------------------------------------------------------------------------
// Plan, suscripción, foto, token y cartel (tarea 2)
// ---------------------------------------------------------------------------

/** Plan de `durationDays` días (`isTrial` para uno de prueba). Devuelve el id. */
export async function seedPlan(
  app: FastifyInstance,
  opts: { durationDays: number; isTrial?: boolean; ctx?: TenantContext },
): Promise<number> {
  const [row] = await app.db
    .insert(schema.subscriptionPlans)
    .values(
      tenantValues(opts.ctx ?? COM_CTX, {
        name: `Plan 231 ${RUN} ${nextSeq()}`,
        planTier: "flex" as const,
        bookingMode: "flexible" as const,
        planCategory: "presencial" as const,
        priceRegular: 15000,
        priceZero: 10000,
        durationDays: opts.durationDays,
        classesPerWeek: 3,
        isTrial: opts.isTrial ?? false,
      }),
    )
    .$returningId();
  return row.id;
}

/** Suscripción. `cancelledAt` es el instante UTC de la baja (con `status: "cancelled"`). */
export async function seedSubscription(
  app: FastifyInstance,
  opts: {
    userId: number;
    planId: number;
    branchId: number;
    startDate: string;
    endDate?: string | null;
    status?: (typeof schema.subscriptions.$inferInsert)["status"];
    cancelledAt?: Date | null;
    membershipKind?: "paga" | "bonificada" | "staff";
    ctx?: TenantContext;
  },
): Promise<number> {
  const [row] = await app.db
    .insert(schema.subscriptions)
    .values(
      tenantValues(opts.ctx ?? COM_CTX, {
        userId: opts.userId,
        planId: opts.planId,
        branchId: opts.branchId,
        status: opts.status ?? "active",
        startDate: opts.startDate,
        endDate: opts.endDate === undefined ? null : opts.endDate,
        pricePaid: 15000,
        currency: "ARS",
        priceTypeApplied: "regular" as const,
        membershipKind: opts.membershipKind ?? "paga",
        cancelledAt: opts.cancelledAt ?? null,
      }),
    )
    .$returningId();
  return row.id;
}

/** Foto del alumno en el estado indicado. */
export async function seedPhoto(
  app: FastifyInstance,
  opts: {
    userId: number;
    status: "pendiente" | "aprobada" | "rechazada";
    ctx?: TenantContext;
  },
): Promise<void> {
  await app.db.insert(schema.memberPhotos).values(
    tenantValues(opts.ctx ?? COM_CTX, {
      userId: opts.userId,
      storageKey: `com231/${RUN}/${nextSeq()}.jpg`,
      status: opts.status,
    }),
  );
}

/** Token de avisos (el token es único en toda la base: se genera uno nuevo). */
export async function seedToken(
  app: FastifyInstance,
  opts: { userId: number; platform: "android" | "ios"; ctx?: TenantContext },
): Promise<void> {
  await app.db.insert(schema.deviceTokens).values(
    tenantValues(opts.ctx ?? COM_CTX, {
      userId: opts.userId,
      token: `com231-${RUN}-${nextSeq()}`,
      platform: opts.platform,
    }),
  );
}

/** Respuesta al cartel de comunidad. Sin llamar a esta función, el alumno no respondió. */
export async function seedConsent(
  app: FastifyInstance,
  opts: {
    userId: number;
    value: "acepto" | "no_acepto";
    ctx?: TenantContext;
  },
): Promise<void> {
  await app.db.insert(schema.memberProfiles).values(
    tenantValues(opts.ctx ?? COM_CTX, {
      userId: opts.userId,
      communityConsent: opts.value,
    }),
  );
}

// ---------------------------------------------------------------------------
// Limpieza
// ---------------------------------------------------------------------------

/**
 * Borra los horarios y las sedes que creó `seedBranch`. Va DESPUÉS de
 * `cleanAllTestData` (que saca antes a las personas y sus filas).
 */
export async function cleanupCommunity(app: FastifyInstance): Promise<void> {
  while (createdBranches.length > 0) {
    const created = createdBranches.pop();
    if (created === undefined) break;
    await app.db
      .delete(schema.schedules)
      .where(
        and(
          tenantWhere(schema.schedules, created.ctx),
          eq(schema.schedules.branchId, created.id),
        ),
      );
    await app.db
      .delete(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, created.ctx),
          eq(schema.branches.id, created.id),
        ),
      );
  }
}
