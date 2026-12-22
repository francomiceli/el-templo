/**
 * Scheduling API Routes
 *
 * Two route plugins:
 * - schedulingAdminRoutes: Admin/coach endpoints for activities, schedules,
 *   bookings, and holiday management.
 * - schedulingMemberRoutes: Member-facing endpoints for viewing slots,
 *   reserving, cancelling, and viewing own bookings.
 *
 * Each domain is served by a focused service:
 * - ActivityService: activity CRUD
 * - SchedulingService: schedule CRUD + weekly grid
 * - BookingService: reserve, cancel, waitlist, admin add/remove
 * - HolidayService: holiday CRUD + date queries
 */

import type {
  FastifyPluginAsync,
  FastifyReply,
  FastifyRequest,
  preHandlerHookHandler,
} from "fastify";
import { eq, and } from "drizzle-orm";
import * as schema from "../../db/schema";
import { SchedulingService } from "./service";
import { AttendeesService } from "./attendees-service";
import { recordListOpen } from "./list-opens";
import { COMMUNITY_USE } from "../community-usage/events";
import { recordCommunityUse } from "../community-usage/record-use";
import { RATE_LIMITS } from "../shared/rate-limits";
import { perUserRateLimit } from "../shared/per-user-rate-limit";
import { ActivityService } from "./activity-service";
import { BookingService } from "./booking-service";
import { HolidayService } from "./holiday-service";
import { TrialService } from "./trials-service";
import { PartnerWeekService } from "./partner-week-service";
import { EspecialTrialService } from "./especial-trial-service";
import { attachCountryScope } from "../shared/country-scope";
import { assertTenant, tenantWhere } from "../shared/tenant";
import {
  BRANCH_OUT_OF_SCOPE,
  canAccessBranch,
  enforceBranchScope,
  isBranchScopedRole,
  requireBranchAccess,
} from "../shared/branch-access";
import type { TrialShift } from "./trials-service";
import { SubscriptionService } from "../subscriptions/service";
import { EnrollmentService } from "../programs/enrollment-service";
import { NotificationService } from "../notifications/service";
import { handleServiceError } from "../shared/error-handler";
import { appBranchName } from "../shared/app-branch-name";
import { buildMapsUrl } from "../shared/maps";
import {
  BadRequestError,
  ConflictError,
  CoverageExpiredError,
  PassRequiredError,
  PhoneRequiredError,
} from "../shared/errors";
import {
  createActivitySchema,
  listActivitiesSchema,
  updateActivitySchema,
  createScheduleSchema,
  weeklyGridSchema,
  slotDetailSchema,
  toggleScheduleSchema,
  cancelScheduleDateSchema,
  restoreScheduleDateSchema,
  previewScheduleDeletionSchema,
  deleteScheduleFromDateSchema,
  updateScheduleActivitySchema,
  updateScheduleTimeSchema,
  updateScheduleCoachSchema,
  seedSchedulesSchema,
  adminAddBookingSchema,
  adminRemoveBookingSchema,
  bookTrialSchema,
  rescheduleTrialSchema,
  listEligibleTrialsSchema,
  listTrialsSchema,
  addHolidaySchema,
  removeHolidaySchema,
  listHolidaysSchema,
  memberWeeklyGridSchema,
  reserveSchema,
  cancelBookingSchema,
  myBookingsSchema,
  reserveTrialSchema,
  cancelTrialSchema,
  trialEligibilitySchema,
  communityVisibilitySchema,
  communityConsentSchema,
  communityNoticeSeenSchema,
  slotAttendeesSchema,
  dayAttendeesSchema,
  classLabelDescriptionsSchema,
  updateClassLabelDescriptionSchema,
  partnerBenefitSchema,
  reservePartnerWeekSchema,
  reserveEspecialTrialSchema,
} from "./schemas";
import type { DayOfWeek, AffectedScheduleRef } from "./types";
import {
  answerCommunityConsent,
  communityStateResponse,
  markCommunityNoticeSeen,
  setCommunityVisibility,
} from "./community-service";
import {
  parseCommunityChange,
  type ConsentAnswer,
} from "./community-visibility";

import { ALL_STAFF_ROLES, CHECKIN_ROSTER_ROLES } from "../shared/permissions";
import {
  getDerivedLabelDescriptions,
  setDerivedLabelDescription,
  type DerivedLabelMode,
} from "./label-descriptions";
import { resolveStaffListPhotos } from "../members/profile-photo-service";

// =============================================================================
// Admin Routes (registered at /api/admin/scheduling)
// =============================================================================

