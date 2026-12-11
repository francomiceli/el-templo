/**
 * Notification Cron Jobs
 *
 * Schedules all notification-related cron jobs:
 * 1. Queue processor — every 15 min (per D-10) [tz-agnostic]
 * 2. Batch segment recalculation with transition detection — daily at 03:00 AR (per D-09)
 * 3. Morning energy reminder — daily at 08:00 in each branch's timezone (per D-05)
 * 4. Weekly summary — Saturday at 15:00 in each branch's timezone (per D-07)
 * 5. Program renewal warning — daily at 03:00 AR (per D-08/D-16)
 *
 * Jobs 3 and 4 are user-facing: they fire at the member's branch local time,
 * so a BCN member gets their morning ping at 08:00 Madrid, not 08:00 AR.
 * Internal batch jobs (1, 2, 5) stay anchored to AR to avoid redundant runs.
 * The pushes they ENQUEUE (segment transition, ghost re-attempt, program and
 * plan renewal) are user-facing, though: they are scheduled for
 * BATCH_PUSH_LOCAL_TIME in the member's branch timezone (see
 * `resolveBatchPushDeliveryAt`) instead of going out at 03:00.
 */

import cron from "node-cron";
import pino from "pino";
import { eq, and, sql, isNotNull, gte, lte, inArray } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type * as schema from "../db/schema";
import * as s from "../db/schema";
import { NotificationService } from "../modules/notifications/service";
import { EmailService } from "../modules/email/service";
import { deriveReminderCoveredUntil } from "../modules/subscriptions/service";
import { SegmentationService } from "../modules/segmentation/service";
import { queueDueNovedadPushes } from "../modules/communications/novedades-push";
import { queueDueEncuentroPushes } from "../modules/encuentros/push";
import { runOlimpoPodiumClose } from "../modules/aura/olimpo-podiums";
import { runOlimpoWeeklyNotice } from "../modules/aura/olimpo-push";
import {
  runStretchPushForTenant,
  stretchPushHadActivity,
} from "../modules/sessions/stretch-push";
// segment_transition template keys are defined in SEGMENT_TRANSITION_TEMPLATES
import { SEGMENT_TRANSITION_TEMPLATES } from "../modules/notifications/types";
import type { MemberSegment } from "../modules/segmentation/types";
import {
  anticipatedBookingsToday,
  type AnticipatedBooking,
} from "../modules/notifications/anticipated-bookings";
import { slotFromStartTime } from "../modules/ratings/roster-attribution";
import { buildClassDateTime, todayInTz } from "../modules/shared/date-utils";
import {
  forEachActiveTenant,
  tenantWhere,
  type TenantContext,
} from "../modules/shared/tenant";

const log = pino({ name: "notification-cron" });

/**
 * Fase 169 (CON-04, D-01) — BARRIDO POR TENANT ACTIVO EN LOS CUATRO SCHEDULES
 * ---------------------------------------------------------------------------
 * Los cuatro caminos de este archivo (cola, segmentación, energía matinal y
 * resumen semanal) corren UNA VEZ POR GIMNASIO ACTIVO: `forEachActiveTenant`
 * resuelve la lista de `tenants` EN CADA CORRIDA —no en el boot— porque activar
 * un gimnasio no debería exigir un restart del proceso (mismo espíritu que "el
 * tenant no viaja en el JWT", `country-scope.ts:30-31`), y aísla los errores POR
 * ITERACIÓN (D-03): un gimnasio roto no frena la cola de notificaciones de los
 * demás.
 *
 * DÓNDE VA EL SWEEP (una sola forma, no cuatro copias)
 * ----------------------------------------------------
 * El envoltorio vive DENTRO de cada función `runX` —nunca en el callback del
 * `cron.schedule`—, así que los cuatro schedules quedan reducidos a lo que
 * siempre fueron (llamar a su función pura, loguear y contener el error) y el
 * sweep se puede probar llamando a la función pura. `jobName` es distinto por
 * camino para que el log diga CUÁL falló. Para los dos `…ForTz` el loop de
 * tenant va POR FUERA de la dimensión de timezone, mismo criterio que
 * `mark-no-shows` (fase 169-02).
 *
 * `runPlanRenewalWarnings` NO lleva su propio sweep: se la llama desde dentro
 * del cuerpo por tenant de `runBatchSegmentRecalculation`, así que YA corre una
 * vez por gimnasio. Agregarle uno anidaría dos barridos y la haría correr N².
 *
 * D-02: el `ctx` NO baja a los services. `NotificationService` y
 * `SegmentationService` mantienen su firma hasta la adopción del módulo
 * notifications (fase 175); acá el contexto llega hasta el CUERPO de cada job,
 * se loguea y queda disponible. Con un solo tenant activo el resultado es
 * IDÉNTICO al de hoy.
 *
 * VENCIMIENTO de esta forma intermedia: mientras el cuerpo siga siendo global,
 * más de un tenant activo repetiría el MISMO barrido N veces (y mandaría los
 * mismos pushes N veces). Por eso el gate del MILESTONE (no de esta fase) es que
 * el tenant 2 no se onboardea hasta que la batería de aislamiento ISO-03 (fase
 * 171) esté verde.
 */

/** Thirty days in milliseconds — ghost re-attempt interval */
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/** Fallback timezone for members without a branch (same as the batch cron). */
const DEFAULT_TZ = "America/Argentina/Buenos_Aires";

