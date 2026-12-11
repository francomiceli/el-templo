/**
 * Reports Service
 *
 * Query methods for access log, charge history, expiring memberships,
 * and inactive members reports. All data is read-only.
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import { alias } from "drizzle-orm/mysql-core";
import {
  eq,
  and,
  gt,
  gte,
  desc,
  lte,
  sql,
  isNull,
  isNotNull,
  inArray,
  type SQL,
} from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import { csvEscape } from "../shared/csv";
import * as schema from "../../db/schema";
import { firmMoneySqlFor } from "../finance/firm-money";
import { upsertDebtManagement } from "../finance/debt-management-upsert";
import { buildMemberNameSearchCondition } from "../shared/member-search";
import { activeMemberExists } from "../shared/active-member";
import { notTrialPlanSql } from "../shared/membership";
import { WELLHUB_ATTENDANCE_SOURCES } from "../shared/wellhub-sources";
import { ForbiddenError, NotFoundError } from "../shared/errors";
import { assertBranchInEnforcedScope } from "../shared/branch-access";
import { tenantWhere, type TenantContext } from "../shared/tenant";
import { runReassignMultibranch } from "../../jobs/reassign-multibranch";
// Atribución de profe por roster: misma regla que usan las puntuaciones.
import {
  RosterAttributionIndex,
  isoWeekStart,
} from "../ratings/roster-attribution";
import { buildClassDateTime } from "../shared/date-utils";
import { normalizePhoneE164 } from "../shared/phone";
import { SettingsService } from "../settings/service";
import {
  canRescheduleAtDepth,
  computeNextAction,
  deriveSessionStatus,
  resolveActiveShiftEnd,
  type TrialCadenceSession,
  type TrialMessageCode,
  type TrialNextAction,
  type TrialShiftConfig,
} from "./trial-cadence";
import type {
  AccessReportFilters,
  AccessReportRow,
  BucketTotals,
  ChargeReportFilters,
  ChargeReportPaymentMethod,
  ChargeReportRow,
  DebtBucket,
  DebtManagementStatus,
  DebtManagementUpdateInput,
  DebtTotalsByStatus,
  DebtManagementView,
  ExpiredMemberRow,
  ExpiredMembersFilters,
  ExpiredMembersResult,
  ExpiringReportFilters,
  ExpiringReportRow,
  InactiveReportFilters,
  InactiveReportRow,
  MultibranchReassignmentPreview,
  MultibranchReassignmentRow,
  OutstandingBalanceRow,
  OutstandingBalancesFilters,
  OutstandingBalancesResult,
  PaginatedResult,
  TrialConversionFilters,
  TrialConversionReport,
  TrialFollowupSummary,
  TrialLostReason,
  TrialRescheduleLinkedSession,
  TrialSessionKpis,
  TrialSessionTally,
  TrialSessionsFilters,
  TrialSessionsReport,
  TrialSessionsRow,
  TrialShiftsRow,
} from "./types";

/**
 * Cadencia de mensajes en Sesiones de Prueba (brief Nacho, 2026-09-26): cap de
 * seguridad para el fetch SIN paginar en SQL (ver docblock de
 * `getTrialSessionsReport`). Mismo espíritu que el `HARD_CAP` de
 * `exportTrialSessions` — un gimnasio no genera decenas de miles de sesiones
 * de prueba activas/recientes a la vez.
 */
const TRIAL_SESSIONS_FETCH_CAP = 5000;

/** Una fila cruda del reporte de sesiones de prueba, antes de derivar. */
interface TrialSessionRawRow {
  booking_id: number;
  user_id: number;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  booking_date: string | Date;
  booked_at: string | Date;
  booking_status: string;
  start_time: string;
  end_time: string;
  branch_id: number;
  branch_name: string;
  branch_timezone: string;
  branch_country: string;
  trial_morning_start: string;
  trial_morning_end: string;
  trial_afternoon_start: string;
  trial_afternoon_end: string;
  attendance_id: number | null;
  lead_status: "en_seguimiento" | "ganado" | "perdido" | null;
  lead_notes: string | null;
  purchased_plan_id: number | null;
  purchased_plan_name: string | null;
  converted_at: string | Date | null;
  creator_id: number | null;
  creator_first_name: string | null;
  creator_last_name: string | null;
  lead_status_source: "auto" | "manual" | null;
  booking_source: string | null;
  trial_followup_started_at: string | Date | null;
  reschedules: number | string;
  followup_id: number | null;
  m1_sent_at: string | Date | null;
  m1_sent_by: number | null;
  m1_sent_by_first_name: string | null;
  m1_sent_by_last_name: string | null;
  m2_kind: "venta" | "reagenda" | null;
  m2_sent_at: string | Date | null;
  m2_sent_by: number | null;
  m2_sent_by_first_name: string | null;
  m2_sent_by_last_name: string | null;
  m3_sent_at: string | Date | null;
  m3_sent_by: number | null;
  m3_sent_by_first_name: string | null;
  m3_sent_by_last_name: string | null;
  responded_at: string | Date | null;
  responded_by: number | null;
  responded_by_first_name: string | null;
  responded_by_last_name: string | null;
  lost_reason: TrialLostReason | null;
  lost_note: string | null;
  rescheduled_from_booking_id: number | null;
}

/**
 * `TrialSessionsRow` + `isPendingThisShift` — campo interno usado por el
 * filtro `pendingThisShift` y por `computeTrialSessionKpis`, despojado antes
 * de responder (ver `getTrialSessionsReport`/`getTrialSessionRowByBookingId`).
 */
type TrialSessionRowInternal = TrialSessionsRow & {
  isPendingThisShift: boolean;
};

/** `string|Date` (columna timestamp de MySQL) a `Date`. */
function toDate(v: string | Date): Date {
  if (v instanceof Date) return v;
  return new Date(v.replace(" ", "T") + "Z");
}

/** Igual que {@link toDate}, pasando por `null`. */
function toDateOrNull(v: string | Date | null): Date | null {
  return v === null ? null : toDate(v);
}

/**
 * KPIs de Sesiones de Prueba — embudo Reservas → Asistieron → Compraron
 * (feedback Nacho 2026-09-28, reemplaza a pendientes/total/recuperación del
 * brief §9). Se calculan sobre el set filtrado por SQL (sede, período,
 * turno, origen, búsqueda...) pero ANTES de los filtros de Estado /
 * "pendientes de este turno", para que filtrar la tabla no deforme el embudo
 * (mismo espíritu que `RenewalsService` → `computeKpis`: "sobre el set
 * filtrado por sede+período").
 *
 * Grano: 1 reserva = 1 persona en el período. Las sesiones ancestro de una
 * reagenda (`sessionStatus === "reagendada"`) no cuentan — la persona cuenta
 * una sola vez, en la última sesión de su cadena. Así una reagenda anticipada
 * (booking cancelado, sin presente) no suma una "reserva que faltó".
 *
 * Los porcentajes usan solo sesiones cuya clase YA TERMINÓ (`attended` no
 * null), así un período que incluye días futuros no hunde el % de asistencia.
 * `attended` es el hecho CRUDO de asistencia (ver `deriveSessionStatus`): una
 * sesión que derivó a "Perdida" por faltar a la última reagenda permitida
 * sigue contando como no asistida.
 *
 *   - % Asistencia       = asistieron / reservas ya ocurridas
 *   - % Cierre           = compraron CON asistencia / asistieron
 *   - % Conversión total = compraron (clase ya ocurrida) / reservas ya ocurridas
 */
function computeTrialSessionKpis(
  rows: TrialSessionRowInternal[],
): TrialSessionKpis {
  return kpisFromTally(tallyTrialSessions(rows));
}

/**
 * Cuenta crudo el embudo de Sesiones de Prueba (primera mitad de
 * `computeTrialSessionKpis`, ver ahí las reglas de grano y de "clase ya
 * ocurrida"). Separado para que el Tablero semanal (fase 206) pueda sumar
 * conteos de varias sedes y recalcular los porcentajes con
 * {@link kpisFromTally}.
 */
function tallyTrialSessions(
  rows: TrialSessionRowInternal[],
): TrialSessionTally {
  let reservations = 0;
  let occurred = 0;
  let attended = 0;
  let purchased = 0;
  let purchasedOccurred = 0;
  let purchasedAttended = 0;
  let pendingThisShift = 0;

  for (const r of rows) {
    if (r.isPendingThisShift) pendingThisShift += 1;
    if (r.sessionStatus === "reagendada") continue;

    reservations += 1;
    const isPurchased = r.sessionStatus === "ganada";
    if (isPurchased) purchased += 1;
    if (r.attended === null) continue;

    occurred += 1;
    if (isPurchased) purchasedOccurred += 1;
    if (r.attended === "si") {
      attended += 1;
      if (isPurchased) purchasedAttended += 1;
    }
  }

  return {
    pendingThisShift,
    reservations,
    occurred,
    attended,
    purchased,
    purchasedOccurred,
    purchasedAttended,
  };
}

/**
 * Deriva los KPIs (con los porcentajes) desde conteos crudos. Única copia de
 * las fórmulas del embudo (D-26): % Asistencia = asistieron / ocurridas,
 * % Cierre = compraron con asistencia / asistieron, % Conversión total =
 * compraron (ocurridas) / ocurridas. `null` si el denominador es 0.
 */
export function kpisFromTally(t: TrialSessionTally): TrialSessionKpis {
  const pct = (num: number, den: number): number | null =>
    den === 0 ? null : (num / den) * 100;

  return {
    pendingThisShift: t.pendingThisShift,
    reservations: t.reservations,
    attended: t.attended,
    purchased: t.purchased,
    attendanceRate: pct(t.attended, t.occurred),
    closeRate: pct(t.purchasedAttended, t.attended),
    totalConversionRate: pct(t.purchasedOccurred, t.occurred),
  };
}

const DAY_LABELS: Record<number, string> = {
  1: "Lun",
  2: "Mar",
  3: "Mie",
  4: "Jue",
  5: "Vie",
  6: "Sab",
};

/**
 * Median of a pre-sorted numeric array. Returns null for empty input.
 * Used by the trial-conversion report for days-to-convert.
 */
function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

// =============================================================================
// CAJA-03 — Outstanding balances (Deudas) helpers
// =============================================================================

const MS_PER_DAY_OB = 1000 * 60 * 60 * 24;

const MONTHS_ES_OB = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/**
 * ageInDays = días transcurridos desde una fecha `YYYY-MM-DD`, clamp en 0 si es
 * futura. Computado en JS — no vía SQL DATEDIFF — para que el clamp sea portable
 * y no derive con el timezone de la sesión de DB.
 *
 * La fecha de referencia es la de CREACIÓN de la deuda (`balances.createdAt`),
 * no el devengo del plan (`subscriptions.startDate`): un plan `scheduled` a
 * futuro tiene devengo por delante y clampearía a 0, ocultando una deuda que ya
 * lleva días viva. Ver {@link debtCreationDateOB}.
 */
function computeAgeInDaysOB(referenceDate: string): number {
  return Math.max(0, daysSinceDateOB(referenceDate));
}

/**
 * Días entre una fecha `YYYY-MM-DD` y hoy, SIN clamp: negativo si la fecha es
 * futura. Mismo "hoy" y misma cuenta que la antigüedad, para que las dos
 * columnas del reporte cuenten igual.
 */
function daysSinceDateOB(referenceDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const ref = new Date(referenceDate + "T00:00:00");
  return Math.floor((today.getTime() - ref.getTime()) / MS_PER_DAY_OB);
}

/**
 * Porción fecha (`YYYY-MM-DD`) de `balances.createdAt` — la fecha de creación
 * real de la deuda, base de la antigüedad del Reporte Deudas.
 */
function debtCreationDateOB(balanceCreatedAt: Date | string): string {
  const created =
    balanceCreatedAt instanceof Date
      ? balanceCreatedAt
      : new Date(balanceCreatedAt);
  return created.toISOString().slice(0, 10);
}

/** D-05 bucket boundaries (closed intervals). */
function computeBucketOB(ageInDays: number): DebtBucket {
  if (ageInDays <= 5) return "0-5";
  if (ageInDays <= 10) return "6-10";
  if (ageInDays <= 15) return "11-15";
  return "15+";
}

/**
 * Estado efectivo de una gestión de deuda en JS: una deuda sin fila en
 * `debt_management` (LEFT JOIN -> NULL) es 'activa'. Es la MISMA regla que
 * `ReportsService.effectiveDebtStatusSQL` (`COALESCE(status, 'activa')`): si
 * una cambia, la otra tiene que cambiar con ella.
 */
function effectiveDebtStatus(
  dmStatus: DebtManagementStatus | null,
): DebtManagementStatus {
  return dmStatus ?? "activa";
}

function emptyBucketTotals(): BucketTotals {
  return { "0-5": 0, "6-10": 0, "11-15": 0, "15+": 0 };
}

// =============================================================================
// Trial Sessions Report (Phase 114-05) — pure helpers
// =============================================================================

const MS_PER_DAY_TS = 1000 * 60 * 60 * 24;

/** Trim and join two nullable name parts with a single space. */
function trimJoin(a: string | null, b: string | null): string {
  return `${a ?? ""} ${b ?? ""}`.trim();
}

/** Today as ISO YYYY-MM-DD (UTC day boundary). */
function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/** Normalize a DB date column value (string or Date) to ISO YYYY-MM-DD. */
function normalizeISODate(v: string | Date): string {
  if (typeof v === "string") return v.slice(0, 10);
  return v.toISOString().slice(0, 10);
}

/**
 * Normalize a DB timestamp column (string or Date, possibly null) to a full ISO
 * string, or null. Unlike normalizeISODate, keeps the time part (the followup
 * marker cares about the moment, not just the day).
 */
function normalizeISOTimestamp(v: string | Date | null): string | null {
  if (v === null) return null;
  if (typeof v === "string")
    return new Date(v.replace(" ", "T") + "Z").toISOString();
  return v.toISOString();
}

/** floor((b - a) / 1day) for two ISO YYYY-MM-DD strings (UTC day). */
function daysBetweenISO(a: string, b: string): number {
  const aMs = new Date(a + "T00:00:00Z").getTime();
  const bMs = new Date(b + "T00:00:00Z").getTime();
  return Math.floor((bMs - aMs) / MS_PER_DAY_TS);
}

/**
 * D-14 — ISO week range Monday..Sunday for a YYYY-MM-DD date.
 * Returned as "YYYY-MM-DD --- YYYY-MM-DD". Manual UTC arithmetic — no
 * date-fns (per CLAUDE.md / user memory: never install deps without asking).
 */
function isoWeekRange(iso: string): string {
  const d = new Date(iso + "T00:00:00Z");
  const dow = d.getUTCDay(); // 0=Sun..6=Sat
  // Map to ISO Mon=1..Sun=7. Offset to Monday: (dow === 0 ? -6 : 1 - dow).
  const offsetToMon = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(d.getTime() + offsetToMon * MS_PER_DAY_TS);
  const sunday = new Date(monday.getTime() + 6 * MS_PER_DAY_TS);
  return `${monday.toISOString().slice(0, 10)} --- ${sunday.toISOString().slice(0, 10)}`;
}

