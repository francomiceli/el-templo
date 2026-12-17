// deploy: columna "Días de membresía" + tope del estiramiento, redeploy tras CI rojo por el orden de columnas del Excel en un test (paths-filter, 2026-12-11)
/**
 * Reports API Routes
 *
 * Admin endpoints for access log, charge history, expiring memberships,
 * and inactive members reports. Each report has a data endpoint and
 * an Excel export endpoint.
 *
 * All endpoints require gestion/admin/owner role.
 */

import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import { Workbook } from "exceljs";
import { ACCESS_SOURCE_LABELS, ReportsService } from "./service";
import { WellhubReportService } from "./wellhub-report-service";
import { handleServiceError } from "../shared/error-handler";
import { styleHeaderRow, sendExcelReply } from "../shared/excel";
import {
  buildReassignmentsWorkbook,
  reassignmentsExportFilename,
} from "./multibranch-reassignments-excel";
import type {
  AccessReportFilters,
  AttendedFilter,
  ChargeReportFilters,
  DebtManagementStatus,
  DebtPaymentMethod,
  DebtManagementUpdateInput,
  DebtPromiseFilter,
  DebtSortBy,
  ChargeReportPaymentMethod,
  ExpiredMembersFilters,
  ExpiringReportFilters,
  InactiveReportFilters,
  LeadStatusValue,
  MultibranchReassignmentRow,
  OutstandingBalancesFilters,
  ShiftFilter,
  TrialConversionFilters,
  TrialSessionsFilters,
} from "./types";
import {
  accessReportSchema,
  wellhubReportSchema,
  chargeReportSchema,
  debtManagementPatchSchema,
  expiringReportSchema,
  expiredMembersSchema,
  inactiveReportSchema,
  inactivePendingCountSchema,
  inactiveFollowupPatchSchema,
  inactiveNoteSchema,
  outstandingBalancesSchema,
  outstandingBalancesExportSchema,
  trialConversionReportSchema,
  trialSessionsReportSchema,
  trialSessionsExportSchema,
  trialFollowupUpdateSchema,
  trialShiftsListSchema,
  trialShiftsUpdateSchema,
  accessExportSchema,
  chargeExportSchema,
  expiringExportSchema,
  inactiveExportSchema,
  multibranchReassignmentsSchema,
  multibranchReassignmentsExportSchema,
} from "./schemas";

import { CAJA_ROLES, ADMIN_ROLES } from "../shared/permissions";
import { attachCountryScope } from "../shared/country-scope";
import { assertTenant } from "../shared/tenant";
import { ForbiddenError } from "../shared/errors";
import {
  countUncontactedAbsent,
  updateAbsenceFollowup,
  addAbsenceNote,
  type AbsenceScope,
} from "./absences";
import {
  enforceBranchScope,
  enforcedBranchIds,
  requireBranchAccess,
} from "../shared/branch-access";
import {
  TrialFollowupService,
  TrialFollowupGuardrailError,
} from "./trial-followup-service";
import type { TrialFollowupUpdateInput } from "./types";
import type { TrialSessionStatus } from "./trial-cadence";

/**
 * Alcance de los ausentes (lista, pelotita y contador): `admin_sede` ve solo
 * SUS sedes, gestión/admin las de su país y el owner todo el gimnasio. Sale
 * del scope server-side: el `branchId` del query solo estrecha dentro de él.
 * Un admin/gestión sin país cargado es dato corrupto: falla cerrado (403).
 */
function absenceScopeOf(
  request: FastifyRequest,
  branchId?: number,
): AbsenceScope {
  const branchIds = enforcedBranchIds(request.scope);
  if (branchIds !== null) return { branchIds, branchId };
  if (request.scope.isOwner) {
    return { branchId, country: request.scope.country ?? undefined };
  }
  if (request.scope.country === null) {
    throw new ForbiddenError("Tu usuario no tiene un país asignado");
  }
  return { branchId, country: request.scope.country };
}

