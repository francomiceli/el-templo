/**
 * Transaction types for the admin app (Phase 106).
 * Mirrors the API response shapes from el-templo-api/src/modules/finance/types.ts.
 * Replaces src/types/payment.ts (deleted in this phase).
 */

import type { AccountCurrency } from '../utils/currencies';

// -- Enum union types -------------------------------------------------------

export type TransactionKind =
  | 'plan_charge'
  | 'debt_settlement'
  | 'refund'
  | 'adjustment'
  | 'advance_payment';

export type TransactionDirection = 'inflow' | 'outflow';

/**
 * Estado de validación (Phase 152 — espejo del enum del schema y del
 * `ValidationStatus` del backend). El Historial de cobros solo filtra por
 * validado/pendiente, pero una fila puede venir en cualquiera de los 4 estados.
 */
export type ValidationStatus = 'pendiente' | 'observado' | 'corregido' | 'validado';

/**
 * Widened from legacy 3-key shape to match Phase 105 schema (5 keys).
 * UI dropdowns in Phase 106 still expose 3 options (cash/transfer/card)
 * per PATTERNS.md decision 4 — full UI widening is Phase 109.
 */
export type PaymentMethod =
  | 'cash'
  | 'transfer'
  | 'card'
  | 'aura_credit'
  | 'internal'
  | 'direct_debit'
  | 'cheque';

/**
 * Legacy 3-key subset preserved for callsites that still bind to the
 * narrow contract (charges report `ChargeReportParams.paymentMethod`,
 * assign-plan + renewal selectors). When Phase 109 widens the reports
 * pipeline this can be removed and call-sites switched to PaymentMethod.
 *
 * Incluye 'direct_debit' desde que Barcelona cobra por domiciliación: el
 * reporte de cobros lista plata real, y un domiciliado lo es. Espejo de
 * `ChargeReportPaymentMethod` en la API (reports/types.ts).
 */
export type LegacyPaymentMethod = 'cash' | 'transfer' | 'card' | 'direct_debit';

export type TargetKind = 'subscription' | 'debt_balance' | 'transaction';

// -- Label / color / option maps -------------------------------------------

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  card: 'Tarjeta',
  aura_credit: 'AURA',
  internal: 'Interno',
  direct_debit: 'Domiciliación',
  cheque: 'Cheque',
};

export const PAYMENT_METHOD_COLORS: Record<PaymentMethod, string> = {
  cash: 'green',
  transfer: 'blue',
  card: 'purple',
  aura_credit: 'amber',
  internal: 'grey',
  direct_debit: 'teal',
  // Paleta cálida, sin azul: marrón (ningún otro medio lo usa).
  cheque: 'brown',
};

/**
 * Fase 208 (DI-03): 'cheque' existe como medio (etiquetas y colores, para
 * mostrar filas), pero NO se ofrece en los selectores de COBRO de abajo: D-09
 * trata del medio DESDE el que se paga y la API de cobros no lo acepta. Se
 * ofrece en los pagos de Egresos (fase 209).
 */

/**
 * Filter / selector dropdown options (3-option subset for Phase 106).
 *
 * Phase 106 keeps the 3-option dropdown (cash/transfer/card) for
 * backward compatibility with CajaPage filter, AssignPlanDialog, and
 * MemberSubscriptionTab renewal — see PATTERNS.md decision 4.
 *
 * Phase 109 (CajaPage v2) will widen this to all 5 options.
 */
export const PAYMENT_METHOD_FILTER_OPTIONS: Array<{
  label: string;
  value: PaymentMethod;
}> = [
  { label: 'Efectivo', value: 'cash' },
  { label: 'Transferencia', value: 'transfer' },
  { label: 'Tarjeta', value: 'card' },
  // Domiciliación queda SIEMPRE visible al filtrar (aunque la sede sea AR):
  // filtrar por un método sin movimientos devuelve vacío, que es inocuo. El
  // gate por país aplica al COBRAR, no al buscar — ver paymentMethodOptionsFor.
  { label: 'Domiciliación', value: 'direct_debit' },
];

/**
 * Opciones del selector al COBRAR, gateadas por el país de la sede.
 *
 * La domiciliación bancaria es un instrumento SEPA: solo se ofrece en sedes de
 * España. El backend valida lo mismo en transaction-service.create() contra
 * `branches.country`, así que esto es la mitad visible de un gate de dos capas
 * — si el país no se conoce todavía (undefined), se cae al set conservador sin
 * domiciliación en lugar de ofrecer un método que el server va a rechazar.
 */
export function paymentMethodOptionsFor(
  country: 'AR' | 'ES' | undefined | null
): Array<{ label: string; value: PaymentMethod }> {
  const base: Array<{ label: string; value: PaymentMethod }> = [
    { label: 'Efectivo', value: 'cash' },
    { label: 'Transferencia', value: 'transfer' },
    { label: 'Tarjeta', value: 'card' },
  ];
  if (country === 'ES') {
    base.push({ label: 'Domiciliación', value: 'direct_debit' });
  }
  return base;
}