/**
 * Local wall-clock time at which the pushes enqueued by the 03:00 AR batch
 * (segment transition, ghost re-attempt, program and plan renewal) are
 * delivered. Before this they had no `scheduledAt`, so the 5-min queue tick
 * sent them at ~03:00-03:05 AR — in the middle of the night.
 */
export const BATCH_PUSH_LOCAL_TIME = "10:00";

/**
 * Pure: the instant of BATCH_PUSH_LOCAL_TIME today in `tz`, or `now` if that
 * instant already passed (a late/manual run must not schedule into the past —
 * it would be the same as sending now — nor push the notice to tomorrow, which
 * would shift the 7d/3d/expiry bands by a day).
 */
export function batchPushDeliveryAt(tz: string, now: Date = new Date()): Date {
  const target = buildClassDateTime(
    todayInTz(tz, now),
    BATCH_PUSH_LOCAL_TIME,
    tz,
  );
  return target.getTime() > now.getTime() ? target : now;
}

/**
 * Resolve the delivery instant for a member from their branch timezone
 * (`users.branch_id` → `branches.timezone`, same mapping as the morning energy
 * job). Members without a branch fall back to Argentina.
 */
export async function resolveBatchPushDeliveryAt(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  userId: number,
  now: Date = new Date(),
): Promise<Date> {
  const [row] = await db
    .select({ tz: s.branches.timezone })
    .from(s.users)
    .innerJoin(s.branches, eq(s.branches.id, s.users.branchId))
    .where(and(tenantWhere(s.users, ctx), eq(s.users.id, userId)))
    .limit(1);
  return batchPushDeliveryAt(row?.tz ?? DEFAULT_TZ, now);
}

/**
 * Determine the transition key for the SEGMENT_TRANSITION_TEMPLATES map.
 * Returns null if no notification should fire for this transition.
 *
 * Phase 136 (D-10): rewired to the 4 Attendance bands. `newSegment` can be
 * null (calculateSegment returns null for <1 month tenure or no active plan),
 * in which case no transition notification fires.
 */
function getTransitionTemplateKey(
  oldSegment: MemberSegment | null,
  newSegment: MemberSegment | null,
): string | null {
  // No label calculated (<1 month / no plan) → never notify.
  if (newSegment === null) {
    return null;
  }

  // Any -> Alerta (low attendance) — preserves "Tu práctica te espera".
  if (newSegment === "alerta" && oldSegment !== "alerta") {
    return SEGMENT_TRANSITION_TEMPLATES["any_to_alerta"] ?? null;
  }

  // Alerta -> Ausente (0% attendance) — preserves "El Templo no cierra".
  if (newSegment === "ausente" && oldSegment === "alerta") {
    return SEGMENT_TRANSITION_TEMPLATES["alerta_to_ausente"] ?? null;
  }

  // Recovery: (alerta | ausente) -> (optima | regular) — "¡Bienvenido de vuelta!".
  if (
    (oldSegment === "alerta" || oldSegment === "ausente") &&
    (newSegment === "optima" || newSegment === "regular")
  ) {
    return SEGMENT_TRANSITION_TEMPLATES["recovery_to_active"] ?? null;
  }

  // Any -> Óptima (when wasn't already óptima) — "¡Semana increíble!".
  if (newSegment === "optima" && oldSegment !== "optima") {
    return SEGMENT_TRANSITION_TEMPLATES["any_to_optima"] ?? null;
  }

  return null;
}

/**
 * Return distinct timezones across active, non-virtual branches.
 * Used to schedule one user-facing cron per local clock.
 */
async function getDistinctBranchTimezones(
  db: MySql2Database<typeof schema>,
): Promise<string[]> {
  const rows = await db
    .selectDistinct({ tz: s.branches.timezone })
    .from(s.branches)
    .where(and(eq(s.branches.isActive, true), eq(s.branches.isVirtual, false)));
  const tzs = rows.map((r) => r.tz);
  return tzs.length > 0 ? tzs : ["America/Argentina/Buenos_Aires"];
}

/**
 * Energía matinal para una zona horaria, barriendo los gimnasios ACTIVOS. La
 * firma `(db, tz)` y el tipo de retorno no cambiaron con el sweep: el total
 * sigue siendo el agregado, acumulado por closure sobre las vueltas.
 */
async function runMorningEnergyForTz(
  db: MySql2Database<typeof schema>,
  tz: string,
): Promise<{ eligible: number; queued: number }> {
  let eligible = 0;
  let queued = 0;

  await forEachActiveTenant(
    db,
    log,
    "notification-morning-energy",
    async (ctx) => {
      const r = await runMorningEnergyForTenantTz(db, ctx, tz);
      eligible += r.eligible;
      queued += r.queued;
    },
  );

  return { eligible, queued };
}

/**
 * Queue the morning energy reminder for onboarded members in the given
 * branch timezone who haven't answered today's check-in, for a single gym
 * (tenant). "Today" is the date in `tz` so BCN and AR each evaluate their own
 * day boundary.
 *
 * Fix recordatorio de clase (2026-09-24, decisión de Franco): un socio con
 * una reserva ANTICIPADA para hoy (ver `anticipatedBookingsToday`,
 * notifications/anticipated-bookings.ts) queda EXCLUIDO de acá — recibe el
 * recordatorio de clase (`class_reminder`, más abajo) en su lugar, nunca las
 * dos el mismo día. La exclusión corre aunque la clase de esa reserva sea a
 * la tarde y el recordatorio todavía no haya salido a las 8:00.
 */
