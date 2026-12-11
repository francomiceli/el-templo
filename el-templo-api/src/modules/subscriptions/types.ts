/**
 * Subscriptions Module Types
 *
 * Interfaces for subscription plans CRUD, subscription lifecycle,
 * and pricing engine with AURA discount integration.
 */

import type { PaymentMethod } from "../finance/types";
import type { DebtPaymentMethod } from "../../db/schema/debt-management";
import type { AdminRole } from "../shared/permissions";
import type { InvitationDiscountDetail } from "../referrals/types";

// ─── Enum Union Types ────────────────────────────────────────────────────────

export type SubscriptionStatus =
  | "active"
  | "paused"
  | "cancelled"
  | "expired"
  | "completed"
  | "changed"
  | "scheduled";
export type PlanTier = "flex" | "foundation" | "performance" | "other";
export type BookingMode = "fixed" | "flexible";
export type PriceType = "regular" | "zero" | "credit_card";
export type PromoType = "auto" | "admin_assignable";
export type PlanCategory =
  | "presencial"
  | "online_regular"
  | "online_goal"
  | "online_coach"
  | "especial" // Fase 161 (PASE-01): pase "Actividades con Aura".
  | "paquete"; // Fase 177 (D-01): paquete de clases corto plazo, presencial-flexible.

/**
 * Fase 161: grupo de categoría de 3 valores. El binario `isOnlinePlan` colapsa
 * especial con online (especial !== "presencial" → true), lo que dispararía el
 * conflicto "ya tiene online" en assignPlan. Usar `categoryGroup` para rutear
 * por grupo (presencial / online / especial) — el pase es una categoría paralela.
 */
export type CategoryGroup = "presencial" | "online" | "especial";
/**
 * Fase 177 (D-02): `paquete` se resuelve al grupo 'presencial'. Es
 * presencial-flexible — se reserva y asiste en sede como un mensual
 * presencial, así que debe conflictuar con un presencial activo (mismo grupo,
 * D-02: "un paquete conflictúa con un presencial mensual") y coexistir con un
 * online activo (grupo distinto), igual que hoy conviven presencial+especial u
 * online+especial.
 *
 * El chequeo de solapamiento en `SubscriptionService.assignPlan` (service.ts,
 * sección "category GROUP") compara por GRUPO usando `inArray(['presencial',
 * 'paquete'])` para la rama presencial y excluye 'paquete' de la rama online,
 * de modo que detecta los solapamientos presencial↔paquete y paquete↔paquete
 * que D-02 pide bloquear. (Corregido con sign-off explícito de Franco
 * 2026-08-21; antes usaba el literal `eq(planCategory, 'presencial')`, que no
 * detectaba presencial→paquete existente ni paquete→paquete existente.)
 */
export function categoryGroup(c: PlanCategory): CategoryGroup {
  if (c === "presencial" || c === "paquete") return "presencial";
  if (c === "especial") return "especial";
  return "online";
}

/**
 * Categorías que integran el grupo presencial, para filtros SQL (`inArray`)
 * donde `categoryGroup` no puede aplicarse fila por fila. Misma verdad que
 * `categoryGroup(c) === "presencial"`.
 */
export const PRESENCIAL_GROUP_CATEGORIES: readonly PlanCategory[] = [
  "presencial",
  "paquete",
];

/**
 * Categoría que ve la APP DE SOCIOS en `GET /me/subscription`.
 *
 * El contrato con el app es de GRUPO, no de categoría fina: el app solo decide
 * "presencial / online / especial" (gates `hasPresencialPlan` y
 * `hasPresencialReservationAccess` en `useUserStore`). Un paquete de clases
 * (fase 177) es presencial-flexible, así que se expone como `presencial`; con
 * la categoría cruda el app lo trataba como "sin plan" y mostraba "Activá tu
 * plan" (caso Gonzalo Guzmán, Barcelona, 2026-09-07). Las demás categorías
 * salen tal cual (el app distingue online_goal para el programa objetivo).
 *
 * NO usar en superficies admin: ahí la categoría fina sí importa (card propia
 * de paquete, renovación, analytics).
 */
export function memberFacingCategory(c: PlanCategory): PlanCategory {
  return c === "paquete" ? "presencial" : c;
}

/**
 * NOTA PARA EL PLAN 02: `isOnlinePlan` NO se refina acá a propósito para
 * especial. Callsites a migrar al criterio `categoryGroup` cuando el Plan 02
 * reescriba el conflicto de assign: member-routes.ts, service.ts. Hoy
 * `isOnlinePlan('especial') === true` (especial lumpeado con online) —
 * aceptable como estado transitorio porque no hay planes especiales
 * asignables por el flujo de conflicto hasta que el Plan 02 lo separe.
 *
 * Fase 177 (D-02): `paquete` SÍ se refina acá — debe devolver `false` (no es
 * online, es presencial-flexible). A diferencia de especial, no hay conflicto
 * histórico de callsites que dependan de que paquete sea "online": es una
 * categoría nueva, así que se resuelve correctamente desde el día 1 en vez de
 * quedar como deuda transitoria.
 */
