/**
 * Reports Module Types
 *
 * Filter and response interfaces for access log, charge history,
 * expiring memberships, and inactive members reports.
 */

import type { TrialSessionStatus, TrialNextAction } from "./trial-cadence";
import type { DebtPaymentMethod } from "../../db/schema/debt-management";
import type { RenewalLastNote } from "../renewals/types";

// -- Filters -----------------------------------------------------------------

export interface AccessReportFilters {
  branchId?: number;
  country?: "AR" | "ES";
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string;
  search?: string; // member name or DNI
  /** "wellhub" = visitas validadas + a mano (Fase 204, D-14). */
  source?: Exclude<AccessReportSource, "wellhub_manual">;
  page?: number;
  limit?: number;
}

/**
 * Métodos que mueven plata real y por eso aparecen en el reporte de cobros.
 * Subconjunto deliberado de `PaymentMethod`: excluye aura_credit e internal,
 * que no son ingreso de caja. 'direct_debit' (domiciliación SEPA) sí entra —
 * es plata que el banco ya confirmó cuando el staff la carga.
 */
export type ChargeReportPaymentMethod =
  | "cash"
  | "transfer"
  | "card"
  | "direct_debit";

export interface ChargeReportFilters {
  branchId?: number;
  country?: "AR" | "ES";
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  paymentMethod?: ChargeReportPaymentMethod;
  page?: number;
  limit?: number;
}

export interface ExpiringReportFilters {
  branchId?: number;
  country?: "AR" | "ES";
  // Expiration date range (YYYY-MM-DD). When BOTH are present the query lists
  // subscriptions whose end_date is within [dateFrom, dateTo] and daysWindow/
  // includeExpired are ignored. This is the path the admin now uses.
  dateFrom?: string;
  dateTo?: string;
  daysWindow?: number; // default 7 — legacy window mode (no date range given)
  includeExpired?: boolean; // default true — legacy window mode only
  // default false — hide members who already have future coverage of the same
  // category (already renewed). Set true to include them (flagged via the
  // hasFutureCoverage row field).
  includeRenewed?: boolean;
}

export interface InactiveReportFilters {
  branchId?: number;
  /** Alcance forzado de `admin_sede` (vacío = no ve a nadie). */
  branchIds?: readonly number[];
  country?: "AR" | "ES";
  daysThreshold?: number; // mínimo, default DEFAULT_ABSENCE_DAYS (14), ver absences.ts
  maxDays?: number; // tope, default DEFAULT_ABSENCE_MAX_DAYS (30), ver absences.ts
}

// -- Response Row Types ------------------------------------------------------

/** Fuente de una fila del log de accesos (Fase 204: las 4 de `attendance_source`). */
export type AccessReportSource = "qr" | "manual" | "wellhub" | "wellhub_manual";

export interface AccessReportRow {
  id: number;
  checkedInAt: string;
  memberName: string;
  memberId: number;
  branchName: string;
  source: AccessReportSource;
  scheduleSlot: string | null; // e.g. "Lun 09:00 - Calistenia" or null
}

export interface ChargeReportRow {
  id: number;
  paymentDate: string;
  memberName: string;
  memberId: number;
  planName: string;
  amount: number;
  currency: string; // "ARS" | "EUR" — REQ-98-10 / D-13
  paymentMethod: ChargeReportPaymentMethod;
  recorderName: string;
  voidedAt: string | null;
  /** Sede donde se registró el cobro (financial_transactions.branch_id); null si el cobro no tiene sede. */
  chargeBranchName: string | null;
  /** Sede actual del alumno (users.branch_id) — la misma que usa el filtro de sede. */
  memberBranchName: string;
}

export interface ExpiringReportRow {
  userId: number;
  memberName: string;
  branchId: number;
  branchName: string;
  planName: string;
  endDate: string;
  daysRemaining: number; // positive = days left, negative = days overdue
  phone: string | null;
  currency: string; // "ARS" | "EUR" — REQ-98-10 / D-13 (from subscriptions.currency)
  // true when the member already has future coverage of the same category
  // (an active/paused/scheduled subscription ending after this one). Such rows
  // are hidden unless includeRenewed is set.
  hasFutureCoverage: boolean;
}

