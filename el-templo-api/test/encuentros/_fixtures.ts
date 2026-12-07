/**
 * Fase 219 (plan 04) — siembra compartida para los tests de encuentros.
 *
 * Alumnos, horarios, encuentros e inscripciones. Fechas siempre relativas al
 * día local de la sede (nada fijo) y personas siempre por fábrica: ningún id de
 * `users` hardcodeado.
 *
 * Un alumno de `registerUser` NO queda con `users.status = 'activo'`: todo caso
 * "feliz" usa `seedActiveMember` (o `seedMemberWithPlan` si además tiene que
 * ver la lista con nombres, porque `hasPlanInEffect` sale de la suscripción y no
 * de `users.status`). El alumno no activo se arma con `setUserStatus`.
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import {
  createTestMember,
  createTestPlan,
  getAuthToken,
  todayStr,
} from "../helpers";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  todayInTz,
} from "../../src/modules/shared/date-utils";
import type { CreateEncuentroBody } from "../../src/modules/encuentros/schemas";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

export const ENC_CTX: TenantContext = { tenantId: TENANT_TEMPLO };

let seq = 0;
function nextSeq(): number {
  seq += 1;
  return seq;
}

/** Token del owner sembrado por `test/setup.ts`. */
export async function ownerToken(app: FastifyInstance): Promise<string> {
  return getAuthToken(app, "admin@test.com", "adminpass123");
}

/** Primera sede activa y presencial del gimnasio 1, con su zona. */
export async function firstBranch(
  app: FastifyInstance,
): Promise<{ id: number; timezone: string }> {
  const [branch] = await app.db
    .select({ id: schema.branches.id, tz: schema.branches.timezone })
    .from(schema.branches)
    .where(
      and(
        tenantWhere(schema.branches, ENC_CTX),
        eq(schema.branches.isActive, true),
        eq(schema.branches.isVirtual, false),
      ),
    )
    .orderBy(schema.branches.id)
    .limit(1);
  if (!branch) throw new Error("No hay sede activa para los tests");
  return { id: branch.id, timezone: branch.tz ?? DEFAULT_TENANT_TIMEZONE };
}

/** Hoy en la zona dada (día local de la sede). */
export function localToday(tz: string): string {
  return todayInTz(tz);
}

/** Alumno por la API de registro, sin tocar su estado. */
async function registerMember(
  app: FastifyInstance,
  opts: { branchId: number; email?: string },
): Promise<{ id: number; token: string }> {
  const n = nextSeq();
  const member = await createTestMember(app, {
    branchId: opts.branchId,
    ...(opts.email ? { email: opts.email } : {}),
    firstName: `Enc${n}`,
    lastName: `Alumno${n}`,
  });
  return { id: member.id, token: member.token };
}

/**
 * Alumno "activo" según DP-15: `role = 'member'`, `status = 'activo'`, sin
 * borrar y con `branch_id` = la sede pedida.
 */
export async function seedActiveMember(
  app: FastifyInstance,
  opts: { branchId: number; email?: string },
): Promise<{ id: number; token: string }> {
  const member = await registerMember(app, opts);
  await setUserStatus(app, member.id, "activo", opts.branchId);
  return member;
}

/**
 * Alumno activo con plan vigente: puede ver la lista de quiénes van. Si no se
 * pasa `planId` crea un plan nuevo; para varios alumnos conviene reusarlo.
 */
export async function seedMemberWithPlan(
  app: FastifyInstance,
  opts: { branchId: number; email?: string; planId?: number },
): Promise<{ id: number; token: string; planId: number }> {
  const member = await seedActiveMember(app, opts);
  let planId = opts.planId;
  if (planId === undefined) {
    const plan = await createTestPlan(app, await ownerToken(app), {
      name: `Plan encuentros ${nextSeq()} ${Date.now()}`,
    });
    planId = plan.id;
  }
  const today = todayStr();
  await app.db.insert(schema.subscriptions).values(
    tenantValues(ENC_CTX, {
      userId: member.id,
      planId,
      branchId: opts.branchId,
      status: "active" as const,
      startDate: addDays(today, -40),
      endDate: addDays(today, 40),
      pricePaid: 15000,
      currency: "ARS" as const,
      priceTypeApplied: "regular" as const,
    }),
  );
  return { ...member, planId };
}