export function isOnlinePlan(category: PlanCategory): boolean {
  return category !== "presencial" && category !== "paquete";
}
/**
 * Categorías que admiten `monthlyClassBudget` (tope TOTAL de clases del
 * período). `especial`: el pase de actividades (fase 161). `presencial`: el
 * pack de clases sin límite semanal (2026-12-01, "20 clases en 3 meses") —
 * con classesPerWeek NULL el tope es el único freno; booking y check-in ya
 * cortan con classesRemaining <= 0. `paquete` NO: es la grilla por fórmula
 * semanas × frecuencia (fase 177). Online nunca tiene clases.
 */
export function planCategoryAcceptsClassCap(c: PlanCategory): boolean {
  return c === "especial" || c === "presencial";
}

/**
 * Pack de clases presencial (2026-12-01): presencial con tope total
 * (`monthlyClassBudget`) y SIN clases por semana. Ej.: 20 clases en 90 días,
 * sin límite semanal. Muere por fecha (endDate) o queda inútil al agotar el
 * tope (booking/check-in cortan con classesRemaining <= 0).
 */
export function isClassPackPlan(plan: {
  planCategory: PlanCategory;
  classesPerWeek: number | null;
  monthlyClassBudget: number | null;
}): boolean {
  return (
    plan.planCategory === "presencial" &&
    plan.classesPerWeek === null &&
    plan.monthlyClassBudget !== null
  );
}

/**
 * Cupo de clases que otorga un plan para un período de `days` días: con
 * clases por semana deriva `ceil(days / 7) * classesPerWeek`; sin ellas usa el
 * tope total explícito (pase especial o pack presencial) o NULL = ilimitado.
 * ÚNICA fuente del cálculo para alta, renovación y cambio de plan — antes
 * estaba copiada en 5 lugares y los 2 de cambio de plan perdían el tope.
 */
export function planClassBudget(
  plan: { classesPerWeek: number | null; monthlyClassBudget: number | null },
  days: number,
): number | null {
  if (plan.classesPerWeek !== null) {
    return Math.ceil(days / 7) * plan.classesPerWeek;
  }
  return plan.monthlyClassBudget ?? null;
}

export function isGoalPlan(category: PlanCategory): boolean {
  return category === "online_goal";
}
export function isCoachPlan(category: PlanCategory): boolean {
  return category === "online_coach";
}

/**
 * Fase 177 (D-13): predicados DRY de elegibilidad de descuento por categoría,
 * centralizando el criterio hoy repetido inline en ~6 callsites de
 * service.ts (referidos) y 3 (AURA). Guardrail de no-canibalización: un
 * descuento sobre un producto ya de fórmula cerrada (paquete) o sobre un pase
 * que no es una cuota de membresía (especial) rompe el precio ancla.
 *
 * `excludedFromReferrals`: 'especial' (precedente D-09/fase 161, T-161-05) +
 * 'paquete' (D-13) quedan fuera de referidos — ni cualifican vínculos ni
 * reciben el descuento simétrico.
 *
 * `excludedFromAura`: SOLO 'paquete' (D-13). 'especial' NO se toca acá — sigue
 * pudiendo recibir descuento AURA como hoy (el guard de especial es
 * específico de referidos, no de AURA).
 */
export function excludedFromReferrals(c: PlanCategory): boolean {
  return c === "especial" || c === "paquete";
}
export function excludedFromAura(c: PlanCategory): boolean {
  return c === "paquete";
}

/**
 * Fase 194 (D-02/D-14): un plan "Invitacion" es `is_trial=1` Y `plan_category='paquete'`.
 * Eso lo distingue del plan de prueba de Yoga (`especial`) y de la Sesion de
 * Prueba comercial (`presencial` is_trial). Espejo TS de `invitationPlanIdsSql()`
 * en shared/membership.ts: cambiar uno obliga a cambiar el otro.
 */
export function isInvitationPlan(plan: {
  isTrial: boolean;
  planCategory: string;
}): boolean {
  return plan.isTrial && plan.planCategory === "paquete";
}

/**
 * Fase 194 (D-10b): el plan admite el descuento por invitacion = flag del plan
 * Y no es una categoria excluida de referidos (`especial`, `paquete`) Y no es
 * `is_trial`. El flag solo no alcanza: es el piso duro que el servidor aplica
 * aunque la fila diga otra cosa.
 */
export function planAllowsInvitationDiscount(plan: {
  allowsInvitationDiscount: boolean;
  planCategory: PlanCategory;
  isTrial: boolean;
}): boolean {
  return (
    plan.allowsInvitationDiscount &&
    !excludedFromReferrals(plan.planCategory) &&
    !plan.isTrial
  );
}

/**
 * Gap-fix 177 (WR-03, post-verification 2026-08-14): el boarding pass es un
 * regalo one-shot (`users.boardingPassUsed`, nunca se resetea) que aplica el
 * precio Zero. Para `paquete`, D-14 fija `priceZero = priceRegular` en las 36
 * filas de la migración — aplicarlo quemaría el pase de por vida del socio
 * sin ningún descuento real. Mismo idioma que `excludedFromAura`.
 */