export interface InactiveReportRow {
  userId: number;
  memberName: string;
  planName: string;
  lastCheckIn: string | null;
  daysSinceCheckIn: number;
  phone: string | null;
  /** Inicio del episodio de ausencia (YYYY-MM-DD): clave del seguimiento. */
  absentSince: string;
  /** Solo tiene planes de 1 clase por semana (se le dio el doble de días). */
  onePerWeek: boolean;
  /**
   * Día de su primer mes (0 = su primera membresía arrancó hoy), o null si no
   * es nuevo. Los nuevos aparecen desde los 7 días sin venir, sin mirar la
   * ventana pedida (el admin los muestra en una lista aparte, arriba).
   */
  firstMonthDay: number | null;
  /** Mensajes mandados en ESTE episodio (0-4). */
  messageCount: number;
  lastMessageAt: string | null;
  /**
   * Fase 228 (T-14): respuesta de «¿Qué no te funcionó?» (ping pong III o
   * cuestionario viejo). null si no contestó.
   */
  painPoint: string | null;
  /** Observación: última nota de la ficha (columna editable de la lista). */
  lastNote: RenewalLastNote | null;
}

// -- Trial Conversion (Phase 102-07) ----------------------------------------

export interface TrialConversionFilters {
  country?: "AR" | "ES";
  dateFrom?: string; // YYYY-MM-DD — filters on trial.booking_date
  dateTo?: string;
  branchId?: number; // optional single-branch scope
}

export interface TrialConversionTotals {
  trialsCount: number;
  convertedCount: number;
  conversionRatePct: number;
  medianDaysToConvert: number | null;
  revenueFromConverted: number; // raw number, currency inferred from context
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
  hour: string; // "HH:00"
  trialsCount: number;
  convertedCount: number;
  conversionRatePct: number;
}

export interface TrialConversionShiftRow {
  shift: "TM" | "TT";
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
  trialDate: string; // YYYY-MM-DD (first trial)
  daysSinceTrial: number;
}

export interface TrialConversionReport {
  totals: TrialConversionTotals;
  byBranch: TrialConversionBranchRow[];
  byHourSlot: TrialConversionHourRow[];
  byShift: TrialConversionShiftRow[];
  pendingLeads: TrialConversionPendingLead[];
}

// -- Paginated Result --------------------------------------------------------
// Re-exported from shared so finance/ and other modules can consume it
// without depending on reports/. Phase 106 relocation.
export { type PaginatedResult } from "../shared/types";

// -- Trial Sessions Report (Phase 114-05) ------------------------------------
//
// One row per LEAD (user), not per booking. The report is driven by the
// latest non-cancelado trial booking per user (D-03 / D-42 / D-43).
// Leads with only cancelado trials are excluded entirely.

export type AttendedFilter = "true" | "false" | "pending";
export type ShiftFilter = "TM" | "TT";
// Hotfix 2026-07 (migration 0170): 'cerrado' renamed to 'ganado'.
export type LeadStatusValue = "en_seguimiento" | "ganado" | "perdido";

