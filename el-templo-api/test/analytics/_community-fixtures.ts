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
 *   seedInGroup(app, { userId, quincena, group, branchId, scheduleId, attendances?, receiverUserId?, count?, tz?, ctx? }): Promise<void>
 *   seedPhoto(app, { userId, status, ctx? }) / seedToken(app, { userId, platform, ctx? }) / seedConsent(app, { userId, value, ctx? }): Promise<void>
 *   seedSharePiece(app, { userId, kind, presentedAt?, openedAt?, sharedAt?, ref?, ctx? }): Promise<void>   // plan 06
 *   seedEncuentroOf(app, { dates, title?, country?, status?, publishQueuedAt?, groupCreatedAt?, groupId?, encuentroId?, ctx? }): Promise<{ groupId, encuentroIds }>   // plan 06
 *   seedNotice(app, { userId, kind, refId, readAt?, title?, ctx? }) / seedSignup(app, { encuentroId, userId, status, ctx? }): Promise<void>   // plan 06
 *
 * Por HTTP (plan 03, los usan también los planes 04 a 06):
 *   getNumbers(app, token, query?) / getPeople(app, token, query)   // { status, body, raw }
 *   assertPctHasBase(json)                                           // REQ-13
 *   expectHttpMatchesService(app, token, filters, withData, ctx?)    // respuesta entera == servicio
 */
import { expect } from "vitest";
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
import {
  CommunityNumbersService,
  type CommunityFilters,
} from "../../src/modules/analytics/community-numbers-service";
import type {
  CommunityNumbers,
  PeopleList,
  Quincena,
} from "../../src/modules/analytics/community-types";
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

/**
 * Deja a una persona en el grupo `group` de la quincena `quincena`: `attendances`
 * visitas (días 0, 1, 2... de la quincena) y la evidencia del grupo el día 0
 * (regalos a `receiverUserId`, aperturas de lista o un ingreso a la app). Sin
 * evidencia: Sin app. Lo usan los planes 03 a 06 para no repetir la siembra.
 */