export function excludedFromBoardingPass(c: PlanCategory): boolean {
  return c === "paquete";
}

// ─── AURA Discount Tiers ────────────────────────────────────────────────────

export interface AuraDiscountTier {
  spend: number;
  percent: number;
}

export const AURA_DISCOUNT_TIERS: readonly AuraDiscountTier[] = [
  { spend: 500, percent: 5 },
  { spend: 1000, percent: 10 },
  { spend: 2000, percent: 20 },
  { spend: 5000, percent: 30 },
] as const;

// ─── Plan Types ─────────────────────────────────────────────────────────────

export interface PlanListItem {
  id: number;
  name: string;
  description: string | null;
  planTier: PlanTier;
  bookingMode: BookingMode;
  priceRegular: number;
  priceZero: number;
  priceCreditCard: number | null;
  durationDays: number;
  classesPerWeek: number | null;
  /**
   * Fase 161 (PASE-01, D-03/D-04): tope TOTAL de clases del período (pase
   * especial, o pack presencial sin límite semanal desde 2026-12-01). NULL en
   * el resto (su budget deriva de classesPerWeek). El assign/renew usa esta
   * columna cuando classesPerWeek es NULL.
   */
  monthlyClassBudget: number | null;
  /**
   * Fase 161 (D-01): discriminador Socio↔Externo del pase especial. true = pase
   * Socio (exige presencial activo al asignar/renovar), false = Externo. Los
   * planes no-especiales lo tienen en false y no lo consultan.
   */
  requiresPresencial: boolean;
  /**
   * Línea del pase especial (2026-09-29): el pase solo habilita actividades
   * especiales con la misma línea. NULL = "Actividades con Aura". Siempre NULL
   * en planes no-especiales. Ver scheduling/special-line.ts.
   */
  specialLine: string | null;
  multiBranch: boolean;
  isTrial: boolean;
  /**
   * Fase 194 (D-10b): el plan admite el descuento por invitacion. Piso duro:
   * nunca true en `especial`, `paquete` ni `is_trial` (ver planAllowsInvitationDiscount).
   */
  allowsInvitationDiscount: boolean;
  isGroup: boolean;
  planCategory: PlanCategory;
  goalPlanType: string | null;
  linkedProgramId: number | null;
  groupMaxMembers: number | null;
  isActive: boolean;
  isArchived: boolean;
  country: "AR" | "ES";
  currency: "ARS" | "EUR";
  grantsAllPrograms: boolean;
  /**
   * Explicit list of programs this plan grants (D-06). Empty when the plan
   * uses grantsAllPrograms or grants no online program. Ignored when
   * grantsAllPrograms is true (all takes priority).
   */
  programIds: number[];
  createdAt: string;
  updatedAt: string;
}

export interface PlanDetail extends PlanListItem {}

// ─── Bulk Migration Types ──────────────────────────────────────────────────

export interface BulkMigrateInput {
  userIds: number[];
  targetPlanId: number;
  targetBranchId: number;
}

export interface BulkMigrateResult {
  migrated: number;
  skipped: number;
  errors: Array<{ userId: number; error: string }>;
}

export interface CreatePlanInput {
  name: string;
  description?: string;
  planTier: PlanTier;
  bookingMode: BookingMode;
  priceRegular: number;
  priceZero: number;
  priceCreditCard?: number;
  durationDays: number;
  classesPerWeek?: number;
  /**
   * `especial` (fix 2026-09-22) y `presencial` (pack, 2026-12-01): tope TOTAL
   * de clases del período cuando no se define classesPerWeek. En especial, con
   * classesPerWeek el total deriva (ceil(durationDays/7) * classesPerWeek) y
   * este campo se ignora. En presencial ambos juntos → 400.
   */
  monthlyClassBudget?: number;
  /** Solo `especial`: pase Socio (exige presencial activo) vs Externo. */
  requiresPresencial?: boolean;
  /** Solo `especial`: línea del pase (NULL/vacío = "Actividades con Aura"). */
  specialLine?: string | null;
  multiBranch?: boolean;
  isTrial?: boolean;
  /** Fase 194 (D-10b): default false. Rechazado en especial/paquete/is_trial. */
  allowsInvitationDiscount?: boolean;
  isGroup?: boolean;
  planCategory?: PlanCategory;
  linkedProgramId?: number;
  groupMaxMembers?: number;
  grantsAllPrograms?: boolean;
  /** Explicit multi-program access list (D-06); persisted in plan_programs. */
  programIds?: number[];
  country?: "AR" | "ES";
}

export interface UpdatePlanInput {
  name?: string;
  description?: string | null;
  planTier?: PlanTier;
  bookingMode?: BookingMode;
  priceRegular?: number;
  priceZero?: number;
  priceCreditCard?: number | null;
  durationDays?: number;
  classesPerWeek?: number | null;
  /** Solo `especial` — ver CreatePlanInput. */
  monthlyClassBudget?: number | null;
  /** Solo `especial` — ver CreatePlanInput. */
  requiresPresencial?: boolean;
  /** Solo `especial` — ver CreatePlanInput. */
  specialLine?: string | null;
  multiBranch?: boolean;
  isTrial?: boolean;
  /** Fase 194 (D-10b): rechazado en especial/paquete/is_trial. */
  allowsInvitationDiscount?: boolean;
  isGroup?: boolean;
  planCategory?: PlanCategory;
  linkedProgramId?: number | null;
  groupMaxMembers?: number | null;
  grantsAllPrograms?: boolean;
  /**
   * When provided, replaces the plan's program list (delete+insert). Omit to
   * leave the current list untouched (D-06).
   */
  programIds?: number[];
}

