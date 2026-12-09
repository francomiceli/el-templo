/**
 * Subscription types for the admin app.
 * Matches the API response shapes from the subscriptions module (Plan 48-01).
 */

import type { TrialBookingChange } from 'src/utils/trial-booking-changes';

// ─── Enum Union Types ────────────────────────────────────────────────────────

export type PlanTier = 'flex' | 'foundation' | 'performance' | 'other';
export type BookingMode = 'fixed' | 'flexible';
export type SubscriptionStatus =
  | 'active'
  | 'paused'
  | 'cancelled'
  | 'expired'
  | 'completed'
  | 'changed'
  | 'scheduled';
export type PriceType = 'regular' | 'zero' | 'credit_card';

// ─── Label & Color Maps ─────────────────────────────────────────────────────

export const PLAN_TIER_LABELS: Record<PlanTier, string> = {
  flex: 'Flex',
  foundation: 'Foundation',
  performance: 'Performance',
  other: 'Otro',
};

export const BOOKING_MODE_LABELS: Record<BookingMode, string> = {
  fixed: 'Fijo',
  flexible: 'Flexible',
};

export const STATUS_LABELS: Record<SubscriptionStatus, string> = {
  active: 'Activo',
  paused: 'Pausado',
  cancelled: 'Cancelado',
  expired: 'Expirado',
  completed: 'Completado',
  changed: 'Cambiado',
  scheduled: 'Programado',
};

export const STATUS_COLORS: Record<SubscriptionStatus, string> = {
  active: 'positive',
  paused: 'warning',
  cancelled: 'negative',
  expired: 'grey',
  completed: 'info',
  changed: 'purple',
  scheduled: 'blue-grey',
};

export const PRICE_TYPE_LABELS: Record<PriceType, string> = {
  regular: 'Regular',
  zero: 'Zero',
  credit_card: 'Tarjeta',
};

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

// ─── Plan Category ──────────────────────────────────────────────────────────

export type PlanCategory =
  | 'presencial'
  | 'online_regular'
  | 'online_goal'
  | 'online_coach'
  | 'especial'
  | 'paquete'; // Fase 177 (D-01, D-12): paquete de clases corto plazo.

export const PLAN_CATEGORY_LABELS: Record<PlanCategory, string> = {
  presencial: 'Presencial',
  online_regular: 'Regular',
  online_goal: 'Por Objetivos',
  online_coach: 'Personalizado',
  especial: 'Especial',
  paquete: 'Paquete de clases',
};

export const PLAN_CATEGORY_COLORS: Record<PlanCategory, string> = {
  presencial: 'teal',
  online_regular: 'blue',
  online_goal: 'amber-8',
  online_coach: 'deep-purple',
  especial: 'pink-8',
  paquete: 'brown-6',
};

/**
 * Sección de la pantalla Planes en la que se lista cada categoría. Espejo del
 * `categoryGroup` de la API (subscriptions/types.ts) con un cuarto grupo:
 * `paquete` es presencial-flexible pero son 36 filas sembradas por migración,
 * así que van en su propia tabla para no tapar los presenciales de verdad.
 *
 * Fix 2026-09-15: hasta acá la página usaba un binario `=== 'presencial'` vs.
 * "todo lo demás", así que `paquete` y `especial` caían en la tabla "Online".
 */
export type PlanSection = 'presencial' | 'paquete' | 'especial' | 'online';

export function planSection(category: PlanCategory): PlanSection {
  if (category === 'presencial') return 'presencial';
  if (category === 'paquete') return 'paquete';
  if (category === 'especial') return 'especial';
  return 'online';
}

/**
 * Fase 194 D-10b/D-23: el flag "admite descuento por invitación" nunca puede estar
 * en true para planes `especial`, `paquete` ni de prueba (is_trial). Espejo del piso
 * duro del servidor (400 si se intenta).
 */
export function planCategoryAllowsInvitationDiscount(
  category: PlanCategory,
  isTrial: boolean
): boolean {
  return !isTrial && category !== 'especial' && category !== 'paquete';
}

