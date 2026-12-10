/**
 * Member Service
 *
 * Business logic for member CRUD, profile management,
 * DNI uniqueness checks, and internal notes.
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import {
  eq,
  and,
  or,
  like,
  sql,
  desc,
  ne,
  isNull,
  gte,
  inArray,
  SQL,
} from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import argon2 from "argon2";
import * as schema from "../../db/schema";
import type { TxHandle } from "../finance/balance-service";
import { revokeAllRefreshTokensFor } from "../auth/refresh-token-service";

/** Temporary password assigned by admin-driven member creation and password reset. */
export const MEMBER_TEMP_PASSWORD = "eltemplo2026";
import { referralCodeSearchTerm } from "./referral-code-search";
import {
  buildMemberNameSearchCondition,
  normalizePhone,
  sanitizePhoneForStorage,
} from "../shared";
import type { TrainingLevel } from "../shared/training-constants";
import type {
  MemberListParams,
  MemberListItem,
  MemberSearchParams,
  MemberSearchItem,
  MemberProfile,
  MemberExportRow,
  SepaExportRow,
  CreateMemberInput,
  CreateMemberServiceInput,
  CreateTrialMemberServiceInput,
  CreateMinimalMemberServiceInput,
  ConvertFreemiumToTrialServiceInput,
  UpdateLeadInput,
  LeadSnapshot,
  UpdateMemberInput,
  MemberNote,
  CreateNoteInput,
  UpdateNoteInput,
  DniCheckResult,
  TotalDebtRow,
  UserStatus,
} from "./types";
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from "../shared/errors";
import { isDuplicateKeyError } from "../shared/sql-errors";
import { TEMP_PASSWORD_RESETTABLE_ROLES } from "../shared/permissions";
import { ReferralService } from "../referrals/service";
import { referralCopyVariant } from "../referrals/ab-variant";
import { isValidIban, normalizeIban } from "../shared/iban";
import {
  activeMemberExists,
  activeSubOfKindExists,
} from "../shared/active-member";
import { memberCoveredUntilSql } from "../shared/covered-until";
import { membershipInEffectSql } from "../shared/membership";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { assertBranchDelGimnasio } from "../shared/branch-consistency";
import {
  notWellhubBookingSql,
  isWellhubBookingRawSql,
  isWellhubAttendanceRawSql,
} from "../shared/wellhub-sources";
import { alias } from "drizzle-orm/mysql-core";
import { todayInTz } from "../shared/date-utils";
import { assertPlausibleDateOfBirth } from "./date-of-birth";
import type { MemberSegment } from "../segmentation/types";

/**
 * 2026-09-26 (feat/admin-sede-visitantes) — gate del picker cross-sede
 * (`GET /admin/members/search?includeOtherBranches=true`). Sin este mínimo,
 * un admin_sede podría autocompletar/hojear cualquier nombre común de
 * CUALQUIER sede del país (el mismo riesgo de "Martin"/"Garcia" que
 * `buildMemberNameSearchCondition` documenta para el cross-tenant, acá
 * cross-sede). Exportada para que la ruta la use ANTES de pegarle al service
 * (400 explícito) y para que el test la ejercite sin loguear un socio real.
 *
 * Regla: DNI completo (≥6 dígitos — el AR más corto son 7, el ES-DNI/NIE 8;
 * 6 es el piso conservador) O ≥3 caracteres no numéricos de nombre/apellido.
 */
export function meetsVisitorSearchThreshold(search: string): boolean {
  const trimmed = search.trim();
  if (trimmed.length === 0) return false;
  const digitsOnly = /^\d+$/.test(trimmed);
  if (digitsOnly) return trimmed.length >= 6;
  return trimmed.length >= 3;
}

/**
 * Enmascara un DNI a sus últimos 3 dígitos ("···123") para la proyección
 * mínima de un resultado de OTRA sede (feat/admin-sede-visitantes). DNIs de
 * 3 caracteres o menos no tienen nada que enmascarar — se devuelven tal cual.
 */
function maskDniLast3(dni: string | null): string | null {
  if (!dni) return dni;
  if (dni.length <= 3) return dni;
  return `···${dni.slice(-3)}`;
}

/**
 * Estado EFECTIVO de un socio, calculado en vivo desde `subscriptions` (no de
 * la columna `users.status`, que es un cache que puede quedar viejo): es lo que
 * muestran y filtran el listado de alumnos (`listMembers`) y el typeahead del
 * panel de turno (`searchMembers`). Espeja el CASE de `recomputeUserStatus`.
 *
 * Fase 194 D-03: la vigencia sale de `membershipInEffectSql` — una sub de plan
 * `is_trial` (prueba de Yoga, invitación) NO vuelve "activo" a nadie.
 * 'freemium'/'prueba' no se derivan de subs, así que pasan tal cual.
 * Fase 173-19: `s.tenant_id` inline.
 */
function effectiveMemberStatusSql(ctx: TenantContext) {
  return sql<UserStatus>`(
    CASE
      WHEN EXISTS (
        SELECT 1 FROM subscriptions s
        WHERE s.user_id = users.id
          AND s.tenant_id = ${ctx.tenantId}
          AND ${membershipInEffectSql("s")}
      ) THEN 'activo'
      WHEN users.status IN ('activo','inactivo') THEN 'inactivo'
      ELSE users.status
    END
  )`;
}

/**
 * Fase 204 D-03: la etiqueta "Wellhub" sale de `gympass_id`, es permanente y se
 * ve SIEMPRE que la persona NO sea socio activo (visitante `wellhub`,
 * ex-alumno `inactivo`, lead, etc.). Un socio activo se ve solo "Activo".
 * Usa el estado EFECTIVO (calculado en vivo), no la columna cacheada.
 *
 * El MISMO fragmento filtra y marca (lo que filtra es lo que se marca): lo usan
 * el filtro `wellhubOnly` y la proyección `showWellhubLabel` del listado, el
 * buscador, la ficha y el export.
 */
export function wellhubLabelVisibleSql(ctx: TenantContext) {
  return sql<number>`(users.gympass_id IS NOT NULL AND ${effectiveMemberStatusSql(ctx)} <> 'activo')`;
}

/**
 * Fase 204 D-07 (b): el socio tiene una reserva o una visita Wellhub en los
 * últimos 30 días. Subqueries con FROM propio: el gimnasio va INLINE y la
 * referencia externa como literal `users.id` (FA-01). Las funciones `*RawSql`
 * de `shared/wellhub-sources` son la única definición de "es Wellhub".
 */
export function recentWellhubActivitySql(ctx: TenantContext) {
  return sql<number>`(
    EXISTS (
      SELECT 1 FROM bookings b
      WHERE b.tenant_id = ${ctx.tenantId}
        AND b.member_id = users.id
        AND ${isWellhubBookingRawSql("b")}
        AND b.booking_date >= (CURDATE() - INTERVAL 30 DAY)
    )
    OR EXISTS (
      SELECT 1 FROM attendance a
      WHERE a.tenant_id = ${ctx.tenantId}
        AND a.member_id = users.id
        AND ${isWellhubAttendanceRawSql("a")}
        AND a.session_date >= (CURDATE() - INTERVAL 30 DAY)
    )
  )`;
}

/**
 * Fase 204 D-07: toggle "Solo Wellhub" del listado. Muestra (a) a quienes
 * tienen la etiqueta visible (D-03) y (b) a los socios activos con gympass_id
 * que reservaron o visitaron por Wellhub en los últimos 30 días. Se combina con
 * el select Estado y NO está finance-gated (no es un dato financiero).
 */
export function wellhubOnlySql(ctx: TenantContext) {
  return sql<number>`(users.gympass_id IS NOT NULL AND (${wellhubLabelVisibleSql(ctx)} OR (${effectiveMemberStatusSql(ctx)} = 'activo' AND ${recentWellhubActivitySql(ctx)})))`;
}

/**
 * Fase 204 (D-21): el "scrub" de la baja lógica de un alumno, sin validar nada.
 * Lo comparten `MemberService.softDeleteMember` y la unión de fichas Wellhub
 * (`MemberWellhubService.mergeInto`), que lo corre dentro de su transacción.
 * `executor` es el db o la tx del llamador. NO cancela reservas: eso es asunto
 * de quien llama (la unión las mueve, no las cancela).
 */
export async function softDeleteMemberTx(
  executor: MySql2Database<typeof schema> | TxHandle,
  ctx: TenantContext,
  id: number,
): Promise<void> {
  const timestamp = Date.now();
  const scrubbedEmail = `deleted-${id}-${timestamp}@deleted.local`;

  await executor
    .update(schema.users)
    .set({
      deletedAt: new Date(),
      email: scrubbedEmail,
      dni: null,
    })
    .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, id)));

  // La baja corta las sesiones abiertas (el refresh de 30 días seguía vivo).
  await revokeAllRefreshTokensFor(executor, id);
}

