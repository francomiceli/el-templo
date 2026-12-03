/**
 * Avisos programados de encuentros (fase 219, plan 08, D-21) — paso del tick de
 * notificaciones que encola tres avisos: al publicar, recordatorio del día
 * anterior y último llamado.
 *
 * CUÁNDO SE ENVÍA
 * ---------------
 * `queueDueEncuentroPushes` corre dentro de `runNotificationQueueTickForTenant`
 * (`jobs/notification-cron.ts`, cada 5 min, una vez por gimnasio activo, ANTES de
 * `processQueue`). No hay cron propio (CON-04 no cambia).
 *  - Al publicar (D-21.1 / D-27): UN aviso por grupo (no uno por fecha) cuando
 *    `notify_on_publish = 1` y `publish_push_queued_at IS NULL`. Texto de una
 *    fecha o de varias (`publishedGroup`); la ruta lleva a la primera fecha.
 *  - Recordatorio (D-21.2 / DP-27): el día anterior a las 10:00 de la zona del
 *    encuentro, solo a las inscripciones `asiste`, solo en modo "Asisto" (los
 *    reservables los recuerda Reservas). Si el grupo se publicó DESPUÉS de esa
 *    hora la fecha se reclama sin encolar: el aviso de publicación ya la nombró.
 *  - Último llamado (D-21.4 / DP-26): 3 días antes a las 10:00, a los alumnos
 *    activos del país sin inscripción viva en esa fecha, solo en modo "Asisto". No sale
 *    con el cupo lleno, ni si el grupo se publicó menos de 48 h antes de esa
 *    hora, ni en grupos de varias fechas con muchos anotados (`shouldSendLastCall`).
 *
 * IDEMPOTENCIA
 * ------------
 * Cada aviso se reclama con un UPDATE condicional (`... IS NULL`) y solo sigue si
 * `affectedRows = 1`; el reclamo y los INSERT de `pending_notifications` van en
 * UNA transacción. Dos ticks superpuestos se serializan en el lock de la fila y
 * un fallo a mitad de camino hace rollback (se reintenta en el próximo tick). "Ahora" es
 * siempre un `Date` de la app, nunca el reloj de MySQL.
 *
 * AUDIENCIA (DP-24, DP-25, DP-32)
 * -------------------------------
 * Socios `role = 'member'`, `status = 'activo'`, sin `deleted_at`, de CUALQUIER
 * sede del país del encuentro (221 D-21: `encuentros.country` contra el país de
 * la sede de cada socio) y de ningún otro país. Se
 * respeta la categoría de `notification_preferences` (`anuncios` para publicar y
 * último llamado, `entrenamiento` para el recordatorio) y solo se encola a quien
 * tiene device token. Todo pasa por `tenantWhere`/`tenantValues` con el `ctx` del
 * barrido `forEachActiveTenant`.
 *
 * Destino (Hallazgo 1 / DP-33): `mi_templo` más `route = /encuentros/<id>`.
 *
 * TEXTOS PROPIOS (mig 0374)
 * -------------------------
 * El grupo puede traer título y/o cuerpo propios para cada aviso (columnas
 * `*_push_title` / `*_push_body` de `encuentro_grupos`). Si hay uno se usa ese;
 * si es NULL se usa el automático de `ENCUENTRO_NOTICE_COPY`. Título y cuerpo se
 * resuelven por separado. Un texto propio sale igual para todos, sin datos que
 * cambien (el automático del último llamado cambia con los anotados). El destino
 * no cambia. Último llamado y recordatorio ya traen el grupo en
 * `loadCandidates` (mismo JOIN), así que no hay consultas de más.
 */
