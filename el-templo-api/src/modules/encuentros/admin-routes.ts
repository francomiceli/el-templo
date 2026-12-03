// Module: encuentros — rutas del admin (fase 219, plan 04)
//
// Registradas bajo `/api/admin/encuentros`:
//   GET  /                   calendario: fechas de un rango (hasta 62 días)
//   GET  /schedules          horarios de Reservas elegibles para un reservable
//   GET  /:id                detalle de una fecha
//   POST /                   alta de un encuentro (1 a 6 fechas)
//   PATCH /:id               edita UNA fecha (plan 07)
//   POST /:id/cancel         cancela UNA fecha, sin tocar el Aura (plan 07)
//   POST /:id/dates          suma fechas al grupo (plan 07)
//   GET  /:id/attendees      anotados y lista de espera, para gerencia (plan 07)
//   POST /cover-upload-url   URL prefirmada para la foto de portada
//   GET/POST /borradores, GET/PUT/DELETE /borradores/:id   borradores del
//                            asistente (mig 0374); solo owner y admin
//
// Roles (D-19, 221 DP-12): leen owner, admin y admin_sede (este último ve los
// encuentros de su país y, sin sedes asignadas, ninguno); escriben solo owner y admin.
// Las reglas viven en `EncuentrosAdminService`; acá solo se controla el acceso.
// `createdBy` sale SIEMPRE de `request.user.userId`, nunca del body.

import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { BlogImageService } from "../blog/image-service";
import { attachCountryScope } from "../shared/country-scope";
import { handleServiceError } from "../shared/error-handler";
import {
  ADMIN_ROLES,
  ADMIN_SEDE_ROLE,
  ALL_STAFF_ROLES,
} from "../shared/permissions";
import { assertTenant } from "../shared/tenant";
import { EncuentrosAdminService } from "./admin-service";
import { EncuentroDraftsService } from "./drafts-service";
import { ENCUENTRO_COVER_PREFIX } from "./rules";
import {
  adminAddDatesSchema,
  adminAttendeesSchema,
  adminCancelSchema,
  adminCreateSchema,
  adminDetailSchema,
  adminDraftCreateSchema,
  adminDraftDeleteSchema,
  adminDraftDetailSchema,
  adminDraftListSchema,
  adminDraftUpdateSchema,
  adminListSchema,
  adminScheduleListSchema,
  adminUpdateSchema,
  coverUploadSchema,
  type AdminAddDatesBody,
  type AdminIdParams,
  type AdminListQuery,
  type CoverUploadBody,
  type CreateEncuentroBody,
  type DraftBody,
  type UpdateEncuentroBody,
} from "./schemas";

const READ_ROLES: readonly string[] = [...ADMIN_ROLES, ADMIN_SEDE_ROLE];
const WRITE_ROLES: readonly string[] = ADMIN_ROLES;

function denyRead(reply: FastifyReply): void {
  reply.code(403).send({
    error: "Acceso denegado",
    message: "No tenés permiso para ver los encuentros.",
  });
}

function denyWrite(reply: FastifyReply): void {
  reply.code(403).send({
    error: "Acceso denegado",
    message: "Solo gerencia crea y edita encuentros.",
  });
}