export class MemberService {
  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
  ) {}

  // ─── Member CRUD ───────────────────────────────────────────────────────

  /**
   * List members with search, filters, and pagination.
   * Search matches against firstName, lastName, email, and dni.
   *
   * Fase 172 (ADO-01): `ctx` es el PRIMER parámetro y llega desde
   * `assertTenant(request.scope, "members.list")`.
   *
   * Fase 173-19 (ADO-02): el listado queda completamente scopeado. `users` (la
   * tabla ancla) se filtra en `conditions` (primer push, cubre las tres
   * queries — `countPromise`/`rowsPromise`/`totalDebtPromise` — porque las
   * tres arman su `WHERE` con `whereClause = and(...conditions)`, y el
   * agregado de deuda además repite el filtro en su propio `and()`, ya que es
   * una query con `FROM balances` distinta). El `innerJoin(schema.branches)`
   * de las tres lleva su propio `tenantWhere` en el `ON` (INNER, así que
   * cambia poco en la práctica, pero es el idioma que usa todo el resto del
   * módulo). Las subqueries correlacionadas (`subscriptions`/
   * `subscription_plans` del filtro `multiBranch`/`planId` y de
   * `planNameSubquery`; `member_profiles` de `segment`/`avatarType`;
   * `bookings` de `hasUsedTrialSubquery`) llevan el gimnasio INLINE, en el
   * mismo `sql` crudo que nombra la tabla — no hay forma de que un
   * `tenantWhere` de afuera alcance un `FROM` propio. `buildMemberNameSearchCondition`
   * y `memberCoveredUntilSql` (173-05/173-17) ya scopean puertas adentro; este
   * método no les duplica el filtro.
   */
  async listMembers(
    ctx: TenantContext,
    params: MemberListParams,
  ): Promise<{
    members: MemberListItem[];
    total: number;
    totalDebtByCurrency: TotalDebtRow[];
  }> {
    const {
      search,
      branchId,
      multiBranch,
      level,
      planId,
      segment,
      avatarType,
      country,
      debtorOnly,
      includeTotalDebt,
      status,
      origin,
      wellhubOnly,
      page,
      limit,
    } = params;
    const offset = (page - 1) * limit;

    const conditions: ReturnType<typeof eq>[] = [];

    // Fase 173-19 (ADO-02, T-173-19-03): PRIMER elemento del array — `users`
    // es la tabla ancla del listado y hasta acá no tenía NINGÚN filtro propio
    // (solo lo tenían `balances` y, puertas adentro, la búsqueda por nombre).
    // Sin esto, un socio de otro gimnasio aparecía en el listado, en el
    // `total` y en el `totalDebtByCurrency` de CUALQUIER staff.
    conditions.push(tenantWhere(schema.users, ctx));
    // Only show actual members (not coaches/admins)
    conditions.push(eq(schema.users.role, "member"));
    // Hide soft-deleted rows from the admin list.
    conditions.push(isNull(schema.users.deletedAt));

    if (search) {
      const condition = buildMemberNameSearchCondition(ctx, search);
      if (condition) conditions.push(condition);
    }

    if (multiBranch === true) {
      // Filter members whose active subscription is on a multi-branch plan.
      // Fase 173-19: `sub`/`sp` tienen su propio FROM/JOIN — el gimnasio va
      // INLINE, uno por tabla (doc 07 §4(d)).
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM subscriptions sub
          INNER JOIN subscription_plans sp ON sp.id = sub.plan_id AND sp.tenant_id = ${ctx.tenantId}
          WHERE sub.user_id = ${schema.users.id}
            AND sub.tenant_id = ${ctx.tenantId}
            AND sp.multi_branch = 1
            AND (sub.subscription_status = 'active' OR sub.end_date >= CURDATE())
        )`,
      );
    }
    // 2026-09-08: `if` y no `else if`. Con `else if`, un actor de alcance
    // forzado por sede (`enforcedBranchIds` — rol `admin_sede`) pedía
    // `multiBranch=true` y el `branchId` que le inyecta `enforceBranchScope`
    // quedaba sin aplicar: veía los multisucursal de TODO el país. El filtro
    // "Multisucursal" y el de sede son ortogonales y el frontend nunca los manda
    // juntos, así que para el resto de los roles esto no cambia nada.
    if (branchId !== undefined) {
      conditions.push(eq(schema.users.branchId, branchId));
    }

    // Country scope (Phase 98): filter by the member's branch country. The
    // query already innerJoins `branches` below, so the condition is safe.
    // Virtual branches (e.g. ONLINE) are cross-country: self-registered
    // members default to ONLINE (AR) and must stay visible to ES staff until
    // a coach reassigns them to their physical branch.
    if (country !== undefined) {
      const countryOrVirtual = or(
        eq(schema.branches.country, country),
        eq(schema.branches.isVirtual, true),
      );
      if (countryOrVirtual) conditions.push(countryOrVirtual);
    }

    if (level !== undefined) {
      conditions.push(
        eq(
          schema.users.level,
          level as "kairos" | "alfa" | "delta" | "sigma" | "omega" | "spartan",
        ),
      );
    }

    // Plan filter: planId=0 means "no active subscription" (Sin plan),
    // planId>0 means filter by specific plan
    if (planId !== undefined) {
      if (planId === 0) {
        // Members with NO active/paused subscription. Fase 173-19: `s.tenant_id`
        // inline — subquery con FROM propio.
        conditions.push(
          sql`NOT EXISTS (
            SELECT 1 FROM subscriptions s
            WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId} AND s.subscription_status IN ('active','paused')
          )`,
        );
      } else {
        // Members with active/paused subscription on this specific plan
        conditions.push(
          sql`EXISTS (
            SELECT 1 FROM subscriptions s
            WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId} AND s.subscription_status IN ('active','paused') AND s.plan_id = ${planId}
          )`,
        );
      }
    }

    // Segment filter (Phase 136): filter by the Attendance label stored in
    // member_profiles.member_segment. The query param is validated against the
    // 4-band enum in schemas.ts before reaching here. Fase 173-19: `mp.tenant_id`
    // inline — `member_profiles` es tabla propia del módulo (TENANT_STRICT_MODULES.members).
    if (segment !== undefined) {
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM member_profiles mp
          WHERE mp.user_id = users.id AND mp.tenant_id = ${ctx.tenantId} AND mp.member_segment = ${segment}
        )`,
      );
    }

    // Avatar type filter: filter by avatar type from member_profiles
    if (avatarType !== undefined) {
      if (avatarType === "none") {
        // "Sin avatar" filter — members with no avatar
        conditions.push(
          sql`NOT EXISTS (
            SELECT 1 FROM member_profiles mp
            WHERE mp.user_id = users.id AND mp.tenant_id = ${ctx.tenantId} AND mp.avatar_type IS NOT NULL
          )`,
        );
      } else {
        conditions.push(
          sql`EXISTS (
            SELECT 1 FROM member_profiles mp
            WHERE mp.user_id = users.id AND mp.tenant_id = ${ctx.tenantId} AND mp.avatar_type = ${avatarType}
          )`,
        );
      }
    }

    // Phase 105 (TXN-04, D-10): restrict to users with at least one
    // outstanding balance (amount > 0) in the new finance cache. The
    // composite index idx_balances_amount_member(amount, member_id)
    // (Plan 01) backs this lookup. Replaces the previous EXISTS against
    // the dropped `debts` table.
    if (debtorOnly === true) {
      // `b.tenant_id` PRIMERO en el WHERE de la subconsulta, antes de la
      // correlación (convención de `shared/tenant.ts:20`). Sin él, el filtro
      // "sólo deudores" marcaría como deudor a un socio que debe plata en OTRO
      // gimnasio: la subconsulta tiene su propio FROM, así que el WHERE externo
      // no la alcanza.
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM balances b
          WHERE b.tenant_id = ${ctx.tenantId}
            AND b.member_id = users.id
            AND b.amount > 0
        )`,
      );
    }

    // Effective status, computed live from subscriptions rather than read
    // from the (lazily-updated) users.status column. The persisted column is
    // a denormalized cache refreshed by recomputeUserStatus on subscription
    // transitions and by the daily auto-expire cron, but a member whose only
    // sub silently lapsed can carry a stale 'activo' until that runs. Deriving
    // here mirrors recomputeUserStatus's CASE exactly so the list (and its
    // status filter) is always correct, independent of cache freshness.
    // 'freemium'/'prueba' are not derivable from subs, so they pass through.
    // Fase 194 D-03: definición única en `effectiveMemberStatusSql`.
    const effectiveStatusExpr = effectiveMemberStatusSql(ctx);

    // Status filter compares against the computed expression so it stays
    // consistent with what the list displays. 'todos' (or undefined) is a no-op.
    // Fase 204: 'wellhub' (visitante sin plan) pasa tal cual por el CASE.
    if (
      status === "freemium" ||
      status === "prueba" ||
      status === "activo" ||
      status === "inactivo" ||
      status === "wellhub"
    ) {
      conditions.push(sql`${effectiveStatusExpr} = ${status}`);
    }
    // status === "todos" or undefined → no-op

    // Fase 204 D-07: toggle "Solo Wellhub", combinable con el estado.
    if (wellhubOnly === true) {
      conditions.push(wellhubOnlySql(ctx));
    }

    // Fase 194-20 (D-18): origen "Invitación" = tiene una invitación `active`
    // (derivado de `invitations`, la fuente de verdad: sin columna nueva en
    // `users`). Subquery con FROM propio: el gimnasio va INLINE, y la referencia
    // externa como literal `users.id` (trampa Drizzle de columnas sin calificar).
    // Un solo fragmento para el filtro y para la proyección `isInvited` (chip
    // "Invitación" de la fila): lo que filtra es exactamente lo que se marca.
    const hasActiveInvitationExpr = sql<number>`EXISTS (
      SELECT 1 FROM invitations i
      WHERE i.tenant_id = ${ctx.tenantId}
        AND i.invited_user_id = users.id
        AND i.status = 'active'
    )`;
    if (origin === "invitacion") {
      conditions.push(hasActiveInvitationExpr);
    }

    const whereClause = and(...conditions);

    // Subquery: active subscription plan name (most recent if multiple).
    // Fase 173-19: `sp.tenant_id` en el ON del JOIN, `s.tenant_id` en el WHERE
    // — dos tablas del módulo en el mismo statement, dos filtros.
    const planNameSubquery = sql<string | null>`(
      SELECT sp.name FROM subscriptions s
      JOIN subscription_plans sp ON sp.id = s.plan_id AND sp.tenant_id = ${ctx.tenantId}
      WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId} AND s.subscription_status IN ('active','paused')
      ORDER BY s.created_at DESC LIMIT 1
    )`;

    // Subquery: Attendance label (Phase 136) from member_profiles. Reads the
    // physical column `member_segment` (name unchanged); the value is now one
    // of the 4 Attendance bands or NULL (<1 month / no active plan, D-07/D-08).
    // Fase 173-19: `mp.tenant_id` inline.
    const segmentSubquery = sql<MemberSegment | null>`(
      SELECT mp.member_segment FROM member_profiles mp
      WHERE mp.user_id = users.id AND mp.tenant_id = ${ctx.tenantId} LIMIT 1
    )`;

    // Subquery: avatar type from member_profiles. Fase 173-19: `mp.tenant_id` inline.
    const avatarTypeSubquery = sql<string | null>`(
      SELECT mp.avatar_type FROM member_profiles mp
      WHERE mp.user_id = users.id AND mp.tenant_id = ${ctx.tenantId} LIMIT 1
    )`;

    // Fecha de cobertura para el pill "Venc" (YYYY-MM-DD); null si el socio no
    // tiene ninguna sub con fecha. Implementación única compartida — ver
    // shared/covered-until.ts (incluye 'scheduled', así el ya renovado no
    // figura venciendo).
    const endDateSubquery = memberCoveredUntilSql(ctx);

    // Phase 102 (R7): EXISTS projection for the trial-history boolean.
    // Returns 1/0 from MySQL; coerced to boolean in the mapper below.
    // Uses idx_bookings_member_date (member_id prefix) for the lookup.
    // Cancelled trials are excluded so that admin can cancel a trial booking
    // (from the slot dialog) to reset the chip back to 0/1 and re-schedule.
    // Fase 173-19: `b.tenant_id` inline — subquery con FROM propio.
    const hasUsedTrialSubquery = sql<number>`(
      SELECT EXISTS (
        SELECT 1 FROM bookings b
        WHERE b.member_id = users.id AND b.tenant_id = ${ctx.tenantId} AND b.is_trial = 1 AND b.booking_status != 'cancelado'
      )
    )`;

    // Run the three filter-scoped queries in parallel:
    //   1. COUNT(*) for pagination
    //   2. Paginated page SELECT
    //   3. Per-currency debt aggregate joined directly against the same
    //      filter set (replaces the previous two-step "collect filtered ids
    //      then SUM...IN(...)" round-trip from Phase 101 D-07).
    // Parallelism turns total latency into max(q1,q2,q3) instead of the sum.
    const countPromise = this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.users)
      .innerJoin(
        schema.branches,
        // Fase 173-19: `branches` no es tabla strict del módulo, pero se
        // scopea igual (doc 07 §0.3, criterio de archivo) — INNER, así que
        // ON o WHERE dan lo mismo, pero el ON es el idioma del resto del módulo.
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(whereClause);

    const rowsPromise = this.db
      .select({
        id: schema.users.id,
        email: schema.users.email,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        phone: schema.users.phone,
        dni: schema.users.dni,
        documentType: schema.users.documentType,
        photoUrl: schema.users.photoUrl,
        level: schema.users.level,
        branchId: schema.users.branchId,
        branchName: schema.branches.name,
        // Computed live (see effectiveStatusExpr above) so a member whose
        // subscription lapsed reads 'inactivo' immediately, without waiting
        // for the auto-expire cron to refresh the persisted users.status.
        status: effectiveStatusExpr,
        createdAt: schema.users.createdAt,
        planName: planNameSubquery,
        segment: segmentSubquery,
        avatarType: avatarTypeSubquery,
        endDate: endDateSubquery,
        hasUsedTrial: hasUsedTrialSubquery,
        isInvited: sql<number>`(${hasActiveInvitationExpr})`,
        // Fase 204 (D-01/D-03): isWellhub = tiene gympass_id (permanente),
        // showWellhubLabel = además no es socio activo.
        isWellhub: sql<number>`(users.gympass_id IS NOT NULL)`,
        showWellhubLabel: wellhubLabelVisibleSql(ctx),
      })
      .from(schema.users)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(whereClause)
      .orderBy(schema.users.firstName, schema.users.lastName)
      .limit(limit)
      .offset(offset);

    // Phase 105 (TXN-04, D-10): outstanding-balance aggregate per currency,
    // sourced from the `balances` cache (the dropped `debts` table replacement).
    // Filter `amount > 0` excludes saldo-a-favor rows (D-08 negative amounts)
    // and saldado rows (D-07 zero amounts kept for audit), so the banner
    // shows what members still owe. Response shape `TotalDebtRow[]` is
    // preserved unchanged for the AlumnosPage banner contract.
    //
    // Gated to owner/admin (includeTotalDebt): the aggregate is financial data
    // that gestion/coach/recepcion must not see. When not authorized we skip
    // the query outright and return an empty aggregate.
    const totalDebtPromise: Promise<TotalDebtRow[]> = includeTotalDebt
      ? this.db
          .select({
            currency: schema.balances.currency,
            amount: sql<number>`CAST(SUM(${schema.balances.amount}) AS SIGNED)`,
          })
          .from(schema.balances)
          .innerJoin(
            schema.users,
            and(
              tenantWhere(schema.users, ctx),
              eq(schema.users.id, schema.balances.memberId),
            ),
          )
          .innerJoin(
            schema.branches,
            and(
              tenantWhere(schema.branches, ctx),
              eq(schema.branches.id, schema.users.branchId),
            ),
          )
          .where(
            and(
              tenantWhere(schema.balances, ctx),
              sql`${schema.balances.amount} > 0`,
              whereClause,
            ),
          )
          .groupBy(schema.balances.currency)
      : Promise.resolve<TotalDebtRow[]>([]);

    const [countResult, rows, totalDebtRows] = await Promise.all([
      countPromise,
      rowsPromise,
      totalDebtPromise,
    ]);

    const total = countResult[0]?.count ?? 0;
    const totalDebtByCurrency: TotalDebtRow[] = totalDebtRows.map((r) => ({
      currency: r.currency,
      amount: Number(r.amount),
    }));

    // Phase 105 (TXN-04, D-10): per-row `debt` enrichment is gone. The
    // aggregate banner (totalDebtByCurrency) covers the listing UX; if
    // Phase 108+ needs per-member breakdowns, a dedicated endpoint will
    // expose the new finance model directly.
    const members: MemberListItem[] = rows.map((r) => ({
      id: r.id,
      email: r.email,
      firstName: r.firstName,
      lastName: r.lastName,
      phone: r.phone,
      dni: r.dni,
      documentType: r.documentType,
      photoUrl: r.photoUrl ?? null,
      level: r.level,
      branchId: r.branchId,
      branchName: r.branchName,
      status: r.status,
      planName: r.planName ?? null,
      segment: r.segment ?? null,
      avatarType: r.avatarType ?? null,
      endDate: r.endDate ?? null,
      createdAt: r.createdAt.toISOString(),
      hasUsedTrial: Boolean(r.hasUsedTrial),
      isInvited: Boolean(r.isInvited),
      isWellhub: Boolean(r.isWellhub),
      showWellhubLabel: Boolean(r.showWellhubLabel),
    }));

    return { members, total, totalDebtByCurrency };
  }

  /**
   * Lightweight member typeahead for the scheduling dialogs.
   *
   * Deliberately NOT a thin wrapper over listMembers: that endpoint runs a
   * COUNT(*), a per-currency debt aggregate, and five correlated subqueries
   * (status/plan/segment/avatar/trial) per row — all useless for an
   * autocomplete and the cause of the 10s timeout when searching a common
   * substring. This query projects only id/name/dni, so even though the
   * `LIKE '%token%'` is a full scan, materializing + ordering the matches is
   * cheap and the LIMIT keeps the result small.
   *
   * Fase 173-17 (T-173-05-01): `ctx` PRIMERO. Hasta acá, este método usaba
   * `legacyUnscopedNameSearchCondition` — una copia LOCAL de la búsqueda por
   * nombre, sin gimnasio, que 173-05 dejó a propósito (ver docblock que tenía
   * arriba, ya borrado) por ser el call site de mayor prioridad de la fase:
   * sirve `/api/admin/members/search`, la query que el piloto identificó como
   * la más cara (un nombre común devuelve la fila del primer gimnasio que lo
   * tenga, sin 403, sin error). Ahora que `searchMembers` recibe `ctx`, pasa a
   * usar `buildMemberNameSearchCondition` (el helper ya scopeado de
   * `shared/member-search.ts`) en vez de mantener una segunda copia de la
   * misma lógica.
   */
  async searchMembers(
    ctx: TenantContext,
    params: MemberSearchParams,
  ): Promise<MemberSearchItem[]> {
    const {
      search,
      country,
      branchIds,
      limit,
      membershipKind,
      includeOtherBranches,
    } = params;

    const nameCondition = buildMemberNameSearchCondition(ctx, search);
    // Fase 224 D-13: lo escrito con forma de código (`FRAN-7K2Q`) también
    // encuentra al socio por IGUALDAD EXACTA contra `users.referral_code` (UNIQUE),
    // sin LIKE: un código parcial no trae a nadie por código.
    const codeTerm = referralCodeSearchTerm(search);
    const searchCondition = codeTerm
      ? or(nameCondition ?? sql`0`, eq(schema.users.referralCode, codeTerm))
      : nameCondition;
    // No meaningful tokens (e.g. only whitespace) → nothing to search for.
    if (!searchCondition) return [];

    // 2026-09-26 (feat/admin-sede-visitantes): `includeOtherBranches` sólo
    // tiene efecto cuando el actor tiene alcance forzado (`branchIds` viene
    // poblado). Para cualquier otro rol es un no-op — ya buscan sin filtro de
    // sede (país, más abajo).
    const crossBranch =
      includeOtherBranches === true && branchIds !== undefined;

    // Fase 173-19 (T-173-19-01): PRIMER elemento — `buildMemberNameSearchCondition`
    // ya filtra `users` puertas adentro (173-05/173-17), pero el resto del
    // statement (el `.from(schema.users)` de la query final) no tenía filtro
    // propio. Inline y primero, mismo criterio que `listMembers`.
    const conditions: SQL[] = [
      tenantWhere(schema.users, ctx),
      eq(schema.users.role, "member"),
      isNull(schema.users.deletedAt),
      searchCondition,
    ];

    // 2026-09-08: alcance FORZADO por sede (`enforcedBranchIds`, rol
    // `admin_sede`). Reemplaza al filtro de país — no lo complementa — y por eso
    // va ANTES: el typeahead es la puerta de entrada a la ficha de un socio, y
    // sin esto un admin_sede podía autocompletar cualquier socio del país. Lista
    // vacía (admin_sede sin sedes asignadas) → `1 = 0`, nunca "sin filtro".
    //
    // `crossBranch` (2026-09-26): flag EXPLÍCITO del picker (Franco: "vino un
    // alumno de otra sede a Alberti y no lo puede reservar"/"que le pueda
    // cobrar"). En vez de reemplazar el país por `branchIds`, LO QUITA — el
    // resto de sedes del país queda visible para este search puntual. La ruta
    // ya validó DNI completo / ≥3 caracteres + limit≤10 antes de llegar acá;
    // el corte de qué datos se exponen para una fila ajena es el mapeo de
    // abajo (proyección mínima), no el WHERE.
    if (branchIds !== undefined && !crossBranch) {
      conditions.push(
        branchIds.length === 0
          ? sql`1 = 0`
          : inArray(schema.users.branchId, branchIds),
      );
    }

    // Country scope mirrors listMembers: members on virtual branches (e.g.
    // Templo Online) are cross-country and must stay visible to staff.
    if (country !== undefined) {
      const countryOrVirtual = or(
        eq(schema.branches.country, country),
        eq(schema.branches.isVirtual, true),
      );
      if (countryOrVirtual) conditions.push(countryOrVirtual);
    }

    // Etiqueta de membresía efectiva (override manual o la de la sub
    // vigente). Mismo predicado que el desglose de activos de analytics.
    // Cubierto por test/members/search.test.ts (bloque membershipKind).
    if (membershipKind !== undefined) {
      conditions.push(
        activeSubOfKindExists(schema.users.id, membershipKind, ctx),
      );
    }

    // Active subscription plan name — same subquery as listMembers, for the
    // "Sin plan / Activa / Inactiva" badge in SlotAttendancePanel. Fase 173-19:
    // `sp.tenant_id`/`s.tenant_id` inline.
    const planNameSubquery = sql<string | null>`(
      SELECT sp.name FROM subscriptions s
      JOIN subscription_plans sp ON sp.id = s.plan_id AND sp.tenant_id = ${ctx.tenantId}
      WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId} AND s.subscription_status IN ('active','paused')
      ORDER BY s.created_at DESC LIMIT 1
    )`;

    // Effective status computed live from subscriptions (mirrors listMembers'
    // effectiveStatusExpr — es LA MISMA función, `effectiveMemberStatusSql`) so
    // a lapsed member reads 'inactivo' immediately, without waiting for the
    // auto-expire cron to refresh users.status.
    const effectiveStatusExpr = effectiveMemberStatusSql(ctx);

    const rows = await this.db
      .select({
        id: schema.users.id,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        dni: schema.users.dni,
        planName: planNameSubquery,
        status: effectiveStatusExpr,
        branchId: schema.users.branchId,
        branchName: schema.branches.name,
        // Fase 204 (D-09): Cobros marca al Wellhub en el buscador.
        isWellhub: sql<number>`(users.gympass_id IS NOT NULL)`,
        showWellhubLabel: wellhubLabelVisibleSql(ctx),
      })
      .from(schema.users)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(and(...conditions))
      .orderBy(schema.users.firstName, schema.users.lastName)
      .limit(limit);

    if (!crossBranch) {
      return rows.map((r) => ({
        id: r.id,
        firstName: r.firstName,
        lastName: r.lastName,
        dni: r.dni,
        planName: r.planName,
        status: r.status,
        isWellhub: Boolean(r.isWellhub),
        showWellhubLabel: Boolean(r.showWellhubLabel),
      }));
    }

    // `branchIds` no puede ser undefined acá: `crossBranch` lo exige arriba.
    const ownBranchIds = branchIds as number[];
    return rows.map((r) => {
      const isOtherBranch = !ownBranchIds.includes(r.branchId);
      if (!isOtherBranch) {
        return {
          id: r.id,
          firstName: r.firstName,
          lastName: r.lastName,
          dni: r.dni,
          planName: r.planName,
          status: r.status,
          isWellhub: Boolean(r.isWellhub),
          showWellhubLabel: Boolean(r.showWellhubLabel),
        };
      }
      // Proyección MINIMA para un visitante (Franco 2026-09-26): id, nombre,
      // sede de origen, DNI a los últimos 3 dígitos. SIN plan ni estado —
      // esos son datos de SU sede, no algo que un admin_sede de otra sede
      // necesite para reservarlo/cobrarle.
      return {
        id: r.id,
        firstName: r.firstName,
        lastName: r.lastName,
        dni: maskDniLast3(r.dni),
        planName: null,
        status: null,
        // Fase 204: solo la marca (sin gympass_id ni estado) para que Cobros
        // pueda avisar; no revela datos de la otra sede.
        showWellhubLabel: Boolean(r.showWellhubLabel),
        isOtherBranch: true,
        visitorBranchId: r.branchId,
        visitorBranchName: r.branchName,
      };
    });
  }

  /**
   * Get full member profile by ID. Returns null if not found.
   *
   * Fase 173-19 (ADO-02): las tres queries (ficha, trial, SEPA) quedan
   * scopeadas. Los LEFT JOIN (`creator`, `subscriptionPlans`, `attendance`)
   * llevan el filtro en el `ON` — en el `WHERE` convertirían el LEFT en
   * INNER y borrarían en silencio socios sin creador/plan/asistencia.
   */
  async getMemberById(
    ctx: TenantContext,
    id: number,
  ): Promise<MemberProfile | null> {
    // Phase 103 (R10): users.status is the source of truth — direct
    // projection (no derived subquery).

    // Phase 102 (R7): same EXISTS predicate as the list endpoint — single
    // source of truth for hasUsedTrial semantics. Cancelled trials excluded.
    // Fase 173-19: `b.tenant_id` inline — subquery con FROM propio.
    const hasUsedTrialSubquery = sql<number>`(
      SELECT EXISTS (
        SELECT 1 FROM bookings b
        WHERE b.member_id = users.id AND b.tenant_id = ${ctx.tenantId} AND b.is_trial = 1 AND b.booking_status != 'cancelado'
      )
    )`;

    // Etiqueta de membresía de la suscripción vigente (active/paused) más
    // reciente, para calcular la etiqueta EFECTIVA del chip cuando no hay
    // override manual. NULL si el socio no tiene suscripción vigente.
    const activeSubKindSubquery = sql<"paga" | "bonificada" | "staff" | null>`(
      SELECT s.membership_kind FROM subscriptions s
      WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId}
        AND s.subscription_status IN ('active', 'paused')
      ORDER BY s.id DESC LIMIT 1
    )`;

    // Phase 114 (D-38): self-join to materialize the creator-admin's name
    // for the "Gestiona: <name>" caption in AlumnoDetailPage's "Datos de
    // Lead" block. Mirrors the same alias() pattern used by updateLead.
    const creator = alias(schema.users, "creator");

    const [row] = await this.db
      .select({
        id: schema.users.id,
        email: schema.users.email,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        phone: schema.users.phone,
        dni: schema.users.dni,
        documentType: schema.users.documentType,
        photoUrl: schema.users.photoUrl,
        address: schema.users.address,
        dateOfBirth: schema.users.dateOfBirth,
        gender: schema.users.gender,
        emergencyContactName: schema.users.emergencyContactName,
        emergencyContactPhone: schema.users.emergencyContactPhone,
        emergencyContactRelationship: schema.users.emergencyContactRelationship,
        role: schema.users.role,
        level: schema.users.level,
        branchId: schema.users.branchId,
        branchName: schema.branches.name,
        branchCountry: schema.branches.country,
        status: schema.users.status,
        membershipKindOverride: schema.users.membershipKindOverride,
        activeSubKind: activeSubKindSubquery,
        createdAt: schema.users.createdAt,
        updatedAt: schema.users.updatedAt,
        hasUsedTrial: hasUsedTrialSubquery,
        leadStatus: schema.users.leadStatus,
        leadNotes: schema.users.leadNotes,
        purchasedPlanId: schema.users.purchasedPlanId,
        purchasedPlanName: schema.subscriptionPlans.name,
        creatorId: creator.id,
        creatorFirstName: creator.firstName,
        creatorLastName: creator.lastName,
        // Fase 204 (D-01/D-02/D-03): misma regla que el listado.
        isWellhub: sql<number>`(users.gympass_id IS NOT NULL)`,
        showWellhubLabel: wellhubLabelVisibleSql(ctx),
      })
      .from(schema.users)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      // Fase 173-19 (T-173-19-04): LEFT JOIN — el filtro va en el ON, JAMÁS
      // en el WHERE (ahí convertiría el LEFT en INNER y borraría en silencio
      // a los socios sin creador o sin plan comprado).
      .leftJoin(
        creator,
        and(tenantWhere(creator, ctx), eq(creator.id, schema.users.createdBy)),
      )
      .leftJoin(
        schema.subscriptionPlans,
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, schema.users.purchasedPlanId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, id),
          isNull(schema.users.deletedAt),
        ),
      );

    if (!row) return null;

    // Latest non-cancelled trial booking for this member. One round-trip,
    // mirrors the attendance derivation used by the trial-sessions report
    // (reports/service.ts:1475). Returns null when the user never booked a
    // trial or all trial bookings are cancelled.
    const [trialRow] = await this.db
      .select({
        bookingId: schema.bookings.id,
        bookingDate: schema.bookings.bookingDate,
        startTime: schema.schedules.startTime,
        branchName: schema.branches.name,
        attendanceId: schema.attendance.id,
      })
      .from(schema.bookings)
      .innerJoin(
        schema.schedules,
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, schema.bookings.scheduleId),
        ),
      )
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.schedules.branchId),
        ),
      )
      // Fase 173-19 (T-173-19-04): LEFT JOIN — filtro en el ON. En el WHERE
      // convertiría el LEFT en INNER y un trial sin asistencia confirmada
      // desaparecería de la ficha en vez de mostrar "no asistió".
      .leftJoin(
        schema.attendance,
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, schema.bookings.memberId),
          eq(schema.attendance.scheduleId, schema.bookings.scheduleId),
          eq(schema.attendance.sessionDate, schema.bookings.bookingDate),
          eq(schema.attendance.status, "confirmado"),
        ),
      )
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, id),
          eq(schema.bookings.isTrial, true),
          ne(schema.bookings.status, "cancelado"),
        ),
      )
      .orderBy(desc(schema.bookings.bookingDate))
      .limit(1);

    // Domiciliación bancaria (SEPA): fila 1:1 opcional. Se devuelve siempre
    // que exista (aunque el socio se haya mudado a una sede no-ES) — el
    // gating de UI es por branchCountry, los datos no se pierden al mudarse.
    const [sepaRow] = await this.db
      .select({
        debtorName: schema.userSepaDetails.debtorName,
        address: schema.userSepaDetails.address,
        postalCode: schema.userSepaDetails.postalCode,
        city: schema.userSepaDetails.city,
        country: schema.userSepaDetails.country,
        nif: schema.userSepaDetails.nif,
        iban: schema.userSepaDetails.iban,
        stopFrom: schema.userSepaDetails.stopFrom,
      })
      .from(schema.userSepaDetails)
      .where(
        and(
          tenantWhere(schema.userSepaDetails, ctx),
          eq(schema.userSepaDetails.userId, id),
        ),
      )
      .limit(1);

    let latestTrial: MemberProfile["latestTrial"] = null;
    if (trialRow) {
      const today = new Date().toISOString().slice(0, 10);
      const attended: "si" | "no" | null =
        trialRow.attendanceId !== null
          ? "si"
          : trialRow.bookingDate < today
            ? "no"
            : null;
      latestTrial = {
        bookingId: trialRow.bookingId,
        bookingDate: trialRow.bookingDate,
        startTime: trialRow.startTime.slice(0, 5),
        branchName: trialRow.branchName,
        attended,
      };
    }

    return {
      id: row.id,
      email: row.email,
      firstName: row.firstName,
      lastName: row.lastName,
      phone: row.phone,
      dni: row.dni,
      documentType: row.documentType,
      photoUrl: row.photoUrl ?? null,
      address: row.address,
      dateOfBirth: row.dateOfBirth,
      gender: row.gender,
      emergencyContactName: row.emergencyContactName,
      emergencyContactPhone: row.emergencyContactPhone,
      emergencyContactRelationship: row.emergencyContactRelationship,
      role: row.role,
      level: row.level,
      branchId: row.branchId,
      branchName: row.branchName,
      branchCountry: row.branchCountry,
      status: row.status,
      membershipKindOverride: row.membershipKindOverride,
      // Efectiva = override manual ?? etiqueta de la sub vigente ?? 'paga'.
      membershipKindEffective:
        row.membershipKindOverride ?? row.activeSubKind ?? "paga",
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      hasUsedTrial: Boolean(row.hasUsedTrial),
      leadStatus: row.leadStatus,
      leadNotes: row.leadNotes,
      purchasedPlanId: row.purchasedPlanId,
      purchasedPlanName: row.purchasedPlanName,
      createdBy: row.creatorId
        ? {
            userId: row.creatorId,
            name:
              [row.creatorFirstName, row.creatorLastName]
                .filter(Boolean)
                .join(" ")
                .trim() || "—",
          }
        : null,
      latestTrial,
      sepaDetails: sepaRow
        ? { ...sepaRow, stopFrom: sepaStopFromMonth(sepaRow.stopFrom) }
        : null,
      isWellhub: Boolean(row.isWellhub),
      showWellhubLabel: Boolean(row.showWellhubLabel),
    };
  }

  /**
   * Create a new member with auto-generated password.
   * Returns the member profile and the temporary password (for email).
   * Throws on duplicate email or DNI.
   */
  async createMember(
    ctx: TenantContext,
    input: CreateMemberServiceInput,
  ): Promise<{ member: MemberProfile; tempPassword: string }> {
    // 2026-12-03: el año del selector de fecha quedaba en el actual (ver date-of-birth.ts).
    assertPlausibleDateOfBirth(input.dateOfBirth);
    const tempPassword = MEMBER_TEMP_PASSWORD;
    const passwordHash = await argon2.hash(tempPassword);

    type Level = "kairos" | "alfa" | "delta" | "sigma" | "omega" | "spartan";
    type Gender = "male" | "female" | "other";
    type DocType = "DNI" | "Pasaporte" | "NIE" | "NIF" | "Otro";

    // Phase 111-01 (REQ-9, D-26): trim firstName/lastName before insert.
    // Prevents the Soledad Mailland bug (trailing space stored in DB).
    // Phase 118-01 (D-02): wrap the user insert + status-history write in a
    // single tx so the 'prueba' transition is recorded atomically. New alta →
    // fromStatus=null, toStatus='prueba', source='admin' (staff-initiated).
    const userId = await this.db.transaction(async (tx) => {
      // Fase 173 (D-05/T-173-18-02): `input.branchId` sale del payload del
      // formulario de alta y nadie verificaba de qué gimnasio era esa sede.
      // `assertBranchDelGimnasio` resuelve DENTRO de esta misma tx (404 "Sede
      // no encontrada" — jamás un código de acceso denegado, D-06 — si la
      // sede es ajena o no existe) y se escribe `branch.id` (la fila YA
      // resuelta), nunca el número crudo del payload.
      const branch = await assertBranchDelGimnasio(ctx, input.branchId, tx);

      // Fase 173 (T-173-18-01): `tenantValues` estampa el gimnasio DESPUÉS
      // del spread — un `tenantId` que viniera adentro del objeto no gana.
      const result = await tx.insert(schema.users).values(
        tenantValues(ctx, {
          email: input.email,
          passwordHash,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          phone: input.phone,
          dni: input.dni,
          documentType: (input.documentType as DocType) || null,
          address: input.address || null,
          branchId: branch.id,
          // Recategorización (0185): el alta fija la sede elegida → 'manual' para
          // que el cron mensual respete la ventana de protección.
          branchUpdatedAt: new Date(),
          branchSource: "manual" as const,
          // Phase 130 (KAIROS-04, D-01): new members default to kairos when no
          // explicit level is supplied. An explicit input.level (e.g. 'delta') is
          // still honored — the default only applies when the field is omitted.
          level: (input.level as Level) || "kairos",
          dateOfBirth: input.dateOfBirth || null,
          gender: (input.gender as Gender) || null,
          emergencyContactName: input.emergencyContactName || null,
          emergencyContactPhone: input.emergencyContactPhone || null,
          emergencyContactRelationship:
            input.emergencyContactRelationship || null,
          role: "member",
          // Phase 157-03 (REF-03, D-08): canal asistido. referredBy ya viene
          // validado del route (socio real o undefined). Se persiste en el mismo
          // insert; el vínculo referrals(pending, assisted) se crea abajo.
          referredBy: input.referredBy ?? null,
          // Phase 103-04 (R7, D-12, BLOCKER 3): admin enrolling someone who walked
          // into a sede starts as 'prueba'. If planId is also provided, the
          // route handler calls subscriptionService.assignPlan which triggers
          // Plan 02's recomputeUserStatus → flips status to 'activo' inside
          // the same transaction. Single-owner edit per the wave-conflict
          // resolution.
          status: "prueba" as const,
        }),
      );

      const newUserId = Number(result[0].insertId);

      // Phase 118-01 (D-02): record the freemium-less alta → 'prueba'
      // transition. No prior status on a brand-new row, so fromStatus=null.
      // Fase 173 (T-173-18-01): `tenantValues` acá también — user_status_history
      // es tabla propia del módulo (TENANT_STRICT_MODULES.members).
      await tx.insert(schema.userStatusHistory).values(
        tenantValues(ctx, {
          userId: newUserId,
          fromStatus: null,
          toStatus: "prueba",
          source: "admin",
        }),
      );
      this.log.info(
        { userId: newUserId, fromStatus: null, toStatus: "prueba" },
        "user status transition recorded",
      );

      return newUserId;
    });

    // Phase 157-03 (milestone v5.5): referral attribution + eager code. Both
    // are best-effort and run OUTSIDE the user tx so a referral failure can
    // never roll back the alta (graceful degradation, T-157-11 / UI-SPEC hard
    // rule). The assisted link is written HERE — inside createMember, before
    // the route calls assignPlan — so plan 04's qualification flip finds the
    // pending link in the same request.
    const referralService = new ReferralService(this.db, this.log);

    // (1) Assisted attribution (REF-03, D-08). referredBy is the route-validated
    // referrer id; guard auto-referral (D-13) defensively. A second claim on the
    // same referred_id (UNIQUE, D-14) throws and is swallowed here.
    if (input.referredBy != null && input.referredBy !== userId) {
      try {
        // Fase 173-19 (T-173-19-01): `tenantValues` — sin esto, el vínculo de
        // referido nacía sin gimnasio (DEFAULT 1) sin importar de qué
        // gimnasio fuera el alta.
        await this.db.insert(schema.referrals).values(
          tenantValues(ctx, {
            referrerId: input.referredBy,
            referredId: userId,
            status: "pending",
            attributionChannel: "assisted",
            createdBy: input.createdBy ?? null,
            // A/B copy test: variante del referidor (derivada de su id). Aunque el
            // alta asistida no pasa por la card, se estampa igual para no perder la
            // conversión en el denominador del reporte por variante.
            copyVariant: referralCopyVariant(input.referredBy),
          }),
        );
      } catch (err: unknown) {
        this.log.warn(
          {
            err: err instanceof Error ? err.message : String(err),
            referredBy: input.referredBy,
            userId,
          },
          "Assisted referral attribution failed (graceful degradation)",
        );
      }
    }

    // (2) Eager generation of the new member's OWN referral code (REF-01, D-25),
    // independent of referredBy. An irrecoverable UNIQUE collision leaves
    // referral_code NULL (the backfill covers it) and NEVER blocks the alta.
    try {
      await referralService.generateReferralCode(ctx, userId);
    } catch (err: unknown) {
      this.log.warn(
        { err: err instanceof Error ? err.message : String(err), userId },
        "Eager referral code generation failed (graceful degradation)",
      );
    }

    const member = await this.getMemberById(ctx, userId);

    if (!member) {
      throw new Error("Failed to retrieve newly created member");
    }

    return { member, tempPassword };
  }

  /**
   * Soft register a "sesión de prueba" lead. Only the 4 fields the
   * receptionist captures at the door — firstName/lastName/phone/branchId.
   * Email, DNI, document type and the rest stay NULL until the lead
   * converts (via the standard MemberFormDialog edit flow + assignPlan).
   *
   * Phase 114 (D-31): the new user row is initialized with
   * `lead_status='en_seguimiento'` and `created_by=<admin id>`. The
   * `createdBy` value MUST come from the route handler (sourced from the
   * JWT-authenticated admin) — the public request schema does NOT accept
   * `createdBy` from the client (createTrialMemberSchema has
   * additionalProperties:false, which Fastify's default AJV config strips
   * before the handler runs).
   *
   * Validation:
   *   - phone uniqueness across non-deleted users (normalized via
   *     normalizePhone — last 10 digits). Same-phone repeat would let the
   *     same person book a second trial via a different user row.
   */
  async createTrialMember(
    ctx: TenantContext,
    input: CreateTrialMemberServiceInput,
  ): Promise<{ member: MemberProfile; tempPassword: string }> {
    const normalizedPhone = normalizePhone(input.phone);
    if (!normalizedPhone) {
      throw new ConflictError("El teléfono ingresado no es válido");
    }

    // Fase 173 (D-06/T-173-18-04): `tenantWhere` inline — sin él, un teléfono
    // repetido en OTRO gimnasio bloquearía esta alta con un 409 que además
    // delataría que ese socio existe (trampa (a) del piloto).
    const [existing] = await this.db
      .select({
        id: schema.users.id,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
      })
      .from(schema.users)
      .where(
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.phone, normalizedPhone),
          isNull(schema.users.deletedAt),
        ),
      )
      .limit(1);

    if (existing) {
      const name = [existing.firstName, existing.lastName]
        .filter(Boolean)
        .join(" ");
      throw new ConflictError(
        `Ya existe un alumno con ese teléfono${name ? ` (${name})` : ""}`,
      );
    }

    const tempPassword = MEMBER_TEMP_PASSWORD;
    const passwordHash = await argon2.hash(tempPassword);

    // Phase 118-01 (D-02): user insert + status-history write in one tx so the
    // new lead's 'prueba' transition is recorded atomically (fromStatus=null,
    // source='admin' — receptionist-initiated trial registration).
    const userId = await this.db.transaction(async (tx) => {
      // Fase 173 (D-05/T-173-18-02): resolver DENTRO de la tx, escribir
      // `branch.id` (la fila YA resuelta), nunca el número crudo del payload.
      const branch = await assertBranchDelGimnasio(ctx, input.branchId, tx);

      const result = await tx.insert(schema.users).values(
        tenantValues(ctx, {
          passwordHash,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          phone: normalizedPhone,
          branchId: branch.id,
          // Recategorización (0185): el alta fija la sede elegida → 'manual'.
          branchUpdatedAt: new Date(),
          branchSource: "manual" as const,
          role: "member",
          // Phase 130 (KAIROS-04, D-01): admin-created trial/lead members are
          // born kairos like every other new member.
          level: "kairos",
          status: "prueba" as const,
          // Phase 114 D-31: lead lifecycle starts here. lead_status='en_seguimiento'
          // is the only valid initial value for an admin-created trial. created_by
          // is the JWT-authenticated admin from the route layer.
          leadStatus: "en_seguimiento" as const,
          leadStatusSource: "auto" as const, // Phase 163 (D-07): alta = automatismo
          createdBy: input.createdBy,
        }),
      );

      const newUserId = Number(result[0].insertId);

      await tx.insert(schema.userStatusHistory).values(
        tenantValues(ctx, {
          userId: newUserId,
          fromStatus: null,
          toStatus: "prueba",
          source: "admin",
        }),
      );
      this.log.info(
        { userId: newUserId, fromStatus: null, toStatus: "prueba" },
        "user status transition recorded",
      );

      return newUserId;
    });

    const member = await this.getMemberById(ctx, userId);

    if (!member) {
      throw new Error("Failed to retrieve newly created trial member");
    }

    return { member, tempPassword };
  }

  /**
   * Phase 148 (ALTA-01): minimal alta for the PoS profe — nombre + apellido +
   * DNI + sucursal, sin email/teléfono. The member is born `status='prueba'`
   * (can check-in immediately, the crear-en-vivo + validar-después model) with
   * email=null; gestión completes email/phone when validating the charge in the
   * bandeja. Mirrors createTrialMember's tx structure (user insert +
   * userStatusHistory in one tx) but keys on DNI instead of phone.
   *
   * Returns the new userId. `createdBy` MUST come from the JWT-authenticated
   * user at the route layer (148-02), never the raw body (D-31 spoof guard).
   *
   * DNI uniqueness race (T-148-02): `users.dni` is UNIQUE. The orchestrator
   * (148-02) already dedups via checkDuplicates before calling, but two
   * concurrent altas for the same brand-new DNI could both pass that probe and
   * race to insert. Wrap the insert in an isDuplicateKeyError catch and, on a
   * dni dup, re-run checkDuplicates to return the now-existing member's id —
   * never surfacing an uncontrolled 500 nor creating a duplicate.
   */
  async createMinimalMember(
    ctx: TenantContext,
    input: CreateMinimalMemberServiceInput,
  ): Promise<number> {
    const dni = input.dni.trim();
    if (!dni) {
      throw new ConflictError("El DNI ingresado no es válido");
    }

    const passwordHash = await argon2.hash(MEMBER_TEMP_PASSWORD);

    try {
      // user insert + status-history write in one tx so the new alumno's
      // 'prueba' transition is recorded atomically (fromStatus=null,
      // source='admin' — staff/profe-initiated PoS alta).
      const userId = await this.db.transaction(async (tx) => {
        // Fase 173 (D-05/T-173-18-02): resolver DENTRO de la tx, escribir
        // `branch.id` (la fila YA resuelta), nunca el número crudo del payload.
        const branch = await assertBranchDelGimnasio(ctx, input.branchId, tx);

        const result = await tx.insert(schema.users).values(
          tenantValues(ctx, {
            passwordHash,
            firstName: input.firstName.trim(),
            lastName: input.lastName.trim(),
            dni,
            // email/phone intencionalmente null: el walk-in que paga en mostrador
            // no los aporta; gestión los completa al validar (CONTEXT L70-74).
            email: null,
            branchId: branch.id,
            // Recategorización (0185): el alta fija la sede elegida → 'manual'.
            branchUpdatedAt: new Date(),
            branchSource: "manual" as const,
            role: "member",
            // Phase 130 (KAIROS-04, D-01): nuevos miembros nacen kairos.
            level: "kairos",
            status: "prueba" as const,
            // Phase 148 (D-31): created_by es el usuario autenticado por JWT,
            // resuelto en la ruta orquestadora — nunca del body crudo.
            createdBy: input.createdBy,
          }),
        );

        const newUserId = Number(result[0].insertId);

        await tx.insert(schema.userStatusHistory).values(
          tenantValues(ctx, {
            userId: newUserId,
            fromStatus: null,
            toStatus: "prueba",
            source: "admin",
          }),
        );
        this.log.info(
          { userId: newUserId, fromStatus: null, toStatus: "prueba" },
          "user status transition recorded",
        );

        return newUserId;
      });

      return userId;
    } catch (err: unknown) {
      // T-148-02: carrera contra el UNIQUE de dni. Re-dedup y devolver el
      // existente (backstop del dedup previo del orquestador 148-02).
      if (isDuplicateKeyError(err).isDuplicate) {
        const { matches } = await this.checkDuplicates(ctx, { dni });
        const existing = matches.find((m) => m.matchedField === "dni");
        if (existing) return existing.id;
      }
      throw err;
    }
  }

  /**
   * Convert a self-registered freemium member into a "sesión de prueba" lead.
   *
   * Mirrors the inverse of the prueba→activo conversion (assignPlan): instead
   * of moving a lead forward, this pulls a freemium user INTO the lead pipeline
   * so an admin can manage them as a trial prospect.
   *
   * Effects (all in a single UPDATE):
   *   - status:     'freemium' → 'prueba'
   *   - leadStatus: NULL → 'en_seguimiento' (lead lifecycle starts here, same
   *     initial value as createTrialMember / D-31)
   *   - createdBy:  set to the converting admin (sourced from the JWT in the
   *     route layer, never the request body)
   *   - branchId:   reassigned to the chosen PHYSICAL sede — that's where the
   *     trial session will later be booked (slots live on physical branches).
   *
   * Deliberately untouched:
   *   - converted_at stays NULL so the lead-conversion hook in
   *     recomputeUserStatus still fires correctly on the FIRST plan assignment
   *     (it gates on converted_at IS NULL + an is_trial booking).
   *   - email/dni/profile fields are kept — a freemium already has them, and a
   *     prueba is allowed to carry them.
   *
   * Guards:
   *   - 404 if the user doesn't exist or is soft-deleted.
   *   - 409 if the user is not freemium (only freemium → prueba is valid; an
   *     activo/inactivo/prueba user is rejected so we never clobber an existing
   *     lifecycle or downgrade a paying member).
   *   - 404 if the target branch doesn't exist.
   *   - 409 if the target branch is virtual (a trial session must be presencial).
   */
  async convertFreemiumToTrial(
    ctx: TenantContext,
    userId: number,
    input: ConvertFreemiumToTrialServiceInput,
  ): Promise<MemberProfile> {
    // Fase 173 (T-173-18-04): `tenantWhere` inline — un `userId` de otro
    // gimnasio tiene que verse EXACTO igual que uno inexistente (D-06).
    const [user] = await this.db
      .select({
        id: schema.users.id,
        status: schema.users.status,
        deletedAt: schema.users.deletedAt,
        phone: schema.users.phone,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
      .limit(1);

    if (!user || user.deletedAt) {
      throw new NotFoundError("Alumno no encontrado");
    }
    if (user.status !== "freemium") {
      throw new ConflictError(
        "Solo se puede convertir a sesión de prueba un alumno freemium",
      );
    }

    // Fase 165 (D-02): ninguna alta de SP desde el admin puede quedar sin
    // teléfono del lead. CR-01: saneamos PRIMERO y rechazamos si el resultado no
    // tiene dígitos ("abc", "()", "n/a" pasaban el no-vacío y luego se dropeaban
    // silenciosamente → lead a 'prueba' sin teléfono, lo que D-02 prohíbe).
    // Espeja el gate de createTrialMember. Si el freemium no tiene phone en su
    // perfil y ninguno válido viene en el body, se rechaza con 409 accionable.
    // WR-02: sanitizePhoneForStorage preserva el prefijo país (no trunca a 10).
    // Si vino phone válido, se escribe en la MISMA tx que flipea el status.
    const phoneFromBody = input.phone?.trim()
      ? sanitizePhoneForStorage(input.phone)
      : "";
    if (!user.phone && !phoneFromBody) {
      throw new ConflictError(
        "Cargale el teléfono al lead antes de convertirlo a sesión de prueba",
      );
    }
    const phone = !user.phone ? phoneFromBody : undefined;

    // Phase 118-01 (D-02): the 409 guard above already restricts this path to
    // freemium → prueba, so the transition always changes the status — no
    // dedupe branch is needed here (TS narrows user.status to 'freemium', which
    // can never equal the 'prueba' we write). UPDATE + history insert run in the
    // same tx → rolls back together. source='admin' (admin-initiated convert).
    const statusBefore = user.status;
    await this.db.transaction(async (tx) => {
      // Fase 173 (D-05/T-173-18-02): `input.branchId` sale del payload del
      // staff; se resuelve DENTRO de esta misma tx con `assertBranchDelGimnasio`
      // (404 "Sede no encontrada" — mismo mensaje que ya usaba este método, D-06:
      // jamás un código de acceso denegado) y se escribe `branch.id` (la fila YA
      // resuelta), nunca el número crudo del payload.
      const branch = await assertBranchDelGimnasio(ctx, input.branchId, tx);
      if (branch.isVirtual) {
        throw new ConflictError(
          "La sesión de prueba debe asignarse a una sede física",
        );
      }

      await tx
        .update(schema.users)
        .set({
          status: "prueba" as const,
          leadStatus: "en_seguimiento" as const,
          leadStatusSource: "auto" as const, // Phase 163 (D-07): alta = automatismo
          createdBy: input.createdBy,
          branchId: branch.id,
          ...(phone ? { phone } : {}),
        })
        .where(
          and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)),
        );

      await tx.insert(schema.userStatusHistory).values(
        tenantValues(ctx, {
          userId,
          fromStatus: statusBefore,
          toStatus: "prueba",
          source: "admin",
        }),
      );
      this.log.info(
        { userId, fromStatus: statusBefore, toStatus: "prueba" },
        "user status transition recorded",
      );
    });

    const member = await this.getMemberById(ctx, userId);
    if (!member) {
      throw new Error("Failed to retrieve converted trial member");
    }
    return member;
  }

  /**
   * Phase 114 (D-27): PATCH /api/admin/leads/:userId — admin edits the lead
   * lifecycle fields (lead_status, lead_notes) of a user with status='prueba'.
   *
   * - D-28 (relajado 2026-07-23): rechaza con ConflictError (409) solo a los
   *   usuarios que nunca fueron leads. Los ex-leads ya convertidos siguen
   *   siendo gestionables desde el reporte histórico de Sesiones de Prueba.
   * - D-28: empty-string lead_notes is normalized to NULL.
   * - Hotfix 2026-07: "Plan comprado" (purchased_plan_id) editable acá, con
   *   invariante 'ganado' ⇔ plan cargado:
   *     - setear un plan sin mandar leadStatus auto-setea 'ganado'
   *     - 'ganado' sin plan (ni en el input ni ya en la fila) → 409
   *     - borrar el plan dejando el estado en 'ganado' → 409
   *   lead_notes queda como texto libre puro — nunca se toca automáticamente.
   */
  /**
   * ¿El usuario fue lead alguna vez? Criterio deliberadamente alineado con la
   * fuente de filas del reporte de Sesiones de Prueba (getTrialSessionsReport):
   * un booking is_trial no cancelado. Los campos de lead ya escritos
   * (converted_at / lead_status) cortan la consulta antes en el caso común.
   */
  private async wasEverLead(
    ctx: TenantContext,
    user: {
      id: number;
      convertedAt: Date | null;
      leadStatus: string | null;
    },
    exec: MySql2Database<typeof schema> | TxHandle = this.db,
  ): Promise<boolean> {
    if (user.convertedAt !== null || user.leadStatus !== null) {
      return true;
    }
    // Fase 173 (T-173-18): `ctx` ya llegaba en la firma pero no filtraba nada
    // (trampa (a)) — `tenantWhere` inline, primer término del `and(...)`.
    const [trial] = await exec
      .select({ id: schema.bookings.id })
      .from(schema.bookings)
      .where(
        and(
          tenantWhere(schema.bookings, ctx),
          eq(schema.bookings.memberId, user.id),
          eq(schema.bookings.isTrial, true),
          ne(schema.bookings.status, "cancelado"),
        ),
      )
      .limit(1);
    return trial !== undefined;
  }

  /**
   * `exec` (opcional): pool (por defecto) o handle de transacción. Lo usa el seguimiento de
   * Invitaciones para mover el `lead_status` en la MISMA transacción que el seguimiento
   * manual, con las mismas reglas que el `PATCH /api/admin/leads/:userId`.
   */
  async updateLead(
    ctx: TenantContext,
    userId: number,
    input: UpdateLeadInput,
    exec: MySql2Database<typeof schema> | TxHandle = this.db,
  ): Promise<LeadSnapshot> {
    // Fase 173 (D-06): `tenantWhere` inline — un `userId` de otro gimnasio
    // tiene que verse EXACTO igual que uno inexistente.
    const [user] = await exec
      .select({
        id: schema.users.id,
        status: schema.users.status,
        deletedAt: schema.users.deletedAt,
        leadStatus: schema.users.leadStatus,
        purchasedPlanId: schema.users.purchasedPlanId,
        convertedAt: schema.users.convertedAt,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
      .limit(1);

    if (!user || user.deletedAt) {
      throw new NotFoundError("Lead no encontrado");
    }
    // Fix 2026-07-23: el reporte de Sesiones de Prueba es HISTÓRICO — lista a
    // todo usuario con un booking is_trial, incluidos los que ya convirtieron
    // (status pasa a 'activo'/'inactivo'). Exigir status='prueba' hacía que
    // toda edición sobre esas filas muriera en 409 (154 de 601 filas en prod).
    // El gate ahora rechaza solo a quien NUNCA fue lead.
    if (
      user.status !== "prueba" &&
      !(await this.wasEverLead(ctx, user, exec))
    ) {
      throw new ConflictError(
        "El usuario nunca fue un lead (no tiene sesión de prueba registrada)",
      );
    }

    if (input.purchasedPlanId !== undefined && input.purchasedPlanId !== null) {
      // Fase 173 (D-06): un plan de otro gimnasio tiene que rechazarse igual
      // que uno inexistente — `tenantWhere` inline.
      const [plan] = await exec
        .select({ id: schema.subscriptionPlans.id })
        .from(schema.subscriptionPlans)
        .where(
          and(
            tenantWhere(schema.subscriptionPlans, ctx),
            eq(schema.subscriptionPlans.id, input.purchasedPlanId),
          ),
        )
        .limit(1);
      if (!plan) {
        throw new BadRequestError("El plan indicado no existe");
      }
    }

    const updateData: Partial<typeof schema.users.$inferInsert> = {};
    if (input.leadStatus !== undefined) {
      updateData.leadStatus = input.leadStatus;
      updateData.leadStatusSource = "manual"; // Phase 163 (D-04): edición manual del estado
    }
    if (input.leadNotes !== undefined) {
      updateData.leadNotes =
        input.leadNotes === "" || input.leadNotes === null
          ? null
          : input.leadNotes;
    }
    if (input.purchasedPlanId !== undefined) {
      updateData.purchasedPlanId = input.purchasedPlanId;
    }

    // Invariante 'ganado' ⇔ plan comprado, evaluado sobre el estado RESULTANTE
    // (input pisa fila). Setear plan sin estado explícito promociona a 'ganado'
    // en el mismo UPDATE — nunca queda una fila plan-sin-ganado a mitad de camino.
    const nextStatus =
      input.leadStatus !== undefined ? input.leadStatus : user.leadStatus;
    const nextPlanId =
      input.purchasedPlanId !== undefined
        ? input.purchasedPlanId
        : user.purchasedPlanId;
    if (nextStatus === "ganado" && nextPlanId === null) {
      throw new ConflictError(
        "Un lead 'Ganado' requiere un plan comprado cargado",
      );
    }
    if (nextPlanId !== null && nextStatus !== "ganado") {
      if (input.leadStatus !== undefined) {
        // El caller pidió explícitamente un estado ≠ ganado con plan cargado.
        throw new ConflictError(
          "Un lead con plan comprado debe estar en estado 'Ganado' (quitá el plan o cambiá el estado)",
        );
      }
      updateData.leadStatus = "ganado";
      updateData.leadStatusSource = "manual"; // Phase 163 (D-04): promoción originada por el PATCH manual
    }

    if (Object.keys(updateData).length > 0) {
      await exec
        .update(schema.users)
        .set(updateData)
        .where(
          and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)),
        );
    }

    // Re-fetch with the createdBy admin JOIN so the response payload renders
    // "Gestiona: <name>" without a second round-trip.
    //
    // Fase 173: el filtro de una tabla joineada va en el ON, también en un
    // LEFT JOIN (mordió 4x en el piloto) — ponerlo en el WHERE convertiría el
    // LEFT en INNER en silencio y perdería la fila cuando createdBy/purchasedPlanId
    // son NULL.
    const creator = alias(schema.users, "creator");
    const [snapshot] = await exec
      .select({
        userId: schema.users.id,
        leadStatus: schema.users.leadStatus,
        leadNotes: schema.users.leadNotes,
        purchasedPlanId: schema.users.purchasedPlanId,
        purchasedPlanName: schema.subscriptionPlans.name,
        status: schema.users.status,
        creatorId: creator.id,
        creatorFirstName: creator.firstName,
        creatorLastName: creator.lastName,
      })
      .from(schema.users)
      .leftJoin(
        creator,
        and(tenantWhere(creator, ctx), eq(creator.id, schema.users.createdBy)),
      )
      .leftJoin(
        schema.subscriptionPlans,
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, schema.users.purchasedPlanId),
        ),
      )
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
      .limit(1);

    return {
      userId: snapshot.userId,
      leadStatus: snapshot.leadStatus,
      leadNotes: snapshot.leadNotes,
      purchasedPlanId: snapshot.purchasedPlanId,
      purchasedPlanName: snapshot.purchasedPlanName,
      status: snapshot.status,
      createdBy: snapshot.creatorId
        ? {
            userId: snapshot.creatorId,
            name:
              [snapshot.creatorFirstName, snapshot.creatorLastName]
                .filter(Boolean)
                .join(" ")
                .trim() || "—",
          }
        : null,
    };
  }

  /**
   * Phase 114 (D-29): branch-scope helper for PATCH /api/admin/leads/:userId.
   * Returns the lead's branchId (for canAccessBranch evaluation) or null when
   * the user does not exist or is soft-deleted. The route handler converts
   * null → 404 before reaching updateLead.
   */
  async getLeadBranchId(
    ctx: TenantContext,
    userId: number,
  ): Promise<number | null> {
    const [row] = await this.db
      .select({
        branchId: schema.users.branchId,
        deletedAt: schema.users.deletedAt,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
      .limit(1);
    if (!row || row.deletedAt) return null;
    return row.branchId;
  }

  /**
   * Sella el inicio del seguimiento de una SP creada desde la app: setea
   * trial_followup_started_at = NOW() SÓLO si estaba NULL — idempotente, reabrir
   * el WhatsApp no pisa el primer contacto ni su timestamp. El scope de sede ya
   * lo validó la ruta (getLeadBranchId + canAccessBranch). Devuelve el timestamp
   * vigente (el recién sellado o el que ya estaba). NotFound si el user no existe
   * o está borrado.
   */
  async startTrialFollowup(
    ctx: TenantContext,
    userId: number,
  ): Promise<{ followupStartedAt: string }> {
    await this.db
      .update(schema.users)
      .set({ trialFollowupStartedAt: sql`NOW()` })
      .where(
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, userId),
          isNull(schema.users.deletedAt),
          isNull(schema.users.trialFollowupStartedAt),
        ),
      );

    const [row] = await this.db
      .select({
        deletedAt: schema.users.deletedAt,
        followupStartedAt: schema.users.trialFollowupStartedAt,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
      .limit(1);

    if (!row || row.deletedAt) {
      throw new NotFoundError("Lead no encontrado");
    }
    return {
      followupStartedAt: (row.followupStartedAt ?? new Date()).toISOString(),
    };
  }

  /**
   * Update member profile fields. Password is never changeable here. Email is
   * write-once: it can be SET when the member has none yet (trial → alumno
   * conversion — trials are created with email=NULL), but an email already on
   * file stays immutable since it's the member's app login identity.
   */
  async updateMember(
    ctx: TenantContext,
    id: number,
    input: UpdateMemberInput,
  ): Promise<MemberProfile | null> {
    // 2026-12-03: antes de tocar nada (ver date-of-birth.ts).
    assertPlausibleDateOfBirth(input.dateOfBirth);
    // Fase 173 (D-06/T-173-18-05): `getMemberById` (fuera del alcance de este
    // plan — ver 173-19/20) TODAVÍA NO filtra por gimnasio, así que sin esta
    // guarda un `id` de otro gimnasio pasaría el check de "existe" de abajo y
    // las cascadas de sedes (subscriptions/bookings/subscription_schedules)
    // más adelante en este método tocarían filas ajenas. Socio ajeno tiene que
    // verse EXACTO igual que inexistente.
    const [ownRow] = await this.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, id)))
      .limit(1);
    if (!ownRow) return null;

    const existing = await this.getMemberById(ctx, id);
    if (!existing) return null;

    // Domiciliación (SEPA): validar el IBAN ANTES de tocar users, así un 400
    // no deja la edición aplicada a medias. Vacío/null es válido (carga
    // progresiva de la ficha) — solo se valida un IBAN presente.
    if (input.sepaDetails?.iban) {
      if (!isValidIban(input.sepaDetails.iban)) {
        throw new BadRequestError(
          "El IBAN ingresado no es válido (verificá los dígitos de control)",
        );
      }
    }

    // Build update object, only including provided fields
    const updateData: Partial<typeof schema.users.$inferInsert> = {};

    // Phase 111-01 (REQ-9, D-26): trim firstName/lastName before update.
    if (input.firstName !== undefined)
      updateData.firstName = input.firstName.trim();
    if (input.lastName !== undefined)
      updateData.lastName = input.lastName.trim();
    if (input.phone !== undefined) updateData.phone = input.phone;
    if (input.dni !== undefined) updateData.dni = input.dni;
    if (input.documentType !== undefined)
      updateData.documentType = input.documentType as
        | "DNI"
        | "Pasaporte"
        | "NIE"
        | "NIF"
        | "Otro"
        | null;
    if (input.photoUrl !== undefined) updateData.photoUrl = input.photoUrl;
    if (input.address !== undefined) updateData.address = input.address;
    if (input.dateOfBirth !== undefined)
      updateData.dateOfBirth = input.dateOfBirth;
    if (input.gender !== undefined)
      updateData.gender = input.gender as "male" | "female" | "other" | null;
    if (input.emergencyContactName !== undefined)
      updateData.emergencyContactName = input.emergencyContactName;
    if (input.emergencyContactPhone !== undefined)
      updateData.emergencyContactPhone = input.emergencyContactPhone;
    if (input.emergencyContactRelationship !== undefined)
      updateData.emergencyContactRelationship =
        input.emergencyContactRelationship;
    // Fase 173 (D-05/T-173-18-02): `input.branchId` NO se copia acá — se
    // resuelve más abajo con `assertBranchDelGimnasio` DENTRO de la tx y se
    // escribe la fila YA resuelta (ver `branchChanged`).
    if (input.level !== undefined) {
      const newLevel = input.level as
        | "kairos"
        | "alfa"
        | "delta"
        | "sigma"
        | "omega"
        | "spartan";
      updateData.level = newLevel;
      // Phase 130 (KAIROS-06, D-03/D-05): a coach manually CHANGING the level is
      // a sticky decision — set level_override=true so auto-graduation (Plan 02)
      // never reverts it. We must gate on an actual value change, not on
      // input.level being present: the admin edit form always sends the
      // member's current level alongside unrelated field edits (phone, DNI,
      // name), so keying off presence would poison the flag on every routine
      // edit and permanently kill auto-graduation (CR-01). When the level is
      // sent but unchanged, leave the flag untouched.
      if (newLevel !== existing.level) {
        updateData.levelOverride = true;
      }
    }

    // Override manual de la etiqueta de membresía. null vuelve a automático
    // (la etiqueta pasa a resolverse por la suscripción). Editable directo — no
    // toca subscriptions ni el flujo de alta/cobro.
    if (input.membershipKindOverride !== undefined) {
      updateData.membershipKindOverride = input.membershipKindOverride;
    }

    // Write-once email: only set it when the member has none yet (trial →
    // alumno flow). Ignored silently if an email is already on file so we
    // never repoint an existing login identity from this generic edit path.
    if (
      input.email !== undefined &&
      input.email.trim() !== "" &&
      (existing.email === null || existing.email === "")
    ) {
      const email = input.email.trim();
      // Fase 173 (D-06/T-173-18-04): `tenantWhere` inline — un email repetido
      // en OTRO gimnasio no puede bloquear esta edición ni delatar que ese
      // socio existe.
      const [emailClash] = await this.db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(
          and(
            tenantWhere(schema.users, ctx),
            eq(schema.users.email, email),
            ne(schema.users.id, id),
            isNull(schema.users.deletedAt),
          ),
        )
        .limit(1);
      if (emailClash) {
        throw new ConflictError("El email ingresado ya está en uso");
      }
      updateData.email = email;
    }

    // Fase 173 (T-173-18-02): calculado ACÁ (antes del gate de abajo) porque
    // `updateData.branchId` ya no se puebla fuera de la tx (se resuelve con
    // `assertBranchDelGimnasio` recién dentro) — si el ÚNICO campo que cambia
    // es la sede, `updateData` de los campos de arriba queda vacío y el gate
    // tiene que entrar igual.
    const branchChanged =
      input.branchId !== undefined && input.branchId !== existing.branchId;

    if (Object.keys(updateData).length > 0 || branchChanged) {
      // When the member's sede changes, cascade the destructive cleanup the
      // admin opted in to via the MemberFormDialog confirmation:
      //   1. Sync subscriptions.branch_id so the fixed-schedule editor
      //      (changeFixedSchedules) and capacity validation work against
      //      the new sede.
      //   2. Cancel future bookings — they're pinned to the old sede and
      //      no longer match the member's location.
      //   3. Drop subscription_schedules — the admin must reassign fixed
      //      slots in the new sede afterwards.
      // Bosch/Carmela case (may 2026) surfaced this — `changeFixedSchedules`
      // checks `schedule.branchId === subscription.branchId`, so without
      // (1) every edit attempt 400s. Without (2)/(3) the member keeps a
      // queue of phantom reservations in the old sede.
      //
      // Multi-sucursal exception: if any live sub belongs to a multi_branch
      // plan (Performance, Foundation+ today), the member is entitled to
      // reserve in any sede — cancelling future bookings or dropping fixed
      // schedules would be wrong. In that case we only sync sub.branch_id
      // (step 1) and leave bookings + schedules alone.
      await this.db.transaction(async (tx) => {
        if (branchChanged) {
          // Fase 173 (D-05/T-173-18-02, sitio de ancla): `input.branchId` sale
          // del payload de la edición de ficha; se resuelve DENTRO de esta
          // misma tx con `assertBranchDelGimnasio` (404 "Sede no encontrada" —
          // jamás un código de acceso denegado, D-06) y se escribe `branch.id`
          // (la fila YA resuelta), nunca el número crudo del payload.
          const branch = await assertBranchDelGimnasio(
            ctx,
            input.branchId ?? null,
            tx,
          );
          updateData.branchId = branch.id;
          // Recategorización multisucursal (migración 0185): marcar el cambio de
          // sede como MANUAL para que el cron mensual respete la ventana de
          // protección de 45 días y no lo pise. Solo cuando la sede realmente
          // cambia (editar otro campo no debe proteger la sede del cron).
          updateData.branchUpdatedAt = new Date();
          updateData.branchSource = "manual";
        }

        await tx
          .update(schema.users)
          .set(updateData)
          .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, id)));
        if (branchChanged) {
          const resolvedBranchId = updateData.branchId as number;
          // Detect whether any live sub is multi_branch — that disables the
          // destructive cleanup and keeps the member's bookings/schedules
          // intact across sedes.
          //
          // Fase 173: el filtro de `subscriptionPlans` (tabla joineada) va en
          // el ON — también en un INNER JOIN, mismo idioma que
          // cash-register-service.ts (mordió 4x en el piloto si se pone en el
          // WHERE de un LEFT).
          const liveSubs = await tx
            .select({
              id: schema.subscriptions.id,
              multiBranch: schema.subscriptionPlans.multiBranch,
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
                eq(schema.subscriptions.userId, id),
                inArray(schema.subscriptions.status, [
                  "active",
                  "scheduled",
                  "paused",
                ]),
              ),
            );
          const hasMultiBranchPlan = liveSubs.some((s) => s.multiBranch);

          // 1. Sync sub.branchId for live subs (always — regardless of
          //    multi-branch). The "principal" sede follows the member.
          await tx
            .update(schema.subscriptions)
            .set({ branchId: resolvedBranchId })
            .where(
              and(
                tenantWhere(schema.subscriptions, ctx),
                eq(schema.subscriptions.userId, id),
                inArray(schema.subscriptions.status, [
                  "active",
                  "scheduled",
                  "paused",
                ]),
              ),
            );

          if (!hasMultiBranchPlan) {
            // 2. Cancel future bookings (today and onwards). Past bookings
            //    stay untouched for attendance/history.
            const todayStr = new Date().toISOString().split("T")[0];
            await tx
              .update(schema.bookings)
              .set({
                status: "cancelado",
                cancelledAt: new Date(),
              })
              .where(
                and(
                  tenantWhere(schema.bookings, ctx),
                  eq(schema.bookings.memberId, id),
                  inArray(schema.bookings.status, ["reservado", "confirmado"]),
                  gte(schema.bookings.bookingDate, todayStr),
                  // Fase 204 D-18: el cambio de sede no toca reservas Wellhub (se gestionan desde Wellhub)
                  notWellhubBookingSql(),
                ),
              );

            // 3. Drop fixed-schedule anchors for this member's live subs so
            //    the admin can reassign them in the new sede.
            if (liveSubs.length > 0) {
              await tx.delete(schema.subscriptionSchedules).where(
                and(
                  tenantWhere(schema.subscriptionSchedules, ctx),
                  inArray(
                    schema.subscriptionSchedules.subscriptionId,
                    liveSubs.map((r) => r.id),
                  ),
                ),
              );
            }
          }
        }
      });
    }

    // Upsert de la fila SEPA 1:1 (después de la tx de users: su única falla
    // esperable —IBAN inválido— ya se rechazó arriba). Enviar sepaDetails
    // con todos los campos en null limpia los datos pero conserva la fila.
    if (input.sepaDetails !== undefined) {
      const sepa = input.sepaDetails;
      const normalize = (v: string | null | undefined): string | null => {
        const trimmed = v?.trim();
        return trimmed ? trimmed : null;
      };
      const sepaData = {
        debtorName: normalize(sepa.debtorName),
        address: normalize(sepa.address),
        postalCode: normalize(sepa.postalCode),
        city: normalize(sepa.city),
        country: normalize(sepa.country)?.toUpperCase() ?? "ES",
        nif: normalize(sepa.nif)?.toUpperCase() ?? null,
        iban: sepa.iban ? normalizeIban(sepa.iban) : null,
        // Ausente = no tocar (otro formulario que no conoce el campo no lo
        // borra). null = sigue domiciliado. "YYYY-MM" se guarda como día 1.
        // Un "" llega ya convertido a null por ajv (coerceTypes): también borra.
        ...(sepa.stopFrom !== undefined && {
          stopFrom: sepa.stopFrom ? `${sepa.stopFrom}-01` : null,
        }),
      };
      // Fase 173 (T-173-18-01): `tenantValues` — `id` ya se verificó del
      // propio gimnasio arriba (guarda de tenant al inicio del método), pero
      // el insert igual estampa el tenant server-side, nunca del payload.
      await this.db
        .insert(schema.userSepaDetails)
        .values(tenantValues(ctx, { userId: id, ...sepaData }))
        .onDuplicateKeyUpdate({ set: sepaData });
    }

    return this.getMemberById(ctx, id);
  }

  /**
   * Soft-delete a member. Sets deletedAt, rewrites email to a deleted-shaped
   * placeholder, and nulls out DNI. The unique email and dni are scrubbed
   * so the real values can be reused if the person re-registers (the
   * operational trigger for this feature: post-password-policy change, a
   * handful of alumnos couldn't be re-onboarded because their real email
   * was still occupying the row). The read side filters by deletedAt IS
   * NULL — no users.status transition needed (the row is hidden everywhere).
   *
   * FK-bearing history (financial_transactions, subscriptions, bookings,
   * aura, etc.) is deliberately kept intact: the row stays so audit trails
   * and reports don't change. Listing/reading endpoints filter by
   * deletedAt IS NULL.
   *
   * Returns:
   *   - { ok: true }                    on success
   *   - { ok: false, reason: "not_found" }
   *   - { ok: false, reason: "not_member" } — refuses to delete non-members
   *                                           (coach/admin/owner/etc.)
   *   - { ok: false, reason: "already_deleted" }
   */
  async softDeleteMember(
    ctx: TenantContext,
    id: number,
  ): Promise<
    | { ok: true }
    | { ok: false; reason: "not_found" | "not_member" | "already_deleted" }
  > {
    // Fase 173 (D-06/T-173-18-05): `tenantWhere` inline — un `id` de otro
    // gimnasio tiene que verse EXACTO igual que uno inexistente.
    const [existing] = await this.db
      .select({
        id: schema.users.id,
        role: schema.users.role,
        deletedAt: schema.users.deletedAt,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, id)))
      .limit(1);

    if (!existing) return { ok: false, reason: "not_found" };
    if (existing.role !== "member") return { ok: false, reason: "not_member" };
    if (existing.deletedAt) return { ok: false, reason: "already_deleted" };

    await softDeleteMemberTx(this.db, ctx, id);

    return { ok: true };
  }

  /**
   * Reset a member's (or coach's) password to MEMBER_TEMP_PASSWORD ("eltemplo2026").
   * Refuses roles outside TEMP_PASSWORD_RESETTABLE_ROLES and soft-deleted rows.
   *
   * Returns:
   *   - { ok: true }
   *   - { ok: false, reason: "not_found" }
   *   - { ok: false, reason: "role_not_resettable" } — refuses staff above coach
   *   - { ok: false, reason: "deleted" }    — refuses soft-deleted rows
   */
  async resetMemberPassword(
    ctx: TenantContext,
    id: number,
  ): Promise<
    | { ok: true }
    | { ok: false; reason: "not_found" | "role_not_resettable" | "deleted" }
  > {
    // Fase 173 (T-173-18-03, EoP más grave del plan): `tenantWhere` inline —
    // sin él, un `id` de OTRO gimnasio permite tomar control de esa cuenta
    // reseteando su password.
    const [existing] = await this.db
      .select({
        id: schema.users.id,
        role: schema.users.role,
        deletedAt: schema.users.deletedAt,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, id)))
      .limit(1);

    if (!existing) return { ok: false, reason: "not_found" };
    if (existing.deletedAt) return { ok: false, reason: "deleted" };
    if (
      !(TEMP_PASSWORD_RESETTABLE_ROLES as readonly string[]).includes(
        existing.role,
      )
    ) {
      return { ok: false, reason: "role_not_resettable" };
    }

    const passwordHash = await argon2.hash(MEMBER_TEMP_PASSWORD);

    await this.db
      .update(schema.users)
      .set({ passwordHash })
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, id)));

    // Clave reseteada a la temporal: la sesión anterior ya no es de quien
    // tenía la clave vieja.
    await revokeAllRefreshTokensFor(this.db, id);

    return { ok: true };
  }

  /**
   * Check if a DNI is available (unique).
   * Optionally excludes a specific user (for edit scenarios).
   */
  async checkDniUniqueness(
    ctx: TenantContext,
    dni: string,
    excludeUserId?: number,
  ): Promise<DniCheckResult> {
    // Fase 173-19 (T-173-19-05): `tenantWhere` PRIMERO — un DNI repetido en
    // OTRO gimnasio no puede dar conflicto ni delatar que existe (mismo
    // contrato que el resto de los checks de unicidad, D-06).
    const conditions = [
      tenantWhere(schema.users, ctx),
      eq(schema.users.dni, dni),
    ];

    if (excludeUserId !== undefined) {
      conditions.push(ne(schema.users.id, excludeUserId));
    }

    const [existing] = await this.db
      .select({
        id: schema.users.id,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
      })
      .from(schema.users)
      // `tenantWhere` ya es `conditions[0]`; se repite acá porque el lint de
      // tenancy (CON-06) razona por STATEMENT: el `.from(schema.users)` de
      // esta query es un statement DISTINTO del `const conditions = [...]`
      // de arriba, así que necesita el gimnasio en el sitio exacto donde
      // nombra la tabla (mismo criterio que `buildMemberNameSearchCondition`).
      .where(and(tenantWhere(schema.users, ctx), ...conditions))
      .limit(1);

    if (existing) {
      const name = [existing.firstName, existing.lastName]
        .filter(Boolean)
        .join(" ");
      return { available: false, existingMemberName: name || "Unknown" };
    }

    return { available: true };
  }

  /**
   * Check for duplicate users matching by DNI exact OR phone normalized
   * (last-10 digits, AR mobile convention). Excludes soft-deleted users.
   *
   * Phase 111 Plan 04 (REQ-4). Phone match runs at SQL level via
   * `RIGHT(REGEXP_REPLACE(phone, '[^0-9]', ''), 10) = ?` — no schema
   * changes, no new index (D-05 / CONTEXT "Out of scope: phone column").
   *
   * If both `dni` and `phone` are provided, returns the union of matches
   * deduplicated by user id. When a single row matches on both criteria,
   * `matchedField='dni'` is preferred so the admin sees the stronger
   * identifier first.
   */
  async checkDuplicates(
    ctx: TenantContext,
    opts: { dni?: string; phone?: string },
  ): Promise<{
    matches: Array<{
      id: number;
      firstName: string | null;
      lastName: string | null;
      branchId: number;
      branchName: string;
      isVirtual: boolean;
      status: string | null;
      deletedAt: string | null;
      matchedField: "dni" | "phone";
    }>;
  }> {
    const dniInput = opts.dni?.trim() || undefined;
    const phoneNormalized = opts.phone ? normalizePhone(opts.phone) : undefined;

    // No usable criteria → nothing to query (route already guards 400 in
    // the missing-both case; this is the additional defensive path when
    // phone normalizes to "" or dni is whitespace).
    const orParts: SQL[] = [];
    if (dniInput) orParts.push(eq(schema.users.dni, dniInput));
    if (phoneNormalized && phoneNormalized.length > 0) {
      // El `tenantWhere` de acá es redundante con el de la query final (ya
      // ANDeado afuera) — se repite en ESTE statement porque el lint de
      // tenancy razona por STATEMENT (mismo criterio que
      // `buildMemberNameSearchCondition`): el `.push(sql...)` de arriba es
      // su propio statement, distinto del `.where()` de la query final.
      orParts.push(
        sql`(${tenantWhere(schema.users, ctx)} AND RIGHT(REGEXP_REPLACE(${schema.users.phone}, '[^0-9]', ''), 10) = ${phoneNormalized})`,
      );
    }
    if (orParts.length === 0) return { matches: [] };

    const rows = await this.db
      .select({
        id: schema.users.id,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        branchId: schema.users.branchId,
        branchName: schema.branches.name,
        isVirtual: schema.branches.isVirtual,
        status: schema.users.status,
        deletedAt: schema.users.deletedAt,
        dni: schema.users.dni,
        phone: schema.users.phone,
      })
      .from(schema.users)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.users.branchId, schema.branches.id),
        ),
      )
      .where(
        and(
          // Fase 173-19 (T-173-19-01): `tenantWhere` PRIMERO — un DNI o
          // teléfono repetido en OTRO gimnasio no puede figurar como
          // duplicado (mismo criterio que `searchMembers`: el dato que más
          // caro salió en el piloto).
          tenantWhere(schema.users, ctx),
          or(...orParts),
          isNull(schema.users.deletedAt),
        ),
      );

    // Deduplicate by user id; prefer dni when both criteria match the row.
    const seen = new Map<number, (typeof rows)[number]>();
    for (const r of rows) {
      if (!seen.has(r.id)) seen.set(r.id, r);
    }

    const matches = Array.from(seen.values()).map((r) => {
      const matchedField: "dni" | "phone" =
        dniInput && r.dni === dniInput ? "dni" : "phone";
      return {
        id: r.id,
        firstName: r.firstName,
        lastName: r.lastName,
        branchId: r.branchId,
        branchName: r.branchName,
        isVirtual: Boolean(r.isVirtual),
        status: r.status ?? null,
        deletedAt: r.deletedAt ? r.deletedAt.toISOString() : null,
        matchedField,
      };
    });

    return { matches };
  }

  /**
   * Update just the photo_url column for a given user.
   */
  async updatePhoto(
    ctx: TenantContext,
    userId: number,
    photoUrl: string,
  ): Promise<void> {
    // Fase 173 (T-173-18-05): `tenantWhere` inline — un `userId` ajeno deja
    // de matchear.
    await this.db
      .update(schema.users)
      .set({ photoUrl })
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)));
  }

  // ─── Export ──────────────────────────────────────────────────────────

  /**
   * Export all members matching filters (no pagination) as rows for Excel export.
   * Reuses the same filter logic as listMembers but without offset/limit.
   *
   * Fase 173-17 (T-173-05-01): `ctx` PRIMERO, prioridad sobre el resto de las
   * 23 firmas del archivo — mismo motivo que `searchMembers`. Pasa a usar
   * `buildMemberNameSearchCondition`/`memberCoveredUntilSql` (helpers ya
   * scopeados) en vez de la copia local `legacyUnscopedNameSearchCondition` /
   * la subquery de `endDate` sin filtro que 173-05 dejó a propósito.
   *
   * Fase 173-19 (ADO-02): resto del filtro scopeado — mismo criterio que
   * `listMembers` (T-173-19-02: el export entrega el padrón completo de una
   * vez, es la ruta que más datos filtra de golpe).
   */
  async exportMembers(
    ctx: TenantContext,
    params: Omit<MemberListParams, "page" | "limit">,
  ): Promise<MemberExportRow[]> {
    const {
      search,
      branchId,
      multiBranch,
      level,
      status,
      planId,
      avatarType,
      country,
      wellhubOnly,
    } = params;

    const conditions: ReturnType<typeof eq>[] = [];

    // Fase 173-19: PRIMER elemento — mismo motivo que `listMembers`.
    conditions.push(tenantWhere(schema.users, ctx));
    conditions.push(eq(schema.users.role, "member"));
    // Hide soft-deleted rows from exports (mirrors listMembers).
    conditions.push(isNull(schema.users.deletedAt));

    if (search) {
      const condition = buildMemberNameSearchCondition(ctx, search);
      if (condition) conditions.push(condition);
    }

    if (multiBranch === true) {
      // Fase 173-19: `sub.tenant_id`/`sp.tenant_id` inline.
      conditions.push(
        sql`EXISTS (
          SELECT 1 FROM subscriptions sub
          INNER JOIN subscription_plans sp ON sp.id = sub.plan_id AND sp.tenant_id = ${ctx.tenantId}
          WHERE sub.user_id = ${schema.users.id}
            AND sub.tenant_id = ${ctx.tenantId}
            AND sp.multi_branch = 1
            AND (sub.subscription_status = 'active' OR sub.end_date >= CURDATE())
        )`,
      );
    }
    // 2026-09-08: `if` y no `else if`. Con `else if`, un actor de alcance
    // forzado por sede (`enforcedBranchIds` — rol `admin_sede`) pedía
    // `multiBranch=true` y el `branchId` que le inyecta `enforceBranchScope`
    // quedaba sin aplicar: veía los multisucursal de TODO el país. El filtro
    // "Multisucursal" y el de sede son ortogonales y el frontend nunca los manda
    // juntos, así que para el resto de los roles esto no cambia nada.
    if (branchId !== undefined) {
      conditions.push(eq(schema.users.branchId, branchId));
    }

    // Country scope (Phase 98): filter export by the member's branch country
    // so /export never leaks cross-country rows even when the client omits
    // ?country=. The branches innerJoin below resolves this column. Virtual
    // branches (e.g. ONLINE) are cross-country so self-registered members
    // remain exportable by staff of either country until reassigned.
    if (country !== undefined) {
      const countryOrVirtual = or(
        eq(schema.branches.country, country),
        eq(schema.branches.isVirtual, true),
      );
      if (countryOrVirtual) conditions.push(countryOrVirtual);
    }

    if (level !== undefined) {
      conditions.push(
        eq(
          schema.users.level,
          level as "kairos" | "alfa" | "delta" | "sigma" | "omega" | "spartan",
        ),
      );
    }

    // Phase 103 (R8): export uses the same first-class status filter as
    // listMembers (no derived isActiveSubquery).
    if (
      status === "freemium" ||
      status === "prueba" ||
      status === "activo" ||
      status === "inactivo" ||
      status === "wellhub"
    ) {
      conditions.push(eq(schema.users.status, status));
    }

    // Fase 204 D-07: mismo toggle "Solo Wellhub" que el listado.
    if (wellhubOnly === true) {
      conditions.push(wellhubOnlySql(ctx));
    }

    if (planId !== undefined) {
      if (planId === 0) {
        // Fase 173-19: `s.tenant_id` inline.
        conditions.push(
          sql`NOT EXISTS (
            SELECT 1 FROM subscriptions s
            WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId} AND s.subscription_status IN ('active','paused')
          )`,
        );
      } else {
        conditions.push(
          sql`EXISTS (
            SELECT 1 FROM subscriptions s
            WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId} AND s.subscription_status IN ('active','paused') AND s.plan_id = ${planId}
          )`,
        );
      }
    }

    // Avatar type filter: filter by avatar type from member_profiles. Fase
    // 173-19: `mp.tenant_id` inline.
    if (avatarType !== undefined) {
      if (avatarType === "none") {
        conditions.push(
          sql`NOT EXISTS (
            SELECT 1 FROM member_profiles mp
            WHERE mp.user_id = users.id AND mp.tenant_id = ${ctx.tenantId} AND mp.avatar_type IS NOT NULL
          )`,
        );
      } else {
        conditions.push(
          sql`EXISTS (
            SELECT 1 FROM member_profiles mp
            WHERE mp.user_id = users.id AND mp.tenant_id = ${ctx.tenantId} AND mp.avatar_type = ${avatarType}
          )`,
        );
      }
    }

    const whereClause = and(...conditions);

    // Subquery: active subscription plan name. Fase 173-19: `sp.tenant_id`/
    // `s.tenant_id` inline.
    const planNameSubquery = sql<string | null>`(
      SELECT sp.name FROM subscriptions s
      JOIN subscription_plans sp ON sp.id = s.plan_id AND sp.tenant_id = ${ctx.tenantId}
      WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId} AND s.subscription_status IN ('active','paused')
      ORDER BY s.created_at DESC LIMIT 1
    )`;

    // Fecha de cobertura para la columna 'Vencimiento suscripción' del export.
    // Misma implementación que el pill del listado — fuente única compartida,
    // `shared/covered-until.ts` (173-17: reemplaza la copia local sin gimnasio
    // que 173-05 dejó a propósito).
    const endDateSubquery = memberCoveredUntilSql(ctx);

    const rows = await this.db
      .select({
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        email: schema.users.email,
        dni: schema.users.dni,
        phone: schema.users.phone,
        branchName: schema.branches.name,
        level: schema.users.level,
        // Phase 103 (R10): direct projection of users.status (replaces the
        // legacy isActiveSubquery). Mapping below renders the 4-state label.
        status: schema.users.status,
        // Fase 204 (D-08): estado efectivo + marca Wellhub para el sufijo.
        effectiveStatus: effectiveMemberStatusSql(ctx),
        showWellhubLabel: wellhubLabelVisibleSql(ctx),
        planName: planNameSubquery,
        endDate: endDateSubquery,
        dateOfBirth: schema.users.dateOfBirth,
        address: schema.users.address,
      })
      .from(schema.users)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(whereClause)
      .orderBy(schema.users.lastName, schema.users.firstName);

    // Phase 103 (R10, D-09): 4-state label mapping for the export 'Estado'
    // column. NULL (staff) is filtered out by role='member' above; defensive
    // empty-string fallback preserved.
    const STATUS_LABELS: Record<string, string> = {
      freemium: "Freemium",
      prueba: "En Prueba",
      activo: "Activo",
      inactivo: "Inactivo",
      wellhub: "Wellhub",
    };

    return rows.map((r) => ({
      nombre: `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim(),
      email: r.email,
      dni: r.dni ?? "",
      telefono: r.phone ?? "",
      sucursal: r.branchName,
      nivel: r.level.charAt(0).toUpperCase() + r.level.slice(1),
      plan: r.planName ?? "Sin plan",
      // Fase 204 D-08: sufijo " · Wellhub" cuando la marca es visible y el
      // estado no es ya 'wellhub' (visitante = "Wellhub", ex-alumno = "Inactivo
      // · Wellhub"). Con marca visible se rotula el estado efectivo.
      estado: (() => {
        const baseStatus = r.showWellhubLabel ? r.effectiveStatus : r.status;
        const base = baseStatus ? (STATUS_LABELS[baseStatus] ?? "") : "";
        if (Boolean(r.showWellhubLabel) && baseStatus !== "wellhub") {
          return base ? `${base} · Wellhub` : "Wellhub";
        }
        return base;
      })(),
      vencimientoSuscripcion: r.endDate ?? "",
      fechaNacimiento: r.dateOfBirth ?? "",
      direccion: r.address ?? "",
    }));
  }

  /**
   * Filas del export mensual de domiciliación bancaria (España): socios de
   * sedes ES con sus datos SEPA, para el archivo que se le pasa al banco.
   *
   * "Activo" se computa con activeMemberExists (EXISTS vivo sobre
   * subscriptions), NO con users.status — la columna driftea (fantasmas
   * 2026-05-26) y un socio dado de baja no puede colarse en el débito
   * bancario del mes.
   *
   * Fase 173-19 (ADO-02, T-173-19-02): `users`/`branches`/`user_sepa_details`
   * (los IBANs, el dato más sensible del export) quedan scopeados. NOTA:
   * `activeMemberExists` (`shared/active-member.ts`) es un helper compartido
   * con reports/advanced-finance que NO recibe `ctx` — su `EXISTS` correlaciona
   * por `s.user_id = users.id` (un id de usuario es de UN solo gimnasio), así
   * que no hay fuga cross-tenant real, pero tampoco nombra el gimnasio. Darle
   * `ctx` es un cambio de firma que toca módulos fuera de `members` (D-02,
   * cirugía mínima) — queda documentado, no arreglado acá.
   */
  async exportSepaMembers(
    ctx: TenantContext,
    params: {
      branchId?: number;
      status?: "activo" | "todos";
    },
  ): Promise<SepaExportRow[]> {
    const conditions: SQL[] = [
      tenantWhere(schema.users, ctx),
      eq(schema.users.role, "member"),
      isNull(schema.users.deletedAt),
      eq(schema.branches.country, "ES"),
    ];

    if (params.branchId !== undefined) {
      conditions.push(eq(schema.users.branchId, params.branchId));
    }

    // Default 'activo': el archivo del banco es solo de socios con cuota
    // vigente. 'todos' queda para control/auditoría de datos cargados.
    if (params.status !== "todos") {
      conditions.push(activeMemberExists(schema.users.id, ctx));
    }

    // Fase 173-19: `sp.tenant_id`/`s.tenant_id` inline.
    // Fase 194 D-03/D-25: la sub que se exporta es la MEMBRESÍA vigente
    // (`membershipInEffectSql`: active/paused, arrancada, no vencida y de un plan
    // que NO es `is_trial`), nunca el acceso de una invitación. Plan, importe y
    // moneda salen de la MISMA sub: un solo FROM/WHERE/ORDER compartido por las
    // tres subqueries escalares (MySQL no devuelve 2 columnas desde un escalar;
    // el `s.id DESC` desempata dos subs creadas en el mismo segundo para que las
    // tres elijan siempre la misma fila).
    const currentMembershipFrom = sql`FROM subscriptions s
      JOIN subscription_plans sp ON sp.id = s.plan_id AND sp.tenant_id = ${ctx.tenantId}
      WHERE s.user_id = users.id AND s.tenant_id = ${ctx.tenantId} AND ${membershipInEffectSql("s")}
      ORDER BY s.created_at DESC, s.id DESC LIMIT 1`;
    const planNameSubquery = sql<
      string | null
    >`(SELECT sp.name ${currentMembershipFrom})`;
    const amountSubquery = sql<
      number | null
    >`(SELECT s.price_paid ${currentMembershipFrom})`;
    const currencySubquery = sql<
      string | null
    >`(SELECT s.currency ${currentMembershipFrom})`;

    const rows = await this.db
      .select({
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        email: schema.users.email,
        branchName: schema.branches.name,
        planName: planNameSubquery,
        amount: amountSubquery,
        currency: currencySubquery,
        debtorName: schema.userSepaDetails.debtorName,
        nif: schema.userSepaDetails.nif,
        iban: schema.userSepaDetails.iban,
        address: schema.userSepaDetails.address,
        postalCode: schema.userSepaDetails.postalCode,
        city: schema.userSepaDetails.city,
        country: schema.userSepaDetails.country,
        stopFrom: schema.userSepaDetails.stopFrom,
        branchTimezone: schema.branches.timezone,
      })
      .from(schema.users)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      // Fase 173-19 (T-173-19-04): LEFT JOIN — filtro en el ON. En el WHERE
      // convertiría el LEFT en INNER y un socio sin domiciliación cargada
      // desaparecería del export en vez de figurar con los campos SEPA vacíos.
      .leftJoin(
        schema.userSepaDetails,
        and(
          tenantWhere(schema.userSepaDetails, ctx),
          eq(schema.userSepaDetails.userId, schema.users.id),
        ),
      )
      .where(and(...conditions))
      .orderBy(schema.users.lastName, schema.users.firstName);

    const now = new Date();
    return rows.map((r) => ({
      socio: `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim(),
      email: r.email ?? "",
      plan: r.planName ?? "Sin plan",
      // Fase 194 D-25: importe registrado por el sistema (descuento incluido).
      amount: r.amount === null ? null : Number(r.amount),
      currency: r.currency,
      sucursal: r.branchName,
      deudor: r.debtorName ?? "",
      nif: r.nif ?? "",
      iban: r.iban ?? "",
      direccion: r.address ?? "",
      codigoPostal: r.postalCode ?? "",
      poblacion: r.city ?? "",
      pais: r.country ?? "",
      ...sepaExportFlags({
        iban: r.iban,
        debtorName: r.debtorName,
        stopFromMonth: sepaStopFromMonth(r.stopFrom),
        // Mes en curso en la sede: el archivo se arma para el mes del banco
        // de esa sede, no el de UTC (de noche el 31 sería ya el mes siguiente).
        currentMonth: todayInTz(r.branchTimezone, now).slice(0, 7),
      }),
    }));
  }

  // ─── Notes ─────────────────────────────────────────────────────────────

  /**
   * List notes for a user, ordered by most recent first.
   * Joins author info for display.
   *
   * Fase 173-19 (T-173-19-01): `tenantWhere` inline — una nota de otro
   * gimnasio (o su autor) tiene que verse EXACTO igual que si no existiera.
   */
  async getNotes(ctx: TenantContext, userId: number): Promise<MemberNote[]> {
    // Alias for author table
    const authorUsers = schema.users;

    const rows = await this.db
      .select({
        id: schema.memberNotes.id,
        userId: schema.memberNotes.userId,
        authorId: schema.memberNotes.authorId,
        authorFirstName: authorUsers.firstName,
        authorLastName: authorUsers.lastName,
        content: schema.memberNotes.content,
        createdAt: schema.memberNotes.createdAt,
        updatedAt: schema.memberNotes.updatedAt,
      })
      .from(schema.memberNotes)
      .innerJoin(
        authorUsers,
        and(
          tenantWhere(authorUsers, ctx),
          eq(authorUsers.id, schema.memberNotes.authorId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.memberNotes, ctx),
          eq(schema.memberNotes.userId, userId),
        ),
      )
      // Fase 173-19 (Rule 1): `id` DESC como desempate — `created_at` es un
      // `timestamp` sin fracción de segundo, así que dos notas creadas en el
      // mismo segundo empatan y el orden entre ellas dejaba de ser el de
      // inserción en cuanto el JOIN cambiaba de forma (el INNER JOIN scopeado
      // de 173-19 alteró el plan y expuso el empate). `id` autoincremental
      // hace el "más reciente primero" determinístico sin depender del plan.
      .orderBy(desc(schema.memberNotes.createdAt), desc(schema.memberNotes.id));

    return rows.map((r) => ({
      id: r.id,
      userId: r.userId,
      authorId: r.authorId,
      authorName: [r.authorFirstName, r.authorLastName]
        .filter(Boolean)
        .join(" "),
      content: r.content,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  /**
   * Create a note on a member profile.
   */
  async createNote(
    ctx: TenantContext,
    authorId: number,
    input: CreateNoteInput,
  ): Promise<MemberNote> {
    // Fase 173 (T-173-18-06): verificar que el socio sea del gimnasio ANTES
    // de escribirle una nota — sin esto, una nota puede quedar colgando de un
    // socio ajeno. Mismo contrato de rechazo que el resto (D-06): socio ajeno
    // = socio inexistente.
    const [ownMember] = await this.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(
        and(tenantWhere(schema.users, ctx), eq(schema.users.id, input.userId)),
      )
      .limit(1);
    if (!ownMember) {
      throw new NotFoundError("Alumno no encontrado");
    }

    const result = await this.db.insert(schema.memberNotes).values(
      tenantValues(ctx, {
        userId: input.userId,
        authorId,
        content: input.content,
      }),
    );

    const noteId = Number(result[0].insertId);
    const notes = await this.getNotes(ctx, input.userId);
    const note = notes.find((n) => n.id === noteId);

    if (!note) {
      throw new Error("Failed to retrieve newly created note");
    }

    return note;
  }

  /**
   * Update note content.
   */
  async updateNote(
    ctx: TenantContext,
    noteId: number,
    input: UpdateNoteInput,
  ): Promise<MemberNote | null> {
    // Fase 173 (T-173-18-06): `tenantWhere` inline — una nota de otro
    // gimnasio tiene que verse EXACTO igual que una inexistente.
    const [existing] = await this.db
      .select({
        id: schema.memberNotes.id,
        userId: schema.memberNotes.userId,
      })
      .from(schema.memberNotes)
      .where(
        and(
          tenantWhere(schema.memberNotes, ctx),
          eq(schema.memberNotes.id, noteId),
        ),
      );

    if (!existing) return null;

    await this.db
      .update(schema.memberNotes)
      .set({ content: input.content })
      .where(
        and(
          tenantWhere(schema.memberNotes, ctx),
          eq(schema.memberNotes.id, noteId),
        ),
      );

    const notes = await this.getNotes(ctx, existing.userId);
    return notes.find((n) => n.id === noteId) ?? null;
  }

  /**
   * Delete a note.
   */
  async deleteNote(ctx: TenantContext, noteId: number): Promise<boolean> {
    // Fase 173 (T-173-18-06): `tenantWhere` inline — mismo criterio que
    // updateNote.
    const [existing] = await this.db
      .select({ id: schema.memberNotes.id })
      .from(schema.memberNotes)
      .where(
        and(
          tenantWhere(schema.memberNotes, ctx),
          eq(schema.memberNotes.id, noteId),
        ),
      );

    if (!existing) return false;

    await this.db
      .delete(schema.memberNotes)
      .where(
        and(
          tenantWhere(schema.memberNotes, ctx),
          eq(schema.memberNotes.id, noteId),
        ),
      );

    return true;
  }

  /**
   * Check if a user can edit/delete a note.
   * Authors can edit their own notes; admin/owner can edit/delete any.
   */
  canEditNote(noteAuthorId: number, userId: number, userRole: string): boolean {
    if (userRole === "admin" || userRole === "owner") return true;
    return noteAuthorId === userId;
  }

  // ─── Session Level Counts (Phase 99 R11) ───────────────────────────────

  /**
   * Return per-level session completion counts for a member over the last
   * `days` days. Only levels with count > 0 are returned. Order is not
   * guaranteed and is not asserted by the client.
   *
   * Fase 173-19 (T-173-19-01): `tenantWhere` inline — es un agregado sobre
   * una sola tabla del módulo, un filtro alcanza.
   */
  async getSessionLevelCounts(
    ctx: TenantContext,
    userId: number,
    days: number,
  ): Promise<Array<{ level: TrainingLevel; count: number }>> {
    const since = new Date(Date.now() - days * 86400000)
      .toISOString()
      .slice(0, 10);

    const rows = await this.db
      .select({
        level: schema.completedSessions.sessionLevel,
        count: sql<number>`COUNT(*)`.as("count"),
      })
      .from(schema.completedSessions)
      .where(
        and(
          tenantWhere(schema.completedSessions, ctx),
          eq(schema.completedSessions.userId, userId),
          gte(schema.completedSessions.date, since),
        ),
      )
      .groupBy(schema.completedSessions.sessionLevel);

    return rows
      .map((r) => ({ level: r.level as TrainingLevel, count: Number(r.count) }))
      .filter((r) => r.count > 0);
  }
}

// ─── Domiciliación: "dejar de domiciliar desde" ─────────────────────────

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
] as const;

/** DATE guardado ("YYYY-MM-01") → mes "YYYY-MM" que ve la API. */
export function sepaStopFromMonth(stored: string | null): string | null {
  return stored ? stored.slice(0, 7) : null;
}

/** "2026-12" → "diciembre 2026". */
function mesLegible(month: string): string {
  const [year, mm] = month.split("-");
  return `${MESES[Number(mm) - 1]} ${year}`;
}

/**
 * Marca y motivo de una fila del export de domiciliación.
 *
 * En rojo si el banco la rechazaría (falta IBAN o titular) o si ya llegó el
 * mes desde el que el socio deja de domiciliarse. Si ese mes todavía no llegó,
 * la fila NO va en rojo pero la observación ya lo avisa: el archivo de fin de
 * mes a veces se arma unos días antes del débito del mes siguiente.
 * Comparar "YYYY-MM" como texto es seguro (ancho fijo, mismo orden).
 */
export function sepaExportFlags(params: {
  iban: string | null;
  debtorName: string | null;
  stopFromMonth: string | null;
  currentMonth: string;
}): { observacion: string; enRojo: boolean } {
  const motivos: string[] = [];
  const faltaIban = !params.iban;
  const faltaTitular = !params.debtorName;
  if (faltaIban && faltaTitular) motivos.push("Falta IBAN y titular");
  else if (faltaIban) motivos.push("Falta IBAN");
  else if (faltaTitular) motivos.push("Falta titular");

  let bajaVigente = false;
  if (params.stopFromMonth) {
    bajaVigente = params.stopFromMonth <= params.currentMonth;
    const mes = mesLegible(params.stopFromMonth);
    motivos.push(
      bajaVigente
        ? `No domiciliar desde ${mes}`
        : `Deja de domiciliarse desde ${mes}`,
    );
  }

  return {
    observacion: motivos.join(" · "),
    enRojo: faltaIban || faltaTitular || bajaVigente,
  };
}