export interface TrialSessionsFilters {
  branchId?: number;
  country?: "AR" | "ES";
  /** ISO YYYY-MM-DD on bookings.booking_date of the latest non-cancelled trial. */
  dateFrom?: string;
  dateTo?: string;
  /** Multi-value: ?leadStatus=ganado&leadStatus=perdido. */
  leadStatus?: LeadStatusValue[];
  attended?: AttendedFilter;
  shift?: ShiftFilter;
  /**
   * Owner-only filter (D-44). The route layer silently strips this when
   * request.user.role !== 'owner' (with a request.log.warn) — the service
   * trusts the shape it receives.
   */
  gestionaUserId?: number;
  /**
   * Includes only NON-converted leads where
   * DATEDIFF(CURDATE(), bookings.booking_date) >= N for the chosen
   * representative trial booking (D-40).
   */
  daysWithoutConvertingMin?: number;
  /** Token-based name search; reuses buildMemberNameSearchCondition pattern. */
  search?: string;
  /**
   * D-06: origen del estado del lead. 'auto' incluye las filas con
   * lead_status_source NULL (histórico/desconocido). Sin filtro = todos.
   */
  leadStatusSource?: "auto" | "manual";
  /**
   * Origen de la SP representativa: 'app' = creada por el socio desde la app
   * (bookings.source='self_service'); 'admin' = cargada por staff (source NULL o
   * 'admin'). Sin filtro = todos.
   */
  origin?: "app" | "admin";
  /**
   * true = sólo SP cuyo seguimiento todavía nadie inició (trial_followup_started_at
   * IS NULL) y el lead sigue en juego (en_seguimiento / no convertido, no perdido).
   * Alimenta la bandeja "pendientes" y el contador de la pelotita.
   */
  pendingFollowup?: boolean;
  /**
   * Cadencia de mensajes (brief Nacho, 2026-09-26): filtro multi-valor sobre
   * el estado DERIVADO de la sesión (ver `trial-cadence.ts`
   * `deriveSessionStatus`). Distinto de `leadStatus` (que filtra
   * `users.lead_status` crudo) — `sessionStatus` filtra el estado ya resuelto
   * por fila (incluye 'agendada'/'asistio'/'no_asistio'/'reagendada', además
   * de 'ganada'/'perdida').
   */
  sessionStatus?: TrialSessionStatus[];
  /**
   * "Pendientes de este turno" (brief §4.3): solo filas cuya `nextAction`
   * tenga `dueAt` <= fin del turno actual-o-próximo DE LA SEDE de esa fila
   * (incluye vencidos). Ver `trial-cadence.ts` `resolveActiveShiftEnd`.
   */
  pendingThisShift?: boolean;
  page?: number;
  limit?: number;
}

