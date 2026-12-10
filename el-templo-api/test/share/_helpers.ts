/**
 * Fase 223, plan 06 — ayudas compartidas de los tests del contexto y los eventos de compartir.
 *
 * Todo con `tenantValues` / `tenantWhere`. Ningún id de `users` hardcodeado y ninguna fecha fija:
 * las fechas de nacimiento y la semana se calculan a partir de hoy en la sede.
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
import { registerPieceKind } from "../../src/modules/share/piece-kinds";
import { SHARE_REFERENCE } from "../../src/modules/share/rules";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { seedApprovedSession } from "../helpers";

export const SHARE_CTX: TenantContext = { tenantId: TENANT_TEMPLO };
const SEDE_TZ = "America/Argentina/Buenos_Aires";

/** Hoy en la sede. */
export function localToday(): string {
  return todayInTz(SEDE_TZ);
}

/** Fecha de nacimiento de un menor: unos diez años antes de hoy. */
export async function makeMinor(
  app: FastifyInstance,
  userId: number,
): Promise<void> {
  await app.db
    .update(schema.users)
    .set({ dateOfBirth: addDays(localToday(), -365 * 10 - 3) })
    .where(
      and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, userId)),
    );
}

/** Fecha de nacimiento de un adulto: unos treinta años antes de hoy. */
export async function makeAdultWithDob(
  app: FastifyInstance,
  userId: number,
): Promise<void> {
  await app.db
    .update(schema.users)
    .set({ dateOfBirth: addDays(localToday(), -365 * 30 - 8) })
    .where(
      and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, userId)),
    );
}

/** Sin fecha de nacimiento cargada. */
export async function clearDob(
  app: FastifyInstance,
  userId: number,
): Promise<void> {
  await app.db
    .update(schema.users)
    .set({ dateOfBirth: null })
    .where(
      and(tenantWhere(schema.users, SHARE_CTX), eq(schema.users.id, userId)),
    );
}

/** El alumno apaga el interruptor general de la comunidad (crea la fila si falta). */
export async function hideFromCommunity(
  app: FastifyInstance,
  userId: number,
): Promise<void> {
  await app.db
    .insert(schema.memberProfiles)
    .values(tenantValues(SHARE_CTX, { userId, communityGeneral: false }))
    .onDuplicateKeyUpdate({ set: { communityGeneral: false } });
}

/** Pone o borra (null) la cuenta de Instagram de una sede de El Templo. */
export async function setBranchHandle(
  app: FastifyInstance,
  branchId: number,
  handle: string | null,
): Promise<void> {
  await app.db
    .update(schema.branches)
    .set({ instagramHandle: handle })
    .where(
      and(
        tenantWhere(schema.branches, SHARE_CTX),
        eq(schema.branches.id, branchId),
      ),
    );
}

/** La fila de `share_pieces` de esa pieza, o undefined si no existe. */
export async function readSharePiece(
  app: FastifyInstance,
  userId: number,
  kind: string,
  ref: number,
  ctx: TenantContext = SHARE_CTX,
) {
  const [row] = await app.db
    .select()
    .from(schema.sharePieces)
    .where(
      and(
        tenantWhere(schema.sharePieces, ctx),
        eq(schema.sharePieces.userId, userId),
        eq(schema.sharePieces.pieceKind, kind),
        eq(schema.sharePieces.pieceRef, ref),
      ),
    )
    .limit(1);
  return row;
}

/** Cuántas filas de `share_pieces` tiene el alumno (de cualquier pieza). */
export async function countSharePieces(
  app: FastifyInstance,
  userId: number,
  ctx: TenantContext = SHARE_CTX,
): Promise<number> {
  const rows = await app.db
    .select({ id: schema.sharePieces.id })
    .from(schema.sharePieces)
    .where(
      and(
        tenantWhere(schema.sharePieces, ctx),
        eq(schema.sharePieces.userId, userId),
      ),
    );
  return rows.length;
}

