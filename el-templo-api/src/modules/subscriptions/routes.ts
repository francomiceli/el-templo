/**
 * Subscriptions API Routes
 *
 * Admin endpoints for subscription plans CRUD and subscription lifecycle
 * management (assign, pause, resume, cancel, pricing preview).
 *
 * All routes require authentication and coach/admin/owner role.
 */

import { FastifyPluginAsync } from "fastify";
import { SubscriptionService } from "./service";
import { notifyMemberPlanLoaded } from "./plan-loaded-notification";
import { BookingService } from "../scheduling/booking-service";
import { NotificationService } from "../notifications/service";
import {
  TransactionService,
  BalanceService,
  CashRegisterService,
} from "../finance";
import { EnrollmentService } from "../programs/enrollment-service";
import { handleServiceError } from "../shared/error-handler";
import { BadRequestError, ForbiddenError } from "../shared/errors";
import { assertTenant } from "../shared/tenant";
import { InsufficientBalanceError } from "../aura";
import type {
  AssignPlanInput,
  DebtManagementOnChargeInput,
  RenewSubscriptionInput,
  BulkMigrateInput,
  CreatePlanInput,
  UpdatePlanInput,
  PriceType,
  CreatePromoInput,
  UpdatePromoInput,
} from "./types";
import {
  listPlansSchema,
  getPlanSchema,
  createPlanSchema,
  updatePlanSchema,
  deactivatePlanSchema,
  bulkMigratePlanSchema,
  getMemberSubscriptionSchema,
  getMemberSubscriptionHistorySchema,
  assignPlanSchema,
  changePlanSchema,
  changePlanPreviewSchema,
  renewSubscriptionSchema,
  renewalPreviewSchema,
  pauseSubscriptionSchema,
  resumeSubscriptionSchema,
  cancelSubscriptionSchema,
  classUsageSchema,
  pricingPreviewSchema,
  assignProrationPreviewSchema,
  changeFixedSchedulesSchema,
  compensateDaysSchema,
  editStartDateSchema,
  listScheduleChangesSchema,
  listPromosSchema,
  createPromoSchema,
  updatePromoSchema,
  deactivatePromoSchema,
} from "./schemas";

import {
  SUBSCRIPTION_ROLES,
  PLANES_WRITE_ROLES,
  CAJA_ROLES,
} from "../shared/permissions";
import { enforceMemberBranchScope } from "../shared/branch-access";
import { attachCountryScope } from "../shared/country-scope";

/**
 * Fase 176 Plan 10 (MOD-02): forma HTTP del body de assign/change-plan.
 * `schemas.ts` sigue declarando `auraSpend`/`boardingPass` en el JSON schema
 * — el tipo CORE `AssignPlanInput` ya no los declara (borrados en este plan,
 * T-176-28). Este tipo es la frontera HTTP: existe para que
 * `pricingModuleInput` pueda leer `boardingPass` del body crudo antes de
 * empaquetarlo en `moduleInput`. `auraSpend` se conserva SOLO para tipar el
 * rechazo de `rejectLegacyAuraSpend` (fase 218, D-14).
 */
type AssignPlanRequestBody = AssignPlanInput & {
  auraSpend?: number;
  boardingPass?: boolean;
};

const DEBT_MANAGEMENT_FORBIDDEN_MESSAGE: Record<
  "assign" | "change" | "renew",
  string
> = {
  assign:
    "Tu rol no puede cargar la promesa ni el modo de pago del saldo al cargar un plan. Cargalo sin esos campos y gestioná la deuda desde Deudas.",
  change:
    "Tu rol no puede cargar la promesa ni el modo de pago del saldo al cambiar de plan. Cambialo sin esos campos y gestioná la deuda desde Deudas.",
  renew:
    "Tu rol no puede cargar la promesa ni el modo de pago del saldo al renovar. Renová sin esos campos y gestioná la deuda desde Deudas.",
};

