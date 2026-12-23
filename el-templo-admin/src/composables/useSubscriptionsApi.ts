/**
 * Subscriptions API composable.
 * Provides methods for plans CRUD and subscription lifecycle management.
 */

import { ref } from 'vue';
import axios from 'axios';
import { api } from 'src/boot/axios';
import { extractError } from 'src/utils/extract-error';
import type {
  PlanListItem,
  CreatePlanInput,
  UpdatePlanInput,
  SubscriptionDetail,
  SubscriptionHistoryItem,
  AssignPlanInput,
  RenewSubscriptionInput,
  PricingPreview,
  AssignProrationPreview,
  RenewalPreview,
  RenewalPreviewOptions,
  ChangePlanPreview,
  PriceType,
  ClassUsageInfo,
  PromoListItem,
  CreatePromoInput,
  ChangeFixedSchedulesInput,
  SubscriptionScheduleChangeEntry,
} from 'src/types/subscription';

/** Respuesta de compensar días o editar fecha: la sub + corrimiento de la renovación programada (si hubo). */
export type SubscriptionWithRenewalShifts = SubscriptionDetail & {
  scheduledRenewalShifts?: Array<{ subscriptionId: number; newStartDate: string }>;
};

export function useSubscriptionsApi() {
  const loading = ref(false);
  const error = ref<string | null>(null);

  // ─── Plans CRUD ──────────────────────────────────────────────────────

  async function getPlans(
    isActive?: boolean,
    opts?: { branchId?: number; country?: 'AR' | 'ES' }
  ): Promise<PlanListItem[]> {
    loading.value = true;
    error.value = null;
    try {
      const params: Record<string, unknown> = {};
      if (isActive !== undefined) params.isActive = isActive;
      if (opts?.branchId !== undefined) params.branchId = opts.branchId;
      if (opts?.country !== undefined) params.country = opts.country;
      const { data } = await api.get<{ plans: PlanListItem[] }>('/admin/subscriptions/plans', {
        params,
      });
      return data.plans;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cargando planes');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function getPlan(planId: number): Promise<PlanListItem> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<PlanListItem>(`/admin/subscriptions/plans/${planId}`);
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cargando plan');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function createPlan(input: CreatePlanInput): Promise<PlanListItem> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<PlanListItem>('/admin/subscriptions/plans', input);
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error creando plan');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function updatePlan(planId: number, input: UpdatePlanInput): Promise<PlanListItem> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.put<PlanListItem>(`/admin/subscriptions/plans/${planId}`, input);
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error actualizando plan');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function deactivatePlan(planId: number): Promise<PlanListItem> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.patch<PlanListItem>(
        `/admin/subscriptions/plans/${planId}/deactivate`
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error desactivando plan');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  // ─── Subscriptions ───────────────────────────────────────────────────

  async function getMemberSubscription(userId: number): Promise<SubscriptionDetail | null> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<SubscriptionDetail>(
        `/admin/subscriptions/members/${userId}/subscription`
      );
      return data;
    } catch (err: unknown) {
      // 404 means no active subscription — not an error
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        return null;
      }
      error.value = extractError(err, 'Error cargando suscripcion');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function getMemberSubscriptions(userId: number): Promise<SubscriptionDetail[]> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<{ subscriptions: SubscriptionDetail[] }>(
        `/admin/subscriptions/members/${userId}/subscriptions`
      );
      return data.subscriptions;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cargando suscripciones');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function getMemberSubscriptionHistory(userId: number): Promise<SubscriptionHistoryItem[]> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<{ subscriptions: SubscriptionHistoryItem[] }>(
        `/admin/subscriptions/members/${userId}/subscription/history`
      );
      return data.subscriptions;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cargando historial de suscripciones');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function assignPlan(userId: number, input: AssignPlanInput): Promise<SubscriptionDetail> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<SubscriptionDetail>(
        `/admin/subscriptions/members/${userId}/subscription/assign`,
        input
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error asignando plan');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function changePlan(userId: number, input: AssignPlanInput): Promise<SubscriptionDetail> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<SubscriptionDetail>(
        `/admin/subscriptions/members/${userId}/subscription/change-plan`,
        input
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cambiando plan');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function pauseSubscription(
    userId: number,
    pauseEndDate?: string
  ): Promise<SubscriptionDetail> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<SubscriptionDetail>(
        `/admin/subscriptions/members/${userId}/subscription/pause`,
        pauseEndDate ? { pauseEndDate } : {}
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error pausando suscripcion');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function resumeSubscription(userId: number): Promise<SubscriptionDetail> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<SubscriptionDetail>(
        `/admin/subscriptions/members/${userId}/subscription/resume`,
        {}
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error reanudando suscripcion');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function renewSubscription(
    userId: number,
    input: RenewSubscriptionInput
  ): Promise<SubscriptionDetail> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<SubscriptionDetail>(
        `/admin/subscriptions/members/${userId}/subscription/renew`,
        input
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error renovando suscripcion');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  // `subscriptionId` opcional: cancela una sub específica del alumno. Sin él,
  // el backend cae al comportamiento legacy (la "actual": active/paused antes
  // que scheduled). Se usa, por ejemplo, para cancelar solo la renovación
  // programada sin tocar la membresía vigente.
  async function cancelSubscription(
    userId: number,
    notes?: string,
    subscriptionId?: number
  ): Promise<SubscriptionDetail> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<SubscriptionDetail>(
        `/admin/subscriptions/members/${userId}/subscription/cancel`,
        { notes, subscriptionId }
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cancelando suscripcion');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function getPricingPreview(
    userId: number,
    planId: number,
    priceType: PriceType
  ): Promise<PricingPreview> {
    loading.value = true;
    error.value = null;
    try {
      const params: Record<string, unknown> = { planId, priceType };
      const { data } = await api.get<PricingPreview>(
        `/admin/subscriptions/members/${userId}/subscription/pricing-preview`,
        { params }
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error obteniendo preview de precio');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function getRenewalPreview(
    userId: number,
    subscriptionId: number,
    options: RenewalPreviewOptions = {}
  ): Promise<RenewalPreview> {
    loading.value = true;
    error.value = null;
    try {
      // Fase 194-18: los inputs opcionales (fecha, prorrateo, override) son los del
      // cobro: el servidor devuelve los MONTOS finales (finalPrice, invitationDiscount*).
      const params: Record<string, unknown> = { subscriptionId };
      if (options.startDate) params.startDate = options.startDate;
      if (options.prorateToMonthEnd) params.prorateToMonthEnd = true;
      if (options.priceOverrideAmount !== undefined) {
        params.priceOverrideAmount = options.priceOverrideAmount;
      }
      if (options.priceOverrideReason) params.priceOverrideReason = options.priceOverrideReason;
      const { data } = await api.get<RenewalPreview>(
        `/admin/subscriptions/members/${userId}/subscription/renewal-preview`,
        { params }
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error obteniendo preview de renovación');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function getAssignProrationPreview(
    userId: number,
    planId: number,
    startDate: string,
    priceType: PriceType
  ): Promise<AssignProrationPreview> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<AssignProrationPreview>(
        `/admin/subscriptions/members/${userId}/subscription/assign-proration-preview`,
        { params: { planId, startDate, priceType } }
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error obteniendo preview de prorrateo');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  // ─── Class Usage ─────────────────────────────────────────────────────

  // subscriptionId: uso/turnos de esa sub puntual (p. ej. la presencial
  // vencida que se va a renovar); sin él, de la vigente.
  async function getClassUsage(
    userId: number,
    subscriptionId?: number
  ): Promise<ClassUsageInfo | null> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<ClassUsageInfo>(
        `/admin/subscriptions/members/${userId}/class-usage`,
        subscriptionId !== undefined ? { params: { subscriptionId } } : undefined
      );
      return data;
    } catch (err: unknown) {
      // 404 means no active subscription — not an error
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        return null;
      }
      error.value = extractError(err, 'Error cargando uso de clases');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  // ─── Change Plan Preview ────────────────────────────────────────────

  async function getChangePlanPreview(
    userId: number,
    targetPlanId: number
  ): Promise<ChangePlanPreview> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.get<ChangePlanPreview>(
        `/admin/subscriptions/members/${userId}/subscription/change-plan-preview`,
        { params: { targetPlanId } }
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error obteniendo preview de cambio');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  // ─── Promo Plans ────────────────────────────────────────────────────

  async function listPromos(): Promise<PromoListItem[]> {
    const { data } = await api.get<PromoListItem[]>('/admin/subscriptions/promo-plans');
    return data;
  }

  async function createPromo(input: CreatePromoInput): Promise<PromoListItem> {
    const { data } = await api.post<PromoListItem>('/admin/subscriptions/promo-plans', input);
    return data;
  }

  async function updatePromo(
    promoId: number,
    input: Partial<CreatePromoInput>
  ): Promise<PromoListItem> {
    const { data } = await api.patch<PromoListItem>(
      `/admin/subscriptions/promo-plans/${promoId}`,
      input
    );
    return data;
  }

  async function deactivatePromo(promoId: number): Promise<void> {
    await api.patch(`/admin/subscriptions/promo-plans/${promoId}/deactivate`);
  }

  async function changeFixedSchedules(
    subscriptionId: number,
    input: ChangeFixedSchedulesInput
  ): Promise<SubscriptionDetail> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.patch<SubscriptionDetail>(
        `/admin/subscriptions/subscriptions/${subscriptionId}/schedules`,
        input
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error cambiando turnos fijos');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function editSubscriptionStartDate(
    subscriptionId: number,
    startDate: string
  ): Promise<SubscriptionWithRenewalShifts> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.patch<SubscriptionWithRenewalShifts>(
        `/admin/subscriptions/subscriptions/${subscriptionId}/start-date`,
        { startDate }
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error editando fecha de inicio');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function compensateDays(
    subscriptionId: number,
    input: { fromDate: string; toDate: string; reason: string }
  ): Promise<SubscriptionWithRenewalShifts> {
    loading.value = true;
    error.value = null;
    try {
      const { data } = await api.post<SubscriptionWithRenewalShifts>(
        `/admin/subscriptions/subscriptions/${subscriptionId}/compensate-days`,
        input
      );
      return data;
    } catch (err: unknown) {
      error.value = extractError(err, 'Error compensando días');
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function listScheduleChanges(
    subscriptionId: number
  ): Promise<SubscriptionScheduleChangeEntry[]> {
    const { data } = await api.get<{ changes: SubscriptionScheduleChangeEntry[] }>(
      `/admin/subscriptions/subscriptions/${subscriptionId}/schedule-changes`
    );
    return data.changes;
  }

  // ─── Cleanup ──────────────────────────────────────────────────────────

  function cleanup() {
    loading.value = false;
    error.value = null;
  }

  return {
    loading,
    error,
    getPlans,
    getPlan,
    createPlan,
    updatePlan,
    deactivatePlan,
    getMemberSubscription,
    getMemberSubscriptions,
    getMemberSubscriptionHistory,
    assignPlan,
    changePlan,
    renewSubscription,
    pauseSubscription,
    resumeSubscription,
    cancelSubscription,
    getPricingPreview,
    getAssignProrationPreview,
    getRenewalPreview,
    getChangePlanPreview,
    getClassUsage,
    listPromos,
    createPromo,
    updatePromo,
    deactivatePromo,
    changeFixedSchedules,
    editSubscriptionStartDate,
    compensateDays,
    listScheduleChanges,
    cleanup,
  };
}