export async function runMorningEnergyForTenantTz(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  tz: string,
): Promise<{ eligible: number; queued: number }> {
  // `tenantId` como CAMPO ESTRUCTURADO, jamás interpolado en el mensaje.
  log.info({ tenantId: ctx.tenantId, tz }, "Energia matinal para un gimnasio");

  const notificationService = new NotificationService(db, log);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: tz });

  const eligibleMembersRaw = await db
    .select({ userId: s.memberProfiles.userId })
    .from(s.memberProfiles)
    .innerJoin(
      s.users,
      and(tenantWhere(s.users, ctx), eq(s.users.id, s.memberProfiles.userId)),
    )
    .innerJoin(s.branches, eq(s.branches.id, s.users.branchId))
    .where(
      and(
        tenantWhere(s.memberProfiles, ctx),
        isNotNull(s.memberProfiles.onboardingCompletedAt),
        eq(s.branches.timezone, tz),
        sql`${s.memberProfiles.userId} NOT IN (
          SELECT ${s.checkInResponses.userId}
          FROM ${s.checkInResponses}
          WHERE ${s.checkInResponses.questionType} = 'energy'
            AND ${s.checkInResponses.date} = ${today}
        )`,
      ),
    );

  const anticipatedUserIds = new Set(
    (await anticipatedBookingsToday(db, ctx)).map((b) => b.userId),
  );
  const eligibleMembers = eligibleMembersRaw.filter(
    (m) => !anticipatedUserIds.has(m.userId),
  );

  let queued = 0;
  for (const member of eligibleMembers) {
    try {
      await notificationService.queueNotification({
        userId: member.userId,
        templateKey: "morning_energy",
      });
      queued++;
    } catch (queueErr: unknown) {
      const qMsg =
        queueErr instanceof Error ? queueErr.message : "Unknown error";
      log.warn(
        { err: qMsg, userId: member.userId, tz },
        "Failed to queue morning energy reminder",
      );
    }
  }

  return { eligible: eligibleMembers.length, queued };
}

// ── Recordatorio de clase (fix 2026-09-24, decisión de Franco) ─────────────
//
// Reemplaza a `morning_energy` para quien tiene una reserva ANTICIPADA para
// hoy (ver `anticipatedBookingsToday`): turno mañana (clase antes de las
// 12:00, `slotFromStartTime`) sale 30 min antes de la clase; turno tarde, 60
// min antes. Un socio recibe UN recordatorio POR RESERVA — si tiene dos
// clases el mismo día, dos recordatorios independientes (uno por bookingId).
//
// Corre cada 5 minutos, tz-agnóstico a nivel schedule (a diferencia de
// morning_energy/weekly_summary no hay un solo huso por corrida: cada
// reserva resuelve su propio horario de envío con la tz de SU sede, adentro
// de `anticipatedBookingsToday`). Por eso el barrido de acá es un
// `forEachActiveTenant` liso, sin el loop de timezones de arriba.

/** Turno mañana: recordatorio 30 min antes de la clase. */
export const CLASS_REMINDER_MINUTES_MORNING = 30;
/** Turno tarde: recordatorio 60 min antes de la clase. Espejo manual (mismo
 * patrón de `communications/destinations.ts`) en
 * `el-templo-admin/src/config/rule-triggers.ts`
 * (`SYSTEM_TEMPLATE_TRIGGER_DESCRIPTIONS.class_reminder`) — el admin no
 * importa código del API, así que el texto que describe el offset se escribe
 * a mano ahí y hay que mantenerlo sincronizado con estas dos constantes. */
export const CLASS_REMINDER_MINUTES_AFTERNOON = 60;

const CLASS_REMINDER_TEMPLATE_KEY = "class_reminder";

/**
 * Tolerancia hacia atrás del job (corre cada 5 min): una reserva cuyo
 * horario de envío cayó hasta 10 min atrás todavía se manda — cubre un tick
 * demorado o un reinicio del proceso sin perder el recordatorio. Más allá de
 * 10 min ya no tiene sentido (la clase podría haber arrancado).
 */
const CLASS_REMINDER_LOOKBACK_MS = 10 * 60 * 1000;

/**
 * true si ya existe una fila en `pending_notifications` para este booking
 * (dedupe robusto: el mismo booking nunca vuelve a encolarse, sea que el
 * tick anterior lo haya mandado, lo tenga pending, o incluso failed —
 * reintentar un recordatorio de clase fallido no vale la pena, la ventana ya
 * pasó). `booking_id` es NULL para cualquier otro template — sin ambigüedad.
 */
async function classReminderAlreadyQueued(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  bookingId: number,
): Promise<boolean> {
  const [row] = await db
    .select({ id: s.pendingNotifications.id })
    .from(s.pendingNotifications)
    .where(
      and(
        tenantWhere(s.pendingNotifications, ctx),
        eq(s.pendingNotifications.bookingId, bookingId),
      ),
    )
    .limit(1);
  return !!row;
}

/** Minutos de anticipación del recordatorio según el turno de la clase. */
function classReminderOffsetMinutes(startTime: string): number {
  return slotFromStartTime(startTime) === "morning"
    ? CLASS_REMINDER_MINUTES_MORNING
    : CLASS_REMINDER_MINUTES_AFTERNOON;
}

/**
 * Recordatorio de clase para UN gimnasio: evalúa cada reserva anticipada de
 * hoy y encola la que cae en la ventana de envío. Nunca lanza por candidato:
 * un fallo de encolado o de dedupe se loguea y sigue con el resto (D-03).
 */