/**
 * Backward-compatible alias for callsites that previously imported
 * `PAYMENT_METHOD_OPTIONS` from `src/types/payment` (assign-plan dialog,
 * subscription renewal, charges report filter). Same 3-option subset as
 * PAYMENT_METHOD_FILTER_OPTIONS — kept under the legacy name to avoid
 * a Phase 106 rename churn across unrelated callsites.
 *
 * YA NO es un alias de PAYMENT_METHOD_FILTER_OPTIONS: este set alimenta
 * selectores de COBRO, donde ofrecer domiciliación fuera de España haría que el
 * server rechace el cobro al confirmar. Los callsites que conocen el país de la
 * sede deben usar `paymentMethodOptionsFor(country)` en su lugar.
 */
export const PAYMENT_METHOD_OPTIONS: Array<{
  label: string;
  value: PaymentMethod;
}> = [
  { label: 'Efectivo', value: 'cash' },
  { label: 'Transferencia', value: 'transfer' },
  { label: 'Tarjeta', value: 'card' },
];

// -- Row + list shapes -----------------------------------------------------

export interface TransactionLinkSummary {
  targetKind: TargetKind;
  targetId: number;
  allocatedAmount: number;
}

export interface TransactionListItem {
  id: number;
  transactionDate: string; // YYYY-MM-DD
  effectiveDate: string;
  memberId: number;
  memberName: string;
  kind: TransactionKind;
  direction: TransactionDirection;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  branchId: number;
  branchName: string;
  recordedBy: number;
  recorderName: string;
  voidedAt: string | null;
  notes: string | null;
  /** ISO timestamp del alta del movimiento (hora real de carga, no la fecha contable). */
  createdAt: string;
  // Phase 152 (CAJA-02/CAJA-04) — read path del validador (152-03). `validatedAt`
  // y `validatorName` son NULL en cobros nacidos validados (admin-load/corregido):
  // la UI muestra "Validado al registrar" en ese caso (D-06).
  validationStatus: ValidationStatus;
  validatedAt: string | null;
  validatorName: string | null;
  linkSummary: TransactionLinkSummary[];
  /**
   * Retiros (2026-09-07): id del retiro activo que se llevó este cobro en
   * efectivo, o null (sigue en caja / no aplica). Chip "Retirado" del Historial.
   */
  withdrawalId: number | null;
  /** YYYY-MM-DD del retiro. null si withdrawalId es null. */
  withdrawnAt: string | null;
}

export interface TransactionListParams {
  branchId?: number;
  country?: 'AR' | 'ES';
  kind?: TransactionKind;
  paymentMethod?: PaymentMethod;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
  memberId?: number;
  // Phase 152 (CAJA-03 / D-04) — filtro server-side por estado del Historial de
  // cobros. El backend (152-03) valida el enum en el querystring; la UI solo
  // ofrece validado/pendiente (todas === omitir el param).
  validationStatus?: 'validado' | 'pendiente';
  page: number;
  limit: number;
}

// -- Summary (D-16 — preserves legacy CajaPage shape, widened to 5 keys) ---

export interface FinanceSummary {
  monthlyRevenue: number;
  revenueByMethod: {
    cash: number;
    transfer: number;
    card: number;
    aura_credit: number;
    internal: number;
    direct_debit: number;
    cheque: number;
  };
  revenueByBranch: Array<{
    branchId: number;
    branchName: string;
    revenue: number;
  }>;
  /**
   * Phase 109 D-11 — additive segmentation by transaction kind. Same
   * inflow + non-voided + filter semantics as monthlyRevenue. All 5
   * keys always present (defaults 0). `refund` always 0 by design
   * (refund is outflow-only per balance-service.ts:76-77).
   */
  revenueByKind: Record<TransactionKind, number>;
}

export interface FinanceSummaryParams {
  branchId?: number;
  country?: 'AR' | 'ES';
  dateFrom?: string;
  dateTo?: string;
}

// -- Void --------------------------------------------------------------

export interface VoidTransactionInput {
  reason: string;
}

// -- Phase 108: Outstanding concepts (D-01) --------------------------------

/**
 * Phase 108 — Concepto pendiente con saldo abierto.
 * Mirror del backend (`api/src/modules/finance/types.ts` OutstandingConcept,
 * to be added by Plan 01). Source: GET /admin/members/:memberId/outstanding-concepts.
 */
export interface OutstandingConcept {
  /** 'subscription' | 'debt_balance' — same union as BalanceTargetKind in backend. */
  targetKind: 'subscription' | 'debt_balance';
  targetId: number;
  /** Human label, e.g. "Mensualidad Marzo 2026 — Performance Mensual" or "Saldo libre #12". */
  description: string;
  currency: string;
  /** Saldo pendiente positivo (entero). */
  balance: number;
  /** Días desde effective_date (clamp >= 0). */
  ageInDays: number;
  /** YYYY-MM-DD — usado para orden FIFO. */
  effectiveDate: string;
}