export const schedulingAdminRoutes: FastifyPluginAsync = async (fastify) => {
  // Service instantiation with dependency injection
  const activityService = new ActivityService(fastify.db, fastify.log);
  const holidayService = new HolidayService(fastify.db, fastify.log);
  const schedulingService = new SchedulingService(
    fastify.db,
    fastify.log,
    holidayService,
  );

  const enrollmentService = new EnrollmentService(fastify.db, fastify.log);
  const subscriptionService = new SubscriptionService(
    fastify.db,
    fastify.log,
    undefined,
    enrollmentService,
  );
  const notificationService = new NotificationService(fastify.db, fastify.log);
  const bookingService = new BookingService(
    fastify.db,
    fastify.log,
    subscriptionService,
    notificationService,
  );
  // Wire circular dependency: SubscriptionService needs BookingService for fixed-plan booking generation
  subscriptionService.setBookingService(bookingService);
  // Phase 102: TrialService — atomic lead+booking creation.
  // Fase 180 (D-20/D-24): notificationService inyectado para que
  // rescheduleTrial (admin) limpie/reencole el recordatorio de la prueba.
  const trialService = new TrialService(
    fastify.db,
    fastify.log,
    undefined,
    notificationService,
  );

  /**
   * Cierra el gap que el comentario de `POST /trials/:bookingId/reschedule`
   * (WR-01) dejaba anotado: `POST /trials` se direcciona por `scheduleId` y NO
   * lleva `branchId` en el body, así que el preHandler estándar
   * `requireBranchAccess` no lo puede cubrir. Este resuelve la sede DEL HORARIO
   * (el mismo SELECT que el service hace después — un id, índice primario) y la
   * valida contra el scope del actor con el MISMO predicado (`canAccessBranch`)
   * y el mismo cuerpo de 403 que el preHandler compartido.
   *
   * Aplica SOLO a los roles de alcance forzado (admin_sede). Decisión de Franco
   * 2026-09-08: el coach sigue pudiendo agendar una SP en el horario de otra
   * sede (flujo operativo real entre sedes), así que para el resto de los
   * roles este guard es un no-op.
   * Un `scheduleId` inexistente NO se corta acá — sigue de largo y el service
   * devuelve su 404 de siempre.
   *
   * Extendido para `PATCH /schedules/:scheduleId/time` (feedback profes
   * 2026-09): esa ruta direcciona el `scheduleId` por PARAMS, no por body
   * (es un recurso by-id, no una acción con scheduleId como campo del
   * payload). Body gana si ambos estuvieran presentes (no pasa hoy — ninguna
   * ruta que usa este guard tiene las dos cosas a la vez), y se prueba
   * primero para no romper el uso existente de `/trials`.
   *
   * 2026-09-26 (feat/admin-sede-visitantes, relevamiento de Franco): movida
   * ARRIBA del archivo (antes vivía junto a `/trials`) porque ahora también
   * gatea `GET /schedules/:scheduleId/detail` y `POST /bookings`, declaradas
   * más arriba en este plugin — el hueco que Franco reportó ("un admin de
   * sede podría reservar en clases de otra sede pegándole a la API"): ninguna
   * de las dos validaba la sede DE LA CLASE contra el scope del actor.
   */
  const requireScheduleBranchAccess: preHandlerHookHandler = async function (
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    if (!isBranchScopedRole(request.scope.role)) return;
    const body = request.body as { scheduleId?: unknown } | undefined;
    const params = request.params as { scheduleId?: unknown } | undefined;
    const scheduleId =
      typeof body?.scheduleId === "number"
        ? body.scheduleId
        : typeof params?.scheduleId === "number"
          ? params.scheduleId
          : null;
    if (scheduleId === null) return;

    const ctx = assertTenant(request.scope, "scheduling.bookTrial.branchGuard");
    const [row] = await request.server.db
      .select({ branchId: schema.schedules.branchId })
      .from(schema.schedules)
      .where(
        and(
          tenantWhere(schema.schedules, ctx),
          eq(schema.schedules.id, scheduleId),
        ),
      )
      .limit(1);
    if (!row) return; // horario inexistente → 404 del service, no 403 acá

    const ok = await canAccessBranch(
      request.scope,
      row.branchId,
      request.server.db,
    );
    if (!ok) {
      request.log.warn(
        {
          userId: request.user?.userId,
          role: request.user?.role,
          branchId: row.branchId,
          scope: request.scope,
        },
        BRANCH_OUT_OF_SCOPE,
      );
      return reply.code(403).send({
        error: "Forbidden",
        message: "No tenés acceso a esta sede",
        code: BRANCH_OUT_OF_SCOPE,
      });
    }
  };

  /**
   * 2026-09-26 (feat/admin-sede-visitantes) — hermano de
   * `requireScheduleBranchAccess` para `DELETE /bookings/:bookingId`: esa
   * ruta direcciona por `bookingId`, NO por `scheduleId`, así que resuelve un
   * salto más (booking → schedule → branchId) antes del mismo chequeo.
   * `bookingId` inexistente/de otro gimnasio NO se corta acá — sigue de largo
   * y el service da su propio 404.
   */
  const requireBookingScheduleBranchAccess: preHandlerHookHandler =
    async function (request: FastifyRequest, reply: FastifyReply) {
      if (!isBranchScopedRole(request.scope.role)) return;
      const params = request.params as { bookingId?: unknown } | undefined;
      const bookingId =
        typeof params?.bookingId === "number" ? params.bookingId : null;
      if (bookingId === null) return;

      const ctx = assertTenant(
        request.scope,
        "scheduling.adminRemoveBooking.branchGuard",
      );
      const [row] = await request.server.db
        .select({ branchId: schema.schedules.branchId })
        .from(schema.bookings)
        .innerJoin(
          schema.schedules,
          eq(schema.schedules.id, schema.bookings.scheduleId),
        )
        .where(
          and(
            tenantWhere(schema.bookings, ctx),
            eq(schema.bookings.id, bookingId),
          ),
        )
        .limit(1);
      if (!row) return; // reserva inexistente → 404 del service, no 403 acá

      const ok = await canAccessBranch(
        request.scope,
        row.branchId,
        request.server.db,
      );
      if (!ok) {
        request.log.warn(
          {
            userId: request.user?.userId,
            role: request.user?.role,
            bookingId,
            branchId: row.branchId,
            scope: request.scope,
          },
          BRANCH_OUT_OF_SCOPE,
        );
        return reply.code(403).send({
          error: "Forbidden",
          message: "No tenés acceso a esta sede",
          code: BRANCH_OUT_OF_SCOPE,
        });
      }
    };

  /**
   * Guard: require admin/coach role on all routes in this plugin.
   *
   * Phase 110 (Rule 3 — Plan 06 blocker): attach country scope here so
   * requireBranchAccess preHandlers downstream can read request.scope.
   * Previously the trials endpoint attached it per-route; the new
   * preHandler pattern needs scope on every gated route. The module-level
   * attach is idempotent and consistent with reports/finance/analytics.
   */
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (!(ALL_STAFF_ROLES as readonly string[]).includes(request.user.role)) {
      return reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso de administrador requerido",
      });
    }
    await attachCountryScope(request, fastify.db);
  });

  // ─── Activities ─────────────────────────────────────────────────────────

  // POST /activities — create activity
  fastify.post<{
    Body: {
      name: string;
      description?: string;
      maxCapacity?: number | null;
      isSpecial?: boolean;
      specialLine?: string | null;
      bookingCloseMinutes?: number | null;
      cancelCloseMinutes?: number | null;
      auraAmount?: number | null;
    };
  }>(
    "/activities",
    { schema: createActivitySchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.createActivity");
        const activity = await activityService.createActivity(
          ctx,
          request.body,
        );
        return reply.code(201).send(activity);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "create activity");
      }
    },
  );

  // GET /activities — list activities
  fastify.get(
    "/activities",
    { schema: listActivitiesSchema },
    async (request) => {
      const ctx = assertTenant(request.scope, "scheduling.listActivities");
      const activities = await activityService.listActivities(ctx);
      return { activities };
    },
  );

  // PUT /activities/:activityId — update activity
  fastify.put<{
    Params: { activityId: number };
    Body: {
      name?: string;
      description?: string;
      isActive?: boolean;
      maxCapacity?: number | null;
      isSpecial?: boolean;
      specialLine?: string | null;
      bookingCloseMinutes?: number | null;
      cancelCloseMinutes?: number | null;
      auraAmount?: number | null;
    };
  }>(
    "/activities/:activityId",
    { schema: updateActivitySchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.updateActivity");
        const activity = await activityService.updateActivity(
          ctx,
          request.params.activityId,
          request.body,
        );
        return activity;
      } catch (err: unknown) {
        // Phase 113 (D-13): when ConflictError carries an affectedSchedules
        // payload, surface the structured list to the admin UI so it can
        // render an actionable "estos horarios usan la actividad" message.
        // handleServiceError only serializes {error, message}, hence the
        // dedicated branch here.
        if (
          err instanceof ConflictError &&
          (err as ConflictError & { affectedSchedules?: unknown })
            .affectedSchedules !== undefined
        ) {
          const affectedSchedules = (
            err as ConflictError & {
              affectedSchedules: AffectedScheduleRef[];
            }
          ).affectedSchedules;
          return reply.code(409).send({
            error: "Conflicto",
            message: err.message,
            affectedSchedules,
          });
        }
        handleServiceError(err, reply, request.log, "update activity");
      }
    },
  );

  // ─── Class label descriptions (Fase 180 Plan 10, RES-05, D-23) ──────────
  //
  // Descripciones editables de las etiquetas derivadas (Combos/Técnica) —
  // ver label-descriptions.ts para el porqué: la descripción que ve el
  // socio sigue a la etiqueta MOSTRADA, no a `activities.description` de la
  // fila real "General" (Pitfall 9 del research). Mismo guard admin/coach y
  // `assertTenant` que el resto de este bloque.

  // GET /class-label-descriptions — descripciones actuales por modo
  fastify.get(
    "/class-label-descriptions",
    { schema: classLabelDescriptionsSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.getClassLabelDescriptions",
        );
        const descriptions = await getDerivedLabelDescriptions(fastify.db, ctx);
        return { descriptions };
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "get class label descriptions",
        );
      }
    },
  );

  // PUT /class-label-descriptions — upsert de la descripción de un modo
  fastify.put<{
    Body: { mode: DerivedLabelMode; description: string };
  }>(
    "/class-label-descriptions",
    { schema: updateClassLabelDescriptionSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.updateClassLabelDescription",
        );
        await setDerivedLabelDescription(
          fastify.db,
          ctx,
          request.body.mode,
          request.body.description,
        );
        const descriptions = await getDerivedLabelDescriptions(fastify.db, ctx);
        return { descriptions };
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "update class label description",
        );
      }
    },
  );

  // ─── Schedules ──────────────────────────────────────────────────────────

  // POST /schedules — create schedule slot
  fastify.post<{
    Body: {
      branchId: number;
      activityId: number;
      dayOfWeek: number;
      startTime: string;
      endTime: string;
    };
  }>(
    "/schedules",
    {
      schema: createScheduleSchema,
      preHandler: [requireBranchAccess({ from: "body.branchId" })],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.createSchedule");
        const slot = await schedulingService.createSchedule(
          ctx,
          request.body.branchId,
          request.body.activityId,
          request.body.dayOfWeek as DayOfWeek,
          request.body.startTime,
          request.body.endTime,
        );
        return reply.code(201).send(slot);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "create schedule");
      }
    },
  );

  // GET /schedules/weekly — weekly grid with occupancy
  fastify.get<{
    Querystring: { branchId: number; weekStart: string };
  }>(
    "/schedules/weekly",
    {
      schema: weeklyGridSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.weeklyGrid");
        // Admin grid includes deactivated slots so the cancelled cells stay
        // clickable and admins can reactivate from the same modal.
        const result = await schedulingService.getWeeklyGrid(
          ctx,
          request.query.branchId,
          request.query.weekStart,
          true,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "weekly grid");
      }
    },
  );

  // GET /schedules/:scheduleId/detail — slot detail with member list
  //
  // 2026-09-26 (feat/admin-sede-visitantes): sin guard, un admin_sede podía
  // pedir el roster completo de una clase de OTRA sede pegándole directo a
  // esta ruta con un `scheduleId` ajeno — la grilla semanal (que sí está
  // acotada) nunca le ofrece ese id, pero la API no lo impedía.
  fastify.get<{
    Params: { scheduleId: number };
    Querystring: { date: string };
  }>(
    "/schedules/:scheduleId/detail",
    { schema: slotDetailSchema, preHandler: [requireScheduleBranchAccess] },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.slotDetail");
        // El registro del día es dato de salud: solo coach + admin/dueño lo ven
        // (D-04, DP-8). Sin ese rol no se lee ni se arma el grupo "Molestia o mal día".
        const includeCheckIns = (
          CHECKIN_ROSTER_ROLES as readonly string[]
        ).includes(request.user.role);
        const detail = await schedulingService.getSlotDetail(
          ctx,
          request.params.scheduleId,
          request.query.date,
          { includeCheckIns },
        );
        // Foto de cada alumno para reconocerlo en la lista (misma regla que la
        // ficha del admin y que la lista de asistencia de hoy).
        const photos = await resolveStaffListPhotos(
          fastify,
          ctx,
          detail.bookings.map((booking) => booking.memberId),
        );
        return {
          ...detail,
          bookings: detail.bookings.map((booking) => ({
            ...booking,
            photoUrl: photos.get(booking.memberId) ?? null,
          })),
        };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "slot detail");
      }
    },
  );

  // PUT /schedules/:scheduleId/toggle — enable/disable slot.
  // Deactivate: cancels every future booking for the slot
  // (status='reservado' or 'lista_espera') so members don't show up to a
  // class that won't run. Already-checked-in bookings are left intact.
  // Reactivate: restores bookings cancelled during the deactivation window
  // so admins don't have to ask members to re-book after a transient
  // closure (e.g. branch flooded for a day).
  fastify.put<{
    Params: { scheduleId: number };
    Body: { isActive: boolean; inactiveReason?: string | null };
  }>(
    "/schedules/:scheduleId/toggle",
    { schema: toggleScheduleSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.toggleSchedule");
        // Reactivation must read deactivatedAt BEFORE the toggle clears it.
        const previousDeactivatedAt = request.body.isActive
          ? await schedulingService.getDeactivatedAt(
              ctx,
              request.params.scheduleId,
            )
          : null;

        const slot = await schedulingService.toggleSchedule(
          ctx,
          request.params.scheduleId,
          request.body.isActive,
          request.body.inactiveReason ?? null,
        );

        let cancelledBookings = 0;
        let restoredBookings = 0;
        if (!request.body.isActive) {
          cancelledBookings =
            await bookingService.cancelAllFutureBookingsForSchedule(
              ctx,
              request.params.scheduleId,
            );
        } else if (previousDeactivatedAt) {
          restoredBookings =
            await bookingService.restoreCancelledBookingsForSchedule(
              ctx,
              request.params.scheduleId,
              previousDeactivatedAt,
            );
        }
        return { ...slot, cancelledBookings, restoredBookings };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "toggle schedule");
      }
    },
  );

  // POST /schedules/:scheduleId/cancel-date — cancel ONE occurrence (a single
  // date) of a recurring slot. Unlike toggle (all weeks) and delete-from-date
  // (this date onward), only this date stops running: the exception hides the
  // slot-date from members, blocks new reservations, and this handler cancels
  // that date's active bookings granting replacement credits to fixed-plan
  // members. The exception is created FIRST so its createdAt lower-bounds the
  // bookings' cancelledAt (the restore cutoff).
  fastify.post<{
    Params: { scheduleId: number };
    Body: { date: string; reason?: string | null };
  }>(
    "/schedules/:scheduleId/cancel-date",
    { schema: cancelScheduleDateSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.cancelScheduleDate",
        );
        const { scheduleId } = request.params;
        const { date, reason } = request.body;

        const exception = await schedulingService.cancelScheduleDate(
          ctx,
          scheduleId,
          date,
          reason ?? null,
        );

        const cancelResult =
          await bookingService.cancelBookingsFromDateAndGrantCredits(
            ctx,
            scheduleId,
            date,
            date,
          );

        return {
          exceptionDate: exception.exceptionDate,
          cancelledBookings: cancelResult.cancelledBookings,
          affectedFixedMembers: cancelResult.affectedFixedMembers,
          creditsGranted: cancelResult.creditsGranted,
        };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "cancel schedule date");
      }
    },
  );

  // DELETE /schedules/:scheduleId/cancel-date/:date — undo a per-date
  // cancellation: removes the exception and restores the bookings it
  // auto-cancelled (cancelledAt >= exception.createdAt, that date only).
  fastify.delete<{
    Params: { scheduleId: number; date: string };
  }>(
    "/schedules/:scheduleId/cancel-date/:date",
    { schema: restoreScheduleDateSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.restoreScheduleDate",
        );
        const { scheduleId, date } = request.params;

        const exception = await schedulingService.restoreScheduleDate(
          ctx,
          scheduleId,
          date,
        );

        const restoredBookings =
          await bookingService.restoreCancelledBookingsForDate(
            ctx,
            scheduleId,
            date,
            exception.createdAt,
          );

        return { restored: true, restoredBookings };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "restore schedule date");
      }
    },
  );

  // GET /schedules/:scheduleId/deletion-preview — preview impact of deleting a slot from a date forward
  fastify.get<{
    Params: { scheduleId: number };
    Querystring: { fromDate: string };
  }>(
    "/schedules/:scheduleId/deletion-preview",
    { schema: previewScheduleDeletionSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.deletionPreview");
        const preview = await bookingService.previewScheduleDeletion(
          ctx,
          request.params.scheduleId,
          request.query.fromDate,
        );
        return preview;
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "preview schedule deletion",
        );
      }
    },
  );

  // POST /schedules/:scheduleId/delete-from-date — elimina DEFINITIVAMENTE el
  // horario desde una fecha (hoy o futura). Cancela las reservas activas desde
  // esa fecha, da créditos de reposición a los planes fijos y marca
  // is_active=false + deleted_from: desaparece de la grilla de admin desde
  // fromDate y no se puede reactivar (distinto de "Cancelar clase").
  // Historial anterior y check-ins ya hechos quedan intactos.
  fastify.post<{
    Params: { scheduleId: number };
    Body: { fromDate: string };
  }>(
    "/schedules/:scheduleId/delete-from-date",
    { schema: deleteScheduleFromDateSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.deleteFromDate");
        const { scheduleId } = request.params;
        const { fromDate } = request.body;

        await schedulingService.assertCanDeleteFromDate(
          ctx,
          scheduleId,
          fromDate,
        );

        const cancelResult =
          await bookingService.cancelBookingsFromDateAndGrantCredits(
            ctx,
            scheduleId,
            fromDate,
          );

        await schedulingService.markScheduleDeleted(ctx, scheduleId, fromDate);

        return cancelResult;
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "delete schedule from date",
        );
      }
    },
  );

  // PATCH /schedules/:scheduleId/activity — swap activity on a slot (bookings retained)
  fastify.patch<{
    Params: { scheduleId: number };
    Body: { activityId: number };
  }>(
    "/schedules/:scheduleId/activity",
    { schema: updateScheduleActivitySchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.updateScheduleActivity",
        );
        const slot = await schedulingService.updateScheduleActivity(
          ctx,
          request.params.scheduleId,
          request.body.activityId,
        );
        return slot;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "update schedule activity");
      }
    },
  );

  // POST /schedules/seed — seed default slots for a branch
  fastify.post<{ Body: { branchId: number } }>(
    "/schedules/seed",
    {
      schema: seedSchedulesSchema,
      preHandler: [requireBranchAccess({ from: "body.branchId" })],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.seedSchedules");
        const created = await schedulingService.seedDefaultSchedules(
          ctx,
          request.body.branchId,
        );
        return reply.code(201).send({ created });
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "seed schedules");
      }
    },
  );

  // GET /schedules/:scheduleId/next-available — find first date the slot
  // has open capacity. Used by the FixedSchedulePicker to suggest a
  // delayed start date when assigning a fixed-plan member to a slot that
  // is full this week.
  fastify.get<{
    Params: { scheduleId: number };
    Querystring: { from?: string };
  }>(
    "/schedules/:scheduleId/next-available",
    {
      schema: {
        params: {
          type: "object",
          required: ["scheduleId"],
          properties: { scheduleId: { type: "integer" } },
        },
        querystring: {
          type: "object",
          properties: {
            from: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
          },
        },
        response: {
          200: {
            type: "object",
            properties: {
              nextAvailableDate: { type: ["string", "null"] },
            },
            required: ["nextAvailableDate"],
          },
        },
      },
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.nextAvailable");
        const date = await bookingService.findNextAvailableDate(
          ctx,
          request.params.scheduleId,
          request.query.from,
        );
        return { nextAvailableDate: date };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "find next available");
      }
    },
  );

  // ─── Admin Bookings ─────────────────────────────────────────────────────

  // POST /bookings — admin add booking to slot
  //
  // 2026-09-26 (feat/admin-sede-visitantes, relevamiento de Franco): "el hueco
  // real" — no validaba la sede DE LA CLASE (ni la del alumno) para
  // isBranchScopedRole. Reservar un alumno de otra sede (visitante) sigue
  // andando: lo que se corta es la sede del `scheduleId`.
  fastify.post<{
    Body: { scheduleId: number; memberId: number; date: string };
  }>(
    "/bookings",
    {
      schema: adminAddBookingSchema,
      preHandler: [requireScheduleBranchAccess],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.adminAddBooking");
        const result = await bookingService.adminAddBooking(
          ctx,
          request.body.scheduleId,
          request.body.memberId,
          request.body.date,
        );
        return reply.code(201).send(result);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "admin add booking");
      }
    },
  );

  // DELETE /bookings/:bookingId — admin remove booking
  //
  // 2026-09-26 (feat/admin-sede-visitantes): mismo cierre que POST /bookings,
  // resuelto por bookingId → schedule → branchId (ver
  // `requireBookingScheduleBranchAccess`).
  fastify.delete<{ Params: { bookingId: number } }>(
    "/bookings/:bookingId",
    {
      schema: adminRemoveBookingSchema,
      preHandler: [requireBookingScheduleBranchAccess],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.adminRemoveBooking",
        );
        await bookingService.adminRemoveBooking(ctx, request.params.bookingId);
        return { cancelled: true };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "admin remove booking");
      }
    },
  );

  // PATCH /schedules/:scheduleId/coach — profe propio del horario
  // (2026-09-29, yoga de Moreno): pisa al profe del turno solo para este
  // horario; `null` vuelve a heredarlo. Owner-only, igual que el roster
  // (POST /api/admin/ratings/roster): solo el owner asigna profes.
  fastify.patch<{
    Params: { scheduleId: number };
    Body: { coachUserId: number | null };
  }>(
    "/schedules/:scheduleId/coach",
    {
      schema: updateScheduleCoachSchema,
      preHandler: [requireScheduleBranchAccess],
    },
    async (request, reply) => {
      try {
        if (request.user.role !== "owner") {
          return reply.code(403).send({
            error: "Acceso denegado",
            message: "Solo el owner puede asignar profes",
          });
        }
        const ctx = assertTenant(
          request.scope,
          "scheduling.updateScheduleCoach",
        );
        return await schedulingService.updateScheduleCoach(
          ctx,
          request.params.scheduleId,
          request.body.coachUserId,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "update schedule coach");
      }
    },
  );

  // ─── Trials (Phase 102 + 103) ───────────────────────────────────────────

  // PATCH /schedules/:scheduleId/time — change start/end time of a slot.
  // Feedback profes (2026-09): Open Gym tenía sede y actividad editables
  // in-place, pero no la hora — la única salida era desactivar y crear un
  // horario nuevo. Bloqueado con 409 si tiene reservas futuras (ver
  // SchedulingService.updateScheduleTime); pasadas no bloquean.
  fastify.patch<{
    Params: { scheduleId: number };
    Body: { startTime: string; endTime: string };
  }>(
    "/schedules/:scheduleId/time",
    {
      schema: updateScheduleTimeSchema,
      preHandler: [requireScheduleBranchAccess],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.updateScheduleTime",
        );
        const slot = await schedulingService.updateScheduleTime(
          ctx,
          request.params.scheduleId,
          request.body.startTime,
          request.body.endTime,
        );
        return slot;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "update schedule time");
      }
    },
  );

  // POST /trials — book an existing prueba user into a slot (Phase 103).
  // Full path: /api/admin/scheduling/trials (inherits plugin prefix + guard).
  // The user must be created beforehand via /admin/members (defaults to
  // status='prueba'). Rejects with 409 if the user is not in 'prueba' state,
  // belongs to another branch, or already has a non-cancelled trial booking.
  fastify.post<{
    Body: {
      userId: number;
      scheduleId: number;
      bookingDate: string;
    };
  }>(
    "/trials",
    {
      schema: bookTrialSchema,
      preHandler: [requireScheduleBranchAccess],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.bookTrial");
        const result = await trialService.bookTrial(ctx, request.body);
        return reply.code(201).send(result);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "book trial");
      }
    },
  );

  // POST /trials/:bookingId/reschedule — reprogramar una sesión de prueba
  // (Phase 164, REPRO-01). In one tx: cancel the old trial booking + create the
  // new one + reset the lead (source 'auto'). Guard/country-scope inherited from
  // the module-level onRequest hook (ALL_STAFF_ROLES). Returns 200 (mutation of
  // an existing lead's trial, not a fresh resource).
  fastify.post<{
    Params: { bookingId: number };
    Body: { scheduleId: number; date: string; branchId: number };
  }>(
    "/trials/:bookingId/reschedule",
    {
      schema: rescheduleTrialSchema,
      // WR-01: enforce branch/country scope like the sibling trial-mutation
      // routes (adminAddBooking, schedules/seed). The service checks
      // branchId↔schedule↔user coherence but not that body.branchId is inside
      // the caller's country scope; this closes that defense-in-depth gap.
      // (2026-09-08: `POST /trials` cierra el gap sólo para el rol admin_sede
      // vía `requireScheduleBranchAccess`, arriba en este archivo. Para coach
      // y demás roles el gap sigue abierto a propósito.)
      preHandler: [requireBranchAccess({ from: "body.branchId" })],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.rescheduleTrial");
        const result = await trialService.rescheduleTrial(ctx, {
          bookingId: request.params.bookingId,
          ...request.body,
        });
        return reply.code(200).send(result);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "reschedule trial");
      }
    },
  );

  // GET /trials/eligible?branchId=X — list prueba users without a trial
  // booking yet for the given branch (Phase 103). Powers the inline trial
  // picker in SlotDetailDialog.
  fastify.get<{
    Querystring: { branchId: number };
  }>(
    "/trials/eligible",
    {
      schema: listEligibleTrialsSchema,
      preHandler: [requireBranchAccess({ from: "query.branchId" })],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.listEligibleTrials",
        );
        const result = await trialService.listEligibleTrials(
          ctx,
          request.query.branchId,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "list eligible trials");
      }
    },
  );

  // GET /trials — list active trials for a date, grouped by branch (102-06).
  // Used by the coach-facing "Sesiones de Prueba" page to replace the
  // pre-shift WhatsApp. Country-scoped; owners may pass ?country=.
  fastify.get<{
    Querystring: { date: string; shift?: TrialShift; branchId?: number };
  }>(
    "/trials",
    {
      schema: listTrialsSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        // Phase 110: scope.country is nullable to support fail-closed
        // default-deny (admin/gestion with NULL users.country). Trials
        // listing requires a non-null country — short-circuit to empty
        // result rather than leak unscoped trials.
        if (request.scope.country === null) {
          return {
            date: request.query.date,
            shift: request.query.shift ?? "all",
            groups: [],
          };
        }
        const ctx = assertTenant(request.scope, "scheduling.listTrials");
        const result = await trialService.listTrials(ctx, {
          date: request.query.date,
          shift: request.query.shift ?? "all",
          country: request.scope.country,
          branchId: request.query.branchId,
        });
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "list trials");
      }
    },
  );

  // ─── Holidays ───────────────────────────────────────────────────────────

  // POST /holidays — add holiday
  fastify.post<{
    Body: { country: string; date: string; name: string };
  }>("/holidays", { schema: addHolidaySchema }, async (request, reply) => {
    try {
      const ctx = assertTenant(request.scope, "scheduling.addHoliday");
      const holiday = await holidayService.addHoliday(
        ctx,
        request.body.country,
        request.body.date,
        request.body.name,
      );
      return reply.code(201).send(holiday);
    } catch (err: unknown) {
      handleServiceError(err, reply, request.log, "add holiday");
    }
  });

  // DELETE /holidays/:holidayId — remove holiday
  fastify.delete<{ Params: { holidayId: number } }>(
    "/holidays/:holidayId",
    { schema: removeHolidaySchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.removeHoliday");
        await holidayService.removeHoliday(ctx, request.params.holidayId);
        return { deleted: true };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "remove holiday");
      }
    },
  );

  // GET /holidays — list holidays
  fastify.get<{
    Querystring: { country?: string; year?: number };
  }>("/holidays", { schema: listHolidaysSchema }, async (request) => {
    const ctx = assertTenant(request.scope, "scheduling.listHolidays");
    const holidays = await holidayService.listHolidays(
      ctx,
      request.query.country,
      request.query.year,
    );
    return { holidays };
  });
};

