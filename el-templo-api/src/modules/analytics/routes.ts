/**
 * Analytics API Routes
 *
 * Admin-only GET endpoints for KPI stats, member analytics,
 * attendance analytics, and financial analytics.
 * All endpoints accept branchId, dateFrom, dateTo query params.
 */

import { FastifyPluginAsync } from "fastify";
import { AnalyticsService } from "./service";
import { AttendanceMetricsService } from "./attendance-metrics-service";
import { EngagementService } from "./engagement-service";
import { RetentionService } from "./retention-service";
import { AdvancedFinanceService } from "./advanced-finance-service";
import { FunnelService } from "./funnel-service";
import { TicketService } from "./ticket-service";
import { ChurnService } from "./churn-service";
import { MemberFlowsService } from "./member-flows-service";
import { RenewalService } from "./renewal-service";
import { LtvService } from "./ltv-service";
import { FrequencyService } from "./frequency-service";
import { CommunityAnalyticsService } from "./community-service";
import { CommunityNumbersService } from "./community-numbers-service";
import { TrialFunnelService } from "./trial-funnel-service";
import { ClassRatingsService } from "./class-ratings-service";
import { EspecialReportService } from "./especial-report-service";
import { handleServiceError } from "../shared/error-handler";
import { Workbook } from "exceljs";
import { styleHeaderRow, sendExcelReply } from "../shared/excel";
import type { AnalyticsFilters } from "./types";
import {
  kpiSchema,
  memberAnalyticsSchema,
  attendanceAnalyticsSchema,
  financialAnalyticsSchema,
  uniqueMembersSchema,
  checkInAdoptionSchema,
  engagementSchema,
  retentionSchema,
  advancedFinanceSchema,
  funnelSchema,
  ticketSchema,
  churnSchema,
  memberFlowsSchema,
  churnedMembersSchema,
  churnedMembersExportSchema,
  renewalSchema,
  ltvSchema,
  frequencySchema,
  communitySchema,
  communityNumbersSchema,
  communityPeopleSchema,
  trialFunnelSchema,
  classRatingsSchema,
  especialesSchema,
  especialesExportSchema,
} from "./schemas";
import type { FunnelEntryOrigin } from "./types";

import {
  ANALYTICS_ADMIN_ROLES,
  ANALYTICS_OPERATIONAL_ROLES,
  CHURNED_MEMBERS_ROLES,
} from "../shared/permissions";
import { attachCountryScope } from "../shared/country-scope";
// Fase 172 (D-01/D-04): `assertTenant` es el ÚNICO puente permitido entre
// `request.scope.tenantId` (`number | null`) y la firma `number` de los helpers
// de tenancy. Prohibidos el non-null assertion y el default numérico
// (shared/tenant.ts): un gimnasio no resoluble es DENY, jamás el tenant 1.
// `assertTenant` lanza `AppError(403, TENANT_UNRESOLVED)`, que el
// `handleServiceError` de cada handler ya sabe mapear: no hace falta try/catch nuevo.
import { assertTenant } from "../shared/tenant";
import {
  enforceBranchScope,
  requireBranchAccess,
} from "../shared/branch-access";
import type { FastifyReply, FastifyRequest } from "fastify";

/**
 * Per-route guard for the admin-only analytics endpoints (KPI, members,
 * financial). The plugin-wide onRequest hook only gates access to the
 * operational set (gestion + admin + owner); these routes additionally
 * require ANALYTICS_ADMIN_ROLES (Dueño + admin_sede, 2026-09-09) so gestion
 * cannot reach financial/member analytics. `admin_sede` entra acá pero SIEMPRE
 * ve sus datos acotados a SU sede — todas estas rutas encadenan
 * `enforceBranchScope` en el `preHandler`.
 */