import { and, between, eq, inArray, isNull } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import type {
  EncuentroGrupoRow,
  EncuentroRow,
} from "../../db/schema/encuentros";
import { ENCUENTRO_NOTICE_COPY } from "../notifications/types";
import {
  DEFAULT_TENANT_TIMEZONE,
  addDays,
  todayInTz,
} from "../shared/date-utils";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { ENCUENTRO_DESTINATION, encuentroRoute } from "./notices";
import {
  activeDatesByGroup,
  activeGroupSize,
  branchInfo,
  liveCountsByEncuentro,
  type BranchInfo,
  type DbOrTx,
} from "./queries";
import {
  LAST_CALL_MIN_LEAD_HOURS,
  displayTime,
  hasStarted,
  lastCallSendAt,
  longDateEs,
  placeLabel,
  reminderSendAt,
  shouldSendLastCall,
  startInstant,
  weekdayDayEs,
} from "./rules";

type DbInstance = MySql2Database<typeof schema>;

/** Filas de `pending_notifications` por INSERT. */
export const INSERT_CHUNK_SIZE = 500;

/** Categorías de `notification_preferences` que gobiernan cada aviso (DP-25). */
const CATEGORY_ANNOUNCEMENTS = "anuncios";
const CATEGORY_TRAINING = "entrenamiento";
type PushCategory = typeof CATEGORY_ANNOUNCEMENTS | typeof CATEGORY_TRAINING;

const HOUR_MS = 60 * 60 * 1000;

export interface EncuentroPushTickResult {
  /** Grupos cuyo aviso de publicación se reclamó y salió. */
  published: number;
  /** Fechas cuyo recordatorio se reclamó y salió. */
  reminders: number;
  /** Fechas cuyo último llamado se reclamó y salió. */
  lastCalls: number;
  /** Total de filas encoladas. */
  queued: number;
  /** Avisos reclamados SIN encolar porque la regla los descarta (DP-26, DP-27). */
  skipped: number;
  /** Filas o pasos que fallaron (se reintentan en el próximo tick). */
  failed: number;
}

interface PushFilters {
  optedOut: Set<number>;
  withToken: Set<number>;
}

interface PushCopy {
  title: string;
  body: string;
  route: string;
  inboxKind: string;
  inboxRefId: number;
}

/** Opt-outs de la categoría y dueños de token de TODO el gimnasio (2 consultas). */
async function loadPushFilters(
  db: DbOrTx,
  ctx: TenantContext,
  category: PushCategory,
): Promise<PushFilters> {
  const optOutRows = await db
    .select({ userId: schema.notificationPreferences.userId })
    .from(schema.notificationPreferences)
    .where(
      and(
        tenantWhere(schema.notificationPreferences, ctx),
        eq(schema.notificationPreferences.category, category),
        eq(schema.notificationPreferences.enabled, false),
      ),
    );
  const tokenRows = await db
    .selectDistinct({ userId: schema.deviceTokens.userId })
    .from(schema.deviceTokens)
    .where(tenantWhere(schema.deviceTokens, ctx));
  return {
    optedOut: new Set(optOutRows.map((r) => r.userId)),
    withToken: new Set(tokenRows.map((r) => r.userId)),
  };
}

/**
 * Misma definición de "activo" que Novedades (DP-24), de las sedes del país
 * pedido (221 D-21). Un alumno sin sede no es de ningún país: no entra.
 */
async function activeMembersInCountry(
  db: DbOrTx,
  ctx: TenantContext,
  country: string,
): Promise<number[]> {
  const rows = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .innerJoin(
      schema.branches,
      and(
        tenantWhere(schema.branches, ctx),
        eq(schema.branches.id, schema.users.branchId),
      ),
    )
    .where(
      and(
        tenantWhere(schema.users, ctx),
        eq(schema.users.role, "member"),
        eq(schema.users.status, "activo"),
        isNull(schema.users.deletedAt),
        eq(schema.branches.country, country),
      ),
    );
  return rows.map((r) => r.id);
}

function reachable(userIds: readonly number[], filters: PushFilters): number[] {
  return userIds.filter(
    (id) => !filters.optedOut.has(id) && filters.withToken.has(id),
  );
}