export interface TrialSessionsRow {
  /** id of the latest non-cancelado trial booking for this user (D-42). */
  bookingId: number;
  userId: number;
  /** firstName + lastName trimmed (D-04). */
  lead: string;
  /** YYYY-MM-DD — API exposes ISO; UI renders DD/MM/YYYY (D-05). */
  bookingDate: string;
  /** YYYY-MM-DD — when the trial booking (SP) was created (bookings.booked_at). */
  bookingCreatedAt: string;
  /** HH:MM (D-06). */
  startTime: string;
  branchId: number;
  branchName: string;
  /**
   * D-08: 'si' when an attendance row exists for the chosen booking;
   * 'no' when the booking_date is in the past with no attendance; null
   * when the booking_date is today or future (session hasn't happened yet).
   */
  attended: "si" | "no" | null;
  leadStatus: LeadStatusValue | null;
  /** D-09: leadStatus ?? (convertedAt ? 'ganado' : 'en_seguimiento'). */
  leadStatusEffective: LeadStatusValue;
  /** Null when the lead was self-registered or pre-dates Plan 02 (D-10/D-20). */
  createdBy: { userId: number; name: string } | null;
  leadNotes: string | null;
  /** Hotfix 2026-07: "Plan comprado" — users.purchased_plan_id. */
  purchasedPlanId: number | null;
  /** Denormalized subscription_plans.name for display / CSV. */
  purchasedPlanName: string | null;
  /** D-12: 'TM' when startTime < '12:00', else 'TT'. */
  shift: ShiftFilter;
  /** D-13: bookingDate.slice(0,7) — 'YYYY-MM'. */
  period: string;
  /** D-14: ISO Mon-Sun range — 'YYYY-MM-DD --- YYYY-MM-DD'. */
  weekRange: string;
  /** Math.floor((today - bookingDate) / 1day). Negative when booking is in the future. */
  daysSinceTrial: number;
  /** users.converted_at IS NOT NULL. */
  converted: boolean;
  /**
   * D-04: COUNT retroactivo de bookings de prueba canceladas del lead
   * (is_trial=1 AND booking_status='cancelado'). Proxy de "ruido del lead":
   * incluye cancelaciones self-service, no sólo reprogramaciones de admin.
   */
  reschedules: number;
  /**
   * D-05: origen del estado del lead (users.lead_status_source). null =
   * histórico/desconocido, tratado como automático.
   */
  leadStatusSource: "auto" | "manual" | null;
  /**
   * D-06: teléfono del lead (users.phone). null para leads legacy sin
   * teléfono. Se muestra como link wa.me en la UI y en la columna CSV.
   */
  phone: string | null;
  /**
   * Origen de la SP representativa: 'app' cuando bookings.source='self_service'
   * (la reservó el socio desde la app), 'admin' en cualquier otro caso (staff o
   * legacy con source NULL). Dispara el indicador visual "🟢 nueva desde app".
   */
  origin: "app" | "admin";
  /**
   * ISO timestamp de cuándo gestión inició el seguimiento de esta SP de app
   * (users.trial_followup_started_at), o null si todavía nadie la tomó. Sólo es
   * relevante para SP con origin='app'.
   */
  followupStartedAt: string | null;
  // ── Cadencia de mensajes (brief Nacho, 2026-09-26) ──────────────────────
  /** Estado derivado de ESTA sesión (ver `trial-cadence.ts` `deriveSessionStatus`). */
  sessionStatus: TrialSessionStatus;
  /** Último mensaje + respuesta + motivo de Perdida manual, o `null` si nunca se marcó nada. */
  followup: TrialFollowupSummary | null;
  /** Próxima acción calculada por el motor, o `null` si no corresponde ninguna. */
  nextAction: TrialNextAction | null;
  /** Teléfono normalizado a E.164 (mismo criterio que Renovaciones), `null` si no se pudo normalizar. */
  phoneE164: string | null;
  /** Presente solo cuando `sessionStatus === 'reagendada'`: la sesión nueva de la cadena. */
  rescheduledTo: TrialRescheduleLinkedSession | null;
  /** Presente cuando esta sesión VINO de una reagenda: la sesión de la que viene. */
  rescheduledFrom: TrialRescheduleLinkedSession | null;
  /**
   * Profundidad de ESTA sesión en su cadena de reagendas (original=0, r1=1,
   * r2=2...) — ver `trial-cadence.ts` `canRescheduleAtDepth`.
   */
  rescheduleDepth: number;
  /**
   * `true` si el admin puede reagendar esta fila: sesión no cerrada (no
   * Ganada/Perdida/Reagendada) Y `rescheduleDepth < trials.max_reschedules`.
   * MISMA lógica de límite que el guard 409 de `rescheduleTrial`
   * (`canRescheduleAtDepth`, `trial-cadence.ts`).
   */
  canReschedule: boolean;
}

/** Info mínima de la sesión enlazada por una reagenda (origen o destino), para el link en la fila. */
export interface TrialRescheduleLinkedSession {
  bookingId: number;
  date: string;
  startTime: string;
  branchName: string;
}

/** Último mensaje enviado de la cadencia (M1/M2a/M2b/M3a/M3b) + quién + cuándo. */
export interface TrialFollowupLastMessage {
  code: "M1" | "M2a" | "M2b" | "M3a" | "M3b";
  sentAt: string;
  sentBy: { userId: number; name: string } | null;
}

export type TrialLostReason =
  | "no_responde"
  | "precio"
  | "horario"
  | "distancia"
  | "otro";

/** Lo MANUAL persistido de una sesión (`trial_followups`), resumido para la fila. */
export interface TrialFollowupSummary {
  lastMessage: TrialFollowupLastMessage | null;
  /** 'venta' (rama Asistió) | 'reagenda' (rama No asistió), solo si ya se marcó M2. */
  m2Kind: "venta" | "reagenda" | null;
  respondedAt: string | null;
  respondedBy: { userId: number; name: string } | null;
  lostReason: TrialLostReason | null;
  lostNote: string | null;
}

