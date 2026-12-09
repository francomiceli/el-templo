/**
 * Coach PoS "Pagos" API composable (Phase 140, Wave 3).
 *
 * Thin wrapper over the Wave 2 coach-load plugin
 * (`/api/admin/finance/coach-load`, see 140-02-SUMMARY.md). Mirrors the
 * `useTransactionsApi` shape: `loading`/`error` refs, `api` from boot/axios,
 * `extractError` for messages, and a `cleanup()` that resets state.
 *
 * Per CLAUDE.md: the composable registers NO Vue unmount hook (callers own the
 * lifecycle and call `cleanup()`); no `console.*` (use createLogger if needed);
 * no `any`.
 *
 * Idempotency: this composable does NOT generate the idempotency key. The page
 * owns the key lifecycle (one `crypto.randomUUID()` per confirmation attempt,
 * regenerated only after an acknowledged success) and passes `idempotencyKey`
 * in each body; we only forward it.
 */

import { ref } from 'vue';
import { api } from 'src/boot/axios';
import { extractError } from 'src/utils/extract-error';
import type { TrialBookingChange } from 'src/utils/trial-booking-changes';
import type {
  TransactionListItem,
  PaymentMethod,
  CashCountExpected,
  CashCountListItem,
} from 'src/types/transaction';
import type { PaginatedResult } from 'src/types/report';

// -- Request / response shapes (mirror coach-load-routes.ts) -----------------

/** Body for POST /coach-load/pay-plan (cobro del plan: salda deuda o renueva). */
export interface CoachPayPlanInput {
  userId: number;
  /** Optional partial/edited amount; omitted = full debt (settle) or plan price (renew). */
  amountReceived?: number;
  /**
   * Precio acordado (2026-09-07): la renovación se cobra a este precio, con
   * motivo, SIN generar deuda. Distinto de amountReceived (parcial → deuda).
   * El server lo rechaza si el socio tiene saldo pendiente (primero se salda).
   */
  priceOverrideAmount?: number;
  priceOverrideReason?: string;
  /**
   * Prorrateo hasta fin de mes al renovar (2026-09-07): vence el último día
   * del mes y el precio es el proporcional (editado, viaja en
   * priceOverrideAmount SIN motivo). Excluyente con precio acordado.
   */
  prorateToMonthEnd?: boolean;
  paymentMethod: PaymentMethod;
  /**
   * Phase 151 (COBRO-04): chosen cash/bank account when the payment method is
   * transfer/card (server-side `assertChosenBankAccount` is the authority; the
   * composable only forwards it). Omitted for cash.
   */
  bankAccountId?: number;
  /**
   * CR-CAJA (2026-07-24): sede del cobro elegida en el select (default = sede del
   * socio). Es el branch_id del ledger Y la sede desde la que se resuelve la caja
   * de efectivo. Gated server-side por requireBranchAccess. Omitido → sede socio.
   */
  branchId?: number;
  /** Client-generated, one per confirmation attempt (D-09 backstop). */
  idempotencyKey: string;
}

/** Body for POST /coach-load/misc (cobro suelto, advance_payment). */
export interface CoachMiscChargeInput {
  memberId: number;
  amount: number;
  /** Free-text concept → server `notes`. Required server-side. */
  concepto: string;
  paymentMethod: PaymentMethod;
  currency: string;
  /**
   * Phase 151 (COBRO-04): chosen cash/bank account when the payment method is
   * transfer/card. Forwarded only; validated server-side. Omitted for cash.
   */
  bankAccountId?: number;
  /**
   * CR-CAJA (2026-07-24): sede del cobro elegida en el select (default = sede del
   * socio). Es el branch_id del ledger Y la sede desde la que se resuelve la caja
   * de efectivo. Gated server-side por requireBranchAccess. Omitido → sede socio.
   */
  branchId?: number;
  /** Client-generated, one per confirmation attempt (D-09 backstop). */
  idempotencyKey: string;
  /**
   * Phase 145 (COBRO-01): structured motivo del cobro suelto. Required server-
   * side; persisted to the misc_reason column (NOT notes). The composable only
   * forwards it in the body.
   */
  miscReason: 'sin_plan' | 'otro';
}

/**
 * Body for POST /coach-load/alta (Phase 148, ALTA-01..07): alta de alumno + plan
 * en el cobro. Mirror of `CoachAltaBody` in coach-load-routes.ts. The member is
 * resolved either by `userId` (existing) XOR by `{ firstName, lastName, dni }`
 * (new — the server dedups by DNI before creating). `branchId` is the chosen
 * sede (gated server-side by requireBranchAccess); price is server-derived from
 * `zero` + `paymentMethod` (card → priceCreditCard). The composable only forwards.
 */