// ─── Subscription Types ─────────────────────────────────────────────────────

/**
 * Qué pasó con una Sesión de Prueba pendiente al cargar la membresía
 * (ver trial-bookings-on-assign.ts). Viaja en la respuesta de assignPlan para
 * avisarle a gestión.
 */
export interface TrialBookingChange {
  bookingId: number;
  date: string;
  startTime: string;
  activityName: string;
  branchName: string;
  outcome: "converted" | "cancelled" | "kept";
  reason: string | null;
}

/**
 * Corrimiento de una renovación programada cuando la suscripción vigente
 * (predecesora) extiende su vencimiento por compensar días o por reanudar una
 * pausa. Rígido: conserva la duración de la renovación.
 */
export interface ScheduledRenewalShift {
  subscriptionId: number;
  prevStartDate: string;
  prevEndDate: string | null;
  newStartDate: string;
  newEndDate: string | null;
  shiftedDays: number;
}

export interface SubscriptionDetail {
  id: number;
  userId: number;
  planId: number;
  planName: string;
  planTier: PlanTier;
  planCategory: PlanCategory;
  /** Línea del pase especial del plan (NULL = Aura / no-especial). */
  specialLine: string | null;
  branchId: number;
  branchName: string;
  status: SubscriptionStatus;
  startDate: string;
  endDate: string | null;
  pricePaid: number;
  priceTypeApplied: PriceType;
  auraDiscount: number | null;
  auraDiscountPercent: number | null;
  // Descuento de referido aplicado en el cobro de ESTE período (null si no
  // hubo). pricePaid ya lo tiene restado; la renovación lo re-suma (add-back)
  // antes de aplicar el % vigente del ciclo nuevo.
  referralDiscountPercent: number | null;
  referralDiscountAmount: number | null;
  boardingPassUsed: boolean;
  priceOverrideAmount: number | null;
  priceOverrideReason: string | null;
  pausedAt: string | null;
  pauseEndDate: string | null;
  resumedAt: string | null;
  cancelledAt: string | null;
  classesRemaining: number | null;
  classesBudget: number | null;
  previousSubscriptionId: number | null;
  replacementCredits: number;
  scheduleIds: number[];
  notes: string | null;
  currency: "ARS" | "EUR";
  createdAt: string;
  updatedAt: string;
  /**
   * Solo en la respuesta de assignPlan: Sesiones de Prueba pendientes que se
   * resolvieron al cargar la membresía (para avisarle a gestión).
   */
  trialBookings?: TrialBookingChange[];
}

export interface SubscriptionHistoryItem extends SubscriptionDetail {}

export interface ChangeFixedSchedulesInput {
  scheduleIds: number[];
  reason?: string;
}

export interface SubscriptionScheduleChangeEntry {
  id: number;
  subscriptionId: number;
  actorId: number;
  actorName: string | null;
  oldScheduleIds: number[];
  newScheduleIds: number[];
  reason: string | null;
  createdAt: string;
}

// ─── Class Usage Types ─────────────────────────────────────────────────────

export interface ScheduleSlotInfo {
  id: number;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  activityName: string;
}

export interface ClassUsageInfo {
  classesRemaining: number | null;
  classesBudget: number | null;
  classesUsedThisWeek: number;
  weeklyLimit: number | null;
  bookingMode: BookingMode;
  /**
   * Multi-branch flag of the active sub's plan. The admin UI reads this to
   * decide whether the FixedSchedulePicker offers a sede selector. Mirrors
   * subscription_plans.multi_branch.
   */
  multiBranch: boolean;
  scheduleIds: number[];
  scheduleSlots: ScheduleSlotInfo[];
  bonusUsage: {
    applicable: boolean;
    used?: number;
    limit?: number;
    periodStart?: string;
    periodEnd?: string;
  };
}

/**
 * Gestión de la deuda que deja un cobro parcial (pedido de gestión, 2026-12):
 * promesa de pago (YYYY-MM-DD, sin restricción de fecha: igual que el PATCH de
 * Deudas) y modo con el que el socio va a pagar el saldo. Los aceptan renovar,
 * cargar plan y cambiar plan. Opcionales y solo para roles de caja (la RUTA
 * responde 403 al resto antes de tocar nada). Si la operación NO deja saldo
 * pendiente (cobro total o precio 0) se ignoran: no se crea fila en
 * `debt_management`.
 */
export interface DebtManagementOnChargeInput {
  promisedPaymentDate?: string | null;
  debtPaymentMethod?: DebtPaymentMethod | null;
}