/**
 * Fase 194 D-02: el plan "Invitación" (uno por país) es un `paquete` con `is_trial`.
 * Solo se asigna activando una invitación, nunca a mano desde el admin.
 */
export function isInvitationPlan(plan: { planCategory: PlanCategory; isTrial: boolean }): boolean {
  return plan.isTrial && plan.planCategory === 'paquete';
}

/**
 * Total de clases que otorga un plan: espejo de `planClassBudget` del API
 * (subscriptions/types.ts). Con `classesPerWeek` deriva
 * `ceil(durationDays / 7) * classesPerWeek`; sin ellas usa el tope total
 * explícito (pase especial o pack presencial, 2026-12-01). NULL = ilimitado.
 */
export function planTotalClasses(plan: {
  durationDays: number | null;
  classesPerWeek: number | null;
  monthlyClassBudget?: number | null;
}): number | null {
  if (plan.classesPerWeek === null) return plan.monthlyClassBudget ?? null;
  if (plan.durationDays === null) return null;
  return Math.ceil(plan.durationDays / 7) * plan.classesPerWeek;
}

/**
 * Resumen de clases de un plan para listas y selectores: "3 clases/sem",
 * "20 clases en total" (tope sin límite semanal) o "Ilimitado".
 */
export function planClassesLabel(plan: {
  classesPerWeek: number | null;
  monthlyClassBudget: number | null;
}): string {
  if (plan.classesPerWeek) return `${plan.classesPerWeek} clases/sem`;
  if (plan.monthlyClassBudget !== null) return `${plan.monthlyClassBudget} clases en total`;
  return 'Ilimitado';
}

/** Orden y título de las tablas de la pantalla Planes. */
export const PLAN_SECTIONS: ReadonlyArray<{ key: PlanSection; title: string }> = [
  { key: 'presencial', title: 'Presenciales' },
  { key: 'paquete', title: 'Paquetes de clases' },
  { key: 'especial', title: 'Especiales' },
  { key: 'online', title: 'Online' },
];

// Fase 177 (D-01): `paquete` queda OCULTO de este listado a propósito — las 36
// filas nacen por migración (177-01), no se crean a mano desde
// PlanFormDialog, y el picker normal de alta (177-03/04) no debe listarlas
// como una categoría más para elegir. Ver 177-03-PLAN.md must_have "Las 18
// filas paquete NO aparecen en los tabs presencial/online/especial".
export const PLAN_CATEGORY_OPTIONS = [
  { label: 'Presencial', value: 'presencial' },
  { label: 'Online Regular', value: 'online_regular' },
  { label: 'Online Por Objetivos', value: 'online_goal' },
  { label: 'Online Personalizado', value: 'online_coach' },
  { label: 'Especial', value: 'especial' },
];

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
   * `especial` y pack `presencial` (2026-12-01): tope TOTAL de clases del
   * período cuando no hay classesPerWeek. En especial, con classesPerWeek el
   * total deriva (semanas × clases) y este campo se ignora.
   */
  monthlyClassBudget: number | null;
  /** Solo `especial`: pase Socio (exige presencial activo) vs Externo. */
  requiresPresencial: boolean;
  /**
   * Solo `especial`: línea del pase. Solo habilita actividades especiales de la
   * misma línea. `null` = "Actividades con Aura".
   */
  specialLine: string | null;
  multiBranch: boolean;
  isTrial: boolean;
  /** Fase 194 D-10b: el plan genera/recibe descuento por invitación (opt-in, false por defecto). */
  allowsInvitationDiscount: boolean;
  isGroup: boolean;
  planCategory: PlanCategory;
  linkedProgramId: number | null;
  grantsAllPrograms: boolean;
  /**
   * Multi-program access list (PLAN-03, D-08). Ignored when grantsAllPrograms is
   * true; otherwise the plan grants access to exactly these program ids.
   */
  programIds?: number[];
  groupMaxMembers: number | null;
  isActive: boolean;
  isArchived: boolean;
  country: 'AR' | 'ES';
  currency: 'ARS' | 'EUR';
  createdAt: string;
  updatedAt: string;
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
  monthlyClassBudget?: number;
  requiresPresencial?: boolean;
  /** Solo `especial` (el server responde 400 en otra categoría). */
  specialLine?: string | null;
  multiBranch?: boolean;
  isTrial?: boolean;
  allowsInvitationDiscount?: boolean;
  isGroup?: boolean;
  planCategory: PlanCategory;
  linkedProgramId?: number;
  groupMaxMembers?: number;
  country?: 'AR' | 'ES';
  grantsAllPrograms?: boolean;
  /** Multi-program access list (PLAN-03, D-08). */
  programIds?: number[];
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
  monthlyClassBudget?: number | null;
  requiresPresencial?: boolean;
  /** Solo `especial` (el server responde 400 en otra categoría). */
  specialLine?: string | null;
  multiBranch?: boolean;
  isTrial?: boolean;
  allowsInvitationDiscount?: boolean;
  isGroup?: boolean;
  planCategory?: PlanCategory;
  linkedProgramId?: number | null;
  groupMaxMembers?: number | null;
  grantsAllPrograms?: boolean;
  /** Multi-program access list (PLAN-03, D-08). */
  programIds?: number[];
}