/** INSERT en tandas de {@link INSERT_CHUNK_SIZE}. */
async function insertRows(
  tx: DbOrTx,
  ctx: TenantContext,
  userIds: readonly number[],
  copy: PushCopy,
  now: Date,
): Promise<void> {
  for (let i = 0; i < userIds.length; i += INSERT_CHUNK_SIZE) {
    const chunk = userIds.slice(i, i + INSERT_CHUNK_SIZE);
    await tx.insert(schema.pendingNotifications).values(
      chunk.map((userId) =>
        tenantValues(ctx, {
          userId,
          templateId: null,
          title: copy.title,
          body: copy.body,
          route: copy.route,
          destinationType: ENCUENTRO_DESTINATION.type,
          destinationSection: ENCUENTRO_DESTINATION.section,
          whatsappText: null,
          inboxKind: copy.inboxKind,
          inboxRefId: copy.inboxRefId,
          status: "pending" as const,
          scheduledAt: now,
        }),
      ),
    );
  }
}

/**
 * Aplica los textos propios del grupo sobre el aviso automático (por separado:
 * se puede personalizar solo el título o solo el cuerpo).
 */
function withOwnText(
  notice: { title: string; body: string },
  own: { title: string | null; body: string | null },
): { title: string; body: string } {
  return { title: own.title ?? notice.title, body: own.body ?? notice.body };
}

function branchNameOf(
  info: ReadonlyMap<number, BranchInfo>,
  branchId: number | null,
): string | null {
  return branchId === null ? null : (info.get(branchId)?.name ?? null);
}

function errMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Unknown error";
}

// ── Al publicar ──

async function queuePublishPushes(
  db: DbInstance,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  now: Date,
  result: EncuentroPushTickResult,
): Promise<void> {
  const groups = await db
    .select({
      id: schema.encuentroGrupos.id,
      title: schema.encuentroGrupos.publishPushTitle,
      body: schema.encuentroGrupos.publishPushBody,
    })
    .from(schema.encuentroGrupos)
    .where(
      and(
        tenantWhere(schema.encuentroGrupos, ctx),
        eq(schema.encuentroGrupos.notifyOnPublish, true),
        isNull(schema.encuentroGrupos.publishPushQueuedAt),
      ),
    )
    .orderBy(schema.encuentroGrupos.id);

  for (const { id: groupId, title: ownTitle, body: ownBody } of groups) {
    try {
      const outcome = await db.transaction(async (tx) => {
        const [claim] = await tx
          .update(schema.encuentroGrupos)
          .set({ publishPushQueuedAt: now })
          .where(
            and(
              tenantWhere(schema.encuentroGrupos, ctx),
              eq(schema.encuentroGrupos.id, groupId),
              eq(schema.encuentroGrupos.notifyOnPublish, true),
              isNull(schema.encuentroGrupos.publishPushQueuedAt),
            ),
          );
        if (claim.affectedRows !== 1) return null;

        const rows = await tx
          .select()
          .from(schema.encuentros)
          .where(
            and(
              tenantWhere(schema.encuentros, ctx),
              eq(schema.encuentros.groupId, groupId),
              eq(schema.encuentros.status, "activo"),
            ),
          );
        const dates = rows
          .filter(
            (e) => !hasStarted(now, e.encuentroDate, e.startTime, e.timezone),
          )
          .sort(
            (a, b) =>
              a.encuentroDate.localeCompare(b.encuentroDate) ||
              a.startTime.localeCompare(b.startTime) ||
              a.id - b.id,
          );
        const first = dates[0];
        // Sin fechas por venir no hay nada que avisar: queda reclamado.
        if (!first) return { queued: 0 };

        const info = await branchInfo(tx, ctx, [
          ...(first.branchId === null ? [] : [first.branchId]),
        ]);
        const place = placeLabel({
          branchName: branchNameOf(info, first.branchId),
          placeName: first.placeName,
        });
        const notice = withOwnText(
          dates.length === 1
            ? ENCUENTRO_NOTICE_COPY.published({
                title: first.title,
                dateLong: longDateEs(first.encuentroDate),
                time: displayTime(first.startTime),
                place,
              })
            : ENCUENTRO_NOTICE_COPY.publishedGroup({
                title: first.title,
                count: dates.length,
                firstDateLong: longDateEs(first.encuentroDate),
                place,
              }),
          { title: ownTitle, body: ownBody },
        );

        const members = await activeMembersInCountry(tx, ctx, first.country);
        const filters = await loadPushFilters(tx, ctx, CATEGORY_ANNOUNCEMENTS);
        const recipients = reachable(members, filters);
        await insertRows(
          tx,
          ctx,
          recipients,
          {
            ...notice,
            route: encuentroRoute(first.id),
            inboxKind: "encuentro_publicado",
            inboxRefId: groupId,
          },
          now,
        );
        return { queued: recipients.length };
      });
      if (!outcome) continue;
      result.published += 1;
      result.queued += outcome.queued;
      log.info(
        { tenantId: ctx.tenantId, groupId, queued: outcome.queued },
        "Aviso de encuentro publicado encolado",
      );
    } catch (err: unknown) {
      result.failed += 1;
      log.error(
        { tenantId: ctx.tenantId, groupId, err: errMessage(err) },
        "No se pudo encolar el aviso de publicación de un encuentro (se reintenta en el próximo tick)",
      );
    }
  }
}