export interface AssignPlanInput extends DebtManagementOnChargeInput {
  planId: number;
  branchId: number;
  startDate: string;
  priceTypeApplied: PriceType;
  paymentMethod: PaymentMethod;
  scheduleIds?: number[];
  /**
   * Optional per-slot deferred start dates. Set when the admin picks a slot
   * that is full this week and accepts the suggested first-available date in
   * the picker. Keyed by scheduleId (string from JSON), value is YYYY-MM-DD.
   */
  scheduleStartDates?: Record<string, string>;
  priceOverrideAmount?: number;
  priceOverrideReason?: string;
  /**
   * Sobre opaco de los campos que interpreta el/los módulo(s) Templo en la
   * cadena de pricing (`pricing.adjust`, doc 04 §4.2) — hoy `auraSpend` y
   * `boardingPass`, poblado por `routes.ts` desde el body validado.
   * `assignPlan` lo pasa tal cual a `resolvePlanPrice`, sin interpretarlo
   * (T-176-16: el core nunca le hace `as`).
   */
  moduleInput?: Record<string, unknown>;
  /**
   * Alta prorrateada hasta fin de mes. Cuando es true, la vigencia termina el
   * último día del mes calendario del `startDate` (en vez de
   * `startDate + durationDays`) y el precio es el proporcional de los días
   * restantes (día del alta incluido). El monto exacto lo decide el staff: el
   * front precarga el sugerido (endpoint de preview) en un input editable y lo
   * envía como `priceOverrideAmount`; si no viene, el service calcula el
   * sugerido. Mutuamente excluyente con `boardingPass` y con AURA/referidos (el
   * precio proporcional es el precio final, sin descuentos automáticos encima).
   * Solo aplica al alta — las renovaciones siempre son de mes completo.
   */
  prorateToMonthEnd?: boolean;
  notes?: string;
  startMode?: "now" | "after_current";
  /**
   * "Mantener vencimiento" (change-plan only). When set, changePlanNow makes
   * the new subscription inherit this expiry (the current sub's endDate)
   * instead of starting a fresh `startDate + durationDays` period, and the
   * class budget is prorated to the inherited window. Ignored by
   * changePlanAfterCurrent. Format: YYYY-MM-DD, must be after startDate.
   *
   * assignPlan también lo honra (2026-09-29, clase de prueba de Yoga): fija el
   * vencimiento del alta en vez de startDate + durationDays. Solo lo setean
   * servicios server-side (EspecialTrialService), nunca el body del admin.
   * Ahí alcanza con `>= startDate` (una prueba puede vencer el mismo día).
   */
  endDateOverride?: string;
  /**
   * Monto efectivamente recibido al asignar (D-12, D-13).
   * Backward-compat: undefined → defaults to pricePaid en service layer.
   * Validación: 0 <= amountReceived <= pricePaid (cap-violación = 400).
   */
  amountReceived?: number;
  /**
   * Phase 146 (COBRO-03 / COBRO-04): id de un cobro suelto pendiente
   * (advance_payment) del socio a imputar al alta del plan. Cuando viene,
   * assignPlan anula ese anticipo y recrea un plan_charge vinculado a la nueva
   * sub con la MISMA caja/monto/método del anticipo, todo dentro de la
   * db.transaction (atómico). Si el anticipo excede el precio del plan se
   * rechaza con 400 (COBRO-04). undefined → cobro normal vía amountReceived.
   */
  appliedMiscChargeId?: number;
  /**
   * Phase 140 (Pitfall 1 / CARGA-02): role of whoever initiated the assignment,
   * forwarded into recordAssignmentCharge so the birth validation_status is
   * derived SERVER-SIDE from the role (coach → 'pendiente', everyone else →
   * 'validado'). NEVER read from the raw body — Wave 2 routes set it from
   * `request.user.role`. Omitido en el path admin → 'validado' (sin cambio).
   */
  recorderRole?: AdminRole;
  /**
   * Phase 140 (CARGA-02 / D-09): client-generated opaque ticket key for an
   * idempotent coach assignment, forwarded into the charge so a double-tap/retry
   * cannot create two charges (nullable UNIQUE at the DB).
   */
  idempotencyKey?: string;
  /**
   * Phase 151 (COBRO-04): caja banco pre-validada elegida en la PoS de Cobros. El
   * caller (ruta coach-load) YA corrió assertChosenBankAccount (type='banco' +
   * activa + moneda-match) — el service confía en el id y lo usa como
   * `suggestedCajaId`, salteando resolveCashRegister. NUNCA del body crudo. Solo
   * lo setea la ruta coach-load tras validar; los paths admin/internos lo omiten →
   * caja sugerida por sede (sin regresión).
   *
   * CR-CAJA (2026-07-24): la caja de EFECTIVO ya NO se sugiere desde la sede del
   * profe. Sin este override (cash), la caja se resuelve desde `branchId` (la
   * sede del cobro, default = sede del socio, editable en la PoS).
   */
  cashRegisterIdOverride?: number;
  /**
   * Phase 148 (ALTA-06): id del alumno que ESTA carga creó vía
   * createMinimalMember (PoS profe), o null/undefined si el alumno ya existía.
   * Se propaga hasta el insert del charge (createdMemberId) para que el cascade
   * de void (148-03) sepa qué alumno desactivar. SERVER-DERIVED — el orquestador
   * 148-02 lo pasa tras crear el alumno; NUNCA del body crudo. Omitido en el
   * path admin → NULL (sin cambio).
   */
  createdMemberId?: number | null;
}