/**
 * Conteos crudos del embudo de Sesiones de Prueba, antes de derivar los
 * porcentajes. El Tablero semanal (fase 206) los suma por país y recalcula los
 * % con `kpisFromTally`: nunca se promedian porcentajes (D-26).
 */
export interface TrialSessionTally {
  /** Sesiones cuyo mensaje vence en el turno actual-o-próximo. */
  pendingThisShift: number;
  /** Personas con sesión en el período (excluye ancestros de una reagenda). */
  reservations: number;
  /** Reservas cuya clase ya terminó (denominador de asistencia y conversión). */
  occurred: number;
  /** De las ocurridas, las que asistieron. */
  attended: number;
  /** Reservas ganadas (lead que compró), ocurridas o no. */
  purchased: number;
  /** Ganadas con clase ya terminada. */
  purchasedOccurred: number;
  /** Ganadas con asistencia. */
  purchasedAttended: number;
}

export interface TrialSessionKpis {
  /** Sesiones cuyo mensaje vence en el turno actual-o-próximo (toggle "Pendientes de este turno"). */
  pendingThisShift: number;
  /** Personas con sesión en el período (excluye sesiones ancestro de una reagenda). */
  reservations: number;
  /** De esas, las que asistieron (`attended` crudo). */
  attended: number;
  /** De esas, las ganadas (lead que compró). */
  purchased: number;
  /** asistieron / reservas cuya clase ya terminó. `null` si el denominador es 0. */
  attendanceRate: number | null;
  /** compraron con asistencia / asistieron. `null` si el denominador es 0. */
  closeRate: number | null;
  /** compraron / reservas cuya clase ya terminó. `null` si el denominador es 0. */
  totalConversionRate: number | null;
}

export interface TrialSessionsReport {
  rows: TrialSessionsRow[];
  total: number;
  page: number;
  limit: number;
  kpis: TrialSessionKpis;
}

// ── Cadencia de mensajes — followup mutations + franjas por sede ───────────
// (brief Nacho, 2026-09-26). Ver `modules/reports/trial-followup-service.ts`.

/** Acción discriminada del PATCH de followup — una sola por request (SPEC guardrails). */
export type TrialFollowupAction =
  | { type: "mark_sent"; code: "M1" | "M2a" | "M2b" | "M3a" | "M3b" }
  | { type: "unmark_sent"; code: "M1" | "M2a" | "M2b" | "M3a" | "M3b" }
  | { type: "responded"; value: boolean }
  | { type: "lost"; reason: TrialLostReason; note?: string | null };

export interface TrialFollowupUpdateInput {
  action: TrialFollowupAction;
}

export interface TrialShiftsRow {
  branchId: number;
  branchName: string;
  morningStart: string;
  morningEnd: string;
  afternoonStart: string;
  afternoonEnd: string;
}

// -- CAJA-03 — Outstanding balances (aging report) -------------------------
// Phase 109-02. Internal naming: "aging" / "outstanding-balances". UI label
// always "Deudas" (D-01, D-03 — never expose "aging" to users).
//
// Source: balances WHERE amount > 0 LEFT JOIN subscriptions LEFT JOIN
// subscription_plans LEFT JOIN branches LEFT JOIN users (D-08).
// LEFT JOIN preserves target_kind='debt_balance' rows that don't have a
// subscription.

/** D-05 buckets, computed in JS from DATEDIFF(today, effectiveDate). */
export type DebtBucket = "0-5" | "6-10" | "11-15" | "15+";

/**
 * Estado operativo de gestión de una deuda (brief-fran-reporte-deudas §2.4).
 * Persistido en debt_management.status; una deuda sin fila de gestión es
 * 'activa' (COALESCE en el reporte). 'cobrada' se auto-setea al saldarse el
 * balance (BalanceService.applyDelta); 'incobrable' es baja manual del total
 * cobrable — el registro nunca se borra.
 */