export interface CoachAltaInput {
  /** Rama "alumno existente" (XOR con firstName+lastName+dni). */
  userId?: number;
  /** Rama "alumno nuevo" (los 3 juntos; dedup por DNI server-side antes de crear). */
  firstName?: string;
  lastName?: string;
  dni?: string;
  /** Sede elegida del socio (catálogo real). Gated por requireBranchAccess. */
  branchId: number;
  planId: number;
  /** Toggle "Precio Zero". paymentMethod 'card' override a priceCreditCard server-side. */
  zero?: boolean;
  /**
   * Alta prorrateada hasta fin de mes: vigencia al último día del mes y precio
   * proporcional. El monto editado viaja en priceOverrideAmount; sin él, el
   * server calcula el proporcional. Excluyente con zero.
   */
  prorateToMonthEnd?: boolean;
  priceOverrideAmount?: number;
  paymentMethod: PaymentMethod;
  /** Monto recibido; < precio → deja deuda (assignPlan lo soporta). Omitido = total. */
  amountReceived?: number;
  /** Solo planes fixed: el server valida length === plan.classesPerWeek. */
  scheduleIds?: number[];
  notes?: string;
  /**
   * Phase 151 (COBRO-04): chosen cash/bank account when the payment method is
   * transfer/card. Forwarded only; validated server-side. Omitted for cash.
   */
  bankAccountId?: number;
  /** Client-generated, one per confirmation attempt (D-09 backstop). */
  idempotencyKey: string;
}

/**
 * POST /coach-load/alta response. On a 201 the server echoes
 * `subscription`/`createdMemberId`/`createdNew`; on an idempotent 200 no-op it
 * returns only `{ transaction }` (the existing charge). `createdNew` drives the
 * "Nuevo" chip on the ticket. `transaction` is null only for a free alta (price 0).
 */
export interface CoachAltaResponse {
  /** `trialBookings`: SP pendientes resueltas al cargar la membresía. */
  subscription?: { id: number; trialBookings?: TrialBookingChange[] } | null;
  transaction: TransactionListItem | null;
  /** id del alumno SOLO cuando ESTA alta lo creó (null si usó uno existente). */
  createdMemberId?: number | null;
  /** true cuando esta alta creó al alumno → ticket con chip "Nuevo". */
  createdNew?: boolean;
}

/** GET /coach-load/autocompletar/:userId — current plan + amount + currency. */
export interface AutocompletarResult {
  hasRenewable: boolean;
  planName: string | null;
  amount: number | null;
  /**
   * De dónde sale el precio de la renovación (null cuando se cobra deuda o no hay
   * plan): `inherited` = lo que pagó el período anterior; `previous_period` /
   * `plan_price` = el período actual fue prorrateado; `plan_change` = el plan
   * actual nació de un cambio de plan y se renueva al precio de lista.
   */
  amountSource?: 'inherited' | 'previous_period' | 'plan_price' | 'plan_change' | null;
  currency: string | null;
  /**
   * Server-side decision the confirm will take: 'settle' when the current sub
   * has outstanding debt (amount = that debt), 'renew' when it doesn't (amount =
   * plan price). null when there is no plan. The profe never sees this — it only
   * drives the pre-filled amount.
   */
  intent: 'settle' | 'renew' | null;
  /** Outstanding debt on the current sub (0 when none). */
  outstanding: number;
  /**
   * Vencimiento (YYYY-MM-DD) de la sub vigente, null si no tiene. La PoS lo usa
   * para explicitar que renovar antes del vencimiento NO pisa el período en
   * curso: la renovación nace 'scheduled' y arranca ese día.
   */
  currentEndDate: string | null;
  /**
   * CR-CAJA (2026-07-24): sede del socio (users.branchId con fallback Templo
   * Online). La PoS la usa para pre-seleccionar el select de Sede del cobro.
   */
  memberBranchId: number;
}

/** POST /coach-load/pay-plan → { subscription, transaction } (transaction null on free renewal). */
export interface CoachPayPlanResponse {
  transaction: TransactionListItem | null;
}

/** POST /coach-load/misc → { transaction }. */
export interface CoachMiscChargeResponse {
  transaction: TransactionListItem;
}