/**
 * Gestionar la deuda (promesa / modo de pago del saldo) es cosa de caja, igual
 * que el PATCH de Deudas: coach y recepción cargan, cambian y renuevan sin esos
 * campos. Se corta en la ruta, antes de tocar nada — la operación no queda a
 * medias. `null` explícito equivale a no mandarlos.
 */
function assertCanManageDebtOnCharge(
  body: DebtManagementOnChargeInput,
  role: string,
  flow: "assign" | "change" | "renew",
): void {
  if (
    (body.promisedPaymentDate != null || body.debtPaymentMethod != null) &&
    !(CAJA_ROLES as readonly string[]).includes(role)
  ) {
    throw new ForbiddenError(DEBT_MANAGEMENT_FORBIDDEN_MESSAGE[flow]);
  }
}

export const LEGACY_AURA_SPEND_MESSAGE = "El descuento por Aura ya no existe.";

/**
 * Fase 218 (D-14, milestone D-05): el descuento por Aura por tramos se cerró.
 * El schema sigue declarando `auraSpend` SOLO para que Ajv no lo descarte en
 * silencio (removeAdditional) y este rechazo lo vea. Vale con el módulo
 * templo-gamification prendido o apagado porque corre antes del filter
 * `pricing.adjust` y antes de llamar al servicio.
 */
function rejectLegacyAuraSpend(value: unknown): void {
  if (value !== undefined) throw new BadRequestError(LEGACY_AURA_SPEND_MESSAGE);
}

/**
 * Fase 176 Plan 08 (MOD-02): arma el sobre opaco `moduleInput` que
 * `assignPlan`/`changePlan` reenvían tal cual a `resolvePlanPrice` para el
 * filter `pricing.adjust`. Desde la fase 218 solo lleva `boardingPass`
 * (cuando viene definido): `auraSpend` ya no entra, se rechaza antes.
 */
function pricingModuleInput(
  body: AssignPlanRequestBody,
): Record<string, unknown> {
  const moduleInput: Record<string, unknown> = {};
  if (body.boardingPass !== undefined) {
    moduleInput.boardingPass = body.boardingPass;
  }
  return moduleInput;
}