export const encuentrosAdminRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("onRequest", async (request, reply) => {
    await fastify.authenticate(request, reply);
    if (reply.sent) return;
    if (!(ALL_STAFF_ROLES as readonly string[]).includes(request.user.role)) {
      return reply.code(403).send({
        error: "Acceso denegado",
        message: "Acceso de personal requerido",
      });
    }
    await attachCountryScope(request, fastify.db);
  });

  const service = new EncuentrosAdminService(fastify);
  const drafts = new EncuentroDraftsService(fastify);

  // ── Borradores del asistente (mig 0374) ──
  // Rutas estáticas: `/borradores` gana sobre `/:id` (que además exige un entero).

  fastify.get(
    "/borradores",
    { schema: adminDraftListSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.drafts.list");
      try {
        return await drafts.list(ctx);
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.drafts.list",
        );
      }
    },
  );

  fastify.get<{ Params: AdminIdParams }>(
    "/borradores/:id",
    { schema: adminDraftDetailSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.drafts.detail");
      try {
        return await drafts.get(ctx, request.params.id);
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.drafts.detail",
        );
      }
    },
  );

  fastify.post<{ Body: DraftBody }>(
    "/borradores",
    { schema: adminDraftCreateSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.drafts.create");
      try {
        const created = await drafts.create(
          ctx,
          request.user.userId,
          request.body.form,
        );
        reply.code(201);
        return created;
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.drafts.create",
        );
      }
    },
  );

  fastify.put<{ Params: AdminIdParams; Body: DraftBody }>(
    "/borradores/:id",
    { schema: adminDraftUpdateSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.drafts.update");
      try {
        return await drafts.update(
          ctx,
          request.user.userId,
          request.params.id,
          request.body.form,
        );
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.drafts.update",
        );
      }
    },
  );

  fastify.delete<{ Params: AdminIdParams }>(
    "/borradores/:id",
    { schema: adminDraftDeleteSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.drafts.delete");
      try {
        await drafts.remove(ctx, request.params.id);
        return reply.code(204).send();
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.drafts.delete",
        );
      }
    },
  );

  fastify.get<{ Querystring: AdminListQuery }>(
    "/",
    { schema: adminListSchema },
    async (request, reply) => {
      if (!READ_ROLES.includes(request.user.role)) return denyRead(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.list");
      try {
        const encuentros = await service.list(
          ctx,
          request.scope,
          request.query,
        );
        return { encuentros };
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "encuentros.admin.list");
      }
    },
  );

  fastify.get(
    "/schedules",
    { schema: adminScheduleListSchema },
    async (request, reply) => {
      if (!READ_ROLES.includes(request.user.role)) return denyRead(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.schedules");
      try {
        const schedules = await service.listReservableSchedules(
          ctx,
          request.scope,
        );
        return { schedules };
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.schedules",
        );
      }
    },
  );

  fastify.get<{ Params: AdminIdParams }>(
    "/:id",
    { schema: adminDetailSchema },
    async (request, reply) => {
      if (!READ_ROLES.includes(request.user.role)) return denyRead(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.detail");
      try {
        return await service.getDetail(ctx, request.scope, request.params.id);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "encuentros.admin.detail");
      }
    },
  );

  fastify.post<{ Body: CreateEncuentroBody }>(
    "/",
    { schema: adminCreateSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.create");
      try {
        const created = await service.createGroup(
          ctx,
          request.user.userId,
          request.body,
          { country: request.scope.country, isOwner: request.scope.isOwner },
        );
        reply.code(201);
        return created;
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "encuentros.admin.create");
      }
    },
  );

  fastify.patch<{ Params: AdminIdParams; Body: UpdateEncuentroBody }>(
    "/:id",
    { schema: adminUpdateSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.update");
      try {
        return await service.updateEncuentro(
          ctx,
          request.scope,
          request.params.id,
          request.body,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "encuentros.admin.update");
      }
    },
  );

  fastify.post<{ Params: AdminIdParams }>(
    "/:id/cancel",
    { schema: adminCancelSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.cancel");
      try {
        return await service.cancelEncuentro(
          ctx,
          request.scope,
          request.params.id,
        );
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "encuentros.admin.cancel");
      }
    },
  );

  fastify.post<{ Params: AdminIdParams; Body: AdminAddDatesBody }>(
    "/:id/dates",
    { schema: adminAddDatesSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.addDates");
      try {
        const created = await service.addDates(
          ctx,
          request.scope,
          request.params.id,
          request.body.dates,
          request.user.userId,
        );
        reply.code(201);
        return created;
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.addDates",
        );
      }
    },
  );

  fastify.get<{ Params: AdminIdParams }>(
    "/:id/attendees",
    { schema: adminAttendeesSchema },
    async (request, reply) => {
      if (!READ_ROLES.includes(request.user.role)) return denyRead(reply);
      const ctx = assertTenant(request.scope, "encuentros.admin.attendees");
      try {
        return await service.listAdminAttendees(
          ctx,
          request.scope,
          request.params.id,
        );
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.attendees",
        );
      }
    },
  );

  fastify.post<{ Body: CoverUploadBody }>(
    "/cover-upload-url",
    { schema: coverUploadSchema },
    async (request, reply) => {
      if (!WRITE_ROLES.includes(request.user.role)) return denyWrite(reply);
      assertTenant(request.scope, "encuentros.admin.coverUploadUrl");
      if (!fastify.r2) {
        return reply
          .code(503)
          .send({ error: "Almacenamiento de imagenes no configurado" });
      }
      try {
        const imageService = new BlogImageService(
          fastify.r2,
          fastify.r2Bucket,
          request.log,
        );
        return await imageService.generateUploadUrl(
          request.body.filename,
          ENCUENTRO_COVER_PREFIX,
        );
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "encuentros.admin.coverUploadUrl",
        );
      }
    },
  );
};
