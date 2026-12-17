/**
 * Report types for the admin app.
 * Mirrors the API response shapes from el-templo-api/src/modules/reports/types.ts.
 */

import type { LegacyPaymentMethod } from './transaction';
import type { LeadStage } from './member';
import type { AttendanceSource } from './attendance';
import type { RenewalLastNote } from './renewals';

// -- Response Row Types ------------------------------------------------------

export interface AccessReportRow {
  id: number;
  checkedInAt: string;
  memberName: string;
  memberId: number;
  branchName: string;
  source: AttendanceSource;
  scheduleSlot: string | null;
}

export interface ChargeReportRow {
  id: number;
  paymentDate: string;
  memberName: string;
  memberId: number;
  planName: string;
  amount: number;
  currency?: string;
  paymentMethod: LegacyPaymentMethod;
  recorderName: string;
  voidedAt: string | null;
}

export interface ExpiringReportRow {
  userId: number;
  memberName: string;
  branchId?: number;
  branchName?: string;
  planName: string;
  endDate: string;
  daysRemaining: number;
  phone: string | null;
  currency?: string;
  // true when the member already has future coverage of the same category
  // (already renewed). Only relevant when includeRenewed is set.
  hasFutureCoverage?: boolean;
}

export interface InactiveReportRow {
  userId: number;
  memberName: string;
  planName: string;
  lastCheckIn: string | null;
  daysSinceCheckIn: number;
  phone: string | null;
  /** Inicio de esta ausencia (YYYY-MM-DD): el contador de mensajes es de ESTA ausencia. */
  absentSince: string;
  /** Solo tiene planes de 1 clase por semana: aparece con el doble de días. */
  onePerWeek: boolean;
  /**
   * Día de su primer mes (0 = arrancó hoy), o null si no es nuevo. Los nuevos aparecen desde
   * los 7 días sin venir (no desde los 14) en la lista de arriba, aparte del resto.
   */
  firstMonthDay: number | null;
  /** Mensajes mandados en esta ausencia (0-4). */
  messageCount: number;
  lastMessageAt: string | null;
  /** Fase 228 (T-14): respuesta de «¿Qué no te funcionó?» (clave). null si no contestó. */
  painPoint?: string | null;
  /** Observación: última nota de la ficha (lo que respondió el alumno), con autor. */
  lastNote: RenewalLastNote | null;
}

export interface InactiveFollowupResult {
  userId: number;
  absentSince: string;
  messageCount: number;
  lastMessageAt: string | null;
}

// -- Paginated Result --------------------------------------------------------

export interface PaginatedResult<T> {
  rows: T[];
  total: number;
  page: number;
  limit: number;
}

// -- Filter Param Interfaces -------------------------------------------------

export interface AccessReportParams {
  branchId?: number;
  country?: 'AR' | 'ES';
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  // 'wellhub' matchea las visitas validadas y las marcadas a mano (Fase 204 D-14).
  source?: 'qr' | 'manual' | 'wellhub';
  page?: number;
  limit?: number;
}

export interface ChargeReportParams {
  branchId?: number;
  country?: 'AR' | 'ES';
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  paymentMethod?: LegacyPaymentMethod;
  page?: number;
  limit?: number;
}

export interface ExpiringReportParams {
  branchId?: number;
  country?: 'AR' | 'ES';
  // Expiration date range (YYYY-MM-DD). When both are set the server lists
  // subscriptions whose end_date falls within [dateFrom, dateTo].
  dateFrom?: string;
  dateTo?: string;
  // Legacy window mode (kept for back-compat): end_date <= today + daysWindow.
  // The admin now always sends dateFrom/dateTo instead.
  daysWindow?: number;
  includeExpired?: boolean;
  // default false — include members who already renewed (future same-category
  // coverage). When true, those rows return with hasFutureCoverage = true.
  includeRenewed?: boolean;
}

export interface InactiveReportParams {
  branchId?: number;
  country?: 'AR' | 'ES';
  /** Mínimo de días sin venir (default de la API: 14). */
  daysThreshold?: number;
  /** Tope de días sin venir (default de la API: 30). */
  maxDays?: number;
}

// Phase 102-07: Trial Conversion report.

export interface TrialConversionParams {
  branchId?: number;
  country?: 'AR' | 'ES';
  dateFrom?: string;
  dateTo?: string;
}

export interface TrialConversionTotals {
  trialsCount: number;
  convertedCount: number;
  conversionRatePct: number;
  medianDaysToConvert: number | null;
  revenueFromConverted: number;
  revenuePerTrial: number;
}