export type DebtManagementStatus = "activa" | "cobrada" | "incobrable";
export type { DebtPaymentMethod };

/** Filtro de promesa de pago (brief §4.3). 'vencida' = fecha < hoy y estado ≠ cobrada. */
export type DebtPromiseFilter = "con" | "sin" | "vencida";

/** Orden del listado (brief §4.1/4.4/4.7). Default: antigüedad DESC (más vieja primero). */
export type DebtSortBy = "age" | "amount" | "lastAttendance" | "membershipDays";

/**
 * One row of the Deudas report.
 *
 * D-04: target_kind ∈ {'subscription','debt_balance'} (matches balances enum).
 * D-05: ageInDays = max(0, DATEDIFF(today, effectiveDate)) — clamped at 0
 *   when effective_date is in the future (consistent with Phase 108 D-04).
 */
export interface OutstandingBalanceRow {
  memberId: number;
  memberName: string;
  memberPhone: string | null;
  branchId: number | null;
  branchName: string | null;
  targetKind: "subscription" | "debt_balance";
  targetId: number;
  /**
   * For subscription rows: "Mensualidad <Mes> <Año> — <PlanName>".
   * For debt_balance rows: "Saldo a regularizar".
   * Frontend renders this verbatim — never translates "aging" to UI.
   */
  conceptLabel: string;
  /**
   * Phase 153 (DEUDA-02): short structured motivo derived from the debt origin.
   * - subscription rows: "Cuota <PlanName>" (fallback "Cuota" when planName null).
   * - debt_balance (cobro suelto) with an advance_payment origin: "Sin plan"
   *   (miscReason 'sin_plan') / "Otro" (miscReason 'otro').
   * - orphaned debt_balance (no resolvable origin): "Saldo a regularizar".
   * Derived from existing data (no migration) — see deriveOutstandingRowFields.
   */
  reasonLabel: string;
  /**
   * Phase 153 (DEUDA-03): cycle period of the plan for subscription debts,
   * ISO YYYY-MM-DD. null for debt_balance rows (no subscription cycle).
   */
  periodStart: string | null;
  periodEnd: string | null;
  /**
   * Phase 153 (DEUDA-01): date the debt was registered in the system =
   * balances.createdAt (date portion, ISO YYYY-MM-DD). Distinct from
   * effectiveDate (the cycle/devengo date used for aging).
   */
  registeredAt: string;
  /**
   * Phase 153 (D-11): free-text note of the origin transaction, shown in a
   * tooltip on the "Por deuda" tab. Only populated for debt_balance rows with
   * an advance_payment origin; null otherwise.
   */
  notes: string | null;
  /** Per balances.currency (varchar(3) — 'ARS' | 'EUR'). Signed int upstream
   * but always > 0 here (WHERE amount > 0). */
  amount: number;
  currency: string;
  effectiveDate: string; // YYYY-MM-DD
  ageInDays: number;
  /**
   * Días desde que empezó la membresía que se debe (pedido de recepción,
   * 2026-12-11): es el momento en que se puede insistir con el pago. Se cuenta
   * desde subscriptions.startDate (= periodStart), no desde el registro de la
   * deuda como `ageInDays`. Negativo = la membresía todavía no empezó (una
   * renovación cargada por adelantado: -20 = "empieza en 20 días"). null =
   * cobro suelto, que no tiene membresía.
   */
  membershipDays: number | null;
  bucket: DebtBucket;
  /**
   * Gestión de deudas (brief §2). balanceId identifica la deuda para el PATCH
   * de gestión. status/promesa/notas vienen del LEFT JOIN debt_management
   * (defaults: 'activa' / null / null si nunca se gestionó).
   */
  balanceId: number;
  status: DebtManagementStatus;
  promisedPaymentDate: string | null; // YYYY-MM-DD
  /** Modo de pago elegido por gestión; null = sin elegir. */
  paymentMethod: DebtPaymentMethod | null;
  managementNotes: string | null;
  /**
   * Última asistencia del miembro (brief §2.3): MAX(attendance.checkedInAt),
   * porción fecha YYYY-MM-DD. null = nunca asistió. Separa deudores activos
   * (siguen viniendo) de fantasmas (deuda ficción contable).
   */
  lastAttendanceAt: string | null;
}