// ── Candidatas de recordatorio y último llamado ──

interface Candidate {
  encuentro: EncuentroRow;
  group: EncuentroGrupoRow;
}

/** Fechas activas del modo "Asisto" entre dos días, sin la marca de envío puesta. */
async function loadCandidates(
  db: DbInstance,
  ctx: TenantContext,
  range: { from: string; to: string },
  sentColumn: "reminderQueuedAt" | "lastCallQueuedAt",
): Promise<Candidate[]> {
  const column =
    sentColumn === "reminderQueuedAt"
      ? schema.encuentros.reminderQueuedAt
      : schema.encuentros.lastCallQueuedAt;
  return db
    .select({ encuentro: schema.encuentros, group: schema.encuentroGrupos })
    .from(schema.encuentros)
    .innerJoin(
      schema.encuentroGrupos,
      and(
        tenantWhere(schema.encuentroGrupos, ctx),
        eq(schema.encuentroGrupos.id, schema.encuentros.groupId),
        eq(schema.encuentroGrupos.signupMode, "asisto"),
      ),
    )
    .where(
      and(
        tenantWhere(schema.encuentros, ctx),
        eq(schema.encuentros.status, "activo"),
        isNull(column),
        between(schema.encuentros.encuentroDate, range.from, range.to),
      ),
    )
    .orderBy(schema.encuentros.encuentroDate, schema.encuentros.id);
}

// ── Recordatorio ──

