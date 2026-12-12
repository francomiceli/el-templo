// Module: share — rutas de admin (fase 223, plan 04, D-16)
//
// Registradas en `app.ts` bajo `/api/admin/share`:
//   GET /instagram              sedes activas del gimnasio con su cuenta de Instagram
//   PUT /instagram/:branchId    guarda (o borra, con null) la cuenta de una sede
//   GET /access                 grupo de prueba de compartir + «abrir a todos» (fase 227, D-15)
//   PUT /access                 guarda el grupo y/o el interruptor (al encender, mueve el estreno)
//
// Solo dueño y admin (`ADMIN_ROLES`): coach, admin_sede, recepción y alumnos
// reciben 403. El gimnasio sale SIEMPRE de `request.scope`, nunca de un
// parámetro. La validación vive en `instagram.ts`.
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { attachCountryScope } from "../shared/country-scope";
import { handleServiceError } from "../shared/error-handler";
import { ADMIN_ROLES, ALL_STAFF_ROLES } from "../shared/permissions";
import { assertTenant } from "../shared/tenant";
import { getShareAccessView, updateShareAccess } from "./access-admin";
import {
  getShareAccessSchema,
  listInstagramSchema,
  updateInstagramSchema,
  updateShareAccessSchema,
  type UpdateInstagramBody,
  type UpdateInstagramParams,
  type UpdateShareAccessBody,
} from "./admin-schemas";
import { listBranchInstagram, setBranchInstagram } from "./instagram";

const INSTAGRAM_ROLES: readonly string[] = ADMIN_ROLES;

function denyInstagram(reply: FastifyReply): void {
  reply.code(403).send({
    error: "Acceso denegado",
    message:
      "Solo el dueño o un admin puede cambiar la cuenta de Instagram de una sede.",
  });
}

function denyAccess(reply: FastifyReply): void {
  reply.code(403).send({
    error: "Acceso denegado",
    message:
      "Solo el dueño o un admin puede cambiar el grupo de prueba de compartir.",
  });
}

export const shareAdminRoutes: FastifyPluginAsync = async (fastify) => {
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

  // GET /instagram — sedes activas del gimnasio con su cuenta.
  fastify.get(
    "/instagram",
    { schema: listInstagramSchema },
    async (request, reply) => {
      try {
        if (!INSTAGRAM_ROLES.includes(request.user.role)) {
          return denyInstagram(reply);
        }
        const ctx = assertTenant(request.scope, "share.admin.instagram.list");
        const branches = await listBranchInstagram(fastify.db, ctx);
        return { branches };
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "share.admin.instagram.list",
        );
      }
    },
  );

  // PUT /instagram/:branchId — guarda o borra la cuenta de una sede.
  fastify.put<{ Params: UpdateInstagramParams; Body: UpdateInstagramBody }>(
    "/instagram/:branchId",
    { schema: updateInstagramSchema },
    async (request, reply) => {
      try {
        if (!INSTAGRAM_ROLES.includes(request.user.role)) {
          return denyInstagram(reply);
        }
        const ctx = assertTenant(request.scope, "share.admin.instagram.update");
        return await setBranchInstagram(
          fastify.db,
          ctx,
          request.params.branchId,
          request.body.handle,
        );
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "share.admin.instagram.update",
        );
      }
    },
  );

  // GET /access — interruptor «abrir a todos» y alumnos del grupo de prueba.
  fastify.get(
    "/access",
    { schema: getShareAccessSchema },
    async (request, reply) => {
      try {
        if (!INSTAGRAM_ROLES.includes(request.user.role)) {
          return denyAccess(reply);
        }
        const ctx = assertTenant(request.scope, "share.admin.access.get");
        return await getShareAccessView(fastify.db, ctx);
      } catch (err: unknown) {
        handleServiceError(err, reply, request.log, "share.admin.access.get");
      }
    },
  );

  // PUT /access — guarda el grupo y/o el interruptor (D-15, D-16).
  fastify.put<{ Body: UpdateShareAccessBody }>(
    "/access",
    { schema: updateShareAccessSchema },
    async (request, reply) => {
      try {
        if (!INSTAGRAM_ROLES.includes(request.user.role)) {
          return denyAccess(reply);
        }
        const ctx = assertTenant(request.scope, "share.admin.access.update");
        return await updateShareAccess(
          fastify.db,
          request.log,
          ctx,
          request.body,
        );
      } catch (err: unknown) {
        handleServiceError(
          err,
          reply,
          request.log,
          "share.admin.access.update",
        );
      }
    },
  );
};

export default shareAdminRoutes;