export async function runClassReminderForTenant(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  now: Date = new Date(),
): Promise<{ candidates: number; queued: number }> {
  const notificationService = new NotificationService(db, log);
  const anticipated: AnticipatedBooking[] = await anticipatedBookingsToday(
    db,
    ctx,
    now,
  );

  let queued = 0;
  for (const booking of anticipated) {
    const classTime = buildClassDateTime(
      booking.bookingDate,
      booking.startTime,
      booking.branchTimezone,
    );
    const offsetMinutes = classReminderOffsetMinutes(booking.startTime);
    const reminderAt = new Date(
      classTime.getTime() - offsetMinutes * 60 * 1000,
    );

    // Fuera de ventana: todavía no llegó su hora, o ya pasó de largo
    // (CLASS_REMINDER_LOOKBACK_MS) — ninguno de los dos casos se encola.
    if (
      reminderAt.getTime() > now.getTime() ||
      reminderAt.getTime() <= now.getTime() - CLASS_REMINDER_LOOKBACK_MS
    ) {
      continue;
    }

    try {
      if (await classReminderAlreadyQueued(db, ctx, booking.bookingId)) {
        continue;
      }

      const titleOverride = `Tu clase de las ${booking.startTime} arranca en ${
        offsetMinutes === 60 ? "1 hora" : `${offsetMinutes} min`
      }`;
      const notifId = await notificationService.queueNotification({
        userId: booking.userId,
        templateKey: CLASS_REMINDER_TEMPLATE_KEY,
        titleOverride,
        bookingId: booking.bookingId,
      });
      if (notifId >= 0) queued++;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log.warn(
        {
          err: message,
          userId: booking.userId,
          bookingId: booking.bookingId,
        },
        "Failed to queue class reminder",
      );
    }
  }

  return { candidates: anticipated.length, queued };
}

/**
 * Recordatorio de clase para TODOS los gimnasios activos. Expuesta (no
 * `export` en las demás `runXForTz` de arriba, pero acá hace falta un
 * equivalente testeable de punta a punta) con el mismo idioma `runX(db)` que
 * `runNotificationQueueTick`/`runBatchSegmentRecalculation`.
 */
export async function runClassReminders(
  db: MySql2Database<typeof schema>,
): Promise<{ candidates: number; queued: number }> {
  let candidates = 0;
  let queued = 0;

  await forEachActiveTenant(
    db,
    log,
    "notification-class-reminder",
    async (ctx) => {
      const r = await runClassReminderForTenant(db, ctx);
      candidates += r.candidates;
      queued += r.queued;
    },
  );

  return { candidates, queued };
}

/**
 * Resumen semanal para una zona horaria, barriendo los gimnasios ACTIVOS. La
 * firma `(db, tz)` y el tipo de retorno no cambiaron con el sweep.
 */
async function runWeeklySummaryForTz(
  db: MySql2Database<typeof schema>,
  tz: string,
): Promise<{ total: number; queued: number }> {
  let total = 0;
  let queued = 0;

  await forEachActiveTenant(
    db,
    log,
    "notification-weekly-summary",
    async (ctx) => {
      const r = await runWeeklySummaryForTenantTz(db, ctx, tz);
      total += r.total;
      queued += r.queued;
    },
  );

  return { total, queued };
}

/**
 * Queue weekly summary notifications for onboarded members in the given
 * branch timezone, for a single gym (tenant).
 */
async function runWeeklySummaryForTenantTz(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
  tz: string,
): Promise<{ total: number; queued: number }> {
  log.info({ tenantId: ctx.tenantId, tz }, "Resumen semanal para un gimnasio");

  const notificationService = new NotificationService(db, log);

  const members = await db
    .select({ userId: s.memberProfiles.userId })
    .from(s.memberProfiles)
    .innerJoin(
      s.users,
      and(tenantWhere(s.users, ctx), eq(s.users.id, s.memberProfiles.userId)),
    )
    .innerJoin(s.branches, eq(s.branches.id, s.users.branchId))
    .where(
      and(
        tenantWhere(s.memberProfiles, ctx),
        isNotNull(s.memberProfiles.onboardingCompletedAt),
        eq(s.branches.timezone, tz),
      ),
    );

  let queued = 0;
  for (const member of members) {
    try {
      await notificationService.queueNotification({
        userId: member.userId,
        templateKey: "weekly_summary",
      });
      queued++;
    } catch (queueErr: unknown) {
      const qMsg =
        queueErr instanceof Error ? queueErr.message : "Unknown error";
      log.warn(
        { err: qMsg, userId: member.userId, tz },
        "Failed to queue weekly summary notification",
      );
    }
  }

  return { total: members.length, queued };
}

/**
 * Plan Renewal Warning thresholds (per D-02). Each threshold maps to a
 * dedicated template under the `planes` category. The exact-date band
 * (end_date = today + days) is the per-threshold idempotency mechanism: a daily
 * 03:00 AR cron fires each threshold exactly once per renewal cycle without any
 * tracking column.
 */
const PLAN_RENEWAL_THRESHOLDS = [
  { days: 7, key: "plan_renewal_warning_7d" },
  { days: 3, key: "plan_renewal_warning_3d" },
  { days: 0, key: "plan_renewal_warning_expired" },
] as const;