export const reportsRoutes: FastifyPluginAsync = async (fastify) => {
  const reportsService = new ReportsService(fastify.db, fastify.log);
  const trialFollowupService = new TrialFollowupService(
    fastify.db,
    fastify.log,
  );
  const wellhubReportService = new WellhubReportService(
    fastify.db,
    fastify.log,
  );

  /**
   * Preferido a un preHandler inline repetido — 403 con el mismo formato que
   * el resto del repo (mismo patrón que `renewals/routes.ts`
   * `requireAdminRole`). Usado por las franjas de turno de la cadencia de
   * Sesiones de Prueba: "solo owner/admin" (SPEC).
   */
  async function requireAdminRole(
    request: import("fastify").FastifyRequest,
    reply: import("fastify").FastifyReply,
  ): Promise<void> {
    if (!(ADMIN_ROLES as readonly string[]).includes(request.user.role)) {
      await reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso requerido",
      });
    }
  }

  /**
   * Guard: require gestion/admin/owner role on all routes.
   */
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (!(CAJA_ROLES as readonly string[]).includes(request.user.role)) {
      return reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso requerido",
      });
    }
    await attachCountryScope(request, fastify.db);
  });

  // =========================================================================
  // Data Endpoints
  // =========================================================================

  // GET /access — Paginated access log
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      search?: string;
      source?: "qr" | "manual" | "wellhub";
      page?: number;
      limit?: number;
    };
  }>(
    "/access",
    {
      schema: accessReportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AccessReportFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          search: request.query.search,
          source: request.query.source,
          page: request.query.page,
          limit: request.query.limit,
        };
        const ctx = assertTenant(request.scope, "reports.access-log");
        return await reportsService.getAccessLog(ctx, filters);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get access report");
      }
    },
  );

  // GET /wellhub — Reporte Wellhub por sede y mes (Fase 204, D-16)
  fastify.get<{
    Querystring: {
      month?: string;
      branchId?: number;
    };
  }>(
    "/wellhub",
    {
      schema: wellhubReportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "reports.wellhub");
        return await wellhubReportService.getReport(ctx, {
          month: request.query.month,
          branchId: request.query.branchId,
          branchIds: enforcedBranchIds(request.scope) ?? undefined,
          country: request.scope.country,
        });
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get wellhub report");
      }
    },
  );

  // GET /charges — Paginated charge history
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      search?: string;
      paymentMethod?: ChargeReportPaymentMethod;
      page?: number;
      limit?: number;
    };
  }>(
    "/charges",
    {
      schema: chargeReportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: ChargeReportFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          search: request.query.search,
          paymentMethod: request.query.paymentMethod,
          page: request.query.page,
          limit: request.query.limit,
        };
        return await reportsService.getChargeHistory(
          assertTenant(request.scope, "reports.charge-history"),
          filters,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get charges report");
      }
    },
  );

  // GET /expiring — Expiring memberships list
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      daysWindow?: number;
      includeExpired?: boolean;
      includeRenewed?: boolean;
    };
  }>(
    "/expiring",
    {
      schema: expiringReportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: ExpiringReportFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          daysWindow: request.query.daysWindow,
          includeExpired: request.query.includeExpired,
          includeRenewed: request.query.includeRenewed,
        };
        const ctx = assertTenant(request.scope, "reports.expiring");
        return await reportsService.getExpiringMemberships(ctx, filters);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get expiring report");
      }
    },
  );

  // GET /inactive — Inactive members list
  fastify.get<{
    Querystring: {
      branchId?: number;
      daysThreshold?: number;
      maxDays?: number;
    };
  }>(
    "/inactive",
    {
      schema: inactiveReportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: InactiveReportFilters = {
          ...absenceScopeOf(request, request.query.branchId),
          daysThreshold: request.query.daysThreshold,
          maxDays: request.query.maxDays,
        };
        const ctx = assertTenant(request.scope, "reports.inactive");
        return await reportsService.getInactiveMembers(ctx, filters);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get inactive report");
      }
    },
  );

  // GET /inactive/pending-count — pelotita de Reportes: ausentes (ventana por
  // defecto de 14 a 30 días, ver absences.ts) a los que todavía no se les mandó
  // ningún mensaje en este episodio. Mismo alcance que la lista.
  fastify.get(
    "/inactive/pending-count",
    { schema: inactivePendingCountSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "reports.inactive.pending");
        return await countUncontactedAbsent(
          fastify.db,
          ctx,
          absenceScopeOf(request),
        );
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "count uncontacted absent members",
        );
      }
    },
  );

  // PATCH /inactive/:userId/followup — contador de mensajes (0-4) del episodio
  // de ausencia actual del socio. 404 fuera de alcance o sin membresía
  // presencial vigente, 409 si volvió a venir desde que se cargó la lista.
  fastify.patch<{
    Params: { userId: number };
    Body: { absentSince: string; messageCount: number };
  }>(
    "/inactive/:userId/followup",
    { schema: inactiveFollowupPatchSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "reports.inactive.followup");
        return await updateAbsenceFollowup(fastify.db, ctx, {
          userId: request.params.userId,
          absentSince: request.body.absentSince,
          messageCount: request.body.messageCount,
          actorId: request.user.userId,
          scope: absenceScopeOf(request),
        });
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "update absence followup");
      }
    },
  );

  // POST /inactive/:userId/notes — observación del seguimiento (lo que
  // respondió el alumno): queda como nota de su ficha, como en Renovaciones.
  // 404 fuera de alcance o sin membresía presencial vigente.
  fastify.post<{
    Params: { userId: number };
    Body: { content: string };
  }>(
    "/inactive/:userId/notes",
    { schema: inactiveNoteSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "reports.inactive.note");
        const note = await addAbsenceNote(fastify.db, request.log, ctx, {
          userId: request.params.userId,
          content: request.body.content,
          actorId: request.user.userId,
          scope: absenceScopeOf(request),
        });
        return reply.code(201).send(note);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "add absence note");
      }
    },
  );

  // GET /trial-conversion — Trial→alumno conversion funnel (Phase 102-07)
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
    };
  }>(
    "/trial-conversion",
    {
      schema: trialConversionReportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: TrialConversionFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
        };
        return await reportsService.getTrialConversionReport(
          assertTenant(request.scope, "reports.trial-conversion"),
          filters,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "get trial conversion");
      }
    },
  );

  // GET /outstanding-balances — CAJA-03 Deudas report (Phase 109-02)
  //
  // Owner-aware country resolution mirrors GET /api/admin/finance/transactions
  // (Phase 106): non-owner is locked to request.scope.country; owner sees ALL
  // countries when ?country is absent and filters when ?country=AR|ES is set.
  // This differs from the simpler scope.country pattern used by /access etc.,
  // which always filters — owner-without-?country must see all countries here
  // because the Deudas report is the one place where multi-currency totals
  // surface (D-06).
  fastify.get<{
    Querystring: {
      branchId?: number;
      country?: "AR" | "ES";
      currency?: string;
      search?: string;
      status?: DebtManagementStatus;
      promise?: DebtPromiseFilter;
      registeredFrom?: string;
      registeredTo?: string;
      accruedFrom?: string;
      accruedTo?: string;
      minDaysSinceAttendance?: number;
      sortBy?: DebtSortBy;
      sortDir?: "asc" | "desc";
      page?: number;
      limit?: number;
    };
  }>(
    "/outstanding-balances",
    {
      schema: outstandingBalancesSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        // WR-05: fail-closed. attachCountryScope sets country=null for admin/
        // gestion when users.country is corrupt, relying on canAccessBranch to
        // deny afterwards. But these listings don't always go through
        // canAccessBranch (no branchId), so the `?? undefined` below would turn
        // the null into "no country filter" = see every country's debts/PII.
        // Deny explicitly for a non-owner with an unresolved scope.
        if (!request.scope.isOwner && request.scope.country === null) {
          return reply.code(403).send({
            error: "Acceso denegado",
            message: "Scope de país no resuelto",
          });
        }

        let country: "AR" | "ES" | undefined;
        if (request.scope.isOwner) {
          country = request.query.country;
        } else {
          country = request.scope.country ?? undefined;
        }

        const filters: OutstandingBalancesFilters = {
          branchId: request.query.branchId,
          country,
          currency: request.query.currency,
          search: request.query.search,
          status: request.query.status,
          promise: request.query.promise,
          registeredFrom: request.query.registeredFrom,
          registeredTo: request.query.registeredTo,
          accruedFrom: request.query.accruedFrom,
          accruedTo: request.query.accruedTo,
          minDaysSinceAttendance: request.query.minDaysSinceAttendance,
          sortBy: request.query.sortBy,
          sortDir: request.query.sortDir,
          page: request.query.page,
          limit: request.query.limit,
        };
        return await reportsService.getOutstandingBalances(
          assertTenant(request.scope, "reports.outstanding-balances"),
          filters,
          { isOwner: request.scope.isOwner },
        );
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "get outstanding balances report",
        );
      }
    },
  );

  // GET /expired-members — "Vencidos" cohort (DEUDA-04). Renewal leads whose
  // plan expired in the last 60 days without renewing. NO role guard here: the
  // plugin-level onRequest hook already enforces CAJA_ROLES (coach → 403, D-12).
  fastify.get<{
    Querystring: {
      branchId?: number;
      country?: "AR" | "ES";
      search?: string;
      page?: number;
      limit?: number;
    };
  }>(
    "/expired-members",
    {
      schema: expiredMembersSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        // Owner-aware country resolution (mirrors GET /outstanding-balances).
        // WR-05: fail-closed. attachCountryScope sets country=null for admin/
        // gestion when users.country is corrupt, relying on canAccessBranch to
        // deny afterwards. But these listings don't always go through
        // canAccessBranch (no branchId), so the `?? undefined` below would turn
        // the null into "no country filter" = see every country's debts/PII.
        // Deny explicitly for a non-owner with an unresolved scope.
        if (!request.scope.isOwner && request.scope.country === null) {
          return reply.code(403).send({
            error: "Acceso denegado",
            message: "Scope de país no resuelto",
          });
        }

        let country: "AR" | "ES" | undefined;
        if (request.scope.isOwner) {
          country = request.query.country;
        } else {
          country = request.scope.country ?? undefined;
        }

        const filters: ExpiredMembersFilters = {
          branchId: request.query.branchId,
          country,
          search: request.query.search,
          page: request.query.page,
          limit: request.query.limit,
        };
        const ctx = assertTenant(request.scope, "reports.expired-members");
        return await reportsService.getExpiredMembers(ctx, filters, {
          isOwner: request.scope.isOwner,
        });
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "get expired members report",
        );
      }
    },
  );

  // GET /multibranch-reassignment-preview — banner de recategorización.
  // Solo lectura: corre el dry-run del cron (NO escribe) y calcula el próximo
  // run. Hereda el gate CAJA_ROLES del onRequest del plugin; sin params ni
  // scope de sucursal (el preview es global).
  fastify.get("/multibranch-reassignment-preview", async (request, reply) => {
    try {
      // EXCLUIDO para los roles de alcance forzado por sede (`admin_sede`): el
      // preview corre el dry-run del cron sobre TODO el gimnasio y el servicio
      // no acepta ningún filtro — no hay forma barata ni segura de acotarlo a
      // una sede, así que se deniega en vez de dejarlo filtrando por país.
      if (enforcedBranchIds(request.scope) !== null) {
        return reply.code(403).send({
          error: "Acceso denegado",
          message: "Esta vista es de todas las sedes",
        });
      }
      return await reportsService.getMultibranchReassignmentPreview();
    } catch (err: unknown) {
      handleServiceError(
        err,
        reply,
        request.log,
        "get multibranch reassignment preview",
      );
    }
  });

  // Gates + lectura compartidos por `GET /multibranch-reassignments` y su
  // export a Excel: el archivo trae exactamente las filas de la pantalla (mismo
  // 403 para roles de alcance forzado por sede, mismo candado de país, misma
  // query). Devuelve `null` si ya respondió con el 403.
  async function loadMultibranchReassignments(
    request: FastifyRequest<{ Querystring: { months?: number } }>,
    reply: FastifyReply,
    scopeLabel: string,
  ): Promise<MultibranchReassignmentRow[] | null> {
    if (enforcedBranchIds(request.scope) !== null) {
      reply.code(403).send({
        error: "Acceso denegado",
        message: "Esta vista es de todas las sedes",
      });
      return null;
    }
    // Fail-closed: admin/gestion con país corrupto (null) NO ve todos los
    // países. Mismo criterio que outstanding-balances.
    if (!request.scope.isOwner && request.scope.country === null) {
      reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso requerido",
      });
      return null;
    }
    const ctx = assertTenant(request.scope, scopeLabel);
    return reportsService.getMultibranchReassignments(ctx, {
      months: request.query.months ?? 12,
      country: request.scope.isOwner
        ? undefined
        : (request.scope.country ?? undefined),
    });
  }

  // GET /multibranch-reassignments — histórico de recategorizaciones (mig 0334).
  // Solo lectura sobre `branch_reassignments`. Hereda el gate CAJA_ROLES del
  // onRequest del plugin. Mismo patrón de scope que el preview (excluido para
  // roles de alcance forzado por sede) más el candado de país de los demás
  // reportes: un no-owner ve solo las recategorizaciones hacia sedes de su país.
  fastify.get<{ Querystring: { months?: number } }>(
    "/multibranch-reassignments",
    { schema: multibranchReassignmentsSchema },
    async (request, reply) => {
      try {
        const rows = await loadMultibranchReassignments(
          request,
          reply,
          "reports.multibranch-reassignments",
        );
        if (rows === null) return reply;
        return rows;
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "get multibranch reassignments",
        );
      }
    },
  );

  // GET /multibranch-reassignments/export — el histórico como XLSX (pedido del
  // dueño, 2026-11-13). Mismos gates y mismo scope de país que la ruta JSON
  // (`loadMultibranchReassignments`). Sin `month`: hoja "Total" + una hoja por
  // mes; con `month=AAAA-MM`: solo ese mes.
  fastify.get<{ Querystring: { months?: number; month?: string } }>(
    "/multibranch-reassignments/export",
    { schema: multibranchReassignmentsExportSchema },
    async (request, reply) => {
      try {
        const rows = await loadMultibranchReassignments(
          request,
          reply,
          "reports.multibranch-reassignments.export",
        );
        if (rows === null) return reply;
        const month = request.query.month;
        const workbook = buildReassignmentsWorkbook(rows, { month });
        const today = new Date().toISOString().split("T")[0];
        return sendExcelReply(
          workbook,
          reply,
          "recategorizaciones",
          reassignmentsExportFilename(month, today),
        );
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "export multibranch reassignments",
        );
      }
    },
  );

  // =========================================================================
  // Export Endpoints
  // =========================================================================

  // GET /access/export — Excel export (access log)
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      search?: string;
      source?: "qr" | "manual" | "wellhub";
    };
  }>(
    "/access/export",
    {
      schema: accessExportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: AccessReportFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          search: request.query.search,
          source: request.query.source,
        };
        const ctx = assertTenant(request.scope, "reports.export-access-log");
        const rows = await reportsService.exportAccessLog(ctx, filters);

        const workbook = new Workbook();
        workbook.creator = "El Templo";
        workbook.created = new Date();
        const sheet = workbook.addWorksheet("Accesos");

        sheet.columns = [
          { header: "Fecha/Hora", key: "checkedInAt", width: 22 },
          { header: "Miembro", key: "memberName", width: 30 },
          { header: "Sede", key: "branchName", width: 20 },
          { header: "Fuente", key: "source", width: 12 },
          { header: "Turno", key: "scheduleSlot", width: 30 },
        ];

        styleHeaderRow(sheet);

        for (const row of rows) {
          sheet.addRow({
            checkedInAt: row.checkedInAt,
            memberName: row.memberName,
            branchName: row.branchName,
            source: ACCESS_SOURCE_LABELS[row.source],
            scheduleSlot: row.scheduleSlot ?? "",
          });
        }

        return sendExcelReply(workbook, reply, "reportes-accesos");
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "export access report");
      }
    },
  );

  // GET /charges/export — Excel export (charge history)
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      search?: string;
      paymentMethod?: ChargeReportPaymentMethod;
    };
  }>(
    "/charges/export",
    {
      schema: chargeExportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: ChargeReportFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          search: request.query.search,
          paymentMethod: request.query.paymentMethod,
        };
        const rows = await reportsService.exportChargeHistory(
          assertTenant(request.scope, "reports.export-charge-history"),
          filters,
        );

        const workbook = new Workbook();
        workbook.creator = "El Templo";
        workbook.created = new Date();
        const sheet = workbook.addWorksheet("Cobros");

        sheet.columns = [
          { header: "Fecha", key: "paymentDate", width: 15 },
          { header: "Miembro", key: "memberName", width: 30 },
          { header: "Sede del cobro", key: "chargeBranchName", width: 20 },
          { header: "Sede del alumno", key: "memberBranchName", width: 20 },
          { header: "Plan", key: "planName", width: 25 },
          { header: "Monto", key: "amount", width: 12 },
          { header: "Moneda", key: "currency", width: 10 },
          { header: "Metodo", key: "paymentMethod", width: 15 },
          { header: "Registro", key: "recorderName", width: 25 },
          { header: "Estado", key: "estado", width: 12 },
        ];

        styleHeaderRow(sheet);

        for (const row of rows) {
          sheet.addRow({
            paymentDate: row.paymentDate,
            memberName: row.memberName,
            chargeBranchName: row.chargeBranchName ?? "",
            memberBranchName: row.memberBranchName,
            planName: row.planName,
            amount: row.amount,
            currency: row.currency,
            paymentMethod: row.paymentMethod,
            recorderName: row.recorderName,
            estado: row.voidedAt ? "ANULADO" : "Normal",
          });
        }

        return sendExcelReply(workbook, reply, "reportes-cobros");
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "export charges report");
      }
    },
  );

  // GET /expiring/export — Excel export (expiring memberships)
  fastify.get<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      daysWindow?: number;
      includeExpired?: boolean;
      includeRenewed?: boolean;
    };
  }>(
    "/expiring/export",
    {
      schema: expiringExportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: ExpiringReportFilters = {
          branchId: request.query.branchId,
          country: request.scope.country ?? undefined,
          dateFrom: request.query.dateFrom,
          dateTo: request.query.dateTo,
          daysWindow: request.query.daysWindow,
          includeExpired: request.query.includeExpired,
          includeRenewed: request.query.includeRenewed,
        };
        const ctx = assertTenant(request.scope, "reports.export-expiring");
        const rows = await reportsService.exportExpiringMemberships(
          ctx,
          filters,
        );

        const workbook = new Workbook();
        workbook.creator = "El Templo";
        workbook.created = new Date();
        const sheet = workbook.addWorksheet("Vencimientos");

        sheet.columns = [
          { header: "Sede", key: "branchName", width: 22 },
          { header: "Miembro", key: "memberName", width: 30 },
          { header: "Plan", key: "planName", width: 25 },
          { header: "Vence", key: "endDate", width: 15 },
          { header: "Dias restantes", key: "daysRemaining", width: 18 },
          { header: "Moneda", key: "currency", width: 10 },
          { header: "Telefono", key: "phone", width: 18 },
        ];

        styleHeaderRow(sheet);

        for (const row of rows) {
          sheet.addRow({
            branchName: row.branchName,
            memberName: row.memberName,
            planName: row.planName,
            endDate: row.endDate,
            daysRemaining: row.daysRemaining,
            currency: row.currency,
            phone: row.phone ?? "",
          });
        }

        return sendExcelReply(workbook, reply, "reportes-vencimientos");
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "export expiring report");
      }
    },
  );

  // GET /inactive/export — Excel export (inactive members)
  fastify.get<{
    Querystring: {
      branchId?: number;
      daysThreshold?: number;
      maxDays?: number;
    };
  }>(
    "/inactive/export",
    {
      schema: inactiveExportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters: InactiveReportFilters = {
          ...absenceScopeOf(request, request.query.branchId),
          daysThreshold: request.query.daysThreshold,
          maxDays: request.query.maxDays,
        };
        const ctx = assertTenant(request.scope, "reports.export-inactive");
        const rows = await reportsService.exportInactiveMembers(ctx, filters);

        const workbook = new Workbook();
        workbook.creator = "El Templo";
        workbook.created = new Date();
        const sheet = workbook.addWorksheet("Sin asistencia");

        sheet.columns = [
          { header: "Miembro", key: "memberName", width: 30 },
          { header: "Plan", key: "planName", width: 25 },
          { header: "Ultima asistencia", key: "lastCheckIn", width: 22 },
          { header: "Dias sin ir", key: "daysSinceCheckIn", width: 15 },
          {
            header: "Nuevo (día del 1er mes)",
            key: "firstMonthDay",
            width: 22,
          },
          { header: "Telefono", key: "phone", width: 18 },
          { header: "Mensajes enviados", key: "messageCount", width: 18 },
          { header: "Observación", key: "lastNote", width: 40 },
        ];

        styleHeaderRow(sheet);

        for (const row of rows) {
          sheet.addRow({
            memberName: row.memberName,
            planName: row.planName,
            lastCheckIn: row.lastCheckIn?.slice(0, 10) ?? "Sin registro",
            daysSinceCheckIn: row.daysSinceCheckIn,
            firstMonthDay:
              row.firstMonthDay === null ? "" : `Día ${row.firstMonthDay}`,
            phone: row.phone ?? "",
            messageCount: row.messageCount,
            lastNote: row.lastNote?.content ?? "",
          });
        }

        return sendExcelReply(workbook, reply, "reportes-inactivos");
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "export inactive report");
      }
    },
  );

  // GET /outstanding-balances/export — CAJA-04 Deudas Excel export
  // (Phase 109-04). One row per concepto pendiente, 9 columns (D-16).
  // Owner-aware country resolution mirrors the listing endpoint above.
  // Filename: deudas-<YYYY-MM-DD>.xlsx.
  fastify.get<{
    Querystring: {
      branchId?: number;
      country?: "AR" | "ES";
      currency?: string;
      search?: string;
      status?: DebtManagementStatus;
      promise?: DebtPromiseFilter;
      registeredFrom?: string;
      registeredTo?: string;
      accruedFrom?: string;
      accruedTo?: string;
      minDaysSinceAttendance?: number;
      sortBy?: DebtSortBy;
      sortDir?: "asc" | "desc";
    };
  }>(
    "/outstanding-balances/export",
    {
      schema: outstandingBalancesExportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        // WR-05: fail-closed. attachCountryScope sets country=null for admin/
        // gestion when users.country is corrupt, relying on canAccessBranch to
        // deny afterwards. But these listings don't always go through
        // canAccessBranch (no branchId), so the `?? undefined` below would turn
        // the null into "no country filter" = see every country's debts/PII.
        // Deny explicitly for a non-owner with an unresolved scope.
        if (!request.scope.isOwner && request.scope.country === null) {
          return reply.code(403).send({
            error: "Acceso denegado",
            message: "Scope de país no resuelto",
          });
        }

        let country: "AR" | "ES" | undefined;
        if (request.scope.isOwner) {
          country = request.query.country;
        } else {
          country = request.scope.country ?? undefined;
        }

        const filters: OutstandingBalancesFilters = {
          branchId: request.query.branchId,
          country,
          currency: request.query.currency,
          search: request.query.search,
          status: request.query.status,
          promise: request.query.promise,
          registeredFrom: request.query.registeredFrom,
          registeredTo: request.query.registeredTo,
          accruedFrom: request.query.accruedFrom,
          accruedTo: request.query.accruedTo,
          minDaysSinceAttendance: request.query.minDaysSinceAttendance,
          sortBy: request.query.sortBy,
          sortDir: request.query.sortDir,
        };

        const rows = await reportsService.exportOutstandingBalances(
          assertTenant(request.scope, "reports.export-outstanding"),
          filters,
        );

        const workbook = new Workbook();
        workbook.creator = "El Templo";
        workbook.created = new Date();
        const sheet = workbook.addWorksheet("Deudas");

        // Phase 153 (DEUDA-01/02/03) adds Motivo / Período / Fecha de registro.
        // Gestión de deudas (brief §2) adds Última asistencia / Promesa /
        // Observaciones / Estado. Modo de pago: mig 0373 (2026-12-03).
        sheet.columns = [
          { header: "Miembro", key: "miembro", width: 28 },
          { header: "Teléfono", key: "telefono", width: 18 },
          { header: "Plan/Concepto", key: "concepto", width: 32 },
          { header: "Motivo", key: "motivo", width: 22 },
          { header: "Período", key: "periodo", width: 20 },
          { header: "Sucursal", key: "sucursal", width: 22 },
          { header: "Monto", key: "monto", width: 14 },
          { header: "Moneda", key: "moneda", width: 10 },
          { header: "Antigüedad (días)", key: "antiguedad", width: 18 },
          { header: "Días de membresía", key: "diasMembresia", width: 20 },
          { header: "Bucket", key: "bucket", width: 16 },
          { header: "Fecha devengo", key: "fechaDevengo", width: 16 },
          { header: "Fecha de registro", key: "fechaRegistro", width: 18 },
          { header: "Última asistencia", key: "ultimaAsistencia", width: 18 },
          { header: "Promesa de pago", key: "promesa", width: 16 },
          { header: "Modo de pago", key: "modoPago", width: 16 },
          { header: "Estado", key: "estado", width: 14 },
          { header: "Observaciones", key: "observaciones", width: 40 },
          { header: "Tipo", key: "tipo", width: 18 },
        ];

        styleHeaderRow(sheet);

        for (const row of rows) {
          sheet.addRow({
            miembro: row.memberName,
            telefono: row.memberPhone ?? "",
            concepto: row.conceptLabel,
            motivo: row.reasonLabel,
            periodo: formatPeriodDDMM(row.periodStart, row.periodEnd),
            sucursal: row.branchName ?? "",
            monto: row.amount,
            moneda: row.currency,
            antiguedad: row.ageInDays,
            diasMembresia: formatMembershipDaysXlsx(row.membershipDays),
            bucket: BUCKET_LABEL_ES[row.bucket],
            fechaDevengo: row.effectiveDate,
            fechaRegistro: row.registeredAt,
            ultimaAsistencia: row.lastAttendanceAt ?? "Nunca",
            promesa: row.promisedPaymentDate ?? "",
            modoPago: row.paymentMethod
              ? DEBT_PAYMENT_METHOD_LABEL_ES[row.paymentMethod]
              : "",
            estado: DEBT_STATUS_LABEL_ES[row.status],
            observaciones: row.managementNotes ?? "",
            tipo: TARGET_KIND_LABEL_ES[row.targetKind] ?? row.targetKind,
          });
        }

        return sendExcelReply(workbook, reply, "deudas");
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "export outstanding balances report",
        );
      }
    },
  );

  // PATCH /outstanding-balances/:balanceId/management — gestión de una deuda
  // (brief §2/§3): promesa de pago, observaciones y estado. Upsert parcial
  // sobre debt_management. El guard del plugin (CAJA_ROLES) deja afuera al
  // coach; el service espeja la visibilidad del listado para el non-owner
  // (solo deudas de sucursales de su país, fail-closed sin scope).
  fastify.patch<{
    Params: { balanceId: number };
    Body: DebtManagementUpdateInput;
  }>(
    "/outstanding-balances/:balanceId/management",
    { schema: debtManagementPatchSchema },
    async (request, reply) => {
      try {
        return await reportsService.updateDebtManagement(
          assertTenant(request.scope, "reports.debt-management"),
          request.params.balanceId,
          request.body,
          {
            userId: request.user.userId,
            isOwner: request.scope.isOwner,
            country: request.scope.country,
            branchIds: enforcedBranchIds(request.scope),
          },
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "update debt management");
      }
    },
  );

  // ============================================================================
  // Trial Sessions Report (Phase 114-05)
  // ============================================================================
  //
  // GET /trial-sessions          — paginated JSON.
  // GET /trial-sessions/export   — CSV (BOM + UTF-8 body, 10000-row hard cap).
  //
  // Both routes:
  //   - Inherit CAJA_ROLES gate + attachCountryScope from the parent plugin's
  //     onRequest hook (D-25).
  //   - Apply requireBranchAccess({ from: "query.branchId", optional: true }).
  //   - Run buildTrialSessionsFilters which:
  //     (a) builds a TrialSessionsFilters from the query,
  //     (b) silently strips `gestionaUserId` when caller is NOT owner (D-44).

  type TrialSessionsQuery = {
    branchId?: number;
    country?: "AR" | "ES";
    dateFrom?: string;
    dateTo?: string;
    leadStatus?: LeadStatusValue | LeadStatusValue[];
    leadStatusSource?: "auto" | "manual";
    attended?: AttendedFilter;
    shift?: ShiftFilter;
    gestionaUserId?: number;
    daysWithoutConvertingMin?: number;
    search?: string;
    sessionStatus?: TrialSessionStatus | TrialSessionStatus[];
    pendingThisShift?: boolean;
    page?: number;
    limit?: number;
  };

  fastify.get<{ Querystring: TrialSessionsQuery }>(
    "/trial-sessions",
    {
      schema: trialSessionsReportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters = buildTrialSessionsFilters(request);
        const ctx = assertTenant(request.scope, "reports.trial-sessions");
        return await reportsService.getTrialSessionsReport(ctx, filters);
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "get trial sessions report",
        );
      }
    },
  );

  fastify.get<{ Querystring: TrialSessionsQuery }>(
    "/trial-sessions/export",
    {
      schema: trialSessionsExportSchema,
      preHandler: [
        requireBranchAccess({ from: "query.branchId", optional: true }),
        enforceBranchScope({ from: "query.branchId" }),
      ],
    },
    async (request, reply) => {
      try {
        const filters = buildTrialSessionsFilters(request);
        const ctx = assertTenant(
          request.scope,
          "reports.export-trial-sessions",
        );
        const csv = await reportsService.exportTrialSessions(ctx, filters);

        const today = new Date().toISOString().split("T")[0];
        // The leading "\uFEFF" is the UTF-8 BOM (U+FEFF). Excel requires it to
        // auto-detect UTF-8 in CSVs. We type the SIX-character JS escape — the
        // literal invisible byte is forbidden in source per the plan policy.
        reply
          .header("Content-Type", "text/csv; charset=utf-8")
          .header(
            "Content-Disposition",
            `attachment; filename="sesiones-de-prueba-${today}.csv"`,
          )
          .send("\uFEFF" + csv);
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "export trial sessions report",
        );
      }
    },
  );

  // Contador para la "pelotita": SP creadas desde la app pendientes de que
  // gesti\u00F3n inicie el seguimiento, dentro del pa\u00EDs del usuario. Sin querystring
  // (el pa\u00EDs sale de request.scope.country, igual que el reporte).
  fastify.get("/trial-sessions/app-pending-count", async (request, reply) => {
    try {
      const ctx = assertTenant(request.scope, "reports.app-pending-count");
      const count = await reportsService.getAppTrialsPendingCount(
        ctx,
        request.scope.country ?? undefined,
        enforcedBranchIds(request.scope) ?? undefined,
      );
      return { count };
    } catch (err: unknown) {
      handleServiceError(
        err,
        reply,
        request.log,
        "get app trials pending count",
      );
    }
  });

  // ===========================================================================
  // Cadencia de mensajes en Sesiones de Prueba (brief Nacho, 2026-09-26)
  // ===========================================================================
  //
  // PATCH /trial-sessions/:bookingId/followup — acción discriminada (marcar/
  //   desmarcar M1-M3, Respondió, Perdida+motivo). Mismos roles que el
  //   reporte (CAJA_ROLES, hook de arriba) — el alcance de sede/país lo
  //   resuelve el service (fail-closed 404, mismo criterio que Renovaciones).
  // GET/PUT /trial-sessions/shifts[/:branchId] — franjas por sede, SOLO
  //   owner/admin (SPEC).

  fastify.patch<{
    Params: { bookingId: number };
    Body: TrialFollowupUpdateInput;
  }>(
    "/trial-sessions/:bookingId/followup",
    { schema: trialFollowupUpdateSchema },
    async (request, reply) => {
      try {
        const ctx = assertTenant(request.scope, "reports.trial-followup");
        const row = await trialFollowupService.updateFollowup(
          ctx,
          request.params.bookingId,
          request.body,
          {
            userId: request.user.userId,
            isOwner: request.scope.isOwner,
            country: request.scope.country,
            branchIds: enforcedBranchIds(request.scope),
          },
        );
        return reply.send(row);
      } catch (err: unknown) {
        // El default handleServiceError solo emite { error, message } — el
        // `code` de guardrail viaja acá explícito, mismo patrón que
        // REASON_REQUIRED en renewals/routes.ts.
        if (err instanceof TrialFollowupGuardrailError) {
          return reply.code(409).send({
            error: "Conflicto",
            message: err.message,
            code: err.code,
          });
        }
        handleServiceError(err, reply, request.log, "update trial followup");
      }
    },
  );

  fastify.get(
    "/trial-sessions/shifts",
    { schema: trialShiftsListSchema, preHandler: [requireAdminRole] },
    async (request, reply) => {
      if (reply.sent) return;
      try {
        const ctx = assertTenant(request.scope, "reports.trial-shifts.list");
        const rows = await trialFollowupService.getShifts(ctx);
        return reply.send(rows);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "list trial shifts");
      }
    },
  );

  fastify.put<{
    Params: { branchId: number };
    Body: Partial<{
      morningStart: string;
      morningEnd: string;
      afternoonStart: string;
      afternoonEnd: string;
    }>;
  }>(
    "/trial-sessions/shifts/:branchId",
    { schema: trialShiftsUpdateSchema, preHandler: [requireAdminRole] },
    async (request, reply) => {
      if (reply.sent) return;
      try {
        const ctx = assertTenant(request.scope, "reports.trial-shifts.update");
        const row = await trialFollowupService.updateShifts(
          ctx,
          request.params.branchId,
          request.body,
        );
        return reply.send(row);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "update trial shifts");
      }
    },
  );
};