/**
 * De dónde sale la base del MES COMPLETO de una renovación (ver
 * `SubscriptionService.resolveRenewalBase`):
 *  - `inherited`: lo que el socio venía pagando en el período actual.
 *  - `previous_period`: el período actual fue parcial (prorrateado hasta fin de
 *    mes) → lo que pagó en el último período completo del mismo plan.
 *  - `plan_price`: el período actual fue parcial y no hay período completo
 *    anterior (fue el alta prorrateada) → precio de lista del plan.
 *  - `plan_change`: el período actual nació de un cambio de plan y su precio
 *    guardado es la liquidación del cambio (diferencia o neto del crédito) →
 *    precio de lista del plan nuevo.
 */
export type RenewalBaseSource =
  | "inherited"
  | "previous_period"
  | "plan_price"
  | "plan_change";

/**
 * Preview de la base de una renovación, PRE-descuento de referido y PRE
 * normalización de recargo por tarjeta (WR-04). El admin la usa como precio
 * del mes completo del diálogo de renovar.
 */
export interface RenewalPreview {
  subscriptionId: number;
  /** Inicio del nuevo período (vencimiento actual, hoy o la fecha custom). */
  startDate: string;
  /** Vencimiento de la renovación estándar: `startDate + durationDays` del plan. */
  endDate: string;
  /**
   * Variante prorrateada hasta fin de mes: vencimiento y días cobrados sobre los
   * días del mes, contados desde el primer día no pago (`renewalProrationStart`).
   */
  monthEnd: { endDate: string; daysCharged: number; daysInMonth: number };
  /** Base del mes completo (D-22: sin promos pegadas), antes de normalización/override/prorrateo. */
  base: number;
  source: RenewalBaseSource;
  /**
   * Precio de ESTA renovación antes de partner/invitación: la base normalizada por la regla
   * de recargo, el precio personalizado o el proporcional, según las opciones del preview.
   * Sin opciones y sin normalización es igual a `base`.
   */
  basePrice: number;
  /** % NOMINAL de la invitación si ganó, si no 0. */
  invitationDiscountPercent: number;
  /** Monto de la invitación ya recortado por el tope en dinero (D-10c). */
  invitationDiscountAmount: number;
  invitationDiscountCapped: boolean;
  /**
   * Explicación del descuento por invitación para el STAFF (de quién depende, hasta
   * cuándo, por qué no se aplicó). `null` si el pagador no tiene vínculos. Trae
   * nombre y vencimiento de otra persona: solo viaja por endpoints de staff.
   */
  invitationDiscountDetail: InvitationDiscountDetail | null;
  /** AURA y boarding pass no existen en la renovación: acá solo `none | partner | invitation`. */
  winningDiscount: WinningDiscount;
  partnerDiscountPercent: number;
  partnerDiscountAmount: number;
  /** Lo que cobra `renewSubscription` con los mismos inputs (`price_paid` de la sub nueva). */
  finalPrice: number;
}

/**
 * Inputs OPCIONALES del preview de renovación: los mismos que cambian el precio de
 * `renewSubscription`. El medio de pago NO cambia el precio de una renovación (la
 * normalización por recargo de tarjeta depende del tipo de precio de la sub y de la regla
 * del tenant, no del medio elegido), por eso no es una opción.
 */
export interface RenewalPreviewOptions {
  /** Inicio custom de la renovación (YYYY-MM-DD); relevante para el proporcional. */
  startDate?: string;
  prorateToMonthEnd?: boolean;
  /** Precio personalizado (>= 0) o, con `prorateToMonthEnd`, el proporcional editado. */
  priceOverrideAmount?: number;
  priceOverrideReason?: string;
  /** No calcular `invitationDiscountDetail` (quien solo necesita el monto ahorra las queries). */
  omitInvitationDetail?: boolean;
}

