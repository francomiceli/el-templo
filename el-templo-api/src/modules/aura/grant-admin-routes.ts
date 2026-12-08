// Module: aura — grant-admin-routes (2026-12-08)
//
// Aura que da el gimnasio, registrada en `templo-gamification` bajo
// `/api/admin/aura`:
//   POST /grants                 da Aura a uno o varios alumnos activos (201)
//   GET  /grants                 historial de entregas con sus alumnos
//   POST /grants/:batchKey/void  anula la entrega o a algunos alumnos (204)
//
// Solo dueño y admin (`ADMIN_ROLES`) en las tres: coach, admin_sede y recepción
// reciben 403. Las reglas viven en `grant-service.ts` y `grant-rules.ts`; acá se
// controla el acceso, se normaliza el motivo y se arma la respuesta.
import type { FastifyPluginAsync, FastifyReply } from "fastify";
import { attachCountryScope } from "../shared/country-scope";
import { BadRequestError } from "../shared/errors";
import { ADMIN_ROLES, ALL_STAFF_ROLES } from "../shared/permissions";
import { assertTenant } from "../shared/tenant";
import { sendGrantError } from "./grant-errors";
import {
  GRANT_MAX_AMOUNT,
  GRANT_MIN_AMOUNT,
  GRANT_REASON_MAX,
  GRANT_REASON_MIN,
  dedupeMemberIds,
  isValidGrantAmount,
  isValidGrantReason,
  normalizeGrantReason,
} from "./grant-rules";
import {
  createGrantSchema,
  listGrantsSchema,
  voidGrantSchema,
  type CreateGrantBody,
  type GrantsListQuery,
  type VoidGrantBody,
  type VoidGrantParams,
} from "./grant-schemas";
import { createGrant, listGrants, voidGrant } from "./grant-service";

const GRANT_ROLES: readonly string[] = ADMIN_ROLES;

function denyGrant(reply: FastifyReply): void {
  reply.code(403).send({
    error: "Acceso denegado",
    message: "No tenés permiso para dar o anular Aura.",
  });
}

export const auraGrantAdminRoutes: FastifyPluginAsync = async (fastify) => {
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

  // POST /grants — da Aura del gimnasio a uno o varios alumnos activos.
  fastify.post<{ Body: CreateGrantBody }>(
    "/grants",
    { schema: createGrantSchema },
    async (request, reply) => {
      try {
        if (!GRANT_ROLES.includes(request.user.role)) return denyGrant(reply);
        const ctx = assertTenant(request.scope, "aura.admin.grant");
        const reason = normalizeGrantReason(request.body.reason);
        if (!isValidGrantReason(reason)) {
          throw new BadRequestError(
            `El motivo debe tener entre ${GRANT_REASON_MIN} y ${GRANT_REASON_MAX} caracteres.`,
          );
        }
        if (!isValidGrantAmount(request.body.amount)) {
          throw new BadRequestError(
            `La cantidad debe ser un entero entre ${GRANT_MIN_AMOUNT} y ${GRANT_MAX_AMOUNT}.`,
          );
        }
        const result = await createGrant(
          fastify.db,
          ctx,
          {
            grantedBy: request.user.userId,
            memberIds: dedupeMemberIds(request.body.memberIds),
            amount: request.body.amount,
            reason,
          },
          request.log,
        );
        return reply.code(201).send(result);
      } catch (err: unknown) {
        sendGrantError(err, reply, request.log, "aura.admin.grant");
      }
    },
  );

  // GET /grants — historial de entregas, la más nueva primero.
  fastify.get<{ Querystring: GrantsListQuery }>(
    "/grants",
    { schema: listGrantsSchema },
    async (request, reply) => {
      try {
        if (!GRANT_ROLES.includes(request.user.role)) return denyGrant(reply);
        const ctx = assertTenant(request.scope, "aura.admin.grant.list");
        const items = await listGrants(fastify.db, ctx, {
          limit: request.query.limit,
        });
        return { items };
      } catch (err: unknown) {
        sendGrantError(err, reply, request.log, "aura.admin.grant.list");
      }
    },
  );

  // POST /grants/:batchKey/void — anula la entrega o solo a algunos alumnos.
  fastify.post<{ Params: VoidGrantParams; Body: VoidGrantBody | null }>(
    "/grants/:batchKey/void",
    { schema: voidGrantSchema },
    async (request, reply) => {
      try {
        if (!GRANT_ROLES.includes(request.user.role)) return denyGrant(reply);
        const ctx = assertTenant(request.scope, "aura.admin.grant.void");
        await voidGrant(
          fastify.db,
          ctx,
          {
            batchKey: request.params.batchKey,
            memberIds: request.body?.memberIds,
            voidedBy: request.user.userId,
          },
          request.log,
        );
        return reply.code(204).send();
      } catch (err: unknown) {
        sendGrantError(err, reply, request.log, "aura.admin.grant.void");
      }
    },
  );
};

export default auraGrantAdminRoutes;