export interface TrialConversionBranchRow {
  branchId: number;
  branchName: string;
  trialsCount: number;
  convertedCount: number;
  conversionRatePct: number;
}

export interface TrialConversionHourRow {
  hour: string;
  trialsCount: number;
  convertedCount: number;
  conversionRatePct: number;
}

export interface TrialConversionShiftRow {
  shift: 'TM' | 'TT';
  trialsCount: number;
  convertedCount: number;
  conversionRatePct: number;
}

export interface TrialConversionPendingLead {
  userId: number;
  firstName: string;
  lastName: string;
  phone: string | null;
  branchId: number;
  branchName: string;
  trialDate: string;
  daysSinceTrial: number;
}

export interface TrialConversionReport {
  totals: TrialConversionTotals;
  byBranch: TrialConversionBranchRow[];
  byHourSlot: TrialConversionHourRow[];
  byShift: TrialConversionShiftRow[];
  pendingLeads: TrialConversionPendingLead[];
}

// ─── Fase 195-10: Origen de altas (atribución) ──────────────────────────
//
// Espejo cliente de `el-templo-api/src/modules/marketing/report-service.ts`.
// Los importes van SIEMPRE separados por moneda: nunca se suman ARS con EUR.

/** Importe en una moneda (unidades enteras de la moneda, sin centavos). */
export interface MoneyByCurrency {
  currency: string;
  amount: number;
}

export interface AttributionFunnelParams {
  dateFrom: string;
  dateTo: string;
  branchId?: number | undefined;
  country?: 'AR' | 'ES' | undefined;
}

export interface AttributionFunnelRow {
  channel: string;
  utmCampaign: string | null;
  branchId: number | null;
  branchName: string | null;
  registros: number;
  conPrueba: number;
  pagaron: number;
  facturacion: MoneyByCurrency[];
  /** Solo en la fila de la sede que el nombre de la campaña codifica. */
  gasto: MoneyByCurrency[] | null;
  costoPorAlumnoPago: MoneyByCurrency[] | null;
}

export interface AttributionCampaign {
  utmCampaign: string;
  registros: number;
  conPrueba: number;
  pagaron: number;
  facturacion: MoneyByCurrency[];
  gasto: MoneyByCurrency[] | null;
  costoPorAlumnoPago: MoneyByCurrency[] | null;
  sedeCodificada: { branchId: number; branchName: string } | null;
  porSede: Array<{
    branchId: number | null;
    branchName: string | null;
    registros: number;
    pagaron: number;
  }>;
}

export interface AttributionFunnelResult {
  range: { dateFrom: string; dateTo: string };
  rows: AttributionFunnelRow[];
  campaigns: AttributionCampaign[];
  totals: {
    registros: number;
    conPrueba: number;
    pagaron: number;
    facturacion: MoneyByCurrency[];
    gasto: MoneyByCurrency[];
  };
  ia: Array<{ referrerHost: string | null; registros: number; pagaron: number }>;
  gastoSinAtribuir: Array<{ campaignName: string; currency: string; amount: number }>;
  /** Estado de las integraciones de medición (config de la API). */
  integrations: MeasurementIntegration[];
}

/**
 * Espejo de `MeasurementIntegration` (el-templo-api, marketing/integrations-status):
 * solo booleanos y nombres de secrets de GitHub, nunca valores.
 */
export interface MeasurementIntegration {
  key: 'ga4' | 'meta_pixel' | 'meta_capi' | 'meta_spend' | 'search_console' | 'gbp';
  label: string;
  enabled: boolean;
  /** Secrets de GitHub que faltan o no son válidos. */
  missing: string[];
  /** GBP: off | dry-run | apply | invalid. CAPI prendida: test | live. */
  mode?: 'off' | 'dry-run' | 'apply' | 'invalid' | 'test' | 'live';
}

export interface SearchConsoleMetrics {
  clicks: number;
  impressions: number;
  /** Fracción 0..1 (0.1234 = 12,34%). */
  ctr: number;
  position: number;
}

export interface SearchConsoleReport {
  period: { periodStart: string; periodEnd: string } | null;
  pages: Array<{ page: string } & SearchConsoleMetrics>;
  queries: Array<{ page: string; query: string } & SearchConsoleMetrics>;
}

// -- Fase 194 (D-19 / D-18): Reportes ▸ Invitaciones --------------------------
// Espejo de GET /admin/referrals/invitations/report y GET /admin/referrals/invitations
// (194-20). Los montos vienen separados por moneda: nunca se suman ARS + EUR.