export interface RenewSubscriptionInput extends DebtManagementOnChargeInput {
  paymentMethod: PaymentMethod;
  /**
   * Fase 161 (PASE-04): id explícito de la suscripción a renovar. Opcional
   * (backward-compat): undefined → selección active-first histórica (`.limit(1)`).
   * Provisto → renueva ESA sub tras validar `subscription.userId === userId`
   * (NotFoundError si no coincide — T-161-04). Resuelve la ambigüedad de un socio
   * con presencial + pase especial activos a la vez (Open Q 2).
   */
  subscriptionId?: number;
  /**
   * Monto efectivamente recibido al renovar (D-12, D-13).
   * Backward-compat: undefined → defaults to renewalPrice en service layer.
   */
  amountReceived?: number;
  /**
   * Precio personalizado para esta renovación. Si se provee (>= 0), reemplaza
   * el precio heredado de la suscripción anterior y requiere
   * `priceOverrideReason`. undefined → se hereda la base del mes completo
   * (`resolveRenewalBase`: normalmente `currentSub.pricePaid`).
   */
  priceOverrideAmount?: number;
  /** Razón del precio personalizado. Requerida si hay `priceOverrideAmount`. */
  priceOverrideReason?: string;
  /**
   * Fecha de inicio personalizada para la renovación (hotfix 2026-07-06, pedido
   * del staff). Formato YYYY-MM-DD. undefined → derivación automática (vencimiento
   * actual si la sub sigue vigente, si no hoy). Cuando se provee, la renovación
   * arranca en esa fecha y el nuevo vencimiento se recalcula como
   * `startDate + plan.durationDays`; el estado (scheduled vs active) se deriva de
   * `startDate` vs hoy. Se valida contra los mismos límites que
   * assignPlan/editSubscriptionStartDate (±90/60 días) y contra el solapamiento
   * con la suscripción vigente.
   */
  startDate?: string;
  /**
   * Phase 140 (Pitfall 1 / CARGA-02): role of whoever initiated the renewal,
   * forwarded into recordAssignmentCharge so the birth validation_status is
   * derived SERVER-SIDE from the role (coach → 'pendiente', everyone else →
   * 'validado'). NEVER read from the raw body — Wave 2 routes set it from
   * `request.user.role`. Omitted on the admin path → 'validado' (unchanged).
   */
  recorderRole?: AdminRole;
  /**
   * Phase 140 (CARGA-02 / D-09): client-generated opaque ticket key for an
   * idempotent coach renewal, forwarded into the charge so a double-tap/retry
   * cannot create two renewal charges (nullable UNIQUE at the DB).
   */
  idempotencyKey?: string;
  /**
   * CR-CAJA (2026-07-24): sede del COBRO elegida en la PoS (default = sede del
   * socio, editable con el select de Sede). Cuando se provee, es el branch_id
   * del ledger/charge de la renovación Y la sede desde la que se resuelve la
   * caja de efectivo. NUNCA del body crudo sin gate — la ruta coach-load lo
   * pasa desde `body.branchId` tras `requireBranchAccess`. Omitido (path admin /
   * cliente viejo sin select) → se deriva de `users.branchId` del socio
   * (comportamiento previo, sin regresión).
   */
  branchId?: number;
  /**
   * Phase 151 (COBRO-04): caja banco pre-validada elegida en la PoS de Cobros. El
   * caller (ruta coach-load) YA corrió assertChosenBankAccount (type='banco' +
   * activa + moneda-match) — el service confía en el id y lo usa como
   * `suggestedCajaId`, salteando resolveCashRegister. NUNCA del body crudo. Solo
   * lo setea la ruta coach-load tras validar; los paths admin/internos lo omiten →
   * caja sugerida por sede (sin regresión).
   *
   * CR-CAJA (2026-07-24): la caja de EFECTIVO ya NO se sugiere desde la sede del
   * profe. Sin este override (cash), la caja se resuelve desde `renewBranchId`
   * (la sede del cobro, default = sede del socio, editable en la PoS).
   */
  cashRegisterIdOverride?: number;
  /**
   * Turnos fijos para el NUEVO período (pedido del staff 2026-07-10: renovar
   * mismo plan sin poder cargar turnos obligaba a renovar sin anclas y
   * cargarlas después a mano). Semántica:
   * - undefined → comportamiento previo: se COPIAN los turnos del período
   *   anterior (subscription_schedules de la sub renovada).
   * - provisto → reemplaza la herencia: la sub nueva nace con exactamente
   *   estos turnos ([] = sin anclas, solo válido en planes flexibles).
   * Mismas reglas de validación que assignPlan (fixed exige el set exacto,
   * flexible presencial 0..classesPerWeek, online nunca).
   */
  scheduleIds?: number[];
  /**
   * Inicio diferido por turno (mismo contrato que assignPlan): cuando el
   * picker detecta un slot lleno esta semana y el admin acepta arrancar ese
   * turno en una fecha futura. Solo tiene efecto si `scheduleIds` viene.
   */
  scheduleStartDates?: Record<string, string>;
  /**
   * Renovación prorrateada hasta fin de mes (alineación a la domiciliación).
   * Opt-in explícito: cuando es true, la renovación vence el último día del mes
   * calendario del inicio (en vez de `startDate + durationDays`) y el precio es
   * el proporcional de los días hasta fin de mes. Excluyente con el descuento de
   * referido; el precio editado por el staff llega por `priceOverrideAmount`
   * (sin exigir razón, igual que el alta prorrateada). El default (undefined /
   * false) mantiene la renovación de mes completo — "no renovaciones de menos de
   * un mes" salvo esta alineación deliberada.
   */
  prorateToMonthEnd?: boolean;
}

// ─── Plan Change / Proration Types ─────────────────────────────────────────

export interface ProrationResult {
  remainingValue: number; // how much credit from old plan (integer pesos)
  remainingRatio: number; // 0-1 ratio of unused portion
  remainingDetail: string; // e.g. "6/15 clases" or "15/30 dias"
}

