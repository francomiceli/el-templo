/**
 * Ausentes del tab Inactivos de Reportes (pedido de Franco, 2026-12-14).
 *
 * Quién es "ausente":
 *   - tiene una membresía PRESENCIAL `active` que rige hoy (empezó y no venció),
 *     que no es de prueba (`is_trial`). Pausadas, online, especial y paquetes
 *     quedan afuera;
 *   - y falta hace entre `minDays` y `maxDays` días (default 14 a 30). Antes
 *     del mínimo es muy probable que vuelva solo (en prod, la mitad de los que
 *     faltan una semana vuelven a la siguiente). Pasado el tope ya no se lo
 *     pide contactar: sigue apareciendo solo si la pantalla sube el tope. A
 *     quien tiene solo planes de 1 clase por semana se le da el doble de días
 *     en las dos puntas (14 a 30 → 28 a 60).
 *
 * Alumnos NUEVOS (aviso temprano, pedido de Franco 2026-12-16): quien está en
 * su primer mes aparece desde los 7 días sin venir (14 con 1 clase por semana),
 * no desde los 14. En prod (altas nuevas may-oct 2026) lo que separa al que
 * renueva del que no es venir todas las semanas del primer mes: con 0-2
 * semanas con clase renueva 20-33 %, con las 5 renueva 98 %. A los 14 días ya
 * se le fue la mitad del mes. "Primer mes" = su PRIMERA membresía real (fila
 * de cobertura del motor de bajas: sin pruebas, pase especial, Clase única ni
 * cargas anuladas) empezó hace `NEW_MEMBER_PERIOD_DAYS` días o menos. Quien
 * vuelve después de haber tenido una membresía no es nuevo. El mínimo y el
 * tope que pide la pantalla NO aplican a los nuevos (el admin los muestra en
 * una lista aparte, arriba, con su propia regla fija); como su ausencia
 * arranca dentro del primer mes, nunca pasan de ~30 días. La respuesta trae
 * las dos listas juntas (`firstMonthDay` distingue), nuevos primero, y los
 * dos entran en la pelotita.
 *
 * Desde cuándo falta (`absentSince`): el día de su última asistencia en
 * cualquier sede del gimnasio (QR, manual o Wellhub: todas son visitas
 * reales), o el inicio de su membresía vigente más vieja si nunca vino.
 *
 * Seguimiento: `absence_followups` (mig 0390) guarda el contador 0-4 por
 * EPISODIO (socio + `absentSince`). Cuando el socio vuelve, su `absentSince`
 * cambia y el contador viejo deja de aplicar solo.
 *
 * Toda la lectura sale de `absentEpisodesSql` para que la lista, la pelotita
 * y la escritura usen exactamente la misma definición.
 */
import { and, eq, sql, type SQL } from "drizzle-orm";
import type { MySql2Database } from "drizzle-orm/mysql2";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../shared/errors";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { auditLog } from "../shared/audit-log";
import type { TxHandle } from "../finance/balance-service";
import type { CountryCode } from "../shared/country-scope";
import { coverageRowSql } from "../analytics/expiry-cohort";
import { fetchLastNotes } from "../renewals/last-notes";
import { MemberService } from "../members/service";
import type { MemberNote } from "../members/types";
import type { InactiveReportRow } from "./types";

type DbInstance = MySql2Database<typeof schema>;

/** Días sin venir a partir de los cuales alguien es "ausente" (tab y pelotita). */
export const DEFAULT_ABSENCE_DAYS = 14;

/** Días sin venir pasados los cuales ya no se lo pide contactar (tab y pelotita). */
export const DEFAULT_ABSENCE_MAX_DAYS = 30;

/** Días sin venir a partir de los cuales aparece un alumno en su primer mes. */
export const NEW_MEMBER_ABSENCE_DAYS = 7;

/** Días desde el inicio de su primera membresía en los que alguien es "nuevo". */
export const NEW_MEMBER_PERIOD_DAYS = 30;

/** Ventana de días sin venir, las dos puntas incluidas. */
export interface AbsenceWindow {
  minDays: number;
  maxDays: number;
}

/**
 * Ventana pedida por la pantalla, con los defaults de la pelotita para lo que
 * no venga. Un tope menor que el mínimo es un pedido inválido (400): devolver
 * una lista vacía escondería el error de carga.
 */
export function resolveAbsenceWindow(
  minDays: number = DEFAULT_ABSENCE_DAYS,
  maxDays: number = DEFAULT_ABSENCE_MAX_DAYS,
): AbsenceWindow {
  if (maxDays < minDays) {
    throw new BadRequestError(
      "El tope de días sin venir no puede ser menor que el mínimo",
    );
  }
  return { minDays, maxDays };
}

