/**
 * Fase 223, plan 06 — ayudas compartidas de los tests del contexto y los eventos de compartir.
 *
 * Todo con `tenantValues` / `tenantWhere`. Ningún id de `users` hardcodeado y ninguna fecha fija:
 * las fechas de nacimiento y la semana se calculan a partir de hoy en la sede.
 */
import type { FastifyInstance } from "fastify";
import { and, eq, inArray, or } from "drizzle-orm";
import * as schema from "../../src/db/schema";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../../src/modules/shared/tenant";
import { addDays, todayInTz } from "../../src/modules/shared/date-utils";
import { replacePieceKindForTests } from "../../src/modules/share/piece-kinds";
import {
  lastClosedMonthRef,
  offeredWeekRef,
  monthWindowOf,
  weekWindowOf,
} from "../../src/modules/share/period-rules";
import { SHARE_REFERENCE } from "../../src/modules/share/rules";
import { TENANT_TEMPLO } from "../fixtures/second-tenant";
import { seedApprovedSession } from "../helpers";

export const SHARE_CTX: TenantContext = { tenantId: TENANT_TEMPLO };
const SEDE_TZ = "America/Argentina/Buenos_Aires";

/** Ids de los avisos que `pauseSeededAvisos` apagó y `restoreSeededAvisos` tiene que prender. */
const pausedSeededAvisoIds = new Set<number>();

/**
 * Apaga los avisos que las migraciones dejan vigentes y que ganan la cola de pop-ups antes que las
 * piezas de compartir: los `custom` (p. ej. `mudanza_alem_jbj_2026_09`, 0232) y los de sistema
 * `rating_prompt` / `improvement_prompt`. `avisos` no está en `cleanAllTestData`, así que sin esto
 * un alumno recién creado recibe uno de ellos en vez de `null` o de la pieza. Se deja `plan_expiry`
 * a propósito (un test lo ejercita). Pausar (y no borrar) deja la fila semilla: los tests que lo
 * llaman en `beforeEach` deben llamar a `restoreSeededAvisos` en su `afterAll`, porque otros
 * archivos del mismo worker (communications/prompt-endpoint) cuentan con el rating vigente.
 */
export async function pauseSeededAvisos(
  app: FastifyInstance,
  ctx: TenantContext = SHARE_CTX,
): Promise<void> {
  const rows = await app.db
    .select({ id: schema.avisos.id })
    .from(schema.avisos)
    .where(
      and(
        tenantWhere(schema.avisos, ctx),
        eq(schema.avisos.status, "active"),
        or(
          eq(schema.avisos.kind, "custom"),
          inArray(schema.avisos.code, ["rating_prompt", "improvement_prompt"]),
        ),
      ),
    );
  if (rows.length === 0) return;
  const ids = rows.map((row) => row.id);
  for (const id of ids) pausedSeededAvisoIds.add(id);
  await app.db
    .update(schema.avisos)
    .set({ status: "paused" })
    .where(
      and(tenantWhere(schema.avisos, ctx), inArray(schema.avisos.id, ids)),
    );
}

/** Vuelve a prender lo que `pauseSeededAvisos` apagó (no toca avisos que el test borró). */
export async function restoreSeededAvisos(
  app: FastifyInstance,
  ctx: TenantContext = SHARE_CTX,
): Promise<void> {
  const ids = [...pausedSeededAvisoIds];
  pausedSeededAvisoIds.clear();
  if (ids.length === 0) return;
  await app.db
    .update(schema.avisos)
    .set({ status: "active" })
    .where(
      and(tenantWhere(schema.avisos, ctx), inArray(schema.avisos.id, ids)),
    );
}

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
 * Reemplaza el tipo `week` por un validador que acepta SOLO el lunes de esta semana. Los tipos
 * reales existen desde la 227 (`registerPieceKind` lanza «ya registrado»): el reemplazo dura hasta
 * que se llama a `unregister`, que deja el registro real. Quien lo use tiene que llamarla en un
 * `afterEach` para no filtrarlo a otros archivos del mismo worker.
 */