/**
 * Filter inputs for getOutstandingBalances.
 *
 * D-09 country resolution:
 *  - Non-owner: country forced to request.scope.country (always populated).
 *  - Owner without ?country: country = undefined (sees all countries).
 *  - Owner with ?country: country = that value (filters).
 */
export interface OutstandingBalancesFilters {
  branchId?: number;
  country?: "AR" | "ES";
  /** Owner-only filter. balances.currency enum values: 'ARS' | 'EUR'. */
  currency?: string;
  /** Case-insensitive partial match on member firstName/lastName. */
  search?: string;
  /**
   * Estado de gestión (brief §4.5). Default 'activa' — la vista de trabajo
   * diaria. 'cobrada'/'incobrable' abren los universos dados de baja (esos
   * relajan el WHERE amount > 0 base: una cobrada quedó en 0).
   */
  status?: DebtManagementStatus;
  /** Promesa de pago (brief §4.3): con / sin / vencida. */
  promise?: DebtPromiseFilter;
  /** Rango sobre la fecha de registro = DATE(balances.createdAt) (brief §4.2). */
  registeredFrom?: string; // YYYY-MM-DD
  registeredTo?: string;
  /** Rango sobre el devengo = COALESCE(subscriptions.startDate, registro) (brief §4.2). */
  accruedFrom?: string;
  accruedTo?: string;
  /**
   * "Sin asistir hace más de X días" (brief §4.4) — detector de fantasmas.
   * Incluye a quienes nunca asistieron (last attendance NULL).
   */
  minDaysSinceAttendance?: number;
  /** Orden (brief §4.1/4.4/4.7). Default: age DESC (deuda más vieja primero). */
  sortBy?: DebtSortBy;
  sortDir?: "asc" | "desc";
  page?: number;
  limit?: number;
}

/** D-05 — totals aggregated across the FULL filtered set (not just current page). */
export type BucketTotals = Record<DebtBucket, number>;

/**
 * D-05 + D-06 response shape.
 *
 * bucketTotals:
 *  - Non-owner (single-currency by country scope): flat BucketTotals.
 *  - Owner (potentially multi-currency): keyed by currency code, e.g.
 *    { ARS: { '0-5': ..., '6-10': ... }, EUR: { ... } }.
 *  NEVER sum amounts across different currencies (D-06).
 */
export interface OutstandingBalancesResult {
  rows: OutstandingBalanceRow[];
  total: number;
  page: number;
  limit: number;
  bucketTotals: BucketTotals | Record<string, BucketTotals>;
  /**
   * Los "dos números honestos" del brief (§2.4): deuda cobrable (estado
   * activa) vs dada de baja (incobrable), SIEMPRE keyed por moneda (nunca
   * sumar entre monedas, D-06). Respetan todos los filtros aplicados MENOS
   * el de estado — son el resumen del universo filtrado, no de la pestaña.
   */
  statusTotals: {
    cobrable: Record<string, number>;
    incobrable: Record<string, number>;
  };
}

/**
 * Tablero semanal (fase 206): deuda de una sede en una moneda. `mas10` es el
 * subconjunto de `cobrable` con mas de 10 dias (tramos 11-15 y 15+).
 */
export interface DebtTotalsByStatus {
  cobrable: number;
  mas10: number;
  incobrable: number;
}

/** Resultado del PATCH de gestión de una deuda (upsert sobre debt_management). */
export interface DebtManagementView {
  balanceId: number;
  status: DebtManagementStatus;
  promisedPaymentDate: string | null;
  paymentMethod: DebtPaymentMethod | null;
  notes: string | null;
}