export interface InvitationReportMonth {
  /** 'YYYY-MM' (mes en que llegó cada invitado, con pase o sin pase). */
  month: string;
  /** Personas invitadas, con pase o sin pase (una vez por persona). */
  invited: number;
  /** De `invited`, las que compraron un plan. */
  converted: number;
  /** converted / invited (0 si no hubo), 4 decimales. */
  conversionRate: number;
  /** Pases de invitado activados en el mes. */
  passes: number;
  /** De `passes`, los convertidos. */
  passesConverted: number;
  /** passesConverted / passes (0 si no hubo), 4 decimales. */
  passConversionRate: number;
}

export interface InvitationReportDiscount {
  month: string;
  /** 'ARS' | 'EUR' */
  currency: string;
  amount: number;
  credits: number;
}

export interface InvitationReport {
  from: string;
  to: string;
  months: InvitationReportMonth[];
  totals: Omit<InvitationReportMonth, 'month'>;
  /** Invitados distintos (con pase o sin pase) con membresía vigente hoy (no acotado al rango). */
  activeInvitees: number;
  discounts: InvitationReportDiscount[];
}

export interface InvitationReportParams {
  from?: string;
  to?: string;
}

/** Estado de seguimiento de un invitado (lo deriva el servidor, ver `invitation-follow-status`). */
export type InvitationFollowStatus =
  | 'con_accesos'
  | 'para_contactar'
  | 'compro'
  | 'compro_tarde'
  | 'no_sigue';

/** Por qué se le terminaron los accesos: se gastó el cupo o se venció el plazo. */
export type InvitationEndReason = 'agotados' | 'plazo';

/** Seguimiento manual (mismo molde que Renovaciones). `subscriptionId` null = no se puede registrar. */
export interface InvitationFollowup {
  subscriptionId: number | null;
  manualStatus: 'en_proceso' | 'no_renovo';
  /** 0-4 */
  messageCount: number;
  lastMessageAt: string | null;
  reasonId: number | null;
  reasonLabel: string | null;
  reasonNote: string | null;
}

export interface InvitationLeadRow {
  invitationId: number;
  invitee: { userId: number; firstName: string; lastName: string; phone: string | null };
  inviter: { userId: number; name: string };
  /** ISO 8601 */
  activatedAt: string;
  accessesUsed: number | null;
  accessesBudget: number | null;
  /** 'YYYY-MM-DD' */
  accessExpiresOn: string;
  branchId: number;
  branchName: string;
  branchesTrained: string[];
  stage: LeadStage;
  followStatus: InvitationFollowStatus;
  /** null mientras todavía tiene accesos. */
  endReason: InvitationEndReason | null;
  /** 'YYYY-MM-DD': cuándo se le terminaron los accesos. */
  endedOn: string | null;
  followup: InvitationFollowup;
  lastNote: { content: string; createdAt: string; authorName: string | null } | null;
  leadStatus: 'en_seguimiento' | 'ganado' | 'perdido' | null;
  channel: 'self_service' | 'assisted';
}

export interface InvitationLeadListParams {
  stage?: LeadStage;
  followStatus?: InvitationFollowStatus;
  branchId?: number;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}

/** Cuerpo del PATCH del seguimiento: todo opcional, igual al de Renovaciones. */
export interface InvitationFollowupUpdateInput {
  messageCount?: number;
  manualStatus?: 'en_proceso' | 'no_renovo';
  reasonId?: number | null;
  reasonNote?: string | null;
}

/** Nota registrada con POST /invitations/:invitationId/notes. */
export interface InvitationNote {
  id: number;
  userId: number;
  authorId: number;
  authorName: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

/** GET /invitations/pending-count: aviso del seguimiento (ya acotado por rol). */
export interface InvitationsPendingCount {
  /** Invitados "para contactar". */
  open: number;
  /** De los `open`, los que no tienen ningún mensaje registrado. */
  uncontacted: number;
  /** Se activaron solos desde la app, todavía tienen accesos, no reservaron y nadie les escribió. */
  selfActivatedWithoutBooking: number;
}

export interface InvitationLeadList {
  rows: InvitationLeadRow[];
  total: number;
  page: number;
  pageSize: number;
}

// -- Fase 224 D-13: GET /admin/referrals/code-lookup ---------------------------
// Consulta del staff para un código de invitación que llega por Instagram. No toca el cupo (D-10).

export type InvitationCodeLookup =
  | { found: false }
  | {
      found: true;
      code: string;
      inviter: { id: number; firstName: string; lastName: string; branchLabel: string };
      canInvite: boolean;
      reason: 'inviter_quota_exhausted' | 'inviter_not_member' | null;
      quota: { used: number; limit: number };
      inviteUrl: string;
    };