/**
 * Enqueue a "Planes" renewal push for members whose covered-until lands exactly
 * 7 days, 3 days, or 0 days (expiry day) from today (per D-02, D-03, D-05).
 *
 * Suppression (D-05): a member who already renewed has a `scheduled` successor
 * extending coverage beyond the threshold date, so `deriveReminderCoveredUntil`
 * returns the further date (not the threshold) and the member is skipped. A
 * short plan (< 7 days, e.g. "Clase única") is never reminded at all. The
 * per-category preference gate inside `queueNotification` honors the member's
 * "Planes" opt-out (D-02), so the cron never writes `pending_notifications`
 * directly. Never throws: a bad candidate logs and continues.
 *
 * @returns the number of notifications actually enqueued (skips not counted).
 */
export async function runPlanRenewalWarnings(
  db: MySql2Database<typeof schema>,
  notificationService: NotificationService,
  ctx: TenantContext,
): Promise<number> {
  let totalQueued = 0;

  for (const { days, key } of PLAN_RENEWAL_THRESHOLDS) {
    // Candidate subscriptions whose end_date is exactly CURDATE() + days. Use a
    // SQL DATE comparison (never JS Date math) so we stay in the AR-local DATE
    // domain that matches `subscriptions.end_date`.
    //
    // Fase 174.1-05 (D-02): `ctx` llega ahora desde el cuerpo por-tenant de
    // `runBatchSegmentRecalculationForTenant` (única llamadora) — antes esta
    // función no lo recibía y la query de `subscriptions` quedaba sin
    // `tenantWhere`. Con un solo tenant activo el resultado es IDÉNTICO.
    const candidates = await db
      .selectDistinct({
        userId: s.subscriptions.userId,
        target: sql<string>`DATE_FORMAT(DATE_ADD(CURDATE(), INTERVAL ${days} DAY), '%Y-%m-%d')`,
      })
      .from(s.subscriptions)
      .where(
        and(
          tenantWhere(s.subscriptions, ctx),
          inArray(s.subscriptions.status, ["active", "scheduled"]),
          sql`${s.subscriptions.endDate} = DATE_ADD(CURDATE(), INTERVAL ${days} DAY)`,
        ),
      );

    for (const candidate of candidates) {
      try {
        // D-05 suppression: enqueue ONLY when the chain's covered-until equals
        // the threshold date. A scheduled successor pushes covered-until past
        // the threshold → !== target → skip (the member already renewed).
        // Clase única (2026-09-15): la variante "Reminder" devuelve null cuando
        // la cobertura la define un plan corto (< 7 días) → también se salta.
        const coveredUntil = await deriveReminderCoveredUntil(
          db,
          candidate.userId,
          ctx,
        );
        if (coveredUntil !== candidate.target) {
          continue;
        }

        // queueNotification returns -1 when it skips (template disabled, member
        // silenced the `planes` category, or no device token); only count real
        // enqueues.
        const queued = await notificationService.queueNotification({
          userId: candidate.userId,
          templateKey: key,
          scheduledAt: await resolveBatchPushDeliveryAt(
            db,
            ctx,
            candidate.userId,
          ),
        });
        if (queued >= 0) {
          totalQueued++;
        }
      } catch (itemErr: unknown) {
        const iMsg =
          itemErr instanceof Error ? itemErr.message : "Unknown error";
        log.warn(
          { err: iMsg, userId: candidate.userId, templateKey: key },
          "Failed to queue plan renewal warning",
        );
      }
    }
  }

  if (totalQueued > 0) {
    log.info({ totalQueued }, "Plan renewal warnings queued");
  }

  return totalQueued;
}

/**
 * Un tick de la cola de notificaciones para UN gimnasio: inicializa Firebase,
 * despacha lo pendiente y purga lo viejo (D-11).
 */