const requireAdminAnalytics = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  if (
    !(ANALYTICS_ADMIN_ROLES as readonly string[]).includes(request.user.role)
  ) {
    return reply.code(403).send({
      error: "Acceso denegado",
      message: "Acceso de administrador requerido",
    });
  }
};

/**
 * Guard de Bajas del mes (lista + Excel): `CHURNED_MEMBERS_ROLES`, que suma a
 * gestión (la ve como pestaña de Reportes). Igual que `requireAdminAnalytics`,
 * va antes de `enforceBranchScope`. El scope (país) ya lo armó el onRequest
 * del plugin.
 */
const requireChurnedMembersRole = async (
  request: FastifyRequest,
  reply: FastifyReply,
) => {
  if (
    !(CHURNED_MEMBERS_ROLES as readonly string[]).includes(request.user.role)
  ) {
    return reply.code(403).send({
      error: "Acceso denegado",
      message: "No tenés acceso a la lista de bajas",
    });
  }
  // Gestión/admin sin país cargado es dato corrupto: sin esto verían las bajas
  // de todos los países (el handler pasa `country ?? undefined`). Falla cerrado,
  // como `absenceScopeOf` en Reportes. El owner ve todo a propósito.
  if (!request.scope.isOwner && request.scope.country === null) {
    return reply.code(403).send({
      error: "Acceso denegado",
      message: "Tu usuario no tiene un país asignado",
    });
  }
};

/**
 * Guard de las rutas de Comunidad (fase 231): va DESPUÉS de los tres
 * preHandlers de `/community` (rol, `requireBranchAccess` y
 * `enforceBranchScope`, que le inyecta su sede a `admin_sede`). Un actor que no
 * es dueño, no tiene país y no pidió sede es dato corrupto: sin esto vería la
 * gente de todos los países. Falla cerrado, como `requireChurnedMembersRole`.
 */
const requireCountryUnlessBranch = async (
  request: FastifyRequest<{ Querystring: { branchId?: number } }>,
  reply: FastifyReply,
) => {
  if (
    !request.scope.isOwner &&
    request.scope.country === null &&
    request.query.branchId === undefined
  ) {
    return reply.code(403).send({
      error: "Acceso denegado",
      message: "Tu usuario no tiene un país asignado",
    });
  }
};