import type { DebtPaymentMethod, PaymentMethod } from './transaction';

// ─── Subscription Types ─────────────────────────────────────────────────────

export interface SubscriptionDetail {
  id: number;
  userId: number;
  planId: number;
  planName: string;
  planTier: PlanTier;
  planCategory: PlanCategory;
  /** Solo `especial`: línea del pase (`null` = "Actividades con Aura"). */
  specialLine?: string | null;
  branchId: number;
  branchName: string;
  status: SubscriptionStatus;
  startDate: string;
  endDate: string | null;
  pricePaid: number;
  priceTypeApplied: PriceType;
  auraDiscount: number | null;
  auraDiscountPercent: number | null;
  // Descuento de referido del período actual: pricePaid ya lo tiene restado.
  referralDiscountPercent: number | null;
  referralDiscountAmount: number | null;
  boardingPassUsed: boolean;
  priceOverrideAmount: number | null;
  priceOverrideReason: string | null;
  classesRemaining: number | null;
  classesBudget: number | null;
  previousSubscriptionId: number | null;
  scheduleIds: number[];
  replacementCredits: number;
  pausedAt: string | null;
  pauseEndDate: string | null;
  resumedAt: string | null;
  cancelledAt: string | null;
  notes: string | null;
  currency: 'ARS' | 'EUR';
  createdAt: string;
  updatedAt: string;
  /** Solo en la respuesta de "Asignar plan": SP pendientes resueltas al cargarla. */
  trialBookings?: TrialBookingChange[];
}

export interface SubscriptionHistoryItem extends SubscriptionDetail {}