export async function seedInGroup(
  app: FastifyInstance,
  opts: {
    userId: number;
    quincena: Pick<Quincena, "start">;
    group: "gives" | "watches" | "app_only" | "no_app";
    branchId: number;
    scheduleId: number | null;
    attendances?: number;
    /** Solo `gives`: quién recibe los regalos (por omisión, no hay regalos). */
    receiverUserId?: number;
    /** Regalos que da (`gives`, por omisión 1) o listas que abre (`watches`, por omisión 1). */
    count?: number;
    tz?: string;
    ctx?: TenantContext;
  },
): Promise<void> {
  const tz = opts.tz ?? DEFAULT_TENANT_TIMEZONE;
  const ctx = opts.ctx ?? COM_CTX;
  for (let i = 0; i < (opts.attendances ?? 1); i += 1) {
    await seedVisit(app, {
      userId: opts.userId,
      branchId: opts.branchId,
      scheduleId: opts.scheduleId,
      sessionDate: dayInQuincena(opts.quincena, i),
      ctx,
    });
  }
  const count = opts.count ?? 1;
  if (opts.group === "gives") {
    if (opts.receiverUserId === undefined) {
      throw new Error("seedInGroup: `gives` necesita receiverUserId");
    }
    for (let i = 0; i < count; i += 1) {
      const day = dayInQuincena(opts.quincena, i);
      await seedPeerGift(app, {
        giverUserId: opts.userId,
        receiverUserId: opts.receiverUserId,
        branchId: opts.branchId,
        scheduleId: opts.scheduleId,
        sessionDate: day,
        givenAt: instant(day, "20:00", tz),
        ctx,
      });
    }
  } else if (opts.group === "watches") {
    if (opts.scheduleId === null) {
      throw new Error("seedInGroup: `watches` necesita un horario");
    }
    for (let i = 0; i < count; i += 1) {
      const day = dayInQuincena(opts.quincena, i);
      await seedListOpen(app, {
        userId: opts.userId,
        scheduleId: opts.scheduleId,
        sessionDate: day,
        first: instant(day, "12:00", tz),
        ctx,
      });
    }
  } else if (opts.group === "app_only") {
    await seedLogin(app, {
      userId: opts.userId,
      at: instant(dayInQuincena(opts.quincena, 0), "09:00", tz),
      ctx,
    });
  }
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

/**
 * Pieza compartible de una persona con los instantes de cada paso (UTC, NULL
 * hasta que ocurre). `ref` por omisión es único por pieza: dos piezas del mismo
 * tipo de la misma persona no chocan con el índice único.
 */
export async function seedSharePiece(
  app: FastifyInstance,
  opts: {
    userId: number;
    kind: "week" | "achievement" | "month" | "year" | "invite";
    presentedAt?: Date | null;
    openedAt?: Date | null;
    sharedAt?: Date | null;
    ref?: number;
    ctx?: TenantContext;
  },
): Promise<void> {
  await app.db.insert(schema.sharePieces).values(
    tenantValues(opts.ctx ?? COM_CTX, {
      userId: opts.userId,
      pieceKind: opts.kind,
      pieceRef: opts.ref ?? nextSeq(),
      firstPresentedAt: opts.presentedAt ?? null,
      firstOpenedAt: opts.openedAt ?? null,
      firstSharedAt: opts.sharedAt ?? null,
    }),
  );
}

/**
 * Un grupo de encuentros con una fecha por cada día de `dates`, de un gimnasio
 * cualquiera (los fixtures de `test/encuentros` solo siembran El Templo). Los
 * títulos son irrepetibles. `groupId` y `encuentroId` fijan los ids a mano: sirven
 * para probar que el id de un grupo y el de un encuentro no se confunden.
 */
export async function seedEncuentroOf(
  app: FastifyInstance,
  opts: {
    dates: string[];
    title?: string;
    country?: "AR" | "ES";
    status?: "activo" | "cancelado";
    /** Cuándo se encoló el aviso de publicación; null: sin aviso (cae a la creación del grupo). */
    publishQueuedAt?: Date | null;
    groupCreatedAt?: Date;
    groupId?: number;
    /** Id fijo del PRIMER encuentro. */
    encuentroId?: number;
    ctx?: TenantContext;
  },
): Promise<{ groupId: number; encuentroIds: number[] }> {
  const ctx = opts.ctx ?? COM_CTX;
  const n = nextSeq();
  const [group] = await app.db
    .insert(schema.encuentroGrupos)
    .values(
      tenantValues(ctx, {
        ...(opts.groupId === undefined ? {} : { id: opts.groupId }),
        publishPushQueuedAt: opts.publishQueuedAt ?? null,
        ...(opts.groupCreatedAt === undefined
          ? {}
          : { createdAt: opts.groupCreatedAt }),
      }),
    )
    .$returningId();
  const encuentroIds: number[] = [];
  for (const [index, date] of opts.dates.entries()) {
    const [row] = await app.db
      .insert(schema.encuentros)
      .values(
        tenantValues(ctx, {
          ...(index === 0 && opts.encuentroId !== undefined
            ? { id: opts.encuentroId }
            : {}),
          groupId: group.id,
          title: opts.title ?? `Encuentro231 ${RUN} ${n}`,
          description: "Un encuentro sembrado por los tests de Comunidad.",
          encuentroDate: date,
          startTime: "21:00",
          scopeBranchIds: [],
          country: opts.country ?? "AR",
          timezone: DEFAULT_TENANT_TIMEZONE,
          status: opts.status ?? "activo",
        }),
      )
      .$returningId();
    encuentroIds.push(row.id);
  }
  return { groupId: group.id, encuentroIds };
}

/** Aviso de la bandeja de una persona. `title` por omisión es irrepetible. */
export async function seedNotice(
  app: FastifyInstance,
  opts: {
    userId: number;
    kind:
      | "encuentro_publicado"
      | "encuentro_recordatorio"
      | "encuentro_ultimo_llamado";
    /** Grupo en `encuentro_publicado`; encuentro en los otros dos. */
    refId: number;
    readAt?: Date | null;
    title?: string;
    ctx?: TenantContext;
  },
): Promise<void> {
  await app.db.insert(schema.memberNotifications).values(
    tenantValues(opts.ctx ?? COM_CTX, {
      userId: opts.userId,
      kind: opts.kind,
      refId: opts.refId,
      title: opts.title ?? `Aviso231 ${RUN} ${nextSeq()}`,
      body: "Cuerpo de un aviso sembrado por los tests de Comunidad.",
      readAt: opts.readAt ?? null,
    }),
  );
}

/** Inscripción de una persona a un encuentro. */
export async function seedSignup(
  app: FastifyInstance,
  opts: {
    encuentroId: number;
    userId: number;
    status: "asiste" | "espera" | "baja";
    ctx?: TenantContext;
  },
): Promise<void> {
  await app.db.insert(schema.encuentroInscripciones).values(
    tenantValues(opts.ctx ?? COM_CTX, {
      encuentroId: opts.encuentroId,
      userId: opts.userId,
      status: opts.status,
      ...(opts.status === "baja" ? { leftAt: new Date() } : {}),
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

// ---------------------------------------------------------------------------
// Por HTTP: /community/numbers y /community/people (plan 03)
// ---------------------------------------------------------------------------

const NUMBERS_URL = "/api/admin/analytics/community/numbers";
const PEOPLE_URL = "/api/admin/analytics/community/people";

export type ComQuery = Record<string, string | number | undefined>;

export interface ComResponse<T> {
  status: number;
  /** El cuerpo ya parseado; `{}` si el status no es 200. */
  body: T;
  /** El cuerpo tal cual lo mandó el servidor (para buscar nombres o claves). */
  raw: string;
}

function queryString(query: ComQuery): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined) params.set(key, String(value));
  }
  const text = params.toString();
  return text === "" ? "" : `?${text}`;
}

async function getJson<T>(
  app: FastifyInstance,
  url: string,
  token: string | null,
  query: ComQuery,
): Promise<ComResponse<T>> {
  const res = await app.inject({
    method: "GET",
    url: `${url}${queryString(query)}`,
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });
  return {
    status: res.statusCode,
    body: res.statusCode === 200 ? (res.json() as T) : ({} as T),
    raw: res.body,
  };
}

/** `GET /community/numbers`. `token` null: sin autenticación. */
export function getNumbers(
  app: FastifyInstance,
  token: string | null,
  query: ComQuery = {},
): Promise<ComResponse<CommunityNumbers>> {
  return getJson<CommunityNumbers>(app, NUMBERS_URL, token, query);
}

/** `GET /community/people`: `query.list` es la `listKey` de un número. */
export function getPeople(
  app: FastifyInstance,
  token: string | null,
  query: ComQuery,
): Promise<ComResponse<PeopleList>> {
  return getJson<PeopleList>(app, PEOPLE_URL, token, query);
}

/**
 * REQ-13 / P-04: recorre todo el JSON y exige, en cada objeto con una clave que
 * empieza con `pct`, su numerador y su denominador como hermanos numéricos.
 * Devuelve cuántos porcentajes revisó, para que el test pueda exigir que hubo.
 */
export function assertPctHasBase(json: unknown, path = "$"): number {
  let checked = 0;
  if (Array.isArray(json)) {
    json.forEach((item, index) => {
      checked += assertPctHasBase(item, `${path}[${index}]`);
    });
    return checked;
  }
  if (json === null || typeof json !== "object") return checked;
  const record = json as Record<string, unknown>;
  for (const [key, value] of Object.entries(record)) {
    if (key.startsWith("pct")) {
      checked += 1;
      expect(
        typeof record.numerator,
        `${path}.${key} sin numerator hermano`,
      ).toBe("number");
      expect(
        typeof record.denominator,
        `${path}.${key} sin denominator hermano`,
      ).toBe("number");
    }
    checked += assertPctHasBase(value, `${path}.${key}`);
  }
  return checked;
}

function valueAt(json: unknown, path: string): unknown {
  let node: unknown = json;
  for (const part of path.split(".")) {
    if (node === null || typeof node !== "object") return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

/**
 * La respuesta HTTP de `/community/numbers` y la del servicio, con el mismo
 * contexto y los mismos filtros, son IGUALES enteras (la del servicio pasa por
 * JSON antes de comparar). Fastify descarta en silencio lo que no está en el
 * schema, así que esta es la red contra un campo olvidado.
 *
 * `filters` es lo que la ruta le pasa al servicio: para un dueño, el `country`
 * va también en la URL; para los demás roles la ruta lo toma de `request.scope`
 * y hay que pasarlo igual acá. `withData`: rutas del JSON (`"groups.items"`)
 * que no pueden venir vacías ni en null: un campo sin declarar no se nota en
 * una lista vacía.
 */
export async function expectHttpMatchesService(
  app: FastifyInstance,
  token: string,
  filters: CommunityFilters,
  withData: readonly string[],
  ctx: TenantContext = COM_CTX,
): Promise<CommunityNumbers> {
  const http = await getNumbers(app, token, {
    branchId: filters.branchId,
    quincena: filters.quincena,
    country: filters.country,
  });
  expect(http.status, http.raw).toBe(200);
  const viaService = JSON.parse(
    JSON.stringify(
      await new CommunityNumbersService(app.db, app.log).getNumbers(
        ctx,
        filters,
      ),
    ),
  ) as unknown;
  expect(http.body).toEqual(viaService);
  for (const path of withData) {
    const value = valueAt(http.body, path);
    expect(value, `${path} no puede faltar ni ser null`).not.toBeUndefined();
    expect(value, `${path} no puede faltar ni ser null`).not.toBeNull();
    if (Array.isArray(value)) {
      expect(value.length, `${path} no puede venir vacío`).toBeGreaterThan(0);
    }
  }
  return http.body;
}
