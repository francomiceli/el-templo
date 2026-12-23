/**
 * Subscription Service
 *
 * Business logic for subscription plans CRUD, subscription lifecycle
 * management (assign, pause, resume, cancel, auto-expire), and
 * pricing engine with AURA discount integration.
 */

import { MySql2Database } from "drizzle-orm/mysql2";
import {
  eq,
  and,
  or,
  ne,
  gt,
  desc,
  asc,
  sql,
  inArray,
  isNotNull,
  isNull,
  type SQL,
} from "drizzle-orm";
import type { FastifyBaseLogger } from "fastify";
import * as schema from "../../db/schema";
import {
  ConflictError,
  NotFoundError,
  BadRequestError,
} from "../shared/errors";
import { isDuplicateKeyError } from "../shared/sql-errors";
import type {
  PlanListItem,
  PlanDetail,
  CreatePlanInput,
  UpdatePlanInput,
  SubscriptionDetail,
  ScheduledRenewalShift,
  AssignPlanInput,
  RenewSubscriptionInput,
  DebtManagementOnChargeInput,
  RenewalBaseSource,
  RenewalPreview,
  RenewalPreviewOptions,
  PricingPreview,
  BulkMigrateInput,
  BulkMigrateResult,
  ClassUsageInfo,
  PlanTier,
  PlanCategory,
  BookingMode,
  PriceType,
  SubscriptionStatus,
  ProrationResult,
  ChangePlanPreview,
  PromoListItem,
  CreatePromoInput,
  UpdatePromoInput,
  AuraDiscountTier,
  TrialBookingChange,
} from "./types";
import {
  categoryGroup,
  PRESENCIAL_GROUP_CATEGORIES,
  excludedFromReferrals,
  isInvitationPlan,
  planAllowsInvitationDiscount,
  planCategoryAcceptsClassCap,
  planClassBudget,
  isClassPackPlan,
} from "./types";
import { resolvePendingTrialBookings } from "./trial-bookings-on-assign";
import {
  normalizeSpecialLine,
  sameSpecialLine,
  specialLineCondition,
  specialLineLabel,
} from "../scheduling/special-line";
import {
  resolvePlanPrice,
  readModuleColumns,
  type ResolvedPlanPrice,
} from "./pricing";
import {
  prepareChargeDiscounts,
  resolveInvitationDiscountDetail,
  settleChargeDiscounts,
  settlementColumns,
  type ChargeSettlement,
} from "./discount-arbiter";
import { resolveRenewalBase, type RenewalBaseSub } from "./renewal-base";
import {
  computeMonthEndProration,
  computeProratedPrice,
  computeRenewalEndDate,
  daysBetween,
  renewalProrationStart,
} from "./month-end";
import type { TransactionService } from "../finance";
import type { TxHandle } from "../finance/balance-service";
import { upsertDebtManagement } from "../finance/debt-management-upsert";
import type { PaymentMethod } from "../finance/types";
import type { GoalPlanType } from "../goal-plans/types";
import { populateBookings, cancelBookingsInRange } from "./booking-population";
import { auditLog } from "../shared/audit-log";
import type { AdminRole } from "../shared/permissions";
import {
  tenantValues,
  tenantWhere,
  type TenantContext,
} from "../shared/tenant";
import { todayInTz, DEFAULT_TENANT_TIMEZONE } from "../shared/date-utils";
import { assertBranchDelGimnasio } from "../shared/branch-consistency";
import { membershipInEffectSql } from "../shared/membership";
import { notWellhubAttendanceSql } from "../shared/wellhub-sources";
import { EnrollmentService } from "../programs/enrollment-service";
import { SettingsService } from "../settings/service";
import { PRICING_SETTINGS_KEYS } from "../settings/keys";
import { ReferralService } from "../referrals/service";
import type { InvitationDiscountDetail } from "../referrals/types";
import {
  attributeInvitationPurchase,
  invitationConvertedAtGateSql,
  invitationLeadGateSql,
} from "../referrals/invitation-conversion";
import { recordWellhubConversion } from "../wellhub/conversion";
import { PartnerReferralService } from "../referral-partners/service";
import { trimInvitationAccessEnd } from "./invitation-access";
import {
  materializeSettlementLink,
  qualifyLegacyLinkOnCharge,
  settleChargeSideEffects,
  type ChargeEffectsDeps,
} from "./charge-side-effects";
import {
  assertInvitationPlanDeactivationAllowed,
  assertInvitationPlanUpdateAllowed,
  assertNoOtherInvitationPlan,
} from "./invitation-plan-guard";

// ─── Charge flow taxonomy (Phase 107) ─────────────────────────────────────────

/**
 * Discriminator for the 4 flows that record an inflow `plan_charge` transaction:
 * assignPlan, changePlanNow (proration), changePlanAfterCurrent (scheduled), renew.
 *
 * Drives the human-readable `notes` written to financial_transactions, visible
 * in CajaPage (Barcelona / Chapadmalal) under the "Concepto" column.
 */
type ChargeFlow = "assign" | "change-now" | "change-after-current" | "renew";

/**
 * Operative Spanish labels — assembled into the transaction `notes` template
 * `Cobro al ${flowLabel} plan ${planName}`. Operations reads these daily.
 *
 * - assign                   → "Cobro al asignar plan X"
 * - change-now               → "Cobro al cambiar a plan X" (proration / inmediato)
 * - change-after-current     → "Cobro al cambio programado a plan X" (post-período actual)
 * - renew                    → "Cobro al renovar plan X"
 */
const flowLabelMap: Record<ChargeFlow, string> = {
  assign: "asignar",
  "change-now": "cambiar a",
  "change-after-current": "cambio programado a",
  renew: "renovar",
};

// Mensaje del 409 al chocar con UNIQUE ux_subscription_plans_name_country.
// Aclara el caso archivado porque el plan homónimo puede no verse en la lista.
const DUPLICATE_PLAN_NAME_MESSAGE =
  "Ya existe un plan con ese nombre en este país. " +
  "Puede tratarse de un plan archivado: renombralo o desarchivalo, " +
  "o elegí otro nombre.";

// Lazy import type to avoid circular dependency at module load time
type BookingServiceType =
  import("../scheduling/booking-service").BookingService;

/**
 * Bounds for any admin-supplied subscription startDate (assign or edit).
 * Past bound covers retroactive loads ("the member started last week and we
 * forgot to register it"); future bound covers pre-sold memberships that
 * begin in the coming weeks. Tighter than "no bound" — typo guardrail.
 */
export const START_DATE_PAST_LIMIT_DAYS = 90;
// 90 hacia adelante (era 60): "arranco en diciembre" dicho en septiembre tiene
// que entrar sin cancelar y recargar (pedido de Lean, 2026-09-17). Los tests
// que prueban el tope importan esta constante en vez de hardcodear el número.
export const START_DATE_FUTURE_LIMIT_DAYS = 90;

function todayDateString(): string {
  return new Date().toISOString().split("T")[0];
}

/** Suma `days` (puede ser negativo) a un "YYYY-MM-DD" en UTC. */
function addDaysToDateString(yyyymmdd: string, days: number): string {
  const d = new Date(`${yyyymmdd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "YYYY-MM-DD" → "DD/MM/YYYY" para notas legibles en la ficha. */
function formatDateAr(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  return `${d}/${m}/${y}`;
}

/**
 * Razón de relleno del preview de renovación con precio personalizado: el cobro real
 * exige la razón (400), el preview la tolera para poder mostrar el monto mientras el
 * staff todavía la está escribiendo. No se persiste ni se muestra.
 */
const RENEWAL_PREVIEW_OVERRIDE_REASON = "preview";

/**
 * Tope de saltos hacia atrás por la cadena de cambios de plan al cancelar
 * (findChangedPredecessorIds). Más de 2-3 cambios seguidos es rarísimo, el tope
 * solo acota una cadena corrupta.
 */
const MAX_CHANGED_PREDECESSOR_HOPS = 10;
// deploy: fix de test de la cadena de cambios de plan (2026-11-10)

/**
 * Throws BadRequestError if startDate is outside the allowed window
 * relative to today. Used by assignPlan and editSubscriptionStartDate.
 */
function assertStartDateWithinLimits(startDate: string): void {
  const today = todayDateString();
  const delta = daysBetween(today, startDate);
  if (delta < -START_DATE_PAST_LIMIT_DAYS) {
    throw new BadRequestError(
      `La fecha de inicio no puede ser más de ${START_DATE_PAST_LIMIT_DAYS} días en el pasado`,
    );
  }
  if (delta > START_DATE_FUTURE_LIMIT_DAYS) {
    throw new BadRequestError(
      `La fecha de inicio no puede ser más de ${START_DATE_FUTURE_LIMIT_DAYS} días en el futuro`,
    );
  }
}

/**
 * Filter options for listPlans. Accepts optional country scope and a
 * branchId that is resolved to a country server-side (branchId wins over
 * an explicit country if both are provided).
 */
export interface ListPlansFilters {
  isActive?: boolean;
  includeArchived?: boolean;
  country?: "AR" | "ES";
  branchId?: number;
}

/**
 * D-05 (fase 199): estado de plan del socio. Ver `getMemberPlanStatus`.
 */
export interface MemberPlanStatus {
  hasActivePlan: boolean;
  hasScheduledPlan: boolean;
  scheduledStartDate: string | null;
  hadPlan: boolean;
  lastPlan: {
    planName: string;
    endDate: string | null;
    status: "expired" | "completed" | "cancelled" | "changed";
  } | null;
  /**
   * El staff cargó una membresía que el socio todavía no vio (pelotita de la
   * tab Planes al arrancar la app). Mismo criterio que `isNew` de
   * `getMemberPlanSummary`: notificada y sin visto, de cualquier fila no
   * cancelada.
   */
  hasUnseenPlanUpdate: boolean;
}

/**
 * Una membresía vigente o programada en el resumen de Planes de la app. SIN
 * montos: nunca se expone `pricePaid` ni nada de plata al socio.
 */
export interface PlanSummaryItem {
  id: number;
  planId: number;
  planName: string;
  planCategory: string;
  status: "active" | "paused" | "scheduled";
  startDate: string;
  endDate: string | null;
  pauseEndDate: string | null;
  classesPerWeek: number | null;
  classesRemaining: number | null;
  classesBudget: number | null;
  /** Cargada por el staff y todavía no vista por el socio. */
  isNew: boolean;
}

/** Plan anterior del historial del socio. SIN precio ni montos. */
export interface PlanHistoryItem {
  id: number;
  planName: string;
  startDate: string;
  endDate: string | null;
}

/**
 * Resumen de Planes del socio: plan actual -> (hueco) -> próxima, y anteriores.
 * Ver `getMemberPlanSummary`.
 */
export interface MemberPlanSummary {
  current: PlanSummaryItem | null;
  next: PlanSummaryItem | null;
  history: PlanHistoryItem[];
  hasUnseen: boolean;
}

/**
 * Filter options for listPromoPlans.
 */
export interface ListPromoPlansFilters {
  country?: "AR" | "ES";
}

// Fase 194 (ME-02): las derivaciones de cobertura viven en `./coverage` (hoja sin
// dependencias del servicio). Se importan para uso interno y se re-exportan para
// los llamadores históricos (notification-cron, notifications/rules, tests).
import { deriveCoveredUntil, deriveReminderCoveredUntil } from "./coverage";
export {
  deriveCoveredUntil,
  deriveCoveredUntilBatch,
  deriveMembershipCoveredUntil,
  deriveMembershipCoveredUntilBatch,
  deriveReminderCoveredUntil,
  deriveReminderCoveredUntilBatch,
  EXPIRY_REMINDER_MIN_DURATION_DAYS,
} from "./coverage";

/**
 * Condición SQL (sobre `subscription_plans`, requiere el JOIN) "el plan es del
 * MISMO grupo que `plan`": un socio puede tener en paralelo una sub por grupo
 * (presencial + online + especial), así que todo chequeo o cascada sobre "la
 * otra sub" (solapamiento del alta, programada existente al renovar o al
 * programar un cambio, cancelación en cascada) tiene que mirar solo su grupo.
 *  - presencial: incluye 'paquete' (fase 177 D-02, presencial↔paquete choca).
 *  - especial: solo la MISMA línea del pase (2026-09-29: yoga no choca con
 *    Aura; NULL, la línea Aura, choca con NULL).
 *  - online: todo lo que no es presencial, paquete ni especial.
 * Caso que lo generalizó (2026-10-30, Alan Maldonado): una Aura programada
 * bloqueaba el cambio de su presencial a la anual, y "cambiar ahora" o cancelar
 * la presencial le habría cancelado la Aura ya paga.
 */
function samePlanGroupCondition(plan: {
  planCategory: PlanCategory;
  specialLine: string | null;
}): SQL {
  const group = categoryGroup(plan.planCategory);
  if (group === "presencial") {
    return inArray(schema.subscriptionPlans.planCategory, [
      ...PRESENCIAL_GROUP_CATEGORIES,
    ]);
  }
  if (group === "especial") {
    return and(
      eq(schema.subscriptionPlans.planCategory, "especial"),
      specialLineCondition(
        schema.subscriptionPlans.specialLine,
        plan.specialLine,
      ),
    ) as SQL;
  }
  return and(
    ne(schema.subscriptionPlans.planCategory, "presencial"),
    ne(schema.subscriptionPlans.planCategory, "especial"),
    ne(schema.subscriptionPlans.planCategory, "paquete"),
  ) as SQL;
}

export class SubscriptionService {
  private bookingService?: BookingServiceType;

  constructor(
    private db: MySql2Database<typeof schema>,
    private log: FastifyBaseLogger,
    private transactionService?: TransactionService,
    private enrollmentService?: EnrollmentService,
  ) {}

  /**
   * Set the BookingService reference (avoids circular constructor dependency).
   */
  setBookingService(bookingService: BookingServiceType): void {
    this.bookingService = bookingService;
  }

  /**
   * Phase 112-02: every program_enrollments mutation now flows through
   * EnrollmentService. The DI param stays optional during the rollout (Plan
   * 03 wires the remaining 11 instantiation sites in this same plan, Task 3),
   * but every call MUST go through this guard so a missing wiring surfaces
   * as a loud runtime error rather than a silent no-op (T-112-02-02).
   */
  private requireEnrollmentService(): EnrollmentService {
    if (!this.enrollmentService) {
      throw new Error(
        "EnrollmentService not injected — DI site missing (phase 112-02)",
      );
    }
    return this.enrollmentService;
  }

  // ─── Plans CRUD ──────────────────────────────────────────────────────────

  /**
   * Domain invariant for subscription plans. A plan in any online category
   * (online_regular | online_goal | online_coach) MUST grant access to either
   * a single program (linkedProgramId) OR the bundle of every active program
   * (grantsAllPrograms). Presencial plans have no such requirement — their
   * value is the in-person facility itself.
   *
   * Called by both createPlan and updatePlan against the post-mutation state
   * so the rule cannot be bypassed by partial updates.
   */
  private assertPlanInvariants(plan: {
    planCategory: PlanCategory;
    linkedProgramId: number | null;
    grantsAllPrograms: boolean;
    hasProgramList: boolean;
    classesPerWeek: number | null;
    bookingMode: BookingMode;
    monthlyClassBudget: number | null;
    requiresPresencial: boolean;
    specialLine: string | null;
  }): void {
    // Fix 2026-09-22: el pase `especial` NO es online — no otorga programa, su
    // cupo lo gobierna el budget del pase. Antes `isOnlinePlan` lo colapsaba con
    // online y el admin no podía crear un especial sin vincular un programa.
    if (
      categoryGroup(plan.planCategory) === "online" &&
      !plan.linkedProgramId &&
      !plan.grantsAllPrograms &&
      !plan.hasProgramList
    ) {
      throw new BadRequestError(
        "Planes online deben vincular un programa (linkedProgramId) o dar acceso a todos los programas (grantsAllPrograms)",
      );
    }
    if (
      plan.planCategory !== "especial" &&
      (plan.requiresPresencial || plan.specialLine !== null)
    ) {
      throw new BadRequestError(
        "Solo los planes especiales aceptan 'solo socios' (requiresPresencial) o línea de pase (specialLine)",
      );
    }
    if (
      plan.monthlyClassBudget !== null &&
      !planCategoryAcceptsClassCap(plan.planCategory)
    ) {
      throw new BadRequestError(
        "Solo los planes especiales y presenciales aceptan tope total de clases (monthlyClassBudget)",
      );
    }
    // Pack de clases presencial (2026-12-01, "20 clases en 3 meses"): el tope
    // total REEMPLAZA al límite semanal. Con clases/semana cargadas el budget
    // derivaría de ellas y el tope quedaría ignorado en silencio (assignPlan y
    // renew priorizan classesPerWeek), así que se exige elegir uno. Y es
    // flexible: un fijo necesita exactamente classesPerWeek horarios.
    if (
      plan.planCategory === "presencial" &&
      plan.monthlyClassBudget !== null
    ) {
      if (plan.classesPerWeek !== null) {
        throw new BadRequestError(
          "Un plan presencial con tope total de clases no lleva clases por semana: el tope reemplaza al límite semanal",
        );
      }
      if (plan.bookingMode !== "flexible") {
        throw new BadRequestError(
          "Un plan presencial con tope total de clases tiene que ser de reserva flexible",
        );
      }
    }
  }

  /**
   * Fase 194 (D-10b, T-194-13): piso duro del flag `allows_invitation_discount`.
   * El servidor rechaza (400) marcarlo en un plan `especial`, `paquete` o
   * `is_trial` aunque el front lo mande. Se evalúa sobre el estado FINAL del
   * plan (post-merge en update).
   */
  private assertInvitationDiscountFlag(plan: {
    allowsInvitationDiscount: boolean;
    planCategory: PlanCategory;
    isTrial: boolean;
  }): void {
    if (plan.allowsInvitationDiscount && !planAllowsInvitationDiscount(plan)) {
      throw new BadRequestError(
        "Este tipo de plan no admite descuento por invitación",
      );
    }
  }

  /**
   * Read the explicit program list for a plan (D-06). Empty when the plan uses
   * grantsAllPrograms or grants no online program.
   *
   * Fase 174-02: `ctx: TenantContext | null` — compartido por la cadena de
   * pricing (ctx real, todos sus call sites lo tienen) y por
   * `activateScheduledSub`. Fase 174-06 (D-07): `ctx` es real ahí en el camino
   * member-facing; el único `null` que le sigue llegando es el barrido cron
   * `autoExpireDueSubscriptions` (excepción `tenant-safe` formalizada).
   * `null` preserva el comportamiento previo (sin filtro) vía Pattern D.
   */
  private async getPlanProgramIds(
    ctx: TenantContext | null,
    planId: number,
    tx?: TxHandle,
  ): Promise<number[]> {
    const runner = tx ?? this.db;
    const rows = await runner
      .select({ programId: schema.planPrograms.programId })
      .from(schema.planPrograms)
      .where(
        ctx
          ? and(
              tenantWhere(schema.planPrograms, ctx),
              eq(schema.planPrograms.subscriptionPlanId, planId),
            )
          : and(
              isNotNull(schema.planPrograms.tenantId),
              eq(schema.planPrograms.subscriptionPlanId, planId),
            ),
      );
    return rows.map((r) => r.programId);
  }

  /**
   * Validate that every id in the list is an existing, active, OTORGABLE
   * program (T-156-04 — do NOT trust the payload). Rejects invalid/inactive
   * ids with 400 before any write. No-op for an empty list.
   *
   * WR-02 (156): valida contra el MISMO universo que otorga enrollFromPlan —
   * programas activos con `goalPlanType IS NOT NULL`. enrollFromPlan filtra
   * silenciosamente los programas con goalPlanType NULL (Foundation, por diseño
   * anti-piratería 104 R7); si no espejáramos ese filtro acá, una lista compuesta
   * solo por Foundation pasaría el invariante de plan online (hasProgramList=true)
   * pero el socio quedaría inscripto en CERO programas. Rechazamos explícito.
   */
  // Fase 174 (D-02): `ctx` primero — llamado SOLO desde createPlan/updatePlan
  // (ya con ctx real); `getPlanProgramIds`/`mapPlanRow` NO se tocan acá porque
  // los comparten con la cadena de pricing y `getPlanById` (FRONTERA 174-02).
  private async assertProgramsExist(
    ctx: TenantContext,
    tx: TxHandle,
    programIds: number[],
  ): Promise<void> {
    if (programIds.length === 0) return;
    const uniqueIds = [...new Set(programIds)];
    // Existencia + activo sobre TODOS los ids (sin filtrar por otorgabilidad).
    const existing = await tx
      .select({
        id: schema.programs.id,
        goalPlanType: schema.programs.goalPlanType,
      })
      .from(schema.programs)
      .where(
        and(
          tenantWhere(schema.programs, ctx),
          inArray(schema.programs.id, uniqueIds),
          eq(schema.programs.isActive, true),
        ),
      );
    const existingIds = new Set(existing.map((r) => r.id));
    const missing = uniqueIds.filter((id) => !existingIds.has(id));
    if (missing.length > 0) {
      throw new BadRequestError(
        `Programa(s) inexistente(s) o inactivo(s): ${missing.join(", ")}`,
      );
    }
    // Anti-piratería 104 R7 / WR-02: el enrollment dropea silenciosamente los
    // Foundation (goalPlanType NULL). Una lista compuesta SOLO por Foundation dejaría
    // al socio con CERO programas pese a hasProgramList=true → la rechazamos. Una lista
    // MIXTA (>=1 otorgable + Foundation) es válida: el Foundation se dropea al enrolar
    // (PLAN-03), el resto se otorga.
    if (existing.every((r) => r.goalPlanType == null)) {
      throw new BadRequestError(
        "La lista no otorga ningún programa (solo Foundation/no otorgable)",
      );
    }
  }

  /**
   * Reconcile a plan's program list (D-06): delete every existing row for the
   * plan and insert the (deduped) new set. Must run inside the same
   * transaction as the plan write so the list and the plan stay atomic.
   */
  // Fase 174 (D-02): `ctx` primero — mismo alcance que assertProgramsExist
  // (llamado solo desde createPlan/updatePlan).
  private async persistPlanPrograms(
    ctx: TenantContext,
    tx: TxHandle,
    planId: number,
    programIds: number[],
  ): Promise<void> {
    await tx
      .delete(schema.planPrograms)
      .where(
        and(
          tenantWhere(schema.planPrograms, ctx),
          eq(schema.planPrograms.subscriptionPlanId, planId),
        ),
      );
    const uniqueIds = [...new Set(programIds)];
    if (uniqueIds.length > 0) {
      await tx.insert(schema.planPrograms).values(
        uniqueIds.map((programId) =>
          tenantValues(ctx, {
            subscriptionPlanId: planId,
            programId,
          }),
        ),
      );
    }
  }

  /**
   * Phase 107 (D-08, D-09, D-10, D-13, D-14, D-16): centraliza el registro
   * del cobro al asignar / cambiar / renovar plan.
   *
   * Validación cap (lanzada antes de cualquier write):
   *   - amountReceived < 0 → BadRequestError
   *   - amountReceived > chargeBase → BadRequestError ("no puede exceder…")
   *
   * Default backward-compat: si params.amountReceived es undefined, se usa
   * chargeBase (D-13 — clientes pre-Phase-107 siguen funcionando idénticos).
   *
   * Cuando el cobro efectivo es > 0 invoca transactionService.create con el
   * outer `tx` (D-10 atomicidad — si applyDelta tira, la subscription
   * rollbackea junto con el financial_transaction y el balance row).
   *
   * Cuando amountReceived === 0 y chargeBase === 0 (boarding pass / plan
   * gratuito), no se crea transaction ni balance row — no hay deuda.
   *
   * Cuando amountReceived === 0 y chargeBase > 0 (asignación con deuda
   * total), se siembra directamente la row de `balances` con amount =
   * chargeBase. Sin esto, la sub queda invisible al Reporte Deudas hasta
   * el primer cobro real (gap del modelo pre-fix).
   *
   * Cuando el cobro es parcial (0 < amountReceived < chargeBase), emite log
   * estructurado info con los campos del D-16 — observabilidad operativa
   * sin queries adhoc a balances.
   *
   * El `notes` de la financial_transaction se genera con `flowLabelMap[flow]`
   * para que ops vea en CajaPage textos como "Cobro al asignar plan
   * Performance Mensual", "Cobro al cambiar a plan X", "Cobro al cambio
   * programado a plan X", "Cobro al renovar plan Y".
   *
   * INVARIANTE: el método NO abre db.transaction propia. Recibe `tx` del
   * caller; el caller debe estar dentro de un
   * `this.db.transaction(async (tx) => { ... })` para que la atomicidad
   * subscription + transaction + balance funcione como CHARGE-03 exige.
   */
  // ── Referidos (fase 157) ──────────────────────────────────────────────
  // El "hook de la plata": las 4 charge-paths (assignPlan, changePlanNow,
  // changePlanAfterCurrent, renewSubscription) + getPricingPreview comparten
  // estos helpers para (1) cualificar el vínculo del referido en su 1er pago
  // ANTES de computar el descuento (D-20/D-21) y (2) reducir pricePaid según
  // los vínculos qualified con contraparte activa (DESC-02/03), materializando
  // en las columnas NUEVAS referralDiscount* (D-23). Todo server-computed, sin
  // input del cliente (DESC-05). El descuento compone sobre auraSpend (Pitfall 4).

  // ── Partners (fase 179) ────────────────────────────────────────────────
  // Helper GEMELO del bloque de Referidos de arriba, deliberadamente
  // separado: el CONTEXT de la fase prohíbe reusar o modificar
  // qualifyReferralOnCharge/recordReferralCreditOnCharge. Este bloque cuelga la cualificación del
  // vínculo `partner_referrals` y el alta de la comisión (D-11) del mismo
  // punto "membresía confirmada" que usan los referidos, pero con sus
  // propias reglas (D-17): dispara con `pricePaid>0` de CUALQUIER categoría
  // de plan (sin `excludedFromReferrals`) y sin excluir el alta prorrateada
  // (`prorateToMonthEnd`) — un alta prorrateada sigue siendo una venta real.
  //
  // Reconciliación tren v6.0: los charge-paths reciben `ctx` (fase 172), así
  // que el tenant sale SIEMPRE de ahí — se eliminaron las derivaciones por
  // sede-del-cobro/PK-de-la-sub que la fase traía de su base pre-tenancy.

  /** Dependencias de los efectos laterales del cobro (`charge-side-effects.ts`). */
  private chargeEffectsDeps(): ChargeEffectsDeps {
    return { db: this.db, log: this.log };
  }

  /**
   * Candidato de descuento de partner (D-09/D-10/D-17) — envoltorio de
   * `computePartnerDiscountCandidate` (lectura pura,
   * `referral-partners/service.ts`) que aplica las exclusiones propias del
   * DESCUENTO (a diferencia de la comisión de `qualifyPartnerOnCharge`, que
   * NO las lleva — D-17): `excludedFromReferrals(planCategory)` ('especial'
   * + 'paquete') y `prorateToMonthEnd` (el proporcional de fin de mes ya ES
   * el precio final, sin descuento encima — mismo criterio que el bloque de
   * referidos). `null` en cualquiera de los dos casos, sin llegar a
   * consultar la tabla.
   */
  private async resolvePartnerDiscountCandidate(
    ctx: TenantContext,
    userId: number,
    planCategory: PlanCategory,
    prorateToMonthEnd: boolean | undefined,
  ): Promise<{ linkId: number; percent: number } | null> {
    if (excludedFromReferrals(planCategory) || prorateToMonthEnd === true) {
      return null;
    }
    return new PartnerReferralService(
      this.db,
      this.log,
    ).computePartnerDiscountCandidate(ctx, userId);
  }

  /**
   * Fase 194-15 (D-08/D-20/D-21/D-26a): ÚNICA llamada del ALTA (cobro y preview)
   * al árbitro de descuentos, en el orden obligatorio de `discount-arbiter.ts`:
   * candidatos (partner + invitación) -> filter de pricing (AURA compara por
   * MONTO) -> un solo ganador. La lógica vive en el árbitro; acá solo se cablea.
   * `mode: "charge"` es el cobro real (el filter gasta AURA y marca el boarding
   * pass); `mode: "preview"` es solo lectura. Mismo helper = paridad por
   * construcción. Que el vínculo de invitación efectivamente se cree es cosa del
   * llamador (`settlement.linkToMaterialize`, dentro de la tx del cobro).
   */
  private async computeChargeDiscounts(params: {
    mode: "charge" | "preview";
    /** Call site del filter en modo "charge" (default "assign"); en "preview" siempre "preview". */
    chargeCallSite?: "assign" | "change-after-current" | "change-now" | "renew";
    /**
     * `false` = la charge-path NO admite descuento AURA (`changePlanNow`, T-176-24):
     * el filter igual corre (boarding pass) pero ignora `auraSpend`. Default `true`.
     */
    auraSupported?: boolean;
    /**
     * Crédito del plan vigente que se resta del precio ANTES de los descuentos
     * (`changePlanNow`): el neto post-prorrateo es la BASE de partner/invitación y de su
     * tope. Se ignora con `override` (D-20: el precio personalizado es el final y no se
     * netea, comportamiento previo a la 194).
     */
    prorationCredit?: number;
    /**
     * Precio base del cobro cuando NO es la lista del plan (renovación, 194-18): la base
     * heredada (D-22) o la normalizada por la regla de recargo. Reemplaza al precio de
     * lista tanto para el árbitro como para el filter de pricing. Solo para charge-paths
     * sin boarding pass (el boarding pass resuelve su propio precio Zero).
     */
    basePrice?: number;
    ctx: TenantContext;
    userId: number;
    plan: PlanDetail;
    priceTypeRequested: PriceType;
    moduleInput: Record<string, unknown>;
    override?: { amount: number; reason?: string };
    prorate?: { computed: number };
    prorateToMonthEnd?: boolean;
    /**
     * Solo `mode: "preview"`: explicar el descuento por invitación al staff
     * (`invitationDetail`). El cobro real nunca lo calcula (cero queries extra).
     */
    explainInvitation?: boolean;
  }): Promise<{
    resolved: ResolvedPlanPrice;
    partnerCandidate: { linkId: number; percent: number } | null;
    settlement: ChargeSettlement;
    /** Precio tras el filter y el crédito, ANTES de partner/invitación (`settlement.finalPrice` es el cobrado). */
    priceAfterFilter: number;
    /** Explicación del descuento por invitación; `null` fuera de preview o sin vínculos. */
    invitationDetail: InvitationDiscountDetail | null;
  }> {
    const { mode, ctx, userId, plan } = params;
    const charge = mode === "charge";
    const credit =
      params.override === undefined ? (params.prorationCredit ?? 0) : 0;
    // Partner: solo en la rama de cálculo normal (sin override ni prorrateo, D-17).
    const partnerCandidate =
      params.override === undefined
        ? await this.resolvePartnerDiscountCandidate(
            ctx,
            userId,
            plan.planCategory,
            params.prorateToMonthEnd,
          )
        : null;
    const arbiterDeps = {
      db: this.db,
      log: this.log,
      referralService: new ReferralService(this.db, this.log),
    };
    const arbiterInput = {
      userId,
      plan,
      basePrice: Math.max(
        0,
        (params.basePrice ??
          this.getBasePrice(
            plan,
            await this.resolvePriceType(params.priceTypeRequested),
          )) - credit,
      ),
      isPriceOverride: params.override !== undefined,
      prorateToMonthEnd: params.prorateToMonthEnd,
    };
    const prepared = await prepareChargeDiscounts(
      arbiterDeps,
      ctx,
      arbiterInput,
      partnerCandidate,
    );
    const resolved = await resolvePlanPrice({
      hook: { tenantId: ctx.tenantId, db: this.db, log: this.log },
      userId,
      planId: plan.id,
      planCategory: plan.planCategory,
      callSite: charge ? (params.chargeCallSite ?? "assign") : "preview",
      commit: charge,
      // El preview NO tiene rama de precio de boarding pass (solo reporta
      // `boardingPassEligible`, Pitfall 5).
      supports: {
        exclusiveBenefits: charge,
        discounts: params.auraSupported ?? true,
      },
      priceTypeRequested: params.priceTypeRequested,
      resolvePriceType: (t) => this.resolvePriceType(t),
      basePriceFor: (t) => params.basePrice ?? this.getBasePrice(plan, t),
      moduleInput: params.moduleInput,
      competingDiscountAmount: prepared.competingDiscountAmount,
      override: params.override,
      prorate: params.prorate,
    });
    const priceAfterFilter = Math.max(0, resolved.price - credit);
    const settlement = settleChargeDiscounts({
      priceAfterFilter,
      auraApplied: readModuleColumns(resolved).auraDiscountPercent !== null,
      exclusive: resolved.exclusive,
      prepared,
    });
    // Solo preview y solo si el llamador lo pidió: el cobro real no hace queries extra.
    const invitationDetail =
      !charge && params.explainInvitation === true
        ? await resolveInvitationDiscountDetail(
            arbiterDeps,
            ctx,
            arbiterInput,
            settlement,
          )
        : null;
    return {
      resolved,
      // Con boarding pass el partner no participa (tampoco consume su beneficio).
      partnerCandidate: resolved.exclusive ? null : partnerCandidate,
      settlement,
      priceAfterFilter,
      invitationDetail,
    };
  }

  /**
   * Gestión de la deuda que deja un cobro parcial (promesa de pago / modo de
   * pago del saldo) al renovar, cargar plan o cambiar plan. Se llama DESPUÉS de
   * `recordAssignmentCharge` y en la MISMA tx: si algo falla no queda ni la sub
   * ni la gestión. El permiso (solo roles de caja) ya lo cortó la ruta.
   * Si la operación NO dejó saldo pendiente (cobro total o precio 0) no hay
   * deuda que gestionar: los campos se ignoran en silencio y NO se crea fila en
   * `debt_management`.
   */
  private async applyDebtManagementOnCharge(
    ctx: TenantContext,
    tx: TxHandle,
    args: {
      userId: number;
      subscriptionId: number;
      input: DebtManagementOnChargeInput;
      adminId: number;
    },
  ): Promise<void> {
    const { promisedPaymentDate, debtPaymentMethod } = args.input;
    if (promisedPaymentDate == null && debtPaymentMethod == null) return;
    const [pendingBalance] = await tx
      .select({ id: schema.balances.id })
      .from(schema.balances)
      .where(
        and(
          tenantWhere(schema.balances, ctx),
          eq(schema.balances.memberId, args.userId),
          eq(schema.balances.targetKind, "subscription"),
          eq(schema.balances.targetId, args.subscriptionId),
          gt(schema.balances.amount, 0),
        ),
      )
      .limit(1);
    if (!pendingBalance) return;
    await upsertDebtManagement(
      ctx,
      tx,
      pendingBalance.id,
      {
        promisedPaymentDate: promisedPaymentDate ?? undefined,
        paymentMethod: debtPaymentMethod ?? undefined,
      },
      args.adminId,
    );
  }

  /**
   * Fase 172 (ADO-01 / D-04): el `ctx` va PRIMERO, ANTES del `tx`.
   *
   * No es estilo: es la regla 169-06 puesta a trabajar. Cualquier call site
   * viejo que no lo pase queda con los argumentos CORRIDOS (`tx` en la posición
   * de `ctx`) y NO COMPILA. Si el parámetro fuera opcional o fuera último, un
   * caller olvidado seguiría compilando y escribiría el cargo sin gimnasio.
   *
   * El gimnasio sale SIEMPRE del servidor: `assertTenant(request.scope, …)` en
   * las rutas de admin, el `ctx` de `forEachActiveTenant` en los crons, o la
   * fila de `branches` ya leída en el autorregistro público. Jamás del payload.
   */
  private async recordAssignmentCharge(
    ctx: TenantContext,
    tx: TxHandle,
    params: {
      userId: number;
      subscriptionId: number;
      planId: number;
      planName: string;
      planCurrency: "ARS" | "EUR";
      chargeBase: number;
      amountReceived: number | undefined;
      paymentMethod: PaymentMethod;
      branchId: number;
      effectiveDate: string;
      adminId: number;
      flow: ChargeFlow;
      /**
       * Phase 137 (VAL-02 / T-137-14): role of whoever initiated the charge,
       * used to derive the birth validation_status SERVER-SIDE. OPTIONAL and
       * defaults to the admin path (→ 'validado'): the 4 internal callers of
       * recordAssignmentCharge do NOT pass it, so an admin-initiated assignment
       * NEVER births a PENDIENTE and those callers stay correct without edits.
       * Only a coach-initiated charge (recorderRole==='coach') births
       * 'pendiente' (phase 140 opens that path through the API).
       */
      recorderRole?: AdminRole;
      /**
       * Phase 140 (CARGA-02 / D-09): client-generated opaque idempotency ticket
       * key, forwarded into transactionService.create so a coach renewal
       * double-tap/retry is rejected by the nullable UNIQUE index. OPTIONAL and
       * undefined for the 4 internal admin callers (NULL persisted → no dedup).
       */
      idempotencyKey?: string;
      /**
       * Phase 146 (CAJA-01): override de la caja SUGERIDA, pre-resuelta desde la
       * sede del PROFE que carga (recordedBy). Se forwardea como override a
       * transactionService.create. OPTIONAL: `undefined` mantiene la resolución
       * por `branchId` (sede del socio) — los 4 callers internos admin NO lo
       * pasan → sin regresión. NUNCA proviene del body del request (D-03). El
       * plan 03 reutiliza este mismo param para imputar el anticipo.
       */
      cashRegisterId?: number | null;
      /**
       * Phase 148 (ALTA-06): id del alumno que ESTA carga creó vía
       * createMinimalMember (PoS profe). Se forwardea a transactionService.create
       * para grabarlo en el MISMO insert del charge (misma tx), de modo que el
       * cascade de void (148-03) sepa qué alumno desactivar. OPTIONAL: `undefined`
       * (los 4 callers internos admin) → NULL persistido, sin regresión.
       */
      createdMemberId?: number | null;
    },
  ): Promise<void> {
    if (!this.transactionService) return;

    // VAL-02 / T-137-14: derive birth status from the recorder's role. undefined
    // (the 4 internal admin callers) → 'validado'. Only coach → 'pendiente'.
    const validationStatus: "pendiente" | "validado" =
      params.recorderRole === "coach" ? "pendiente" : "validado";

    const amountReceived = params.amountReceived ?? params.chargeBase;

    if (amountReceived < 0) {
      throw new BadRequestError("El monto recibido no puede ser negativo");
    }
    if (amountReceived > params.chargeBase) {
      // Caso Paoloni (2026-12-09): el profe quiso subir el precio escribiendo el
      // total en "monto recibido". El mensaje dice qué pasó y qué hacer, sin
      // nombres de campos internos.
      const fmt = (n: number) => n.toLocaleString("es-AR");
      throw new BadRequestError(
        `El monto recibido ($${fmt(amountReceived)}) no puede exceder el precio a cobrar ($${fmt(params.chargeBase)}). Si el precio es otro, cambiá el precio, no el monto recibido.`,
      );
    }

    if (amountReceived > 0) {
      const flowLabel = flowLabelMap[params.flow];
      await this.transactionService.create(
        ctx,
        {
          memberId: params.userId,
          kind: "plan_charge" as const,
          direction: "inflow" as const,
          amount: amountReceived,
          currency: params.planCurrency,
          paymentMethod: params.paymentMethod,
          transactionDate: params.effectiveDate,
          effectiveDate: params.effectiveDate,
          branchId: params.branchId,
          notes: `Cobro al ${flowLabel} plan ${params.planName}`,
          // VAL-02: server-side role→status. Defaults to 'validado' for the 4
          // internal admin callers (recorderRole undefined).
          validationStatus,
          // Phase 140 (D-09): forward the idempotency ticket key (undefined for
          // the admin callers → NULL persisted, no dedup).
          idempotencyKey: params.idempotencyKey,
          // Phase 146 (CAJA-01): override de la caja sugerida desde la sede del
          // profe. `undefined` → create resuelve por branchId (sede del socio),
          // comportamiento previo para los 4 callers admin (sin regresión).
          cashRegisterId: params.cashRegisterId,
          // Phase 148 (ALTA-06): grabar el alumno-nuevo en el MISMO insert del
          // charge (misma tx) para el cascade de void. undefined → NULL.
          createdMemberId: params.createdMemberId,
          links: [
            {
              targetKind: "subscription" as const,
              targetId: params.subscriptionId,
              allocatedAmount: amountReceived,
            },
          ],
        },
        params.adminId,
        tx,
      );
    } else if (params.chargeBase > 0) {
      // amountReceived === 0 con chargeBase > 0: siembra el balance row
      // explícitamente para que la sub aparezca en Reporte Deudas. Sin
      // este insert, la lazy-seed de BalanceService no dispara hasta el
      // primer cobro y la deuda queda invisible.
      //
      // Fase 172 (T-172-07-02): el saldo nace con el gimnasio del SERVIDOR. El
      // `tenantId` va DESPUÉS del literal, así que pisa cualquier valor que un
      // día llegara spreadeado desde un payload — hoy no hay ninguno, y esta es
      // la forma de que siga siendo cierto sin depender de que alguien mire.
      await tx.insert(schema.balances).values(
        tenantValues(ctx, {
          memberId: params.userId,
          targetKind: "subscription",
          targetId: params.subscriptionId,
          currency: params.planCurrency,
          amount: params.chargeBase,
        }),
      );
    }

    if (amountReceived < params.chargeBase) {
      this.log.info(
        {
          userId: params.userId,
          subscriptionId: params.subscriptionId,
          planId: params.planId,
          pricePaid: params.chargeBase,
          amountReceived,
          pendingBalance: params.chargeBase - amountReceived,
          paymentMethod: params.paymentMethod,
          branchId: params.branchId,
          recordedBy: params.adminId,
          flow: params.flow,
        },
        "Plan asignado con cobro parcial",
      );
    }
  }

  /**
   * List subscription plans, optionally filtered by isActive, archival, and
   * country scope. When `branchId` is provided the service resolves the
   * branch's country server-side and uses that as the country filter
   * (branchId takes precedence over an explicitly supplied country).
   * By default excludes archived plans unless includeArchived is true.
   *
   * This method accepts an options object; legacy positional callers (e.g. the
   * member plan catalog in member-routes.ts) still pass booleans — the
   * overload below preserves that call shape.
   */
  // Fase 174 (D-01/D-02, ADO-03): `ctx` PRIMERO — listPlans/getPlanById son la
  // única lectura crudo-a-strict de `subscription_plans` cuyo llamador (admin
  // routes + member catalog) YA resuelve `ctx` en ambos puntos de entrada.
  async listPlans(
    ctx: TenantContext,
    isActiveOrFilters?: boolean | ListPlansFilters,
    includeArchived?: boolean,
  ): Promise<PlanListItem[]> {
    // Normalize to options object
    const filters: ListPlansFilters =
      typeof isActiveOrFilters === "object" && isActiveOrFilters !== null
        ? isActiveOrFilters
        : {
            isActive: isActiveOrFilters,
            includeArchived,
          };

    // Resolve effective country: branchId (if provided) wins over explicit country.
    let effectiveCountry: "AR" | "ES" | undefined = filters.country;
    if (filters.branchId !== undefined) {
      const [branch] = await this.db
        .select({ country: schema.branches.country })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ctx),
            eq(schema.branches.id, filters.branchId),
          ),
        );
      if (branch?.country === "AR" || branch?.country === "ES") {
        effectiveCountry = branch.country;
      }
    }

    const conditions = [tenantWhere(schema.subscriptionPlans, ctx)];
    if (filters.isActive !== undefined) {
      conditions.push(eq(schema.subscriptionPlans.isActive, filters.isActive));
    }
    if (!filters.includeArchived) {
      conditions.push(eq(schema.subscriptionPlans.isArchived, false));
    }
    if (effectiveCountry !== undefined) {
      conditions.push(eq(schema.subscriptionPlans.country, effectiveCountry));
    }

    const rows = await this.db
      .select()
      .from(schema.subscriptionPlans)
      // Fase 174.1-05b: `tenantWhere` INLINE, redundante con el de `conditions`
      // arriba (D-02 del PATTERNS) — ESTE statement es el que el lint mira.
      .where(and(tenantWhere(schema.subscriptionPlans, ctx), ...conditions))
      .orderBy(schema.subscriptionPlans.name);

    return Promise.all(rows.map((r) => this.mapPlanRow(ctx, r)));
  }

  /**
   * Get a single plan by ID. Returns null if not found.
   *
   * Fase 174-02: `ctx: TenantContext | null` — la cadena de pricing y el resto
   * de sus ~20 call sites resuelven ctx real. Fase 174-06 (D-07): el `null`
   * que le llegaba SIEMPRE vía `activateScheduledSub` cuando lo disparaba
   * `autoExpireSubscriptions` ahora es real en el camino member-facing; el
   * único `null` que sigue llegando es el barrido cron genuinamente
   * cross-tenant `autoExpireDueSubscriptions` (excepción formalizada). Pattern
   * D en el `where`.
   */
  async getPlanById(
    ctx: TenantContext | null,
    planId: number,
  ): Promise<PlanDetail | null> {
    const [row] = await this.db
      .select()
      .from(schema.subscriptionPlans)
      .where(
        ctx
          ? and(
              tenantWhere(schema.subscriptionPlans, ctx),
              eq(schema.subscriptionPlans.id, planId),
            )
          : and(
              isNotNull(schema.subscriptionPlans.tenantId),
              eq(schema.subscriptionPlans.id, planId),
            ),
      );

    if (!row) return null;
    return this.mapPlanRow(ctx, row);
  }

  /**
   * Fase 194 (D-02/D-14, T-194-14): plan "Invitación" del país del invitado.
   * Se resuelve SIEMPRE server-side por gimnasio + país (nunca un planId del
   * body): `is_trial` + `paquete` + activo + no archivado. Falla cerrado: con 0
   * planes o con más de 1 activo en el país es un problema de configuración, no
   * del invitado, y se corta con error en vez de elegir uno al azar.
   */
  async findInvitationPlan(
    ctx: TenantContext,
    country: string,
  ): Promise<PlanDetail> {
    const rows = await this.db
      .select()
      .from(schema.subscriptionPlans)
      .where(
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.isTrial, true),
          eq(schema.subscriptionPlans.planCategory, "paquete"),
          eq(schema.subscriptionPlans.country, country),
          eq(schema.subscriptionPlans.isActive, true),
          eq(schema.subscriptionPlans.isArchived, false),
        ),
      )
      .limit(2);
    if (rows.length !== 1) {
      this.log.error(
        { tenantId: ctx.tenantId, country, found: rows.length },
        rows.length === 0
          ? "invitaciones: no existe un plan 'Invitación' (is_trial + paquete) activo para el país — problema de configuración"
          : "invitaciones: hay más de un plan 'Invitación' activo para el país — problema de configuración, se falla cerrado",
      );
      throw new BadRequestError(
        `No hay un plan de Invitación configurado para ${country}`,
      );
    }
    return this.mapPlanRow(ctx, rows[0]);
  }

  /**
   * Create a new subscription plan.
   */
  // Fase 174 (D-01/D-02, ADO-03): `ctx` primero — createPlan/updatePlan
  // tienen un único call site (`routes.ts`, ya con `assertTenant`).
  async createPlan(
    ctx: TenantContext,
    input: CreatePlanInput,
  ): Promise<PlanDetail> {
    const planCategory = input.planCategory ?? "presencial";
    // Hotfix 2026-11-23: el pase especial NO otorga programas. Si llegara un
    // programa vinculado (el admin precargaba Foundation al abrir el form en
    // presencial y no lo limpiaba al pasar a especial), asignar el pase le
    // reiniciaba al socio su inscripción a ese programa desde la semana 1. Se
    // descarta lo que venga, igual que al sacar un plan de especial se limpian
    // sus campos exclusivos.
    const isEspecial = planCategory === "especial";
    const linkedProgramId = isEspecial ? null : (input.linkedProgramId ?? null);
    const grantsAllPrograms = isEspecial
      ? false
      : (input.grantsAllPrograms ?? false);
    const programIds = isEspecial ? [] : (input.programIds ?? []);
    const monthlyClassBudget = input.monthlyClassBudget ?? null;
    const requiresPresencial = input.requiresPresencial ?? false;
    const specialLine = normalizeSpecialLine(input.specialLine);

    this.assertPlanInvariants({
      planCategory,
      linkedProgramId,
      grantsAllPrograms,
      hasProgramList: programIds.length > 0,
      classesPerWeek: input.classesPerWeek ?? null,
      bookingMode: input.bookingMode,
      monthlyClassBudget,
      requiresPresencial,
      specialLine,
    });

    // Fase 194 (D-10b): opt-in, default false. Piso duro server-side (T-194-13).
    const allowsInvitationDiscount = input.allowsInvitationDiscount ?? false;
    this.assertInvitationDiscountFlag({
      allowsInvitationDiscount,
      planCategory,
      isTrial: input.isTrial ?? false,
    });

    const country = input.country ?? "AR";
    const currency = country === "ES" ? "EUR" : "ARS";

    // HI-02: un país no puede tener dos planes Invitación (409).
    await assertNoOtherInvitationPlan(this.db, ctx, {
      isTrial: input.isTrial ?? false,
      planCategory,
      country,
    });

    // Plan row + program list must be atomic: validate the list against
    // existing programs (T-156-04) and persist both inside one transaction.
    // Duplicate plan name (UNIQUE name+country, incluye archivados) → 409 claro
    // en vez del 500 crudo (merge v5.4: preserva multi-programa + hotfix eb2b18de).
    const planId = await this.db.transaction(async (tx) => {
      await this.assertProgramsExist(ctx, tx, programIds);

      let result;
      try {
        result = await tx.insert(schema.subscriptionPlans).values(
          tenantValues(ctx, {
            name: input.name,
            description: input.description ?? null,
            planTier: input.planTier,
            bookingMode: input.bookingMode,
            priceRegular: input.priceRegular,
            priceZero: input.priceZero,
            priceCreditCard: input.priceCreditCard ?? null,
            durationDays: input.durationDays,
            classesPerWeek: input.classesPerWeek ?? null,
            monthlyClassBudget,
            requiresPresencial,
            specialLine,
            multiBranch: input.multiBranch ?? false,
            isTrial: input.isTrial ?? false,
            allowsInvitationDiscount,
            isGroup: input.isGroup ?? false,
            planCategory,
            linkedProgramId,
            groupMaxMembers: input.groupMaxMembers ?? null,
            grantsAllPrograms,
            country,
            currency,
          }),
        );
      } catch (err: unknown) {
        // UNIQUE ux_subscription_plans_name_country (name, country). El nombre
        // puede estar tomado por un plan ARCHIVADO (invisible en la lista), así
        // que el mensaje lo aclara para evitar el 500 crudo + reintentos.
        if (isDuplicateKeyError(err).isDuplicate) {
          throw new ConflictError(DUPLICATE_PLAN_NAME_MESSAGE);
        }
        throw err;
      }

      const newId = Number(result[0].insertId);
      await this.persistPlanPrograms(ctx, tx, newId, programIds);
      return newId;
    });

    const plan = await this.getPlanById(ctx, planId);
    if (!plan) throw new Error("Failed to retrieve newly created plan");
    return plan;
  }

  /**
   * Update an existing subscription plan.
   */
  async updatePlan(
    ctx: TenantContext,
    planId: number,
    input: UpdatePlanInput,
  ): Promise<PlanDetail | null> {
    const existing = await this.getPlanById(ctx, planId);
    if (!existing) return null;

    // HI-02: el plan Invitación es del sistema (identidad, alcance y precio fijos).
    assertInvitationPlanUpdateAllowed(existing, input);

    const updateData: Partial<typeof schema.subscriptionPlans.$inferInsert> =
      {};

    if (input.name !== undefined) updateData.name = input.name;
    if (input.description !== undefined)
      updateData.description = input.description;
    if (input.planTier !== undefined) updateData.planTier = input.planTier;
    if (input.bookingMode !== undefined)
      updateData.bookingMode = input.bookingMode;
    if (input.priceRegular !== undefined)
      updateData.priceRegular = input.priceRegular;
    if (input.priceZero !== undefined) updateData.priceZero = input.priceZero;
    if (input.priceCreditCard !== undefined)
      updateData.priceCreditCard = input.priceCreditCard;
    if (input.durationDays !== undefined)
      updateData.durationDays = input.durationDays;
    if (input.classesPerWeek !== undefined)
      updateData.classesPerWeek = input.classesPerWeek;
    if (input.monthlyClassBudget !== undefined)
      updateData.monthlyClassBudget = input.monthlyClassBudget;
    if (input.requiresPresencial !== undefined)
      updateData.requiresPresencial = input.requiresPresencial;
    if (input.specialLine !== undefined)
      updateData.specialLine = normalizeSpecialLine(input.specialLine);
    if (input.multiBranch !== undefined)
      updateData.multiBranch = input.multiBranch;
    if (input.isTrial !== undefined) updateData.isTrial = input.isTrial;
    if (input.allowsInvitationDiscount !== undefined)
      updateData.allowsInvitationDiscount = input.allowsInvitationDiscount;
    if (input.isGroup !== undefined) updateData.isGroup = input.isGroup;
    if (input.planCategory !== undefined)
      updateData.planCategory = input.planCategory;
    if (input.linkedProgramId !== undefined)
      updateData.linkedProgramId = input.linkedProgramId;
    if (input.groupMaxMembers !== undefined)
      updateData.groupMaxMembers = input.groupMaxMembers;
    if (input.grantsAllPrograms !== undefined)
      updateData.grantsAllPrograms = input.grantsAllPrograms;

    const effectiveCategory =
      input.planCategory !== undefined
        ? input.planCategory
        : existing.planCategory;

    // Hotfix 2026-11-23: un plan que queda especial pierde todo programa
    // (vinculado, "todos" y lista), venga lo que venga en el input. Ver
    // createPlan: asignar un pase con programa reiniciaba la inscripción.
    const isEspecialFinal = effectiveCategory === "especial";
    if (isEspecialFinal) {
      updateData.linkedProgramId = null;
      updateData.grantsAllPrograms = false;
    }
    const programIdsToPersist = isEspecialFinal ? [] : input.programIds;

    // Effective program list for the invariant: the incoming list when
    // provided, otherwise the plan's current persisted list (D-06).
    const effectiveProgramIds =
      programIdsToPersist !== undefined
        ? programIdsToPersist
        : await this.getPlanProgramIds(ctx, planId);

    // Al sacar un plan de `especial` los campos exclusivos del pase se limpian
    // solos (no tiene sentido pedirle al admin que los mande en null).
    if (
      effectiveCategory !== "especial" &&
      existing.planCategory === "especial"
    ) {
      if (input.monthlyClassBudget === undefined)
        updateData.monthlyClassBudget = null;
      if (input.requiresPresencial === undefined)
        updateData.requiresPresencial = false;
      if (input.specialLine === undefined) updateData.specialLine = null;
    }
    // Pack presencial (2026-12-01): un plan con tope que pasa a una categoría
    // que no lo admite (online, paquete) lo pierde solo, igual que especial.
    if (
      !planCategoryAcceptsClassCap(effectiveCategory) &&
      existing.monthlyClassBudget !== null &&
      input.monthlyClassBudget === undefined
    ) {
      updateData.monthlyClassBudget = null;
    }

    // Fase 194 (D-10b, T-194-13): flag sobre el estado FINAL post-merge. Si el
    // update lo manda en true y el plan final es especial/paquete/is_trial → 400.
    // Si NO lo manda y el cambio de categoría o de is_trial deja al plan en una
    // categoría excluida con el flag ya en true, se baja a false en el mismo
    // update (el flag viejo deja de tener sentido, no es un error del admin).
    const effectiveIsTrial =
      input.isTrial !== undefined ? input.isTrial : existing.isTrial;
    // HI-02: si el estado final pasa a ser Invitación, no puede duplicar el del país.
    if (!isInvitationPlan(existing)) {
      await assertNoOtherInvitationPlan(
        this.db,
        ctx,
        {
          isTrial: effectiveIsTrial,
          planCategory: effectiveCategory,
          country: existing.country,
        },
        planId,
      );
    }
    if (input.allowsInvitationDiscount === undefined) {
      if (
        existing.allowsInvitationDiscount &&
        !planAllowsInvitationDiscount({
          allowsInvitationDiscount: true,
          planCategory: effectiveCategory,
          isTrial: effectiveIsTrial,
        })
      ) {
        updateData.allowsInvitationDiscount = false;
      }
    } else {
      this.assertInvitationDiscountFlag({
        allowsInvitationDiscount: input.allowsInvitationDiscount,
        planCategory: effectiveCategory,
        isTrial: effectiveIsTrial,
      });
    }

    this.assertPlanInvariants({
      planCategory: effectiveCategory,
      linkedProgramId:
        updateData.linkedProgramId !== undefined
          ? updateData.linkedProgramId
          : existing.linkedProgramId,
      grantsAllPrograms:
        updateData.grantsAllPrograms !== undefined
          ? updateData.grantsAllPrograms
          : existing.grantsAllPrograms,
      hasProgramList: effectiveProgramIds.length > 0,
      classesPerWeek:
        updateData.classesPerWeek !== undefined
          ? updateData.classesPerWeek
          : existing.classesPerWeek,
      bookingMode:
        updateData.bookingMode !== undefined
          ? updateData.bookingMode
          : existing.bookingMode,
      monthlyClassBudget:
        updateData.monthlyClassBudget !== undefined
          ? updateData.monthlyClassBudget
          : existing.monthlyClassBudget,
      requiresPresencial:
        updateData.requiresPresencial !== undefined
          ? updateData.requiresPresencial
          : existing.requiresPresencial,
      specialLine:
        updateData.specialLine !== undefined
          ? (updateData.specialLine ?? null)
          : (existing.specialLine ?? null),
    });

    // updatePlan ONLY touches subscription_plans and (optionally) plan_programs
    // — never subscriptions or financial_transactions (PLAN-04 guarantee). The
    // list replacement + plan patch run atomically. Renombrar a un nombre tomado
    // (activo o archivado) → 409 claro (merge v5.4: multi-programa + hotfix eb2b18de).
    await this.db.transaction(async (tx) => {
      if (programIdsToPersist !== undefined) {
        await this.assertProgramsExist(ctx, tx, programIdsToPersist);
      }

      if (Object.keys(updateData).length > 0) {
        try {
          await tx
            .update(schema.subscriptionPlans)
            .set(updateData)
            .where(
              and(
                tenantWhere(schema.subscriptionPlans, ctx),
                eq(schema.subscriptionPlans.id, planId),
              ),
            );
        } catch (err: unknown) {
          if (isDuplicateKeyError(err).isDuplicate) {
            throw new ConflictError(DUPLICATE_PLAN_NAME_MESSAGE);
          }
          throw err;
        }
      }

      if (programIdsToPersist !== undefined) {
        await this.persistPlanPrograms(ctx, tx, planId, programIdsToPersist);
      }
    });

    return this.getPlanById(ctx, planId);
  }

  /**
   * Deactivate a subscription plan (soft delete).
   */
  async deactivatePlan(
    ctx: TenantContext,
    planId: number,
  ): Promise<PlanDetail | null> {
    const existing = await this.getPlanById(ctx, planId);
    if (!existing) return null;

    // HI-02: sin plan Invitación activo se caen las activaciones del país.
    assertInvitationPlanDeactivationAllowed(existing);

    await this.db
      .update(schema.subscriptionPlans)
      .set({ isActive: false })
      .where(
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, planId),
        ),
      );

    return this.getPlanById(ctx, planId);
  }

  // ─── Subscription Queries ────────────────────────────────────────────────

  /**
   * Phase 144-01 — thin delegation to the standalone {@link deriveCoveredUntil}.
   * Lets callers holding the service (booking-service, subscriptions/routes)
   * reuse the one covered-until derivation the cron imports directly. No
   * duplicated query body.
   *
   * Fase 174.1-05b: `ctx` OPCIONAL al final — su caller dentro de este plan
   * (`booking-service.ts::reserve`) ya lo trae; `subscriptions/member-routes.ts`
   * queda con el fallback Pattern D hasta su propia migración (fuera de
   * `files_modified`, fase 175).
   */
  async getCoveredUntil(
    userId: number,
    ctx?: TenantContext,
  ): Promise<string | null> {
    return deriveCoveredUntil(this.db, userId, ctx);
  }

  /**
   * Covered-until para RECORDATORIOS de vencimiento: `null` cuando la
   * cobertura la define un plan corto (ver {@link deriveReminderCoveredUntil}).
   */
  async getReminderCoveredUntil(
    userId: number,
    ctx: TenantContext,
  ): Promise<string | null> {
    return deriveReminderCoveredUntil(this.db, userId, ctx);
  }

  /**
   * Get the current active/paused subscription for a member.
   * Auto-expires subscriptions where endDate < today.
   * Returns null if no active/paused subscription.
   *
   * Fase 173 (D-13): `ctx` PRIMERO y `tenantWhere(subscriptions, ctx)` inline
   * en el `where`. Este método alimenta
   * `/api/admin/finance/coach-load/autocompletar/:userId` (el `userId` llega
   * por la URL): sin el filtro, un socio de OTRO gimnasio resolvía su sub y el
   * autocompletado de la PoS mostraba plan/importe/moneda ajenos
   * (T-173-14-01). Trampa (a): este método YA tenía la firma sin `ctx` en la
   * 172 y nadie lo tocó — tener el nombre en el inventario del piloto no lo
   * migraba. Fase 174-06 (D-07): `autoExpireSubscriptions` (llamado abajo) ya
   * recibe `ctx` real por el camino member-facing — deuda saldada, ver su
   * propio docblock.
   */
  async getMemberSubscription(
    ctx: TenantContext,
    userId: number,
  ): Promise<SubscriptionDetail | null> {
    // First, auto-expire any active subscriptions past their end date
    await this.autoExpireSubscriptions(ctx, userId);

    const rows = await this.db
      .select({
        id: schema.subscriptions.id,
        userId: schema.subscriptions.userId,
        planId: schema.subscriptions.planId,
        planName: schema.subscriptionPlans.name,
        planTier: schema.subscriptionPlans.planTier,
        planCategory: schema.subscriptionPlans.planCategory,
        specialLine: schema.subscriptionPlans.specialLine,
        branchId: schema.subscriptions.branchId,
        branchName: schema.branches.name,
        status: schema.subscriptions.status,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
        pricePaid: schema.subscriptions.pricePaid,
        priceTypeApplied: schema.subscriptions.priceTypeApplied,
        auraDiscount: schema.subscriptions.auraDiscount,
        auraDiscountPercent: schema.subscriptions.auraDiscountPercent,
        referralDiscountPercent: schema.subscriptions.referralDiscountPercent,
        referralDiscountAmount: schema.subscriptions.referralDiscountAmount,
        boardingPassUsed: schema.subscriptions.boardingPassUsed,
        priceOverrideAmount: schema.subscriptions.priceOverrideAmount,
        priceOverrideReason: schema.subscriptions.priceOverrideReason,
        pausedAt: schema.subscriptions.pausedAt,
        pauseEndDate: schema.subscriptions.pauseEndDate,
        resumedAt: schema.subscriptions.resumedAt,
        cancelledAt: schema.subscriptions.cancelledAt,
        classesRemaining: schema.subscriptions.classesRemaining,
        classesBudget: schema.subscriptions.classesBudget,
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
        replacementCredits: schema.subscriptions.replacementCredits,
        notes: schema.subscriptions.notes,
        currency: schema.subscriptions.currency,
        createdAt: schema.subscriptions.createdAt,
        updatedAt: schema.subscriptions.updatedAt,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
          or(
            eq(schema.subscriptions.status, "active"),
            eq(schema.subscriptions.status, "paused"),
            eq(schema.subscriptions.status, "scheduled"),
          ),
        ),
      )
      // El pase especial (planCategory 'especial') es ADITIVO: nunca
      // representa al socio como "su" suscripción si existe una membresía
      // principal (presencial/online), ni siquiera scheduled — si el singular
      // devolviera el pase, el app trataría al socio como externo-solo-pase y
      // le filtraría la grilla a especiales (caso Lorena Giglio: pase con
      // startDate anterior a la renovación presencial ganaba el desempate).
      // Luego: prefer subs covering today (startDate <= today) over future
      // ones, and within those prefer active/paused over scheduled. Renewal/
      // early-change-plan flows can produce an active sub + a scheduled
      // successor; this ordering keeps the active one as "current".
      .orderBy(
        sql`CASE WHEN ${schema.subscriptionPlans.planCategory} = 'especial' THEN 1 ELSE 0 END`,
        sql`CASE WHEN ${schema.subscriptions.startDate} <= CURDATE() THEN 0 ELSE 1 END`,
        sql`CASE ${schema.subscriptions.status} WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END`,
        schema.subscriptions.startDate,
      )
      .limit(1);

    if (rows.length === 0) return null;

    return this.enrichWithScheduleIds(ctx, this.mapSubscriptionRow(rows[0]));
  }

  /**
   * D-05 (fase 199): estado de plan del socio para la card de "sin plan" de la
   * app. Nunca tuvo -> `hadPlan=false`. Tuvo y venció -> `hadPlan=true` +
   * `lastPlan` (nombre y fecha de fin). NO reemplaza a `getMemberSubscription`
   * (el 204 de `/me/subscription` es contrato de apps viejas en las tiendas).
   *
   * LECTURA PURA (L10): no llama a `autoExpireSubscriptions` desde un GET. La
   * regla replica su criterio sin escribir: una sub `active` con `endDate` menor
   * que hoy (UTC, igual que el barrido) todavía no barrida cuenta como vencida
   * (`expired`), no como plan activo. `paused` cuenta como plan activo; las
   * `scheduled` se informan aparte. Misma regla que `hasActivePlan` de
   * `SponsorsService`, para que canje y card nunca diverjan. Los
   * `membership_kind` staff/bonificadas son filas normales de `subscriptions`,
   * por eso cuentan igual.
   *
   * `tenantWhere` en `subscriptions` y en `subscription_plans` (T-199-18); el
   * `userId` viene siempre del token en la ruta.
   */
  async getMemberPlanStatus(
    ctx: TenantContext,
    userId: number,
  ): Promise<MemberPlanStatus> {
    const todayUtc = new Date().toISOString().split("T")[0];

    const rows = await this.db
      .select({
        status: schema.subscriptions.status,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
        planName: schema.subscriptionPlans.name,
        memberNotifiedAt: schema.subscriptions.memberNotifiedAt,
        memberSeenAt: schema.subscriptions.memberSeenAt,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        and(
          eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
          tenantWhere(schema.subscriptionPlans, ctx),
        ),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
        ),
      )
      .orderBy(
        desc(schema.subscriptions.endDate),
        desc(schema.subscriptions.id),
      );

    let hasActivePlan = false;
    let hasUnseenPlanUpdate = false;
    let scheduledStartDate: string | null = null;
    const past: MemberPlanStatus["lastPlan"][] = [];

    for (const row of rows) {
      if (
        row.status !== "cancelled" &&
        row.memberNotifiedAt !== null &&
        row.memberSeenAt === null
      ) {
        hasUnseenPlanUpdate = true;
      }
      if (row.status === "paused") {
        hasActivePlan = true;
      } else if (row.status === "active") {
        if (row.endDate === null || row.endDate >= todayUtc) {
          hasActivePlan = true;
        } else {
          // Vencida por fecha, todavía sin barrer (L10): se informa como vencida.
          past.push({
            planName: row.planName,
            endDate: row.endDate,
            status: "expired",
          });
        }
      } else if (row.status === "scheduled") {
        if (scheduledStartDate === null || row.startDate < scheduledStartDate) {
          scheduledStartDate = row.startDate;
        }
      } else {
        past.push({
          planName: row.planName,
          endDate: row.endDate,
          status: row.status,
        });
      }
    }

    // Más reciente primero por fecha de fin (los `null` quedan al final). El
    // orden de la query ya desempata por id; el sort es estable.
    past.sort((a, b) => (b?.endDate ?? "").localeCompare(a?.endDate ?? ""));

    return {
      hasActivePlan,
      hasScheduledPlan: scheduledStartDate !== null,
      scheduledStartDate,
      hadPlan: past.length > 0,
      lastPlan: past[0] ?? null,
      hasUnseenPlanUpdate,
    };
  }

  /**
   * Resumen de Planes del socio (app): plan actual -> (hueco) -> próxima, y los
   * planes anteriores. `today` = "YYYY-MM-DD" de hoy en la zona del gimnasio
   * (lo resuelve la ruta con `todayInTz`).
   *
   * LECTURA PURA (como `getMemberPlanStatus`): no llama a
   * `autoExpireSubscriptions` desde un GET. Una sub `active` con `endDate < today`
   * todavía sin barrer cuenta como vencida: va al historial, no a `current`.
   *
   *  - `current`: `active`/`paused` + `scheduled` que ya empezó (`startDate <=
   *    today`). Orden = el de `getMemberSubscription`: no-especial primero, luego
   *    active > paused > scheduled, luego `startDate` asc.
   *  - `next`: `scheduled` con `startDate > today` (no-especial primero, la más
   *    próxima primero). Si no hay `current` y sí `next`, es el "hueco".
   *  - `history`: `completed`/`expired`/`changed` + `active` vencida sin barrer.
   *    Excluye `cancelled`. Todas las categorías, sin límite, la más reciente
   *    primero. Sin precio: nunca se expone `pricePaid` ni montos.
   *  - `isNew` = el staff la cargó (`member_notified_at`) y el socio todavía no la
   *    vio (`member_seen_at` NULL). `hasUnseen` = alguna fila no cancelada `isNew`.
   *
   * `tenantWhere` en `subscriptions` y en `subscription_plans`; el `userId` viene
   * siempre del token en la ruta.
   */
  async getMemberPlanSummary(
    ctx: TenantContext,
    userId: number,
    today: string,
  ): Promise<MemberPlanSummary> {
    const rows = await this.db
      .select({
        id: schema.subscriptions.id,
        planId: schema.subscriptions.planId,
        planName: schema.subscriptionPlans.name,
        planCategory: schema.subscriptionPlans.planCategory,
        classesPerWeek: schema.subscriptionPlans.classesPerWeek,
        status: schema.subscriptions.status,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
        pauseEndDate: schema.subscriptions.pauseEndDate,
        classesRemaining: schema.subscriptions.classesRemaining,
        classesBudget: schema.subscriptions.classesBudget,
        memberNotifiedAt: schema.subscriptions.memberNotifiedAt,
        memberSeenAt: schema.subscriptions.memberSeenAt,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        and(
          eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
          tenantWhere(schema.subscriptionPlans, ctx),
        ),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
        ),
      );

    type Row = (typeof rows)[number];
    const isEspecial = (r: Row): number =>
      r.planCategory === "especial" ? 1 : 0;
    const statusRank = (r: Row): number =>
      r.status === "active" ? 0 : r.status === "paused" ? 1 : 2;
    const isNew = (r: Row): boolean =>
      r.memberNotifiedAt !== null && r.memberSeenAt === null;
    const toItem = (r: Row): PlanSummaryItem => ({
      id: r.id,
      planId: r.planId,
      planName: r.planName,
      planCategory: r.planCategory,
      status: r.status as PlanSummaryItem["status"],
      startDate: r.startDate,
      endDate: r.endDate,
      pauseEndDate: r.pauseEndDate,
      classesPerWeek: r.classesPerWeek,
      classesRemaining: r.classesRemaining,
      classesBudget: r.classesBudget,
      isNew: isNew(r),
    });

    // `active` con fin pasado y todavía sin barrer: vencida (L10).
    const isStaleActive = (r: Row): boolean =>
      r.status === "active" && r.endDate !== null && r.endDate < today;

    const currentCandidates = rows
      .filter(
        (r) =>
          (r.status === "active" && !isStaleActive(r)) ||
          r.status === "paused" ||
          (r.status === "scheduled" && r.startDate <= today),
      )
      .sort(
        (a, b) =>
          isEspecial(a) - isEspecial(b) ||
          statusRank(a) - statusRank(b) ||
          a.startDate.localeCompare(b.startDate) ||
          a.id - b.id,
      );
    const current = currentCandidates[0] ?? null;

    const nextCandidates = rows
      .filter((r) => r.status === "scheduled" && r.startDate > today)
      .sort(
        (a, b) =>
          isEspecial(a) - isEspecial(b) ||
          a.startDate.localeCompare(b.startDate) ||
          a.id - b.id,
      );
    const next = nextCandidates[0] ?? null;

    // Historial: las filas de estado final + la active vencida sin barrer. Es
    // disjunto de current/next por construcción (otros estados o endDate pasado).
    const history: PlanHistoryItem[] = rows
      .filter(
        (r) =>
          r.status === "completed" ||
          r.status === "expired" ||
          r.status === "changed" ||
          isStaleActive(r),
      )
      .sort(
        (a, b) =>
          (b.endDate ?? "").localeCompare(a.endDate ?? "") || b.id - a.id,
      )
      .map((r) => ({
        id: r.id,
        planName: r.planName,
        startDate: r.startDate,
        endDate: r.endDate,
      }));

    return {
      current: current ? toItem(current) : null,
      next: next ? toItem(next) : null,
      history,
      hasUnseen: rows.some((r) => r.status !== "cancelled" && isNew(r)),
    };
  }

  /**
   * El socio abrió la tab Planes: marca como vistas (`member_seen_at = ahora`)
   * todas sus membresías avisadas y no vistas. Devuelve cuántas filas marcó.
   * `tenantWhere` + `userId` del token (la ruta no acepta userId).
   */
  async markMemberPlansSeen(
    ctx: TenantContext,
    userId: number,
  ): Promise<number> {
    const [result] = await this.db
      .update(schema.subscriptions)
      .set({ memberSeenAt: new Date() })
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
          isNotNull(schema.subscriptions.memberNotifiedAt),
          isNull(schema.subscriptions.memberSeenAt),
        ),
      );
    return result.affectedRows;
  }

  /**
   * Get ALL active/paused subscriptions for a member (supports dual presencial + online).
   * Returns an array (empty if none).
   *
   * Fase 174-06 (D-07): `ctx: TenantContext | null` PRIMERO — real por TODOS
   * sus ~8 call sites documentados en el plan (Pattern A, `tenantWhere` en el
   * `where`). El tipo se mantiene nullable (no `TenantContext` estricto)
   * SOLO porque `pickSubscriptionForActivity` (que envuelve a este método) lo
   * propaga desde `attendance/service.ts::removeCheckIn`, cuyo ctx es
   * `TenantContext | undefined` desde ANTES de esta fase (su caller en
   * `attendance/routes.ts` no resuelve `assertTenant` — deuda pre-existente,
   * documentada como residual por 174-05, dueño 174.1/175, fuera del fence de
   * este plan). Con `ctx === null` cae a Pattern D (`isNotNull`), igual que
   * `autoExpireSubscriptions`/`activateScheduledSub`/`getPlanById` en este
   * mismo archivo — NINGÚN call site real de este plan pasa `null`.
   */
  async getMemberSubscriptions(
    ctx: TenantContext | null,
    userId: number,
  ): Promise<SubscriptionDetail[]> {
    await this.autoExpireSubscriptions(ctx, userId);

    const rows = await this.db
      .select({
        id: schema.subscriptions.id,
        userId: schema.subscriptions.userId,
        planId: schema.subscriptions.planId,
        planName: schema.subscriptionPlans.name,
        planTier: schema.subscriptionPlans.planTier,
        planCategory: schema.subscriptionPlans.planCategory,
        specialLine: schema.subscriptionPlans.specialLine,
        branchId: schema.subscriptions.branchId,
        branchName: schema.branches.name,
        status: schema.subscriptions.status,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
        pricePaid: schema.subscriptions.pricePaid,
        priceTypeApplied: schema.subscriptions.priceTypeApplied,
        auraDiscount: schema.subscriptions.auraDiscount,
        auraDiscountPercent: schema.subscriptions.auraDiscountPercent,
        referralDiscountPercent: schema.subscriptions.referralDiscountPercent,
        referralDiscountAmount: schema.subscriptions.referralDiscountAmount,
        boardingPassUsed: schema.subscriptions.boardingPassUsed,
        priceOverrideAmount: schema.subscriptions.priceOverrideAmount,
        priceOverrideReason: schema.subscriptions.priceOverrideReason,
        pausedAt: schema.subscriptions.pausedAt,
        pauseEndDate: schema.subscriptions.pauseEndDate,
        resumedAt: schema.subscriptions.resumedAt,
        cancelledAt: schema.subscriptions.cancelledAt,
        classesRemaining: schema.subscriptions.classesRemaining,
        classesBudget: schema.subscriptions.classesBudget,
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
        replacementCredits: schema.subscriptions.replacementCredits,
        notes: schema.subscriptions.notes,
        currency: schema.subscriptions.currency,
        createdAt: schema.subscriptions.createdAt,
        updatedAt: schema.subscriptions.updatedAt,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .where(
        ctx
          ? and(
              tenantWhere(schema.subscriptions, ctx),
              eq(schema.subscriptions.userId, userId),
              or(
                eq(schema.subscriptions.status, "active"),
                eq(schema.subscriptions.status, "paused"),
                eq(schema.subscriptions.status, "scheduled"),
              ),
            )
          : and(
              isNotNull(schema.subscriptions.tenantId),
              eq(schema.subscriptions.userId, userId),
              or(
                eq(schema.subscriptions.status, "active"),
                eq(schema.subscriptions.status, "paused"),
                eq(schema.subscriptions.status, "scheduled"),
              ),
            ),
      )
      // active first, then paused, then scheduled — keeps the "current" sub
      // at the top of the list for the admin tab, while still surfacing
      // standalone scheduled subs created with a future startDate.
      .orderBy(
        sql`CASE ${schema.subscriptions.status} WHEN 'active' THEN 0 WHEN 'paused' THEN 1 ELSE 2 END`,
        schema.subscriptions.createdAt,
      );

    const mapped = rows.map((r) => this.mapSubscriptionRow(r));
    return this.enrichManyWithScheduleIds(ctx, mapped);
  }

  /**
   * Fase 161 (PASE-01, GATE-02): elige LA suscripción a usar para una actividad
   * según si ésta es especial o no. Base en `getMemberSubscriptions` (plural, ya
   * incluye status active/paused/**scheduled**), filtra por grupo de categoría:
   * cuando `isSpecialActivity` devuelve la sub de grupo 'especial'; si no, la sub
   * NO-especial (presencial u online).
   *
   * Criterio de selección idéntico al singular `getMemberSubscription`
   * (:947-951): primero las subs que cubren hoy (startDate <= hoy), dentro de
   * esas active > paused > scheduled, y luego por startDate ascendente. Devuelve
   * la primera o null.
   *
   * CRÍTICO: NO excluye `scheduled`. El bloque coverage-from de `reserve()`
   * (booking-service.ts) permite reservar con una sub `scheduled` que arranca
   * mañana, y el singular la incluye; excluirla acá sería una regresión de
   * reserva dentro de ventana. NUNCA usar `getMemberSubscription` singular para
   * decidir de qué sub descontar por actividad (Pitfall 1: ordena por fecha SIN
   * criterio de actividad).
   *
   * Fase 174-06 (D-07, no listado explícitamente en el plan pero necesario para
   * que `getMemberSubscriptions` cierre en `tsc`): `ctx: TenantContext | null`
   * PRIMERO, threadeado a sus 7 call sites reales (`attendance/service.ts` x4,
   * `scheduling/booking-service.ts` x2, `jobs/mark-no-shows.ts` x1 — ninguno
   * listado en el inventario de 8 call sites del plan porque este método envuelve
   * a `getMemberSubscriptions`, no lo llama directamente el plan). Nullable
   * SOLO por `attendance/service.ts::removeCheckIn`, cuyo `ctx?: TenantContext`
   * es deuda pre-existente (documentada residual 174-05, dueño 174.1/175,
   * fuera del fence de este plan) — los otros 6 call sites siempre pasan ctx
   * real.
   */
  async pickSubscriptionForActivity(
    ctx: TenantContext | null,
    userId: number,
    isSpecialActivity: boolean,
    // Línea de la actividad especial (2026-09-29): el pase tiene que ser de la
    // misma línea (NULL = Aura). Ignorado para actividades regulares.
    specialLine: string | null = null,
  ): Promise<SubscriptionDetail | null> {
    const subs = await this.getMemberSubscriptions(ctx, userId);

    const candidates = subs.filter((s) => {
      const isEspecial = categoryGroup(s.planCategory) === "especial";
      if (!isSpecialActivity) return !isEspecial;
      return isEspecial && sameSpecialLine(s.specialLine, specialLine);
    });
    if (candidates.length === 0) return null;

    const today = new Date().toISOString().slice(0, 10);
    const coversToday = (s: SubscriptionDetail): number =>
      s.startDate <= today ? 0 : 1;
    const statusRank = (s: SubscriptionDetail): number => {
      if (s.status === "active") return 0;
      if (s.status === "paused") return 1;
      return 2; // scheduled
    };

    const sorted = [...candidates].sort((a, b) => {
      const byCover = coversToday(a) - coversToday(b);
      if (byCover !== 0) return byCover;
      const byStatus = statusRank(a) - statusRank(b);
      if (byStatus !== 0) return byStatus;
      return a.startDate.localeCompare(b.startDate);
    });

    return sorted[0];
  }

  /**
   * Get full subscription history for a member, most recent first.
   *
   * Fase 174-06 (D-07): `ctx: TenantContext` PRIMERO y `tenantWhere(subscriptions,
   * ctx)` inline en el `where` — saldada la deuda dirigida por la 173.
   */
  async getMemberSubscriptionHistory(
    ctx: TenantContext,
    userId: number,
  ): Promise<SubscriptionDetail[]> {
    // Auto-expire first
    await this.autoExpireSubscriptions(ctx, userId);

    const rows = await this.db
      .select({
        id: schema.subscriptions.id,
        userId: schema.subscriptions.userId,
        planId: schema.subscriptions.planId,
        planName: schema.subscriptionPlans.name,
        planTier: schema.subscriptionPlans.planTier,
        planCategory: schema.subscriptionPlans.planCategory,
        specialLine: schema.subscriptionPlans.specialLine,
        branchId: schema.subscriptions.branchId,
        branchName: schema.branches.name,
        status: schema.subscriptions.status,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
        pricePaid: schema.subscriptions.pricePaid,
        priceTypeApplied: schema.subscriptions.priceTypeApplied,
        auraDiscount: schema.subscriptions.auraDiscount,
        auraDiscountPercent: schema.subscriptions.auraDiscountPercent,
        referralDiscountPercent: schema.subscriptions.referralDiscountPercent,
        referralDiscountAmount: schema.subscriptions.referralDiscountAmount,
        boardingPassUsed: schema.subscriptions.boardingPassUsed,
        priceOverrideAmount: schema.subscriptions.priceOverrideAmount,
        priceOverrideReason: schema.subscriptions.priceOverrideReason,
        pausedAt: schema.subscriptions.pausedAt,
        pauseEndDate: schema.subscriptions.pauseEndDate,
        resumedAt: schema.subscriptions.resumedAt,
        cancelledAt: schema.subscriptions.cancelledAt,
        classesRemaining: schema.subscriptions.classesRemaining,
        classesBudget: schema.subscriptions.classesBudget,
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
        replacementCredits: schema.subscriptions.replacementCredits,
        notes: schema.subscriptions.notes,
        currency: schema.subscriptions.currency,
        createdAt: schema.subscriptions.createdAt,
        updatedAt: schema.subscriptions.updatedAt,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
        ),
      )
      .orderBy(desc(schema.subscriptions.createdAt));

    const mapped = rows.map((r) => this.mapSubscriptionRow(r));
    return this.enrichManyWithScheduleIds(ctx, mapped);
  }

  /**
   * Get a subscription by ID. Returns null if not found.
   *
   * Fase 174-02: `ctx: TenantContext` — todos los ~13 call sites (cadena de
   * pricing + lifecycle: changeFixedSchedules, editSubscriptionStartDate,
   * pauseSubscription, resumeSubscription, compensateDays, cancelSubscription)
   * ya resuelven ctx real, ninguno lo llama con null.
   */
  async getSubscriptionById(
    ctx: TenantContext,
    subscriptionId: number,
  ): Promise<SubscriptionDetail | null> {
    const rows = await this.db
      .select({
        id: schema.subscriptions.id,
        userId: schema.subscriptions.userId,
        planId: schema.subscriptions.planId,
        planName: schema.subscriptionPlans.name,
        planTier: schema.subscriptionPlans.planTier,
        planCategory: schema.subscriptionPlans.planCategory,
        specialLine: schema.subscriptionPlans.specialLine,
        branchId: schema.subscriptions.branchId,
        branchName: schema.branches.name,
        status: schema.subscriptions.status,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
        pricePaid: schema.subscriptions.pricePaid,
        priceTypeApplied: schema.subscriptions.priceTypeApplied,
        auraDiscount: schema.subscriptions.auraDiscount,
        auraDiscountPercent: schema.subscriptions.auraDiscountPercent,
        referralDiscountPercent: schema.subscriptions.referralDiscountPercent,
        referralDiscountAmount: schema.subscriptions.referralDiscountAmount,
        boardingPassUsed: schema.subscriptions.boardingPassUsed,
        priceOverrideAmount: schema.subscriptions.priceOverrideAmount,
        priceOverrideReason: schema.subscriptions.priceOverrideReason,
        pausedAt: schema.subscriptions.pausedAt,
        pauseEndDate: schema.subscriptions.pauseEndDate,
        resumedAt: schema.subscriptions.resumedAt,
        cancelledAt: schema.subscriptions.cancelledAt,
        classesRemaining: schema.subscriptions.classesRemaining,
        classesBudget: schema.subscriptions.classesBudget,
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
        replacementCredits: schema.subscriptions.replacementCredits,
        notes: schema.subscriptions.notes,
        currency: schema.subscriptions.currency,
        createdAt: schema.subscriptions.createdAt,
        updatedAt: schema.subscriptions.updatedAt,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .innerJoin(
        schema.branches,
        eq(schema.branches.id, schema.subscriptions.branchId),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.id, subscriptionId),
        ),
      );

    if (rows.length === 0) return null;
    return this.enrichWithScheduleIds(ctx, this.mapSubscriptionRow(rows[0]));
  }

  // ─── Subscription Lifecycle ──────────────────────────────────────────────

  /**
   * Assign a subscription plan to a member.
   *
   * Validates: member exists, plan exists and is active, no existing active/paused
   * subscription, boarding pass eligibility, AURA balance for discount.
   *
   * Fase 172 (ADO-01 / D-04): `ctx` PRIMERO — ver el docblock de
   * {@link recordAssignmentCharge} para el porqué de la posición.
   */
  async assignPlan(
    ctx: TenantContext,
    userId: number,
    input: AssignPlanInput,
    adminId: number,
  ): Promise<SubscriptionDetail> {
    // Fase 194 (T-194-18): TODAS las rutas llaman a este método y le pasan
    // `{ ...request.body, ... }`. El plan Invitación se rechaza acá siempre,
    // sin ningún flag en `AssignPlanInput` que lo habilite (el body no puede
    // inventar uno). La única vía es `assignInvitationPlan`.
    return this.assignPlanInternal(ctx, userId, input, adminId, {
      invitationPlanAllowed: false,
    });
  }

  /**
   * Fase 194 (D-02, T-194-18): asigna el plan Invitación (3 accesos gratis).
   * Mismo resultado que `assignPlan` (bonificada si el override es 0, recompute
   * del status, historial) pero EXIGE que el plan sea Invitación. Solo lo llama
   * `InvitationService` (194-09): ninguna ruta lo importa — lo verifica el
   * criterio de aceptación por grep. Los callers fijan `priceOverrideAmount: 0`
   * y `endDateOverride` (vigencia real de 10 días hábiles).
   */
  async assignInvitationPlan(
    ctx: TenantContext,
    userId: number,
    input: AssignPlanInput,
    adminId: number,
  ): Promise<SubscriptionDetail> {
    return this.assignPlanInternal(ctx, userId, input, adminId, {
      invitationPlanAllowed: true,
      requireInvitationPlan: true,
    });
  }

  /**
   * Fase 194 D-07 / D-04: cierra los accesos de invitación (subs `active` o
   * `paused`) como `completed`, dentro de la tx del llamador. Es el ÚNICO UPDATE
   * de cierre: lo usan la compra de un plan real (`assignPlanInternal`) y la
   * anulación manual de una invitación (`InvitationService.voidInvitation`).
   * `completed` y NO una baja: no perdona deuda ni exige anular cobros;
   * `end_date` y `classes_remaining` quedan como estaban. Con `recompute: true`
   * recalcula `users.status` por el camino de siempre (un acceso is_trial no da
   * membresía, D-03: sin membresía real el status previo, p. ej. `prueba`, se
   * conserva). Devuelve cuántas subs se cerraron (0 si ya no estaban vigentes).
   */
  async closeInvitationAccess(
    ctx: TenantContext,
    userId: number,
    subscriptionIds: number[],
    tx: MySql2Database<typeof schema>,
    opts: { recompute: boolean },
  ): Promise<number> {
    if (subscriptionIds.length === 0) return 0;
    const [result] = await tx
      .update(schema.subscriptions)
      .set({ status: "completed" })
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
          inArray(schema.subscriptions.id, subscriptionIds),
          inArray(schema.subscriptions.status, ["active", "paused"]),
        ),
      );
    if (opts.recompute) {
      await this.recomputeUserStatus(ctx, userId, tx);
    }
    return result.affectedRows;
  }

  private async assignPlanInternal(
    ctx: TenantContext,
    userId: number,
    input: AssignPlanInput,
    adminId: number,
    opts: { invitationPlanAllowed: boolean; requireInvitationPlan?: boolean },
  ): Promise<SubscriptionDetail> {
    // Validate member exists. Inner-join branches to also pull the member's
    // branch country for the cross-country plan guard below.
    const [member] = await this.db
      .select({
        id: schema.users.id,
        branchId: schema.users.branchId,
        branchCountry: schema.branches.country,
        boardingPassUsed: schema.users.boardingPassUsed,
      })
      .from(schema.users)
      .innerJoin(schema.branches, eq(schema.branches.id, schema.users.branchId))
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)));

    if (!member) {
      throw new NotFoundError("Miembro no encontrado");
    }

    // Validate plan exists and is active
    const plan = await this.getPlanById(ctx, input.planId);
    if (!plan) {
      throw new NotFoundError("Plan no encontrado");
    }
    if (!plan.isActive) {
      throw new BadRequestError("El plan seleccionado no esta activo");
    }
    if (plan.isArchived) {
      throw new BadRequestError("No se puede asignar un plan archivado");
    }
    if (plan.country !== member.branchCountry) {
      throw new BadRequestError(
        "El plan no corresponde al pais de la sucursal",
      );
    }

    // Fase 194 (T-194-18): el plan Invitación solo entra por assignInvitationPlan,
    // y assignInvitationPlan no sirve para asignar ningún otro plan.
    const planIsInvitation = isInvitationPlan(plan);
    if (planIsInvitation && !opts.invitationPlanAllowed) {
      throw new BadRequestError(
        "El plan Invitación se asigna solo activando una invitación",
      );
    }
    if (opts.requireInvitationPlan && !planIsInvitation) {
      throw new BadRequestError(
        "assignInvitationPlan solo asigna el plan Invitación",
      );
    }

    // REQ-1 (Phase 111): Reject presencial plan on a virtual branch.
    // Admin must convert the member to a physical branch first (edit alumno
    // → cambiar sede). The check is by categoryGroup(...) === "presencial" —
    // the presencial GROUP (presencial + paquete, Fase 177 D-02: paquete es
    // presencial-flexible) requires a physical sede; online_* categories live
    // on the virtual branch by design (T-111-10 in the threat register).
    const [memberBranch] = await this.db
      .select({ isVirtual: schema.branches.isVirtual })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, member.branchId),
        ),
      );
    if (
      categoryGroup(plan.planCategory) === "presencial" &&
      memberBranch?.isVirtual === true
    ) {
      throw new BadRequestError(
        "Plan presencial requiere sede física. Convertí al alumno primero.",
      );
    }

    // Phase 104 R3 (checker WARNING): without a UNIQUE constraint on
    // grants_all_programs=true at the schema level, an admin could author
    // multiple bundle SKUs (e.g. monthly vs yearly) and accidentally assign
    // two simultaneously to the same user. Reject with a clear 409 if the
    // user already has an active or paused bundle subscription. The general
    // online+online conflict check below would also catch most cases (bundle
    // is online_regular), but this guard fires earlier with an explicit
    // bundle-specific message for staff.
    if (plan.grantsAllPrograms) {
      const existingBundle = await this.db
        .select({ id: schema.subscriptions.id })
        .from(schema.subscriptions)
        .innerJoin(
          schema.subscriptionPlans,
          eq(schema.subscriptions.planId, schema.subscriptionPlans.id),
        )
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.userId, userId),
            or(
              eq(schema.subscriptions.status, "active"),
              eq(schema.subscriptions.status, "paused"),
            ),
            eq(schema.subscriptionPlans.grantsAllPrograms, true),
          ),
        )
        .limit(1);
      if (existingBundle.length > 0) {
        throw new ConflictError(
          "El usuario ya tiene un bundle activo. Cancelalo antes de asignar otro.",
        );
      }
    }

    // Bound startDate to a sane window (typo guardrail).
    assertStartDateWithinLimits(input.startDate);

    // Check no existing active/paused/scheduled subscription in the same
    // category GROUP (D-35, extendido en fase 161 a 3 grupos vía categoryGroup).
    // Un miembro PUEDE tener en paralelo una sub por grupo: presencial + online
    // + especial (el pase "Actividades con Aura" es una categoría más). Lo que NO
    // puede es tener dos del MISMO grupo (2 presenciales, 2 online, 2 especiales).
    // El binario `isOnlinePlan` colapsaba especial con online — se reemplaza por
    // `categoryGroup` para que especial no choque con presencial ni con online.
    // Scheduled subs (future startDate) cuentan too — si no un admin podría encolar
    // un duplicado para la semana que viene sin que el sistema lo note.
    //
    // El conflicto es por SOLAPAMIENTO, no por mera existencia (UAT caja/cobros
    // 2026-07-21): una carga anticipada que arranca CUANDO la vigente termina no
    // crea dos subs simultáneas — nace 'scheduled' (ver initialStatus abajo) y el
    // cron la activa al vencer. Rechazarla obligaba al staff a esperar al
    // vencimiento para cobrar el período siguiente. Sólo choca una sub del mismo
    // grupo que siga cubriendo el día de inicio: `endDate > startDate` (o endDate
    // NULL = indefinida). El borde `endDate == startDate` se permite — mismo
    // criterio que renewSubscription (`input.startDate < currentSub.endDate` →
    // error) y que changePlanAfterCurrent, que ya encolaban correctamente.
    const planGroup = categoryGroup(plan.planCategory);
    const sameGroupCategoryCondition = samePlanGroupCondition(plan);
    const sameGroupRows = await this.db
      .select({
        id: schema.subscriptions.id,
        status: schema.subscriptions.status,
        planIsTrial: schema.subscriptionPlans.isTrial,
        planCategory: schema.subscriptionPlans.planCategory,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptions.planId, schema.subscriptionPlans.id),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
          or(
            eq(schema.subscriptions.status, "active"),
            eq(schema.subscriptions.status, "paused"),
            eq(schema.subscriptions.status, "scheduled"),
          ),
          // Solapamiento: sin vencimiento (indefinida) o todavía cubriendo el
          // día de inicio de la nueva. Una sub que termina antes (o justo el
          // día que arranca la nueva) NO choca.
          or(
            isNull(schema.subscriptions.endDate),
            gt(schema.subscriptions.endDate, input.startDate),
          ),
          sameGroupCategoryCondition,
        ),
      );

    // Fase 194 D-07: los accesos de invitación vigentes (active/paused) NO
    // bloquean la compra de un plan real: se cierran como `completed` dentro de
    // la tx de abajo. Si lo que se asigna ES un plan Invitación no se exime
    // nada (no se pueden tener dos), y una sub Invitación `scheduled` sigue
    // contando como conflicto.
    const invitationSubIdsToClose: number[] = [];
    const existingInSameGroup = sameGroupRows.filter((row) => {
      if (
        !planIsInvitation &&
        isInvitationPlan({
          isTrial: row.planIsTrial,
          planCategory: row.planCategory,
        }) &&
        (row.status === "active" || row.status === "paused")
      ) {
        invitationSubIdsToClose.push(row.id);
        return false;
      }
      return true;
    });

    if (existingInSameGroup.length > 0) {
      throw new ConflictError(
        planGroup === "presencial"
          ? "El miembro ya tiene una suscripcion presencial activa"
          : planGroup === "especial"
            ? `El miembro ya tiene un pase de ${specialLineLabel(plan.specialLine)} activo`
            : "El miembro ya tiene una suscripcion online activa",
      );
    }

    // D-01: el pase Socio (requiresPresencial=true) sólo se vende a socios con un
    // plan presencial vigente. El pase Externo (requiresPresencial=false) no lo
    // exige. La validación es SERVER-SIDE por la columna del plan (no un flag del
    // cliente — T-161-03). Corre tras el conflicto de grupo para que un doble-pase
    // dispare el 409 primero.
    if (plan.requiresPresencial) {
      const memberSubs = await this.getMemberSubscriptions(ctx, userId);
      const hasPresencial = memberSubs.some(
        (s) =>
          s.planCategory === "presencial" &&
          (s.status === "active" || s.status === "paused"),
      );
      if (!hasPresencial) {
        throw new BadRequestError(
          "El pase Socio requiere un plan presencial activo. Ofrecé el pase Externo.",
        );
      }
    }

    // Calculate end date. Alta prorrateada hasta fin de mes: la vigencia termina
    // el último día del mes calendario del startDate (no startDate +
    // durationDays), para que el ciclo quede alineado al corte mensual de la
    // domiciliación. Solo el alta se prorratea — las renovaciones siguen usando
    // durationDays (mes completo).
    const startDate = new Date(input.startDate);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + plan.durationDays);
    // `endDateOverride` (opcional, server-side): fija el vencimiento en vez de
    // startDate + durationDays. Lo usa la clase de prueba gratis de un pase
    // especial (EspecialTrialService) para que el pase nunca dure más que el
    // plan presencial del alumno. Las rutas admin no lo exponen en el body.
    if (
      input.endDateOverride !== undefined &&
      input.endDateOverride < input.startDate
    ) {
      throw new BadRequestError(
        "El vencimiento no puede ser anterior a la fecha de inicio",
      );
    }
    const endDateStr =
      input.endDateOverride ??
      (input.prorateToMonthEnd
        ? computeMonthEndProration(input.startDate).endDate
        : endDate.toISOString().split("T")[0]);

    // Status: scheduled when startDate is in the future, active otherwise.
    // The status drives recomputeUserStatus (only active/paused count for
    // user.status='activo') and getMemberSubscription's "current" pick.
    const today = todayDateString();
    const initialStatus: "active" | "scheduled" =
      input.startDate > today ? "scheduled" : "active";

    // Determine price
    // D-04/ALUM-03: normalize credit_card→regular when the surcharge rule is
    // OFF, at the single point of truth, so the amount AND the persisted
    // priceTypeApplied stay consistent (covers admin assign + coach PoS 148).
    // Se usa acá SOLO para calcular el proporcional del prorrateo (abajo);
    // el priceType final que se persiste sale de `resolved.priceType`
    // (fase 176 Plan 08, MOD-02).
    const priceTypeForProration = await this.resolvePriceType(
      input.priceTypeApplied,
    );

    // Alta prorrateada hasta fin de mes — máxima prioridad. El precio es el
    // proporcional de los días restantes (día del alta incluido); el staff puede
    // editar el sugerido y lo recibimos por priceOverrideAmount. El proporcional
    // ES el precio final: sin razón obligatoria y sin AURA/referidos/boarding
    // pass encima (ramas excluyentes — la exclusión con boarding/AURA la tira
    // el módulo dentro de resolvePlanPrice, ver pricing.ts). Cap defensivo: no
    // puede superar el mes completo. No se persiste como override
    // (priceOverrideAmount queda null); el endDate a fin de mes + pricePaid ya
    // cuentan la historia.
    //
    // Fase 176 Plan 08 (MOD-02): orden canónico preservado —
    // [prorrateo | override | filter(boarding) | base+filter(AURA)] → referidos.
    // Acá abajo se calcula el prorrateo puro (no tira), se llama
    // resolvePlanPrice (que dispara las exclusiones del módulo boarding/AURA)
    // y RECIÉN DESPUÉS corre el chequeo de tope, para que el orden de errores
    // sea el mismo que antes del refactor.
    const prorate = input.prorateToMonthEnd
      ? {
          computed:
            input.priceOverrideAmount !== undefined
              ? input.priceOverrideAmount
              : computeProratedPrice(
                  this.getBasePrice(plan, priceTypeForProration),
                  input.startDate,
                ),
        }
      : undefined;

    // Price override takes highest priority (salvo prorrateo, mutuamente
    // excluyente por construcción: solo uno de los dos llega a resolvePlanPrice).
    const override =
      !input.prorateToMonthEnd &&
      input.priceOverrideAmount !== undefined &&
      input.priceOverrideAmount >= 0
        ? {
            amount: input.priceOverrideAmount,
            reason: input.priceOverrideReason,
          }
        : undefined;

    // ── Árbitro de descuentos (fase 194-15: D-08/D-20/D-21/D-26a) ──
    // Boarding pass y descuento AURA son MÓDULO (`templo-gamification`): el
    // filter `pricing.adjust` los aplica leyendo `moduleInput` (poblado por
    // routes.ts desde el body validado). Partner, invitación y AURA COMPITEN:
    // se aplica UNO, el de mayor MONTO (empate: gana el core y no se gastan
    // puntos). Override (D-20) y boarding pass (D-26a) excluyen la invitación.
    // Todo el flujo vive en `computeChargeDiscounts` / `discount-arbiter.ts`.
    const {
      resolved,
      partnerCandidate: partnerBenefitCandidate,
      settlement,
    } = await this.computeChargeDiscounts({
      mode: "charge",
      ctx,
      userId,
      plan,
      priceTypeRequested: input.priceTypeApplied,
      moduleInput: input.moduleInput ?? {},
      override,
      prorate,
      prorateToMonthEnd: input.prorateToMonthEnd,
    });

    // Chequeo de tope, DESPUÉS del filter (orden canónico de arriba).
    if (input.prorateToMonthEnd && resolved.price > resolved.basePrice) {
      throw new BadRequestError(
        "El precio prorrateado no puede superar el precio del mes completo",
      );
    }

    const pricePaid = settlement.finalPrice;
    const priceTypeApplied = resolved.priceType;
    const { auraDiscount, auraDiscountPercent, boardingPassUsed } =
      readModuleColumns(resolved);
    const priceOverrideAmount = resolved.priceOverrideAmount;
    const priceOverrideReason = resolved.priceOverrideReason;
    // `referral_*` de la sub = descuento de INVITACIÓN aplicado: % nominal y monto
    // recortado por el tope en dinero (D-10c).
    const {
      referralDiscountPercent,
      referralDiscountAmount,
      partnerDiscountPercent,
      partnerDiscountAmount,
    } = settlementColumns(settlement, partnerBenefitCandidate?.percent ?? null);
    const partnerBenefitWon = settlement.partnerWon;
    if (partnerBenefitWon) {
      this.log.info(
        {
          userId,
          partnerLinkId: partnerBenefitCandidate?.linkId,
          partnerPercent: partnerDiscountPercent,
          auraDiscountPercent,
        },
        "partner: descuento de partner ganó (o AURA no estaba en juego) — no se gastaron puntos AURA (D-10/D-20)",
      );
    }

    // Fase 157 + 194 (D-10b): el flip del vínculo `pending` heredado a `qualified`
    // en el primer cobro pago, ahora gateado por el flag del plan (los pases
    // especiales, paquetes y planes sin flag no cualifican). El precio ya NO
    // depende de este flip: el candidato lo simuló antes de calcular. Alta
    // prorrateada: el proporcional es el precio final; el vínculo se cualifica
    // en la primera renovación de mes completo.
    await qualifyLegacyLinkOnCharge(this.chargeEffectsDeps(), ctx, {
      plan: plan,
      prorateToMonthEnd: input.prorateToMonthEnd,
      userId,
      pricePaid: pricePaid,
    });

    // ── Schedule slot validation ──
    // Fixed plans require an exact set. Flexible presencial plans may opt in
    // to partial fixed anchors (0..classesPerWeek). Online plans never use
    // schedules. (Shared with renewSubscription's scheduleIds override.)
    this.assertScheduleSelectionForPlan(plan, input.scheduleIds ?? []);

    if (input.scheduleIds && input.scheduleIds.length > 0) {
      await this.validateAnchorSet(
        ctx,
        input.scheduleIds,
        input.branchId,
        plan,
      );
    }

    // Calculate monthly class budget from plan configuration. Los planes con
    // classesPerWeek derivan el budget (ceil(durationDays/7)*classesPerWeek); el
    // pase especial (classesPerWeek=NULL) usa el budget EXPLÍCITO de la columna
    // monthlyClassBudget (PASE-01, D-04). Los planes online quedan NULL (ni
    // classesPerWeek ni monthlyClassBudget).
    const classesRemaining = planClassBudget(plan, plan.durationDays);

    // ── CR-CAJA (2026-07-24): la caja SIGUE la sede del cobro (input.branchId) ──
    // La caja del plan_charge ya NO se sugiere desde la sede del profe. Para cash,
    // dejamos `suggestedCajaId` undefined → recordAssignmentCharge/create resuelve
    // la caja EFECTIVO desde `input.branchId` (la sede del cobro = sede del socio
    // por default, editable con el select de Sede en la PoS). El único override es
    // la cuenta banco pre-validada de COBRO-04.
    let suggestedCajaId: number | null | undefined;
    if (input.cashRegisterIdOverride !== undefined) {
      // ── Phase 151 (COBRO-04): caja banco pre-validada elegida en la PoS ──
      // La ruta coach-load YA corrió assertChosenBankAccount (type='banco' +
      // activa + moneda-match). El service confía en el id y saltea la resolución
      // por sede — no llama resolveCashRegister.
      suggestedCajaId = input.cashRegisterIdOverride;
    }

    // ── Atomic subscription mutation (Phase 103 D-16) ──
    // Wrap the core writes (subscriptions INSERT, subscription_schedules,
    // virtual-branch user migration, programEnrollments, status recompute)
    // in a single transaction so recomputeUserStatus rolls back alongside
    // the sub INSERT on failure. External side effects (bookingService,
    // transactionService, auraService) continue to use this.db — refactoring
    // them is out of scope per the plan's WARNING-9 (separate plan / Rule 4
    // architectural change).
    const { subscriptionId, replacementCredits, linkedInviterId } =
      await this.db.transaction(async (tx) => {
        // Fase 175.1-08 (D1/T-175.1-08-01): guard TEMPRANO — `input.branchId`
        // es un dato de entrada del payload y hasta acá solo se validaba
        // contra el gimnasio dentro del sub-flujo condicional de migración
        // virtual→física, más abajo (que no corre en todos los casos). Sin
        // este guard, un alta con `branchId` de otro gimnasio envenenaba la FK
        // `subscriptions.branch_id`. Mismo idioma que `members/service.ts:852`
        // — se resuelve DENTRO de esta misma tx (404 "Sede no encontrada",
        // jamás un código de acceso denegado, D-06) y se usa `branch.id` (la
        // fila YA resuelta) en el insert, nunca el número crudo del payload.
        const branch = await assertBranchDelGimnasio(ctx, input.branchId, tx);

        // Insert subscription. `currency` is inherited from the plan so EUR
        // plans produce EUR subscriptions (defense in depth — the country
        // guard above already prevents cross-country assignments).
        //
        // Fase 173 (D-13/T-173-14-03): `tenantValues(ctx, {...})` — sin esto la
        // sub nacía con el DEFAULT 1 de la columna, así que un alta en el
        // gimnasio 2 quedaba escrita en el gimnasio 1 y el cobro que sigue
        // (recordAssignmentCharge, mismo tx) no encontraba al socio del
        // gimnasio correcto. El `tenantId` va DESPUÉS del spread (mismo idioma
        // que el insert de `balances` más arriba, `:624`): pisa cualquier valor
        // que llegara spreadeado desde el `input`. `assignPlan` tiene 5 inserts
        // a `subscriptions` en este archivo; este es el ÚNICO que este plan
        // toca (D-13 lo acota a este). Los otros 4 (`changePlanNow`,
        // `changePlanAfterCurrent`, `renewSubscription`, `bulkMigratePlan`) NO
        // bloquean el alta de un gimnasio nuevo y quedan con dueño explícito:
        // FASE 174 (D-02), marcados con un comentario de bloque cada uno.
        const insResult = await tx.insert(schema.subscriptions).values(
          tenantValues(ctx, {
            userId,
            planId: input.planId,
            branchId: branch.id,
            status: initialStatus,
            startDate: input.startDate,
            endDate: endDateStr,
            pricePaid,
            priceTypeApplied,
            auraDiscount,
            auraDiscountPercent,
            referralDiscountPercent,
            referralDiscountAmount,
            // Fase 179 (D-09): descuento de partner materializado, null cuando
            // no aplicó (no había candidato, o AURA ganó la comparación D-10).
            partnerDiscountPercent,
            partnerDiscountAmount,
            boardingPassUsed,
            priceOverrideAmount,
            priceOverrideReason,
            // Override a $0 = membresía regalada: se auto-etiqueta para que
            // analytics de membresía la excluya (corregible a 'staff' luego).
            membershipKind: priceOverrideAmount === 0 ? "bonificada" : "paga",
            classesRemaining,
            classesBudget: classesRemaining,
            notes: input.notes ?? null,
            currency: plan.currency,
            priceRegularSnapshot: plan.priceRegular,
          }),
        );

        const newSubscriptionId = Number(insResult[0].insertId);

        // ── Persist schedule slot references and generate bookings ──
        // Fixed plans always have scheduleIds; flexible presencial plans may
        // have 0..N partial fixed anchors. Replacement credits (holiday
        // makeups) apply only to fixed plans where the member pre-paid for
        // the whole schedule.
        let credits = 0;
        if (input.scheduleIds && input.scheduleIds.length > 0) {
          await tx.insert(schema.subscriptionSchedules).values(
            input.scheduleIds.map((scheduleId) =>
              tenantValues(ctx, {
                subscriptionId: newSubscriptionId,
                scheduleId,
              }),
            ),
          );

          if (this.bookingService) {
            const bookingResult =
              await this.bookingService.generateFixedBookings(
                ctx,
                newSubscriptionId,
                userId,
                input.scheduleIds,
                input.startDate,
                endDateStr,
                input.branchId,
                input.scheduleStartDates,
              );
            if (plan.bookingMode === "fixed") {
              credits = bookingResult.holidaysSkipped;
            }
          }

          if (credits > 0) {
            await tx
              .update(schema.subscriptions)
              .set({ replacementCredits: credits })
              .where(
                and(
                  tenantWhere(schema.subscriptions, ctx),
                  eq(schema.subscriptions.id, newSubscriptionId),
                ),
              );
          }
        }

        // Auto-migrate member from virtual branch to subscription's physical branch
        if (member.branchId !== input.branchId) {
          const [currentBranch] = await tx
            .select({ isVirtual: schema.branches.isVirtual })
            .from(schema.branches)
            .where(
              and(
                tenantWhere(schema.branches, ctx),
                eq(schema.branches.id, member.branchId),
              ),
            );

          if (currentBranch?.isVirtual) {
            // Fase 173 (D-05/ADO-07, T-173-14-04): la sede de destino sale de
            // `input.branchId` (ya validado país/virtualidad arriba, pero NO
            // gimnasio). `assertBranchDelGimnasio` resuelve DENTRO de esta
            // misma tx y lanza "Sede no encontrada" (404, D-06 — jamás un
            // código de acceso denegado) si la sede es de otro gimnasio. Se
            // escribe `branch.id` (la fila YA resuelta), nunca el número crudo
            // del payload — mismo idioma que `users/service.ts:208`.
            const branch = await assertBranchDelGimnasio(
              ctx,
              input.branchId,
              tx,
            );
            await tx
              .update(schema.users)
              // Recategorización (0185): mover de sede virtual a física es un
              // cambio deliberado → 'manual' para la ventana del cron.
              .set({
                branchId: branch.id,
                branchUpdatedAt: new Date(),
                branchSource: "manual",
              })
              .where(
                and(
                  tenantWhere(schema.users, ctx),
                  eq(schema.users.id, userId),
                ),
              );

            this.log.info(
              {
                userId,
                fromBranchId: member.branchId,
                toBranchId: input.branchId,
              },
              "Auto-migrated member from virtual branch to subscription branch",
            );
          }
        }

        // Phase 112-02: program enrollment (linked + bundle) flows through
        // EnrollmentService. The single call covers both the
        // plan.linkedProgramId branch and the plan.grantsAllPrograms
        // (Foundation-excluded) bundle branch — driven internally by plan
        // flags. All writes share `tx` so rollback semantics are preserved.
        // Guarded by the plan flags so plans with neither binding (e.g.
        // pure-presencial plans without a linked program) skip the
        // enrollment chokepoint entirely — keeps test instantiations that
        // omit EnrollmentService working, and avoids spurious DI errors on
        // flows that have nothing to enroll.
        // Phase 156-03 (PLAN-03/D-07): project the plan's explicit program
        // list so enrollFromPlan can resolve all → list → nothing. The guard
        // gains `programIds.length > 0` so a list-only plan still enrolls.
        const planProgramIds = await this.getPlanProgramIds(ctx, plan.id, tx);
        if (
          plan.linkedProgramId ||
          plan.grantsAllPrograms ||
          planProgramIds.length > 0
        ) {
          await this.requireEnrollmentService().enrollFromPlan(
            userId,
            {
              id: plan.id,
              linkedProgramId: plan.linkedProgramId,
              grantsAllPrograms: plan.grantsAllPrograms,
              programIds: planProgramIds,
            },
            newSubscriptionId,
            tx,
          );
        }

        // Fase 194 D-07: cierre del remanente de los accesos de invitación en
        // la MISMA tx que la compra (rollback conjunto, T-194-19). `completed`
        // y NO una baja: no perdona deuda ni exige anular cobros. `end_date` y
        // `classes_remaining` quedan como estaban. Va antes del recompute para
        // que el status del usuario lo vea cerrado.
        // ME-06: si lo comprado arranca en el FUTURO no se cierran ya: se recortan
        // al día anterior al inicio (ver `invitation-access.ts`).
        if (
          invitationSubIdsToClose.length > 0 &&
          initialStatus === "scheduled"
        ) {
          await trimInvitationAccessEnd(
            ctx,
            userId,
            invitationSubIdsToClose,
            input.startDate,
            tx,
          );
          this.log.info(
            {
              userId,
              trimmedInvitationSubIds: invitationSubIdsToClose,
              newSubscriptionId,
              newPlanStartDate: input.startDate,
            },
            "invitaciones: accesos de invitación recortados al día previo al inicio del plan comprado (ME-06)",
          );
        } else if (invitationSubIdsToClose.length > 0) {
          // El recompute lo corre más abajo esta misma tx (recompute: false).
          await this.closeInvitationAccess(
            ctx,
            userId,
            invitationSubIdsToClose,
            tx,
            { recompute: false },
          );
          this.log.info(
            {
              userId,
              closedInvitationSubIds: invitationSubIdsToClose,
              newSubscriptionId,
            },
            "invitaciones: accesos de invitación cerrados por compra de plan (D-07)",
          );
        }

        // ── Recompute user.status (R5/D-01) ──
        // Final write inside the tx. Flips status to 'activo' (single source
        // of truth) and absorbs the Phase 102-07 trial-conversion logic.
        await this.recomputeUserStatus(ctx, userId, tx);

        // ── Atomic charge recording (Phase 107 D-10 / CHARGE-03) ──
        // Move the financial_transaction + balance write INSIDE the same tx
        // that persists the subscription. If applyDelta fails the entire
        // assignment rollbacks — no orphan subscription without a charge.
        //
        // Phase 146 (COBRO-03 / COBRO-04): cuando viene `appliedMiscChargeId`,
        // gestión imputa un cobro suelto pendiente del socio al alta. La
        // mecánica es anular ese advance + recrear un plan_charge con la MISMA
        // caja/monto/método del anticipo, en lugar del recordAssignmentCharge
        // default. AMBOS caminos son MUTUAMENTE EXCLUYENTES — ejecutar los dos
        // crearía un plan_charge duplicado (doble ingreso, crédito fantasma).
        let effectiveAmountReceived: number;
        if (input.appliedMiscChargeId !== undefined) {
          if (!this.transactionService) {
            throw new Error(
              "TransactionService no inyectado — imputación de cobro suelto requiere finance DI (phase 146)",
            );
          }

          // Leer el anticipo DENTRO de la tx. La lectura + el voidInfo posterior
          // comparten el handle, así un segundo intento concurrente encuentra
          // la fila ya anulada y revienta (T-146-09 atomicidad/race).
          const [advance] = await tx
            .select({
              id: schema.financialTransactions.id,
              memberId: schema.financialTransactions.memberId,
              amount: schema.financialTransactions.amount,
              currency: schema.financialTransactions.currency,
              paymentMethod: schema.financialTransactions.paymentMethod,
              cashRegisterId: schema.financialTransactions.cashRegisterId,
              kind: schema.financialTransactions.kind,
              validationStatus: schema.financialTransactions.validationStatus,
              voidedAt: schema.financialTransactions.voidedAt,
            })
            .from(schema.financialTransactions)
            // Fase 172 (T-172-07-03): el gimnasio PRIMERO. Sin este término, un
            // `appliedMiscChargeId` de otro gimnasio pasaba el guard de
            // pertenencia sólo si el socio coincidía — y aunque hoy la FK de
            // `memberId` lo hace improbable, el anticipo que se anula e imputa
            // sale de una tabla strict y no puede leerse sin nombrar el dueño.
            .where(
              and(
                tenantWhere(schema.financialTransactions, ctx),
                eq(schema.financialTransactions.id, input.appliedMiscChargeId),
              ),
            )
            .limit(1);

          // T-146-08: pertenencia + estado. Un anticipo de otro socio, ya
          // validado/anulado, o que no es advance_payment → 400 sin tocar nada.
          if (
            !advance ||
            advance.memberId !== userId ||
            advance.kind !== "advance_payment" ||
            advance.validationStatus !== "pendiente" ||
            advance.voidedAt !== null
          ) {
            throw new BadRequestError(
              "El cobro suelto no está disponible para imputar (no pertenece al socio, ya fue usado o no es un anticipo pendiente)",
            );
          }

          // COBRO-04 (T-146-10): excedente. Rechazar ANTES de anular nada — el
          // excedente lo maneja gestión aparte (no recreamos un plan_charge
          // menor que el anticipo ni perdemos plata).
          if (advance.amount > pricePaid) {
            throw new BadRequestError(
              "El cobro suelto excede el precio del plan; aplicá el excedente por separado",
            );
          }

          // (1) Anular el anticipo en ESTA tx. voidInTx re-chequea voidedAt y
          // revierte su efecto de balance (un cobro suelto no tiene links, así
          // que el balance del socio queda intacto).
          await this.transactionService.voidInTx(ctx, tx, advance.id, adminId, {
            reason: "Imputado al alta de plan",
          });

          // (2) Recrear el plan_charge con la caja/monto/método del anticipo,
          // vinculado a la nueva sub. Reemplaza al recordAssignmentCharge
          // default — nunca se ejecutan ambos.
          await this.recordAssignmentCharge(ctx, tx, {
            userId,
            subscriptionId: newSubscriptionId,
            planId: plan.id,
            planName: plan.name,
            planCurrency: plan.currency,
            chargeBase: pricePaid,
            amountReceived: advance.amount,
            paymentMethod: advance.paymentMethod,
            branchId: input.branchId,
            effectiveDate: input.startDate,
            adminId,
            flow: "assign",
            // Branch anticipo: la imputación usa la caja del anticipo
            // (advance.cashRegisterId), NO la sugerida del profe. Igual
            // forwardeamos recorderRole/idempotencyKey/createdMemberId para que
            // un alta de profe nazca PENDIENTE, dedup y grabe el alumno-nuevo.
            cashRegisterId: advance.cashRegisterId,
            recorderRole: input.recorderRole,
            idempotencyKey: input.idempotencyKey,
            createdMemberId: input.createdMemberId,
          });
          effectiveAmountReceived = advance.amount;
        } else {
          await this.recordAssignmentCharge(ctx, tx, {
            userId,
            subscriptionId: newSubscriptionId,
            planId: plan.id,
            planName: plan.name,
            planCurrency: plan.currency,
            chargeBase: pricePaid,
            amountReceived: input.amountReceived,
            paymentMethod: input.paymentMethod,
            branchId: input.branchId,
            effectiveDate: input.startDate,
            adminId,
            flow: "assign",
            // Phase 140/148 + CR-CAJA: alta de profe → nace PENDIENTE
            // (recorderRole), dedup (idempotencyKey) y alumno-nuevo grabado en el
            // charge (createdMemberId). cashRegisterId = solo el override de banco
            // (COBRO-04); undefined (cash) → create resuelve la caja efectivo desde
            // input.branchId (la sede del cobro). undefined en el path admin → sin
            // regresión.
            recorderRole: input.recorderRole,
            idempotencyKey: input.idempotencyKey,
            cashRegisterId: suggestedCajaId,
            createdMemberId: input.createdMemberId,
          });
          effectiveAmountReceived = input.amountReceived ?? pricePaid;
        }

        // Promesa de pago / modo de pago del saldo, si el alta dejó deuda.
        await this.applyDebtManagementOnCharge(ctx, tx, {
          userId,
          subscriptionId: newSubscriptionId,
          input,
          adminId,
        });

        // Fase 194 D-05/D-13 (T-194-53): el vínculo de descuento del invitado nace
        // CON el primer cobro pago de un plan con flag, en la MISMA tx.
        const linkedInviterId = await materializeSettlementLink(
          this.chargeEffectsDeps(),
          tx,
          ctx,
          settlement,
          userId,
        );

        // REQ-7 (Phase 111): forensic trail for plan_assigned (D-13 payload).
        // Atomic with the subscription insert + charge — if either fails, the
        // audit row vanishes with the rest of the transaction.
        await auditLog.write(ctx, tx, {
          actorId: adminId,
          action: "plan_assigned",
          targetKind: "subscription",
          targetId: newSubscriptionId,
          payload: {
            subId: newSubscriptionId,
            planId: plan.id,
            branchId: input.branchId,
            pricePaid,
            paymentMethod: input.paymentMethod,
            hasChargeTx: effectiveAmountReceived > 0,
            startDate: input.startDate,
            endDate: endDateStr,
            // Phase 146 (T-146-11): rastro de la imputación. El void deja su
            // propio audit (transaction_voided); este flag liga el alta al
            // anticipo imputado.
            imputedFromMiscChargeId: input.appliedMiscChargeId ?? null,
          },
        });

        return {
          subscriptionId: newSubscriptionId,
          replacementCredits: credits,
          linkedInviterId,
        };
      });

    const subscription = await this.getSubscriptionById(ctx, subscriptionId);
    if (!subscription) {
      throw new Error("Failed to retrieve newly created subscription");
    }

    // Post-commit (ME-01): aviso al invitador, crédito de referidos, comisión y consumo de partner.
    await settleChargeSideEffects(this.chargeEffectsDeps(), ctx, {
      userId,
      subscriptionId: subscriptionId,
      pricePaid: pricePaid,
      settlement,
      partnerCandidate: partnerBenefitCandidate,
      columns: {
        referralDiscountPercent,
        referralDiscountAmount,
        partnerDiscountPercent,
        partnerDiscountAmount,
      },
      linkedInviterId,
    });

    this.log.info(
      {
        userId,
        planId: input.planId,
        subscriptionId,
        pricePaid,
        replacementCredits,
        adminId,
      },
      "Subscription assigned to member",
    );

    // SP pendiente de un lead al que se le carga la membresía (caso Sofía
    // Santana): se pasa a reserva del plan o se cancela, y se devuelve para
    // avisarle a gestión. Best-effort: el plan ya quedó asignado y cobrado,
    // un fallo acá no puede revertirlo — se loguea y gestión no ve el aviso.
    let trialBookings: TrialBookingChange[] = [];
    try {
      trialBookings = await resolvePendingTrialBookings(this.db, ctx, {
        userId,
        subscriptionId,
        actorId: adminId,
        today: todayDateString(),
      });
    } catch (err: unknown) {
      this.log.error(
        {
          err: err instanceof Error ? err.message : String(err),
          userId,
          subscriptionId,
        },
        "Failed to resolve pending trial bookings on assign",
      );
    }

    return { ...subscription, trialBookings };
  }

  /**
   * Replace a fixed-plan subscription's schedule slots.
   *
   * Cancels future bookings on the old slots, swaps the subscription_schedules
   * rows, regenerates bookings on the new slots from tomorrow to endDate, and
   * records an audit row. Today's booking on the old slot is preserved.
   */
  // Fase 174 (D-01/D-02): `ctx` primero — único call site (`routes.ts`, ya
  // con `assertTenant`). `getSubscriptionById` sigue crudo (FRONTERA 174-02:
  // lo comparten assignPlan/changePlan/renewSubscription).
  async changeFixedSchedules(
    ctx: TenantContext,
    subscriptionId: number,
    actorId: number,
    input: {
      scheduleIds: number[];
      reason?: string;
      /**
       * Optional per-slot start date overrides. When the admin picks a slot
       * that is full this week, the picker offers a deferred start (e.g.
       * "Disponible desde 2026-05-22"). If the admin accepts, the scheduleId
       * lands here and bookings for that slot are generated only from that
       * date onward — earlier weeks are skipped to avoid pushing the member
       * into a full slot.
       */
      scheduleStartDates?: Record<number, string>;
    },
  ): Promise<SubscriptionDetail> {
    const sub = await this.getSubscriptionById(ctx, subscriptionId);
    if (!sub) {
      throw new NotFoundError("Suscripcion no encontrada");
    }
    // Allow on the three "live" states: active (running today), scheduled
    // (paid in advance, hasn't started yet), and paused. Cancelled/expired
    // subs are historical — there are no future bookings to regenerate, so
    // editing their schedules has no operational effect and is rejected.
    if (
      sub.status !== "active" &&
      sub.status !== "scheduled" &&
      sub.status !== "paused"
    ) {
      throw new BadRequestError(
        "Solo se pueden cambiar turnos de suscripciones activas, programadas o pausadas",
      );
    }

    const [plan] = await this.db
      .select({
        bookingMode: schema.subscriptionPlans.bookingMode,
        planCategory: schema.subscriptionPlans.planCategory,
        classesPerWeek: schema.subscriptionPlans.classesPerWeek,
        multiBranch: schema.subscriptionPlans.multiBranch,
      })
      .from(schema.subscriptionPlans)
      .where(
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, sub.planId),
        ),
      );

    if (!plan) {
      throw new BadRequestError("Plan no encontrado");
    }
    if (plan.planCategory !== "presencial") {
      throw new BadRequestError(
        "Solo los planes presenciales usan turnos fijos",
      );
    }
    // Fixed plans require an exact count; flexible plans allow 0..classesPerWeek
    // as partial fixed anchors.
    if (plan.bookingMode === "fixed") {
      if (
        plan.classesPerWeek !== null &&
        input.scheduleIds.length !== plan.classesPerWeek
      ) {
        throw new BadRequestError(
          `Debes seleccionar exactamente ${plan.classesPerWeek} horarios. Seleccionaste ${input.scheduleIds.length}.`,
        );
      }
    } else {
      if (
        plan.classesPerWeek !== null &&
        input.scheduleIds.length > plan.classesPerWeek
      ) {
        throw new BadRequestError(
          `Podes elegir hasta ${plan.classesPerWeek} turnos fijos. Seleccionaste ${input.scheduleIds.length}.`,
        );
      }
    }

    // Validate the new schedule IDs: exist, active, branch policy, distinct days
    if (input.scheduleIds.length > 0) {
      await this.validateAnchorSet(ctx, input.scheduleIds, sub.branchId, plan);
    }

    const oldScheduleIds = sub.scheduleIds;
    const newSet = new Set(input.scheduleIds);
    const sameSet =
      oldScheduleIds.length === input.scheduleIds.length &&
      oldScheduleIds.every((id) => newSet.has(id));
    if (sameSet) {
      throw new BadRequestError(
        "Los turnos seleccionados son iguales a los actuales",
      );
    }

    // 1. Cancel future bookings on old slots (reads current subscription_schedules)
    if (this.bookingService) {
      await this.bookingService.cancelFutureBookings(ctx, subscriptionId);
    }

    // 2. Swap subscription_schedules rows (insert is skipped when the new set is empty)
    await this.db
      .delete(schema.subscriptionSchedules)
      .where(
        and(
          tenantWhere(schema.subscriptionSchedules, ctx),
          eq(schema.subscriptionSchedules.subscriptionId, subscriptionId),
        ),
      );
    if (input.scheduleIds.length > 0) {
      await this.db.insert(schema.subscriptionSchedules).values(
        input.scheduleIds.map((scheduleId) =>
          tenantValues(ctx, {
            subscriptionId,
            scheduleId,
          }),
        ),
      );
    }

    // 3. Record audit trail
    await this.db.insert(schema.subscriptionScheduleChanges).values(
      tenantValues(ctx, {
        subscriptionId,
        actorId,
        oldScheduleIds,
        newScheduleIds: input.scheduleIds,
        reason: input.reason ?? null,
      }),
    );

    // 4. Regenerate future bookings on new slots starting today. Class
    //    hasn't happened yet — today is part of the "future" window when
    //    a member is changing slots. (Cancel step above already dropped
    //    today's old-slot booking.)
    if (this.bookingService && sub.endDate && input.scheduleIds.length > 0) {
      const today = new Date().toISOString().split("T")[0];
      if (today <= sub.endDate) {
        await this.bookingService.generateFixedBookings(
          ctx,
          subscriptionId,
          sub.userId,
          input.scheduleIds,
          today,
          sub.endDate,
          sub.branchId,
          input.scheduleStartDates,
        );
      }
    }

    this.log.info(
      {
        subscriptionId,
        actorId,
        oldScheduleIds,
        newScheduleIds: input.scheduleIds,
      },
      "Fixed subscription schedules changed",
    );

    const updated = await this.getSubscriptionById(ctx, subscriptionId);
    return updated!;
  }

  /**
   * Edit a subscription's startDate. Shifts endDate rigidly by the same
   * number of days (so compensated days, resumed pauses and prorated periods
   * keep their length), transitions status (scheduled ↔ active) when the new
   * startDate crosses today, syncs bookings for fixed/anchored presencial
   * subs, and recomputes the member's user.status. Money is never touched.
   *
   * Guards:
   * - Sub must be in active / paused / scheduled (not editable once
   *   cancelled / expired / completed / changed).
   * - newStartDate must fall within the same window as assignPlan.
   * - Cannot move startDate past an existing attendance — would orphan
   *   the attended class outside the new sub range.
   * - The new range cannot be already over (would expire on the spot).
   * - The new range cannot overlap another live sub of the same plan group
   *   (same criterion as assignPlan). Exception: when a running sub moves
   *   forward, its scheduled renewal is shifted with it instead of blocking
   *   (`shiftScheduledSuccessors`, same as compensateDays).
   */
  // Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO, solo para reenviar a
  // `recomputeUserStatus` (el compilador nombró este call site al migrar el
  // helper).
  async editSubscriptionStartDate(
    ctx: TenantContext,
    subscriptionId: number,
    newStartDate: string,
    actorId: number,
  ): Promise<
    SubscriptionDetail & { scheduledRenewalShifts?: ScheduledRenewalShift[] }
  > {
    const sub = await this.getSubscriptionById(ctx, subscriptionId);
    if (!sub) {
      throw new NotFoundError("Suscripcion no encontrada");
    }

    const editableStatuses: SubscriptionStatus[] = [
      "active",
      "paused",
      "scheduled",
    ];
    if (!editableStatuses.includes(sub.status as SubscriptionStatus)) {
      throw new BadRequestError(
        "Solo se pueden editar fechas de suscripciones activas, pausadas o programadas",
      );
    }

    assertStartDateWithinLimits(newStartDate);

    if (newStartDate === sub.startDate) {
      throw new BadRequestError(
        "La nueva fecha de inicio es igual a la actual",
      );
    }

    // Block when an attendance would fall before the new startDate. We
    // only consider attendances that already lived inside this sub's
    // original range — older sessions belonged to a previous sub.
    const attendanceConflict = await this.db
      .select({ id: schema.attendance.id })
      .from(schema.attendance)
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, sub.userId),
          sql`${schema.attendance.sessionDate} >= ${sub.startDate}`,
          sql`${schema.attendance.sessionDate} < ${newStartDate}`,
          // Fase 204 D-18: las visitas Wellhub van por separado del plan
          notWellhubAttendanceSql(),
        ),
      )
      .limit(1);

    if (attendanceConflict.length > 0) {
      throw new BadRequestError(
        "El alumno ya tiene asistencias registradas dentro del rango actual; no se puede mover la fecha de inicio más adelante",
      );
    }

    const [plan] = await this.db
      .select({
        durationDays: schema.subscriptionPlans.durationDays,
        isTrial: schema.subscriptionPlans.isTrial,
        planCategory: schema.subscriptionPlans.planCategory,
      })
      .from(schema.subscriptionPlans)
      .where(
        and(
          tenantWhere(schema.subscriptionPlans, ctx),
          eq(schema.subscriptionPlans.id, sub.planId),
        ),
      );

    if (!plan) {
      throw new BadRequestError("Plan no encontrado");
    }

    // Corrimiento RÍGIDO: el vencimiento se mueve los mismos días que el
    // inicio. Recalcularlo con `durationDays` borraba los días compensados o de
    // pausa y estiraba a un mes completo las prorrateadas. Es también lo que
    // muestra el diálogo del admin antes de guardar.
    const previousEndDate = sub.endDate;
    const newEndDate = previousEndDate
      ? addDaysToDateString(
          previousEndDate,
          daysBetween(sub.startDate, newStartDate),
        )
      : addDaysToDateString(newStartDate, plan.durationDays);

    const today = todayDateString();
    // Paused subs stay paused — only the date window shifts. For active /
    // scheduled subs, the status follows the new startDate vs today.
    const newStatus: SubscriptionStatus =
      sub.status === "paused"
        ? "paused"
        : newStartDate > today
          ? "scheduled"
          : "active";

    if (newEndDate < today) {
      throw new BadRequestError(
        `Con esa fecha de inicio la membresía ya estaría vencida (vencería el ${formatDateAr(newEndDate)})`,
      );
    }

    const siblings = (await this.listLiveInGroup(ctx, sub)).filter(
      // Un acceso de invitación vigente no compite con un plan real (D-07).
      (other) => isInvitationPlan(plan) || !isInvitationPlan(other),
    );
    const overlapping = siblings.find(
      (other) =>
        // La renovación programada de una vigente no bloquea: se corre abajo.
        (other.status !== "scheduled" || sub.status === "scheduled") &&
        other.startDate < newEndDate &&
        (other.endDate === null || other.endDate > newStartDate),
    );
    if (overlapping) {
      throw new BadRequestError(
        `Las nuevas fechas se superponen con otra membresía del alumno (${overlapping.planName}, del ${formatDateAr(overlapping.startDate)}${overlapping.endDate ? ` al ${formatDateAr(overlapping.endDate)}` : ", sin vencimiento"})`,
      );
    }

    const previousStartDate = sub.startDate;
    const previousStatus = sub.status;

    // Rastro en la ficha: mover la fecha ya no pasa por cancelar + recargar,
    // así que la nota es lo que conserva la historia (quién, cuándo, de qué
    // fecha a cuál). Misma tx que el update para no dejar una sin la otra.
    let noteContent = `Fecha de inicio movida del ${formatDateAr(previousStartDate)} al ${formatDateAr(newStartDate)}. Vence el ${formatDateAr(newEndDate)}.`;

    let renewalShifts: ScheduledRenewalShift[] = [];
    await this.db.transaction(async (tx) => {
      await tx
        .update(schema.subscriptions)
        .set({
          startDate: newStartDate,
          endDate: newEndDate,
          status: newStatus,
        })
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, subscriptionId),
          ),
        );

      // La vigente ahora termina después: su renovación programada corre con
      // ella (misma tx, nunca quedan solapadas).
      if (sub.status !== "scheduled") {
        renewalShifts = await this.shiftScheduledSuccessors(
          ctx,
          tx,
          sub,
          newEndDate,
        );
        if (renewalShifts.length > 0) {
          noteContent += ` La renovación programada ahora empieza el ${formatDateAr(renewalShifts[0].newStartDate)}.`;
        }
      }

      await tx.insert(schema.memberNotes).values(
        tenantValues(ctx, {
          userId: sub.userId,
          authorId: actorId,
          content: noteContent,
        }),
      );

      await this.recomputeUserStatus(ctx, sub.userId, tx);
    });

    // Turnos fijos. Las reservas se atan por socio + horario + fecha (`bookings`
    // no tiene subscription_id): al liberar turnos de esta sub también caen los
    // de otra del grupo que comparta horario, por eso se resiembran después.
    if (
      this.bookingService &&
      sub.scheduleIds.length > 0 &&
      newStatus !== "paused"
    ) {
      let releasedThrough: string | undefined;
      let released = true;
      if (sub.status === "active" && newStatus === "active") {
        // Sigue vigente: hoy en adelante ya estaba cubierto, solo cambia la
        // cola. No se tocan las demás reservas (respeta las que el alumno
        // canceló a mano).
        if (previousEndDate && newEndDate < previousEndDate) {
          const vacatedFrom = addDaysToDateString(newEndDate, 1);
          await cancelBookingsInRange(
            ctx,
            this.db,
            this.log,
            subscriptionId,
            vacatedFrom,
            previousEndDate,
          );
          releasedThrough = previousEndDate;
        } else {
          released = false;
          const tailFrom = previousEndDate
            ? addDaysToDateString(previousEndDate, 1)
            : today;
          await populateBookings(ctx, this.db, this.log, subscriptionId, {
            fromDate: tailFrom > today ? tailFrom : today,
          });
        }
      } else {
        // Cruza hoy (programada ↔ activa) o sigue programada: se rehace todo
        // el rango futuro, sembrando desde el nuevo inicio.
        await this.bookingService.cancelFutureBookings(ctx, subscriptionId);
        await this.bookingService.generateFixedBookings(
          ctx,
          subscriptionId,
          sub.userId,
          sub.scheduleIds,
          newStartDate > today ? newStartDate : today,
          newEndDate,
          sub.branchId,
        );
      }

      if (released) {
        const shiftedIds = new Set(renewalShifts.map((r) => r.subscriptionId));
        for (const other of siblings) {
          if (other.status === "paused" || shiftedIds.has(other.id)) continue;
          await populateBookings(ctx, this.db, this.log, other.id, {
            fromDate: other.startDate > today ? other.startDate : today,
            throughDate:
              releasedThrough &&
              (other.endDate === null || releasedThrough < other.endDate)
                ? releasedThrough
                : undefined,
          });
        }
      }
    }
    await this.syncBookingsAfterShift(ctx, subscriptionId, renewalShifts);

    this.log.info(
      {
        subscriptionId,
        userId: sub.userId,
        actorId,
        previousStartDate,
        newStartDate,
        previousEndDate,
        newEndDate,
        previousStatus,
        newStatus,
        renewalShifts,
      },
      "Subscription start date edited",
    );

    const updated = await this.getSubscriptionById(ctx, subscriptionId);
    if (!updated) throw new Error("Failed to retrieve updated subscription");
    return renewalShifts.length > 0
      ? { ...updated, scheduledRenewalShifts: renewalShifts }
      : updated;
  }

  /**
   * Las demás subs vivas (activa, pausada o programada) del mismo socio y mismo
   * grupo de planes que `sub`, con lo necesario para detectar superposición.
   */
  private async listLiveInGroup(
    ctx: TenantContext,
    sub: Pick<
      SubscriptionDetail,
      "id" | "userId" | "planCategory" | "specialLine"
    >,
  ) {
    return this.db
      .select({
        id: schema.subscriptions.id,
        status: schema.subscriptions.status,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
        planName: schema.subscriptionPlans.name,
        isTrial: schema.subscriptionPlans.isTrial,
        planCategory: schema.subscriptionPlans.planCategory,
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
          eq(schema.subscriptions.userId, sub.userId),
          inArray(schema.subscriptions.status, [
            "active",
            "paused",
            "scheduled",
          ]),
          ne(schema.subscriptions.id, sub.id),
          samePlanGroupCondition(sub),
        ),
      )
      .orderBy(
        asc(schema.subscriptions.startDate),
        asc(schema.subscriptions.id),
      );
  }

  /**
   * Cron entrypoint — flips every scheduled sub whose startDate has arrived
   * to 'active' and recomputes the owning member's user.status. Handles
   * standalone scheduled subs (created via assignPlan with future startDate)
   * as well as scheduled successors created by change-plan / renewal.
   *
   * Fase 173 (D-05/D-13): `ctx` PRIMERO — ya lo resuelve el llamador
   * (`auto-resume-pauses.ts`, `runAutoResumePausesForTenant`, D-01/CON-04 de la
   * 169). Tener `ctx` disponible en el cuerpo del job NO era lo mismo que
   * usarlo (trampa (a)): el barrido de "due" es ahora POR GIMNASIO, y
   * `activateScheduledSub` recibe el mismo `ctx` para resolver la sede del
   * ancla con `assertBranchDelGimnasio` (T-173-14-04).
   */
  async activateDueScheduledSubs(ctx: TenantContext): Promise<number> {
    const today = todayDateString();
    const due = await this.db
      .select({
        id: schema.subscriptions.id,
        userId: schema.subscriptions.userId,
      })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.status, "scheduled"),
          sql`${schema.subscriptions.startDate} <= ${today}`,
        ),
      );

    for (const row of due) {
      await this.activateScheduledSub(ctx, row.id);
      await this.recomputeUserStatus(ctx, row.userId, this.db);
    }

    return due.length;
  }

  /**
   * Bulk auto-expire: find every user with an active subscription past its
   * end date and run the per-user expire path for each. The per-user
   * autoExpireSubscriptions already handles scheduled-successor activation,
   * enrollment teardown and recomputeUserStatus, so this just fans it out.
   *
   * Complements the "expire on read" pattern: without a daily sweep,
   * users.status stays stale (e.g. 'activo' for a lapsed member) for every
   * consumer that reads the column directly — the admin members-list status
   * filter, analytics, the member app — until someone opens that member's
   * detail. Returns the number of users processed. Invoked by the daily cron.
   */
  async autoExpireDueSubscriptions(): Promise<number> {
    const today = todayDateString();
    // T-174-06-A (D-07): este barrido es DELIBERADAMENTE cross-tenant — recorre
    // TODOS los gimnasios en una sola query (el job que lo invoca ya itera
    // tenants a nivel de LOOP, no de query, ver auto-resume-pauses.ts). El
    // comentario TS de acá exime al LINT (ancla AST); el MISMO tag se repite
    // EMBEBIDO en el fragmento `sql` de abajo porque el sentinel solo lee el
    // texto del SQL de runtime, nunca comentarios de fuente (convención 173,
    // ver auth/routes.ts). Única excepción formalizada del camino D-07 —
    // `autoExpireSubscriptions` (llamado por fila con `ctx = null`) usa Pattern
    // D en sus propias lecturas.
    /* tenant-safe: barrido cron genuinamente cross-tenant — auto-expire recorre todos los gimnasios, el job itera tenants a nivel de loop no de query */
    const due = await this.db
      .select({ userId: schema.subscriptions.userId })
      .from(schema.subscriptions)
      .where(
        and(
          sql`/* tenant-safe: barrido cron genuinamente cross-tenant — auto-expire recorre todos los gimnasios, el job itera tenants a nivel de loop no de query */ ${eq(schema.subscriptions.status, "active")}`,
          sql`${schema.subscriptions.endDate} < ${today}`,
        ),
      )
      .groupBy(schema.subscriptions.userId);

    for (const row of due) {
      // Fase 174-06 (D-07): `ctx=null` acá es DELIBERADO — este barrido lee
      // `subscriptions` sin `tenantWhere` (todos los tenants a la vez, ver el
      // `where` de arriba) porque es genuinamente cross-tenant. Con `null`,
      // `autoExpireSubscriptions` usa Pattern D (`isNotNull`) en sus lecturas
      // propias en vez de forzar un ctx per-tenant inexistente acá.
      await this.autoExpireSubscriptions(null, row.userId);
    }

    return due.length;
  }

  /**
   * List schedule-change audit entries for a subscription (newest first).
   *
   * Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO. El `LEFT JOIN` a
   * `users` lleva `tenantWhere` en el `ON` (nunca en el `WHERE`, que
   * convertiría el LEFT en INNER y borraría en silencio las filas cuyo actor
   * no matchee — mordida (2.3) del mapa de patrones).
   */
  async listScheduleChanges(
    ctx: TenantContext,
    subscriptionId: number,
  ): Promise<import("./types").SubscriptionScheduleChangeEntry[]> {
    const rows = await this.db
      .select({
        id: schema.subscriptionScheduleChanges.id,
        subscriptionId: schema.subscriptionScheduleChanges.subscriptionId,
        actorId: schema.subscriptionScheduleChanges.actorId,
        actorFirstName: schema.users.firstName,
        actorLastName: schema.users.lastName,
        oldScheduleIds: schema.subscriptionScheduleChanges.oldScheduleIds,
        newScheduleIds: schema.subscriptionScheduleChanges.newScheduleIds,
        reason: schema.subscriptionScheduleChanges.reason,
        createdAt: schema.subscriptionScheduleChanges.createdAt,
      })
      .from(schema.subscriptionScheduleChanges)
      .leftJoin(
        schema.users,
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, schema.subscriptionScheduleChanges.actorId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.subscriptionScheduleChanges, ctx),
          eq(schema.subscriptionScheduleChanges.subscriptionId, subscriptionId),
        ),
      )
      .orderBy(desc(schema.subscriptionScheduleChanges.createdAt));

    return rows.map((r) => ({
      id: r.id,
      subscriptionId: r.subscriptionId,
      actorId: r.actorId,
      actorName:
        [r.actorFirstName, r.actorLastName].filter(Boolean).join(" ") || null,
      oldScheduleIds: r.oldScheduleIds ?? [],
      newScheduleIds: r.newScheduleIds ?? [],
      reason: r.reason,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  /**
   * Pause an active subscription. Optionally schedule auto-resume on pauseEndDate.
   * If pauseEndDate is omitted, pause is open-ended (manual resume only).
   *
   * Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO. El único uso es reenviarlo
   * a `getMemberSubscription`, que ahora lo exige — el compilador nombró este
   * call site.
   */
  async pauseSubscription(
    ctx: TenantContext,
    userId: number,
    pauseEndDate?: string,
  ): Promise<SubscriptionDetail> {
    const sub = await this.getMemberSubscription(ctx, userId);
    if (!sub) {
      throw new NotFoundError("No se encontro suscripcion activa");
    }
    if (sub.status !== "active") {
      throw new BadRequestError("Solo se pueden pausar suscripciones activas");
    }

    if (pauseEndDate !== undefined) {
      const today = new Date().toISOString().split("T")[0];
      if (pauseEndDate <= today) {
        throw new BadRequestError(
          "La fecha de reanudacion debe ser posterior a hoy",
        );
      }
    }

    // ── Atomic pause (Phase 103 D-16, defensive) ──
    // paused counts as active for status purposes (R5: "active/paused"), so
    // recomputeUserStatus is a no-op transition here, but consistency
    // matters: the tx ensures any future status-affecting change in this
    // path stays atomic.
    await this.db.transaction(async (tx) => {
      await tx
        .update(schema.subscriptions)
        .set({
          status: "paused",
          pausedAt: new Date(),
          pauseEndDate: pauseEndDate ?? null,
        })
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, sub.id),
          ),
        );

      // Phase 112 D-16: cascade pause to all active enrollments tied to this
      // sub (every source: plan_linked, plan_bundle, admin_addon). Closes
      // the pre-Phase-112 gap where pauseSubscription left enrollments
      // in 'active' state. Runs inside the existing tx so a failure rolls
      // back the sub status update. Soft DI: when EnrollmentService is not
      // injected (legacy direct-instantiation tests), skip the cascade —
      // pre-Phase-112 behavior is preserved (Rule 3, mirrors Plan 02
      // optional-DI policy).
      if (this.enrollmentService) {
        await this.enrollmentService.pauseForSubscription(sub.id, tx);
      }

      await this.recomputeUserStatus(ctx, userId, tx);
    });

    // Cancel all future reservations for this sub's fixed slots. Schedules
    // (subscription_schedules) stay intact so resume can auto-regenerate.
    if (this.bookingService) {
      await this.bookingService.cancelFutureBookings(ctx, sub.id);
      // La renovación programada del mismo grupo queda en espera mientras la
      // vigente está pausada: sus turnos fijos futuros también se liberan
      // (cancelFutureBookings(sub) ya se llevó los que comparten horario) y se
      // regeneran al reanudar, con las fechas corridas.
      for (const successor of await this.listScheduledInGroup(ctx, sub)) {
        await this.bookingService.cancelFutureBookings(ctx, successor.id);
      }
    }

    const updated = await this.getSubscriptionById(ctx, sub.id);
    if (!updated) throw new Error("Failed to retrieve updated subscription");

    this.log.info(
      { userId, subscriptionId: sub.id, pauseEndDate: pauseEndDate ?? null },
      "Subscription paused",
    );
    return updated;
  }

  /**
   * Resume a paused subscription. Extends endDate by the paused duration.
   */
  // Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO, solo para reenviar a
  // `recomputeUserStatus`.
  async resumeSubscription(
    ctx: TenantContext,
    userId: number,
  ): Promise<SubscriptionDetail> {
    const sub = await this.getActivePausedSubscriptionRaw(ctx, userId);
    if (!sub) {
      throw new NotFoundError("No se encontro suscripcion pausada");
    }
    if (sub.status !== "paused") {
      throw new BadRequestError(
        "Solo se pueden reanudar suscripciones pausadas",
      );
    }
    if (!sub.pausedAt) {
      throw new BadRequestError("La suscripcion no tiene fecha de pausa");
    }

    // Calculate paused duration and extend end date
    const pausedAt = new Date(sub.pausedAt);
    const now = new Date();
    const pausedMs = now.getTime() - pausedAt.getTime();
    const pausedDays = Math.ceil(pausedMs / (1000 * 60 * 60 * 24));

    let newEndDate: string | null = null;
    if (sub.endDate) {
      const endDate = new Date(sub.endDate);
      endDate.setDate(endDate.getDate() + pausedDays);
      newEndDate = endDate.toISOString().split("T")[0];
    }

    const updateData: Partial<typeof schema.subscriptions.$inferInsert> = {
      status: "active",
      resumedAt: new Date(),
      pausedAt: null,
      pauseEndDate: null,
    };
    if (newEndDate) {
      updateData.endDate = newEndDate;
    }

    // ── Atomic resume (Phase 103 D-16, defensive) ──
    // paused→active doesn't change user.status (already 'activo'), but the
    // recomputeUserStatus call inside the tx keeps the invariant explicit.
    let renewalShifts: ScheduledRenewalShift[] = [];
    await this.db.transaction(async (tx) => {
      await tx
        .update(schema.subscriptions)
        .set(updateData)
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, sub.id),
          ),
        );

      // La vigente extendió su vencimiento: la renovación programada del
      // mismo grupo corre con ella (misma tx, nunca quedan solapadas).
      if (newEndDate) {
        renewalShifts = await this.shiftScheduledSuccessors(
          ctx,
          tx,
          sub,
          newEndDate,
        );
      }

      // Phase 112 D-17: un-pause enrollments that were paused by this sub.
      // Cancelled / completed / expired rows are NOT resurrected — only the
      // last-paused state is reverted to active. Soft DI: when
      // EnrollmentService is not injected (legacy direct-instantiation
      // tests), skip the cascade (mirrors pauseSubscription + Plan 02
      // optional-DI policy).
      if (this.enrollmentService) {
        await this.enrollmentService.resumeForSubscription(sub.id, tx);
      }

      await this.recomputeUserStatus(ctx, userId, tx);
    });

    // Regenerate bookings for the resume window (today → endDate).
    // Pause cleared out future bookings; subscription_schedules stayed,
    // so we can auto-populate without asking the admin to re-set slots.
    // (External helper, not transaction-aware — kept on this.db.)
    await populateBookings(ctx, this.db, this.log, sub.id);

    // Renovación(es) programada(s): las corridas ya se resembraron; las que no
    // se movieron (hueco suficiente) también perdieron sus turnos en la pausa.
    await this.syncBookingsAfterShift(ctx, sub.id, renewalShifts);
    const movedIds = new Set(renewalShifts.map((r) => r.subscriptionId));
    const todayStr = todayDateString();
    for (const successor of await this.listScheduledInGroup(ctx, sub)) {
      if (movedIds.has(successor.id)) continue;
      await populateBookings(ctx, this.db, this.log, successor.id, {
        fromDate:
          successor.startDate > todayStr ? successor.startDate : todayStr,
      });
    }

    const updated = await this.getSubscriptionById(ctx, sub.id);
    if (!updated) throw new Error("Failed to retrieve updated subscription");

    this.log.info(
      {
        userId,
        subscriptionId: sub.id,
        pausedDays,
        newEndDate,
        renewalShifts,
      },
      "Subscription resumed",
    );
    return updated;
  }

  /**
   * Auto-resume paused subscriptions whose pauseEndDate has arrived.
   * Intended to be called by a daily cron job. Returns the number of
   * subscriptions resumed.
   *
   * Fase 173 (D-05/D-13): `ctx` PRIMERO — mismo idioma que
   * `activateDueScheduledSubs`, ya resuelto por el llamador
   * (`auto-resume-pauses.ts`, `runAutoResumePausesForTenant`).
   */
  async autoResumeDuePauses(ctx: TenantContext): Promise<number> {
    const today = new Date().toISOString().split("T")[0];

    const due = await this.db
      .select({ userId: schema.subscriptions.userId })
      .from(schema.subscriptions)
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.status, "paused"),
          sql`${schema.subscriptions.pauseEndDate} IS NOT NULL`,
          sql`${schema.subscriptions.pauseEndDate} <= ${today}`,
        ),
      );

    let resumed = 0;
    for (const row of due) {
      try {
        await this.resumeSubscription(ctx, row.userId);
        resumed += 1;
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error desconocido";
        this.log.error(
          { userId: row.userId, error: message },
          "Auto-resume failed for user",
        );
      }
    }

    if (resumed > 0) {
      this.log.info({ resumed, total: due.length }, "Auto-resume completed");
    }
    return resumed;
  }

  /** Renovaciones programadas del mismo socio y grupo de planes que `parent`. */
  private async listScheduledInGroup(
    ctx: TenantContext,
    parent: Pick<
      SubscriptionDetail,
      "id" | "userId" | "planCategory" | "specialLine"
    >,
  ): Promise<Array<{ id: number; startDate: string }>> {
    return this.db
      .select({
        id: schema.subscriptions.id,
        startDate: schema.subscriptions.startDate,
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
          eq(schema.subscriptions.userId, parent.userId),
          eq(schema.subscriptions.status, "scheduled"),
          ne(schema.subscriptions.id, parent.id),
          samePlanGroupCondition(parent),
        ),
      )
      .orderBy(
        asc(schema.subscriptions.startDate),
        asc(schema.subscriptions.id),
      );
  }

  /**
   * Invariante "la renovación nunca empieza antes de que termine la vigente":
   * cuando el `endDate` de la vigente P se corre (compensar días o reanudar
   * una pausa), cada renovación programada del mismo socio y mismo grupo de
   * planes pasa a empezar en `max(startDate, nuevoEndDate de P)`.
   *
   * Corrimiento RÍGIDO: si hay que moverla, `startDate` y `endDate` corren la
   * misma cantidad de días y la duración NO cambia (aunque la renovación haya
   * sido prorrateada a fin de mes: se conserva lo que el alumno pagó). Una
   * renovación con hueco suficiente no se mueve. Si hubiera varias del grupo
   * se encadenan en orden de inicio. Solo fechas: precio, cobros, saldos y
   * comisiones no se tocan. Corre en el `tx` del llamador.
   */
  private async shiftScheduledSuccessors(
    ctx: TenantContext,
    tx: TxHandle,
    parent: Pick<
      SubscriptionDetail,
      "id" | "userId" | "planCategory" | "specialLine"
    >,
    parentNewEndDate: string,
  ): Promise<ScheduledRenewalShift[]> {
    const successors = await tx
      .select({
        id: schema.subscriptions.id,
        startDate: schema.subscriptions.startDate,
        endDate: schema.subscriptions.endDate,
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
          eq(schema.subscriptions.userId, parent.userId),
          eq(schema.subscriptions.status, "scheduled"),
          ne(schema.subscriptions.id, parent.id),
          samePlanGroupCondition(parent),
        ),
      )
      .orderBy(
        asc(schema.subscriptions.startDate),
        asc(schema.subscriptions.id),
      );

    const shifts: ScheduledRenewalShift[] = [];
    let floor = parentNewEndDate;
    for (const succ of successors) {
      if (succ.startDate >= floor) {
        floor = succ.endDate ?? floor;
        continue;
      }
      const shiftedDays = daysBetween(succ.startDate, floor);
      const newEnd = succ.endDate
        ? addDaysToDateString(succ.endDate, shiftedDays)
        : null;
      await tx
        .update(schema.subscriptions)
        .set({ startDate: floor, endDate: newEnd })
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, succ.id),
          ),
        );
      shifts.push({
        subscriptionId: succ.id,
        prevStartDate: succ.startDate,
        prevEndDate: succ.endDate,
        newStartDate: floor,
        newEndDate: newEnd,
        shiftedDays,
      });
      floor = newEnd ?? floor;
    }
    return shifts;
  }

  /**
   * Turnos fijos después de correr renovaciones programadas. Las reservas se
   * atan por socio + horario + fecha (`bookings` NO tiene subscription_id), así
   * que: (1) en la franja que la renovación liberó solo se cancelan las
   * reservas de horarios que NO son de la vigente (los de la vigente quedan
   * vivos y ya los cubre `populateBookings` de P), y (2) se siembran las
   * reservas del nuevo período de la renovación (idempotente, INSERT IGNORE).
   * Fuera del tx del llamador: `populateBookings` usa `this.db`.
   */
  private async syncBookingsAfterShift(
    ctx: TenantContext,
    parentSubId: number,
    shifts: ScheduledRenewalShift[],
  ): Promise<void> {
    if (shifts.length === 0) return;
    const today = todayDateString();
    const parentSchedules = await this.db
      .select({ scheduleId: schema.subscriptionSchedules.scheduleId })
      .from(schema.subscriptionSchedules)
      .where(
        and(
          tenantWhere(schema.subscriptionSchedules, ctx),
          eq(schema.subscriptionSchedules.subscriptionId, parentSubId),
        ),
      );
    const excludeScheduleIds = parentSchedules.map((r) => r.scheduleId);

    for (const shift of shifts) {
      const vacatedFrom =
        shift.prevStartDate > today ? shift.prevStartDate : today;
      const vacatedTo = addDaysToDateString(shift.newStartDate, -1);
      if (vacatedFrom <= vacatedTo) {
        await cancelBookingsInRange(
          ctx,
          this.db,
          this.log,
          shift.subscriptionId,
          vacatedFrom,
          vacatedTo,
          { excludeScheduleIds },
        );
      }
      await populateBookings(ctx, this.db, this.log, shift.subscriptionId, {
        fromDate: shift.newStartDate > today ? shift.newStartDate : today,
      });
    }
  }

  /**
   * Compensate untrained days (pausa retroactiva o congelamiento futuro).
   *
   * Reception use cases:
   * - Past range: a member missed classes (trip, injury) but never asked
   *   for a pause in time — by the time they're back, pauseSubscription
   *   is useless (it only pauses from today onward and cancels future
   *   bookings, the opposite of what's needed).
   * - Future range: the member announces today an absence that hasn't
   *   started yet ("me voy de viaje del 20 al 30") and reception wants to
   *   register it on the spot. The sub stays active; fixed-slot bookings
   *   inside the future range are cancelled so they release capacity.
   *
   * Effect: endDate += days in [fromDate, toDate] (inclusive), bookings
   * for the extended tail regenerate via populateBookings (idempotent),
   * bookings inside the future part of the range get cancelled AFTER the
   * populate (populate reactivates 'cancelado' rows via ON DUPLICATE KEY,
   * so order matters), and pausedAt/resumedAt stay untouched (those
   * describe live pauses only).
   *
   * Guards:
   * - Sub must be active with a concrete endDate.
   * - Range must be inside the sub's period (past, future or mixed).
   * - Reason is mandatory (audit trail).
   * - Attendance inside the range blocks (the member DID train those days
   *   — same pattern as editSubscriptionStartDate).
   * - A scheduled renewal does NOT block (cambio 2026-12): it chains from
   *   the current endDate, so it is shifted rigidly by the same days inside
   *   the same transaction (`shiftScheduledSuccessors`). Money untouched.
   *
   * Writes one audit_log row (action='days_compensated') inside the same
   * transaction as the endDate update.
   */
  async compensateDays(
    ctx: TenantContext,
    subscriptionId: number,
    input: { fromDate: string; toDate: string; reason: string },
    actorId: number,
  ): Promise<
    SubscriptionDetail & { scheduledRenewalShifts?: ScheduledRenewalShift[] }
  > {
    const sub = await this.getSubscriptionById(ctx, subscriptionId);
    if (!sub) {
      throw new NotFoundError("Suscripcion no encontrada");
    }

    if (sub.status !== "active") {
      throw new BadRequestError(
        "Solo se pueden compensar días de suscripciones activas",
      );
    }
    if (!sub.endDate) {
      throw new BadRequestError(
        "La suscripcion no tiene fecha de vencimiento definida",
      );
    }

    const reason = input.reason?.trim();
    if (!reason) {
      throw new BadRequestError("El motivo es obligatorio");
    }

    const { fromDate, toDate } = input;
    if (fromDate > toDate) {
      throw new BadRequestError(
        "La fecha Desde debe ser anterior o igual a la fecha Hasta",
      );
    }

    if (fromDate < sub.startDate || toDate > sub.endDate) {
      throw new BadRequestError(
        "El rango a compensar debe estar dentro del período de la suscripción",
      );
    }

    // The member trained inside the range → those days weren't missed.
    // Same guard pattern as editSubscriptionStartDate.
    const attendanceConflict = await this.db
      .select({ id: schema.attendance.id })
      .from(schema.attendance)
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, sub.userId),
          sql`${schema.attendance.sessionDate} >= ${fromDate}`,
          sql`${schema.attendance.sessionDate} <= ${toDate}`,
          // Fase 204 D-18: las visitas Wellhub van por separado del plan
          notWellhubAttendanceSql(),
        ),
      )
      .limit(1);

    if (attendanceConflict.length > 0) {
      throw new BadRequestError(
        "El alumno tiene asistencias registradas dentro del rango a compensar",
      );
    }

    const daysCredited = daysBetween(fromDate, toDate) + 1;
    const newEndDateObj = new Date(sub.endDate);
    newEndDateObj.setDate(newEndDateObj.getDate() + daysCredited);
    const newEndDate = newEndDateObj.toISOString().split("T")[0];
    const prevEndDate = sub.endDate;

    let renewalShifts: ScheduledRenewalShift[] = [];
    await this.db.transaction(async (tx) => {
      await tx
        .update(schema.subscriptions)
        .set({ endDate: newEndDate })
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, subscriptionId),
          ),
        );

      // Invariante: la renovación programada nunca empieza antes de que
      // termine la vigente. Mismo tx que el endDate para que nunca queden
      // solapadas.
      renewalShifts = await this.shiftScheduledSuccessors(
        ctx,
        tx,
        sub,
        newEndDate,
      );

      await auditLog.write(ctx, tx, {
        actorId,
        action: "days_compensated",
        targetKind: "subscription",
        targetId: subscriptionId,
        payload: {
          subId: subscriptionId,
          fromDate,
          toDate,
          daysCredited,
          prevEndDate,
          newEndDate,
          ...(renewalShifts.length > 0 ? { renewalShifts } : {}),
        },
        reason,
      });
    });

    // Seed bookings for the extended tail. Idempotent (INSERT IGNORE), so
    // already-materialized future bookings stay put. (External helper, not
    // transaction-aware — kept on this.db, same as resumeSubscription.)
    await populateBookings(ctx, this.db, this.log, subscriptionId);
    await this.syncBookingsAfterShift(ctx, subscriptionId, renewalShifts);

    // Frozen future days: the member announced they won't attend, so their
    // fixed-slot reservations inside the range must release capacity. Runs
    // AFTER populateBookings — populate reactivates 'cancelado' rows via
    // ON DUPLICATE KEY UPDATE, so the inverse order would undo this.
    const today = todayDateString();
    if (toDate >= today) {
      await cancelBookingsInRange(
        ctx,
        this.db,
        this.log,
        subscriptionId,
        fromDate > today ? fromDate : today,
        toDate,
      );
    }

    const updated = await this.getSubscriptionById(ctx, subscriptionId);
    if (!updated) throw new Error("Failed to retrieve updated subscription");

    this.log.info(
      {
        subscriptionId,
        actorId,
        fromDate,
        toDate,
        daysCredited,
        prevEndDate,
        newEndDate,
        renewalShifts,
      },
      "Subscription days compensated",
    );
    return renewalShifts.length > 0
      ? { ...updated, scheduledRenewalShifts: renewalShifts }
      : updated;
  }

  /**
   * Cancel an active or paused subscription.
   * Also cancels any scheduled (early-renewed) subscription for this member.
   *
   * Phase 111 (REQ-3): refuses to cancel when there are non-voided charge
   * transactions linked to the sub. Admin must use TransactionService.void
   * (Detalle Financiero → Anular) on each tx first, then retry the cancel.
   * The structured error body (code: 'SUB_HAS_ACTIVE_TRANSACTIONS' + details
   * with transactionIds, totalAmount, currency) is JSON-encoded into
   * BadRequestError.message and unwrapped at the route layer.
   *
   * Phase 111 (REQ-7 / D-13): writes one audit_log row with
   * action='subscription_cancelled' inside the same db.transaction. Atomic
   * with the status mutation — if the tx rolls back, the audit row vanishes.
   *
   * `actorId` (Phase 111): JWT-authenticated principal sourced at the route
   * layer (request.user.userId). All callers MUST pass it explicitly so the
   * audit row records the real actor (T-111-14 mitigation).
   *
   * Fase 172 (ADO-01) — el `ctx` YA BAJA (plan 172-08). El parámetro se agregó
   * en el plan 172-07 sin usarse todavía; ahora viaja a `_cancelSubscription`,
   * que es donde viven las dos queries de tablas strict del camino de
   * cancelación (el guard de cobros vivos sobre `transaction_links` y el
   * colapso de deuda fantasma sobre `balances`). Las dos las nombran.
   */
  async cancelSubscription(
    ctx: TenantContext,
    userId: number,
    actorId: number,
    notes?: string | null,
    subscriptionId?: number,
  ): Promise<SubscriptionDetail> {
    // If subscriptionId is provided the admin is targeting a specific sub
    // (e.g., the scheduled renewal of caso Pomilio, where the active membership
    // must NOT be touched). Otherwise fall back to the "current" sub
    // (active/paused preferred) — the legacy behaviour for callers that
    // don't yet pass the id.
    let sub: SubscriptionDetail | null;
    if (subscriptionId !== undefined) {
      const all = await this.getMemberSubscriptions(ctx, userId);
      sub = all.find((s) => s.id === subscriptionId) ?? null;
      if (!sub) {
        throw new NotFoundError(
          "No se encontro la suscripcion indicada para este alumno",
        );
      }
    } else {
      sub = await this.getMemberSubscription(ctx, userId);
      if (!sub) {
        throw new NotFoundError(
          "No se encontro suscripcion activa, pausada o programada",
        );
      }
    }

    // ── Atomic cancel (Phase 103 D-16, R6) ──
    // Public entry point: open the db.transaction and delegate the mutations
    // to _cancelSubscription(tx, ...) so the cancel + scheduled-successor
    // cascade + phantom-debt collapse + enrollment teardown + status recompute
    // + audit row are atomic. Phase 137: void(keepMembershipActive=false)
    // reuses _cancelSubscription against ITS OWN tx (skipActiveChargesGuard).
    const resolvedSubId = sub.id;
    await this.db.transaction(async (tx) => {
      await this._cancelSubscription(
        ctx,
        tx,
        userId,
        actorId,
        notes,
        resolvedSubId,
        {
          skipActiveChargesGuard: false,
        },
      );
    });

    // Cancel all future bookings for fixed-plan subscriptions (external
    // helper, not transaction-aware — Rule 4 / WARNING 9 keeps it on this.db).
    if (this.bookingService) {
      await this.bookingService.cancelFutureBookings(ctx, resolvedSubId);
    }

    const updated = await this.getSubscriptionById(ctx, resolvedSubId);
    if (!updated) throw new Error("Failed to retrieve updated subscription");

    this.log.info(
      { userId, subscriptionId: resolvedSubId },
      "Subscription cancelled",
    );
    return updated;
  }

  /**
   * Phase 137 (VAL-06 / T-137-13): atomic subscription-cancel PRIMITIVE that
   * operates against the CALLER's tx handle (mirror of _void(tx,...)). The
   * public cancelSubscription() wraps it in this.db.transaction; void()
   * invokes it inside the void's own tx so the charge soft-void + the sub
   * cancellation commit/roll back together.
   *
   * `opts.skipActiveChargesGuard` (set ONLY by void()): bypass the
   * SUB_HAS_ACTIVE_TRANSACTIONS guard, because the live charge that would
   * otherwise block the cancel is already soft-voided in this same tx. For
   * every existing caller it stays false → identical behaviour.
   *
   * Resolves the target sub via a tx-scoped select (no this.db reads inside
   * the caller's tx) and enforces the active/paused/scheduled precondition.
   *
   * PUBLIC by necessity (not by intent): TransactionService.void() reaches it
   * structurally via the SubscriptionCanceller interface, and TS private
   * members can't satisfy a public interface member. The `_` prefix marks it
   * INTERNAL — call cancelSubscription() (the public wrapper) from app code;
   * only void()'s keepMembershipActive=false branch should invoke this directly.
   */
  async _cancelSubscription(
    ctx: TenantContext,
    tx: TxHandle,
    userId: number,
    actorId: number,
    notes: string | null | undefined,
    subscriptionId: number,
    opts: { skipActiveChargesGuard?: boolean },
  ): Promise<void> {
    // tx-scoped lookup of the target sub (id/userId/status) — avoids reading
    // this.db inside the caller's transaction (which would be a separate
    // connection and could deadlock against the in-flight tx).
    const [subRow] = await tx
      .select({
        id: schema.subscriptions.id,
        userId: schema.subscriptions.userId,
        status: schema.subscriptions.status,
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
        planCategory: schema.subscriptionPlans.planCategory,
        specialLine: schema.subscriptionPlans.specialLine,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptions.planId, schema.subscriptionPlans.id),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.id, subscriptionId),
        ),
      )
      .limit(1);
    if (!subRow || subRow.userId !== userId) {
      throw new NotFoundError(
        "No se encontro la suscripcion indicada para este alumno",
      );
    }
    if (
      subRow.status !== "active" &&
      subRow.status !== "paused" &&
      subRow.status !== "scheduled"
    ) {
      throw new BadRequestError(
        "Solo se pueden cancelar suscripciones activas, pausadas o programadas",
      );
    }

    const sub = { id: subRow.id, status: subRow.status };
    const prevStatus = sub.status;

    const updateData: Partial<typeof schema.subscriptions.$inferInsert> = {
      status: "cancelled",
      cancelledAt: new Date(),
    };
    if (notes) {
      updateData.notes = notes;
    }

    // REQ-3 (Phase 111 D-09): block cancellation if there are active
    // (non-voided) charge transactions linked to this sub. Forces the
    // admin to anular each charge first via Detalle Financiero (which
    // calls TransactionService.void → soft-void + balance rollback).
    // Phase 137: void() skips this guard (skipActiveChargesGuard) because the
    // charge that would match here is already soft-voided in this same tx.
    if (!opts.skipActiveChargesGuard) {
      const activeLinks = await tx
        .select({
          txId: schema.financialTransactions.id,
          amount: schema.financialTransactions.amount,
          currency: schema.financialTransactions.currency,
        })
        .from(schema.transactionLinks)
        .innerJoin(
          schema.financialTransactions,
          // Fase 173 (D-15/WR-02, T-173-14-02): `tenantWhere(financialTransactions,
          // ctx)` va EN EL ON, no en el WHERE de más abajo — el `and(...)` de
          // ACÁ es el segundo argumento del INNER JOIN, no un `.where()`.
          // Antes este join unía por PK sin filtrar `financial_transactions`;
          // solo `transaction_links` llevaba `tenantWhere`. El sentinel daba
          // VERDE igual (evalúa por QUERY completa: le alcanza con encontrar UN
          // `tenant_id` en cualquier lado del statement — trampa (h) del doc
          // 07 §4). La lente que lo ve es el lint POR TABLA, no el sentinel. Y
          // esto no es cosmético: `txId`, `amount` y `currency` de la fila NO
          // filtrada se SERIALIZAN en el body del 409 (`SUB_HAS_ACTIVE_TRANSACTIONS`,
          // más abajo) — un link corrupto o de otro gimnasio devolvía ids e
          // importes ajenos por ese borde.
          and(
            tenantWhere(schema.financialTransactions, ctx),
            eq(
              schema.transactionLinks.transactionId,
              schema.financialTransactions.id,
            ),
          ),
        )
        .where(
          and(
            // Fase 172 (ADO-01 / T-172-08-02): el gimnasio PRIMERO. Sin él, un
            // link de otro gimnasio apuntando a este targetId bloquearía la
            // cancelación con un 409 que además delata su existencia.
            tenantWhere(schema.transactionLinks, ctx),
            eq(schema.transactionLinks.targetKind, "subscription"),
            eq(schema.transactionLinks.targetId, sub.id),
            // Phase 137 (VAL-05) — EXCEPCION DELIBERADA (site #14 de la
            // auditoria de call-sites). Este guard NO es un filtro de
            // "ingresos firmes": chequea integridad — si la sub tiene cobros
            // VIVOS (no anulados) antes de cancelarla. Un PENDIENTE ES un
            // cobro vivo (la membresia ya esta activa) y DEBE seguir
            // bloqueando la cancelacion, asi que aqui queda `voided_at IS NULL`
            // SOLO. Agregar validation_status='validado' dejaria cancelar una
            // sub con un pendiente sin anular. NO portar el predicado firme.
            isNull(schema.financialTransactions.voidedAt),
          ),
        );
      if (activeLinks.length > 0) {
        const totalAmount = activeLinks.reduce((s, l) => s + l.amount, 0);
        const currency = activeLinks[0].currency;
        // Phase 110 D-05 structured 4xx body. Encoded as JSON inside the
        // BadRequestError message and unwrapped by the route handler so the
        // existing global error pipeline isn't affected for other 400s.
        throw new BadRequestError(
          JSON.stringify({
            message:
              "Hay transacciones de cobro activas en esta suscripción. Anulalas primero (Detalle Financiero → Anular) y volvé a intentar.",
            code: "SUB_HAS_ACTIVE_TRANSACTIONS",
            details: {
              transactionIds: activeLinks.map((l) => l.txId),
              totalAmount,
              currency,
            },
          }),
        );
      }
    }

    await tx
      .update(schema.subscriptions)
      .set(updateData)
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.id, sub.id),
        ),
      );

    // Cascade-cancel scheduled successors ONLY when killing the current
    // membership (active/paused). When the admin cancels a scheduled sub
    // directly (e.g., reverting a wrong renewal — caso Pomilio), the
    // current membership must stay intact, so we skip the cascade.
    // Solo las programadas del MISMO grupo (2026-10-30): cancelar la presencial
    // no toca una Aura programada ya paga, ni le borra su deuda abajo.
    let scheduledSuccessors: { id: number }[] = [];
    if (sub.status !== "scheduled") {
      const successorIds = await this.findScheduledInGroup(
        ctx,
        userId,
        {
          planCategory: subRow.planCategory as PlanCategory,
          specialLine: subRow.specialLine,
        },
        tx,
      );
      scheduledSuccessors = successorIds.map((id) => ({ id }));
      if (successorIds.length > 0) {
        await tx
          .update(schema.subscriptions)
          .set({
            status: "cancelled",
            cancelledAt: new Date(),
            notes: "Cancelado por cancelacion de suscripcion activa",
          })
          .where(
            and(
              tenantWhere(schema.subscriptions, ctx),
              inArray(schema.subscriptions.id, successorIds),
            ),
          );
      }
    }

    // Forgive phantom debt: when a sub was assigned without a paid charge,
    // recordAssignmentCharge seeds a positive balance row so the unpaid
    // amount surfaces in Reporte Deudas. On cancel that obligation is gone,
    // so any positive balance for this sub (and its scheduled successors)
    // must collapse to 0 — otherwise Finanzas keeps trying to settle it
    // forever (caso Jacqueline/Adriana/Lucas/Vita: 1.13M ARS de deuda
    // fantasma post-cancel). Only positives are zeroed: a negative balance
    // (saldo a favor) survives so the member can still apply it elsewhere.
    // Voided-tx deltas already rolled back via BalanceService.applyDelta,
    // so the balance row reflects the residual ledger state — anything
    // still > 0 here is the phantom seed.
    //
    // Caso Luis Pascual (2026-11-10): si la sub cancelada vino de un CAMBIO
    // DE PLAN, la deuda del plan anterior (status='changed') sigue siendo
    // parte de la MISMA membresía — el cambio acreditó su valor en el precio
    // de la nueva como si estuviera pago. Cancelar tiene que saldarla también,
    // si no queda una deuda huérfana que el admin no puede borrar (el diálogo
    // promete "la deuda queda en 0"). Solo se sigue la cadena por eslabones
    // 'changed' del mismo alumno: una renovación (sub vencida/completada) corta
    // la cadena y su deuda NO se toca.
    const changedPredecessorIds = await this.findChangedPredecessorIds(
      ctx,
      tx,
      userId,
      subRow.previousSubscriptionId,
    );
    const targetSubIds = [
      sub.id,
      ...scheduledSuccessors.map((s) => s.id),
      ...changedPredecessorIds,
    ];
    await tx
      .update(schema.balances)
      .set({ amount: 0, lastRecomputedAt: new Date() })
      .where(
        and(
          // Fase 172 (ADO-01 / T-172-08-02): el WHERE de una ESCRITURA nombra el
          // gimnasio por su cuenta, no se apoya en que el SELECT previo haya
          // cortado. Este UPDATE pisa `amount` a 0 por (memberId, targetId).
          tenantWhere(schema.balances, ctx),
          eq(schema.balances.memberId, userId),
          eq(schema.balances.targetKind, "subscription"),
          inArray(schema.balances.targetId, targetSubIds),
          sql`${schema.balances.amount} > 0`,
        ),
      );

    // Phase 112-02: enrollment teardown is now driven by subscription_id
    // via EnrollmentService.tearDownForSubscription, generalized across
    // all sources (plan_linked, plan_bundle, admin_addon). Replaces the
    // legacy tearDownBundleEnrollments + tearDownLinkedProgramEnrollment
    // pair with a single call. Runs inside the same tx so cancellation +
    // enrollment teardown + pointer cleanup are atomic.
    await this.requireEnrollmentService().tearDownForSubscription(
      ctx,
      sub.id,
      tx,
    );

    await this.recomputeUserStatus(ctx, userId, tx);

    // REQ-7 (Phase 111 D-13): subscription_cancelled forensic audit row.
    // Atomic with the cancel — if any of the writes above rolls back,
    // this row vanishes too (helper requires tx handle, never opens its
    // own transaction).
    await auditLog.write(ctx, tx, {
      actorId,
      action: "subscription_cancelled",
      targetKind: "subscription",
      targetId: sub.id,
      payload: {
        subId: sub.id,
        prevStatus,
        newStatus: "cancelled",
        cancelledAt: new Date().toISOString(),
        notes: notes ?? null,
        // REQ-3 already blocked when active tx exist (unless skipped by
        // void()'s soft-void path), so by definition the successful cancel
        // path has no live charges against this sub.
        hasActiveTx: false,
        skipActiveChargesGuard: opts.skipActiveChargesGuard ?? false,
        // Planes anteriores (cambio de plan) cuya deuda se saldó con este cancel.
        changedPredecessorIds,
      },
      reason: notes ?? null,
    });
  }

  /**
   * Ids de los planes ANTERIORES de una cadena de cambios de plan, desde
   * `previousId` hacia atrás, mientras cada eslabón sea del mismo alumno y esté
   * en status 'changed'. Corta en el primer eslabón que no cumple (p.ej. la sub
   * vencida de la que salió una renovación). Lee con el `tx` del caller (o con
   * `this.db` fuera de una transacción).
   */
  private async findChangedPredecessorIds(
    ctx: TenantContext,
    tx: TxHandle | MySql2Database<typeof schema>,
    userId: number,
    previousId: number | null,
  ): Promise<number[]> {
    const ids: number[] = [];
    let nextId = previousId;
    while (nextId !== null && ids.length < MAX_CHANGED_PREDECESSOR_HOPS) {
      if (ids.includes(nextId)) break; // cadena corrupta con ciclo
      const [prev] = await tx
        .select({
          id: schema.subscriptions.id,
          userId: schema.subscriptions.userId,
          status: schema.subscriptions.status,
          previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
        })
        .from(schema.subscriptions)
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, nextId),
          ),
        )
        .limit(1);
      if (!prev || prev.userId !== userId || prev.status !== "changed") break;
      ids.push(prev.id);
      nextId = prev.previousSubscriptionId;
    }
    return ids;
  }

  /**
   * Lo que el alumno todavía DEBE de la membresía vigente al cambiarla de plan:
   * saldo positivo de la sub más el de los eslabones 'changed' anteriores de la
   * misma cadena (deuda que quedó colgada de cambios hechos antes del fix).
   *
   * Caso Camila Gallardo (2026-11-25): Flex+ de 80.000 asignado SIN cobrar y,
   * el mismo día, cambio a 3 meses. El prorrateo acreditaba los 80.000 como si
   * estuvieran pagos y la deuda quedaba aparte en la sub vieja. Ahora el cambio
   * inmediato suma esta deuda al cobro nuevo y salda la vieja (ver
   * `changePlanNow`). Saldos a favor (< 0) no cuentan ni se tocan.
   */
  private async getChangeOutstandingDebt(
    ctx: TenantContext,
    tx: TxHandle | MySql2Database<typeof schema>,
    userId: number,
    sub: Pick<SubscriptionDetail, "id" | "previousSubscriptionId">,
  ): Promise<{ amount: number; subIds: number[] }> {
    const subIds = [
      sub.id,
      ...(await this.findChangedPredecessorIds(
        ctx,
        tx,
        userId,
        sub.previousSubscriptionId,
      )),
    ];
    const [row] = await tx
      .select({
        total: sql<string | null>`SUM(${schema.balances.amount})`,
      })
      .from(schema.balances)
      .where(
        and(
          tenantWhere(schema.balances, ctx),
          eq(schema.balances.memberId, userId),
          eq(schema.balances.targetKind, "subscription"),
          inArray(schema.balances.targetId, subIds),
          sql`${schema.balances.amount} > 0`,
        ),
      );
    return { amount: Number(row?.total ?? 0), subIds };
  }

  /**
   * Fecha de hoy ("YYYY-MM-DD") en la zona horaria de la sede. Los períodos de
   * las suscripciones se cargan en fecha local de la sede, así que los cálculos
   * por días (prorrateo) tienen que comparar contra el mismo calendario.
   */
  private async todayForBranch(
    ctx: TenantContext,
    branchId: number,
  ): Promise<string> {
    const [branch] = await this.db
      .select({ timezone: schema.branches.timezone })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, branchId),
        ),
      )
      .limit(1);
    return todayInTz(branch?.timezone || DEFAULT_TENANT_TIMEZONE);
  }

  /**
   * Calculate prorated credit for an active subscription.
   * Class-based plans: ratio of remaining classes to total budget.
   * Unlimited plans: ratio of remaining days to total duration.
   */
  calculateProration(
    subscription: SubscriptionDetail,
    plan: PlanDetail,
    // "Hoy" en la zona de la SEDE (`todayForBranch`), no en UTC: con el día UTC,
    // un cambio de plan hecho entre las 21:00 y las 24:00 de Argentina contaba
    // un día más de uso y daba un día menos de crédito (CI rojo 2026-10-08).
    today: string,
  ): ProrationResult {
    // Plan por clases: clases/semana, o tope total explícito (pase especial o
    // pack presencial, 2026-12-01) con budget guardado en la suscripción. Un
    // pack de 20 con 5 usadas vale 15/20 del precio, no los días que le quedan.
    if (
      plan.classesPerWeek !== null ||
      (plan.monthlyClassBudget !== null && subscription.classesBudget !== null)
    ) {
      // Class-based plan — use stored budget (single period, no accumulation)
      const totalBudget =
        subscription.classesBudget ??
        planClassBudget(plan, plan.durationDays) ??
        0;
      const remaining = subscription.classesRemaining ?? 0;
      const ratio = totalBudget > 0 ? remaining / totalBudget : 0;
      const remainingValue = Math.round(ratio * subscription.pricePaid);
      return {
        remainingValue,
        remainingRatio: ratio,
        remainingDetail: `${remaining}/${totalBudget} clases`,
      };
    }

    // Unlimited plan — prorate by remaining days using actual subscription duration
    const endDate = subscription.endDate;
    if (!endDate) {
      return {
        remainingValue: 0,
        remainingRatio: 0,
        remainingDetail: "0/0 dias",
      };
    }
    const startMs = new Date(subscription.startDate).getTime();
    const endMs = new Date(endDate).getTime();
    const todayMs = new Date(today).getTime();
    const totalDays = Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24));
    const daysRemaining = Math.max(
      0,
      Math.ceil((endMs - todayMs) / (1000 * 60 * 60 * 24)),
    );
    const ratio = totalDays > 0 ? daysRemaining / totalDays : 0;
    const remainingValue = Math.round(ratio * subscription.pricePaid);
    return {
      remainingValue,
      remainingRatio: ratio,
      remainingDetail: `${daysRemaining}/${totalDays} dias`,
    };
  }

  /**
   * Preview del precio de un alta prorrateada hasta fin de mes. Fuente única del
   * cálculo (la comparte assignPlan): dado un plan, una fecha de alta y el tipo
   * de precio, devuelve el precio del mes completo, el proporcional sugerido, la
   * vigencia (último día del mes) y el desglose de días. El front lo usa para
   * precargar el input editable de precio. No muta nada.
   */
  async getAssignProrationPreview(
    ctx: TenantContext,
    planId: number,
    startDate: string,
    priceTypeApplied: PriceType,
  ): Promise<{
    basePrice: number;
    suggestedPrice: number;
    endDate: string;
    daysCharged: number;
    daysInMonth: number;
    currency: string;
  }> {
    const plan = await this.getPlanById(ctx, planId);
    if (!plan) {
      throw new NotFoundError("Plan no encontrado");
    }

    const resolvedType = await this.resolvePriceType(priceTypeApplied);
    const basePrice = this.getBasePrice(plan, resolvedType);
    const { endDate, daysCharged, daysInMonth } =
      computeMonthEndProration(startDate);
    const suggestedPrice = computeProratedPrice(basePrice, startDate);

    return {
      basePrice,
      suggestedPrice,
      endDate,
      daysCharged,
      daysInMonth,
      currency: plan.currency,
    };
  }

  /**
   * Preview a plan change for a member: checks upgrade/downgrade,
   * calculates proration, and returns net amount.
   *
   * Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO, solo para reenviar a
   * `getMemberSubscription`.
   */
  async getChangePlanPreview(
    ctx: TenantContext,
    userId: number,
    targetPlanId: number,
  ): Promise<ChangePlanPreview> {
    const sub = await this.getMemberSubscription(ctx, userId);
    if (!sub) {
      throw new NotFoundError("No se encontro suscripcion activa o pausada");
    }

    const currentPlan = await this.getPlanById(ctx, sub.planId);
    if (!currentPlan) {
      throw new NotFoundError("Plan actual no encontrado");
    }

    const targetPlan = await this.getPlanById(ctx, targetPlanId);
    if (!targetPlan) {
      throw new NotFoundError("Plan destino no encontrado");
    }

    // Deuda de la membresía vigente: el cambio inmediato la suma al cobro (y
    // "mantener vencimiento" la descuenta de lo "ya pagado" en el admin).
    const { amount: outstandingDebt } = await this.getChangeOutstandingDebt(
      ctx,
      this.db,
      userId,
      sub,
    );
    const currentPlanInfo = {
      id: currentPlan.id,
      name: currentPlan.name,
      priceRegular: currentPlan.priceRegular,
      pricePaid: sub.pricePaid,
      outstandingDebt,
    };
    const targetPlanInfo = {
      id: targetPlan.id,
      name: targetPlan.name,
      priceRegular: targetPlan.priceRegular,
    };

    // Downgrade check: block if target is cheaper
    if (targetPlan.priceRegular < currentPlan.priceRegular) {
      return {
        allowed: false,
        reason: `No se puede cambiar a un plan de menor precio durante el periodo activo. La suscripcion vence el ${sub.endDate}.`,
        currentPlan: currentPlanInfo,
        targetPlan: targetPlanInfo,
        proration: null,
        netAmount: null,
        invitationDiscountPercent: 0,
        invitationDiscountAmount: 0,
        invitationDiscountCapped: false,
        invitationDiscountDetail: null,
        winningDiscount: "none",
        partnerDiscountPercent: 0,
        partnerDiscountAmount: 0,
        expiryDate: sub.endDate ?? undefined,
      };
    }

    // Upgrade or same price: calculate proration
    const proration = this.calculateProration(
      sub,
      currentPlan,
      await this.todayForBranch(ctx, sub.branchId),
    );

    // Fase 194-17 (D-08/D-10b/D-10c/D-20/D-21): el preview llama al MISMO helper que
    // el cobro de `changePlanNow` (`computeChargeDiscounts`, `mode: "preview"`,
    // `auraSupported: false`, crédito = el remanente de la sub vigente): partner e
    // invitación compiten y se aplica UNO (el de mayor monto sobre el neto
    // post-prorrateo, con tope en dinero). Mismo helper = el admin precarga el monto
    // que el servidor va a cobrar (si no, manda un amountReceived que el backend
    // rechaza por exceder el monto real). El preview no conoce `priceTypeApplied`,
    // `moduleInput` ni override (modo "mantener vencimiento"): asume precio regular
    // sin boarding pass, como siempre.
    const { settlement, partnerCandidate, invitationDetail } =
      await this.computeChargeDiscounts({
        mode: "preview",
        auraSupported: false,
        ctx,
        userId,
        plan: targetPlan,
        priceTypeRequested: "regular",
        moduleInput: {},
        prorationCredit: proration.remainingValue,
        explainInvitation: true,
      });

    return {
      allowed: true,
      currentPlan: currentPlanInfo,
      targetPlan: targetPlanInfo,
      proration,
      // Paridad con `changePlanNow`: la deuda vigente va DESPUÉS de los
      // descuentos (partner/invitación no rebajan una deuda).
      netAmount: settlement.finalPrice + outstandingDebt,
      invitationDiscountPercent: settlement.invitationPercent,
      invitationDiscountAmount: settlement.invitationAmount,
      invitationDiscountCapped: settlement.invitationCapped,
      invitationDiscountDetail: invitationDetail,
      winningDiscount: settlement.winningDiscount,
      partnerDiscountPercent: settlement.partnerWon
        ? (partnerCandidate?.percent ?? 0)
        : 0,
      partnerDiscountAmount: settlement.partnerWon
        ? settlement.partnerAmount
        : 0,
      // Surfaced so the admin UI can pre-fill the "mantener vencimiento" option
      // (new plan inherits this expiry) without a second round-trip.
      expiryDate: sub.endDate ?? undefined,
    };
  }

  /**
   * Change a member's current plan. Dispatches based on input.startMode:
   *   - "now" (default): close current, apply proration, create new active sub
   *   - "after_current": keep current running, queue scheduled sub that
   *     activates on current.endDate (no proration, full price charged now)
   *
   * A startDate in the future is silently routed to the after_current path
   * even when startMode='now'. Why: changePlanNow closes the current sub
   * immediately as 'changed' and cancels its bookings — if the new sub does
   * not start until later, the member loses already-paid days of coverage
   * and ends up users.status='inactivo' indefinitely (no cron flips an
   * 'active'-but-future-dated sub). Routing to after_current preserves the
   * current sub until its natural endDate and creates the new sub as
   * 'scheduled', which the daily 00:05 ART cron activates on its startDate.
   */
  async changePlan(
    ctx: TenantContext,
    userId: number,
    input: AssignPlanInput,
    adminId: number,
  ): Promise<SubscriptionDetail> {
    // Fase 194 D-07 (T-194-17/18): los accesos de invitación no se "cambian"
    // de plan (ni now ni after_current): comprar es assignPlan, que cierra los
    // accesos solo. Se resuelve el origen acá, antes de que cualquier rama
    // cancele subs programadas.
    const originSub = await this.getMemberSubscription(ctx, userId);
    if (originSub) {
      const originPlan = await this.getPlanById(ctx, originSub.planId);
      if (originPlan && isInvitationPlan(originPlan)) {
        throw new BadRequestError(
          "Los accesos de invitación no se cambian de plan: asigná el plan nuevo (los accesos se cierran solos)",
        );
      }
    }
    if (
      input.startMode === "after_current" ||
      input.startDate > todayDateString()
    ) {
      return this.changePlanAfterCurrent(ctx, userId, input, adminId);
    }
    return this.changePlanNow(ctx, userId, input, adminId);
  }

  /**
   * Immediate plan change: close current, apply proration, create new active sub.
   * Cancels any scheduled (early-renewed) subscription first.
   */
  private async changePlanNow(
    ctx: TenantContext,
    userId: number,
    input: AssignPlanInput,
    adminId: number,
  ): Promise<SubscriptionDetail> {
    const existingSub = await this.getMemberSubscription(ctx, userId);
    // getMemberSubscription cae a una `scheduled` si no hay activa/pausada.
    // Antes no llegaba acá porque las programadas se cancelaban primero; el
    // cambio inmediato sigue exigiendo una activa o pausada.
    if (!existingSub || existingSub.status === "scheduled") {
      throw new NotFoundError("No se encontro suscripcion activa o pausada");
    }

    // Look up the member's branch country for the cross-country plan guard.
    const [memberForCountry] = await this.db
      .select({
        branchCountry: schema.branches.country,
        // La validación/consumo del pase ahora vive en pricingAdjustHandler
        // (fase 176 Plan 09) — se deja seleccionada por paridad con el patrón
        // de assignPlan (176-08), aunque ya no se lee acá.
        boardingPassUsed: schema.users.boardingPassUsed,
      })
      .from(schema.users)
      .innerJoin(schema.branches, eq(schema.branches.id, schema.users.branchId))
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)));

    if (!memberForCountry) {
      throw new NotFoundError("Miembro no encontrado");
    }

    // Get current and target plans for upgrade/downgrade validation
    const currentPlan = await this.getPlanById(ctx, existingSub.planId);
    if (!currentPlan) {
      throw new NotFoundError("Plan actual no encontrado");
    }

    const targetPlan = await this.getPlanById(ctx, input.planId);
    if (!targetPlan) {
      throw new NotFoundError("Plan destino no encontrado");
    }

    // Reject cross-country plan changes before any state mutation.
    const newPlan = targetPlan;
    if (newPlan.country !== memberForCountry.branchCountry) {
      throw new BadRequestError(
        "El plan no corresponde al pais de la sucursal",
      );
    }

    // Block downgrade (target cheaper than current)
    if (targetPlan.priceRegular < currentPlan.priceRegular) {
      throw new BadRequestError(
        "No se puede cambiar a un plan de menor precio durante el periodo activo",
      );
    }

    // Cancel the scheduled successor (renovación anticipada) of the sub being
    // replaced — SOLO del mismo grupo: antes cancelaba toda programada del
    // socio, incluida una Aura ya paga (caso Alan Maldonado, 2026-10-30). Corre
    // después de validar (antes cancelaba aunque el cambio terminara en 400) y
    // con `tenantWhere` (174-02, T-174-02-T: sin él un userId de otro gimnasio
    // cancelaba su programada).
    const scheduledToCancel = await this.findScheduledInGroup(
      ctx,
      userId,
      currentPlan,
    );
    if (scheduledToCancel.length > 0) {
      await this.db.transaction(async (tx) => {
        await tx
          .update(schema.subscriptions)
          .set({
            status: "cancelled",
            cancelledAt: new Date(),
            notes: "Cancelado por cambio de plan",
          })
          .where(
            and(
              tenantWhere(schema.subscriptions, ctx),
              inArray(schema.subscriptions.id, scheduledToCancel),
            ),
          );
        // La renovación que ya no va a existir tampoco se debe (caso Claudia
        // Benavente, 2026-12-23: quedaron $58.500 de una renovación sin cobrar
        // cancelada acá). Igual que al cancelar a mano: solo positivos, un
        // saldo a favor sobrevive.
        await tx
          .update(schema.balances)
          .set({ amount: 0, lastRecomputedAt: new Date() })
          .where(
            and(
              tenantWhere(schema.balances, ctx),
              eq(schema.balances.memberId, userId),
              eq(schema.balances.targetKind, "subscription"),
              inArray(schema.balances.targetId, scheduledToCancel),
              sql`${schema.balances.amount} > 0`,
            ),
          );
      });
    }

    // Calculate proration from CURRENT subscription only (single record, no accumulation)
    const proration = this.calculateProration(
      existingSub,
      currentPlan,
      await this.todayForBranch(ctx, existingSub.branchId),
    );

    // ── Árbitro de descuentos (fase 194-17: D-08/D-10b/D-10c/D-20/D-21/D-26a) ──
    // Mismo helper que assignPlan y changePlanAfterCurrent (paridad por construcción),
    // con dos diferencias propias del cambio inmediato:
    //   - `auraSupported: false`: AURA nunca aplicó acá (T-176-24); sin ella, partner e
    //     invitación compiten y se aplica UNO, el de mayor monto (antes componían).
    //   - `prorationCredit`: el crédito del plan vigente se resta ANTES de los
    //     descuentos; el neto post-prorrateo es la base de partner/invitación y de su tope.
    // Boarding pass (módulo `templo-gamification`, T-176-20) excluye partner e
    // invitación (D-26a). El override del admin ("mantener vencimiento" envía la
    // diferencia como precio personalizado) es el precio FINAL: no se netea contra el
    // crédito y no lleva descuento encima (D-20, hoy también el partner lo evita).
    const override =
      input.priceOverrideAmount !== undefined && input.priceOverrideAmount >= 0
        ? {
            amount: input.priceOverrideAmount,
            reason: input.priceOverrideReason,
          }
        : undefined;
    const {
      resolved,
      partnerCandidate: partnerBenefitCandidate,
      settlement,
      priceAfterFilter,
    } = await this.computeChargeDiscounts({
      mode: "charge",
      chargeCallSite: "change-now",
      auraSupported: false,
      ctx,
      userId,
      plan: targetPlan,
      priceTypeRequested: input.priceTypeApplied,
      moduleInput: input.moduleInput ?? {},
      override,
      prorationCredit: proration.remainingValue,
      prorateToMonthEnd: input.prorateToMonthEnd,
    });

    // Caso Camila Gallardo (2026-11-25): el crédito de arriba asume que el plan
    // vigente está pago. Lo que todavía se debe de él se SUMA al cobro nuevo y la
    // deuda vieja se salda dentro de la tx (más abajo): una sola cuenta, en la
    // membresía nueva. Va después de los descuentos (no rebajan una deuda). Con
    // precio personalizado ("mantener vencimiento" o override) el monto del admin
    // es el final (D-20): el admin ya la ve y la descuenta de lo "ya pagado".
    const outstanding = await this.getChangeOutstandingDebt(
      ctx,
      this.db,
      userId,
      existingSub,
    );
    const debtCarried =
      resolved.priceOverrideAmount !== null ? 0 : outstanding.amount;

    const netAmount = settlement.finalPrice + debtCarried;
    const resolvedPriceType: PriceType = resolved.priceType;
    let resolvedOverrideAmount: number | null;
    let resolvedOverrideReason: string | null;

    if (resolved.priceOverrideAmount !== null) {
      // Override CORE: gana en silencio — el módulo corta con
      // `priceLocked === "override"` (pricing-benefits.ts) y boarding queda
      // ignorado. El override NO se netea contra el crédito remanente: es el
      // comportamiento actual de las tres ramas de hoy, no se toca.
      resolvedOverrideAmount = resolved.priceOverrideAmount;
      resolvedOverrideReason = resolved.priceOverrideReason;
    } else {
      // Neto post-prorrateo ANTES de partner/invitación (como hoy: el descuento
      // vive en sus columnas `referral_*`/`partner_*`, no en el override).
      // La deuda arrastrada entra al precio de la sub (pricePaid = override −
      // descuentos sigue valiendo).
      resolvedOverrideAmount = priceAfterFilter + debtCarried;
      // T-176-25: el texto persistido debe quedar byte a byte. El core arma
      // la razón acá (es quien conoce `proration.remainingValue`/`remainingDetail`
      // — el módulo no los ve) leyendo `resolved.exclusive`/`resolved.applied`
      // en vez de `moduleInput`: si el filter aplicó un beneficio exclusivo
      // (hoy, únicamente boarding pass), el string lleva su nombre entre
      // paréntesis; si no, va sin él. Con `benefit === "boarding pass"` el
      // resultado es idéntico al string hardcodeado de antes del refactor.
      const exclusiveBenefit = resolved.exclusive
        ? resolved.applied[0]?.benefit
        : undefined;
      resolvedOverrideReason = exclusiveBenefit
        ? `Cambio de plan (${exclusiveBenefit}): credito $${proration.remainingValue} (${proration.remainingDetail})`
        : `Cambio de plan: credito $${proration.remainingValue} (${proration.remainingDetail})`;
      // Sin deuda el texto queda byte a byte como antes (T-176-25).
      if (debtCarried > 0) {
        resolvedOverrideReason += ` + deuda del plan anterior $${debtCarried}`;
      }
    }

    const { boardingPassUsed } = readModuleColumns(resolved);
    // `referral_*` de la sub = descuento de INVITACIÓN aplicado (% nominal, monto con
    // tope D-10c); `partner_*` solo si el partner ganó.
    const {
      referralDiscountPercent,
      referralDiscountAmount,
      partnerDiscountPercent,
      partnerDiscountAmount,
    } = settlementColumns(settlement, partnerBenefitCandidate?.percent ?? null);

    // Fase 157 + 194 (D-10b): flip del vínculo `pending` heredado en el primer cobro
    // pago, gateado por el flag del plan destino (especial/paquete/sin flag no
    // cualifican, T-161-05). El precio ya NO depende del flip: el candidato lo simuló.
    await qualifyLegacyLinkOnCharge(this.chargeEffectsDeps(), ctx, {
      plan: targetPlan,
      prorateToMonthEnd: input.prorateToMonthEnd,
      userId,
      pricePaid: netAmount,
    });

    // Phase 112-02 + 03: tear down the outgoing sub's plan-bound enrollments
    // BEFORE closing it. Runs on this.db (not in the new-sub tx) by design
    // — we want the teardown committed so the auto-enroll inside the
    // new-sub tx sees a clean slate, and so tearDown's protection logic
    // (which scans for OTHER active|paused subs of the user) doesn't see
    // the new sub as a "protector" of the old plan's rows.
    //
    // Phase 112-03 (Rule 1 fix vs Plan-as-written): pass
    // excludeSources=['admin_addon'] so admin add-on rows attached to the
    // closing sub survive this teardown — they will be relocated to the
    // new sub by `transferAddons` inside the new-sub tx below (D-19).
    // Without this exclusion, admin_addons would be cancelled here and
    // transferAddons would find nothing to move (silent D-19 violation).
    await this.requireEnrollmentService().tearDownForSubscription(
      ctx,
      existingSub.id,
      undefined,
      { excludeSources: ["admin_addon"] },
    );

    // Close old subscription with status='changed'.
    // We do this BEFORE creating the new one. If new creation fails,
    // we restore the old sub back to its original status.
    const oldStatus = existingSub.status as "active" | "paused";
    await this.db
      .update(schema.subscriptions)
      .set({
        status: "changed",
        notes: existingSub.notes
          ? `${existingSub.notes} | Cambiado a ${targetPlan.name}`
          : `Cambiado a ${targetPlan.name}`,
      })
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.id, existingSub.id),
        ),
      );

    // Cancel future bookings for the old subscription
    if (this.bookingService) {
      await this.bookingService.cancelFutureBookings(ctx, existingSub.id);
    }

    // Create new subscription directly (not via assignPlan, to avoid conflict check issues)
    try {
      // Validate fixed plan schedules
      if (targetPlan.bookingMode === "fixed") {
        if (!input.scheduleIds || input.scheduleIds.length === 0) {
          throw new BadRequestError(
            "Para planes fijos se requiere scheduleIds con los horarios seleccionados",
          );
        }
        if (
          targetPlan.classesPerWeek !== null &&
          input.scheduleIds.length !== targetPlan.classesPerWeek
        ) {
          throw new BadRequestError(
            `Debes seleccionar exactamente ${targetPlan.classesPerWeek} horarios. Seleccionaste ${input.scheduleIds.length}.`,
          );
        }
        await this.validateAnchorSet(
          ctx,
          input.scheduleIds,
          input.branchId,
          targetPlan,
        );
      }

      // Calculate new period. Default: fresh full period from startDate.
      // "Mantener vencimiento" (endDateOverride): inherit the current sub's
      // expiry instead, and prorate the class budget to the inherited window
      // (whole weeks at the new plan's weekly rate) so a 15-day carryover
      // doesn't grant a full 30-day cupo.
      let endDateStr: string;
      let classesRemaining: number | null;
      if (input.endDateOverride) {
        if (input.endDateOverride <= input.startDate) {
          throw new BadRequestError(
            "El vencimiento debe ser posterior a la fecha de inicio",
          );
        }
        endDateStr = input.endDateOverride;
        const inheritedDays = daysBetween(input.startDate, endDateStr);
        // Tope total (especial/pack): no se prorratea por los días heredados.
        classesRemaining = planClassBudget(targetPlan, inheritedDays);
      } else {
        const startDate = new Date(input.startDate);
        const endDate = new Date(startDate);
        endDate.setDate(endDate.getDate() + targetPlan.durationDays);
        endDateStr = endDate.toISOString().split("T")[0];
        classesRemaining = planClassBudget(targetPlan, targetPlan.durationDays);
      }

      // ── Atomic new-sub creation (Phase 103 D-16) ──
      // Wrap the new subscription INSERT + dependent writes in a single
      // transaction so Task 1b's recomputeUserStatus rolls back atomically
      // with the new sub on failure. External helpers (bookingService,
      // transactionService) stay on this.db (out of scope per WARNING 9).
      //
      // Fase 174-02: DEUDA de `:3547` (D-02/D-13) saldada — `tenantValues(ctx, {...})`,
      // mismo idioma que el insert ya migrado de `assignPlan`.
      // Invitador a avisar tras el commit (lo setea la tx si nació el vínculo).
      // (`as`: TS no ve las asignaciones dentro del callback y angostaría a `null`.)
      let linkedInviterId = null as number | null;
      const { newSubscriptionId } = await this.db.transaction(async (tx) => {
        // Fase 175.1-08 (D1/T-175.1-08-01): guard TEMPRANO, mismo idioma que
        // el sitio gemelo en `assignPlan` — `input.branchId` no se validaba
        // acá salvo dentro del sub-flujo condicional de migración
        // virtual→física, más abajo (fuera de esta tx, sobre `this.db`), que
        // no cubre todos los caminos. Se usa `branch.id` en el insert.
        const branch = await assertBranchDelGimnasio(ctx, input.branchId, tx);

        const insResult = await tx.insert(schema.subscriptions).values(
          tenantValues(ctx, {
            userId,
            planId: input.planId,
            branchId: branch.id,
            status: "active",
            startDate: input.startDate,
            endDate: endDateStr,
            pricePaid: netAmount,
            priceTypeApplied: resolvedPriceType,
            priceOverrideAmount: resolvedOverrideAmount,
            priceOverrideReason: resolvedOverrideReason,
            // Se chequea el override TIPEADO por el admin (input), no el
            // resolved: boarding pass / prorrateo pueden dejar netAmount=0
            // sin que la membresía sea regalada.
            membershipKind:
              input.priceOverrideAmount === 0 ? "bonificada" : "paga",
            referralDiscountPercent,
            referralDiscountAmount,
            // Fase 179 (D-09): descuento de partner materializado (ver bloque
            // de arriba — sin bloque AURA en este método, se aplica directo).
            partnerDiscountPercent,
            partnerDiscountAmount,
            boardingPassUsed,
            classesRemaining,
            classesBudget: classesRemaining,
            previousSubscriptionId: existingSub.id,
            notes: input.notes ?? null,
            // Propagate the new plan's currency onto the subscription. Cross-
            // country transitions are rejected above, but this is an explicit
            // grep-visible marker that currency follows the plan.
            currency: newPlan.currency,
            priceRegularSnapshot: newPlan.priceRegular,
          }),
        );

        const subId = Number(insResult[0].insertId);

        // Fixed plan: store schedules and generate bookings
        let credits = 0;
        if (
          targetPlan.bookingMode === "fixed" &&
          input.scheduleIds &&
          input.scheduleIds.length > 0
        ) {
          await tx.insert(schema.subscriptionSchedules).values(
            input.scheduleIds.map((scheduleId) =>
              tenantValues(ctx, {
                subscriptionId: subId,
                scheduleId,
              }),
            ),
          );

          if (this.bookingService) {
            const bookingResult =
              await this.bookingService.generateFixedBookings(
                ctx,
                subId,
                userId,
                input.scheduleIds,
                input.startDate,
                endDateStr,
                input.branchId,
              );
            credits = bookingResult.holidaysSkipped;
          }

          if (credits > 0) {
            await tx
              .update(schema.subscriptions)
              .set({ replacementCredits: credits })
              .where(
                and(
                  tenantWhere(schema.subscriptions, ctx),
                  eq(schema.subscriptions.id, subId),
                ),
              );
          }
        }

        // Phase 112-02: program enrollment for the new plan flows through
        // EnrollmentService — single call covers both linkedProgramId and
        // grantsAllPrograms branches. The OLD plan's plan-bound rows were
        // already torn down above by tearDownForSubscription(existingSub.id,
        // {excludeSources:['admin_addon']}), so no inline cancel block is
        // needed here. Guarded by plan flags so plans with neither binding
        // skip the chokepoint cleanly (matches assignPlan precedent).
        // Phase 156-03 (PLAN-03/D-07): project the target plan's program list
        // so enrollFromPlan resolves all → list → nothing; widen the guard.
        const targetPlanProgramIds = await this.getPlanProgramIds(
          ctx,
          targetPlan.id,
          tx,
        );
        if (
          targetPlan.linkedProgramId ||
          targetPlan.grantsAllPrograms ||
          targetPlanProgramIds.length > 0
        ) {
          await this.requireEnrollmentService().enrollFromPlan(
            userId,
            {
              id: targetPlan.id,
              linkedProgramId: targetPlan.linkedProgramId,
              grantsAllPrograms: targetPlan.grantsAllPrograms,
              programIds: targetPlanProgramIds,
            },
            subId,
            tx,
          );
        }

        // Phase 112 D-19: transfer admin add-ons from the closing sub to
        // the new sub. Re-charging is NOT done (decision A). plan_linked /
        // plan_bundle enrollments are not transferred — they were torn
        // down above (tearDown excluded admin_addon so those rows are
        // still tied to existingSub.id and ready to move). enrollFromPlan
        // ran first so any new plan-bound rows are wired to subId; this
        // step now relocates the surviving admin_addon rows.
        await this.requireEnrollmentService().transferAddons(
          existingSub.id,
          subId,
          tx,
        );

        // ── Deuda del plan anterior: se salda (caso Camila Gallardo) ──
        // Pasó al cobro de la sub nueva (o, con precio personalizado, el admin
        // la contempló en su monto): la vieja queda en 0, igual que al cancelar.
        // Misma tx que el cobro nuevo: si algo falla, la deuda vieja vuelve.
        // Solo positivos: un saldo a favor sobrevive.
        if (outstanding.amount > 0) {
          await tx
            .update(schema.balances)
            .set({ amount: 0, lastRecomputedAt: new Date() })
            .where(
              and(
                tenantWhere(schema.balances, ctx),
                eq(schema.balances.memberId, userId),
                eq(schema.balances.targetKind, "subscription"),
                inArray(schema.balances.targetId, outstanding.subIds),
                sql`${schema.balances.amount} > 0`,
              ),
            );
        }

        // ── Recompute user.status (R5/D-01) ──
        await this.recomputeUserStatus(ctx, userId, tx);

        // ── Atomic charge recording (Phase 107 D-10 / CHARGE-03) ──
        // Net (post-proration) charge persisted inside the same tx as the
        // new subscription. amountReceived defaults to netAmount when the
        // client doesn't supply it (D-13 backward-compat).
        await this.recordAssignmentCharge(ctx, tx, {
          userId,
          subscriptionId: subId,
          planId: targetPlan.id,
          planName: targetPlan.name,
          planCurrency: newPlan.currency,
          chargeBase: netAmount,
          amountReceived: input.amountReceived,
          paymentMethod: input.paymentMethod,
          branchId: input.branchId,
          effectiveDate: input.startDate,
          adminId,
          flow: "change-now",
        });

        // Promesa de pago / modo de pago del saldo, si el cambio dejó deuda.
        await this.applyDebtManagementOnCharge(ctx, tx, {
          userId,
          subscriptionId: subId,
          input,
          adminId,
        });

        // Fase 194 D-05/D-13 (T-194-53): vínculo del invitado con el cobro, en la tx
        // (raro acá: el cambio exige membresía vigente, que no es la de invitación).
        linkedInviterId = await materializeSettlementLink(
          this.chargeEffectsDeps(),
          tx,
          ctx,
          settlement,
          userId,
        );

        return { newSubscriptionId: subId };
      });

      // Post-commit (ME-01): aviso al invitador, crédito de referidos, comisión y consumo de partner.
      await settleChargeSideEffects(this.chargeEffectsDeps(), ctx, {
        userId,
        subscriptionId: newSubscriptionId,
        pricePaid: netAmount,
        settlement,
        partnerCandidate: partnerBenefitCandidate,
        columns: {
          referralDiscountPercent,
          referralDiscountAmount,
          partnerDiscountPercent,
          partnerDiscountAmount,
        },
        linkedInviterId,
      });

      // Auto-migrate member from virtual branch to subscription's physical branch
      const [memberForMigration] = await this.db
        .select({ branchId: schema.users.branchId })
        .from(schema.users)
        .where(
          and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)),
        );

      if (
        memberForMigration &&
        memberForMigration.branchId !== input.branchId
      ) {
        const [currentBranch] = await this.db
          .select({ isVirtual: schema.branches.isVirtual })
          .from(schema.branches)
          .where(
            and(
              tenantWhere(schema.branches, ctx),
              eq(schema.branches.id, memberForMigration.branchId),
            ),
          );

        if (currentBranch?.isVirtual) {
          // Fase 173 (D-05/ADO-07, T-173-14-04): mismo idioma que el sitio
          // gemelo de `assignPlan` — resolver la sede CONTRA el gimnasio antes
          // de escribirla, y escribir el `id` de la fila resuelta (jamás el
          // número crudo de `input.branchId`). Sin `tx` acá (este bloque corre
          // sobre `this.db`, fuera de la transacción principal — comportamiento
          // preexistente, D-16), así que se pasa `this.db`.
          const branch = await assertBranchDelGimnasio(
            ctx,
            input.branchId,
            this.db,
          );
          await this.db
            .update(schema.users)
            // Recategorización (0185): mover de sede virtual a física es un
            // cambio deliberado → 'manual' para la ventana del cron.
            .set({
              branchId: branch.id,
              branchUpdatedAt: new Date(),
              branchSource: "manual",
            })
            .where(
              and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)),
            );

          this.log.info(
            {
              userId,
              fromBranchId: memberForMigration.branchId,
              toBranchId: branch.id,
            },
            "Auto-migrated member from virtual branch to subscription branch on plan change",
          );
        }
      }

      const newSub = await this.getSubscriptionById(ctx, newSubscriptionId);
      if (!newSub) {
        throw new Error(
          "Failed to retrieve new subscription after plan change",
        );
      }

      this.log.info(
        {
          userId,
          oldSubscriptionId: existingSub.id,
          newSubscriptionId,
          oldPlan: existingSub.planName,
          newPlan: targetPlan.name,
          prorationCredit: proration.remainingValue,
          debtCarried,
          debtSettled: outstanding.amount,
          netAmount,
          adminId,
        },
        "Plan changed successfully",
      );

      return newSub;
    } catch (err) {
      // Restore old subscription on failure
      await this.db
        .update(schema.subscriptions)
        .set({
          status: oldStatus,
          notes: existingSub.notes,
        })
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, existingSub.id),
          ),
        );
      throw err;
    }
  }

  /**
   * Schedule a plan change to start when the current plan ends.
   * Current sub keeps running; new sub is created as "scheduled" starting on
   * current.endDate, full price charged now, no proration. Fixed-plan bookings
   * are generated at scheduling time for the future period.
   */
  private async changePlanAfterCurrent(
    ctx: TenantContext,
    userId: number,
    input: AssignPlanInput,
    adminId: number,
  ): Promise<SubscriptionDetail> {
    // Find current active subscription (must be active, not paused, with endDate)
    const currentSub = await this.getMemberSubscription(ctx, userId);
    if (!currentSub) {
      throw new NotFoundError("No se encontro suscripcion activa");
    }
    if (currentSub.status !== "active") {
      throw new BadRequestError(
        "Solo se puede programar un cambio de plan desde una suscripcion activa",
      );
    }
    if (!currentSub.endDate) {
      throw new BadRequestError(
        "No se puede programar un cambio desde un plan sin fecha de fin",
      );
    }

    const today = new Date().toISOString().split("T")[0];
    if (currentSub.endDate < today) {
      throw new BadRequestError(
        "El plan actual ya termino. Use cambio de plan inmediato.",
      );
    }

    // Validate target plan
    const targetPlan = await this.getPlanById(ctx, input.planId);
    if (!targetPlan) {
      throw new NotFoundError("Plan destino no encontrado");
    }
    if (!targetPlan.isActive) {
      throw new BadRequestError("El plan seleccionado no esta activo");
    }
    if (targetPlan.isArchived) {
      throw new BadRequestError("No se puede asignar un plan archivado");
    }

    // Block if a scheduled sub of the SAME group already exists (una Aura
    // programada no bloquea programar el cambio de la presencial).
    if ((await this.findScheduledInGroup(ctx, userId, targetPlan)).length > 0) {
      throw new ConflictError(
        "Ya existe una suscripcion programada. Cancele la existente antes de programar otra.",
      );
    }

    // Reject cross-country scheduled plan changes. Look up the member's
    // branch country before any scheduled-sub mutation happens.
    const [memberBranchForCountry] = await this.db
      .select({ branchCountry: schema.branches.country })
      .from(schema.users)
      .innerJoin(schema.branches, eq(schema.branches.id, schema.users.branchId))
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)));

    if (!memberBranchForCountry) {
      throw new NotFoundError("Miembro no encontrado");
    }
    if (targetPlan.country !== memberBranchForCountry.branchCountry) {
      throw new BadRequestError(
        "El plan no corresponde al pais de la sucursal",
      );
    }

    // Validate fixed-plan schedules
    if (targetPlan.bookingMode === "fixed") {
      if (!input.scheduleIds || input.scheduleIds.length === 0) {
        throw new BadRequestError(
          "Para planes fijos se requiere scheduleIds con los horarios seleccionados",
        );
      }
      if (
        targetPlan.classesPerWeek !== null &&
        input.scheduleIds.length !== targetPlan.classesPerWeek
      ) {
        throw new BadRequestError(
          `Debes seleccionar exactamente ${targetPlan.classesPerWeek} horarios. Seleccionaste ${input.scheduleIds.length}.`,
        );
      }
      await this.validateAnchorSet(
        ctx,
        input.scheduleIds,
        input.branchId,
        targetPlan,
      );
    }

    // Validate member exists (boarding pass eligibility now lives in
    // pricingAdjustHandler, fase 176 Plan 09).
    const [member] = await this.db
      .select({
        id: schema.users.id,
        boardingPassUsed: schema.users.boardingPassUsed,
      })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)));
    if (!member) {
      throw new NotFoundError("Miembro no encontrado");
    }

    // ── Árbitro de descuentos (fase 194-16: D-08/D-10b/D-10c/D-20/D-21/D-26a) ──
    // Mismo helper que assignPlan (paridad por construcción): partner, invitación y
    // AURA compiten y se aplica UNO (el de mayor monto; empate = core y no se gastan
    // puntos). Sin prorrateo: el cambio diferido cobra el precio lleno del plan
    // destino. Boarding pass y AURA son MÓDULO (`moduleInput`, filter `pricing.adjust`).
    const override =
      input.priceOverrideAmount !== undefined && input.priceOverrideAmount >= 0
        ? {
            amount: input.priceOverrideAmount,
            reason: input.priceOverrideReason,
          }
        : undefined;
    const {
      resolved,
      partnerCandidate: partnerBenefitCandidate,
      settlement,
    } = await this.computeChargeDiscounts({
      mode: "charge",
      chargeCallSite: "change-after-current",
      ctx,
      userId,
      plan: targetPlan,
      priceTypeRequested: input.priceTypeApplied,
      moduleInput: input.moduleInput ?? {},
      override,
      prorateToMonthEnd: input.prorateToMonthEnd,
    });

    const pricePaid = settlement.finalPrice;
    const priceTypeApplied = resolved.priceType;
    const { auraDiscount, auraDiscountPercent, boardingPassUsed } =
      readModuleColumns(resolved);
    const priceOverrideAmount = resolved.priceOverrideAmount;
    const priceOverrideReason = resolved.priceOverrideReason;
    const {
      referralDiscountPercent,
      referralDiscountAmount,
      partnerDiscountPercent,
      partnerDiscountAmount,
    } = settlementColumns(settlement, partnerBenefitCandidate?.percent ?? null);

    // Fase 157 + 194 (D-10b): flip del vínculo `pending` heredado en el primer cobro
    // pago, gateado por el flag del plan destino (especial/paquete/sin flag no
    // cualifican, T-161-05). El precio ya NO depende del flip: el candidato lo simuló.
    await qualifyLegacyLinkOnCharge(this.chargeEffectsDeps(), ctx, {
      plan: targetPlan,
      prorateToMonthEnd: input.prorateToMonthEnd,
      userId,
      pricePaid: pricePaid,
    });

    // New period: por defecto arranca en current.endDate (encadenado, sin gap).
    // El admin puede empujar el inicio MÁS ADELANTE (hotfix 2026-07-07, pedido
    // del staff: promos para socios que viajan y quieren arrancar después). La
    // fecha custom se valida contra la ventana ±90/60 y, al exigir que sea
    // ESTRICTAMENTE posterior al vencimiento actual, nunca solapa con la sub
    // vigente. Con gap, el successor queda "scheduled" (la actual expira, el
    // socio queda inactivo durante el hueco) y lo activa activateDueScheduledSubs
    // (cron) en su startDate — el guard `startDate <= today` de autoExpire
    // (hotfix renew 2026-07-06) respeta ese hueco. Cuando la fecha ≤ vencimiento
    // (incluye el default de "al vencer"), se ignora y encadena como siempre:
    // comportamiento idéntico al previo, sin tocar los tests existentes.
    let newStartDate = currentSub.endDate;
    if (input.startDate > currentSub.endDate) {
      assertStartDateWithinLimits(input.startDate);
      newStartDate = input.startDate;
    }
    const newEnd = new Date(newStartDate);
    newEnd.setDate(newEnd.getDate() + targetPlan.durationDays);
    const newEndDate = newEnd.toISOString().split("T")[0];

    const classesRemaining = planClassBudget(
      targetPlan,
      targetPlan.durationDays,
    );

    // ── Atomic queued-creation (Phase 103 D-16) ──
    // Wrap the scheduled-sub INSERT + dependent writes in a transaction so
    // Task 1b's recomputeUserStatus rolls back atomically on failure.
    // (recomputeUserStatus is defensive here — scheduled subs don't change
    // user.status, but consistency matters.)
    //
    // Fase 174-02: DEUDA de `:4018` (D-02/D-13) saldada — `tenantValues(ctx, {...})`,
    // mismo idioma que `changePlanNow`/`assignPlan`.
    // Invitador a avisar tras el commit (lo setea la tx si nació el vínculo).
    // (`as`: TS no ve las asignaciones dentro del callback y angostaría a `null`.)
    let linkedInviterId = null as number | null;
    const { newSubscriptionId } = await this.db.transaction(async (tx) => {
      // Fase 175.1-08 (D1/T-175.1-08-01): guard TEMPRANO — `changePlanAfterCurrent`
      // no validaba `input.branchId` contra el gimnasio en NINGÚN camino (gap
      // total, a diferencia de `assignPlan`/`changePlanNow` que al menos lo
      // cubrían en el sub-flujo condicional de migración virtual→física). Se
      // usa `branch.id` en el insert.
      const branch = await assertBranchDelGimnasio(ctx, input.branchId, tx);

      const insResult = await tx.insert(schema.subscriptions).values(
        tenantValues(ctx, {
          userId,
          planId: input.planId,
          branchId: branch.id,
          status: "scheduled",
          startDate: newStartDate,
          endDate: newEndDate,
          pricePaid,
          priceTypeApplied,
          auraDiscount,
          auraDiscountPercent,
          referralDiscountPercent,
          referralDiscountAmount,
          // Fase 179 (D-09): descuento de partner materializado, null cuando
          // no aplicó (no había candidato, o AURA ganó la comparación D-10).
          partnerDiscountPercent,
          partnerDiscountAmount,
          boardingPassUsed,
          priceOverrideAmount,
          priceOverrideReason,
          // Override a $0 = membresía regalada (ver assignPlan/changePlanNow).
          membershipKind: priceOverrideAmount === 0 ? "bonificada" : "paga",
          classesRemaining,
          classesBudget: classesRemaining,
          previousSubscriptionId: currentSub.id,
          notes: input.notes ?? null,
          currency: targetPlan.currency,
          priceRegularSnapshot: targetPlan.priceRegular,
        }),
      );

      const subId = Number(insResult[0].insertId);

      // Fixed plan: store schedules and generate bookings for the future period
      let credits = 0;
      if (
        targetPlan.bookingMode === "fixed" &&
        input.scheduleIds &&
        input.scheduleIds.length > 0
      ) {
        await tx.insert(schema.subscriptionSchedules).values(
          input.scheduleIds.map((scheduleId) =>
            tenantValues(ctx, {
              subscriptionId: subId,
              scheduleId,
            }),
          ),
        );

        if (this.bookingService) {
          const bookingResult = await this.bookingService.generateFixedBookings(
            ctx,
            subId,
            userId,
            input.scheduleIds,
            newStartDate,
            newEndDate,
            input.branchId,
          );
          credits = bookingResult.holidaysSkipped;
        }

        if (credits > 0) {
          await tx
            .update(schema.subscriptions)
            .set({ replacementCredits: credits })
            .where(
              and(
                tenantWhere(schema.subscriptions, ctx),
                eq(schema.subscriptions.id, subId),
              ),
            );
        }
      }

      // ── Recompute user.status (defensive) ──
      // Scheduled subs don't change current status (user is already 'activo'
      // since changePlanAfterCurrent requires an active sub), but consistency
      // with the other mutating methods matters.
      await this.recomputeUserStatus(ctx, userId, tx);

      // ── Atomic charge recording (Phase 107 D-10 / CHARGE-03) ──
      // Scheduled changes charge the full new-plan price now (no proration).
      // Persisted inside the same tx as the scheduled subscription.
      await this.recordAssignmentCharge(ctx, tx, {
        userId,
        subscriptionId: subId,
        planId: targetPlan.id,
        planName: targetPlan.name,
        planCurrency: targetPlan.currency,
        chargeBase: pricePaid,
        amountReceived: input.amountReceived,
        paymentMethod: input.paymentMethod,
        branchId: input.branchId,
        effectiveDate: today,
        adminId,
        flow: "change-after-current",
      });

      // Promesa de pago / modo de pago del saldo, si el cambio dejó deuda.
      await this.applyDebtManagementOnCharge(ctx, tx, {
        userId,
        subscriptionId: subId,
        input,
        adminId,
      });

      // Fase 194 D-05/D-13 (T-194-53): vínculo del invitado con el cobro, en la tx
      // (raro acá: casi siempre ya nació en el alta; solo si el plan del alta no
      // tenía flag y esta compra cae en la ventana D-13).
      linkedInviterId = await materializeSettlementLink(
        this.chargeEffectsDeps(),
        tx,
        ctx,
        settlement,
        userId,
      );

      return { newSubscriptionId: subId };
    });

    // Post-commit (ME-01): aviso al invitador, crédito de referidos, comisión y consumo de partner.
    await settleChargeSideEffects(this.chargeEffectsDeps(), ctx, {
      userId,
      subscriptionId: newSubscriptionId,
      pricePaid: pricePaid,
      settlement,
      partnerCandidate: partnerBenefitCandidate,
      columns: {
        referralDiscountPercent,
        referralDiscountAmount,
        partnerDiscountPercent,
        partnerDiscountAmount,
      },
      linkedInviterId,
    });

    const newSub = await this.getSubscriptionById(ctx, newSubscriptionId);
    if (!newSub) {
      throw new Error(
        "Failed to retrieve scheduled subscription after plan change",
      );
    }

    this.log.info(
      {
        userId,
        currentSubscriptionId: currentSub.id,
        newSubscriptionId,
        currentPlan: currentSub.planName,
        newPlan: targetPlan.name,
        startDate: newStartDate,
        pricePaid,
        adminId,
      },
      "Plan change scheduled (queued for activation)",
    );

    return newSub;
  }

  /**
   * Suscripción que renueva `renewSubscription` (y que previsualiza
   * `getRenewalPreview`, misma selección para que el preview no diverja).
   */
  private async findRenewableSubscription(
    ctx: TenantContext,
    userId: number,
    subscriptionId: number | undefined,
  ) {
    // Dos caminos:
    //  - subscriptionId explícito (fase 161, PASE-04): renueva ESA sub tras
    //    validar que pertenece al userId (T-161-04 — evita renovar sub ajena).
    //    Resuelve la ambigüedad de un socio con presencial + pase especial
    //    activos: la selección active-first no sabría cuál renovar.
    //  - sin subscriptionId (backward-compat): active|expired, active-first. Un
    //    active SIEMPRE gana a un expired sin importar createdAt: el import legacy
    //    (2026-04-01) escribió subs expired con createdAt más nuevo que la sub
    //    real activa, y ordenar sólo por createdAt hacía que renew tomara la fila
    //    importada expired — creando una 2da sub activa hoy en vez de una
    //    scheduled (caso Lorenzino/Pandolfo).
    const subFields = {
      id: schema.subscriptions.id,
      planId: schema.subscriptions.planId,
      branchId: schema.subscriptions.branchId,
      status: schema.subscriptions.status,
      startDate: schema.subscriptions.startDate,
      endDate: schema.subscriptions.endDate,
      pricePaid: schema.subscriptions.pricePaid,
      priceTypeApplied: schema.subscriptions.priceTypeApplied,
      referralDiscountAmount: schema.subscriptions.referralDiscountAmount,
      partnerDiscountAmount: schema.subscriptions.partnerDiscountAmount,
      auraDiscountPercent: schema.subscriptions.auraDiscountPercent,
      membershipKind: schema.subscriptions.membershipKind,
      previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
      priceOverrideReason: schema.subscriptions.priceOverrideReason,
    };
    let currentSub;
    if (subscriptionId !== undefined) {
      [currentSub] = await this.db
        .select(subFields)
        .from(schema.subscriptions)
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.id, subscriptionId),
            eq(schema.subscriptions.userId, userId),
          ),
        )
        .limit(1);
      if (!currentSub) {
        throw new NotFoundError("Suscripción no encontrada para este usuario");
      }
    } else {
      [currentSub] = await this.db
        .select(subFields)
        .from(schema.subscriptions)
        .where(
          and(
            tenantWhere(schema.subscriptions, ctx),
            eq(schema.subscriptions.userId, userId),
            or(
              eq(schema.subscriptions.status, "active"),
              eq(schema.subscriptions.status, "expired"),
            ),
          ),
        )
        .orderBy(
          sql`CASE ${schema.subscriptions.status} WHEN 'active' THEN 0 ELSE 1 END`,
          desc(schema.subscriptions.createdAt),
        )
        .limit(1);

      if (!currentSub) {
        throw new NotFoundError("No se encontro suscripcion para renovar");
      }
    }
    return currentSub;
  }

  /**
   * Ids de las subs `scheduled` del socio en el MISMO grupo que `plan`
   * (`samePlanGroupCondition`). Las de otro grupo (p. ej. una Aura programada
   * frente a la presencial) no cuentan como conflicto ni se cascadean.
   */
  private async findScheduledInGroup(
    ctx: TenantContext,
    userId: number,
    plan: { planCategory: PlanCategory; specialLine: string | null },
    db: TxHandle | MySql2Database<typeof schema> = this.db,
  ): Promise<number[]> {
    const rows = await db
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptions.planId, schema.subscriptionPlans.id),
      )
      .where(
        and(
          tenantWhere(schema.subscriptions, ctx),
          eq(schema.subscriptions.userId, userId),
          eq(schema.subscriptions.status, "scheduled"),
          samePlanGroupCondition(plan),
        ),
      );
    return rows.map((r) => r.id);
  }

  /**
   * Inicio del período que renueva `renewSubscription` (y que previsualiza
   * `getRenewalPreview`: misma derivación para que el preview no diverja).
   * Por defecto la renovación arranca en el vencimiento actual (renovación anticipada)
   * o en hoy (ya vencida). El admin puede pasar una fecha de inicio custom (hotfix
   * 2026-07-06, pedido del staff): la renovación arranca en esa fecha.
   */
  private resolveRenewalStart(
    currentSub: { endDate: string | null },
    startDate: string | undefined,
  ): { today: string; oldSubExpired: boolean; newStartDate: string } {
    const today = new Date().toISOString().split("T")[0];
    const oldSubExpired = !currentSub.endDate || currentSub.endDate < today;
    const autoStartDate =
      currentSub.endDate && currentSub.endDate >= today
        ? currentSub.endDate
        : today;
    if (startDate === undefined) {
      return { today, oldSubExpired, newStartDate: autoStartDate };
    }
    assertStartDateWithinLimits(startDate);
    // No se puede solapar con la suscripción vigente: una renovación del mismo
    // plan que arranque ANTES de que venza la actual crearía dos subs activas
    // para el mismo socio (caso Lorenzino/Pandolfo). Cuando la sub sigue
    // vigente, exigimos que la fecha custom sea >= al vencimiento actual.
    if (
      !oldSubExpired &&
      currentSub.endDate &&
      startDate < currentSub.endDate
    ) {
      throw new BadRequestError(
        `La fecha de inicio de la renovación no puede ser anterior al vencimiento actual (${currentSub.endDate}).`,
      );
    }
    return { today, oldSubExpired, newStartDate: startDate };
  }

  /**
   * Fase 194-18 (D-08/D-10b/D-10c/D-20/D-21/D-22): precio de una renovación. ÚNICO lugar
   * donde se resuelve (la comparten `renewSubscription` en `mode: "charge"` y
   * `getRenewalPreview` en `mode: "preview"`: paridad cobro<->preview por construcción) y
   * ÚNICA llamada de la renovación al árbitro de descuentos (`computeChargeDiscounts`).
   *
   * Base de la renovación (NO es un descuento sobre la lista, no compite):
   *  - prorrateo a fin de mes: el proporcional es el precio final, sin descuentos;
   *  - precio personalizado con razón: es el precio final (D-20), sin descuentos, el
   *    vínculo de invitación nace igual si hay invitación en ventana;
   *  - normal: la base heredada sin promos pegadas (D-22, `resolveRenewalBase`), o el
   *    precio de lista normalizado si la regla de recargo por tarjeta cambió el tipo de
   *    precio (WR-04: con la regla OFF `credit_card` pasa a `regular`).
   * Sobre la base normal compiten partner e invitación por MONTO y se aplica UNO. AURA no
   * existe en la renovación (`auraSupported: false`).
   *
   * Las subs ya creadas no se tocan (D-08): esta regla rige desde la próxima renovación.
   */
  private async resolveRenewalCharge(params: {
    mode: "charge" | "preview";
    ctx: TenantContext;
    userId: number;
    currentSub: RenewalBaseSub;
    plan: PlanDetail;
    newStartDate: string;
    prorateToMonthEnd?: boolean;
    priceOverrideAmount?: number;
    priceOverrideReason?: string;
    /** Solo preview: explicar el descuento por invitación (ver `computeChargeDiscounts`). */
    explainInvitation?: boolean;
  }): Promise<{
    inherited: { base: number; source: RenewalBaseSource };
    /** Tipo de precio con el que se persiste la sub renovada. */
    priceType: PriceType;
    /** Precio personalizado con razón de ESTA renovación (se persiste en la sub). */
    override: { amount: number; reason: string } | null;
    settlement: ChargeSettlement;
    partnerCandidate: { linkId: number; percent: number } | null;
    /** Precio de la renovación ANTES de partner/invitación. */
    priceBeforeDiscount: number;
    invitationDetail: InvitationDiscountDetail | null;
  }> {
    const { mode, ctx, userId, currentSub, plan, newStartDate } = params;
    const inherited = await resolveRenewalBase(
      { db: this.db, log: this.log },
      ctx,
      userId,
      currentSub,
      plan,
      (t) => this.getBasePrice(plan, t),
    );
    const inheritedPriceType = currentSub.priceTypeApplied as PriceType;
    let priceType = inheritedPriceType;
    let basePrice = inherited.base;
    let override: { amount: number; reason: string } | null = null;
    let prorate: { computed: number } | undefined;

    if (params.prorateToMonthEnd) {
      // Renovación prorrateada hasta fin de mes — máxima prioridad, excluyente con el
      // override-con-razón y con los descuentos (mismo criterio que el alta
      // prorrateada). El precio base del proporcional es el MES COMPLETO que el socio
      // venía pagando (heredado, WR-04 normalizado); el staff puede editar el sugerido,
      // que llega por `priceOverrideAmount` SIN exigir razón. No se persiste como
      // override: el endDate a fin de mes + pricePaid ya cuentan la historia. Cap
      // defensivo: no puede superar el mes completo.
      priceType = await this.resolvePriceType(inheritedPriceType);
      const fullMonthPrice =
        priceType !== inheritedPriceType
          ? this.getBasePrice(plan, priceType)
          : inherited.base;
      const prorated =
        params.priceOverrideAmount !== undefined
          ? params.priceOverrideAmount
          : computeProratedPrice(
              fullMonthPrice,
              renewalProrationStart(newStartDate, currentSub.endDate),
            );
      if (prorated > fullMonthPrice) {
        throw new BadRequestError(
          "El precio prorrateado no puede superar el precio del mes completo",
        );
      }
      basePrice = fullMonthPrice;
      prorate = { computed: prorated };
    } else if (
      params.priceOverrideAmount !== undefined &&
      params.priceOverrideAmount >= 0
    ) {
      if (!params.priceOverrideReason && mode === "charge") {
        throw new BadRequestError(
          "Se requiere una razon para el precio personalizado",
        );
      }
      override = {
        amount: params.priceOverrideAmount,
        reason: params.priceOverrideReason ?? RENEWAL_PREVIEW_OVERRIDE_REASON,
      };
    } else {
      // WR-04 (ALUM-03/D-03): normalizar el priceTypeApplied heredado contra la regla de
      // recargo por tarjeta. Con la regla ON (El Templo) la resolución es identidad; con
      // la regla OFF, `credit_card` normaliza a `regular` y se recobra el precio regular
      // vigente del plan (no se perpetúa el recargo heredado).
      priceType = await this.resolvePriceType(inheritedPriceType);
      if (priceType !== inheritedPriceType) {
        basePrice = this.getBasePrice(plan, priceType);
      }
    }

    const { settlement, partnerCandidate, priceAfterFilter, invitationDetail } =
      await this.computeChargeDiscounts({
        mode,
        explainInvitation: params.explainInvitation,
        chargeCallSite: "renew",
        auraSupported: false,
        ctx,
        userId,
        plan,
        priceTypeRequested: priceType,
        moduleInput: {},
        override: override ?? undefined,
        prorate,
        prorateToMonthEnd: params.prorateToMonthEnd,
        basePrice,
      });
    return {
      inherited,
      priceType,
      override,
      settlement,
      partnerCandidate,
      priceBeforeDiscount: priceAfterFilter,
      invitationDetail,
    };
  }

  /**
   * Preview de una renovación: la base del mes completo (ver `resolveRenewalBase`) y,
   * desde 194-18, los MONTOS del cobro (descuento ganador, monto de invitación con tope y
   * precio final) para que el admin no los recalcule (Pitfall 6). Acepta como opciones
   * los inputs que cambian el precio del cobro (`startDate` y `prorateToMonthEnd` del
   * prorrateo, `priceOverrideAmount` del precio personalizado); sin opciones devuelve la
   * renovación estándar. Mismo helper que `renewSubscription` (`resolveRenewalCharge`):
   * `finalPrice` === `price_paid` del cobro con los mismos inputs. No muta nada.
   */
  async getRenewalPreview(
    ctx: TenantContext,
    userId: number,
    subscriptionId: number | undefined,
    options: RenewalPreviewOptions = {},
  ): Promise<RenewalPreview> {
    const currentSub = await this.findRenewableSubscription(
      ctx,
      userId,
      subscriptionId,
    );
    const plan = await this.getPlanById(ctx, currentSub.planId);
    if (!plan) {
      throw new NotFoundError("Plan no encontrado");
    }
    // Fase 194 (T-194-17): igual que el cobro, los accesos de invitación no se renuevan.
    if (isInvitationPlan(plan)) {
      throw new BadRequestError("Los accesos de invitación no se renuevan");
    }
    const { newStartDate } = this.resolveRenewalStart(
      currentSub,
      options.startDate,
    );
    const charge = await this.resolveRenewalCharge({
      mode: "preview",
      ctx,
      userId,
      currentSub,
      plan,
      newStartDate,
      prorateToMonthEnd: options.prorateToMonthEnd,
      priceOverrideAmount: options.priceOverrideAmount,
      priceOverrideReason: options.priceOverrideReason,
      explainInvitation: options.omitInvitationDetail !== true,
    });
    const { settlement, partnerCandidate } = charge;
    // Vencimientos de las dos variantes, para que el admin muestre el que el
    // cobro va a guardar en vez de recalcularlo (antes repetía la duración del
    // período anterior y divergía del plan).
    const renewalDates = {
      newStartDate,
      currentEndDate: currentSub.endDate,
      durationDays: plan.durationDays,
    };
    const monthEnd = computeMonthEndProration(
      renewalProrationStart(newStartDate, currentSub.endDate),
    );
    return {
      subscriptionId: currentSub.id,
      startDate: newStartDate,
      endDate: computeRenewalEndDate({
        ...renewalDates,
        prorateToMonthEnd: false,
      }),
      monthEnd,
      base: charge.inherited.base,
      source: charge.inherited.source,
      basePrice: charge.priceBeforeDiscount,
      invitationDiscountPercent: settlement.invitationPercent,
      invitationDiscountAmount: settlement.invitationAmount,
      invitationDiscountCapped: settlement.invitationCapped,
      invitationDiscountDetail: charge.invitationDetail,
      winningDiscount: settlement.winningDiscount,
      partnerDiscountPercent: settlement.partnerWon
        ? (partnerCandidate?.percent ?? 0)
        : 0,
      partnerDiscountAmount: settlement.partnerWon
        ? settlement.partnerAmount
        : 0,
      finalPrice: settlement.finalPrice,
    };
  }

  /**
   * Renew an existing subscription (active or expired).
   * Creates a NEW subscription record for the new period. If the current sub
   * is still active, the new sub is created as "scheduled" (queued).
   * For fixed plans, copies schedule assignments and generates bookings.
   */
  async renewSubscription(
    ctx: TenantContext,
    userId: number,
    input: RenewSubscriptionInput,
    adminId: number,
  ): Promise<SubscriptionDetail> {
    const currentSub = await this.findRenewableSubscription(
      ctx,
      userId,
      input.subscriptionId,
    );

    // Get the plan to know durationDays
    const plan = await this.getPlanById(ctx, currentSub.planId);
    if (!plan) {
      throw new NotFoundError("Plan no encontrado");
    }

    // Block if there's already a scheduled renewal of the SAME group (una Aura
    // programada no bloquea renovar la presencial, ni al revés).
    if ((await this.findScheduledInGroup(ctx, userId, plan)).length > 0) {
      throw new ConflictError(
        "Ya existe una renovacion programada. Cancele la existente antes de renovar nuevamente.",
      );
    }

    // Fase 194 (T-194-17): renovar los accesos de invitación los haría
    // infinitos y gratis. Quien quiere seguir compra un plan real (assignPlan).
    if (isInvitationPlan(plan)) {
      throw new BadRequestError("Los accesos de invitación no se renuevan");
    }

    // D-01: la condición "socio activo" del pase Socio se re-evalúa EN CADA
    // renovación (D-02: si dejó de ser socio no se le renueva el Socio — gestión
    // le ofrece el Externo). Sólo aplica a la sub especial con requiresPresencial;
    // el Externo y los planes normales no la consultan. Server-side por la columna
    // del plan (T-161-03), misma regla que assignPlan.
    if (plan.requiresPresencial) {
      const memberSubs = await this.getMemberSubscriptions(ctx, userId);
      const hasPresencial = memberSubs.some(
        (s) =>
          s.planCategory === "presencial" &&
          (s.status === "active" || s.status === "paused"),
      );
      if (!hasPresencial) {
        throw new BadRequestError(
          "El pase Socio requiere un plan presencial activo. Ofrecé el pase Externo.",
        );
      }
    }

    // ── Turnos del nuevo período (opcional) ──
    // undefined → se heredan copiando los del período anterior (comportamiento
    // histórico). Provisto → reemplaza la herencia, con las mismas reglas que
    // assignPlan. Cubre el caso Flex+ (flexible sin anclas previas): antes la
    // renovación nacía sin turnos y había que cargarlos a mano después.
    if (input.scheduleIds !== undefined) {
      this.assertScheduleSelectionForPlan(plan, input.scheduleIds);
      if (input.scheduleIds.length > 0) {
        await this.validateAnchorSet(
          ctx,
          input.scheduleIds,
          currentSub.branchId,
          plan,
        );
      }
    }

    // Renovar una presencial YA VENCIDA (pedido de coaches 2026-10-08): el
    // admin la ofrece cuando el alumno no tiene presencial vigente. Dos
    // resguardos que la renovación anticipada no necesita:
    //  - no puede haber otra presencial vigente (si no, quedarían dos activas);
    //  - los turnos heredados pudieron quedar viejos (horario desactivado o
    //    eliminado, mudanza de sede): se validan antes de copiarlos en vez de
    //    generar reservas sobre horarios que ya no existen.
    if (currentSub.status === "expired" && plan.planCategory === "presencial") {
      const memberSubs = await this.getMemberSubscriptions(ctx, userId);
      const hasLivePresencial = memberSubs.some(
        (s) =>
          s.id !== currentSub.id &&
          s.planCategory === "presencial" &&
          (s.status === "active" || s.status === "paused"),
      );
      if (hasLivePresencial) {
        throw new ConflictError(
          "El alumno ya tiene una suscripción presencial vigente. Renová esa en lugar de la vencida.",
        );
      }

      if (input.scheduleIds === undefined) {
        const inheritedIds = await this.getSubscriptionScheduleIds(
          ctx,
          currentSub.id,
        );
        try {
          this.assertScheduleSelectionForPlan(plan, inheritedIds);
          if (inheritedIds.length > 0) {
            await this.validateAnchorSet(
              ctx,
              inheritedIds,
              currentSub.branchId,
              plan,
            );
          }
        } catch (err: unknown) {
          if (err instanceof BadRequestError) {
            throw new BadRequestError(
              `Los turnos de la membresía vencida ya no se pueden usar (${err.message}). Activá "Modificar turnos" y elegí los nuevos.`,
            );
          }
          throw err;
        }
      }
    }

    // Inicio del nuevo período (renovación anticipada, ya vencida o fecha custom):
    // misma derivación que `getRenewalPreview`.
    const { today, oldSubExpired, newStartDate } = this.resolveRenewalStart(
      currentSub,
      input.startDate,
    );
    // Vencimiento del nuevo período (mes completo o prorrateado a fin de mes):
    // misma derivación que `getRenewalPreview`.
    const newEndDate = computeRenewalEndDate({
      newStartDate,
      currentEndDate: currentSub.endDate,
      durationDays: plan.durationDays,
      prorateToMonthEnd: input.prorateToMonthEnd === true,
    });

    // Fresh class budget for the new period. Mismo criterio que assignPlan: los
    // planes con classesPerWeek derivan; el pase especial (classesPerWeek=NULL)
    // usa el budget explícito de monthlyClassBudget (PASE-01/PASE-04); online NULL.
    const periodBudget = planClassBudget(plan, plan.durationDays);

    // ── Precio de la renovación (fase 194-18: D-08/D-10b/D-10c/D-20/D-21/D-22) ──
    // Base heredada sin promos pegadas (caso Pomilio: preserva precios negociados;
    // D-22: devuelve referido, partner y AURA del período anterior), override con razón,
    // prorrateo a fin de mes y normalización WR-04 los resuelve `resolveRenewalCharge`,
    // que además llama UNA vez al árbitro: partner e invitación compiten por monto y se
    // aplica UNO, con tope en dinero; AURA no existe en la renovación. Override y prorrateo
    // son el precio final (D-20). Mismo helper que `getRenewalPreview`.
    const {
      priceType: renewalPriceType,
      override: renewalOverride,
      settlement,
      partnerCandidate: partnerBenefitCandidate,
    } = await this.resolveRenewalCharge({
      mode: "charge",
      ctx,
      userId,
      currentSub,
      plan,
      newStartDate,
      prorateToMonthEnd: input.prorateToMonthEnd,
      priceOverrideAmount: input.priceOverrideAmount,
      priceOverrideReason: input.priceOverrideReason,
    });
    const renewalPrice = settlement.finalPrice;
    const renewalOverrideAmount = renewalOverride?.amount ?? null;
    const renewalOverrideReason = renewalOverride?.reason ?? null;
    const {
      referralDiscountPercent,
      referralDiscountAmount,
      partnerDiscountPercent,
      partnerDiscountAmount,
    } = settlementColumns(settlement, partnerBenefitCandidate?.percent ?? null);

    // Fase 157 + 194 (D-10b): flip del vínculo `pending` heredado en el primer cobro
    // pago, gateado por el flag del plan (los pases especiales, paquetes y planes sin
    // flag no cualifican, T-161-05). El precio ya NO depende del flip: el candidato del
    // árbitro lo simuló. Renovación prorrateada: el proporcional es el precio final; el
    // vínculo se cualifica en la primera renovación de mes completo.
    await qualifyLegacyLinkOnCharge(this.chargeEffectsDeps(), ctx, {
      plan: plan,
      prorateToMonthEnd: input.prorateToMonthEnd,
      userId,
      pricePaid: renewalPrice,
    });

    // If old sub is already expired, close it now (below).
    // If still active (early renewal), leave it active — auto-expire will
    // transition it to "completed" and activate the scheduled sub on its
    // startDate.
    //
    // Estado del nuevo período:
    //   - Sub vigente (no vencida) → SIEMPRE "scheduled": la actual ocupa el
    //     slot activo; el nuevo período se encola (comportamiento previo, y con
    //     la guardia de arriba una fecha custom nunca solapa).
    //   - Sub vencida + inicio hoy/pasado → "active" (arranca ya).
    //   - Sub vencida + inicio futuro (fecha custom) → "scheduled": se activa
    //     cuando llegue su startDate vía activateDueScheduledSubs (cron).
    const newStatus = !oldSubExpired
      ? "scheduled"
      : newStartDate > today
        ? "scheduled"
        : "active";

    // ── Resolve renewBranchId BEFORE opening the tx (Phase 107 — PATTERNS) ──
    // RenewSubscriptionInput has no branchId — resolve via users.branchId
    // with fallback to the virtual "Templo Online" branch (D-Migration
    // Constraints; SPEC §1 requires NOT NULL on financial_transactions.branch_id).
    // Hoisted out of the tx (was previously executed AFTER tx close) so the
    // recordAssignmentCharge call inside the tx has the value available.
    // CR-CAJA (2026-07-24): si la PoS pasa `input.branchId` (la sede del cobro
    // elegida en el select, ya gateada por requireBranchAccess en la ruta), ESA
    // es la sede del ledger/charge Y desde la que se resuelve la caja efectivo.
    // Sin él (path admin / cliente viejo) se deriva de `users.branchId` del socio.
    let renewBranchId: number;
    if (input.branchId !== undefined) {
      renewBranchId = input.branchId;
    } else if (renewalPrice > 0) {
      const [memberBranchRow] = await this.db
        .select({ branchId: schema.users.branchId })
        .from(schema.users)
        .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)))
        .limit(1);
      if (memberBranchRow?.branchId) {
        renewBranchId = memberBranchRow.branchId;
      } else {
        const [virtualBranch] = await this.db
          .select({ id: schema.branches.id })
          .from(schema.branches)
          .where(
            and(
              tenantWhere(schema.branches, ctx),
              eq(schema.branches.name, "Templo Online"),
            ),
          )
          .limit(1);
        if (!virtualBranch) {
          throw new Error(
            "Branch 'Templo Online' no encontrada al resolver branchId para renew",
          );
        }
        renewBranchId = virtualBranch.id;
      }
    } else {
      // chargeBase is 0 (free renewal) — no transaction will be created so
      // branchId is unused. Use currentSub.branchId as a stable, validated
      // fallback rather than throwing for a no-op path.
      renewBranchId = currentSub.branchId;
    }

    // ── CR-CAJA (2026-07-24): la caja SIGUE la sede del cobro (renewBranchId) ──
    // La caja del plan_charge ya NO se sugiere desde la sede del profe. Para cash,
    // dejamos `suggestedCajaId` undefined → recordAssignmentCharge/create resuelve
    // la caja EFECTIVO desde `renewBranchId` (la sede del cobro = sede del socio
    // por default, editable con el select de Sede). El único override es la cuenta
    // banco pre-validada de COBRO-04.
    let suggestedCajaId: number | null | undefined;
    if (input.cashRegisterIdOverride !== undefined) {
      // ── Phase 151 (COBRO-04): caja banco pre-validada elegida en la PoS ──
      // La ruta coach-load YA corrió assertChosenBankAccount (type='banco' +
      // activa + moneda-match). El service confía en el id y saltea la resolución
      // por sede — no llama resolveCashRegister.
      suggestedCajaId = input.cashRegisterIdOverride;
    }

    // ── Atomic renewal (Phase 103 D-16) ──
    // Wrap close-old (if expired) + new-sub INSERT + dependent writes in a
    // single transaction so Task 1b's recomputeUserStatus rolls back
    // atomically with the new sub on failure.
    // Invitador a avisar tras el commit (lo setea la tx si nació el vínculo).
    // (`as`: TS no ve las asignaciones dentro del callback y angostaría a `null`.)
    let linkedInviterId = null as number | null;
    const { newSubscriptionId } = await this.db.transaction(async (tx) => {
      if (oldSubExpired) {
        await tx
          .update(schema.subscriptions)
          .set({ status: "completed" })
          .where(
            and(
              tenantWhere(schema.subscriptions, ctx),
              eq(schema.subscriptions.id, currentSub.id),
            ),
          );
      }

      // Create new subscription record for the new period. Currency is
      // inherited from the existing plan — renewals never change plan/country.
      //
      // Fase 174-02: DEUDA de `:4482` (D-02/D-13) saldada — `tenantValues(ctx, {...})`,
      // mismo idioma que `changePlanNow`/`changePlanAfterCurrent`/`assignPlan`.
      const insResult = await tx.insert(schema.subscriptions).values(
        tenantValues(ctx, {
          userId,
          planId: currentSub.planId,
          branchId: currentSub.branchId,
          status: newStatus,
          startDate: newStartDate,
          endDate: newEndDate,
          pricePaid: renewalPrice,
          priceTypeApplied: renewalPriceType,
          priceOverrideAmount: renewalOverrideAmount,
          priceOverrideReason: renewalOverrideReason,
          // Herencia de la etiqueta al renovar: override explícito a $0 mantiene
          // 'staff' (corrección manual) o cae a 'bonificada'; renovación gratis
          // implícita (precio heredado 0, p.ej. subs del import CSV) conserva la
          // etiqueta previa; precio real → 'paga'.
          membershipKind:
            renewalOverrideAmount === 0
              ? currentSub.membershipKind === "staff"
                ? "staff"
                : "bonificada"
              : renewalPrice === 0
                ? currentSub.membershipKind
                : "paga",
          referralDiscountPercent,
          referralDiscountAmount,
          // Fase 179 (D-09): descuento de partner materializado solo si el árbitro
          // lo eligió (194-18: compite con la invitación por monto).
          partnerDiscountPercent,
          partnerDiscountAmount,
          classesRemaining: periodBudget,
          classesBudget: periodBudget,
          previousSubscriptionId: currentSub.id,
          currency: plan.currency,
          priceRegularSnapshot: plan.priceRegular,
        }),
      );

      const subId = Number(insResult[0].insertId);

      // Schedule assignments for the new period. When the admin sent an
      // explicit selection it wins; otherwise copy the previous period's
      // anchors (fixed plans always, flexible presencial plans if the member
      // had partial fixed anchors). Replacement credits only accrue for
      // fixed plans.
      let credits = 0;
      let scheduleIds: number[];
      if (input.scheduleIds !== undefined) {
        scheduleIds = input.scheduleIds;
      } else {
        const scheduleRows = await tx
          .select({ scheduleId: schema.subscriptionSchedules.scheduleId })
          .from(schema.subscriptionSchedules)
          .where(
            and(
              tenantWhere(schema.subscriptionSchedules, ctx),
              eq(schema.subscriptionSchedules.subscriptionId, currentSub.id),
            ),
          );
        scheduleIds = scheduleRows.map((r) => r.scheduleId);
      }
      if (scheduleIds.length > 0) {
        await tx.insert(schema.subscriptionSchedules).values(
          scheduleIds.map((scheduleId) =>
            tenantValues(ctx, {
              subscriptionId: subId,
              scheduleId,
            }),
          ),
        );

        if (this.bookingService) {
          const bookingResult = await this.bookingService.generateFixedBookings(
            ctx,
            subId,
            userId,
            scheduleIds,
            newStartDate,
            newEndDate,
            currentSub.branchId,
            input.scheduleStartDates,
          );
          if (plan.bookingMode === "fixed") {
            credits = bookingResult.holidaysSkipped;
          }
        }
      }

      if (credits > 0) {
        await tx
          .update(schema.subscriptions)
          .set({ replacementCredits: credits })
          .where(
            and(
              tenantWhere(schema.subscriptions, ctx),
              eq(schema.subscriptions.id, subId),
            ),
          );
      }

      // Phase 112-02: program enrollment on renewal flows through
      // EnrollmentService. Behavior preservation gate (D-08): the legacy
      // renewal path created the enrollment ONLY when no active enrollment
      // already existed (preserving in-flight currentWeek progress when the
      // user renewed mid-program). enrollFromPlan's linked-program branch
      // is cancel-then-insert by contract (assignPlan / changePlan need
      // that), so we keep the legacy guard at this callsite to avoid
      // resetting currentWeek=1 on a still-running enrollment.
      // Phase 156-03 (PLAN-03/D-07): project the plan's program list so
      // enrollFromPlan resolves all → list → nothing; widen the guard. The
      // legacy shouldEnroll guard still protects an in-flight linked-program
      // enrollment (currentWeek progress); list/bundle grants dedupe inside
      // enrollFromPlan so re-enrolling is a safe no-op.
      const renewPlanProgramIds = await this.getPlanProgramIds(
        ctx,
        plan.id,
        tx,
      );
      if (
        plan.linkedProgramId ||
        plan.grantsAllPrograms ||
        renewPlanProgramIds.length > 0
      ) {
        let shouldEnrollLinked = true;
        if (plan.linkedProgramId) {
          const existingEnrollment = await tx
            .select({ id: schema.programEnrollments.id })
            .from(schema.programEnrollments)
            .where(
              and(
                eq(schema.programEnrollments.userId, userId),
                eq(schema.programEnrollments.programId, plan.linkedProgramId),
                eq(schema.programEnrollments.status, "active"),
              ),
            );
          shouldEnrollLinked = existingEnrollment.length === 0;
        }
        // WR-01 (156): separar la protección del linked de la ejecución del
        // resto. Antes, cuando shouldEnrollLinked=false (inscripción linked en
        // curso), NO se llamaba a enrollFromPlan en absoluto → los programas de
        // la LISTA (grantsAll / programIds) nunca se otorgaban. Ahora llamamos
        // siempre, anulando SOLO el linked cuando ya hay una inscripción activa
        // (su branch es cancel-then-insert; con null se saltea y preserva
        // currentWeek). La lista dedupea dentro de enrollFromPlan → no-op seguro.
        await this.requireEnrollmentService().enrollFromPlan(
          userId,
          {
            id: plan.id,
            linkedProgramId: shouldEnrollLinked ? plan.linkedProgramId : null,
            grantsAllPrograms: plan.grantsAllPrograms,
            programIds: renewPlanProgramIds,
          },
          subId,
          tx,
        );
      }

      // ── Recompute user.status (R5/D-01) ──
      // Renewal of an active sub keeps user 'activo'. Renewal of an expired
      // sub flips user back to 'activo' (was 'inactivo' until now).
      await this.recomputeUserStatus(ctx, userId, tx);

      // ── Atomic charge recording (Phase 107 D-10 / CHARGE-03) ──
      // renewBranchId resolved above (out of tx). Charge persisted inside
      // the same tx as the new subscription — rollback on any failure.
      await this.recordAssignmentCharge(ctx, tx, {
        userId,
        subscriptionId: subId,
        planId: plan.id,
        planName: plan.name,
        planCurrency: plan.currency,
        chargeBase: renewalPrice,
        amountReceived: input.amountReceived,
        paymentMethod: input.paymentMethod,
        branchId: renewBranchId,
        effectiveDate: today,
        adminId,
        flow: "renew",
        // Phase 140 (Pitfall 1): forward recorderRole so a coach renewal is born
        // PENDIENTE (server-side role→status); undefined on the admin path keeps
        // 'validado'. idempotencyKey forwarded for double-tap dedup (D-09).
        recorderRole: input.recorderRole,
        idempotencyKey: input.idempotencyKey,
        // Phase 146 (CAJA-01): override de la caja sugerida desde la sede del
        // profe (undefined en el path admin → caja por sede del socio).
        cashRegisterId: suggestedCajaId,
      });

      await this.applyDebtManagementOnCharge(ctx, tx, {
        userId,
        subscriptionId: subId,
        input,
        adminId,
      });

      // Fase 194 D-05/D-13 (T-194-53): vínculo del invitado con el cobro, en la tx (si el
      // cobro falla no queda vínculo). Casi siempre ya nació en el alta; solo si el alta
      // no lo creó y esta renovación cae en la ventana D-13.
      linkedInviterId = await materializeSettlementLink(
        this.chargeEffectsDeps(),
        tx,
        ctx,
        settlement,
        userId,
      );

      // Rastro forense de la renovación (mismo patrón que plan_assigned): en la
      // MISMA tx, así que si el cobro o la sub fallan la fila desaparece con ellos.
      await auditLog.write(ctx, tx, {
        actorId: adminId,
        action: "subscription_renewed",
        targetKind: "subscription",
        targetId: subId,
        payload: {
          subId,
          previousSubscriptionId: currentSub.id,
          targetUserId: userId,
          planId: plan.id,
          branchId: renewBranchId,
          pricePaid: renewalPrice,
          paymentMethod: input.paymentMethod,
          startDate: newStartDate,
          endDate: newEndDate,
          status: newStatus,
        },
      });

      return { newSubscriptionId: subId };
    });

    // Post-commit (ME-01): aviso al invitador, crédito de referidos, comisión y consumo de partner.
    await settleChargeSideEffects(this.chargeEffectsDeps(), ctx, {
      userId,
      subscriptionId: newSubscriptionId,
      pricePaid: renewalPrice,
      settlement,
      partnerCandidate: partnerBenefitCandidate,
      columns: {
        referralDiscountPercent,
        referralDiscountAmount,
        partnerDiscountPercent,
        partnerDiscountAmount,
      },
      linkedInviterId,
    });

    const newSub = await this.getSubscriptionById(ctx, newSubscriptionId);
    if (!newSub) {
      throw new Error("Failed to retrieve renewed subscription");
    }

    this.log.info(
      {
        userId,
        oldSubscriptionId: currentSub.id,
        newSubscriptionId,
        newEndDate,
        adminId,
      },
      "Subscription renewed (new period created)",
    );

    return newSub;
  }

  // ─── Bulk Migration ──────────────────────────────────────────────────────

  /**
   * Bulk-migrate members from their current plan to a target plan.
   * Cancels existing active subscriptions and creates new ones.
   */
  // Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO, solo para reenviar a
  // `getMemberSubscription` en el loop de abajo — el compilador nombró este
  // call site.
  async bulkMigratePlan(
    ctx: TenantContext,
    input: BulkMigrateInput,
    adminId: number,
  ): Promise<BulkMigrateResult> {
    // Validate target plan exists and is not archived
    const targetPlan = await this.getPlanById(ctx, input.targetPlanId);
    if (!targetPlan) {
      throw new NotFoundError("Plan destino no encontrado");
    }
    if (targetPlan.isArchived) {
      throw new BadRequestError("No se puede migrar a un plan archivado");
    }
    if (!targetPlan.isActive) {
      throw new BadRequestError("El plan destino no esta activo");
    }

    // Validate target branch exists
    const [branch] = await this.db
      .select({ id: schema.branches.id, name: schema.branches.name })
      .from(schema.branches)
      .where(
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, input.targetBranchId),
        ),
      );

    if (!branch) {
      throw new NotFoundError("Sucursal destino no encontrada");
    }

    let migrated = 0;
    let skipped = 0;
    const errors: Array<{ userId: number; error: string }> = [];

    const today = new Date().toISOString().split("T")[0];
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + targetPlan.durationDays);
    const endDateStr = endDate.toISOString().split("T")[0];

    for (const userId of input.userIds) {
      try {
        // Find active subscription
        const activeSub = await this.getMemberSubscription(ctx, userId);
        if (!activeSub) {
          skipped++;
          continue;
        }

        // ── Atomic per-user migration (Phase 103 D-16) ──
        // Wrap cancel-old + insert-new in a per-user transaction so Task 1b's
        // recomputeUserStatus rolls back atomically with both writes for this
        // user. Per-user (not bulk-loop) tx keeps lock scope small and
        // preserves the existing one-user-fail-doesnt-block-others pattern
        // (T-103-03 acceptance per threat model).
        await this.db.transaction(async (tx) => {
          // Cancel current subscription
          await tx
            .update(schema.subscriptions)
            .set({
              status: "cancelled",
              cancelledAt: new Date(),
              notes: `Migrado a ${targetPlan.name}`,
            })
            .where(
              and(
                tenantWhere(schema.subscriptions, ctx),
                eq(schema.subscriptions.id, activeSub.id),
              ),
            );

          // Create new subscription
          //
          // Fase 174 (D-02/D-13, plan 174-01): `tenantValues(ctx, {...})`
          // salda la DEUDA CON DUEÑO dejada por la 173 — este es el único de
          // los 4 inserts crudos a `subscriptions` que le toca a este plan
          // (bulkMigratePlan NO es pricing; los otros 3 —changePlanNow,
          // changePlanAfterCurrent, renewSubscription— quedan para 174-02).
          await tx.insert(schema.subscriptions).values(
            tenantValues(ctx, {
              userId,
              planId: input.targetPlanId,
              branchId: input.targetBranchId,
              status: "active",
              startDate: today,
              endDate: endDateStr,
              pricePaid: 0,
              priceTypeApplied: "regular",
              notes: "Migrado desde plan legacy",
            }),
          );

          // Recompute user.status (R5/D-01). User stays 'activo' (had a sub
          // before, has one after) — recompute keeps the invariant explicit.
          await this.recomputeUserStatus(ctx, userId, tx);
        });

        migrated++;
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Error desconocido";
        errors.push({ userId, error: message });
      }
    }

    this.log.info(
      {
        adminId,
        targetPlanId: input.targetPlanId,
        targetBranchId: input.targetBranchId,
        migrated,
        skipped,
        errorCount: errors.length,
        totalRequested: input.userIds.length,
      },
      "Bulk plan migration completed",
    );

    return { migrated, skipped, errors };
  }

  // ─── Pricing Preview ─────────────────────────────────────────────────────

  /**
   * Get a pricing preview for assigning a plan to a member.
   * Does NOT modify any data.
   *
   * Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO + `tenantWhere` inline.
   */
  async getPricingPreview(
    ctx: TenantContext,
    userId: number,
    planId: number,
    priceType: PriceType,
    moduleInput?: Record<string, unknown>,
  ): Promise<PricingPreview> {
    // Validate member
    const [member] = await this.db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId)));

    if (!member) throw new NotFoundError("Miembro no encontrado");

    // Validate plan
    const plan = await this.getPlanById(ctx, planId);
    if (!plan) throw new NotFoundError("Plan no encontrado");

    // Fase 194-15 (D-08/D-21, Pitfall 6): el preview llama al MISMO helper que el
    // cobro (`computeChargeDiscounts`) con `mode: "preview"`: sin escrituras (el
    // filter no gasta AURA ni marca el boarding pass, no se materializa el
    // vínculo ni se consume el beneficio de partner). Mismo helper = el PoS ve
    // exactamente el precio que cobra `assignPlan` (test/referrals/
    // preview-parity.test.ts existe porque una divergencia ya pasó en producción).
    // `resolvePriceType`/`getBasePrice` viajan igual que antes (WR-01, D-04: con
    // la sobretasa de tarjeta OFF, credit_card normaliza a regular).
    // `exclusiveBenefits: false`: el preview NO tiene rama de precio de boarding
    // pass, solo reporta `boardingPassEligible` (Pitfall 5). Sin `override` ni
    // `prorateToMonthEnd` en la firma del preview.
    const { resolved, partnerCandidate, settlement, invitationDetail } =
      await this.computeChargeDiscounts({
        mode: "preview",
        ctx,
        userId,
        plan,
        priceTypeRequested: priceType,
        moduleInput: moduleInput ?? {},
        explainInvitation: true,
      });

    const basePrice = resolved.basePrice;
    const finalPrice = settlement.finalPrice;

    // Campos de módulo: `moduleOutput` es opaco para el core (T-176-16), se
    // narrowea por `typeof`/comparación literal, NUNCA con `as`. Con el
    // módulo apagado el filter no corre y `moduleOutput` queda `{}` — los
    // defaults son NEUTROS (Pitfall 5: `PricingPreview` no puede exponer
    // `undefined`, el PoS del admin no está typechequeado por CI).
    const { moduleOutput } = resolved;
    const auraBalance =
      typeof moduleOutput.auraBalance === "number"
        ? moduleOutput.auraBalance
        : 0;
    const boardingPassEligible = moduleOutput.boardingPassEligible === true;
    const availableTiers: PricingPreview["availableTiers"] = Array.isArray(
      moduleOutput.availableTiers,
    )
      ? moduleOutput.availableTiers
      : [];
    const rawDiscountType = moduleOutput.discountType;
    const discountType: PricingPreview["discountType"] =
      rawDiscountType === "boarding_pass" ||
      rawDiscountType === "aura" ||
      rawDiscountType === "override"
        ? rawDiscountType
        : "none";
    const discountAmount =
      typeof moduleOutput.discountAmount === "number"
        ? moduleOutput.discountAmount
        : 0;
    const auraToSpend =
      typeof moduleOutput.auraToSpend === "number"
        ? moduleOutput.auraToSpend
        : 0;

    // D-08/D-21: el árbitro aplicó UNO solo (AURA, partner o invitación, el de
    // mayor monto; empate = gana el core). Si el módulo NO aplicó AURA
    // (`discountType` quedó 'none': no se pidió, tier/saldo insuficiente —
    // tolerancia histórica del preview— o el core igualó/superó el tier), el
    // core ganador ya está en `settlement`, con discountAmount/auraToSpend en 0
    // tal como lo haría el cobro real (no gastaría los puntos del socio).
    const partnerDiscountPercent = settlement.partnerWon
      ? (partnerCandidate?.percent ?? null)
      : null;
    const partnerDiscountAmount = settlement.partnerWon
      ? settlement.partnerAmount
      : null;

    return {
      basePrice,
      discountType,
      discountAmount,
      finalPrice,
      auraToSpend,
      auraBalance,
      boardingPassEligible,
      availableTiers,
      invitationDiscountPercent: settlement.invitationPercent,
      invitationDiscountAmount: settlement.invitationAmount,
      invitationDiscountCapped: settlement.invitationCapped,
      invitationDiscountDetail: invitationDetail,
      winningDiscount: settlement.winningDiscount,
      partnerDiscountPercent,
      partnerDiscountAmount,
    };
  }

  // ─── Private Helpers ──────────────────────────────────────────────────────

  /**
   * Auto-expire active subscriptions past their end date for a given user.
   * "Expire on read" pattern — no cron job needed.
   * If the expiring sub has a scheduled successor (from early renewal),
   * mark old as "completed" and activate the scheduled sub.
   *
   * Fase 174-06 (D-07): `ctx: TenantContext | null` — DOS callers:
   *   1. Camino member-facing (`getMemberSubscription`/`getMemberSubscriptions`/
   *      `getMemberSubscriptionHistory`): ctx REAL, Pattern A en ambas lecturas
   *      de abajo, y se propaga real a `activateScheduledSub`/`recomputeUserStatus`
   *      (restaura `assertBranchDelGimnasio` en la migración de sede, D-05/D-07,
   *      antes salteada con `null`).
   *   2. `autoExpireDueSubscriptions` (barrido cron genuinamente cross-tenant,
   *      ver su propio comentario): `ctx = null`, ÚNICA excepción formalizada —
   *      Pattern D (`isNotNull`) en las 2 lecturas de abajo, mismo patrón que
   *      173-08/173-23 para PK-scoped sin ctx externo.
   */
  private async autoExpireSubscriptions(
    ctx: TenantContext | null,
    userId: number,
  ): Promise<void> {
    const today = new Date().toISOString().split("T")[0];

    // Reparación al leer (fix 2026-10-15): si una sucesora ya está `active`
    // y su predecesora sigue `active` en su último día (estado que dejaba el
    // cron antes del fix), se completa el traspaso acá. Así los socios que
    // quedaron superpuestos se arreglan apenas alguien abre la ficha, sin
    // esperar al día siguiente ni tocar datos a mano.
    const activeSuccessors = await this.db
      .select({
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
      })
      .from(schema.subscriptions)
      .where(
        and(
          ctx
            ? tenantWhere(schema.subscriptions, ctx)
            : isNotNull(schema.subscriptions.tenantId),
          eq(schema.subscriptions.userId, userId),
          eq(schema.subscriptions.status, "active"),
          isNotNull(schema.subscriptions.previousSubscriptionId),
        ),
      );
    await this.completePredecessorsOnLastDay(
      ctx,
      activeSuccessors.flatMap((s) =>
        s.previousSubscriptionId === null ? [] : [s.previousSubscriptionId],
      ),
    );

    // Find active subs past their end date
    const expiredSubs = await this.db
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .where(
        ctx
          ? and(
              tenantWhere(schema.subscriptions, ctx),
              eq(schema.subscriptions.userId, userId),
              eq(schema.subscriptions.status, "active"),
              sql`${schema.subscriptions.endDate} < ${today}`,
            )
          : and(
              isNotNull(schema.subscriptions.tenantId),
              eq(schema.subscriptions.userId, userId),
              eq(schema.subscriptions.status, "active"),
              sql`${schema.subscriptions.endDate} < ${today}`,
            ),
      );

    if (expiredSubs.length === 0) return;

    const expiredIds = expiredSubs.map((s) => s.id);

    // Find scheduled successors that should be activated. El guard
    // `startDate <= today` respeta una renovación con fecha de inicio POSTERIOR
    // al vencimiento de la actual (gap; hotfix 2026-07-06). Sin él, el successor
    // encadenado se activaba apenas vencía la predecesora, ignorando su startDate
    // futuro. Con gap, el successor queda "scheduled" (la predecesora pasa a
    // "expired", el socio queda inactivo durante el hueco) y se activa cuando
    // llega su startDate vía activateDueScheduledSubs (cron diario). Renovaciones
    // normales (startDate = endDate de la anterior) no cambian: al vencer,
    // endDate < today ⇒ startDate <= today, así que el successor se activa igual.
    const scheduledSuccessors = await this.db
      .select({
        id: schema.subscriptions.id,
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
      })
      .from(schema.subscriptions)
      .where(
        ctx
          ? and(
              tenantWhere(schema.subscriptions, ctx),
              eq(schema.subscriptions.userId, userId),
              eq(schema.subscriptions.status, "scheduled"),
              inArray(schema.subscriptions.previousSubscriptionId, expiredIds),
              sql`${schema.subscriptions.startDate} <= ${today}`,
            )
          : and(
              isNotNull(schema.subscriptions.tenantId),
              eq(schema.subscriptions.userId, userId),
              eq(schema.subscriptions.status, "scheduled"),
              inArray(schema.subscriptions.previousSubscriptionId, expiredIds),
              sql`${schema.subscriptions.startDate} <= ${today}`,
            ),
      );

    const hasScheduledSuccessor = new Set(
      scheduledSuccessors.map((s) => s.previousSubscriptionId),
    );

    // Mark subs with scheduled successor as "completed", others as "expired"
    const completedIds = expiredIds.filter((id) =>
      hasScheduledSuccessor.has(id),
    );
    const expiredOnlyIds = expiredIds.filter(
      (id) => !hasScheduledSuccessor.has(id),
    );

    if (completedIds.length > 0) {
      await this.db
        .update(schema.subscriptions)
        .set({ status: "completed" })
        .where(
          and(
            ctx
              ? tenantWhere(schema.subscriptions, ctx)
              : isNotNull(schema.subscriptions.tenantId),
            inArray(schema.subscriptions.id, completedIds),
          ),
        );
    }
    if (expiredOnlyIds.length > 0) {
      await this.db
        .update(schema.subscriptions)
        .set({ status: "expired" })
        .where(
          and(
            ctx
              ? tenantWhere(schema.subscriptions, ctx)
              : isNotNull(schema.subscriptions.tenantId),
            inArray(schema.subscriptions.id, expiredOnlyIds),
          ),
        );
    }

    // Phase 112-02: for every just-expired sub, tear down owned enrollments
    // through EnrollmentService.tearDownForSubscription — driven by
    // subscription_id so it covers ALL sources (plan_linked, plan_bundle,
    // admin_addon) in one call instead of the legacy bundle+linked pair.
    // Best-effort: not wrapped in a tx with the status flip above (would
    // require touching the activateScheduledSub path too — out of scope per
    // Phase 103 D-16). Safe because the method only acts on active|paused
    // enrollments and is idempotent — if the process crashes between steps,
    // the next getMemberSubscription call repairs.
    if (expiredOnlyIds.length > 0) {
      for (const subId of expiredOnlyIds) {
        await this.requireEnrollmentService().tearDownForSubscription(
          ctx,
          subId,
        );
      }
    }

    // Activate scheduled successors (handles program enrollment + branch migration
    // when the scheduled sub is for a different plan than the expiring one).
    //
    // Fase 174-06 (D-05/D-07, saldada): se propaga el MISMO `ctx` que recibió
    // este método. Camino member-facing → ctx real, `activateScheduledSub`
    // resuelve la migración de sede virtual→física con `assertBranchDelGimnasio`
    // (Pattern C restaurado, antes salteado). Camino cron
    // (`autoExpireDueSubscriptions`) → `ctx = null`, preserva el comportamiento
    // previo (única excepción formalizada, Task 2).
    for (const successor of scheduledSuccessors) {
      await this.activateScheduledSub(ctx, successor.id);
    }

    // Recompute users.status after the expiration. Without this, a user
    // whose only sub just expired keeps users.status='activo' indefinitely
    // (every other lifecycle path — assign/cancel/pause/renew/changePlan —
    // calls recomputeUserStatus, but the passive auto-expire was the
    // historical gap). recomputeUserStatus is idempotent and safe to run
    // even when scheduled successors were activated above.
    //
    // Fase 174-06 (D-05/D-07, saldada): mismo `ctx` propagado que arriba —
    // real en el camino member-facing, `null` únicamente en el barrido cron
    // (excepción formalizada, Task 2).
    await this.recomputeUserStatus(ctx, userId, this.db);
  }

  /**
   * Fix 2026-10-15 — cierra (`completed`) las predecesoras que siguen
   * `active` en su último día (endDate <= hoy) cuando su sucesora ya arrancó.
   *
   * Una renovación normal arranca el MISMO día que vence la anterior
   * (startDate = endDate), así que el cron `activateDueScheduledSubs` la
   * activa mientras la predecesora todavía no venció
   * (`autoExpireSubscriptions` recién la cierra con endDate < hoy, al día
   * siguiente). Durante ese día el socio quedaba con DOS presenciales
   * `active`: el admin mostraba la vieja como vigente y la renovación no
   * aparecía en ninguna tarjeta (no se podía cancelar ni cambiar), y al día
   * siguiente la predecesora terminaba `expired` en vez de `completed`.
   *
   * Solo toca predecesoras `active` en su último día: si todavía tienen días
   * por delante (fecha de renovación adelantada a mano, pausa que corrió el
   * vencimiento) o están pausadas, no se tocan. Idempotente: una ya
   * `completed` no matchea el guard por status.
   */
  private async completePredecessorsOnLastDay(
    ctx: TenantContext | null,
    predecessorIds: number[],
  ): Promise<void> {
    if (predecessorIds.length === 0) return;
    await this.db
      .update(schema.subscriptions)
      .set({ status: "completed" })
      .where(
        and(
          ctx
            ? tenantWhere(schema.subscriptions, ctx)
            : isNotNull(schema.subscriptions.tenantId),
          inArray(schema.subscriptions.id, predecessorIds),
          eq(schema.subscriptions.status, "active"),
          sql`${schema.subscriptions.endDate} <= ${todayDateString()}`,
        ),
      );
  }

  /**
   * Activate a scheduled subscription. Flips status to "active", and if the
   * incoming plan differs from the outgoing plan (scheduled plan change),
   * handles program enrollment transitions and branch migration from virtual.
   *
   * Fase 173 (D-05/ADO-07, T-173-14-04) → SALDADA en 174-06 (D-07):
   * `ctx: TenantContext | null` sigue siendo DELIBERADAMENTE nullable — sigue
   * habiendo DOS llamadores con acceso distinto a un `TenantContext`, pero
   * ahora ambos son legítimos (no uno "con deuda"):
   *   1. `activateDueScheduledSubs` (cron `auto-resume-pauses.ts`, ctx real
   *      vía `forEachActiveTenant`, D-01/CON-04): la migración de sede
   *      virtual→física de más abajo resuelve con `assertBranchDelGimnasio`
   *      y escribe el `id` ya validado.
   *   2. `autoExpireSubscriptions` (helper compartido por `getMemberSubscriptions`
   *      / `getMemberSubscriptionHistory`): fase 174-06 threadeó `ctx` REAL por
   *      todo el camino member-facing hasta sus ~8+1 call sites (incluye
   *      `pickSubscriptionForActivity` → `booking-service.ts`,
   *      `attendance/service.ts`, `jobs/mark-no-shows.ts`, y las rutas
   *      member-facing de la app) — la guarda `assertBranchDelGimnasio` ya
   *      corre en ESTE camino también. El único `ctx === null` que le sigue
   *      llegando a este método es el barrido cron genuinamente cross-tenant
   *      `autoExpireDueSubscriptions` (excepción `tenant-safe` formalizada,
   *      no deuda silenciosa — ver su propio comentario).
   */
  private async hasPausedSubInGroup(
    ctx: TenantContext | null,
    scheduledId: number,
    userId: number,
  ): Promise<boolean> {
    const [plan] = await this.db
      .select({
        planCategory: schema.subscriptionPlans.planCategory,
        specialLine: schema.subscriptionPlans.specialLine,
      })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .where(
        and(
          ctx
            ? tenantWhere(schema.subscriptions, ctx)
            : isNotNull(schema.subscriptions.tenantId),
          eq(schema.subscriptions.id, scheduledId),
        ),
      );
    if (!plan) return false;
    const [paused] = await this.db
      .select({ id: schema.subscriptions.id })
      .from(schema.subscriptions)
      .innerJoin(
        schema.subscriptionPlans,
        eq(schema.subscriptionPlans.id, schema.subscriptions.planId),
      )
      .where(
        and(
          ctx
            ? tenantWhere(schema.subscriptions, ctx)
            : isNotNull(schema.subscriptions.tenantId),
          eq(schema.subscriptions.userId, userId),
          eq(schema.subscriptions.status, "paused"),
          samePlanGroupCondition(plan),
        ),
      )
      .limit(1);
    return paused !== undefined;
  }

  private async activateScheduledSub(
    ctx: TenantContext | null,
    scheduledId: number,
  ): Promise<void> {
    const [scheduled] = await this.db
      .select({
        id: schema.subscriptions.id,
        userId: schema.subscriptions.userId,
        planId: schema.subscriptions.planId,
        branchId: schema.subscriptions.branchId,
        previousSubscriptionId: schema.subscriptions.previousSubscriptionId,
      })
      .from(schema.subscriptions)
      .where(
        and(
          ctx
            ? tenantWhere(schema.subscriptions, ctx)
            : isNotNull(schema.subscriptions.tenantId),
          eq(schema.subscriptions.id, scheduledId),
        ),
      );

    if (!scheduled) return;

    // Mientras la vigente del mismo grupo esté pausada, la renovación NO
    // arranca: queda `scheduled` y se corre cuando la pausa se reanude
    // (shiftScheduledSuccessors). Sin esto quedaban dos vivas del grupo.
    if (await this.hasPausedSubInGroup(ctx, scheduled.id, scheduled.userId)) {
      return;
    }

    await this.db
      .update(schema.subscriptions)
      .set({ status: "active" })
      .where(
        and(
          ctx
            ? tenantWhere(schema.subscriptions, ctx)
            : isNotNull(schema.subscriptions.tenantId),
          eq(schema.subscriptions.id, scheduledId),
        ),
      );

    // If there's no predecessor (shouldn't happen for scheduled), we're done.
    if (!scheduled.previousSubscriptionId) return;

    // Traspaso completo: la predecesora se cierra en el mismo paso (ver
    // `completePredecessorsOnLastDay`).
    await this.completePredecessorsOnLastDay(ctx, [
      scheduled.previousSubscriptionId,
    ]);

    // Phase 112 D-19: transfer admin add-ons from the predecessor sub to
    // the freshly-activated successor BEFORE any teardown below cancels
    // them. Runs on this.db (no tx — matches the existing best-effort
    // semantics of activateScheduledSub). Idempotent: re-running is safe
    // because the source sub no longer holds those rows after the first
    // pass. No-op when there are no add-ons (D-20).
    await this.requireEnrollmentService().transferAddons(
      scheduled.previousSubscriptionId,
      scheduled.id,
    );

    const [prevSub] = await this.db
      .select({
        planId: schema.subscriptions.planId,
        branchId: schema.subscriptions.branchId,
      })
      .from(schema.subscriptions)
      .where(
        and(
          ctx
            ? tenantWhere(schema.subscriptions, ctx)
            : isNotNull(schema.subscriptions.tenantId),
          eq(schema.subscriptions.id, scheduled.previousSubscriptionId),
        ),
      );

    if (!prevSub) return;

    // Same plan: nothing else to do (pure renewal, no transitions needed)
    if (prevSub.planId === scheduled.planId) return;

    // Different plan: handle program enrollment + branch migration
    const prevPlan = await this.getPlanById(ctx, prevSub.planId);
    const newPlan = await this.getPlanById(ctx, scheduled.planId);
    if (!prevPlan || !newPlan) return;

    // Phase 112-02: program enrollment transitions on scheduled plan-change
    // activation. Behavior preservation: legacy code (a) cancelled the old
    // linked-program enrollment when the new plan's linked program differed,
    // and (b) created the new enrollment ONLY if no active one already
    // existed (preserving currentWeek progress when the user happened to
    // have an enrollment for that program from a parallel path).
    //
    // Cancel-old: emulated via a direct UPDATE because the previous sub's
    // own enrollment is what we cancel (NOT the freshly-activated sub's
    // — tearDownForSubscription would try to act on scheduled.id which has
    // no rows yet). Keeping the cancel here avoids regressing the symmetric
    // "old plan had linkedProgramId, new doesn't" case.
    if (
      prevPlan.linkedProgramId &&
      prevPlan.linkedProgramId !== newPlan.linkedProgramId
    ) {
      // Delegate to tearDownForSubscription on the predecessor sub so the
      // cancel goes through the EnrollmentService chokepoint. Runs on
      // this.db (no tx — preserves the legacy best-effort semantics).
      await this.requireEnrollmentService().tearDownForSubscription(
        ctx,
        scheduled.previousSubscriptionId,
      );
    }

    // Create-new: only when the new plan exposes a programs binding AND the
    // user does not already hold an active enrollment for that program
    // (idempotency / progress-preservation). enrollFromPlan covers both
    // linkedProgramId and grantsAllPrograms branches; we wrap it in the
    // legacy guard so currentWeek=1 doesn't replace an in-flight enrollment.
    // Phase 156-03 (PLAN-03/D-07): project the new plan's program list so
    // enrollFromPlan resolves all → list → nothing; widen the guard. Runs on
    // this.db (no tx — preserves the legacy best-effort semantics of this
    // activation path). Dedupe inside enrollFromPlan keeps it idempotent.
    const newPlanProgramIds = await this.getPlanProgramIds(ctx, newPlan.id);
    if (
      (newPlan.linkedProgramId &&
        newPlan.linkedProgramId !== prevPlan.linkedProgramId) ||
      newPlan.grantsAllPrograms ||
      newPlanProgramIds.length > 0
    ) {
      let shouldEnrollLinked = true;
      if (newPlan.linkedProgramId) {
        const existing = await this.db
          .select({ id: schema.programEnrollments.id })
          .from(schema.programEnrollments)
          .where(
            and(
              eq(schema.programEnrollments.userId, scheduled.userId),
              eq(schema.programEnrollments.programId, newPlan.linkedProgramId),
              eq(schema.programEnrollments.status, "active"),
            ),
          )
          .limit(1);
        shouldEnrollLinked = existing.length === 0;
      }
      // WR-01 (156): llamar siempre a enrollFromPlan para que el grant por LISTA
      // (grantsAll / programIds) corra aunque haya una inscripción linked en
      // curso; anular SOLO el linked en ese caso (branch cancel-then-insert →
      // con null preserva currentWeek). La lista dedupea → no-op seguro.
      await this.requireEnrollmentService().enrollFromPlan(
        scheduled.userId,
        {
          id: newPlan.id,
          linkedProgramId: shouldEnrollLinked ? newPlan.linkedProgramId : null,
          grantsAllPrograms: newPlan.grantsAllPrograms,
          programIds: newPlanProgramIds,
        },
        scheduled.id,
      );
    }

    // Migrate member branch if currently on virtual branch. Fase 174-06
    // (D-07, saldada): con `ctx` real (camino member-facing, ahora la mayoría
    // de las corridas) usa Pattern A vía `tenantWhere`; `ctx === null`
    // (ÚNICA excepción formalizada, barrido cron `autoExpireDueSubscriptions`)
    // sigue con Pattern D (`isNotNull`) por PK propia.
    const [member] = await this.db
      .select({ branchId: schema.users.branchId })
      .from(schema.users)
      .where(
        ctx
          ? and(
              tenantWhere(schema.users, ctx),
              eq(schema.users.id, scheduled.userId),
            )
          : and(
              isNotNull(schema.users.tenantId),
              eq(schema.users.id, scheduled.userId),
            ),
      );

    if (member && member.branchId !== scheduled.branchId) {
      const [currentBranch] = await this.db
        .select({ isVirtual: schema.branches.isVirtual })
        .from(schema.branches)
        .where(eq(schema.branches.id, member.branchId));

      if (currentBranch?.isVirtual) {
        // Fase 173 (D-05/ADO-07, T-173-14-04) → 174-06 (D-07, saldada): con
        // `ctx` real (camino del cron `activateDueScheduledSubs` Y AHORA
        // TAMBIÉN el camino member-facing vía `autoExpireSubscriptions`),
        // resolver y validar la sede contra el gimnasio antes de escribirla —
        // mismo idioma que los 2 sitios gemelos de este archivo. Con
        // `ctx === null` (ÚNICA excepción formalizada, barrido cron
        // `autoExpireDueSubscriptions`), se preserva el comportamiento previo
        // SIN la guarda — exención `tenant-safe` documentada, no deuda.
        const resolvedBranchId = ctx
          ? (await assertBranchDelGimnasio(ctx, scheduled.branchId, this.db)).id
          : scheduled.branchId;
        await this.db
          .update(schema.users)
          // Recategorización (0185): mover de sede virtual a física es un
          // cambio deliberado → 'manual' para la ventana del cron.
          .set({
            branchId: resolvedBranchId,
            branchUpdatedAt: new Date(),
            branchSource: "manual",
          })
          .where(
            ctx
              ? and(
                  tenantWhere(schema.users, ctx),
                  eq(schema.users.id, scheduled.userId),
                )
              : and(
                  isNotNull(schema.users.tenantId),
                  eq(schema.users.id, scheduled.userId),
                ),
          );

        this.log.info(
          {
            userId: scheduled.userId,
            fromBranchId: member.branchId,
            toBranchId: resolvedBranchId,
          },
          "Migrated member from virtual branch on scheduled plan-change activation",
        );
      }
    }
  }

  /**
   * Get raw active/paused subscription (without auto-expire, for resume).
   */
  private async getActivePausedSubscriptionRaw(
    ctx: TenantContext,
    userId: number,
  ): Promise<{
    id: number;
    userId: number;
    status: string;
    pausedAt: Date | null;
    endDate: string | null;
    planCategory: PlanCategory;
    specialLine: string | null;
  } | null> {
    // Determinista: la pausada primero (con una renovación programada activa
    // al lado o varias vivas, "reanudar" apunta siempre a la pausada), después
    // la más nueva.
    const [row] = await this.db
      .select({
        id: schema.subscriptions.id,
        userId: schema.subscriptions.userId,
        status: schema.subscriptions.status,
        pausedAt: schema.subscriptions.pausedAt,
        endDate: schema.subscriptions.endDate,
        planCategory: schema.subscriptionPlans.planCategory,
        specialLine: schema.subscriptionPlans.specialLine,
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
          eq(schema.subscriptions.userId, userId),
          or(
            eq(schema.subscriptions.status, "active"),
            eq(schema.subscriptions.status, "paused"),
          ),
        ),
      )
      .orderBy(
        sql`CASE WHEN ${schema.subscriptions.status} = 'paused' THEN 0 ELSE 1 END`,
        desc(schema.subscriptions.id),
      )
      .limit(1);

    return row ?? null;
  }

  /**
   * Normalize the applied price type against the card-surcharge rule (D-04,
   * ALUM-03). The credit-card surcharge is a per-installation toggle stored in
   * `system_settings`; when it is OFF, a `credit_card` price type must resolve
   * to `regular` BEFORE the amount is computed (getBasePrice) AND before it is
   * persisted on the subscription, so the record never keeps `credit_card` with
   * a regular amount (the persisted-drift PATTERNS warns about).
   *
   * This is the single server-side point of truth for the gate: it covers both
   * the admin AssignPlanDialog (which sends `priceTypeApplied` straight from the
   * client — untrusted, PATTERNS finding 2) and the coach PoS (phase 148
   * coach-load-routes, which maps card→credit_card then calls assignPlan). The
   * UI may hide the card option, but the security lives here (149 D-04).
   *
   * Reuses SettingsService from plan 154-01 (the single reader of the canonical
   * keys) — no inline select.
   *
   * Phase 156 (PLAN-02 / D-04) adds the symmetric `zero` branch: when the Zero
   * price rule (`pricing.zero_price_enabled`) is OFF, `zero` normalizes to
   * `regular` here too, so a white-label install without the Zero price never
   * persists `zero` (covers assign/change/renew/preview/PoS and the boarding
   * pass — routed through this method — at the single point of truth). With the
   * rule ON (El Templo seed) the resolution is identity and nothing changes.
   * `regular` is always returned unchanged.
   */
  private async resolvePriceType(priceType: PriceType): Promise<PriceType> {
    const settingsService = new SettingsService(this.db, this.log);

    // credit_card → regular when the surcharge rule is OFF (154 D-04).
    if (priceType === "credit_card") {
      const surchargeEnabled = await settingsService.getCardSurchargeEnabled();
      if (surchargeEnabled) return priceType;

      this.log.info(
        { rule: PRICING_SETTINGS_KEYS.cardSurcharge },
        "card-surcharge rule OFF — normalizing credit_card price type to regular",
      );
      return "regular";
    }

    // zero → regular when the Zero price rule is OFF (156 D-04). Symmetric to the
    // card-surcharge gate: the persisted value stays 'regular' so the amount
    // (getBasePrice) matches — no drift.
    if (priceType === "zero") {
      const zeroEnabled = await settingsService.getZeroPriceEnabled();
      if (zeroEnabled) return priceType;

      this.log.info(
        { rule: PRICING_SETTINGS_KEYS.zeroPrice },
        "zero-price rule OFF — normalizing zero price type to regular",
      );
      return "regular";
    }

    return priceType;
  }

  /**
   * Get the base price for a plan given the price type.
   */
  private getBasePrice(plan: PlanDetail, priceType: PriceType): number {
    switch (priceType) {
      case "regular":
        return plan.priceRegular;
      case "zero":
        return plan.priceZero;
      case "credit_card":
        return plan.priceCreditCard ?? plan.priceRegular;
    }
  }

  /**
   * Resolve goalPlanType from a plan's linked program.
   * Returns null if no linked program or program has no goalPlanType.
   */
  private async resolveGoalPlanType(
    linkedProgramId: number | null,
  ): Promise<string | null> {
    if (!linkedProgramId) return null;
    const [program] = await this.db
      .select({ goalPlanType: schema.programs.goalPlanType })
      .from(schema.programs)
      .where(eq(schema.programs.id, linkedProgramId))
      .limit(1);
    return program?.goalPlanType ?? null;
  }

  /**
   * Map a raw plan row to PlanListItem, resolving goalPlanType from linked program.
   *
   * Fase 174-02: `ctx: TenantContext | null` — pass-through desde `getPlanById`
   * (único caller que puede traer `null`, vía `activateScheduledSub`) y
   * `listPlans` (ctx real). `resolveGoalPlanType` NO se toca acá: lee
   * `programs`, tabla fuera de la lista de 174-02 (D-02, deuda pre-existente).
   */
  private async mapPlanRow(
    ctx: TenantContext | null,
    row: typeof schema.subscriptionPlans.$inferSelect,
  ): Promise<PlanListItem> {
    const goalPlanType = await this.resolveGoalPlanType(
      row.linkedProgramId ?? null,
    );
    const programIds = await this.getPlanProgramIds(ctx, row.id);
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      planTier: row.planTier as PlanTier,
      bookingMode: row.bookingMode as BookingMode,
      priceRegular: row.priceRegular,
      priceZero: row.priceZero,
      priceCreditCard: row.priceCreditCard,
      durationDays: row.durationDays,
      classesPerWeek: row.classesPerWeek,
      monthlyClassBudget: row.monthlyClassBudget ?? null,
      requiresPresencial: row.requiresPresencial,
      specialLine: row.specialLine ?? null,
      multiBranch: row.multiBranch,
      isTrial: row.isTrial,
      allowsInvitationDiscount: row.allowsInvitationDiscount,
      isGroup: row.isGroup,
      planCategory: row.planCategory as PlanCategory,
      goalPlanType,
      linkedProgramId: row.linkedProgramId ?? null,
      groupMaxMembers: row.groupMaxMembers,
      isActive: row.isActive,
      isArchived: row.isArchived,
      country: row.country as "AR" | "ES",
      currency: row.currency as "ARS" | "EUR",
      grantsAllPrograms: row.grantsAllPrograms ?? false,
      programIds,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  // ─── Class Usage ─────────────────────────────────────────────────────────

  /**
   * Get class usage information for a member's current subscription.
   * Returns weekly attendance count, remaining classes, fixed days, and booking mode.
   *
   * Fase 173 (D-13, cascada mecánica): `ctx` PRIMERO, solo para reenviar a
   * `getMemberSubscription`.
   */
  async getClassUsageThisWeek(
    ctx: TenantContext,
    userId: number,
    subscriptionId?: number,
  ): Promise<ClassUsageInfo> {
    // Con subscriptionId se lee esa sub puntual (p. ej. la presencial vencida
    // que el admin va a renovar, para mostrar y precargar sus turnos); sin él,
    // la vigente.
    const sub =
      subscriptionId !== undefined
        ? await this.getSubscriptionById(ctx, subscriptionId)
        : await this.getMemberSubscription(ctx, userId);
    if (!sub || sub.userId !== userId) {
      throw new NotFoundError("No se encontro suscripcion activa");
    }

    // Get the plan to determine booking mode and weekly limit
    const plan = await this.getPlanById(ctx, sub.planId);
    if (!plan) {
      throw new NotFoundError("Plan no encontrado");
    }

    // Calculate current Mon-Sun week boundaries
    const now = new Date();
    const dayOfWeek = now.getDay(); // 0=Sun, 1=Mon, ...
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const monday = new Date(now);
    monday.setDate(now.getDate() + mondayOffset);
    monday.setHours(0, 0, 0, 0);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);

    // Count confirmed attendance this week
    const [result] = await this.db
      .select({ count: sql<number>`COUNT(*)` })
      .from(schema.attendance)
      .where(
        and(
          tenantWhere(schema.attendance, ctx),
          eq(schema.attendance.memberId, userId),
          eq(schema.attendance.status, "confirmado"),
          sql`${schema.attendance.checkedInAt} >= ${monday.toISOString().slice(0, 19).replace("T", " ")}`,
          sql`${schema.attendance.checkedInAt} <= ${sunday.toISOString().slice(0, 19).replace("T", " ")}`,
          // Fase 204 D-18: las visitas Wellhub van por separado del plan
          notWellhubAttendanceSql(),
        ),
      );

    const classesUsedThisWeek = Number(result?.count ?? 0);

    // Get scheduleIds and slot details from subscription_schedules
    const scheduleIds = await this.getSubscriptionScheduleIds(ctx, sub.id);
    const scheduleSlots =
      scheduleIds.length > 0
        ? await this.getScheduleSlotDetails(ctx, scheduleIds)
        : [];

    return {
      classesRemaining: sub.classesRemaining,
      classesBudget: sub.classesBudget,
      classesUsedThisWeek,
      weeklyLimit: plan.classesPerWeek,
      bookingMode: plan.bookingMode,
      multiBranch: plan.multiBranch,
      scheduleIds,
      scheduleSlots,
      bonusUsage: { applicable: false }, // filled in by route handler
    };
  }

  /**
   * Fetch scheduleIds from subscription_schedules for a given subscription.
   */
  private async getSubscriptionScheduleIds(
    ctx: TenantContext,
    subscriptionId: number,
  ): Promise<number[]> {
    const rows = await this.db
      .select({ scheduleId: schema.subscriptionSchedules.scheduleId })
      .from(schema.subscriptionSchedules)
      .where(
        and(
          tenantWhere(schema.subscriptionSchedules, ctx),
          eq(schema.subscriptionSchedules.subscriptionId, subscriptionId),
        ),
      );
    return rows.map((r) => r.scheduleId);
  }

  /**
   * Fetch schedule slot details (day, time, activity) for given schedule IDs.
   *
   * Fase 174.1-05b: `ctx` REQUERIDO — su único caller (`getClassUsageThisWeek`)
   * ya lo trae real (no nullable).
   */
  private async getScheduleSlotDetails(
    ctx: TenantContext,
    scheduleIds: number[],
  ): Promise<
    Array<{
      id: number;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      activityName: string;
    }>
  > {
    if (scheduleIds.length === 0) return [];
    const rows = await this.db
      .select({
        id: schema.schedules.id,
        dayOfWeek: schema.schedules.dayOfWeek,
        startTime: schema.schedules.startTime,
        endTime: schema.schedules.endTime,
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
          inArray(schema.schedules.id, scheduleIds),
        ),
      )
      .orderBy(schema.schedules.dayOfWeek, schema.schedules.startTime);
    return rows;
  }

  /**
   * Enrich a mapped SubscriptionDetail with scheduleIds from subscription_schedules.
   *
   * Fase 174-02: `ctx: TenantContext` — sus dos callers (`getMemberSubscription`,
   * `getSubscriptionById`) siempre resuelven ctx real.
   */
  private async enrichWithScheduleIds(
    ctx: TenantContext,
    detail: SubscriptionDetail,
  ): Promise<SubscriptionDetail> {
    const scheduleIds = await this.getSubscriptionScheduleIds(ctx, detail.id);
    return { ...detail, scheduleIds };
  }

  /**
   * Batch variant of enrichWithScheduleIds for list endpoints.
   *
   * The per-row enrich (`Promise.all(details.map(enrichWithScheduleIds))`) fired
   * one subscription_schedules query per subscription — an N+1 that, for a member
   * with a long history, holds a pool connection per row and starves the pool
   * under concurrent admin load (root cause of the simultaneous 10s timeouts on
   * the member detail tab). This collapses it to a single `IN (...)` query.
   *
   * Fase 174.1-05b: `ctx` REQUERIDO PERO nullable (`TenantContext | null`) —
   * sus dos callers difieren: `getMemberSubscriptions` sigue con Pattern D
   * (`ctx` nullable, deuda de la 174 sin cerrar acá) y
   * `getMemberSubscriptionHistory` ya resuelve ctx real. Mismo molde que
   * `getPlanById`/`autoExpireSubscriptions`.
   */
  private async enrichManyWithScheduleIds(
    ctx: TenantContext | null,
    details: SubscriptionDetail[],
  ): Promise<SubscriptionDetail[]> {
    if (details.length === 0) return details;

    const rows = await this.db
      .select({
        subscriptionId: schema.subscriptionSchedules.subscriptionId,
        scheduleId: schema.subscriptionSchedules.scheduleId,
      })
      .from(schema.subscriptionSchedules)
      .where(
        and(
          ctx
            ? tenantWhere(schema.subscriptionSchedules, ctx)
            : isNotNull(schema.subscriptionSchedules.tenantId),
          inArray(
            schema.subscriptionSchedules.subscriptionId,
            details.map((d) => d.id),
          ),
        ),
      );

    const bySubscription = new Map<number, number[]>();
    for (const row of rows) {
      const existing = bySubscription.get(row.subscriptionId);
      if (existing) {
        existing.push(row.scheduleId);
      } else {
        bySubscription.set(row.subscriptionId, [row.scheduleId]);
      }
    }

    return details.map((detail) => ({
      ...detail,
      scheduleIds: bySubscription.get(detail.id) ?? [],
    }));
  }

  /**
   * Map a raw subscription join row to SubscriptionDetail.
   */
  private mapSubscriptionRow(row: {
    id: number;
    userId: number;
    planId: number;
    planName: string;
    planTier: string;
    planCategory: string;
    specialLine: string | null;
    branchId: number;
    branchName: string;
    status: string;
    startDate: string;
    endDate: string | null;
    pricePaid: number;
    priceTypeApplied: string;
    auraDiscount: number | null;
    auraDiscountPercent: number | null;
    referralDiscountPercent: number | null;
    referralDiscountAmount: number | null;
    boardingPassUsed: boolean;
    priceOverrideAmount: number | null;
    priceOverrideReason: string | null;
    pausedAt: Date | null;
    pauseEndDate: string | null;
    resumedAt: Date | null;
    cancelledAt: Date | null;
    classesRemaining: number | null;
    classesBudget: number | null;
    previousSubscriptionId: number | null;
    replacementCredits: number | null;
    notes: string | null;
    currency: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): SubscriptionDetail {
    return {
      id: row.id,
      userId: row.userId,
      planId: row.planId,
      planName: row.planName,
      planTier: row.planTier as PlanTier,
      planCategory: row.planCategory as PlanCategory,
      specialLine: row.specialLine ?? null,
      branchId: row.branchId,
      branchName: row.branchName,
      status: row.status as SubscriptionStatus,
      startDate: row.startDate,
      endDate: row.endDate,
      pricePaid: row.pricePaid,
      priceTypeApplied: row.priceTypeApplied as PriceType,
      auraDiscount: row.auraDiscount,
      auraDiscountPercent: row.auraDiscountPercent,
      referralDiscountPercent: row.referralDiscountPercent,
      referralDiscountAmount: row.referralDiscountAmount,
      boardingPassUsed: row.boardingPassUsed,
      priceOverrideAmount: row.priceOverrideAmount,
      priceOverrideReason: row.priceOverrideReason,
      pausedAt: row.pausedAt?.toISOString() ?? null,
      pauseEndDate: row.pauseEndDate,
      resumedAt: row.resumedAt?.toISOString() ?? null,
      cancelledAt: row.cancelledAt?.toISOString() ?? null,
      classesRemaining: row.classesRemaining,
      classesBudget: row.classesBudget,
      previousSubscriptionId: row.previousSubscriptionId,
      replacementCredits: row.replacementCredits ?? 0,
      scheduleIds: [], // populated by enrichWithScheduleIds
      notes: row.notes,
      currency: (row.currency ?? "ARS") as "ARS" | "EUR",
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  // ─── Promo Plans ──────────────────────────────────────────────────────────

  /**
   * List all promo plans ordered by most recent first, optionally filtered
   * by country scope (enforced by the route layer via request.scope.country).
   */
  // Fase 174 (D-01/D-02, ADO-03): `ctx` primero en las 4 — único call site
  // de cada una (`routes.ts`, ya con `assertTenant`). `getPlanById` sigue
  // crudo (FRONTERA 174-02).
  async listPromoPlans(
    ctx: TenantContext,
    filters: ListPromoPlansFilters = {},
  ): Promise<PromoListItem[]> {
    const rows = await this.db
      .select()
      .from(schema.promoPlans)
      .where(
        and(
          tenantWhere(schema.promoPlans, ctx),
          filters.country !== undefined
            ? eq(schema.promoPlans.country, filters.country)
            : undefined,
        ),
      )
      .orderBy(desc(schema.promoPlans.createdAt));
    return rows.map((r) => ({
      ...r,
      startDate: r.startDate.toISOString(),
      expiryDate: r.expiryDate.toISOString(),
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    }));
  }

  /**
   * Create a new promo plan. Validates the referenced subscription plan
   * exists and the promo code is unique. The promo inherits its country from
   * the referenced subscription plan so it can never drift cross-country.
   */
  async createPromo(
    ctx: TenantContext,
    input: CreatePromoInput,
  ): Promise<PromoListItem> {
    // Validate subscription plan exists
    const plan = await this.getPlanById(ctx, input.subscriptionPlanId);
    if (!plan) {
      throw new NotFoundError("Plan de suscripcion no encontrado");
    }

    // Check unique promo code
    const [existing] = await this.db
      .select({ id: schema.promoPlans.id })
      .from(schema.promoPlans)
      .where(
        and(
          tenantWhere(schema.promoPlans, ctx),
          eq(schema.promoPlans.promoCode, input.promoCode),
        ),
      )
      .limit(1);
    if (existing) {
      throw new ConflictError("El codigo promo ya existe");
    }

    const result = await this.db.insert(schema.promoPlans).values(
      tenantValues(ctx, {
        name: input.name,
        promoCode: input.promoCode,
        planDurationDays: input.planDurationDays,
        startDate: new Date(input.startDate),
        expiryDate: new Date(input.expiryDate),
        promoType: input.promoType,
        subscriptionPlanId: input.subscriptionPlanId,
        country: plan.country,
      }),
    );

    const promoId = Number(result[0].insertId);
    const [promo] = await this.db
      .select()
      .from(schema.promoPlans)
      .where(
        and(
          tenantWhere(schema.promoPlans, ctx),
          eq(schema.promoPlans.id, promoId),
        ),
      );
    return {
      ...promo,
      startDate: promo.startDate.toISOString(),
      expiryDate: promo.expiryDate.toISOString(),
      createdAt: promo.createdAt.toISOString(),
      updatedAt: promo.updatedAt.toISOString(),
    };
  }

  /**
   * Update an existing promo plan (name, dates, duration, type, plan).
   */
  async updatePromo(
    ctx: TenantContext,
    promoId: number,
    input: UpdatePromoInput,
  ): Promise<PromoListItem> {
    const [existing] = await this.db
      .select({ id: schema.promoPlans.id })
      .from(schema.promoPlans)
      .where(
        and(
          tenantWhere(schema.promoPlans, ctx),
          eq(schema.promoPlans.id, promoId),
        ),
      );
    if (!existing) {
      throw new NotFoundError("Promo no encontrada");
    }

    if (input.subscriptionPlanId) {
      const plan = await this.getPlanById(ctx, input.subscriptionPlanId);
      if (!plan) {
        throw new NotFoundError("Plan de suscripcion no encontrado");
      }
    }

    const updates: Record<string, unknown> = {};
    if (input.name !== undefined) updates.name = input.name;
    if (input.planDurationDays !== undefined)
      updates.planDurationDays = input.planDurationDays;
    if (input.startDate !== undefined)
      updates.startDate = new Date(input.startDate);
    if (input.expiryDate !== undefined)
      updates.expiryDate = new Date(input.expiryDate);
    if (input.promoType !== undefined) updates.promoType = input.promoType;
    if (input.subscriptionPlanId !== undefined)
      updates.subscriptionPlanId = input.subscriptionPlanId;

    await this.db
      .update(schema.promoPlans)
      .set(updates)
      .where(
        and(
          tenantWhere(schema.promoPlans, ctx),
          eq(schema.promoPlans.id, promoId),
        ),
      );

    const [promo] = await this.db
      .select()
      .from(schema.promoPlans)
      .where(
        and(
          tenantWhere(schema.promoPlans, ctx),
          eq(schema.promoPlans.id, promoId),
        ),
      );
    return {
      ...promo,
      startDate: promo.startDate.toISOString(),
      expiryDate: promo.expiryDate.toISOString(),
      createdAt: promo.createdAt.toISOString(),
      updatedAt: promo.updatedAt.toISOString(),
    };
  }

  /**
   * Deactivate a promo plan by setting isActive to false.
   */
  async deactivatePromo(ctx: TenantContext, promoId: number): Promise<void> {
    const [promo] = await this.db
      .select({ id: schema.promoPlans.id })
      .from(schema.promoPlans)
      .where(
        and(
          tenantWhere(schema.promoPlans, ctx),
          eq(schema.promoPlans.id, promoId),
        ),
      );
    if (!promo) {
      throw new NotFoundError("Promo no encontrada");
    }
    await this.db
      .update(schema.promoPlans)
      .set({ isActive: false })
      .where(
        and(
          tenantWhere(schema.promoPlans, ctx),
          eq(schema.promoPlans.id, promoId),
        ),
      );
  }

  /**
   * Count/category rules for a fixed-anchor selection, shared by assignPlan
   * and renewSubscription: fixed plans require exactly classesPerWeek slots,
   * flexible presencial plans accept 0..classesPerWeek partial anchors, and
   * online plans never carry schedules. Callers still run validateAnchorSet
   * for existence/branch/day checks when the selection is non-empty.
   */
  private assertScheduleSelectionForPlan(
    plan: {
      bookingMode: string;
      planCategory: string;
      classesPerWeek: number | null;
      monthlyClassBudget?: number | null;
    },
    scheduleIds: number[],
  ): void {
    if (plan.bookingMode === "fixed") {
      if (scheduleIds.length === 0) {
        throw new BadRequestError(
          "Para planes fijos se requiere scheduleIds con los horarios seleccionados",
        );
      }
      if (
        plan.classesPerWeek !== null &&
        scheduleIds.length !== plan.classesPerWeek
      ) {
        throw new BadRequestError(
          `Debes seleccionar exactamente ${plan.classesPerWeek} horarios (classesPerWeek). Seleccionaste ${scheduleIds.length}.`,
        );
      }
      return;
    }
    if (scheduleIds.length === 0) return;
    if (plan.planCategory !== "presencial") {
      throw new BadRequestError("Este plan no admite turnos fijos");
    }
    // Pack (2026-12-01): los turnos fijos generan reservas toda la vigencia
    // (90 días) sin mirar el tope de 20 — se reserva clase por clase.
    if (
      isClassPackPlan({
        planCategory: plan.planCategory as PlanCategory,
        classesPerWeek: plan.classesPerWeek,
        monthlyClassBudget: plan.monthlyClassBudget ?? null,
      })
    ) {
      throw new BadRequestError(
        "Los planes con tope total de clases no admiten turnos fijos: se reserva clase por clase",
      );
    }
    if (
      plan.classesPerWeek !== null &&
      scheduleIds.length > plan.classesPerWeek
    ) {
      throw new BadRequestError(
        `Podes elegir hasta ${plan.classesPerWeek} turnos fijos. Seleccionaste ${scheduleIds.length}.`,
      );
    }
  }

  /**
   * Validate a candidate set of fixed-anchor scheduleIds.
   *
   * Enforces (in order):
   *  - schedules exist
   *  - schedules are active
   *  - branch scoping policy:
   *      plan.multiBranch=false → every slot must belong to anchorBranchId
   *      plan.multiBranch=true  → every slot must be in the same country as
   *        anchorBranchId. Cross-country anchors are always rejected (mirrors
   *        the booking-service.ts cross-country guard for ad-hoc bookings).
   *  - one slot per dayOfWeek (no two anchors stacked on the same day)
   *
   * Returns the loaded schedule rows so callers don't re-query.
   */
  // Fase 174-02: `ctx: TenantContext` — sus 5 call sites (assignPlan,
  // changeFixedSchedules, changePlanNow, changePlanAfterCurrent,
  // renewSubscription) ya resuelven ctx real.
  private async validateAnchorSet(
    ctx: TenantContext,
    scheduleIds: number[],
    anchorBranchId: number,
    plan: { multiBranch: boolean },
  ): Promise<Array<{ id: number; branchId: number; dayOfWeek: number }>> {
    const scheduleRows = await this.db
      .select({
        id: schema.schedules.id,
        branchId: schema.schedules.branchId,
        isActive: schema.schedules.isActive,
        dayOfWeek: schema.schedules.dayOfWeek,
      })
      .from(schema.schedules)
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          inArray(schema.schedules.id, scheduleIds),
        ),
      );

    if (scheduleRows.length !== scheduleIds.length) {
      const foundIds = new Set(scheduleRows.map((s) => s.id));
      const missing = scheduleIds.filter((id) => !foundIds.has(id));
      throw new BadRequestError(
        `Horarios no encontrados: ${missing.join(", ")}`,
      );
    }

    for (const row of scheduleRows) {
      if (!row.isActive) {
        throw new BadRequestError(
          `El horario ${row.id} esta inactivo. Solo se pueden seleccionar horarios activos.`,
        );
      }
    }

    const otherBranchAnchors = scheduleRows.filter(
      (r) => r.branchId !== anchorBranchId,
    );
    if (otherBranchAnchors.length > 0) {
      if (!plan.multiBranch) {
        throw new BadRequestError(
          `El horario ${otherBranchAnchors[0].id} no pertenece a la sucursal seleccionada`,
        );
      }
      const branchIds = Array.from(
        new Set([anchorBranchId, ...otherBranchAnchors.map((r) => r.branchId)]),
      );
      const branchRows = await this.db
        .select({
          id: schema.branches.id,
          country: schema.branches.country,
        })
        .from(schema.branches)
        .where(
          and(
            tenantWhere(schema.branches, ctx),
            inArray(schema.branches.id, branchIds),
          ),
        );

      const anchorCountry = branchRows.find(
        (b) => b.id === anchorBranchId,
      )?.country;
      if (!anchorCountry) {
        throw new BadRequestError(`Sucursal ${anchorBranchId} no encontrada`);
      }
      for (const row of otherBranchAnchors) {
        const branchCountry = branchRows.find(
          (b) => b.id === row.branchId,
        )?.country;
        if (branchCountry !== anchorCountry) {
          throw new BadRequestError(
            `El horario ${row.id} pertenece a una sucursal de otro país`,
          );
        }
      }
    }

    const dayCounts = new Map<number, number>();
    for (const row of scheduleRows) {
      dayCounts.set(row.dayOfWeek, (dayCounts.get(row.dayOfWeek) ?? 0) + 1);
    }
    const duplicates = [...dayCounts.entries()].filter(([, n]) => n > 1);
    if (duplicates.length > 0) {
      const dayNames: Record<number, string> = {
        1: "lunes",
        2: "martes",
        3: "miércoles",
        4: "jueves",
        5: "viernes",
        6: "sábado",
        7: "domingo",
      };
      const labels = duplicates.map(([dow]) => dayNames[dow] ?? `día ${dow}`);
      throw new BadRequestError(
        `No se puede elegir más de un turno fijo el mismo día: ${labels.join(", ")}`,
      );
    }

    return scheduleRows.map((r) => ({
      id: r.id,
      branchId: r.branchId,
      dayOfWeek: r.dayOfWeek,
    }));
  }

  /**
   * Phase 103 (R5/R6/D-01): single source of truth for users.status after
   * any subscription mutation. Replaces the deleted Phase 102-07 trial
   * conversion helper — the converted_at logic is folded into the same
   * UPDATE so a single round-trip fixes both columns atomically.
   *
   * MUST be called inside a db.transaction() — the caller passes its tx
   * handle so the status update rolls back atomically with the subscription
   * mutation that triggered it (D-16, SPEC Constraint "Atomic transitions").
   *
   * One-statement UPDATE (Option B per RESEARCH §3) — avoids a read-then-
   * write race in concurrent sub-assignment flows:
   *  - status='activo' if user has any sub with subscription_status IN
   *    ('active','paused') AND not expired
   *  - else if user.status was 'activo' or 'inactivo' (paying history) →
   *    status='inactivo' (D-04: never demote a paying-history user back to
   *    freemium/prueba)
   *  - else leave status unchanged (freemium/prueba without sub stays as-is)
   *  - converted_at: set to CURRENT_TIMESTAMP if NULL AND new status is
   *    'activo' AND user has any is_trial booking (Phase 102-07 absorbed)
   *
   * Phase 114 (D-32 / D-33): the SAME conversion predicate also gates two
   * additional lead-lifecycle writes folded into this UPDATE so they share
   * the parent subscription transaction (atomic rollback):
   *  - lead_status = 'ganado' on first conversion of a trial user (override
   *    of the 'en_seguimiento' default seeded by POST /admin/members/trial).
   *  - lead_notes = '<plan.name>' on first conversion ONLY IF lead_notes IS
   *    NULL OR empty string. Pre-existing manual notes are NEVER overwritten.
   * D-34 keeps the hook scoped to subscription create — admin-initiated
   * lead_status flips go through PATCH /admin/leads/:userId (Plan 04) which
   * deliberately does NOT touch lead_notes.
   *
   * Fase 173 (D-13, alcance objetivo) → 174-06 (D-07, saldada): `ctx:
   * TenantContext | null` — este es el ÚNICO acceso de `subscriptions/service.ts`
   * a `user_status_history` y uno de los ~15 a `users`, y tiene 11 llamadores.
   * 10 de ellos ya resuelven `ctx` real (assignPlan, pauseSubscription,
   * resumeSubscription, compensateDays, changePlanNow, changePlanAfterCurrent,
   * renewSubscription, bulkMigratePlan, editSubscriptionStartDate,
   * activateDueScheduledSubs) y lo pasan. `autoExpireSubscriptions` AHORA
   * también pasa `ctx` real por el camino member-facing (helper compartido por
   * `getMemberSubscriptions`/`getMemberSubscriptionHistory`, threadeado hasta
   * `scheduling/booking-service.ts` y rutas member-facing de la app). El único
   * `null` que le sigue llegando es el barrido cron genuinamente cross-tenant
   * `autoExpireDueSubscriptions` — excepción `tenant-safe` formalizada (Task 2
   * de 174-06), no deuda silenciosa.
   */
  private async recomputeUserStatus(
    ctx: TenantContext | null,
    userId: number,
    tx: MySql2Database<typeof schema>,
  ): Promise<void> {
    // 'activo' requires a sub that has actually started — a 'scheduled' sub
    // (or an 'active' sub whose startDate is still in the future) does NOT
    // make the member active today. Hence the s.start_date <= CURDATE() guard.
    //
    // Phase 117 (D-10): forward-only status history hook. Read the CURRENT
    // status BEFORE the UPDATE so we can compare it against the new value
    // afterwards and record a row in user_status_history only when the status
    // effectively changed (forward-only — never insert when from == to). The
    // INSERT runs inside the same tx so it rolls back atomically with the
    // subscription transition (T-117-04).
    // Fase 173 (ADO-02) → 174-06 (D-07, saldada): con `ctx === null` (ÚNICA
    // excepción formalizada que le sigue llegando, el barrido cron
    // `autoExpireDueSubscriptions`) el acceso sigue siendo por PK propia
    // (`users.id`, globalmente única) — el guard `isNotNull(tenantId)` (mismo
    // patrón que 173-08 aplicó a métodos PK-scoped sin ctx externo) satisface
    // al sentinel sin inventar una quinta fuente de TenantContext.
    const beforeRows = await tx
      .select({ status: schema.users.status })
      .from(schema.users)
      .where(
        ctx
          ? and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId))
          : and(isNotNull(schema.users.tenantId), eq(schema.users.id, userId)),
      );
    const statusBefore = beforeRows[0]?.status ?? null;

    // MySQL evaluates SET assignments LEFT-TO-RIGHT and later expressions
    // see already-assigned values for earlier columns in the same row
    // (https://dev.mysql.com/doc/refman/8.0/en/update.html). The Phase 114
    // lead_status / purchased_plan_id branches (and the Phase 163
    // lead_status_source branch) all gate on `u.converted_at IS NULL`
    // (D-32: "first conversion"), so they MUST be assigned BEFORE the
    // converted_at column itself is written — otherwise they'd see the
    // freshly-set CURRENT_TIMESTAMP and the conversion gate would always
    // be false on the very write that should trigger them. Order matters.
    //
    // Fase 173 (D-13): el gimnasio se nombra INLINE en el statement (mordida
    // 2.6 del mapa de patrones — un `const` de arriba no cuenta para el
    // lint), condicionado a que `ctx` este resuelto (ver docblock del
    // metodo). El fragmento queda vacio cuando `ctx` es null, preservando el
    // comportamiento previo tal cual.
    // Fase 194 D-03: "membresía vigente" tiene UNA sola definición
    // (`shared/membership.ts`) — un plan `is_trial` da ACCESO, nunca
    // MEMBRESÍA, así que una sub is_trial vigente NO pone `activo` ni dispara
    // la conversión de lead. El gate se arma UNA vez y se reusa en el CASE de
    // `activo` y en los 4 CASE de lead. Sin referencia a `ctx` (igual que el
    // EXISTS de antes: correlacionado por `u.id`, que es de un solo gimnasio);
    // el filtro de gimnasio del statement sigue siendo el fragmento condicional
    // inline del WHERE de abajo.
    /* tenant-safe: EXISTS correlacionado por u.id (un solo gimnasio), viaja
       dentro del UPDATE de abajo, que acota por u.tenant_id inline. */
    const membershipGate = sql`EXISTS (
              SELECT 1 FROM subscriptions s
              WHERE s.user_id = u.id
                AND ${membershipInEffectSql("s")}
            )`;

    // Fase 194 D-18: el gate de conversión de lead acepta "tiene SP"
    // (`bookings.is_trial=1`, como siempre) O "compró una membresía paga después
    // de activar una invitación". Las reservas del invitado NO se marcan
    // `is_trial` (contaminaría las métricas de SP), por eso la invitación es una
    // rama propia. La rama de invitación respeta una marca MANUAL del lead
    // (`leadOriginGate`); la fecha de conversión se sella igual (`convertedAtGate`).
    // Las dos ramas de invitación viven en `referrals/invitation-conversion.ts`.
    /* tenant-safe: EXISTS correlacionados por u.id (un solo gimnasio), viajan dentro del UPDATE de abajo, que acota por u.tenant_id inline. */
    const spOrigin = sql`EXISTS (
              SELECT 1 FROM bookings b
              WHERE b.member_id = u.id AND b.is_trial = 1
            )`;
    const leadOriginGate = sql`(${spOrigin} OR ${invitationLeadGateSql()})`;
    const convertedAtGate = sql`(${spOrigin} OR ${invitationConvertedAtGateSql()})`;

    await tx.execute(sql`
      UPDATE users u
      SET
        u.status = CASE
          WHEN ${membershipGate} THEN 'activo'
          WHEN u.status IN ('activo','inactivo') THEN 'inactivo'
          ELSE u.status
        END,
        u.lead_status = CASE
          WHEN u.converted_at IS NULL
            AND ${membershipGate}
            AND ${leadOriginGate}
          THEN 'ganado'
          ELSE u.lead_status
        END,
        u.lead_status_source = CASE
          WHEN u.converted_at IS NULL
            AND ${membershipGate}
            AND ${leadOriginGate}
          THEN 'auto'
          ELSE u.lead_status_source
        END,
        u.purchased_plan_id = CASE
          WHEN u.converted_at IS NULL
            AND u.purchased_plan_id IS NULL
            AND ${membershipGate}
            AND ${leadOriginGate}
          THEN (
            SELECT s2.plan_id
            FROM subscriptions s2
            WHERE s2.user_id = u.id
              AND ${membershipInEffectSql("s2")}
            ORDER BY s2.created_at DESC
            LIMIT 1
          )
          ELSE u.purchased_plan_id
        END,
        u.converted_at = CASE
          WHEN u.converted_at IS NULL
            AND ${membershipGate}
            AND ${convertedAtGate}
          THEN CURRENT_TIMESTAMP
          ELSE u.converted_at
        END
      WHERE u.id = ${userId}
        ${ctx ? sql`AND u.tenant_id = ${ctx.tenantId}` : sql`AND u.tenant_id IS NOT NULL`}
    `);

    // Phase 117 (D-10): re-read the status AFTER the UPDATE. Forward-only —
    // insert a history row ONLY when the effective value changed. The new
    // status read goes here (after the execute), never before, because the
    // CASE above may flip it. Same tx → rolls back with the transition.
    const afterRows = await tx
      .select({ status: schema.users.status })
      .from(schema.users)
      .where(
        ctx
          ? and(tenantWhere(schema.users, ctx), eq(schema.users.id, userId))
          : and(isNotNull(schema.users.tenantId), eq(schema.users.id, userId)),
      );
    const statusAfter = afterRows[0]?.status ?? null;

    if (statusAfter !== null && statusAfter !== statusBefore) {
      // Fase 173 (D-13): `tenantValues` estampa el gimnasio DESPUES del
      // spread cuando hay `ctx` real; con `ctx === null` (ver docblock del
      // metodo) la fila nace con el DEFAULT de la columna, comportamiento
      // previo sin cambios.
      await tx.insert(schema.userStatusHistory).values(
        ctx
          ? tenantValues(ctx, {
              userId,
              fromStatus: statusBefore,
              toStatus: statusAfter,
              source: "recompute",
            })
          : {
              userId,
              fromStatus: statusBefore,
              toStatus: statusAfter,
              source: "recompute",
            },
      );
      this.log.info(
        { userId, fromStatus: statusBefore, toStatus: statusAfter },
        "user status transition recorded",
      );
    }

    // Fase 194 D-18: conversión explícita de la invitación (ex socio con
    // `converted_at` histórico + atribución de la compra a la invitación, D-13).
    // Con `ctx === null` se saltea (también el hook Wellhub de abajo): ese caso
    // SOLO llega del cron de vencimiento (`autoExpireDueSubscriptions`), que
    // nunca crea una membresía paga — toda compra pasa por una charge-path con
    // `ctx` real y ahí corren estos pasos.
    if (ctx) {
      await attributeInvitationPurchase(tx, this.db, ctx, userId, this.log);
      // Fase 204 (D-04/D-17/D-23): evento de conversión Wellhub → socio, misma
      // tx que el cambio de estado. Es un dato para el reporte: si falla NO
      // tiene que voltear el cobro (en MySQL un statement fallido no aborta la
      // tx, así que atrapar acá es seguro).
      try {
        await recordWellhubConversion(
          tx,
          ctx,
          userId,
          statusBefore,
          statusAfter,
          this.log,
        );
      } catch (err: unknown) {
        this.log.error(
          { err, userId },
          "No se pudo registrar la conversión Wellhub (el cobro sigue)",
        );
      }
    }
  }
}