async function queueReminderPushes(
  db: DbInstance,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  now: Date,
  result: EncuentroPushTickResult,
): Promise<void> {
  const today = todayInTz(DEFAULT_TENANT_TIMEZONE, now);
  const candidates = await loadCandidates(
    db,
    ctx,
    { from: addDays(today, -1), to: addDays(today, 2) },
    "reminderQueuedAt",
  );

  for (const { encuentro: e, group } of candidates) {
    const sendAt = reminderSendAt(e.encuentroDate, e.timezone);
    const startAt = startInstant(e.encuentroDate, e.startTime, e.timezone);
    if (!(now >= sendAt && now < startAt)) continue;

    try {
      const outcome = await db.transaction(async (tx) => {
        const [claim] = await tx
          .update(schema.encuentros)
          .set({ reminderQueuedAt: now })
          .where(
            and(
              tenantWhere(schema.encuentros, ctx),
              eq(schema.encuentros.id, e.id),
              eq(schema.encuentros.status, "activo"),
              isNull(schema.encuentros.reminderQueuedAt),
            ),
          );
        if (claim.affectedRows !== 1) return null;

        // DP-27: publicado después de la hora del recordatorio, ya lo sabe.
        if (group.createdAt > sendAt) return { skipped: true, queued: 0 };

        const goingRows = await tx
          .select({ userId: schema.encuentroInscripciones.userId })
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
              eq(schema.encuentroInscripciones.encuentroId, e.id),
              eq(schema.encuentroInscripciones.status, "asiste"),
              isNull(schema.users.deletedAt),
            ),
          );
        const filters = await loadPushFilters(tx, ctx, CATEGORY_TRAINING);
        const recipients = reachable(
          goingRows.map((r) => r.userId),
          filters,
        );
        if (recipients.length === 0) return { skipped: false, queued: 0 };

        const info = await branchInfo(
          tx,
          ctx,
          e.branchId === null ? [] : [e.branchId],
        );
        const notice = withOwnText(
          ENCUENTRO_NOTICE_COPY.reminder({
            title: e.title,
            time: displayTime(e.startTime),
            place: placeLabel({
              branchName: branchNameOf(info, e.branchId),
              placeName: e.placeName,
            }),
            arrival: e.arrivalTime ? displayTime(e.arrivalTime) : null,
          }),
          { title: group.reminderPushTitle, body: group.reminderPushBody },
        );
        await insertRows(
          tx,
          ctx,
          recipients,
          {
            ...notice,
            route: encuentroRoute(e.id),
            inboxKind: "encuentro_recordatorio",
            inboxRefId: e.id,
          },
          now,
        );
        return { skipped: false, queued: recipients.length };
      });
      if (!outcome) continue;
      if (outcome.skipped) {
        result.skipped += 1;
      } else {
        result.reminders += 1;
        result.queued += outcome.queued;
        log.info(
          { tenantId: ctx.tenantId, encuentroId: e.id, queued: outcome.queued },
          "Recordatorio de encuentro encolado",
        );
      }
    } catch (err: unknown) {
      result.failed += 1;
      log.error(
        { tenantId: ctx.tenantId, encuentroId: e.id, err: errMessage(err) },
        "No se pudo encolar el recordatorio de un encuentro (se reintenta en el próximo tick)",
      );
    }
  }
}

// ── Último llamado ──