/** Cambia el estado de la cuenta (y opcionalmente la sede) de un alumno. */
export async function setUserStatus(
  app: FastifyInstance,
  userId: number,
  status: "activo" | "inactivo" | "freemium",
  branchId?: number,
): Promise<void> {
  await app.db
    .update(schema.users)
    .set({ status, ...(branchId === undefined ? {} : { branchId }) })
    .where(
      and(tenantWhere(schema.users, ENC_CTX), eq(schema.users.id, userId)),
    );
}

/**
 * Horario de Reservas de una sede (con su actividad). `dayOfWeek` 1..6 y hora
 * "HH:MM". `maxCapacity` es el cupo de la actividad (NULL hereda el de la sede).
 */
export async function seedSchedule(
  app: FastifyInstance,
  opts: {
    branchId: number;
    dayOfWeek: number;
    startTime?: string;
    maxCapacity?: number | null;
    isActive?: boolean;
  },
): Promise<{ scheduleId: number; activityId: number; startTime: string }> {
  const n = nextSeq();
  const startTime = opts.startTime ?? "19:00";
  const [activity] = await app.db
    .insert(schema.activities)
    .values(
      tenantValues(ENC_CTX, {
        name: `Actividad encuentros ${n}`,
        description: "219",
        maxCapacity: opts.maxCapacity === undefined ? 12 : opts.maxCapacity,
      }),
    )
    .$returningId();
  const [schedule] = await app.db
    .insert(schema.schedules)
    .values(
      tenantValues(ENC_CTX, {
        branchId: opts.branchId,
        activityId: activity.id,
        dayOfWeek: opts.dayOfWeek,
        startTime,
        endTime: "20:00",
        isActive: opts.isActive ?? true,
      }),
    )
    .$returningId();
  return {
    scheduleId: schedule.id,
    activityId: activity.id,
    startTime,
  };
}

/** Reserva de Reservas en un horario y fecha (para los números de un reservable). */
export async function seedBooking(
  app: FastifyInstance,
  opts: {
    userId: number;
    scheduleId: number;
    date: string;
    status?: "reservado" | "qr_escaneado" | "confirmado" | "lista_espera";
  },
): Promise<number> {
  const [row] = await app.db
    .insert(schema.bookings)
    .values(
      tenantValues(ENC_CTX, {
        memberId: opts.userId,
        scheduleId: opts.scheduleId,
        bookingDate: opts.date,
        status: opts.status ?? "reservado",
        isTrial: false,
        bookedAt: new Date(),
      }),
    )
    .$returningId();
  return row.id;
}

export interface SeedEncuentroOpts {
  mode?: "asisto" | "reservable";
  scheduleId?: number | null;
  auraAmount?: number;
  whoCanJoin?: "activos" | "todos";
  capacity?: number | null;
  dates?: string[];
  startTime?: string;
  branchId?: number | null;
  placeName?: string | null;
  scopeBranchIds?: number[];
  /** Fase 221 (D-22): país del encuentro. Por defecto "AR". */
  country?: string;
  timezone?: string;
  notifyOnPublish?: boolean;
  title?: string;
  createdAt?: Date;
  /** Migración 0371: por defecto true (se ve el número). */
  showGoingCount?: boolean;
  linkUrl?: string | null;
  linkLabel?: string | null;
  /** Migración 0372: por defecto false (botón claro). */
  linkPremium?: boolean;
  /** Migración 0378: por defecto false ("Voy" y el enlace separados). */
  linkReplacesGoing?: boolean;
  /** Migración 0379: por defecto null (el botón dice «Quiero ir»). */
  goingLabel?: string | null;
  /** Migración 0374: textos propios de los avisos del grupo (NULL = automático). */
  publishPushTitle?: string | null;
  publishPushBody?: string | null;
  lastCallPushTitle?: string | null;
  lastCallPushBody?: string | null;
  reminderPushTitle?: string | null;
  reminderPushBody?: string | null;
  /** Migración 0380: cambio, cancelación y "conseguiste lugar" (NULL = automático). */
  changePushTitle?: string | null;
  changePushBody?: string | null;
  cancelPushTitle?: string | null;
  cancelPushBody?: string | null;
  promotedPushTitle?: string | null;
  promotedPushBody?: string | null;
}

/**
 * Siembra un grupo con una fecha por cada día pedido (default: una fecha a 10
 * días de hoy local). Devuelve los ids del grupo y de cada fecha, en orden.
 */