export function useFinanceLoadApi() {
  const loading = ref(false);
  const error = ref<string | null>(null);

  /**
   * GET /coach-load/autocompletar/:userId — resolve the member's current plan,
   * amount and currency to pre-fill the Renovar form. `hasRenewable=false` when
   * the member has no active/paused subscription.
   */
  async function getAutocompletar(userId: number): Promise<AutocompletarResult> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<AutocompletarResult>(
        `/admin/finance/coach-load/autocompletar/${userId}`
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cargando el plan del socio');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /**
   * POST /coach-load/pay-plan — cobro del plan. The server decides whether this
   * settles outstanding debt on the current sub or renews into a new period; the
   * profe just confirms. The charge is born `pendiente` (recorderRole=coach
   * server-side). Idempotent: replaying the same `idempotencyKey` returns the
   * existing transaction (200) instead of charging twice.
   */
  async function payPlan(body: CoachPayPlanInput): Promise<CoachPayPlanResponse> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<CoachPayPlanResponse>(
        '/admin/finance/coach-load/pay-plan',
        body
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudo cargar el pago. Reintentá.');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /**
   * POST /coach-load/misc — cobro suelto (advance_payment, concepto libre).
   * Idempotent on `idempotencyKey` like renewLoad.
   */
  async function miscCharge(body: CoachMiscChargeInput): Promise<CoachMiscChargeResponse> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<CoachMiscChargeResponse>(
        '/admin/finance/coach-load/misc',
        body
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudo cargar el pago. Reintentá.');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /**
   * POST /coach-load/alta — alta de alumno + plan en el cobro (ALTA-01..07). The
   * server resolves/creates the member (dedup by DNI), assigns the plan + turnos
   * and births the charge `pendiente` (recorderRole=coach server-side). Atomic +
   * idempotent: replaying the same `idempotencyKey` returns the existing charge
   * (200) and creates neither a 2nd member nor a 2nd charge.
   */
  async function altaConPlan(body: CoachAltaInput): Promise<CoachAltaResponse> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<CoachAltaResponse>('/admin/finance/coach-load/alta', body);
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudo cargar. Reintentá.');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /**
   * GET /coach-load/mis-cargas — for role=coach, the caller's OWN recent loads
   * only (recordedBy forced to self server-side); every other role receives
   * ALL recent loads. Used to render the portada ticket list; re-fetching
   * after a successful submit naturally de-dupes an idempotent no-op (no
   * duplicate row).
   */
  async function listMyLoads(): Promise<PaginatedResult<TransactionListItem>> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<PaginatedResult<TransactionListItem>>(
        '/admin/finance/coach-load/mis-cargas'
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cargando tus cargas de hoy');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /**
   * GET /coach-load/bank-accounts — cash/bank accounts a coach/recepción can
   * reach (FINANCE_LOAD_ROLES server-side). Optional `currency` narrows the
   * catalog to a single-currency subset. Returns only `{ id, name, currency }`
   * (no balances). Do NOT swap this for `useTransactionsApi.listBankAccounts`,
   * which hits the admin-only `/cash-registers` route a coach cannot reach.
   */
  async function listBankAccounts(
    currency?: string
  ): Promise<{ accounts: Array<{ id: number; name: string; currency: string }> }> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<{
        accounts: Array<{ id: number; name: string; currency: string }>;
      }>('/admin/finance/coach-load/bank-accounts', {
        params: currency ? { currency } : {},
      });
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cargando las cuentas bancarias');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /**
   * GET /coach-load/caja-efectivo — caja destino de un cobro en efectivo.
   * CR-CAJA (2026-07-24): la caja sigue la SEDE DEL COBRO (el select de Sede de
   * la PoS, default = sede del socio), así que se pasa el `branchId` elegido.
   * Sólo para MOSTRARLA. `caja: null` cuando esa sede no tiene caja efectivo —
   * no es un error acá, no se notifica (el 400 real lo da el confirm).
   */
  async function getCajaEfectivo(
    currency: string,
    branchId: number
  ): Promise<{ caja: { id: number; name: string } | null }> {
    const { data } = await api.get<{ caja: { id: number; name: string } | null }>(
      '/admin/finance/coach-load/caja-efectivo',
      { params: { currency, branchId } }
    );
    return data;
  }

  function cleanup() {
    loading.value = false;
    error.value = null;
  }

  /**
   * Arqueo (2026-09-08): lo que debería haber en el cajón de la caja de
   * efectivo de la sede (fondo + firme + pendiente) y los cobros desde el
   * último cierre. GET /coach-load/caja-expected — gated a las sedes del coach.
   */
  async function getCajaExpected(branchId: number): Promise<CashCountExpected> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<CashCountExpected>('/admin/finance/coach-load/caja-expected', {
        params: { branchId },
      });
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudo cargar la caja');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  /** Arqueo (2026-09-08): registrar el conteo. POST /coach-load/cash-count. */
  async function registerCashCount(body: {
    branchId: number;
    countedAmount: number;
    notes?: string;
    staffShiftId?: number;
  }): Promise<CashCountListItem> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<{ cashCount: CashCountListItem }>(
        '/admin/finance/coach-load/cash-count',
        body
      );
      return data.cashCount;
    } catch (err: unknown) {
      error.value = extractError(err, 'No se pudo registrar el cierre de caja');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  return {
    loading,
    error,
    getAutocompletar,
    payPlan,
    miscCharge,
    altaConPlan,
    listMyLoads,
    listBankAccounts,
    getCajaEfectivo,
    // Arqueo del profe (2026-09-08):
    getCajaExpected,
    registerCashCount,
    cleanup,
  };
}