// =============================================================================
// Member Routes (registered at /api/members/scheduling)
// =============================================================================

export const schedulingMemberRoutes: FastifyPluginAsync = async (fastify) => {
  // Service instantiation with dependency injection
  const holidayService = new HolidayService(fastify.db, fastify.log);
  const schedulingService = new SchedulingService(
    fastify.db,
    fastify.log,
    holidayService,
  );

  const enrollmentService = new EnrollmentService(fastify.db, fastify.log);
  const subscriptionService = new SubscriptionService(
    fastify.db,
    fastify.log,
    undefined,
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
  const attendeesService = new AttendeesService(fastify);

  // Phase 119: self-service trial. BookingService is injected so the trial
  // path reuses the 30-day window + dayOfWeek/holiday validation (D-05).
  // Fase 180 (D-20/D-24): notificationService inyectado para encolar/limpiar
  // el recordatorio ~24h antes de la clase (reserva/cancelación self-service).
  const trialService = new TrialService(
    fastify.db,
    fastify.log,
    bookingService,
    notificationService,
  );

  // Fase 179-08 (D-05/D-06): semana de regalo de partner. Reusa
  // subscriptionService/bookingService — activateAndReserve llama a
  // assignPlan y a bookingService.reserve() (ver el docblock del servicio
  // para la decisión de transaccionalidad).
  const partnerWeekService = new PartnerWeekService(
    fastify.db,
    fastify.log,
    subscriptionService,
    bookingService,
  );

  // 2026-09-29 (yoga de Moreno): clase de prueba gratis de un pase especial.
  // Mismo molde que partner-week: assignPlan a $0 + reserve.
  const especialTrialService = new EspecialTrialService(
    fastify.db,
    fastify.log,
    subscriptionService,
    bookingService,
  );

  /**
   * Guard: require authentication (any role) on all routes in this plugin.
   *
   * Fase 173 (D-02, plan 173-07): `attachCountryScope` resuelve `request.scope`
   * (incluido `tenantId`) para TODA la superficie member-facing de este
   * plugin — sin esto `assertTenant(request.scope, …)` explotaría contra
   * `undefined`. `attachScope` ya soporta cualquier rol autenticado (incluido
   * "member"), así que el agregado es puramente aditivo.
   */
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    await attachCountryScope(request, fastify.db);
  });

  // GET /weekly — member weekly grid with own bookings overlay
  fastify.get<{
    Querystring: { weekStart: string; branchId?: number };
  }>("/weekly", { schema: memberWeeklyGridSchema }, async (request, reply) => {
    try {
      // Fase 173 (D-02, plan 173-07): `ctx` PRIMERO, filtra la resolución del
      // socio (`users`) y se propaga a `getMyBookings`.
      const ctx = assertTenant(request.scope, "scheduling.memberWeekly");

      // Get member's branchId from their user record
      let branchId = request.query.branchId;

      if (!branchId) {
        const [member] = await fastify.db
          .select({ branchId: schema.users.branchId })
          .from(schema.users)
          .where(
            and(
              tenantWhere(schema.users, ctx),
              eq(schema.users.id, request.user.userId),
            ),
          );

        if (!member) {
          return reply.code(400).send({
            error: "Solicitud invalida",
            message: "Miembro no encontrado",
          });
        }
        branchId = member.branchId;
      }

      // Three independent queries — run in parallel so total latency is
      // max(q1,q2,q3) instead of the sum. Mitigates rare 504s under load.
      const [result, myBookings, myAttendance] = await Promise.all([
        schedulingService.getWeeklyGrid(ctx, branchId, request.query.weekStart),
        bookingService.getMyBookings(
          ctx,
          request.user.userId,
          request.query.weekStart,
        ),
        bookingService.getMyWeeklyAttendance(
          ctx,
          request.user.userId,
          request.query.weekStart,
        ),
      ]);

      return {
        // Compat app: getWeeklyGrid es compartido con el admin -> el nombre
        // largo se arma solo acá, en el handler member.
        slots: result.slots.map((s) => ({
          ...s,
          branchName: appBranchName(s.branchName, ctx.tenantId),
        })),
        holidays: result.holidays,
        myBookings,
        myAttendance,
        branchTimezone: result.branchTimezone,
      };
    } catch (err: unknown) {
      handleServiceError(err, reply, request.log, "member weekly grid");
    }
  });

  // POST /reserve — reserve a spot
  fastify.post<{
    Body: { scheduleId: number; date: string };
  }>("/reserve", { schema: reserveSchema }, async (request, reply) => {
    try {
      const ctx = assertTenant(request.scope, "scheduling.reserve");
      const booking = await bookingService.reserve(
        ctx,
        request.user.userId,
        request.body.scheduleId,
        request.body.date,
      );
      return reply.code(201).send(booking);
    } catch (err: unknown) {
      // Phase 144-04 (D-12): surface the distinguishable COVERAGE_EXPIRED code
      // so the app opens the renewal dialog instead of a generic error. The
      // default handleServiceError only emits { error, message }, so the code
      // MUST be added here (mirrors the ConflictError/affectedSchedules branch).
      if (err instanceof CoverageExpiredError) {
        return reply.code(400).send({
          error: "Solicitud invalida",
          message: err.message,
          code: "COVERAGE_EXPIRED",
        });
      }
      // Fase 161 (GATE-01/03): surface del code PASS_REQUIRED (espejo exacto de
      // COVERAGE_EXPIRED) para que la app abra el diálogo de compra del pase.
      // handleServiceError sólo emite { error, message }, así que el code debe
      // agregarse acá. El booking admin (POST /bookings) NO necesita este surface:
      // adminAddBooking sólo agrega warnings (staff bypass), nunca lanza el error.
      if (err instanceof PassRequiredError) {
        return reply.code(400).send({
          error: "Solicitud invalida",
          message: err.message,
          code: "PASS_REQUIRED",
        });
      }
      handleServiceError(err, reply, request.log, "member reserve");
    }
  });

  // POST /reserve-trial — freemium self-service trial reservation (D-01).
  // Atomically promotes freemium→prueba and books the trial. Eligibility is
  // revalidated server-side from user state; the email token never authorizes
  // (D-21).
  fastify.post<{
    Body: {
      scheduleId: number;
      date: string;
      branchId: number;
      phone?: string;
    };
  }>(
    "/reserve-trial",
    { schema: reserveTrialSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.reserveTrial");
        const result = await trialService.reserveTrialSelfService(
          ctx,
          request.user.userId,
          request.body,
        );
        return reply.code(201).send(result);
      } catch (err: unknown) {
        // Fase 165 (D-04): surface del code PHONE_REQUIRED (espejo de PASS_REQUIRED)
        // para que la app abra el input de teléfono en el diálogo de confirmación.
        // handleServiceError sólo emite { error, message }, así que el code va acá.
        if (err instanceof PhoneRequiredError) {
          return reply.code(400).send({
            error: "Solicitud invalida",
            message: err.message,
            code: "PHONE_REQUIRED",
          });
        }
        handleServiceError(err, reply, request.log, "member reserve trial");
      }
    },
  );

  // POST /cancel-trial — freemium cancels their own self-service trial (D-03
  // revised). Reverts prueba→freemium; blocked inside the 24h window.
  fastify.post(
    "/cancel-trial",
    { schema: cancelTrialSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.cancelTrial");
        const result = await trialService.cancelTrialSelfService(
          ctx,
          request.user.userId,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member cancel trial");
      }
    },
  );

  // GET /trial-eligibility — drives the 3 ReservasPage states (D-20).
  fastify.get(
    "/trial-eligibility",
    { schema: trialEligibilitySchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.trialEligibility");
        const result = await trialService.getTrialEligibility(
          ctx,
          request.user.userId,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member trial eligibility");
      }
    },
  );

  // PUT /attendees/visibility — fase 214 (D-05, D-06) y fase 218 (D-01, D-02):
  // el alumno elige en qué registros aparece. `visible` es el contrato de la
  // app 1.9.x; `general`, `attendees` y `olimpo` son el contrato nuevo (uno o
  // varios, sin mezclarlos con `visible`). El id sale del JWT, nunca del body.
  fastify.put<{
    Body: {
      visible?: boolean;
      general?: boolean;
      attendees?: boolean;
      olimpo?: boolean;
      appVersion?: string | null;
    };
  }>(
    "/attendees/visibility",
    { schema: communityVisibilitySchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.community.visibility",
        );
        const parsed = parseCommunityChange(request.body);
        if (!parsed.ok) {
          throw new BadRequestError(
            parsed.reason === "mezcla"
              ? "No mezcles visible con general, attendees u olimpo."
              : "Falta el interruptor a cambiar.",
          );
        }
        const state = await setCommunityVisibility(
          fastify.db,
          ctx,
          request.user.userId,
          parsed.change,
          request.body.appVersion ?? null,
        );
        return communityStateResponse(state);
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "member community visibility",
        );
      }
    },
  );

  // POST /attendees/consent — fase 219.1 (D-01, D-04, D-10, DP-17): respuesta al
  // pop-up de la comunidad. El id sale del JWT, nunca del body. Dos topes: por
  // IP (Wi-Fi compartido en la sede) y por alumno (cada pedido suma una fila al
  // historial). Solo rol member: el staff recibe 403 sin escribir (DP-43).
  fastify.post<{
    Body: {
      answer: ConsentAnswer;
      textVersion: string;
      appVersion?: string | null;
    };
  }>(
    "/attendees/consent",
    {
      schema: communityConsentSchema,
      config: { rateLimit: RATE_LIMITS.communityConsent },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.communityConsentPerUser,
        "community-consent",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.community.consent");
        const state = await answerCommunityConsent(
          fastify.db,
          ctx,
          request.user.userId,
          {
            answer: request.body.answer,
            textVersion: request.body.textVersion,
            appVersion: request.body.appVersion ?? null,
          },
        );
        return communityStateResponse(state);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member community consent");
      }
    },
  );

  // POST /attendees/notice-seen — fase 214 (D-06): marca que el alumno vio el
  // aviso de visibilidad. Idempotente: la primera marca no se pisa.
  fastify.post(
    "/attendees/notice-seen",
    { schema: communityNoticeSeenSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(
          request.scope,
          "scheduling.community.noticeSeen",
        );
        await markCommunityNoticeSeen(fastify.db, ctx, request.user.userId);
        return reply.code(204).send();
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "member community notice seen",
        );
      }
    },
  );

  // GET /slots/:scheduleId/:date/attendees — fase 214 (D-01..D-09): anotados de
  // un horario y fecha. Las reglas de privacidad viven en el servicio. Dos
  // topes: por IP (config) y por usuario (preHandler, el hook de autenticacion
  // del plugin ya corrio).
  fastify.get<{ Params: { scheduleId: number; date: string } }>(
    "/slots/:scheduleId/:date/attendees",
    {
      schema: slotAttendeesSchema,
      config: { rateLimit: RATE_LIMITS.attendees },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.attendeesPerUser,
        "attendees",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.attendees");
        const view = await attendeesService.getSlotAttendees(
          ctx,
          request.user.userId,
          request.params.scheduleId,
          request.params.date,
        );
        // Registro de aperturas (plan de lanzamiento): solo tras un 200, nunca
        // rompe la lista (`recordListOpen` no lanza).
        await recordListOpen(
          fastify.db,
          ctx,
          request.log,
          request.user.userId,
          request.params.scheduleId,
          request.params.date,
        );
        // Solo tras responder bien: se abrió una lista (fase 230). No lanza.
        await recordCommunityUse(
          fastify.db,
          ctx,
          request.log,
          request.user.userId,
          { event: COMMUNITY_USE.listOpen },
        );
        return view;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member slot attendees");
      }
    },
  );

  // GET /day-attendees — 2026-11-20 (D-59 revisada por Franco): primeras caras
  // de los anotados de todos los horarios de una sede en un dia, para la fila de
  // la Reservas. Mismas reglas que la lista de un horario (servicio) y mismos
  // topes, en su propio balde. NO registra la apertura de la lista
  // (`recordListOpen` es la metrica de "abrio la lista completa").
  fastify.get<{ Querystring: { date: string; branchId?: number } }>(
    "/day-attendees",
    {
      schema: dayAttendeesSchema,
      config: { rateLimit: RATE_LIMITS.dayAttendees },
      preHandler: perUserRateLimit(
        fastify,
        RATE_LIMITS.dayAttendeesPerUser,
        "day-attendees",
      ),
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.dayAttendees");
        return await attendeesService.getDayAttendees(
          ctx,
          request.user.userId,
          request.query.branchId,
          request.query.date,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member day attendees");
      }
    },
  );

  // GET /partner-benefit — fase 179-08 (D-06): ¿puede el socio activar su
  // semana de regalo de partner? Consumido por 179-16 para dibujar la
  // grilla igual que trial-eligibility.
  fastify.get(
    "/partner-benefit",
    { schema: partnerBenefitSchema },
    async (request, reply) => {
      try {
        const result = await partnerWeekService.getPartnerWeekEligibility(
          assertTenant(request.scope, "scheduling.partnerBenefit"),
          request.user.userId,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member partner benefit");
      }
    },
  );

  // POST /reserve-partner-week — fase 179-08 (D-05/D-06): activa la semana
  // de regalo Y reserva la primera clase en un solo request. Eligibilidad
  // revalidada server-side (nunca confiada del cliente).
  fastify.post<{
    Body: { scheduleId: number; date: string; branchId: number };
  }>(
    "/reserve-partner-week",
    { schema: reservePartnerWeekSchema },
    async (request, reply) => {
      try {
        const result = await partnerWeekService.activateAndReserve(
          assertTenant(request.scope, "scheduling.reservePartnerWeek"),
          request.user.userId,
          request.body,
        );
        return reply.code(201).send(result);
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "member reserve partner week",
        );
      }
    },
  );

  // POST /especial-trial — 2026-09-29: "Probá una clase gratis" en una línea de
  // pase especial (Yoga). Asigna el pase de prueba y reserva el turno en un
  // solo request; elegibilidad y plan resueltos server-side.
  fastify.post<{
    Body: { scheduleId: number; date: string };
  }>(
    "/especial-trial",
    { schema: reserveEspecialTrialSchema },
    async (request, reply) => {
      try {
        const booking = await especialTrialService.activateAndReserve(
          assertTenant(request.scope, "scheduling.especialTrial"),
          request.user.userId,
          request.body,
        );
        return reply.code(201).send(booking);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member especial trial");
      }
    },
  );

  // GET /bonus-usage — fixed-plan members' bonus-class counter
  fastify.get("/bonus-usage", async (request, reply) => {
    try {
      const usage = await bookingService.getBonusUsage(
        assertTenant(request.scope, "scheduling.bonusUsage"),
        request.user.userId,
      );
      return usage;
    } catch (err: unknown) {
      handleServiceError(err, reply, request.log, "get bonus usage");
    }
  });

  // DELETE /bookings/:bookingId — cancel own booking
  fastify.delete<{ Params: { bookingId: number } }>(
    "/bookings/:bookingId",
    { schema: cancelBookingSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "scheduling.cancelBooking");
        const booking = await bookingService.cancel(
          ctx,
          request.user.userId,
          request.params.bookingId,
        );
        return booking;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "member cancel booking");
      }
    },
  );

  // GET /my-bookings — get own bookings for a week
  fastify.get<{
    Querystring: { weekStart: string; weeks?: number };
  }>("/my-bookings", { schema: myBookingsSchema }, async (request) => {
    const ctx = assertTenant(request.scope, "scheduling.myBookings");
    const bookings = await bookingService.getMyBookings(
      ctx,
      request.user.userId,
      request.query.weekStart,
      request.query.weeks ?? 1,
    );
    return { bookings };
  });

  // GET /branches — list active non-virtual branches for multi-branch selector,
  // scoped to the caller's country. The cross-country guard in
  // BookingService.reserve also rejects cross-country reservations server-side,
  // but filtering here keeps the selector free of sedes the member couldn't
  // book anyway (no UX dead ends).
  fastify.get("/branches", async (request) => {
    // Fase 174 (D-02, plan 174-04): `ctx` filtra la resolución del socio
    // (`users`) y la lectura de `branches` (cierra la deuda que 173-07 dejó
    // explícitamente diferida a esta fase).
    const ctx = assertTenant(request.scope, "scheduling.memberBranches");
    const [memberRow] = await fastify.db
      .select({ branchCountry: schema.branches.country })
      .from(schema.users)
      .innerJoin(
        schema.branches,
        and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.id, schema.users.branchId),
        ),
      )
      .where(
        and(
          tenantWhere(schema.users, ctx),
          eq(schema.users.id, request.user.userId),
        ),
      )
      .limit(1);

    const where = memberRow
      ? and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
          eq(schema.branches.country, memberRow.branchCountry),
        )
      : and(
          tenantWhere(schema.branches, ctx),
          eq(schema.branches.isActive, true),
          eq(schema.branches.isVirtual, false),
        );

    const rows = await fastify.db
      .select({
        id: schema.branches.id,
        name: schema.branches.name,
        address: schema.branches.address,
      })
      .from(schema.branches)
      .where(where)
      .orderBy(schema.branches.name);
    // Compat app: ruta member-only -> nombre largo para el regex del front.
    return {
      branches: rows.map((r) => ({
        ...r,
        name: appBranchName(r.name, ctx.tenantId),
        // D-17: link "Cómo llegar" derivado server-side (fuente única en
        // shared/maps.ts); null cuando la sede no tiene dirección cargada.
        mapsUrl: buildMapsUrl(r.address),
      })),
    };
  });
};
