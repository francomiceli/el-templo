/**
 * Fase 222.1 (plan 03, DP-16) — siembra compartida para los tests de El comienzo.
 *
 * Sede, horario, planes, alumnos, suscripciones, asistencias, reservas de prueba, la fila de
 * `member_profiles` con el avance y lectores de esa fila y del ledger de Aura. Todo con
 * `tenantValues` / `tenantWhere` y fechas relativas al día local de la sede (nada fijo). Ningún id
 * de `users` hardcodeado: siempre el `insertId` del insert.
 */
import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { addDays, todayInTz } from "../../src/modules/shared/date-utils";
import { COMIENZO_AURA_REFERENCE } from "../../src/modules/comienzo/types";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";

export const COMIENZO_CTX: TenantContext = { tenantId: TENANT_TEMPLO };
export const SEDE_TZ = "America/Argentina/Buenos_Aires";

export type PriceType = "regular" | "zero" | "credit_card";
export type MembershipKind = "paga" | "bonificada" | "staff";

/** Hoy en la sede. */
export function localToday(): string {
  return todayInTz(SEDE_TZ);
}

export { addDays };

let seq = 0;
function nextSeq(): number {
  seq += 1;
  return seq;
}

function stamp(): string {
  return `${Date.now().toString(36)}${nextSeq()}`;
}

export interface SedeYHorario {
  branchId: number;
  scheduleId: number;
}

/** Una sede (con su zona) y un horario colgado de ella, ambos del gimnasio indicado. */
export async function seedSedeYHorario(
  app: FastifyInstance,
  ctx: TenantContext = COMIENZO_CTX,
): Promise<SedeYHorario> {
  const s = stamp();
  const [branch] = await app.db.insert(schema.branches).values(
    tenantValues(ctx, {
      name: `Sede comienzo ${s}`,
      code: `CM${s}`.slice(0, 20),
      country: "AR",
      timezone: SEDE_TZ,
    }),
  );
  const branchId = Number(branch.insertId);
  const [activity] = await app.db
    .insert(schema.activities)
    .values(tenantValues(ctx, { name: `Act-comienzo-${s}` }));
  const [sched] = await app.db.insert(schema.schedules).values(
    tenantValues(ctx, {
      activityId: Number(activity.insertId),
      branchId,
      dayOfWeek: 1,
      startTime: "10:00",
      endTime: "11:00",
      isActive: true,
    }),
  );
  return { branchId, scheduleId: Number(sched.insertId) };
}

/** Un plan (común o de prueba) del gimnasio indicado. */
export async function seedPlan(
  app: FastifyInstance,
  opts: { isTrial?: boolean; ctx?: TenantContext } = {},
): Promise<number> {
  const [res] = await app.db.insert(schema.subscriptionPlans).values(
    tenantValues(opts.ctx ?? COMIENZO_CTX, {
      name: `Plan comienzo ${stamp()}`,
      planTier: "flex" as const,
      bookingMode: "flexible" as const,
      planCategory: "presencial" as const,
      priceRegular: 15000,
      priceZero: 10000,
      durationDays: 30,
      classesPerWeek: 3,
      isTrial: opts.isTrial ?? false,
    }),
  );
  return Number(res.insertId);
}

/** Un alumno (o el rol pedido) insertado directo, en el gimnasio indicado. */
export async function seedUser(
  app: FastifyInstance,
  branchId: number,
  opts: { role?: "member" | "coach"; ctx?: TenantContext } = {},
): Promise<number> {
  const n = nextSeq();
  const [res] = await app.db.insert(schema.users).values(
    tenantValues(opts.ctx ?? COMIENZO_CTX, {
      email: `comienzo-${n}-${Date.now()}@test.com`,
      passwordHash: "x",
      firstName: "Alumno",
      lastName: `Comienzo${n}`,
      role: opts.role ?? ("member" as const),
      status: "activo" as const,
      branchId,
    }),
  );
  return Number(res.insertId);
}

/** Una suscripción; por defecto paga, $15000, precio regular. */
export async function seedSubscription(
  app: FastifyInstance,
  opts: {
    userId: number;
    planId: number;
    branchId: number;
    startDate: string;
    kind?: MembershipKind;
    pricePaid?: number;
    priceType?: PriceType;
    ctx?: TenantContext;
  },
): Promise<void> {
  await app.db.insert(schema.subscriptions).values(
    tenantValues(opts.ctx ?? COMIENZO_CTX, {
      userId: opts.userId,
      planId: opts.planId,
      branchId: opts.branchId,
      status: "active" as const,
      startDate: opts.startDate,
      endDate: addDays(opts.startDate, 30),
      pricePaid: opts.pricePaid ?? 15000,
      priceTypeApplied: opts.priceType ?? ("regular" as const),
      membershipKind: opts.kind ?? ("paga" as const),
    }),
  );
}