/** Movimientos del libro de Aura por compartir de ese alumno. */
export async function readShareLedger(
  app: FastifyInstance,
  userId: number,
): Promise<
  Array<{
    amount: number;
    sourceType: string;
    referenceType: string | null;
    referenceId: number | null;
  }>
> {
  return app.db
    .select({
      amount: schema.auraTransactions.amount,
      sourceType: schema.auraTransactions.sourceType,
      referenceType: schema.auraTransactions.referenceType,
      referenceId: schema.auraTransactions.referenceId,
    })
    .from(schema.auraTransactions)
    .where(
      and(
        tenantWhere(schema.auraTransactions, SHARE_CTX),
        eq(schema.auraTransactions.userId, userId),
        eq(schema.auraTransactions.referenceType, SHARE_REFERENCE),
      ),
    );
}

/** El lunes de esta semana como YYYYMMDD (la semana que valida el tipo falso). */
export function thisMondayRef(): number {
  const today = localToday();
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay(); // 0 = domingo
  const back = dow === 0 ? 6 : dow - 1;
  return Number(addDays(today, -back).replaceAll("-", ""));
}

/**
 * Registra el tipo `week` con un validador que acepta SOLO el lunes de esta semana. Los tipos de
 * verdad los registran las fases 225 a 227: en la 223 solo hay `invite`. Quien lo use tiene que
 * llamar a `unregister` en un `afterEach` para no filtrarlo a otros archivos del mismo worker.
 */
export function registerFakeWeek(): { ref: number; unregister: () => void } {
  const ref = thisMondayRef();
  const unregister = registerPieceKind({
    kind: "week",
    ledgerDescription: "Compartiste tu semana",
    validateRef: async (_db, _ctx, _userId, candidate) => candidate === ref,
  });
  return { ref, unregister };
}

/**
 * Registra el tipo `month` con un validador que acepta el mes de hoy SOLO para `ownerId`: sirve
 * para probar que una referencia que es real pero de OTRO alumno no registra nada ni acredita.
 */
export function registerFakeMonthOwnedBy(ownerId: number): {
  ref: number;
  unregister: () => void;
} {
  const ref = Number(localToday().slice(0, 7).replace("-", ""));
  const unregister = registerPieceKind({
    kind: "month",
    ledgerDescription: "Compartiste tu mes",
    validateRef: async (_db, _ctx, userId, candidate) =>
      userId === ownerId && candidate === ref,
  });
  return { ref, unregister };
}

// ─── Fase 225, plan 16: resumen del año con porcentaje y ejercicios ─────────────

/** Primer día que usan las siembras de asistencia del resumen del año. */
export const YEAR_FIRST_DATE = "2026-02-01";