/**
 * Phase 146 (COBRO-03): cobro suelto (advance_payment) pendiente no anulado de
 * un socio, candidato a imputar al alta de un plan. Source: GET
 * /admin/finance/transactions/pending-misc/:memberId → { items: PendingMiscItem[] }.
 */
export interface PendingMiscItem {
  id: number;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  cashRegisterId: number | null;
  miscReason: 'sin_plan' | 'otro' | null;
  /** YYYY-MM-DD */
  transactionDate: string;
  notes: string | null;
}

// -- Phase 108: Financial history item (D-12 / D-14) -----------------------

/**
 * Phase 108 — Item del historial financiero del miembro.
 * Mirror del backend `FinancialHistoryItem` (api/src/modules/finance/types.ts:126-139).
 * Source: GET /admin/members/:memberId/financial-history (paginado).
 *
 * `transaction` shape = mirror inline del FinancialTransactionRow (Drizzle inferSelect),
 * para evitar exponer un type del backend en el admin.
 */
export interface FinancialHistoryItem {
  transaction: {
    id: number;
    memberId: number;
    kind: TransactionKind;
    direction: TransactionDirection;
    amount: number;
    currency: string;
    paymentMethod: PaymentMethod;
    transactionDate: string;
    effectiveDate: string;
    branchId: number;
    notes: string | null;
    voidedAt: string | null;
    voidedBy: number | null;
    voidReason: string | null;
    createdAt: string;
  };
  links: Array<{
    targetKind: TargetKind;
    targetId: number;
    allocatedAmount: number;
    conceptLabel?: string;
  }>;
  voidInfo?: {
    voidedAt: string;
    voidedBy: number;
    voidReason: string;
  };
}

// -- Phase 108: Register payment (D-22) ------------------------------------

/**
 * Phase 108 — Payload para POST /admin/finance/transactions cuando se registra
 * un pago de saldo (kind='debt_settlement'). Per CONTEXT D-22.
 *
 * Σ links[].allocatedAmount DEBE coincidir con `amount` (D-09/D-10);
 * frontend valida en vivo, backend rechaza 400 si no coincide.
 */
export interface RegisterPaymentInput {
  memberId: number;
  kind: 'debt_settlement';
  direction: 'inflow';
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  /** YYYY-MM-DD — fecha en la que entró a caja. */
  transactionDate: string;
  /** YYYY-MM-DD — período al que se imputa. */
  effectiveDate: string;
  branchId: number;
  notes?: string | null;
  links: Array<{
    targetKind: TargetKind;
    targetId: number;
    allocatedAmount: number;
  }>;
}

// -- Phase 109 CAJA-03 — Outstanding balances (Deudas report) -------------
// Internal naming: aging / outstanding-balances. UI label always "Deudas"
// (D-01 — never expose "aging" string to the user).
//
// Mirrors backend types from el-templo-api/src/modules/reports/types.ts
// (added by Plan 109-02). The bucketTotals shape is bivariant:
//   - non-owner: flat BucketTotals (single currency by country scope).
//   - owner: keyed by currency, e.g. { ARS: BucketTotals, EUR: BucketTotals }.
// We NEVER sum amounts across different currencies.

export type DebtBucket = '0-5' | '6-10' | '11-15' | '15+';

/**
 * Estado de gestión de una deuda (brief-fran-reporte-deudas §2.4). 'cobrada'
 * se auto-setea en el backend cuando el saldo llega a 0; 'incobrable' es la
 * baja manual (fantasmas) — el registro nunca se borra.
 */
export type DebtManagementStatus = 'activa' | 'cobrada' | 'incobrable';

/** Filtro de promesa de pago (brief §4.3). 'vencida' = fecha < hoy y estado ≠ cobrada. */
export type DebtPromiseFilter = 'con' | 'sin' | 'vencida';

/** Orden del listado (brief §4). Default backend: age DESC (más vieja primero). */
export type DebtSortBy = 'age' | 'amount' | 'lastAttendance' | 'membershipDays';