// =============================================================================
// Phase 109-04 D-16 — Spanish label maps for Deudas Excel export
// =============================================================================
//
// Mirror of admin frontend labels (DeudasReport.vue). Duplicated inline here
// per Phase 109-03 precedent — promote to shared module if a 4th consumer
// surfaces. Bucket label keeps "días" lowercased to match D-01 UI strings.
const BUCKET_LABEL_ES: Record<"0-5" | "6-10" | "11-15" | "15+", string> = {
  "0-5": "Hasta 5 días",
  "6-10": "6-10 días",
  "11-15": "11-15 días",
  "15+": "15+ días",
};

const TARGET_KIND_LABEL_ES: Record<string, string> = {
  subscription: "Plan",
  debt_balance: "Saldo a regularizar",
};

const DEBT_STATUS_LABEL_ES: Record<DebtManagementStatus, string> = {
  activa: "Activa",
  cobrada: "Cobrada",
  incobrable: "Incobrable",
};

const DEBT_PAYMENT_METHOD_LABEL_ES: Record<DebtPaymentMethod, string> = {
  card: "Tarjeta",
  transfer: "Transferencia",
  cash: "Efectivo",
};

/**
 * Phase 153 (DEUDA-03) — format a plan cycle period as "dd/mm–dd/mm" for the
 * Excel export. Returns "—" when there is no period (debt_balance rows). When
 * only a start date is present (subscription with null end_date) it renders
 * just the start "dd/mm".
 */