export const analyticsRoutes: FastifyPluginAsync = async (fastify) => {
  const analyticsService = new AnalyticsService(fastify.db, fastify.log);
  const attendanceMetricsService = new AttendanceMetricsService(
    fastify.db,
    fastify.log,
  );
  const engagementService = new EngagementService(fastify.db, fastify.log);
  const retentionService = new RetentionService(fastify.db, fastify.log);
  const advancedFinanceService = new AdvancedFinanceService(
    fastify.db,
    fastify.log,
  );
  const funnelService = new FunnelService(fastify.db, fastify.log);
  const ticketService = new TicketService(fastify.db, fastify.log);
  const churnService = new ChurnService(fastify.db, fastify.log);
  const memberFlowsService = new MemberFlowsService(fastify.db, fastify.log);
  const renewalService = new RenewalService(fastify.db, fastify.log);
  const ltvService = new LtvService(fastify.db, fastify.log);
  const frequencyService = new FrequencyService(fastify.db, fastify.log);
  const communityService = new CommunityAnalyticsService(
    fastify.db,
    fastify.log,
  );
  const communityNumbersService = new CommunityNumbersService(
    fastify.db,
    fastify.log,
  );
  const trialFunnelService = new TrialFunnelService(fastify.db, fastify.log);
  const classRatingsService = new ClassRatingsService(fastify.db, fastify.log);
  const especialReportService = new EspecialReportService(
    fastify.db,
    fastify.log,
  );

  /**
   * Guard: authenticate + gate to the operational analytics set (gestion +
   * admin + owner) and attach country scope. Admin-only endpoints (KPI,
   * members, financial) layer `requireAdminAnalytics` on top via preHandler.
   */
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (
      !(ANALYTICS_OPERATIONAL_ROLES as readonly string[]).includes(
        request.user.role,
      )
    ) {
      return reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso de administrador requerido",
      });
    }
    await attachCountryScope(request, fastify.db);
  });

  // GET / — KPI stats
  fastify.get<{
    Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
  }>(
    "/",
    {
      schema: kpiSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        const result = await analyticsService.getKpis(
          assertTenant(request.scope, "analytics.kpis"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get KPIs");
      }
    },
  );

  // GET /members — member analytics
  fastify.get<{
    Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
  }>(
    "/members",
    {
      schema: memberAnalyticsSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        const result = await analyticsService.getMemberAnalytics(
          assertTenant(request.scope, "analytics.members"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get member analytics");
      }
    },
  );

  // GET /attendance — attendance analytics
  fastify.get<{
    Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
  }>(
    "/attendance",
    {
      schema: attendanceAnalyticsSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        const result = await analyticsService.getAttendanceAnalytics(
          assertTenant(request.scope, "analytics.attendance"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get attendance analytics");
      }
    },
  );

  // GET /financial — financial analytics
  fastify.get<{
    Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
  }>(
    "/financial",
    {
      schema: financialAnalyticsSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        const result = await analyticsService.getFinancialAnalytics(
          assertTenant(request.scope, "analytics.financial"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get financial analytics");
      }
    },
  );

  // GET /attendance/unique-members — únicos 7/14/30 (Phase 117 D-11)
  fastify.get<{
    Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
  }>(
    "/attendance/unique-members",
    {
      schema: uniqueMembersSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        const result = await attendanceMetricsService.uniqueMembers(
          assertTenant(request.scope, "analytics.uniqueMembers"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get unique members");
      }
    },
  );

  // GET /attendance/checkin-adoption — ratio de check-in por sede (Phase 117 D-13)
  fastify.get<{
    Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
  }>(
    "/attendance/checkin-adoption",
    {
      schema: checkInAdoptionSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        const result = await attendanceMetricsService.checkInAdoptionByBranch(
          assertTenant(request.scope, "analytics.checkin-adoption"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get check-in adoption");
      }
    },
  );

  // GET /engagement — conteo de activos por banda + worklist alerta/ausente
  // (Phase 117 D-12). Reutiliza segmentation (member_profiles.segment), no
  // recalcula. PII (phone) gated por el onRequest hook (ANALYTICS_OPERATIONAL_ROLES:
  // gestion contacta a los socios en riesgo) + scope por sede/país.
  fastify.get<{
    Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
  }>(
    "/engagement",
    {
      schema: engagementSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        const ctx = assertTenant(request.scope, "analytics.engagement");
        const [counts, nominalList] = await Promise.all([
          engagementService.countActiveBySegment(ctx, filters),
          engagementService.getEngagementNominalList(ctx, filters),
        ]);
        return { counts, nominalList };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get engagement");
      }
    },
  );

  // GET /retention — retención por cohortes de ciclos de plan (Phase 118
  // D-04/D-05/D-06). SENSIBLE → ADMIN_ROLES-only vía requireAdminAnalytics (D-11);
  // gestion recibe 403. Filtrable por plan (planId). Scoped por sede/país.
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      planId?: number;
    };
  }>(
    "/retention",
    {
      schema: retentionSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          planId: request.query.planId,
        };
        const result = await retentionService.getRetention(
          assertTenant(request.scope, "analytics.retention"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get retention");
      }
    },
  );

  // GET /advanced-finance — Caja vs Devengado prorrateado + ARPU, por moneda
  // (Phase 118 D-07/D-08). SENSIBLE → ADMIN_ROLES-only vía requireAdminAnalytics
  // (D-11); gestion recibe 403. Scoped por sede/país.
  fastify.get<{
    Querystring: { branchId?: number; dateFrom?: string; dateTo?: string };
  }>(
    "/advanced-finance",
    {
      schema: advancedFinanceSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        const result = await advancedFinanceService.getAdvancedFinance(
          assertTenant(request.scope, "analytics.advanced-finance"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get advanced finance");
      }
    },
  );

  // GET /ticket — ticket promedio por moneda desde subscriptions.price_paid
  // (Phase 120 Block 6, TICKET-01..04). SENSIBLE → ADMIN_ROLES-only vía
  // requireAdminAnalytics; gestion recibe 403. Scoped por sede/país
  // (financialTransactions.branchId).
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      planId?: number;
    };
  }>(
    "/ticket",
    {
      schema: ticketSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          planId: request.query.planId,
        };
        const result = await ticketService.getTicket(
          assertTenant(request.scope, "analytics.ticket"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get ticket");
      }
    },
  );

  // GET /churn — churn de no renovación person-based por vencimiento de cohorte
  // (Phase 121 Block 1, CHURN-01..06). SENSIBLE → ADMIN_ROLES-only vía
  // requireAdminAnalytics; gestion recibe 403. Scoped por sede/país
  // (subscriptions.branchId). `window` (ventana de renovación, default 15) se
  // valida y acota en churnSchema (T-121-04) antes de llegar al servicio.
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      window?: number;
      planId?: number;
    };
  }>(
    "/churn",
    {
      schema: churnSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          window: request.query.window,
          planId: request.query.planId,
        };
        const result = await churnService.getChurn(
          assertTenant(request.scope, "analytics.churn"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get churn");
      }
    },
  );

  // GET /member-flows — altas vs bajas mensuales en CONTEOS de personas
  // (pedido staff 2026-07-10, tab Miembros). Las bajas reutilizan la cohorte
  // de vencimiento del churn (fase 121) — mismo número que Retención; las
  // altas son inicios de racha de cobertura (excluyen renovaciones
  // encadenadas). SENSIBLE → ADMIN_ROLES-only, scoped por sede/país.
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      window?: number;
    };
  }>(
    "/member-flows",
    {
      schema: memberFlowsSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          window: request.query.window,
        };
        const result = await memberFlowsService.getMonthlyFlows(
          assertTenant(request.scope, "analytics.member-flows"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get member flows");
      }
    },
  );

  // GET /churned-members — detalle de las bajas del rango con contexto de
  // ficha (antigüedad, membresías pagadas, precio). Misma cohorte que
  // /member-flows y /churn: maduras y no renovadas — las en-gracia no
  // aparecen. Scoped por sede/país; roles en CHURNED_MEMBERS_ROLES (gestión
  // la ve en Reportes, 2026-12-17).
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      window?: number;
    };
  }>(
    "/churned-members",
    {
      schema: churnedMembersSchema,
      preHandler: [
        requireChurnedMembersRole,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          window: request.query.window,
        };
        const members = await memberFlowsService.getChurnedMembers(
          assertTenant(request.scope, "analytics.churned-members"),
          filters,
        );
        return { members };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get churned members");
      }
    },
  );

  // GET /churned-members/export — la misma lista como XLSX (patrón del módulo
  // reports). Filename: bajas-<YYYY-MM-DD>.xlsx.
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      window?: number;
    };
  }>(
    "/churned-members/export",
    {
      schema: churnedMembersExportSchema,
      preHandler: [
        requireChurnedMembersRole,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          window: request.query.window,
        };
        const members = await memberFlowsService.getChurnedMembers(
          assertTenant(request.scope, "analytics.churned-members"),
          filters,
        );

        const workbook = new Workbook();
        workbook.creator = "El Templo";
        workbook.created = new Date();
        const sheet = workbook.addWorksheet("Bajas");

        sheet.columns = [
          { header: "Miembro", key: "memberName", width: 30 },
          { header: "Telefono", key: "phone", width: 18 },
          { header: "Sede", key: "branchName", width: 20 },
          { header: "Plan", key: "planName", width: 25 },
          { header: "Precio", key: "pricePaid", width: 12 },
          { header: "Moneda", key: "currency", width: 10 },
          { header: "Antiguedad (meses)", key: "tenureMonths", width: 18 },
          { header: "Membresias pagadas", key: "membershipsPaid", width: 18 },
          { header: "Socio desde", key: "memberSince", width: 14 },
          { header: "Fecha de baja", key: "lastEndDate", width: 14 },
          { header: "Como se fue", key: "endKind", width: 14 },
          { header: "Volvio el", key: "returnedOn", width: 14 },
          { header: "Motivo (Renovaciones)", key: "followupReason", width: 22 },
          { header: "Nota", key: "followupNote", width: 40 },
          {
            header: "Avisó que vuelve el",
            key: "followupReturnDate",
            width: 18,
          },
        ];

        styleHeaderRow(sheet);

        for (const m of members) {
          sheet.addRow({
            memberName: [m.firstName, m.lastName].filter(Boolean).join(" "),
            phone: m.phone ?? "",
            branchName: m.branchName,
            planName: m.planName,
            pricePaid: m.pricePaid,
            currency: m.currency,
            tenureMonths: m.tenureMonths,
            membershipsPaid: m.membershipsPaid,
            memberSince: m.memberSince,
            lastEndDate: m.lastEndDate,
            endKind: m.endedByCancellation ? "Cancelada" : "Vencio",
            returnedOn: m.returnedOn ?? "",
            followupReason: m.followupReason ?? "",
            followupNote: m.followupNote ?? "",
            followupReturnDate: m.followupReturnDate ?? "",
          });
        }

        return sendExcelReply(workbook, reply, "bajas");
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "export churned members");
      }
    },
  );

  // GET /especiales — reporte REP-01 (Phase 162-03): asistencias a actividades
  // especiales del mes separadas socio/externo + KPIs D-05, SIN montos (D-04).
  // SENSIBLE → ADMIN_ROLES-only vía requireAdminAnalytics; gestion recibe 403.
  // Scoped por sede (attendance.branchId / subscriptions.branchId). `month`
  // (YYYY-MM) validado por especialesSchema antes del service (T-162-03-04).
  fastify.get<{
    Querystring: { month: string; branchId?: number };
  }>(
    "/especiales",
    {
      schema: especialesSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
        };
        const result = await especialReportService.getReport(
          assertTenant(request.scope, "analytics.especiales"),
          request.query.month,
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get especial report");
      }
    },
  );

  // GET /especiales/export — el mismo reporte como XLSX (patrón churned-members).
  // Filename: especiales-<YYYY-MM-DD>.xlsx. Filas actividad×origen, SIN montos.
  fastify.get<{
    Querystring: { month: string; branchId?: number };
  }>(
    "/especiales/export",
    {
      schema: especialesExportSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
        };
        const report = await especialReportService.getReport(
          assertTenant(request.scope, "analytics.especiales-export"),
          request.query.month,
          filters,
        );

        const workbook = new Workbook();
        workbook.creator = "El Templo";
        workbook.created = new Date();
        const sheet = workbook.addWorksheet("Especiales");

        sheet.columns = [
          { header: "Actividad", key: "activityName", width: 28 },
          { header: "Asistencias socio", key: "socioCount", width: 18 },
          { header: "Asistencias externo", key: "externoCount", width: 18 },
          { header: "Total", key: "total", width: 12 },
          { header: "Mes", key: "month", width: 12 },
        ];

        styleHeaderRow(sheet);

        for (const r of report.rows) {
          sheet.addRow({
            activityName: r.activityName,
            socioCount: r.socioCount,
            externoCount: r.externoCount,
            total: r.total,
            month: report.month,
          });
        }

        return sendExcelReply(workbook, reply, "especiales");
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "export especial report");
      }
    },
  );

  // GET /renewal — tasa de renovación person-based sobre la MISMA cohorte de
  // vencimiento que churn (Phase 121 Block 2, RENOV-01..04). SENSIBLE →
  // ADMIN_ROLES-only vía requireAdminAnalytics; gestion recibe 403. Scoped por
  // sede/país (subscriptions.branchId). `window` (ventana de renovación, default
  // 15) se valida y acota en renewalSchema (T-121-08) antes de llegar al servicio.
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      window?: number;
      planId?: number;
    };
  }>(
    "/renewal",
    {
      schema: renewalSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          window: request.query.window,
          planId: request.query.planId,
        };
        const result = await renewalService.getRenewal(
          assertTenant(request.scope, "analytics.renewal"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get renewal");
      }
    },
  );

  // GET /ltv — LTV / vida del cliente, chained onto the SAME matured expiry cohort as
  // churn (Phase 122 Block 5, LTV-01..05). Headline = 1 ÷ churn (reusing ChurnService),
  // robust Kaplan-Meier survival median (active lives censored), monetary LTV from REAL
  // payments (projected + observed, never list price), all per-currency + opened by
  // branch/country/plan. SENSIBLE → ADMIN_ROLES-only vía requireAdminAnalytics; gestion
  // recibe 403. Scoped por sede/país (subscriptions.branchId cohort, users.branchId
  // money). `window` (ventana de renovación, default 15) se valida y acota en ltvSchema
  // (T-122-04) antes de llegar al servicio.
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      window?: number;
      planId?: number;
    };
  }>(
    "/ltv",
    {
      schema: ltvSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          window: request.query.window,
          planId: request.query.planId,
        };
        const result = await ltvService.getLtv(
          assertTenant(request.scope, "analytics.ltv"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get ltv");
      }
    },
  );

  // GET /funnel — funnel de conversión freemium → prueba → activo por cohorte
  // (Phase 118 D-01/D-03). SENSIBLE → ADMIN_ROLES-only vía requireAdminAnalytics
  // (D-11); gestion recibe 403. Scoped por sede/país (users.branchId).
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      entryOrigin?: FunnelEntryOrigin;
    };
  }>(
    "/funnel",
    {
      schema: funnelSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          entryOrigin: request.query.entryOrigin,
        };
        const result = await funnelService.getFunnel(
          assertTenant(request.scope, "analytics.funnel"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get funnel");
      }
    },
  );

  // GET /frequency — frecuencia de asistencia por miembro (Phase 123 Block 4,
  // FREQ-01..04). Visits/week sobre las últimas 4 semanas rodantes (normalizado
  // para <4 sem), distribución por bandas (incl. activos con 0 visitas →
  // Inactivo), lista "enfriándose" (bajó ≥1 banda) con % de variación, adopción
  // de check-in por sede reutilizada (D-123-06), y breakdowns por
  // sucursal/país/duración/plan. SENSIBLE → ADMIN_ROLES-only vía
  // requireAdminAnalytics; gestion recibe 403 (D-123-14). Scoped por sede/país
  // (attendance.branchId / subscriptions.branchId). Sin `window`.
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      planId?: number;
      turno?: "manana" | "tarde";
    };
  }>(
    "/frequency",
    {
      schema: frequencySchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          // Phase 132 D-10: plan + turno INPUT filters, AND-ed after scope.
          planId: request.query.planId,
          turno: request.query.turno,
        };
        const result = await frequencyService.getFrequency(
          assertTenant(request.scope, "analytics.frequency"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get frequency");
      }
    },
  );

  // GET /class-ratings — pestaña "Clases": promedio global + count de la nota de
  // CLASE (coach_ratings.class_stars, no-null solamente), tendencia semanal,
  // promedio por sucursal y por turno (mañana/tarde, corte a las 12:00 — el mismo
  // slot con que se atribuyó la nota). NO toma filtros planId/turno (turno acá es
  // eje de breakdown, no filtro). SENSIBLE → ADMIN_ROLES-only vía
  // requireAdminAnalytics. Scoped por sede/país (coachRatings.branchId).
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
    };
  }>(
    "/class-ratings",
    {
      schema: classRatingsSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        return await classRatingsService.getClassRatings(
          assertTenant(request.scope, "analytics.class-ratings"),
          filters,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get class ratings");
      }
    },
  );

  // GET /trial-funnel — funnel de sesiones de prueba reservó→asistió→compró
  // (Phase 123 Block 3, FUNNEL-01..05). Cohorte de leads NUEVOS (sin sub paga
  // previa) anclada por la fecha de la sesión agendada; asistió desde
  // bookings.status (D-123-07); compró = primera sub paga dentro de la ventana de
  // atribución (~21d, configurable vía `window`) que madura sola; tasas con
  // metricShape; breakdowns por sucursal/país/turno/plan-comprado. SENSIBLE →
  // ADMIN_ROLES-only vía requireAdminAnalytics; gestion recibe 403 (D-123-14).
  // Scoped por sede/país (schedules.branchId). `window` (ventana de atribución)
  // se valida y acota en trialFunnelSchema (T-123-08) antes de llegar al servicio.
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      window?: number;
      planId?: number;
      turno?: "manana" | "tarde";
    };
  }>(
    "/trial-funnel",
    {
      schema: trialFunnelSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          window: request.query.window,
          planId: request.query.planId,
          turno: request.query.turno,
        };
        const result = await trialFunnelService.getTrialFunnel(
          assertTenant(request.scope, "analytics.trial-funnel"),
          filters,
        );
        return result;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get trial funnel");
      }
    },
  );

  // GET /community — pestaña "Comunidad": participación, Aura que circula,
  // encuentros y uso de Ágora, con datos que ya se guardan. Solo números
  // agregados y títulos de encuentros (nunca nombres ni ids de alumnos).
  // ADMIN_ROLES-only vía requireAdminAnalytics; admin_sede forzado a su sede
  // por enforceBranchScope. Scoped por sede/país (ver community-service.ts).
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
    };
  }>(
    "/community",
    {
      schema: communitySchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AnalyticsFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        return await communityService.getCommunity(
          assertTenant(request.scope, "analytics.community"),
          filters,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get community");
      }
    },
  );

  // GET /community/numbers — pantalla nueva de Comunidad (fase 231): grupos y
  // movimiento entre quincenas. SIN nombres de personas (T-231-08): los nombres
  // salen solo de /community/people. Mismo esqueleto y orden de preHandlers que
  // /community, más el guard de país. El país sale siempre de `request.scope`.
  fastify.get<{
    Querystring: { branchId?: number; quincena?: string };
  }>(
    "/community/numbers",
    {
      schema: communityNumbersSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
        requireCountryUnlessBranch,
      ],
    },
    async (request, reply) => {
      try {
        return await communityNumbersService.getNumbers(
          assertTenant(request.scope, "analytics.community.numbers"),
          {
            branchId: request.query.branchId,
            country: request.scope.country ?? undefined,
            quincena: request.query.quincena,
          },
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get community numbers");
      }
    },
  );

  // GET /community/people — las personas detrás de un número (L-01). `list` es
  // una clave de la respuesta de /community/numbers (`listKey`).
  fastify.get<{
    Querystring: { branchId?: number; quincena?: string; list: string };
  }>(
    "/community/people",
    {
      schema: communityPeopleSchema,
      preHandler: [
        requireAdminAnalytics,
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
        requireCountryUnlessBranch,
      ],
    },
    async (request, reply) => {
      try {
        return await communityNumbersService.getPeople(
          assertTenant(request.scope, "analytics.community.people"),
          {
            branchId: request.query.branchId,
            country: request.scope.country ?? undefined,
            quincena: request.query.quincena,
          },
          request.query.list,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get community people");
      }
    },
  );
};