export function registerFakeWeek(): { ref: number; unregister: () => void } {
  const ref = thisMondayRef();
  const unregister = replacePieceKindForTests({
    kind: "week",
    ledgerDescription: "Compartiste tu semana",
    validateRef: async (_db, _ctx, _userId, candidate) => candidate === ref,
  });
  return { ref, unregister };
}

/**
 * Reemplaza el tipo `month` por un validador que acepta el mes de hoy SOLO para `ownerId`: sirve
 * para probar que una referencia que es real pero de OTRO alumno no registra nada ni acredita. El
 * reemplazo dura hasta `unregister` (los tipos reales existen desde la 227).
 */
export function registerFakeMonthOwnedBy(ownerId: number): {
  ref: number;
  unregister: () => void;
} {
  const ref = Number(localToday().slice(0, 7).replace("-", ""));
  const unregister = replacePieceKindForTests({
    kind: "month",
    ledgerDescription: "Compartiste tu mes",
    validateRef: async (_db, _ctx, userId, candidate) =>
      userId === ownerId && candidate === ref,
  });
  return { ref, unregister };
}

// ─── Fase 227, plan 05: semana y mes reales ─────────────────────────────────────

/** Las fechas de una ventana, de la primera a la última (bordes incluidos). */
function daysOfWindow(
  window: { firstDay: string; lastDay: string } | null,
): string[] {
  if (window === null) throw new Error("Ventana de fechas inválida");
  const days: string[] = [];
  for (
    let day = window.firstDay;
    day <= window.lastDay;
    day = addDays(day, 1)
  ) {
    days.push(day);
  }
  return days;
}

/**
 * Los siete días (lunes a domingo) de la semana que se ofrece hoy en la sede: desde su viernes, así
 * que de viernes a domingo es la semana en curso (con días que todavía no llegaron) y de lunes a
 * jueves la anterior.
 */
export function offeredWeekDays(): string[] {
  return daysOfWindow(weekWindowOf(offeredWeekRef(localToday())));
}

/** Todos los días del último mes cerrado según la fecha de hoy en la sede. */
export function lastClosedMonthDays(): string[] {
  return daysOfWindow(monthWindowOf(lastClosedMonthRef(localToday())));
}

/**
 * Lunes, martes y miércoles de la semana SIGUIENTE a la que se ofrece: el lunes es el de la semana
 * ofrecida más siete días. De lunes a jueves es la semana en curso, que todavía no llegó a su
 * viernes; de viernes a domingo, la que viene. Pueden ser fechas futuras, a propósito: así nunca
 * caen en la semana ofrecida, sea cual sea el día de hoy.
 */
export function weekAfterOfferedDays(): string[] {
  const monday = addDays(offeredWeekDays()[0], 7);
  return [monday, addDays(monday, 1), addDays(monday, 2)];
}

let sessionDaySeq = 0;

/**
 * Una sesión completada (`completed_sessions`) por fecha, en la sede del alumno. Las sesiones de
 * un mismo día se cuentan una sola vez: para el servidor una sesión es un día distinto.
 */
export async function seedCompletedSessionDays(
  app: FastifyInstance,
  ctx: TenantContext,
  input: { userId: number; dates: readonly string[] },
): Promise<void> {
  if (input.dates.length === 0) return;
  const [user] = await app.db
    .select({ branchId: schema.users.branchId })
    .from(schema.users)
    .where(
      and(tenantWhere(schema.users, ctx), eq(schema.users.id, input.userId)),
    )
    .limit(1);
  if (user?.branchId === undefined || user.branchId === null) {
    throw new Error("El alumno sembrado no tiene sede");
  }
  const branchId = user.branchId;
  await app.db.insert(schema.completedSessions).values(
    input.dates.map((date) => {
      sessionDaySeq += 1;
      const at = new Date(`${date}T15:00:00Z`);
      return tenantValues(ctx, {
        userId: input.userId,
        branchId,
        dayId: `periodo-${sessionDaySeq}`,
        sessionLevel: "sigma" as const,
        date,
        startedAt: at,
        completedAt: at,
        blocksCompleted: ["NUCLEUS"],
        goalPlanType: "presencial",
      });
    }),
  );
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