/**
 * Celda "Días de membresía" del Excel de deudas: el número de días si la
 * membresía ya empezó, "Empieza en N días" si todavía no (renovación cargada por
 * adelantado) y vacío en un cobro suelto (sin membresía).
 */
function formatMembershipDaysXlsx(days: number | null): number | string {
  if (days === null) return "";
  if (days >= 0) return days;
  return days === -1 ? "Empieza mañana" : `Empieza en ${-days} días`;
}

function formatPeriodDDMM(
  periodStart: string | null,
  periodEnd: string | null,
): string {
  if (periodStart === null) return "—";
  const ddmm = (iso: string): string => {
    const [, m, d] = iso.split("-");
    return `${d}/${m}`;
  };
  if (periodEnd === null) return ddmm(periodStart);
  return `${ddmm(periodStart)}–${ddmm(periodEnd)}`;
}

// =============================================================================
// Helpers
// =============================================================================

/**
 * Phase 114-05 — build TrialSessionsFilters from the request, applying the
 * D-44 silent strip on `gestionaUserId` for non-owners.
 *
 * D-44: the "Gestiona" filter is owner-only. When a non-owner sends
 * `?gestionaUserId=...`, the server SILENTLY ignores the parameter (with a
 * `request.log.warn` for observability). We deliberately do NOT 403 — that
 * would leak the existence of an owner-only filter to non-owners. The UI
 * also hides the filter for non-owners (Plan 06), so reaching the server
 * with this param signals a tampered client.
 *
 * `leadStatus` arrives as either a single string OR an array (AJV `anyOf`
 * in the schema; see schemas.ts). Normalize to a non-empty array here so
 * the service sees a uniform shape.
 *
 * `country` is sourced from `request.scope.country` (set by attachCountryScope
 * on the parent plugin), NOT from `request.query.country` — the country-scope
 * hook is the single source of truth and already honors the owner toggle.
 */