/** Tope del contador de mensajes (mismo que Renovaciones e Invitaciones). */
export const MAX_ABSENCE_MESSAGES = 4;

/**
 * Recorte por sede/país. `branchIds` (alcance forzado de `admin_sede`) y
 * `branchId` (filtro de la pantalla) se combinan: la sede tiene que cumplir
 * los dos. Un `branchIds` vacío no ve a nadie (falla cerrado).
 */
export interface AbsenceScope {
  branchId?: number;
  branchIds?: readonly number[];
  country?: CountryCode;
}

interface EpisodeQueryOptions {
  scope: AbsenceScope;
  /** `undefined` = sin ventana (la escritura busca el episodio de un socio puntual). */
  window?: AbsenceWindow;
  userId?: number;
}

/** Fila cruda que devuelve `absentEpisodesSql`. */
interface EpisodeRow {
  userId: number;
  memberName: string;
  planName: string;
  phone: string | null;
  lastCheckIn: Date | string | null;
  absentSince: string;
  daysAbsent: number;
  onePerWeek: number;
  /** Día de su primer mes (0 = arrancó hoy), o null si no es nuevo. */
  firstMonthDay: number | null;
  messageCount: number;
  lastMessageAt: Date | string | null;
  /** Fase 228 (T-14): `member_profiles.pain_point`, null si no hay perfil o no contestó. */
  painPoint: string | null;
}

function scopeConditions(scope: AbsenceScope): SQL {
  const parts: SQL[] = [];
  if (scope.branchIds !== undefined) {
    parts.push(
      scope.branchIds.length === 0
        ? sql`AND 1 = 0`
        : sql`AND s.branch_id IN (${sql.join(
            scope.branchIds.map((id) => sql`${id}`),
            sql`, `,
          )})`,
    );
  }
  if (scope.branchId !== undefined) {
    parts.push(sql`AND s.branch_id = ${scope.branchId}`);
  }
  if (scope.country !== undefined) {
    parts.push(sql`AND b.country = ${scope.country}`);
  }
  return sql.join(parts, sql` `);
}

/**
 * Una fila por socio con membresía presencial vigente, con su episodio de
 * ausencia y el seguimiento de ESE episodio. Ordenado de quien más falta a
 * quien menos.
 */
function absentEpisodesSql(ctx: TenantContext, opts: EpisodeQueryOptions): SQL {
  const userCondition =
    opts.userId !== undefined ? sql`AND s.user_id = ${opts.userId}` : sql``;
  // 1 clase por semana = TODAS sus membresías vigentes son de 1 por semana
  // (un plan sin tope semanal cuenta como "más de 1"): el doble de días. Los
  // nuevos usan su regla fija (desde 7) y no la ventana pedida.
  const perWeek = sql`(CASE WHEN e.onePerWeek = 1 THEN 2 ELSE 1 END)`;
  const windowCondition =
    opts.window !== undefined
      ? sql`WHERE (e.firstMonthDay IS NOT NULL
            AND e.daysAbsent >= ${NEW_MEMBER_ABSENCE_DAYS} * ${perWeek})
          OR (e.firstMonthDay IS NULL
            AND e.daysAbsent >= ${opts.window.minDays} * ${perWeek}
            AND e.daysAbsent <= ${opts.window.maxDays} * ${perWeek})`
      : sql``;

  return sql`
    SELECT
      e.userId, e.memberName, e.planName, e.phone, e.lastCheckIn,
      DATE_FORMAT(e.absentSince, '%Y-%m-%d') AS absentSince,
      e.daysAbsent, e.onePerWeek, e.firstMonthDay,
      COALESCE(af.message_count, 0) AS messageCount,
      af.last_message_at AS lastMessageAt,
      mp.pain_point AS painPoint
    FROM (
      SELECT
        m.userId,
        CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) AS memberName,
        m.planName,
        u.phone,
        m.lastCheckIn,
        COALESCE(DATE(m.lastCheckIn), m.startDate) AS absentSince,
        DATEDIFF(CURDATE(), COALESCE(DATE(m.lastCheckIn), m.startDate)) AS daysAbsent,
        m.onePerWeek,
        CASE WHEN DATEDIFF(CURDATE(), m.firstStart) <= ${NEW_MEMBER_PERIOD_DAYS}
          THEN DATEDIFF(CURDATE(), m.firstStart) END AS firstMonthDay
      FROM (
        SELECT
          s.user_id AS userId,
          MIN(sp.name) AS planName,
          MIN(s.start_date) AS startDate,
          MAX(COALESCE(sp.classes_per_week, 99)) = 1 AS onePerWeek,
          (
            SELECT MAX(a.checked_in_at)
            FROM attendance a
            WHERE a.member_id = s.user_id AND a.tenant_id = ${ctx.tenantId}
          ) AS lastCheckIn,
          (
            SELECT MIN(s_first.start_date)
            FROM subscriptions s_first
            WHERE s_first.user_id = s.user_id
              AND s_first.tenant_id = ${ctx.tenantId}
              AND ${coverageRowSql(ctx, "s_first")}
          ) AS firstStart
        FROM subscriptions s
        INNER JOIN subscription_plans sp
          ON sp.id = s.plan_id AND sp.tenant_id = ${ctx.tenantId}
        INNER JOIN branches b
          ON b.id = s.branch_id AND b.tenant_id = ${ctx.tenantId}
        WHERE s.tenant_id = ${ctx.tenantId}
          AND s.subscription_status = 'active'
          AND s.start_date <= CURDATE()
          AND (s.end_date IS NULL OR s.end_date >= CURDATE())
          AND sp.plan_category = 'presencial'
          AND sp.is_trial = 0
          ${scopeConditions(opts.scope)}
          ${userCondition}
        GROUP BY s.user_id
      ) m
      INNER JOIN users u ON u.id = m.userId AND u.tenant_id = ${ctx.tenantId}
    ) e
    LEFT JOIN absence_followups af
      ON af.tenant_id = ${ctx.tenantId}
      AND af.user_id = e.userId
      AND af.absent_since = e.absentSince
    LEFT JOIN member_profiles mp
      ON mp.tenant_id = ${ctx.tenantId}
      AND mp.user_id = e.userId
    ${windowCondition}
    ORDER BY (e.firstMonthDay IS NOT NULL) DESC, e.daysAbsent DESC, e.userId ASC
  `;
}