export const subscriptionRoutes: FastifyPluginAsync = async (fastify) => {
  const balanceService = new BalanceService(fastify.db, fastify.log);
  const cashRegisterService = new CashRegisterService(fastify.db, fastify.log);
  const transactionService = new TransactionService(
    fastify.db,
    fastify.log,
    balanceService,
    cashRegisterService,
  );
  const enrollmentService = new EnrollmentService(fastify.db, fastify.log);
  const subscriptionService = new SubscriptionService(
    fastify.db,
    fastify.log,
    transactionService,
    enrollmentService,
  );
  const notificationService = new NotificationService(fastify.db, fastify.log);
  const bookingService = new BookingService(
    fastify.db,
    fastify.log,
    subscriptionService,
    notificationService,
  );
  subscriptionService.setBookingService(bookingService);

  /**
   * Guard: require admin role on all routes in this plugin.
   */
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (
      !(SUBSCRIPTION_ROLES as readonly string[]).includes(request.user.role)
    ) {
      return reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso de administrador requerido",
      });
    }
    await attachCountryScope(request, fastify.db);
  });

  // 2026-09-08 — alcance FORZADO por sede (rol `admin_sede`): toda ruta de este
  // plugin direccionada por `:userId`/`:memberId` responde 404 si el socio es de
  // otra sede. Hook de plugin a propósito (ver `enforceMemberBranchScope`):
  // enumerar ruta por ruta era garantía de olvidarse una. No-op para el resto
  // de los roles.
  fastify.addHook("preHandler", enforceMemberBranchScope(fastify.db));

  // =========================================================================
  // Plans CRUD (prefix /plans)
  // =========================================================================

  // GET /plans — List subscription plans
  //
  // Country scoping (Phase 98):
  //   - Non-owners: request.scope.country comes from their branch; any query
  //     `country` / `branchId` is effectively ignored because the preHandler
  //     never lets a non-owner's `?country=` through.
  //   - Owners: preHandler already reflected `?country=` into
  //     request.scope.country; `?branchId=` is resolved server-side in the
  //     service layer and, when present, wins over the scope country.
  fastify.get<{
    Querystring: {
      isActive?: boolean;
      includeArchived?: boolean;
      branchId?: number;
      country?: "AR" | "ES";
    };
  }>("/plans", { schema: listPlansSchema }, async (request) => {
    const plans = await subscriptionService.listPlans(
      assertTenant(request.scope, "subscriptions.listPlans"),
      {
        isActive: request.query.isActive,
        includeArchived: request.query.includeArchived,
        country: request.scope.country ?? undefined,
        branchId: request.query.branchId,
      },
    );
    return { plans };
  });

  // GET /plans/:planId — Get plan detail
  fastify.get<{ Params: { planId: number } }>(
    "/plans/:planId",
    { schema: getPlanSchema },
    async (request, reply) => {
      const ctx = assertTenant(request.scope, "subscriptions.getPlanById");
      const plan = await subscriptionService.getPlanById(
        ctx,
        request.params.planId,
      );
      if (!plan) {
        return reply
          .code(404)
          .send({ error: "No encontrado", message: "Plan no encontrado" });
      }
      return plan;
    },
  );

  // POST /plans — Create plan
  fastify.post<{ Body: CreatePlanInput }>(
    "/plans",
    { schema: createPlanSchema },
    async (request, reply) => {
      // D-11: Planes writes son Dueño-only (owner/admin). El guard module-wide
      // usa SUBSCRIPTION_ROLES (incluye coach para el PoS), así que sin este
      // check per-handler un coach podría crear planes por API.
      if (
        !(PLANES_WRITE_ROLES as readonly string[]).includes(request.user.role)
      ) {
        return reply
          .code(403)
          .send({ error: "Acceso denegado", message: "Solo owner/admin" });
      }
      try {
        const plan = await subscriptionService.createPlan(
          assertTenant(request.scope, "subscriptions.createPlan"),
          request.body,
        );
        return reply.code(201).send(plan);
      } catch (err: unknown) {
        // Sin este catch, un ConflictError (nombre duplicado) caería al handler
        // default de Fastify → 500. handleServiceError mapea AppError→status.
        return handleServiceError(err, reply, request.log, "create plan");
      }
    },
  );

  // PUT /plans/:planId — Update plan
  fastify.put<{ Params: { planId: number }; Body: UpdatePlanInput }>(
    "/plans/:planId",
    { schema: updatePlanSchema },
    async (request, reply) => {
      // D-11: Planes writes son Dueño-only (owner/admin).
      if (
        !(PLANES_WRITE_ROLES as readonly string[]).includes(request.user.role)
      ) {
        return reply
          .code(403)
          .send({ error: "Acceso denegado", message: "Solo owner/admin" });
      }
      try {
        const plan = await subscriptionService.updatePlan(
          assertTenant(request.scope, "subscriptions.updatePlan"),
          request.params.planId,
          request.body,
        );
        if (!plan) {
          return reply
            .code(404)
            .send({ error: "No encontrado", message: "Plan no encontrado" });
        }
        return plan;
      } catch (err: unknown) {
        return handleServiceError(err, reply, request.log, "update plan");
      }
    },
  );

  // PATCH /plans/:planId/deactivate — Deactivate plan
  fastify.patch<{ Params: { planId: number } }>(
    "/plans/:planId/deactivate",
    { schema: deactivatePlanSchema },
    async (request, reply) => {
      // D-11: Planes writes son Dueño-only (owner/admin).
      if (
        !(PLANES_WRITE_ROLES as readonly string[]).includes(request.user.role)
      ) {
        return reply
          .code(403)
          .send({ error: "Acceso denegado", message: "Solo owner/admin" });
      }
      try {
        const plan = await subscriptionService.deactivatePlan(
          assertTenant(request.scope, "subscriptions.deactivatePlan"),
          request.params.planId,
        );
        if (!plan) {
          return reply
            .code(404)
            .send({ error: "No encontrado", message: "Plan no encontrado" });
        }
        return plan;
      } catch (err: unknown) {
        return handleServiceError(err, reply, request.log, "deactivate plan");
      }
    },
  );

  // POST /bulk-migrate — Bulk migrate members to a new plan
  fastify.post<{ Body: BulkMigrateInput }>(
    "/bulk-migrate",
    { schema: bulkMigratePlanSchema },
    async (request, reply) => {
      // D-11: Planes writes son Dueño-only (owner/admin).
      if (
        !(PLANES_WRITE_ROLES as readonly string[]).includes(request.user.role)
      ) {
        return reply
          .code(403)
          .send({ error: "Acceso denegado", message: "Solo owner/admin" });
      }
      try {
        const result = await subscriptionService.bulkMigratePlan(
          assertTenant(request.scope, "subscriptions.bulkMigrate"),
          request.body,
          request.user.userId,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "bulk migrate plans");
      }
    },
  );

  // =========================================================================
  // Subscription Lifecycle
  // =========================================================================

  // GET /members/:userId/subscription — Get current subscription
  fastify.get<{ Params: { userId: number } }>(
    "/members/:userId/subscription",
    { schema: getMemberSubscriptionSchema },
    async (request, reply) => {
      const sub = await subscriptionService.getMemberSubscription(
        assertTenant(request.scope, "subscriptions.get"),
        request.params.userId,
      );
      if (!sub) {
        return reply.code(404).send({
          error: "No encontrado",
          message: "No se encontro suscripcion activa",
        });
      }
      return sub;
    },
  );

  // GET /members/:userId/subscriptions — Get ALL active/paused subscriptions (plural)
  //
  // Fase 174-06 (D-07, saldada): assertTenant + ctx real threadeado a
  // getMemberSubscriptions.
  fastify.get<{ Params: { userId: number } }>(
    "/members/:userId/subscriptions",
    { schema: getMemberSubscriptionHistorySchema },
    async (request) => {
      const ctx = assertTenant(
        request.scope,
        "subscriptions.memberSubscriptions",
      );
      const subscriptions = await subscriptionService.getMemberSubscriptions(
        ctx,
        request.params.userId,
      );
      return { subscriptions };
    },
  );

  // GET /members/:userId/subscription/history — Get subscription history
  //
  // Fase 174-06 (D-07, saldada): assertTenant + ctx real threadeado a
  // getMemberSubscriptionHistory.
  fastify.get<{ Params: { userId: number } }>(
    "/members/:userId/subscription/history",
    { schema: getMemberSubscriptionHistorySchema },
    async (request) => {
      const ctx = assertTenant(request.scope, "subscriptions.memberHistory");
      const subscriptions =
        await subscriptionService.getMemberSubscriptionHistory(
          ctx,
          request.params.userId,
        );
      return { subscriptions };
    },
  );

  // POST /members/:userId/subscription/assign — Assign plan to member
  fastify.post<{ Params: { userId: number }; Body: AssignPlanRequestBody }>(
    "/members/:userId/subscription/assign",
    { schema: assignPlanSchema },
    async (request, reply) => {
      // El schema cerrado (additionalProperties:false) es lo que protege los
      // campos solo-server del spread: recorderRole, idempotencyKey,
      // cashRegisterIdOverride, createdMemberId y endDateOverride.
      try {
        rejectLegacyAuraSpend(request.body.auraSpend);
        const ctx = assertTenant(request.scope, "subscriptions.assign");
        assertCanManageDebtOnCharge(request.body, request.user.role, "assign");
        const subscription = await subscriptionService.assignPlan(
          ctx,
          request.params.userId,
          { ...request.body, moduleInput: pricingModuleInput(request.body) },
          request.user.userId,
        );
        // Carga manual por staff: pelotita + push al socio (best-effort, después
        // de que el service devolvió OK). `subscription.id` es la sub NUEVA.
        await notifyMemberPlanLoaded(
          fastify.db,
          request.log,
          ctx,
          subscription.id,
          "loaded",
        );
        return reply.code(201).send(subscription);
      } catch (err: unknown) {
        if (err instanceof InsufficientBalanceError) {
          return reply
            .code(400)
            .send({ error: "Solicitud invalida", message: err.message });
        }
        handleServiceError(err, reply, request.log, "assign subscription");
      }
    },
  );

  // GET /members/:userId/subscription/change-plan-preview — Preview plan change with proration
  fastify.get<{
    Params: { userId: number };
    Querystring: { targetPlanId: number };
  }>(
    "/members/:userId/subscription/change-plan-preview",
    { schema: changePlanPreviewSchema },
    async (request, reply) => {
      try {
        const preview = await subscriptionService.getChangePlanPreview(
          assertTenant(request.scope, "subscriptions.changePlanPreview"),
          request.params.userId,
          request.query.targetPlanId,
        );
        return preview;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "change plan preview");
      }
    },
  );

  // POST /members/:userId/subscription/change-plan — Change to a different plan
  fastify.post<{ Params: { userId: number }; Body: AssignPlanRequestBody }>(
    "/members/:userId/subscription/change-plan",
    { schema: changePlanSchema },
    async (request, reply) => {
      // El schema cerrado (additionalProperties:false) es lo que protege los
      // campos solo-server del spread: recorderRole, idempotencyKey,
      // cashRegisterIdOverride y createdMemberId.
      try {
        rejectLegacyAuraSpend(request.body.auraSpend);
        const ctx = assertTenant(request.scope, "subscriptions.changePlan");
        assertCanManageDebtOnCharge(request.body, request.user.role, "change");
        const subscription = await subscriptionService.changePlan(
          ctx,
          request.params.userId,
          { ...request.body, moduleInput: pricingModuleInput(request.body) },
          request.user.userId,
        );
        // Ambos modos (inmediato y after_current) devuelven la sub NUEVA.
        await notifyMemberPlanLoaded(
          fastify.db,
          request.log,
          ctx,
          subscription.id,
          "change",
        );
        return reply.code(201).send(subscription);
      } catch (err: unknown) {
        if (err instanceof InsufficientBalanceError) {
          return reply
            .code(400)
            .send({ error: "Solicitud invalida", message: err.message });
        }
        handleServiceError(err, reply, request.log, "change plan");
      }
    },
  );

  // PATCH /subscriptions/:subscriptionId/schedules — Change fixed turnos
  fastify.patch<{
    Params: { subscriptionId: number };
    Body: {
      scheduleIds: number[];
      reason?: string;
      scheduleStartDates?: Record<string, string>;
    };
  }>(
    "/subscriptions/:subscriptionId/schedules",
    { schema: changeFixedSchedulesSchema },
    async (request, reply) => {
      try {
        const sub = await subscriptionService.changeFixedSchedules(
          assertTenant(request.scope, "subscriptions.changeFixedSchedules"),
          request.params.subscriptionId,
          request.user.userId,
          request.body,
        );
        return sub;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "change fixed schedules");
      }
    },
  );

  // PATCH /subscriptions/:subscriptionId/start-date — Edit subscription startDate
  fastify.patch<{
    Params: { subscriptionId: number };
    Body: { startDate: string };
  }>(
    "/subscriptions/:subscriptionId/start-date",
    { schema: editStartDateSchema },
    async (request, reply) => {
      try {
        const sub = await subscriptionService.editSubscriptionStartDate(
          assertTenant(request.scope, "subscriptions.editStartDate"),
          request.params.subscriptionId,
          request.body.startDate,
          request.user.userId,
        );
        return sub;
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "edit subscription start date",
        );
      }
    },
  );

  // POST /subscriptions/:subscriptionId/compensate-days — Retroactive pause:
  // credit untrained past days by extending endDate (audit-logged).
  fastify.post<{
    Params: { subscriptionId: number };
    Body: { fromDate: string; toDate: string; reason: string };
  }>(
    "/subscriptions/:subscriptionId/compensate-days",
    { schema: compensateDaysSchema },
    async (request, reply) => {
      try {
        const sub = await subscriptionService.compensateDays(
          assertTenant(request.scope, "subscriptions.compensateDays"),
          request.params.subscriptionId,
          request.body,
          request.user.userId,
        );
        return sub;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "compensate days");
      }
    },
  );

  // GET /subscriptions/:subscriptionId/schedule-changes — List audit entries
  fastify.get<{ Params: { subscriptionId: number } }>(
    "/subscriptions/:subscriptionId/schedule-changes",
    { schema: listScheduleChangesSchema },
    async (request, reply) => {
      try {
        const changes = await subscriptionService.listScheduleChanges(
          assertTenant(request.scope, "subscriptions.listScheduleChanges"),
          request.params.subscriptionId,
        );
        return { changes };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "list schedule changes");
      }
    },
  );

  // POST /members/:userId/subscription/pause — Pause subscription
  fastify.post<{
    Params: { userId: number };
    Body: { pauseEndDate?: string };
  }>(
    "/members/:userId/subscription/pause",
    { schema: pauseSubscriptionSchema },
    async (request, reply) => {
      try {
        const sub = await subscriptionService.pauseSubscription(
          assertTenant(request.scope, "subscriptions.pause"),
          request.params.userId,
          request.body?.pauseEndDate,
        );
        return sub;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "pause subscription");
      }
    },
  );

  // POST /members/:userId/subscription/resume — Resume subscription
  fastify.post<{ Params: { userId: number } }>(
    "/members/:userId/subscription/resume",
    { schema: resumeSubscriptionSchema },
    async (request, reply) => {
      try {
        const sub = await subscriptionService.resumeSubscription(
          assertTenant(request.scope, "subscriptions.resume"),
          request.params.userId,
        );
        return sub;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "resume subscription");
      }
    },
  );

  // POST /members/:userId/subscription/cancel — Cancel subscription
  fastify.post<{
    Params: { userId: number };
    Body: { notes?: string; subscriptionId?: number };
  }>(
    "/members/:userId/subscription/cancel",
    { schema: cancelSubscriptionSchema },
    async (request, reply) => {
      try {
        const sub = await subscriptionService.cancelSubscription(
          assertTenant(request.scope, "subscriptions.cancel"),
          request.params.userId,
          request.user.userId,
          request.body.notes,
          request.body.subscriptionId,
        );
        return sub;
      } catch (err: unknown) {
        // Phase 111 REQ-3 / Phase 110 D-05: cancelSubscription encodes a
        // structured error body inside BadRequestError.message when active
        // charge transactions block cancellation. Unwrap and emit the
        // shape { error, message, code, details } so the admin frontend
        // can match on code='SUB_HAS_ACTIVE_TRANSACTIONS' and render the
        // tx links. All other errors fall through to the global handler.
        if (err instanceof Error) {
          try {
            const parsed = JSON.parse(err.message) as {
              code?: string;
              message?: string;
              details?: unknown;
            };
            if (parsed && parsed.code === "SUB_HAS_ACTIVE_TRANSACTIONS") {
              // 4xx logging policy (Phase 110 D-06): warn, not error —
              // operator misuse, not a system failure. Keeps Sentry clean.
              request.log.warn(
                {
                  userId: request.params.userId,
                  actorId: request.user.userId,
                  details: parsed.details,
                },
                "SUB_HAS_ACTIVE_TRANSACTIONS",
              );
              return reply.code(400).send({
                error: "Bad Request",
                message: parsed.message,
                code: parsed.code,
                details: parsed.details,
              });
            }
          } catch {
            // Not a JSON-encoded structured error — fall through.
          }
        }
        handleServiceError(err, reply, request.log, "cancel subscription");
      }
    },
  );

  // POST /members/:userId/subscription/renew — Renew subscription
  fastify.post<{
    Params: { userId: number };
    Body: RenewSubscriptionInput;
  }>(
    "/members/:userId/subscription/renew",
    { schema: renewSubscriptionSchema },
    async (request, reply) => {
      // El schema cerrado (additionalProperties:false) es lo que protege los
      // campos solo-server del body (cashRegisterIdOverride, branchId, etc.).
      try {
        const ctx = assertTenant(request.scope, "subscriptions.renew");
        assertCanManageDebtOnCharge(request.body, request.user.role, "renew");
        const sub = await subscriptionService.renewSubscription(
          ctx,
          request.params.userId,
          request.body,
          request.user.userId,
        );
        // `sub.id` es el período NUEVO (no el que se renovó).
        await notifyMemberPlanLoaded(
          fastify.db,
          request.log,
          ctx,
          sub.id,
          "loaded",
        );
        return reply.code(201).send(sub);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "renew subscription");
      }
    },
  );

  // GET /members/:userId/class-usage — Get class usage info for a member
  // ?subscriptionId= lee una sub puntual (la presencial vencida a renovar).
  fastify.get<{
    Params: { userId: number };
    Querystring: { subscriptionId?: number };
  }>(
    "/members/:userId/class-usage",
    { schema: classUsageSchema },
    async (request, reply) => {
      try {
        const classUsageCtx = assertTenant(
          request.scope,
          "subscriptions.classUsage",
        );
        const usage = await subscriptionService.getClassUsageThisWeek(
          classUsageCtx,
          request.params.userId,
          request.query.subscriptionId,
        );
        const bonusUsage = await bookingService.getBonusUsage(
          classUsageCtx,
          request.params.userId,
        );
        return { ...usage, bonusUsage };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "class usage");
      }
    },
  );

  // GET /members/:userId/subscription/pricing-preview — Pricing preview
  fastify.get<{
    Params: { userId: number };
    Querystring: { planId: number; priceType: PriceType; auraSpend?: number };
  }>(
    "/members/:userId/subscription/pricing-preview",
    { schema: pricingPreviewSchema },
    async (request, reply) => {
      try {
        rejectLegacyAuraSpend(request.query.auraSpend);
        const preview = await subscriptionService.getPricingPreview(
          assertTenant(request.scope, "subscriptions.pricingPreview"),
          request.params.userId,
          request.query.planId,
          request.query.priceType,
          {},
        );
        return preview;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "pricing preview");
      }
    },
  );

  // GET /members/:userId/subscription/renewal-preview
  // Base del mes completo de la renovación (heredada, o del último período
  // completo / precio de lista si el período actual fue prorrateado) y, desde 194-18,
  // los MONTOS del cobro (descuento ganador, invitación con tope, precio final) con los
  // mismos inputs opcionales que cambian el precio de `renewSubscription`.
  fastify.get<{
    Params: { userId: number };
    Querystring: {
      subscriptionId?: number;
      startDate?: string;
      prorateToMonthEnd?: boolean;
      priceOverrideAmount?: number;
      priceOverrideReason?: string;
    };
  }>(
    "/members/:userId/subscription/renewal-preview",
    { schema: renewalPreviewSchema },
    async (request, reply) => {
      try {
        const preview = await subscriptionService.getRenewalPreview(
          assertTenant(request.scope, "subscriptions.getRenewalPreview"),
          request.params.userId,
          request.query.subscriptionId,
          {
            startDate: request.query.startDate,
            prorateToMonthEnd: request.query.prorateToMonthEnd,
            priceOverrideAmount: request.query.priceOverrideAmount,
            priceOverrideReason: request.query.priceOverrideReason,
          },
        );
        return preview;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "renewal preview");
      }
    },
  );

  // GET /members/:userId/subscription/assign-proration-preview
  // Precio prorrateado hasta fin de mes para un alta (precio del mes completo,
  // proporcional sugerido, vigencia a fin de mes, desglose de días).
  fastify.get<{
    Params: { userId: number };
    Querystring: { planId: number; startDate: string; priceType: PriceType };
  }>(
    "/members/:userId/subscription/assign-proration-preview",
    { schema: assignProrationPreviewSchema },
    async (request, reply) => {
      try {
        const preview = await subscriptionService.getAssignProrationPreview(
          assertTenant(
            request.scope,
            "subscriptions.getAssignProrationPreview",
          ),
          request.query.planId,
          request.query.startDate,
          request.query.priceType,
        );
        return preview;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "assign proration preview");
      }
    },
  );

  // =========================================================================
  // Promo Plans CRUD
  // =========================================================================

  // GET /promo-plans — List all promo plans (scoped to request.scope.country)
  fastify.get("/promo-plans", { schema: listPromosSchema }, async (request) => {
    return subscriptionService.listPromoPlans(
      assertTenant(request.scope, "subscriptions.listPromoPlans"),
      {
        country: request.scope.country ?? undefined,
      },
    );
  });

  // POST /promo-plans — Create a promo plan
  fastify.post<{ Body: CreatePromoInput }>(
    "/promo-plans",
    { schema: createPromoSchema },
    async (request, reply) => {
      // D-11: Promo writes son Dueño-only (owner/admin).
      if (
        !(PLANES_WRITE_ROLES as readonly string[]).includes(request.user.role)
      ) {
        return reply
          .code(403)
          .send({ error: "Acceso denegado", message: "Solo owner/admin" });
      }
      try {
        const promo = await subscriptionService.createPromo(
          assertTenant(request.scope, "subscriptions.createPromo"),
          request.body,
        );
        return reply.code(201).send(promo);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "create promo");
      }
    },
  );

  // PATCH /promo-plans/:promoId — Update a promo plan
  fastify.patch<{ Params: { promoId: number }; Body: UpdatePromoInput }>(
    "/promo-plans/:promoId",
    { schema: updatePromoSchema },
    async (request, reply) => {
      // D-11: Promo writes son Dueño-only (owner/admin).
      if (
        !(PLANES_WRITE_ROLES as readonly string[]).includes(request.user.role)
      ) {
        return reply
          .code(403)
          .send({ error: "Acceso denegado", message: "Solo owner/admin" });
      }
      try {
        const promo = await subscriptionService.updatePromo(
          assertTenant(request.scope, "subscriptions.updatePromo"),
          request.params.promoId,
          request.body,
        );
        return promo;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "update promo");
      }
    },
  );

  // PATCH /promo-plans/:promoId/deactivate — Deactivate a promo plan
  fastify.patch<{ Params: { promoId: number } }>(
    "/promo-plans/:promoId/deactivate",
    { schema: deactivatePromoSchema },
    async (request, reply) => {
      // D-11: Promo writes son Dueño-only (owner/admin).
      if (
        !(PLANES_WRITE_ROLES as readonly string[]).includes(request.user.role)
      ) {
        return reply
          .code(403)
          .send({ error: "Acceso denegado", message: "Solo owner/admin" });
      }
      try {
        await subscriptionService.deactivatePromo(
          assertTenant(request.scope, "subscriptions.deactivatePromo"),
          request.params.promoId,
        );
        return { message: "Promo desactivada" };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "deactivate promo");
      }
    },
  );
};