/** D-05 — DD/MM/YYYY from a YYYY-MM-DD ISO string. */
function isoToDDMMYYYY(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

/** Spanish display label for the D-09 effective lead status. */
function leadStatusLabelES(s: "en_seguimiento" | "ganado" | "perdido"): string {
  if (s === "en_seguimiento") return "En seguimiento";
  if (s === "ganado") return "Ganado";
  return "Perdido";
}

/** Date portion (ISO YYYY-MM-DD) of a Date | string timestamp column value. */
function isoDatePortionOB(value: Date | string): string {
  const d = value instanceof Date ? value : new Date(value);
  return d.toISOString().slice(0, 10);
}

/**
 * D-05/D-06 + Phase 153 (DEUDA-01/02/03): derive every computed field of an
 * outstanding-balances row from existing data (no migration). Single source of
 * truth shared by getOutstandingBalances, its bucketTotals scan and
 * exportOutstandingBalances so the JSON listing and the Excel export never
 * drift.
 *
 * Returned superset (the historical `{ effectiveDate, conceptLabel }` is kept
 * so pre-153 call sites — the bucketTotals scans — keep working unchanged):
 * - effectiveDate: subscription rows → subscriptions.startDate; debt_balance /
 *   orphaned rows → balances.createdAt (date portion). Drives aging.
 * - conceptLabel: legacy "Mensualidad <Mes> <Año> — <PlanName>" /
 *   "Saldo a regularizar" wording (unchanged; still rendered by old consumers).
 * - reasonLabel (DEUDA-02): "Cuota <PlanName>" for subscription debts;
 *   "Sin plan"/"Otro" derived from the origin advance_payment miscReason for
 *   cobros sueltos; "Saldo a regularizar" for orphaned debt_balance rows.
 * - periodStart/periodEnd (DEUDA-03): subscription cycle range; null for
 *   debt_balance rows.
 * - registeredAt (DEUDA-01): balances.createdAt date portion, for EVERY row.
 * - notes (D-11): free-text note of the origin transaction (debt_balance with
 *   origin only); null otherwise.
 *
 * `subscriptionEndDate`, `miscReason` and `transactionNotes` are optional so
 * the bucketTotals scans (which only need effectiveDate) can call this without
 * projecting the extra columns.
 */
function deriveEffectiveDateAndLabelOB(input: {
  targetKind: "subscription" | "debt_balance";
  targetId: number;
  subscriptionStartDate: string | null;
  planName: string | null;
  balanceCreatedAt: Date | string;
  subscriptionEndDate?: string | null;
  miscReason?: string | null;
  transactionNotes?: string | null;
}): {
  effectiveDate: string;
  conceptLabel: string;
  reasonLabel: string;
  periodStart: string | null;
  periodEnd: string | null;
  registeredAt: string;
  notes: string | null;
} {
  // DEUDA-01: registration date = balances.createdAt, independent of origin.
  const registeredAt = isoDatePortionOB(input.balanceCreatedAt);

  if (
    input.targetKind === "subscription" &&
    input.subscriptionStartDate !== null
  ) {
    const effectiveDate = input.subscriptionStartDate;
    const d = new Date(effectiveDate + "T00:00:00");
    const month = MONTHS_ES_OB[d.getMonth()] ?? "";
    const year = d.getFullYear();
    const conceptLabel = `Mensualidad ${month} ${year} — ${input.planName ?? "Plan"}`;
    // DEUDA-02: "Cuota <PlanName>" (fallback "Cuota" when the plan name is
    // missing). DEUDA-03: cycle range = subscription start/end (end may be null).
    const reasonLabel = input.planName ? `Cuota ${input.planName}` : "Cuota";
    return {
      effectiveDate,
      conceptLabel,
      reasonLabel,
      periodStart: input.subscriptionStartDate,
      periodEnd: input.subscriptionEndDate ?? null,
      registeredAt,
      notes: null,
    };
  }

  // debt_balance (cobro suelto) or orphaned subscription row.
  const effectiveDate = registeredAt;
  const miscReason = input.miscReason ?? null;
  // DEUDA-02: derive the motivo from the origin advance_payment miscReason.
  let reasonLabel: string;
  let notes: string | null;
  if (miscReason === "sin_plan") {
    reasonLabel = "Sin plan";
    notes = input.transactionNotes ?? null;
  } else if (miscReason === "otro") {
    reasonLabel = "Otro";
    notes = input.transactionNotes ?? null;
  } else {
    // No resolvable origin transaction (orphaned data): keep the legacy wording.
    reasonLabel = "Saldo a regularizar";
    notes = null;
  }
  return {
    effectiveDate,
    conceptLabel: "Saldo a regularizar",
    reasonLabel,
    periodStart: null,
    periodEnd: null,
    registeredAt,
    notes,
  };
}

/**
 * Etiqueta visible de cada fuente del log de accesos (xlsx; Fase 204, D-14). Un
 * solo mapa para todo sitio que rotule la fuente: las visitas Wellhub ya no salen
 * como "Manual".
 */
export const ACCESS_SOURCE_LABELS: Record<AccessReportRow["source"], string> = {
  qr: "QR",
  manual: "Manual",
  wellhub: "Wellhub",
  wellhub_manual: "Wellhub (a mano)",
};

export class ReportsService {
  private settingsService: SettingsService;

  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
  ) {
    // Facade (CLAUDE.md §Patterns): los parámetros de la cadencia de Sesiones
    // de Prueba (`trials.*` en system_settings) son responsabilidad de
    // `SettingsService` — este módulo no duplica esa lógica.
    this.settingsService = new SettingsService(db, log);
  }

  // ─── Recategorización multisucursal (preview del cron) ─────────────────────

  /**
   * Simula el cron de recategorización multisucursal en modo dry-run (NO
   * escribe) y calcula cuándo corre el próximo. Alimenta el banner de Reportes.
   * El cron corre el 1° de cada mes a las 04:00 AR (UTC-3, sin DST) → 07:00 UTC.
   */
  async getMultibranchReassignmentPreview(): Promise<MultibranchReassignmentPreview> {
    const res = await runReassignMultibranch(this.db, { dryRun: true });

    const now = new Date();
    const nextRun = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1, 7, 0, 0),
    );
    const daysUntil = Math.ceil(
      (nextRun.getTime() - now.getTime()) / (24 * 60 * 60 * 1000),
    );

    return {
      nextRunAt: nextRun.toISOString(),
      daysUntil,
      candidates: res.candidates,
      wouldReassign: res.changes.length,
    };
  }

  /**
   * Histórico de recategorizaciones multisucursal de los últimos `months` meses
   * (`branch_reassignments`, mig 0334), más nuevas primero. Una sola query con
   * joins (alumno + sede origen + sede destino), todo por gimnasio.
   *
   * `country` (solo roles no owner): acota a las recategorizaciones cuya sede
   * destino es de ese país — mismo criterio que el resto de los reportes.
   */
  async getMultibranchReassignments(
    ctx: TenantContext,
    opts: { months: number; country?: "AR" | "ES" },
  ): Promise<MultibranchReassignmentRow[]> {
    const fromBranch = alias(schema.branches, "from_branch");
    const toBranch = alias(schema.branches, "to_branch");

    const since = new Date();
    since.setUTCMonth(since.getUTCMonth() - opts.months);

    const conditions = [
      tenantWhere(schema.branchReassignments, ctx),
      gte(schema.branchReassignments.reassignedAt, since),
    ];
    if (opts.country !== undefined) {
      conditions.push(eq(toBranch.country, opts.country));
    }

    const rows = await this.db
      .select({
        id: schema.branchReassignments.id,
        memberId: schema.branchReassignments.memberId,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        fromBranchId: schema.branchReassignments.fromBranchId,
        fromBranchName: fromBranch.name,
        toBranchId: schema.branchReassignments.toBranchId,
        toBranchName: toBranch.name,
        toBranchAttendances: schema.branchReassignments.toBranchAttendances,
        totalAttendances: schema.branchReassignments.totalAttendances,
        source: schema.branchReassignments.source,
        reassignedAt: schema.branchReassignments.reassignedAt,
      })
      .from(schema.branchReassignments)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.branchReassignments.memberId),
        ),
      )
      .innerJoin(
        toBranch,
        and(
          tenantWhere(toBranch, ctx),
          eq(toBranch.id, schema.branchReassignments.toBranchId),
        ),
      )
      .leftJoin(
        fromBranch,
        and(
          tenantWhere(fromBranch, ctx),
          eq(fromBranch.id, schema.branchReassignments.fromBranchId),
        ),
      )
      .where(and(...conditions))
      .orderBy(
        desc(schema.branchReassignments.reassignedAt),
        desc(schema.branchReassignments.id),
      );

    return rows.map((r) => ({
      id: r.id,
      memberId: r.memberId,
      memberName: `${r.firstName} ${r.lastName}`.trim(),
      fromBranchId: r.fromBranchId,
      fromBranchName: r.fromBranchName,
      toBranchId: r.toBranchId,
      toBranchName: r.toBranchName,
      toBranchAttendances: r.toBranchAttendances,
      totalAttendances: r.totalAttendances,
      source: r.source,
      reassignedAt: r.reassignedAt.toISOString(),
    }));
  }

  // ─── Access Log ───────────────────────────────────────────────────────────

  async getAccessLog(
    ctx: TenantContext,
    filters: AccessReportFilters,
  ): Promise<PaginatedResult<AccessReportRow>> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const offset = (page - 1) * limit;

    const conditions = this.buildAccessConditions(ctx, filters);

    // Count total
    // NOTE: join on branches already present; buildAccessConditions may emit
    // `branches.country = ?` so the join must remain on both count + select.
    const [countResult] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.attendance)
      .innerJoin(
        schema.users,
        // Fase 173 (D-08): el filtro de la tabla joineada va en el ON,
        // también en INNER — el `tenantWhere` del array de `conditions` vive
        // en OTRO statement (`buildAccessConditions`) y no cubre a ESTE.
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.attendance.memberId),
        ),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.attendance.branchId),
      )
      .where(and(...conditions));

    const total = Number(countResult?.count ?? 0);

    // Fetch rows with joins
    const rows = await this.db
      .select({
        id: schema.attendance.id,
        checkedInAt: schema.attendance.checkedInAt,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        memberId: schema.attendance.memberId,
        branchName: schema.branches.name,
        source: schema.attendance.source,
        scheduleId: schema.attendance.scheduleId,
      })
      .from(schema.attendance)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.attendance.memberId),
        ),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.attendance.branchId),
      )
      .where(and(...conditions))
      .orderBy(sql`${schema.attendance.checkedInAt} DESC`)
      .limit(limit)
      .offset(offset);

    // Gather schedule IDs that need slot info
    const scheduleIds = rows
      .map((r) => r.scheduleId)
      .filter((id): id is number => id !== null);

    const scheduleMap = new Map<number, string>();
    if (scheduleIds.length > 0) {
      const uniqueIds = [...new Set(scheduleIds)];
      const scheduleRows = await this.db
        .select({
          id: schema.schedules.id,
          dayOfWeek: schema.schedules.dayOfWeek,
          startTime: schema.schedules.startTime,
          activityName: schema.activities.name,
        })
        .from(schema.schedules)
        .innerJoin(
          schema.activities,
          eq(schema.activities.id, schema.schedules.activityId),
        )
        .where(
          and(
            tenantWhere(schema.schedules, ctx),
            sql`${schema.schedules.id} IN (${sql.join(
              uniqueIds.map((id) => sql`${id}`),
              sql`, `,
            )})`,
          ),
        );

      for (const s of scheduleRows) {
        const dayLabel = DAY_LABELS[s.dayOfWeek] ?? `D${s.dayOfWeek}`;
        scheduleMap.set(s.id, `${dayLabel} ${s.startTime} - ${s.activityName}`);
      }
    }

    const mappedRows: AccessReportRow[] = rows.map((r) => ({
      id: r.id,
      checkedInAt: r.checkedInAt.toISOString(),
      memberName: `${r.memberFirstName ?? ""} ${r.memberLastName ?? ""}`.trim(),
      memberId: r.memberId,
      branchName: r.branchName,
      source: r.source as AccessReportRow["source"],
      scheduleSlot: r.scheduleId
        ? (scheduleMap.get(r.scheduleId) ?? null)
        : null,
    }));

    return { rows: mappedRows, total, page, limit };
  }

  // ─── Charge History ───────────────────────────────────────────────────────

  async getChargeHistory(
    ctx: TenantContext,
    filters: ChargeReportFilters,
  ): Promise<PaginatedResult<ChargeReportRow>> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 20;
    const offset = (page - 1) * limit;

    // UNA FILA POR COBRO (hotfix 2026-11-03). Un pago de deuda puede cancelar
    // deudas de varias suscripciones a la vez: tiene un transaction_link por
    // cada una. Antes este listado hacía JOIN a transaction_links y repetía el
    // cobro una vez por link con el monto COMPLETO en cada fila, así que el
    // reporte sumaba de más contra Analítica (Alberti oct-2026: 9.014.000 vs
    // 8.885.500, dos debt_settlement con dos links cada uno). Ahora el link se
    // exige con EXISTS y los planes van juntos en una sola celda.
    //
    // Phase 105 D-01: revenue rows are financial_transactions with kind IN
    // ('plan_charge','debt_settlement') AND direction='inflow' AND firm money.
    // financial_transactions has no subscription_id column: the subscription
    // comes through the transaction_links pivot (SPEC §2).
    //
    // El conteo y las filas comparten el MISMO FROM/WHERE para que el total
    // del paginado no pueda desfasarse de las filas.
    const linkedPlans = sql`
      FROM transaction_links tl
      INNER JOIN subscriptions s ON s.id = tl.target_id
      INNER JOIN subscription_plans sp ON sp.id = s.plan_id
      WHERE tl.tenant_id = ${ctx.tenantId}
        AND tl.transaction_id = ft.id
        AND tl.target_kind = 'subscription'`;

    const fromWhere = sql`
      FROM financial_transactions ft
      INNER JOIN users m ON m.id = ft.member_id
      -- Fase 207 (D-14): sede del alumno AL COBRAR (snapshot). Las filas sin
      -- snapshot caen a la sede actual del socio, que nunca es NULL.
      INNER JOIN branches b ON b.id = COALESCE(ft.member_branch_id, m.branch_id)
      -- Sede donde se registró el cobro. LEFT: financial_transactions.branch_id
      -- es NULLABLE, y el filtro de sede sigue yendo por la sede del alumno (b).
      LEFT JOIN branches fb ON fb.id = ft.branch_id
      INNER JOIN users r ON r.id = ft.recorded_by
      WHERE ft.tenant_id = ${ctx.tenantId}
        AND ft.kind IN ('plan_charge', 'debt_settlement')
        AND ft.direction = 'inflow'
        AND ${sql.raw(firmMoneySqlFor("ft"))}
        AND EXISTS (SELECT 1 ${linkedPlans})
        AND ${this.buildChargeConditionsRaw(filters)}`;

    const countRows = await this.db.execute(sql`
      SELECT COUNT(*) AS total ${fromWhere}
    `);
    const countResult = (
      countRows as unknown as [Array<Record<string, unknown>>]
    )[0]?.[0];
    const total = Number(countResult?.total ?? 0);

    // Column alias `paymentDate` preserved (sourced from ft.transaction_date)
    // so the ChargeReportRow mapper below stays unchanged.
    const rows = await this.db.execute(sql`
      SELECT
        ft.id,
        ft.transaction_date AS paymentDate,
        CONCAT(COALESCE(m.first_name, ''), ' ', COALESCE(m.last_name, '')) AS memberName,
        ft.member_id AS memberId,
        (SELECT GROUP_CONCAT(sp.name ORDER BY s.id SEPARATOR ' + ') ${linkedPlans}) AS planName,
        ft.amount,
        ft.currency,
        ft.payment_method AS paymentMethod,
        CONCAT(COALESCE(r.first_name, ''), ' ', COALESCE(r.last_name, '')) AS recorderName,
        ft.voided_at AS voidedAt,
        fb.name AS chargeBranchName,
        b.name AS memberBranchName
      ${fromWhere}
      ORDER BY ft.transaction_date DESC, ft.created_at DESC, ft.id DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

    const resultRows = (rows as unknown as [Array<Record<string, unknown>>])[0];

    const mappedRows: ChargeReportRow[] = (resultRows ?? []).map(
      (r: Record<string, unknown>) => ({
        id: Number(r.id),
        paymentDate: String(r.paymentDate),
        memberName: String(r.memberName).trim(),
        memberId: Number(r.memberId),
        planName: String(r.planName),
        amount: Number(r.amount),
        currency: r.currency ? String(r.currency) : "ARS",
        paymentMethod: String(r.paymentMethod) as ChargeReportPaymentMethod,
        recorderName: String(r.recorderName).trim(),
        voidedAt: r.voidedAt ? String(r.voidedAt) : null,
        chargeBranchName: r.chargeBranchName
          ? String(r.chargeBranchName)
          : null,
        memberBranchName: String(r.memberBranchName),
      }),
    );

    return { rows: mappedRows, total, page, limit };
  }

  // ─── Expiring Memberships ────────────────────────────────────────────────

  // Fase 173 (ADO-02, D-02 acotado): `ctx` PRIMERO — deuda documentada por la
  // 173-05 (`users`/`subscriptions` sin filtro en este método) que este plan
  // cierra con cirugía mínima: único call site en routes.ts, sin tocar el
  // resto del archivo (ver docblock previo del 173-05-SUMMARY).
  async getExpiringMemberships(
    ctx: TenantContext,
    filters: ExpiringReportFilters,
  ): Promise<ExpiringReportRow[]> {
    const daysWindow = filters.daysWindow ?? 7;
    const includeExpired = filters.includeExpired ?? true;
    const includeRenewed = filters.includeRenewed ?? false;

    // Range mode: explicit [dateFrom, dateTo] on end_date. Falls back to the
    // legacy window (end_date <= today + daysWindow) when not provided.
    const useRange =
      filters.dateFrom !== undefined && filters.dateTo !== undefined;

    // In range mode we always consider expired-status subs too — the date
    // range itself is the time cut, so there's no separate "include expired"
    // switch. Legacy mode keeps the includeExpired behaviour.
    const statusValues =
      useRange || includeExpired
        ? ["active", "paused", "expired"]
        : ["active", "paused"];

    // "Future coverage" = the member already renewed. There exists ANOTHER
    // subscription of the SAME category group (presencial vs online) that is
    // still active/paused or scheduled and ends AFTER the expiring one. We
    // don't require contiguity (a small start gap still counts as renewed) and
    // we don't rely on previous_subscription_id — category + end_date is more
    // robust. Category grouping collapses online_regular/online_goal into one
    // "online" bucket, mirroring the dual-subscription rule (presencial and
    // online are independent; two of the same group are mutually exclusive).
    const coverageExists = sql`EXISTS (
      SELECT 1
      FROM ${schema.subscriptions} sub2
      JOIN ${schema.subscriptionPlans} sp2 ON sp2.id = sub2.plan_id
      WHERE sub2.tenant_id = ${ctx.tenantId}
        AND sub2.user_id = ${schema.subscriptions.userId}
        AND sub2.id <> ${schema.subscriptions.id}
        AND sub2.subscription_status IN ('active', 'paused', 'scheduled')
        AND sub2.end_date IS NOT NULL
        AND sub2.end_date > ${schema.subscriptions.endDate}
        AND (sp2.plan_category = 'presencial') = (${schema.subscriptionPlans.planCategory} = 'presencial')
    )`;

    // Fase 174.1-04 (D-02): las condiciones quedan en UN solo array literal
    // (spread condicional) en vez de `conditions.push(...)` en statements
    // separados — el lint de tenancy juzga por STATEMENT, y varios `push`
    // sueltos no ven el `tenantWhere(schema.subscriptions, ctx)` que va como
    // primer elemento de este MISMO array. Cero cambio de comportamiento:
    // mismo orden, mismos fragmentos, ahora construidos con spread.
    const conditions: ReturnType<typeof sql>[] = [
      tenantWhere(schema.subscriptions, ctx),
      sql`${schema.subscriptions.status} IN (${sql.join(
        statusValues.map((s) => sql`${s}`),
        sql`, `,
      )})`,
      sql`${schema.subscriptions.endDate} IS NOT NULL`,
      ...(useRange
        ? [
            sql`${schema.subscriptions.endDate} >= ${filters.dateFrom}`,
            sql`${schema.subscriptions.endDate} <= ${filters.dateTo}`,
          ]
        : [
            sql`${schema.subscriptions.endDate} <= DATE_ADD(CURDATE(), INTERVAL ${daysWindow} DAY)`,
            // Only show those not yet expired
            ...(!includeExpired
              ? [sql`${schema.subscriptions.endDate} >= CURDATE()`]
              : []),
          ]),
      // Hide members who already renewed (have future same-category coverage).
      ...(!includeRenewed ? [sql`NOT ${coverageExists}`] : []),
      ...(filters.branchId !== undefined
        ? [eq(schema.subscriptions.branchId, filters.branchId)]
        : []),
      ...(filters.country !== undefined
        ? [eq(schema.branches.country, filters.country)]
        : []),
    ];

    const rows = await this.db
      .select({
        userId: schema.subscriptions.userId,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        branchId: schema.subscriptions.branchId,
        branchName: schema.branches.name,
        planName: schema.subscriptionPlans.name,
        endDate: schema.subscriptions.endDate,
        phone: schema.users.phone,
        currency: schema.subscriptions.currency,
        daysRemaining: sql<number>`DATEDIFF(${schema.subscriptions.endDate}, CURDATE())`,
        hasFutureCoverage: sql<number>`${coverageExists}`,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.subscriptions.userId),
        ),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .where(and(...conditions))
      // Order by expiration urgency (oldest/closest end_date first). The sede
      // is no longer a sort key — the branch selector handles filtering. Name
      // is the tie-breaker so the order is stable within a given date.
      .orderBy(
        sql`DATEDIFF(${schema.subscriptions.endDate}, CURDATE()) ASC`,
        schema.users.firstName,
        schema.users.lastName,
      );

    return rows.map((r) => ({
      userId: r.userId,
      memberName: `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim(),
      branchId: r.branchId,
      branchName: r.branchName,
      planName: r.planName,
      endDate: r.endDate ?? "",
      daysRemaining: Number(r.daysRemaining),
      phone: r.phone,
      currency: r.currency ?? "ARS",
      hasFutureCoverage: Boolean(Number(r.hasFutureCoverage)),
    }));
  }

  // ─── Inactive Members ────────────────────────────────────────────────────

  // Fase 173 (ADO-02, D-02 acotado): `ctx` PRIMERO — deuda documentada por la
  // 173-05 (`users`/`subscriptions` sin filtro en este método) que este plan
  // cierra con cirugía mínima: único call site en routes.ts, sin tocar el
  // resto del archivo (ver docblock previo del 173-05-SUMMARY).
  async getInactiveMembers(
    ctx: TenantContext,
    filters: InactiveReportFilters,
  ): Promise<InactiveReportRow[]> {
    const daysThreshold = filters.daysThreshold ?? 14;

    const branchCondition =
      filters.branchId !== undefined
        ? sql`AND s.branch_id = ${filters.branchId}`
        : sql``;

    const countryCondition =
      filters.country !== undefined
        ? sql`AND b.country = ${filters.country}`
        : sql``;

    const rows = await this.db.execute(sql`
      SELECT
        s.user_id AS userId,
        CONCAT(COALESCE(u.first_name, ''), ' ', COALESCE(u.last_name, '')) AS memberName,
        sp.name AS planName,
        MAX(a.checked_in_at) AS lastCheckIn,
        u.phone,
        s.start_date AS startDate
      FROM subscriptions s
      INNER JOIN users u ON u.id = s.user_id AND u.tenant_id = ${ctx.tenantId}
      INNER JOIN branches b ON b.id = s.branch_id
      INNER JOIN subscription_plans sp ON sp.id = s.plan_id
      LEFT JOIN attendance a ON a.member_id = s.user_id
      WHERE s.subscription_status IN ('active', 'paused')
        AND s.tenant_id = ${ctx.tenantId}
        AND ${notTrialPlanSql("s")}
        ${branchCondition}
        ${countryCondition}
      GROUP BY s.user_id, u.first_name, u.last_name, sp.name, u.phone, s.start_date
      HAVING lastCheckIn IS NULL
        OR DATEDIFF(CURDATE(), lastCheckIn) >= ${daysThreshold}
      ORDER BY
        CASE WHEN lastCheckIn IS NULL
          THEN DATEDIFF(CURDATE(), s.start_date)
          ELSE DATEDIFF(CURDATE(), lastCheckIn)
        END DESC
    `);

    const resultRows = (rows as unknown as [Array<Record<string, unknown>>])[0];

    return (resultRows ?? []).map((r: Record<string, unknown>) => {
      const lastCheckIn = r.lastCheckIn ? String(r.lastCheckIn) : null;
      const startDate = String(r.startDate);

      // Calculate daysSinceCheckIn
      let daysSinceCheckIn: number;
      if (lastCheckIn) {
        const checkInDate = new Date(lastCheckIn);
        const now = new Date();
        daysSinceCheckIn = Math.floor(
          (now.getTime() - checkInDate.getTime()) / (1000 * 60 * 60 * 24),
        );
      } else {
        const start = new Date(startDate);
        const now = new Date();
        daysSinceCheckIn = Math.floor(
          (now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24),
        );
      }

      return {
        userId: Number(r.userId),
        memberName: String(r.memberName).trim(),
        planName: String(r.planName),
        lastCheckIn,
        daysSinceCheckIn,
        phone: r.phone ? String(r.phone) : null,
      };
    });
  }

  // ─── Outstanding Balances / Deudas (CAJA-03 — Phase 109-02) ──────────────

  /**
   * Phase 153 (DEUDA-02/D-11) — derived table resolving the origin
   * advance_payment transaction of each debt_balance. One row per debt_balance
   * targetId (GROUP BY) with txId = MIN(financial_transactions.id) = the
   * earliest (autoincrement) LIVE advance_payment linked to it. Grouping
   * guarantees a single row per targetId so the outer LEFT JOIN never
   * multiplies balance rows even when a debt_balance has multiple linked
   * advance_payments.
   *
   * WR-04: voided transactions are excluded (voided_at IS NULL). The "Corregir"
   * flow (phase 137/141) is void+recreate, so a corrected loose charge leaves
   * the debt_balance linked to BOTH the anulada (lower id) and the recreada
   * (higher id). Without this filter MIN(id) would always pick the anulada,
   * surfacing the stale motivo/nota (D-11 tooltip) instead of the live one.
   *
   * Shared by getOutstandingBalances + exportOutstandingBalances so the JSON
   * listing and the Excel export derive the same motivo/nota.
   *
   * Fase 172 — el `ctx` entra ACÁ y no en la query de afuera porque esto es una
   * SUBCONSULTA con su propio FROM/JOIN: el WHERE del SELECT externo no alcanza
   * a las filas de esta derivada. Sin el filtro adentro, un `debt_balance` de
   * otro gimnasio con el mismo targetId podría aportar el motivo/nota de la
   * deuda que se muestra. Es el ÚNICO helper de este archivo donde el filtro va
   * dentro del fragmento — ver el docblock de `buildOutstandingScope` para el
   * criterio general.
   */
  private buildDebtOriginTxSubquery(ctx: TenantContext) {
    return this.db
      .select({
        targetId: schema.transactionLinks.targetId,
        txId: sql<number>`MIN(${schema.financialTransactions.id})`.as("tx_id"),
      })
      .from(schema.transactionLinks)
      .innerJoin(
        schema.financialTransactions,
        and(
          tenantWhere(schema.financialTransactions, ctx),
          eq(
            schema.financialTransactions.id,
            schema.transactionLinks.transactionId,
          ),
          eq(schema.financialTransactions.kind, "advance_payment"),
          isNull(schema.financialTransactions.voidedAt),
        ),
      )
      .where(
        and(
          tenantWhere(schema.transactionLinks, ctx),
          eq(schema.transactionLinks.targetKind, "debt_balance"),
        ),
      )
      .groupBy(schema.transactionLinks.targetId)
      .as("debt_origin_tx");
  }

  /**
   * Última asistencia por miembro (brief §2.3): MAX(attendance.checkedInAt)
   * agrupado por member_id, LEFT JOINed a cada fila de deuda. Backed por
   * idx_attendance_member_checked_in. La MISMA instancia debe usarse en el
   * join y en las conditions/orderBy que la referencian (alias compartido).
   */
  private buildLastAttendanceSubquery() {
    return this.db
      .select({
        memberId: schema.attendance.memberId,
        lastCheckinAt: sql<
          Date | string | null
        >`MAX(${schema.attendance.checkedInAt})`.as("last_checkin_at"),
      })
      .from(schema.attendance)
      .groupBy(schema.attendance.memberId)
      .as("last_attendance");
  }

  /**
   * Fase 172 — el gimnasio del reporte Deudas, resuelto en UN SOLO statement.
   *
   * PLANTILLA PARA LAS FASES 173-175. Léase antes de migrar cualquier archivo
   * con helpers que devuelven fragmentos `SQL` en vez de ejecutar la query.
   *
   * EL PROBLEMA. Cuatro helpers de este bloque (`buildOutstandingBaseConds`,
   * `buildOutstandingStatusConds`, `buildOutstandingOrderBy` y
   * `effectiveDebtStatusSQL`) no hacen la query: devuelven pedazos que se
   * componen en OTRA. Un pedazo que nombra `balances` sin nombrar el gimnasio
   * termina en una query que parece scopeada y no lo está, y —peor— el lint de
   * tenancy razona por STATEMENT: cada `conds.push(sql\`… balances …\`)` es su
   * propio statement, así que agregar el filtro al array NO los vuelve
   * cumplidores. Duplicar `tenantWhere` en cada push tampoco: sale
   * `tenant_id = 1 AND … AND tenant_id = 1` repetido diez veces.
   *
   * LA SALIDA (hallazgo 172-02). La columna viaja como PARÁMETRO. Este helper
   * es el único statement del bloque que nombra `balances` y `debt_management`,
   * y nombra el gimnasio con `tenantWhere`. Los helpers reciben este objeto y
   * arman sus fragmentos con `cols.*`, sin importar el schema. Resultado: el
   * filtro de gimnasio existe UNA vez (como primer elemento de las conditions,
   * o sea primer término del WHERE) y no hay forma de escribir un fragmento
   * nuevo que se olvide de él, porque las columnas no están a mano.
   *
   * Las tablas del JOIN (`debt_management`, `financial_transactions`) llevan su
   * propio `tenantWhere` en la cláusula ON de cada query — NUNCA en el WHERE:
   * son LEFT JOIN y un predicado sobre la tabla derecha en el WHERE convierte
   * el LEFT en INNER, lo que borraría del reporte todas las deudas sin gestión.
   */
  private buildOutstandingScope(ctx: TenantContext) {
    return {
      /** Primer término del WHERE de las 4 queries del reporte. */
      tenantFilter: tenantWhere(schema.balances, ctx),
      amount: schema.balances.amount,
      id: schema.balances.id,
      currency: schema.balances.currency,
      createdAt: schema.balances.createdAt,
      // Solo para ORDER BY: subscriptions entra por LEFT JOIN en
      // selectOutstandingRows (NULL en los cobros sueltos).
      subscriptionStartDate: schema.subscriptions.startDate,
      dmStatus: schema.debtManagement.status,
      dmPromisedPaymentDate: schema.debtManagement.promisedPaymentDate,
    };
  }

  /**
   * Estado efectivo de gestión: una deuda sin fila en debt_management es
   * 'activa'. Compartido por conditions, statusTotals y projection.
   *
   * La columna llega por parámetro (ver `buildOutstandingScope`): es una
   * proyección, no un predicado, así que no puede llevar el filtro adentro.
   */
  private effectiveDebtStatusSQL(
    statusColumn: typeof schema.debtManagement.status,
  ): SQL {
    return sql`COALESCE(${statusColumn}, 'activa')`;
  }

  /**
   * Conditions del reporte Deudas SIN el corte por estado (brief §4): sucursal,
   * país, moneda, búsqueda, promesa de pago, rangos de fecha y asistencia.
   * El corte por estado se agrega aparte porque statusTotals (cobrable vs
   * incobrable) necesita el universo filtrado con TODOS los estados.
   */
  private buildOutstandingBaseConds(
    ctx: TenantContext,
    filters: OutstandingBalancesFilters,
    lastAtt: ReturnType<ReportsService["buildLastAttendanceSubquery"]>,
    cols: ReturnType<ReportsService["buildOutstandingScope"]>,
  ): SQL[] {
    // El filtro de gimnasio es el PRIMER término del WHERE de toda query que
    // componga estas conditions (convención lockeada, shared/tenant.ts:18-21).
    // Fase 174.1-04 (D-02): los dos fragmentos `accruedFrom`/`accruedTo` van
    // en este MISMO array literal (spread condicional) y no en un
    // `conds.push(...)` de un `if` aparte — el lint de tenancy juzga por
    // STATEMENT y un `push` suelto no ve el filtro de gimnasio que abre este
    // array. Cero cambio de comportamiento.
    const conds: SQL[] = [
      cols.tenantFilter,
      /* tenant-safe: fragmento de condicion por fecha de devengo, NO ejecuta
         query propia — siempre viaja ANDed con `cols.tenantFilter`
         (`tenantWhere(schema.balances, ctx)`, arriba) en la MISMA query
         final. El lint juzga por statement y no ve ese AND en su propio
         texto — mismo patron que la busqueda por nombre de mas abajo
         (:1539) y goal-plans/routes.ts:484 (173-30, switch de members). */
      ...(filters.accruedFrom !== undefined
        ? [
            sql`COALESCE(${schema.subscriptions.startDate}, DATE(${cols.createdAt})) >= ${filters.accruedFrom}`,
          ]
        : []),
      ...(filters.accruedTo !== undefined
        ? [
            sql`COALESCE(${schema.subscriptions.startDate}, DATE(${cols.createdAt})) <= ${filters.accruedTo}`,
          ]
        : []),
    ];

    if (filters.branchId !== undefined) {
      // Filter on subscriptions.branchId (LEFT JOIN). debt_balance rows have
      // no subscription, so they're implicitly excluded — documented (D-04).
      conds.push(eq(schema.subscriptions.branchId, filters.branchId));
    }
    if (filters.country !== undefined) {
      conds.push(eq(schema.branches.country, filters.country));
    }
    if (filters.currency !== undefined) {
      conds.push(eq(cols.currency, filters.currency));
    }
    if (filters.search !== undefined && filters.search.trim().length > 0) {
      const searchCond = buildMemberNameSearchCondition(ctx, filters.search, {
        includeDni: false,
      });
      if (searchCond !== null) {
        conds.push(searchCond);
      }
    }

    // Promesa de pago (brief §4.3). 'sin' también matchea deudas nunca
    // gestionadas (LEFT JOIN → columna NULL). 'vencida' es la cola de trabajo
    // de cobranzas: prometió una fecha ya pasada y la deuda no se cobró.
    if (filters.promise === "con") {
      conds.push(isNotNull(cols.dmPromisedPaymentDate));
    } else if (filters.promise === "sin") {
      conds.push(isNull(cols.dmPromisedPaymentDate));
    } else if (filters.promise === "vencida") {
      conds.push(sql`${cols.dmPromisedPaymentDate} < CURDATE()`);
      conds.push(
        sql`${this.effectiveDebtStatusSQL(cols.dmStatus)} <> 'cobrada'`,
      );
    }

    // Rangos de fecha (brief §4.2): registro = DATE(balances.createdAt);
    // devengo = COALESCE(subscriptions.startDate, registro) — el mismo
    // fallback que deriveEffectiveDateAndLabelOB usa para effectiveDate.
    if (filters.registeredFrom !== undefined) {
      conds.push(sql`DATE(${cols.createdAt}) >= ${filters.registeredFrom}`);
    }
    if (filters.registeredTo !== undefined) {
      conds.push(sql`DATE(${cols.createdAt}) <= ${filters.registeredTo}`);
    }
    // accruedFrom/accruedTo ya van en el array literal inicial de `conds`
    // (arriba, D-02 174.1-04).

    // "Sin asistir hace más de X días" (brief §4.4): detector de fantasmas.
    // NULL (nunca asistió) cuenta como fantasma — sin registro de asistencia
    // no hay evidencia de que siga viniendo.
    if (filters.minDaysSinceAttendance !== undefined) {
      conds.push(
        sql`(${lastAtt.lastCheckinAt} IS NULL OR ${lastAtt.lastCheckinAt} < DATE_SUB(CURDATE(), INTERVAL ${filters.minDaysSinceAttendance} DAY))`,
      );
    }

    return conds;
  }

  /**
   * Corte por estado (brief §4.5). Default 'activa' = la vista de trabajo:
   * deuda vigente (amount > 0) sin baja. 'cobrada'/'incobrable' relajan el
   * `amount > 0` histórico — una cobrada quedó saldada en 0 y debe seguir
   * visible en su filtro (brief §2.4: "sale del reporte de pendientes o queda
   * visible en un filtro aparte").
   */
  private buildOutstandingStatusConds(
    status: OutstandingBalancesFilters["status"],
    cols: ReturnType<ReportsService["buildOutstandingScope"]>,
  ): SQL[] {
    const effStatus = this.effectiveDebtStatusSQL(cols.dmStatus);
    const effective = status ?? "activa";
    if (effective === "activa") {
      return [gt(cols.amount, 0), sql`${effStatus} = 'activa'`];
    }
    if (effective === "incobrable") {
      return [sql`${effStatus} = 'incobrable'`];
    }
    return [sql`${effStatus} = 'cobrada'`];
  }

  /**
   * ORDER BY del listado (brief §4.1/4.4/4.7), determinista vía tiebreaker
   * balances.id (WR-03). La antigüedad se ordena por balances.createdAt
   * invertido (antigüedad = hoy − createdAt, así que "más vieja primero" =
   * createdAt ASC). Última asistencia ASC deja los NULL (nunca asistió)
   * primero — los "más abandonados" arriba (default de MySQL para ASC).
   */
  private buildOutstandingOrderBy(
    filters: OutstandingBalancesFilters,
    lastAtt: ReturnType<ReportsService["buildLastAttendanceSubquery"]>,
    cols: ReturnType<ReportsService["buildOutstandingScope"]>,
  ): SQL {
    const sortBy = filters.sortBy ?? "age";
    const dir = filters.sortDir ?? "desc";
    if (sortBy === "amount") {
      return dir === "asc"
        ? sql`${cols.amount} ASC, ${cols.id} ASC`
        : sql`${cols.amount} DESC, ${cols.id} ASC`;
    }
    if (sortBy === "lastAttendance") {
      return dir === "asc"
        ? sql`${lastAtt.lastCheckinAt} ASC, ${cols.id} ASC`
        : sql`${lastAtt.lastCheckinAt} DESC, ${cols.id} ASC`;
    }
    if (sortBy === "membershipDays") {
      // DESC = más días usando la membresía primero = startDate ASC. Los
      // cobros sueltos (sin membresía, startDate NULL) van al final en los dos
      // sentidos: no tienen días de membresía que comparar.
      return dir === "asc"
        ? sql`${cols.subscriptionStartDate} IS NULL, ${cols.subscriptionStartDate} DESC, ${cols.id} DESC`
        : sql`${cols.subscriptionStartDate} IS NULL, ${cols.subscriptionStartDate} ASC, ${cols.id} ASC`;
    }
    // age (default): DESC = más vieja primero = createdAt ASC.
    return dir === "asc"
      ? sql`${cols.createdAt} DESC, ${cols.id} DESC`
      : sql`${cols.createdAt} ASC, ${cols.id} ASC`;
  }

  /**
   * SELECT + joins + mapping de filas del reporte Deudas — la única fuente de
   * verdad compartida por el listado paginado y el export Excel para que
   * nunca deriven (mismo contrato que ya cumplían por copia, ahora por DRY).
   */
  private async selectOutstandingRows(opts: {
    ctx: TenantContext;
    lastAtt: ReturnType<ReportsService["buildLastAttendanceSubquery"]>;
    whereClause: SQL | undefined;
    orderBy: SQL;
    limit?: number;
    offset?: number;
  }): Promise<OutstandingBalanceRow[]> {
    // Phase 153 (DEUDA-02/D-11): resolve the origin advance_payment of each
    // debt_balance to derive the motivo (miscReason) + free-text note.
    const debtOriginTx = this.buildDebtOriginTxSubquery(opts.ctx);

    let query = this.db
      .select({
        balanceId: schema.balances.id,
        memberId: schema.balances.memberId,
        memberFirstName: schema.users.firstName,
        memberLastName: schema.users.lastName,
        memberPhone: schema.users.phone,
        branchId: schema.subscriptions.branchId,
        branchName: schema.branches.name,
        targetKind: schema.balances.targetKind,
        targetId: schema.balances.targetId,
        amount: schema.balances.amount,
        currency: schema.balances.currency,
        subscriptionStartDate: schema.subscriptions.startDate,
        subscriptionEndDate: schema.subscriptions.endDate,
        planName: schema.subscriptionPlans.name,
        balanceCreatedAt: schema.balances.createdAt,
        originMiscReason: schema.financialTransactions.miscReason,
        originNotes: schema.financialTransactions.notes,
        dmStatus: schema.debtManagement.status,
        dmPromisedPaymentDate: schema.debtManagement.promisedPaymentDate,
        dmPaymentMethod: schema.debtManagement.paymentMethod,
        dmNotes: schema.debtManagement.notes,
        lastCheckinAt: opts.lastAtt.lastCheckinAt,
      })
      .from(schema.balances)
      .leftJoin(
        schema.subscriptions,
        and(
          eq(schema.balances.targetKind, "subscription"),
          eq(schema.subscriptions.id, schema.balances.targetId),
        ),
      )
      .leftJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .leftJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .leftJoin(schema.users, eq(schema.users.id, schema.balances.memberId))
      // El filtro de gimnasio de las tablas LEFT JOINeadas va en el ON, jamás
      // en el WHERE: en el WHERE convertiría el LEFT en INNER y desaparecerían
      // del reporte las deudas sin fila de gestión (la mayoría).
      .leftJoin(
        schema.debtManagement,
        and(
          tenantWhere(schema.debtManagement, opts.ctx),
          eq(schema.debtManagement.balanceId, schema.balances.id),
        ),
      )
      .leftJoin(
        opts.lastAtt,
        eq(opts.lastAtt.memberId, schema.balances.memberId),
      )
      .leftJoin(
        debtOriginTx,
        and(
          eq(schema.balances.targetKind, "debt_balance"),
          eq(debtOriginTx.targetId, schema.balances.targetId),
        ),
      )
      .leftJoin(
        schema.financialTransactions,
        and(
          tenantWhere(schema.financialTransactions, opts.ctx),
          eq(schema.financialTransactions.id, debtOriginTx.txId),
        ),
      )
      .where(opts.whereClause)
      .orderBy(opts.orderBy)
      .$dynamic();

    if (opts.limit !== undefined) {
      query = query.limit(opts.limit);
    }
    if (opts.offset !== undefined) {
      query = query.offset(opts.offset);
    }

    const rawRows = await query;

    return rawRows.map((r) => {
      const {
        effectiveDate,
        conceptLabel,
        reasonLabel,
        periodStart,
        periodEnd,
        registeredAt,
        notes,
      } = deriveEffectiveDateAndLabelOB({
        targetKind: r.targetKind,
        targetId: r.targetId,
        subscriptionStartDate: r.subscriptionStartDate,
        subscriptionEndDate: r.subscriptionEndDate,
        planName: r.planName,
        balanceCreatedAt: r.balanceCreatedAt,
        miscReason: r.originMiscReason,
        transactionNotes: r.originNotes,
      });
      const ageInDays = computeAgeInDaysOB(
        debtCreationDateOB(r.balanceCreatedAt),
      );
      const bucket = computeBucketOB(ageInDays);
      // periodStart = subscriptions.startDate; null en los cobros sueltos.
      const membershipDays =
        periodStart === null ? null : daysSinceDateOB(periodStart);
      const memberName =
        `${r.memberFirstName ?? ""} ${r.memberLastName ?? ""}`.trim();
      return {
        memberId: r.memberId,
        memberName,
        memberPhone: r.memberPhone ?? null,
        branchId: r.branchId ?? null,
        branchName: r.branchName ?? null,
        targetKind: r.targetKind,
        targetId: r.targetId,
        conceptLabel,
        reasonLabel,
        periodStart,
        periodEnd,
        registeredAt,
        notes,
        amount: Number(r.amount),
        currency: r.currency,
        effectiveDate,
        ageInDays,
        membershipDays,
        bucket,
        balanceId: r.balanceId,
        status: effectiveDebtStatus(r.dmStatus),
        promisedPaymentDate: r.dmPromisedPaymentDate ?? null,
        paymentMethod: r.dmPaymentMethod ?? null,
        managementNotes: r.dmNotes ?? null,
        lastAttendanceAt:
          r.lastCheckinAt !== null && r.lastCheckinAt !== undefined
            ? isoDatePortionOB(r.lastCheckinAt)
            : null,
      };
    });
  }

  /**
   * Aging report data feed for the "Deudas" tab in ReportesPage (D-08).
   *
   * Source: balances WHERE amount > 0 LEFT JOIN subscriptions
   *   LEFT JOIN subscription_plans LEFT JOIN branches LEFT JOIN users.
   *
   * Why LEFT JOIN: target_kind='debt_balance' rows have no subscription, so
   * an INNER JOIN would silently drop them. Same for branches — debt_balance
   * rows have no branch.
   *
   * Bucket math is in JS (computeAgeInDaysOB / computeBucketOB) — not SQL —
   * so the clamp at 0 for future effective_dates is portable and timezone-
   * independent (matches Phase 108 getOutstandingConcepts).
   *
   * Filtering nuance:
   *  - branchId filter implicitly excludes debt_balance rows (no branch).
   *    Documented; acceptable per D-04 (debt_balance is rare).
   *  - country filter applied through branches.country. Same exclusion of
   *    debt_balance applies — semantically correct because debt_balance is
   *    a virtual concept without geography.
   *
   * D-22 — pagination via LIMIT/OFFSET (no cursor). Default page=1, limit=50.
   * Schema caps limit at 200 (T-109-05 DoS mitigation).
   *
   * D-06 — bucketTotals shape varies by isOwner:
   *   - non-owner: flat BucketTotals (always single currency by country scope).
   *   - owner: keyed by currency, e.g. { ARS: {...}, EUR: {...} }.
   *   We NEVER sum amounts across currencies.
   *
   * Sort order: ageInDays DESC (oldest debts first).
   */
  async getOutstandingBalances(
    ctx: TenantContext,
    filters: OutstandingBalancesFilters,
    scope: { isOwner: boolean },
  ): Promise<OutstandingBalancesResult> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 50;
    const offset = (page - 1) * limit;

    // ── Build WHERE conditions ──────────────────────────────────────────────
    // Base (sucursal/país/moneda/búsqueda/promesa/fechas/asistencia) + corte
    // por estado (default 'activa'). La MISMA instancia de lastAtt se usa en
    // conditions, joins y orderBy (alias compartido del derived table).
    const cols = this.buildOutstandingScope(ctx);
    const lastAtt = this.buildLastAttendanceSubquery();
    const baseConds = this.buildOutstandingBaseConds(
      ctx,
      filters,
      lastAtt,
      cols,
    );
    const whereClause = and(
      ...this.buildOutstandingStatusConds(filters.status, cols),
      ...baseConds,
    );

    // ── Count (no LIMIT) ────────────────────────────────────────────────────
    // debt_management + last_attendance joined porque el WHERE puede
    // referenciar estado/promesa/asistencia.
    const [countRow] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.balances)
      .leftJoin(
        schema.subscriptions,
        and(
          eq(schema.balances.targetKind, "subscription"),
          eq(schema.subscriptions.id, schema.balances.targetId),
        ),
      )
      .leftJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .leftJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .leftJoin(schema.users, eq(schema.users.id, schema.balances.memberId))
      .leftJoin(
        // tenantWhere en el ON y no en el WHERE: el LEFT JOIN tiene que seguir
        // devolviendo las deudas sin fila de gestión (ver buildOutstandingScope).
        schema.debtManagement,
        and(
          tenantWhere(schema.debtManagement, ctx),
          eq(schema.debtManagement.balanceId, schema.balances.id),
        ),
      )
      .leftJoin(lastAtt, eq(lastAtt.memberId, schema.balances.memberId))
      .where(whereClause);

    const total = Number(countRow?.count ?? 0);

    // ── Paginated rows query ────────────────────────────────────────────────
    // Proyección + joins + mapping compartidos con el export (DRY) vía
    // selectOutstandingRows. El orden es determinista (tiebreaker balances.id)
    // así que la paginación LIMIT/OFFSET no duplica ni pierde filas.
    const mapped = await this.selectOutstandingRows({
      ctx,
      lastAtt,
      whereClause,
      orderBy: this.buildOutstandingOrderBy(filters, lastAtt, cols),
      limit,
      offset,
    });

    // ── bucketTotals (full filtered set, no LIMIT) ──────────────────────────
    // Single query over the same JOINs and WHERE. We project just what's
    // needed to derive (effectiveDate, currency, amount).
    const totalsRows = await this.db
      .select({
        targetKind: schema.balances.targetKind,
        targetId: schema.balances.targetId,
        currency: schema.balances.currency,
        amount: schema.balances.amount,
        subscriptionStartDate: schema.subscriptions.startDate,
        planName: schema.subscriptionPlans.name,
        balanceCreatedAt: schema.balances.createdAt,
      })
      .from(schema.balances)
      .leftJoin(
        schema.subscriptions,
        and(
          eq(schema.balances.targetKind, "subscription"),
          eq(schema.subscriptions.id, schema.balances.targetId),
        ),
      )
      .leftJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .leftJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .leftJoin(schema.users, eq(schema.users.id, schema.balances.memberId))
      .leftJoin(
        // tenantWhere en el ON y no en el WHERE: el LEFT JOIN tiene que seguir
        // devolviendo las deudas sin fila de gestión (ver buildOutstandingScope).
        schema.debtManagement,
        and(
          tenantWhere(schema.debtManagement, ctx),
          eq(schema.debtManagement.balanceId, schema.balances.id),
        ),
      )
      .leftJoin(lastAtt, eq(lastAtt.memberId, schema.balances.memberId))
      .where(whereClause);

    let bucketTotals: BucketTotals | Record<string, BucketTotals>;
    if (scope.isOwner) {
      const map: Record<string, BucketTotals> = {};
      for (const r of totalsRows) {
        const bucket = computeBucketOB(
          computeAgeInDaysOB(debtCreationDateOB(r.balanceCreatedAt)),
        );
        const key = r.currency;
        if (!map[key]) map[key] = emptyBucketTotals();
        map[key][bucket] += Number(r.amount);
      }
      bucketTotals = map;
    } else {
      const flat: BucketTotals = emptyBucketTotals();
      for (const r of totalsRows) {
        const bucket = computeBucketOB(
          computeAgeInDaysOB(debtCreationDateOB(r.balanceCreatedAt)),
        );
        flat[bucket] += Number(r.amount);
      }
      bucketTotals = flat;
    }

    // ── statusTotals — cobrable vs incobrable (brief §2.4) ──────────────────
    // Universo filtrado SIN el corte por estado (deuda viva, amount > 0),
    // agrupado por moneda y estado efectivo. Las 'cobrada' quedan afuera por
    // definición (saldadas en 0 — y una cobrada manual con saldo > 0 no es ni
    // cobrable ni baja, se ignora del resumen).
    const statusTotalsRows = await this.db
      .select({
        currency: schema.balances.currency,
        effStatus:
          sql<string>`${this.effectiveDebtStatusSQL(cols.dmStatus)}`.as(
            "eff_status",
          ),
        totalAmount: sql<number>`CAST(SUM(${schema.balances.amount}) AS SIGNED)`,
      })
      .from(schema.balances)
      .leftJoin(
        schema.subscriptions,
        and(
          eq(schema.balances.targetKind, "subscription"),
          eq(schema.subscriptions.id, schema.balances.targetId),
        ),
      )
      .leftJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .leftJoin(schema.users, eq(schema.users.id, schema.balances.memberId))
      .leftJoin(
        // tenantWhere en el ON y no en el WHERE: el LEFT JOIN tiene que seguir
        // devolviendo las deudas sin fila de gestión (ver buildOutstandingScope).
        schema.debtManagement,
        and(
          tenantWhere(schema.debtManagement, ctx),
          eq(schema.debtManagement.balanceId, schema.balances.id),
        ),
      )
      .leftJoin(lastAtt, eq(lastAtt.memberId, schema.balances.memberId))
      .where(and(gt(schema.balances.amount, 0), ...baseConds))
      .groupBy(schema.balances.currency, sql`eff_status`);

    const statusTotals: OutstandingBalancesResult["statusTotals"] = {
      cobrable: {},
      incobrable: {},
    };
    for (const r of statusTotalsRows) {
      if (r.effStatus === "activa") {
        statusTotals.cobrable[r.currency] = Number(r.totalAmount);
      } else if (r.effStatus === "incobrable") {
        statusTotals.incobrable[r.currency] = Number(r.totalAmount);
      }
    }

    return { rows: mapped, total, page, limit, bucketTotals, statusTotals };
  }

  /**
   * Tablero semanal (fase 206, D-12/D-20): deuda viva por SEDE DEL ALUMNO
   * (`users.branch_id`) y moneda, en la foto del momento (hoy).
   *
   * Mismo universo que `statusTotals` de `getOutstandingBalances` sin filtros
   * (todo el gimnasio): `balances` con `amount > 0` + `buildOutstandingBaseConds`
   * con filtros vacios, LEFT JOIN a `debt_management` (tenant en el ON) para el
   * estado efectivo. Los joins a `subscriptions`/`branches`/`last_attendance`
   * de la pantalla solo los usan filtros que aca no se pasan, y se resuelven
   * por clave primaria (no cambian la cantidad de filas), asi que se omiten.
   *
   * Por fila: 'activa' suma a `cobrable` y, si tiene mas de 10 dias de
   * antiguedad (tramos "11-15" y "15+", `computeBucketOB` sobre la fecha de
   * creacion, igual que `bucketTotals`), tambien a `mas10`. 'incobrable' suma a
   * `incobrable`. 'cobrada' con saldo se ignora, como en la pantalla.
   *
   * A diferencia de Deudas (que filtra por la sede de la membresia y deja
   * afuera las `debt_balance`), las deudas sueltas entran aca en la sede del
   * alumno (punto 5 de Nacho).
   *
   * Devuelve branchId -> moneda -> totales; las sedes sin deuda NO aparecen
   * (clave ausente = ceros). Nunca se suman monedas distintas.
   */
  async getDebtTotalsByMemberBranch(
    ctx: TenantContext,
  ): Promise<Map<number, Map<string, DebtTotalsByStatus>>> {
    const cols = this.buildOutstandingScope(ctx);
    const lastAtt = this.buildLastAttendanceSubquery();
    const baseConds = this.buildOutstandingBaseConds(ctx, {}, lastAtt, cols);

    const rows = await this.db
      .select({
        balanceId: schema.balances.id,
        amount: schema.balances.amount,
        currency: schema.balances.currency,
        createdAt: schema.balances.createdAt,
        dmStatus: schema.debtManagement.status,
        memberBranchId: schema.users.branchId,
      })
      .from(schema.balances)
      .leftJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.balances.memberId),
        ),
      )
      .leftJoin(
        // tenantWhere en el ON y no en el WHERE: el LEFT JOIN tiene que seguir
        // devolviendo las deudas sin fila de gestion (ver buildOutstandingScope).
        schema.debtManagement,
        and(
          tenantWhere(schema.debtManagement, ctx),
          eq(schema.debtManagement.balanceId, schema.balances.id),
        ),
      )
      .where(and(gt(schema.balances.amount, 0), ...baseConds));

    const byBranch = new Map<number, Map<string, DebtTotalsByStatus>>();
    for (const r of rows) {
      if (r.memberBranchId === null) {
        // Defensivo: balances.member_id es FK y users.branch_id NOT NULL.
        this.log.warn(
          { balanceId: r.balanceId },
          "Deuda sin sede de alumno: se omite del Tablero",
        );
        continue;
      }
      const status = effectiveDebtStatus(r.dmStatus);
      if (status === "cobrada") continue;
      const amount = Number(r.amount);

      let byCurrency = byBranch.get(r.memberBranchId);
      if (!byCurrency) {
        byCurrency = new Map<string, DebtTotalsByStatus>();
        byBranch.set(r.memberBranchId, byCurrency);
      }
      let totals = byCurrency.get(r.currency);
      if (!totals) {
        totals = { cobrable: 0, mas10: 0, incobrable: 0 };
        byCurrency.set(r.currency, totals);
      }
      if (status === "incobrable") {
        totals.incobrable += amount;
        continue;
      }
      totals.cobrable += amount;
      const bucket = computeBucketOB(
        computeAgeInDaysOB(debtCreationDateOB(r.createdAt)),
      );
      if (bucket === "11-15" || bucket === "15+") totals.mas10 += amount;
    }
    return byBranch;
  }

  // ─── Expired members / "Vencidos" (DEUDA-04, Phase 153-02) ───────────────

  /**
   * Members whose plan expired in the last 60 days without renewing (DEUDA-04).
   *
   * These are renewal LEADS, not debts — the row carries NO amount (D-06). The
   * cohort reuses the analytics fase-121 "vencido sin renovar" predicate adapted
   * to a 60-day window (D-05, not 30):
   *   - end_date < CURDATE()              (already expired)
   *   - end_date >= today-60d             (recent enough to still be a lead)
   *   - end_date >= start_date            (discard the ~4260 cancelled subs with
   *                                        an inverted window — historical dirty
   *                                        data that must never surface)
   *   - NOT activeMemberExists(user_id)   (dropped out = did not renew; the
   *                                        canonical predicate, never users.status)
   *
   * A member may have several expired subs in the window; we dedup per user and
   * keep the most recent expiry (smallest daysOverdue). Scoping mirrors OB:
   * gestion/admin → their country, owner without ?country → all countries.
   * Dedup + pagination happen in JS (the 60-day cohort is small) so the total
   * counts distinct members, not sub rows.
   */
  // Fase 173 (ADO-02, D-02 acotado): `ctx` PRIMERO — deuda documentada por la
  // 173-05 (`users`/`subscriptions` sin filtro en este método, ver comentario
  // más abajo en el bloque `search`) que este plan cierra con cirugía mínima:
  // único call site en routes.ts, sin tocar el resto del archivo.
  async getExpiredMembers(
    ctx: TenantContext,
    filters: ExpiredMembersFilters,
    scope: { isOwner: boolean },
  ): Promise<ExpiredMembersResult> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 50;
    const offset = (page - 1) * limit;

    const conds: SQL[] = [
      tenantWhere(schema.subscriptions, ctx),
      sql`${schema.subscriptions.endDate} < CURDATE()`,
      sql`${schema.subscriptions.endDate} >= DATE_SUB(CURDATE(), INTERVAL 60 DAY)`,
      // Discard the historical inverted-window dirty data (end < start, all
      // cancelled) so a bogus end_date inside the window never leaks a lead.
      sql`${schema.subscriptions.endDate} >= ${schema.subscriptions.startDate}`,
      // "vencido sin renovar": negate the canonical active predicate so a member
      // who renewed (has an in-effect sub) drops out of the renewal worklist.
      // NEVER read users.status directly.
      sql`NOT ${activeMemberExists(schema.subscriptions.userId, ctx)}`,
      // WR-01: also exclude members who already renewed with a FUTURE-dated
      // subscription (subscription_status='scheduled'). activeMemberExists only
      // matches active|paused with start_date <= CURDATE(), so a scheduled sub
      // starting tomorrow would slip through and this member would wrongly
      // appear as a renewal lead for something already paid. Mirror of the
      // coverageExists / getExpiringMemberships semantics in this same service
      // (phase 144 defines coverage as the active+paused+scheduled chain).
      sql`NOT EXISTS (
        SELECT 1 FROM ${schema.subscriptions} s2
        WHERE s2.user_id = ${schema.subscriptions.userId}
          AND s2.subscription_status IN ('active', 'paused', 'scheduled')
          AND (s2.end_date IS NULL OR s2.end_date >= CURDATE())
      )`,
      // WR-02: never surface PII (name/phone) of soft-deleted members in a
      // contact worklist. Mirror of pendingLeads in the conversion report.
      isNull(schema.users.deletedAt),
    ];

    if (filters.branchId !== undefined) {
      conds.push(eq(schema.subscriptions.branchId, filters.branchId));
    }

    if (filters.country !== undefined) {
      conds.push(eq(schema.branches.country, filters.country));
    }

    if (filters.search !== undefined && filters.search.trim().length > 0) {
      // Fase 173 (ADO-02): `getExpiredMembers` ya recibe `ctx` (deuda de la
      // 173-05 cerrada por 173-23) — el gimnasio ya lo aporta `conds[0]`
      // (`tenantWhere(subscriptions, ctx)`), así que esta condición de
      // búsqueda por nombre no necesita su propio filtro. Se mantiene la
      // MISMA lógica tokenizada LOCAL de `buildMemberNameSearchCondition`
      // (sin DNI) en vez de importar el helper compartido — no es deuda de
      // tenancy, es una decisión de shared/member-search.ts que queda fuera
      // del alcance de este plan (D-02).
      const searchTokens = filters.search
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
      const tokenConds = searchTokens.map((token) => {
        const pattern = `%${token}%`;
        /* tenant-safe: fragmento de condicion por nombre/email, NO ejecuta
           query propia — siempre se agrega a `conds` y viaja ANDed con el
           `tenantWhere(schema.users, ctx)` del innerJoin de abajo (:1562) en
           la MISMA query final (`.where(whereClause)`). El lint juzga por
           statement y este `return` no ve ese AND en su propio texto — mismo
           patron que goal-plans/routes.ts:484 (173-30, switch de members). */
        return sql`(${schema.users.firstName} LIKE ${pattern}
          OR ${schema.users.lastName} LIKE ${pattern}
          OR ${schema.users.email} LIKE ${pattern}
          OR CONCAT_WS(' ', ${schema.users.firstName}, ${schema.users.lastName}) LIKE ${pattern})`;
      });
      const searchCond =
        tokenConds.length === 0
          ? null
          : tokenConds.length === 1
            ? tokenConds[0]
            : sql.join(tokenConds, sql` AND `);
      if (searchCond !== null) {
        conds.push(searchCond);
      }
    }

    const whereClause = and(...conds);

    const rawRows = await this.db
      .select({
        userId: schema.subscriptions.userId,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
        phone: schema.users.phone,
        planName: schema.subscriptionPlans.name,
        expiryDate: schema.subscriptions.endDate,
        daysOverdue: sql<number>`DATEDIFF(CURDATE(), ${schema.subscriptions.endDate})`,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.subscriptions.userId),
        ),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .where(whereClause);

    // Dedup per member, keeping the most recent expiry (smallest daysOverdue).
    const expiredByUser = new Map<number, ExpiredMemberRow>();
    for (const r of rawRows) {
      const daysOverdue = Number(r.daysOverdue);
      const existing = expiredByUser.get(r.userId);
      if (existing && existing.daysOverdue <= daysOverdue) {
        continue;
      }
      const memberName = `${r.firstName ?? ""} ${r.lastName ?? ""}`.trim();
      expiredByUser.set(r.userId, {
        userId: r.userId,
        memberName,
        memberPhone: r.phone ?? null,
        planName: r.planName,
        // The WHERE clause guarantees end_date is non-null (end_date < CURDATE()).
        expiryDate: r.expiryDate as string,
        daysOverdue,
      });
    }

    // Most recent expiry first (daysOverdue ASC). WR-03: userId tiebreaker so
    // ties (several members expiring the same day — common with monthly cycles)
    // keep a stable, deterministic order across the page-1 and page-2 requests.
    // Without it the JS slice could duplicate or drop a row on "Cargar más".
    const allRows = [...expiredByUser.values()].sort(
      (a, b) => a.daysOverdue - b.daysOverdue || a.userId - b.userId,
    );

    const total = allRows.length;
    const rows = allRows.slice(offset, offset + limit);

    return { rows, total, page, limit };
  }

  // ─── Trial Conversion (Phase 102-07) ─────────────────────────────────────

  /**
   * Surface the trial→alumno conversion funnel for the Reportes tab.
   *
   * Date window semantics: `dateFrom`/`dateTo` filter on the *first trial's*
   * booking_date, i.e. "of the leads whose first trial was in this window,
   * how many converted?" — not "which conversions happened in this window".
   *
   * Country-scoped via filters.country (and optionally a single branchId).
   * Virtual branches are included on country match to mirror the rest of
   * the admin country-scope behaviour.
   */
  async getTrialConversionReport(
    ctx: TenantContext,
    filters: TrialConversionFilters,
  ): Promise<TrialConversionReport> {
    // Subquery: each lead's first trial (one row per user with is_trial=1,
    // giving the earliest trial's schedule + booking_date). Used as the
    // join key for per-branch / per-hour / per-shift breakdowns.
    //
    // We hit this subquery repeatedly below — inline SQL to keep the
    // query planner's job simple rather than materializing into a temp.
    const firstTrialSQL = sql`
      (
        SELECT
          b.member_id AS user_id,
          MIN(b.booking_date) AS trial_date,
          (
            SELECT b2.schedule_id
            FROM bookings b2
            WHERE b2.member_id = b.member_id
              AND b2.is_trial = 1
              AND b2.tenant_id = ${ctx.tenantId}
            ORDER BY b2.booking_date ASC, b2.id ASC
            LIMIT 1
          ) AS first_schedule_id
        FROM bookings b
        WHERE b.is_trial = 1
          AND b.tenant_id = ${ctx.tenantId}
        GROUP BY b.member_id
      )
    `;

    const dateFrom = filters.dateFrom ?? "1970-01-01";
    const dateTo = filters.dateTo ?? "9999-12-31";
    const country = filters.country ?? "AR";
    const branchIdFilter =
      filters.branchId !== undefined
        ? sql`AND s.branch_id = ${filters.branchId}`
        : sql`AND (br.country = ${country} OR br.is_virtual = 1)`;

    // Totals: one query that hits every lead matching the window + scope,
    // returns converted flag + days-to-convert for median + revenue sum.
    const rowsForStats = await this.db.execute<{
      user_id: number;
      converted: number;
      days_to_convert: number | null;
      revenue: number;
    }>(sql`
      SELECT
        ft.user_id,
        CASE WHEN u.converted_at IS NOT NULL THEN 1 ELSE 0 END AS converted,
        CASE
          WHEN u.converted_at IS NOT NULL
          THEN DATEDIFF(u.converted_at, ft.trial_date)
          ELSE NULL
        END AS days_to_convert,
        COALESCE((
          SELECT SUM(fx.amount)
          FROM financial_transactions fx
          WHERE fx.tenant_id = ${ctx.tenantId}
            AND fx.member_id = ft.user_id
            AND ${sql.raw(firmMoneySqlFor("fx"))}
            AND fx.direction = 'inflow'
            AND fx.kind IN ('plan_charge', 'debt_settlement')
        ), 0) AS revenue
      FROM ${firstTrialSQL} AS ft
      JOIN users u ON u.id = ft.user_id AND u.tenant_id = ${ctx.tenantId}
      JOIN schedules s ON s.id = ft.first_schedule_id
      JOIN branches br ON br.id = s.branch_id
      WHERE ft.trial_date >= ${dateFrom}
        AND ft.trial_date <= ${dateTo}
        ${branchIdFilter}
    `);

    const stats = rowsForStats[0] as unknown as Array<{
      user_id: number;
      converted: number;
      days_to_convert: number | null;
      revenue: number;
    }>;

    const trialsCount = stats.length;
    const convertedRows = stats.filter((r) => r.converted === 1);
    const convertedCount = convertedRows.length;
    const conversionRatePct =
      trialsCount > 0 ? (convertedCount * 100) / trialsCount : 0;

    const daysList = convertedRows
      .map((r) => Number(r.days_to_convert))
      .filter((d) => Number.isFinite(d))
      .sort((a, b) => a - b);
    const medianDaysToConvert = median(daysList);

    const revenueFromConverted = convertedRows.reduce(
      (acc, r) => acc + Number(r.revenue ?? 0),
      0,
    );
    const revenuePerTrial =
      trialsCount > 0 ? revenueFromConverted / trialsCount : 0;

    // Breakdowns — three grouped queries with the same scope filters.
    const byBranchRaw = await this.db.execute<{
      branch_id: number;
      branch_name: string;
      trials_count: number;
      converted_count: number;
    }>(sql`
      SELECT
        br.id AS branch_id,
        br.name AS branch_name,
        COUNT(*) AS trials_count,
        SUM(CASE WHEN u.converted_at IS NOT NULL THEN 1 ELSE 0 END) AS converted_count
      FROM ${firstTrialSQL} AS ft
      JOIN users u ON u.id = ft.user_id AND u.tenant_id = ${ctx.tenantId}
      JOIN schedules s ON s.id = ft.first_schedule_id
      JOIN branches br ON br.id = s.branch_id
      WHERE ft.trial_date >= ${dateFrom}
        AND ft.trial_date <= ${dateTo}
        ${branchIdFilter}
      GROUP BY br.id, br.name
      ORDER BY br.name ASC
    `);

    const byBranch = (
      byBranchRaw[0] as unknown as Array<{
        branch_id: number;
        branch_name: string;
        trials_count: number;
        converted_count: number;
      }>
    ).map((r) => {
      const t = Number(r.trials_count);
      const c = Number(r.converted_count);
      return {
        branchId: Number(r.branch_id),
        branchName: String(r.branch_name),
        trialsCount: t,
        convertedCount: c,
        conversionRatePct: t > 0 ? (c * 100) / t : 0,
      };
    });

    const byHourRaw = await this.db.execute<{
      hour: string;
      trials_count: number;
      converted_count: number;
    }>(sql`
      SELECT
        DATE_FORMAT(s.start_time, '%H:00') AS hour,
        COUNT(*) AS trials_count,
        SUM(CASE WHEN u.converted_at IS NOT NULL THEN 1 ELSE 0 END) AS converted_count
      FROM ${firstTrialSQL} AS ft
      JOIN users u ON u.id = ft.user_id AND u.tenant_id = ${ctx.tenantId}
      JOIN schedules s ON s.id = ft.first_schedule_id
      JOIN branches br ON br.id = s.branch_id
      WHERE ft.trial_date >= ${dateFrom}
        AND ft.trial_date <= ${dateTo}
        ${branchIdFilter}
      GROUP BY hour
      ORDER BY hour ASC
    `);

    const byHourSlot = (
      byHourRaw[0] as unknown as Array<{
        hour: string;
        trials_count: number;
        converted_count: number;
      }>
    ).map((r) => {
      const t = Number(r.trials_count);
      const c = Number(r.converted_count);
      return {
        hour: String(r.hour),
        trialsCount: t,
        convertedCount: c,
        conversionRatePct: t > 0 ? (c * 100) / t : 0,
      };
    });

    const byShiftRaw = await this.db.execute<{
      shift: "TM" | "TT";
      trials_count: number;
      converted_count: number;
    }>(sql`
      SELECT
        CASE WHEN s.start_time < '13:00:00' THEN 'TM' ELSE 'TT' END AS shift,
        COUNT(*) AS trials_count,
        SUM(CASE WHEN u.converted_at IS NOT NULL THEN 1 ELSE 0 END) AS converted_count
      FROM ${firstTrialSQL} AS ft
      JOIN users u ON u.id = ft.user_id AND u.tenant_id = ${ctx.tenantId}
      JOIN schedules s ON s.id = ft.first_schedule_id
      JOIN branches br ON br.id = s.branch_id
      WHERE ft.trial_date >= ${dateFrom}
        AND ft.trial_date <= ${dateTo}
        ${branchIdFilter}
      GROUP BY shift
      ORDER BY shift ASC
    `);

    const byShift = (
      byShiftRaw[0] as unknown as Array<{
        shift: "TM" | "TT";
        trials_count: number;
        converted_count: number;
      }>
    ).map((r) => {
      const t = Number(r.trials_count);
      const c = Number(r.converted_count);
      return {
        shift: r.shift,
        trialsCount: t,
        convertedCount: c,
        conversionRatePct: t > 0 ? (c * 100) / t : 0,
      };
    });

    // Pending leads: un-converted, sorted oldest trial first (most stale).
    const pendingRaw = await this.db.execute<{
      user_id: number;
      first_name: string;
      last_name: string;
      phone: string | null;
      branch_id: number;
      branch_name: string;
      trial_date: string;
      days_since_trial: number;
    }>(sql`
      SELECT
        ft.user_id,
        u.first_name,
        u.last_name,
        u.phone,
        br.id AS branch_id,
        br.name AS branch_name,
        ft.trial_date,
        DATEDIFF(CURDATE(), ft.trial_date) AS days_since_trial
      FROM ${firstTrialSQL} AS ft
      JOIN users u ON u.id = ft.user_id AND u.tenant_id = ${ctx.tenantId}
      JOIN schedules s ON s.id = ft.first_schedule_id
      JOIN branches br ON br.id = s.branch_id
      WHERE ft.trial_date >= ${dateFrom}
        AND ft.trial_date <= ${dateTo}
        AND u.converted_at IS NULL
        AND u.deleted_at IS NULL
        ${branchIdFilter}
      ORDER BY ft.trial_date ASC, u.first_name ASC
    `);

    const pendingLeads = (
      pendingRaw[0] as unknown as Array<{
        user_id: number;
        first_name: string;
        last_name: string;
        phone: string | null;
        branch_id: number;
        branch_name: string;
        trial_date: string;
        days_since_trial: number;
      }>
    ).map((r) => ({
      userId: Number(r.user_id),
      firstName: String(r.first_name ?? ""),
      lastName: String(r.last_name ?? ""),
      phone: r.phone ? String(r.phone) : null,
      branchId: Number(r.branch_id),
      branchName: String(r.branch_name),
      trialDate:
        typeof r.trial_date === "string"
          ? r.trial_date.slice(0, 10)
          : new Date(r.trial_date).toISOString().slice(0, 10),
      daysSinceTrial: Number(r.days_since_trial),
    }));

    return {
      totals: {
        trialsCount,
        convertedCount,
        conversionRatePct,
        medianDaysToConvert,
        revenueFromConverted,
        revenuePerTrial,
      },
      byBranch,
      byHourSlot,
      byShift,
      pendingLeads,
    };
  }

  // ─── Trial Sessions Report (Phase 114-05) ─────────────────────────────────
  //
  // One row per LEAD (user), NOT per booking (D-03 / D-42 / D-43).
  //
  // The driver of the SELECT is a derived table `latest_trial` that picks the
  // single representative trial booking per user: the latest non-cancelado
  // trial. We use MAX(id) as the tiebreaker — within a user, larger id ⇒
  // later booking (auto-increment + same-day reactivations land at the
  // latest id). The derived-table form is used (rather than a CTE) to
  // mirror the inline-subquery style already used by
  // `getTrialConversionReport` on this codebase, and works identically on
  // MySQL 5.7 and 8.x.
  //
  // Country scope replicates D-24: include branches where
  // `branch.country = ${country}` OR `branch.is_virtual = 1`.
  //
  // SQL injection: every user-input filter (branchId, dateFrom, dateTo,
  // leadStatus[], shift, gestionaUserId, daysWithoutConvertingMin, search,
  // page, limit) flows through drizzle's parameterized `sql\`... ${val} ...\``
  // template tag, never `sql.raw` and never string concatenation. The Zod/AJV
  // schema layer is the first defense (integer/enum enforcement); this is
  // defense-in-depth (T-114-05-04).

  /**
   * `GET /api/admin/reports/trial-sessions` (brief Nacho, 2026-09-26,
   * "cadencia de mensajes en Sesiones de Prueba"). Granularidad: **1 fila por
   * SESIÓN** (booking `is_trial=1`), no por lead — cambio intencional desde
   * la Fase 114-05, que deduplicaba por lead vía una derived table
   * `latest_trial` (`MAX(booking.id)` por `member_id`). Incluye las sesiones
   * canceladas que tienen una hija de reagenda (se muestran como
   * "Reagendada") y las canceladas al marcarlas Perdida antes de la clase
   * (2026-11-24, tienen `lost_reason`); las canceladas por cualquier otro
   * motivo siguen fuera.
   *
   * SIN paginar en SQL: `sessionStatus`/`nextAction`/`pendingThisShift` son
   * DERIVADOS (motor `trial-cadence.ts`) y dependen de contexto que no vive
   * en una sola fila (cadena de reagendas, parámetros de `system_settings`,
   * `now`), así que el fetch trae TODO lo que matchea los filtros "de SQL"
   * (sede/país/fecha/turno/lead/búsqueda/origen — ver
   * `buildTrialSessionsConditions`) hasta `TRIAL_SESSIONS_FETCH_CAP`, deriva
   * cada fila en JS, aplica ahí los filtros derivados
   * (`attended`/`sessionStatus`/`pendingThisShift`), calcula los KPIs sobre
   * el set de SQL completo, antes de esos filtros derivados (ver
   * `computeTrialSessionKpis`), y recién ahí pagina en memoria. Un
   * gimnasio no genera decenas de miles de sesiones de prueba activas o
   * recientes a la vez — ver `exportTrialSessions`, que ya usaba el mismo
   * cap de seguridad para su propio "traer todo".
   */
  async getTrialSessionsReport(
    ctx: TenantContext,
    filters: TrialSessionsFilters,
  ): Promise<TrialSessionsReport> {
    const page = filters.page ?? 1;
    const limit = filters.limit ?? 50;

    const conds = this.buildTrialSessionsConditions(filters);
    const dbRows = await this.fetchTrialSessionRawRows(
      ctx,
      conds,
      TRIAL_SESSIONS_FETCH_CAP,
    );
    if (dbRows.length >= TRIAL_SESSIONS_FETCH_CAP) {
      // El tope de seguridad se alcanzó: `total`/`kpis` de abajo se calculan
      // SOLO sobre estas filas — hay sesiones que matchean los filtros de SQL
      // y no llegaron a verse. No truncar en silencio (revisión 2026-09-26).
      this.log.warn(
        { tenantId: ctx.tenantId, cap: TRIAL_SESSIONS_FETCH_CAP, filters },
        "trial sessions report: fetch cap reached, results may be truncated",
      );
    }
    const allRows = await this.buildTrialSessionRows(ctx, dbRows);

    const filtered = allRows.filter((row) => {
      if (filters.attended !== undefined) {
        // D-08: 'true'→"si", 'false'→"no", 'pending'→null (clase sin terminar).
        const wantedAttended =
          filters.attended === "true"
            ? "si"
            : filters.attended === "false"
              ? "no"
              : null;
        if (row.attended !== wantedAttended) return false;
      }
      if (
        filters.sessionStatus !== undefined &&
        filters.sessionStatus.length > 0 &&
        !filters.sessionStatus.includes(row.sessionStatus)
      ) {
        return false;
      }
      if (filters.pendingThisShift === true && !row.isPendingThisShift) {
        return false;
      }
      return true;
    });

    // KPIs sobre `allRows` (pre filtros de Estado/pendientes) — ver
    // `computeTrialSessionKpis`.
    const kpis = computeTrialSessionKpis(allRows);
    const total = filtered.length;
    const start = (page - 1) * limit;
    const rows = filtered
      .slice(start, start + limit)
      // `isPendingThisShift` es un campo auxiliar interno (filtro/KPI) — no es
      // parte del contrato público de `TrialSessionsRow`.
      .map(({ isPendingThisShift: _p, ...row }) => row);

    return { rows, total, page, limit, kpis };
  }

  /**
   * Conteos crudos del embudo por SEDE DE LA CLASE (D-13), en una sola pasada
   * por tenant. Método del Tablero semanal (fase 206): coincide, sede por
   * sede, con `getTrialSessionsReport({ branchId, dateFrom, dateTo }).kpis`
   * porque reusa los mismos helpers (`buildTrialSessionsConditions`,
   * `fetchTrialSessionRawRows`, `buildTrialSessionRows`) y el mismo conteo
   * (`tallyTrialSessions`). Las sedes sin sesiones en el rango no aparecen en
   * el mapa. Alcance por país/sede: lo resuelve el caller sobre las claves.
   */
  async getTrialSessionTalliesByBranch(
    ctx: TenantContext,
    range: { dateFrom: string; dateTo: string },
  ): Promise<Map<number, TrialSessionTally>> {
    const conds = this.buildTrialSessionsConditions({
      dateFrom: range.dateFrom,
      dateTo: range.dateTo,
    });
    const dbRows = await this.fetchTrialSessionRawRows(
      ctx,
      conds,
      TRIAL_SESSIONS_FETCH_CAP,
    );
    if (dbRows.length >= TRIAL_SESSIONS_FETCH_CAP) {
      this.log.warn(
        {
          tenantId: ctx.tenantId,
          cap: TRIAL_SESSIONS_FETCH_CAP,
          dateFrom: range.dateFrom,
          dateTo: range.dateTo,
        },
        "weekly board trial tallies: fetch cap reached, results may be truncated",
      );
    }
    const allRows = await this.buildTrialSessionRows(ctx, dbRows);

    const byBranch = new Map<number, TrialSessionRowInternal[]>();
    for (const row of allRows) {
      const group = byBranch.get(row.branchId);
      if (group) group.push(row);
      else byBranch.set(row.branchId, [row]);
    }

    const result = new Map<number, TrialSessionTally>();
    for (const [branchId, rows] of byBranch) {
      result.set(branchId, tallyTrialSessions(rows));
    }
    return result;
  }

  /**
   * Resuelve UNA fila del reporte de sesiones de prueba por `bookingId` —
   * usado por `TrialFollowupService` para devolver la fila recalculada tras
   * un PATCH de followup o una reagenda (mismo patrón que
   * `RenewalsService.fetchSingleRow`). `null` si la sesión no existe en el
   * tenant (el caller ya validó alcance de sede antes de llamar acá).
   */
  async getTrialSessionRowByBookingId(
    ctx: TenantContext,
    bookingId: number,
  ): Promise<TrialSessionsRow | null> {
    const dbRows = await this.fetchTrialSessionRawRows(
      ctx,
      sql` AND b.id = ${bookingId}`,
      1,
    );
    if (dbRows.length === 0) return null;
    const [row] = await this.buildTrialSessionRows(ctx, dbRows);
    if (!row) return null;
    const { isPendingThisShift: _p, ...rest } = row;
    return rest;
  }

  /**
   * SELECT + JOINs base del reporte de sesiones de prueba, compartido entre
   * `getTrialSessionsReport` (con TODOS los filtros de usuario) y
   * `getTrialSessionRowByBookingId` (con un `WHERE b.id = ?` puntual) — DRY:
   * un solo lugar con el grafo de JOINs (booking → schedule → branch → user →
   * followup + 4 users de "quién mandó cada mensaje").
   */
  private async fetchTrialSessionRawRows(
    ctx: TenantContext,
    extraConds: SQL,
    limit: number,
  ): Promise<TrialSessionRawRow[]> {
    const rawRows = await this.db.execute<TrialSessionRawRow>(sql`
      SELECT
        b.id                AS booking_id,
        u.id                AS user_id,
        u.first_name        AS first_name,
        u.last_name         AS last_name,
        u.phone             AS phone,
        b.booking_date      AS booking_date,
        b.booked_at         AS booked_at,
        b.booking_status    AS booking_status,
        s.start_time        AS start_time,
        s.end_time          AS end_time,
        br.id               AS branch_id,
        br.name             AS branch_name,
        br.timezone         AS branch_timezone,
        br.country          AS branch_country,
        br.trial_morning_start   AS trial_morning_start,
        br.trial_morning_end     AS trial_morning_end,
        br.trial_afternoon_start AS trial_afternoon_start,
        br.trial_afternoon_end   AS trial_afternoon_end,
        a.id                AS attendance_id,
        u.lead_status       AS lead_status,
        u.lead_notes        AS lead_notes,
        u.purchased_plan_id AS purchased_plan_id,
        pp.name             AS purchased_plan_name,
        u.converted_at      AS converted_at,
        creator.id          AS creator_id,
        creator.first_name  AS creator_first_name,
        creator.last_name   AS creator_last_name,
        u.lead_status_source AS lead_status_source,
        b.source            AS booking_source,
        u.trial_followup_started_at AS trial_followup_started_at,
        (SELECT COUNT(*) FROM ${schema.bookings} AS rc
          WHERE rc.member_id = u.id
            AND rc.is_trial = 1
            AND rc.booking_status = 'cancelado'
            AND NOT EXISTS (
              SELECT 1 FROM ${schema.trialFollowups} AS lrc
              WHERE lrc.tenant_id = ${ctx.tenantId}
                AND lrc.booking_id = rc.id
                AND lrc.lost_reason IS NOT NULL
            )) AS reschedules,
        tf.id                          AS followup_id,
        tf.m1_sent_at                  AS m1_sent_at,
        tf.m1_sent_by                  AS m1_sent_by,
        m1u.first_name                 AS m1_sent_by_first_name,
        m1u.last_name                  AS m1_sent_by_last_name,
        tf.m2_kind                     AS m2_kind,
        tf.m2_sent_at                  AS m2_sent_at,
        tf.m2_sent_by                  AS m2_sent_by,
        m2u.first_name                 AS m2_sent_by_first_name,
        m2u.last_name                  AS m2_sent_by_last_name,
        tf.m3_sent_at                  AS m3_sent_at,
        tf.m3_sent_by                  AS m3_sent_by,
        m3u.first_name                 AS m3_sent_by_first_name,
        m3u.last_name                  AS m3_sent_by_last_name,
        tf.responded_at                AS responded_at,
        tf.responded_by                AS responded_by,
        respu.first_name               AS responded_by_first_name,
        respu.last_name                AS responded_by_last_name,
        tf.lost_reason                 AS lost_reason,
        tf.lost_note                   AS lost_note,
        tf.rescheduled_from_booking_id AS rescheduled_from_booking_id
      FROM ${schema.bookings} AS b
      JOIN ${schema.schedules} AS s ON s.id = b.schedule_id
      JOIN ${schema.branches}  AS br ON br.id = s.branch_id
      JOIN ${schema.users}     AS u ON u.id = b.member_id AND u.tenant_id = ${ctx.tenantId}
      LEFT JOIN ${schema.attendance} AS a
        ON a.member_id = b.member_id
       AND a.schedule_id = b.schedule_id
       AND a.session_date = b.booking_date
       AND a.attendance_status = 'confirmado'
      LEFT JOIN ${schema.users} AS creator ON creator.id = u.created_by AND creator.tenant_id = ${ctx.tenantId}
      LEFT JOIN ${schema.subscriptionPlans} AS pp ON pp.id = u.purchased_plan_id
      LEFT JOIN ${schema.trialFollowups} AS tf ON tf.tenant_id = ${ctx.tenantId} AND tf.booking_id = b.id
      LEFT JOIN ${schema.users} AS m1u ON m1u.id = tf.m1_sent_by AND m1u.tenant_id = ${ctx.tenantId}
      LEFT JOIN ${schema.users} AS m2u ON m2u.id = tf.m2_sent_by AND m2u.tenant_id = ${ctx.tenantId}
      LEFT JOIN ${schema.users} AS m3u ON m3u.id = tf.m3_sent_by AND m3u.tenant_id = ${ctx.tenantId}
      LEFT JOIN ${schema.users} AS respu ON respu.id = tf.responded_by AND respu.tenant_id = ${ctx.tenantId}
      WHERE u.deleted_at IS NULL
        AND b.tenant_id = ${ctx.tenantId}
        AND b.is_trial = 1
        AND (
          b.booking_status <> 'cancelado'
          OR EXISTS (
            SELECT 1 FROM ${schema.trialFollowups} AS ctf
            WHERE ctf.tenant_id = ${ctx.tenantId} AND ctf.rescheduled_from_booking_id = b.id
          )
          OR tf.lost_reason IS NOT NULL
        )
        ${extraConds}
      ORDER BY b.booking_date DESC, b.id DESC
      LIMIT ${limit}
    `);
    return rawRows[0] as unknown as TrialSessionRawRow[];
  }

  /**
   * Cuántas SP creadas desde la app siguen sin que nadie inicie su seguimiento.
   * Alimenta la "pelotita" del drawer. Reusa getTrialSessionsReport (misma
   * deduplicación por lead + country-scope) pidiendo sólo el total: la página de
   * datos es de 1 fila y se descarta.
   */
  async getAppTrialsPendingCount(
    ctx: TenantContext,
    country?: "AR" | "ES",
    /**
     * 2026-09-08 — alcance forzado por sede (`enforcedBranchIds`, rol
     * `admin_sede`). La pelotita tiene que contar lo de SU sede, no lo del país.
     * El motor (`getTrialSessionsReport`) ya filtra por `branchId`, así que
     * esto sólo ensancha la firma del wrapper. Se pasa la primera sede porque
     * el filtro de abajo es de una sola sede — hoy el rol tiene exactamente una
     * (ver `enforceBranchScope`, que devuelve 400 si tiene más de una y no
     * eligió), y con la lista vacía el `-1` deja el contador en cero.
     */
    branchIds?: number[],
  ): Promise<number> {
    const branchId = branchIds === undefined ? undefined : (branchIds[0] ?? -1);
    const { total } = await this.getTrialSessionsReport(ctx, {
      country: branchId === undefined ? country : undefined,
      branchId,
      origin: "app",
      pendingFollowup: true,
      page: 1,
      limit: 1,
    });
    return total;
  }

  /**
   * Export form: same query, no pagination, hard cap at 10000 rows (D-26 /
   * T-114-05-03). Returns the CSV body as a string WITHOUT the UTF-8 BOM —
   * the BOM is prepended at the route layer so that test fixtures can opt
   * out cleanly if needed.
   *
   * RFC 4180 escaping: fields containing comma, double-quote, CR, or LF
   * are wrapped in double quotes; any literal double quote is doubled.
   *
   * Spanish headers (literal accented chars; the file is UTF-8):
   *   Lead, Fecha, Creación, Hora, Sucursal, Profe, Asistió, Estado del Lead,
   *   Plan comprado, Gestiona, Comentarios, Turno, Periodo, Semana
   *
   * Date format: DD/MM/YYYY (D-05). Hora: HH:MM (D-06). Asistió: "Sí" / "No"
   * / "" (D-08).
   *
   * "Profe" es el profe atribuido a esa clase por el roster effective-dated —
   * el MISMO que recibe las puntuaciones de esa sesión (ver
   * roster-attribution.ts). Queda vacío cuando la sucursal no tenía roster
   * cargado para ese día/turno en esa semana. Es una columna del export
   * únicamente: el listado JSON del reporte no lo devuelve.
   */
  async exportTrialSessions(
    ctx: TenantContext,
    filters: TrialSessionsFilters,
  ): Promise<string> {
    // D-26 / T-114-05-03 — hard cap. Override pagination, fetch the full set.
    const HARD_CAP = 10000;
    const data = await this.getTrialSessionsReport(ctx, {
      ...filters,
      page: 1,
      limit: HARD_CAP,
    });

    const rosterIndex = await this.loadRosterAttribution(ctx, data.rows);

    const headers = [
      "Lead",
      "Teléfono",
      "Fecha",
      "Creación",
      "Hora",
      "Sucursal",
      "Profe",
      "Asistió",
      "Estado del Lead",
      "Plan comprado",
      "Gestiona",
      "Comentarios",
      "Turno",
      "Periodo",
      "Semana",
      "Reprogramaciones",
      "Origen estado",
    ];

    const lines: string[] = [headers.map(csvEscape).join(",")];
    for (const row of data.rows) {
      const fechaDDMMYYYY = isoToDDMMYYYY(row.bookingDate);
      const creacionDDMMYYYY = isoToDDMMYYYY(row.bookingCreatedAt);
      const asistidoLabel =
        row.attended === "si" ? "Sí" : row.attended === "no" ? "No" : "";
      const estadoLabel = leadStatusLabelES(row.leadStatusEffective);
      const gestionaName = row.createdBy?.name ?? "";
      const turnoLabel = row.shift === "TM" ? "Mañana" : "Tarde";
      const origenLabel =
        row.leadStatusSource === "manual" ? "Manual" : "Automático";
      const profeName =
        rosterIndex.resolve({
          branchId: row.branchId,
          sessionDate: row.bookingDate,
          startTime: row.startTime,
        })?.coachName ?? "";
      const cells = [
        row.lead,
        row.phone ?? "",
        fechaDDMMYYYY,
        creacionDDMMYYYY,
        row.startTime,
        row.branchName,
        profeName,
        asistidoLabel,
        estadoLabel,
        row.purchasedPlanName ?? "",
        gestionaName,
        row.leadNotes ?? "",
        turnoLabel,
        row.period,
        row.weekRange,
        String(row.reschedules),
        origenLabel,
      ];
      lines.push(cells.map(csvEscape).join(","));
    }

    // CRLF per RFC 4180 (Excel-friendly).
    return lines.join("\r\n") + "\r\n";
  }

  /**
   * Change-points del roster necesarios para atribuir el profe de las filas
   * dadas, en UNA query. Resolver clase por clase sería un N+1 de hasta 10000
   * queries (el cap del export).
   *
   * Se traen TODOS los change-points de las sucursales involucradas cuya semana
   * sea <= la semana más nueva del export: los posteriores no pueden aplicar a
   * ninguna de estas clases, y los anteriores sí (una clase vieja hereda un
   * change-point viejo, así que no se puede acotar por abajo).
   */
  private async loadRosterAttribution(
    ctx: TenantContext,
    rows: TrialSessionsRow[],
  ): Promise<RosterAttributionIndex> {
    if (rows.length === 0) {
      return new RosterAttributionIndex([]);
    }

    const branchIds = [...new Set(rows.map((r) => r.branchId))];
    const maxWeekStart = rows
      .map((r) => isoWeekStart(r.bookingDate))
      .reduce((max, w) => (w > max ? w : max));

    const changePoints = await this.db
      .select({
        branchId: schema.classCoachAssignments.branchId,
        weekStartDate: schema.classCoachAssignments.weekStartDate,
        dayOfWeek: schema.classCoachAssignments.dayOfWeek,
        slot: schema.classCoachAssignments.slot,
        coachId: schema.classCoachAssignments.coachId,
        firstName: schema.users.firstName,
        lastName: schema.users.lastName,
      })
      .from(schema.classCoachAssignments)
      .innerJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.classCoachAssignments.coachId),
        ),
      )
      .where(
        and(
          inArray(schema.classCoachAssignments.branchId, branchIds),
          lte(schema.classCoachAssignments.weekStartDate, maxWeekStart),
        ),
      );

    return new RosterAttributionIndex(
      changePoints.map((cp) => ({
        branchId: cp.branchId,
        weekStartDate: cp.weekStartDate,
        dayOfWeek: cp.dayOfWeek,
        slot: cp.slot,
        coachId: cp.coachId,
        coachName: [cp.firstName, cp.lastName].filter(Boolean).join(" ").trim(),
      })),
    );
  }

  /**
   * Build the WHERE-fragment list for getTrialSessionsReport. All user-input
   * values are bound via drizzle's `${...}` parameter interpolation — never
   * string-concatenated. The Zod/AJV layer (T1) is the first defense (integer
   * + enum enforcement); this is defense-in-depth (T-114-05-04).
   *
   * Returned shape: a single SQL fragment of the form ` AND <p1> AND <p2>...`
   * (note the leading ` AND ` so it composes cleanly after `u.deleted_at IS
   * NULL` in the caller). Empty filters yield an empty fragment.
   *
   * Cadencia de mensajes (2026-09-26): la granularidad pasó de "1 fila por
   * lead" a "1 fila por sesión" (ver docblock de `getTrialSessionsReport`),
   * así que la vieja derived table `latest_trial` (b2/s2/br2) desapareció —
   * ya no hace falta elegir "cuál SP representa al lead", cada booking es su
   * propia fila. `attended`/`sessionStatus`/`pendingThisShift` NO viven acá:
   * son derivados que dependen de contexto fuera de una sola fila (cadena de
   * reagendas, `system_settings`, `now`) y se filtran en JS después de
   * `buildTrialSessionRows` — ver `getTrialSessionsReport`.
   */
  private buildTrialSessionsConditions(filters: TrialSessionsFilters): SQL {
    const preds: SQL[] = [];

    // D-24 country scope — branch's country must match OR branch is virtual.
    if (filters.country !== undefined) {
      preds.push(sql`(br.country = ${filters.country} OR br.is_virtual = 1)`);
    }

    if (filters.branchId !== undefined) {
      preds.push(sql`br.id = ${filters.branchId}`);
    }

    if (filters.dateFrom !== undefined) {
      preds.push(sql`b.booking_date >= ${filters.dateFrom}`);
    }
    if (filters.dateTo !== undefined) {
      preds.push(sql`b.booking_date <= ${filters.dateTo}`);
    }

    if (filters.leadStatus !== undefined && filters.leadStatus.length > 0) {
      // The UI shows `leadStatusEffective` which is derived (see
      // buildTrialSessionRows): `lead_status ?? (converted ? 'ganado' : 'en_seguimiento')`.
      // Filtering must match the same derivation, otherwise rows with
      // `lead_status IS NULL` (which display as 'en_seguimiento' or 'ganado'
      // depending on converted_at) get excluded from their own filter.
      // Each enum value is bound as a parameter; SQL injection-safe.
      const placeholders = sql.join(
        filters.leadStatus.map((v) => sql`${v}`),
        sql`, `,
      );
      const orParts: SQL[] = [sql`u.lead_status IN (${placeholders})`];
      if (filters.leadStatus.includes("en_seguimiento")) {
        orParts.push(sql`(u.lead_status IS NULL AND u.converted_at IS NULL)`);
      }
      if (filters.leadStatus.includes("ganado")) {
        orParts.push(
          sql`(u.lead_status IS NULL AND u.converted_at IS NOT NULL)`,
        );
      }
      preds.push(sql`(${sql.join(orParts, sql` OR `)})`);
    }

    // `attended` YA NO es un predicado SQL (2026-09-26): la derivación D-01
    // ahora depende de "clase terminada" (inicio+duración en tz de sede), no
    // de una comparación de fecha calendario — se filtra en JS después de
    // `buildTrialSessionRows` (ver `getTrialSessionsReport`).

    if (filters.shift !== undefined) {
      if (filters.shift === "TM") {
        preds.push(sql`s.start_time < '12:00'`);
      } else {
        preds.push(sql`s.start_time >= '12:00'`);
      }
    }

    if (filters.gestionaUserId !== undefined) {
      // D-44: the route layer is responsible for silently stripping this
      // when the caller is not owner. The service trusts the shape it
      // receives. Bound as a parameter for SQL-injection safety.
      preds.push(sql`u.created_by = ${filters.gestionaUserId}`);
    }

    if (filters.leadStatusSource !== undefined) {
      // D-05/D-06: filtro por origen del estado del lead. `auto` incluye las
      // filas con `lead_status_source IS NULL` (histórico/desconocido, que el
      // cron trata como automático). `manual` matchea sólo el valor exacto.
      // Bound con `${...}` (T-164-05) — nunca sql.raw/concat.
      if (filters.leadStatusSource === "auto") {
        preds.push(
          sql`(u.lead_status_source = 'auto' OR u.lead_status_source IS NULL)`,
        );
      } else {
        preds.push(sql`u.lead_status_source = ${filters.leadStatusSource}`);
      }
    }

    if (filters.daysWithoutConvertingMin !== undefined) {
      // D-40: only applies to non-converted leads. `b.booking_date` IS the
      // user's representative trial (latest non-cancelado) by construction
      // of the `latest_trial` derived table — no per-user MIN ambiguity.
      //
      // PARAMETERIZATION (T-114-05-04 / defense in depth): the integer is
      // bound via drizzle template-tag `${...}`. Zod/AJV already enforced
      // integer minimum:0 at the schema layer.
      preds.push(
        sql`u.converted_at IS NULL AND DATEDIFF(CURDATE(), b.booking_date) >= ${filters.daysWithoutConvertingMin}`,
      );
    }

    if (filters.search !== undefined && filters.search.trim().length > 0) {
      // The shared buildMemberNameSearchCondition() emits `users.first_name`
      // bare-column references via drizzle's `schema.users.firstName`. Our
      // query aliases `users AS u` and `users AS creator`, so referencing
      // the bare `users.first_name` would be ambiguous (and is actually
      // wrong — there is no un-aliased `users` table in the FROM clause).
      // Inline the predicate against the `u.` alias to avoid the conflict
      // while preserving the same token-AND semantics (search by first /
      // last / concat).
      const tokens = filters.search
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length > 0);
      const tokenPreds: SQL[] = tokens.map((token) => {
        const pattern = `%${token}%`;
        return sql`(u.first_name LIKE ${pattern}
          OR u.last_name LIKE ${pattern}
          OR CONCAT_WS(' ', u.first_name, u.last_name) LIKE ${pattern})`;
      });
      if (tokenPreds.length > 0) {
        preds.push(
          tokenPreds.length === 1
            ? tokenPreds[0]
            : sql.join(tokenPreds, sql` AND `),
        );
      }
    }

    if (filters.origin !== undefined) {
      // 'app' = la SP representativa la reservó el socio (source='self_service').
      // 'admin' = staff o legacy: source NULL o cualquier valor distinto de
      // self_service (el camino admin no escribe source → queda NULL). Bound con
      // `${...}` (defensa en profundidad).
      if (filters.origin === "app") {
        preds.push(sql`b.source = 'self_service'`);
      } else {
        preds.push(sql`(b.source IS NULL OR b.source <> 'self_service')`);
      }
    }

    if (filters.pendingFollowup === true) {
      // Pendiente de seguimiento: nadie lo tomó todavía Y el lead sigue en juego
      // (en_seguimiento explícito, o NULL sin convertir; excluye ganado/perdido).
      // Es la misma derivación de leadStatusEffective usada para 'en_seguimiento'.
      //
      // 2026-09-26 (cadencia): con granularidad por SESIÓN, un lead reagendado
      // deja una fila ancestro "Reagendada" que también matchea estos campos
      // de `users` (son a nivel usuario, no de sesión) — sin excluirla, la
      // "pelotita" de pendientes contaría de más. Se excluyen las filas que
      // YA tienen una hija de reagenda: solo la sesión ACTIVA de la cadena
      // cuenta para este contador.
      preds.push(
        sql`u.trial_followup_started_at IS NULL
          AND (u.lead_status = 'en_seguimiento'
               OR (u.lead_status IS NULL AND u.converted_at IS NULL))
          AND NOT EXISTS (
            SELECT 1 FROM ${schema.trialFollowups} AS pftf
            WHERE pftf.tenant_id = b.tenant_id AND pftf.rescheduled_from_booking_id = b.id
          )`,
      );
    }

    if (preds.length === 0) return sql``;
    return sql` AND ${sql.join(preds, sql` AND `)}`;
  }

  /**
   * Deriva TODAS las filas del reporte de sesiones de prueba a partir de las
   * filas crudas de `fetchTrialSessionRawRows` (brief Nacho, 2026-09-26).
   *
   * Resuelve en batch (sin N+1):
   *   1. Los 3 parámetros de `system_settings` (`trials.*`) — UNA sola vez.
   *   2. El mapa de vínculos de reagenda de TODO el tenant
   *      (`trial_followups.booking_id → rescheduled_from_booking_id`) — tabla
   *      chica, se resuelve la cadena en JS (Explicit over clever, mismo
   *      criterio que `RenewalsService.pickNextSubscription`) en vez de un
   *      `WITH RECURSIVE`.
   *   3. Las bookings enlazadas (hija/padre de una reagenda) que hace falta
   *      mostrar como link pero que pueden no estar en el set ya traído
   *      (p.ej. la hija cae fuera del rango de fecha filtrado).
   */
  private async buildTrialSessionRows(
    ctx: TenantContext,
    dbRows: TrialSessionRawRow[],
  ): Promise<TrialSessionRowInternal[]> {
    if (dbRows.length === 0) return [];

    const [retryHours, maxReschedules, cadenceStartDate] = await Promise.all([
      this.settingsService.getFollowupRetryHours(),
      this.settingsService.getMaxReschedules(),
      this.settingsService.getCadenceStartDate(),
    ]);

    const linkRows = await this.db
      .select({
        bookingId: schema.trialFollowups.bookingId,
        rescheduledFromBookingId:
          schema.trialFollowups.rescheduledFromBookingId,
      })
      .from(schema.trialFollowups)
      .where(tenantWhere(schema.trialFollowups, ctx));

    const parentOf = new Map<number, number>();
    const childOf = new Map<number, number>();
    for (const l of linkRows) {
      if (l.rescheduledFromBookingId !== null) {
        parentOf.set(l.bookingId, l.rescheduledFromBookingId);
        childOf.set(l.rescheduledFromBookingId, l.bookingId);
      }
    }

    const chainDepth = (bookingId: number): number => {
      let depth = 0;
      let cursor = bookingId;
      for (let i = 0; i < 20; i++) {
        const parent = parentOf.get(cursor);
        if (parent === undefined) return depth;
        depth += 1;
        cursor = parent;
      }
      return depth;
    };

    const linkedInfo = new Map<number, TrialRescheduleLinkedSession>();
    for (const r of dbRows) {
      linkedInfo.set(r.booking_id, {
        bookingId: r.booking_id,
        date: normalizeISODate(r.booking_date),
        startTime: r.start_time.slice(0, 5),
        branchName: r.branch_name,
      });
    }
    const knownIds = new Set(dbRows.map((r) => r.booking_id));
    const neededIds = new Set<number>();
    for (const r of dbRows) {
      const childId = childOf.get(r.booking_id);
      if (childId !== undefined && !knownIds.has(childId)) {
        neededIds.add(childId);
      }
      if (
        r.rescheduled_from_booking_id !== null &&
        !knownIds.has(r.rescheduled_from_booking_id)
      ) {
        neededIds.add(r.rescheduled_from_booking_id);
      }
    }
    if (neededIds.size > 0) {
      const extra = await this.db
        .select({
          bookingId: schema.bookings.id,
          date: schema.bookings.bookingDate,
          startTime: schema.schedules.startTime,
          branchName: schema.branches.name,
        })
        .from(schema.bookings)
        .innerJoin(
          schema.schedules,
          eq(schema.schedules.id, schema.bookings.scheduleId),
        )
        .innerJoin(
          schema.branches,
          eq(schema.branches.id, schema.schedules.branchId),
        )
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            inArray(schema.bookings.id, [...neededIds]),
          ),
        );
      for (const e of extra) {
        linkedInfo.set(e.bookingId, {
          bookingId: e.bookingId,
          date: e.date ?? "",
          startTime: e.startTime.slice(0, 5),
          branchName: e.branchName,
        });
      }
    }

    const now = new Date();

    return dbRows.map((r) => {
      const bookingDate = normalizeISODate(r.booking_date);
      const bookingCreatedAt = normalizeISODate(r.booked_at);
      const startTime = r.start_time.slice(0, 5);
      const endTime = r.end_time.slice(0, 5);
      const lead = trimJoin(r.first_name, r.last_name);
      const converted = r.converted_at !== null;
      const branchCountry: "AR" | "ES" =
        r.branch_country === "ES" ? "ES" : "AR";

      const shifts: TrialShiftConfig = {
        morningStart: r.trial_morning_start,
        morningEnd: r.trial_morning_end,
        afternoonStart: r.trial_afternoon_start,
        afternoonEnd: r.trial_afternoon_end,
      };

      // D-01 (SPEC decisión #1): Asistió si hay presente; si no, No asistió
      // SOLO cuando la clase YA TERMINÓ (inicio+duración, tz de sede) — NO
      // existe "asistencia sin cargar". Antes de eso, Agendada (null).
      const classEnd = buildClassDateTime(
        bookingDate,
        endTime,
        r.branch_timezone,
      );
      const attendedBool: boolean | null =
        r.attendance_id !== null
          ? true
          : now.getTime() >= classEnd.getTime()
            ? false
            : null;
      const attended: "si" | "no" | null =
        attendedBool === null ? null : attendedBool ? "si" : "no";

      const leadStatusEffective: "en_seguimiento" | "ganado" | "perdido" =
        r.lead_status ?? (converted ? "ganado" : "en_seguimiento");

      const shift: "TM" | "TT" = startTime < "12:00" ? "TM" : "TT";
      const period = bookingDate.slice(0, 7);
      const weekRange = isoWeekRange(bookingDate);
      const daysSinceTrial = daysBetweenISO(bookingDate, todayISO());
      const createdBy =
        r.creator_id !== null
          ? {
              userId: r.creator_id,
              name: trimJoin(r.creator_first_name, r.creator_last_name),
            }
          : null;

      const hasRescheduleChild = childOf.has(r.booking_id);
      const depth = chainDepth(r.booking_id);
      const isFinalAllowedSession = !canRescheduleAtDepth(
        depth,
        maxReschedules,
      );

      const sessionStatus = deriveSessionStatus({
        hasRescheduleChild,
        leadStatus: leadStatusEffective,
        attended: attendedBool,
        isFinalAllowedSession,
      });

      const resolution =
        sessionStatus === "ganada" ||
        sessionStatus === "perdida" ||
        sessionStatus === "reagendada"
          ? sessionStatus
          : null;

      const cadenceSession: TrialCadenceSession = {
        bookingDate,
        startTime,
        endTime,
        bookedAt: toDate(r.booked_at),
        timezone: r.branch_timezone,
      };

      const nextAction = computeNextAction({
        session: cadenceSession,
        followup: {
          m1SentAt: toDateOrNull(r.m1_sent_at),
          m2SentAt: toDateOrNull(r.m2_sent_at),
          m3SentAt: toDateOrNull(r.m3_sent_at),
          respondedAt: toDateOrNull(r.responded_at),
        },
        attended: attendedBool,
        resolution,
        shifts,
        retryHours,
        isFinalAllowedSession,
        cadenceStartDate,
        now,
      });

      const messages: Array<{
        code: TrialMessageCode;
        sentAt: Date;
        sentBy: { userId: number; name: string } | null;
      }> = [];
      if (r.m1_sent_at !== null) {
        messages.push({
          code: "M1",
          sentAt: toDate(r.m1_sent_at),
          sentBy:
            r.m1_sent_by !== null
              ? {
                  userId: r.m1_sent_by,
                  name: trimJoin(
                    r.m1_sent_by_first_name,
                    r.m1_sent_by_last_name,
                  ),
                }
              : null,
        });
      }
      if (r.m2_sent_at !== null) {
        messages.push({
          code: r.m2_kind === "reagenda" ? "M2b" : "M2a",
          sentAt: toDate(r.m2_sent_at),
          sentBy:
            r.m2_sent_by !== null
              ? {
                  userId: r.m2_sent_by,
                  name: trimJoin(
                    r.m2_sent_by_first_name,
                    r.m2_sent_by_last_name,
                  ),
                }
              : null,
        });
      }
      if (r.m3_sent_at !== null) {
        messages.push({
          code: r.m2_kind === "reagenda" ? "M3b" : "M3a",
          sentAt: toDate(r.m3_sent_at),
          sentBy:
            r.m3_sent_by !== null
              ? {
                  userId: r.m3_sent_by,
                  name: trimJoin(
                    r.m3_sent_by_first_name,
                    r.m3_sent_by_last_name,
                  ),
                }
              : null,
        });
      }
      // El último mensaje es el PASO más avanzado (M1 → M2 → M3, se pushean en
      // ese orden y los guardrails impiden saltearlos), no el de timestamp más
      // nuevo: dos marcas en el mismo segundo empataban y ganaba el M2.
      const latest = messages.at(-1);
      const lastMessage = latest
        ? {
            code: latest.code,
            sentAt: latest.sentAt.toISOString(),
            sentBy: latest.sentBy,
          }
        : null;

      const followup: TrialFollowupSummary | null =
        r.followup_id === null
          ? null
          : {
              lastMessage,
              m2Kind: r.m2_kind,
              respondedAt: normalizeISOTimestamp(r.responded_at),
              respondedBy:
                r.responded_by !== null
                  ? {
                      userId: r.responded_by,
                      name: trimJoin(
                        r.responded_by_first_name,
                        r.responded_by_last_name,
                      ),
                    }
                  : null,
              lostReason: r.lost_reason,
              lostNote: r.lost_note,
            };

      const rescheduledTo = hasRescheduleChild
        ? (linkedInfo.get(childOf.get(r.booking_id)!) ?? null)
        : null;
      const rescheduledFrom =
        r.rescheduled_from_booking_id !== null
          ? (linkedInfo.get(r.rescheduled_from_booking_id) ?? null)
          : null;

      let isPendingThisShift = false;
      if (nextAction !== null) {
        const shiftEnd = resolveActiveShiftEnd(now, r.branch_timezone, shifts);
        isPendingThisShift =
          new Date(nextAction.dueAt).getTime() <= shiftEnd.getTime();
      }

      // Habilita/deshabilita "Reagendar" en la fila (admin): sesión no
      // cerrada (Ganada/Perdida/Reagendada tienen `resolution !== null`) Y
      // todavía no llegó a la profundidad máxima — MISMA lógica de límite
      // que el guard 409 de `rescheduleTrial` (`canRescheduleAtDepth`).
      const canReschedule =
        resolution === null && canRescheduleAtDepth(depth, maxReschedules);

      return {
        bookingId: r.booking_id,
        userId: r.user_id,
        lead,
        bookingDate,
        bookingCreatedAt,
        startTime,
        branchId: r.branch_id,
        branchName: r.branch_name,
        attended,
        leadStatus: r.lead_status,
        leadStatusEffective,
        createdBy,
        leadNotes: r.lead_notes,
        purchasedPlanId: r.purchased_plan_id,
        purchasedPlanName: r.purchased_plan_name,
        shift,
        period,
        weekRange,
        daysSinceTrial,
        converted,
        reschedules: Number(r.reschedules),
        leadStatusSource: r.lead_status_source ?? null,
        phone: r.phone ?? null,
        origin: r.booking_source === "self_service" ? "app" : "admin",
        followupStartedAt: normalizeISOTimestamp(r.trial_followup_started_at),
        sessionStatus,
        followup,
        nextAction,
        phoneE164: normalizePhoneE164(r.phone, branchCountry),
        rescheduledTo,
        rescheduledFrom,
        rescheduleDepth: depth,
        canReschedule,
        isPendingThisShift,
      };
    });
  }

  // ─── Export Methods (no pagination) ───────────────────────────────────────

  async exportAccessLog(
    ctx: TenantContext,
    filters: AccessReportFilters,
  ): Promise<AccessReportRow[]> {
    const result = await this.getAccessLog(ctx, {
      ...filters,
      page: 1,
      limit: 100000,
    });
    return result.rows;
  }

  async exportChargeHistory(
    ctx: TenantContext,
    filters: ChargeReportFilters,
  ): Promise<ChargeReportRow[]> {
    const result = await this.getChargeHistory(ctx, {
      ...filters,
      page: 1,
      limit: 100000,
    });
    return result.rows;
  }

  async exportExpiringMemberships(
    ctx: TenantContext,
    filters: ExpiringReportFilters,
  ): Promise<ExpiringReportRow[]> {
    return this.getExpiringMemberships(ctx, filters);
  }

  async exportInactiveMembers(
    ctx: TenantContext,
    filters: InactiveReportFilters,
  ): Promise<InactiveReportRow[]> {
    return this.getInactiveMembers(ctx, filters);
  }

  /**
   * Phase 109-04 — Export rows for the Deudas (outstanding balances) report.
   *
   * Returns the full filtered set in one shot (no pagination). Shares
   * conditions, joins, projection and sort with `getOutstandingBalances`
   * (selectOutstandingRows) so the export contains byte-identical rows to
   * what the paginated listing would produce. We skip the bucketTotals /
   * statusTotals scans because the export only needs row-level data.
   *
   * Like the listing endpoint, branchId/country filters implicitly
   * exclude debt_balance rows (no branch/no geography).
   */
  async exportOutstandingBalances(
    ctx: TenantContext,
    filters: OutstandingBalancesFilters,
  ): Promise<OutstandingBalanceRow[]> {
    const cols = this.buildOutstandingScope(ctx);
    const lastAtt = this.buildLastAttendanceSubquery();
    const whereClause = and(
      ...this.buildOutstandingStatusConds(filters.status, cols),
      ...this.buildOutstandingBaseConds(ctx, filters, lastAtt, cols),
    );
    return this.selectOutstandingRows({
      ctx,
      lastAtt,
      whereClause,
      orderBy: this.buildOutstandingOrderBy(filters, lastAtt, cols),
    });
  }

  /**
   * Gestión de una deuda (brief §2/§3): upsert de promesa de pago,
   * observaciones y estado sobre debt_management, keyed por balanceId (la
   * identidad única de la deuda en el reporte). Campos no provistos quedan
   * como están — el PATCH es parcial. `null` explícito borra promesa/notas.
   *
   * Scope del non-owner: espeja la visibilidad del listado — su listado
   * SIEMPRE filtra por su país (lo que excluye deudas sin sucursal, las
   * debt_balance), así que solo puede gestionar deudas de sucursales de su
   * país. Fail-closed si el scope de país no resolvió.
   */
  async updateDebtManagement(
    ctx: TenantContext,
    balanceId: number,
    input: DebtManagementUpdateInput,
    actor: {
      userId: number;
      isOwner: boolean;
      country: "AR" | "ES" | null;
      /**
       * 2026-09-08 — alcance forzado por sede (`enforcedBranchIds`, rol
       * `admin_sede`). `null`/ausente = sin forzado (comportamiento histórico:
       * sólo país). Esta ruta se direcciona por `balanceId` y no lleva sede en
       * el payload, así que el recorte no lo puede hacer un preHandler.
       */
      branchIds?: number[] | null;
    },
  ): Promise<DebtManagementView> {
    const [bal] = await this.db
      .select({
        id: schema.balances.id,
        branchId: schema.subscriptions.branchId,
        branchCountry: schema.branches.country,
      })
      .from(schema.balances)
      .leftJoin(
        schema.subscriptions,
        and(
          eq(schema.balances.targetKind, "subscription"),
          eq(schema.subscriptions.id, schema.balances.targetId),
        ),
      )
      .leftJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .where(
        and(
          tenantWhere(schema.balances, ctx),
          eq(schema.balances.id, balanceId),
        ),
      )
      .limit(1);

    // Fail-closed cross-tenant: una deuda de otro gimnasio no matchea el
    // SELECT y sale por acá con 404 — nunca 403, para no filtrar existencia
    // (mismo idioma que enforceCajaScope en finance/routes.ts).
    if (!bal) {
      throw new NotFoundError("Deuda no encontrada");
    }
    if (actor.branchIds != null) {
      // Alcance forzado por sede: manda sobre el país. 404 y no 403 — mismo
      // criterio ISO-03 que el `if (!bal)` de arriba: fuera de alcance tiene
      // que ser indistinguible de inexistente. Una deuda sin sub asociada
      // (`branchId` NULL, targetKind='debt_balance') NO es de ninguna sede y
      // por lo tanto tampoco es suya.
      assertBranchInEnforcedScope(
        bal.branchId,
        actor.branchIds,
        "Deuda no encontrada",
      );
    } else if (!actor.isOwner) {
      if (actor.country === null || bal.branchCountry !== actor.country) {
        throw new ForbiddenError("La deuda no pertenece a tu país");
      }
    }

    // Upsert atómico vía UNIQUE(balance_id), compartido con la renovación de
    // suscripciones (misma regla de valores en los dos caminos).
    await upsertDebtManagement(ctx, this.db, balanceId, input, actor.userId);

    const [row] = await this.db
      .select({
        status: schema.debtManagement.status,
        promisedPaymentDate: schema.debtManagement.promisedPaymentDate,
        paymentMethod: schema.debtManagement.paymentMethod,
        notes: schema.debtManagement.notes,
      })
      .from(schema.debtManagement)
      .where(
        and(
          tenantWhere(schema.debtManagement, ctx),
          eq(schema.debtManagement.balanceId, balanceId),
        ),
      )
      .limit(1);

    return {
      balanceId,
      status: row?.status ?? "activa",
      promisedPaymentDate: row?.promisedPaymentDate ?? null,
      paymentMethod: row?.paymentMethod ?? null,
      notes: row?.notes ?? null,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // Private Helpers
  // ═══════════════════════════════════════════════════════════════════════════

  private buildAccessConditions(
    ctx: TenantContext,
    filters: AccessReportFilters,
  ): ReturnType<typeof sql>[] {
    // Fase 173 (ADO-02): `users` entra a `TENANT_STRICT_MODULES` en esta
    // fase — el filtro de gimnasio va PRIMERO, mismo criterio que
    // el `WHERE ft.tenant_id` de `getChargeHistory` (arriba en este archivo).
    const conditions: ReturnType<typeof sql>[] = [
      tenantWhere(schema.users, ctx),
    ];

    if (filters.branchId !== undefined) {
      conditions.push(eq(schema.attendance.branchId, filters.branchId));
    }

    if (filters.country !== undefined) {
      conditions.push(eq(schema.branches.country, filters.country));
    }

    if (filters.dateFrom) {
      conditions.push(
        sql`DATE(${schema.attendance.checkedInAt}) >= ${filters.dateFrom}`,
      );
    }

    if (filters.dateTo) {
      conditions.push(
        sql`DATE(${schema.attendance.checkedInAt}) <= ${filters.dateTo}`,
      );
    }

    if (filters.source) {
      // Fase 204 (D-14): "wellhub" es UNA categoría para el staff, pero en la base son
      // dos valores (validada por Wellhub y marcada a mano): se expande a ambos.
      conditions.push(
        filters.source === "wellhub"
          ? inArray(schema.attendance.source, [...WELLHUB_ATTENDANCE_SOURCES])
          : eq(schema.attendance.source, filters.source),
      );
    }

    if (filters.search) {
      const searchTerm = `%${filters.search}%`;
      // El `push` es un STATEMENT APARTE del array de arriba (el lint razona
      // por statement, hallazgo 172-02/173): el `tenantWhere` del elemento
      // [0] no lo cubre, así que va INLINE acá también.
      conditions.push(
        sql`(${tenantWhere(schema.users, ctx)} AND (CONCAT(COALESCE(${schema.users.firstName}, ''), ' ', COALESCE(${schema.users.lastName}, '')) LIKE ${searchTerm} OR ${schema.users.dni} LIKE ${searchTerm}))`,
      );
    }

    return conditions;
  }

  private buildChargeConditionsRaw(
    filters: ChargeReportFilters,
  ): ReturnType<typeof sql> {
    const parts: ReturnType<typeof sql>[] = [sql`1 = 1`];

    if (filters.branchId !== undefined) {
      // Coherente con la columna mostrada: sede del alumno al cobrar (D-14).
      parts.push(
        sql`COALESCE(ft.member_branch_id, m.branch_id) = ${filters.branchId}`,
      );
    }

    if (filters.country !== undefined) {
      parts.push(sql`b.country = ${filters.country}`);
    }

    if (filters.dateFrom) {
      parts.push(sql`ft.transaction_date >= ${filters.dateFrom}`);
    }

    if (filters.dateTo) {
      parts.push(sql`ft.transaction_date <= ${filters.dateTo}`);
    }

    if (filters.paymentMethod) {
      parts.push(sql`ft.payment_method = ${filters.paymentMethod}`);
    }

    if (filters.search) {
      const searchTerm = `%${filters.search}%`;
      parts.push(
        sql`(CONCAT(COALESCE(m.first_name, ''), ' ', COALESCE(m.last_name, '')) LIKE ${searchTerm} OR m.dni LIKE ${searchTerm})`,
      );
    }

    return sql.join(parts, sql` AND `);
  }
}