export interface ChangeFixedSchedulesInput {
  scheduleIds: number[];
  reason?: string;
  /**
   * Optional per-slot deferred start dates from the picker. Set when the
   * admin clicks the "event_upcoming" icon on a slot full this week and
   * accepts the suggested next-available date.
   */
  scheduleStartDates?: Record<string, string>;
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

/**
 * Gestión de la deuda que deja un cobro parcial al renovar, cargar plan o
 * cambiar plan (solo roles de caja; el API responde 403 al resto). Viajan SOLO
 * si el cobro es parcial y tienen valor (ver buildDebtManagementFields).
 * `promisedPaymentDate` es YYYY-MM-DD; `debtPaymentMethod` es con qué va a
 * pagar el saldo (no el método del cobro de hoy).
 */
export interface DebtManagementOnChargeInput {
  promisedPaymentDate?: string;
  debtPaymentMethod?: DebtPaymentMethod;
}

export interface AssignPlanInput extends DebtManagementOnChargeInput {
  planId: number;
  branchId: number;
  startDate: string;
  priceTypeApplied: PriceType;
  paymentMethod: PaymentMethod;
  scheduleIds?: number[];
  /**
   * Optional per-slot deferred start dates. Set by the picker when the
   * admin assigns a slot that is full this week.
   */
  scheduleStartDates?: Record<string, string>;
  priceOverrideAmount?: number;
  priceOverrideReason?: string;
  boardingPass?: boolean;
  notes?: string;
  startMode?: 'now' | 'after_current';
  /**
   * "Mantener vencimiento" (cambio de plan): el nuevo plan hereda este
   * vencimiento (el de la sub actual) en vez de arrancar un período completo.
   * Solo lo respeta el cambio inmediato (startMode='now'). Formato YYYY-MM-DD.
   */
  endDateOverride?: string;
  /**
   * Monto efectivamente recibido al asignar plan (Phase 107 D-12, D-13).
   * Backward-compat: undefined → backend defaults to pricePaid.
   * Validación frontend: 0 <= amountReceived <= chargeBase (botón Confirmar
   * deshabilitado si excede). Backend revalida y devuelve 400 en cap-violation.
   */
  amountReceived?: number;
  /**
   * Phase 146 (COBRO-03/04): id de un cobro suelto pendiente (advance_payment)
   * del socio a imputar al alta. Cuando viene, el backend anula ese anticipo y
   * recrea un plan_charge vinculado a la nueva sub con la misma caja/monto/
   * método, atómico. Si el anticipo excede el precio → 400 (excedente aparte).
   */
  appliedMiscChargeId?: number;
  /**
   * Alta prorrateada hasta fin de mes: la vigencia termina el último día del mes
   * del startDate y el precio es el proporcional de los días restantes (día del
   * alta incluido). El monto editado por el staff viaja en priceOverrideAmount.
   * Solo aplica al alta — excluyente con boardingPass/AURA/precio personalizado.
   */
  prorateToMonthEnd?: boolean;
}

/** Respuesta del preview de alta prorrateada hasta fin de mes. */
export interface AssignProrationPreview {
  basePrice: number;
  suggestedPrice: number;
  endDate: string;
  daysCharged: number;
  daysInMonth: number;
  currency: string;
}

/** Descuento que el servidor aplicó a un cobro (Fase 194 D-21: gana UNO solo). */
export type WinningDiscount = 'none' | 'aura' | 'partner' | 'invitation' | 'boarding_pass';

/**
 * Preview de una renovación (Fase 194-18). Todos los montos los calcula el
 * servidor con el mismo helper que el cobro: el admin NO multiplica porcentajes.
 *  - `base`: base del MES COMPLETO sin descuentos pegados (D-22), sin opciones.
 *    `source` dice de dónde sale: `inherited` (lo que el socio venía pagando),
 *    `previous_period` (el período actual fue prorrateado: último período
 *    completo del mismo plan) o `plan_price` (precio de lista del plan).
 *  - `basePrice`: precio de ESTA renovación antes de partner/invitación (con
 *    override o prorrateo es ese monto; con la regla de tarjeta OFF y sub
 *    heredada en credit_card es el precio regular).
 *  - `finalPrice`: igual al `price_paid` que va a guardar renewSubscription con
 *    los mismos inputs.
 */
export interface RenewalPreview {
  subscriptionId: number;
  /** Inicio del nuevo período (vencimiento actual, hoy o la fecha custom). */
  startDate: string;
  /** Vencimiento de la renovación estándar (inicio + duración del plan). */
  endDate: string;
  /** Variante prorrateada hasta fin de mes, desde el primer día no pago. */
  monthEnd: { endDate: string; daysCharged: number; daysInMonth: number };
  base: number;
  /**
   * `plan_change`: el período actual nació de un cambio de plan y guardó la
   * liquidación del cambio (diferencia o neto del crédito) → precio de lista.
   */
  source: 'inherited' | 'previous_period' | 'plan_price' | 'plan_change';
  basePrice: number;
  /** % NOMINAL si la invitación ganó, si no 0. */
  invitationDiscountPercent: number;
  /** Monto ya recortado por el tope en dinero. */
  invitationDiscountAmount: number;
  invitationDiscountCapped: boolean;
  /**
   * Explicación del descuento por invitación (de quién depende, hasta cuándo, por qué
   * no se aplicó). `null` si quien paga no tiene vínculos. Solo informativo.
   */
  invitationDiscountDetail?: InvitationDiscountDetail | null;
  winningDiscount: 'none' | 'partner' | 'invitation';
  partnerDiscountPercent: number;
  partnerDiscountAmount: number;
  finalPrice: number;
}

/** Inputs opcionales del preview de renovación (mismos que el cobro). */
export interface RenewalPreviewOptions {
  startDate?: string;
  prorateToMonthEnd?: boolean;
  priceOverrideAmount?: number;
  priceOverrideReason?: string;
}

export interface RenewSubscriptionInput extends DebtManagementOnChargeInput {
  paymentMethod: PaymentMethod;
  /**
   * Discriminador de renovación (Plan 161-02, PASE-04): id de la sub a renovar.
   * Cuando viene, el backend renueva exactamente esa sub (validando ownership);
   * sin él, cae a la selección active-first histórica. Necesario para renovar
   * el pase especial de forma inequívoca cuando coexiste con la presencial.
   */
  subscriptionId?: number;
  /** Cobro al renovar (Phase 107). Backward-compat: undefined → renewalPrice. */
  amountReceived?: number;
  /** Precio personalizado para esta renovación. Requiere priceOverrideReason. */
  priceOverrideAmount?: number;
  /** Razón del precio personalizado. Requerida si hay priceOverrideAmount. */
  priceOverrideReason?: string;
  /**
   * Fecha de inicio personalizada (YYYY-MM-DD). undefined → el backend deriva la
   * fecha automáticamente (vencimiento actual si sigue vigente, si no hoy).
   */
  startDate?: string;
  /**
   * Turnos fijos del NUEVO período. undefined → el backend copia los del
   * período anterior; provisto → reemplaza la herencia ([] = sin anclas,
   * solo planes flexibles). Mismas reglas que la asignación.
   */
  scheduleIds?: number[];
  /** Inicio diferido por turno (slot lleno esta semana), como en asignación. */
  scheduleStartDates?: Record<string, string>;
  /**
   * Renovación prorrateada hasta fin de mes (alineación a la domiciliación).
   * true → vence el último día del mes del inicio y el precio es el proporcional
   * (el monto editado viaja por priceOverrideAmount, sin razón). Excluyente con
   * el descuento por invitación. Default (undefined) = renovación de mes completo.
   */
  prorateToMonthEnd?: boolean;
}

// ─── Plan Change / Proration Types ─────────────────────────────────────────

export interface ProrationResult {
  remainingValue: number;
  remainingRatio: number;
  remainingDetail: string;
}

export interface ChangePlanPreview {
  allowed: boolean;
  reason?: string;
  currentPlan: {
    id: number;
    name: string;
    priceRegular: number;
    pricePaid: number;
    // Lo que todavía debe del plan actual. El cambio inmediato lo suma al cobro;
    // "mantener vencimiento" lo resta de lo "ya pagado" (caso Camila Gallardo).
    outstandingDebt: number;
  };
  targetPlan: { id: number; name: string; priceRegular: number };
  proration: ProrationResult | null;
  // Neto post-prorrateo Y post-descuento ganador, MÁS la deuda del plan actual
  // (paridad con el cobro real).
  netAmount: number | null;
  // Fase 194-17 (D-08/D-10c/D-21): descuento por invitación que cobra changePlanNow
  // (% nominal; monto ya recortado por el tope) y cuál de los descuentos ganó.
  invitationDiscountPercent: number;
  invitationDiscountAmount: number;
  invitationDiscountCapped: boolean;
  /**
   * Explicación del descuento por invitación (de quién depende, hasta cuándo, por qué
   * no se aplicó). `null` si quien paga no tiene vínculos. Solo informativo.
   */
  invitationDiscountDetail?: InvitationDiscountDetail | null;
  winningDiscount: WinningDiscount;
  // Fase 179 (D-09/D-10/D-20, plan 179-14): % y monto de descuento de
  // partner que el cobro real (changePlanNow) va a aplicar, ya restado de
  // netAmount. 0 si no aplica — mismo criterio que referralDiscount*.
  partnerDiscountPercent: number;
  partnerDiscountAmount: number;
  expiryDate?: string;
}

// ─── Descuento por invitación: explicación para el staff ────────────────────

/** Un vínculo considerado en el descuento por invitación de quien paga. */
export interface InvitationDiscountLink {
  /** Contraparte del vínculo (la otra persona). */
  userId: number;
  name: string;
  /** `invitador` = la contraparte invitó a quien paga; `invitado` = quien paga la invitó. */
  side: 'invitador' | 'invitado';
  /** % que aporta este vínculo si cuenta hoy; 0 si no está activo. */
  percent: number;
  /** Fin de la membresía de la contraparte (YYYY-MM-DD), o null si no tiene. */
  coveredUntil: string | null;
  /** La contraparte tiene membresía vigente hoy: el vínculo cuenta. */
  active: boolean;
  /** Días hasta `coveredUntil` (0 = vence hoy); null si no está activa. */
  daysLeft: number | null;
  /** Vence pronto (umbral definido en el servidor). */
  expiresSoon: boolean;
}

export type InvitationDiscountReason =
  | 'counterparty_not_covered'
  | 'plan_not_eligible'
  | 'prorated'
  | 'price_override'
  | 'other_discount_won';

export interface InvitationDiscountDetail {
  /** El descuento por invitación es el que se cobra. */
  applied: boolean;
  /** `null` si se aplicó; si no, el motivo. */
  reason: InvitationDiscountReason | null;
  links: InvitationDiscountLink[];
}

// ─── Pricing Types ──────────────────────────────────────────────────────────

export interface PricingPreview {
  basePrice: number;
  discountType: 'none' | 'boarding_pass' | 'aura' | 'override';
  discountAmount: number;
  // finalPrice ya viene con el descuento ganador restado (incluye la
  // simulación del vínculo que el primer cobro materializa).
  finalPrice: number;
  auraToSpend: number;
  auraBalance: number;
  boardingPassEligible: boolean;
  availableTiers: AuraDiscountTier[];
  // Fase 194-15 (D-08/D-10c/D-21): el servidor aplica UN solo descuento (AURA,
  // partner o invitación: gana el de mayor monto). % nominal y monto ya recortado
  // por el tope en dinero; `winningDiscount` dice cuál ganó. Los de los que no
  // ganaron vienen en 0 / null.
  invitationDiscountPercent: number;
  invitationDiscountAmount: number;
  invitationDiscountCapped: boolean;
  /**
   * Explicación del descuento por invitación (de quién depende, hasta cuándo, por qué
   * no se aplicó). `null` si quien paga no tiene vínculos. Solo informativo.
   */
  invitationDiscountDetail?: InvitationDiscountDetail | null;
  winningDiscount: WinningDiscount;
  partnerDiscountPercent: number | null;
  partnerDiscountAmount: number | null;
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
  scheduleIds: number[];
  scheduleSlots: ScheduleSlotInfo[];
  bookingMode: BookingMode;
  /**
   * Multi-branch flag of the active sub's plan. When true, fixed-anchor
   * pickers offer a sede selector so admins can split anchors across
   * branches in the same country.
   */
  multiBranch: boolean;
  bonusUsage: {
    applicable: boolean;
    used?: number;
    limit?: number;
    periodStart?: string;
    periodEnd?: string;
  };
}

// ─── Promo Plan Types ────────────────────────────────────────────────────────

export type PromoType = 'auto' | 'admin_assignable';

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