async function fetchEpisodes(
  db: DbInstance,
  ctx: TenantContext,
  opts: EpisodeQueryOptions,
): Promise<EpisodeRow[]> {
  const result = await db.execute(absentEpisodesSql(ctx, opts));
  const rows = (result as unknown as [Array<Record<string, unknown>>])[0];
  return (rows ?? []).map((r) => ({
    userId: Number(r.userId),
    memberName: String(r.memberName ?? ""),
    planName: String(r.planName ?? ""),
    phone: r.phone ? String(r.phone) : null,
    lastCheckIn: (r.lastCheckIn as Date | string | null) ?? null,
    absentSince: String(r.absentSince),
    daysAbsent: Number(r.daysAbsent),
    onePerWeek: Number(r.onePerWeek),
    firstMonthDay:
      r.firstMonthDay === null || r.firstMonthDay === undefined
        ? null
        : Number(r.firstMonthDay),
    messageCount: Number(r.messageCount),
    lastMessageAt: (r.lastMessageAt as Date | string | null) ?? null,
    painPoint: r.painPoint ? String(r.painPoint) : null,
  }));
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

/** Lista del tab Inactivos (y su Excel). */
export async function listAbsentMembers(
  db: DbInstance,
  ctx: TenantContext,
  scope: AbsenceScope,
  window: AbsenceWindow = resolveAbsenceWindow(),
): Promise<InactiveReportRow[]> {
  const rows = await fetchEpisodes(db, ctx, { scope, window });
  // Observación = última nota de la ficha (la misma que muestran Renovaciones
  // e Invitaciones): lo que respondió el alumno queda en un solo lugar.
  const lastNotes = await fetchLastNotes(
    db,
    ctx,
    rows.map((r) => r.userId),
  );
  return rows.map((r) => ({
    userId: r.userId,
    memberName: r.memberName.trim(),
    planName: r.planName,
    lastCheckIn: toIso(r.lastCheckIn),
    daysSinceCheckIn: r.daysAbsent,
    phone: r.phone,
    absentSince: r.absentSince,
    onePerWeek: r.onePerWeek === 1,
    firstMonthDay: r.firstMonthDay,
    messageCount: r.messageCount,
    lastMessageAt: toIso(r.lastMessageAt),
    painPoint: r.painPoint,
    lastNote: lastNotes.get(r.userId) ?? null,
  }));
}

/**
 * Pelotita: ausentes dentro de la ventana por defecto (14 a 30 días; los
 * nuevos desde 7) a los que
 * todavía no se les mandó ningún mensaje en este episodio. No sigue los
 * números que alguien pruebe en la pantalla: es la misma para todos.
 */
export async function countUncontactedAbsent(
  db: DbInstance,
  ctx: TenantContext,
  scope: AbsenceScope,
): Promise<{ uncontacted: number }> {
  const rows = await fetchEpisodes(db, ctx, {
    scope,
    window: resolveAbsenceWindow(),
  });
  return { uncontacted: rows.filter((r) => r.messageCount === 0).length };
}

/**
 * Guarda una observación del seguimiento (lo que respondió el alumno) como
 * nota de su ficha (`member_notes`), igual que Renovaciones e Invitaciones.
 * Solo para socios ausentes-posibles dentro del alcance del actor: con
 * membresía presencial vigente en sus sedes/país. Fuera de eso, 404 (nunca 403).
 * No mira la ventana de días: la nota no depende del episodio.
 */
export async function addAbsenceNote(
  db: DbInstance,
  log: FastifyBaseLogger,
  ctx: TenantContext,
  params: {
    userId: number;
    content: string;
    actorId: number;
    scope: AbsenceScope;
  },
): Promise<MemberNote> {
  const [episode] = await fetchEpisodes(db, ctx, {
    scope: params.scope,
    userId: params.userId,
  });
  if (!episode) {
    throw new NotFoundError("Socio no encontrado");
  }
  return new MemberService(db, log).createNote(ctx, params.actorId, {
    userId: params.userId,
    content: params.content,
  });
}

export interface AbsenceFollowupView {
  userId: number;
  absentSince: string;
  messageCount: number;
  lastMessageAt: string | null;
}

/**
 * Guarda el contador de mensajes del episodio ACTUAL del socio.
 *
 * `absentSince` es el episodio que tenía la pantalla: si el socio volvió a
 * venir desde entonces (su episodio cambió), devuelve 409 en vez de anotar
 * mensajes sobre una ausencia que ya terminó. Un socio fuera del alcance del
 * actor, o sin membresía presencial vigente, da 404 (nunca 403).
 */
export async function updateAbsenceFollowup(
  db: DbInstance,
  ctx: TenantContext,
  params: {
    userId: number;
    absentSince: string;
    messageCount: number;
    actorId: number;
    scope: AbsenceScope;
  },
): Promise<AbsenceFollowupView> {
  const { userId, absentSince, messageCount, actorId } = params;

  const [episode] = await fetchEpisodes(db, ctx, {
    scope: params.scope,
    userId,
  });
  if (!episode) {
    throw new NotFoundError("Socio no encontrado");
  }
  if (episode.absentSince !== absentSince) {
    throw new ConflictError(
      "El socio volvió a venir: actualizá la lista antes de anotar mensajes",
    );
  }

  return db.transaction(async (tx: TxHandle) => {
    const [before] = await tx
      .select()
      .from(schema.absenceFollowups)
      .where(
        and(
          tenantWhere(schema.absenceFollowups, ctx),
          eq(schema.absenceFollowups.userId, userId),
          eq(schema.absenceFollowups.absentSince, absentSince),
        ),
      )
      .limit(1);
    const messageChanged = messageCount !== (before?.messageCount ?? 0);
    const lastMessageAt = messageChanged
      ? new Date()
      : (before?.lastMessageAt ?? null);

    await tx
      .insert(schema.absenceFollowups)
      .values(
        tenantValues(ctx, {
          userId,
          absentSince,
          messageCount,
          lastMessageAt,
          updatedBy: actorId,
        }),
      )
      .onDuplicateKeyUpdate({
        set: {
          messageCount,
          ...(messageChanged ? { lastMessageAt } : {}),
          updatedBy: actorId,
        },
      });

    const [after] = await tx
      .select()
      .from(schema.absenceFollowups)
      .where(
        and(
          tenantWhere(schema.absenceFollowups, ctx),
          eq(schema.absenceFollowups.userId, userId),
          eq(schema.absenceFollowups.absentSince, absentSince),
        ),
      )
      .limit(1);
    if (!after) {
      throw new Error("No se pudo leer el seguimiento recién guardado");
    }

    await auditLog.write(ctx, tx, {
      actorId,
      action: "absence_followup_updated",
      targetKind: "absence_followup",
      targetId: after.id,
      payload: { before: before ?? null, after },
    });

    return {
      userId,
      absentSince,
      messageCount: after.messageCount,
      lastMessageAt: toIso(after.lastMessageAt),
    };
  });
}