function buildTrialSessionsFilters(
  request: import("fastify").FastifyRequest<{
    Querystring: {
      branchId?: number;
      dateFrom?: string;
      dateTo?: string;
      leadStatus?:
        | "en_seguimiento"
        | "ganado"
        | "perdido"
        | Array<"en_seguimiento" | "ganado" | "perdido">;
      attended?: "true" | "false" | "pending";
      shift?: "TM" | "TT";
      gestionaUserId?: number;
      daysWithoutConvertingMin?: number;
      search?: string;
      leadStatusSource?: "auto" | "manual";
      origin?: "app" | "admin";
      pendingFollowup?: boolean;
      sessionStatus?: TrialSessionStatus | TrialSessionStatus[];
      pendingThisShift?: boolean;
      page?: number;
      limit?: number;
    };
  }>,
): TrialSessionsFilters {
  const q = request.query;

  // D-44 silent strip: defense-in-depth at the server. The route trusts only
  // the JWT-derived role (request.user.role), never the client-asserted role.
  let gestionaUserId: number | undefined = q.gestionaUserId;
  if (gestionaUserId !== undefined && request.user.role !== "owner") {
    request.log.warn(
      {
        userId: request.user.userId,
        role: request.user.role,
        attemptedFilter: gestionaUserId,
      },
      "gestionaUserId filter ignored: owner-only",
    );
    gestionaUserId = undefined;
  }

  // Normalize leadStatus: AJV `anyOf` allows either a single string or an
  // array. The service expects an array (or undefined).
  let leadStatus: Array<"en_seguimiento" | "ganado" | "perdido"> | undefined;
  if (q.leadStatus !== undefined) {
    leadStatus = Array.isArray(q.leadStatus) ? q.leadStatus : [q.leadStatus];
    if (leadStatus.length === 0) leadStatus = undefined;
  }

  // Cadencia de mensajes (2026-09-26): mismo patrón anyOf que leadStatus.
  let sessionStatus: TrialSessionStatus[] | undefined;
  if (q.sessionStatus !== undefined) {
    sessionStatus = Array.isArray(q.sessionStatus)
      ? q.sessionStatus
      : [q.sessionStatus];
    if (sessionStatus.length === 0) sessionStatus = undefined;
  }

  return {
    branchId: q.branchId,
    country: request.scope.country ?? undefined,
    dateFrom: q.dateFrom,
    dateTo: q.dateTo,
    leadStatus,
    attended: q.attended,
    shift: q.shift,
    gestionaUserId,
    daysWithoutConvertingMin: q.daysWithoutConvertingMin,
    search: q.search,
    leadStatusSource: q.leadStatusSource,
    origin: q.origin,
    pendingFollowup: q.pendingFollowup,
    sessionStatus,
    pendingThisShift: q.pendingThisShift,
    page: q.page,
    limit: q.limit,
  };
}