export interface ChangePlanPreview {
  allowed: boolean;
  reason?: string; // only if not allowed (downgrade block message)
  currentPlan: {
    id: number;
    name: string;
    priceRegular: number;
    pricePaid: number;
    /**
     * Lo que se DEBE todavía de la membresía vigente (saldo > 0, incluye eslabones
     * 'changed' anteriores). El cambio inmediato lo suma a `netAmount` y lo salda;
     * "mantener vencimiento" lo resta de lo "ya pagado" (caso Camila Gallardo).
     */
    outstandingDebt: number;
  };
  targetPlan: { id: number; name: string; priceRegular: number };
  proration: ProrationResult | null; // null if not allowed
  netAmount: number | null; // null if not allowed; new plan priceRegular minus proration credit, minus the winning partner/invitation discount, plus the current plan's outstanding debt (parity with changePlanNow)
  // Fase 194-17 (D-08/D-10c/D-21): descuento por invitación que `changePlanNow`
  // va a cobrar sobre el neto post-prorrateo. `percent` = % nominal, `amount` =
  // monto ya recortado por el tope en dinero del país (ya restado de netAmount),
  // `capped` = el tope recortó. 0/0/false si la invitación no ganó (partner le
  // ganó, o no hay vínculo / el plan destino no admite descuento).
  invitationDiscountPercent: number;
  invitationDiscountAmount: number;
  invitationDiscountCapped: boolean;
  /**
   * Explicación del descuento por invitación para el STAFF (de quién depende, hasta
   * cuándo, por qué no se aplicó). `null` si el pagador no tiene vínculos. Trae
   * nombre y vencimiento de otra persona: solo viaja por endpoints de staff.
   */
  invitationDiscountDetail: InvitationDiscountDetail | null;
  // Cuál de los descuentos compitió y ganó (el árbitro aplica UNO; en el cambio
  // inmediato AURA no participa, así que solo `none | partner | invitation`).
  winningDiscount: WinningDiscount;
  // Fase 179 (D-09/D-10/D-20): % y monto de partner que el cobro real
  // (changePlanNow) va a aplicar, ya restado de netAmount. 0 si no aplica o si
  // la invitación le ganó por monto (D-21).
  partnerDiscountPercent: number;
  partnerDiscountAmount: number;
  expiryDate?: string; // current subscription endDate (always set; used to pre-fill "mantener vencimiento")
}

// ─── Pricing Types ──────────────────────────────────────────────────────────

/** Descuento que ganó en un cobro (el árbitro de `discount-arbiter.ts` aplica UNO, D-08/D-21). */
export type WinningDiscount =
  | "none"
  | "aura"
  | "partner"
  | "invitation"
  | "boarding_pass";

export interface PricingPreview {
  basePrice: number;
  discountType: "none" | "boarding_pass" | "aura" | "override";
  discountAmount: number;
  finalPrice: number;
  auraToSpend: number;
  auraBalance: number;
  boardingPassEligible: boolean;
  availableTiers: AuraDiscountTier[];
  // Fase 194-15 (D-08/D-10c/D-21): descuento por invitación que efectivamente se
  // cobra. `percent` = % nominal, `amount` = monto ya recortado por el tope en
  // dinero del país, `capped` = el tope recortó. 0/0/false si la invitación no
  // ganó (AURA, partner o precio personalizado le ganaron, o no hay vínculo).
  invitationDiscountPercent: number;
  invitationDiscountAmount: number;
  invitationDiscountCapped: boolean;
  /**
   * Explicación del descuento por invitación para el STAFF (de quién depende, hasta
   * cuándo, por qué no se aplicó). `null` si el pagador no tiene vínculos. Trae
   * nombre y vencimiento de otra persona: solo viaja por endpoints de staff.
   */
  invitationDiscountDetail: InvitationDiscountDetail | null;
  // Cuál de los descuentos compitió y ganó en este cobro (el árbitro aplica UNO).
  winningDiscount: WinningDiscount;
  // Partners (fase 179, D-09/D-10/D-20): descuento de partner ya aplicado en
  // finalPrice cuando gana la comparación "gana el mayor" contra AURA (empate
  // a favor del partner). `null` cuando no hay candidato o perdió contra AURA
  // — en ese caso discountType/discountAmount/auraToSpend siguen reflejando
  // el descuento AURA como siempre. Paridad exacta con las 4 charge-paths
  // (test/referrals/preview-parity.test.ts existe justamente por esto).
  partnerDiscountPercent: number | null;
  partnerDiscountAmount: number | null;
}

// ─── Promo Plan Types ────────────────────────────────────────────────────────

export interface PromoListItem {
  id: number;
  name: string;
  promoCode: string;
  planDurationDays: number;
  startDate: string;
  expiryDate: string;
  promoType: PromoType;
  subscriptionPlanId: number;
  isActive: boolean;
  redemptionCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePromoInput {
  name: string;
  promoCode: string;
  planDurationDays: number;
  startDate: string;
  expiryDate: string;
  promoType: PromoType;
  subscriptionPlanId: number;
}

export interface UpdatePromoInput {
  name?: string;
  planDurationDays?: number;
  startDate?: string;
  expiryDate?: string;
  promoType?: PromoType;
  subscriptionPlanId?: number;
}