async function queueLastCallPushes(
  db: DbInstance,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  now: Date,
  result: EncuentroPushTickResult,
): Promise<void> {
  const today = todayInTz(DEFAULT_TENANT_TIMEZONE, now);
  const candidates = await loadCandidates(
    db,
    ctx,
    { from: addDays(today, -1), to: addDays(today, 4) },
    "lastCallQueuedAt",
  );

  const due = candidates.filter(({ encuentro: e }) => {
    const sendAt = lastCallSendAt(e.encuentroDate, e.timezone);
    const startAt = startInstant(e.encuentroDate, e.startTime, e.timezone);
    return now >= sendAt && now < startAt;
  });
  if (due.length === 0) return;

  // Una consulta por tema para todas las fechas vencidas (sin N+1).
  const groupIds = [...new Set(due.map((c) => c.group.id))];
  const datesByGroup = await activeDatesByGroup(db, ctx, groupIds);
  const counts = await liveCountsByEncuentro(
    db,
    ctx,
    due.map((c) => c.encuentro.id),
  );

  for (const { encuentro: e, group } of due) {
    const sendAt = lastCallSendAt(e.encuentroDate, e.timezone);
    const going = counts.get(e.id)?.going ?? 0;
    try {
      const outcome = await db.transaction(async (tx) => {
        const [claim] = await tx
          .update(schema.encuentros)
          .set({ lastCallQueuedAt: now })
          .where(
            and(
              tenantWhere(schema.encuentros, ctx),
              eq(schema.encuentros.id, e.id),
              eq(schema.encuentros.status, "activo"),
              isNull(schema.encuentros.lastCallQueuedAt),
            ),
          );
        if (claim.affectedRows !== 1) return null;

        // DP-26: publicado menos de 48 h antes de la hora del llamado, o sin
        // sentido (cupo lleno, o muchos anotados en un grupo de varias fechas).
        const publishedTooLate =
          group.createdAt.getTime() >
          sendAt.getTime() - LAST_CALL_MIN_LEAD_HOURS * HOUR_MS;
        const worthIt = shouldSendLastCall({
          groupSize: activeGroupSize(datesByGroup.get(group.id)),
          capacity: e.capacity,
          going,
        });
        if (publishedTooLate || !worthIt) return { skipped: true, queued: 0 };

        const members = await activeMembersInCountry(tx, ctx, e.country);
        const liveRows = await tx
          .select({ userId: schema.encuentroInscripciones.userId })
          .from(schema.encuentroInscripciones)
          .where(
            and(
              tenantWhere(schema.encuentroInscripciones, ctx),
              eq(schema.encuentroInscripciones.encuentroId, e.id),
              inArray(schema.encuentroInscripciones.status, [
                "asiste",
                "espera",
              ]),
            ),
          );
        const live = new Set(liveRows.map((r) => r.userId));
        const filters = await loadPushFilters(tx, ctx, CATEGORY_ANNOUNCEMENTS);
        const recipients = reachable(
          members.filter((id) => !live.has(id)),
          filters,
        );
        if (recipients.length === 0) return { skipped: false, queued: 0 };

        const notice = withOwnText(
          ENCUENTRO_NOTICE_COPY.lastCall({
            title: e.title,
            weekdayDay: weekdayDayEs(e.encuentroDate),
            going,
          }),
          { title: group.lastCallPushTitle, body: group.lastCallPushBody },
        );
        await insertRows(
          tx,
          ctx,
          recipients,
          {
            ...notice,
            route: encuentroRoute(e.id),
            inboxKind: "encuentro_ultimo_llamado",
            inboxRefId: e.id,
          },
          now,
        );
        return { skipped: false, queued: recipients.length };
      });
      if (!outcome) continue;
      if (outcome.skipped) {
        result.skipped += 1;
      } else {
        result.lastCalls += 1;
        result.queued += outcome.queued;
        log.info(
          { tenantId: ctx.tenantId, encuentroId: e.id, queued: outcome.queued },
          "Último llamado de encuentro encolado",
        );
      }
    } catch (err: unknown) {
      result.failed += 1;
      log.error(
        { tenantId: ctx.tenantId, encuentroId: e.id, err: errMessage(err) },
        "No se pudo encolar el último llamado de un encuentro (se reintenta en el próximo tick)",
      );
    }
  }
}

/**
 * Un paso del tick para UN gimnasio: publicación, recordatorio y último llamado,
 * en ese orden. Un fallo en una fila o en un paso se loguea y NO frena a los
 * demás (la transacción de esa fila hizo rollback: se reintenta en el próximo tick).
 */
export async function queueDueEncuentroPushes(
  db: DbInstance,
  ctx: TenantContext,
  log: FastifyBaseLogger,
  now: Date = new Date(),
): Promise<EncuentroPushTickResult> {
  const result: EncuentroPushTickResult = {
    published: 0,
    reminders: 0,
    lastCalls: 0,
    queued: 0,
    skipped: 0,
    failed: 0,
  };
  const steps: Array<[string, typeof queuePublishPushes]> = [
    ["publicación", queuePublishPushes],
    ["recordatorio", queueReminderPushes],
    ["último llamado", queueLastCallPushes],
  ];
  for (const [name, step] of steps) {
    try {
      await step(db, ctx, log, now, result);
    } catch (err: unknown) {
      result.failed += 1;
      log.error(
        { tenantId: ctx.tenantId, step: name, err: errMessage(err) },
        "Falló un paso de los avisos de encuentros",
      );
    }
  }
  return result;
}