async function runNotificationQueueTickForTenant(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
): Promise<{ sent: number; failed: number; purged: number }> {
  const tenantId = ctx.tenantId;
  // Fase 180 (D-24): EmailService inyectado SOLO acá — es el único de los
  // ~18 sitios de instanciación de NotificationService cuya cola realmente
  // se procesa (processQueue es donde vive el fallback por email).
  const notificationService = new NotificationService(
    db,
    log,
    undefined,
    new EmailService(log),
  );

  // Novedades con push (mig 0297): ANTES de despachar, así las filas que
  // encola este paso salen en este mismo tick. Un fallo acá no frena la cola.
  try {
    const novedadPushes = await queueDueNovedadPushes(db, ctx, log);
    if (novedadPushes.novedades > 0 || novedadPushes.failed > 0) {
      log.info({ tenantId, ...novedadPushes }, "Novedad pushes queued");
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log.error({ tenantId, err: message }, "Novedad push step failed");
  }

  // Estiramiento post-clase (fase 213, D-14): paso del mismo tick, sin cron
  // propio. Crea la oferta del día y encola el push "¿Estiraste?"; también
  // ANTES de despachar para que salga en este tick. Un fallo no frena la cola.
  try {
    const stretchPushes = await runStretchPushForTenant(db, ctx, log);
    if (stretchPushHadActivity(stretchPushes)) {
      log.info({ tenantId, ...stretchPushes }, "Stretch pushes processed");
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log.error({ tenantId, err: message }, "Stretch push step failed");
  }

  // Encuentros (fase 219, D-21): paso del mismo tick, sin cron propio (CON-04
  // no cambia). Publicación, recordatorio y último llamado, ANTES de despachar
  // para que salgan en este tick. Un fallo no frena la cola.
  try {
    const encuentroPushes = await queueDueEncuentroPushes(db, ctx, log);
    if (
      encuentroPushes.published +
        encuentroPushes.reminders +
        encuentroPushes.lastCalls +
        encuentroPushes.failed >
      0
    ) {
      log.info({ tenantId, ...encuentroPushes }, "Encuentro pushes queued");
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log.error({ tenantId, err: message }, "Encuentro push step failed");
  }

  // Aviso del lunes del Olimpo (fase 221, D-19, D-20): paso del mismo tick, sin
  // cron propio (CON-04 no cambia). Solo actúa los lunes entre las 10:00 y las
  // 20:00 de cada país y una vez por semana, ANTES de despachar para que salga en
  // este tick. Un fallo no frena la cola.
  try {
    const olimpo = await runOlimpoWeeklyNotice(db, ctx, log);
    if (olimpo.zones > 0) {
      log.info({ tenantId, ...olimpo }, "Olimpo weekly notice queued");
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log.error({ tenantId, err: message }, "Olimpo weekly notice step failed");
  }

  // Cierre de podios del Olimpo (fase 226, D-07, D-08): paso del mismo tick, sin cron
  // propio (CON-04 no cambia). Guarda los 3 primeros de cada sede al cerrar cada
  // semana y cada mes, y fija la fecha de estreno de las hazañas (único escritor,
  // D-21). Un fallo se registra y no frena la cola.
  try {
    const podiums = await runOlimpoPodiumClose(db, ctx, log);
    if (podiums.periods > 0) {
      log.info({ tenantId, ...podiums }, "Olimpo podium close");
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log.error({ tenantId, err: message }, "Olimpo podium close step failed");
  }

  await notificationService.initFirebase();
  const result = await notificationService.processQueue();
  if (result.sent > 0 || result.failed > 0) {
    log.info({ tenantId, ...result }, "Notification queue processed");
  }

  // Purge old sent/failed notifications (per D-11)
  const purged = await notificationService.purgeOldNotifications();
  if (purged > 0) {
    log.info({ tenantId, purged }, "Old notifications purged");
  }

  return { sent: result.sent, failed: result.failed, purged };
}

/**
 * Procesa la cola una vez para TODOS los gimnasios activos. Extraída del cuerpo
 * del `cron.schedule` en la fase 169 (antes era intesteable) y expuesta con el
 * idioma `runX(db)` de `expire-lost-leads`.
 */
export async function runNotificationQueueTick(
  db: MySql2Database<typeof schema>,
): Promise<{ sent: number; failed: number; purged: number }> {
  let sent = 0;
  let failed = 0;
  let purged = 0;

  await forEachActiveTenant(db, log, "notification-queue", async (ctx) => {
    const r = await runNotificationQueueTickForTenant(db, ctx);
    sent += r.sent;
    failed += r.failed;
    purged += r.purged;
  });

  // Fase 215 (D-17, LO-04): la bandeja de avisos conserva 90 días. La purga es
  // cross-tenant, así que corre UNA vez por tick y no por gimnasio. No lanza:
  // si falla, solo se loguea.
  try {
    const purgedInbox = await new NotificationService(db, log).purgeOldInbox();
    if (purgedInbox > 0) {
      log.info({ purgedInbox }, "Old inbox notifications purged");
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown error";
    log.error({ err: message }, "Inbox purge step failed");
  }

  return { sent, failed, purged };
}

/**
 * Recálculo batch de segmentos para UN gimnasio, con la detección de
 * transiciones, el re-intento mensual de "ausente" (D-10), el aviso de
 * renovación de programas (D-08/D-16) y el de renovación de planes
 * (D-02/D-03/D-05).
 *
 * El `try/catch` externo que tenía el cuerpo dentro del `cron.schedule` NO se
 * replica acá: ese rol lo cumple ahora el catch POR ITERACIÓN de
 * `forEachActiveTenant` (D-03), que además loguea el `tenantId` y sigue con el
 * gimnasio siguiente. Los `try/catch` por perfil y por bloque de renovación
 * quedan intactos.
 */
async function runBatchSegmentRecalculationForTenant(
  db: MySql2Database<typeof schema>,
  ctx: TenantContext,
): Promise<{
  transitionsFound: number;
  notificationsQueued: number;
  ghostReattempts: number;
}> {
  const tenantId = ctx.tenantId;
  const notificationService = new NotificationService(db, log);
  const segmentationService = new SegmentationService(db, log);

  // Fetch ALL member profiles with their current segment
  const profiles = await db
    .select({
      userId: s.memberProfiles.userId,
      segment: s.memberProfiles.segment,
      ghostReattemptCount: s.memberProfiles.ghostReattemptCount,
      lastGhostReattemptAt: s.memberProfiles.lastGhostReattemptAt,
    })
    .from(s.memberProfiles)
    .where(
      and(
        tenantWhere(s.memberProfiles, ctx),
        isNotNull(s.memberProfiles.onboardingCompletedAt),
      ),
    );

  let transitionsFound = 0;
  let notificationsQueued = 0;
  let ghostReattempts = 0;

  for (const profile of profiles) {
    try {
      const oldSegment = profile.segment as MemberSegment | null;

      // Calculate new Attendance label (bypass cooldown by calling
      // calculateSegment directly). Returns null for <1 month tenure or
      // members without an active plan (D-07/D-08) — persisting null is
      // valid and simply means "no label".
      const newSegment = await segmentationService.calculateSegment(
        profile.userId,
      );

      // Persist the new segment
      await db
        .update(s.memberProfiles)
        .set({
          segment: newSegment,
          segmentUpdatedAt: new Date(),
        })
        .where(
          and(
            tenantWhere(s.memberProfiles, ctx),
            eq(s.memberProfiles.userId, profile.userId),
          ),
        );

      // Check for transition
      if (oldSegment !== newSegment) {
        transitionsFound++;

        const templateKey = getTransitionTemplateKey(oldSegment, newSegment);
        if (templateKey) {
          try {
            await notificationService.queueNotification({
              userId: profile.userId,
              templateKey,
              scheduledAt: await resolveBatchPushDeliveryAt(
                db,
                ctx,
                profile.userId,
              ),
            });
            notificationsQueued++;
          } catch (queueErr: unknown) {
            const qMsg =
              queueErr instanceof Error ? queueErr.message : "Unknown error";
            log.warn(
              { err: qMsg, userId: profile.userId, templateKey },
              "Failed to queue segment transition notification",
            );
          }
        }
      }

      // Monthly re-attempt for members who stay Ausente (per D-10).
      // Reuses ghost_reattempt_count / last_ghost_reattempt_at and the
      // ghost_monthly_reattempt template unchanged.
      if (
        newSegment === "ausente" &&
        oldSegment === "ausente" // No transition — member was already ausente
      ) {
        const reattemptCount = profile.ghostReattemptCount ?? 0;
        const lastReattempt = profile.lastGhostReattemptAt;

        const isEligible =
          reattemptCount < 3 &&
          (lastReattempt === null ||
            Date.now() - lastReattempt.getTime() >= THIRTY_DAYS_MS);

        if (isEligible) {
          try {
            await notificationService.queueNotification({
              userId: profile.userId,
              templateKey: "ghost_monthly_reattempt",
              scheduledAt: await resolveBatchPushDeliveryAt(
                db,
                ctx,
                profile.userId,
              ),
            });

            // Update ghost reattempt tracking
            await db
              .update(s.memberProfiles)
              .set({
                ghostReattemptCount: reattemptCount + 1,
                lastGhostReattemptAt: new Date(),
              })
              .where(
                and(
                  tenantWhere(s.memberProfiles, ctx),
                  eq(s.memberProfiles.userId, profile.userId),
                ),
              );

            ghostReattempts++;
          } catch (ghostErr: unknown) {
            const gMsg =
              ghostErr instanceof Error ? ghostErr.message : "Unknown error";
            log.warn(
              { err: gMsg, userId: profile.userId },
              "Failed to queue ghost re-attempt notification",
            );
          }
        }
      }
    } catch (memberErr: unknown) {
      const mMsg =
        memberErr instanceof Error ? memberErr.message : "Unknown error";
      log.warn(
        { err: mMsg, userId: profile.userId },
        "Segment recalc failed for member",
      );
    }
  }

  // `tenantId` como CAMPO ESTRUCTURADO, jamás interpolado en el mensaje.
  log.info(
    {
      tenantId,
      totalProcessed: profiles.length,
      transitionsFound,
      notificationsQueued,
      ghostReattempts,
    },
    "Batch segment recalculation complete",
  );

  // ── Program Renewal Warning (per D-08, D-16) ──
  // Check for active enrollments expiring in 7 days
  try {
    const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const sixDaysFromNow = new Date(Date.now() + 6 * 24 * 60 * 60 * 1000);

    // enrolledAt + (durationWeeks * 7 days) = expiryDate
    // We want expiryDate to be ~7 days from now (check within a 1-day window)
    const renewalEnrollments = await db
      .select({
        userId: s.programEnrollments.userId,
        enrollmentId: s.programEnrollments.id,
      })
      .from(s.programEnrollments)
      .innerJoin(s.programs, eq(s.programEnrollments.programId, s.programs.id))
      .where(
        and(
          eq(s.programEnrollments.status, "active"),
          sql`DATE_ADD(${s.programEnrollments.enrolledAt}, INTERVAL ${s.programs.durationWeeks} * 7 DAY) BETWEEN ${sixDaysFromNow} AND ${sevenDaysFromNow}`,
        ),
      );

    let renewalWarnings = 0;
    for (const enrollment of renewalEnrollments) {
      try {
        await notificationService.queueNotification({
          userId: enrollment.userId,
          templateKey: "program_renewal_warning",
          scheduledAt: await resolveBatchPushDeliveryAt(
            db,
            ctx,
            enrollment.userId,
          ),
        });
        renewalWarnings++;
      } catch (renewErr: unknown) {
        const rMsg =
          renewErr instanceof Error ? renewErr.message : "Unknown error";
        log.warn(
          { err: rMsg, userId: enrollment.userId },
          "Failed to queue renewal warning notification",
        );
      }
    }

    if (renewalWarnings > 0) {
      log.info({ renewalWarnings }, "Program renewal warnings queued");
    }
  } catch (renewalErr: unknown) {
    const rMsg =
      renewalErr instanceof Error ? renewalErr.message : "Unknown error";
    log.error({ err: rMsg, tenantId }, "Program renewal warning check failed");
  }

  // ── Plan Renewal Warning (per D-02, D-03, D-05) ──
  // Enqueue a "Planes" push at 7d / 3d / expiry-day before the member's
  // covered-until, suppressing anyone who already renewed (D-05).
  // `runPlanRenewalWarnings` se llama DESDE ACÁ, o sea desde el cuerpo
  // por tenant: ya corre una vez por gimnasio activo y por eso NO lleva
  // su propio `forEachActiveTenant`. Agregarle uno anidaría dos barridos
  // y la haría correr N² veces.
  try {
    await runPlanRenewalWarnings(db, notificationService, ctx);
  } catch (planErr: unknown) {
    const pMsg = planErr instanceof Error ? planErr.message : "Unknown error";
    log.error({ err: pMsg, tenantId }, "Plan renewal warning check failed");
  }

  return { transitionsFound, notificationsQueued, ghostReattempts };
}

/**
 * Recálculo batch de segmentos para TODOS los gimnasios activos. Extraída del
 * cuerpo del `cron.schedule` en la fase 169 (antes era intesteable) y expuesta
 * con el idioma `runX(db)` de `expire-lost-leads`.
 */
export async function runBatchSegmentRecalculation(
  db: MySql2Database<typeof schema>,
): Promise<{
  transitionsFound: number;
  notificationsQueued: number;
  ghostReattempts: number;
}> {
  let transitionsFound = 0;
  let notificationsQueued = 0;
  let ghostReattempts = 0;

  await forEachActiveTenant(db, log, "notification-segments", async (ctx) => {
    const r = await runBatchSegmentRecalculationForTenant(db, ctx);
    transitionsFound += r.transitionsFound;
    notificationsQueued += r.notificationsQueued;
    ghostReattempts += r.ghostReattempts;
  });

  return { transitionsFound, notificationsQueued, ghostReattempts };
}

export async function startNotificationJobs(
  db: MySql2Database<typeof schema>,
): Promise<void> {
  // ── 1. Queue Processor + recordatorio de clase — cada 5 minutos ───────
  //
  // Los cuatro callbacks de acá abajo no tienen lógica de negocio: llaman a su
  // función pura y contienen el error. Los schedules 1 y 2 NO loguean un total
  // agregado, igual que antes de la fase 169: sus contadores ya se loguean
  // adentro del cuerpo POR GIMNASIO (con `tenantId`), y repetirlos acá sería la
  // misma línea sin atribución de tenant (mismo criterio que el summary de
  // `wellhub-sync`, deviation 1 del plan 169-02). Los schedules 3 y 4 sí
  // conservan su log agregado por timezone, porque ya lo tenían.
  //
  // Cada 5 min (antes 15): el recordatorio de clase promete "arranca en 30
  // min", y con un despacho cada 15 llegaba hasta 15 min tarde. Encolar y
  // despachar van en el MISMO callback y en ese orden (ver 2b): dos schedules
  // separados podían solaparse y competir por la misma fila pendiente.
  cron.schedule("*/5 * * * *", async () => {
    try {
      const { candidates, queued } = await runClassReminders(db);
      if (queued > 0) {
        log.info({ candidates, queued }, "Class reminders processed");
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log.error({ err: message }, "Class reminder cron failed");
    }
    try {
      await runNotificationQueueTick(db);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Unknown error";
      log.error({ err: message }, "Queue processor cron failed");
    }
  });

  // ── 2. Batch Segment Recalculation — daily at 03:00 Argentina (per D-09) ──
  cron.schedule(
    "0 3 * * *",
    async () => {
      try {
        await runBatchSegmentRecalculation(db);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Unknown error";
        log.error({ err: message }, "Batch segment recalculation cron failed");
      }
    },
    { timezone: "America/Argentina/Buenos_Aires" },
  );

  // ── 2b. Class Reminder — corre dentro del schedule 1 (cada 5 min), antes
  // del despacho de la cola. Cada reserva resuelve su propio horario de envío
  // con la tz de SU sede (adentro de anticipatedBookingsToday), así que no
  // itera timezones: barre los gimnasios activos directamente.

  // ── 3. Morning Energy Reminder — 08:00 in each branch's local time ────
  // ── 4. Weekly Summary — Saturday 15:00 in each branch's local time ────
  //
  // These are user-facing, so one cron fires per distinct branch timezone
  // and targets only the members whose branch uses that tz.
  const tzs = await getDistinctBranchTimezones(db);

  for (const tz of tzs) {
    cron.schedule(
      "0 8 * * *",
      async () => {
        try {
          const { eligible, queued } = await runMorningEnergyForTz(db, tz);
          log.info(
            { tz, eligible, queued },
            "Morning energy reminders processed",
          );
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : "Unknown error";
          log.error(
            { err: message, tz },
            "Morning energy reminder cron failed",
          );
        }
      },
      { timezone: tz },
    );

    cron.schedule(
      "0 15 * * 6",
      async () => {
        try {
          const { total, queued } = await runWeeklySummaryForTz(db, tz);
          log.info(
            { tz, totalMembers: total, queued },
            "Weekly summary notifications processed",
          );
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : "Unknown error";
          log.error({ err: message, tz }, "Weekly summary cron failed");
        }
      },
      { timezone: tz },
    );
  }

  // ── 5. Auto-seed templates on startup ────────────────────────────────
  //
  // T-175-03: `seedTemplates` ahora recibe un `TenantContext` real y siembra
  // POR TENANT (antes insertaba GLOBAL con el DEFAULT 1 — ver el historial de
  // este comentario, dejado deliberadamente en la fase 169 hasta la adopción
  // de `notifications`). Barrido estándar vía `forEachActiveTenant`, igual
  // que los otros 4 schedules de este archivo — con un solo tenant activo el
  // resultado es idéntico al insert global previo.
  const seedService = new NotificationService(db, log);
  forEachActiveTenant(db, log, "seed-templates", async (ctx) => {
    await seedService.seedTemplates(ctx);
  }).catch((err: unknown) => {
    const message = err instanceof Error ? err.message : "Unknown error";
    log.error({ err: message }, "Template seed failed");
  });

  log.info("Notification cron jobs scheduled");
}