export interface OutstandingBalanceRow {
  memberId: number;
  memberName: string;
  memberPhone: string | null;
  branchId: number | null;
  branchName: string | null;
  targetKind: 'subscription' | 'debt_balance';
  targetId: number;
  conceptLabel: string;
  /**
   * Phase 153 (DEUDA-02): short structured motivo derived from the debt origin
   * ("Cuota <plan>" / "Sin plan" / "Otro" / "Saldo a regularizar").
   */
  reasonLabel: string;
  /** Phase 153 (DEUDA-03): cycle period of the plan (YYYY-MM-DD); null for cobros sueltos. */
  periodStart: string | null;
  periodEnd: string | null;
  /** Phase 153 (DEUDA-01): date the debt was registered = balances.createdAt (YYYY-MM-DD). */
  registeredAt: string;
  /** Phase 153 (D-11): free-text note of the origin transaction, shown in a tooltip. */
  notes: string | null;
  amount: number;
  currency: string;
  effectiveDate: string; // YYYY-MM-DD
  ageInDays: number;
  /**
   * Días desde que empezó la membresía que se debe. Negativo = todavía no
   * empezó (-20 = "empieza en 20 días"); null = cobro suelto, sin membresía.
   */
  membershipDays: number | null;
  bucket: DebtBucket;
  /** Gestión de deudas (brief §2): identidad de la deuda para el PATCH. */
  balanceId: number;
  status: DebtManagementStatus;
  promisedPaymentDate: string | null; // YYYY-MM-DD
  /** Modo de pago elegido por gestión; null = sin elegir. */
  paymentMethod: DebtPaymentMethod | null;
  managementNotes: string | null;
  /** Última asistencia del miembro (YYYY-MM-DD); null = nunca asistió. */
  lastAttendanceAt: string | null;
}

export type BucketTotals = Record<DebtBucket, number>;

export interface OutstandingBalancesResult {
  rows: OutstandingBalanceRow[];
  total: number;
  page: number;
  limit: number;
  /** Owner: keyed by currency. Non-owner: flat. */
  bucketTotals: BucketTotals | Record<string, BucketTotals>;
  /**
   * Cobrable (activas) vs dada de baja (incobrables), por moneda (brief §2.4).
   * Respeta los filtros aplicados menos el de estado.
   */
  statusTotals: {
    cobrable: Record<string, number>;
    incobrable: Record<string, number>;
  };
}