export async function seedEncuentro(
  app: FastifyInstance,
  opts: SeedEncuentroOpts = {},
): Promise<{ groupId: number; encuentroIds: number[] }> {
  const branch = await firstBranch(app);
  const timezone = opts.timezone ?? branch.timezone;
  const dates = opts.dates ?? [addDays(localToday(timezone), 10)];
  const n = nextSeq();

  const [group] = await app.db
    .insert(schema.encuentroGrupos)
    .values(
      tenantValues(ENC_CTX, {
        signupMode: opts.mode ?? "asisto",
        scheduleId: opts.scheduleId ?? null,
        auraAmount: opts.auraAmount ?? 1,
        whoCanJoin: opts.whoCanJoin ?? "activos",
        notifyOnPublish: opts.notifyOnPublish ?? false,
        publishPushTitle: opts.publishPushTitle ?? null,
        publishPushBody: opts.publishPushBody ?? null,
        lastCallPushTitle: opts.lastCallPushTitle ?? null,
        lastCallPushBody: opts.lastCallPushBody ?? null,
        reminderPushTitle: opts.reminderPushTitle ?? null,
        reminderPushBody: opts.reminderPushBody ?? null,
        changePushTitle: opts.changePushTitle ?? null,
        changePushBody: opts.changePushBody ?? null,
        cancelPushTitle: opts.cancelPushTitle ?? null,
        cancelPushBody: opts.cancelPushBody ?? null,
        promotedPushTitle: opts.promotedPushTitle ?? null,
        promotedPushBody: opts.promotedPushBody ?? null,
        ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
      }),
    )
    .$returningId();

  const encuentroIds: number[] = [];
  for (const date of [...dates].sort()) {
    const [row] = await app.db
      .insert(schema.encuentros)
      .values(
        tenantValues(ENC_CTX, {
          groupId: group.id,
          title: opts.title ?? `Encuentro de prueba ${n}`,
          description: "Un encuentro sembrado por los tests.",
          encuentroDate: date,
          startTime: opts.startTime ?? "21:00",
          branchId: opts.branchId === undefined ? branch.id : opts.branchId,
          placeName: opts.placeName ?? null,
          capacity: opts.capacity ?? null,
          showGoingCount: opts.showGoingCount ?? true,
          linkUrl: opts.linkUrl ?? null,
          linkLabel: opts.linkLabel ?? null,
          linkPremium: opts.linkPremium ?? false,
          linkReplacesGoing: opts.linkReplacesGoing ?? false,
          goingLabel: opts.goingLabel ?? null,
          scopeBranchIds: opts.scopeBranchIds ?? [branch.id],
          country: opts.country ?? "AR",
          timezone,
          ...(opts.createdAt ? { createdAt: opts.createdAt } : {}),
        }),
      )
      .$returningId();
    encuentroIds.push(row.id);
  }
  return { groupId: group.id, encuentroIds };
}

/** Inscripción sembrada (para los números y las listas). */
export async function seedInscripcion(
  app: FastifyInstance,
  opts: {
    encuentroId: number;
    userId: number;
    status: "asiste" | "espera" | "baja";
    waitlistPosition?: number | null;
  },
): Promise<number> {
  const [row] = await app.db
    .insert(schema.encuentroInscripciones)
    .values(
      tenantValues(ENC_CTX, {
        encuentroId: opts.encuentroId,
        userId: opts.userId,
        status: opts.status,
        waitlistPosition: opts.waitlistPosition ?? null,
        ...(opts.status === "baja" ? { leftAt: new Date() } : {}),
      }),
    )
    .$returningId();
  return row.id;
}

/**
 * Cuerpo válido para `POST /api/admin/encuentros`: una fecha a 10 días, "Asisto",
 * en la sede pedida, con la portada de dibujo por defecto.
 */
export function validCreateBody(
  branchId: number,
  overrides: Partial<CreateEncuentroBody> = {},
  timezone: string = DEFAULT_TENANT_TIMEZONE,
): CreateEncuentroBody {
  return {
    title: "Entrenamiento en la playa",
    description: "Nos juntamos a entrenar al aire libre.",
    whatToBring: "Agua y toalla",
    mode: "asisto",
    capacity: null,
    auraAmount: 1,
    whoCanJoin: "activos",
    dates: [addDays(localToday(timezone), 10)],
    startTime: "10:00",
    arrivalTime: "09:30",
    placeBranchId: branchId,
    coverKind: "dibujo",
    coverKey: "luces",
    notifyOnPublish: false,
    ...overrides,
  };
}