/** `count` fechas CONSECUTIVAS de 2026 desde `from` (el alumno «entrenó» esos días). */
export function trainingDates(
  count: number,
  from: string = YEAR_FIRST_DATE,
): string[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

/** Nivel de una sesión completada (el enum real de `completed_sessions.session_level`). */
export type SessionLevel =
  (typeof schema.completedSessions.$inferInsert)["sessionLevel"];

const ATTENDANCE_CHUNK = 400;
let populationSeq = 0;

/** Una asistencia por fecha, en esa sede y (opcional) a ese horario. */
export async function seedAttendanceDays(
  app: FastifyInstance,
  ctx: TenantContext,
  input: {
    userId: number;
    branchId: number;
    dates: readonly string[];
    scheduleId?: number | null;
  },
): Promise<void> {
  for (let from = 0; from < input.dates.length; from += ATTENDANCE_CHUNK) {
    const chunk = input.dates.slice(from, from + ATTENDANCE_CHUNK);
    await app.db.insert(schema.attendance).values(
      chunk.map((sessionDate) =>
        tenantValues(ctx, {
          memberId: input.userId,
          branchId: input.branchId,
          scheduleId: input.scheduleId ?? null,
          sessionDate,
        }),
      ),
    );
  }
}

/**
 * Personas livianas que entrenaron: una por elemento de `days`, con ese número de asistencias en
 * esa sede (fechas distintas, sin horario). Es la población contra la que se compara el alumno.
 * Sin ids fijos: devuelve los ids creados. `ctx` permite sembrar otro gimnasio.
 */
export async function seedTrainingPopulation(
  app: FastifyInstance,
  ctx: TenantContext,
  input: { branchId: number; days: readonly number[] },
): Promise<number[]> {
  if (input.days.length === 0) return [];
  const stamp = Date.now().toString(36);
  const rows = input.days.map(() => {
    populationSeq += 1;
    return tenantValues(ctx, {
      email: `pop-${ctx.tenantId}-${stamp}-${populationSeq}@test.com`,
      passwordHash: "sin-acceso",
      firstName: "Poblacion",
      lastName: `Anual${populationSeq}`,
      dni: `PO${ctx.tenantId}${stamp}${populationSeq}`,
      phone: `+54990${String(populationSeq).padStart(8, "0")}`,
      role: "member" as const,
      branchId: input.branchId,
      branchUpdatedAt: new Date(),
      branchSource: "manual" as const,
      level: "kairos" as const,
      status: "freemium" as const,
    });
  });
  const created = await app.db.insert(schema.users).values(rows).$returningId();
  const ids = created.map((row) => row.id);
  for (const [i, userId] of ids.entries()) {
    await seedAttendanceDays(app, ctx, {
      userId,
      branchId: input.branchId,
      dates: trainingDates(input.days[i]),
    });
  }
  return ids;
}

/**
 * Una asistencia a una clase de la plani más la foto del nivel del alumno ese día
 * (`completed_sessions` con `dayId` `presencial-<fecha>`, como la deja el check-in real).
 */
export async function seedPlanAttendance(
  app: FastifyInstance,
  ctx: TenantContext,
  input: {
    userId: number;
    branchId: number;
    scheduleId: number;
    date: string;
    level: SessionLevel;
  },
): Promise<void> {
  await seedAttendanceDays(app, ctx, {
    userId: input.userId,
    branchId: input.branchId,
    dates: [input.date],
    scheduleId: input.scheduleId,
  });
  const at = new Date(`${input.date}T15:00:00Z`);
  await app.db.insert(schema.completedSessions).values(
    tenantValues(ctx, {
      userId: input.userId,
      branchId: input.branchId,
      dayId: `presencial-${input.date}`,
      sessionLevel: input.level,
      date: input.date,
      startedAt: at,
      completedAt: at,
      blocksCompleted: ["NUCLEUS"],
      goalPlanType: "presencial",
    }),
  );
}

export interface PlanPrescriptionSeed {
  name: string;
  contraction: "CON" | "EXC" | "ISO";
  reps?: number;
  seconds?: number;
  route?: string;
  category?: string;
  /** Por defecto `main`. */
  exerciseType?: "main" | "mobility";
}

export interface PlanBlockSeed {
  /** Por defecto `Circuito`. «Circuito cooperativo» es el bloque que cuenta a la mitad. */
  formatName?: string;
  /** Por defecto `NUCLEUS`. */
  role?: string;
  prescriptions: PlanPrescriptionSeed[];
}

let planExerciseSeq = 0;

/**
 * Siembra una sesión aprobada de la plani con sus bloques, ejercicios y prescripciones. Usa
 * `seedApprovedSession` (idempotente por `dayId`: borra y vuelve a crear). `dayId` sin acentos,
 * como `W40-lunes-alfa`.
 */
export async function seedPlanSession(
  app: FastifyInstance,
  ctx: TenantContext,
  input: { dayId: string; blocks: PlanBlockSeed[] },
): Promise<number> {
  const sessionId = await seedApprovedSession(app, input.dayId);
  for (const [blockIndex, block] of input.blocks.entries()) {
    const [blockRow] = await app.db
      .insert(schema.sessionBlocks)
      .values(
        tenantValues(ctx, {
          sessionId,
          blockId: `${input.dayId}-b${blockIndex}`,
          role: block.role ?? "NUCLEUS",
          route: "PP",
          pattern: "Resumen del año",
          intensity: 1,
          repsBudget: 100,
          formatId: 1,
          formatName: block.formatName ?? "Circuito",
          exerciseCount: block.prescriptions.length,
          sortOrder: blockIndex,
        }),
      )
      .$returningId();
    for (const [rowIndex, p] of block.prescriptions.entries()) {
      planExerciseSeq += 1;
      const [exercise] = await app.db
        .insert(schema.exercises)
        .values(
          tenantValues(ctx, {
            pattern: "Resumen del año",
            category: p.category ?? "PULL VERTICAL",
            exercise: `${p.name} #${planExerciseSeq}`,
            effort: "BASE",
            route: p.route ?? "PP",
          }),
        )
        .$returningId();
      await app.db.insert(schema.sessionPrescriptions).values(
        tenantValues(ctx, {
          blockId: blockRow.id,
          exerciseId: exercise.id,
          exerciseName: p.name,
          contraction: p.contraction,
          reps: p.reps ?? 0,
          seconds: p.seconds ?? 0,
          rest: 0,
          sortOrder: rowIndex,
          exerciseType: p.exerciseType ?? "main",
        }),
      );
    }
  }
  return sessionId;
}

/**
 * Un horario de una actividad de la plani (la actividad se reutiliza si ya existe con ese nombre
 * y esa marca de especial).
 */
export async function planActivitySchedule(
  app: FastifyInstance,
  ctx: TenantContext,
  input: {
    branchId: number;
    name: string;
    isSpecial: boolean;
    startTime: string;
  },
): Promise<number> {
  const [found] = await app.db
    .select({ id: schema.activities.id })
    .from(schema.activities)
    .where(
      and(
        tenantWhere(schema.activities, ctx),
        eq(schema.activities.name, input.name),
        eq(schema.activities.isSpecial, input.isSpecial),
      ),
    )
    .limit(1);
  let activityId = found?.id;
  if (activityId === undefined) {
    const [created] = await app.db
      .insert(schema.activities)
      .values(
        tenantValues(ctx, {
          name: input.name,
          description: "Resumen del año",
          isSpecial: input.isSpecial,
        }),
      )
      .$returningId();
    activityId = created.id;
  }
  const hour = Number(input.startTime.slice(0, 2));
  const endTime = `${String(Math.min(hour + 1, 23)).padStart(2, "0")}${input.startTime.slice(2)}`;
  const [schedule] = await app.db
    .insert(schema.schedules)
    .values(
      tenantValues(ctx, {
        branchId: input.branchId,
        activityId,
        dayOfWeek: 1,
        startTime: input.startTime,
        endTime,
      }),
    )
    .$returningId();
  return schedule.id;
}

/**
 * Borra TODAS las filas de `day_modes` del gimnasio. La tabla NO está en `cleanAllTestData` y
 * persiste entre archivos: sin filas todos los días son regulares (estado neutro del código).
 */
export async function clearDayModes(
  app: FastifyInstance,
  ctx: TenantContext,
): Promise<void> {
  await app.db.delete(schema.dayModes).where(tenantWhere(schema.dayModes, ctx));
}

/** Deja SOLO esos modos (1 = lunes ... 6 = sábado). El índice único por gimnasio y día no se pisa. */
export async function setDayModes(
  app: FastifyInstance,
  ctx: TenantContext,
  modes: ReadonlyArray<{ dayOfWeek: number; sessionMode: string }>,
): Promise<void> {
  await clearDayModes(app, ctx);
  if (modes.length === 0) return;
  await app.db
    .insert(schema.dayModes)
    .values(modes.map((mode) => tenantValues(ctx, mode)));
}