export interface OutstandingBalancesFilters {
  branchId?: number;
  country?: 'AR' | 'ES';
  /** balances.currency — 'ARS' | 'EUR'. Owner-only filter. */
  currency?: string;
  search?: string;
  /** Estado de gestión (brief §4.5). Default backend: 'activa'. */
  status?: DebtManagementStatus;
  promise?: DebtPromiseFilter;
  registeredFrom?: string; // YYYY-MM-DD
  registeredTo?: string;
  accruedFrom?: string;
  accruedTo?: string;
  /** "Sin asistir hace más de X días" — incluye a quienes nunca asistieron. */
  minDaysSinceAttendance?: number;
  sortBy?: DebtSortBy;
  sortDir?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

/** Modo de pago de una deuda (mig 0373): subconjunto de PaymentMethod. */
export type DebtPaymentMethod = Extract<PaymentMethod, 'card' | 'transfer' | 'cash'>;

/** Opciones del select "Modo de pago" de Deudas, en el orden pedido. */
export const DEBT_PAYMENT_METHOD_OPTIONS: { label: string; value: DebtPaymentMethod }[] = (
  ['card', 'transfer', 'cash'] as const
).map((value) => ({ label: PAYMENT_METHOD_LABELS[value], value }));

/** Body del PATCH de gestión — parcial; null borra promesa/observaciones. */
export interface DebtManagementUpdateInput {
  status?: DebtManagementStatus;
  promisedPaymentDate?: string | null;
  /** null vuelve a "sin elegir". */
  paymentMethod?: DebtPaymentMethod | null;
  notes?: string | null;
}

/** Respuesta del PATCH de gestión. */
export interface DebtManagementView {
  balanceId: number;
  status: DebtManagementStatus;
  promisedPaymentDate: string | null;
  paymentMethod: DebtPaymentMethod | null;
  notes: string | null;
}

// -- Phase 153 (DEUDA-04): Vencidos — expired-without-renewal leads ---------
// Mirrors el-templo-api/src/modules/reports/types.ts (Plan 153-02).
// Cohorte de socios cuyo plan venció en los últimos 60 días (D-05) sin renovar,
// como leads de renovación: NO llevan monto/moneda (D-06 — es un lead, no una
// deuda). Result paginado como OutstandingBalancesResult pero SIN bucketTotals.

export interface ExpiredMemberRow {
  userId: number;
  memberName: string;
  memberPhone: string | null;
  planName: string;
  /** Fecha de vencimiento del plan (subscriptions.end_date, YYYY-MM-DD). */
  expiryDate: string;
  /** Días transcurridos desde el vencimiento. */
  daysOverdue: number;
}

export interface ExpiredMembersFilters {
  branchId?: number;
  country?: 'AR' | 'ES';
  search?: string;
  page?: number;
  limit?: number;
}

export interface ExpiredMembersResult {
  rows: ExpiredMemberRow[];
  total: number;
  page: number;
  limit: number;
}

// -- Phase 141: Bandeja de pendientes (REP-01) -----------------------------
// Mirrors el-templo-api/src/modules/finance/types.ts PendingTrayItem.
// `ageInDays`/`isOverdue` are computed server-side; the bandeja response also
// carries `thresholdDays` (OVERDUE_DAYS — 142 swaps it for a finance_settings
// read) so the UI banner/row-tinting is data-driven, not a hardcoded literal.

export interface PendingTrayItem {
  id: number;
  transactionDate: string; // YYYY-MM-DD
  memberId: number | null;
  memberName: string;
  amount: number;
  currency: string;
  paymentMethod: PaymentMethod;
  cashRegisterId: number | null;
  cashRegisterName: string;
  recordedBy: number;
  recorderName: string;
  validationStatus: string; // 'pendiente' | 'observado'
  ageInDays: number; // días desde transactionDate (clamp ≥0)
  isOverdue: boolean; // ageInDays > thresholdDays
  // Phase 145 (COBRO-02): motivo del cobro suelto. 'sin_plan' → chip
  // "Sin plan — asignar" en la bandeja; null para filas no-misc.
  miscReason: 'sin_plan' | 'otro' | null;
  // Phase 148 (ALTA-06): si ESTA carga creó un alumno nuevo (PoS profe alta),
  // su id + nombre. Cuando createdMemberName no es null, el dialog de Anular
  // muestra la copy de advertencia del cascade (la membresía se desactiva y el
  // alumno queda inactivo). Ambos null para cargas de alumno preexistente.
  createdMemberId: number | null;
  createdMemberName: string | null;
  // Caso German Blanco (2026-09-12): el socio tiene HOY una membresía vigente.
  // Con miscReason='sin_plan' el cobro quedó huérfano (plan asignado sin
  // imputar el anticipo, o motivo mal elegido): la bandeja cambia chip y
  // tooltip para guiar a anular/re-cargar en vez de "Asigná un plan".
  hasActivePlan: boolean;
}

/** PaginatedResult<PendingTrayItem> + the active overdue threshold (D-08). */
export interface PendingTrayResult {
  rows: PendingTrayItem[];
  total: number;
  page: number;
  limit: number;
  /** OVERDUE_DAYS (default 3); 142 makes this a finance_settings read. */
  thresholdDays: number;
}

export interface PendingTrayParams {
  /** D-04 filter. undefined === 'todos' (pendientes + observados). */
  status?: 'pendientes' | 'observados' | 'todos';
  country?: 'AR' | 'ES';
  branchId?: number;
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
  page?: number;
  limit?: number;
}

// -- Phase 141: Saldos por caja (REP-02) -----------------------------------
// Mirrors el-templo-api/src/modules/finance/types.ts CajaSaldoRow.
// firme = Σ validados; pendiente reported SEPARATELY (never added to firme,
// 138 derived-balance rule). The enum is only efectivo/banco — the front
// derives the "Efectivo central" group from type=efectivo && branchId=null.

export interface CajaSaldoRow {
  cashRegisterId: number;
  name: string;
  type: 'efectivo' | 'banco';
  branchId: number | null;
  currency: string;
  /**
   * Fase 208 (DI-01): true para el Tesoro (efectivo sin sede, aparte de la Caja
   * central). Central y el resto de las cajas: false.
   */
  isTreasury: boolean;
  firmeBalance: number;
  pendienteAmount: number;
  /** Arqueo (2026-09-08): fondo de cambio fijo de la caja (0 en banco). */
  changeFund: number;
  /** Movimiento firme del período pedido; null si la consulta no pidió rango. */
  period: CajaPeriodMovement | null;
}

/** Entradas/salidas firmes de una caja en un rango (inclusive). net puede ser negativo. */
export interface CajaPeriodMovement {
  dateFrom: string;
  dateTo: string;
  inflow: number;
  outflow: number;
  net: number;
}

export interface CashBalancesParams {
  country?: 'AR' | 'ES';
  /** Rango opcional: van juntos o ninguno (el server rechaza uno solo). */
  dateFrom?: string;
  dateTo?: string;
}

// -- Phase 141 → 146 (ARQUEO): Arqueo por caja (REP-03 / ARQUEO-01/02) -------
// Mirrors el-templo-api/src/modules/finance/types.ts MovEgresoItem. Phase 146
// (plan 05): listMovEgresos ya NO filtra por kind — dada una caja devuelve TODO
// lo imputado a ella (cobros de socio plan_charge/debt_settlement/advance_payment/
// refund + egresos + traspasos + ajustes). Las filas sin socio (egresos/traspasos)
// tienen member_id NULL; el backend LEFT JOIN-ea para que sobrevivan (flag 139).
// Cada fila trae `validationStatus` para que la UI marque el estado (ARQUEO-02).

export interface MovEgresoItem {
  id: number;
  transactionDate: string; // YYYY-MM-DD
  // Widened to string: el arqueo trae cualquier kind imputado a la caja (incl.
  // cash_transfer / expense que no están en el FE TransactionKind union). El
  // MovEgresosTab lo mapea a etiquetas ES.
  kind: string; // plan_charge | debt_settlement | advance_payment | refund | expense | cash_transfer | adjustment
  direction: TransactionDirection;
  amount: number;
  currency: string;
  memberId: number | null; // null para egresos/movimientos sin socio (LEFT JOIN)
  cashRegisterId: number | null;
  cashRegisterName: string;
  branchId: number | null;
  branchName: string | null; // null para cajas branch-less (central/banco)
  recordedBy: number;
  recorderName: string;
  // ARQUEO-02: pendiente | observado | corregido | validado (enum del schema).
  validationStatus: string;
  voidedAt: string | null;
  voidReason: string | null;
  notes: string | null;
  // Phase 147 (EGR-03): nombre del centro de costo imputado. Solo lo traen las
  // filas expense; las demás kinds quedan NULL (LEFT JOIN a cost_centers).
  costCenterName: string | null;
  /**
   * Fase 208: responsable de un retiro (viejo = expense, nuevo = patas del
   * traslado). null en el resto de las filas.
   */
  responsibleName: string | null;
}

export interface MovEgresoParams {
  cashRegisterId?: number;
  country?: 'AR' | 'ES';
  dateFrom?: string; // YYYY-MM-DD
  dateTo?: string; // YYYY-MM-DD
  page?: number;
  limit?: number;
}

/** Corregir (D-05): subset of editable fields — void+recreate atomic. */
export interface CorrectedFields {
  amount?: number;
  memberId?: number;
  paymentMethod?: PaymentMethod;
}

// -- Phase 139 (UI): registrar movimiento inter-caja / egreso --------------
// Mirrors RegisterMovementInput / RegisterExpenseInput in the API. Movimiento
// = doble asiento atómico entre cajas de IGUAL moneda (D-02); `countedAmount`
// (opcional) dispara la reconciliación esperado-vs-contado (D-03). Egreso =
// una sola fila kind='expense' (D-04). Montos en unidades enteras (sin cents).

export interface RegisterMovementInput {
  origenCajaId: number;
  destinoCajaId: number;
  amount: number;
  countedAmount?: number;
  notes?: string | null;
}

export interface MovementDetail {
  outflowTxId: number;
  inflowTxId: number;
  adjustmentTxId: number | null; // solo si counted != expected (reconciliación)
  expectedAmount: number;
  countedAmount: number | null;
}

export interface RegisterExpenseInput {
  cajaId: number;
  amount: number;
  // Phase 147 (EGR-02): centro de costo obligatorio a nivel aplicación para
  // egresos. El backend (Plan 01) revalida exists+active server-side.
  costCenterId: number;
  notes?: string | null;
}

// -- Phase 147 (EGR-01/02): centros de costo de egresos --------------------
// Mirror del backend CostCenterItem (GET /admin/finance/cost-centers). Catálogo
// por país; el selector del dialog solo ofrece centros activos del país (sin
// `isActive` — todos vienen activos).

export interface CostCenterItem {
  id: number;
  name: string;
  country: string;
}

export interface CostCenterParams {
  country?: 'AR' | 'ES';
}

// -- Phase 152 (CAJA-05): ABM de centros de costo --------------------------
// Mirror del backend `CostCenter` (fila completa del catálogo, GET
// /admin/finance/cost-centers/all + escrituras POST/PATCH/deactivate/reactivate).
// Incluye `isActive` para exponer las categorías dadas de baja (D-08: baja
// lógica, sin borrado físico — las cerradas se muestran atenuadas, no se borran).

export interface CostCenter {
  id: number;
  name: string;
  country: string;
  isActive: boolean;
}

/** Alta de categoría de egreso (POST /cost-centers). Nombre único por país (D-08). */
export interface CreateCostCenterInput {
  name: string;
  country: 'AR' | 'ES';
}

/** Renombre de categoría de egreso (PATCH /cost-centers/:id). Solo `name`. */
export interface RenameCostCenterInput {
  name: string;
}

export interface ExpenseDetail {
  expenseTxId: number;
}

// -- Phase 150 (CTA-01): ABM de cuentas bancarias --------------------------
// Mirror del backend BankAccountRow/CreateBankAccountInput/UpdateBankAccountInput
// (el-templo-api/src/modules/finance/types.ts). Cuenta banco = cash_registers
// con type='banco', branchId=null, currency FIJA post-creación (D-04). `name`
// se DERIVA en el backend (D-03) — el form no pide "Nombre". `balance` = saldo
// firme únicamente (nunca suma pendiente, CAJA-03).

export interface BankAccount {
  id: number;
  name: string;
  currency: AccountCurrency;
  isActive: boolean;
  bankName: string | null;
  accountHolder: string | null;
  taxId: string | null;
  cbuCvu: string | null;
  accountAlias: string | null;
  accountNumber: string | null;
  /** Saldo firme (Σ validados). Nunca sumado con pendiente (CAJA-03). */
  balance: number;
}

/**
 * Alta de cuenta bancaria. 3 obligatorios (bankName/accountHolder/currency) +
 * al menos uno de (cbuCvu | accountAlias) — regla uno-de-dos revalidada en el
 * backend (D-02). Sin campo `name` (derivado en el service, D-03).
 */
export interface CreateBankAccountInput {
  bankName: string;
  accountHolder: string;
  currency: AccountCurrency;
  cbuCvu?: string | null;
  accountAlias?: string | null;
  taxId?: string | null;
  accountNumber?: string | null;
}

/**
 * Edición de cuenta bancaria. Mismos campos que Create pero todos opcionales y
 * SIN `currency` — la moneda es FIJA post-creación (D-04); el PATCH nunca la
 * envía y el backend la rechaza a nivel schema.
 */
export interface UpdateBankAccountInput {
  bankName?: string;
  accountHolder?: string;
  cbuCvu?: string | null;
  accountAlias?: string | null;
  taxId?: string | null;
  accountNumber?: string | null;
}

// -- Phase 108: POST /transactions response shape (D-22) -------------------

/**
 * Mirror del backend `CreateTransactionResponse` (api/src/modules/finance/types.ts:143-147).
 * Tipos minimal — solo lo que el dialog/tab necesita; los rich rows del backend
 * no se mirroran completos para no acoplarse al schema Drizzle.
 */
export interface CreateTransactionResponse {
  transaction: {
    id: number;
    memberId: number;
    kind: TransactionKind;
    direction: TransactionDirection;
    amount: number;
    currency: string;
    paymentMethod: PaymentMethod;
    transactionDate: string;
    effectiveDate: string;
    branchId: number;
    notes: string | null;
    voidedAt: string | null;
    voidedBy: number | null;
    voidReason: string | null;
    createdAt: string;
  };
  links: Array<{
    id: number;
    transactionId: number;
    targetKind: TargetKind;
    targetId: number;
    allocatedAmount: number;
  }>;
  affectedBalances: Array<{
    id: number;
    memberId: number;
    targetKind: 'subscription' | 'debt_balance';
    targetId: number;
    currency: string;
    amount: number;
    updatedAt: string;
  }>;
}

// -- Retiros de caja (feedback 2026-09-07) ---------------------------------
// Mirror de el-templo-api/src/modules/finance/types.ts. Un retiro es un
// `expense` con centro "Retiros" + responsable obligatorio; en efectivo se
// vincula a los cobros que se llevó (el monto es la suma).

export interface WithdrawalPaymentItem {
  id: number;
  transactionDate: string; // YYYY-MM-DD
  memberId: number | null;
  memberName: string;
  memberDni: string | null;
  kind: TransactionKind;
  amount: number;
  currency: string;
  /** Nombre del plan imputado, notas del cobro suelto, o null. */
  concept: string | null;
  recorderName: string;
  createdAt: string;
}

export interface PendingWithdrawalResult {
  cashRegisterId: number;
  cashRegisterName: string;
  currency: string;
  rows: WithdrawalPaymentItem[];
  total: number;
  /** En el cajón pero sin validar por gestión: no se puede retirar todavía. */
  awaitingValidation: { rows: WithdrawalPaymentItem[]; total: number };
  /** Cuenta del cajón desde el último retiro (siempre a hoy). */
  summary: WithdrawalSummary;
}

/** Fila de la caja entre el último retiro y ahora (cobro, gasto, movimiento, ajuste). */
export interface WithdrawalFlowItem {
  id: number;
  transactionDate: string;
  kind: TransactionKind;
  direction: 'inflow' | 'outflow';
  amount: number;
  /** Socio del cobro, categoría del gasto, caja del movimiento… */
  description: string;
  /** Plan del cobro o notas. */
  detail: string | null;
  recorderName: string;
  createdAt: string;
}

/**
 * previousBalance + inflowTotal − outflowTotal = firmeBalance (disponible).
 * Mirror de el-templo-api/src/modules/finance/types.ts.
 */
export interface WithdrawalSummary {
  lastWithdrawal: {
    id: number;
    transactionDate: string;
    amount: number;
    responsibleName: string;
    createdAt: string;
  } | null;
  previousBalance: number;
  inflows: WithdrawalFlowItem[];
  inflowTotal: number;
  outflows: WithdrawalFlowItem[];
  outflowTotal: number;
  firmeBalance: number;
  changeFund: number;
  /** Fondo + firme + sin validar: lo que debería haber físicamente. */
  expectedInDrawer: number;
}

export interface WithdrawalListItem {
  id: number;
  transactionDate: string;
  amount: number;
  currency: string;
  cashRegisterId: number;
  cashRegisterName: string;
  cashRegisterType: 'efectivo' | 'banco';
  branchId: number | null;
  branchName: string | null;
  responsibleName: string;
  recordedBy: number;
  recorderName: string;
  notes: string | null;
  paymentCount: number;
  /**
   * Formato del retiro (fase 208): 'legacy_expense' = expense con responsable
   * (los retiros viejos), 'transfer' = traslado con responsable (los nuevos).
   */
  format: 'legacy_expense' | 'transfer';
  /** Caja destino del retiro nuevo (Central o Tesoro). null en los viejos. */
  destinationCashRegisterId: number | null;
  destinationName: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  createdAt: string;
}

export interface WithdrawalDetail extends WithdrawalListItem {
  payments: WithdrawalPaymentItem[];
}

export interface WithdrawalListParams {
  cashRegisterId?: number;
  branchId?: number;
  country?: 'AR' | 'ES';
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

/** Fase 208: Caja central o Tesoro adonde puede ir un retiro (misma moneda que el origen). */
export interface WithdrawalDestination {
  id: number;
  name: string;
  isTreasury: boolean;
  currency: string;
}

export interface RegisterWithdrawalInput {
  cajaId: number;
  /**
   * Fase 208 (D-19): Caja central o Tesoro adonde va la plata. Obligatorio:
   * el retiro es un traslado (la caja de origen baja y el destino sube).
   */
  destinationCashRegisterId: number;
  responsibleName: string;
  transactionDate?: string;
  notes?: string | null;
  /** Lo que se lleva. Efectivo: tope en el disponible (saldo firme). */
  amount: number;
  /** Solo efectivo y retiro de hoy: plata contada en el cajón. */
  countedAmount?: number;
}

// -- Fase 208: Tesoro y arqueo de apertura ---------------------------------

/** Alta del Tesoro de una moneda (POST /cash-registers/treasury, owner-only). */
export interface CreateTreasuryInput {
  name: string;
  currency: AccountCurrency;
  openingBalance?: number;
}

/** Arqueo de apertura (POST /cash-registers/:id/opening-count, owner-only). */
export interface OpeningCountInput {
  /** Efectivo real contado en total (incluye el fondo de cambio). */
  countedAmount: number;
  notes?: string | null;
}

export interface OpeningCountResult {
  cashRegisterId: number;
  expectedAmount: number;
  countedAmount: number;
  difference: number;
  /** null si no hizo falta ajuste (contado == esperado). */
  adjustmentTxId: number | null;
  /** Saldo firme de la caja leído después del commit. */
  firmeBalance: number;
}

// -- Ingresos por sede y medio de pago (pestaña Saldos) ---------------------

export interface IncomeByBranchRow {
  branchId: number;
  branchName: string;
  currency: string;
  byMethod: Record<PaymentMethod, number>;
  total: number;
}

// -- Arqueos / cierre de caja (feedback 2026-09-08, opción A) ----------------
// Mirror de el-templo-api/src/modules/finance/types.ts. Un arqueo es una
// observación (esperado vs contado); no toca el ledger.

export interface CashCountPaymentItem {
  id: number;
  transactionDate: string;
  createdAt: string;
  memberName: string;
  amount: number;
  currency: string;
  concept: string | null;
  validationStatus: ValidationStatus;
  recorderName: string;
}

/** Cobro contado en un cierre anterior y anulado después. */
export interface CashCountVoidedItem extends CashCountPaymentItem {
  voidedAt: string;
  voidReason: string | null;
}

export interface CashCountSummary {
  id: number;
  countedAt: string;
  countedBy: number;
  counterName: string;
  expectedAmount: number;
  countedAmount: number;
  difference: number;
  notes: string | null;
}

export interface CashCountExpected {
  cashRegisterId: number;
  cashRegisterName: string;
  branchId: number | null;
  currency: string;
  changeFund: number;
  firmeAmount: number;
  pendienteAmount: number;
  expectedAmount: number;
  lastCount: CashCountSummary | null;
  paymentsSinceLastCount: CashCountPaymentItem[];
  paymentsSinceLastCountTotal: number;
  /** Contados en el último cierre y anulados después: explican por qué bajó el esperado. */
  voidedSinceLastCount: CashCountVoidedItem[];
  voidedSinceLastCountTotal: number;
}

export interface CashCountListItem extends CashCountSummary {
  cashRegisterId: number;
  cashRegisterName: string;
  branchId: number | null;
  branchName: string | null;
  currency: string;
  changeFund: number;
  firmeAmount: number;
  pendienteAmount: number;
  paymentsCount: number;
  staffShiftId: number | null;
}

export interface CashCountListParams {
  cashRegisterId?: number;
  branchId?: number;
  country?: 'AR' | 'ES';
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  limit?: number;
}

export interface RegisterCashCountInput {
  cajaId: number;
  countedAmount: number;
  notes?: string | null;
  staffShiftId?: number;
}