/** Una asistencia confirmada (QR por defecto; `wellhub` para la de Wellhub). */
export async function seedAttendance(
  app: FastifyInstance,
  opts: {
    memberId: number;
    branchId: number;
    scheduleId: number | null;
    sessionDate: string;
    source?: "qr" | "manual" | "wellhub" | "wellhub_manual";
  },
): Promise<void> {
  await app.db.insert(schema.attendance).values(
    tenantValues(COMIENZO_CTX, {
      memberId: opts.memberId,
      branchId: opts.branchId,
      scheduleId: opts.scheduleId,
      sessionDate: opts.sessionDate,
      checkedInAt: new Date(`${opts.sessionDate}T13:05:00Z`),
      source: opts.source ?? ("qr" as const),
    }),
  );
}

/** Una reserva de prueba (por defecto viva). */
export async function seedTrialBooking(
  app: FastifyInstance,
  opts: {
    memberId: number;
    scheduleId: number;
    bookingDate: string;
    status?: "reservado" | "cancelado" | "confirmado";
  },
): Promise<void> {
  await app.db.insert(schema.bookings).values(
    tenantValues(COMIENZO_CTX, {
      memberId: opts.memberId,
      scheduleId: opts.scheduleId,
      bookingDate: opts.bookingDate,
      status: opts.status ?? ("reservado" as const),
      isTrial: true,
    }),
  );
}

export interface ComienzoProfileSeed {
  readCount?: number;
  classesAtLastRead?: number | null;
  completedAt?: Date | null;
  closedAt?: Date | null;
}

/** La fila de `member_profiles` con el avance (la crea o la pisa). */
export async function seedComienzoProfile(
  app: FastifyInstance,
  userId: number,
  seed: ComienzoProfileSeed,
): Promise<void> {
  const set = {
    comienzoReadCount: seed.readCount ?? 0,
    comienzoClassesAtLastRead: seed.classesAtLastRead ?? null,
    comienzoCompletedAt: seed.completedAt ?? null,
    comienzoClosedAt: seed.closedAt ?? null,
  };
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(COMIENZO_CTX, { userId, ...set }))
    .onDuplicateKeyUpdate({ set });
}

export interface ComienzoProfileRow {
  tenantId: number;
  readCount: number;
  classesAtLastRead: number | null;
  completedAt: Date | null;
  closedAt: Date | null;
}

/** La fila de `member_profiles` del alumno; sin fila → null. */
export async function readComienzoProfile(
  app: FastifyInstance,
  userId: number,
): Promise<ComienzoProfileRow | null> {
  const [row] = await app.db
    .select({
      tenantId: schema.memberProfiles.tenantId,
      readCount: schema.memberProfiles.comienzoReadCount,
      classesAtLastRead: schema.memberProfiles.comienzoClassesAtLastRead,
      completedAt: schema.memberProfiles.comienzoCompletedAt,
      closedAt: schema.memberProfiles.comienzoClosedAt,
    })
    .from(schema.memberProfiles)
    .where(
      and(
        tenantWhere(schema.memberProfiles, COMIENZO_CTX),
        eq(schema.memberProfiles.userId, userId),
      ),
    )
    .limit(1);
  return row ?? null;
}

/** Las filas del ledger de Aura de la fuente `comienzo` del alumno. */
export async function readComienzoLedger(
  app: FastifyInstance,
  userId: number,
): Promise<
  Array<{
    amount: number;
    referenceType: string | null;
    referenceId: number | null;
  }>
> {
  return app.db
    .select({
      amount: schema.auraTransactions.amount,
      referenceType: schema.auraTransactions.referenceType,
      referenceId: schema.auraTransactions.referenceId,
    })
    .from(schema.auraTransactions)
    .where(
      and(
        tenantWhere(schema.auraTransactions, COMIENZO_CTX),
        eq(schema.auraTransactions.userId, userId),
        eq(schema.auraTransactions.sourceType, "comienzo"),
      ),
    );
}

/** El saldo de Aura del alumno; sin fila → 0. */
export async function readAuraBalance(
  app: FastifyInstance,
  userId: number,
): Promise<number> {
  const [row] = await app.db
    .select({ balance: schema.auraBalances.balance })
    .from(schema.auraBalances)
    .where(
      and(
        tenantWhere(schema.auraBalances, COMIENZO_CTX),
        eq(schema.auraBalances.userId, userId),
      ),
    )
    .limit(1);
  return row?.balance ?? 0;
}

/** Inserta a mano la fila del ledger `comienzo`/`comienzo`/id del alumno (premio ya dado). */
export async function seedComienzoLedgerRow(
  app: FastifyInstance,
  userId: number,
  amount: number,
): Promise<void> {
  await app.db.insert(schema.auraTransactions).values(
    tenantValues(COMIENZO_CTX, {
      userId,
      sourceType: "comienzo" as const,
      amount,
      referenceType: COMIENZO_AURA_REFERENCE,
      referenceId: userId,
      description: "Terminaste Tu camino empieza acá",
    }),
  );
}