/** Input del PATCH de gestión — todos opcionales, se actualiza lo provisto. */
export interface DebtManagementUpdateInput {
  status?: DebtManagementStatus;
  /** null borra la promesa. */
  promisedPaymentDate?: string | null;
  /** null vuelve a "sin elegir". */
  paymentMethod?: DebtPaymentMethod | null;
  /** null borra las observaciones. */
  notes?: string | null;
}

// -- DEUDA-04 — Expired members (renewal leads, NO amount) ------------------
// Phase 153-02. The "Vencidos" tab: members whose plan expired within the last
// 60 days (D-05) and who did NOT renew (no in-effect subscription today). These
// are renewal leads, NOT debts — the row intentionally carries NO amount (D-06).
//
// Reuses the analytics fase-121 "vencido sin renovar" predicate adapted to a
// 60-day window, with per-member dedup (most recent expiry) and exclusion of
// the historical dirty data (~4260 cancelled subs with end_date < start_date).

/**
 * One row of the "Vencidos" cohort.
 *
 * D-06: NO amount/currency — a renewal lead is not a debt. Columns are name,
 * phone, expired plan, expiry date and days elapsed.
 */
export interface ExpiredMemberRow {
  userId: number;
  memberName: string;
  memberPhone: string | null;
  /** Name of the expired plan (subscription_plans.name). */
  planName: string;
  /** ISO YYYY-MM-DD — the expiry date = subscriptions.endDate. */
  expiryDate: string;
  /** DATEDIFF(today, endDate) — days elapsed since the plan expired. */
  daysOverdue: number;
}

/**
 * Filter inputs for getExpiredMembers. Same shape as OutstandingBalancesFilters
 * minus currency (there is no amount to filter by).
 *
 * Country resolution mirrors OB:
 *  - Non-owner: country forced to request.scope.country.
 *  - Owner without ?country: country = undefined (sees all countries).
 *  - Owner with ?country: country = that value (filters).
 */
export interface ExpiredMembersFilters {
  branchId?: number;
  country?: "AR" | "ES";
  /** Case-insensitive partial match on member firstName/lastName. */
  search?: string;
  page?: number;
  limit?: number;
}

/** Paginated response shape for the expired-members cohort (no bucketTotals). */
export interface ExpiredMembersResult {
  rows: ExpiredMemberRow[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Preview del cron de recategorización multisucursal para el banner de Reportes:
 * cuándo corre el próximo, en cuántos días, y cuántos alumnos se reasignarían si
 * el cálculo se hiciera HOY (simulado, sin escribir).
 */
export interface MultibranchReassignmentPreview {
  /** ISO del próximo run (1° del mes que viene, 04:00 AR). */
  nextRunAt: string;
  /** Días desde hoy hasta ese run (redondeado hacia arriba). */
  daysUntil: number;
  /** Members multisucursal activos evaluados. */
  candidates: number;
  /** Cuántos se reasignarían si el cambio fuese hoy. */
  wouldReassign: number;
}

/**
 * Un evento del histórico de recategorizaciones multisucursal
 * (`branch_reassignments`, mig 0334). `fromBranchId`/`fromBranchName` son null
 * cuando no se conoce la sede de origen (backfill sin cobro previo útil).
 */
export interface MultibranchReassignmentRow {
  id: number;
  memberId: number;
  /** Nombre + apellido del alumno. */
  memberName: string;
  fromBranchId: number | null;
  fromBranchName: string | null;
  toBranchId: number;
  toBranchName: string;
  /** Asistencias en la sede destino dentro de los 30 días previos. */
  toBranchAttendances: number;
  /** Asistencias totales dentro de esos 30 días. */
  totalAttendances: number;
  /** 'cron' = lo escribió el job; 'backfill' = reconstruido por la migración. */
  source: "cron" | "backfill";
  /** ISO del momento de la recategorización. */
  reassignedAt: string;
}
